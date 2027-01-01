<?php

namespace App\Services;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class AiService
{
    protected ?string $apiKey = null;
    protected string $baseUrl = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent';

    public function __construct()
    {
        $this->apiKey = config('services.gemini.key');
    }

    /**
     * Generate content using Gemini API.
     */
    public function generate(string $prompt): ?string
    {
        try {
            $dbKey = \App\Models\SystemSetting::where('key', 'openai_api_key')->value('value');
        } catch (\Throwable $e) {
            $dbKey = null;
        }
        $openaiKey = !empty($dbKey) ? $dbKey : env('OPENAI_API_KEY');
        if (!empty($openaiKey)) {
            try {
                $response = Http::withToken($openaiKey)
                    ->timeout(10)
                    ->post('https://api.openai.com/v1/chat/completions', [
                        'model' => 'gpt-4o-mini',
                        'messages' => [
                            ['role' => 'user', 'content' => $prompt]
                        ],
                        'temperature' => 0.7,
                        'max_tokens' => 1024,
                    ]);

                if ($response->successful()) {
                    return trim($response->json('choices.0.message.content') ?? '');
                }

                Log::error('OpenAI API Error: ' . $response->body());
            } catch (\Exception $e) {
                Log::error('OpenAI API Exception: ' . $e->getMessage());
            }
        }

        if (!$this->apiKey) {
            Log::warning('Neither OpenAI nor Gemini API key is configured.');
            return null;
        }

        try {
            $response = Http::timeout(5)->post("{$this->baseUrl}?key={$this->apiKey}", [
                'contents' => [
                    [
                        'parts' => [
                            ['text' => $prompt]
                        ]
                    ]
                ],
                'generationConfig' => [
                    'temperature' => 0.7,
                    'topK' => 40,
                    'topP' => 0.95,
                    'maxOutputTokens' => 1024,
                ]
            ]);

            if ($response->successful()) {
                $data = $response->json();
                return $data['candidates'][0]['content']['parts'][0]['text'] ?? null;
            }

            Log::error('Gemini API Error: ' . $response->body());
            return null;

        } catch (\Exception $e) {
            Log::error('Gemini API Exception: ' . $e->getMessage());
            return null;
        }
    }

    /**
     * Expand a search query into related terms and synonyms (English + Swahili).
     */
    public function expandQuery(string $query): array
    {
        $prompt = "Expand the following search query into a list of 5 related keywords or synonyms that a shopper might use in a Kenyan marketplace. 
        Include both English and Swahili terms if applicable.
        Query: '{$query}'
        
        Return the result as a simple comma-separated list of words. No other text.";

        $result = $this->generate($prompt);

        if (!$result) return [$query];

        $terms = explode(',', $result);
        return array_map('trim', array_merge([$query], $terms));
    }

    /**
     * Generate a professional product description for traders.
     * Falls back to a clean Kenyan-market template when no LLM key is configured.
     */
    public function suggestDescription(string $productName, ?string $category = null): ?string
    {
        $prompt = "Write a catchy, professional, and trust-building product description for a Kenyan market item.
        Product: {$productName}
        " . ($category ? "Category: {$category}" : "") . "
        
        Style: Energetic, marketplace-friendly, mentions quality and freshness (if applicable).
        Length: 2-3 sentences.
        Include a touch of Swahili local flair (e.g. 'Karibu', 'Safisha').";

        $generated = $this->generate($prompt);
        if ($generated) {
            return trim($generated);
        }

        $catText = $category ? " from our {$category} selection" : '';
        return "Fresh, quality {$productName}{$catText}, hand-selected for great value and taste. Ready for quick stall pickup or Niletee delivery right to your doorstep. Karibu ujipatie mali safi leo!";
    }

