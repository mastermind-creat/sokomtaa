<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DeliverySetting extends Model
{
    use HasFactory;

    protected $fillable = [
        'key',
        'value',
        'label',
        'updated_by',
    ];

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public static function getValue(string $key, mixed $default = null): mixed
    {
        $record = static::where('key', $key)->first();
        return $record ? $record->value : $default;
    }

    public static function getFloat(string $key, float $default = 0.0): float
    {
        $val = static::getValue($key, null);
        return $val !== null && $val !== '' ? (float) $val : $default;
    }

    public static function getInt(string $key, int $default = 0): int
    {
        $val = static::getValue($key, null);
        return $val !== null && $val !== '' ? (int) $val : $default;
    }
}
