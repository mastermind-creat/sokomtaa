<?php

namespace App\Http\Controllers\Delivery;

use App\Http\Controllers\Controller;
use App\Models\DeliveryFeeBand;
use App\Models\DeliveryProfile;
use App\Models\DeliverySetting;
use App\Models\DeliveryTransaction;
use App\Models\Reservation;
use App\Services\DeliveryService;
use App\Services\NotificationService;
use App\Services\TalkSasaService;
use App\Traits\ApiResponse;
use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

class DeliveryController extends Controller
{
    use ApiResponse;

    protected DeliveryService $deliveryService;
    protected NotificationService $notificationService;
    protected TalkSasaService $smsService;

    public function __construct(
        DeliveryService $deliveryService,
        NotificationService $notificationService,
        TalkSasaService $smsService
    ) {
        $this->deliveryService = $deliveryService;
        $this->notificationService = $notificationService;
        $this->smsService = $smsService;
    }

    /**
     * Public read-only delivery fee bands from the database (zero hardcoded fees).
     */
    public function publicBands(): JsonResponse
    {
        $bandModels = DeliveryFeeBand::orderBy('min_km')->get();
        $bands = $bandModels->map(fn ($b) => [
            'id' => $b->id,
            'min_km' => (float) $b->min_km,
            'max_km' => (float) $b->max_km,
            'drop_point_fee' => (float) $b->drop_point_fee,
            'na_rider_fee' => (float) $b->na_rider_fee,
            'sasa_fee' => (float) $b->sasa_fee,
        ])->values();

        return $this->success([
            'bands' => $bands,
            'max_delivery_distance_km' => $this->deliveryService->getMaxDeliveryDistanceKm($bandModels),
            'fee_version' => $this->deliveryService->getFeeVersion(),
        ], 'Delivery fee bands retrieved.');
    }

    /**
     * Public job board for eligible paid & ready orders.
     * STRICT PRIVACY: Exposes ONLY general area (delivery_mtaa), distance, mode, and fee before acceptance.
     */
    public function ordersPool(Request $request): JsonResponse
    {
        $this->deliveryService->releaseStaleJobs();
        $this->deliveryService->flagUnassignedAlerts();

        $orders = Reservation::where('delivery_option', true)
            ->whereIn('delivery_mode', ['na_rider', 'sasa'])
            ->where('delivery_status', 'pending_assignment')
            ->whereNull('delivery_rider_id')
            ->where('status', 'ready')
            ->with(['trader.market', 'product'])
            ->latest('ready_at')
            ->get()
            ->map(fn ($r) => $this->deliveryService->serializeForJobBoard($r))
            ->values();

        return $this->success($orders, 'Available delivery jobs retrieved.');
    }

    /**
     * "I'm heading to...": match na_rider orders adding no more than heading_detour_km detour.
     */
    public function headingTo(Request $request): JsonResponse
    {
        $data = $request->validate([
            'current_lat' => 'required|numeric|between:-90,90',
            'current_lng' => 'required|numeric|between:-180,180',
            'dest_lat' => 'required|numeric|between:-90,90',
            'dest_lng' => 'required|numeric|between:-180,180',
        ]);

        $this->deliveryService->releaseStaleJobs();
        $detourLimitKm = DeliverySetting::getFloat('heading_detour_km', 1.0);
        $directDist = $this->deliveryService->calculateDistance(
            (float) $data['current_lat'],
            (float) $data['current_lng'],
            (float) $data['dest_lat'],
            (float) $data['dest_lng']
        );

        $orders = Reservation::where('delivery_option', true)
            ->where('delivery_mode', 'na_rider')
            ->where('delivery_status', 'pending_assignment')
            ->whereNull('delivery_rider_id')
            ->where('status', 'ready')
            ->with(['trader.market', 'product'])
            ->get()
            ->map(function ($r) use ($data, $directDist) {
                $mLat = (float) ($r->trader?->market?->latitude ?? 0);
                $mLng = (float) ($r->trader?->market?->longitude ?? 0);
                $cLat = (float) ($r->delivery_latitude ?? 0);
                $cLng = (float) ($r->delivery_longitude ?? 0);
                if ($mLat == 0.0 || $cLat == 0.0) {
                    return null;
                }
                $via = $this->deliveryService->calculateDistance((float) $data['current_lat'], (float) $data['current_lng'], $mLat, $mLng)
                    + $this->deliveryService->calculateDistance($mLat, $mLng, $cLat, $cLng)
                    + $this->deliveryService->calculateDistance($cLat, $cLng, (float) $data['dest_lat'], (float) $data['dest_lng']);
                $detour = round(max(0.0, $via - $directDist), 2);
                $payload = $this->deliveryService->serializeForJobBoard($r);
                $payload['detour_km'] = $detour;
                return $payload;
            })
            ->filter(fn ($row) => $row !== null && $row['detour_km'] <= $detourLimitKm)
            ->sortBy('detour_km')
            ->values();

        return $this->success([
            'detour_limit_km' => $detourLimitKm,
            'jobs' => $orders,
        ], 'Heading-to matches retrieved.');
    }

