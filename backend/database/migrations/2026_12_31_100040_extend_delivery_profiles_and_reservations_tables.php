<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('delivery_profiles', function (Blueprint $table) {
            $table->string('referee_name')->nullable()->after('license_image_url');
            $table->string('referee_phone', 30)->nullable()->after('referee_name');
            $table->string('insurance_number')->nullable()->after('referee_phone');
            $table->date('insurance_expiry')->nullable()->after('insurance_number');
            $table->boolean('has_helmet')->default(false)->after('insurance_expiry');
            $table->boolean('has_reflector')->default(false)->after('has_helmet');
            $table->boolean('is_suspended')->default(false)->after('is_available');
            $table->text('suspended_reason')->nullable()->after('is_suspended');
            $table->unsignedInteger('completed_deliveries_count')->default(0)->after('earnings_balance');
        });

        Schema::table('reservations', function (Blueprint $table) {
            $table->string('delivery_mode', 20)->default('pickup')->after('delivery_option'); // pickup, drop_point, na_rider, sasa
            $table->foreignId('drop_point_id')->nullable()->after('delivery_mode')->constrained('delivery_drop_points')->nullOnDelete();
            $table->string('delivery_landmark')->nullable()->after('delivery_address');
            $table->decimal('delivery_distance_km', 6, 2)->nullable()->after('delivery_longitude');
            $table->decimal('delivery_gps_accuracy_m', 8, 2)->nullable()->after('delivery_distance_km');
            $table->unsignedInteger('delivery_fee_version')->nullable()->after('delivery_fee');
            $table->string('basket_group_id', 64)->nullable()->index()->after('delivery_fee_version');
            $table->timestamp('ready_at')->nullable()->after('pickup_deadline');
            $table->timestamp('assigned_at')->nullable()->after('ready_at');
            $table->timestamp('collected_at')->nullable()->after('assigned_at');
            $table->timestamp('unassigned_alert_sent_at')->nullable()->after('collected_at');
            $table->decimal('refund_owed_amount', 10, 2)->default(0)->after('system_delivery_fee');
            $table->decimal('sasa_upgrade_diff', 10, 2)->default(0)->after('refund_owed_amount');
            $table->string('delivery_code', 16)->nullable()->after('reservation_code');
        });
    }

    public function down(): void
    {
        Schema::table('reservations', function (Blueprint $table) {
            $table->dropConstrainedForeignId('drop_point_id');
            $table->dropColumn([
                'delivery_mode',
                'delivery_landmark',
                'delivery_distance_km',
                'delivery_gps_accuracy_m',
                'delivery_fee_version',
                'basket_group_id',
                'ready_at',
                'assigned_at',
                'collected_at',
                'unassigned_alert_sent_at',
                'refund_owed_amount',
                'sasa_upgrade_diff',
                'delivery_code',
            ]);
        });

        Schema::table('delivery_profiles', function (Blueprint $table) {
            $table->dropColumn([
                'referee_name',
                'referee_phone',
                'insurance_number',
                'insurance_expiry',
                'has_helmet',
                'has_reflector',
                'is_suspended',
                'suspended_reason',
                'completed_deliveries_count',
            ]);
        });
    }
};
