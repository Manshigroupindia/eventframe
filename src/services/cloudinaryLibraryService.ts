export interface CloudinaryMediaAsset {
  assetId: string;
  publicId: string;
  fileName: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
  folder: string;
  createdAt: string;
  originalUrl: string;
  secureUrl: string;
  thumbnailUrl: string;
  linkedToEvent: boolean;
  linkStatus: 'Linked to Event' | 'Not Linked to Any Event';
  linkedEventId: string | null;
  linkedEventName: string | null;
  linkedPhotoId: string | null;
}

export interface CloudinaryMediaSummaryRef {
  publicId: string;
  assetId: string;
  fileName: string;
  linkedToEvent: boolean;
  linkedEventName: string | null;
}

export interface CloudinaryFolderFacet {
  value: string;
  label: string;
  count: number;
}

export interface CloudinaryMediaPageResponse {
  items: CloudinaryMediaAsset[];
  page: number;
  pageSize: number;
  totalCount: number;
  filteredCount: number;
  totalPages: number;
  linkedCount: number;
  unlinkedCount: number;
  folders: CloudinaryFolderFacet[];
  allMatchingAssets: CloudinaryMediaSummaryRef[];
  cacheUpdatedAt: string;
}

export interface CloudinaryDeleteResultItem {
  publicId: string;
  assetId: string;
  fileName: string;
  linkedToEvent: boolean;
  linkedEventName: string | null;
  status: 'deleted' | 'not_found' | 'failed';
  firestorePhotoRemoved: boolean;
  error?: string;
}

export interface CloudinaryBulkDeleteResponse {
  ok: boolean;
  deletedCount: number;
  notFoundCount: number;
  failedCount: number;
  firestorePhotosRemoved: number;
  results: CloudinaryDeleteResultItem[];
}

export interface CloudinaryAuditLogItem {
  id: string;
  adminUid: string;
  adminEmail: string;
  publicId: string;
  assetId: string;
  fileName: string;
  linkedToEvent: boolean;
  linkedEventId: string | null;
  linkedEventName: string | null;
  result: string;
  error?: string;
  firestorePhotoRemoved: boolean;
  deletedAt: string;
}

const getBackendBaseUrl = (): string => {
  const direct = (import.meta.env.VITE_MATCHING_BACKEND_URL || '').trim().replace(/\/$/, '');
  if (direct) return direct;
  const deleteEndpoint = (import.meta.env.VITE_CLOUDINARY_DELETE_ENDPOINT || '').trim();
  if (deleteEndpoint) {
    return deleteEndpoint.replace(/\/deleteCloudinaryPhoto\/?$/i, '').replace(/\/$/, '');
  }
  return '';
};

export const isCloudinaryLibraryBackendConfigured = (): boolean =>
  Boolean(getBackendBaseUrl());

const requestBackendJson = async <T>(
  path: string,
  adminIdToken: string,
  init: RequestInit = {},
  timeoutMs = 30000
): Promise<T> => {
  const baseUrl = getBackendBaseUrl();
  if (!baseUrl) {
    throw new Error(
      'Backend API URL (VITE_MATCHING_BACKEND_URL) is required to access Cloudinary Media Library securely.'
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        Authorization: `Bearer ${adminIdToken}`,
        ...(init.headers || {}),
      },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.error || `Cloudinary Media Library request failed (HTTP ${res.status}).`
      );
    }
    return data as T;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Cloudinary Media Library request timed out. Please retry.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
};

export const fetchCloudinaryMediaLibrary = (
  adminIdToken: string,
  params: {
    page?: number;
    pageSize?: number;
    search?: string;
    folder?: string;
    sort?: 'newest' | 'oldest';
    linkFilter?: 'all' | 'linked' | 'unlinked';
    refresh?: boolean;
  }
): Promise<CloudinaryMediaPageResponse> => {
  const qs = new URLSearchParams();
  if (params.page) qs.set('page', String(params.page));
  if (params.pageSize) qs.set('pageSize', String(params.pageSize));
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.folder && params.folder !== '__all__') qs.set('folder', params.folder);
  if (params.sort) qs.set('sort', params.sort);
  if (params.linkFilter && params.linkFilter !== 'all') {
    qs.set('linkFilter', params.linkFilter);
  }
  if (params.refresh) qs.set('refresh', 'true');

  return requestBackendJson<CloudinaryMediaPageResponse>(
    `/admin/cloudinary/media?${qs.toString()}`,
    adminIdToken,
    { method: 'GET' },
    35000
  );
};

export const deleteCloudinaryMediaAssets = (
  adminIdToken: string,
  payload: {
    assets: {
      publicId: string;
      assetId?: string;
      fileName?: string;
      secureUrl?: string;
    }[];
    confirmText: string;
    allowLinkedDeletion: boolean;
  }
): Promise<CloudinaryBulkDeleteResponse> =>
  requestBackendJson<CloudinaryBulkDeleteResponse>(
    '/admin/cloudinary/delete',
    adminIdToken,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    45000
  );

export const fetchCloudinaryAuditLogs = (
  adminIdToken: string,
  limit = 30
): Promise<{ items: CloudinaryAuditLogItem[] }> =>
  requestBackendJson<{ items: CloudinaryAuditLogItem[] }>(
    `/admin/cloudinary/audit-logs?limit=${limit}`,
    adminIdToken,
    { method: 'GET' },
    15000
  );

export const formatAssetBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};
