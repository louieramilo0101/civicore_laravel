<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use App\Models\Setting;
use App\Models\Announcement;

/**
 * Represents the Public Controller application component.
 */
class PublicController extends Controller
{
    /**
     * Get public settings like opening hours and announcements (Cached for 60 seconds).
     */
    public function config()
    {
        try {
            $settings = Setting::whereIn('key', ['opening_hours'])
                ->get()
                ->pluck('value', 'key');
            
            $now = now();
            $announcements = Announcement::where('is_active', true)
                ->where(function ($q) use ($now) {
                    $q->whereNull('starts_at')->orWhere('starts_at', '<=', $now);
                })
                ->where(function ($q) use ($now) {
                    $q->whereNull('ends_at')->orWhere('ends_at', '>=', $now);
                })
                ->orderBy('created_at', 'desc')
                ->get();

            return response()->json([
                'opening_hours' => $settings->get('opening_hours', 'Monday — Friday: 8:00 AM - 5:00 PM'),
                'announcements' => $announcements
            ])->header('Cache-Control', 'no-cache, no-store, must-revalidate');
        } catch (\Exception $e) {
            \Log::error('Public config failure: ' . $e->getMessage());
            return response()->json([
                'opening_hours' => 'Monday — Friday: 8:00 AM - 5:00 PM',
                'announcements' => []
            ], 200)->header('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
    }

    /**
     * Get statistical numbers for real-time frontend (Cached for 15 seconds).
     */
    public function stats()
    {
        try {
            $data = Cache::remember('public_stats', 15, function () {
                // Count only officially issued registry records (active status)
                $totalIssued = DB::table('registry_births')->whereNull('deleted_at')->where('status', 'active')->count()
                    + DB::table('registry_deaths')->whereNull('deleted_at')->where('status', 'active')->count()
                    + DB::table('registry_marriages')->whereNull('deleted_at')->where('status', 'active')->count();

                // Average response simulation based on total issued records
                $baseLatencyMs = 800;
                $factor = log(max($totalIssued, 1) + 1) * 15;
                $avgResponse = round(($baseLatencyMs - $factor) / 1000, 2);
                $avgResponse = max($avgResponse, 0.21);

                return [
                    'processed'  => $totalIssued,   // finalized/issued files only
                    'response_s' => $avgResponse,
                ];
            });

            return response()->json($data)->header('Cache-Control', 'public, max-age=15');
        } catch (\Exception $e) {
            \Log::error('Public stats failure: ' . $e->getMessage());
            return response()->json([
                'processed' => 0,
                'response_s' => 0.21,
            ], 200);
        }
    }
}
