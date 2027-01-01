<?php

namespace App\Http\Controllers\Resident;

use App\Http\Controllers\Controller;
use App\Models\Reservation;
use App\Models\Product;
use App\Services\NotificationService;
use App\Services\DeliveryService;
use App\Traits\ApiResponse;
use App\Models\SystemSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Support\Facades\Auth;

class ReservationController extends Controller
{
    use ApiResponse;

    protected $notificationService;
    protected $deliveryService;

    public function __construct(
        NotificationService $notificationService,
        DeliveryService $deliveryService
    ) {
        $this->notificationService = $notificationService;
        $this->deliveryService = $deliveryService;
    }

    /**
     * Update reservation status (Trader only).
     */
    public function updateStatus($id, Request $request): JsonResponse
    {
        $request->validate([
            'status' => 'required|in:ready,completed,cancelled',
        ]);

        $reservation = Reservation::findOrFail($id);
        $user = Auth::user();

        // Security check: Only the trader who owns the product can update status
        if ($reservation->trader_id !== $user->trader?->id) {
            return $this->error('Unauthorized. You cannot update this reservation.', 'UNAUTHORIZED', 403);
        }

        // Enforce valid forward status transitions
        $allowedTransitions = [
            'paid'      => ['ready', 'cancelled'],
            'ready'     => ['completed', 'cancelled'],
            'pending'   => ['cancelled'],
        ];
        $allowedNext = $allowedTransitions[$reservation->status] ?? [];
        if (!in_array($request->status, $allowedNext, true)) {
            return $this->error("Cannot change reservation status from '{$reservation->status}' to '{$request->status}'.", 'INVALID_TRANSITION', 422);
        }

        $updates = ['status' => $request->status];

        // Set picked_up_at timestamp when a reservation is marked as completed
        if ($request->status === 'completed') {
            $updates['picked_up_at'] = now();
        }

        $reservation->update($updates);

        // Trigger Notification
        $this->notificationService->notifyReservationUpdate(
            $reservation->resident, 
            $reservation, 
            $request->status
        );

        return $this->success($reservation, 'Reservation status updated successfully.');
    }

    /**
     * List reservations for the authenticated resident, with optional status filter.
     */
    public function index(Request $request): JsonResponse
    {
        $user = Auth::user();

        $query = Reservation::where('resident_id', $user->id)
            ->with(['trader', 'product'])
            ->latest();

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('status', $request->status);
        }

        $reservations = $query->paginate(15);

