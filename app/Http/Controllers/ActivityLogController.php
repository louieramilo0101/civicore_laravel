<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Represents the Activity Log Controller application component.
 */
class ActivityLogController extends Controller
{
    /**
     * Store a new activity log entry
     */
    public function store(Request $request)
    {
        $request->validate([
            'action' => 'required|string',
            'record_type' => 'required|string',
            'record_id' => 'required|integer',
            'details' => 'nullable|string',
        ]);

        $userName = $request->input('user_name', 'System');
        
        DB::table('activity_logs')->insert([
            'user_name' => $userName,
            'action' => $request->action,
            'record_type' => $request->record_type,
            'record_id' => $request->record_id,
            'details' => $request->details,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json(['message' => 'Activity logged successfully']);
    }

    /**
     * Get recent activity logs for the history tab
     */
    public function index(Request $request)
    {
        $query = DB::table('activity_logs');

        // Document-specific scope: strictly track document attachments, views, and deletions
        if ($request->query('scope') === 'document' || $request->query('type') === 'document') {
            $query->where(function ($q) {
                $q->whereIn('action', [
                    'Document Attached',
                    'Attached to Ticket',
                    'Viewed',
                    'Document Viewed',
                    'Deleted',
                    'Document Deleted',
                    'Deleted (Bulk)'
                ])->orWhere(function ($sub) {
                    $sub->whereIn('record_type', ['Document', 'Issuance'])
                        ->where(function ($act) {
                            $act->where('action', 'like', '%Attached%')
                                ->orWhere('action', 'like', '%View%')
                                ->orWhere('action', 'like', '%Delet%');
                        });
                });
            });
        }

        if ($request->has('record_type') && !empty($request->record_type)) {
            $query->where('record_type', $request->record_type);
        }

        $logs = $query->orderBy('created_at', 'desc')
            ->limit(500)
            ->get();

        return response()->json($logs);
    }

    /**
     * GET /api/accounts/activity-logs  (Admin only)
     * Returns activity_logs rows where record_type = 'Account', newest first.
     */
    public function accountLogs(Request $request)
    {
        $query = DB::table('activity_logs')
            ->where('record_type', 'Account');

        // Optional: filter by action keyword
        if ($request->filled('action')) {
            $query->where('action', 'like', '%' . $request->input('action') . '%');
        }

        // Optional: search by actor name or details
        if ($request->filled('search')) {
            $term = $request->input('search');
            $query->where(function ($q) use ($term) {
                $q->where('user_name', 'like', "%{$term}%")
                  ->orWhere('details', 'like', "%{$term}%");
            });
        }

        $logs = $query->orderBy('created_at', 'desc')
            ->limit(1000)
            ->get();

        return response()->json($logs);
    }
}
