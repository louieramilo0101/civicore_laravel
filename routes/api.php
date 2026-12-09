<?php

/**
 * Registers the application's API routes and middleware groups.
 */
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\DocumentController;
use App\Http\Controllers\RegistryController;
use App\Http\Controllers\ArchiveController;
use App\Http\Controllers\IssuanceController;
use App\Http\Controllers\TicketIssuanceController;
use App\Http\Controllers\BarangayController;
use App\Http\Controllers\TemplateController;
use App\Http\Controllers\OcrController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\SettingController;
use App\Http\Controllers\PublicController;
use App\Http\Controllers\AnnouncementController;
use App\Http\Controllers\VerificationController;
use App\Http\Controllers\TicketController;
use App\Http\Controllers\BackupController;
use App\Http\Controllers\RumMetricsController;

/*
|--------------------------------------------------------------------------
| API Routes
|--------------------------------------------------------------------------
|
| All routes use the 'web' middleware group so that Laravel session cookies
| (laravel_session) are available — required for session-based auth.
|
*/

Route::middleware('api')->group(function () {

    // ── Public APIs (no session start required)
    Route::get('/public/config',    [PublicController::class, 'config']);
    Route::get('/public/stats',     [PublicController::class, 'stats']);
    Route::get('/announcements',    [AnnouncementController::class, 'index']);
    Route::get('/templates',        [TemplateController::class, 'index']);
    Route::get('/templates/preview', [TemplateController::class, 'getPreview']);
    Route::get('/public/tickets/{token}',  [TicketController::class, 'showByToken']);

    // Public ticket creation with IP rate limiting (10 req / min)
    Route::middleware('throttle:10,1')->group(function () {
        Route::post('/public/tickets', [TicketController::class, 'store']);
        Route::post('/v1/tickets',     [TicketController::class, 'store']);
    });

    // V1 Public API Routes
    Route::get('/v1/tickets/{token}',      [TicketController::class, 'showByToken']);
    Route::post('/v1/tickets/scan',        [TicketController::class, 'scanCheckIn']);

    // Real User Monitoring (RUM) metric collection
    Route::post('/rum/metrics',            [RumMetricsController::class, 'store']);
});

