<?php

namespace Database\Seeders;

use App\Models\DeliveryDropPoint;
use App\Models\DeliveryFeeBand;
use App\Models\DeliveryProfile;
use App\Models\DeliverySetting;
use App\Models\Market;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DeliveryExtensionSeeder extends Seeder
{
    public function run(): void
    {
        // 1. Seed initial distance fee bands (admin-editable in DB — no hardcoded checkout fees)
        $bands = [
            ['min_km' => 0.00, 'max_km' => 1.00, 'drop_point_fee' => 10, 'na_rider_fee' => 20, 'sasa_fee' => 50, 'sort_order' => 1],
            ['min_km' => 1.00, 'max_km' => 3.00, 'drop_point_fee' => 10, 'na_rider_fee' => 30, 'sasa_fee' => 80, 'sort_order' => 2],
            ['min_km' => 3.00, 'max_km' => 5.00, 'drop_point_fee' => 20, 'na_rider_fee' => 50, 'sasa_fee' => 120, 'sort_order' => 3],
        ];

        if (DeliveryFeeBand::count() === 0) {
            foreach ($bands as $band) {
                DeliveryFeeBand::create($band);
            }
        }

        // 2. Seed editable delivery rules & limits
        $settings = [
            'foot_range_km' => ['value' => '1', 'label' => 'Foot Rider Range (km)'],
            'bicycle_range_km' => ['value' => '3', 'label' => 'Bicycle Rider Range (km)'],
            'boda_range_km' => ['value' => '5', 'label' => 'Boda Rider Range (km)'],
            'foot_load_limit' => ['value' => '2', 'label' => 'Foot Rider Load Limit (orders)'],
            'bicycle_load_limit' => ['value' => '3', 'label' => 'Bicycle Rider Load Limit (orders)'],
            'boda_load_limit' => ['value' => '5', 'label' => 'Boda Rider Load Limit (orders)'],
            'heading_detour_km' => ['value' => '1', 'label' => 'Heading-To Max Detour (km)'],
            'collect_timeout_minutes' => ['value' => '15', 'label' => 'Uncollected Job Release Timeout (min)'],
            'ready_wait_alert_minutes' => ['value' => '45', 'label' => 'Unassigned Customer Alert Timeout (min)'],
            'new_rider_value_limit' => ['value' => '1000', 'label' => 'New Rider Max Order Value (KSh)'],
            'new_rider_min_completed' => ['value' => '5', 'label' => 'Completed Orders to Graduate New Rider'],
            'fee_version' => ['value' => '1', 'label' => 'Current Delivery Fee Version'],
        ];

        foreach ($settings as $key => $meta) {
            DeliverySetting::firstOrCreate(
                ['key' => $key],
                ['value' => $meta['value'], 'label' => $meta['label']]
            );
        }

        // 3. Seed demo drop points per market
        $markets = Market::all();
        foreach ($markets as $market) {
            $lat = (float) ($market->latitude ?: -1.2874);
            $lng = (float) ($market->longitude ?: 36.8358);

            $points = [
                [
                    'name' => $market->name . ' Main Gate Kiosk',
                    'area' => $market->estate ?: 'Market Gate',
                    'landmark' => 'Next to Main Entrance Security Booth',
                    'latitude' => round($lat + 0.0025, 6),
                    'longitude' => round($lng + 0.0020, 6),
                ],
                [
                    'name' => ($market->estate ?: 'Stage') . ' Matatu Stage Point',
                    'area' => $market->estate ?: 'Central Stage',
                    'landmark' => 'Opposite Blue Stage Shelter',
                    'latitude' => round($lat - 0.0040, 6),
                    'longitude' => round($lng + 0.0035, 6),
                ],
            ];

            foreach ($points as $pt) {
                DeliveryDropPoint::firstOrCreate(
                    ['market_id' => $market->id, 'name' => $pt['name']],
                    $pt + ['is_active' => true]
                );
            }
        }

        // 4. Seed one demo rider of each type (foot, bicycle, boda)
        $demoRiders = [
            [
                'email' => 'foot.rider@sokomtaa.co.ke',
                'name' => 'Samuel Mwangi',
                'phone' => '254711000101',
                'vehicle_type' => 'foot',
                'license_plate' => null,
                'license_number' => null,
                'referee_name' => 'Jane Njeri',
                'referee_phone' => '254722111001',
                'insurance_number' => null,
                'insurance_expiry' => null,
                'has_helmet' => false,
                'has_reflector' => true,
                'completed_deliveries_count' => 8,
            ],
            [
                'email' => 'bicycle.rider@sokomtaa.co.ke',
                'name' => 'Peter Omondi',
                'phone' => '254711000102',
                'vehicle_type' => 'bicycle',
                'license_plate' => null,
                'license_number' => null,
                'referee_name' => 'Mary Akinyi',
                'referee_phone' => '254722111002',
                'insurance_number' => null,
                'insurance_expiry' => null,
                'has_helmet' => true,
                'has_reflector' => true,
                'completed_deliveries_count' => 2, // new rider demo (value limit applies)
            ],
            [
                'email' => 'boda.rider@sokomtaa.co.ke',
                'name' => 'Brian Kiprop',
                'phone' => '254711000103',
                'vehicle_type' => 'boda',
                'license_plate' => 'KMFA 482J',
                'license_number' => 'DL-2024-88412',
                'referee_name' => 'Joseph Cheruiyot',
                'referee_phone' => '254722111003',
                'insurance_number' => 'INS-BODA-99210',
                'insurance_expiry' => now()->addMonths(8)->toDateString(),
                'has_helmet' => true,
                'has_reflector' => true,
                'completed_deliveries_count' => 24,
            ],
        ];

        foreach ($demoRiders as $r) {
            $user = User::firstOrCreate(
                ['email' => $r['email']],
                [
                    'name' => $r['name'],
                    'phone' => $r['phone'],
                    'password' => Hash::make('password123'),
                    'role' => 'delivery',
                    'phone_verified' => true,
                    'phone_verified_at' => now(),
                    'is_active' => true,
                ]
            );

            DeliveryProfile::firstOrCreate(
                ['user_id' => $user->id],
                [
                    'vehicle_type' => $r['vehicle_type'],
                    'license_plate' => $r['license_plate'],
                    'license_number' => $r['license_number'],
                    'verification_status' => 'verified',
                    'kyc_submitted_at' => now(),
                    'referee_name' => $r['referee_name'],
                    'referee_phone' => $r['referee_phone'],
                    'insurance_number' => $r['insurance_number'],
                    'insurance_expiry' => $r['insurance_expiry'],
                    'has_helmet' => $r['has_helmet'],
                    'has_reflector' => $r['has_reflector'],
                    'is_available' => true,
                    'is_suspended' => false,
                    'earnings_balance' => 0,
                    'completed_deliveries_count' => $r['completed_deliveries_count'],
                ]
            );
        }
    }
}
