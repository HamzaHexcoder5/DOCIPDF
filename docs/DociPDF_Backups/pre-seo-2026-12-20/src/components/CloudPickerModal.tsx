import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  FileText,
  Folder,
  Loader2,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { formatBytes } from '../utils/pdfEngine';
import {
  CloudAuthSession,
  CloudFileItem,
  CloudProviderId,
  CloudProviderStatus,
  CloudSessionExpiredError,
  disconnectCloudProvider,
  downloadCloudFile,
  getActiveCloudSession,
  isAcceptedFileName,
  listCloudFiles,
  startCloudOAuthPopup,
} from '../utils/cloudStorage';
import { DropboxIcon, OneDriveIcon } from './CloudIcons';

interface CloudPickerModalProps {
  isOpen: boolean;
  provider: CloudProviderId | null;
  accept: string;
  multiple: boolean;
  maxSizeMb: number;
  statusInfo: CloudProviderStatus | null;
  onClose: () => void;
  onFilesImported: (files: File[]) => void;
}

interface BreadcrumbNode {
  name: string;
  pathOrId: string;
}

const PROVIDER_META: Record<
  CloudProviderId,
  {
    label: string;
    portalHint: string;
    devCallback: string;
    sharedCallback: string;
  }
> = {
  dropbox: {
    label: 'Dropbox',
    portalHint: 'Dropbox App Console (OAuth 2 Redirect URIs)',
    devCallback: 'https://ais-dev-vurbmu32azswywgtk6tyjz-975713412635.asia-southeast1.run.app/auth/dropbox/callback',
    sharedCallback: 'https://ais-pre-vurbmu32azswywgtk6tyjz-975713412635.asia-southeast1.run.app/auth/dropbox/callback',
  },
  onedrive: {
    label: 'Microsoft OneDrive',
    portalHint: 'Microsoft Entra ID / Azure App Registration (Web Redirect URIs)',
    devCallback: 'https://ais-dev-vurbmu32azswywgtk6tyjz-975713412635.asia-southeast1.run.app/auth/onedrive/callback',
    sharedCallback: 'https://ais-pre-vurbmu32azswywgtk6tyjz-975713412635.asia-southeast1.run.app/auth/onedrive/callback',
  },
};

