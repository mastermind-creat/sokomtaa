<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MonetizationCampaign extends Model
{
    protected $fillable = [
        'trader_id',
        'user_id',
        'product_id',
        'category_id',
        'plan_id',
        'plan_type',
        'plan_name',
        'title',
        'tagline',
        'amount_paid_kes',
        'payment_method',
        'payment_ref',
        'status',
        'starts_at',
        'ends_at',
        'impressions',
        'clicks',
        'conversions',
        'quota_total',
        'quota_used',
    ];

    protected $casts = [
        'amount_paid_kes' => 'float',
        'starts_at' => 'datetime',
        'ends_at' => 'datetime',
        'impressions' => 'integer',
        'clicks' => 'integer',
        'conversions' => 'integer',
        'quota_total' => 'integer',
        'quota_used' => 'integer',
    ];

    public function plan()
    {
        return $this->belongsTo(MonetizationPlan::class, 'plan_id');
    }

    public function trader()
    {
        return $this->belongsTo(Trader::class);
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}
