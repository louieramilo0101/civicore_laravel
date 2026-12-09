import React, { useState, useEffect, useCallback, useRef, useMemo, useTransition, Suspense, lazy } from 'react';
import { createPortal } from 'react-dom';
import { useDropzone } from 'react-dropzone';
import { motion, AnimatePresence } from 'framer-motion';
import {
    CloudArrowUpIcon, DocumentIcon, TrashIcon, CheckCircleIcon,
    ExclamationTriangleIcon, MagnifyingGlassIcon, XMarkIcon,
    PencilSquareIcon, ShieldExclamationIcon, ShieldCheckIcon, DocumentCheckIcon,
    EyeIcon, CameraIcon, BoltIcon, ArrowPathIcon, StopIcon, PlayIcon,
    PauseIcon, UserIcon, DocumentTextIcon, UsersIcon
} from '@heroicons/react/24/outline';
import SkeletonLoader from './SkeletonLoader.jsx';
import { useModal } from './ModalContext.jsx';
import { useData } from './DataContext.jsx';
import CameraModal from './CameraModal.jsx';
import ActionConfirmModal from './ActionConfirmModal.jsx';
import Pagination from './Pagination.jsx';
import Tooltip from './Tooltip.jsx';
import { preprocessUploadFile } from '../utils/uploadPreprocess.js';
import useDebounce from '../hooks/useDebounce.js';
import { BirthConfig } from './forms/BirthCertificateConfig.js';
import { DeathConfig } from './forms/DeathCertificateConfig.js';
import { MarriageConfig } from './forms/MarriageCertificateConfig.js';
import { NAIC_BARANGAYS } from './forms/SharedConfig.js';

const OcrFormPanel = lazy(() => import('./OcrFormPanel.jsx'));

/** Normalizes a barangay name before fuzzy matching (copied from OcrFormPanel). */
const normalizeBrgyString = (name) => {
    if (!name) return '';
    return name.toLowerCase()
        .replace(/^(brgy\.?|barangay)\s+/i, '')
        .replace(/[^a-z0-9]/gi, '')
        .trim();
};

/** Finds the closest configured barangay label for OCR output (copied from OcrFormPanel). */
const findClosestBarangay = (raw) => {
    if (!raw) return '';
    const normalizedRaw = normalizeBrgyString(raw);
    for (const sb of NAIC_BARANGAYS) {
        if (normalizeBrgyString(sb) === normalizedRaw || raw.toLowerCase().includes(normalizeBrgyString(sb))) {
            return sb;
        }
    }
    return '';
};


// ── Document Preview Modal (via Portal) ──────────────────────────────────────
// ── Document Preview Modal (via Portal) ──────────────────────────────────────
/** Previews an uploaded or registered document without leaving the list. */
const DocumentPreviewModal = ({ file, onClose }) => {
    const [previewTab, setPreviewTab] = useState('picture'); // 'picture' | 'pdf'
    const [isImageLoading, setIsImageLoading] = useState(true);
    const pdfViewUrl = `/api/documents/view/${file.id}#toolbar=0&navpanes=0`;
    const ImageViewUrl = `/api/documents/view-image/${file.id}`;
    const downloadUrl = `/api/documents/download/${file.id}`;

    return createPortal(
        <div className="fixed inset-0 z-[9999] flex flex-col bg-black/80 backdrop-blur-sm">
            {/* Header */}
            <div className="flex items-center justify-between px-6 py-4 bg-slate-900 border-b border-slate-700 shrink-0 flex-wrap gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/20 flex items-center justify-center">
                        <DocumentIcon className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div>
                        <p className="text-sm font-semibold text-white truncate max-w-xs">{file.name}</p>
                        <p className="text-xs text-slate-400 capitalize">{file.type || file.detected_type} certificate</p>
                    </div>
                </div>

                {/* Dual A4 Preview Tabs */}
                <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl border border-slate-700">
                    <button
                        type="button"
                        onClick={() => setPreviewTab('picture')}
                        className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${previewTab === 'picture'
                            ? 'bg-indigo-600 text-white shadow-sm font-black'
                            : 'text-slate-400 hover:text-white'
                            }`}
                    >
                        📷 Uploaded Picture (A4)
                    </button>
                    <button
                        type="button"
                        onClick={() => setPreviewTab('pdf')}
                        className={`px-3 py-1 text-xs font-bold rounded-lg transition-all cursor-pointer ${previewTab === 'pdf'
                            ? 'bg-indigo-600 text-white shadow-sm font-black'
                            : 'text-slate-400 hover:text-white'
                            }`}
                    >
                        📄 Standardized PDF (A4)
                    </button>
                </div>

                <div className="flex items-center gap-2">
                    {file.ocr_text && (
                        <a
                            href={`/api/documents/download-txt/${file.id}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:text-white bg-emerald-900/50 hover:bg-emerald-800 rounded-lg transition-colors border border-emerald-700/50"
                        >
                            <DocumentIcon className="w-3.5 h-3.5" />
                            Download TXT
                        </a>
                    )}
                    <a
                        href={downloadUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors border border-slate-700"
                    >
                        Download PDF
                    </a>
                    <button
                        onClick={onClose}
                        className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-all group"
                    >
                        <XMarkIcon className="w-5 h-5 group-hover:rotate-90 transition-transform duration-300" />
                    </button>
                </div>
            </div>

            {/* Preview content */}
            <div className="flex-1 overflow-hidden flex gap-4 p-4">
                {/* Visual Document Container */}
                <div className={`flex-1 flex items-center justify-center ${file.ocr_text ? 'w-2/3' : 'w-full'}`}>
                    {previewTab === 'picture' ? (
                        <img
                            src={imageViewUrl}
                            alt={file.name}
                            loading="lazy"
                            decoding="async"
                            className={`max-w-full max-h-full object-contain rounded-xl shadow-2xl border border-slate-700 transition-all duration-300 ${isImageLoading ? 'opacity-0 scale-98' : 'opacity-100 scale-100'}`}
                            onLoad={() => setIsImageLoading(false)}
                            onError={() => setIsImageLoading(false)}
                        />
                    ) : (
                        <iframe
                            src={pdfViewUrl}
                            title={file.name}
                            className="w-full h-full rounded-xl border border-slate-700 bg-white shadow-2xl"
                        />
                    )}
                </div>

                {/* Loading skeleton overlay for the document scan */}
                {isImageLoading && previewTab === 'picture' && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-900/60">
                        <div className="flex flex-col items-center gap-3">
                            <div className="w-12 h-12 border-4 border-[#d4a574]/30 border-t-[#d4a574] rounded-full animate-spin" />
                            <span className="text-xs text-slate-400 font-medium">Loading document…</span>
                        </div>
                    </div>
                )}

                {/* Extracted Text (Right/Side) - Only if it exists */}
                {file.ocr_text && (
                    <div className="w-1/3 h-full bg-slate-900/50 rounded-xl border border-slate-700 p-6 overflow-y-auto shadow-2xl">
                        <div className="flex items-center justify-between mb-4 border-b border-slate-700 pb-3">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Extracted Content</span>
                            <BoltIcon className="w-4 h-4 text-emerald-400" />
                        </div>
                        <div className="font-mono text-[11px] text-slate-300 whitespace-pre-wrap leading-relaxed">
                            {file.ocr_text}
                        </div>
                    </div>
                )}
            </div>
        </div>,
        document.body
    );
};

/** Lightweight placeholder shown while the OCR review form chunk is loading. */
const OcrFormPanelFallback = () => (
    <div className="flex flex-col items-center justify-center h-full gap-3 py-12">
        <div className="w-10 h-10 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
        <span className="text-xs text-slate-400 font-medium">Loading form…</span>
    </div>
);

