<?php

namespace App\Http\Controllers\Public;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Market;
use App\Models\Trader;
use Illuminate\Http\JsonResponse;

class MapController extends Controller
{
    /**
     * Discover markets and all registered traders (managed + independent)
     * within a bounding box.
     */
    public function discover(Request $request): JsonResponse
    {
        $n = $request->query('n');
        $s = $request->query('s');
        $e = $request->query('e');
        $w = $request->query('w');

        // Markets: Must be active and have coordinates
        $marketsQuery = Market::where('is_active', true)
            ->whereNotNull('latitude')
            ->whereNotNull('longitude')
            ->withCount(['stalls as active_stalls_count' => function ($q) {
                $q->where('status', 'occupied');
            }]);

        // All registered traders whose user is active, resolving coordinates
        // from trader first, then falling back to their market's coordinates.
        $tradersQuery = Trader::query()
            ->select('traders.*')
            ->leftJoin('markets', 'traders.market_id', '=', 'markets.id')
            ->whereHas('user', function ($q) {
                $q->where('is_active', true);
            })
            ->whereRaw('COALESCE(traders.latitude, markets.latitude) IS NOT NULL')
            ->whereRaw('COALESCE(traders.longitude, markets.longitude) IS NOT NULL')
            ->with([
                'market:id,name,location,estate,latitude,longitude',
                'stall:id,stall_number,block,zone,status',
            ])
            ->withCount('products');

        if ($n && $s && $e && $w) {
            $marketsQuery->whereBetween('latitude', [$s, $n])
                         ->whereBetween('longitude', [$w, $e]);

            $tradersQuery->whereRaw('COALESCE(traders.latitude, markets.latitude) BETWEEN ? AND ?', [$s, $n])
                         ->whereRaw('COALESCE(traders.longitude, markets.longitude) BETWEEN ? AND ?', [$w, $e]);
        }

        // Limit results to avoid massive payloads
        $markets = $marketsQuery->limit(50)->get();
        $traders = $tradersQuery->limit(200)->get()->map(function ($trader) {
            return $this->hydrateEffectiveCoords($trader);
        });

        $activeCount   = $traders->where('is_currently_open', true)->count();
        $inactiveCount = $traders->count() - $activeCount;

        $fallbackLocation = null;
        if ($request->query('needs_fallback') === 'true') {
            $fallbackMarket = Market::where('is_active', true)
                ->whereNotNull('latitude')
                ->first();
            if ($fallbackMarket) {
                $fallbackLocation = [
                    'latitude'  => (float) $fallbackMarket->latitude,
                    'longitude' => (float) $fallbackMarket->longitude,
                ];
            } else {
                // Nairobi CBD
                $fallbackLocation = [
                    'latitude'  => -1.286389,
                    'longitude' => 36.817223,
                ];
            }
        }

        return response()->json([
            'status' => 'success',
            'data'   => [
                'markets'                => $markets,
                'traders'                => $traders->values(),
                'active_traders_count'   => $activeCount,
                'inactive_traders_count' => $inactiveCount,
                'fallback_location'      => $fallbackLocation,
            ]
        ]);
    }

    /**
     * Find markets and all registered traders (managed + independent) within
     * a radius of a given location. Defaults to 5 km.
     * Uses the Haversine formula to calculate great-circle distances.
     *
     * @param  \Illuminate\Http\Request  $request
     *   - lat    float  Latitude of the user's location (required)
     *   - lng    float  Longitude of the user's location (required)
     *   - radius float  Search radius in kilometres (default: 5, max: 200)
     */
    public function nearby(Request $request): JsonResponse
    {
        $request->validate([
            'lat'    => 'required|numeric|between:-90,90',
            'lng'    => 'required|numeric|between:-180,180',
            'radius' => 'nullable|numeric|min:0.5|max:200',
        ]);

        $lat    = (float) $request->lat;
        $lng    = (float) $request->lng;
        $radius = (float) ($request->radius ?? 5);

        $marketHaversine = "(
            6371 * acos(
                cos( radians(?) )
                * cos( radians( markets.latitude ) )
                * cos( radians( markets.longitude ) - radians(?) )
                + sin( radians(?) ) * sin( radians( markets.latitude ) )
            )
        )";

        $traderHaversine = "(
            6371 * acos(
                cos( radians(?) )
                * cos( radians( COALESCE(traders.latitude, markets.latitude) ) )
                * cos( radians( COALESCE(traders.longitude, markets.longitude) ) - radians(?) )
                + sin( radians(?) ) * sin( radians( COALESCE(traders.latitude, markets.latitude) ) )
            )
        )";

        // ── Markets ──────────────────────────────────────────────────────────
        $markets = Market::where('is_active', true)
            ->whereNotNull('latitude')
            ->whereNotNull('longitude')
            ->selectRaw(
                "markets.*, ROUND({$marketHaversine}, 2) AS distance_km",
                [$lat, $lng, $lat]
            )
            ->withCount(['stalls as active_stalls_count' => function ($q) {
                $q->where('status', 'occupied');
            }])
            ->whereRaw("{$marketHaversine} <= (? + 0)", [$lat, $lng, $lat, $radius])
            ->orderBy('distance_km')
            ->limit(50)
            ->get();

        // ── All Registered Traders (Managed + Independent) ───────────────────
        $traders = Trader::query()
            ->leftJoin('markets', 'traders.market_id', '=', 'markets.id')
            ->whereHas('user', function ($q) {
                $q->where('is_active', true);
            })
            ->whereRaw('COALESCE(traders.latitude, markets.latitude) IS NOT NULL')
            ->whereRaw('COALESCE(traders.longitude, markets.longitude) IS NOT NULL')
            ->selectRaw(
                "traders.*, ROUND({$traderHaversine}, 2) AS distance_km",
                [$lat, $lng, $lat]
            )
            ->with([
                'market:id,name,location,estate,latitude,longitude',
                'stall:id,stall_number,block,zone,status',
            ])
            ->withCount('products')
            ->whereRaw("{$traderHaversine} <= (? + 0)", [$lat, $lng, $lat, $radius])
            ->orderBy('distance_km')
            ->limit(200)
            ->get()
            ->map(function ($trader) {
                return $this->hydrateEffectiveCoords($trader);
            });

        $activeCount   = $traders->where('is_currently_open', true)->count();
        $inactiveCount = $traders->count() - $activeCount;

        return response()->json([
            'status' => 'success',
            'data'   => [
                'markets'                => $markets,
                'traders'                => $traders->values(),
                'user_location'          => ['latitude' => $lat, 'longitude' => $lng],
                'radius_km'              => $radius,
                'active_traders_count'   => $activeCount,
                'inactive_traders_count' => $inactiveCount,
                'total'                  => $markets->count() + $traders->count(),
            ]
        ]);
    }

    /**
     * Resolve effective latitude/longitude so managed traders without custom
     * pins still appear on the map at their market's location.
     */
    private function hydrateEffectiveCoords(Trader $trader): Trader
    {
        if ($trader->latitude === null && $trader->market?->latitude !== null) {
            $trader->latitude = $trader->market->latitude;
            $trader->longitude = $trader->market->longitude;
            $trader->setAttribute('location_source', 'market');
        } else {
            $trader->setAttribute('location_source', $trader->latitude !== null ? 'custom' : 'none');
        }

        return $trader;
    }
}
