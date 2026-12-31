import React from 'react';
import {
  Building2,
  CheckCircle2,
  FileCheck2,
  FileText,
  ShieldCheck,
  Trash2,
  Upload,
  AlertCircle,
  Loader2,
  Eye,
} from 'lucide-react';
import {
  VENDOR_BUSINESS_ENTITY_OPTIONS,
  VENDOR_ENTITY_ONBOARDING_SPECS,
  normalizeBusinessEntityType,
  type UploadedKycDoc,
  type VendorBusinessEntityType,
} from '../../utils/vendorKycRequirements.ts';
import { uploadAndPersistKycDoc } from '../../utils/kycDocStorage.ts';

interface VendorEntityKycSectionProps {
  businessType: string;
  onBusinessTypeChange?: (next: VendorBusinessEntityType) => void;
  showEntitySelector?: boolean;
  statutoryValues: Record<string, string>;
  onStatutoryChange: (next: Record<string, string>) => void;
  uploadedDocs: Record<string, UploadedKycDoc>;
  onUploadedDocsChange: (next: Record<string, UploadedKycDoc>) => void;
  showStatutoryFields?: boolean;
  showDocuments?: boolean;
  validationError?: string;
}

export const VendorEntityKycSection: React.FC<VendorEntityKycSectionProps> = ({
  businessType,
  onBusinessTypeChange,
  showEntitySelector = true,
  statutoryValues,
  onStatutoryChange,
  uploadedDocs,
  onUploadedDocsChange,
  showStatutoryFields = true,
  showDocuments = true,
  validationError,
}) => {
  const [fileError, setFileError] = React.useState<string>('');
  const [uploadingDocId, setUploadingDocId] = React.useState<string | null>(null);
  const normalizedType = normalizeBusinessEntityType(businessType);
  const spec = VENDOR_ENTITY_ONBOARDING_SPECS[normalizedType];

  const requiredDocs = spec.requiredDocuments.filter((d) => d.required);
  const uploadedRequiredCount = requiredDocs.filter((d) => Boolean(uploadedDocs[d.id]?.fileName)).length;
  const allRequiredUploaded = uploadedRequiredCount === requiredDocs.length;

  const handleFileChange = (docId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFileError(`"${file.name}" is larger than 5 MB. Please upload a PDF, JPG, or PNG under 5 MB.`);
      e.target.value = '';
      return;
    }
    setFileError('');

    const sizeKB = Math.max(1, Math.round(file.size / 1024));
    const mimeType =
      file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
    const isPdf = mimeType.toLowerCase().includes('pdf') || file.name.toLowerCase().endsWith('.pdf');
    setUploadingDocId(docId);

    const reader = new FileReader();
    reader.onerror = () => {
      setUploadingDocId(null);
      setFileError(`Could not read "${file.name}". Please try selecting the file again.`);
    };
    reader.onload = async () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        setUploadingDocId(null);
        setFileError(`Could not read "${file.name}". Please try selecting the file again.`);
        return;
      }

      try {
        const persisted = await uploadAndPersistKycDoc({
          rawDataUrl,
          fileName: file.name,
          mimeType,
          docPrefix: `kyc_${docId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'doc'}`,
        });

        // Always store the durable fileUrl so admins can view PDFs & large images anytime.
        // Keep compact inline dataUrl only for small images (<= 180 KB) for instant thumbnails.
        const inlinePreview =
          !isPdf && persisted.previewUrl.startsWith('data:') && persisted.previewUrl.length <= 180_000
            ? persisted.previewUrl
            : persisted.docUrl.startsWith('data:') && persisted.docUrl.length <= 220_000
            ? persisted.docUrl
            : undefined;

        onUploadedDocsChange({
          ...uploadedDocs,
          [docId]: {
            fileName: file.name,
            fileSizeKB: sizeKB,
            uploadedAt: new Date().toISOString(),
            mimeType,
            docId: persisted.docId,
            fileUrl: persisted.docUrl,
            dataUrl: inlinePreview || (persisted.cloudBackedUp ? undefined : persisted.docUrl),
          },
        });
      } catch {
        // Fallback: retain inline dataUrl if small enough so user never loses their file silently
        if (rawDataUrl.length <= 580_000) {
          onUploadedDocsChange({
            ...uploadedDocs,
            [docId]: {
              fileName: file.name,
              fileSizeKB: sizeKB,
              uploadedAt: new Date().toISOString(),
              mimeType,
              fileUrl: rawDataUrl,
              dataUrl: rawDataUrl,
            },
          });
        } else {
          setFileError(`Upload failed for "${file.name}". Please check your connection and try again.`);
        }
      } finally {
        setUploadingDocId(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveDoc = (docId: string) => {
    const next = { ...uploadedDocs };
    delete next[docId];
    onUploadedDocsChange(next);
  };

  return (
    <div className="space-y-4">
      {/* 1. Legal Entity Constitution Selector */}
      {showEntitySelector && onBusinessTypeChange && (
        <div className="space-y-2">
          <label className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-teal-700" />
            <span>
              Business Legal Constitution <span className="text-rose-600">*</span>
            </span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {VENDOR_BUSINESS_ENTITY_OPTIONS.map((opt) => {
              const active = normalizedType === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onBusinessTypeChange(opt.value)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    active
                      ? 'bg-teal-50/70 border-teal-600 ring-1 ring-teal-600/20'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`text-xs font-bold ${active ? 'text-teal-900' : 'text-slate-900'}`}>
                      {opt.label}
                    </span>
                    {active && <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{opt.shortDesc}</p>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <strong className="text-slate-800">{spec.entityType} Requirements:</strong> {spec.summary}
          </p>
        </div>
      )}

      {/* 2. Dynamic Statutory / Registration Fields Based on Selected Entity */}
      {showStatutoryFields && (
        <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-200 pb-2">
            <h5 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-teal-700" />
              <span>Required Registration Numbers — {spec.entityType}</span>
            </h5>
            <span className="text-[11px] text-slate-500">All fields marked * are mandatory</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {spec.statutoryFields.map((field) => (
              <div key={field.key}>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {field.label} {field.required && <span className="text-rose-600">*</span>}
                </label>
                <input
                  type="text"
                  required={field.required}
                  maxLength={field.maxLength}
                  value={statutoryValues[field.key] || ''}
                  onChange={(e) => {
                    const nextVal = field.uppercase ? e.target.value.toUpperCase() : e.target.value;
                    onStatutoryChange({
                      ...statutoryValues,
                      [field.key]: nextVal,
                    });
                  }}
                  placeholder={field.placeholder}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-semibold text-slate-900 focus:border-teal-600 outline-hidden"
                />
                {field.helperText && (
                  <span className="text-[10px] text-slate-500 block mt-0.5">{field.helperText}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Dynamic Required KYC & Compliance Documents Checklist */}
      {showDocuments && (
        <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-100 pb-2.5">
            <div>
              <h5 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-teal-700" />
                <span>Required KYC &amp; Entity Documents — {spec.entityType}</span>
              </h5>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Upload clear PDF, JPG, or PNG copies (max 5 MB each). Document checklist updates automatically by entity type.
              </p>
              {fileError && (
                <p className="mt-1.5 text-[11px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{fileError}</span>
                </p>
              )}
            </div>
            <span
              className={`text-xs font-mono font-bold tabular-nums px-2.5 py-1 rounded-lg border ${
                allRequiredUploaded
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {uploadedRequiredCount} / {requiredDocs.length} Mandatory Uploaded
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {spec.requiredDocuments.map((doc) => {
              const uploaded = uploadedDocs[doc.id];
              return (
                <div
                  key={doc.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        {doc.label}
                        {doc.required && <span className="text-rose-600 ml-0.5">*</span>}
                      </span>
                      <span className="text-[10.5px] text-slate-500">
                        · {doc.required ? 'Mandatory' : 'Optional'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">{doc.description}</p>
                    {uploaded && (
                      <div className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold flex-wrap">
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate max-w-[240px]">{uploaded.fileName}</span>
                          <span className="text-slate-400 font-mono">({uploaded.fileSizeKB} KB)</span>
                        </span>
                        {(uploaded.fileUrl || uploaded.dataUrl) &&
                          (uploaded.fileUrl || uploaded.dataUrl) !== 'stored_on_verified_upload' && (
                            <span className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded inline-flex items-center gap-1">
                              <Eye className="w-2.5 h-2.5" />
                              Saved for Admin Review
                            </span>
                          )}
                      </div>
                    )}
                    {uploadingDocId === doc.id && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-teal-700 font-semibold">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Uploading securely to cloud storage...</span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <label
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                        uploadingDocId === doc.id
                          ? 'bg-teal-100 text-teal-700 border-teal-200 pointer-events-none opacity-80'
                          : uploaded
                          ? 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-300'
                          : 'bg-teal-700 hover:bg-teal-800 text-white border-teal-700'
                      }`}
                    >
                      {uploadingDocId === doc.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Upload className="w-3.5 h-3.5" />
                      )}
                      <span>{uploadingDocId === doc.id ? 'Uploading...' : uploaded ? 'Replace' : 'Upload File'}</span>
                      <input
                        type="file"
                        accept={doc.acceptedFormats}
                        onChange={(e) => handleFileChange(doc.id, e)}
                        className="hidden"
                        disabled={uploadingDocId === doc.id}
                      />
                    </label>
                    {uploaded && uploadingDocId !== doc.id && (
                      <button
                        type="button"
                        onClick={() => handleRemoveDoc(doc.id)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                        title="Remove uploaded file"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {validationError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{validationError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
