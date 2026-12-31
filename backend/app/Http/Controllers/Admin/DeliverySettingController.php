<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\DeliveryDropPoint;
use App\Models\DeliveryFeeAuditLog;
use App\Models\DeliveryFeeBand;
use App\Models\DeliveryProfile;
use App\Models\DeliverySetting;
use App\Models\Market;
use App\Services\DeliveryService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use InvalidArgumentException;

class DeliverySettingController extends Controller
{
    use ApiResponse;

    protected DeliveryService $deliveryService;

    public function __construct(DeliveryService $deliveryService)
    {
        $this->deliveryService = $deliveryService;
    }

    public function index(): JsonResponse
    {
        $bands = DeliveryFeeBand::orderBy('min_km')->get();
        $settings = DeliverySetting::orderBy('key')->get();
        $dropPoints = DeliveryDropPoint::with('market:id,name,estate,latitude,longitude')->orderBy('market_id')->get();
        $markets = Market::select('id', 'name', 'estate', 'location', 'latitude', 'longitude', 'is_active')->get();
        $riders = DeliveryProfile::with('user:id,name,phone,email,is_active')->latest()->get();
        $auditLogs = DeliveryFeeAuditLog::with('admin:id,name,email')->latest('created_at')->limit(100)->get();

        return $this->success([
            'bands' => $bands,
            'settings' => $settings,
            'drop_points' => $dropPoints,
            'markets' => $markets,
            'riders' => $riders,
            'audit_logs' => $auditLogs,
            'fee_version' => $this->deliveryService->getFeeVersion(),
        ]);
    }

    /**
     * Atomically replace & validate all distance fee bands (rejects blanks, negatives, gaps, overlaps).
     */
    public function syncBands(Request $request): JsonResponse
    {
        $rawBands = $request->input('bands');
        if (!is_array($rawBands)) {
            return $this->error('Bands array is required.', 'INVALID_BANDS', 422);
        }

        try {
            $validated = $this->deliveryService->validateBands($rawBands);
        } catch (InvalidArgumentException $e) {
            return $this->error($e->getMessage(), 'INVALID_BANDS', 422);
        }

        $adminId = (int) Auth::id();

        $savedBands = DB::transaction(function () use ($validated, $adminId) {
            $oldBands = DeliveryFeeBand::orderBy('min_km')->get()->toArray();
            DeliveryFeeBand::query()->delete();

            $created = [];
            foreach ($validated as $row) {
                $created[] = DeliveryFeeBand::create([
                    'min_km' => $row['min_km'],
                    'max_km' => $row['max_km'],
                    'drop_point_fee' => $row['drop_point_fee'],
                    'na_rider_fee' => $row['na_rider_fee'],
                    'sasa_fee' => $row['sasa_fee'],
                    'sort_order' => $row['sort_order'],
                ]);
            }

            DeliveryFeeAuditLog::record(
                $adminId,
                'band',
                null,
                'fee_bands',
                json_encode($oldBands),
                json_encode($validated)
            );

            $this->deliveryService->bumpFeeVersion($adminId);

            return $created;
        });

        return $this->success([
            'bands' => $savedBands,
            'fee_version' => $this->deliveryService->getFeeVersion(),
        ], 'Delivery fee bands updated.');
    }

    /**
     * Update editable delivery settings (ranges, load limits, detour, timeouts, new-rider cap).
     */
    public function updateSettings(Request $request): JsonResponse
    {
        $allowedKeys = [
            'foot_range_km',
            'bicycle_range_km',
            'boda_range_km',
            'foot_load_limit',
            'bicycle_load_limit',
            'boda_load_limit',
            'heading_detour_km',
            'collect_timeout_minutes',
            'ready_wait_alert_minutes',
            'new_rider_value_limit',
            'new_rider_min_completed',
        ];

        $input = $request->input('settings', $request->all());
        $adminId = (int) Auth::id();

        foreach ($allowedKeys as $key) {
            if (!array_key_exists($key, $input)) {
                continue;
            }
            $val = $input[$key];
            if ($val === null || $val === '' || !is_numeric($val) || (float) $val < 0) {
                return $this->error("Setting '{$key}' must be a non-negative number.", 'INVALID_SETTING', 422);
            }

            $existing = DeliverySetting::where('key', $key)->first();
            $oldVal = $existing?->value;
            $newVal = (string) $val;

            if ($oldVal !== $newVal) {
                DeliverySetting::updateOrCreate(
                    ['key' => $key],
                    ['value' => $newVal, 'updated_by' => $adminId]
                );
                DeliveryFeeAuditLog::record($adminId, 'setting', $existing?->id, $key, $oldVal, $newVal);
            }
        }

        return $this->success(DeliverySetting::orderBy('key')->get(), 'Delivery settings saved.');
    }

