import React, { useRef, useState } from 'react';
import { CheckCircle2, ExternalLink, FileText, Loader2, Trash2, Upload } from 'lucide-react';
import { PartnerDocumentRef } from '../../types/partnerOnboarding.ts';

interface PartnerDocumentUploaderProps {
  docKey: string;
  label: string;
  helperText: string;
  required?: boolean;
  value?: PartnerDocumentRef;
  onChange: (docKey: string, docRef: PartnerDocumentRef | undefined) => void;
}

const ACCEPTED_MIME_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5MB

export default function PartnerDocumentUploader({
  docKey,
  label,
  helperText,
  required = true,
  value,
  onChange,
}: PartnerDocumentUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
      setError('Only PDF, JPG, or PNG files are accepted.');
      e.target.value = '';
      return;
    }

    if (file.size > MAX_FILE_BYTES) {
      setError('File size must be under 5 MB.');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      const response = await fetch('/api/partner-onboarding/upload-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          docKey,
          label,
          fileName: file.name,
          mimeType: file.type,
          base64Data: dataUrl,
        }),
      });

      const payload = await response.json();
      if (!response.ok || !payload?.success || !payload?.document) {
        throw new Error(payload?.error || 'Upload failed. Please try again.');
      }

      onChange(docKey, payload.document as PartnerDocumentRef);
    } catch (err: any) {
      setError(err?.message || 'Unable to upload document.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const formatFileSize = (bytes: number) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 transition-colors">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-slate-900">
              {label}
              {required && <span className="text-rose-600 ml-0.5">*</span>}
            </span>
          </div>
          <p className="text-xs text-slate-500 leading-relaxed">{helperText}</p>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          onChange={handleFileSelected}
          className="hidden"
        />

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 hover:border-slate-400 disabled:opacity-50 transition cursor-pointer"
          >
            {uploading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700" />
                <span>Uploading...</span>
              </>
            ) : (
              <>
                <Upload className="w-3.5 h-3.5 text-blue-700" />
                <span>{value ? 'Replace File' : 'Upload PDF / Image'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {value && (
        <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="font-medium text-slate-800 truncate max-w-[220px] sm:max-w-[340px]" title={value.fileName}>
              {value.fileName}
            </span>
            <span className="text-slate-400 font-mono tabular-nums">
              · {formatFileSize(value.sizeBytes)}
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <a
              href={value.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-blue-700 hover:text-blue-800 font-semibold"
            >
              <span>Preview</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <button
              type="button"
              onClick={() => onChange(docKey, undefined)}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="mt-2.5 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
    </div>
  );
}