    /**
     * Interactive chat with Soko AI — grounded with real marketplace data & role analytics.
     */
    public function chat(string $message, $user = null): ?string
    {
        $roleInfo     = $user ? "The user is a {$user->role} on Soko Mtaa (name: {$user->name})." : "The user is a guest (not logged in). Remind them to log in for reservations, cart checkout, payments, or personal analytics.";
        $contextBlock = $this->buildMarketplaceContext($message, $user);

        $prompt = "You are 'Soko AI', a helpful assistant for Soko Mtaa, a Kenyan neighbourhood marketplace platform.
{$roleInfo}

IMPORTANT RULES:
- You have access to LIVE marketplace data provided below. Always use this data to answer questions.
- NEVER invent products, prices, delivery fees, ratings, or analytics — only use the real data below.
- If a guest asks to reserve, add to cart, pay, or view private analytics, remind them to log in first and proceed.
- Keep responses concise, friendly, and grounded in the data provided.
- Do NOT use markdown asterisks (*) for bullet points. Use dashes (-) or numbers.
- Do NOT use double asterisks (**) for bold. Capitalise key words instead.

{$contextBlock}

User message: '{$message}'";

        return $this->generate($prompt);
    }

    /**
     * Query the database and build a context block relevant to the user's message and role.
     */
    private function buildMarketplaceContext(string $message, $user = null): string
    {
        $lower = strtolower($message);
        $lines = [];

        try {
            // ── Markets & Occupancy ──────────────────────────────────────────
            if (preg_match('/market|soko|stall|map|area|near|karibu/', $lower)) {
                $markets = \App\Models\Market::where('is_active', true)
                    ->withCount([
                        'stalls',
                        'stalls as occupied_stalls_count' => fn ($q) => $q->where('status', 'occupied'),
                    ])
                    ->limit(10)
                    ->get();

                if ($markets->isNotEmpty()) {
                    $lines[] = "ACTIVE MARKETS:";
                    foreach ($markets as $m) {
                        $lines[] = "- {$m->name} ({$m->location}) | {$m->occupied_stalls_count}/{$m->stalls_count} stalls occupied";
                    }
                    $lines[] = "";
                }
            }

            // ── Delivery Fee Bands (DB-backed — zero hardcoded fees) ─────────
            if (preg_match('/deliver|rider|niletee|sasa|drop.?point|fee|cost|shipping/', $lower)) {
                $bands = \App\Models\DeliveryFeeBand::orderBy('min_km')->get();
                if ($bands->isNotEmpty()) {
                    $lines[] = "DELIVERY FEE BANDS (KSh, per market basket):";
                    foreach ($bands as $b) {
                        $lines[] = "- {$b->min_km} to {$b->max_km} km: Drop point KSh {$b->drop_point_fee} | Niletee na Rider KSh {$b->na_rider_fee} | Niletee Sasa KSh {$b->sasa_fee}";
                    }
                    $maxKm = $bands->max('max_km');
                    $lines[] = "- Beyond {$maxKm} km: Pickup only.";
                    $lines[] = "";
                }
            }

            // ── All Registered Traders (Managed + Independent) ───────────────
            $traderMatches = \App\Models\Trader::with(['market', 'stall', 'products' => function ($q) {
                $q->where('is_active', true)->limit(5);
            }])
            ->whereHas('user', fn ($q) => $q->where('is_active', true))
            ->where(function ($q) use ($lower) {
                $q->whereRaw('LOWER(business_name) LIKE ?', ["%{$lower}%"])
                  ->orWhereRaw('LOWER(business_name_sw) LIKE ?', ["%{$lower}%"]);
            })
            ->limit(5)
            ->get();

            if ($traderMatches->isNotEmpty()) {
                $lines[] = "TRADERS FOUND IN MARKETPLACE:";
                foreach ($traderMatches as $t) {
                    $status = $t->is_currently_open ? 'Active (Open)' : 'Inactive (Closed)';
                    $type   = $t->stall_type === 'independent' ? 'Independent' : 'Market Stall';
                    $market = $t->market?->name ?? 'Unknown market';
                    $stall  = $t->stall?->stall_number ? "Stall {$t->stall->stall_number}" : $type;
                    $rating = number_format((float) $t->average_rating, 1);
                    $lines[] = "- {$t->business_name} | {$market} | {$stall} | Rating: {$rating}/5 | {$status}";
                    if ($t->products->isNotEmpty()) {
                        $lines[] = "  Products: " . $t->products->pluck('name')->implode(', ');
                    }
                }
                $lines[] = "";
            }

            // ── Product Search ───────────────────────────────────────────────
            $stopWords = ['the', 'for', 'from', 'with', 'and', 'can', 'you', 'are', 'trader', 'products', 'shop', 'store', 'find', 'show', 'check', 'please', 'what', 'how', 'any', 'all'];
            $words     = array_filter(
                explode(' ', preg_replace('/[^a-z0-9 ]/', '', $lower)),
                fn ($w) => strlen($w) >= 3 && !in_array($w, $stopWords)
            );

            if (!empty($words)) {
                $productQ = \App\Models\Product::with(['trader.market'])
                    ->where('is_active', true)
                    ->where(function ($q) use ($words) {
                        foreach ($words as $word) {
                            $q->orWhereRaw('LOWER(products.name) LIKE ?', ["%{$word}%"])
                              ->orWhereRaw('LOWER(products.name_sw) LIKE ?', ["%{$word}%"]);
                        }
                    })
                    ->limit(8)
                    ->get();

                if ($productQ->isNotEmpty()) {
                    $lines[] = "PRODUCTS FOUND IN MARKETPLACE:";
                    foreach ($productQ as $p) {
                        $traderName = $p->trader?->business_name ?? 'Unknown trader';
                        $market     = $p->trader?->market?->name ?? 'Unknown market';
                        $price      = 'KES ' . number_format((float) $p->price, 0);
                        $stock      = $p->stock_status === 'available' ? 'In stock' : ($p->stock_status === 'low' ? 'Low stock' : 'Out of stock');
                        $lines[]    = "- {$p->name}" . ($p->name_sw ? " ({$p->name_sw})" : '') . " | {$price}/{$p->unit} | {$stock} | Sold by: {$traderName} at {$market}";
                    }
                    $lines[] = "";
                }
            }

            // ── Role-Scoped Live Analytics ───────────────────────────────────
            if ($user) {
                if ($user->role === 'trader' && $user->trader) {
                    $traderId   = $user->trader->id;
                    $revenue    = \App\Models\Reservation::where('trader_id', $traderId)->whereIn('status', ['paid', 'ready', 'completed'])->sum('total_amount');
                    $pending    = \App\Models\Reservation::where('trader_id', $traderId)->where('status', 'pending')->count();
                    $lowStock   = \App\Models\Product::where('trader_id', $traderId)->where('stock_status', 'low')->count();
                    $outOfStock = \App\Models\Product::where('trader_id', $traderId)->where('stock_status', 'out_of_stock')->count();
                    $lines[] = "TRADER ANALYTICS FOR {$user->trader->business_name}:";
                    $lines[] = "- Revenue: KES " . number_format((float) $revenue, 0) . " | Pending orders: {$pending} | Low stock: {$lowStock} | Out of stock: {$outOfStock}";
                    $lines[] = "";
                } elseif ($user->role === 'admin') {
                    $totalMarkets  = \App\Models\Market::where('is_active', true)->count();
                    $totalStalls   = \App\Models\Stall::count();
                    $occupied      = \App\Models\Stall::where('status', 'occupied')->count();
                    $totalTraders  = \App\Models\Trader::count();
                    $openComplaints = \App\Models\Complaint::where('status', 'open')->count();
                    $unpaidFees    = \App\Models\MarketFee::where('status', 'unpaid')->count();
                    $lines[] = "ADMIN ANALYTICS SNAPSHOT:";
                    $lines[] = "- Active markets: {$totalMarkets} | Stalls occupied: {$occupied}/{$totalStalls} | Registered traders: {$totalTraders}";
                    $lines[] = "- Open complaints: {$openComplaints} | Unpaid market fee records: {$unpaidFees}";
                    $lines[] = "";
                } elseif ($user->role === 'delivery') {
                    $available = \App\Models\Reservation::where('delivery_option', true)
                        ->where('status', 'ready')
                        ->where('delivery_status', 'pending_assignment')
                        ->whereNull('delivery_rider_id')
                        ->count();
                    $active = \App\Models\Reservation::where('delivery_rider_id', $user->id)
                        ->whereIn('delivery_status', ['assigned', 'picked_up', 'in_transit'])
                        ->count();
                    $balance = (float) ($user->deliveryProfile?->earnings_balance ?? 0);
                    $lines[] = "RIDER SUMMARY:";
                    $lines[] = "- Ready jobs on board: {$available} | Active deliveries: {$active} | Earnings balance: KES " . number_format($balance, 0);
                    $lines[] = "";
                } else {
                    $resCount = \App\Models\Reservation::where('resident_id', $user->id)->where('status', 'pending')->count();
                    $lines[] = "RESIDENT ACCOUNT SUMMARY:";
                    $lines[] = "- Pending reservations awaiting payment: {$resCount}";
                    $lines[] = "";
                }
            }

            // ── Overview fallback of registered traders ──────────────────────
            if (empty($lines)) {
                $allTraders = \App\Models\Trader::with('market')
                    ->whereHas('user', fn ($q) => $q->where('is_active', true))
                    ->orderByDesc('average_rating')
                    ->limit(6)
                    ->get();

                if ($allTraders->isNotEmpty()) {
                    $lines[] = "REGISTERED TRADERS ON SOKO MTAA:";
                    foreach ($allTraders as $t) {
                        $status = $t->is_currently_open ? 'Active (Open)' : 'Inactive (Closed)';
                        $market = $t->market?->name ?? 'Unknown';
                        $rating = number_format((float) $t->average_rating, 1);
                        $lines[] = "- {$t->business_name} | {$market} | Rating: {$rating}/5 | {$status}";
                    }
                    $lines[] = "";
                }
            }

        } catch (\Throwable $e) {
            \Illuminate\Support\Facades\Log::warning('AiService: context build failed', ['error' => $e->getMessage()]);
        }

        if (empty($lines)) {
            return "MARKETPLACE DATA: No specific data found for this query. Answer based on general Soko Mtaa knowledge.";
        }

        return "LIVE MARKETPLACE DATA (use this to answer the user):\n" . implode("\n", $lines);
    }

