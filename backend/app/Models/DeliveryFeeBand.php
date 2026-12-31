<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliveryFeeBand extends Model
{
    use HasFactory;

    protected $fillable = [
        'min_km',
        'max_km',
        'drop_point_fee',
        'na_rider_fee',
        'sasa_fee',
        'sort_order',
    ];

    protected $casts = [
        'min_km' => 'decimal:2',
        'max_km' => 'decimal:2',
        'drop_point_fee' => 'decimal:2',
        'na_rider_fee' => 'decimal:2',
        'sasa_fee' => 'decimal:2',
        'sort_order' => 'integer',
    ];

    public function feeForMode(string $mode): float
    {
        return match ($mode) {
            'drop_point' => (float) $this->drop_point_fee,
            'na_rider' => (float) $this->na_rider_fee,
            'sasa' => (float) $this->sasa_fee,
            default => 0.0,
        };
    }
}
