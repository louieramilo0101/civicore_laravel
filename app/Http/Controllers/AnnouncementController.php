<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use App\Models\Announcement;
use App\Models\User;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;

/**
 * Represents the Announcement Controller application component.
 */
class AnnouncementController extends Controller
{
    private const MAX_ANNOUNCEMENTS = 10;

    /**
     * Auth check for Admins
     */
    private function checkAdmin(Request $request)
    {
        $userId = $request->session()->get('user_id');
        $actor = $userId ? User::find($userId) : null;
        if (!$actor || !in_array($actor->role, ['Admin', 'SuperAdmin'])) {
            return false;
        }
        return true;
    }

    /**
     * Executes the index operation.
     */
    public function index()
    {
        try {
            return response()->json(Announcement::orderBy('created_at', 'desc')->get())
                ->header('Cache-Control', 'no-cache, no-store, must-revalidate');
        } catch (\Exception $e) {
            \Log::error('Announcements load failure: ' . $e->getMessage());
            return response()->json([], 200)
                ->header('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
    }

    /**
     * Executes the store operation.
     */
    public function store(Request $request)
    {
        if (!$this->checkAdmin($request)) {
            return response()->json(['error' => 'Unauthorized'], 403);
        }

        if (Announcement::count() >= self::MAX_ANNOUNCEMENTS) {
            return response()->json([
                'error' => 'Maximum limit of ' . self::MAX_ANNOUNCEMENTS . ' announcements reached. Please delete an existing announcement first.'
            ], 422);
        }

        $validator = Validator::make($request->all(), [
            'message' => 'required|string|max:400',
            'is_active' => 'boolean',
            'starts_at' => 'nullable|date',
            'ends_at' => 'nullable|date|after_or_equal:starts_at',
        ]);

        if ($validator->fails()) {
            return response()->json(['error' => $validator->errors()->first()], 400);
        }

        $userId = $request->session()->get('user_id');
        $actor = $userId ? User::find($userId) : null;
        $actorName = $actor ? $actor->name : 'System';

        $announcement = Announcement::create([
            'message' => $request->input('message'),
            'is_active' => $request->input('is_active', true),
            'starts_at' => $request->input('starts_at') ?: null,
            'ends_at' => $request->input('ends_at') ?: null,
            'created_by_name' => $actorName,
        ]);

        DB::table('activity_logs')->insert([
            'user_name' => $actorName,
            'action' => 'Created Announcement',
            'record_type' => 'Announcement',
            'record_id' => $announcement->id,
            'details' => 'Created announcement: ' . $announcement->message,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Cache::forget('public_config');

        return response()->json(['success' => true, 'announcement' => $announcement]);
    }

    /**
     * Executes the update operation.
     */
    public function update(Request $request, $id)
    {
        if (!$this->checkAdmin($request)) {
            return response()->json(['error' => 'Unauthorized'], 403);
        }

        $validator = Validator::make($request->all(), [
            'message' => 'sometimes|required|string|max:400',
            'is_active' => 'boolean',
            'starts_at' => 'nullable|date',
            'ends_at' => 'nullable|date|after_or_equal:starts_at',
        ]);

        if ($validator->fails()) {
            return response()->json(['error' => $validator->errors()->first()], 400);
        }

        $announcement = Announcement::findOrFail($id);

        $userId = $request->session()->get('user_id');
        $actor = $userId ? User::find($userId) : null;
        $actorName = $actor ? $actor->name : 'System';

        $wasActive = $announcement->is_active;
        $isStatusToggleOnly = $request->has('is_active') && !$request->has('message') && !$request->has('starts_at') && !$request->has('ends_at');

        if ($request->has('message')) {
            $announcement->message = $request->input('message');
        }
        if ($request->has('is_active')) {
            $announcement->is_active = $request->boolean('is_active');
        }
        if ($request->has('starts_at')) {
            $announcement->starts_at = $request->input('starts_at') ?: null;
        }
        if ($request->has('ends_at')) {
            $announcement->ends_at = $request->input('ends_at') ?: null;
        }
        $announcement->updated_by_name = $actorName;

        $announcement->save();

        if ($isStatusToggleOnly && $wasActive !== $announcement->is_active) {
            $action = $announcement->is_active ? 'Set Announcement Live' : 'Hid Announcement';
            $details = ($announcement->is_active ? 'Set live' : 'Hid') . ' announcement: ' . $announcement->message;
        } else {
            $action = 'Updated Announcement';
            $details = 'Updated announcement: ' . $announcement->message;
        }

        DB::table('activity_logs')->insert([
            'user_name' => $actorName,
            'action' => $action,
            'record_type' => 'Announcement',
            'record_id' => $announcement->id,
            'details' => $details,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        Cache::forget('public_config');

        return response()->json(['success' => true, 'announcement' => $announcement]);
    }

    /**
     * Executes the destroy operation.
     */
    public function destroy(Request $request, $id)
    {
        if (!$this->checkAdmin($request)) {
            return response()->json(['error' => 'Unauthorized'], 403);
        }

        $announcement = Announcement::find($id);
        if ($announcement) {
            $message = $announcement->message;
            $announcement->delete();

            $userId = $request->session()->get('user_id');
            $actor = $userId ? User::find($userId) : null;
            $actorName = $actor ? $actor->name : 'System';

            DB::table('activity_logs')->insert([
                'user_name' => $actorName,
                'action' => 'Deleted Announcement',
                'record_type' => 'Announcement',
                'record_id' => $id,
                'details' => 'Deleted announcement: ' . $message,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            Cache::forget('public_config');
        }

        return response()->json(['success' => true]);
    }
}
