<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\SoftDeletes;

/**
 * Represents the Ticket application component.
 */
class Ticket extends Model
{
    use HasFactory, SoftDeletes;

    /**
     * Dynamically resolve the connection (defaults to local database, or cloud database if DB_PORTAL_CONNECTION is set).
     */
    public function getConnectionName()
    {
        return env('DB_PORTAL_CONNECTION') ?: parent::getConnectionName();
    }

    /** Stores the fillable value used by this component. */
    protected $fillable = [
        'ticket_number',
        'client_name',
        'email',
        'phone',
        'purpose',
        'details',
        'request_status',
        'queue_status',
        'queue_number',
        'token',
        'qr_code_token',
        'document_id',
        'expires_at',
        'scheduled_date',
        'source',
        'qr_code_path',
        'consent_form_path',
        'verified_at',
        'issued_at',
        'deleted_by',
    ];

    /** Stores the casts value used by this component. */
    protected $casts = [
        'details'      => 'encrypted:array',
        'expires_at'    => 'datetime',
        'scheduled_date' => 'date',
        'verified_at'   => 'datetime',
        'issued_at'    => 'datetime',
        'queue_number' => 'integer',
    ];

    /**
     * Executes the document operation.
     */
    public function document()
    {
        return $this->belongsTo(Document::class);
    }

    /**
     * Whether this ticket has expired (past 5 PM on submission day).
     */
    public function isExpired(): bool
    {
        if (!$this->expires_at) return false;
        return now()->gt($this->expires_at);
    }

    /**
     * Scopes for digital requests and lobby queue
     */
    public function scopePendingRequests($query)
    {
        return $query->where('request_status', 'pending');
    }

    /**
     * Executes the scope ready requests operation.
     */
    public function scopeReadyRequests($query)
    {
        return $query->where('request_status', 'ready_for_pickup');
    }

    /**
     * Executes the scope active lobby queue operation.
     */
    public function scopeActiveLobbyQueue($query)
    {
        return $query->whereIn('queue_status', ['waiting', 'serving']);
    }

    /**
     * Scope to exclude tickets that have expired (past 5 PM on their scheduled day).
     */
    public function scopeNotExpired($query)
    {
        return $query->where(function ($q) {
            $q->whereNull('expires_at')
              ->orWhere('expires_at', '>', now());
        });
    }
}
