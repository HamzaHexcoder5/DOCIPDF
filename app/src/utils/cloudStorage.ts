import {
  GOOGLE_OAUTH_CLIENT_ID,
  clearCachedGoogleDriveToken,
  connectGoogleDriveWithPopup,
  getCachedGoogleDriveToken,
  getPendingRedirectResult,
  setCachedGoogleDriveToken,
  startGoogleDriveRedirectFlow,
} from '../firebase';
import { getDriveAccessTokenViaGoogleIdentity, isGoogleOriginRejection } from './gisDriveAuth';
import { toUserFacingError } from './userFacingError';

export type CloudProviderId = 'dropbox' | 'onedrive';

export interface CloudFileItem {
  id: string;
  name: string;
  pathOrId: string;
  isFolder: boolean;
  size: number;
  mimeType?: string;
  modifiedAt?: string;
}

export interface CloudAuthSession {
  provider: CloudProviderId;
  sessionHandle: string;
  accountName: string;
  accountEmail: string;
}

export interface CloudProviderStatus {
  configured: boolean;
  callbackUrl: string;
  requiredEnvVars: string[];
}

export interface CloudStatusResponse {
  googleDrive: {
    configured: boolean;
    method: string;
  };
  dropbox: CloudProviderStatus;
  onedrive: CloudProviderStatus;
}

export type CloudOAuthPopupResult =
  | { status: 'connected'; session: CloudAuthSession }
  | { status: 'cancelled' }
  | {
      status: 'unconfigured';
      callbackUrl: string;
      requiredEnvVars: string[];
      error: string;
    };

export class CloudSessionExpiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CloudSessionExpiredError';
  }
}

// Ephemeral module-memory storage ONLY (never written to localStorage/sessionStorage)
const activeCloudSessions: Partial<Record<CloudProviderId, CloudAuthSession>> = {};

export function getActiveCloudSession(provider: CloudProviderId): CloudAuthSession | null {
  return activeCloudSessions[provider] || null;
}

export function clearActiveCloudSession(provider: CloudProviderId): void {
  delete activeCloudSessions[provider];
}

export async function fetchCloudStatus(): Promise<CloudStatusResponse> {
  const resp = await fetch('/api/cloud/status');
  if (!resp.ok) {
    throw new Error('Unable to inspect cloud storage configuration status.');
  }
  return (await resp.json()) as CloudStatusResponse;
}

export function isAcceptedFileName(fileName: string, mimeType: string, accept: string): boolean {
  const normalizedAccept = (accept || '').trim().toLowerCase();
  if (!normalizedAccept || normalizedAccept === '*' || normalizedAccept === '*/*') {
    return true;
  }
  const tokens = normalizedAccept
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  const lowerName = fileName.toLowerCase();
  const lowerMime = (mimeType || '').toLowerCase();

  for (const token of tokens) {
    if (token.startsWith('.')) {
      if (lowerName.endsWith(token)) return true;
    } else if (token.endsWith('/*')) {
      const prefix = token.slice(0, -1);
      if (lowerMime.startsWith(prefix)) return true;
    } else if (lowerMime === token) {
      return true;
    }
  }
  return false;
}

