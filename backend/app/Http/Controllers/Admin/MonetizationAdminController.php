<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\MonetizationAuditLog;
use App\Models\MonetizationCampaign;
use App\Models\MonetizationPlan;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class MonetizationAdminController extends Controller
{
    public function index()
    {
        $plans = MonetizationPlan::orderBy('sort_order')->orderBy('id')->get();
        $campaigns = MonetizationCampaign::with(['trader', 'product'])->orderByDesc('created_at')->limit(100)->get();
        $auditLogs = MonetizationAuditLog::orderByDesc('created_at')->limit(100)->get();

        $paid = MonetizationCampaign::where('status', '!=', 'pending_payment')->get();
        $byType = [];
        foreach (['product_ad', 'storefront_priority', 'verified_badge', 'sms_blast', 'category_spotlight'] as $type) {
            $byType[$type] = (float) $paid->where('plan_type', $type)->sum('amount_paid_kes');
        }

        return response()->json([
            'success' => true,
            'data' => [
                'plans' => $plans,
                'campaigns' => $campaigns,
                'audit_logs' => $auditLogs,
                'summary' => [
                    'total_revenue_kes' => (float) $paid->sum('amount_paid_kes'),
                    'active_campaigns' => $campaigns->where('status', 'active')->count(),
                    'total_impressions' => (int) $campaigns->sum('impressions'),
                    'total_clicks' => (int) $campaigns->sum('clicks'),
                    'revenue_by_type' => $byType,
                ],
            ],
        ]);
    }

    public function storePlan(Request $request)
    {
        $validated = $request->validate([
            'name' => 'required|string|min:3|max:80',
            'type' => 'required|in:product_ad,storefront_priority,verified_badge,sms_blast,category_spotlight',
            'description' => 'nullable|string|max:260',
            'price_kes' => 'required|numeric|min:1|max:100000',
            'duration_hours' => 'required|integer|min:1|max:8760',
            'quota_units' => 'nullable|integer|min:1|max:50000',
            'is_active' => 'boolean',
            'is_popular' => 'boolean',
        ]);

        $plan = MonetizationPlan::create(array_merge($validated, [
            'slug' => Str::slug($validated['name']) . '-' . Str::lower(Str::random(4)),
            'sort_order' => (MonetizationPlan::max('sort_order') ?? 0) + 1,
        ]));

        MonetizationAuditLog::create([
            'admin_id' => $request->user()->id,
            'admin_name' => $request->user()->name ?? 'Admin',
            'action' => 'plan_created',
            'target_type' => 'plan',
            'target_id' => (string) $plan->id,
            'target_label' => $plan->name,
            'old_value' => null,
            'new_value' => "KES {$plan->price_kes} / {$plan->duration_hours}h",
        ]);

        return response()->json(['success' => true, 'data' => $plan], 201);
    }

    public function updatePlan(Request $request, MonetizationPlan $plan)
    {
        $validated = $request->validate([
            'name' => 'sometimes|string|min:3|max:80',
            'type' => 'sometimes|in:product_ad,storefront_priority,verified_badge,sms_blast,category_spotlight',
            'description' => 'nullable|string|max:260',
            'price_kes' => 'sometimes|numeric|min:1|max:100000',
            'duration_hours' => 'sometimes|integer|min:1|max:8760',
            'quota_units' => 'nullable|integer|min:1|max:50000',
            'is_active' => 'sometimes|boolean',
            'is_popular' => 'sometimes|boolean',
        ]);

        $oldSummary = "KES {$plan->price_kes} / {$plan->duration_hours}h (" . ($plan->is_active ? 'active' : 'hidden') . ')';
        $plan->update($validated);
        $newSummary = "KES {$plan->price_kes} / {$plan->duration_hours}h (" . ($plan->is_active ? 'active' : 'hidden') . ')';

        MonetizationAuditLog::create([
            'admin_id' => $request->user()->id,
            'admin_name' => $request->user()->name ?? 'Admin',
            'action' => 'plan_updated',
            'target_type' => 'plan',
            'target_id' => (string) $plan->id,
            'target_label' => $plan->name,
            'old_value' => $oldSummary,
            'new_value' => $newSummary,
        ]);

        return response()->json(['success' => true, 'data' => $plan]);
    }

    public function destroyPlan(Request $request, MonetizationPlan $plan)
    {
        $name = $plan->name;
        $oldSummary = "KES {$plan->price_kes} / {$plan->duration_hours}h";
        $plan->delete();

        MonetizationAuditLog::create([
            'admin_id' => $request->user()->id,
            'admin_name' => $request->user()->name ?? 'Admin',
            'action' => 'plan_deleted',
            'target_type' => 'plan',
            'target_id' => (string) $plan->id,
            'target_label' => $name,
            'old_value' => $oldSummary,
            'new_value' => 'Deleted',
        ]);

        return response()->json(['success' => true, 'message' => 'Plan removed']);
    }

    public function updateCampaignStatus(Request $request, MonetizationCampaign $campaign)
    {
        $validated = $request->validate([
            'status' => 'required|in:active,paused,cancelled,expired',
        ]);
        $old = $campaign->status;
        $campaign->update(['status' => $validated['status']]);

        MonetizationAuditLog::create([
            'admin_id' => $request->user()->id,
            'admin_name' => $request->user()->name ?? 'Admin',
            'action' => 'campaign_status_changed',
            'target_type' => 'campaign',
            'target_id' => (string) $campaign->id,
            'target_label' => $campaign->title,
            'old_value' => $old,
            'new_value' => $validated['status'],
        ]);

        return response()->json(['success' => true, 'data' => $campaign]);
    }
}
