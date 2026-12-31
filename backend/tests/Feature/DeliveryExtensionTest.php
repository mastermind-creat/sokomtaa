<?php

namespace Tests\Feature;

use App\Models\DeliveryFeeBand;
use App\Models\DeliveryProfile;
use App\Models\DeliverySetting;
use App\Models\Market;
use App\Models\Product;
use App\Models\Reservation;
use App\Models\Trader;
use App\Models\User;
use App\Services\DeliveryService;
use Database\Seeders\DeliveryExtensionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use InvalidArgumentException;
use Tests\TestCase;

class DeliveryExtensionTest extends TestCase
{
    use RefreshDatabase;

    private DeliveryService $service;

    protected function setUp(): void
    {
        parent::setUp();
        $this->service = app(DeliveryService::class);
        $this->seed(DeliveryExtensionSeeder::class);
    }

    public function test_band_boundaries_match_expected_fees(): void
    {
        $cases = [
            [0.00, 10.0, 20.0, 50.0],
            [1.00, 10.0, 20.0, 50.0],
            [1.01, 10.0, 30.0, 80.0],
            [3.00, 10.0, 30.0, 80.0],
            [3.01, 20.0, 50.0, 120.0],
            [5.00, 20.0, 50.0, 120.0],
        ];

        foreach ($cases as [$km, $drop, $rider, $sasa]) {
            $band = $this->service->getBandForDistance($km);
            $this->assertNotNull($band, "Expected band for {$km} km");
            $this->assertSame($drop, (float) $band->drop_point_fee);
            $this->assertSame($rider, (float) $band->na_rider_fee);
            $this->assertSame($sasa, (float) $band->sasa_fee);
        }

        $this->assertNull($this->service->getBandForDistance(5.01));
    }

    public function test_invalid_bands_are_rejected(): void
    {
        $invalidSets = [
            // Negative fee
            [['min_km' => 0, 'max_km' => 2, 'drop_point_fee' => -5, 'na_rider_fee' => 20, 'sasa_fee' => 50]],
            // Blank fee
            [['min_km' => 0, 'max_km' => 2, 'drop_point_fee' => '', 'na_rider_fee' => 20, 'sasa_fee' => 50]],
            // Gap between bands
            [
                ['min_km' => 0, 'max_km' => 1, 'drop_point_fee' => 10, 'na_rider_fee' => 20, 'sasa_fee' => 50],
                ['min_km' => 1.5, 'max_km' => 3, 'drop_point_fee' => 10, 'na_rider_fee' => 30, 'sasa_fee' => 80],
            ],
            // Overlap between bands
            [
                ['min_km' => 0, 'max_km' => 2, 'drop_point_fee' => 10, 'na_rider_fee' => 20, 'sasa_fee' => 50],
                ['min_km' => 1.5, 'max_km' => 3, 'drop_point_fee' => 10, 'na_rider_fee' => 30, 'sasa_fee' => 80],
            ],
        ];

        foreach ($invalidSets as $set) {
            try {
                $this->service->validateBands($set);
                $this->fail('Expected InvalidArgumentException for invalid band set.');
            } catch (InvalidArgumentException) {
                $this->assertTrue(true);
            }
        }
    }

    public function test_non_admin_is_refused_on_delivery_settings_endpoints(): void
    {
        $resident = User::factory()->create(['role' => 'resident']);

        $this->actingAs($resident, 'sanctum')
            ->putJson('/api/admin/delivery-settings/bands', ['bands' => []])
            ->assertStatus(403);

        $this->actingAs($resident, 'sanctum')
            ->putJson('/api/admin/delivery-settings', ['heading_detour_km' => 2])
            ->assertStatus(403);
    }

    public function test_fee_change_applies_to_new_checkouts_and_existing_order_keeps_fee(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $market = Market::factory()->create(['latitude' => -1.2874, 'longitude' => 36.8358]);
        $trader = Trader::factory()->create(['market_id' => $market->id]);
        $product = Product::factory()->create(['trader_id' => $trader->id, 'price' => 500, 'stock_quantity' => 50]);

        $existingOrder = Reservation::factory()->create([
            'trader_id' => $trader->id,
            'product_id' => $product->id,
            'delivery_option' => true,
            'delivery_mode' => 'na_rider',
            'delivery_fee' => 20.00,
        ]);

        $this->actingAs($admin, 'sanctum')
            ->putJson('/api/admin/delivery-settings/bands', [
                'bands' => [
                    ['min_km' => 0, 'max_km' => 1, 'drop_point_fee' => 15, 'na_rider_fee' => 35, 'sasa_fee' => 75],
                    ['min_km' => 1, 'max_km' => 5, 'drop_point_fee' => 25, 'na_rider_fee' => 60, 'sasa_fee' => 140],
                ],
            ])
            ->assertStatus(200);

        $this->assertEquals(20.00, (float) $existingOrder->fresh()->delivery_fee);
        $this->assertEquals(35.00, (float) $this->service->getBandForDistance(0.5)->na_rider_fee);
    }

