<?php

namespace App\Services;

use App\Models\DeliveryDropPoint;
use App\Models\DeliveryFeeBand;
use App\Models\DeliveryProfile;
use App\Models\DeliverySetting;
use App\Models\DeliveryTransaction;
use App\Models\Market;
use App\Models\Reservation;
use Exception;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class DeliveryService
{
    public const VALID_MODES = ['pickup', 'drop_point', 'na_rider', 'sasa'];

    /**
     * Straight-line Haversine distance in km (fallback when routing API is unavailable).
     */
    public function calculateDistance(float $lat1, float $lng1, float $lat2, float $lng2): float
    {
        $earthRadius = 6371.0;

        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) * sin($dLat / 2) +
             cos(deg2rad($lat1)) * cos(deg2rad($lat2)) *
             sin($dLng / 2) * sin($dLng / 2);

        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return round($earthRadius * $c, 2);
    }

    /**
     * Read all editable delivery settings from the database (no hardcoded checkout fees).
     */
    public function getSettingsMap(): array
    {
        $defaults = [
            'foot_range_km' => 1.0,
            'bicycle_range_km' => 3.0,
            'boda_range_km' => 5.0,
            'foot_load_limit' => 2,
            'bicycle_load_limit' => 3,
            'boda_load_limit' => 5,
            'heading_detour_km' => 1.0,
            'collect_timeout_minutes' => 15,
            'ready_wait_alert_minutes' => 45,
            'new_rider_value_limit' => 1000.0,
            'new_rider_min_completed' => 5,
            'fee_version' => 1,
        ];

        $rows = DeliverySetting::all()->pluck('value', 'key');
        $map = [];
        foreach ($defaults as $key => $fallback) {
            $map[$key] = $rows->has($key) ? (float) $rows->get($key) : $fallback;
        }
        return $map;
    }

    public function getFeeVersion(): int
    {
        return DeliverySetting::getInt('fee_version', 1);
    }

    public function bumpFeeVersion(int $adminId): int
    {
        $current = $this->getFeeVersion();
        $next = $current + 1;
        DeliverySetting::updateOrCreate(
            ['key' => 'fee_version'],
            ['value' => (string) $next, 'label' => 'Current Delivery Fee Version', 'updated_by' => $adminId]
        );
        return $next;
    }

    /**
     * Validate a full set of distance bands:
     * - Must have at least 1 band
     * - No blank or negative values
     * - min_km < max_km for every band
     * - First band must start at 0
     * - No gaps and no overlaps between consecutive bands
     *
     * @throws InvalidArgumentException
     */
    public function validateBands(array $bands): array
    {
        if (count($bands) === 0) {
            throw new InvalidArgumentException('At least one distance band is required.');
        }

        $normalized = [];
        foreach ($bands as $idx => $band) {
            $rowNum = $idx + 1;
            $requiredFields = ['min_km', 'max_km', 'drop_point_fee', 'na_rider_fee', 'sasa_fee'];
            foreach ($requiredFields as $field) {
                if (!array_key_exists($field, $band) || $band[$field] === null || $band[$field] === '') {
                    throw new InvalidArgumentException("Band {$rowNum}: '{$field}' cannot be blank.");
                }
                if (!is_numeric($band[$field])) {
                    throw new InvalidArgumentException("Band {$rowNum}: '{$field}' must be a valid number.");
                }
                $num = (float) $band[$field];
                if ($num < 0) {
                    throw new InvalidArgumentException("Band {$rowNum}: '{$field}' cannot be negative.");
                }
            }

            $minKm = round((float) $band['min_km'], 2);
            $maxKm = round((float) $band['max_km'], 2);
            if ($maxKm <= $minKm) {
                throw new InvalidArgumentException("Band {$rowNum}: max_km ({$maxKm}) must be greater than min_km ({$minKm}).");
            }

            $normalized[] = [
                'id' => isset($band['id']) ? (int) $band['id'] : null,
                'min_km' => $minKm,
                'max_km' => $maxKm,
                'drop_point_fee' => round((float) $band['drop_point_fee'], 2),
                'na_rider_fee' => round((float) $band['na_rider_fee'], 2),
                'sasa_fee' => round((float) $band['sasa_fee'], 2),
            ];
        }

        usort($normalized, fn ($a, $b) => $a['min_km'] <=> $b['min_km'] ?: $a['max_km'] <=> $b['max_km']);

        if (abs($normalized[0]['min_km'] - 0.0) > 0.001) {
            throw new InvalidArgumentException('The first distance band must start at 0 km.');
        }

        for ($i = 1; $i < count($normalized); $i++) {
            $prev = $normalized[$i - 1];
            $curr = $normalized[$i];
            if ($curr['min_km'] < $prev['max_km'] - 0.001) {
                throw new InvalidArgumentException(
                    "Overlap detected between bands ({$prev['min_km']}-{$prev['max_km']} km and {$curr['min_km']}-{$curr['max_km']} km)."
                );
            }
            if ($curr['min_km'] > $prev['max_km'] + 0.001) {
                throw new InvalidArgumentException(
                    "Gap detected between bands ({$prev['max_km']} km to {$curr['min_km']} km)."
                );
            }
        }

        foreach ($normalized as $i => &$row) {
            $row['sort_order'] = $i + 1;
        }
        unset($row);

        return $normalized;
    }

    /**
     * Match a distance (km) to a DB-stored fee band.
     * Band rules:
     * - First band (min_km == 0): 0 <= distance <= max_km
     * - Subsequent bands: min_km < distance <= max_km
     * Returns null if beyond the largest band (pickup only).
     */
    public function getBandForDistance(float $distanceKm, ?Collection $bands = null): ?DeliveryFeeBand
    {
        $bands = $bands ?? DeliveryFeeBand::orderBy('min_km')->get();
        if ($bands->isEmpty()) {
            return null;
        }

        $d = round(max(0.0, $distanceKm), 2);
        foreach ($bands as $index => $band) {
            $min = (float) $band->min_km;
            $max = (float) $band->max_km;
            if ($index === 0) {
                if ($d >= $min && $d <= $max) {
                    return $band;
                }
            } else {
                if ($d > $min && $d <= $max) {
                    return $band;
                }
            }
        }

        return null;
    }

    public function getMaxDeliveryDistanceKm(?Collection $bands = null): float
    {
        $bands = $bands ?? DeliveryFeeBand::orderBy('max_km', 'desc')->get();
        return $bands->isEmpty() ? 0.0 : (float) $bands->max('max_km');
    }

    /**
     * Server-side fee calculation for one market basket and delivery mode.
     * Always calculates from market coordinates using straight-line Haversine distance.
     */
    public function calculateQuoteForMarket(
        Market $market,
        string $mode,
        ?float $destLat,
        ?float $destLng,
        float $goodsValue,
        ?int $dropPointId = null
    ): array {
        $bands = DeliveryFeeBand::orderBy('min_km')->get();
        $maxKm = $this->getMaxDeliveryDistanceKm($bands);
        $feeVersion = $this->getFeeVersion();
        $dropPoints = DeliveryDropPoint::where('market_id', $market->id)
            ->where('is_active', true)
            ->get();

        $mLat = (float) ($market->latitude ?? 0);
        $mLng = (float) ($market->longitude ?? 0);
        $hasCoords = $mLat != 0.0 && $mLng != 0.0 && $destLat !== null && $destLng !== null && ($destLat != 0.0 || $destLng != 0.0);

        $distanceKm = null;
        $band = null;
        if ($hasCoords) {
            $distanceKm = $this->calculateDistance($mLat, $mLng, $destLat, $destLng);
            $band = $this->getBandForDistance($distanceKm, $bands);
        }

        $pickupOnly = $hasCoords && $band === null;
        $options = [
            'pickup' => ['available' => true, 'fee' => 0.0, 'label' => 'Pickup from stall'],
            'drop_point' => [
                'available' => $dropPoints->isNotEmpty() && ($band !== null || !$hasCoords),
                'fee' => $band ? (float) $band->drop_point_fee : ($bands->first() ? (float) $bands->first()->drop_point_fee : null),
                'label' => 'Drop point',
            ],
            'na_rider' => [
                'available' => $band !== null,
                'fee' => $band ? (float) $band->na_rider_fee : null,
                'label' => 'Niletee na Rider',
            ],
            'sasa' => [
                'available' => $band !== null,
                'fee' => $band ? (float) $band->sasa_fee : null,
                'label' => 'Niletee Sasa',
            ],
        ];

        $selectedFee = 0.0;
        if ($mode === 'pickup') {
            $selectedFee = 0.0;
        } elseif ($mode === 'drop_point') {
            if ($dropPointId) {
                $dp = $dropPoints->firstWhere('id', $dropPointId);
                if ($dp && $mLat != 0.0 && $mLng != 0.0 && $dp->latitude && $dp->longitude) {
                    $dpDist = $this->calculateDistance($mLat, $mLng, (float) $dp->latitude, (float) $dp->longitude);
                    $dpBand = $this->getBandForDistance($dpDist, $bands);
                    $selectedFee = $dpBand ? (float) $dpBand->drop_point_fee : (float) ($options['drop_point']['fee'] ?? 0);
                } else {
                    $selectedFee = (float) ($options['drop_point']['fee'] ?? 0);
                }
            } else {
                $selectedFee = (float) ($options['drop_point']['fee'] ?? 0);
            }
        } elseif (in_array($mode, ['na_rider', 'sasa'], true)) {
            $selectedFee = $band ? $band->feeForMode($mode) : 0.0;
        }

        $highFeeWarning = $mode !== 'pickup' && $goodsValue > 0 && $selectedFee > ($goodsValue * 0.5);

        return [
            'market_id' => $market->id,
            'market_name' => $market->name,
            'distance_km' => $distanceKm,
            'max_delivery_distance_km' => $maxKm,
            'pickup_only' => $pickupOnly,
            'fee_version' => $feeVersion,
            'goods_value' => round($goodsValue, 2),
            'selected_mode' => $mode,
            'delivery_fee' => round($selectedFee, 2),
            'high_fee_warning' => $highFeeWarning,
            'high_fee_message' => $highFeeWarning
                ? 'Delivery fee is more than half of your goods value. Consider pickup, a drop point, or adding more items.'
                : null,
            'options' => $options,
            'drop_points' => $dropPoints->values(),
        ];
    }

    /**
     * In demo mode, 100% of the delivery fee goes to the rider (no platform commission).
     *
     * @return array{riderShare: float, platformCommission: float}
     */
    public function calculatePayouts(float $deliveryFee): array
    {
        return [
            'riderShare' => round($deliveryFee, 2),
            'platformCommission' => 0.0,
        ];
    }

    public function getRiderRangeKm(DeliveryProfile $profile): float
    {
        $type = strtolower((string) $profile->vehicle_type);
        $key = match ($type) {
            'foot' => 'foot_range_km',
            'bicycle', 'bike' => 'bicycle_range_km',
            default => 'boda_range_km',
        };
        return DeliverySetting::getFloat($key, $type === 'foot' ? 1.0 : ($type === 'bicycle' ? 3.0 : 5.0));
    }

    public function getRiderLoadLimit(DeliveryProfile $profile): int
    {
        $type = strtolower((string) $profile->vehicle_type);
        $key = match ($type) {
            'foot' => 'foot_load_limit',
            'bicycle', 'bike' => 'bicycle_load_limit',
            default => 'boda_load_limit',
        };
        return DeliverySetting::getInt($key, $type === 'foot' ? 2 : ($type === 'bicycle' ? 3 : 5));
    }

    public function isNewRider(DeliveryProfile $profile): bool
    {
        $minCompleted = DeliverySetting::getInt('new_rider_min_completed', 5);
        return (int) ($profile->completed_deliveries_count ?? 0) < $minCompleted;
    }

    /**
     * Validate whether a rider can accept a specific order given their current active jobs.
     *
     * @return array{ok: bool, reason: ?string}
     */
    public function canRiderAccept(
        DeliveryProfile $profile,
        Reservation $order,
        Collection $activeOrders,
        int $additionalSelected = 0
    ): array {
        if ($profile->verification_status !== 'verified') {
            return ['ok' => false, 'reason' => 'Your rider account must be approved by an admin first.'];
        }
        if ($profile->is_suspended) {
            return ['ok' => false, 'reason' => 'Your rider account is suspended. Contact admin.'];
        }
        if ($order->delivery_mode === 'pickup' || !$order->delivery_option) {
            return ['ok' => false, 'reason' => 'Pickup orders do not require a rider.'];
        }
        if ($order->status !== 'ready' || $order->delivery_status !== 'pending_assignment' || $order->delivery_rider_id !== null) {
            return ['ok' => false, 'reason' => 'This job is no longer available on the board.'];
        }

        // Range limit check
        $rangeKm = $this->getRiderRangeKm($profile);
        $dist = $order->delivery_distance_km !== null ? (float) $order->delivery_distance_km : null;
        if ($dist === null && $order->trader?->market && $order->delivery_latitude && $order->delivery_longitude) {
            $dist = $this->calculateDistance(
                (float) $order->trader->market->latitude,
                (float) $order->trader->market->longitude,
                (float) $order->delivery_latitude,
                (float) $order->delivery_longitude
            );
        }
        if ($dist !== null && $dist > $rangeKm + 0.001) {
            return ['ok' => false, 'reason' => "Order distance ({$dist} km) exceeds your {$profile->vehicle_type} range ({$rangeKm} km)."];
        }

        // New rider value cap
        if ($this->isNewRider($profile)) {
            $limit = DeliverySetting::getFloat('new_rider_value_limit', 1000.0);
            $goodsValue = (float) $order->unit_price * (int) $order->quantity;
            if ($goodsValue > $limit) {
                return ['ok' => false, 'reason' => "New riders can only take orders up to KSh {$limit}."];
            }
        }

        // Sasa exclusivity
        $hasActiveSasa = $activeOrders->contains(fn ($o) => $o->delivery_mode === 'sasa');
        if ($hasActiveSasa) {
            return ['ok' => false, 'reason' => 'You are carrying a Niletee Sasa order and must finish it before accepting another.'];
        }
        if ($order->delivery_mode === 'sasa' && ($activeOrders->isNotEmpty() || $additionalSelected > 0)) {
            return ['ok' => false, 'reason' => 'A Niletee Sasa order must be carried alone.'];
        }

        // Load limit
        $loadLimit = $this->getRiderLoadLimit($profile);
        if (($activeOrders->count() + $additionalSelected + 1) > $loadLimit) {
            return ['ok' => false, 'reason' => "Load limit reached ({$loadLimit} orders for {$profile->vehicle_type})."];
        }

        return ['ok' => true, 'reason' => null];
    }

    /**
     * Suggest a stop order for multiple active jobs: ALL collects before ANY drops,
     * sorted by nearest neighbor from rider's current position.
     */
    public function suggestStopOrder(Collection $activeOrders, ?float $riderLat = null, ?float $riderLng = null): array
    {
        $collectStops = [];
        $dropStops = [];

        foreach ($activeOrders as $order) {
            $market = $order->trader?->market;
            if ($order->delivery_status === 'assigned') {
                $collectStops[] = [
                    'type' => 'collect',
                    'order_id' => $order->id,
                    'label' => 'Collect from ' . ($order->trader?->business_name ?? 'Trader') . ($market ? " ({$market->name})" : ''),
                    'lat' => (float) ($order->trader?->latitude ?: $market?->latitude ?: 0),
                    'lng' => (float) ($order->trader?->longitude ?: $market?->longitude ?: 0),
                    'mode' => $order->delivery_mode,
                ];
            }
            $dropStops[] = [
                'type' => 'drop',
                'order_id' => $order->id,
                'label' => 'Drop at ' . ($order->delivery_mtaa ?: $order->delivery_address ?: 'Customer'),
                'lat' => (float) ($order->delivery_latitude ?? 0),
                'lng' => (float) ($order->delivery_longitude ?? 0),
                'mode' => $order->delivery_mode,
            ];
        }

        $sortNearest = function (array $stops, float &$curLat, float &$curLng): array {
            $ordered = [];
            $remaining = array_values($stops);
            while (count($remaining) > 0) {
                $bestIdx = 0;
                $bestDist = INF;
                foreach ($remaining as $i => $stop) {
                    $d = ($curLat != 0 && $curLng != 0 && $stop['lat'] != 0 && $stop['lng'] != 0)
                        ? $this->calculateDistance($curLat, $curLng, $stop['lat'], $stop['lng'])
                        : $i;
                    if ($d < $bestDist) {
                        $bestDist = $d;
                        $bestIdx = $i;
                    }
                }
                $picked = array_splice($remaining, $bestIdx, 1)[0];
                if ($picked['lat'] != 0 && $picked['lng'] != 0) {
                    $curLat = $picked['lat'];
                    $curLng = $picked['lng'];
                }
                $ordered[] = $picked;
            }
            return $ordered;
        };

        $curLat = (float) ($riderLat ?? 0);
        $curLng = (float) ($riderLng ?? 0);
        $orderedCollects = $sortNearest($collectStops, $curLat, $curLng);
        $orderedDrops = $sortNearest($dropStops, $curLat, $curLng);

        $stops = array_merge($orderedCollects, $orderedDrops);
        foreach ($stops as $idx => &$stop) {
            $stop['sequence'] = $idx + 1;
        }
        unset($stop);

        return $stops;
    }

    /**
     * Release jobs accepted by a rider but not collected within collect_timeout_minutes (default 15).
     */
    public function releaseStaleJobs(): int
    {
        $minutes = DeliverySetting::getInt('collect_timeout_minutes', 15);
        $cutoff = now()->subMinutes($minutes);

        return Reservation::where('delivery_option', true)
            ->where('delivery_status', 'assigned')
            ->whereNotNull('delivery_rider_id')
            ->whereNotNull('assigned_at')
            ->where('assigned_at', '<=', $cutoff)
            ->update([
                'delivery_rider_id' => null,
                'delivery_status' => 'pending_assignment',
                'assigned_at' => null,
            ]);
    }

    /**
     * Mark ready paid orders still unassigned after ready_wait_alert_minutes (default 45) for customer action.
     */
    public function flagUnassignedAlerts(): int
    {
        $minutes = DeliverySetting::getInt('ready_wait_alert_minutes', 45);
        $cutoff = now()->subMinutes($minutes);

        return Reservation::where('delivery_option', true)
            ->whereIn('delivery_mode', ['na_rider', 'sasa'])
            ->where('status', 'ready')
            ->where('delivery_status', 'pending_assignment')
            ->whereNull('delivery_rider_id')
            ->whereNull('unassigned_alert_sent_at')
            ->whereNotNull('ready_at')
            ->where('ready_at', '<=', $cutoff)
            ->update(['unassigned_alert_sent_at' => now()]);
    }

    /**
     * Strict privacy filter for unassigned job board entries.
     * Exposes ONLY general area (delivery_mtaa), distance, mode, and fee before acceptance.
     */
    public function serializeForJobBoard(Reservation $r): array
    {
        $market = $r->trader?->market;
        return [
            'id' => $r->id,
            'delivery_mode' => $r->delivery_mode ?: 'na_rider',
            'delivery_mtaa' => $r->delivery_mtaa ?: 'Local Area',
            'delivery_distance_km' => $r->delivery_distance_km !== null ? (float) $r->delivery_distance_km : null,
            'delivery_fee' => (float) $r->delivery_fee,
            'rider_fee' => (float) $r->delivery_fee, // 100% of fee goes to rider in demo
            'goods_value' => round((float) $r->unit_price * (int) $r->quantity, 2),
            'quantity' => (int) $r->quantity,
            'status' => $r->status,
            'delivery_status' => $r->delivery_status,
            'ready_at' => $r->ready_at?->toIso8601String(),
            'created_at' => $r->created_at?->toIso8601String(),
            'market' => $market ? [
                'id' => $market->id,
                'name' => $market->name,
                'area' => $market->estate ?: $market->location,
                'latitude' => $market->latitude !== null ? (float) $market->latitude : null,
                'longitude' => $market->longitude !== null ? (float) $market->longitude : null,
            ] : null,
            'product' => $r->product ? [
                'id' => $r->product->id,
                'name' => $r->product->name,
                'unit' => $r->product->unit,
            ] : null,
        ];
    }

    /**
     * Complete delivery and credit 100% of the delivery fee to the assigned rider (no commission in demo).
     */
    public function executeDeliveryPayout(Reservation $reservation): void
    {
        if (!in_array($reservation->delivery_status, ['in_transit', 'assigned', 'picked_up'], true)) {
            throw new Exception('Delivery must be assigned, picked up, or in transit to be completed.');
        }

        if (!$reservation->delivery_rider_id) {
            throw new Exception('No rider has been assigned to this delivery.');
        }

        $riderProfile = DeliveryProfile::where('user_id', $reservation->delivery_rider_id)->first();
        if (!$riderProfile) {
            throw new Exception('Assigned rider does not have a delivery profile.');
        }

        DB::transaction(function () use ($reservation, $riderProfile) {
            $riderShare = round((float) $reservation->delivery_fee, 2);

            DeliveryTransaction::create([
                'user_id' => $reservation->delivery_rider_id,
                'reservation_id' => $reservation->id,
                'amount' => $riderShare,
                'platform_commission' => 0.0,
                'type' => 'credit',
            ]);

            $riderProfile->increment('earnings_balance', $riderShare);
            $riderProfile->increment('completed_deliveries_count', 1);

            $reservation->update([
                'rider_fee' => $riderShare,
                'system_delivery_fee' => 0.0,
                'delivery_status' => 'delivered',
                'status' => 'completed',
                'picked_up_at' => now(),
            ]);
        });
    }
}
