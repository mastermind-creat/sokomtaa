<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class MonetizationAuditLog extends Model
{
    protected $fillable = [
        'admin_id',
        'admin_name',
        'action',
        'target_type',
        'target_id',
        'target_label',
        'old_value',
        'new_value',
    ];
}
