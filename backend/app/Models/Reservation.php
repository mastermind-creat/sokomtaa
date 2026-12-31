<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Reservation extends Model
{
    use HasFactory;

    protected $fillable = [
        'reservation_code',
        'delivery_code',
        'resident_id',
        'trader_id',
        'product_id',
        'quantity',
        'unit_price',
        'service_fee',
        'total_amount',
        'status',
        'notes',
        'pickup_deadline',
        'ready_at',
        'assigned_at',
        'collected_at',
        'unassigned_alert_sent_at',
        'picked_up_at',
        'delivery_option',
        'delivery_mode',
        'drop_point_id',
        'delivery_rider_id',
        'delivery_status',
        'delivery_fee',
        'delivery_fee_version',
        'basket_group_id',
        'delivery_address',
        'delivery_landmark',
        'delivery_mtaa',
        'delivery_latitude',
        'delivery_longitude',
        'delivery_distance_km',
        'delivery_gps_accuracy_m',
        'delivery_image_url',
        'rider_fee',
        'system_delivery_fee',
        'refund_owed_amount',
        'sasa_upgrade_diff',
    ];

    protected $casts = [
        'unit_price' => 'decimal:2',
        'service_fee' => 'decimal:2',
        'total_amount' => 'decimal:2',
        'pickup_deadline' => 'datetime',
        'ready_at' => 'datetime',
        'assigned_at' => 'datetime',
        'collected_at' => 'datetime',
        'unassigned_alert_sent_at' => 'datetime',
        'picked_up_at' => 'datetime',
        'delivery_option' => 'boolean',
        'delivery_fee' => 'decimal:2',
        'delivery_fee_version' => 'integer',
        'delivery_latitude' => 'double',
        'delivery_longitude' => 'double',
        'delivery_distance_km' => 'decimal:2',
        'delivery_gps_accuracy_m' => 'decimal:2',
        'rider_fee' => 'decimal:2',
        'system_delivery_fee' => 'decimal:2',
        'refund_owed_amount' => 'decimal:2',
        'sasa_upgrade_diff' => 'decimal:2',
    ];

    public function resident(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resident_id');
    }

    public function rider(): BelongsTo
    {
        return $this->belongsTo(User::class, 'delivery_rider_id');
    }

    public function dropPoint(): BelongsTo
    {
        return $this->belongsTo(DeliveryDropPoint::class, 'drop_point_id');
    }

    public function trader(): BelongsTo
    {
        return $this->belongsTo(Trader::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function payment(): HasOne
    {
        return $this->hasOne(Payment::class);
    }

    public function review(): HasOne
    {
        return $this->hasOne(Review::class);
    }
}