        return $this->success($reservations);
    }

    /**
     * List active drop points (optionally filtered by market).
     */
    public function dropPoints(Request $request): JsonResponse
    {
        $query = \App\Models\DeliveryDropPoint::where('is_active', true)->with('market:id,name,estate,latitude,longitude');
        if ($request->filled('market_id')) {
            $query->where('market_id', $request->integer('market_id'));
        }
        return $this->success($query->get());
    }

    /**
     * Server-only delivery quote: calculates distance from market coords & returns fee per basket per market.
     */
    public function quoteDelivery(Request $request): JsonResponse
    {
        $data = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.product_id' => 'required|exists:products,id',
            'items.*.quantity' => 'required|integer|min:1',
            'delivery_mode' => 'required|in:pickup,drop_point,na_rider,sasa',
            'delivery_latitude' => 'nullable|numeric|between:-90,90',
            'delivery_longitude' => 'nullable|numeric|between:-180,180',
            'drop_point_id' => 'nullable|integer|exists:delivery_drop_points,id',
        ]);

        $destLat = isset($data['delivery_latitude']) ? (float) $data['delivery_latitude'] : null;
        $destLng = isset($data['delivery_longitude']) ? (float) $data['delivery_longitude'] : null;

        $marketTotals = [];
        $marketsById = [];
        foreach ($data['items'] as $itemData) {
            $product = Product::with('trader.market')->findOrFail($itemData['product_id']);
            $market = $product->trader?->market;
            if (!$market) {
                continue;
            }
            $mId = $market->id;
            $marketsById[$mId] = $market;
            $marketTotals[$mId] = ($marketTotals[$mId] ?? 0.0) + ((float) $product->active_price * (int) $itemData['quantity']);
        }

        $baskets = [];
        $totalGoods = 0.0;
        $totalDeliveryFee = 0.0;
        $anyPickupOnly = false;
        $anyHighFee = false;

        foreach ($marketTotals as $mId => $goodsValue) {
            $quote = $this->deliveryService->calculateQuoteForMarket(
                $marketsById[$mId],
                $data['delivery_mode'],
                $destLat,
                $destLng,
                $goodsValue,
                $data['drop_point_id'] ?? null
            );
            $baskets[] = $quote;
            $totalGoods += $goodsValue;
            $totalDeliveryFee += $quote['delivery_fee'];
            if ($quote['pickup_only']) {
                $anyPickupOnly = true;
            }
            if ($quote['high_fee_warning']) {
                $anyHighFee = true;
            }
        }

        $serviceFeeAmount = (float) SystemSetting::get('resident_service_fee', 10.00);
        $serviceFeeThreshold = (float) SystemSetting::get('service_fee_threshold', 200.00);
        $serviceFee = $totalGoods > $serviceFeeThreshold ? $serviceFeeAmount : 0.0;

        return $this->success([
            'fee_version' => $this->deliveryService->getFeeVersion(),
            'goods_total' => round($totalGoods, 2),
            'service_fee' => round($serviceFee, 2),
            'delivery_fee' => round($totalDeliveryFee, 2),
            'grand_total' => round($totalGoods + $serviceFee + $totalDeliveryFee, 2),
            'pickup_only' => $anyPickupOnly,
            'high_fee_warning' => $anyHighFee,
            'high_fee_message' => $anyHighFee
                ? 'Delivery fee is more than half your goods value. You could switch to pickup, choose a drop point, or add more items.'
                : null,
            'baskets' => $baskets,
        ]);
    }

    /**
     * Create multiple reservations at once (Global Cart checkout).
     * Charges ONE server-calculated delivery fee per basket per market.
     */
    public function bulkStore(Request $request): JsonResponse
    {
        $request->validate([
            'items' => 'required|array|min:1|max:50',
            'items.*.product_id' => 'required|exists:products,id',
            'items.*.quantity' => 'required|integer|min:1|max:1000',
            'delivery_mode' => 'nullable|in:pickup,drop_point,na_rider,sasa',
            'delivery_option' => 'nullable|boolean',
            'drop_point_id' => 'nullable|integer|exists:delivery_drop_points,id',
            'delivery_address' => 'nullable|string|max:500',
            'delivery_landmark' => 'nullable|string|max:255',
            'delivery_mtaa' => 'nullable|string|max:100',
            'delivery_latitude' => 'nullable|numeric|between:-90,90',
            'delivery_longitude' => 'nullable|numeric|between:-180,180',
            'delivery_gps_accuracy_m' => 'nullable|numeric|min:0',
            'quoted_delivery_fee' => 'nullable|numeric|min:0',
            'fee_version' => 'nullable|integer',
        ]);

        $mode = $request->input('delivery_mode') ?: ($request->boolean('delivery_option') ? 'na_rider' : 'pickup');
        $isDelivery = $mode !== 'pickup';

        if (in_array($mode, ['na_rider', 'sasa'], true)) {
            if ($request->delivery_latitude === null || $request->delivery_longitude === null || !$request->filled('delivery_mtaa')) {
                return $this->error('Delivery neighborhood and GPS coordinates are required.', 'LOCATION_REQUIRED', 422);
            }
        }
        if ($mode === 'drop_point' && !$request->filled('drop_point_id')) {
            return $this->error('Please choose a drop point.', 'DROP_POINT_REQUIRED', 422);
        }

        // Pre-compute server-only quote per market basket
        $productsById = [];
        $marketGoodsTotals = [];
        $marketsById = [];
        $totalCartAmount = 0.0;

        foreach ($request->items as $itemData) {
            $product = Product::with('trader.market')->findOrFail($itemData['product_id']);
            $productsById[$product->id] = $product;
            $sub = (float) $product->active_price * (int) $itemData['quantity'];
            $totalCartAmount += $sub;
            $market = $product->trader?->market;
            if ($market) {
                $marketsById[$market->id] = $market;
                $marketGoodsTotals[$market->id] = ($marketGoodsTotals[$market->id] ?? 0.0) + $sub;
            }
        }

        $destLat = $request->delivery_latitude !== null ? (float) $request->delivery_latitude : null;
        $destLng = $request->delivery_longitude !== null ? (float) $request->delivery_longitude : null;
        $marketQuotes = [];
        $totalDeliveryFee = 0.0;

        foreach ($marketGoodsTotals as $mId => $goodsValue) {
            $q = $this->deliveryService->calculateQuoteForMarket(
                $marketsById[$mId],
                $mode,
                $destLat,
                $destLng,
                $goodsValue,
                $request->drop_point_id ? (int) $request->drop_point_id : null
            );
            if ($isDelivery && $q['pickup_only'] && in_array($mode, ['na_rider', 'sasa'], true)) {
                return $this->error(
                    "{$q['market_name']} is beyond the maximum delivery distance ({$q['max_delivery_distance_km']} km). Please choose pickup.",
                    'BEYOND_MAX_DISTANCE',
                    422
                );
            }
            $marketQuotes[$mId] = $q;
            $totalDeliveryFee += $q['delivery_fee'];
        }

        $currentFeeVersion = $this->deliveryService->getFeeVersion();
        if (
            $isDelivery &&
            $request->has('quoted_delivery_fee') &&
            $request->quoted_delivery_fee !== null &&
            abs((float) $request->quoted_delivery_fee - $totalDeliveryFee) > 0.01
        ) {
            $serviceFeeAmount = (float) SystemSetting::get('resident_service_fee', 10.00);
            $serviceFeeThreshold = (float) SystemSetting::get('service_fee_threshold', 200.00);
            $serviceFee = $totalCartAmount > $serviceFeeThreshold ? $serviceFeeAmount : 0.0;

            return response()->json([
                'success' => false,
                'code' => 'FEE_CHANGED',
                'message' => 'Delivery fees changed while you were checking out. Please review the new total before paying.',
                'data' => [
                    'old_delivery_fee' => round((float) $request->quoted_delivery_fee, 2),
                    'new_delivery_fee' => round($totalDeliveryFee, 2),
                    'goods_total' => round($totalCartAmount, 2),
                    'service_fee' => round($serviceFee, 2),
                    'grand_total' => round($totalCartAmount + $serviceFee + $totalDeliveryFee, 2),
                    'fee_version' => $currentFeeVersion,
                    'baskets' => array_values($marketQuotes),
                ],
            ], 409);
        }

        return DB::transaction(function () use ($request, $mode, $isDelivery, $productsById, $marketQuotes, $totalCartAmount, $currentFeeVersion) {
            $user = Auth::user();
            $createdReservations = [];
            $chargedMarkets = [];
            $basketGroupId = 'BKT-' . strtoupper(Str::random(8));

            $serviceFeeAmount = (float) SystemSetting::get('resident_service_fee', 10.00);
            $serviceFeeThreshold = (float) SystemSetting::get('service_fee_threshold', 200.00);
            $applyFee = $totalCartAmount > $serviceFeeThreshold;

            foreach ($request->items as $index => $itemData) {
                $product = Product::whereKey($itemData['product_id'])->lockForUpdate()->firstOrFail();

                if (!$product->is_active || $product->stock_status === 'out_of_stock') {
                    throw new \Exception("Product {$product->name} is not available.");
                }
                if ($product->stock_quantity !== null && $product->stock_quantity < $itemData['quantity']) {
                    throw new \Exception("Insufficient stock for {$product->name}.");
                }

                $code = 'SM-' . strtoupper(Str::random(6));
                while (Reservation::where('reservation_code', $code)->exists()) {
                    $code = 'SM-' . strtoupper(Str::random(6));
                }

                $currentServiceFee = ($index === 0 && $applyFee) ? $serviceFeeAmount : 0.00;
                $subtotal = (float) $product->active_price * (int) $itemData['quantity'];

                $mId = $product->trader?->market_id;
                $deliveryFee = 0.00;
                $distanceKm = null;
                if ($isDelivery && $mId && !isset($chargedMarkets[$mId]) && isset($marketQuotes[$mId])) {
                    $deliveryFee = (float) $marketQuotes[$mId]['delivery_fee'];
                    $distanceKm = $marketQuotes[$mId]['distance_km'];
                    $chargedMarkets[$mId] = true;
                }

                $totalAmount = $subtotal + $currentServiceFee + $deliveryFee;

                $reservation = Reservation::create([
                    'reservation_code' => $code,
                    'delivery_code' => $code,
                    'resident_id' => $user->id,
                    'trader_id' => $product->trader_id,
                    'product_id' => $product->id,
                    'quantity' => $itemData['quantity'],
                    'unit_price' => $product->active_price,
                    'service_fee' => $currentServiceFee,
                    'delivery_option' => $isDelivery,
                    'delivery_mode' => $mode,
                    'drop_point_id' => $mode === 'drop_point' ? $request->drop_point_id : null,
                    'delivery_status' => in_array($mode, ['na_rider', 'sasa'], true) ? 'pending_assignment' : ($mode === 'drop_point' ? 'drop_point_pending' : null),
                    'delivery_fee' => $deliveryFee,
                    'delivery_fee_version' => $currentFeeVersion,
                    'basket_group_id' => $basketGroupId,
                    'rider_fee' => $deliveryFee, // 100% to rider in demo
                    'system_delivery_fee' => 0.0,
                    'delivery_address' => $isDelivery ? ($request->delivery_address ?: $request->delivery_mtaa) : null,
                    'delivery_landmark' => $isDelivery ? $request->delivery_landmark : null,
                    'delivery_mtaa' => $isDelivery ? $request->delivery_mtaa : null,
                    'delivery_latitude' => $isDelivery ? $request->delivery_latitude : null,
                    'delivery_longitude' => $isDelivery ? $request->delivery_longitude : null,
                    'delivery_distance_km' => $distanceKm,
                    'delivery_gps_accuracy_m' => $request->delivery_gps_accuracy_m,
                    'delivery_image_url' => $isDelivery ? $user->default_delivery_image_url : null,
                    'total_amount' => $totalAmount,
                    'status' => 'pending',
                    'pickup_deadline' => now()->addHours(24),
                ]);

                if ($product->stock_quantity !== null) {
                    $product->stock_quantity -= $itemData['quantity'];
                    if ($product->stock_quantity <= 0) {
                        $product->stock_status = 'out_of_stock';
                        $product->stock_quantity = 0;
                    } elseif ($product->stock_quantity <= 5) {
                        $product->stock_status = 'low';
                    }
                    $product->save();
                }

                $product->increment('total_reservations');

                if ($product->trader && $product->trader->user) {
                    $this->notificationService->send(
                        $product->trader->user,
                        'New Reservation',
                        "New reservation for {$product->name} (Qty: {$itemData['quantity']})",
                        'reservation',
                        ['reservation_id' => $reservation->id]
                    );
                }

                $createdReservations[] = $reservation->load('product', 'trader');
            }

            return $this->success($createdReservations, 'Global cart reservations created successfully.', 201);
        });
    }

    /**
     * Customer action after 45-minute unassigned rider alert:
     * - wait: keep waiting for a rider
     * - collect: switch to stall pickup and record delivery fee as refund owed
     * - upgrade_sasa: upgrade order to Niletee Sasa and record fee difference to pay
     */
    public function unassignedAction(Request $request, Reservation $reservation): JsonResponse
    {
        $user = Auth::user();
        if ((int) $reservation->resident_id !== (int) $user->id) {
            return $this->error('Unauthorized.', 'UNAUTHORIZED', 403);
        }

        $data = $request->validate([
            'action' => 'required|in:wait,collect,upgrade_sasa',
        ]);

        return DB::transaction(function () use ($user, $reservation, $data) {
            $locked = Reservation::whereKey($reservation->getKey())->lockForUpdate()->firstOrFail();

            if ((int) $locked->resident_id !== (int) $user->id) {
                return $this->error('Unauthorized.', 'UNAUTHORIZED', 403);
            }

            if ($locked->delivery_rider_id !== null || $locked->delivery_status !== 'pending_assignment') {
                return $this->error('A rider has already accepted this job.', 'ALREADY_ASSIGNED', 422);
            }

            if ($data['action'] === 'wait') {
                $locked->update(['unassigned_alert_sent_at' => now()]);
                return $this->success($locked->fresh(), 'We will keep looking for an available rider.');
            }

            if ($data['action'] === 'collect') {
                $refund = (float) $locked->delivery_fee;
                $locked->update([
                    'delivery_option' => false,
                    'delivery_mode' => 'pickup',
                    'delivery_status' => null,
                    'refund_owed_amount' => $refund,
                ]);
                return $this->success($locked->fresh(), "Switched to stall pickup. KSh {$refund} recorded as refund owed.");
            }

        // upgrade_sasa
        $market = $reservation->trader?->market;
        if (!$market || $reservation->delivery_latitude === null || $reservation->delivery_longitude === null) {
            return $this->error('Market or delivery location missing for Sasa upgrade.', 'LOCATION_MISSING', 422);
        }

        $quote = $this->deliveryService->calculateQuoteForMarket(
            $market,
            'sasa',
            (float) $reservation->delivery_latitude,
            (float) $reservation->delivery_longitude,
            (float) $reservation->unit_price * (int) $reservation->quantity
        );
        if ($quote['pickup_only']) {
            return $this->error('Location is beyond maximum Sasa delivery distance.', 'BEYOND_MAX_DISTANCE', 422);
        }

        $diff = max(0.0, round($quote['delivery_fee'] - (float) $locked->delivery_fee, 2));
        $locked->update([
            'delivery_mode' => 'sasa',
            'sasa_upgrade_diff' => $diff,
            'delivery_fee' => $quote['delivery_fee'],
            'rider_fee' => $quote['delivery_fee'],
            'total_amount' => (float) $locked->total_amount + $diff,
            'delivery_fee_version' => $quote['fee_version'],
        ]);

        return $this->success([
            'reservation' => $locked->fresh(),
            'upgrade_diff' => $diff,
        ], "Upgraded to Niletee Sasa. Difference to pay: KSh {$diff}.");
        });
    }

    /**
     * Create a new reservation.
     */
    public function store(Request $request): JsonResponse
    {
        $request->validate([
            'product_id' => 'required|exists:products,id',
            'quantity' => 'required|integer|min:1|max:1000',
            'notes' => 'nullable|string|max:500',
            'delivery_option'    => 'nullable|boolean',
            'delivery_address'   => 'required_if:delivery_option,true|string|max:500',
            'delivery_mtaa'      => 'required_if:delivery_option,true|string|max:100',
            'delivery_latitude'  => 'required_if:delivery_option,true|numeric|between:-90,90',
            'delivery_longitude' => 'required_if:delivery_option,true|numeric|between:-180,180',
        ]);

        return DB::transaction(function () use ($request) {
            $product = Product::whereKey($request->product_id)->lockForUpdate()->firstOrFail();

            // 1. Check Product availability
            if (!$product->is_active || $product->stock_status === 'out_of_stock') {
                return $this->error('Product not currently available.', 'NOT_AVAILABLE', 422);
            }

            if ($product->stock_quantity !== null && $product->stock_quantity < $request->quantity) {
                return $this->error('Insufficient stock available.', 'INSUFFICIENT_STOCK', 422);
            }

            $user = Auth::user();
            
            // 2. Generate Unique Reservation Code
            $code = 'SM-' . strtoupper(Str::random(6));
            while (Reservation::where('reservation_code', $code)->exists()) {
                $code = 'SM-' . strtoupper(Str::random(6));
            }

            $serviceFeeAmount = SystemSetting::get('resident_service_fee', 10.00);
            $serviceFeeThreshold = SystemSetting::get('service_fee_threshold', 200.00);
            $subtotal = $product->active_price * $request->quantity;
            
            $serviceFee = ($subtotal > $serviceFeeThreshold) ? $serviceFeeAmount : 0.00;
            
            // Calculate dynamic delivery fee if requested
            $deliveryFee = 0.00;
            if ($request->delivery_option) {
                $product->load('trader.market');
                $traderLat = (float) ($product->trader->latitude ?? 0);
                $traderLng = (float) ($product->trader->longitude ?? 0);
                $marketLat = (float) ($product->trader->market?->latitude ?? 0);
                $marketLng = (float) ($product->trader->market?->longitude ?? 0);

                $hasTraderPin = $traderLat != 0.0 && $traderLng != 0.0;
                $pickupLat = $hasTraderPin ? $traderLat : $marketLat;
                $pickupLng = $hasTraderPin ? $traderLng : $marketLng;

                if ($pickupLat != 0.0 && $pickupLng != 0.0) {
                    $distance = $this->deliveryService->calculateDistance(
                        $pickupLat,
                        $pickupLng,
                        (float) $request->delivery_latitude,
                        (float) $request->delivery_longitude
                    );
                    $deliveryFee = $this->deliveryService->calculateDeliveryFee($distance, $subtotal);
                } else {
                    $deliveryFee = $this->deliveryService->calculateDeliveryFee(3.0, $subtotal);
                }
            }
            
            $totalAmount = $subtotal + $serviceFee + $deliveryFee;

            $riderFee = 0;
            $systemDeliveryFee = 0;
            if ($deliveryFee > 0) {
                $payouts = $this->deliveryService->calculatePayouts($deliveryFee);
                $riderFee = $payouts['riderShare'];
                $systemDeliveryFee = $payouts['platformCommission'];
            }

            // 3. Create Reservation
            $reservation = Reservation::create([
                'reservation_code' => $code,
                'resident_id' => $user->id,
                'trader_id' => $product->trader_id,
                'product_id' => $product->id,
                'quantity' => $request->quantity,
                'unit_price' => $product->active_price,
                'service_fee' => $serviceFee,
                'delivery_option' => (bool) $request->delivery_option,
                'delivery_status' => $request->delivery_option ? 'pending_assignment' : null,
                'delivery_fee' => $deliveryFee,
                'rider_fee' => $riderFee,
                'system_delivery_fee' => $systemDeliveryFee,
                'delivery_address'    => $request->delivery_option ? $request->delivery_address : null,
                'delivery_mtaa'       => $request->delivery_option ? $request->delivery_mtaa : null,
                'delivery_latitude'   => $request->delivery_option ? $request->delivery_latitude : null,
                'delivery_longitude' => $request->delivery_option ? $request->delivery_longitude : null,
                'delivery_image_url' => $request->delivery_option ? $user->default_delivery_image_url : null,
                'total_amount' => $totalAmount,
                'status' => 'pending',
                'notes' => $request->notes,
                'pickup_deadline' => now()->addHours(24), // Default 24h pickup window
            ]);

            // 4. Update Product Stock
            if ($product->stock_quantity !== null) {
                $product->stock_quantity -= $request->quantity;
                
                if ($product->stock_quantity <= 0) {
                    $product->stock_status = 'out_of_stock';
                    $product->stock_quantity = 0;
                } elseif ($product->stock_quantity <= 5) {
                    $product->stock_status = 'low';
                }
                
                $product->save();
            }

            // 5. Update Product Lifetime Reservations
            $product->increment('total_reservations');

            return $this->success($reservation, 'Reservation created successfully.', 201);
        });
    }

    /**
     * View details of a single reservation.
     */
    public function show(Reservation $reservation): JsonResponse
    {
        $user = Auth::user();
        
        if ($reservation->resident_id !== $user->id && $reservation->trader_id !== $user->trader?->id) {
            return $this->error('Unauthorized access.', 'UNAUTHORIZED', 403);
        }

        $reservation->load(['trader', 'product', 'resident', 'review', 'rider.riderProfile']);

        return $this->success($reservation);
    }

    /**
     * Return the pickup code for a reservation (resident-facing QR page).
     */
    public function pickupCode(Reservation $reservation): JsonResponse
    {
        $user = Auth::user();

        if ($reservation->resident_id !== $user->id) {
            return $this->error('Unauthorized.', 'UNAUTHORIZED', 403);
        }

        return $this->success([
            'reservation_code' => $reservation->reservation_code,
            'status'           => $reservation->status,
            'product'          => $reservation->product?->name,
            'trader'           => $reservation->trader?->business_name,
            'stall'            => $reservation->trader?->stall?->stall_number,
            'pickup_deadline'  => $reservation->pickup_deadline,
        ]);
    }

    /**
     * Resident cancels their own pending/paid reservation.
     */
    public function cancel(Reservation $reservation): JsonResponse
    {
        $user = Auth::user();

        if ($reservation->resident_id !== $user->id) {
            return $this->error('Unauthorized.', 'UNAUTHORIZED', 403);
        }

        if (!in_array($reservation->status, ['pending', 'paid'])) {
            return $this->error('Only pending or paid reservations can be cancelled.', 'CANNOT_CANCEL', 422);
        }

        return DB::transaction(function () use ($reservation, $user) {
            $locked = Reservation::whereKey($reservation->getKey())->lockForUpdate()->firstOrFail();

            if (!in_array($locked->status, ['pending', 'paid'], true)) {
                return $this->error('Only pending or paid reservations can be cancelled.', 'CANNOT_CANCEL', 422);
            }

            if ($locked->status === 'paid') {
                /** @var \App\Models\User $user */
                $wallet = $user->wallet()->lockForUpdate()->firstOrCreate(
                    ['user_id' => $user->id],
                    ['balance' => 0, 'currency' => 'KES']
                );

                $refundAmount = $locked->total_amount;
                $wallet->balance += $refundAmount;
                $wallet->save();

                \App\Models\WalletTransaction::create([
                    'wallet_id' => $wallet->id,
                    'amount' => $refundAmount,
                    'type' => 'refund',
                    'description' => "Refund for cancelled reservation {$locked->reservation_code}",
                    'reference_type' => 'reservation',
                    'reference_id' => $locked->id,
                    'status' => 'completed',
                    'balance_after' => $wallet->balance,
                ]);
            }

            $locked->update(['status' => 'cancelled']);

            // Restore stock if quantity was tracked
            if ($locked->product && $locked->product->stock_quantity !== null) {
                $locked->product->increment('stock_quantity', $locked->quantity);
                if ($locked->product->stock_status === 'out_of_stock') {
                    $locked->product->update(['stock_status' => 'low']);
                }
            }

            return $this->success($locked, 'Reservation cancelled successfully.');
        });
    }
}