    /**
     * Atomically accept a single delivery order (first to accept wins).
     */
    public function acceptOrder($id): JsonResponse
    {
        $user = Auth::user();
        $profile = DeliveryProfile::where('user_id', $user->id)->firstOrFail();

        try {
            $reservation = DB::transaction(function () use ($id, $user, $profile) {
                $this->deliveryService->releaseStaleJobs();

                $order = Reservation::where('id', $id)
                    ->with(['trader.market', 'resident'])
                    ->lockForUpdate()
                    ->firstOrFail();

                $activeOrders = Reservation::where('delivery_rider_id', $user->id)
                    ->whereIn('delivery_status', ['assigned', 'picked_up', 'in_transit'])
                    ->lockForUpdate()
                    ->get();

                $check = $this->deliveryService->canRiderAccept($profile, $order, $activeOrders);
                if (!$check['ok']) {
                    throw new \DomainException($check['reason']);
                }

                $updated = Reservation::where('id', $order->id)
                    ->whereNull('delivery_rider_id')
                    ->where('delivery_status', 'pending_assignment')
                    ->update([
                        'delivery_rider_id' => $user->id,
                        'delivery_status' => 'assigned',
                        'assigned_at' => now(),
                    ]);

                if ($updated === 0) {
                    throw new \DomainException('This job was just taken by another rider.');
                }

                return $order->fresh()->load(['trader.market', 'product', 'resident:id,name,phone']);
            });

            if ($reservation->resident) {
                $this->notificationService->send(
                    $reservation->resident,
                    'Delivery Assigned',
                    "Your order is assigned to rider {$user->name}. They will collect it shortly.",
                    'delivery',
                    ['reservation_id' => $reservation->id]
                );
            }

            return $this->success($reservation, 'Order accepted successfully.');
        } catch (\DomainException $e) {
            return $this->error($e->getMessage(), 'ACCEPT_REJECTED', 422);
        }
    }

    /**
     * Atomically accept multiple jobs at once, respecting load limits & Sasa exclusivity.
     */
    public function acceptBatch(Request $request): JsonResponse
    {
        $data = $request->validate([
            'order_ids' => 'required|array|min:1',
            'order_ids.*' => 'integer|exists:reservations,id',
        ]);

        $user = Auth::user();
        $profile = DeliveryProfile::where('user_id', $user->id)->firstOrFail();

        try {
            $accepted = DB::transaction(function () use ($data, $user, $profile) {
                $this->deliveryService->releaseStaleJobs();

                $activeOrders = Reservation::where('delivery_rider_id', $user->id)
                    ->whereIn('delivery_status', ['assigned', 'picked_up', 'in_transit'])
                    ->lockForUpdate()
                    ->get();

                $orders = Reservation::whereIn('id', $data['order_ids'])
                    ->with(['trader.market', 'product', 'resident:id,name,phone'])
                    ->lockForUpdate()
                    ->get();

                $claimed = collect();
                foreach ($orders as $order) {
                    $check = $this->deliveryService->canRiderAccept(
                        $profile,
                        $order,
                        $activeOrders->concat($claimed),
                        0
                    );
                    if (!$check['ok']) {
                        throw new \DomainException($check['reason']);
                    }

                    $updated = Reservation::where('id', $order->id)
                        ->whereNull('delivery_rider_id')
                        ->where('delivery_status', 'pending_assignment')
                        ->update([
                            'delivery_rider_id' => $user->id,
                            'delivery_status' => 'assigned',
                            'assigned_at' => now(),
                        ]);

                    if ($updated === 0) {
                        throw new \DomainException('One of the selected jobs was already accepted by another rider.');
                    }
                    $claimed->push($order->fresh()->load(['trader.market', 'product', 'resident:id,name,phone']));
                }

                return $claimed;
            });

            return $this->success($accepted, count($accepted) . ' jobs accepted.');
        } catch (\DomainException $e) {
            return $this->error($e->getMessage(), 'BATCH_ACCEPT_REJECTED', 422);
        }
    }