export const CloudPickerModal: React.FC<CloudPickerModalProps> = ({
  isOpen,
  provider,
  accept,
  multiple,
  maxSizeMb,
  statusInfo,
  onClose,
  onFilesImported,
}) => {
  const [session, setSession] = useState<CloudAuthSession | null>(null);
  const [unconfiguredState, setUnconfiguredState] = useState<{
    callbackUrl: string;
    requiredEnvVars: string[];
    error: string;
  } | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState<CloudFileItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [breadcrumbs, setBreadcrumbs] = useState<BreadcrumbNode[]>([{ name: 'Root', pathOrId: '' }]);
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');

  useEffect(() => {
    if (!isOpen || !provider) return;
    setError('');
    setSelectedIds([]);
    setItems([]);
    setSearchInput('');
    setActiveSearch('');
    setBreadcrumbs([{ name: 'Root', pathOrId: '' }]);

    const existingSession = getActiveCloudSession(provider);
    setSession(existingSession);

    if (statusInfo && !statusInfo.configured) {
      setUnconfiguredState({
        callbackUrl: statusInfo.callbackUrl,
        requiredEnvVars: statusInfo.requiredEnvVars,
        error: `${PROVIDER_META[provider].label} OAuth credentials are not configured on the server yet.`,
      });
    } else {
      setUnconfiguredState(null);
    }
  }, [isOpen, provider, statusInfo]);

  const currentFolderPathOrId = breadcrumbs[breadcrumbs.length - 1]?.pathOrId || '';

  const loadFolder = async (
    targetProvider: CloudProviderId,
    pathOrId: string,
    query: string
  ) => {
    setLoadingFiles(true);
    setError('');
    try {
      const list = await listCloudFiles(targetProvider, { pathOrId, query });
      setItems(list);
      setSelectedIds([]);
    } catch (err) {
      if (err instanceof CloudSessionExpiredError) {
        setSession(null);
      }
      setError(err instanceof Error ? err.message : 'Unable to load cloud files.');
    } finally {
      setLoadingFiles(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !provider || !session) return;
    void loadFolder(provider, currentFolderPathOrId, activeSearch);
  }, [isOpen, provider, session, currentFolderPathOrId, activeSearch]);

  if (!isOpen || !provider) return null;

  const meta = PROVIDER_META[provider];

  const handleConnect = async () => {
    setConnecting(true);
    setError('');
    try {
      const result = await startCloudOAuthPopup(provider);
      if (result.status === 'connected') {
        setSession(result.session);
        setUnconfiguredState(null);
      } else if (result.status === 'unconfigured') {
        setUnconfiguredState({
          callbackUrl: result.callbackUrl,
          requiredEnvVars: result.requiredEnvVars,
          error: result.error,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to sign in to ${meta.label}.`);
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    await disconnectCloudProvider(provider);
    setSession(null);
    setItems([]);
    setSelectedIds([]);
    setBreadcrumbs([{ name: 'Root', pathOrId: '' }]);
  };

  const handleOpenFolder = (folder: CloudFileItem) => {
    setActiveSearch('');
    setSearchInput('');
    setBreadcrumbs((prev) => [...prev, { name: folder.name, pathOrId: folder.pathOrId }]);
  };

  const handleBreadcrumbClick = (index: number) => {
    setActiveSearch('');
    setSearchInput('');
    setBreadcrumbs((prev) => prev.slice(0, index + 1));
  };

  const handleToggleSelect = (item: CloudFileItem) => {
    if (item.isFolder) {
      handleOpenFolder(item);
      return;
    }
    const accepted = isAcceptedFileName(item.name, item.mimeType || '', accept);
    if (!accepted) return;

    if (multiple) {
      setSelectedIds((prev) =>
        prev.includes(item.id) ? prev.filter((id) => id !== item.id) : [...prev, item.id]
      );
    } else {
      setSelectedIds([item.id]);
    }
  };

  const handleImportSelected = async () => {
    const selectedItems = items.filter((it) => !it.isFolder && selectedIds.includes(it.id));
    if (selectedItems.length === 0) return;

    setDownloading(true);
    setError('');
    try {
      const maxBytes = maxSizeMb * 1024 * 1024;
      const imported: File[] = [];
      for (const item of selectedItems) {
        const file = await downloadCloudFile(provider, item, { accept, maxBytes });
        imported.push(file);
      }
      onFilesImported(multiple ? imported : [imported[0]]);
      onClose();
    } catch (err) {
      if (err instanceof CloudSessionExpiredError) {
        setSession(null);
      }
      setError(err instanceof Error ? err.message : `Unable to import selected file from ${meta.label}.`);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopy = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedUrl(value);
      window.setTimeout(() => setCopiedUrl(''), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#400847]/45 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-picker-title"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-[#400847]/15 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#400847]/10 bg-[#FAF8FB]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white border border-[#400847]/10 flex items-center justify-center shadow-xs">
              {provider === 'dropbox' ? <DropboxIcon className="w-6 h-6" /> : <OneDriveIcon className="w-6 h-6" />}
            </div>
            <div>
              <h2 id="cloud-picker-title" className="text-base font-display font-bold text-[#400847]">
                Import from {meta.label}
              </h2>
              <p className="text-xs text-[#5D4B61]">
                {session
                  ? `Connected as ${session.accountName}${session.accountEmail ? ` (${session.accountEmail})` : ''}`
                  : 'Official OAuth file picker — read-only document import'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {session && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#400847]/15 text-xs font-medium text-[#400847] hover:bg-white cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Disconnect</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#5D4B61] hover:bg-[#400847]/10 hover:text-[#400847] cursor-pointer"
              aria-label="Close cloud picker"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}

          {unconfiguredState ? (
            <div className="rounded-2xl border border-[#400847]/15 bg-[#FAF8FB] p-5 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-[#E7B0DE]/40 text-[#400847] flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#400847]">
                    {meta.label} OAuth App Credentials Needed
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[#5D4B61]">
                    DociPDF&apos;s official {meta.label} integration is ready on the server, and becomes active as soon
                    as your {meta.label} app credentials are added in Environment Secrets. No fake files are shown.
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <p className="font-semibold text-[#400847]">1. Set these server environment variables:</p>
                <div className="flex flex-wrap gap-2">
                  {unconfiguredState.requiredEnvVars.map((envVar) => (
                    <code
                      key={envVar}
                      className="px-2.5 py-1 rounded-md bg-white border border-[#400847]/15 text-[#400847] font-mono"
                    >
                      {envVar}
                    </code>
                  ))}
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <p className="font-semibold text-[#400847]">2. Register both OAuth redirect URIs in {meta.portalHint}:</p>
                {[meta.devCallback, meta.sharedCallback].map((uri) => (
                  <div
                    key={uri}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white border border-[#400847]/15 px-3 py-2"
                  >
                    <code className="text-[11px] text-[#400847] break-all font-mono">{uri}</code>
                    <button
                      type="button"
                      onClick={() => handleCopy(uri)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#FAF8FB] hover:bg-[#E7B0DE]/30 text-[#400847] shrink-0 cursor-pointer"
                    >
                      {copiedUrl === uri ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUrl === uri ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : !session ? (
            <div className="py-8 px-4 text-center space-y-5">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-[#E7B0DE]/25 border border-[#400847]/10 flex items-center justify-center">
                {provider === 'dropbox' ? <DropboxIcon className="w-9 h-9" /> : <OneDriveIcon className="w-9 h-9" />}
              </div>
              <div className="max-w-md mx-auto space-y-2">
                <h3 className="text-lg font-display font-bold text-[#400847]">
                  Connect your {meta.label} account
                </h3>
                <p className="text-sm text-[#5D4B61]">
                  Sign in using {meta.label}&apos;s official OAuth screen. DociPDF only requests read-only permission to
                  browse and import your selected files—your password is never entered on DociPDF.
                </p>
              </div>
              <button
                type="button"
                onClick={handleConnect}
                disabled={connecting}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                {connecting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{connecting ? `Waiting for ${meta.label}...` : `Sign in with ${meta.label}`}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Search & Breadcrumb Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <nav className="flex items-center flex-wrap gap-1 text-xs text-[#5D4B61]" aria-label="Cloud folder path">
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={`${crumb.pathOrId}-${idx}`}>
                      {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#5D4B61]/60" />}
                      <button
                        type="button"
                        onClick={() => handleBreadcrumbClick(idx)}
                        className={`px-2 py-1 rounded-md cursor-pointer transition-colors ${
                          idx === breadcrumbs.length - 1
                            ? 'font-semibold text-[#400847] bg-[#E7B0DE]/30'
                            : 'hover:bg-[#FAF8FB] text-[#5D4B61]'
                        }`}
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  ))}
                </nav>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setActiveSearch(searchInput.trim());
                  }}
                  className="flex items-center gap-1.5"
                >
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#5D4B61] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder={`Search ${meta.label}...`}
                      className="pl-8 pr-3 py-1.5 rounded-lg border border-[#400847]/20 text-xs text-[#400847] focus:outline-none focus:border-[#FF5A0A]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => loadFolder(provider, currentFolderPathOrId, activeSearch)}
                    className="p-1.5 rounded-lg border border-[#400847]/15 text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
                    aria-label="Refresh folder"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingFiles ? 'animate-spin' : ''}`} />
                  </button>
                </form>
              </div>

              {/* File list */}
              <div className="rounded-xl border border-[#400847]/15 divide-y divide-[#400847]/10 max-h-72 overflow-y-auto bg-white">
                {loadingFiles ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-2 text-sm text-[#5D4B61]">
                    <Loader2 className="w-6 h-6 animate-spin text-[#FF5A0A]" />
                    <span>Loading files from {meta.label}...</span>
                  </div>
                ) : items.length === 0 ? (
                  <div className="py-10 text-center text-sm text-[#5D4B61]">
                    No files or folders found in this location.
                  </div>
                ) : (
                  items.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    const compatible = item.isFolder || isAcceptedFileName(item.name, item.mimeType || '', accept);
                    const oversized = !item.isFolder && item.size > maxSizeMb * 1024 * 1024;
                    const disabled = !item.isFolder && (!compatible || oversized);

                    return (
                      <button
                        key={item.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => handleToggleSelect(item)}
                        className={`w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors ${
                          disabled
                            ? 'opacity-50 cursor-not-allowed bg-[#FAF8FB]/50'
                            : isSelected
                            ? 'bg-[#E7B0DE]/25 cursor-pointer'
                            : 'hover:bg-[#FAF8FB] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {item.isFolder ? (
                            <Folder className="w-5 h-5 text-[#FF5A0A] shrink-0" />
                          ) : (
                            <FileText className="w-5 h-5 text-[#400847] shrink-0" />
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#400847] truncate">{item.name}</p>
                            <p className="text-[11px] text-[#5D4B61]">
                              {item.isFolder
                                ? 'Folder'
                                : oversized
                                ? `Too large (${formatBytes(item.size)} / ${maxSizeMb} MB max)`
                                : !compatible
                                ? 'Format not supported by this tool'
                                : formatBytes(item.size)}
                            </p>
                          </div>
                        </div>

                        {!item.isFolder && compatible && !oversized && (
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                              isSelected
                                ? 'bg-[#C83D00] border-[#C83D00] text-white'
                                : 'border-[#400847]/25 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="w-3.5 h-3.5" />}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[#400847]/10 bg-[#FAF8FB] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs text-[#5D4B61]">
            <ShieldCheck className="w-4 h-4 text-[#400847]" />
            <span>Session-only access — tokens are cleared when you disconnect or close this tab.</span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#400847]/20 text-xs font-semibold text-[#400847] hover:bg-white cursor-pointer"
            >
              Cancel
            </button>

            {session && !unconfiguredState && (
              <button
                type="button"
                disabled={selectedIds.length === 0 || downloading}
                onClick={handleImportSelected}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C83D00] hover:bg-[#A63200] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
              >
                {downloading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {downloading
                    ? 'Importing...'
                    : `Import ${selectedIds.length > 0 ? `(${selectedIds.length})` : 'Selected'}`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
