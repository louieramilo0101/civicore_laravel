import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    TrashIcon, ArrowPathIcon, ShieldCheckIcon, MagnifyingGlassIcon,
    CheckCircleIcon, XMarkIcon, ExclamationTriangleIcon,
    ChevronDownIcon, ChevronUpIcon, ClipboardDocumentListIcon
} from '@heroicons/react/24/outline';
import { useData } from './DataContext.jsx';
import SkeletonLoader from './SkeletonLoader.jsx';
import ActionConfirmModal from './ActionConfirmModal.jsx';
import Pagination from './Pagination.jsx';
import useDebounce from '../hooks/useDebounce.js';

/** Manages archived records and restore or purge operations. */
const ArchiveManager = () => {
    const { backgroundTasks, runBackgroundTask, refreshAll, onGlobalRefresh } = useData();

    const [archivedFiles, setArchivedFiles] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_archived_files');
            return cached ? JSON.parse(cached) : [];
        } catch {
            return [];
        }
    });
    const [archivedTickets, setArchivedTickets] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_archived_tickets');
            return cached ? JSON.parse(cached) : [];
        } catch {
            return [];
        }
    });
    const [archivedRegistry, setArchivedRegistry] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_archived_registry');
            return cached ? JSON.parse(cached) : [];
        } catch {
            return [];
        }
    });
    const [isLoadingArchived, setIsLoadingArchived] = useState(() => !sessionStorage.getItem('civicore_archived_files'));
    const [isLoadingTickets, setIsLoadingTickets] = useState(() => !sessionStorage.getItem('civicore_archived_tickets'));
    const [isLoadingRegistry, setIsLoadingRegistry] = useState(() => !sessionStorage.getItem('civicore_archived_registry'));
    const [archiveSearch, setArchiveSearch] = useState('');
    const debouncedArchiveSearch = useDebounce(archiveSearch, 50);
    const [archiveTypeFilter, setArchiveTypeFilter] = useState('all');
    const [archiveSubTab, setArchiveSubTab] = useState('scans');
    const [selectedArchiveIds, setSelectedArchiveIds] = useState([]);
    const [isBarMinimized, setIsBarMinimized] = useState(false);
    const [isPolicyCollapsed, setIsPolicyCollapsed] = useState(() => {
        return typeof window !== 'undefined' && window.innerWidth < 768;
    });

    // Activity Log state
    const [activityLogs, setActivityLogs] = useState([]);
    const [isLoadingActivity, setIsLoadingActivity] = useState(true);
    const [activityPage, setActivityPage] = useState(1);
    const [activityPageSize, setActivityPageSize] = useState(20);
    const [activitySearch, setActivitySearch] = useState('');
    const debouncedActivitySearch = useDebounce(activitySearch, 150);
    const [activityActionFilter, setActivityActionFilter] = useState('all');
    const [activityDateFrom, setActivityDateFrom] = useState('');
    const [activityDateTo, setActivityDateTo] = useState('');

    const [confirmModal, setConfirmModal] = useState({
        isOpen: false,
        onConfirm: null,
        title: '',
        message: '',
        type: 'info'
    });

    const user = JSON.parse(sessionStorage.getItem('user') || '{}');
    const canPurge = ['SuperAdmin', 'Admin'].includes(user.role);

    const CACHE_TTL_MS = 300000; // 5 minutes — skip refetch if data was loaded recently

    const fetchArchivedFiles = useCallback(async (force = false) => {
        const lastFetch = Number(sessionStorage.getItem('civicore_archived_files_time') || 0);
        if (!force && Date.now() - lastFetch < CACHE_TTL_MS) return;

        setIsLoadingArchived(true);
        try {
            const params = new URLSearchParams({
                search: debouncedArchiveSearch,
                per_page: '100'
            });
            if (archiveTypeFilter && archiveTypeFilter !== 'all') {
                params.append('type', archiveTypeFilter);
            }
            const res = await fetch(`/api/documents/archived?${params.toString()}`, { credentials: 'include' });
            if (res.ok) {
                const data = await res.json();
                const files = data.data || [];
                setArchivedFiles(files);
                if (!debouncedArchiveSearch && archiveTypeFilter === 'all') {
                    try {
                        sessionStorage.setItem('civicore_archived_files', JSON.stringify(files));
                        sessionStorage.setItem('civicore_archived_files_time', String(Date.now()));
                    } catch (e) {
                        console.warn('Failed to cache archived files:', e);
                    }
                }
            }
        } catch (e) {
            console.error('Failed to fetch archived files:', e);
        } finally {
            setIsLoadingArchived(false);
        }
    }, [debouncedArchiveSearch, archiveTypeFilter]);

    const fetchArchivedTickets = useCallback(async (force = false) => {
        const lastFetch = Number(sessionStorage.getItem('civicore_archived_tickets_time') || 0);
        if (!force && Date.now() - lastFetch < CACHE_TTL_MS) return;

        setIsLoadingTickets(true);
        try {
            const res = await fetch('/api/tickets/archived', { credentials: 'include' });
            if (res.ok) {
                const data = await res.json();
                const tickets = data || [];
                setArchivedTickets(tickets);
                try {
                    sessionStorage.setItem('civicore_archived_tickets', JSON.stringify(tickets));
                    sessionStorage.setItem('civicore_archived_tickets_time', String(Date.now()));
                } catch (e) {
                    console.warn('Failed to cache archived tickets:', e);
                }
            }
        } catch (e) {
            console.error('Failed to fetch archived tickets:', e);
        } finally {
            setIsLoadingTickets(false);
        }
    }, []);

    const fetchArchivedRegistry = useCallback(async (force = false) => {
        const lastFetch = Number(sessionStorage.getItem('civicore_archived_registry_time') || 0);
        if (!force && Date.now() - lastFetch < CACHE_TTL_MS) return;

        setIsLoadingRegistry(true);
        try {
            const params = new URLSearchParams({
                search: debouncedArchiveSearch,
                per_page: '100'
            });
            if (archiveTypeFilter && archiveTypeFilter !== 'all') {
                params.append('type', archiveTypeFilter);
            }
            const res = await fetch(`/api/archive?${params.toString()}`, { credentials: 'include' });
            if (res.ok) {
                const data = await res.json();
                const records = (data.data || []).filter(item => item.archive_type === 'registry' || ['birth', 'death', 'marriage'].includes(item.type));
                setArchivedRegistry(records);
                if (!debouncedArchiveSearch && archiveTypeFilter === 'all') {
                    try {
                        sessionStorage.setItem('civicore_archived_registry', JSON.stringify(records));
                        sessionStorage.setItem('civicore_archived_registry_time', String(Date.now()));
                    } catch (e) {
                        console.warn('Failed to cache archived registry records:', e);
                    }
                }
            }
        } catch (e) {
            console.error('Failed to fetch archived registry records:', e);
        } finally {
            setIsLoadingRegistry(false);
        }
    }, [debouncedArchiveSearch, archiveTypeFilter]);

    useEffect(() => {
        fetchArchivedFiles();
        fetchArchivedTickets();
        fetchArchivedRegistry();
    }, [fetchArchivedFiles, fetchArchivedTickets, fetchArchivedRegistry]);

    const fetchActivityLogs = useCallback(async (force = false) => {
        setIsLoadingActivity(true);
        const params = new URLSearchParams({
            search: debouncedActivitySearch,
            action: activityActionFilter,
            from: activityDateFrom,
            to: activityDateTo,
            per_page: activityPageSize,
        });
        const res = await fetch(`/api/archive/activity-logs?${params}`, { credentials: 'include' });
        if (res.ok) {
            const data = await res.json();
            setActivityLogs(data.data || []);
            setIsLoadingActivity(false);
        } else {
            console.error('Failed to fetch activity logs:', res.statusText);
            setIsLoadingActivity(false);
        }
    }, [debouncedActivitySearch, activityActionFilter, activityDateFrom, activityDateTo, activityPageSize]);

    // Automatically fetch activity logs when on activity tab or when its filters change
    useEffect(() => {
        if (archiveSubTab === 'activity') {
            fetchActivityLogs();
        }
    }, [archiveSubTab, fetchActivityLogs]);

    // Subscribe to global refresh events (e.g. from Documents.jsx delete)
    useEffect(() => {
        return onGlobalRefresh(() => {
            fetchArchivedFiles(true);
            fetchArchivedTickets(true);
            fetchArchivedRegistry(true);
        });
    }, [onGlobalRefresh, fetchArchivedFiles, fetchArchivedTickets, fetchArchivedRegistry]);

    // Separate archives based on status with memoization
    const scansArchive = useMemo(() => {
        return archivedFiles.filter(f => !['processed', 'issued', 'approved'].includes((f.status || '').toLowerCase()));
    }, [archivedFiles]);

    const registryArchive = useMemo(() => {
        return archivedRegistry;
    }, [archivedRegistry]);

    // Filter tickets based on search/type filters locally and sort LIFO (most recent first)
    const filteredArchivedTickets = useMemo(() => {
        const query = (debouncedArchiveSearch || '').toLowerCase().trim();
        return archivedTickets
            .filter(ticket => {
                const matchesSearch = !query ||
                    (ticket.client_name || '').toLowerCase().includes(query) ||
                    (ticket.ticket_number || '').toLowerCase().includes(query);
                const matchesType = archiveTypeFilter === 'all' || ticket.purpose === archiveTypeFilter;
                return matchesSearch && matchesType;
            })
            .sort((a, b) => {
                const dateA = new Date(a.deleted_at || a.updated_at || 0).getTime();
                const dateB = new Date(b.deleted_at || b.updated_at || 0).getTime();
                return dateB - dateA;
            });
    }, [archivedTickets, debouncedArchiveSearch, archiveTypeFilter]);

    const activeArchiveList = useMemo(() => {
        return archiveSubTab === 'scans'
            ? scansArchive
            : archiveSubTab === 'registry'
                ? registryArchive
                : filteredArchivedTickets;
    }, [archiveSubTab, scansArchive, registryArchive, filteredArchivedTickets]);

    // Pagination States
    const [archivePage, setArchivePage] = useState(1);
    const [archivePageSize, setArchivePageSize] = useState(10);

    // Reset pagination when search, type filter, or tab changes
    useEffect(() => {
        setArchivePage(1);
    }, [debouncedArchiveSearch, archiveTypeFilter, archiveSubTab]);

    const totalArchivePages = Math.max(1, Math.ceil(activeArchiveList.length / archivePageSize));
    const safeArchivePage = Math.min(archivePage, totalArchivePages);
    const paginatedArchiveList = activeArchiveList.slice(
        (safeArchivePage - 1) * archivePageSize,
        safeArchivePage * archivePageSize
    );

    /** Toggles one archived record in the bulk-selection set. */
    const toggleSelectArchive = (id) => {
        setSelectedArchiveIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    /** Selects or clears all records currently visible in the archive list. */
    const toggleSelectAllArchive = (filteredArchive) => {
        if (selectedArchiveIds.length === filteredArchive.length && filteredArchive.length > 0) {
            setSelectedArchiveIds([]);
        } else {
            setSelectedArchiveIds(filteredArchive.map(f => f.id));
        }
    };

    const restoreArchived = async (fileId) => {
        const file = archiveSubTab === 'registry'
            ? archivedRegistry.find(f => f.id === fileId)
            : archivedFiles.find(f => f.id === fileId);

        const displayName = file?.name || file?.personName || 'record';
        setConfirmModal({
            isOpen: true,
            title: 'Restore Record',
            message: `Are you sure you want to restore "${displayName}" to its active state?`,
            type: 'success',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Restoring: ${displayName}`, async () => {
                    const endpoint = archiveSubTab === 'registry'
                        ? `/api/archive/${file?.type || 'birth'}/${fileId}/restore`
                        : `/api/documents/${fileId}/undo`;
                    const res = await fetch(endpoint, { method: 'POST', credentials: 'include' });
                    if (res.ok) {
                        refreshAll();
                        if (archiveSubTab === 'registry') {
                            fetchArchivedRegistry(true);
                        } else {
                            fetchArchivedFiles(true);
                        }
                        return { success: true, message: 'Record restored successfully' };
                    }
                    throw new Error('Restore failed');
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    const restoreTicket = async (ticketId) => {
        const ticket = archivedTickets.find(t => t.id === ticketId);
        setConfirmModal({
            isOpen: true,
            title: 'Restore Ticket',
            message: `Are you sure you want to restore ticket "${ticket?.ticket_number || 'request'}" to its active state?`,
            type: 'success',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Restoring ticket: ${ticket?.ticket_number}`, async () => {
                    const res = await fetch(`/api/tickets/${ticketId}/restore`, { method: 'POST', credentials: 'include' });
                    if (res.ok) {
                        refreshAll();
                        fetchArchivedTickets(true);
                        return { success: true, message: 'Ticket restored successfully' };
                    }
                    throw new Error('Restore failed');
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    const purgeArchived = async (fileId) => {
        const file = archiveSubTab === 'registry'
            ? archivedRegistry.find(f => f.id === fileId)
            : archivedFiles.find(f => f.id === fileId);

        const displayName = file?.name || file?.personName || 'record';
        setConfirmModal({
            isOpen: true,
            title: 'PERMANENTLY Delete',
            message: `Are you sure you want to permanently delete "${displayName}"? This action is IRREVERSIBLE and will delete the record and its file from storage.`,
            type: 'danger',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Purging: ${displayName}`, async () => {
                    const endpoint = archiveSubTab === 'registry'
                        ? `/api/archive/${file?.type || 'birth'}/${fileId}`
                        : `/api/documents/${fileId}/purge`;
                    const res = await fetch(endpoint, { method: 'DELETE', credentials: 'include' });
                    if (res.ok) {
                        refreshAll();
                        if (archiveSubTab === 'registry') {
                            fetchArchivedRegistry(true);
                        } else {
                            fetchArchivedFiles(true);
                        }
                        return { success: true, message: 'Record permanently deleted' };
                    }
                    throw new Error('Purge failed');
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    const purgeTicket = async (ticketId) => {
        const ticket = archivedTickets.find(t => t.id === ticketId);
        setConfirmModal({
            isOpen: true,
            title: 'PERMANENTLY Delete Ticket',
            message: `Are you sure you want to permanently delete ticket "${ticket?.ticket_number || 'request'}"? This action is IRREVERSIBLE and will delete it from database.`,
            type: 'danger',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Purging ticket: ${ticket?.ticket_number}`, async () => {
                    const res = await fetch(`/api/tickets/${ticketId}/purge`, { method: 'DELETE', credentials: 'include' });
                    if (res.ok || res.status === 404) {
                        refreshAll();
                        fetchArchivedTickets(true);
                        return { success: true, message: 'Ticket permanently deleted' };
                    }
                    throw new Error('Purge failed');
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    /** Restores the selected archived records through the shared task queue. */
    const bulkRestoreArchived = () => {
        if (!selectedArchiveIds.length) return;
        setConfirmModal({
            isOpen: true,
            title: 'Restore Selected',
            message: `Are you sure you want to restore all ${selectedArchiveIds.length} selected records to their active state?`,
            type: 'success',
            onConfirm: () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Restoring ${selectedArchiveIds.length} records`, async () => {
                    let successCount = 0;
                    for (const id of selectedArchiveIds) {
                        try {
                            const rec = archiveSubTab === 'registry' ? archivedRegistry.find(f => f.id === id) : null;
                            const endpoint = archiveSubTab === 'registry'
                                ? `/api/archive/${rec?.type || 'birth'}/${id}/restore`
                                : `/api/documents/${id}/undo`;
                            const res = await fetch(endpoint, { method: 'POST', credentials: 'include' });
                            if (res.ok) successCount++;
                        } catch (err) {
                            console.error(`Failed to restore ${id}`, err);
                        }
                    }
                    setSelectedArchiveIds([]);
                    refreshAll();
                    if (archiveSubTab === 'registry') {
                        fetchArchivedRegistry(true);
                    } else {
                        fetchArchivedFiles(true);
                    }
                    return { success: true, message: `Successfully restored ${successCount} records.` };
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    /** Permanently removes the selected archived records after confirmation. */
    const bulkPurgeArchived = () => {
        if (!selectedArchiveIds.length) return;
        setConfirmModal({
            isOpen: true,
            title: 'PERMANENTLY Delete Selected',
            message: `Are you sure you want to permanently delete all ${selectedArchiveIds.length} selected records? This action is IRREVERSIBLE and cannot be undone.`,
            type: 'danger',
            onConfirm: () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Purging ${selectedArchiveIds.length} files`, async () => {
                    let successCount = 0;
                    for (const id of selectedArchiveIds) {
                        try {
                            const rec = archiveSubTab === 'registry' ? archivedRegistry.find(f => f.id === id) : null;
                            const endpoint = archiveSubTab === 'registry'
                                ? `/api/archive/${rec?.type || 'birth'}/${id}`
                                : `/api/documents/${id}/purge`;
                            const res = await fetch(endpoint, { method: 'DELETE', credentials: 'include' });
                            if (res.ok) successCount++;
                        } catch (err) {
                            console.error(`Failed to purge ${id}`, err);
                        }
                    }
                    setSelectedArchiveIds([]);
                    refreshAll();
                    if (archiveSubTab === 'registry') {
                        fetchArchivedRegistry(true);
                    } else {
                        fetchArchivedFiles(true);
                    }
                    return { success: true, message: `Successfully permanently deleted ${successCount} records.` };
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    const showLoading = archiveSubTab === 'tickets'
        ? isLoadingTickets
        : archiveSubTab === 'registry'
            ? isLoadingRegistry
            : isLoadingArchived;

    return (
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-8 relative z-10 custom-scrollbar">
            <motion.div
                initial={{ opacity: 0, y: -20 }}
                animate={{ opacity: 1, y: 0 }}
                className="max-w-7xl mx-auto space-y-3.5 sm:space-y-6"
            >
                {/* Premium Banner */}
                <div className="bg-slate-900 text-white rounded-2xl sm:rounded-3xl p-4 sm:p-8 relative overflow-hidden shadow-xl border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4 sm:gap-6">
                    <div className="absolute top-[-50%] right-[-10%] w-[35%] h-[150%] bg-[#d4a574]/15 rounded-full blur-[100px] pointer-events-none z-0"></div>

                    <div className="relative z-10 space-y-1 sm:space-y-2">
                        <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-black tracking-widest bg-rose-500/10 text-rose-400 border border-rose-500/20 uppercase">
                            Secure Data Recovery
                        </div>
                        <h2 className="text-xl sm:text-3xl font-black tracking-tight">Archive Manager</h2>
                        <p className="hidden sm:block text-slate-400 text-xs max-w-xl font-medium">
                            Manage and restore soft-deleted records or permanently delete them from the database. Only authorized accounts are allowed to permanently purge records.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 relative z-10 w-full sm:w-auto">
                    </div>
                </div>

                {/* Info and Policy Warning Alert Box (Collapsible on mobile) */}
                <div className="bg-indigo-50/50 border border-indigo-100 rounded-2xl p-3 sm:p-5 pl-4 sm:pl-8 text-xs text-indigo-700 dark:bg-indigo-950/30 dark:border-indigo-800/50 dark:text-indigo-300">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">

                            <h4 className="font-bold text-xs sm:text-[13px] text-indigo-900 truncate dark:text-indigo-200">Archive Policy & Audit Trail Compliance</h4>
                        </div>
                        <button
                            type="button"
                            onClick={() => setIsPolicyCollapsed(prev => !prev)}
                            className="px-2 py-1 text-[11px] font-bold text-indigo-600 hover:text-indigo-800 rounded-lg hover:bg-indigo-100/50 transition-all cursor-pointer flex items-center gap-1 shrink-0"
                        >
                            <span className="hidden sm:inline">{isPolicyCollapsed ? 'Show Policy' : 'Hide Policy'}</span>
                            {isPolicyCollapsed ? (
                                <ChevronDownIcon className="w-3.5 h-3.5" />
                            ) : (
                                <ChevronUpIcon className="w-3.5 h-3.5" />
                            )}
                        </button>
                    </div>
                    <AnimatePresence initial={false}>
                        {!isPolicyCollapsed && (
                            <motion.div
                                initial={{ height: 0, opacity: 0 }}
                                animate={{ height: 'auto', opacity: 1 }}
                                exit={{ height: 0, opacity: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                            >
                                <p className="leading-relaxed text-indigo-700/80 pt-2 sm:pt-2.5 text-[11px] sm:text-xs dark:text-indigo-300/80">
                                    CiviCORE maintains immutable transaction histories to ensure complete accountability for LCR and PSA state audit workflows.
                                    While scanned queues and database registry documents can be deleted and subsequently recovered in this panel, <strong>Activity Logs and printed transaction history cannot be deleted or purged</strong> by design.
                                </p>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>

                {/* Main Filter & Table Card */}
                <div className="bg-white/70 backdrop-blur-xl rounded-2xl sm:rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.02)] border border-slate-100 flex flex-col overflow-hidden dark:bg-slate-900/80 dark:border-slate-800">
                    {/* Controls Header */}
                    <div className="p-3.5 sm:p-6 border-b border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-900/50">
                        {/* Subtabs inside the Archive Manager - Responsive 4-column grid */}
                        <div className="grid grid-cols-4 bg-slate-100 dark:bg-slate-800 p-1 gap-1 rounded-xl sm:rounded-2xl border border-slate-200/50 dark:border-slate-700/50 w-full sm:w-auto">
                            <button
                                onClick={() => {
                                    setArchiveSubTab('scans');
                                    setSelectedArchiveIds([]);
                                }}
                                className={`px-2 sm:px-4 py-2 text-[10px] sm:text-xs font-black rounded-lg sm:rounded-xl transition-all cursor-pointer text-center ${archiveSubTab === 'scans'
                                    ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs border border-slate-200 dark:border-slate-700'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-slate-700/40'
                                    }`}
                            >
                                <span className="hidden sm:inline">Scans & Uploads</span>
                                <span className="sm:hidden">Scans</span> ({scansArchive.length})
                            </button>
                            <button
                                onClick={() => {
                                    setArchiveSubTab('registry');
                                    setSelectedArchiveIds([]);
                                }}
                                className={`px-2 sm:px-4 py-2 text-[10px] sm:text-xs font-black rounded-lg sm:rounded-xl transition-all cursor-pointer text-center ${archiveSubTab === 'registry'
                                    ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs border border-slate-200 dark:border-slate-700'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-slate-700/40'
                                    }`}
                            >
                                <span className="hidden sm:inline">Master Registry</span>
                                <span className="sm:hidden">Registry</span> ({registryArchive.length})
                            </button>
                            <button
                                onClick={() => {
                                    setArchiveSubTab('tickets');
                                    setSelectedArchiveIds([]);
                                }}
                                className={`px-2 sm:px-4 py-2 text-[10px] sm:text-xs font-black rounded-lg sm:rounded-xl transition-all cursor-pointer text-center ${archiveSubTab === 'tickets'
                                    ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs border border-slate-200 dark:border-slate-700'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-slate-700/40'
                                    }`}
                            >
                                <span className="hidden sm:inline">Ticket Requests</span>
                                <span className="sm:hidden">Tickets</span> ({filteredArchivedTickets.length})
                            </button>
                            <button
                                onClick={() => {
                                    setArchiveSubTab('activity');
                                    setSelectedArchiveIds([])
                                }}
                                className={`px-2 sm:px-4 py-2 text-[10px] sm:text-xs font-black rounded-lg sm:rounded-xl transition-all cursor-pointer text-center ${archiveSubTab === 'activity'
                                    ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-xs border border-slate-200 dark:border-slate-700'
                                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-slate-700/40'
                                    }`}
                            >
                                <span className="hidden sm:inline">Activity Log</span>
                                <span className="sm:hidden">Activity</span>
                            </button>
                        </div>

                        {/* Search & Filters */}
                        <div className="grid grid-cols-1 sm:flex sm:items-center gap-2 sm:gap-3 w-full sm:w-auto">
                            <div className="relative flex-1 sm:flex-initial">
                                <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                                {archiveSubTab === 'activity' ? (
                                    <input
                                        value={activitySearch}
                                        onChange={e => {
                                            setActivitySearch(e.target.value);
                                            setActivityPage(1);
                                        }}
                                        placeholder="Search Activity Log…"
                                        className="pl-9 pr-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#d4a574]/30 w-full sm:w-56 font-medium shadow-xs"
                                    />
                                ) : (
                                    <input
                                        value={archiveSearch}
                                        onChange={e => setArchiveSearch(e.target.value)}
                                        placeholder="Search Archived Records…"
                                        className="pl-9 pr-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#d4a574]/30 w-full sm:w-56 font-medium shadow-xs"
                                    />
                                )}
                            </div>
                            {archiveSubTab === 'activity' ? (
                                <select
                                    value={activityActionFilter}
                                    onChange={e => {
                                        setActivityActionFilter(e.target.value);
                                        setActivityPage(1);
                                    }}
                                    className="text-xs font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#d4a574]/30 cursor-pointer shadow-xs"
                                >
                                    <option value="all">All Actions</option>
                                    <option value="Archived">Archived</option>
                                    <option value="Restored">Restored</option>
                                    <option value="Purged">Purged</option>
                                    <option value="Deleted">Deleted</option>
                                </select>
                            ) : (
                                <select
                                    value={archiveTypeFilter}
                                    onChange={e => setArchiveTypeFilter(e.target.value)}
                                    className="text-xs font-bold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 focus:outline-none focus:ring-2 focus:ring-[#d4a574]/30 cursor-pointer shadow-xs"
                                >
                                    <option value="all">All Types</option>
                                    <option value="birth">Birth Certificates</option>
                                    <option value="death">Death Certificates</option>
                                    <option value="marriage">Marriage Licenses</option>
                                </select>
                            )}
                            <button
                                onClick={() => {
                                    if (archiveSubTab === 'activity') {
                                        setActivityPage(1);
                                        fetchActivityLogs();
                                    } else {
                                        fetchArchivedFiles(true);
                                        fetchArchivedTickets(true);
                                        fetchArchivedRegistry(true);
                                    }
                                }}
                                className="flex items-center gap-1.5 px-3 py-2 text-xs font-bold uppercase tracking-wider bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer shadow-xs"
                                title="Force refresh (bypass cache)"
                            >
                                <ArrowPathIcon className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Refresh</span>
                            </button>
                        </div>
                    </div>

                    {/* Table / List View */}
                    {archiveSubTab !== 'activity' && (
                        showLoading ? (
                            <SkeletonLoader type="archive" rows={6} />
                        ) : activeArchiveList.length === 0 ? (
                            <div className="flex flex-col items-center justify-center p-10 sm:p-16 text-slate-400 dark:text-slate-500 text-center">
                                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl sm:rounded-3xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center mb-3 sm:mb-4 border border-slate-100 dark:border-slate-700 shadow-xs">
                                    <TrashIcon className="w-7 h-7 sm:w-8 sm:h-8 text-slate-300 dark:text-slate-600" />
                                </div>
                                <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                                    {archiveSearch ? 'No matching archived records' : 'This section of the archive is empty'}
                                </p>
                                <p className="text-xs mt-1 text-slate-400 dark:text-slate-500 max-w-[280px] leading-relaxed mx-auto">
                                    {archiveSearch
                                        ? 'Try adjusting your search query or switching category filters.'
                                        : 'When records are deleted from active lists, they will be temporarily held here.'
                                    }
                                </p>
                            </div>
                        ) : null
                    )}

                    {/* Records List / Activity Log */}
                    {(archiveSubTab === 'activity' || (!showLoading && activeArchiveList.length > 0)) && (
                        <>
                            {archiveSubTab !== 'activity' && (
                                <>
                                    {/* Desktop Table View (Hidden on mobile) */}
                                    <div className="hidden md:block overflow-x-auto custom-scrollbar w-full">
                                <table className="w-full text-left border-collapse table-auto">
                                    <thead>
                                        <tr className="bg-slate-50/50 dark:bg-slate-950/70 border-b border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-400 text-[10px] font-black uppercase tracking-wider">
                                            <th className="px-6 py-4 w-12">
                                                {archiveSubTab !== 'tickets' && (
                                                    <input
                                                        type="checkbox"
                                                        className="rounded border-slate-300 dark:border-slate-700 text-[#d4a574] focus:ring-[#d4a574]/30 cursor-pointer dark:bg-slate-950"
                                                        checked={selectedArchiveIds.length === activeArchiveList.length && activeArchiveList.length > 0}
                                                        onChange={() => toggleSelectAllArchive(activeArchiveList)}
                                                    />
                                                )}
                                            </th>
                                            <th className="px-4 py-4">{archiveSubTab === 'tickets' ? 'Citizen Request / ID' : 'Subject / Document'}</th>
                                            <th className="px-4 py-4">Type</th>
                                            <th className="px-4 py-4">{archiveSubTab === 'tickets' ? 'Status' : 'Encoder'}</th>
                                            <th className="px-4 py-4">{archiveSubTab === 'tickets' ? 'Archived At' : 'Deleted At'}</th>
                                            <th className="px-4 py-4">Deleted By</th>
                                            <th className="px-6 py-4 text-right w-36">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                                        {archiveSubTab === 'tickets' ? (
                                            paginatedArchiveList.map(ticket => {
                                                let ticketDetails = ticket.details || {};
                                                if (typeof ticketDetails === 'string') {
                                                    try {
                                                        ticketDetails = JSON.parse(ticketDetails || '{}');
                                                    } catch {
                                                        ticketDetails = {};
                                                    }
                                                }
                                                const archiveReason = ticketDetails.deletion_reason || ticketDetails.cancellation_reason;

                                                return (
                                                    <tr key={ticket.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/40 transition-colors group">
                                                        <td className="px-6 py-4"></td>
                                                        <td className="px-4 py-4">
                                                            <div className="flex flex-col min-w-0">
                                                                <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate max-w-xs">
                                                                    {ticket.client_name}
                                                                </span>
                                                                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                                                                    Ticket: {ticket.ticket_number}
                                                                </span>
                                                                {archiveReason && (
                                                                    <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-1 max-w-sm truncate" title={archiveReason}>
                                                                        Reason: {archiveReason}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="px-4 py-4">
                                                            <span className="text-[10px] font-black px-2 py-0.5 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-300 border border-slate-100 dark:border-slate-700 rounded-md uppercase tracking-wide">
                                                                {ticket.purpose}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-4">
                                                            <span className={`text-[10px] font-black px-2 py-0.5 border rounded-md uppercase tracking-wide ${ticket.archive_status === 'deleted'
                                                                ? 'bg-rose-50 text-rose-600 border-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50'
                                                                : 'bg-amber-50 text-amber-600 border-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50'
                                                                }`}>
                                                                {ticket.archive_status === 'deleted' ? 'Deleted' : 'Declined'}
                                                            </span>
                                                        </td>
                                                        <td className="px-4 py-4 text-xs font-bold font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                                            {ticket.deleted_at
                                                                ? new Date(ticket.deleted_at).toLocaleString()
                                                                : new Date(ticket.updated_at).toLocaleString()
                                                            }
                                                        </td>
                                                        <td className="px-4 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                                            {ticket.deleted_by || 'System'}
                                                        </td>
                                                        <td className="px-6 py-4 text-right">
                                                            <div className="flex items-center justify-end gap-2">
                                                                <button
                                                                    onClick={() => restoreTicket(ticket.id)}
                                                                    className="p-2 text-emerald-600 bg-emerald-50 border border-emerald-100 hover:bg-emerald-600 hover:text-white dark:bg-emerald-950/50 dark:border-emerald-900/50 dark:text-emerald-300 rounded-xl transition-all cursor-pointer active:scale-90"
                                                                    title="Restore Ticket"
                                                                >
                                                                    <ArrowPathIcon className="w-4 h-4" />
                                                                </button>
                                                                <button
                                                                    onClick={canPurge ? () => purgeTicket(ticket.id) : undefined}
                                                                    disabled={!canPurge}
                                                                    title={canPurge ? "Permanently Delete" : "Only Admins can permanently purge tickets"}
                                                                    className={`p-2 border rounded-xl transition-all ${canPurge
                                                                        ? "text-rose-600 bg-rose-50 border-rose-100 hover:bg-rose-600 hover:text-white dark:bg-rose-950/50 dark:border-rose-900/50 dark:text-rose-300 cursor-pointer active:scale-90"
                                                                        : "text-slate-300 bg-slate-50 border-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600 cursor-not-allowed opacity-50"
                                                                        }`}
                                                                >
                                                                    <TrashIcon className="w-4 h-4" />
                                                                </button>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })
                                        ) : (
                                            paginatedArchiveList.map(file => (
                                                <tr key={file.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/40 transition-colors group">
                                                    <td className="px-6 py-4">
                                                        <input
                                                            type="checkbox"
                                                            className="rounded border-slate-300 dark:border-slate-700 text-[#d4a574] focus:ring-[#d4a574]/30 cursor-pointer dark:bg-slate-950"
                                                            checked={selectedArchiveIds.includes(file.id)}
                                                            onChange={() => toggleSelectArchive(file.id)}
                                                        />
                                                    </td>
                                                    <td className="px-4 py-4">
                                                        <div className="flex flex-col min-w-0">
                                                            <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate max-w-xs">
                                                                {file.personName || file.name}
                                                            </span>
                                                            {file.personName && (
                                                                <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-widest mt-0.5">
                                                                    File: {file.name}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-4">
                                                        <span className="text-[10px] font-black px-2 py-0.5 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-300 border border-slate-100 dark:border-slate-700 rounded-md uppercase tracking-wide">
                                                            {file.type}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                                        {file.encoded_by || 'System'}
                                                    </td>
                                                    <td className="px-4 py-4 text-xs font-bold font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                                        {new Date(file.deleted_at).toLocaleString()}
                                                    </td>
                                                    <td className="px-4 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                                        {file.deleted_by || 'System'}
                                                    </td>
                                                    <td className="px-6 py-4 text-right">
                                                        <div className="flex items-center justify-end gap-2">
                                                            <button
                                                                onClick={() => restoreArchived(file.id)}
                                                                className="p-2 text-emerald-600 bg-emerald-50 border border-emerald-100 hover:bg-emerald-600 hover:text-white dark:bg-emerald-950/50 dark:border-emerald-900/50 dark:text-emerald-300 rounded-xl transition-all cursor-pointer active:scale-90"
                                                                title="Restore to Active Queue"
                                                            >
                                                                <ArrowPathIcon className="w-4 h-4" />
                                                            </button>
                                                            <button
                                                                onClick={canPurge ? () => purgeArchived(file.id) : undefined}
                                                                disabled={!canPurge}
                                                                title={canPurge ? "Permanently Delete" : "Only Admins can permanently purge records"}
                                                                className={`p-2 border rounded-xl transition-all ${canPurge
                                                                    ? "text-rose-600 bg-rose-50 border-rose-100 hover:bg-rose-600 hover:text-white dark:bg-rose-950/50 dark:border-rose-900/50 dark:text-rose-300 cursor-pointer active:scale-90"
                                                                    : "text-slate-300 bg-slate-50 border-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600 cursor-not-allowed opacity-50"
                                                                    }`}
                                                            >
                                                                <TrashIcon className="w-4 h-4" />
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                                </>
                            )}

                            {/* Activity Log Table */}
                            {archiveSubTab === 'activity' ? (
                                <div>
                                    <div className="p-4 sm:p-8 overflow-x-auto dark:text-slate-200">
                                        {isLoadingActivity ? (
                                            <SkeletonLoader type="archive" rows={6} />
                                        ) : activityLogs.length === 0 ? (
                                            <div className="flex flex-col items-center justify-center p-10 sm:p-16 text-slate-400 dark:text-slate-500 text-center">
                                                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl sm:rounded-3xl bg-slate-50 dark:bg-slate-800 flex items-center justify-center mb-3 sm:mb-4 border border-slate-100 dark:border-slate-700 shadow-xs">
                                                    <TrashIcon className="w-7 h-7 sm:w-8 sm:h-8 text-slate-300 dark:text-slate-600" />
                                                </div>
                                                <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                                                    {activitySearch ? 'No matching activity' : 'No activity logged yet'}
                                                </p>
                                                <p className="text-xs mt-1 text-slate-400 dark:text-slate-500 max-w-[280px] leading-relaxed mx-auto">
                                                    {activitySearch
                                                        ? 'Try adjusting your search query or switching action filters.'
                                                        : 'When records are deleted, restored, or purged from the archive manager, they will be logged here.'}
                                                </p>
                                            </div>
                                        ) : (
                                            <table className="w-full text-left border-collapse table-auto">
                                                <thead>
                                                    <tr className="bg-slate-50/50 dark:bg-slate-950/70 border-b border-slate-100 dark:border-slate-800 text-slate-400 dark:text-slate-400 text-[10px] font-black uppercase tracking-wider">
                                                        <th className="px-4 py-4">Action</th>
                                                        <th className="px-4 py-4">Record Type</th>
                                                        <th className="px-4 py-4">Record ID</th>
                                                        <th className="px-4 py-4">Details</th>
                                                        <th className="px-4 py-4">Performed By</th>
                                                        <th className="px-4 py-4 text-right">Timestamp</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-700 dark:text-slate-200">
                                                    {activityLogs.map(log => (
                                                        <tr key={log.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-800/40 transition-colors group">
                                                            <td className="px-4 py-4">
                                                                <span className={`px-2 py-0.5 text-[9px] font-semibold rounded uppercase tracking-wide ${log.action === 'Purged'
                                                                    ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300 border-rose-200'
                                                                    : log.action === 'Restored'
                                                                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300 border-emerald-200'
                                                                        : log.action === 'Archived'
                                                                            ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300 border-indigo-200'
                                                                            : 'bg-slate-100 text-slate-800 dark:bg-slate-900/40 dark:text-slate-400 border-slate-200'
                                                                }`}>
                                                                    {log.action}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-4">
                                                                <span className="text-[10px] font-black px-1 py-0.5 bg-slate-50 dark:bg-slate-800 text-slate-500 dark:text-slate-300 border border-slate-100 dark:border-slate-700 rounded-md uppercase tracking-wide">
                                                                    {log.record_type}
                                                                </span>
                                                            </td>
                                                            <td className="px-4 py-4 text-xs font-bold font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                                                {log.record_id}
                                                            </td>
                                                            <td className="px-4 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400 truncate" title={log.details}>
                                                                {log.details}
                                                            </td>
                                                            <td className="px-4 py-4 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                                                {log.user_name || 'System'}
                                                            </td>
                                                            <td className="px-4 py-4 text-xs font-bold font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                                                                {new Date(log.created_at).toLocaleString()}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        )}
                                    </div>

                                    {/* Activity Log Pagination */}
                                    {activityLogs.length > 0 && (
                                        <Pagination
                                            currentPage={activityPage}
                                            totalItems={isLoadingActivity ? 0 : activityLogs.length + (activityLogs.length % activityPageSize || 0)}
                                            pageSize={activityPageSize}
                                            onPageChange={(p) => {
                                                setActivityPage(p);
                                                fetchActivityLogs();
                                            }}
                                            onPageSizeChange={(s) => {
                                                setActivityPageSize(s);
                                                setActivityPage(1);
                                                fetchActivityLogs();
                                            }}
                                            itemLabel="activity log entries"
                                        />
                                    )}
                                </div>
                            ) : null}
                            {archiveSubTab !== 'activity' && (
                                <>
                                    <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                                {archiveSubTab === 'tickets' ? (
                                    paginatedArchiveList.map(ticket => {
                                        let ticketDetails = ticket.details || {};
                                        if (typeof ticketDetails === 'string') {
                                            try {
                                                ticketDetails = JSON.parse(ticketDetails || '{}');
                                            } catch {
                                                ticketDetails = {};
                                            }
                                        }
                                        const archiveReason = ticketDetails.deletion_reason || ticketDetails.cancellation_reason;

                                        return (
                                            <div key={ticket.id} className="p-3.5 space-y-2 bg-white dark:bg-slate-900">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-1.5 min-w-0">
                                                        <span className="text-[10px] font-black px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md uppercase tracking-wide shrink-0">
                                                            {ticket.purpose}
                                                        </span>
                                                        <span className={`text-[10px] font-black px-2 py-0.5 border rounded-md uppercase tracking-wide shrink-0 ${ticket.archive_status === 'deleted'
                                                            ? 'bg-rose-50 text-rose-600 border-rose-100 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900/50'
                                                            : 'bg-amber-50 text-amber-600 border-amber-100 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-900/50'
                                                            }`}>
                                                            {ticket.archive_status === 'deleted' ? 'Deleted' : 'Declined'}
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-1 shrink-0">
                                                        <button
                                                            onClick={() => restoreTicket(ticket.id)}
                                                            className="p-1.5 text-emerald-600 bg-emerald-50 border border-emerald-200 hover:bg-emerald-600 hover:text-white dark:bg-emerald-950/50 dark:border-emerald-900/50 dark:text-emerald-300 rounded-lg transition-all cursor-pointer active:scale-95 shadow-xs"
                                                            title="Restore Ticket"
                                                        >
                                                            <ArrowPathIcon className="w-3.5 h-3.5" />
                                                        </button>
                                                        <button
                                                            onClick={canPurge ? () => purgeTicket(ticket.id) : undefined}
                                                            disabled={!canPurge}
                                                            title={canPurge ? "Permanently Delete" : "Only Admins can permanently purge"}
                                                            className={`p-1.5 border rounded-lg transition-all shadow-xs ${canPurge
                                                                ? "text-rose-600 bg-rose-50 border-rose-200 hover:bg-rose-600 hover:text-white dark:bg-rose-950/50 dark:border-rose-900/50 dark:text-rose-300 cursor-pointer active:scale-95"
                                                                : "text-slate-300 bg-slate-50 border-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600 cursor-not-allowed opacity-50"
                                                                }`}
                                                        >
                                                            <TrashIcon className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                </div>

                                                <div className="space-y-0.5">
                                                    <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">{ticket.client_name}</p>
                                                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider">
                                                        Ticket: {ticket.ticket_number}
                                                    </p>
                                                    {archiveReason && (
                                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium italic">
                                                            Reason: {archiveReason}
                                                        </p>
                                                    )}
                                                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                                                        {ticket.deleted_at ? new Date(ticket.deleted_at).toLocaleString() : new Date(ticket.updated_at).toLocaleString()}
                                                    </p>
                                                    <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                                                        Deleted By: {ticket.deleted_by || 'System'}
                                                    </p>
                                                </div>
                                            </div>
                                        );
                                    })
                                ) : (
                                    paginatedArchiveList.map(file => (
                                        <div key={file.id} className={`p-3.5 space-y-2 transition-colors ${selectedArchiveIds.includes(file.id) ? 'bg-indigo-50/30 dark:bg-indigo-950/30' : 'bg-white dark:bg-slate-900'}`}>
                                            <div className="flex items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <input
                                                        type="checkbox"
                                                        className="rounded border-slate-300 dark:border-slate-700 text-[#d4a574] focus:ring-[#d4a574]/30 cursor-pointer w-3.5 h-3.5 shrink-0 dark:bg-slate-950"
                                                        checked={selectedArchiveIds.includes(file.id)}
                                                        onChange={() => toggleSelectArchive(file.id)}
                                                    />
                                                    <span className="text-[10px] font-black px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md uppercase tracking-wide shrink-0">
                                                        {file.type}
                                                    </span>
                                                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase tracking-wider truncate">
                                                        {file.encoded_by || 'System'}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-1 shrink-0">
                                                    <button
                                                        onClick={() => restoreArchived(file.id)}
                                                        className="p-1.5 text-emerald-600 bg-emerald-50 border border-emerald-200 hover:bg-emerald-600 hover:text-white dark:bg-emerald-950/50 dark:border-emerald-900/50 dark:text-emerald-300 rounded-lg transition-all cursor-pointer active:scale-95 shadow-xs"
                                                        title="Restore Record"
                                                    >
                                                        <ArrowPathIcon className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        onClick={canPurge ? () => purgeArchived(file.id) : undefined}
                                                        disabled={!canPurge}
                                                        title={canPurge ? "Permanently Delete" : "Only Admins can permanently purge"}
                                                        className={`p-1.5 border rounded-lg transition-all shadow-xs ${canPurge
                                                            ? "text-rose-600 bg-rose-50 border-rose-200 hover:bg-rose-600 hover:text-white dark:bg-rose-950/50 dark:border-rose-900/50 dark:text-rose-300 cursor-pointer active:scale-95"
                                                            : "text-slate-300 bg-slate-50 border-slate-200 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600 cursor-not-allowed opacity-50"
                                                            }`}
                                                    >
                                                        <TrashIcon className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>

                                            <div className="pl-5.5 space-y-0.5">
                                                <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-tight">{file.personName || file.name}</p>
                                                {file.personName && (
                                                    <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                                                        File: {file.name}
                                                    </p>
                                                )}
                                                <p className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                                                    {new Date(file.deleted_at).toLocaleString()}
                                                </p>
                                                <p className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">
                                                    Deleted By: {file.deleted_by || 'System'}
                                                </p>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>

                            {/* Archive Pagination */}
                            <Pagination
                                currentPage={safeArchivePage}
                                totalItems={activeArchiveList.length}
                                pageSize={archivePageSize}
                                onPageChange={(p) => setArchivePage(p)}
                                onPageSizeChange={(s) => {
                                    setArchivePageSize(s);
                                    setArchivePage(1);
                                }}
                                itemLabel="archived records"
                            />
                                </>
                            )}
                        </>
                    )}
                </div>
            </motion.div>

            {/* Floating Multi-Select Action Bar (Bottom Screen Dock) */}
            <AnimatePresence>
                {archiveSubTab !== 'tickets' && selectedArchiveIds.length > 0 && (
                    <motion.div
                        initial={{ y: 100, opacity: 0 }}
                        animate={{
                            y: isBarMinimized ? 52 : 0,
                            opacity: 1,
                            scale: isBarMinimized ? 0.95 : 1
                        }}
                        exit={{ y: 100, opacity: 0 }}
                        transition={{ type: 'tween', duration: 0.1, ease: 'circOut' }}
                        className="fixed bottom-8 left-1/2 -translate-x-1/2 z-50 w-full max-w-2xl px-4"
                    >
                        <div className={`bg-slate-900 border border-slate-800 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.3)] p-4 flex items-center justify-between relative transition-all ${isBarMinimized ? 'opacity-50 hover:opacity-100' : ''}`}>
                            {/* Toggle Button */}
                            <button
                                onClick={() => setIsBarMinimized(!isBarMinimized)}
                                className="absolute -top-3 left-1/2 -translate-x-1/2 bg-slate-900 border border-slate-700 text-slate-400 hover:text-white p-1.5 rounded-full shadow-lg transition-all cursor-pointer z-10"
                                title={isBarMinimized ? "Expand Toolbar" : "Minimize Toolbar"}
                            >
                                {isBarMinimized ? <ChevronUpIcon className="w-3.5 h-3.5" /> : <ChevronDownIcon className="w-3.5 h-3.5" />}
                            </button>

                            <div className="flex items-center gap-4 pl-4">
                                <span className={`flex h-8 w-8 items-center justify-center rounded-full bg-indigo-500 text-white text-xs font-black transition-all ${isBarMinimized ? 'scale-75' : ''}`}>
                                    {selectedArchiveIds.length}
                                </span>
                                {!isBarMinimized && (
                                    <motion.div initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }}>
                                        <p className="text-white text-sm font-bold leading-none tracking-tight">Records Selected</p>
                                        <button onClick={() => setSelectedArchiveIds([])} className="text-[10px] text-slate-400 hover:text-white font-bold uppercase tracking-widest mt-1 transition-colors">Clear Selection</button>
                                    </motion.div>
                                )}
                            </div>

                            <div className="flex items-center gap-2 pr-2">
                                {isBarMinimized ? (
                                    <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest pr-4">Selection active</span>
                                ) : (
                                    <>
                                        <button
                                            onClick={bulkRestoreArchived}
                                            className="flex items-center gap-2 px-4 py-2.5 text-xs font-black uppercase tracking-widest bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl transition-all shadow-lg shadow-emerald-900/20 active:scale-95 cursor-pointer"
                                            title="Restore Selected Records"
                                        >
                                            <ArrowPathIcon className="w-4 h-4" />
                                            <span>Restore ({selectedArchiveIds.length})</span>
                                        </button>
                                        <button
                                            onClick={canPurge ? bulkPurgeArchived : undefined}
                                            disabled={!canPurge}
                                            title={canPurge ? "Permanently Delete Selected Records" : "Only Admins can permanently delete records"}
                                            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-black uppercase tracking-widest rounded-2xl transition-all shadow-lg active:scale-95 ${canPurge
                                                ? "bg-rose-500 hover:bg-rose-600 text-white shadow-rose-900/20 cursor-pointer"
                                                : "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed opacity-50"
                                                }`}
                                        >
                                            <TrashIcon className="w-4 h-4" />
                                            <span>Delete ({selectedArchiveIds.length})</span>
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Action Center Confirm Dialog */}
            <ActionConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                type={confirmModal.type}
                onConfirm={confirmModal.onConfirm}
                onCancel={confirmModal.onCancel}
            />
        </div>
    );
};

export default ArchiveManager;