    public function storeDropPoint(Request $request): JsonResponse
    {
        $data = $request->validate([
            'market_id' => 'required|exists:markets,id',
            'name' => 'required|string|max:120',
            'area' => 'nullable|string|max:120',
            'landmark' => 'nullable|string|max:255',
            'latitude' => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
            'is_active' => 'nullable|boolean',
        ]);

        $dp = DeliveryDropPoint::create($data + ['is_active' => $data['is_active'] ?? true]);
        DeliveryFeeAuditLog::record((int) Auth::id(), 'drop_point', $dp->id, 'created', null, json_encode($dp->toArray()));

        return $this->success($dp->load('market:id,name'), 'Drop point created.', 201);
    }

    public function updateDropPoint(Request $request, DeliveryDropPoint $dropPoint): JsonResponse
    {
        $data = $request->validate([
            'name' => 'sometimes|string|max:120',
            'area' => 'nullable|string|max:120',
            'landmark' => 'nullable|string|max:255',
            'latitude' => 'sometimes|numeric|between:-90,90',
            'longitude' => 'sometimes|numeric|between:-180,180',
            'is_active' => 'sometimes|boolean',
        ]);

        $old = json_encode($dropPoint->toArray());
        $dropPoint->update($data);
        DeliveryFeeAuditLog::record((int) Auth::id(), 'drop_point', $dropPoint->id, 'updated', $old, json_encode($dropPoint->toArray()));

        return $this->success($dropPoint->fresh()->load('market:id,name'), 'Drop point updated.');
    }

    public function destroyDropPoint(DeliveryDropPoint $dropPoint): JsonResponse
    {
        $old = json_encode($dropPoint->toArray());
        $id = $dropPoint->id;
        $dropPoint->delete();
        DeliveryFeeAuditLog::record((int) Auth::id(), 'drop_point', $id, 'deleted', $old, null);

        return $this->success(null, 'Drop point deleted.');
    }

    public function updateMarketCoordinates(Request $request, Market $market): JsonResponse
    {
        $data = $request->validate([
            'latitude' => 'required|numeric|between:-90,90',
            'longitude' => 'required|numeric|between:-180,180',
        ]);

        $old = "{$market->latitude},{$market->longitude}";
        $market->update($data);
        $new = "{$market->latitude},{$market->longitude}";
        DeliveryFeeAuditLog::record((int) Auth::id(), 'market', $market->id, 'coordinates', $old, $new);

        return $this->success($market->fresh(), 'Market coordinates updated.');
    }

    public function suspendRider(Request $request, DeliveryProfile $profile): JsonResponse
    {
        $reason = (string) $request->input('reason', 'Suspended by admin');
        $profile->update([
            'is_suspended' => true,
            'is_available' => false,
            'suspended_reason' => $reason,
        ]);
        DeliveryFeeAuditLog::record((int) Auth::id(), 'rider', $profile->id, 'is_suspended', 'false', 'true (' . $reason . ')');

        return $this->success($profile->fresh()->load('user:id,name,phone,email'), 'Rider suspended.');
    }

    public function unsuspendRider(DeliveryProfile $profile): JsonResponse
    {
        $profile->update([
            'is_suspended' => false,
            'suspended_reason' => null,
        ]);
        DeliveryFeeAuditLog::record((int) Auth::id(), 'rider', $profile->id, 'is_suspended', 'true', 'false');

        return $this->success($profile->fresh()->load('user:id,name,phone,email'), 'Rider reinstated.');
    }

    public function auditLogs(): JsonResponse
    {
        $logs = DeliveryFeeAuditLog::with('admin:id,name,email')->latest('created_at')->limit(200)->get();
        return $this->success($logs);
    }
}
