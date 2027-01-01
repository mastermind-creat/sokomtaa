<?php

namespace App\Http\Controllers\Monetization;

use App\Http\Controllers\Controller;
use App\Models\MonetizationCampaign;
use App\Models\MonetizationPlan;
use App\Models\Product;
use App\Models\Trader;
use App\Models\Wallet;
use App\Models\WalletTransaction;
use App\Services\MpesaService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class MonetizationController extends Controller
{
    public function publicPlans(Request $request)
    {
        $query = MonetizationPlan::where('is_active', true)->orderBy('sort_order')->orderBy('price_kes');
        if ($request->filled('type')) {
            $query->where('type', $request->string('type')->toString());
        }
        return response()->json([
            'success' => true,
            'message' => 'OK',
            'data' => $query->get(),
        ]);
    }

    public function activeAds(Request $request)
    {
        $now = now();
        MonetizationCampaign::where('status', 'active')
            ->where('ends_at', '<', $now)
            ->update(['status' => 'expired']);

        $query = MonetizationCampaign::with(['product.category', 'trader.market'])
            ->where('status', 'active')
            ->whereIn('plan_type', ['product_ad', 'category_spotlight'])
            ->where('starts_at', '<=', $now)
            ->where('ends_at', '>=', $now)
            ->orderByDesc('created_at');

        if ($request->filled('category_id')) {
            $catId = (int) $request->input('category_id');
            $query->where(function ($q) use ($catId) {
                $q->where('category_id', $catId)
                    ->orWhereHas('product', fn ($pq) => $pq->where('category_id', $catId));
            });
        }

        $limit = max(1, min(20, (int) $request->input('limit', 8)));
        $ads = $query->limit($limit)->get();

        return response()->json([
            'success' => true,
            'message' => 'OK',
            'data' => $ads,
        ]);
    }

    public function recordImpression(MonetizationCampaign $campaign)
    {
        if ($campaign->status === 'active') {
            $campaign->increment('impressions');
        }
        return response()->json(['success' => true, 'data' => ['impressions' => $campaign->impressions]]);
    }

    public function recordClick(MonetizationCampaign $campaign)
    {
        if ($campaign->status === 'active') {
            $campaign->increment('clicks');
        }
        return response()->json(['success' => true, 'data' => ['clicks' => $campaign->clicks]]);
    }

    public function myCampaigns(Request $request)
    {
        $user = $request->user();
        $trader = Trader::where('user_id', $user->id)->first();
        if (!$trader) {
            return response()->json(['success' => true, 'data' => ['campaigns' => [], 'storefront_priority_until' => null, 'verified_badge_until' => null]]);
        }

        MonetizationCampaign::where('trader_id', $trader->id)
            ->where('status', 'active')
            ->where('ends_at', '<', now())
            ->update(['status' => 'expired']);

        $campaigns = MonetizationCampaign::with(['product', 'plan'])
            ->where('trader_id', $trader->id)
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'success' => true,
            'data' => [
                'campaigns' => $campaigns,
                'storefront_priority_until' => $trader->storefront_priority_until,
                'verified_badge_until' => $trader->verified_badge_until,
            ],
        ]);
    }

    public function purchase(Request $request, MpesaService $mpesa)
    {
        $validated = $request->validate([
            'plan_id' => 'required|integer|exists:monetization_plans,id',
            'product_id' => 'nullable|integer|exists:products,id',
            'category_id' => 'nullable|integer|exists:categories,id',
            'tagline' => 'nullable|string|max:140',
            'payment_method' => 'required|in:mpesa,wallet',
            'phone' => 'nullable|string|max:20',
        ]);

        $user = $request->user();
        $trader = Trader::where('user_id', $user->id)->first();
        if (!$trader) {
            return response()->json(['success' => false, 'message' => 'Set up your trader stall profile before purchasing promotions.'], 422);
        }

        // Price and duration come exclusively from the database — never from the client.
        $plan = MonetizationPlan::where('id', $validated['plan_id'])->where('is_active', true)->first();
        if (!$plan) {
            return response()->json(['success' => false, 'message' => 'Selected promotion plan is no longer available.'], 422);
        }

        $product = null;
        if (in_array($plan->type, ['product_ad', 'category_spotlight'], true)) {
            if (empty($validated['product_id'])) {
                return response()->json(['success' => false, 'message' => 'Select a product to promote with this plan.'], 422);
            }
            $product = Product::find($validated['product_id']);
            if (!$product || (int) $product->trader_id !== (int) $trader->id) {
                return response()->json(['success' => false, 'message' => 'You can only promote products from your own stall.'], 403);
            }
        }

        $price = (float) $plan->price_kes;
        $startsAt = now();
        $endsAt = now()->addHours((int) $plan->duration_hours);
        $title = $product ? $product->name : $trader->business_name;

        if ($validated['payment_method'] === 'wallet') {
            $result = DB::transaction(function () use ($user, $trader, $plan, $product, $validated, $price, $startsAt, $endsAt, $title) {
                $wallet = Wallet::where('trader_id', $trader->id)->lockForUpdate()->first();
                if (!$wallet || (float) $wallet->balance < $price) {
                    return null;
                }
                $newBalance = round((float) $wallet->balance - $price, 2);
                $wallet->balance = $newBalance;
                $wallet->save();

                $ref = 'WAL-AD-' . strtoupper(Str::random(8));
                WalletTransaction::create([
                    'wallet_id' => $wallet->id,
                    'type' => 'debit',
                    'amount' => $price,
                    'balance_after' => $newBalance,
                    'description' => 'Promotion: ' . $plan->name . ' (' . $title . ')',
                    'reference' => $ref,
                    'status' => 'completed',
                ]);

                $campaign = MonetizationCampaign::create([
                    'trader_id' => $trader->id,
                    'user_id' => $user->id,
                    'product_id' => $product?->id,
                    'category_id' => $validated['category_id'] ?? $product?->category_id,
                    'plan_id' => $plan->id,
                    'plan_type' => $plan->type,
                    'plan_name' => $plan->name,
                    'title' => $title,
                    'tagline' => $validated['tagline'] ?? null,
                    'amount_paid_kes' => $price,
                    'payment_method' => 'wallet',
                    'payment_ref' => $ref,
                    'status' => 'active',
                    'starts_at' => $startsAt,
                    'ends_at' => $endsAt,
                    'quota_total' => $plan->quota_units,
                    'quota_used' => $plan->type === 'sms_blast' ? min((int) $plan->quota_units, 100) : 0,
                ]);

                $this->applyEntitlement($trader, $product, $plan, $endsAt);
                return $campaign;
            });

            if (!$result) {
                return response()->json(['success' => false, 'message' => 'Insufficient wallet balance. Choose M-Pesa or top up your wallet first.'], 422);
            }

            return response()->json([
                'success' => true,
                'message' => 'Promotion activated using wallet balance.',
                'data' => $result,
            ], 201);
        }

        // M-Pesa STK Push path
        $phone = trim((string) ($validated['phone'] ?? $user->phone ?? ''));
        if (!$phone) {
            return response()->json(['success' => false, 'message' => 'Phone number is required for M-Pesa payment.'], 422);
        }

        $ref = 'PROMO-' . $trader->id . '-' . strtoupper(Str::random(5));
        $stkResponse = $mpesa->stkPush($phone, $price, $ref, 'Soko Mtaa ' . $plan->name);
        $checkoutId = $stkResponse['CheckoutRequestID'] ?? ('STK-' . Str::random(10));

        $campaign = MonetizationCampaign::create([
            'trader_id' => $trader->id,
            'user_id' => $user->id,
            'product_id' => $product?->id,
            'category_id' => $validated['category_id'] ?? $product?->category_id,
            'plan_id' => $plan->id,
            'plan_type' => $plan->type,
            'plan_name' => $plan->name,
            'title' => $title,
            'tagline' => $validated['tagline'] ?? null,
            'amount_paid_kes' => $price,
            'payment_method' => 'mpesa',
            'payment_ref' => $checkoutId,
            'status' => 'pending_payment',
            'starts_at' => $startsAt,
            'ends_at' => $endsAt,
            'quota_total' => $plan->quota_units,
            'quota_used' => 0,
        ]);

        return response()->json([
            'success' => true,
            'message' => 'M-Pesa STK push sent. Enter your PIN to activate the promotion.',
            'data' => [
                'campaign' => $campaign,
                'checkout_request_id' => $checkoutId,
            ],
        ], 201);
    }

    private function applyEntitlement(Trader $trader, ?Product $product, MonetizationPlan $plan, $endsAt): void
    {
        if (in_array($plan->type, ['product_ad', 'category_spotlight'], true) && $product) {
            $product->update([
                'is_boosted' => true,
                'boosted_until' => $endsAt,
            ]);
        } elseif ($plan->type === 'storefront_priority') {
            $current = $trader->storefront_priority_until;
            $base = ($current && $current->isFuture()) ? $current->copy() : now();
            $trader->storefront_priority_until = $base->addHours((int) $plan->duration_hours);
            $trader->save();
        } elseif ($plan->type === 'verified_badge') {
            $current = $trader->verified_badge_until;
            $base = ($current && $current->isFuture()) ? $current->copy() : now();
            $trader->verified_badge_until = $base->addHours((int) $plan->duration_hours);
            $trader->save();
        }
    }
}