function acceptToGooglePickerMimeTypes(accept: string): string | null {
  const normalized = (accept || '').toLowerCase();
  if (!normalized || normalized === '*' || normalized === '*/*') return null;

  const mimeSet = new Set<string>();
  const tokens = normalized.split(',').map((t) => t.trim()).filter(Boolean);
  for (const token of tokens) {
    if (token === '.pdf' || token === 'application/pdf') {
      mimeSet.add('application/pdf');
    } else if (token === '.doc' || token === 'application/msword') {
      mimeSet.add('application/msword');
    } else if (token === '.docx') {
      mimeSet.add('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    } else if (token === '.xls') {
      mimeSet.add('application/vnd.ms-excel');
    } else if (token === '.xlsx') {
      mimeSet.add('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    } else if (token === '.ppt') {
      mimeSet.add('application/vnd.ms-powerpoint');
    } else if (token === '.pptx') {
      mimeSet.add('application/vnd.openxmlformats-officedocument.presentationml.presentation');
    } else if (token === '.jpg' || token === '.jpeg' || token === 'image/jpeg') {
      mimeSet.add('image/jpeg');
    } else if (token === '.png' || token === 'image/png') {
      mimeSet.add('image/png');
    } else if (token === '.webp' || token === 'image/webp') {
      mimeSet.add('image/webp');
    } else if (token === 'image/*') {
      mimeSet.add('image/jpeg');
      mimeSet.add('image/png');
      mimeSet.add('image/webp');
    } else if (token === '.txt' || token === 'text/plain') {
      mimeSet.add('text/plain');
    } else if (token === '.html' || token === '.htm' || token === 'text/html') {
      mimeSet.add('text/html');
    } else if (token.includes('/') && !token.endsWith('/*')) {
      mimeSet.add(token);
    }
  }

  return mimeSet.size > 0 ? Array.from(mimeSet).join(',') : null;
}

interface GooglePickerDocument {
  id: string;
  name?: string;
  mimeType?: string;
  sizeBytes?: number;
}

interface GooglePickerResponse {
  action?: string;
  docs?: GooglePickerDocument[];
}

interface GooglePickerApiNamespace {
  ViewId: { DOCS: string };
  Feature: { MULTISELECT_ENABLED: string };
  Action: { PICKED: string; CANCEL: string };
  DocsView: new (viewId?: string) => {
    setIncludeFolders: (include: boolean) => unknown;
    setSelectFolderEnabled: (enabled: boolean) => unknown;
    setMimeTypes: (mimeTypes: string) => unknown;
  };
  PickerBuilder: new () => {
    addView: (view: unknown) => unknown;
    setOAuthToken: (token: string) => unknown;
    setOrigin: (origin: string) => unknown;
    enableFeature: (feature: string) => unknown;
    setCallback: (cb: (data: GooglePickerResponse) => void) => unknown;
    setTitle: (title: string) => unknown;
    build: () => { setVisible: (visible: boolean) => void };
  };
}

declare global {
  interface Window {
    gapi?: {
      load: (
        apiName: string,
        options: {
          callback?: () => void;
          onerror?: () => void;
          timeout?: number;
          ontimeout?: () => void;
        }
      ) => void;
    };
    google?: {
      picker?: GooglePickerApiNamespace;
    };
  }
}

let pickerLoaderPromise: Promise<void> | null = null;

function loadGooglePickerApi(): Promise<void> {
  if (window.google?.picker) {
    return Promise.resolve();
  }
  if (pickerLoaderPromise) {
    return pickerLoaderPromise;
  }

  pickerLoaderPromise = new Promise<void>((resolve, reject) => {
    const loadPickerModule = () => {
      if (!window.gapi) {
        pickerLoaderPromise = null;
        reject(new Error('Google API script loaded without gapi namespace.'));
        return;
      }
      window.gapi.load('picker', {
        callback: () => resolve(),
        onerror: () => {
          pickerLoaderPromise = null;
          reject(new Error('Failed to load Google Drive Picker module.'));
        },
        timeout: 12000,
        ontimeout: () => {
          pickerLoaderPromise = null;
          reject(new Error('Timed out while loading Google Drive Picker.'));
        },
      });
    };

    const existing = document.querySelector<HTMLScriptElement>('script[src="https://apis.google.com/js/api.js"]');
    if (existing) {
      if (window.gapi) {
        loadPickerModule();
      } else {
        existing.addEventListener('load', loadPickerModule, { once: true });
        existing.addEventListener(
          'error',
          () => {
            pickerLoaderPromise = null;
            reject(new Error('Unable to load Google API script.'));
          },
          { once: true }
        );
      }
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = loadPickerModule;
    script.onerror = () => {
      pickerLoaderPromise = null;
      reject(new Error('Unable to reach Google Drive Picker script (apis.google.com).'));
    };
    document.head.appendChild(script);
  });

  return pickerLoaderPromise;
}

export async function pickFilesFromGoogleDrive(options: {
  accept: string;
  multiple: boolean;
  maxBytes: number;
  onTransferStart?: (count: number) => void;
}): Promise<File[]> {
  let token = getCachedGoogleDriveToken();
  if (!token) {
    const resolved = await resolveDriveAccessToken(options);
    if (resolved === null) return []; // Full-window sign-in started; resumes on return.
    token = resolved;
  }

  await loadGooglePickerApi();
  const pickerNs = window.google?.picker;
  if (!pickerNs) {
    throw new Error('Google Drive Picker is unavailable right now. Please try again.');
  }

  const pickedDocs = await new Promise<GooglePickerDocument[]>((resolve, reject) => {
    try {
      const docsView = new pickerNs.DocsView(pickerNs.ViewId.DOCS);
      docsView.setIncludeFolders(true);
      docsView.setSelectFolderEnabled(false);

      const pickerMimes = acceptToGooglePickerMimeTypes(options.accept);
      if (pickerMimes) {
        docsView.setMimeTypes(pickerMimes);
      }

      const builder = new pickerNs.PickerBuilder();
      builder.addView(docsView);
      builder.setOAuthToken(token!);
      builder.setTitle(options.multiple ? 'Select documents from Google Drive' : 'Select a document from Google Drive');

      // Required for AI Studio iframe sandboxing; never pass a developer key here.
      const ancestorOrigins = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
      const pickerOrigin =
        ancestorOrigins && ancestorOrigins.length > 0
          ? ancestorOrigins[ancestorOrigins.length - 1]
          : window.location.origin;
      builder.setOrigin(pickerOrigin);

      if (options.multiple) {
        builder.enableFeature(pickerNs.Feature.MULTISELECT_ENABLED);
      }

      builder.setCallback((data: GooglePickerResponse) => {
        if (data.action === pickerNs.Action.PICKED) {
          resolve(data.docs || []);
        } else if (data.action === pickerNs.Action.CANCEL) {
          resolve([]);
        }
      });

      const picker = builder.build();
      picker.setVisible(true);
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Unable to open Google Drive Picker.'));
    }
  });

  if (pickedDocs.length === 0) {
    return [];
  }

  const targetDocs = options.multiple ? pickedDocs : [pickedDocs[0]];
  options.onTransferStart?.(targetDocs.length);

  const importedFiles: File[] = [];
  for (const doc of targetDocs) {
    const rawName = (doc.name || 'Google_Drive_Document').trim();
    const mimeType = doc.mimeType || 'application/octet-stream';

    if (typeof doc.sizeBytes === 'number' && doc.sizeBytes > options.maxBytes) {
      throw new Error(`"${rawName}" exceeds your maximum file size limit.`);
    }

    const isNativeGoogleWorkspaceDoc = mimeType.startsWith('application/vnd.google-apps.');
    if (isNativeGoogleWorkspaceDoc && !options.accept.toLowerCase().includes('pdf')) {
      throw new Error(`"${rawName}" is a native Google Workspace file and does not match the required file format.`);
    }

    const downloadUrl = isNativeGoogleWorkspaceDoc
      ? `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}/export?mimeType=application/pdf`
      : `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(doc.id)}?alt=media`;

    const resp = await fetch(downloadUrl, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (resp.status === 401) {
      clearCachedGoogleDriveToken();
      throw new Error('Your Google Drive authorization expired. Please click Google Drive again to reconnect.');
    }

    if (!resp.ok) {
      throw new Error(`Unable to download "${rawName}" from Google Drive (HTTP ${resp.status}).`);
    }

    const blob = await resp.blob();
    if (blob.size === 0) {
      throw new Error(`"${rawName}" is empty (0 bytes).`);
    }
    if (blob.size > options.maxBytes) {
      throw new Error(`"${rawName}" exceeds your maximum file size limit.`);
    }

    const finalMime = isNativeGoogleWorkspaceDoc
      ? 'application/pdf'
      : blob.type || mimeType || (rawName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');
    const finalName =
      isNativeGoogleWorkspaceDoc && !rawName.toLowerCase().endsWith('.pdf') ? `${rawName}.pdf` : rawName;

    if (!isAcceptedFileName(finalName, finalMime, options.accept)) {
      throw new Error(`"${finalName}" does not match the accepted format (${options.accept}).`);
    }

    importedFiles.push(new File([blob], finalName, { type: finalMime }));
  }

  return importedFiles;
}

/* ------------------------------------------------------------------ *
 * Google Drive: redirect fallback (used when the popup is blocked)
 * ------------------------------------------------------------------ */

interface PendingGoogleDriveImport {
  accept: string;
  multiple: boolean;
  maxBytes: number;
}

const PENDING_DRIVE_KEY = 'docipdf_pending_drive_import';

/* ------------------------------------------------------------------ *
 * Google Drive: token resolution (works on any deployed address)
 * ------------------------------------------------------------------ */

/**
 * Obtains a Drive access token through whichever channel the current
 * environment allows:
 *
 *  1. cached token from a previous connection,
 *  2. Firebase popup sign-in,
 *  3. full-window Firebase redirect (popup blocked) — returns `null` so the
 *     caller stops; the import resumes when the browser comes back,
 *  4. Google Identity Services token client (used when Firebase refuses the
 *     origin), so the import still works after a deploy to a new domain.
 */
async function resolveDriveAccessToken(
  options: PendingGoogleDriveImport
): Promise<string | null> {
  let firebaseFailure: unknown = null;

  try {
    const authResult = await connectGoogleDriveWithPopup();
    setCachedGoogleDriveToken(authResult.accessToken);
    return authResult.accessToken;
  } catch (err) {
    const code = err instanceof Error ? err.message : '';
    if (/auth\/popup-blocked/i.test(code)) {
      // The browser refused the popup — continue in a full window instead,
      // remembering what the user asked for so we can resume on return.
      savePendingGoogleDriveImport(options);
      await startGoogleDriveRedirectFlow();
      return null;
    }
    firebaseFailure = err;
  }

  // Firebase declined (typically an address that is not on the allow-list) —
  // ask Google directly with the project's OAuth client instead.
  try {
    const accessToken = await getDriveAccessTokenViaGoogleIdentity(GOOGLE_OAUTH_CLIENT_ID);
    setCachedGoogleDriveToken(accessToken);
    return accessToken;
  } catch (gisFailure) {
    throw new Error(describeDriveAuthFailure(firebaseFailure, gisFailure));
  }
}

/** Builds user-facing copy for a failed Drive connection (both legs failed). */
function describeDriveAuthFailure(firebaseFailure: unknown, gisFailure: unknown): string {
  const firebaseMsg = firebaseFailure instanceof Error ? firebaseFailure.message : '';
  const gisMsg = gisFailure instanceof Error ? gisFailure.message : '';

  if (/popup_failed_to_open|popup-blocked|popup_blocked/i.test(gisMsg)) {
    return 'Your browser blocked the Google sign-in window. Allow pop-ups for DociPDF, then select Google Drive again.';
  }
  if (/popup_closed|user_closed/i.test(gisMsg)) {
    return 'The Google sign-in window was closed before it finished. Please select Google Drive again.';
  }
  if (/access_denied|google-signin-declined|consent/i.test(gisMsg + ' ' + firebaseMsg)) {
    return 'Google Drive access was not granted. Please select Google Drive again and allow file access.';
  }
  if (isGoogleOriginRejection(firebaseMsg) && /origin|oauth-client|gis-|client-missing/i.test(gisMsg)) {
    return 'Google Drive sign-in is not enabled for this site address yet. Ask the site owner to allow this address for Google and Firebase sign-in, then reload the page.';
  }
  if (/gis-script-unavailable|gis-script-timeout|gis-unavailable/i.test(gisMsg)) {
    return 'We could not load Google sign-in. Check your internet connection and select Google Drive again.';
  }
  if (isGoogleOriginRejection(firebaseMsg)) {
    return 'Google Drive sign-in is not available for this site address yet. Please contact the site owner or upload from your device.';
  }
  return 'We could not open Google Drive right now. Check your connection and try again, or upload from your device.';
}

function savePendingGoogleDriveImport(options: PendingGoogleDriveImport): void {
  try {
    sessionStorage.setItem(
      PENDING_DRIVE_KEY,
      JSON.stringify({ accept: options.accept, multiple: options.multiple, maxBytes: options.maxBytes })
    );
  } catch {
    /* Storage unavailable — the user can simply select Google Drive again. */
  }
}

function readPendingGoogleDriveImport(): PendingGoogleDriveImport | null {
  try {
    const raw = sessionStorage.getItem(PENDING_DRIVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingGoogleDriveImport>;
    if (typeof parsed.accept !== 'string') return null;
    return {
      accept: parsed.accept,
      multiple: Boolean(parsed.multiple),
      maxBytes: typeof parsed.maxBytes === 'number' ? parsed.maxBytes : 50 * 1024 * 1024,
    };
  } catch {
    return null;
  }
}

function clearPendingGoogleDriveImport(): void {
  try {
    sessionStorage.removeItem(PENDING_DRIVE_KEY);
  } catch {
    /* Ignore */
  }
}

/**
 * Finishes a Google Drive sign-in that was handed off to the full-window
 * redirect flow (the fallback used when the browser blocks the popup).
 *
 * @returns imported files, or `null` when there is nothing to resume.
 */
export async function resumePendingGoogleDriveImport(): Promise<{
  files: File[];
  message?: string;
} | null> {
  const pending = readPendingGoogleDriveImport();
  if (!pending) return null;

  const credential = await getPendingRedirectResult();
  clearPendingGoogleDriveImport();

  if (!credential) {
    return null; // Redirect never completed (user navigated back manually).
  }

  const accessToken = (
    credential as unknown as { credential?: { accessToken?: string } | null }
  ).credential?.accessToken;
  if (!accessToken) {
    return {
      files: [],
      message: 'Google Drive access was not granted. Please select Google Drive again and allow file access.',
    };
  }

  setCachedGoogleDriveToken(accessToken);

  try {
    const files = await pickFilesFromGoogleDrive(pending);
    return { files };
  } catch (err) {
    const raw = err instanceof Error ? err.message : '';
    if (/popup-closed-by-user|cancelled-popup-request/i.test(raw)) return { files: [] };
    return {
      files: [],
      message: toUserFacingError(
        err,
        'We could not finish the Google Drive connection. Please select Google Drive again.'
      ),
    };
  }
}

function isAllowedAuthOrigin(origin: string): boolean {
  if (!origin) return false;
  if (origin === window.location.origin) return true;
  try {
    const parsed = new URL(origin);
    return (
      parsed.hostname.endsWith('.run.app') ||
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1'
    );
  } catch {
    return false;
  }
}

export async function startCloudOAuthPopup(provider: CloudProviderId): Promise<CloudOAuthPopupResult> {
  const resp = await fetch(`/api/cloud/${provider}/auth-url`);
  const data = (await resp.json()) as {
    configured?: boolean;
    url?: string;
    callbackUrl?: string;
    requiredEnvVars?: string[];
    error?: string;
  };

  if (resp.status === 412 || data.configured === false) {
    return {
      status: 'unconfigured',
      callbackUrl: data.callbackUrl || `${window.location.origin}/auth/${provider}/callback`,
      requiredEnvVars: data.requiredEnvVars || [],
      error: data.error || `${provider} OAuth is not configured on the server yet.`,
    };
  }

  if (!resp.ok || !data.url) {
    throw new Error(data.error || `Unable to start ${provider} sign-in.`);
  }

  const popup = window.open(
    data.url,
    `docipdf_${provider}_oauth`,
    'width=600,height=720,resizable=yes,scrollbars=yes'
  );

  if (!popup) {
    throw new Error('Sign-in popup was blocked by your browser. Please allow popups for DociPDF and try again.');
  }

  return new Promise<CloudOAuthPopupResult>((resolve, reject) => {
    let settled = false;
    let closeCheckTimer: number | null = null;
    let postCloseTimeout: number | null = null;

    const cleanup = () => {
      window.removeEventListener('message', handleMessage);
      if (closeCheckTimer !== null) window.clearInterval(closeCheckTimer);
      if (postCloseTimeout !== null) window.clearTimeout(postCloseTimeout);
    };

    const handleMessage = (event: MessageEvent) => {
      if (!isAllowedAuthOrigin(event.origin)) return;
      const msg = event.data as {
        type?: string;
        ok?: boolean;
        provider?: string;
        sessionHandle?: string;
        accountName?: string;
        accountEmail?: string;
        error?: string;
      } | null;

      if (!msg || msg.type !== 'DOCIPDF_CLOUD_AUTH' || msg.provider !== provider) {
        return;
      }

      if (settled) return;
      settled = true;
      cleanup();

      if (msg.ok && msg.sessionHandle) {
        const session: CloudAuthSession = {
          provider,
          sessionHandle: msg.sessionHandle,
          accountName: msg.accountName || (provider === 'dropbox' ? 'Dropbox Account' : 'OneDrive Account'),
          accountEmail: msg.accountEmail || '',
        };
        activeCloudSessions[provider] = session;
        resolve({ status: 'connected', session });
      } else {
        reject(new Error(msg.error || `Unable to connect ${provider}.`));
      }
    };

    window.addEventListener('message', handleMessage);

    closeCheckTimer = window.setInterval(() => {
      if (popup.closed && !settled) {
        if (closeCheckTimer !== null) {
          window.clearInterval(closeCheckTimer);
          closeCheckTimer = null;
        }
        // Allow brief grace window in case postMessage arrived immediately before closing
        postCloseTimeout = window.setTimeout(() => {
          if (!settled) {
            settled = true;
            cleanup();
            resolve({ status: 'cancelled' });
          }
        }, 700);
      }
    }, 450);
  });
}

export async function listCloudFiles(
  provider: CloudProviderId,
  params: { pathOrId?: string; query?: string }
): Promise<CloudFileItem[]> {
  const session = activeCloudSessions[provider];
  if (!session) {
    throw new CloudSessionExpiredError('Please connect your cloud account first.');
  }

  const searchParams = new URLSearchParams();
  if (params.query?.trim()) {
    searchParams.set('q', params.query.trim());
  } else if (params.pathOrId) {
    if (provider === 'dropbox') {
      searchParams.set('path', params.pathOrId);
    } else {
      searchParams.set('folderId', params.pathOrId);
    }
  }

  const url = `/api/cloud/${provider}/files${searchParams.toString() ? `?${searchParams.toString()}` : ''}`;
  const resp = await fetch(url, {
    headers: {
      Authorization: `Bearer ${session.sessionHandle}`,
    },
  });

  if (resp.status === 401) {
    clearActiveCloudSession(provider);
    throw new CloudSessionExpiredError('Cloud session expired. Please reconnect your account.');
  }

  const data = (await resp.json()) as { items?: CloudFileItem[]; error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Unable to load cloud files.');
  }
  return data.items || [];
}

export async function downloadCloudFile(
  provider: CloudProviderId,
  item: CloudFileItem,
  options: { accept: string; maxBytes: number }
): Promise<File> {
  const session = activeCloudSessions[provider];
  if (!session) {
    throw new CloudSessionExpiredError('Please connect your cloud account first.');
  }

  const resp = await fetch(`/api/cloud/${provider}/download`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.sessionHandle}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ pathOrId: item.pathOrId }),
  });

  if (resp.status === 401) {
    clearActiveCloudSession(provider);
    throw new CloudSessionExpiredError('Cloud session expired. Please reconnect your account.');
  }

  if (!resp.ok) {
    let errMsg = `Unable to download "${item.name}".`;
    try {
      const errData = (await resp.json()) as { error?: string };
      if (errData.error) errMsg = errData.error;
    } catch {
      // Ignore parse failure
    }
    throw new Error(errMsg);
  }

  const headerName = resp.headers.get('X-Cloud-File-Name');
  const fileName = headerName ? decodeURIComponent(headerName) : item.name;
  const blob = await resp.blob();

  if (blob.size === 0) {
    throw new Error(`"${fileName}" is empty (0 bytes).`);
  }
  if (blob.size > options.maxBytes) {
    throw new Error(`"${fileName}" exceeds your maximum file size limit.`);
  }

  const finalMime =
    blob.type && blob.type !== 'application/octet-stream'
      ? blob.type
      : item.mimeType || (fileName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');

  if (!isAcceptedFileName(fileName, finalMime, options.accept)) {
    throw new Error(`"${fileName}" does not match the accepted format (${options.accept}).`);
  }

  return new File([blob], fileName, { type: finalMime });
}

export async function disconnectCloudProvider(provider: CloudProviderId): Promise<void> {
  const session = activeCloudSessions[provider];
  clearActiveCloudSession(provider);
  if (!session) return;

  try {
    await fetch('/api/cloud/disconnect', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.sessionHandle}`,
      },
    });
  } catch {
    // Best-effort cleanup
  }
}
