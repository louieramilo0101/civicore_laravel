import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { MegaphoneIcon, PlusIcon, PencilIcon, TrashIcon, CheckCircleIcon, XCircleIcon, ShieldCheckIcon, ClockIcon } from '@heroicons/react/24/outline';

/** Maximum characters allowed per announcement message (enforced by backend). */
const MAX_ANNOUNCEMENT_CHARS = 400;
/** Maximum number of announcements allowed (enforced by backend). */
const MAX_ANNOUNCEMENTS = 10;

const toDateTimeLocal = (isoString) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Displays published civic announcements for the current audience. */
export default function Announcements() {
    const [activeTab, setActiveTab] = useState('broadcasts'); // 'broadcasts' or 'settings'

    // Announcements state with sessionStorage caching
    const [announcements, setAnnouncements] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_announcements');
            return cached ? JSON.parse(cached) : [];
        } catch {
            return [];
        }
    });
    const [loadingAnnouncements, setLoadingAnnouncements] = useState(() => !sessionStorage.getItem('civicore_announcements'));
    const [message, setMessage] = useState('');
    const [startsAt, setStartsAt] = useState('');
    const [endsAt, setEndsAt] = useState('');
    const [submitError, setSubmitError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [togglingId, setTogglingId] = useState(null);
    const [editingId, setEditingId] = useState(null);
    const [editText, setEditText] = useState('');
    const [editStartsAt, setEditStartsAt] = useState('');
    const [editEndsAt, setEditEndsAt] = useState('');
    const [savingEdit, setSavingEdit] = useState(false);

    // Settings state
    const [settings, setSettings] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_public_settings');
            return cached ? JSON.parse(cached) : { opening_hours: '' };
        } catch {
            return { opening_hours: '' };
        }
    });
    const [savingSettings, setSavingSettings] = useState(false);
    const [saveStatus, setSaveStatus] = useState(null); // 'success' or 'error'

    // Activity logs state
    const [activityLogs, setActivityLogs] = useState([]);
    const [loadingLogs, setLoadingLogs] = useState(false);

    const fetchActivityLogs = async () => {
        setLoadingLogs(true);
        try {
            const res = await fetch('/api/activity-logs?record_type=Announcement', { credentials: 'include' });
            if (res.ok) {
                const data = await res.json();
                setActivityLogs(Array.isArray(data) ? data : []);
            }
        } catch (e) {
            console.error('Could not load announcement activity logs:', e);
        } finally {
            setLoadingLogs(false);
        }
    };

    const fetchAnnouncements = async () => {
        try {
            const res = await fetch('/api/announcements');
            if (!res.ok) throw new Error(`Announcements fetch failed: ${res.status}`);
            const data = await res.json();
            setAnnouncements(data);
            try {
                sessionStorage.setItem('civicore_announcements', JSON.stringify(data));
            } catch (e) {
                console.warn('Failed to cache announcements:', e);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoadingAnnouncements(false);
        }
    };

    const fetchSettings = async () => {
        try {
            const res = await fetch('/api/public/config');
            if (!res.ok) throw new Error(`Settings fetch failed: ${res.status}`);
            const data = await res.json();
            const newSettings = { opening_hours: data.opening_hours || '' };
            setSettings(newSettings);
            try {
                sessionStorage.setItem('civicore_public_settings', JSON.stringify(newSettings));
            } catch (e) {
                console.warn('Failed to cache public settings:', e);
            }
        } catch (e) {
            console.error("Could not load settings:", e);
        }
    };

    useEffect(() => {
        const loadInitialData = async () => {
            await Promise.allSettled([fetchAnnouncements(), fetchSettings()]);
        };
        loadInitialData();
    }, []);

    useEffect(() => {
        if (activeTab === 'activity') {
            fetchActivityLogs();
        }
    }, [activeTab]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!message || message.length > MAX_ANNOUNCEMENT_CHARS) return;
        setSubmitError('');
        setIsSubmitting(true);
        try {
            const res = await fetch('/api/announcements', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    message,
                    is_active: true,
                    starts_at: startsAt || null,
                    ends_at: endsAt || null,
                })
            });
            if (res.ok) {
                setMessage('');
                setStartsAt('');
                setEndsAt('');
                fetchAnnouncements();
            } else {
                const err = await res.json().catch(() => ({}));
                setSubmitError(err.error || 'Failed to broadcast announcement.');
            }
        } catch (e) {
            console.error(e);
            setSubmitError('Network error while broadcasting announcement.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const toggleStatus = async (id, currentStatus) => {
        setTogglingId(id);
        const nextStatus = !currentStatus;
        // Optimistic update
        setAnnouncements(prev => prev.map(a => a.id === id ? { ...a, is_active: nextStatus } : a));

        try {
            const res = await fetch(`/api/announcements/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ is_active: nextStatus })
            });
            if (!res.ok) {
                // Revert if error
                setAnnouncements(prev => prev.map(a => a.id === id ? { ...a, is_active: currentStatus } : a));
            }
        } catch (e) {
            console.error(e);
            setAnnouncements(prev => prev.map(a => a.id === id ? { ...a, is_active: currentStatus } : a));
        } finally {
            setTogglingId(null);
        }
    };

    const deleteAnnouncement = async (id) => {
        if (!window.confirm("Are you sure you want to permanently delete this announcement?")) return;
        const previous = announcements;
        // Optimistic remove
        setAnnouncements(prev => prev.filter(a => a.id !== id));
        try {
            const res = await fetch(`/api/announcements/${id}`, {
                method: 'DELETE',
                credentials: 'include'
            });
            if (!res.ok) {
                setAnnouncements(previous);
            }
        } catch (e) {
            console.error(e);
            setAnnouncements(previous);
        }
    };

    const startEdit = (ann) => {
        setEditingId(ann.id);
        setEditText(ann.message);
        setEditStartsAt(toDateTimeLocal(ann.starts_at));
        setEditEndsAt(toDateTimeLocal(ann.ends_at));
    };

    const cancelEdit = () => {
        setEditingId(null);
        setEditText('');
        setEditStartsAt('');
        setEditEndsAt('');
    };

    const saveEdit = async (id) => {
        const trimmed = editText.trim();
        if (!trimmed || trimmed.length > MAX_ANNOUNCEMENT_CHARS) return;
        setSavingEdit(true);
        try {
            const res = await fetch(`/api/announcements/${id}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    message: trimmed,
                    starts_at: editStartsAt || null,
                    ends_at: editEndsAt || null,
                })
            });
            if (res.ok) {
                const data = await res.json();
                setAnnouncements(prev => prev.map(a => a.id === id ? data.announcement : a));
                setEditingId(null);
                setEditText('');
                setEditStartsAt('');
                setEditEndsAt('');
            } else {
                const data = await res.json().catch(() => ({}));
                console.error('Edit failed:', data.error || 'Unknown error');
            }
        } catch (e) {
            console.error(e);
        } finally {
            setSavingEdit(false);
        }
    };

    const handleSaveSettings = async (e) => {
        e.preventDefault();
        setSavingSettings(true);
        setSaveStatus(null);
        try {
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(settings)
            });
            const data = await res.json();
            if (data.success) {
                setSaveStatus('success');
                setTimeout(() => setSaveStatus(null), 3000);
            } else {
                setSaveStatus('error');
            }
        } catch (err) {
            console.error("Error updating settings:", err);
            setSaveStatus('error');
        }
        setSavingSettings(false);
    };

    const containerVariants = { hidden: { opacity: 0 }, visible: { opacity: 1, transition: { staggerChildren: 0.1 } } };
    const itemVariants = { hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } };

    return (
        <motion.div initial="hidden" animate="visible" variants={containerVariants} className="space-y-6 max-w-7xl mx-auto pb-12">
            <motion.div variants={itemVariants} className="flex justify-between items-center mb-4">
                <div>
                    <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight flex items-center gap-3">
                        <MegaphoneIcon className="w-8 h-8 text-indigo-500" />
                        System Announcements
                    </h2>
                    <p className="text-slate-500 dark:text-slate-400 font-medium text-sm mt-1">
                        Manage active alerts broadcasting to the public portal and adjust system operations.
                    </p>
                </div>
            </motion.div>

            {/* Navigation Tabs */}
            <motion.div variants={itemVariants} className="flex gap-4 border-b border-slate-200 dark:border-slate-800 mb-8">
                <button
                    onClick={() => setActiveTab('broadcasts')}
                    className={`pb-4 px-2 font-bold text-sm tracking-wide transition-colors relative ${activeTab === 'broadcasts' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}
                >
                    <span className="flex items-center gap-2">
                        <MegaphoneIcon className="w-4 h-4" /> Broadcasts Feed
                    </span>
                    {activeTab === 'broadcasts' && <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400" />}
                </button>
                <button
                    onClick={() => setActiveTab('settings')}
                    className={`pb-4 px-2 font-bold text-sm tracking-wide transition-colors relative ${activeTab === 'settings' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}
                >
                    <span className="flex items-center gap-2">
                        <ShieldCheckIcon className="w-4 h-4" /> Operating Hours
                    </span>
                    {activeTab === 'settings' && <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400" />}
                </button>
                <button
                    onClick={() => setActiveTab('activity')}
                    className={`pb-4 px-2 font-bold text-sm tracking-wide transition-colors relative ${activeTab === 'activity' ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400 hover:text-slate-600 dark:hover:text-slate-200'}`}
                >
                    <span className="flex items-center gap-2">
                        <ClockIcon className="w-4 h-4" /> Activity Log
                    </span>
                    {activeTab === 'activity' && <motion.div layoutId="activeTab" className="absolute bottom-0 left-0 right-0 h-0.5 bg-indigo-600 dark:bg-indigo-400" />}
                </button>
            </motion.div>

            <AnimatePresence mode="wait">
                {activeTab === 'broadcasts' && (
                    <motion.div key="broadcasts" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="space-y-8">
                        <div className="bg-white dark:bg-slate-900/90 p-6 md:p-8 rounded-[2rem] shadow-sm border border-slate-200 dark:border-slate-800">
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div className="flex flex-col md:flex-row gap-4 items-start">
                                    <div className="flex-1 w-full">
                                        <div className="flex items-center justify-between mb-2">
                                            <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest">Publish New Announcement</label>
                                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${announcements.length >= MAX_ANNOUNCEMENTS ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                                                {announcements.length} / {MAX_ANNOUNCEMENTS} Announcements
                                            </span>
                                        </div>
                                        <input
                                            type="text"
                                            value={message}
                                            maxLength={MAX_ANNOUNCEMENT_CHARS}
                                            onChange={(e) => setMessage(e.target.value)}
                                            disabled={announcements.length >= MAX_ANNOUNCEMENTS}
                                            placeholder={announcements.length >= MAX_ANNOUNCEMENTS ? 'Maximum of 10 announcements reached. Delete one to post.' : 'e.g., The system will undergo maintenance at 10:00 PM.'}
                                            className="w-full px-5 py-3.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-slate-700 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 transition-colors disabled:opacity-60"
                                        />
                                        <div className="flex justify-end mt-1.5">
                                            <span className={`text-[11px] font-bold ${message.length > MAX_ANNOUNCEMENT_CHARS ? 'text-rose-500' : 'text-slate-400 dark:text-slate-500'}`}>
                                                {message.length} / {MAX_ANNOUNCEMENT_CHARS}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="w-full md:w-auto md:pt-[22px]">
                                        <button
                                            type="submit"
                                            disabled={isSubmitting || announcements.length >= MAX_ANNOUNCEMENTS || !message.trim() || message.length > MAX_ANNOUNCEMENT_CHARS}
                                            className="w-full md:w-auto px-8 py-3.5 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            <PlusIcon className="w-5 h-5" />
                                            {isSubmitting ? 'Broadcasting...' : 'Broadcast'}
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">Start Date & Time (Optional)</label>
                                        <input
                                            type="datetime-local"
                                            value={startsAt}
                                            onChange={(e) => setStartsAt(e.target.value)}
                                            disabled={announcements.length >= MAX_ANNOUNCEMENTS}
                                            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-60"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">End Date & Time (Optional)</label>
                                        <input
                                            type="datetime-local"
                                            value={endsAt}
                                            onChange={(e) => setEndsAt(e.target.value)}
                                            disabled={announcements.length >= MAX_ANNOUNCEMENTS}
                                            className="w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 outline-none disabled:opacity-60"
                                        />
                                    </div>
                                </div>

                                {!startsAt && !endsAt && (
                                    <p className="text-xs font-medium text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/50 rounded-xl px-3.5 py-2">
                                        Warning: Leaving the time range blank means this announcement will stay active indefinitely and will never expire automatically.
                                    </p>
                                )}

                                {submitError && (
                                    <p className="text-xs font-bold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900/50 rounded-xl px-3.5 py-2">
                                        {submitError}
                                    </p>
                                )}
                            </form>
                        </div>

                        <div className="space-y-4">
                            <h3 className="text-xs font-black text-slate-400 dark:text-slate-500 uppercase tracking-[0.2em] mb-2 px-2">Broadcast History</h3>
                            {loadingAnnouncements ? (
                                <div className="space-y-3">
                                    {[...Array(3)].map((_, i) => (
                                        <div key={i} className="animate-pulse rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/40 p-6 flex justify-between items-center gap-6">
                                            <div className="flex-1 space-y-3">
                                                <div className="flex items-center gap-3">
                                                    <div className="h-3 w-12 bg-slate-200 dark:bg-slate-700 rounded-full" />
                                                    <div className="h-2.5 w-24 bg-slate-200 dark:bg-slate-700 rounded-full" />
                                                </div>
                                                <div className={`h-4 bg-slate-200 dark:bg-slate-700 rounded-full ${i === 0 ? 'w-3/4' : i === 1 ? 'w-5/6' : 'w-2/3'}`} />
                                            </div>
                                            <div className="flex items-center gap-3 shrink-0">
                                                <div className="h-8 w-16 bg-slate-200 dark:bg-slate-700 rounded-lg" />
                                                <div className="h-8 w-8 bg-slate-200 dark:bg-slate-700 rounded-lg" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : announcements.length === 0 ? (
                                <div className="p-8 text-center bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 font-medium">
                                    No announcements broadcasted yet.
                                </div>
                            ) : (
                                <AnimatePresence>
                                    {announcements.map((ann) => (
                                        <motion.div key={ann.id} layout initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className={`p-6 rounded-2xl border ${ann.is_active ? 'bg-indigo-50/50 dark:bg-indigo-950/30 border-indigo-100 dark:border-indigo-900/50 shadow-sm' : 'bg-white dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 opacity-60'} flex justify-between items-center gap-6 group`}>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-2 text-xs font-bold mb-2">
                                                    {ann.is_active ? <span className="text-emerald-500 flex items-center gap-1"><CheckCircleIcon className="w-4 h-4" /> LIVE</span> : <span className="text-slate-400 dark:text-slate-500 flex items-center gap-1"><XCircleIcon className="w-4 h-4" /> HIDDEN</span>}
                                                    <span className="text-slate-300 dark:text-slate-600">•</span>
                                                    <span className="text-slate-400 dark:text-slate-500">{new Date(ann.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric' })}</span>
                                                    {ann.created_by_name && (
                                                        <>
                                                            <span className="text-slate-300 dark:text-slate-600">•</span>
                                                            <span className="text-indigo-600 dark:text-indigo-400">
                                                                Announced by {ann.created_by_name}
                                                                {ann.updated_by_name ? ` (Edited by ${ann.updated_by_name})` : ''}
                                                            </span>
                                                        </>
                                                    )}
                                                </div>
                                                {(ann.starts_at || ann.ends_at) ? (
                                                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-2">
                                                        Schedule: {ann.starts_at ? new Date(ann.starts_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric' }) : 'Now'} — {ann.ends_at ? new Date(ann.ends_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric' }) : 'Indefinite'}
                                                    </div>
                                                ) : (
                                                    <div className="text-[11px] font-semibold text-amber-600/80 dark:text-amber-400/80 mb-2">
                                                        No time limit (stays active indefinitely)
                                                    </div>
                                                )}
                                                {editingId === ann.id ? (
                                                    <div className="space-y-2">
                                                        <textarea
                                                            value={editText}
                                                            maxLength={MAX_ANNOUNCEMENT_CHARS}
                                                            onChange={(e) => setEditText(e.target.value)}
                                                            rows={2}
                                                            className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-slate-700 dark:text-slate-100 text-lg font-medium resize-none"
                                                        />
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                            <input
                                                                type="datetime-local"
                                                                value={editStartsAt}
                                                                onChange={(e) => setEditStartsAt(e.target.value)}
                                                                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-200 outline-none"
                                                                title="Start Date & Time"
                                                            />
                                                            <input
                                                                type="datetime-local"
                                                                value={editEndsAt}
                                                                onChange={(e) => setEditEndsAt(e.target.value)}
                                                                className="w-full px-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-lg text-xs text-slate-700 dark:text-slate-200 outline-none"
                                                                title="End Date & Time"
                                                            />
                                                        </div>
                                                        <div className="flex justify-end">
                                                            <span className={`text-[11px] font-bold ${editText.length > MAX_ANNOUNCEMENT_CHARS ? 'text-rose-500' : 'text-slate-400 dark:text-slate-500'}`}>
                                                                {editText.length} / {MAX_ANNOUNCEMENT_CHARS}
                                                            </span>
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <p className={`text-lg font-medium tracking-tight break-words ${ann.is_active ? 'text-indigo-950 dark:text-indigo-200' : 'text-slate-600 dark:text-slate-300'}`}>{ann.message}</p>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-3 shrink-0">
                                                {editingId === ann.id ? (
                                                    <>
                                                        <button
                                                            disabled={savingEdit || !editText.trim()}
                                                            onClick={() => saveEdit(ann.id)}
                                                            className="px-4 py-2 font-bold text-sm rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                                                        >
                                                            {savingEdit ? 'Saving...' : 'Save'}
                                                        </button>
                                                        <button
                                                            disabled={savingEdit}
                                                            onClick={cancelEdit}
                                                            className="px-4 py-2 font-bold text-sm rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 disabled:opacity-50"
                                                        >
                                                            Cancel
                                                        </button>
                                                    </>
                                                ) : (
                                                    <>
                                                        <button
                                                            disabled={togglingId === ann.id}
                                                            onClick={() => toggleStatus(ann.id, ann.is_active)}
                                                            className={`px-4 py-2 font-bold text-sm rounded-lg transition-all flex items-center justify-center gap-2 min-w-[100px] ${ann.is_active ? 'bg-amber-100 text-amber-700 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:hover:bg-amber-900/60' : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-900/60'} disabled:opacity-70 disabled:cursor-not-allowed`}
                                                        >
                                                            {togglingId === ann.id ? (
                                                                <>
                                                                    <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                                                                    <span>Updating...</span>
                                                                </>
                                                            ) : (
                                                                ann.is_active ? 'Hide' : 'Set Live'
                                                            )}
                                                        </button>
                                                        <button
                                                            onClick={() => startEdit(ann)}
                                                            className="p-2 text-slate-400 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 rounded-lg transition-colors"
                                                            title="Edit announcement"
                                                        >
                                                            <PencilIcon className="w-5 h-5" />
                                                        </button>
                                                        <button onClick={() => deleteAnnouncement(ann.id)} className="p-2 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/50 rounded-lg transition-colors">
                                                            <TrashIcon className="w-5 h-5" />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            )}
                        </div>
                    </motion.div>
                )}

                {activeTab === 'settings' && (
                    <motion.div key="settings" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} className="space-y-8">
                        <div className="bg-white dark:bg-slate-900/90 p-8 md:p-10 rounded-[2.5rem] border-2 border-slate-300 dark:border-slate-800 shadow-sm flex flex-col relative">
                            <div className="mb-8">
                                <h3 className="font-black text-slate-950 dark:text-slate-100 text-2xl tracking-tight leading-none mb-2 text-indigo-600 dark:text-indigo-400 flex items-center gap-3">
                                    <ShieldCheckIcon className="w-8 h-8 text-indigo-500" />
                                    Operating Hours Setting
                                </h3>
                                <p className="text-[12px] text-slate-600 dark:text-slate-400 font-bold uppercase tracking-widest mt-3">Configure standard operational variables.</p>
                            </div>

                            <form onSubmit={handleSaveSettings} className="space-y-6">
                                <div>
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-2">
                                        <label className="block text-sm font-bold text-slate-700 dark:text-slate-300">Detailed Operating Hours</label>
                                        <span className="text-[11px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">Click preset to quick-fill:</span>
                                    </div>

                                    {/* Quick Preset Buttons */}
                                    <div className="flex flex-wrap gap-1.5 sm:gap-2 mb-3">
                                        {[
                                            'Monday — Friday: 8:00 AM - 5:00 PM',
                                            'Mon — Fri: 8:00 AM - 5:00 PM (Cut-off 4:30 PM)',
                                            'Mon — Fri: 8:00 AM - 5:00 PM | Sat: 8:00 AM - 12:00 PM',
                                            'Mon — Fri: 8:00 AM - 12:00 PM (Half-Day)'
                                        ].map((preset) => (
                                            <button
                                                key={preset}
                                                type="button"
                                                onClick={() => setSettings({ ...settings, opening_hours: preset })}
                                                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-slate-700 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-indigo-200 border border-slate-200 dark:border-slate-700 transition-colors text-slate-600 dark:text-slate-300 cursor-pointer"
                                            >
                                                + {preset}
                                            </button>
                                        ))}
                                    </div>

                                    <input
                                        type="text"
                                        value={settings.opening_hours}
                                        onChange={e => setSettings({ ...settings, opening_hours: e.target.value })}
                                        placeholder="e.g. Monday — Friday: 8:00 AM - 5:00 PM"
                                        className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none transition-colors text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 text-sm"
                                    />
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">This displays directly on the public Homepage and Contact Directories. You can pick a preset above or type any custom schedule.</p>
                                </div>

                                <div className="flex items-center gap-4">
                                    <button
                                        type="submit"
                                        disabled={savingSettings}
                                        className="w-full md:w-auto px-8 py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-600/30 disabled:opacity-50"
                                    >
                                        {savingSettings ? 'Saving...' : 'Publish Configuration'}
                                    </button>

                                    <AnimatePresence>
                                        {saveStatus === 'success' && (
                                            <motion.span
                                                initial={{ opacity: 0, x: -10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0 }}
                                                className="text-emerald-600 font-bold text-sm flex items-center gap-2"
                                            >
                                                <CheckCircleIcon className="w-5 h-5" />
                                                Saved Successfully!
                                            </motion.span>
                                        )}
                                        {saveStatus === 'error' && (
                                            <motion.span
                                                initial={{ opacity: 0, x: -10 }}
                                                animate={{ opacity: 1, x: 0 }}
                                                exit={{ opacity: 0 }}
                                                className="text-rose-600 font-bold text-sm flex items-center gap-2"
                                            >
                                                <XCircleIcon className="w-5 h-5" />
                                                Save Failed.
                                            </motion.span>
                                        )}
                                    </AnimatePresence>
                                </div>
                            </form>
                        </div>
                    </motion.div>
                )}

                {activeTab === 'activity' && (
                    <motion.div key="activity" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} className="space-y-4">
                        <div className="bg-white dark:bg-slate-900/90 p-6 md:p-8 rounded-[2rem] shadow-sm border border-slate-200 dark:border-slate-800">
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">Announcement Activity Log</h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Tracks who created, edited, set live, hid, or deleted announcements.</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={fetchActivityLogs}
                                    disabled={loadingLogs}
                                    className="px-4 py-2 text-xs font-bold rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
                                >
                                    {loadingLogs ? 'Refreshing...' : 'Refresh'}
                                </button>
                            </div>

                            {loadingLogs ? (
                                <div className="space-y-3">
                                    {[...Array(4)].map((_, i) => (
                                        <div key={i} className="animate-pulse h-16 rounded-xl bg-slate-100 dark:bg-slate-800/60" />
                                    ))}
                                </div>
                            ) : activityLogs.length === 0 ? (
                                <div className="p-8 text-center bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 font-medium text-sm">
                                    No announcement activity recorded yet.
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {activityLogs.map((log) => (
                                        <div key={log.id} className="p-4 rounded-2xl border border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                            <div className="space-y-1 min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${log.action?.includes('Deleted') ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' :
                                                            log.action?.includes('Live') ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' :
                                                                log.action?.includes('Hid') ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' :
                                                                    'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                                        }`}>
                                                        {log.action}
                                                    </span>
                                                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                                                        by {log.user_name || 'System'}
                                                    </span>
                                                </div>
                                                <p className="text-sm text-slate-600 dark:text-slate-300 break-words">{log.details}</p>
                                            </div>
                                            <div className="text-xs font-medium text-slate-400 dark:text-slate-500 shrink-0">
                                                {log.created_at ? new Date(log.created_at).toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: 'numeric' }) : ''}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}
