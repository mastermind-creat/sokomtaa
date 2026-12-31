<?php

namespace App\Http\Controllers\Trader;

use App\Http\Controllers\Controller;
use App\Models\Reservation;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class TraderReservationController extends Controller
{
    use ApiResponse;

    /**
     * List reservations for the authenticated trader, optionally filtered by status.
     */
    public function index(Request $request): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        if (!$user->trader) {
            return $this->error('User is not a trader.', 'NOT_TRADER', 403);
        }

        $traderId = $user->trader->id;
        $query = Reservation::where('trader_id', $traderId)
            ->with(['resident:id,name,phone', 'product:id,name,unit,image_url'])
            ->latest();

        if ($request->has('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        $reservations = $query->paginate(20);

        // Append trader_amount: what the trader earns (excludes resident service fee)
        $reservations->getCollection()->transform(function ($r) {
            $r->trader_amount = (float) $r->unit_price * $r->quantity;
            return $r;
        });

        return $this->success($reservations);
    }

    /**
     * Get the 5 most recent active reservations for the dashboard.
     */
    public function recent(): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        if (!$user->trader) {
            return $this->error('User is not a trader.', 'NOT_TRADER', 403);
        }

        $traderId = $user->trader->id;
        
        $recent = Reservation::where('trader_id', $traderId)
            ->whereIn('status', ['pending', 'paid', 'ready'])
            ->with(['resident:id,name,phone', 'product:id,name,unit,image_url'])
            ->latest()
            ->limit(5)
            ->get()
            ->map(function ($r) {
                $r->trader_amount = (float) $r->unit_price * $r->quantity;
                return $r;
            });

        return $this->success($recent);
    }

    /**
     * Quick stats for the trader's order dashboard.
     */
    public function stats(): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        if (!$user->trader) {
            return $this->error('User is not a trader.', 'NOT_TRADER', 403);
        }

        $traderId = $user->trader->id;

        $stats = [
            'pending'              => Reservation::where('trader_id', $traderId)->where('status', 'pending')->count(),
            'paid'                 => Reservation::where('trader_id', $traderId)->where('status', 'paid')->count(),
            'ready'                => Reservation::where('trader_id', $traderId)->where('status', 'ready')->count(),
            'completed_this_week'  => Reservation::where('trader_id', $traderId)
                ->where('status', 'completed')
                ->where(function ($q) {
                    // Count completions this week — fall back to updated_at if picked_up_at is null
                    $q->whereBetween('picked_up_at', [now()->startOfWeek(), now()->endOfWeek()])
                      ->orWhere(function ($q2) {
                          $q2->whereNull('picked_up_at')
                             ->whereBetween('updated_at', [now()->startOfWeek(), now()->endOfWeek()]);
                      });
                })
                ->count(),
        ];

        return $this->success($stats);
    }

    /**
     * Mark a paid reservation as ready so it appears on the delivery job board.
     */
    public function markAsReady(Reservation $reservation): JsonResponse
    {
        /** @var \App\Models\User $user */
        $user = Auth::user();

        if (!$user->trader || (int) $reservation->trader_id !== (int) $user->trader->id) {
            return $this->error('Unauthorized to update this reservation.', 'UNAUTHORIZED', 403);
        }

        if ($reservation->status !== 'paid') {
            return $this->error('Only paid reservations can be marked ready.', 'INVALID_STATUS', 422);
        }

        $reservation->update([
            'status' => 'ready',
            'ready_at' => now(),
        ]);

        return $this->success($reservation->fresh(), 'Order marked ready.');
    }
}
