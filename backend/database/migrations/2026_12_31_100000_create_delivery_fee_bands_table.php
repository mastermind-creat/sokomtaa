<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('delivery_fee_bands', function (Blueprint $table) {
            $table->id();
            $table->decimal('min_km', 6, 2);
            $table->decimal('max_km', 6, 2);
            $table->decimal('drop_point_fee', 10, 2);
            $table->decimal('na_rider_fee', 10, 2);
            $table->decimal('sasa_fee', 10, 2);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('delivery_fee_bands');
    }
};