Route::middleware('web')->group(function () {

    // ── Auth (Unprotected / Session starting) ────────────────────────────────
    Route::post('/login',           [AuthController::class, 'login']);
    Route::get('/session',          [AuthController::class, 'session']);

    // ── Protected Routes (Require Session Auth) ──────────────────────────────
    Route::middleware('auth.session')->group(function () {
        Route::post('/logout',          [AuthController::class, 'logout']);
        Route::post('/change-password', [AuthController::class, 'changePassword']);
        Route::post('/verify-password', [AuthController::class, 'verifyPassword']);

        // Users (General Profile Actions)
        Route::get('/users',                [UserController::class, 'index']);
        Route::get('/users/{id}',           [UserController::class, 'show']);
        Route::put('/users/{id}/profile',   [UserController::class, 'updateProfile']);

        // Dashboard
        Route::get('/dashboard/stats',      [DashboardController::class, 'stats']);

        // Email Verification
        Route::post('/verification/send',   [VerificationController::class, 'send']);
        Route::post('/verification/verify', [VerificationController::class, 'verify']);

        // Documents
        Route::get('/documents/available-months',   [DocumentController::class, 'availableMonths']);
        Route::get('/documents/export',             [DocumentController::class, 'exportReport']);
        Route::get('/documents',                    [DocumentController::class, 'index']);
        Route::get('/documents/history',            [DocumentController::class, 'history']);
        Route::post('/documents',                   [DocumentController::class, 'store']);
        Route::post('/documents/manual',            [DocumentController::class, 'storeManual']);
        Route::put('/documents/{id}',               [DocumentController::class, 'update']);
        Route::delete('/documents/{id}',            [DocumentController::class, 'destroy']);
        Route::post('/documents/upload',            [DocumentController::class, 'upload']);
        Route::post('/documents/{id}/quick-approve', [DocumentController::class, 'quickApprove']);
        Route::post('/documents/bulk-process',        [DocumentController::class, 'bulkProcess']);
        Route::post('/documents/bulk-approve',        [DocumentController::class, 'bulkApprove']);
        Route::post('/documents/bulk-delete',         [DocumentController::class, 'bulkDelete']);
        Route::post('/documents/{id}/toggle-ocr',   [DocumentController::class, 'toggleOcr']);
        Route::get('/documents/download/{id}',      [DocumentController::class, 'download']);
        Route::get('/documents/view/{id}',          [DocumentController::class, 'view']);
        Route::get('/documents/view-image/{id}',    [DocumentController::class, 'viewImage']);
        Route::get('/documents/download-txt/{id}',  [DocumentController::class, 'downloadTxt']);
        Route::post('/documents/{id}/check-duplicate', [DocumentController::class, 'checkDuplicate']);
        Route::get('/documents/archived', [DocumentController::class, 'archived']);

        // OCR
        Route::post('/ocr/process', [OcrController::class, 'process']);
        Route::get('/documents/{id}/status', function ($id) {
            $doc = DB::selectOne("SELECT status FROM documents WHERE id = ?", [$id]);
            return response()->json(['status' => $doc ? $doc->status : 'not_found']);
        });

        // Registry Database (Birth, Death, Marriage)
        Route::get('/registry',                           [RegistryController::class, 'index']);
        Route::get('/registry/{type}/{id}',               [RegistryController::class, 'show']);
        Route::post('/registry',                          [RegistryController::class, 'store']);
        Route::put('/registry/{type}/{id}',               [RegistryController::class, 'update']);
        Route::delete('/registry/{type}/{id}',            [RegistryController::class, 'destroy']);
        Route::post('/registry/{type}/{id}/restore',      [RegistryController::class, 'restore']);
        Route::get('/registry/next-cert-number/{type}',   [RegistryController::class, 'nextCertNumber']);
        Route::get('/registry/for-attach',            [RegistryController::class, 'forAttach']);

        // OCR Search (used by scan-to-search modal)
        Route::post('/issuances/ocr-search', [IssuanceController::class, 'ocrSearch']);

        // Archive Manager
        Route::get('/archive',                            [ArchiveController::class, 'index']);
        Route::post('/archive/{type}/{id}/restore',       [ArchiveController::class, 'restoreRegistry']);
        Route::delete('/archive/{type}/{id}',             [ArchiveController::class, 'purgeRegistry']);
        Route::post('/archive/tickets/{id}/restore',      [ArchiveController::class, 'restoreTicket']);
        Route::delete('/archive/tickets/{id}',            [ArchiveController::class, 'purgeTicket']);
        Route::get('/archive/activity-logs',              [ArchiveController::class, 'activityLogs']);

        // Ticket Issuances (citizen-request copies — separate from Registry Database)
        Route::get('/ticket-issuances',           [TicketIssuanceController::class, 'index']);
        Route::delete('/ticket-issuances/{id}',   [TicketIssuanceController::class, 'destroy']);
        Route::post('/ticket-issuances/{id}/undo',[TicketIssuanceController::class, 'undo']);

        // Barangays
        Route::get('/barangays', [BarangayController::class, 'index']);

        // Activity Logs
        Route::get('/activity-logs',     [ActivityLogController::class, 'index']);
        Route::post('/activity-logs',    [ActivityLogController::class, 'store']);

        Route::get('/tickets',                     [TicketController::class, 'index']);
        Route::put('/tickets/{id}/status',         [TicketController::class, 'updateStatus']);
        Route::post('/tickets/{id}/link-document', [TicketController::class, 'linkDocument']);
        Route::post('/tickets/walk-in',            [TicketController::class, 'storeWalkIn']);
        Route::get('/tickets/archived',            [TicketController::class, 'archived']);
        Route::post('/tickets/{id}/restore',       [TicketController::class, 'restore']);
        Route::post('/tickets/{id}/recover',     [TicketController::class, 'recover']);
        Route::delete('/tickets/{id}/purge',       [TicketController::class, 'purge']);
        Route::delete('/tickets/{id}',             [TicketController::class, 'destroy']);

        // V1 Staff API Routes
        Route::get('/v1/tickets',                  [TicketController::class, 'index']);
        Route::get('/v1/staff/tickets/digital-stats', [TicketController::class, 'digitalStats']);
        Route::patch('/v1/tickets/{id}/attach',    [TicketController::class, 'attachDocument']);
        Route::patch('/v1/tickets/{id}/cancel',    [TicketController::class, 'cancelTicket']);
        Route::post('/v1/tickets/{id}/issue',      [TicketController::class, 'issueDocument']);
        Route::post('/v1/tickets/walk-in',         [TicketController::class, 'storeWalkIn']);
        Route::get('/v1/tickets/{id}/consent-form', [TicketController::class, 'getConsentForm']);
        Route::get('/tickets/{id}/consent-form',    [TicketController::class, 'getConsentForm']);

        // Document Undo (Restore) accessible to all authenticated users
        Route::post('/documents/{id}/undo',         [DocumentController::class, 'undo']);
        Route::delete('/documents/{id}/purge',      [DocumentController::class, 'purge']);

        // ── Admin-Only Routes (Require Admin/SuperAdmin Role) ────────────────
        Route::middleware('admin')->group(function () {

            // Template Configuration
            Route::post('/templates/upload',            [TemplateController::class, 'upload']);
            Route::post('/templates/config',            [TemplateController::class, 'updateConfig']);

            // Portal Settings
            Route::get('/settings',                     [SettingController::class, 'index']);
            Route::post('/settings',                    [SettingController::class, 'update']);
            Route::get('/settings/ocr-status',          [SettingController::class, 'ocrStatus']);

            // Announcements Management
            Route::post('/announcements',               [AnnouncementController::class, 'store']);
            Route::put('/announcements/{id}',           [AnnouncementController::class, 'update']);
            Route::delete('/announcements/{id}',        [AnnouncementController::class, 'destroy']);

            // User Account Management (Requires Admin role)
            Route::middleware('admin')->group(function () {
                Route::post('/users',                       [UserController::class, 'store']);
                Route::post('/create-account',              [UserController::class, 'createAccount']);
                Route::put('/users/{id}',                   [UserController::class, 'update']);
                Route::post('/users/{id}/toggle-status',     [UserController::class, 'toggleStatus']);
                Route::delete('/users/{id}',                [UserController::class, 'destroy']);

                // Admin-only Account Activity Logs
                Route::get('/accounts/activity-logs',       [ActivityLogController::class, 'accountLogs']);

                // System Backup & Disaster Recovery (SuperAdmin Only - No download endpoints)
                Route::get('/backups',                      [BackupController::class, 'index']);
                Route::post('/backups',                     [BackupController::class, 'store']);
                Route::post('/backups/restore',             [BackupController::class, 'restore']);

                // System Restart & Cache Purge (SuperAdmin Only)
                Route::post('/system/restart',              [SettingController::class, 'restartSystem']);

                // Real User Monitoring (RUM) Dashboard Stats (SuperAdmin Only)
                Route::get('/rum/stats',                    [RumMetricsController::class, 'stats']);
            });
        });
    });
});