// ── Main Documents Component ──────────────────────────────────────────────────
/** Manages document uploads, OCR review, registration, and archival actions. */
const Documents = () => {
    const { showAlert } = useModal();
    const {
        documents: globalFiles,
        history: historyLogs,
        loading: dataLoading,
        backgroundTasks,
        runBackgroundTask,
        refreshDocuments,
        refreshHistory,
        refreshStats,
        emitEvent,
        Events,
    } = useData();
    const isLoadingData = dataLoading.documents;
    const user = JSON.parse(sessionStorage.getItem('user') || '{}');
    const canPurge = ['SuperAdmin', 'Admin'].includes(user.role);

    const [files, setFiles] = useState([]);
    const [archivedIds, setArchivedIds] = useState([]);
    const [selectedIds, setSelectedIds] = useState([]);
    const [, startTransition] = useTransition();

    useEffect(() => {
        startTransition(() => {
            setFiles(prev => {
                // Keep files that are currently uploading
                const uploading = prev.filter(f => f.status === 'uploading');

                // Filter fetched files
                const fetched = globalFiles.filter(f => !archivedIds.includes(f.id));

                // Remove uploading files that have appeared in fetched files (by base name comparison)
                /** Removes the extension from a stored filename for display. */
                const getBaseName = (filename) => {
                    if (!filename) return '';
                    const base = filename.replace(/\.[^/.]+$/, '');
                    return base.replace(/-preprocessed$/, '').trim();
                };
                const uploadingFiltered = uploading.filter(u => {
                    const uTime = new Date(u.created_at).getTime();
                    return !fetched.some(f => {
                        const fTime = new Date(f.created_at).getTime();
                        return getBaseName(f.name) === getBaseName(u.name) && fTime >= (uTime - 120000);
                    });
                });

                // Make sure the local files status updates duplicate indicators instantly
                const nextFiles = [...uploadingFiltered, ...fetched];
                return nextFiles.map(f => {
                    const existing = prev.find(p => p.id === f.id);
                    // If local state or backend state flags duplicate, treat as duplicate.
                    const hasDuplicateVal = (existing && existing.has_duplicate) || f.has_duplicate;
                    // Carry the pre-fetched candidate so the review panel can jump
                    // straight into the side-by-side comparison with zero wait.
                    const candidateVal = (existing && existing.duplicate_candidate) || f.duplicate_candidate || null;
                    return { ...f, has_duplicate: !!hasDuplicateVal, duplicate_candidate: candidateVal };
                });
            });
        });
    }, [globalFiles, archivedIds, startTransition]);

    const [selectedDocType, setSelectedDocType] = useState('birth');
    const [activePrefill, setActivePrefill] = useState(null);

    const checkPrefill = useCallback(() => {
        try {
            const str = sessionStorage.getItem('civicore_ticket_prefill');
            if (str) {
                const parsed = JSON.parse(str);
                setActivePrefill(parsed);
                if (parsed.purpose) {
                    setSelectedDocType(parsed.purpose);
                }
            } else {
                setActivePrefill(null);
            }
        } catch (e) {
            setActivePrefill(null);
        }
    }, []);

    useEffect(() => {
        checkPrefill();
        window.addEventListener('storage', checkPrefill);
        return () => window.removeEventListener('storage', checkPrefill);
    }, [checkPrefill]);

    const [dragging, setDragging] = useState(false);
    const [activeOcr, setActiveOcr] = useState(null); // { file, ocrResult }
    const [isOcrSaving, setIsOcrSaving] = useState(false);
    const savingRecordRef = useRef(false);

    useEffect(() => {
        if (!activeOcr) {
            setIsOcrSaving(false);
            savingRecordRef.current = false;
        }
    }, [activeOcr]);

    const [activeTab, setActiveTab] = useState('queue');
    const [queueSearch, setQueueSearch] = useState('');
    const [historySearch, setHistorySearch] = useState('');
    const debouncedQueueSearch = useDebounce(queueSearch, 300);
    const debouncedHistorySearch = useDebounce(historySearch, 300);
    const [historyFilters, setHistoryFilters] = useState({
        type: 'all',
        staff: 'all',
        barangay: 'all',
        dateRange: 'all' // all, today, yesterday, week, month
    });



    const [previewFile, setPreviewFile] = useState(null); // file to preview
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [confirmModal, setConfirmModal] = useState({ isOpen: false, onConfirm: null, title: '', message: '', type: 'info' });

    /** Toggles one document in the bulk-selection set. */
    const toggleSelect = (id) => {
        setSelectedIds(prev =>
            prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]
        );
    };

    /** Selects or clears all documents currently visible in the list. */
    const toggleSelectAll = (filteredFiles) => {
        if (selectedIds.length === filteredFiles.length && filteredFiles.length > 0) {
            setSelectedIds([]);
        } else {
            setSelectedIds(filteredFiles.map(f => f.id));
        }
    };

    // ── Scoped polling for server-side OCR progress ──────────────────────────
    // Uploads start as "Pending" and OCR is processed by a queue worker
    // (ProcessDocumentOcr), so the UI cannot rely on client-side mutation
    // events alone to learn when processing finishes. This loop polls *only*
    // the documents cache while a transient status exists, pauses when the
    // tab is hidden, and stops after ~3 minutes so a stuck job cannot cause
    // endless background requests. It intentionally does not touch stats,
    // issuances, history, or templates.
    useEffect(() => {
        const transient = new Set(['processing', 'uploading', 'checking', 'pending']);
        const hasProcessing = files.some(f => transient.has(String(f.status || '').toLowerCase()));
        if (!hasProcessing) return;

        let attempts = 0;
        const MAX_ATTEMPTS = 36; // ~3 minutes at 5s intervals

        const interval = window.setInterval(() => {
            attempts += 1;
            if (document.visibilityState !== 'visible' || attempts > MAX_ATTEMPTS) {
                window.clearInterval(interval);
                return;
            }
            refreshDocuments(true);
        }, 5000);

        return () => window.clearInterval(interval);
    }, [files, refreshDocuments]);

    const onDrop = useCallback(async (acceptedFiles) => {
        setDragging(false);
        if (!acceptedFiles.length) return;

        // Optimistically add files to queue
        const optimisticFiles = acceptedFiles.map((item, index) => {
            const f = item.file || item;
            return {
                id: `uploading-${Date.now()}-${index}`,
                name: f.name || 'Document',
                size: (f.size ? (f.size / (1024 * 1024)).toFixed(2) + ' MB' : '...'),
                type: selectedDocType,
                status: 'uploading',
                encoded_by: 'Uploading...',
                created_at: new Date().toISOString()
            };
        });

        setFiles(prev => [...optimisticFiles, ...prev]);

        const isBulk = acceptedFiles.length > 1;
        const firstFile = acceptedFiles[0]?.file || acceptedFiles[0];
        const taskName = isBulk ? `Uploading ${acceptedFiles.length} files` : `Uploading ${firstFile?.name || 'file'}`;

        runBackgroundTask(taskName, async () => {
            let successCount = 0;
            let lastId = null;
            let lastError = null;

            for (const uploadItem of acceptedFiles) {
                const sourceFile = uploadItem?.file || uploadItem;
                if (!(sourceFile instanceof File)) {
                    console.error('Upload item is not a File object', uploadItem);
                    throw new Error('Invalid upload payload; expected a File object.');
                }
                let file = sourceFile;
                let qualityMetadata = null;

                try {
                    const preprocessed = await preprocessUploadFile(sourceFile, {
                        corners: uploadItem?.corners || null,
                        edgeStability: uploadItem?.edgeStability,
                        deviceType: uploadItem?.deviceType
                    });
                    file = preprocessed.file;
                    qualityMetadata = preprocessed.qualityMetadata;
                } catch (preprocessError) {
                    console.warn(`Preprocessing failed for ${sourceFile?.name || 'file'}`, preprocessError);
                }

                const fd = new FormData();
                fd.append('file', file);
                fd.append('docType', selectedDocType);
                if (qualityMetadata) fd.append('quality_metadata', JSON.stringify(qualityMetadata));

                try {
                    const res = await fetch('/api/documents/upload', {
                        method: 'POST',
                        body: fd,
                        credentials: 'include',
                        headers: {
                            Accept: 'application/json',
                            'X-Requested-With': 'XMLHttpRequest',
                        },
                    });

                    const contentType = res.headers.get('content-type') || '';
                    if (!contentType.includes('application/json')) {
                        await res.text();
                        throw new Error(`Upload failed (HTTP ${res.status}): Server returned non-JSON response.`);
                    }

                    const data = await res.json();
                    if (res.ok && data.success) {
                        successCount++;
                        lastId = data.id;
                    } else {
                        lastError = data.error || data.message || `Server rejected the upload (HTTP ${res.status})`;
                    }
                } catch (err) {
                    console.error(`Failed to upload ${sourceFile?.name || 'file'}`, err);
                    lastError = err.message || 'Network error';
                }
            }

            if (successCount > 0) {
                emitEvent(Events.DOCUMENT_UPLOADED, { count: successCount });
                const message = isBulk
                    ? `Successfully uploaded ${successCount} of ${acceptedFiles.length} files`
                    : 'Document uploaded successfully';
                return { success: true, message, id: lastId };
            }
            refreshDocuments(true);
            throw new Error(lastError || 'Upload failed');
        }, { silent: true });
    }, [selectedDocType, runBackgroundTask, refreshDocuments]);

    const { getRootProps, getInputProps, isDragActive } = useDropzone({
        onDrop,
        accept: {
            'application/pdf': ['.pdf'],
            'image/*': ['.jpg', '.jpeg', '.png', '.webp', '.tiff', '.bmp'],
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
            'application/msword': ['.doc'],
            'text/plain': ['.txt']
        },
        multiple: true,
        onDragEnter: () => setDragging(true),
        onDragLeave: () => setDragging(false),
    });

    const toggleOcrStatus = async (fileId, currentStatus) => {
        const isStopping = ['pending', 'processing'].includes(currentStatus?.toLowerCase());
        const tempStatus = isStopping ? 'stopped' : 'pending';

        // Instant local feedback
        setFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: tempStatus } : f));

        try {
            const res = await fetch(`/api/documents/${fileId}/toggle-ocr`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                credentials: 'include'
            });
            const data = await res.json();
            if (!data.success) {
                refreshDocuments(true);
            } else {
                setFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: data.new_status } : f));
                refreshDocuments(true);
            }
        } catch (e) {
            refreshDocuments(true);
        }
    };

    const bulkProcess = async () => {
        // Include stuck jobs (processing/queued/checking older than 5 min) for auto-recovery
        const now = Date.now();
        const STUCK_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes
        const isStuck = (f) => {
            const s = f.status?.toLowerCase();
            if (!['processing', 'queued', 'checking'].includes(s)) return false;
            const updated = new Date(f.updated_at).getTime();
            return (now - updated) > STUCK_THRESHOLD_MS;
        };

        const pending = globalFiles.filter(f =>
            f.status === 'pending' || f.status === 'failed' || f.status === 'uploaded' || f.status === 'stopped' || isStuck(f)
        );

        if (!pending.length) {
            showAlert({ title: 'Nothing to process', message: 'No pending, failed, or stuck documents found.', type: 'info' });
            return;
        }

        const documentIds = pending.map(f => f.id);
        const stuckIds = pending.filter(isStuck).map(f => f.id);

        // First, reset stuck jobs to pending via toggle-ocr (which re-dispatches)
        if (stuckIds.length > 0) {
            await runBackgroundTask(`Recovering ${stuckIds.length} stuck job(s)`, async () => {
                let recovered = 0;
                for (const id of stuckIds) {
                    const res = await fetch(`/api/documents/${id}/toggle-ocr`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                        credentials: 'include'
                    });
                    const data = await res.json();
                    if (data.success && data.new_status === 'Pending') recovered++;
                }
                return { success: true, recovered };
            });
        }

        const result = await runBackgroundTask('Queueing Documents', async () => {
            const response = await fetch('/api/documents/bulk-process', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                },
                body: JSON.stringify({ document_ids: documentIds })
            });

            if (!response.ok) {
                throw new Error('Failed to send documents to the queue.');
            }

            const data = await response.json();
            return {
                success: true,
                message: `Sent ${data.queued_count} documents to the OCR queue!`
            };
        });

        if (result && result.success) {
            showAlert({
                title: 'Action Successful',
                message: result.message + (stuckIds.length ? ` (recovered ${stuckIds.length} stuck)` : ''),
                type: 'success'
            });
            // Use 'queued' status to distinguish from actively processing
            setFiles(prev => prev.map(f => documentIds.includes(f.id) ? { ...f, status: 'queued' } : f));
            refreshDocuments(true);
        }
    };

    /** Pause all currently pending/processing/queued jobs */
    const bulkPause = async () => {
        const active = globalFiles.filter(f => ['pending', 'processing', 'queued'].includes(f.status?.toLowerCase()));

        if (!active.length) {
            showAlert({ title: 'Nothing to pause', message: 'No active jobs to pause.', type: 'info' });
            return;
        }

        const documentIds = active.map(f => f.id);

        const result = await runBackgroundTask(`Pausing ${documentIds.length} jobs`, async () => {
            let paused = 0;
            for (const id of documentIds) {
                const res = await fetch(`/api/documents/${id}/toggle-ocr`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    credentials: 'include'
                });
                const data = await res.json();
                if (data.success && data.new_status === 'Stopped') paused++;
            }
            return { success: true, paused };
        });

        if (result && result.success) {
            showAlert({
                title: 'Action Successful',
                message: `Paused ${result.paused} job(s).`,
                type: 'success'
            });
            setFiles(prev => prev.map(f => documentIds.includes(f.id) ? { ...f, status: 'stopped' } : f));
            refreshDocuments(true);
        }
    };

    /** Pause only selected jobs */
    const pauseSelected = async () => {
        if (!selectedIds.length) return;

        const toPause = selectedIds.filter(id => {
            const f = globalFiles.find(x => x.id === id);
            return f && ['pending', 'processing', 'queued'].includes(f.status?.toLowerCase());
        });

        if (!toPause.length) {
            showAlert({ title: 'Nothing to pause', message: 'Selected items have no active jobs.', type: 'info' });
            return;
        }

        const result = await runBackgroundTask(`Pausing ${toPause.length} jobs`, async () => {
            let paused = 0;
            for (const id of toPause) {
                const res = await fetch(`/api/documents/${id}/toggle-ocr`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    credentials: 'include'
                });
                const data = await res.json();
                if (data.success && data.new_status === 'Stopped') paused++;
            }
            return { success: true, paused };
        });

        if (result && result.success) {
            showAlert({
                title: 'Action Successful',
                message: `Paused ${result.paused} selected job(s).`,
                type: 'success'
            });
            setFiles(prev => prev.map(f => toPause.includes(f.id) ? { ...f, status: 'stopped' } : f));
            refreshDocuments(true);
        }
    };

    /** Opens the manual registration workflow for a document. */
    const handleManualRegistration = () => {
        setActiveOcr({
            file: { id: 'manual', name: 'Manual Entry', status: 'extracted', extracted_fields: {}, type: selectedDocType, file_path: null },
            ocrResult: { text: '', detected_type: selectedDocType }
        });
    };

    const approveRecord = async (fileId) => {
        const file = files.find(f => f.id === fileId);
        if (!file) return;

        // ── Pre-approval validation gate ────────────────────────────────────
        // 1. Block direct approval if the OCR-detected certificate type conflicts
        //    with the upload category (e.g. a Death certificate uploaded as Birth).
        if (hasTypeMismatch(file)) {
            const detected = (file.detected_type || file.type || 'birth');
            const uploaded = (file.type || 'birth');
            showAlert({
                title: 'Certificate Category Mismatch',
                message: `This document was detected as a "${detected}" certificate but was uploaded under "${uploaded}". Direct approval is blocked. Please click the Pencil icon to review and correct the certificate type before approving.`,
                type: 'warning',
                autoDismiss: false
            });
            return;
        }

        // 2. Block direct approval if any required fields are missing from the
        //    extracted data. Staff must open the form to fill them in.
        const missingFields = getMissingRequiredFields(file);
        if (missingFields) {
            const missingLabels = Object.keys(missingFields).map(k => {
                const cfg = { birth: BirthConfig, death: DeathConfig, marriage: MarriageConfig }[file.detected_type || file.type] || BirthConfig;
                for (const sec of cfg) {
                    const found = sec.fields.find(f => f.key === k);
                    if (found) return found.label;
                }
                return k;
            });
            showAlert({
                title: 'Required Fields Missing',
                message: `The following required fields are missing or empty: ${missingLabels.join(', ')}. Direct approval is blocked. Please click the Pencil icon to review and complete the form before approving.`,
                type: 'warning',
                autoDismiss: false
            });
            return;
        }

        // Show immediate local status update
        setFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'uploading' } : f));

        runBackgroundTask(`Approving ${file?.name || 'Record'}`, async () => {
            try {
                const res = await fetch(`/api/documents/${fileId}/quick-approve`, { method: 'POST', credentials: 'include' });
                const data = await res.json();
                if (data.success) {
                    // Link active ticket if applicable
                    try {
                        const prefillStr = sessionStorage.getItem('civicore_ticket_prefill');
                        if (prefillStr) {
                            const prefill = JSON.parse(prefillStr);
                            await fetch(`/api/tickets/${prefill.ticket_id}/link-document`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                                credentials: 'include',
                                body: JSON.stringify({ document_id: fileId })
                            });
                            sessionStorage.removeItem('civicore_ticket_prefill');
                            checkPrefill();
                        }
                    } catch (linkErr) {
                        console.error('Failed to link ticket to document:', linkErr);
                    }

                    emitEvent(Events.DOCUMENT_UPDATED, { id: fileId });
                    return { success: true };
                }

                // Handle duplicate conflict — ask staff to confirm force-override
                if (res.status === 422 && data.duplicate) {
                    return new Promise((resolve, reject) => {
                        // Revert optimistic status while the modal is shown
                        refreshDocuments(true);
                        setConfirmModal({
                            isOpen: true,
                            title: 'Duplicate Detected',
                            message: 'A similar record already exists in the Master Registry. Do you still want to approve and save this record as a duplicate?',
                            type: 'warning',
                            onConfirm: async () => {
                                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                setFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'uploading' } : f));
                                try {
                                    const forceRes = await fetch(`/api/documents/${fileId}/quick-approve`, {
                                        method: 'POST',
                                        headers: { 'Content-Type': 'application/json' },
                                        body: JSON.stringify({ force: true }),
                                        credentials: 'include',
                                    });
                                    const forceData = await forceRes.json();
                                    if (forceData.success) {
                                        emitEvent(Events.DOCUMENT_UPDATED, { id: fileId });
                                        resolve({ success: true });
                                    } else {
                                        refreshDocuments(true);
                                        reject(new Error(forceData.error || 'Force approval failed'));
                                    }
                                } catch (forceErr) {
                                    refreshDocuments(true);
                                    reject(forceErr);
                                }
                            },
                            onCancel: () => {
                                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                refreshDocuments(true);
                                reject(new Error('duplicate_cancelled'));
                            }
                        });
                    });
                }

                throw new Error(data.error || 'Approval failed');
            } catch (err) {
                // Revert status on failure
                refreshDocuments(true);
                throw err;
            }
        });
    };

    const bulkApprove = async () => {
        const extracted = files.filter(f => f.status === 'extracted');
        if (!extracted.length) return;

        // Filter out files that have type mismatches or missing required fields
        const approvable = extracted.filter(f => !hasTypeMismatch(f) && !getMissingRequiredFields(f));
        const blocked = extracted.filter(f => hasTypeMismatch(f) || getMissingRequiredFields(f));

        if (!approvable.length) {
            showAlert({
                title: 'Mass Approval Blocked',
                message: `All ${extracted.length} extracted documents have either a certificate type mismatch or missing required fields. Please review them individually using the Pencil icon before approving.`,
                type: 'warning',
                autoDismiss: false
            });
            return;
        }

        const warningNote = blocked.length > 0
            ? `\n\n${blocked.length} document(s) will be skipped due to type mismatches or missing required fields.`
            : '';

        setConfirmModal({
            isOpen: true,
            title: 'Mass Approval',
            message: `Approve ${approvable.length} extracted records and issue them immediately?${warningNote}`,
            type: 'success',
            onConfirm: () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Mass Approval: ${approvable.length} Records`, async () => {
                    // Show immediate local status update for all targeted files
                    const idsToUpdate = approvable.map(f => f.id);
                    setFiles(prev => prev.map(f => idsToUpdate.includes(f.id) ? { ...f, status: 'uploading' } : f));

                    let ok = 0;
                    try {
                        const res = await axios.post('/api/documents/bulk-approve', { ids: approvable.map(f => f.id) });
                        if (res.data.success) ok = res.data.approved;
                        emitEvent(Events.DOCUMENT_BULK_APPROVE, { count: ok });
                        return { success: true, message: `Successfully approved ${ok} records.` };
                    } catch (err) {
                        refreshDocuments(true);
                        throw err;
                    }
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    /** Tracks duplicate-review state returned by the OCR form. */
    const handleDuplicateStatusChange = (fileId, hasDuplicate) => {
        setFiles(prev => prev.map(f => {
            if (f.id === fileId) {
                return { ...f, has_duplicate: hasDuplicate };
            }
            return f;
        }));
        setActiveOcr(prev => {
            if (prev && prev.file.id === fileId) {
                return {
                    ...prev,
                    file: { ...prev.file, has_duplicate: hasDuplicate }
                };
            }
            return prev;
        });
    };

    /** Persists an OCR-reviewed document and its extracted certificate fields. */
    const saveRecord = ({ fields, ocr_text, parentalConsent, detectedType, minimizeRequested = false, manualFile = null, isDummy = false, duplicateData = null }) => {
        if (!activeOcr) return Promise.reject(new Error('No active OCR'));
        if (savingRecordRef.current) return Promise.reject(new Error('Save already in progress'));

        const file = activeOcr.file;
        const isDuplicate = file.has_duplicate || !!duplicateData;
        const dupCandidate = duplicateData || file.duplicate_candidate || null;

        return new Promise((resolve, reject) => {
            const performActualSave = async (force = false) => {
                if (savingRecordRef.current) return;
                savingRecordRef.current = true;
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                setIsOcrSaving(true);
                try {
                    const result = await executeSave({ fields, ocr_text, parentalConsent, detectedType, minimizeRequested, manualFile, isDummy, force });
                    savingRecordRef.current = false;
                    resolve(result);
                } catch (err) {
                    savingRecordRef.current = false;
                    setIsOcrSaving(false);
                    if (err?.duplicate && !force) {
                        const regNo = fields.registry_number || fields.registry_no || 'N/A';
                        setConfirmModal({
                            isOpen: true,
                            title: 'Duplicate Registry Number Detected',
                            message: err.message || `A record with Registry No. "${regNo}" already exists in the Master Registry. Do you want to override and save?`,
                            type: 'warning',
                            confirmText: 'Override & Save',
                            cancelText: 'Cancel & Edit',
                            onConfirm: () => performActualSave(true),
                            onCancel: () => {
                                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                                reject(new Error('duplicate_cancelled'));
                            }
                        });
                        return;
                    }
                    reject(err);
                }
            };

            if (isDuplicate) {
                const regNo = fields.registry_number || fields.registry_no || dupCandidate?.certNumber || 'N/A';
                const conflictMsg = dupCandidate
                    ? `Registry No. "${regNo}" is already registered in the ${(detectedType || '').toUpperCase()} records for ${dupCandidate.name || 'another record'}${dupCandidate.issuanceDate ? ` issued on ${dupCandidate.issuanceDate}` : ''}. Are you sure you want to proceed and save this record anyway?`
                    : `A record with Registry No. "${regNo}" already exists in the Master Registry. Are you sure you want to proceed and save this duplicate record?`;

                setConfirmModal({
                    isOpen: true,
                    title: 'Duplicate Registry Number Detected',
                    message: conflictMsg,
                    type: 'warning',
                    confirmText: 'Override & Save',
                    cancelText: 'Cancel & Edit',
                    onConfirm: () => performActualSave(true),
                    onCancel: () => {
                        setConfirmModal(prev => ({ ...prev, isOpen: false }));
                        reject(new Error('duplicate_cancelled'));
                    }
                });
            } else {
                performActualSave(false);
            }
        });
    };

    /** Builds the display name appropriate to a certificate type. */
    const buildPersonName = (fields, type) => {
        if (!fields || typeof fields !== 'object') return '';

        const cleanPart = (val) => {
            if (!val || typeof val !== 'string') return '';
            const t = val.trim();
            if (t.includes('{') || t.includes('}') || t.includes('":') || t.includes('is_valid_document')) {
                return '';
            }
            return t.toUpperCase();
        };

        const docType = (type || '').toLowerCase();
        if (docType === 'marriage' || docType === 'marriage_license') {
            const hLast = cleanPart(fields.husband_last_name);
            const hFirst = cleanPart(fields.husband_first_name);
            const hMiddle = cleanPart(fields.husband_middle_name);
            const hSuffix = cleanPart(fields.husband_suffix);
            const hName = [hLast ? `${hLast},` : '', hFirst, hMiddle, hSuffix].filter(Boolean).join(' ');

            const wLast = cleanPart(fields.wife_last_name);
            const wFirst = cleanPart(fields.wife_first_name);
            const wMiddle = cleanPart(fields.wife_middle_name);
            const wSuffix = cleanPart(fields.wife_suffix);
            const wName = [wLast ? `${wLast},` : '', wFirst, wMiddle, wSuffix].filter(Boolean).join(' ');

            const joined = [hName, wName].filter(Boolean).join(' & ');
            const fallback = cleanPart(fields.personName);
            return (joined || fallback || '').toUpperCase();
        }

        const last = cleanPart(fields.last_name || fields.child_last_name || fields.deceased_last_name);
        const first = cleanPart(fields.first_name || fields.child_first_name || fields.deceased_first_name);
        const middle = cleanPart(fields.middle_name || fields.child_middle_name || fields.deceased_middle_name);
        const suffix = cleanPart(fields.suffix);

        const nameParts = [last ? `${last},` : '', first, middle, suffix].filter(Boolean).join(' ');
        const fallback = cleanPart(fields.personName || fields.full_name);
        return (nameParts || fallback || '').toUpperCase();
    };

    /** Returns the list of required field keys for a given certificate type. */
    const getRequiredFieldKeys = (type) => {
        const config = { birth: BirthConfig, death: DeathConfig, marriage: MarriageConfig }[type] || BirthConfig;
        const keys = [];
        config.forEach(section => {
            section.fields.forEach(f => {
                if (f.required) keys.push(f.key);
            });
        });
        return keys;
    };

    /**
     * Returns an object of missing required fields for a document.
     * Applies the same auto-composition logic as OcrFormPanel before checking.
     * @returns {Object|null} null if all required fields are present, otherwise an object mapping field key -> label
     */
    const getMissingRequiredFields = (file) => {
        const fields = { ...(file.extracted_fields || {}) };
        let detectedType = (file.detected_type || file.type || 'birth').toLowerCase();
        if (detectedType === 'marriage_license') {
            detectedType = 'marriage';
        }

        // Apply same auto-composition as OcrFormPanel before validation
        const monthMap = { 'January': '01', 'February': '02', 'March': '03', 'April': '04', 'May': '05', 'June': '06', 'July': '07', 'August': '08', 'September': '09', 'October': '10', 'November': '11', 'December': '12' };
        const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

        // Auto-compose date_of_birth from dob_day, dob_month, dob_year (birth certificates)
        if (!fields.date_of_birth && (fields.dob_year || fields.dob_month || fields.dob_day)) {
            const yr = fields.dob_year;
            const mo = fields.dob_month;
            const dy = fields.dob_day;
            if (yr && mo && dy && monthMap[mo]) {
                fields.date_of_birth = `${yr}-${monthMap[mo]}-${String(dy).padStart(2, '0')}`;
            }
        }

        // Auto-compose marriage_parents_date from components (birth certificates)
        if (!fields.marriage_parents_date && (fields.marriage_parents_year || fields.marriage_parents_month || fields.marriage_parents_day)) {
            const yr = fields.marriage_parents_year;
            const mo = fields.marriage_parents_month;
            const dy = fields.marriage_parents_day;
            if (yr && mo && dy && monthMap[mo]) {
                fields.marriage_parents_date = `${yr}-${monthMap[mo]}-${String(dy).padStart(2, '0')}`;
            }
        }

        // Auto-detect barangay from address fields if missing (same as OcrFormPanel)
        if (!fields.barangay || fields.barangay === 'n/a' || fields.barangay === '' || fields.barangay === 'Select...') {
            const allText = Object.values(fields).filter(v => typeof v === 'string').join(' ');
            const detectedBrgy = findClosestBarangay(allText);
            if (detectedBrgy) {
                fields.barangay = detectedBrgy;
            }
        }

        const requiredKeys = getRequiredFieldKeys(detectedType);
        const missing = {};
        requiredKeys.forEach(key => {
            const val = fields[key];
            const strVal = val === undefined || val === null ? '' : String(val).trim();
            if (strVal === '' || strVal === 'Select...' || strVal.toLowerCase() === 'n/a') {
                missing[key] = key;
            }
        });
        // Barangay is always required for analytics
        const brgyVal = fields.barangay ? String(fields.barangay).trim() : '';
        if (!brgyVal || brgyVal === 'Select...' || brgyVal.toLowerCase() === 'n/a') {
            missing.barangay = 'barangay';
        }
        return Object.keys(missing).length > 0 ? missing : null;
    };

    /**
     * Detects whether the OCR-detected certificate type conflicts with the
     * upload category (e.g. a Death certificate uploaded under "birth").
     * @returns {boolean} true if there is a type mismatch that needs staff attention
     */
    const hasTypeMismatch = (file) => {
        const detected = String(file.detected_type || '').toLowerCase();
        const uploadType = String(file.type || '').toLowerCase();
        const validTypes = ['birth', 'death', 'marriage'];

        // While queued/processing, detected_type is empty/null in the DB and the
        // frontend falls it back to 'birth' for display. There is no real
        // detection yet, so do NOT flag a mismatch before OCR has actually run.
        if (!detected || detected === 'unknown') return false;

        if (!validTypes.includes(detected) || !validTypes.includes(uploadType)) return false;
        return detected !== uploadType;
    };

    const executeSave = async ({ fields, ocr_text, parentalConsent, detectedType, minimizeRequested = false, manualFile = null, isDummy = false, force = false }) => {
        if (!activeOcr) return;
        const file = activeOcr.file;
        const fileId = file.id;
        const computedName = buildPersonName(fields, detectedType);
        const personName = computedName || file.personName || file.name || 'Document Data';
        const barangay = fields.barangay || file.barangay || '';

        // Immediate local status update in the main table
        if (fileId !== 'manual') {
            setFiles(prev => prev.map(f => f.id === fileId ? { ...f, status: 'uploading' } : f));
        }

        return runBackgroundTask(`Saving: ${personName}`, async () => {
            try {
                let res;
                if (fileId === 'manual') {
                    if (manualFile && !isDummy) {
                        const formData = new FormData();
                        formData.append('file', manualFile);
                        formData.append('type', detectedType || 'birth');
                        formData.append('personName', personName);
                        formData.append('barangay', barangay);
                        formData.append('status', 'Processed');
                        formData.append('ocr_text', ocr_text || '');
                        formData.append('parental_consent', parentalConsent ? '1' : '0');
                        formData.append('is_dummy', '0');
                        if (force) {
                            formData.append('force', '1');
                        }
                        formData.append('extracted_fields', JSON.stringify(fields));

                        res = await fetch('/api/documents/manual', {
                            method: 'POST',
                            headers: { Accept: 'application/json' },
                            credentials: 'include',
                            body: formData,
                        });
                    } else {
                        res = await fetch('/api/documents/manual', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                            credentials: 'include',
                            body: JSON.stringify({
                                type: detectedType,
                                extracted_fields: fields,
                                ocr_text: ocr_text,
                                personName,
                                barangay,
                                status: 'Processed',
                                parental_consent: parentalConsent,
                                is_dummy: isDummy,
                                force: force
                            }),
                        });
                    }
                } else {
                    res = await fetch(`/api/documents/${fileId}`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({
                            type: detectedType,
                            extracted_fields: fields,
                            ocr_text: ocr_text,
                            personName,
                            barangay,
                            status: 'Processed',
                            parental_consent: parentalConsent,
                            detectedType,
                            force: force
                        }),
                    });
                }

                const data = await res.json();
                if ((res.status === 422 || !res.ok) && data.duplicate) {
                    const dupErr = new Error(data.error || 'Duplicate record detected');
                    dupErr.duplicate = true;
                    throw dupErr;
                }

                if (data.success) {
                    if (minimizeRequested) {
                        setActiveOcr(null);
                    } else {
                        setTimeout(() => setActiveOcr(null), 400);
                    }

                    // Clear the sessionStorage cache for this file
                    try {
                        sessionStorage.removeItem(`civicore_ocr_draft_${fileId}`);
                        sessionStorage.removeItem(`civicore_ocr_draft_type_${fileId}`);
                        sessionStorage.removeItem(`civicore_ocr_draft_text_${fileId}`);
                    } catch (cacheErr) {
                        console.error('Failed to clear draft cache:', cacheErr);
                    }

                    // Link active ticket if applicable
                    try {
                        const prefillStr = sessionStorage.getItem('civicore_ticket_prefill');
                        if (prefillStr) {
                            const prefill = JSON.parse(prefillStr);
                            const finalDocId = fileId === 'manual' ? data.id : fileId;
                            await fetch(`/api/tickets/${prefill.ticket_id}/link-document`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                                credentials: 'include',
                                body: JSON.stringify({ document_id: finalDocId })
                            });
                            sessionStorage.removeItem('civicore_ticket_prefill');
                            checkPrefill();
                        }
                    } catch (linkErr) {
                        console.error('Failed to link ticket to document:', linkErr);
                    }

                    emitEvent(Events.DOCUMENT_UPDATED, { id: fileId });
                    return { success: true, message: `Data for ${personName} has been secured.` };
                }
                const saveErr = new Error(data.message || data.error || 'Save failed');
                if (data.errors) saveErr.errors = data.errors;
                throw saveErr;
            } catch (err) {
                refreshDocuments(true);
                throw err;
            }
        });
    };

    const removeFile = async (fileId) => {
        const file = files.find(f => f.id === fileId);
        if (!file) return;

        setConfirmModal({
            isOpen: true,
            title: 'Delete Document',
            message: `Archive \"${file.name}\"? This action can be undone from the Activity Center.`,
            type: 'danger',
            onConfirm: () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                // Optimistic UI update: Track this ID to hide it immediately and keep it hidden
                setArchivedIds(prev => [...prev, fileId]);

                runBackgroundTask(`${file.name}`, async () => {
                    const res = await fetch(`/api/documents/${fileId}`, { method: 'DELETE', credentials: 'include' });
                    if (res.ok) {
                        emitEvent(Events.DOCUMENT_DELETED, { id: fileId });
                        return { success: true, type: 'delete', message: 'Document deleted successfully' };
                    }
                    // Revert on failure
                    emitEvent(Events.DOCUMENT_DELETED, { id: fileId });
                    throw new Error('Deletion failed');
                }, {
                    type: 'delete',
                    undoFn: () => fetch(`/api/documents/${fileId}/undo`, { method: 'POST', credentials: 'include' })
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    const undoDelete = async (fileId) => {
        await fetch(`/api/documents/${fileId}/undo`, { method: 'POST', credentials: 'include' });
        refreshDocuments(true);
        refreshStats(true);
    };

    const bulkDeleteSelected = async () => {
        if (!selectedIds.length) return;

        setConfirmModal({
            isOpen: true,
            title: 'Delete Selected Documents',
            message: `Are you sure you want to delete all ${selectedIds.length} selected documents?`,
            type: 'danger',
            onConfirm: () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Deleting ${selectedIds.length} files`, async () => {
                    const res = await axios.post('/api/documents/bulk-delete', { ids: selectedIds });
                    if (res.data.success) {
                        setSelectedIds([]);
                        emitEvent(Events.DOCUMENT_BULK_DELETE, { count: res.data.deleted });
                        return { success: true, message: `Successfully deleted ${res.data.deleted} files.` };
                    }
                    throw new Error('Bulk deletion failed');
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };

    const handleRequestToPrint = async (file) => {
        setConfirmModal({
            isOpen: true,
            title: 'Request to Print',
            message: `Generate a printing ticket for "${file.personName || file.name}"? This will send it directly to the Waiting queue.`,
            type: 'info',
            onConfirm: async () => {
                setConfirmModal(prev => ({ ...prev, isOpen: false }));
                runBackgroundTask(`Print Request: ${file.personName || file.name}`, async () => {
                    try {
                        const purpose = file.type || file.detected_type || 'birth';
                        const ticketRes = await fetch('/api/v1/tickets', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                            body: JSON.stringify({
                                client_name: file.personName || file.name || 'Walk-in Client',
                                purpose: purpose,
                                source: 'walk-in'
                            })
                        });
                        const ticketData = await ticketRes.json();
                        if (!ticketRes.ok || !ticketData.success) throw new Error(ticketData.message || 'Failed to create ticket');

                        const attachRes = await fetch(`/api/v1/tickets/${ticketData.ticket.id}/attach`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                            body: JSON.stringify({ document_id: file.id })
                        });
                        const attachData = await attachRes.json();
                        if (!attachRes.ok || !attachData.success) throw new Error(attachData.message || 'Failed to attach document');

                        return { success: true, message: `Ticket ${ticketData.ticket.ticket_number} created in Waiting queue.` };
                    } catch (err) {
                        throw err;
                    }
                });
            },
            onCancel: () => setConfirmModal(prev => ({ ...prev, isOpen: false }))
        });
    };



    const docTypes = [
        { type: 'birth', icon: <UserIcon className="w-5 h-5 text-[#d4a574]" />, name: 'Birth Certificate' },
        { type: 'death', icon: <DocumentTextIcon className="w-5 h-5 text-rose-500" />, name: 'Death Certificate' },
        { type: 'marriage', icon: <UsersIcon className="w-5 h-5 text-indigo-500" />, name: 'Marriage Certificate' },
    ];

    /** Opens the OCR review panel for a file flagged as a duplicate and
     *  requests that the side-by-side comparison view be shown immediately. */
    const handleOpenDuplicateCompare = (file) => {
        setActiveOcr({
            file,
            ocrResult: {
                extracted_fields: file.extracted_fields,
                detected_type: file.detected_type,
                text: file.ocr_text
            },
            forceCompare: true
        });
    };

    const statusBadge = (file) => {
        const status = file.status;
        const map = {
            processed: 'bg-emerald-50 text-emerald-700 border-emerald-100 shadow-[0_0_12px_-4px_rgba(16,185,129,0.3)]',
            extracted: 'bg-blue-50 text-blue-700 border-blue-100 shadow-[0_0_12px_-4px_rgba(59,130,246,0.3)]',
            processing: 'text-indigo-700',
            uploading: 'text-slate-600',
            failed: 'bg-rose-50 text-rose-700 border-rose-100',
            stopped: 'bg-slate-100 text-slate-500 border-slate-300',
            pending: 'text-amber-700',
            queued: 'text-amber-700',
        };

        const s = status?.toLowerCase();

        // ── Queued state: dispatched to queue but not yet picked up by worker ──
        if (s === 'queued') {
            const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
            return (
                <span
                    className="relative inline-flex items-center overflow-hidden rounded-full border text-[10px] font-extrabold uppercase tracking-tight"
                    style={{
                        minWidth: '96px',
                        height: '24px',
                        backgroundColor: isDark ? '#431407' : '#fff7ed',
                        borderColor: isDark ? '#7c2d12' : '#fed7aa',
                        justifyContent: 'center',
                    }}
                >
                    <span
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                            background: 'linear-gradient(90deg, #f97316, #fb923c, #fdba74)',
                            animation: 'ocr-pending-fill 2s linear infinite',
                        }}
                    />
                    <span className="relative z-10 font-black" style={{ color: isDark ? '#fdba74' : '#9a3412' }}>In Queue</span>
                </span>
            );
        }

        if (s === 'checking') {
            return (
                <span
                    className="relative inline-flex items-center overflow-hidden rounded-full border text-[10px] font-extrabold uppercase tracking-tight bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800/50 text-indigo-700 dark:text-indigo-300 shadow-sm"
                    style={{
                        minWidth: '96px',
                        height: '24px',
                        justifyContent: 'center',
                    }}
                >
                    <ArrowPathIcon className="w-3 h-3 mr-1 animate-spin text-indigo-500" />
                    Checking…
                </span>
            );
        }

        // ── Active states: real progress bar pill ───────────────────────────
        if (s === 'processing' || s === 'uploading' || s === 'pending') {
            const isPending = s === 'pending';
            const isProcessing = s === 'processing';

            const label = isPending ? 'In Queue'
                : isProcessing ? (file.batch_total > 1 ? `OCR Working ${file.batch_processed ?? 1}/${file.batch_total}` : 'OCR Working…')
                    : 'Uploading…';

            const isDark = typeof document !== 'undefined' && document.documentElement.classList.contains('dark');

            // Solid fill colors
            const fillGradient = isPending
                ? 'linear-gradient(90deg, #f97316, #fb923c, #fdba74)'  // orange
                : isProcessing
                    ? 'linear-gradient(90deg, #6366f1, #818cf8, #a5b4fc)' // indigo
                    : 'linear-gradient(90deg, #94a3b8, #cbd5e1)';

            const trackBg = isPending
                ? (isDark ? '#431407' : '#fff7ed')
                : isProcessing
                    ? (isDark ? '#1e1b4b' : '#eef2ff')
                    : (isDark ? '#0f172a' : '#f8fafc');

            const borderColor = isPending
                ? (isDark ? '#7c2d12' : '#fed7aa')
                : isProcessing
                    ? (isDark ? '#3730a3' : '#c7d2fe')
                    : (isDark ? '#334155' : '#e2e8f0');

            const textColor = isPending
                ? (isDark ? '#fdba74' : '#9a3412')
                : isProcessing
                    ? (isDark ? '#c7d2fe' : '#3730a3')
                    : (isDark ? '#cbd5e1' : '#475569');

            const animName = isPending ? 'ocr-pending-fill' : 'ocr-active-fill';

            return (
                <span
                    className="relative inline-flex items-center overflow-hidden rounded-full border text-[10px] font-extrabold uppercase tracking-tight"
                    style={{
                        minWidth: '96px',
                        height: '24px',
                        backgroundColor: trackBg,
                        borderColor: borderColor,
                        justifyContent: 'center',
                    }}
                >
                    {/* Solid fill bar that sweeps left → right smoothly */}
                    <span
                        className="absolute inset-y-0 left-0 rounded-full"
                        style={{
                            background: fillGradient,
                            animation: `${animName} 1.6s linear infinite`,
                        }}
                    />
                    {/* Label on top */}
                    <span className="relative z-10 font-black" style={{ color: textColor }}>{label}</span>
                </span>
            );
        }

        // ── Terminal states: original plain pill ─────────────────────────────
        if (file.has_duplicate && s === 'extracted') {
            return (
                <motion.button
                    initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                    onClick={() => handleOpenDuplicateCompare(file)}
                    className="inline-flex items-center gap-1.5 text-[10px] font-extrabold px-3 py-1 rounded-full border uppercase tracking-tight bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/50 shadow-[0_0_12px_-4px_rgba(245,158,11,0.3)] hover:bg-amber-100 dark:hover:bg-amber-900/60 hover:border-amber-400 dark:hover:border-amber-600 transition-all active:scale-95 cursor-pointer"
                    title="Click to open side-by-side duplicate comparison"
                >
                    <ExclamationTriangleIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    Duplicate
                </motion.button>
            );
        }

        let labelStr = status;
        if (s === 'processed') labelStr = 'Saved';
        else if (s === 'extracted') labelStr = 'Done';
        else if (s === 'failed') labelStr = 'Failed';
        else if (s === 'stopped') labelStr = 'Stopped';

        const terminalCls = {
            processed: 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-100 dark:border-emerald-800/50 shadow-[0_0_12px_-4px_rgba(16,185,129,0.3)]',
            extracted: 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-100 dark:border-blue-800/50 shadow-[0_0_12px_-4px_rgba(59,130,246,0.3)]',
            failed: 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-100 dark:border-rose-800/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 cursor-pointer shadow-sm',
            stopped: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-300 dark:border-slate-700',
        }[s] || 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700';

        if (s === 'failed') {
            const handleShowFailureReason = (e) => {
                e.stopPropagation();
                let metaObj = {};
                try {
                    metaObj = typeof file.metadata === 'string' ? JSON.parse(file.metadata) : (file.metadata || {});
                } catch (err) {
                    metaObj = {};
                }
                const rawReason = metaObj.failure_reason || metaObj.error || '';
                // If rawReason is a JSON blob (e.g. from OCR server), parse it and extract just the detail
                let parsedReason = rawReason;
                try {
                    const parsed = JSON.parse(rawReason);
                    if (parsed && typeof parsed === 'object') {
                        parsedReason = parsed.detail || parsed.error || parsed.message || rawReason;
                    }
                } catch (e) {
                    // Not JSON, use as-is
                }
                // Map technical errors to plain-language messages for non-technical users
                const reason = (() => {
                    const r = parsedReason.toLowerCase();
                    if (!parsedReason) return 'The document could not be processed. This may be due to poor scan quality or an unsupported file format. Please try re-uploading a clearer copy.';
                    if (r.includes('timeout') || r.includes('timed out')) return 'Processing took too long and was stopped. This usually happens with very large or complex files. Try uploading a smaller or clearer version.';
                    if (r.includes('password') || r.includes('encrypted')) return 'The file appears to be password-protected or encrypted. Please remove the password and re-upload.';
                    if (r.includes('corrupt') || r.includes('invalid pdf') || r.includes('not a pdf')) return 'The file could not be opened — it may be corrupted or in an unsupported format. Try saving it again and re-uploading.';
                    if (r.includes('no text') || r.includes('empty') || r.includes('blank')) return 'No readable text was found in the document. Make sure the scan is clear and the document is not blank.';
                    if (r.includes('too large') || r.includes('size') || r.includes('limit')) return 'The file is too large to process. Please compress or reduce the file size and try again.';
                    if (r.includes('duplicate') || r.includes('already exists')) return 'A similar document is already in the registry. Duplicate uploads are not allowed.';
                    if (r.includes('network') || r.includes('connection') || r.includes('socket')) return 'A connection error occurred while processing the document. Please check your internet and try again.';
                    if (r.includes('invalid document') || r.includes('document mismatch')) return 'The document type does not match the upload category. Please check the certificate type and try again.';
                    return parsedReason;
                })();
                showAlert({
                    title: 'Processing Failure Reason',
                    message: `${reason}\n\nTip: You can click the Play / Retry button on the right to re-queue this document for OCR extraction.`,
                    type: 'error',
                    autoDismiss: false
                });
            };

            return (
                <Tooltip content="Click to view failure reason" position="top">
                    <motion.button
                        type="button"
                        onClick={handleShowFailureReason}
                        initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                        className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold px-3 py-1 rounded-full border uppercase tracking-tight transition-all active:scale-95 ${terminalCls}`}
                        aria-label="View OCR Failure Reason"
                    >
                        <ExclamationTriangleIcon className="w-3 h-3 text-rose-600 dark:text-rose-400 shrink-0" />
                        {labelStr}
                    </motion.button>
                </Tooltip>
            );
        }

        return (
            <motion.span
                initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                className={`inline-flex items-center gap-1.5 text-[10px] font-extrabold px-3 py-1 rounded-full border uppercase tracking-tight ${terminalCls}`}
            >
                {labelStr}
            </motion.span>
        );
    };

    // ── Data Splitting & Filtering ──────────────────────────────────────────
    const queueFiles = files.filter(f =>
        f.status?.toLowerCase() !== 'processed' &&
        f.status?.toLowerCase() !== 'issued'
    );

    // Map history logs for the UI (using log fields but keeping logic compatible)
    const historyFiles = historyLogs.map(log => ({
        ...log,
        id: log.id,
        name: log.filename,
        personName: log.person_name,
        type: log.type,
        barangay: log.barangay,
        encoded_by: log.encoded_by,
        created_at: log.created_at,
        status: log.action.toLowerCase(),
        isLog: true // flag to indicate this is a log record
    }));



    const filteredQueue = useMemo(() => {
        const cleanTerm = (queueSearch || '').trim().toLowerCase();
        if (!cleanTerm) return queueFiles;
        return queueFiles.filter(f =>
            (f._search ? f._search.includes(cleanTerm) : (f.name || '').toLowerCase().includes(cleanTerm))
        );
    }, [queueFiles, queueSearch]);

    const filteredHistory = useMemo(() => {
        const cleanTerm = (historySearch || '').trim().toLowerCase();
        const { type, staff, barangay, dateRange } = historyFilters;

        return historyFiles.filter(f => {
            if (type !== 'all' && (f.detected_type || f.type) !== type) return false;
            if (staff !== 'all' && f.encoded_by !== staff) return false;
            if (barangay !== 'all' && f.barangay !== barangay) return false;

            if (cleanTerm) {
                const searchIndex = f._search || `${f.name || ''} ${f.personName || ''} ${f.barangay || ''}`.toLowerCase();
                if (!searchIndex.includes(cleanTerm)) return false;
            }

            if (dateRange !== 'all') {
                const docDate = new Date(f.created_at);
                const now = new Date();
                const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

                if (dateRange === 'today') {
                    if (docDate < today) return false;
                } else if (dateRange === 'yesterday') {
                    const yesterday = new Date(today);
                    yesterday.setDate(yesterday.getDate() - 1);
                    if (docDate < yesterday || docDate >= today) return false;
                } else if (dateRange === 'week') {
                    const lastWeek = new Date(today);
                    lastWeek.setDate(lastWeek.getDate() - 7);
                    if (docDate < lastWeek) return false;
                } else if (dateRange === 'month') {
                    const lastMonth = new Date(today);
                    lastMonth.setMonth(lastMonth.getMonth() - 1);
                    if (docDate < lastMonth) return false;
                }
            }

            return true;
        });
    }, [historyFiles, historySearch, historyFilters]);

    // Pagination States
    const [queuePage, setQueuePage] = useState(1);
    const [queuePageSize, setQueuePageSize] = useState(10);
    const [historyPage, setHistoryPage] = useState(1);
    const [historyPageSize, setHistoryPageSize] = useState(10);

    // Reset pagination when search or filters change
    useEffect(() => {
        setQueuePage(1);
    }, [queueSearch]);

    useEffect(() => {
        setHistoryPage(1);
    }, [historySearch, historyFilters]);

    const totalQueuePages = Math.max(1, Math.ceil(filteredQueue.length / queuePageSize));
    const safeQueuePage = Math.min(queuePage, totalQueuePages);
    const paginatedQueue = filteredQueue.slice(
        (safeQueuePage - 1) * queuePageSize,
        safeQueuePage * queuePageSize
    );

    const totalHistoryPages = Math.max(1, Math.ceil(filteredHistory.length / historyPageSize));
    const safeHistoryPage = Math.min(historyPage, totalHistoryPages);
    const paginatedHistory = filteredHistory.slice(
        (safeHistoryPage - 1) * historyPageSize,
        safeHistoryPage * historyPageSize
    );

    // Extract unique staff and barangays for filters
    const staffList = [...new Set(historyFiles.map(f => f.encoded_by).filter(Boolean))];
    const barangayList = [...new Set(historyFiles.map(f => f.barangay).filter(Boolean))];

    return (
        <div className="p-1 sm:p-4">
            {/* View Modal */}
            <AnimatePresence>
                {previewFile && (
                    <DocumentPreviewModal
                        file={previewFile}
                        onClose={() => setPreviewFile(null)}
                    />
                )}
            </AnimatePresence>

            <ActionConfirmModal
                isOpen={confirmModal.isOpen}
                title={confirmModal.title}
                message={confirmModal.message}
                type={confirmModal.type}
                confirmText={confirmModal.confirmText}
                cancelText={confirmModal.cancelText}
                onConfirm={confirmModal.onConfirm}
                onCancel={confirmModal.onCancel}
            />

            {/* OCR Form Panel — lazy-loaded so the document grid stays interactive while it loads */}
            <AnimatePresence>
                {activeOcr && (
                    <Suspense fallback={<OcrFormPanelFallback />}>
                        <OcrFormPanel
                            file={activeOcr.file}
                            docType={activeOcr.file?.type || selectedDocType}
                            ocrResult={activeOcr.ocrResult}
                            onSave={saveRecord}
                            onMinimize={() => setActiveOcr(null)}
                            isSaving={isOcrSaving}
                            onClose={async () => {
                                if (activeOcr.file && activeOcr.file.file_path === null && activeOcr.file.name === 'Manual Entry' && activeOcr.file.id !== 'manual') {
                                    try {
                                        await fetch(`/api/documents/${activeOcr.file.id}`, { method: 'DELETE', credentials: 'include' });
                                        refreshDocuments(true);
                                    } catch (e) {
                                        console.error("Failed to delete manual draft", e);
                                    }
                                }
                                setActiveOcr(null);
                            }}
                            onDuplicateStatusChange={handleDuplicateStatusChange}
                            forceCompare={activeOcr.forceCompare}
                        />
                    </Suspense>
                )}
            </AnimatePresence>

            <motion.div
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                className="space-y-8 max-w-[1400px] mx-auto pb-12"
            >
                {activePrefill && (
                    <div className="bg-indigo-600 text-white px-6 py-4 rounded-2xl shadow-lg shadow-indigo-900/10 flex items-center justify-between animate-in slide-in-from-top duration-300">
                        <div className="flex items-center gap-3">
                            <span className="text-xl font-bold">Ticket</span>
                            <div>
                                <p className="text-sm font-black">Active Request: Serving {activePrefill.ticket_number}</p>
                                <p className="text-xs text-indigo-200">
                                    Client: {activePrefill.client_name} • Requesting {activePrefill.purpose.toUpperCase()} certificate. Upload a scanned record to auto-merge with their details.
                                </p>
                            </div>
                        </div>
                        <button
                            onClick={() => {
                                sessionStorage.removeItem('civicore_ticket_prefill');
                                checkPrefill();
                            }}
                            className="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 rounded-xl text-xs font-bold transition-all cursor-pointer"
                        >
                            Dismiss
                        </button>
                    </div>
                )}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* ── Left: Upload Panel ──────────────────────────────── */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
                        className="bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl p-6 shadow-sm border border-slate-200/80 dark:border-slate-800 text-slate-800 dark:text-slate-100"
                    >
                        <h2 className="text-xl font-bold text-slate-800 dark:text-white mb-1">Upload Document</h2>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">Select type, then drag & drop or click to upload</p>

                        <div className="space-y-2.5 mb-5">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Document Category</label>
                            {docTypes.map(doc => {
                                const tStyles = {
                                    birth: {
                                        selected: 'border-[#d4a574] bg-[#d4a574]/10 text-[#d4a574]',
                                        ring: 'ring-[#d4a574]/30',
                                        text: 'text-[#d4a574]'
                                    },
                                    death: {
                                        selected: 'border-rose-500 bg-rose-500/10 text-rose-600 dark:text-rose-400',
                                        ring: 'ring-rose-500/30',
                                        text: 'text-rose-600 dark:text-rose-400'
                                    },
                                    marriage: {
                                        selected: 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400',
                                        ring: 'ring-indigo-500/30',
                                        text: 'text-indigo-600 dark:text-indigo-400'
                                    }
                                }[doc.type] || {
                                    selected: 'border-slate-500 bg-slate-500/10 text-slate-500',
                                    ring: 'ring-slate-500/30',
                                    text: 'text-slate-500'
                                };

                                const isSelected = selectedDocType === doc.type;

                                return (
                                    <div key={doc.type} onClick={() => setSelectedDocType(doc.type)}
                                        className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all border-2 ${isSelected
                                            ? `${tStyles.selected} shadow-sm`
                                            : 'border-transparent bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                                            }`}>
                                        <div className={`w-9 h-9 flex items-center justify-center rounded-lg bg-white dark:bg-slate-900 shadow-sm ${isSelected ? `ring-1 ${tStyles.ring}` : ''}`}>
                                            {doc.icon}
                                        </div>
                                        <div>
                                            <div className={`font-semibold text-sm ${isSelected ? tStyles.text : 'text-slate-700 dark:text-slate-200'}`}>{doc.name}</div>
                                            <div className="text-xs text-slate-400 dark:text-slate-500">{doc.desc}</div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="space-y-3">
                            <div {...getRootProps()}
                                className={`flex flex-col items-center justify-center p-8 border-2 border-dashed rounded-2xl cursor-pointer text-center transition-all ${isDragActive || dragging
                                    ? 'border-[#d4a574] bg-[#d4a574]/5'
                                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                                    }`}>
                                <input {...getInputProps()} />
                                <CloudArrowUpIcon className={`w-10 h-10 mb-2 ${isDragActive ? 'text-[#d4a574]' : 'text-slate-300 dark:text-slate-600'}`} />
                                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300 mb-0.5">Drop file here or click</p>
                                <p className="text-xs text-slate-400 dark:text-slate-500">PDF, JPG, PNG, TIFF, DOCX — max 10 MB</p>
                                <p className="text-xs text-slate-400 dark:text-slate-500">Please ensure you choose the right type of document to upload as to ensure it is correct, though the system has a detecting of mismatch that is not 100% accurate</p>
                            </div>

                            <div className="relative mt-5">
                                <button
                                    onClick={() => setIsCameraOpen(true)}
                                    className="w-full flex items-center justify-center gap-2 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shadow-sm active:scale-95 transition-all"
                                >
                                    <CameraIcon className="w-5 h-5 text-indigo-500" />
                                    Use Device Camera
                                </button>

                                <CameraModal
                                    isOpen={isCameraOpen}
                                    onClose={() => setIsCameraOpen(false)}
                                    onCapture={(capturePayload) => onDrop([capturePayload])}
                                />
                            </div>

                            <div className="relative mt-3">
                                <button
                                    onClick={handleManualRegistration}
                                    className="w-full flex items-center justify-center gap-2 py-3 bg-[#0f172a] dark:bg-slate-800 text-[#d4a574] border border-[#d4a574]/30 rounded-xl font-bold text-sm hover:bg-slate-800 dark:hover:bg-slate-700 transition-colors shadow-sm active:scale-95 transition-all"
                                >
                                    Manual Registration
                                </button>
                            </div>
                        </div>


                    </motion.div>

                    {/* ── Right Panel: Tabs & Tables ─────────────────────── */}
                    <motion.div
                        initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.1 } }}
                        className="lg:col-span-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-xl rounded-2xl shadow-sm border border-slate-200/80 dark:border-slate-800 flex flex-col overflow-hidden text-slate-800 dark:text-slate-100"
                    >
                        {/* Tab Switcher */}
                        <div className="flex items-center bg-slate-100/70 dark:bg-slate-950/60 p-1.5 gap-1 border-b border-slate-100 dark:border-slate-800">
                            {[
                                { id: 'queue', label: 'Document Queue', count: queueFiles.length, icon: BoltIcon, show: true },
                                { id: 'history', label: 'Submission History', count: historyFiles.length, icon: CheckCircleIcon, show: true }
                            ].filter(t => t.show).map(tab => (
                                <button
                                    key={tab.id}
                                    onClick={() => setActiveTab(tab.id)}
                                    className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all ${activeTab === tab.id
                                        ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 shadow-sm border border-slate-200 dark:border-slate-700'
                                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/40 dark:hover:bg-slate-800/50'
                                        }`}
                                >
                                    <tab.icon className={`w-4 h-4 ${activeTab === tab.id ? 'text-indigo-500' : 'text-slate-400'}`} />
                                    {tab.label}
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] ${activeTab === tab.id ? 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400' : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                                        {tab.count}
                                    </span>
                                </button>
                            ))}


                        </div>

                        {activeTab === 'queue' ? (
                            <>
                                {/* Queue Header */}
                                <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col gap-3 bg-slate-50/50 dark:bg-slate-950/40">
                                    <div>
                                        <h3 className="text-lg font-bold text-slate-800 dark:text-white">Active Queue</h3>
                                        <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5">Documents waiting for extraction or approval</p>
                                    </div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <div className="relative">
                                            <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400" />
                                            <input value={queueSearch} onChange={e => setQueueSearch(e.target.value)}
                                                placeholder="Search Queue…"
                                                className="pl-8 pr-3 py-2 text-xs border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-[#d4a574]/30 w-36"
                                            />
                                        </div>
                                        {queueFiles.filter(f => f.status?.toLowerCase() === 'extracted').length > 0 && (
                                            <button onClick={bulkApprove}
                                                className="text-xs font-bold text-emerald-600 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-600 dark:hover:bg-emerald-800 hover:text-white px-3 py-2 rounded-lg border border-emerald-100 dark:border-emerald-900/50 transition-all flex items-center gap-1.5 shadow-sm">
                                                <CheckCircleIcon className="w-3.5 h-3.5" />
                                                Approve All
                                            </button>
                                        )}
                                        {queueFiles.some(f => ['pending', 'failed', 'uploaded', 'processing', 'queued', 'checking', 'stopped'].includes(f.status?.toLowerCase())) && (
                                            <button onClick={bulkProcess}
                                                className="text-xs font-bold text-[#d4a574] dark:text-[#d4a574] bg-[#d4a574]/10 dark:bg-[#d4a574]/15 hover:bg-[#d4a574] hover:text-[#0f172a] px-3 py-2 rounded-lg border border-[#d4a574]/20 dark:border-[#d4a574]/30 transition-all flex items-center gap-1.5 disabled:opacity-50">
                                                <CloudArrowUpIcon className="w-3.5 h-3.5" />
                                                Process All
                                            </button>
                                        )}
                                        {queueFiles.some(f => ['pending', 'processing', 'queued'].includes(f.status?.toLowerCase())) && (
                                            <button onClick={bulkPause}
                                                className="text-xs font-bold text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-600 dark:hover:bg-amber-800 hover:text-white px-3 py-2 rounded-lg border border-amber-100 dark:border-amber-900/50 transition-all flex items-center gap-1.5 disabled:opacity-50">
                                                <PauseIcon className="w-3.5 h-3.5" />
                                                Pause All
                                            </button>
                                        )}
                                        {selectedIds.length > 0 && queueFiles.some(f => selectedIds.includes(f.id) && ['pending', 'processing', 'queued'].includes(f.status?.toLowerCase())) && (
                                            <button onClick={pauseSelected}
                                                className="text-xs font-bold text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-600 dark:hover:bg-amber-800 hover:text-white px-3 py-2 rounded-lg border border-amber-100 dark:border-amber-900/50 transition-all flex items-center gap-1.5 disabled:opacity-50">
                                                <PauseIcon className="w-3.5 h-3.5" />
                                                Pause Selected
                                            </button>
                                        )}
                                        {selectedIds.length > 0 && (
                                            <button onClick={bulkDeleteSelected}
                                                className="text-xs font-bold text-rose-600 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-600 dark:hover:bg-rose-800 hover:text-white px-3 py-2 rounded-lg border border-rose-100 dark:border-rose-900/50 transition-all flex items-center gap-1.5 shadow-sm">
                                                <TrashIcon className="w-3.5 h-3.5" />
                                                Delete Selected ({selectedIds.length})
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {isLoadingData ? (
                                    <SkeletonLoader type="documents" rows={5} />
                                ) : filteredQueue.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center flex-1 p-12 text-slate-400 text-center">
                                        <div className="w-16 h-16 rounded-full bg-slate-50 flex items-center justify-center mb-4">
                                            <BoltIcon className="w-8 h-8 opacity-20" />
                                        </div>
                                        <p className="text-sm font-medium text-slate-600">{queueSearch ? 'No matching queue items' : 'Queue is currently empty'}</p>
                                        <p className="text-xs mt-1 max-w-[200px]">{queueSearch ? 'Adjust your search query' : 'Upload documents to begin processing'}</p>
                                    </div>
                                ) : (
                                    <>
                                        <div className="overflow-x-auto custom-scrollbar flex-1 w-full">
                                            <table className="w-full text-left border-collapse table-auto">
                                                <thead>
                                                    <tr className="bg-slate-50/70 dark:bg-slate-950/70 text-slate-400 dark:text-slate-500 text-[9px] uppercase tracking-widest border-b border-slate-100 dark:border-slate-800">
                                                        <th className="px-3 py-2.5 font-black text-slate-500 dark:text-slate-400 w-10">
                                                            <input
                                                                type="checkbox"
                                                                className="rounded border-slate-300 dark:border-slate-700 dark:bg-slate-800 text-[#d4a574] focus:ring-[#d4a574]/30"
                                                                checked={selectedIds.length === filteredQueue.length && filteredQueue.length > 0}
                                                                onChange={() => toggleSelectAll(filteredQueue)}
                                                            />
                                                        </th>
                                                        <th className="px-3 py-2.5 font-black text-slate-500 dark:text-slate-400">Document</th>
                                                        <th className="px-2 py-2.5 font-black text-slate-500 dark:text-slate-400 w-16">Type</th>
                                                        <th className="px-2 py-2.5 text-center font-black text-slate-500 dark:text-slate-400">Status</th>
                                                        <th className="px-3 py-2.5 text-right font-black text-slate-500 dark:text-slate-400 w-28">Actions</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                                                    {paginatedQueue.map(file => (
                                                        <tr key={file.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors">
                                                            {file.isDeleted ? (
                                                                <td colSpan="6" className="p-4 text-center">
                                                                    <span className="text-sm text-slate-500 dark:text-slate-400 mr-3">Document temporarily deleted.</span>
                                                                    <button onClick={() => undoDelete(file.id)} className="text-xs font-bold text-[#d4a574] border border-[#d4a574]/30 bg-[#d4a574]/10 hover:bg-[#d4a574] hover:text-[#0f172a] px-3 py-1.5 rounded-lg transition-colors">Undo</button>
                                                                </td>
                                                            ) : (
                                                                <>
                                                                    <td className="px-3 py-2.5">
                                                                        <input
                                                                            type="checkbox"
                                                                            className="rounded border-slate-300 dark:border-slate-700 dark:bg-slate-800 text-[#d4a574] focus:ring-[#d4a574]/30"
                                                                            checked={selectedIds.includes(file.id)}
                                                                            onChange={() => toggleSelect(file.id)}
                                                                        />
                                                                    </td>
                                                                    <td className="px-3 py-2.5">
                                                                        <div className="flex items-center">
                                                                            <div className="min-w-0">
                                                                                {(() => {
                                                                                    const extractedName = buildPersonName(file.extracted_fields, file.detected_type || file.type);
                                                                                    const cleanPersonName = file.personName && !file.personName.includes('{') ? file.personName : '';
                                                                                    const titleName = extractedName || cleanPersonName || file.name;
                                                                                    const hasActualName = Boolean(extractedName || cleanPersonName);

                                                                                    return (
                                                                                        <>
                                                                                            <p
                                                                                                className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate max-w-[24ch] hover:text-[#d4a574] cursor-pointer transition-colors"
                                                                                                title={titleName}
                                                                                                onClick={() => setPreviewFile(file)}
                                                                                            >
                                                                                                {titleName}
                                                                                            </p>
                                                                                            <p className="text-[9px] text-slate-400 font-medium truncate uppercase tracking-tighter">
                                                                                                {hasActualName ? `${file.name} · ${file.size || ''}` : `${file.size || ''} · ${file.encoded_by || 'Unknown'}`}
                                                                                            </p>
                                                                                        </>
                                                                                    );
                                                                                })()}
                                                                            </div>
                                                                        </div>
                                                                    </td>
                                                                    <td className="px-2 py-2.5">
                                                                        {(() => {
                                                                            const rawType = ((file.type && file.type.toLowerCase() !== 'unknown') ? file.type : (file.detected_type && file.detected_type.toLowerCase() !== 'unknown' ? file.detected_type : 'birth')).toLowerCase();
                                                                            const colorClass = rawType === 'birth' ? 'text-[#d4a574]' : rawType === 'death' ? 'text-rose-500' : 'text-indigo-500';
                                                                            const mismatch = hasTypeMismatch(file);
                                                                            return (
                                                                                <span className={`inline-flex flex-col items-center ${colorClass}`}>
                                                                                    <span className={`text-xs font-black uppercase tracking-wider ${mismatch ? 'line-through opacity-40' : ''}`}>
                                                                                        {rawType}
                                                                                    </span>
                                                                                    {mismatch && (
                                                                                        <span className="text-[9px] font-extrabold text-amber-600 dark:text-amber-400 mt-0.5 whitespace-nowrap">
                                                                                            ⚠ Mismatch
                                                                                        </span>
                                                                                    )}
                                                                                </span>
                                                                            );
                                                                        })()}
                                                                    </td>
                                                                    <td className="px-2 py-2.5 text-center">{statusBadge(file)}</td>
                                                                    <td className="px-3 py-2.5 text-right">
                                                                        <div className="flex items-center justify-end gap-1 px-1">
                                                                            {['pending', 'processing'].includes(file.status?.toLowerCase()) && (
                                                                                <Tooltip content="Stop Processing" position="left">
                                                                                    <button onClick={() => toggleOcrStatus(file.id, file.status)}
                                                                                        className="p-2.5 text-amber-600 bg-amber-50/80 dark:bg-amber-950/50 dark:border-amber-900/50 dark:text-amber-300 hover:bg-amber-600 dark:hover:bg-amber-800 hover:border-amber-600 hover:text-white rounded-xl transition-all border border-amber-200 cursor-pointer shadow-sm active:scale-90 group/btn"
                                                                                        aria-label="Stop Processing">
                                                                                        <StopIcon className="w-4 h-4 text-amber-600 dark:text-amber-300 group-hover/btn:text-white transition-colors" />
                                                                                    </button>
                                                                                </Tooltip>
                                                                            )}

                                                                            {['stopped', 'failed', 'uploaded'].includes(file.status?.toLowerCase()) && (
                                                                                <Tooltip content="Resume / Retry Processing" position="left">
                                                                                    <button onClick={() => toggleOcrStatus(file.id, file.status)}
                                                                                        className="p-2.5 text-sky-600 bg-sky-50/80 dark:bg-sky-950/50 dark:border-sky-900/50 dark:text-sky-300 hover:bg-sky-600 dark:hover:bg-sky-800 hover:border-sky-600 hover:text-white rounded-xl transition-all border border-sky-200 cursor-pointer shadow-sm active:scale-90 group/btn"
                                                                                        aria-label="Resume / Retry Processing">
                                                                                        <PlayIcon className="w-4 h-4 text-sky-600 dark:text-sky-300 group-hover/btn:text-white transition-colors" />
                                                                                    </button>
                                                                                </Tooltip>
                                                                            )}

                                                                            {['extracted', 'processed'].includes(file.status?.toLowerCase()) && (
                                                                                <Tooltip content={file.status?.toLowerCase() === 'processed' ? 'View Details' : 'Review & Edit'} position="left">
                                                                                    <button onClick={() => setActiveOcr({ file, ocrResult: { extracted_fields: file.extracted_fields, detected_type: file.detected_type, text: file.ocr_text } })}
                                                                                        className="p-2.5 text-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 dark:border-indigo-900/50 dark:text-indigo-300 hover:bg-indigo-600 dark:hover:bg-indigo-800 hover:border-indigo-600 hover:text-white rounded-xl transition-all border border-indigo-200 cursor-pointer shadow-sm active:scale-95 group/btn"
                                                                                        aria-label={file.status?.toLowerCase() === 'processed' ? 'View Details' : 'Review & Edit'}>
                                                                                        <PencilSquareIcon className="w-4 h-4 text-indigo-600 dark:text-indigo-300 group-hover/btn:text-white transition-colors" />
                                                                                    </button>
                                                                                </Tooltip>
                                                                            )}

                                                                            {file.status?.toLowerCase() === 'extracted' && (
                                                                                file.has_duplicate ? (
                                                                                    <Tooltip content="Direct Approve Blocked (Potential Duplicate)" position="left">
                                                                                        <button onClick={() => showAlert({ title: 'Duplicate Warning', message: 'This document has a potential duplicate in the Master Registry. Direct approval is blocked. Please click the Pencil icon to review side-by-side.', type: 'warning' })}
                                                                                            className="p-2.5 text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
                                                                                            aria-label="Direct Approve Blocked (Potential Duplicate)">
                                                                                            <CheckCircleIcon className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                                                                                        </button>
                                                                                    </Tooltip>
                                                                                ) : hasTypeMismatch(file) ? (
                                                                                    <Tooltip content="Direct Approve Blocked (Type Mismatch)" position="left">
                                                                                        <button onClick={() => showAlert({ title: 'Type Mismatch', message: `This document was detected as "${file.detected_type}" but uploaded as "${file.type}". Direct approval is blocked. Please click the Pencil icon to review and correct the certificate type.`, type: 'warning' })}
                                                                                            className="p-2.5 text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
                                                                                            aria-label="Direct Approve Blocked (Type Mismatch)">
                                                                                            <CheckCircleIcon className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                                                                                        </button>
                                                                                    </Tooltip>
                                                                                ) : getMissingRequiredFields(file) ? (
                                                                                    <Tooltip content="Direct Approve Blocked (Missing Required Fields)" position="left">
                                                                                        <button onClick={() => {
                                                                                            const missing = getMissingRequiredFields(file);
                                                                                            const cfg = { birth: BirthConfig, death: DeathConfig, marriage: MarriageConfig }[file.detected_type || file.type] || BirthConfig;
                                                                                            const labels = Object.keys(missing).map(k => {
                                                                                                for (const sec of cfg) {
                                                                                                    const found = sec.fields.find(f => f.key === k);
                                                                                                    if (found) return found.label;
                                                                                                }
                                                                                                return k;
                                                                                            });
                                                                                            showAlert({ title: 'Required Fields Missing', message: `Missing: ${labels.join(', ')}. Please click the Pencil icon to review and complete the form.`, type: 'warning' });
                                                                                        }}
                                                                                            className="p-2.5 text-slate-400 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer"
                                                                                            aria-label="Direct Approve Blocked (Missing Required Fields)">
                                                                                            <CheckCircleIcon className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                                                                                        </button>
                                                                                    </Tooltip>
                                                                                ) : (
                                                                                    <Tooltip content="Direct Approve & Issue Record" position="left">
                                                                                        <button onClick={() => approveRecord(file.id)}
                                                                                            className="p-2.5 text-emerald-600 bg-emerald-50/80 dark:bg-emerald-950/50 dark:border-emerald-900/50 dark:text-emerald-300 hover:bg-emerald-600 dark:hover:bg-emerald-800 hover:border-emerald-600 hover:text-white rounded-xl transition-all border border-emerald-200 cursor-pointer shadow-sm active:scale-95 group/btn"
                                                                                            aria-label="Direct Approve & Issue Record">
                                                                                            <CheckCircleIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-300 group-hover/btn:text-white transition-colors" />
                                                                                        </button>
                                                                                    </Tooltip>
                                                                                )
                                                                            )}

                                                                            <Tooltip content="Delete Document" position="left">
                                                                                <button onClick={() => removeFile(file.id)}
                                                                                    className="p-2.5 text-rose-600 bg-rose-50/80 dark:bg-rose-950/50 dark:border-rose-900/50 dark:text-rose-300 hover:bg-rose-600 dark:hover:bg-rose-800 hover:border-rose-600 hover:text-white rounded-xl transition-all border border-rose-200 cursor-pointer shadow-sm active:scale-90 group/btn"
                                                                                    aria-label="Delete Document">
                                                                                    <TrashIcon className="w-4 h-4 text-rose-600 dark:text-rose-300 group-hover/btn:text-white transition-colors" />
                                                                                </button>
                                                                            </Tooltip>
                                                                        </div>
                                                                    </td>
                                                                </>
                                                            )}
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                        <Pagination
                                            currentPage={safeQueuePage}
                                            totalItems={filteredQueue.length}
                                            pageSize={queuePageSize}
                                            onPageChange={(p) => setQueuePage(p)}
                                            onPageSizeChange={(s) => {
                                                setQueuePageSize(s);
                                                setQueuePage(1);
                                            }}
                                            itemLabel="queue items"
                                        />
                                    </>
                                )}
                            </>
                        ) : activeTab === 'history' ? (
                            <>
                                {/* History Filters */}
                                <div className="p-4 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 space-y-3">
                                    <div className="flex flex-wrap gap-3 items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <div className="relative">
                                                <MagnifyingGlassIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                                <input
                                                    value={historySearch}
                                                    onChange={e => setHistorySearch(e.target.value)}
                                                    placeholder="Search history by name..."
                                                    className="pl-9 pr-4 py-2 text-sm border border-slate-200 dark:border-slate-700 rounded-xl bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 w-64 shadow-sm"
                                                />
                                            </div>
                                            <div className="h-6 w-px bg-slate-200 dark:bg-slate-700 mx-1" />
                                            <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-widest">Filters:</span>
                                        </div>
                                        <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 rounded-lg border border-indigo-100 dark:border-indigo-900/50">
                                            Showing {filteredHistory.length} of {historyFiles.length} records
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {/* Date Filter */}
                                        <select
                                            value={historyFilters.dateRange}
                                            onChange={e => setHistoryFilters(prev => ({ ...prev, dateRange: e.target.value }))}
                                            className="text-xs font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer shadow-sm"
                                        >
                                            <option value="all">Any Date</option>
                                            <option value="today">Today</option>
                                            <option value="yesterday">Yesterday</option>
                                            <option value="week">Past 7 Days</option>
                                            <option value="month">Past 30 Days</option>
                                        </select>

                                        {/* Type Filter */}
                                        <select
                                            value={historyFilters.type}
                                            onChange={e => setHistoryFilters(prev => ({ ...prev, type: e.target.value }))}
                                            className="text-xs font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer shadow-sm capitalize"
                                        >
                                            <option value="all">All Types</option>
                                            <option value="birth">Birth Certificate</option>
                                            <option value="death">Death Certificate</option>
                                            <option value="marriage">Marriage License</option>
                                        </select>

                                        {/* Staff Filter */}
                                        <select
                                            value={historyFilters.staff}
                                            onChange={e => setHistoryFilters(prev => ({ ...prev, staff: e.target.value }))}
                                            className="text-xs font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer shadow-sm"
                                        >
                                            <option value="all">All Staff</option>
                                            {staffList.map(name => (
                                                <option key={name} value={name}>{name}</option>
                                            ))}
                                        </select>

                                        {/* Barangay Filter */}
                                        <select
                                            value={historyFilters.barangay}
                                            onChange={e => setHistoryFilters(prev => ({ ...prev, barangay: e.target.value }))}
                                            className="text-xs font-semibold bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 cursor-pointer shadow-sm"
                                        >
                                            <option value="all">All Barangays</option>
                                            {barangayList.map(brgy => (
                                                <option key={brgy} value={brgy}>{brgy}</option>
                                            ))}
                                        </select>

                                        {/* Reset Filters */}
                                        {(historySearch || historyFilters.type !== 'all' || historyFilters.staff !== 'all' || historyFilters.barangay !== 'all' || historyFilters.dateRange !== 'all') && (
                                            <button
                                                onClick={() => {
                                                    setHistorySearch('');
                                                    setHistoryFilters({ type: 'all', staff: 'all', barangay: 'all', dateRange: 'all' });
                                                }}
                                                className="text-[10px] font-black text-rose-600 hover:text-rose-700 uppercase tracking-tighter px-2 flex items-center gap-1 transition-colors group"
                                            >
                                                <XMarkIcon className="w-3.5 h-3.5 group-hover:rotate-90 transition-transform duration-300" />
                                                Reset
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {isLoadingData ? (
                                    <SkeletonLoader type="documents" rows={8} />
                                ) : filteredHistory.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center flex-1 p-16 text-slate-400 text-center">
                                        <div className="w-20 h-20 rounded-full bg-slate-50 flex items-center justify-center mb-6">
                                            <MagnifyingGlassIcon className="w-10 h-10 opacity-10" />
                                        </div>
                                        <h4 className="text-slate-700 font-bold mb-1">No matching history records</h4>
                                        <p className="text-xs text-slate-400 max-w-xs mx-auto">Try adjusting your search query or filters to find what you're looking for.</p>
                                        {(historySearch || historyFilters.type !== 'all' || historyFilters.staff !== 'all' || historyFilters.barangay !== 'all' || historyFilters.dateRange !== 'all') && (
                                            <button
                                                onClick={() => {
                                                    setHistorySearch('');
                                                    setHistoryFilters({ type: 'all', staff: 'all', barangay: 'all', dateRange: 'all' });
                                                }}
                                                className="mt-6 text-xs font-bold text-indigo-600 bg-indigo-50 px-4 py-2 rounded-xl border border-indigo-100"
                                            >
                                                Clear all filters
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <>
                                        <div className="overflow-x-auto flex-1">
                                            <table className="w-full text-left border-collapse">
                                                <thead>
                                                    <tr className="bg-slate-50/50 dark:bg-slate-950/70 text-slate-400 dark:text-slate-400 text-[9px] uppercase tracking-widest border-b border-slate-100 dark:border-slate-800">
                                                        <th className="px-3 py-2.5 font-black text-slate-500 dark:text-slate-400">Person / Document</th>
                                                        <th className="px-2 py-2.5 font-black text-slate-500 dark:text-slate-400">Barangay</th>
                                                        <th className="px-2 py-2.5 font-black text-slate-500 dark:text-slate-400">Process Date</th>
                                                        <th className="px-2 py-2.5 font-black text-slate-500 dark:text-slate-400">Encoded By</th>
                                                        <th className="px-3 py-2.5 text-right font-black text-slate-500 dark:text-slate-400">Record</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-slate-50 dark:divide-slate-800/60">
                                                    {paginatedHistory.map(file => {
                                                        const dateObj = new Date(file.created_at);
                                                        return (
                                                            <tr key={file.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors group">
                                                                <td className="px-3 py-3">
                                                                    <div className="flex items-center gap-2">
                                                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110 ${file.type === 'birth' ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-500' :
                                                                            file.type === 'death' ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300' :
                                                                                'bg-rose-50 dark:bg-rose-950/40 text-rose-500'
                                                                            }`}>
                                                                            <DocumentIcon className="w-5 h-5" />
                                                                        </div>
                                                                        <div className="min-w-0">
                                                                            <p className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate max-w-[20ch]">
                                                                                {(!file.personName || file.personName.toLowerCase().includes('unnamed')) ? file.name : file.personName}
                                                                            </p>
                                                                            <p className="text-[10px] text-slate-400 dark:text-slate-500 font-medium truncate flex items-center gap-1.5">
                                                                                <span className="uppercase tracking-tighter">{file.detected_type || file.type}</span>
                                                                                <span className="w-1 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                                                                                <span className="truncate max-w-[15ch]">{file.name}</span>
                                                                            </p>
                                                                        </div>
                                                                    </div>
                                                                </td>
                                                                <td className="px-2 py-3">
                                                                    <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                                                                        <div className="w-1.5 h-1.5 rounded-full bg-[#d4a574]" />
                                                                        {file.barangay || '—'}
                                                                    </span>
                                                                </td>
                                                                <td className="px-2 py-3">
                                                                    <div className="flex flex-col">
                                                                        <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                                                                            {file.created_at ? new Date(file.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '—'}
                                                                        </span>
                                                                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium tabular-nums">
                                                                            {file.created_at ? new Date(file.created_at).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }) : 'Pending'}
                                                                        </span>
                                                                    </div>
                                                                </td>
                                                                <td className="px-2 py-3">
                                                                    <div className="flex items-center gap-2">
                                                                        <div className="w-6 h-6 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[10px] font-bold text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                                                            {file.encoded_by ? file.encoded_by.charAt(0).toUpperCase() : '?'}
                                                                        </div>
                                                                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 truncate max-w-[10ch]">{file.encoded_by || 'Unknown'}</span>
                                                                    </div>
                                                                </td>
                                                                <td className="px-3 py-3 text-right">
                                                                    <div className="flex items-center justify-end">
                                                                        {file.isLog ? (
                                                                            <span className="text-[10px] font-bold text-slate-400 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100/50 italic">
                                                                                Persistent Record
                                                                            </span>
                                                                        ) : (
                                                                            <div className="flex gap-2">
                                                                                <button
                                                                                    onClick={() => handleRequestToPrint(file)}
                                                                                    className="px-3 py-1.5 text-[10px] font-bold text-indigo-600 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-100 dark:border-indigo-900/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 rounded-lg transition-all"
                                                                                >
                                                                                    Request to Print
                                                                                </button>
                                                                                <button
                                                                                    onClick={() => setActiveOcr({ file, ocrResult: { extracted_fields: file.extracted_fields, detected_type: file.detected_type, text: file.ocr_text } })}
                                                                                    className="px-3 py-1.5 text-[10px] font-bold text-white bg-[#d4a574] hover:bg-[#c29463] rounded-lg shadow-sm transition-all active:scale-95 whitespace-nowrap flex items-center gap-1.5"
                                                                                >
                                                                                    <DocumentCheckIcon className="w-4 h-4" />
                                                                                    View Details
                                                                                </button>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                        <Pagination
                                            currentPage={safeHistoryPage}
                                            totalItems={filteredHistory.length}
                                            pageSize={historyPageSize}
                                            onPageChange={(p) => setHistoryPage(p)}
                                            onPageSizeChange={(s) => {
                                                setHistoryPageSize(s);
                                                setHistoryPage(1);
                                            }}
                                            itemLabel="processed records"
                                        />
                                    </>
                                )}
                            </>
                        ) : null}


                    </motion.div>
                </div>
            </motion.div>
        </div>
    );
};

export default Documents;
