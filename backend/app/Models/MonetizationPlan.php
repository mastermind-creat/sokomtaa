<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MonetizationPlan extends Model
{
    protected $fillable = [
        'slug',
        'name',
        'type',
        'description',
        'price_kes',
        'duration_hours',
        'quota_units',
        'is_active',
        'is_popular',
        'sort_order',
    ];

    protected $casts = [
        'price_kes' => 'float',
        'duration_hours' => 'integer',
        'quota_units' => 'integer',
        'is_active' => 'boolean',
        'is_popular' => 'boolean',
        'sort_order' => 'integer',
    ];
}
