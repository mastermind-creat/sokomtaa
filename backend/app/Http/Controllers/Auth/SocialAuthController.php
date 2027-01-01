<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Laravel\Socialite\Facades\Socialite;
use Laravel\Socialite\Two\AbstractProvider;
use App\Services\TalkSasaService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class SocialAuthController extends Controller
{
    use ApiResponse, \App\Traits\PhoneNormalization;

    private function sanitizeNextPath(?string $next): ?string
    {
        if (!$next) {
            return null;
        }
        $trimmed = trim($next);
        if (!str_starts_with($trimmed, '/') || str_starts_with($trimmed, '//') || str_contains($trimmed, '\\')) {
            return null;
        }
        if (preg_match('/^\/[a-zA-Z]+:/', $trimmed)) {
            return null;
        }
        return $trimmed;
    }

    public function redirect(Request $request, string $provider)
    {
        if (!\in_array($provider, ['google', 'apple'])) {
            return $this->error('Provider not supported.', 'VALIDATION_FAILED', 422);
        }

        $clientId = config("services.{$provider}.client_id");
        if (empty($clientId)) {
            $frontendUrl = rtrim(config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:3000')), '/');
            return redirect("{$frontendUrl}/social-callback?error=provider_not_configured");
        }

        try {
            /** @var AbstractProvider $driver */
            $driver = Socialite::driver($provider)->stateless();
            $next = $this->sanitizeNextPath($request->query('next'));
            if ($next) {
                $state = rtrim(strtr(base64_encode(json_encode(['next' => $next])), '+/', '-_'), '=');
                $driver->with(['state' => $state]);
            }
            return $driver->redirect();
        } catch (\Exception $e) {
            Log::error("Social redirect failed for {$provider}: " . $e->getMessage());
            $frontendUrl = rtrim(config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:3000')), '/');
            return redirect("{$frontendUrl}/social-callback?error=auth_failed");
        }
    }

    public function callback(Request $request, string $provider)
    {
        $frontendUrl = rtrim(config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:3000')), '/');

        if (!\in_array($provider, ['google', 'apple'])) {
            return redirect("{$frontendUrl}/social-callback?error=unsupported_provider");
        }

        if ($request->query('error')) {
            $err = $request->query('error') === 'access_denied' ? 'access_denied' : 'auth_failed';
            return redirect("{$frontendUrl}/social-callback?error={$err}");
        }

        $next = null;
        $rawState = $request->query('state');
        if (is_string($rawState) && $rawState !== '') {
            $decoded = json_decode(base64_decode(strtr($rawState, '-_', '+/')), true);
            if (is_array($decoded) && isset($decoded['next']) && is_string($decoded['next'])) {
                $next = $this->sanitizeNextPath($decoded['next']);
            }
        }

        try {
            /** @var AbstractProvider $driver */
            $driver = Socialite::driver($provider);
            $socialUser = $driver->stateless()->user();
        } catch (\Exception $e) {
            Log::error("Social auth callback failed for {$provider}: " . $e->getMessage());
            return redirect("{$frontendUrl}/social-callback?error=auth_failed");
        }

        $user = User::where('provider_name', $provider)
            ->where('provider_id', $socialUser->getId())
            ->first();

        if (!$user) {
            $email = $socialUser->getEmail();
            $rawUser = is_array($socialUser->user ?? null) ? $socialUser->user : [];
            $providerEmailVerified = !array_key_exists('email_verified', $rawUser) || (bool) $rawUser['email_verified'];

            if (!$email || !$providerEmailVerified) {
                return redirect("{$frontendUrl}/social-callback?error=email_unverified");
            }

            $user = User::where('email', $email)->first();

            if ($user) {
                if ($user->provider_name && $user->provider_name !== $provider) {
                    return redirect("{$frontendUrl}/social-callback?error=provider_mismatch");
                }
                $user->update([
                    'provider_name'     => $provider,
                    'provider_id'       => $socialUser->getId(),
                    'email_verified_at' => $user->email_verified_at ?? now(),
                ]);
            } else {
                $user = User::create([
                    'name'              => $socialUser->getName() ?? 'User',
                    'email'             => $email,
                    'provider_name'     => $provider,
                    'provider_id'       => $socialUser->getId(),
                    'password'          => Hash::make(Str::random(32)),
                    'avatar_url'        => $socialUser->getAvatar(),
                    'email_verified_at' => now(),
                    'phone_verified'    => false,
                ]);
            }
        }

        if (isset($user->is_active) && !$user->is_active) {
            return redirect("{$frontendUrl}/social-callback?error=account_disabled");
        }

        $token              = $user->createToken('auth_token')->plainTextToken;
        $requiresCompletion = ($user->phone === null || $user->role === null) ? '1' : '0';
        $query = http_build_query(array_filter([
            'token'               => $token,
            'requires_completion' => $requiresCompletion,
            'next'                => $next,
        ], fn ($v) => $v !== null && $v !== ''));

        return redirect("{$frontendUrl}/social-callback?{$query}");
    }

    public function completeProfile(Request $request): JsonResponse
    {
        $request->validate([
            'phone'       => 'required|string',
            'role'        => 'required|in:trader,resident,delivery',
            'national_id' => 'nullable|string',
        ]);

        $user = $request->user();

        if ($user->phone) {
            return $this->error('Profile is already complete.', 'VALIDATION_FAILED', 422);
        }

        $phone = $this->normalizePhone($request->input('phone'));

        if (User::where('phone', $phone)->exists()) {
            return $this->error('The phone number has already been taken.', 'VALIDATION_FAILED', 422);
        }

        $user->update([
            'phone'       => $phone,
            'role'        => $request->input('role'),
            'national_id' => $request->input('national_id'),
        ]);

        if ($user->role === 'delivery') {
            $user->riderProfile()->create([
                'vehicle_type'        => 'motorcycle',
                'verification_status' => 'not_submitted',
                'is_available'        => false,
                'earnings_balance'    => 0.00,
            ]);
        }

        $otp = (string) random_int(100000, 999999);
        Cache::put("otp_{$user->id}", $otp, now()->addMinutes(config('otp.expiry_minutes', 10)));
        Cache::forget("otp_attempts_{$user->id}");

        $smsService = app(TalkSasaService::class);
        $smsService->sendSms($user->phone, "Soko Mtaa: Your verification code is {$otp}. Do not share it.");

        Log::info('Social profile OTP dispatched', ['user_id' => $user->id]);

        $data = ['user' => $user];
        if (app()->environment(['local', 'testing']) && config('app.debug')) {
            $data['debug_otp'] = $otp;
        }

        return $this->success($data, 'Profile updated. Please verify your phone number.');
    }
}