    public function pickupOrder($id): JsonResponse
    {
        $reservation = Reservation::findOrFail($id);
        $user = Auth::user();

        if ($reservation->delivery_rider_id !== $user->id) {
            return $this->error('You are not the assigned rider for this delivery.', 'UNAUTHORIZED', 403);
        }
        if ($reservation->delivery_status !== 'assigned') {
            return $this->error('Order must be assigned before collecting.', 'INVALID_STATUS', 422);
        }

        $reservation->update([
            'delivery_status' => 'picked_up',
            'collected_at' => now(),
        ]);

        if ($reservation->resident) {
            $this->notificationService->send(
                $reservation->resident,
                'Package Collected',
                "Rider {$user->name} has collected your order and is on the way.",
                'delivery',
                ['reservation_id' => $reservation->id]
            );
        }

        return $this->success($reservation->fresh(), 'Order marked as collected.');
    }

    public function notifyArrival($id): JsonResponse
    {
        $reservation = Reservation::findOrFail($id);
        $user = Auth::user();

        if ($reservation->delivery_rider_id !== $user->id) {
            return $this->error('You are not the assigned rider for this delivery.', 'UNAUTHORIZED', 403);
        }

        if ($reservation->resident) {
            $this->notificationService->send(
                $reservation->resident,
                'Rider Arrived!',
                "Rider {$user->name} has arrived with your package. Share your delivery code to complete.",
                'delivery',
                ['reservation_id' => $reservation->id]
            );

            $smsMessage = "Soko Mtaa: Rider {$user->name} has arrived with your order. Give your delivery code to complete: {$reservation->reservation_code}";
            $this->smsService->sendSms($reservation->resident->phone, $smsMessage);
        }

        return $this->success(null, 'Arrival alerts sent.');
    }

    public function completeDelivery(Request $request, $id): JsonResponse
    {
        $request->validate([
            'pickup_code' => 'required|string',
        ]);

        $reservation = Reservation::findOrFail($id);
        $user = Auth::user();

        if ($reservation->delivery_rider_id !== $user->id) {
            return $this->error('You are not the assigned rider for this delivery.', 'UNAUTHORIZED', 403);
        }

        $entered = strtoupper(trim($request->pickup_code));
        $expectedResCode = strtoupper((string) $reservation->reservation_code);
        $expectedDeliveryCode = strtoupper((string) ($reservation->delivery_code ?: ''));

        if ($entered !== $expectedResCode && ($expectedDeliveryCode === '' || $entered !== $expectedDeliveryCode)) {
            return $this->error('The delivery code is incorrect. Please check with the customer.', 'INVALID_CODE', 422);
        }

        try {
            if ($reservation->delivery_status === 'picked_up') {
                $reservation->update(['delivery_status' => 'in_transit']);
            }
            $this->deliveryService->executeDeliveryPayout($reservation);

            return $this->success($reservation->fresh(), 'Delivery completed and 100% of fee credited.');
        } catch (Exception $e) {
            return $this->error('Failed to complete delivery: ' . $e->getMessage(), 'PAYOUT_FAILED', 500);
        }
    }

    public function stats(): JsonResponse
    {
        $this->deliveryService->releaseStaleJobs();
        $this->deliveryService->flagUnassignedAlerts();

        $user = Auth::user();
        $profile = DeliveryProfile::where('user_id', $user->id)->firstOrFail();

        $completedCount = Reservation::where('delivery_rider_id', $user->id)
            ->where('delivery_status', 'delivered')
            ->count();

        $activeOrders = Reservation::where('delivery_rider_id', $user->id)
            ->whereIn('delivery_status', ['assigned', 'picked_up', 'in_transit'])
            ->with(['trader.market', 'product', 'resident:id,name,phone'])
            ->latest('assigned_at')
            ->get();

        $transactions = DeliveryTransaction::where('user_id', $user->id)
            ->with('reservation.product')
            ->latest()
            ->limit(20)
            ->get();

        $todayEarnings = DeliveryTransaction::where('user_id', $user->id)
            ->whereDate('created_at', today())
            ->sum('amount');

        $suggestedStops = $this->deliveryService->suggestStopOrder(
            $activeOrders,
            $profile->latitude !== null ? (float) $profile->latitude : null,
            $profile->longitude !== null ? (float) $profile->longitude : null
        );

        return $this->success([
            'profile' => $profile,
            'completed_deliveries' => $completedCount,
            'active_deliveries' => $activeOrders->count(),
            'load_limit' => $this->deliveryService->getRiderLoadLimit($profile),
            'range_km' => $this->deliveryService->getRiderRangeKm($profile),
            'is_new_rider' => $this->deliveryService->isNewRider($profile),
            'new_rider_value_limit' => DeliverySetting::getFloat('new_rider_value_limit', 1000.0),
            'recent_transactions' => $transactions,
            'active_orders' => $activeOrders,
            'suggested_stops' => $suggestedStops,
            'today_earnings' => (float) $todayEarnings,
        ], 'Rider stats retrieved.');
    }

