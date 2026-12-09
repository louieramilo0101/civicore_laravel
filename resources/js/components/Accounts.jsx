import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { roleLabel } from '../utils/role.js';
import {
    UserIcon, ShieldCheckIcon, AdjustmentsHorizontalIcon,
    AtSymbolIcon, TagIcon, PlusIcon, KeyIcon, TrashIcon, CheckCircleIcon,
    ExclamationTriangleIcon, EyeIcon, EyeSlashIcon, XMarkIcon, CameraIcon, EnvelopeIcon,
    NoSymbolIcon, UserGroupIcon, ArrowLeftIcon, CpuChipIcon, CloudIcon, ArrowPathIcon, SunIcon,
    ChartBarIcon
} from '@heroicons/react/24/outline';
import { useModal } from './ModalContext.jsx';
import SkeletonLoader from './SkeletonLoader.jsx';
import Avatar from './Avatar.jsx';
import { AVATAR_LIBRARY } from './AvatarLibrary.js';
import { useData } from './DataContext.jsx';
import { useAccessibility } from './AccessibilityContext.jsx';

/** Manages user accounts, roles, avatars, and password policy feedback. */
const Accounts = () => {
    const navigate = useNavigate();
    const { showAlert } = useModal();
    const { refreshStats } = useData();
    const { openSettings } = useAccessibility();
    const sanitizeName = (val) => val ? val.replace(/[^a-zA-Z\s\.\,\'\-\ñ\Ñ\u00C0-\u024F]/g, '') : '';
    const [isLoading, setIsLoading] = useState(() => !sessionStorage.getItem('civicore_users'));
    const [users, setUsers] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_users');
            return cached ? JSON.parse(cached) : [];
        } catch {
            return [];
        }
    });
    const [selectedUser, setSelectedUser] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_users');
            if (cached) {
                const parsed = JSON.parse(cached);
                return parsed.length > 0 ? parsed[0] : null;
            }
        } catch { }
        return null;
    });
    const [mobileTab, setMobileTab] = useState('list'); // 'list' | 'details'
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'disabled'
    const [ticketLimitsEnabled, setTicketLimitsEnabled] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_settings');
            if (cached) {
                const s = JSON.parse(cached);
                if (s.ticket_limits_enabled !== undefined) {
                    return s.ticket_limits_enabled === '1' || s.ticket_limits_enabled === 1 || s.ticket_limits_enabled === true;
                }
            }
        } catch { }
        return false;
    });
    const [isUpdatingLimits, setIsUpdatingLimits] = useState(false);

    // OCR Engine Configuration State
    const [ocrEngine, setOcrEngine] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_settings');
            if (cached) return JSON.parse(cached).ocr_engine || 'gemini';
        } catch { }
        return 'gemini';
    });
    const [ollamaModel, setOllamaModel] = useState(() => {
        try {
            const cached = sessionStorage.getItem('civicore_settings');
            if (cached) return JSON.parse(cached).ollama_model || 'qwen2.5vl:3b';
        } catch { }
        return 'qwen2.5vl:3b';
    });
    const [isUpdatingOcr, setIsUpdatingOcr] = useState(false);
    const [ocrStatusInfo, setOcrStatusInfo] = useState(null);
    const [isCheckingOcr, setIsCheckingOcr] = useState(false);

    // ── Activity Log ──────────────────────────────────────────────────────────
    const [showActivityLog, setShowActivityLog] = useState(false);
    const [activityLogs, setActivityLogs] = useState([]);
    const [activityLoading, setActivityLoading] = useState(false);
    const [activitySearch, setActivitySearch] = useState('');
    const [activityActionFilter, setActivityActionFilter] = useState('');

    const fetchActivityLogs = async (search = activitySearch, actionFilter = activityActionFilter) => {
        setActivityLoading(true);
        try {
            const params = new URLSearchParams();
            if (search) params.set('search', search);
            if (actionFilter) params.set('action', actionFilter);
            const res = await fetch(`/api/accounts/activity-logs?${params}`, { credentials: 'include' });
            const data = await res.json();
            setActivityLogs(Array.isArray(data) ? data : []);
        } catch (e) {
            console.error('Failed to fetch account activity logs:', e);
        } finally {
            setActivityLoading(false);
        }
    };

    const ACTION_BADGE = {
        'Logged In':         'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
        'Logged Out':        'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
        'Password Changed':  'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
        'Profile Updated':   'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300',
        'Account Created':   'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
        'Role Changed':      'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300',
        'Account Disabled':  'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300',
        'Account Re-enabled':'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300',
        'Account Deleted':   'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
    };

    const fetchSettings = async () => {
        try {
            const res = await fetch('/api/settings', { credentials: 'include' });
            const data = await res.json();
            if (data.settings) {
                sessionStorage.setItem('civicore_settings', JSON.stringify(data.settings));
                if (data.settings.ticket_limits_enabled !== undefined) {
                    setTicketLimitsEnabled(data.settings.ticket_limits_enabled === '1' || data.settings.ticket_limits_enabled === 1 || data.settings.ticket_limits_enabled === true);
                }
                if (data.settings.ocr_engine) {
                    setOcrEngine(data.settings.ocr_engine);
                }
                if (data.settings.ollama_model) {
                    setOllamaModel(data.settings.ollama_model);
                }
            }
        } catch (e) {
            console.error("Failed to fetch settings:", e);
        }
    };

    const fetchOcrStatus = async () => {
        setIsCheckingOcr(true);
        try {
            const res = await fetch('/api/settings/ocr-status', { credentials: 'include' });
            const data = await res.json();
            if (data.success) {
                setOcrStatusInfo(data);
                if (data.active_engine) setOcrEngine(data.active_engine);
                if (data.active_model) setOllamaModel(data.active_model);
            }
        } catch (e) {
            console.error("Failed to fetch OCR status:", e);
        } finally {
            setIsCheckingOcr(false);
        }
    };

    const handleSwitchOcrEngine = async (newEngine) => {
        setIsUpdatingOcr(true);
        const previous = ocrEngine;
        setOcrEngine(newEngine);
        try {
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ ocr_engine: newEngine, ollama_model: ollamaModel })
            });
            const data = await res.json();
            if (data.success) {
                showAlert({
                    title: 'OCR Engine Switched',
                    message: newEngine === 'ollama'
                        ? 'CiviCORE is now using Local Ollama (Qwen2.5-VL). All document processing is running 100% offline with zero cloud transmission.'
                        : newEngine === 'paddleocr'
                            ? 'CiviCORE is now using PaddleOCR (ONNX Runtime). Document text extraction runs 100% offline on CPU.'
                            : 'CiviCORE is now using Cloud AI (Gemini 2.5 Flash).',
                    type: 'success'
                });
                fetchOcrStatus();
            } else {
                setOcrEngine(previous);
                showAlert({
                    title: 'Failed to Switch Engine',
                    message: data.error || 'Unable to update OCR engine.',
                    type: 'error'
                });
            }
        } catch (e) {
            console.error("Failed to update OCR engine setting:", e);
            setOcrEngine(previous);
        } finally {
            setIsUpdatingOcr(false);
        }
    };

    const handleToggleLimits = async (newVal) => {
        setIsUpdatingLimits(true);
        setTicketLimitsEnabled(newVal);
        try {
            const res = await fetch('/api/settings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ ticket_limits_enabled: newVal ? 1 : 0 })
            });
            const data = await res.json();
            if (data.success) {
                try {
                    const currentSettings = JSON.parse(sessionStorage.getItem('civicore_settings') || '{}');
                    currentSettings.ticket_limits_enabled = newVal ? '1' : '0';
                    sessionStorage.setItem('civicore_settings', JSON.stringify(currentSettings));
                } catch { }

                showAlert({
                    title: 'Limits Setting Updated',
                    message: newVal
                        ? 'Ticket request limits are now ENABLED. The anti-spam protection is active (1 per day & 3 per week).'
                        : 'Ticket request limits are now TURNED OFF. Requesters can submit without restriction.',
                    type: 'success'
                });
            }
        } catch (e) {
            console.error("Failed to update limits setting:", e);
            setTicketLimitsEnabled(!newVal);
        } finally {
            setIsUpdatingLimits(false);
        }
    };
    const [isAddUserModalOpen, setIsAddUserModalOpen] = useState(false);
    const [newUserFormData, setNewUserFormData] = useState({ first_name: '', middle_name: '', last_name: '', email: '', role: 'Admin', password: '', avatar: null });
    const [newUserAvatarPreview, setNewUserAvatarPreview] = useState(null);
    const [isNewUserAvatarLibraryOpen, setIsNewUserAvatarLibraryOpen] = useState(false);
    const newUserFileInputRef = useRef(null);

    const handleNewUserAvatarChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setNewUserAvatarPreview(reader.result);
                setNewUserFormData(prev => ({ ...prev, avatar: reader.result }));
            };
            reader.readAsDataURL(file);
        }
    };

    const [showNewUserPassword, setShowNewUserPassword] = useState(false);
    const [isAddingUser, setIsAddingUser] = useState(false);

    const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);
    const [changePasswordFormData, setChangePasswordFormData] = useState({ oldPassword: '', newPassword: '', confirmPassword: '' });
    const [showOldPassword, setShowOldPassword] = useState(false);
    const [showNewPassword, setShowNewPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [isDeleteUserModalOpen, setIsDeleteUserModalOpen] = useState(false);
    const [deleteUserPassword, setDeleteUserPassword] = useState('');
    const [showDeleteUserPassword, setShowDeleteUserPassword] = useState(false);
    const [isDeletingUser, setIsDeletingUser] = useState(false);
    const [isAdvancedSettingsOpen, setIsAdvancedSettingsOpen] = useState(false);
    const [isLoadingSettings, setIsLoadingSettings] = useState(false);
    const [hasLoadedSettings, setHasLoadedSettings] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isEditProfileModalOpen, setIsEditProfileModalOpen] = useState(false);
    const [editProfileFormData, setEditProfileFormData] = useState({
        id: '',
        first_name: '',
        middle_name: '',
        last_name: '',
        email: '',
        role: '',
        avatar: null
    });
    const [editProfileAvatarPreview, setEditProfileAvatarPreview] = useState(null);
    const editProfileFileInputRef = useRef(null);
    const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);
    const [isAvatarLibraryOpen, setIsAvatarLibraryOpen] = useState(false);
    const chartRef = useRef(null);
    const canvasRef = useRef(null);

    /** Evaluates the password rules displayed beside the account form. */
    const isStrongPassword = (pw) => {
        return /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&\W])[A-Za-z\d@$!%*?&\W]{8,}$/.test(pw);
    };

    /** Shows live password-rule status for the account editor. */
    const PasswordRequirements = ({ password }) => {
        if (!password) return null;

        const requirements = [
            { label: '8+ Characters', isValid: password.length >= 8 },
            { label: '1 Capital Letter', isValid: /[A-Z]/.test(password) },
            { label: '1 Small Letter', isValid: /[a-z]/.test(password) },
            { label: '1 Number', isValid: /[0-9]/.test(password) },
            { label: '1 Special Character', isValid: /[@$!%*?&\W]/.test(password) },
        ];

        return (
            <div className="mt-2 space-y-1.5 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2">Password Requirements</p>
                <div className="grid grid-cols-2 gap-2">
                    {requirements.map((req, idx) => (
                        <div key={idx} className="flex items-center gap-1.5 transition-colors">
                            {req.isValid ? (
                                <CheckCircleIcon className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                                <XMarkIcon className="w-3.5 h-3.5 text-slate-300" />
                            )}
                            <span className={`text-[10px] font-bold uppercase tracking-wider ${req.isValid ? 'text-emerald-600' : 'text-slate-400'}`}>
                                {req.label}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    const filteredUsers = useMemo(() => {
        const query = (searchQuery || '').trim().toLowerCase();
        return users.filter(user => {
            const matchesSearch = !query ||
                (user.name || '').toLowerCase().includes(query) ||
                (user.role || '').toLowerCase().includes(query) ||
                (user.email && user.email.toLowerCase().includes(query));
            const userActive = user.is_active !== false;
            if (statusFilter === 'active') return matchesSearch && userActive;
            if (statusFilter === 'disabled') return matchesSearch && !userActive;
            return matchesSearch;
        });
    }, [users, searchQuery, statusFilter]);

    const fetchUsers = async (showLoading = true) => {
        if (showLoading) setIsLoading(true);
        try {
            const res = await fetch('/api/users?per_page=500', { credentials: 'include' });
            const data = await res.json();
            if (data.data) {
                // Map the DB standard fields to the UI names
                const updatedUsers = data.data.map(u => ({
                    ...u,
                    is_active: u.is_active !== false,
                    status: u.is_active !== false ? 'Active' : 'Disabled',
                    joined: new Date(u.created_at || Date.now()).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                }));
                setUsers(updatedUsers);
                try {
                    // Strip heavy base64 avatars before caching to avoid browser QuotaExceededError
                    const cacheableUsers = updatedUsers.map(u => ({
                        id: u.id,
                        first_name: u.first_name,
                        middle_name: u.middle_name,
                        last_name: u.last_name,
                        name: u.name,
                        email: u.email,
                        role: u.role,
                        is_active: u.is_active,
                        status: u.status,
                        joined: u.joined,
                        created_at: u.created_at,
                        avatar: (typeof u.avatar === 'string' && u.avatar.startsWith('data:')) ? null : u.avatar
                    }));
                    const usersJson = JSON.stringify(cacheableUsers);
                    sessionStorage.setItem('civicore_users', usersJson);
                    sessionStorage.setItem('civicore_users_time', String(Date.now()));
                } catch (e) {
                    // If storage is full or disabled, gracefully remove stale cache and proceed without crashing
                    try { sessionStorage.removeItem('civicore_users'); } catch (_) { }
                }
                if (updatedUsers.length > 0) {
                    setSelectedUser(prev => {
                        if (!prev) return updatedUsers[0];
                        const match = updatedUsers.find(u => u.id === prev.id);
                        return match || updatedUsers[0];
                    });
                }
            }
        } catch (e) {
            console.error("Error fetching users:", e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleAddUser = async (e) => {
        e.preventDefault();
        if (!isStrongPassword(newUserFormData.password)) return;
        await doCreateAccount();
    };

    const doCreateAccount = async () => {
        setIsAddingUser(true);
        try {
            const res = await fetch('/api/create-account', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(newUserFormData)
            });
            const data = await res.json();
            if (data.success) {
                await fetchUsers(false);
                sessionStorage.removeItem('civicore_stats');
                if (refreshStats) refreshStats(true);
                setIsAddUserModalOpen(false);
                setNewUserFormData({ first_name: '', middle_name: '', last_name: '', email: '', role: 'Admin', password: '', avatar: null });
                setNewUserAvatarPreview(null);
                setIsNewUserAvatarLibraryOpen(false);
                setShowNewUserPassword(false);
                showAlert({
                    title: 'Account Created',
                    message: "Account has been created successfully!",
                    type: 'success'
                });
            } else {
                showAlert({
                    title: 'Creation Failed',
                    message: data.error || "Failed to create account.",
                    type: 'error'
                });
            }
        } catch (err) {
            showAlert({
                title: 'Network Error',
                message: "A network error occurred.",
                type: 'error'
            });
        } finally {
            setIsAddingUser(false);
        }
    };

    const handleChangePasswordSubmit = async (e) => {
        e.preventDefault();
        if (!isStrongPassword(changePasswordFormData.newPassword)) {
            return; // UI shows the hint
        }

        if (changePasswordFormData.newPassword !== changePasswordFormData.confirmPassword) {
            showAlert({
                title: 'Password Mismatch',
                message: "New passwords do not match!",
                type: 'warning'
            });
            return;
        }

        setIsSubmitting(true);
        try {
            const res = await fetch('/api/change-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    userId: selectedUser.id,
                    currentPassword: changePasswordFormData.oldPassword,
                    newPassword: changePasswordFormData.newPassword
                })
            });
            const data = await res.json();
            if (data.success) {
                showAlert({
                    title: 'Password Changed',
                    message: `Password successfully changed for ${selectedUser.name}!`,
                    type: 'success'
                });
                setIsChangePasswordModalOpen(false);
                setChangePasswordFormData({ oldPassword: '', newPassword: '', confirmPassword: '' });
            } else {
                showAlert({
                    title: 'Change Failed',
                    message: data.error || data.message || "Failed to change password.",
                    type: 'error'
                });
            }
        } catch (err) {
            showAlert({
                title: 'Network Error',
                message: "A network error occurred.",
                type: 'error'
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteUserSubmit = async (e) => {
        e.preventDefault();
        if (deleteUserPassword === '') return;

        setIsDeletingUser(true);
        try {
            const sessionUser = JSON.parse(sessionStorage.getItem('user') || '{}');
            if (!sessionUser.id) {
                showAlert({
                    title: 'Session Expired',
                    message: "Admin session not found. Please log in again.",
                    type: 'warning'
                });
                return;
            }

            // 1. Verify admin password
            const verifyRes = await fetch('/api/verify-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ userId: sessionUser.id, password: deleteUserPassword })
            });
            const verifyData = await verifyRes.json();

            if (!verifyData.success) {
                showAlert({
                    title: 'Invalid Password',
                    message: verifyData.message || "Invalid admin password.",
                    type: 'error'
                });
                return;
            }

            // 2. Toggle user active status (Disable / Enable)
            const isCurrentlyActive = selectedUser.is_active !== false;
            const targetStatus = !isCurrentlyActive;

            const toggleRes = await fetch(`/api/users/${selectedUser.id}/toggle-status`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ is_active: targetStatus })
            });
            const toggleData = await toggleRes.json();

            if (toggleData.success) {
                await fetchUsers(true); // Refresh and invalidate cache
                sessionStorage.removeItem('civicore_stats');
                if (refreshStats) refreshStats(true);
                setIsDeleteUserModalOpen(false);
                setDeleteUserPassword('');
                showAlert({
                    title: targetStatus ? 'Account Re-enabled' : 'Account Disabled',
                    message: targetStatus
                        ? `${selectedUser.name}'s account has been re-enabled. Login access is restored.`
                        : `${selectedUser.name}'s account has been disabled. Login access is revoked and all historical records remain safe.`,
                    type: 'success'
                });
            } else {
                showAlert({
                    title: 'Action Failed',
                    message: toggleData.error || toggleData.message || "Failed to update account status.",
                    type: 'error'
                });
            }
        } catch (err) {
            showAlert({
                title: 'Network Error',
                message: "A network error occurred.",
                type: 'error'
            });
        } finally {
            setIsDeletingUser(false);
        }
    };

    useEffect(() => {
        // Always fetch fresh accounts from API to guarantee complete user profiles and avatars are loaded.
        // If sessionStorage had cached data, it served as an instantaneous skeleton while this runs in background.
        fetchUsers(false);
    }, []);

    // Initialize Chart
    useEffect(() => {
        if (isLoading) return;

        if (canvasRef.current && window.Chart) {
            if (chartRef.current) chartRef.current.destroy();

            const superAdmins = users.filter(u => u.role === 'SuperAdmin').length || 1;
            const admins = users.filter(u => u.role === 'Admin').length || 1;

            const ctx = canvasRef.current.getContext('2d');
            chartRef.current = new window.Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: ['Admins', 'Staff'],
                    datasets: [{
                        data: [superAdmins, admins],
                        backgroundColor: ['#d4a574', '#64748b'],
                        borderWidth: 0,
                        hoverOffset: 4
                    }]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '75%',
                    plugins: {
                        legend: { position: 'right', labels: { usePointStyle: true, boxWidth: 8, font: { family: "'Inter', sans-serif", size: 11 } } }
                    }
                }
            });
        }
        return () => { if (chartRef.current) chartRef.current.destroy(); };
    }, [isLoading]);

    const containerVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { staggerChildren: 0.1 } }
    };

    const itemVariants = {
        hidden: { opacity: 0, y: 20 },
        visible: { opacity: 1, y: 0, transition: { duration: 0.4 } }
    };

    const handleAvatarChange = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setEditProfileAvatarPreview(reader.result);
                setEditProfileFormData(prev => ({ ...prev, avatar: reader.result }));
            };
            reader.readAsDataURL(file);
        }
    };

    const handleEditProfileSubmit = async (e) => {
        e.preventDefault();
        setIsUpdatingProfile(true);
        try {
            const res = await fetch(`/api/users/${editProfileFormData.id}/profile`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(editProfileFormData)
            });
            const data = await res.json();
            if (data.success) {
                showAlert({ title: 'Profile Updated', message: data.message, type: 'success' });
                setIsEditProfileModalOpen(false);
                fetchUsers(); // Refresh list

                // If editing self, update stored user info
                const sessionUser = JSON.parse(sessionStorage.getItem('user') || localStorage.getItem('user') || '{}');
                if (sessionUser.id === data.user.id) {
                    sessionStorage.setItem('user', JSON.stringify(data.user));
                    localStorage.setItem('user', JSON.stringify(data.user));
                    window.dispatchEvent(new CustomEvent('user-updated', { detail: data.user }));
                }
            } else {
                showAlert({ title: 'Update Failed', message: data.error || 'Failed to update profile.', type: 'error' });
            }
        } catch (err) {
            showAlert({ title: 'Network Error', message: 'An error occurred during update.', type: 'error' });
        } finally {
            setIsUpdatingProfile(false);
        }
    };

    const isSuperAdmin = () => {
        const user = JSON.parse(localStorage.getItem('user') || sessionStorage.getItem('user') || '{}');
        return user.role === 'SuperAdmin';
    };

    // Render layout immediately, skeletons for data sections
    return (
        <motion.div
            variants={containerVariants}
            initial="hidden"
            animate="visible"
            className="space-y-6 max-w-7xl mx-auto"
        >
            {/* Header */}
            <motion.div variants={itemVariants} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-2">
                <div>
                    <h2 className="text-2xl font-black text-slate-800 dark:text-slate-100 tracking-tight flex items-center gap-3">
                        <ShieldCheckIcon className="w-8 h-8 text-[#d4a574]" />
                        {JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' ? 'System Accounts' : 'My Account'}
                    </h2>
                    <p className="text-slate-500 dark:text-slate-400 font-medium text-sm mt-1">
                        {JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin'
                            ? 'Manage personnel access, rate limits, and permission levels.'
                            : 'View and manage your account security settings.'}
                    </p>
                </div>
                {JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' && (
                    <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 w-full sm:w-auto">
                        {/* Accessibility & Display Settings Button */}
                        <button
                            type="button"
                            onClick={openSettings}
                            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95"
                            title="Configure theme, font size, and accessibility options"
                        >
                            <SunIcon className="w-4 h-4 text-amber-500" />
                            <span>Display & Accessibility</span>
                        </button>

                        {/* Advanced Settings Button */}
                        <button
                            type="button"
                            onClick={async () => {
                                setIsAdvancedSettingsOpen(true);
                                if (!hasLoadedSettings) {
                                    setIsLoadingSettings(true);
                                    await Promise.allSettled([fetchSettings(), fetchOcrStatus()]);
                                    setHasLoadedSettings(true);
                                    setIsLoadingSettings(false);
                                }
                            }}
                            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-black transition-all cursor-pointer shadow-xs active:scale-95"
                            title="Configure ticket limits and OCR engine in Advanced Settings"
                        >
                            <AdjustmentsHorizontalIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                            <span>Advanced Settings</span>
                        </button>

                        {/* Force Refresh Button */}
                        <button
                            type="button"
                            onClick={() => {
                                fetchUsers(true);
                            }}
                            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/90 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-all cursor-pointer flex items-center justify-center shrink-0 shadow-xs"
                            title="Refresh Accounts"
                        >
                            <ArrowPathIcon className={`w-4 h-4 ${isLoading ? 'animate-spin text-indigo-600' : ''}`} />
                        </button>

                        <button
                            onClick={() => setIsAddUserModalOpen(true)}
                            className="flex items-center justify-center gap-2 bg-[#0f172a] text-white hover:bg-slate-800 transition-colors px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
                        >
                            <PlusIcon className="w-4 h-4" /> New Account
                        </button>
                    </div>
                )}
            </motion.div>

            {/* Mobile Navigation Tabs (SuperAdmin only, < lg) */}
            {JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' && (
                <div className="flex lg:hidden items-center p-1 bg-slate-100 rounded-2xl border border-slate-200 shadow-inner">
                    <button
                        type="button"
                        onClick={() => setMobileTab('list')}
                        className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 ${mobileTab === 'list'
                                ? 'bg-white text-slate-800 shadow-sm'
                                : 'text-slate-500 hover:text-slate-700'
                            }`}
                    >
                        <UserGroupIcon className="w-4 h-4" />
                        Directory ({users.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileTab('details')}
                        className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 ${mobileTab === 'details'
                                ? 'bg-white text-slate-800 shadow-sm'
                                : 'text-slate-500 hover:text-slate-700'
                            }`}
                    >
                        <UserIcon className="w-4 h-4" />
                        {selectedUser ? selectedUser.name.split(' ')[0] : 'Account Details'}
                    </button>
                    <button
                        type="button"
                        onClick={() => { setMobileTab('activity'); setShowActivityLog(true); fetchActivityLogs(); }}
                        className={`flex-1 py-2 text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-2 ${mobileTab === 'activity'
                                ? 'bg-white text-slate-800 shadow-sm'
                                : 'text-slate-500 hover:text-slate-700'
                            }`}
                    >
                        <ChartBarIcon className="w-4 h-4" />
                        Activity
                    </button>
                </div>
            )}

            {/* Layout Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">

                {/* Left Sidebar: User List Segment - ONLY for Superadmin */}
                {JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' && (
                    <motion.div
                        variants={itemVariants}
                        className={`lg:col-span-4 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden flex flex-col h-[520px] sm:h-[560px] lg:h-[600px] text-slate-800 dark:text-slate-100 ${mobileTab === 'details' ? 'hidden lg:flex' : 'flex'
                            }`}
                    >
                        <div className="p-3.5 sm:p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-2.5">
                            <div className="relative w-full">
                                <input
                                    type="text"
                                    placeholder="Search employees..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="block w-full pl-4 pr-3 py-2 border border-slate-200 dark:border-slate-700 rounded-xl leading-5 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] sm:text-sm transition-all"
                                />
                            </div>
                            <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 dark:bg-slate-800 rounded-xl border border-slate-200/50 dark:border-slate-700">
                                <button
                                    type="button"
                                    onClick={() => setStatusFilter('all')}
                                    className={`flex-1 py-1 text-xs font-bold rounded-lg transition-all ${statusFilter === 'all'
                                            ? 'bg-white dark:bg-slate-700 text-slate-800 dark:text-slate-100 shadow-sm'
                                            : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                                        }`}
                                >
                                    All ({users.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStatusFilter('active')}
                                    className={`flex-1 py-1 text-xs font-bold rounded-lg transition-all ${statusFilter === 'active'
                                            ? 'bg-white text-emerald-700 shadow-sm'
                                            : 'text-slate-500 hover:text-emerald-600'
                                        }`}
                                >
                                    Active ({users.filter(u => u.is_active !== false).length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setStatusFilter('disabled')}
                                    className={`flex-1 py-1 text-xs font-bold rounded-lg transition-all ${statusFilter === 'disabled'
                                            ? 'bg-white text-rose-700 shadow-sm'
                                            : 'text-slate-500 hover:text-rose-600'
                                        }`}
                                >
                                    Disabled ({users.filter(u => u.is_active === false).length})
                                </button>
                            </div>
                        </div>

                        <div className="overflow-y-auto flex-1 p-3 space-y-2">
                            {isLoading ? (
                                <SkeletonLoader type="accounts" rows={8} />
                            ) : filteredUsers.length > 0 ? (
                                filteredUsers.map((user) => (
                                    <div
                                        key={user.id}
                                        onClick={() => {
                                            setSelectedUser(user);
                                            setMobileTab('details');
                                        }}
                                        className={`group flex items-center gap-3.5 p-3 rounded-xl cursor-pointer transition-all border ${selectedUser?.id === user.id
                                            ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 shadow-sm'
                                            : 'border-transparent hover:bg-slate-50/50 dark:hover:bg-slate-800/40'
                                            } ${user.is_active === false ? 'opacity-80 bg-slate-50/70 dark:bg-slate-800/50' : ''}`}
                                    >
                                        <Avatar name={user.name} src={user.avatar} size="11" />
                                        <div className="flex-1 overflow-hidden min-w-0">
                                            <div className="flex items-center justify-between gap-1">
                                                <h4 className="font-bold text-slate-800 dark:text-slate-100 text-sm truncate">{user.name}</h4>
                                                {user.is_active !== false ? (
                                                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800 shrink-0">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                                        Active
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 shrink-0">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                                                        Disabled
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{roleLabel(user.role)}</p>
                                        </div>
                                    </div>
                                ))
                            ) : (
                                <div className="p-8 text-center">
                                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest">No matching results</p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}

                {/* Right Panel: Account Details & Charts - Full width if not Superadmin */}
                <motion.div
                    variants={itemVariants}
                    className={`${JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin'
                            ? 'lg:col-span-8'
                            : 'lg:col-span-12'
                        } space-y-6 ${JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' && mobileTab === 'list'
                            ? 'hidden lg:block'
                            : 'block'
                        }`}
                >

                    {/* Selected User Details Card */}
                    <div className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden relative text-slate-800 dark:text-slate-100">
                        {/* Mobile Top Back Button bar (SuperAdmin only on phone) */}
                        {JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' && (
                            <div className="lg:hidden px-3.5 py-2.5 bg-slate-900 border-b border-slate-800 flex items-center justify-between text-white">
                                <button
                                    type="button"
                                    onClick={() => setMobileTab('list')}
                                    className="flex items-center gap-1.5 text-xs font-bold text-slate-200 hover:text-white px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 transition-all active:scale-95 cursor-pointer"
                                >
                                    <ArrowLeftIcon className="w-3.5 h-3.5" /> Back to Directory
                                </button>
                                <span className="text-[10px] font-bold text-[#d4a574] uppercase tracking-wider">
                                    {selectedUser ? roleLabel(selectedUser.role) : ''}
                                </span>
                            </div>
                        )}

                        {/* Decorative Top Banner */}
                        <div className="h-20 sm:h-24 bg-gradient-to-r from-[#0f172a] via-slate-800 to-[#1e293b] w-full relative">
                            {/* SVG pattern overlay */}
                            <div className="absolute inset-0 opacity-10" style={{ backgroundImage: `url("data:image/svg+xml,%3Csvg width='20' height='20' viewBox='0 0 20 20' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 0h20v20H0z' fill='none'/%3E%3Ccircle cx='10' cy='10' r='1' fill='%23fff'/%3E%3C/svg%3E")` }}></div>
                        </div>

                        {isLoading ? (
                            <SkeletonLoader type="accounts-detail" />
                        ) : selectedUser ? (
                            <div className="px-4 sm:px-8 pb-6 sm:pb-8">
                                {/* Profile Avatar popping up over banner */}
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end -mt-8 sm:-mt-10 mb-6 gap-4 relative z-10">
                                    <div className="relative group">
                                        <Avatar name={selectedUser.name} src={selectedUser.avatar} size="20" className="sm:w-24 sm:h-24 shadow-lg border-2 border-white" />
                                        <div className="absolute inset-0 bg-emerald-500/10 opacity-0 group-hover:opacity-100 transition-opacity rounded-2xl" />
                                    </div>
                                    <div className="flex gap-2 w-full sm:w-auto">
                                        <button
                                            onClick={() => {
                                                setEditProfileFormData({
                                                    id: selectedUser.id,
                                                    first_name: selectedUser.first_name || '',
                                                    middle_name: selectedUser.middle_name || '',
                                                    last_name: selectedUser.last_name || '',
                                                    email: selectedUser.email,
                                                    role: selectedUser.role,
                                                    avatar: selectedUser.avatar
                                                });
                                                setEditProfileAvatarPreview(selectedUser.avatar);
                                                setIsEditProfileModalOpen(true);
                                            }}
                                            className="w-full sm:w-auto px-5 py-2.5 bg-white border border-slate-200 text-slate-700 rounded-xl font-bold hover:bg-slate-50 transition-all shadow-sm flex items-center justify-center gap-2 text-sm"
                                        >
                                            <AdjustmentsHorizontalIcon className="w-4 h-4 text-slate-400" /> Edit Profile
                                        </button>
                                    </div>
                                </div>

                                {/* Details Grid */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                    <div>
                                        <h3 className="text-2xl font-black text-slate-800 dark:text-slate-100 mb-1">{selectedUser.name}</h3>
                                        <div className="flex items-center gap-2 mb-6 text-sm">
                                            {selectedUser.is_active !== false ? (
                                                <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-bold bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 rounded-full border border-emerald-200 dark:border-emerald-800 text-[11px] uppercase tracking-wider">
                                                    <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                                    Active Account
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-bold bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-full border border-slate-200 dark:border-slate-700 text-[11px] uppercase tracking-wider">
                                                    <span className="w-2 h-2 rounded-full bg-slate-400" />
                                                    Account Disabled
                                                </span>
                                            )}
                                        </div>

                                        <div className="space-y-4">
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-500 dark:text-indigo-400 flex items-center justify-center shrink-0">
                                                    <AtSymbolIcon className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none mb-1">Email Address</p>
                                                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{selectedUser.email}</p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3">
                                                <div className="w-8 h-8 rounded-lg bg-orange-50 dark:bg-orange-950/50 text-orange-500 dark:text-orange-400 flex items-center justify-center shrink-0">
                                                    <TagIcon className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest leading-none mb-1">System Role</p>
                                                    <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{selectedUser.role}</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Action Buttons */}
                                    <div className="bg-slate-50 dark:bg-slate-950/40 rounded-2xl p-5 border border-slate-100 dark:border-slate-800 flex flex-col justify-center gap-3">
                                        <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Security & Actions</p>
                                        <button onClick={() => setIsChangePasswordModalOpen(true)} className="flex items-center justify-between w-full p-3 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-slate-300 dark:hover:border-slate-600 transition-all group cursor-pointer">
                                            <span className="flex items-center gap-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                                                <KeyIcon className="w-5 h-5 text-slate-400 group-hover:text-[#d4a574] transition-colors" /> Change Password
                                            </span>
                                            <span className="text-slate-300 dark:text-slate-500 group-hover:text-slate-500">→</span>
                                        </button>
                                        {/* Only SuperAdmin can disable other accounts. SuperAdmin cannot disable themselves. */}
                                        {JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' && selectedUser?.id !== JSON.parse(sessionStorage.getItem('user') || '{}').id && (
                                            selectedUser.is_active !== false ? (
                                                <button onClick={() => setIsDeleteUserModalOpen(true)} className="flex items-center justify-between w-full p-3 bg-white dark:bg-slate-800/90 border border-red-200 dark:border-red-900/60 rounded-xl hover:border-red-300 dark:hover:border-red-800 hover:bg-red-50/40 dark:hover:bg-red-950/30 transition-all group cursor-pointer">
                                                    <span className="flex items-center gap-3 text-sm font-semibold text-red-700 dark:text-red-400">
                                                        <NoSymbolIcon className="w-5 h-5 text-red-500 group-hover:text-red-600 transition-colors" /> Disable Account
                                                    </span>
                                                    <span className="text-red-300 dark:text-red-500 group-hover:text-red-500">→</span>
                                                </button>
                                            ) : (
                                                <button onClick={() => setIsDeleteUserModalOpen(true)} className="flex items-center justify-between w-full p-3 bg-white dark:bg-slate-800/90 border border-emerald-200 dark:border-emerald-900/60 rounded-xl hover:border-emerald-300 dark:hover:border-emerald-800 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/30 transition-all group cursor-pointer">
                                                    <span className="flex items-center gap-3 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                                                        <CheckCircleIcon className="w-5 h-5 text-emerald-500 group-hover:text-emerald-600 transition-colors" /> Re-enable Account
                                                    </span>
                                                    <span className="text-emerald-300 dark:text-emerald-500 group-hover:text-emerald-500">→</span>
                                                </button>
                                            )
                                        )}
                                    </div>
                                </div>
                            </div>
                        ) : !isLoading && JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' ? (
                            <div className="flex flex-col items-center justify-center p-16 text-center h-[300px]">
                                <UserIcon className="w-16 h-16 text-slate-200 mb-4" />
                                <h3 className="text-lg font-bold text-slate-600">No Account Selected</h3>
                                <p className="text-sm text-slate-400 mt-1">Select a user from the list to view particulars.</p>
                            </div>
                        ) : !isLoading && users.length === 0 ? (
                            <div className="flex flex-col items-center justify-center p-16 text-center h-[300px]">
                                <ExclamationTriangleIcon className="w-16 h-16 text-rose-200 mb-4" />
                                <h3 className="text-lg font-bold text-slate-600 italic uppercase">Account Not Found</h3>
                                <p className="text-sm text-slate-400 mt-1 mb-6">Your session might be stale after the system database reset.</p>
                                <button
                                    onClick={() => {
                                        sessionStorage.clear();
                                        window.location.href = '/login';
                                    }}
                                    className="px-6 py-2.5 bg-[#0f172a] text-[#d4a574] text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-slate-800 transition-colors"
                                >
                                    Log out & SIGN IN AGAIN
                                </button>
                            </div>
                        ) : (
                            <SkeletonLoader type="accounts-detail" />
                        )}
                    </div>

                    {/* End Right Panel */}
                </motion.div>
            </div>

            {/* ── Account Activity Log (SuperAdmin only) ───────────────────── */}
            {JSON.parse(sessionStorage.getItem('user') || '{}').role === 'SuperAdmin' && (
                <motion.div
                    variants={itemVariants}
                    className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 overflow-hidden text-slate-800 dark:text-slate-100"
                >
                    {/* Header */}
                    <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40">
                        <div className="flex items-center gap-2.5">
                            <ChartBarIcon className="w-5 h-5 text-[#d4a574]" />
                            <h3 className="text-sm font-black text-slate-800 dark:text-slate-100 uppercase tracking-wider">Account Activity Log</h3>
                            {activityLogs.length > 0 && (
                                <span className="text-[10px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 px-2 py-0.5 rounded-full">
                                    {activityLogs.length}
                                </span>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                if (!showActivityLog) {
                                    setShowActivityLog(true);
                                    fetchActivityLogs();
                                } else {
                                    setShowActivityLog(false);
                                }
                            }}
                            className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-[#d4a574] transition-colors cursor-pointer"
                        >
                            {showActivityLog ? (
                                <><XMarkIcon className="w-4 h-4" /> Hide</>
                            ) : (
                                <><ChartBarIcon className="w-4 h-4" /> View Log</>
                            )}
                        </button>
                    </div>

                    {showActivityLog && (
                        <div className="p-4 space-y-3">
                            {/* Filters */}
                            <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                    type="text"
                                    placeholder="Search by name or details…"
                                    value={activitySearch}
                                    onChange={(e) => {
                                        setActivitySearch(e.target.value);
                                        fetchActivityLogs(e.target.value, activityActionFilter);
                                    }}
                                    className="flex-1 px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] transition-all"
                                />
                                <select
                                    value={activityActionFilter}
                                    onChange={(e) => {
                                        setActivityActionFilter(e.target.value);
                                        fetchActivityLogs(activitySearch, e.target.value);
                                    }}
                                    className="px-3 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] transition-all cursor-pointer"
                                >
                                    <option value="">All Actions</option>
                                    <option value="Logged In">Logged In</option>
                                    <option value="Logged Out">Logged Out</option>
                                    <option value="Password Changed">Password Changed</option>
                                    <option value="Profile Updated">Profile Updated</option>
                                    <option value="Account Created">Account Created</option>
                                    <option value="Role Changed">Role Changed</option>
                                    <option value="Account Disabled">Account Disabled</option>
                                    <option value="Account Re-enabled">Account Re-enabled</option>
                                    <option value="Account Deleted">Account Deleted</option>
                                </select>
                                <button
                                    type="button"
                                    onClick={() => fetchActivityLogs(activitySearch, activityActionFilter)}
                                    className="px-4 py-2 text-xs font-bold bg-slate-900 dark:bg-slate-700 text-white rounded-xl hover:bg-slate-800 dark:hover:bg-slate-600 transition-all cursor-pointer flex items-center gap-1.5"
                                >
                                    <ArrowPathIcon className="w-3.5 h-3.5" /> Refresh
                                </button>
                            </div>

                            {/* Log Table */}
                            {activityLoading ? (
                                <div className="flex items-center justify-center py-12 text-slate-400 text-sm">Loading…</div>
                            ) : activityLogs.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 text-center">
                                    <ChartBarIcon className="w-10 h-10 text-slate-200 dark:text-slate-700 mb-3" />
                                    <p className="text-sm font-bold text-slate-400">No activity logs found.</p>
                                    <p className="text-xs text-slate-400 mt-1">Account events will appear here as they happen.</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                                    <table className="w-full text-xs">
                                        <thead>
                                            <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700">
                                                <th className="text-left px-4 py-2.5 font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Date & Time</th>
                                                <th className="text-left px-4 py-2.5 font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Actor</th>
                                                <th className="text-left px-4 py-2.5 font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Action</th>
                                                <th className="text-left px-4 py-2.5 font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">Details</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                            {activityLogs.map((log) => (
                                                <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono">
                                                        {new Date(log.created_at).toLocaleString('en-PH', {
                                                            month: 'short', day: '2-digit', year: 'numeric',
                                                            hour: '2-digit', minute: '2-digit', second: '2-digit',
                                                            hour12: true,
                                                        })}
                                                    </td>
                                                    <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">{log.user_name}</td>
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${ACTION_BADGE[log.action] || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                                                            {log.action}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-slate-500 dark:text-slate-400 max-w-xs truncate" title={log.details || ''}>{log.details || '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    )}
                </motion.div>
            )}

            {/* Add User Modal */}
            {isAddUserModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md overflow-hidden relative border border-slate-200 dark:border-slate-700"
                    >
                        <div className="h-20 bg-gradient-to-r from-[#0f172a] to-slate-800 p-6 flex items-center justify-between border-b border-slate-700">
                            <h3 className="text-xl font-black text-[#d4a574] flex items-center gap-2">
                                <ShieldCheckIcon className="w-6 h-6" /> Create Account
                            </h3>
                            <button onClick={() => setIsAddUserModalOpen(false)} className="text-slate-400 hover:text-white transition-colors">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                        <div className="max-h-[70vh] overflow-y-auto custom-scrollbar bg-white dark:bg-slate-900">
                            <form onSubmit={handleAddUser} className="p-6 space-y-4">
                                {/* New User Avatar Picker */}
                                <div className="flex flex-col items-center mb-6">
                                    <div className="relative group cursor-pointer" onClick={() => newUserFileInputRef.current.click()}>
                                        <Avatar
                                            name={newUserFormData.first_name || 'New'}
                                            src={newUserAvatarPreview}
                                            size="24"
                                            className="shadow-xl border-4 border-white transition-all group-hover:brightness-90 group-hover:scale-[1.02] rounded-[1.5rem]"
                                        />
                                        <div className="absolute -bottom-2 -right-2 bg-white border border-slate-200 p-2.5 rounded-2xl shadow-xl flex items-center justify-center text-slate-600 transition-all group-hover:scale-110 group-hover:text-[#d4a574] z-20">
                                            <CameraIcon className="w-4 h-4 font-black" />
                                        </div>
                                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-all rounded-[1.5rem] flex items-center justify-center">
                                            <span className="text-white text-[9px] font-black uppercase tracking-widest bg-black/40 px-2.5 py-1 rounded-full backdrop-blur-md">Upload</span>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setIsNewUserAvatarLibraryOpen(!isNewUserAvatarLibraryOpen)}
                                        className="mt-4 text-[10px] font-black text-[#d4a574] uppercase tracking-widest flex items-center gap-2 hover:opacity-80 transition-opacity"
                                    >
                                        <AdjustmentsHorizontalIcon className="w-4 h-4" />
                                        {isNewUserAvatarLibraryOpen ? 'Close Library' : 'Browse Library'}
                                    </button>

                                    {isNewUserAvatarLibraryOpen && (
                                        <div className="mt-6 w-full bg-slate-50 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60 rounded-3xl p-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                            <p className="text-[9px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-4 ml-1">Curated Characters</p>
                                            <div className="grid grid-cols-5 gap-3">
                                                {AVATAR_LIBRARY.map((item) => (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setNewUserAvatarPreview(`LIBRARY_PICK:${item.seed}`);
                                                            setNewUserFormData({ ...newUserFormData, avatar: `LIBRARY_PICK:${item.seed}` });
                                                        }}
                                                        className={`relative p-1 rounded-xl transition-all hover:scale-110 ${newUserAvatarPreview === `LIBRARY_PICK:${item.seed}`
                                                            ? 'ring-2 ring-[#d4a574] ring-offset-2 bg-white dark:ring-offset-slate-900'
                                                            : 'grayscale hover:grayscale-0 opacity-60 hover:opacity-100'
                                                            }`}
                                                    >
                                                        <Avatar name={item.seed} src={`LIBRARY_PICK:${item.seed}`} size="8" />
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <input
                                        type="file"
                                        ref={newUserFileInputRef}
                                        onChange={handleNewUserAvatarChange}
                                        className="hidden"
                                        accept="image/*"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                            First Name <span className="text-rose-500 text-lg leading-none">*</span>
                                        </label>
                                        <input required type="text" value={newUserFormData.first_name} onChange={e => setNewUserFormData({ ...newUserFormData, first_name: sanitizeName(e.target.value) })} className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition-colors" placeholder="e.g. John" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                            Last Name <span className="text-rose-500 text-lg leading-none">*</span>
                                        </label>
                                        <input required type="text" value={newUserFormData.last_name} onChange={e => setNewUserFormData({ ...newUserFormData, last_name: sanitizeName(e.target.value) })} className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition-colors" placeholder="e.g. Doe" />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                        Middle Name <span className="text-slate-400 text-[10px] lowercase font-normal">(Optional)</span>
                                    </label>
                                    <input type="text" value={newUserFormData.middle_name} onChange={e => setNewUserFormData({ ...newUserFormData, middle_name: sanitizeName(e.target.value) })} className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition-colors" placeholder="e.g. Smith" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                        Email Address <span className="text-rose-500 text-lg leading-none">*</span>
                                    </label>
                                    <input required type="email" value={newUserFormData.email} onChange={e => setNewUserFormData({ ...newUserFormData, email: e.target.value })} className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition-colors" placeholder="john@example.com" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                        Set Password <span className="text-rose-500 text-lg leading-none">*</span>
                                    </label>
                                    <div className="relative flex items-center">
                                        <input
                                            required
                                            type={showNewUserPassword ? "text" : "password"}
                                            value={newUserFormData.password}
                                            onChange={e => setNewUserFormData({ ...newUserFormData, password: e.target.value })}
                                            className={`w-full px-4 py-2.5 border ${newUserFormData.password && !isStrongPassword(newUserFormData.password) ? 'border-rose-300 ring-4 ring-rose-50' : 'border-slate-200 dark:border-slate-700'} rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition-colors pr-10`}
                                            placeholder="••••••••"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowNewUserPassword(!showNewUserPassword)}
                                            className="absolute right-3 text-slate-400 hover:text-slate-600 transition-colors flex items-center justify-center p-1"
                                        >
                                            {showNewUserPassword ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                                        </button>
                                    </div>
                                    <PasswordRequirements password={newUserFormData.password} />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5">System Role</label>
                                    <div className="relative">
                                        <select value={newUserFormData.role} onChange={e => setNewUserFormData({ ...newUserFormData, role: e.target.value })} className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 focus:bg-white dark:focus:bg-slate-900 transition-colors cursor-pointer appearance-none">
                                            <option value="Admin">Staff</option>
                                            <option value="SuperAdmin">Admin</option>
                                        </select>
                                        <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none text-slate-500">
                                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                                        </div>
                                    </div>
                                </div>

                                <div className="pt-2 flex gap-3">
                                    <button type="button" disabled={isAddingUser} onClick={() => setIsAddUserModalOpen(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-sm disabled:opacity-50">Cancel</button>
                                    <button type="submit" disabled={isAddingUser} className="flex-1 py-3 bg-[#0f172a] text-[#d4a574] font-black rounded-xl hover:bg-slate-800 transition-colors text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed">
                                        {isAddingUser ? (
                                            <><svg className="animate-spin h-4 w-4 text-[#d4a574]" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" /></svg> CREATING...</>
                                        ) : 'Create User'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </motion.div>
                </div>
            )}

            {/* Change Password Modal */}
            {isChangePasswordModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md overflow-hidden relative border border-slate-200 dark:border-slate-700"
                    >
                        <div className="h-20 bg-gradient-to-r from-[#0f172a] to-slate-800 p-6 flex items-center justify-between border-b border-slate-700">
                            <h3 className="text-xl font-black text-[#d4a574] flex items-center gap-2">
                                <KeyIcon className="w-6 h-6" /> Change Password
                            </h3>
                            <button onClick={() => setIsChangePasswordModalOpen(false)} className="text-slate-400 hover:text-white transition-colors">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                        <form onSubmit={handleChangePasswordSubmit} className="p-6 space-y-4 bg-white dark:bg-slate-900">
                            <div>
                                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                    Old Password <span className="text-slate-300 dark:text-slate-600 text-[10px] uppercase font-normal">(Required)</span>
                                </label>
                                <div className="relative flex items-center">
                                    <input
                                        required
                                        type={showOldPassword ? "text" : "password"}
                                        value={changePasswordFormData.oldPassword}
                                        onChange={e => setChangePasswordFormData({ ...changePasswordFormData, oldPassword: e.target.value })}
                                        className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition-colors pr-10"
                                        placeholder="••••••••"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowOldPassword(!showOldPassword)}
                                        className="absolute right-3 text-slate-400 hover:text-slate-600 transition-colors flex items-center justify-center p-1"
                                    >
                                        {showOldPassword ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                    New Password <span className="text-rose-500 text-lg leading-none">*</span>
                                </label>
                                <div className="relative flex items-center">
                                    <input
                                        required
                                        type={showNewPassword ? "text" : "password"}
                                        value={changePasswordFormData.newPassword}
                                        onChange={e => setChangePasswordFormData({ ...changePasswordFormData, newPassword: e.target.value })}
                                        className={`w-full px-4 py-2.5 border ${changePasswordFormData.newPassword && !isStrongPassword(changePasswordFormData.newPassword) ? 'border-rose-300 ring-4 ring-rose-50' : 'border-slate-200 dark:border-slate-700'} rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition-colors pr-10`}
                                        placeholder="••••••••"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowNewPassword(!showNewPassword)}
                                        className="absolute right-3 text-slate-400 hover:text-slate-600 transition-colors flex items-center justify-center p-1"
                                    >
                                        {showNewPassword ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                                    </button>
                                </div>
                                <PasswordRequirements password={changePasswordFormData.newPassword} />
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                    Confirm New Password <span className="text-rose-500 text-lg leading-none">*</span>
                                </label>
                                <div className="relative flex items-center">
                                    <input
                                        required
                                        type={showConfirmPassword ? "text" : "password"}
                                        value={changePasswordFormData.confirmPassword}
                                        onChange={e => setChangePasswordFormData({ ...changePasswordFormData, confirmPassword: e.target.value })}
                                        className={`w-full px-4 py-2.5 border ${changePasswordFormData.confirmPassword && changePasswordFormData.newPassword !== changePasswordFormData.confirmPassword ? 'border-rose-300 ring-4 ring-rose-50' : 'border-slate-200 dark:border-slate-700'} rounded-xl focus:ring-2 focus:ring-[#d4a574]/30 focus:border-[#d4a574] outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 focus:bg-white dark:focus:bg-slate-900 transition-colors pr-10`}
                                        placeholder="••••••••"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                                        className="absolute right-3 text-slate-400 hover:text-slate-600 transition-colors flex items-center justify-center p-1"
                                    >
                                        {showConfirmPassword ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                                    </button>
                                </div>
                                {changePasswordFormData.confirmPassword && changePasswordFormData.newPassword !== changePasswordFormData.confirmPassword && (
                                    <p className="text-[10px] font-bold text-rose-500 uppercase tracking-wider mt-1.5 ml-1">Passwords do not match</p>
                                )}
                            </div>
                            <div className="pt-6 flex gap-3">
                                <button type="button" disabled={isSubmitting} onClick={() => setIsChangePasswordModalOpen(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-sm disabled:opacity-50">Cancel</button>
                                <button type="submit" disabled={isSubmitting} className="flex-1 py-3 bg-[#0f172a] text-[#d4a574] font-black rounded-xl hover:bg-slate-800 transition-colors text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed">
                                    {isSubmitting ? (
                                        <>
                                            <svg className="animate-spin h-4 w-4 text-[#d4a574]" viewBox="0 0 24 24" fill="none">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                            </svg>
                                            UPDATING...
                                        </>
                                    ) : 'Save Changes'}
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </div>
            )}

            {/* Disable / Re-enable Account Modal */}
            {isDeleteUserModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className="bg-white dark:bg-slate-900 rounded-2xl shadow-xl w-full max-w-md overflow-hidden relative border border-slate-200 dark:border-slate-700"
                    >
                        <div className={`h-20 p-6 flex items-center justify-between border-b ${selectedUser?.is_active !== false
                                ? 'bg-gradient-to-r from-red-600 to-rose-700 border-red-800'
                                : 'bg-gradient-to-r from-emerald-800 to-teal-800 border-emerald-900'
                            }`}>
                            <h3 className="text-xl font-black text-white flex items-center gap-2">
                                {selectedUser?.is_active !== false ? (
                                    <>
                                        <NoSymbolIcon className="w-6 h-6" /> Disable Account
                                    </>
                                ) : (
                                    <>
                                        <CheckCircleIcon className="w-6 h-6" /> Re-enable Account
                                    </>
                                )}
                            </h3>
                            <button onClick={() => setIsDeleteUserModalOpen(false)} className="text-white/70 hover:text-white transition-colors">
                                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                            </button>
                        </div>
                        <form onSubmit={handleDeleteUserSubmit} className="p-6 space-y-4 bg-white dark:bg-slate-900">
                            <div className={`p-4 rounded-xl mb-4 border ${selectedUser?.is_active !== false
                                    ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-900 dark:text-red-200'
                                    : 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-900 dark:text-emerald-200'
                                }`}>
                                {selectedUser?.is_active !== false ? (
                                    <div className="space-y-1">
                                        <p className="text-sm font-semibold">
                                            You are about to disable <strong>{selectedUser?.name}</strong>. Their login session will be ended and access revoked.
                                        </p>
                                        <p className="text-xs text-red-800/90 dark:text-red-300/90 font-medium">
                                            <strong>Zero Data Loss:</strong> All past documents, issued certificates, and audit logs handled by this user remain fully preserved.
                                        </p>
                                    </div>
                                ) : (
                                    <p className="text-sm font-semibold">
                                        You are about to re-enable <strong>{selectedUser?.name}</strong>. Their administrative and staff access will be restored immediately.
                                    </p>
                                )}
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-widest mb-1.5 flex items-center gap-1">
                                    Your Admin Password <span className="text-rose-500 text-lg leading-none">*</span>
                                </label>
                                <div className="relative">
                                    <input
                                        required
                                        type={showDeleteUserPassword ? "text" : "password"}
                                        value={deleteUserPassword}
                                        onChange={e => setDeleteUserPassword(e.target.value)}
                                        className="w-full px-4 py-2.5 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-red-500/20 focus:border-red-500 outline-none text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-950 pr-10"
                                        placeholder="••••••••"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowDeleteUserPassword(!showDeleteUserPassword)}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
                                    >
                                        {showDeleteUserPassword ? <EyeSlashIcon className="w-5 h-5" /> : <EyeIcon className="w-5 h-5" />}
                                    </button>
                                </div>
                            </div>
                            <div className="pt-4 flex gap-3">
                                <button type="button" disabled={isDeletingUser} onClick={() => setIsDeleteUserModalOpen(false)} className="flex-1 py-3 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors text-sm disabled:opacity-50">Cancel</button>
                                <button type="submit" disabled={isDeletingUser} className={`flex-1 py-3 text-white font-black rounded-xl transition-colors text-sm shadow-md flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed ${selectedUser?.is_active !== false
                                        ? 'bg-red-600 hover:bg-red-700 shadow-red-600/20'
                                        : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                                    }`}>
                                    {isDeletingUser ? (
                                        <>
                                            <svg className="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24" fill="none">
                                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                            </svg>
                                            PROCESSING...
                                        </>
                                    ) : (selectedUser?.is_active !== false ? 'Confirm Disable' : 'Confirm Re-enable')}
                                </button>
                            </div>
                        </form>
                    </motion.div>
                </div>
            )}
            {/* Edit Profile Modal */}
            {isEditProfileModalOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className="bg-white dark:bg-slate-900 rounded-[2.5rem] shadow-2xl w-full max-w-md overflow-hidden relative border border-slate-200 dark:border-slate-700"
                    >
                        <div className="h-24 bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900 px-8 flex items-center justify-between border-b border-white/10">
                            <div className="flex items-center gap-4">
                                <div className="p-2.5 bg-white/5 rounded-2xl border border-white/10 shadow-inner">
                                    <AdjustmentsHorizontalIcon className="w-7 h-7 text-[#d4a574]" />
                                </div>
                                <div className="flex flex-col">
                                    <h3 className="text-xl font-black text-white leading-tight tracking-tight">
                                        Account Settings
                                    </h3>
                                    <p className="text-slate-400 text-[9px] font-black uppercase tracking-[0.2em] mt-0.5">Personnel Management</p>
                                </div>
                            </div>
                            <button onClick={() => setIsEditProfileModalOpen(false)} className="text-slate-400 hover:text-white transition-all p-2.5 hover:bg-white/5 rounded-2xl border border-transparent hover:border-white/10 group focus:outline-none">
                                <XMarkIcon className="w-6 h-6 group-hover:rotate-90 transition-transform duration-300" />
                            </button>
                        </div>

                        <div className="max-h-[70vh] overflow-y-auto custom-scrollbar bg-white dark:bg-slate-900">
                            <form onSubmit={handleEditProfileSubmit} className="p-8 space-y-6">
                                {/* Avatar Section */}
                                <div className="flex flex-col items-center">
                                    <div className="relative group cursor-pointer" onClick={() => editProfileFileInputRef.current.click()}>
                                        <Avatar
                                            name={editProfileFormData.name}
                                            src={editProfileAvatarPreview}
                                            size="24"
                                            className="shadow-xl border-4 border-white transition-all group-hover:brightness-90 group-hover:scale-[1.02] rounded-[1.5rem]"
                                        />

                                        <div className="absolute -bottom-2 -right-2 bg-white border border-slate-200 p-2.5 rounded-2xl shadow-xl flex items-center justify-center text-slate-600 transition-all group-hover:scale-110 group-hover:text-[#d4a574] z-20">
                                            <CameraIcon className="w-4 h-4 font-black" />
                                        </div>

                                        {/* Interaction Overlay */}
                                        <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 transition-all rounded-[1.5rem] flex items-center justify-center">
                                            <span className="text-white text-[9px] font-black uppercase tracking-widest bg-black/40 px-2.5 py-1 rounded-full backdrop-blur-md">Upload</span>
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => setIsAvatarLibraryOpen(!isAvatarLibraryOpen)}
                                        className="mt-4 text-[10px] font-black text-[#d4a574] uppercase tracking-widest flex items-center gap-2 hover:opacity-80 transition-opacity"
                                    >
                                        <AdjustmentsHorizontalIcon className="w-4 h-4" />
                                        {isAvatarLibraryOpen ? 'Close Library' : 'Browse Library'}
                                    </button>

                                    {/* Avatar Selection Grid */}
                                    {isAvatarLibraryOpen && (
                                        <div className="mt-6 w-full bg-slate-50 border border-slate-200/60 rounded-3xl p-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                            <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-4 ml-1">Curated Characters</p>
                                            <div className="grid grid-cols-5 gap-3">
                                                {AVATAR_LIBRARY.map((item) => (
                                                    <button
                                                        key={item.id}
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setEditProfileAvatarPreview(`LIBRARY_PICK:${item.seed}`);
                                                            setEditProfileFormData({ ...editProfileFormData, avatar: `LIBRARY_PICK:${item.seed}` });
                                                        }}
                                                        className={`relative p-1 rounded-xl transition-all hover:scale-110 ${editProfileAvatarPreview === `LIBRARY_PICK:${item.seed}`
                                                            ? 'ring-2 ring-[#d4a574] ring-offset-2 bg-white'
                                                            : 'grayscale hover:grayscale-0 opacity-60 hover:opacity-100'
                                                            }`}
                                                    >
                                                        <Avatar name={item.seed} src={`LIBRARY_PICK:${item.seed}`} size="8" />
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <input
                                        type="file"
                                        ref={editProfileFileInputRef}
                                        onChange={handleAvatarChange}
                                        className="hidden"
                                        accept="image/*"
                                    />
                                </div>

                                <div className="grid grid-cols-1 gap-5">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">First Name <span className="text-rose-500">*</span></label>
                                            <input
                                                required
                                                type="text"
                                                value={editProfileFormData.first_name}
                                                onChange={e => setEditProfileFormData({ ...editProfileFormData, first_name: sanitizeName(e.target.value) })}
                                                className="w-full px-5 py-3.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-[#d4a574]/10 focus:border-[#d4a574] outline-none text-sm font-bold text-slate-700 dark:text-slate-200 transition-all"
                                                placeholder="e.g. John"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Last Name <span className="text-rose-500">*</span></label>
                                            <input
                                                required
                                                type="text"
                                                value={editProfileFormData.last_name}
                                                onChange={e => setEditProfileFormData({ ...editProfileFormData, last_name: sanitizeName(e.target.value) })}
                                                className="w-full px-5 py-3.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-[#d4a574]/10 focus:border-[#d4a574] outline-none text-sm font-bold text-slate-700 dark:text-slate-200 transition-all"
                                                placeholder="e.g. Doe"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Middle Name</label>
                                        <input
                                            type="text"
                                            value={editProfileFormData.middle_name}
                                            onChange={e => setEditProfileFormData({ ...editProfileFormData, middle_name: sanitizeName(e.target.value) })}
                                            className="w-full px-5 py-3.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-[#d4a574]/10 focus:border-[#d4a574] outline-none text-sm font-bold text-slate-700 dark:text-slate-200 transition-all"
                                            placeholder="e.g. Smith"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">Email address {isSuperAdmin() && <span className="text-rose-500">*</span>}</label>
                                        <div className="relative">
                                            <AtSymbolIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                            <input
                                                required={isSuperAdmin()}
                                                disabled={!isSuperAdmin()}
                                                type="email"
                                                value={editProfileFormData.email}
                                                onChange={e => setEditProfileFormData({ ...editProfileFormData, email: e.target.value })}
                                                className="w-full pl-12 pr-5 py-3.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-[#d4a574]/10 focus:border-[#d4a574] outline-none text-sm font-bold text-slate-700 dark:text-slate-200 transition-all disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed"
                                                placeholder="john@example.com"
                                            />
                                        </div>
                                        {!isSuperAdmin() && <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-2 ml-1 italic">Only administrators can modify email addresses</p>}
                                    </div>

                                    <div>
                                        <label className="block text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2 ml-1">System Authority Level {isSuperAdmin() && <span className="text-rose-500">*</span>}</label>
                                        <div className="relative">
                                            <ShieldCheckIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
                                            <select
                                                disabled={!isSuperAdmin()}
                                                value={editProfileFormData.role}
                                                onChange={e => setEditProfileFormData({ ...editProfileFormData, role: e.target.value })}
                                                className="w-full pl-12 pr-5 py-3.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-2xl focus:ring-4 focus:ring-[#d4a574]/10 focus:border-[#d4a574] outline-none text-sm font-bold text-slate-700 dark:text-slate-200 appearance-none cursor-pointer transition-all disabled:bg-slate-100 dark:disabled:bg-slate-800 disabled:text-slate-400 disabled:cursor-not-allowed"
                                            >
                                                <option value="Admin">Staff</option>
                                                <option value="SuperAdmin">Admin</option>
                                            </select>
                                        </div>
                                        {!isSuperAdmin() && <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider mt-2 ml-1 italic">Role changes require administrative override</p>}
                                    </div>
                                </div>

                                <div className="flex gap-4 pt-4">
                                    <button
                                        type="button"
                                        disabled={isUpdatingProfile}
                                        onClick={() => setIsEditProfileModalOpen(false)}
                                        className="px-6 py-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 font-black rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-600 dark:hover:text-slate-300 transition-all text-[10px] uppercase tracking-widest disabled:opacity-50"
                                    >
                                        Discard
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={isUpdatingProfile}
                                        className="flex-1 py-3 bg-[#0f172a] text-[#d4a574] font-black rounded-xl hover:bg-slate-800 transition-all text-[10px] uppercase tracking-[0.2em] shadow-lg flex items-center justify-center gap-3 disabled:opacity-70 disabled:cursor-not-allowed"
                                    >
                                        {isUpdatingProfile ? (
                                            <>
                                                <svg className="animate-spin h-3.5 w-3.5 text-[#d4a574]" viewBox="0 0 24 24" fill="none">
                                                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                                </svg>
                                                SYNCING...
                                            </>
                                        ) : 'Save Changes'}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </motion.div>
                </div>
            )}
            {/* Advanced System Settings Modal (Limits & OCR Engine) */}
            {isAdvancedSettingsOpen && (
                <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 text-slate-900 dark:text-slate-100">
                    <motion.div
                        initial={{ scale: 0.95, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.95, opacity: 0 }}
                        className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden border border-slate-200 dark:border-slate-800 flex flex-col"
                    >
                        <div className="px-6 py-5 bg-slate-900 text-white flex items-center justify-between border-b border-slate-800">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                                    <AdjustmentsHorizontalIcon className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-base font-black text-white">Advanced System Settings</h3>
                                    <p className="text-xs text-slate-400">Configure global request limits and OCR engine settings</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsAdvancedSettingsOpen(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                            >
                                <XMarkIcon className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-6 space-y-6 overflow-y-auto max-h-[75vh] bg-white dark:bg-slate-900">
                            {isLoadingSettings ? (
                                <div className="py-12 flex flex-col items-center justify-center gap-3 text-slate-400">
                                    <ArrowPathIcon className="w-7 h-7 animate-spin text-indigo-600" />
                                    <p className="text-xs font-bold text-slate-500 dark:text-slate-400">Loading system settings...</p>
                                </div>
                            ) : (
                                <>
                                    {/* Request Anti-Spam Limits */}
                                    <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div>
                                                <div className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                                                    Turn on limits for requests
                                                </div>
                                                <div className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                                                    {ticketLimitsEnabled
                                                        ? 'Anti-Spam Limits Active (1 per day & 3 per week)'
                                                        : 'Limits Disabled (Open requests without restrictions)'}
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                disabled={isUpdatingLimits}
                                                onClick={() => handleToggleLimits(!ticketLimitsEnabled)}
                                                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${ticketLimitsEnabled ? 'bg-emerald-600' : 'bg-slate-300 dark:bg-slate-700'}`}
                                                title={ticketLimitsEnabled ? 'Click to turn off request limits' : 'Click to turn on limits for requests'}
                                            >
                                                <span
                                                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${ticketLimitsEnabled ? 'translate-x-5' : 'translate-x-0'}`}
                                                />
                                            </button>
                                        </div>
                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                            Controls whether citizens are rate-limited when requesting certificates online to prevent bot spam.
                                        </p>
                                    </div>

                                    {/* OCR Engine Switcher */}
                                    <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                                        <div className="flex items-center justify-between">
                                            <div className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                                                Document OCR Engine
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {ocrEngine === 'ollama' ? (
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${ocrStatusInfo?.ollama?.online ? 'bg-emerald-100 text-emerald-800 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800' : 'bg-amber-100 text-amber-800 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800'}`}>
                                                        <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${ocrStatusInfo?.ollama?.online ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`} />
                                                        {ocrStatusInfo?.ollama?.online ? 'Ollama Online' : 'Ollama Offline'}
                                                    </span>
                                                ) : ocrEngine === 'paddleocr' ? (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800 border border-teal-200 dark:bg-teal-950/40 dark:text-teal-400 dark:border-teal-800">
                                                        <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-teal-500" />
                                                        PaddleOCR (Local CPU)
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-400 dark:border-indigo-800">
                                                        <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-indigo-500" />
                                                        Cloud AI
                                                    </span>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={fetchOcrStatus}
                                                    disabled={isCheckingOcr}
                                                    title="Recheck local Ollama connection"
                                                    className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
                                                >
                                                    <ArrowPathIcon className={`w-3.5 h-3.5 ${isCheckingOcr ? 'animate-spin text-indigo-600' : ''}`} />
                                                </button>
                                            </div>
                                        </div>

                                        <div className="pt-1">
                                            <select
                                                value={ocrEngine}
                                                disabled={isUpdatingOcr}
                                                onChange={(e) => handleSwitchOcrEngine(e.target.value)}
                                                aria-label="Document OCR Engine"
                                                className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900/90 text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 transition-all cursor-pointer disabled:opacity-60"
                                            >
                                                <option value="gemini">Cloud AI Engine — Gemini 2.5 Flash</option>
                                                <option value="ollama">Local Ollama — 100% Offline ({ollamaModel})</option>
                                                <option value="paddleocr">PaddleOCR (ONNX CPU) — 100% Offline, Lightweight</option>
                                            </select>
                                        </div>

                                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                            Local Ollama and PaddleOCR run completely offline on your server machine with zero cloud transmission for maximum privacy.
                                        </p>
                                    </div>

                                    {/* Real User Monitoring (SuperAdmin Only) */}
                                    {isSuperAdmin() && (
                                        <div className="bg-slate-50/80 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <div className="text-xs font-black text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                                                        Performance Diagnostics (RUM)
                                                    </div>
                                                    <div className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                                                        Real User Monitoring & Core Web Vitals telemetry
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setIsAdvancedSettingsOpen(false);
                                                        navigate('/rum');
                                                    }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-xs cursor-pointer"
                                                >
                                                    <ChartBarIcon className="w-4 h-4" />
                                                    <span>Open RUM</span>
                                                </button>
                                            </div>
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                                Inspect real-time browser performance metrics, page load timings, and telemetry logs recorded across user sessions.
                                            </p>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setIsAdvancedSettingsOpen(false);
                                    openSettings();
                                }}
                                className="flex items-center gap-2 text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors cursor-pointer"
                                title="Open Display & Accessibility settings"
                            >
                                <SunIcon className="w-4 h-4" />
                                <span>Display &amp; Accessibility…</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setIsAdvancedSettingsOpen(false)}
                                className="px-5 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-xs font-bold transition-all cursor-pointer"
                            >
                                Done
                            </button>
                        </div>
                    </motion.div>
                </div>
            )}
        </motion.div>
    );
};

export default Accounts;    