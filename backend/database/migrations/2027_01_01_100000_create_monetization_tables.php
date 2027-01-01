<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        if (!Schema::hasTable('monetization_plans')) {
            Schema::create('monetization_plans', function (Blueprint $table) {
                $table->id();
                $table->string('slug')->unique();
                $table->string('name', 80);
                $table->enum('type', [
                    'product_ad',
                    'storefront_priority',
                    'verified_badge',
                    'sms_blast',
                    'category_spotlight',
                ]);
                $table->string('description', 260)->nullable();
                $table->decimal('price_kes', 10, 2);
                $table->unsignedInteger('duration_hours');
                $table->unsignedInteger('quota_units')->nullable();
                $table->boolean('is_active')->default(true);
                $table->boolean('is_popular')->default(false);
                $table->unsignedInteger('sort_order')->default(0);
                $table->timestamps();
            });
        }

        if (!Schema::hasTable('monetization_campaigns')) {
            Schema::create('monetization_campaigns', function (Blueprint $table) {
                $table->id();
                $table->foreignId('trader_id')->constrained()->cascadeOnDelete();
                $table->foreignId('user_id')->constrained()->cascadeOnDelete();
                $table->foreignId('product_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
                $table->foreignId('plan_id')->constrained('monetization_plans');
                $table->string('plan_type', 40);
                $table->string('plan_name', 80);
                $table->string('title', 120);
                $table->string('tagline', 180)->nullable();
                $table->decimal('amount_paid_kes', 10, 2);
                $table->enum('payment_method', ['mpesa', 'wallet'])->default('mpesa');
                $table->string('payment_ref', 80)->nullable();
                $table->enum('status', ['pending_payment', 'active', 'paused', 'expired', 'cancelled'])->default('pending_payment');
                $table->timestamp('starts_at')->nullable();
                $table->timestamp('ends_at')->nullable();
                $table->unsignedBigInteger('impressions')->default(0);
                $table->unsignedBigInteger('clicks')->default(0);
                $table->unsignedBigInteger('conversions')->default(0);
                $table->unsignedInteger('quota_total')->nullable();
                $table->unsignedInteger('quota_used')->default(0);
                $table->timestamps();

                $table->index(['status', 'plan_type', 'ends_at']);
            });
        }

        if (!Schema::hasTable('monetization_audit_logs')) {
            Schema::create('monetization_audit_logs', function (Blueprint $table) {
                $table->id();
                $table->foreignId('admin_id')->nullable()->constrained('users')->nullOnDelete();
                $table->string('admin_name', 120);
                $table->string('action', 60);
                $table->string('target_type', 40);
                $table->string('target_id', 60);
                $table->string('target_label', 120);
                $table->text('old_value')->nullable();
                $table->text('new_value');
                $table->timestamps();
            });
        }

        if (Schema::hasTable('traders')) {
            Schema::table('traders', function (Blueprint $table) {
                if (!Schema::hasColumn('traders', 'storefront_priority_until')) {
                    $table->timestamp('storefront_priority_until')->nullable()->after('is_open');
                }
                if (!Schema::hasColumn('traders', 'verified_badge_until')) {
                    $table->timestamp('verified_badge_until')->nullable()->after('storefront_priority_until');
                }
            });
        }

        $now = now();
        $seeds = [
            ['slug' => 'ad-flash-12h', 'name' => 'Quick Flash Ad', 'type' => 'product_ad', 'description' => 'Ideal for perishable fresh stock that needs to sell out fast.', 'price_kes' => 30, 'duration_hours' => 12, 'quota_units' => null, 'is_popular' => false, 'sort_order' => 1],
            ['slug' => 'ad-daily-24h', 'name' => '24-Hour Sponsored Ad', 'type' => 'product_ad', 'description' => 'Feature one product as a sponsored card across Home, Search, and Marketplace feeds.', 'price_kes' => 50, 'duration_hours' => 24, 'quota_units' => null, 'is_popular' => true, 'sort_order' => 2],
            ['slug' => 'ad-weekend-72h', 'name' => '3-Day Market Push', 'type' => 'product_ad', 'description' => 'Extended ad placement across peak shopping days for high-margin produce.', 'price_kes' => 120, 'duration_hours' => 72, 'quota_units' => null, 'is_popular' => false, 'sort_order' => 3],
            ['slug' => 'storefront-7d', 'name' => 'Storefront Priority (7 Days)', 'type' => 'storefront_priority', 'description' => 'All your active products appear first when shoppers browse and search.', 'price_kes' => 150, 'duration_hours' => 168, 'quota_units' => null, 'is_popular' => true, 'sort_order' => 4],
            ['slug' => 'storefront-30d', 'name' => 'Storefront Priority (30 Days)', 'type' => 'storefront_priority', 'description' => 'Full month of top search & directory placement across your entire stall.', 'price_kes' => 500, 'duration_hours' => 720, 'quota_units' => null, 'is_popular' => false, 'sort_order' => 5],
            ['slug' => 'verified-badge-30d', 'name' => 'Verified Trust Badge', 'type' => 'verified_badge', 'description' => 'Display a verified stall badge that increases buyer confidence.', 'price_kes' => 200, 'duration_hours' => 720, 'quota_units' => null, 'is_popular' => false, 'sort_order' => 6],
            ['slug' => 'sms-blast-100', 'name' => 'Flash Deal SMS Blast', 'type' => 'sms_blast', 'description' => 'Notify up to 100 nearby & watchlist shoppers instantly when fresh stock drops.', 'price_kes' => 100, 'duration_hours' => 24, 'quota_units' => 100, 'is_popular' => false, 'sort_order' => 7],
            ['slug' => 'category-spotlight-7d', 'name' => 'Category Spotlight', 'type' => 'category_spotlight', 'description' => 'Pin your top listing at the head of a chosen category for a full week.', 'price_kes' => 250, 'duration_hours' => 168, 'quota_units' => null, 'is_popular' => false, 'sort_order' => 8],
        ];

        foreach ($seeds as $row) {
            DB::table('monetization_plans')->updateOrInsert(
                ['slug' => $row['slug']],
                array_merge($row, ['is_active' => true, 'created_at' => $now, 'updated_at' => $now])
            );
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('monetization_audit_logs');
        Schema::dropIfExists('monetization_campaigns');
        Schema::dropIfExists('monetization_plans');

        if (Schema::hasTable('traders')) {
            Schema::table('traders', function (Blueprint $table) {
                $cols = [];
                if (Schema::hasColumn('traders', 'storefront_priority_until')) $cols[] = 'storefront_priority_until';
                if (Schema::hasColumn('traders', 'verified_badge_until')) $cols[] = 'verified_badge_until';
                if ($cols) $table->dropColumn($cols);
            });
        }
    }
};