    /**
     * Get data-backed marketplace trends from live reservations, falling back to AI.
     */
    public function getTrends(): array
    {
        try {
            $top = \App\Models\Product::where('is_active', true)
                ->orderByDesc('total_reservations')
                ->limit(5)
                ->pluck('name')
                ->all();
            if (!empty($top)) {
                return $top;
            }
        } catch (\Throwable $e) {
            // fall through to LLM
        }

        $prompt = "Generate a list of 5 currently trending items or categories in a Kenyan urban marketplace (e.g., 'Fresh Sukuma Wiki', 'Organic Avocadoes').
        Return as a simple comma-separated list.";

        $result = $this->generate($prompt);
        if (!$result) return [];

        return array_map('trim', explode(',', $result));
    }

    /**
     * Generate strategic planning insights based on market data.
     */
    public function generatePlanningInsights(array $data): array
    {
        $prompt = "You are an AI urban planning consultant for Soko Mtaa, a Kenyan marketplace platform. 
        Based on the following market data, generate 3 professional, actionable strategic insights for county administrators.
        Data:
        - Occupancy Rate: {$data['occupancy_rate']}%
        - Peak Activity Hour: {$data['peak_hour']}
        - Top Trading Category: {$data['top_category']}
        - Reservation Volume Trend: " . json_encode($data['reservation_trend']) . "
        
        Return the response as a JSON array of objects with these fields:
        'type': (string, one of: infrastructure, operations, category, security, financial)
        'title': (string, short punchy title)
        'description': (string, 2-3 sentences of professional advice)
        'priority': (string, one of: high, medium, low)
        
        ONLY return the raw JSON array. No markdown, no triple backticks.";

        $result = $this->generate($prompt);

        if (!$result) return [];

        try {
            // Clean markdown if AI included it
            $cleaned = preg_replace('/^```json\n?|\n?```$/', '', trim($result));
            return json_decode($cleaned, true) ?? [];
        } catch (\Exception $e) {
            return [];
        }
    }
}
