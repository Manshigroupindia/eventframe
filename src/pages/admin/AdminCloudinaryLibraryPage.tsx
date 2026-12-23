import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Search,
  RefreshCw,
  Trash2,
  CheckSquare,
  Square,
  ShieldAlert,
  Link2,
  Unlink,
  Folder,
  Loader2,
  AlertCircle,
  ExternalLink,
  X,
  ChevronLeft,
  ChevronRight,
  History,
  CheckCircle2,
  Eye,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import {
  CloudinaryAuditLogItem,
  CloudinaryBulkDeleteResponse,
  CloudinaryMediaAsset,
  CloudinaryMediaPageResponse,
  CloudinaryMediaSummaryRef,
  deleteCloudinaryMediaAssets,
  fetchCloudinaryAuditLogs,
  fetchCloudinaryMediaLibrary,
  formatAssetBytes,
  isCloudinaryLibraryBackendConfigured,
} from '../../services/cloudinaryLibraryService';

const formatCloudDate = (iso: string): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export const AdminCloudinaryLibraryPage: React.FC = () => {
  const { adminUser, addToast } = useApp();

  const [library, setLibrary] = useState<CloudinaryMediaPageResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [folder, setFolder] = useState('__all__');
  const [linkFilter, setLinkFilter] = useState<'all' | 'linked' | 'unlinked'>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [page, setPage] = useState(1);
  const pageSize = 36;

  // Map publicId -> summary metadata for cross-page selection & Select All Search Results
  const [selectedMap, setSelectedMap] = useState<
    Map<string, CloudinaryMediaSummaryRef>
  >(new Map());

  const [previewAsset, setPreviewAsset] = useState<CloudinaryMediaAsset | null>(null);

  // Confirmation modal state
  const [deleteTargets, setDeleteTargets] = useState<CloudinaryMediaSummaryRef[] | null>(
    null
  );
  const [confirmText, setConfirmText] = useState('');
  const [allowLinkedConfirm, setAllowLinkedConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [lastDeleteReport, setLastDeleteReport] =
    useState<CloudinaryBulkDeleteResponse | null>(null);

  // Audit logs state
  const [auditLogs, setAuditLogs] = useState<CloudinaryAuditLogItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  const backendConfigured = isCloudinaryLibraryBackendConfigured();

  // Debounce search input cleanly to avoid excessive backend queries
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadLibrary = useCallback(
    async (forceRefresh = false) => {
      if (!adminUser || !backendConfigured) return;
      setLoading(true);
      setError(null);
      try {
        const token = await adminUser.getIdToken();
        const data = await fetchCloudinaryMediaLibrary(token, {
          page,
          pageSize,
          search: debouncedSearch,
          folder,
          sort,
          linkFilter,
          refresh: forceRefresh,
        });
        setLibrary(data);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch Cloudinary Media Library.'
        );
      } finally {
        setLoading(false);
      }
    },
    [adminUser, backendConfigured, page, pageSize, debouncedSearch, folder, sort, linkFilter]
  );

  const loadAuditLogs = useCallback(async () => {
    if (!adminUser || !backendConfigured) return;
    setAuditLoading(true);
    try {
      const token = await adminUser.getIdToken();
      const res = await fetchCloudinaryAuditLogs(token, 30);
      setAuditLogs(res.items);
    } catch {
      // Non-fatal if audit collection is empty or unavailable
    } finally {
      setAuditLoading(false);
    }
  }, [adminUser, backendConfigured]);

  useEffect(() => {
    loadLibrary(false);
  }, [loadLibrary]);

  useEffect(() => {
    loadAuditLogs();
  }, [loadAuditLogs]);

  const items = library?.items || [];
  const allMatching = library?.allMatchingAssets || [];

  const allOnPageSelected =
    items.length > 0 && items.every((item) => selectedMap.has(item.publicId));

  const toggleSelectItem = (asset: CloudinaryMediaAsset) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(asset.publicId)) {
        next.delete(asset.publicId);
      } else {
        next.set(asset.publicId, {
          publicId: asset.publicId,
          assetId: asset.assetId,
          fileName: asset.fileName,
          linkedToEvent: asset.linkedToEvent,
          linkedEventName: asset.linkedEventName,
        });
      }
      return next;
    });
  };

  const handleTogglePageSelection = () => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (allOnPageSelected) {
        for (const item of items) {
          next.delete(item.publicId);
        }
      } else {
        for (const item of items) {
          next.set(item.publicId, {
            publicId: item.publicId,
            assetId: item.assetId,
            fileName: item.fileName,
            linkedToEvent: item.linkedToEvent,
            linkedEventName: item.linkedEventName,
          });
        }
      }
      return next;
    });
  };

  const handleSelectAllSearchResults = () => {
    if (allMatching.length === 0) return;
    setSelectedMap((prev) => {
      const next = new Map(prev);
      for (const item of allMatching) {
        next.set(item.publicId, item);
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedMap(new Map());
  };

  const openDeleteModal = (targets: CloudinaryMediaSummaryRef[]) => {
    if (targets.length === 0) return;
    setDeleteTargets(targets);
    setConfirmText('');
    setAllowLinkedConfirm(false);
  };

  const linkedInModal = useMemo(
    () => (deleteTargets || []).filter((t) => t.linkedToEvent),
    [deleteTargets]
  );

  const handleExcludeLinkedFromModal = () => {
    if (!deleteTargets) return;
    const safeOnly = deleteTargets.filter((t) => !t.linkedToEvent);
    if (safeOnly.length === 0) {
      setDeleteTargets(null);
      addToast({
        type: 'info',
        title: 'Protected Linked Photos Excluded',
        description: 'All selected assets were linked to events, so none remain queued for deletion.',
      });
      return;
    }
    setDeleteTargets(safeOnly);
  };

  const canConfirmDelete =
    Boolean(deleteTargets && deleteTargets.length > 0) &&
    confirmText.trim() === 'DELETE' &&
    (linkedInModal.length === 0 || allowLinkedConfirm) &&
    !deleting;

  const handleExecuteDelete = async () => {
    if (!adminUser || !deleteTargets || !canConfirmDelete) return;
    setDeleting(true);
    try {
      const token = await adminUser.getIdToken();
      const response = await deleteCloudinaryMediaAssets(token, {
        assets: deleteTargets.map((item) => ({
          publicId: item.publicId,
          assetId: item.assetId,
          fileName: item.fileName,
        })),
        confirmText: confirmText.trim(),
        allowLinkedDeletion: allowLinkedConfirm,
      });

      setLastDeleteReport(response);
      // Clear deleted assets from current selection map
      setSelectedMap((prev) => {
        const next = new Map(prev);
        for (const r of response.results) {
          if (r.status === 'deleted' || r.status === 'not_found') {
            next.delete(r.publicId);
          }
        }
        return next;
      });
      setDeleteTargets(null);

      addToast({
        type: response.failedCount > 0 ? 'info' : 'success',
        title: `Deleted ${response.deletedCount} Cloudinary Asset${
          response.deletedCount === 1 ? '' : 's'
        }`,
        description:
          response.failedCount > 0
            ? `${response.failedCount} failed, ${response.firestorePhotosRemoved} Firestore photo record(s) cleaned.`
            : `${response.firestorePhotosRemoved} linked Firestore photo record(s) synced. Events and download logs preserved.`,
      });

      await Promise.all([loadLibrary(true), loadAuditLogs()]);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Cloudinary Deletion Failed',
        description:
          err instanceof Error ? err.message : 'Unable to delete selected Cloudinary assets.',
      });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-navy-900">
            Cloudinary Media Library
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Inspect every uploaded image across cloud <code>nsuoczn1</code>, identify EventFrame
            event photos, and safely remove unwanted assets with audit logging.
          </p>
        </div>

        <button
          type="button"
          disabled={loading || !backendConfigured}
          onClick={() => loadLibrary(true)}
          className="self-start inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50 shadow-sm disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Library
        </button>
      </div>

      {!backendConfigured && (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-xs text-amber-950">
          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Backend API Required for Cloudinary Admin Listing</p>
            <p className="mt-1">
              Set <code>VITE_MATCHING_BACKEND_URL</code> so the Admin Panel can query Cloudinary
              Admin API securely from the backend without ever exposing your Cloudinary API Secret
              to browsers.
            </p>
          </div>
        </div>
      )}

      {/* 4 Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Cloudinary Images
          </p>
          <p className="mt-1.5 font-serif text-2xl font-bold text-navy-900">
            {library?.totalCount ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Linked to Events
          </p>
          <p className="mt-1.5 font-serif text-2xl font-bold text-emerald-700">
            {library?.linkedCount ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Not Linked to Any Event
          </p>
          <p className="mt-1.5 font-serif text-2xl font-bold text-amber-700">
            {library?.unlinkedCount ?? '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Matching Filter
          </p>
          <p className="mt-1.5 font-serif text-2xl font-bold text-navy-900">
            {library?.filteredCount ?? '—'}
          </p>
        </div>
      </div>

      {/* Recent Bulk Delete Result Summary */}
      {lastDeleteReport && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-navy-900">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              Last Deletion Run: {lastDeleteReport.deletedCount} deleted,{' '}
              {lastDeleteReport.notFoundCount} already absent, {lastDeleteReport.failedCount}{' '}
              failed ({lastDeleteReport.firestorePhotosRemoved} Firestore photo record(s) synced)
            </div>
            <button
              type="button"
              onClick={() => setLastDeleteReport(null)}
              className="text-xs text-slate-400 hover:text-navy-900"
              aria-label="Dismiss deletion report"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          {lastDeleteReport.failedCount > 0 && (
            <div className="max-h-32 overflow-y-auto rounded-lg bg-rose-50 p-2.5 text-[11px] text-crimson-700 space-y-1">
              {lastDeleteReport.results
                .filter((r) => r.status === 'failed')
                .map((r) => (
                  <p key={r.publicId}>
                    <strong>{r.publicId}</strong>: {r.error || 'Deletion failed'}
                  </p>
                ))}
            </div>
          )}
        </section>
      )}

      {/* Search, Folder, Link Status & Sort Controls */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-4">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search filename, public ID, or event..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-navy-900 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="relative">
            <Folder className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <select
              value={folder}
              onChange={(e) => {
                setFolder(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs font-semibold text-navy-900 focus:border-navy-900 focus:bg-white focus:outline-none"
            >
              <option value="__all__">All Folders</option>
              {(library?.folders || []).map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label} ({f.count})
                </option>
              ))}
            </select>
          </div>

          <select
            value={linkFilter}
            onChange={(e) => {
              setLinkFilter(e.target.value as 'all' | 'linked' | 'unlinked');
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy-900 focus:border-navy-900 focus:bg-white focus:outline-none"
          >
            <option value="all">All Event Link Statuses</option>
            <option value="linked">Linked to Event Only</option>
            <option value="unlinked">Not Linked to Any Event</option>
          </select>

          <select
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as 'newest' | 'oldest');
              setPage(1);
            }}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-navy-900 focus:border-navy-900 focus:bg-white focus:outline-none"
          >
            <option value="newest">Sort: Newest Uploaded First</option>
            <option value="oldest">Sort: Oldest Uploaded First</option>
          </select>
        </div>

        {/* Bulk Selection Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={items.length === 0}
              onClick={handleTogglePageSelection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-100 disabled:opacity-40"
            >
              {allOnPageSelected ? (
                <CheckSquare className="h-3.5 w-3.5 text-crimson-600" />
              ) : (
                <Square className="h-3.5 w-3.5 text-slate-400" />
              )}
              {allOnPageSelected ? 'Deselect Current Page' : 'Select All on Current Page'}
            </button>

            <button
              type="button"
              disabled={allMatching.length === 0}
              onClick={handleSelectAllSearchResults}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-40"
            >
              Select All Search Results ({allMatching.length})
            </button>

            {selectedMap.size > 0 && (
              <button
                type="button"
                onClick={handleClearSelection}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-crimson-600"
              >
                Clear Selection
              </button>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="text-xs font-bold text-navy-900">
              {selectedMap.size} selected
            </span>
            <button
              type="button"
              disabled={selectedMap.size === 0 || deleting}
              onClick={() => openDeleteModal(Array.from(selectedMap.values()))}
              className="inline-flex items-center gap-1.5 rounded-lg bg-crimson-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-crimson-700 transition-colors disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Bulk Delete Selected ({selectedMap.size})
            </button>
          </div>
        </div>
      </section>

      {/* Media Grid */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {loading && !library ? (
          <div className="py-16 flex flex-col items-center justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-crimson-600" />
            <p className="mt-2.5 text-xs text-slate-500">
              Fetching all Cloudinary image assets via paginated Admin API...
            </p>
          </div>
        ) : error ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-crimson-700">
            <span className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </span>
            <button
              type="button"
              onClick={() => loadLibrary(true)}
              className="rounded-lg bg-crimson-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-crimson-700"
            >
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-14 text-center text-sm text-slate-500">
            No Cloudinary assets matched your current search or filters.
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {items.map((asset) => {
                const isSelected = selectedMap.has(asset.publicId);
                return (
                  <div
                    key={asset.publicId}
                    className={`group overflow-hidden rounded-xl border bg-slate-50 transition-all ${
                      isSelected
                        ? 'border-crimson-600 ring-2 ring-crimson-600/20'
                        : 'border-slate-200 hover:shadow-md'
                    }`}
                  >
                    <div className="relative aspect-[4/3] overflow-hidden bg-navy-950">
                      <img
                        src={asset.thumbnailUrl || asset.secureUrl}
                        alt={asset.fileName}
                        loading="lazy"
                        onClick={() => toggleSelectItem(asset)}
                        className="h-full w-full cursor-pointer object-cover transition-transform duration-300 group-hover:scale-105"
                      />

                      <button
                        type="button"
                        onClick={() => toggleSelectItem(asset)}
                        aria-label={
                          isSelected ? `Deselect ${asset.fileName}` : `Select ${asset.fileName}`
                        }
                        className={`absolute top-2.5 left-2.5 flex h-7 w-7 items-center justify-center rounded-lg shadow-sm transition-colors ${
                          isSelected
                            ? 'bg-crimson-600 text-white'
                            : 'bg-white/95 text-navy-900 hover:bg-white'
                        }`}
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4" />
                        )}
                      </button>

                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewAsset(asset)}
                          aria-label={`Preview ${asset.fileName}`}
                          className="rounded-lg bg-navy-950/75 p-1.5 text-white hover:bg-navy-900 transition-colors"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            openDeleteModal([
                              {
                                publicId: asset.publicId,
                                assetId: asset.assetId,
                                fileName: asset.fileName,
                                linkedToEvent: asset.linkedToEvent,
                                linkedEventName: asset.linkedEventName,
                              },
                            ])
                          }
                          aria-label={`Delete ${asset.fileName}`}
                          className="rounded-lg bg-navy-950/75 p-1.5 text-white hover:bg-crimson-600 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <span className="absolute bottom-2 left-2 rounded-md bg-navy-950/75 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                        {asset.format || 'IMG'} • {formatAssetBytes(asset.bytes)}
                      </span>
                    </div>

                    <div className="p-3 space-y-1.5">
                      <p className="truncate text-xs font-bold text-navy-900" title={asset.publicId}>
                        {asset.fileName}
                      </p>
                      <p className="truncate text-[10px] text-slate-500 font-mono" title={asset.publicId}>
                        {asset.publicId}
                      </p>

                      <div className="flex items-center justify-between gap-2 text-[10px] text-slate-500">
                        <span>
                          {asset.width && asset.height ? `${asset.width} × ${asset.height}` : '—'}
                        </span>
                        <span>{formatCloudDate(asset.createdAt)}</span>
                      </div>

                      <div className="pt-1">
                        {asset.linkedToEvent ? (
                          <div className="inline-flex max-w-full items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800 border border-emerald-200">
                            <Link2 className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              Linked: {asset.linkedEventName || 'EventFrame Event'}
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 border border-amber-200">
                            <Unlink className="h-3 w-3 shrink-0" />
                            <span>Not Linked to Any Event</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Pagination Footer */}
            {library && library.totalPages > 1 && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <span>
                  Page <strong>{library.page}</strong> of <strong>{library.totalPages}</strong> •{' '}
                  {library.filteredCount} assets
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={library.page <= 1 || loading}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={library.page >= library.totalPages || loading}
                    onClick={() => setPage((p) => p + 1)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-navy-900 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Deletion Audit Log Section */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-crimson-600" />
            <h2 className="font-serif text-lg font-bold text-navy-900">
              Cloudinary Deletion Audit Log
            </h2>
          </div>
          <button
            type="button"
            disabled={auditLoading || !backendConfigured}
            onClick={loadAuditLogs}
            className="text-xs font-semibold text-navy-900 hover:text-crimson-600 disabled:opacity-40"
          >
            {auditLoading ? 'Refreshing...' : 'Refresh Log'}
          </button>
        </div>

        {auditLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            No Cloudinary deletion actions recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-2.5">Asset</th>
                  <th className="px-4 py-2.5">Event Link</th>
                  <th className="px-4 py-2.5">Admin</th>
                  <th className="px-4 py-2.5">Result</th>
                  <th className="px-4 py-2.5 text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-navy-900">{log.fileName}</p>
                      <p className="font-mono text-[10px] text-slate-500">{log.publicId}</p>
                    </td>
                    <td className="px-4 py-2.5">
                      {log.linkedToEvent
                        ? `Linked (${log.linkedEventName || 'Event'})`
                        : 'Not Linked'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {log.adminEmail || log.adminUid || 'Admin'}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          log.result === 'deleted'
                            ? 'bg-emerald-50 text-emerald-700'
                            : log.result === 'failed'
                              ? 'bg-rose-50 text-crimson-700'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {log.result}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-500">
                      {formatCloudDate(log.deletedAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Asset Preview Modal */}
      {previewAsset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <div className="min-w-0">
                <p className="truncate font-serif text-base font-bold text-navy-900">
                  {previewAsset.fileName}
                </p>
                <p className="truncate font-mono text-[11px] text-slate-500">
                  {previewAsset.publicId}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewAsset.secureUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Open Original
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewAsset(null)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                  aria-label="Close preview"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[70vh] items-center justify-center bg-navy-950 p-4">
              <img
                src={previewAsset.secureUrl}
                alt={previewAsset.fileName}
                className="max-h-[64vh] w-auto rounded-lg object-contain"
              />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 px-5 py-3 text-xs text-slate-600">
              <div>
                <span className="font-bold text-navy-900">Format:</span>{' '}
                {previewAsset.format.toUpperCase()}
              </div>
              <div>
                <span className="font-bold text-navy-900">Size:</span>{' '}
                {formatAssetBytes(previewAsset.bytes)}
              </div>
              <div>
                <span className="font-bold text-navy-900">Dimensions:</span>{' '}
                {previewAsset.width}×{previewAsset.height}
              </div>
              <div>
                <span className="font-bold text-navy-900">Status:</span>{' '}
                {previewAsset.linkStatus}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Bulk / Individual Delete Confirmation Modal */}
      {deleteTargets && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-crimson-600">
                <ShieldAlert className="h-6 w-6 shrink-0" />
                <h2 className="font-serif text-xl font-bold text-navy-900">
                  Confirm Permanent Cloudinary Deletion
                </h2>
              </div>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTargets(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-crimson-800 leading-relaxed">
              You are about to permanently delete{' '}
              <strong>{deleteTargets.length}</strong> image asset
              {deleteTargets.length === 1 ? '' : 's'} from Cloudinary.{' '}
              <strong>
                Original images and all derived/watermarked versions will be permanently removed
              </strong>{' '}
              and cannot be recovered.
            </div>

            {linkedInModal.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2.5 text-xs text-amber-950">
                <div className="flex items-start justify-between gap-2">
                  <p className="font-bold">
                    Protection Warning: {linkedInModal.length} selected asset
                    {linkedInModal.length === 1 ? ' is' : 's are'} linked to EventFrame events
                  </p>
                  <button
                    type="button"
                    onClick={handleExcludeLinkedFromModal}
                    className="shrink-0 rounded-lg bg-navy-900 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-navy-800"
                  >
                    Exclude Linked Photos
                  </button>
                </div>
                <ul className="max-h-24 overflow-y-auto space-y-1 text-[11px] list-disc pl-4">
                  {linkedInModal.slice(0, 10).map((item) => (
                    <li key={item.publicId}>
                      {item.fileName} — {item.linkedEventName || 'EventFrame Event'}
                    </li>
                  ))}
                  {linkedInModal.length > 10 && (
                    <li>...and {linkedInModal.length - 10} more linked event photos</li>
                  )}
                </ul>
                <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={allowLinkedConfirm}
                    onChange={(e) => setAllowLinkedConfirm(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-amber-500 text-crimson-600 focus:ring-crimson-600"
                  />
                  <span className="font-semibold">
                    I explicitly confirm that I want to delete these linked EventFrame event photos
                    along with their Firestore photo metadata.
                  </span>
                </label>
              </div>
            )}

            <div>
              <label
                htmlFor="cloudinary-delete-confirm-input"
                className="block text-xs font-bold uppercase tracking-wider text-navy-900"
              >
                Type <code>DELETE</code> to confirm
              </label>
              <input
                id="cloudinary-delete-confirm-input"
                type="text"
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
                placeholder="DELETE"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono uppercase focus:border-crimson-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTargets(null)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canConfirmDelete}
                onClick={handleExecuteDelete}
                className="inline-flex items-center gap-1.5 rounded-lg bg-crimson-600 px-5 py-2 text-xs font-semibold text-white hover:bg-crimson-700 disabled:opacity-40"
              >
                {deleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Permanently Delete ({deleteTargets.length})
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