    public function toggleAvailability(): JsonResponse
    {
        $user = Auth::user();
        $profile = DeliveryProfile::where('user_id', $user->id)->firstOrFail();

        if ($profile->is_suspended && !$profile->is_available) {
            return $this->error('Suspended riders cannot go online.', 'RIDER_SUSPENDED', 403);
        }

        $profile->update(['is_available' => !$profile->is_available]);

        return $this->success($profile, 'Availability updated.');
    }

    public function updateLocation(Request $request): JsonResponse
    {
        $data = $request->validate([
            'latitude' => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
        ]);

        $user = Auth::user();
        $profile = DeliveryProfile::where('user_id', $user->id)->firstOrFail();
        $profile->update($data);

        return $this->success($profile, 'Location updated.');
    }

    /**
     * Strictly privacy-stripped job board (never exposes exact address, coords, landmark, phone, or delivery code).
     */
    public function pendingShipments(): JsonResponse
    {
        return $this->ordersPool(request());
    }

    /**
     * Submit KYC documents with local referee; boda riders must also provide licence, insurance, helmet & reflector details.
     */
    public function submitKyc(Request $request): JsonResponse
    {
        $vehicleType = strtolower((string) $request->input('vehicle_type', 'foot'));
        $rules = [
            'vehicle_type' => 'required|in:foot,bicycle,boda',
            'id_front_url' => 'required|string',
            'id_back_url' => 'required|string',
            'face_verification_url' => 'required|string',
            'referee_name' => 'required|string|max:120',
            'referee_phone' => 'required|string|max:30',
            'has_helmet' => 'nullable|boolean',
            'has_reflector' => 'nullable|boolean',
        ];

        if ($vehicleType === 'boda') {
            $rules['license_number'] = 'required|string|max:50';
            $rules['license_plate'] = 'required|string|max:20';
            $rules['license_image_url'] = 'required|string';
            $rules['insurance_number'] = 'required|string|max:60';
            $rules['insurance_expiry'] = 'required|date';
            $rules['has_helmet'] = 'required|accepted';
            $rules['has_reflector'] = 'required|accepted';
        }

        $validated = $request->validate($rules);

        $user = Auth::user();
        $profile = DeliveryProfile::where('user_id', $user->id)->firstOrFail();

        if ($profile->verification_status === 'verified') {
            return $this->error('Your account is already verified.', 'ALREADY_VERIFIED', 422);
        }

        $profile->update([
            'vehicle_type' => $vehicleType,
            'id_document_url' => $request->id_document_url ?? $validated['id_front_url'],
            'id_front_url' => $validated['id_front_url'],
            'id_back_url' => $validated['id_back_url'],
            'face_verification_url' => $validated['face_verification_url'],
            'license_image_url' => $request->license_image_url,
            'license_plate' => $request->license_plate,
            'license_number' => $request->license_number,
            'insurance_number' => $request->insurance_number,
            'insurance_expiry' => $request->insurance_expiry,
            'has_helmet' => (bool) $request->boolean('has_helmet'),
            'has_reflector' => (bool) $request->boolean('has_reflector'),
            'referee_name' => $validated['referee_name'],
            'referee_phone' => $validated['referee_phone'],
            'verification_status' => 'pending',
            'kyc_submitted_at' => now(),
        ]);

        return $this->success($profile->fresh(), 'KYC documents submitted. An admin will review your application.');
    }

    public function profile(): JsonResponse
    {
        $user = Auth::user();
        $profile = DeliveryProfile::where('user_id', $user->id)->firstOrFail();
        return $this->success($profile, 'Rider profile retrieved.');
    }
}