    public function test_two_riders_accept_same_job_only_one_wins(): void
    {
        $riderA = User::factory()->create(['role' => 'delivery']);
        $riderB = User::factory()->create(['role' => 'delivery']);
        DeliveryProfile::create(['user_id' => $riderA->id, 'vehicle_type' => 'boda', 'verification_status' => 'verified', 'is_available' => true, 'completed_deliveries_count' => 10]);
        DeliveryProfile::create(['user_id' => $riderB->id, 'vehicle_type' => 'boda', 'verification_status' => 'verified', 'is_available' => true, 'completed_deliveries_count' => 10]);

        $order = Reservation::factory()->create([
            'status' => 'ready',
            'delivery_option' => true,
            'delivery_mode' => 'na_rider',
            'delivery_status' => 'pending_assignment',
            'delivery_distance_km' => 1.0,
            'delivery_rider_id' => null,
            'unit_price' => 100,
            'quantity' => 1,
        ]);

        $this->actingAs($riderA, 'sanctum')->postJson("/api/delivery/orders/{$order->id}/accept")->assertStatus(200);
        $this->actingAs($riderB, 'sanctum')->postJson("/api/delivery/orders/{$order->id}/accept")->assertStatus(422);

        $this->assertSame($riderA->id, $order->fresh()->delivery_rider_id);
    }

    public function test_load_limits_and_sasa_exclusivity(): void
    {
        $rider = User::factory()->create(['role' => 'delivery']);
        $profile = DeliveryProfile::create([
            'user_id' => $rider->id,
            'vehicle_type' => 'foot',
            'verification_status' => 'verified',
            'is_available' => true,
            'completed_deliveries_count' => 10,
        ]);

        $activeNaRider = collect([
            new Reservation(['delivery_mode' => 'na_rider', 'delivery_status' => 'assigned']),
            new Reservation(['delivery_mode' => 'na_rider', 'delivery_status' => 'assigned']),
        ]);

        $third = new Reservation(['status' => 'ready', 'delivery_option' => true, 'delivery_mode' => 'na_rider', 'delivery_status' => 'pending_assignment', 'delivery_distance_km' => 0.5, 'unit_price' => 100, 'quantity' => 1]);
        $this->assertFalse($this->service->canRiderAccept($profile, $third, $activeNaRider)['ok']);

        $sasaOrder = new Reservation(['status' => 'ready', 'delivery_option' => true, 'delivery_mode' => 'sasa', 'delivery_status' => 'pending_assignment', 'delivery_distance_km' => 0.5, 'unit_price' => 100, 'quantity' => 1]);
        $this->assertFalse($this->service->canRiderAccept($profile, $sasaOrder, collect([new Reservation(['delivery_mode' => 'na_rider'])]))['ok']);
        $this->assertTrue($this->service->canRiderAccept($profile, $sasaOrder, collect())['ok']);
    }

    public function test_uncollected_job_released_after_15_minutes(): void
    {
        $rider = User::factory()->create(['role' => 'delivery']);
        $order = Reservation::factory()->create([
            'status' => 'ready',
            'delivery_option' => true,
            'delivery_mode' => 'na_rider',
            'delivery_status' => 'assigned',
            'delivery_rider_id' => $rider->id,
            'assigned_at' => now()->subMinutes(16),
        ]);

        $released = $this->service->releaseStaleJobs();
        $this->assertSame(1, $released);
        $this->assertNull($order->fresh()->delivery_rider_id);
        $this->assertSame('pending_assignment', $order->fresh()->delivery_status);
    }

    public function test_wrong_delivery_code_is_rejected_and_right_code_credits_full_fee(): void
    {
        $rider = User::factory()->create(['role' => 'delivery']);
        $profile = DeliveryProfile::create([
            'user_id' => $rider->id,
            'vehicle_type' => 'boda',
            'verification_status' => 'verified',
            'is_available' => true,
            'earnings_balance' => 0,
            'completed_deliveries_count' => 10,
        ]);

        $order = Reservation::factory()->create([
            'reservation_code' => 'SM-TEST99',
            'delivery_code' => 'SM-TEST99',
            'status' => 'ready',
            'delivery_option' => true,
            'delivery_mode' => 'na_rider',
            'delivery_status' => 'picked_up',
            'delivery_rider_id' => $rider->id,
            'delivery_fee' => 50.00,
        ]);

        $this->actingAs($rider, 'sanctum')
            ->postJson("/api/delivery/orders/{$order->id}/complete", ['pickup_code' => 'WRONG1'])
            ->assertStatus(422);

        $this->actingAs($rider, 'sanctum')
            ->postJson("/api/delivery/orders/{$order->id}/complete", ['pickup_code' => 'SM-TEST99'])
            ->assertStatus(200);

        $this->assertEquals(50.00, (float) $profile->fresh()->earnings_balance);
        $this->assertSame('delivered', $order->fresh()->delivery_status);
    }
}
