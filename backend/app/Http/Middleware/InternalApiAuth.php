<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class InternalApiAuth
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $secret = (string) config('services.internal_api_secret', env('INTERNAL_API_SECRET', ''));
        $provided = (string) $request->header('X-Internal-Secret', '');

        if ($secret === '' || !hash_equals($secret, $provided)) {
            return response()->json(['message' => 'Unauthorized. Invalid internal secret.'], 401);
        }

        return $next($request);
    }
}
