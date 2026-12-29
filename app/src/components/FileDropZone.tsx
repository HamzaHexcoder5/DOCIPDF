import React, { useEffect, useRef, useState } from 'react';
import { UploadCloud, FileText, Loader2 } from 'lucide-react';
import { createSamplePdfBytes, formatBytes } from '../utils/pdfEngine';
import { useApp } from '../context/AppContext';
import { isAcceptedFileName, pickFilesFromGoogleDrive, resumePendingGoogleDriveImport } from '../utils/cloudStorage';
import { GoogleDriveIcon } from './CloudIcons';
import { toUserFacingError } from '../utils/userFacingError';

interface FileDropZoneProps {
  onFilesSelected: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  label?: string;
  hint?: string;
  allowSamplePdf?: boolean;
  maxSizeMb?: number;
  /** Tighter padding/spacing for compact placements such as the hero launcher. */
  compact?: boolean;
}

export const FileDropZone: React.FC<FileDropZoneProps> = ({
  onFilesSelected,
  accept = 'application/pdf,.pdf',
  multiple = false,
  label,
  hint,
  allowSamplePdf = true,
  maxSizeMb,
  compact = false,
}) => {
  const { entitlement, t } = useApp();
  const effectiveMaxMb = maxSizeMb ?? entitlement.maxFileSizeMb;
  const effectiveLabel = label || t('dropzone.dragDrop');
  const effectiveHint =
    hint ||
    t('dropzone.maxSize', {
      accept: accept.includes('pdf') ? 'PDF' : accept,
      max: effectiveMaxMb,
    });

  const inputRef = useRef<HTMLInputElement | null>(null);
  const onFilesSelectedRef = useRef(onFilesSelected);
  onFilesSelectedRef.current = onFilesSelected;

  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [cloudBusyLabel, setCloudBusyLabel] = useState('');
  const [sampleBusy, setSampleBusy] = useState(false);

  const validateAndEmitFiles = (files: File[]) => {
    if (!files || files.length === 0) return;
    setError('');
    const maxBytes = effectiveMaxMb * 1024 * 1024;
    const valid: File[] = [];
    for (const f of files) {
      if (f.size === 0) {
        setError(`"${f.name}" is empty (0 bytes).`);
        return;
      }
      if (f.size > maxBytes) {
        setError(`${t('dropzone.tooLarge', { name: f.name, max: effectiveMaxMb })} (${formatBytes(f.size)})`);
        return;
      }
      if (!isAcceptedFileName(f.name, f.type || '', accept)) {
        setError(`"${f.name}" is not an accepted file format for this tool.`);
        return;
      }
      valid.push(f);
    }
    onFilesSelected(multiple ? valid : [valid[0]]);
  };

  const validateAndEmit = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    validateAndEmitFiles(Array.from(fileList));
  };

  const handleLoadSample = async () => {
    if (sampleBusy || isBusy) return;
    setError('');
    setSampleBusy(true);
    try {
      const bytes = await createSamplePdfBytes();
      const sampleFile = new File([new Uint8Array(bytes)], 'DociPDF_Sample_Report.pdf', {
        type: 'application/pdf',
      });
      validateAndEmitFiles([sampleFile]);
    } catch (err) {
      console.error('Sample PDF failed to load:', err);
      setError(
        toUserFacingError(
          err,
          'We could not prepare the sample PDF. Please upload a file from your device instead.'
        )
      );
    } finally {
      setSampleBusy(false);
    }
  };

  const handleGoogleDriveImport = async () => {
    if (isBusy || sampleBusy) return;
    setError('');
    setCloudBusyLabel('Connecting to Google Drive...');
    try {
      const imported = await pickFilesFromGoogleDrive({
        accept,
        multiple,
        maxBytes: effectiveMaxMb * 1024 * 1024,
        onTransferStart: (count) => {
          setCloudBusyLabel(
            count > 1
              ? `Importing ${count} files from Google Drive...`
              : 'Importing document from Google Drive...'
          );
        },
      });
      if (imported.length > 0) {
        validateAndEmitFiles(imported);
      }
    } catch (err) {
      const rawMsg = err instanceof Error ? err.message : '';
      // User closed the sign-in window on purpose — nothing to report.
      if (/popup-closed-by-user|cancelled-popup-request/i.test(rawMsg)) return;
      setError(
        toUserFacingError(
          err,
          'We could not open Google Drive. Check your connection and select Google Drive again.'
        )
      );
    } finally {
      setCloudBusyLabel('');
    }
  };

  // A Google Drive sign-in handed off to the full-window redirect flow comes
  // back to us here — finish it and open the picker with the stored request.
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const resumed = await resumePendingGoogleDriveImport();
        if (!active || !resumed) return;
        if (resumed.files.length > 0) {
          onFilesSelectedRef.current(
            multiple ? resumed.files : [resumed.files[0]]
          );
        } else if (resumed.message) {
          setError(resumed.message);
        }
      } catch (err) {
        if (!active) return;
        setError(
          toUserFacingError(
            err,
            'We could not finish the Google Drive connection. Please select Google Drive again.'
          )
        );
      } finally {
        if (active) setCloudBusyLabel('');
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isBusy = Boolean(cloudBusyLabel);

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          validateAndEmit(e.dataTransfer.files);
        }}
        className={`relative rounded-2xl border-2 border-dashed text-center transition-all duration-200 ${
          compact ? 'p-4 sm:p-5' : 'p-6 sm:p-9'
        } ${
          dragging
            ? 'border-[#FF5A0A] bg-[#E7B0DE]/20 scale-[1.01]'
            : 'border-[#400847]/20 bg-white hover:border-[#400847]/40'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(e) => {
            validateAndEmit(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
          aria-label={effectiveLabel}
        />

        <div
          className={`mx-auto rounded-2xl bg-[#E7B0DE]/35 text-[#400847] flex items-center justify-center ${
            compact ? 'w-11 h-11 mb-3' : 'w-14 h-14 mb-4'
          }`}
        >
          {isBusy || sampleBusy ? (
            <Loader2 className={`${compact ? 'w-5 h-5' : 'w-7 h-7'} animate-spin text-[#FF5A0A]`} />
          ) : (
            <UploadCloud className={compact ? 'w-5 h-5' : 'w-7 h-7'} />
          )}
        </div>

        <p
          className={`font-display font-semibold text-[#400847] ${
            compact ? 'text-sm sm:text-base' : 'text-base sm:text-lg'
          }`}
        >
          {effectiveLabel}
        </p>
        <p className="mt-1.5 text-sm text-[#5D4B61] max-w-md mx-auto">
          {isBusy
            ? cloudBusyLabel
            : sampleBusy
            ? 'Preparing the sample PDF…'
            : effectiveHint}
        </p>

        {/* Upload options: Device + Google Drive */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl mx-auto ${
            compact ? 'mt-4' : 'mt-6'
          }`}
        >
          <button
            type="button"
            disabled={isBusy || sampleBusy}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] disabled:opacity-60 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
          >
            <UploadCloud className="w-4 h-4 shrink-0" />
            <span>Upload from Device</span>
          </button>

          <button
            type="button"
            disabled={isBusy || sampleBusy}
            onClick={handleGoogleDriveImport}
            className="inline-flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl border border-[#400847]/20 bg-white hover:border-[#FF5A0A] hover:bg-[#E7B0DE]/15 disabled:opacity-60 text-[#400847] text-sm font-semibold transition-colors cursor-pointer"
          >
            <GoogleDriveIcon className="w-4 h-4 shrink-0" />
            <span>Google Drive</span>
          </button>

        </div>

        {allowSamplePdf && accept.includes('pdf') && (
          <div className={`flex justify-center ${compact ? 'mt-3' : 'mt-4'}`}>
            <button
              type="button"
              disabled={isBusy || sampleBusy}
              onClick={handleLoadSample}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#400847]/15 bg-[#FAF8FB] text-[#400847] hover:bg-[#E7B0DE]/25 disabled:opacity-60 text-xs font-semibold transition-colors cursor-pointer"
            >
              {sampleBusy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#FF5A0A]" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-[#FF5A0A]" />
              )}
              <span>{sampleBusy ? 'Preparing sample…' : 'Try Sample PDF'}</span>
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </div>
      )}


    </div>
  );
};
