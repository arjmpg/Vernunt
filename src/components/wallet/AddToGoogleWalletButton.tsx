import React, { useState } from 'react';
import { ExternalLink, CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import {
  createGoogleWalletEventTicketPass,
  createGoogleWalletFamilyPass,
  type CreateEventTicketPassInput,
  type CreateFamilyPassInput,
  type GoogleWalletPassRecord,
} from '../../utils/googleWallet.ts';

export const GoogleWalletMark: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="2" y="4" width="20" height="5" rx="2.5" fill="#4285F4" />
    <rect x="2" y="7.5" width="20" height="5" rx="2.5" fill="#34A853" />
    <rect x="2" y="11" width="20" height="5" rx="2.5" fill="#FBBC04" />
    <path
      d="M2 14.5A2.5 2.5 0 0 1 4.5 12h15A2.5 2.5 0 0 1 22 14.5v3A2.5 2.5 0 0 1 19.5 20h-15A2.5 2.5 0 0 1 2 17.5v-3Z"
      fill="#EA4335"
    />
    <path
      d="M2 15.5h5.2c1.2 0 2.1.7 2.8 1.5.5.6 1.2 1 2 1s1.5-.4 2-1c.7-.8 1.6-1.5 2.8-1.5H22v2A2.5 2.5 0 0 1 19.5 20h-15A2.5 2.5 0 0 1 2 17.5v-2Z"
      fill="#ffffff"
      fillOpacity="0.22"
    />
  </svg>
);

type AddToGoogleWalletButtonProps =
  | {
      kind: 'event_ticket';
      payload: CreateEventTicketPassInput;
      label?: string;
      compact?: boolean;
      className?: string;
      onSaved?: (record: GoogleWalletPassRecord) => void;
    }
  | {
      kind: 'family_pass';
      payload: CreateFamilyPassInput;
      label?: string;
      compact?: boolean;
      className?: string;
      onSaved?: (record: GoogleWalletPassRecord) => void;
    };

export const AddToGoogleWalletButton: React.FC<AddToGoogleWalletButtonProps> = ({
  kind,
  payload,
  label = 'Add to Google Wallet',
  compact = false,
  className,
  onSaved,
}) => {
  const [loading, setLoading] = useState(false);
  const [saveUrl, setSaveUrl] = useState<string | null>(null);
  const [statusNote, setStatusNote] = useState<{
    type: 'ready' | 'pending_config' | 'error';
    text: string;
  } | null>(null);

  const handleGeneratePass = async () => {
    if (loading) return;
    setLoading(true);
    setStatusNote(null);

    try {
      const res =
        kind === 'event_ticket'
          ? await createGoogleWalletEventTicketPass(payload)
          : await createGoogleWalletFamilyPass(payload);

      if (onSaved && res.passRecord) {
        onSaved(res.passRecord);
      }

      if (res.configured && res.saveUrl) {
        setSaveUrl(res.saveUrl);
        setStatusNote({
          type: 'ready',
          text: 'Signed Google Wallet pass ready. Tap below to save it into Google Wallet.',
        });
      } else {
        setSaveUrl(null);
        setStatusNote({
          type: 'pending_config',
          text:
            'Pass prepared and saved in your Google Wallet Hub. To enable one-tap Google Wallet app import, add GOOGLE_WALLET_ISSUER_ID, GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL, and GOOGLE_WALLET_PRIVATE_KEY in server secrets.',
        });
      }
    } catch (err: any) {
      setStatusNote({
        type: 'error',
        text: err?.message || 'Could not prepare Google Wallet pass. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-2 w-full">
      {saveUrl ? (
        <a
          href={saveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={
            className ||
            `w-full ${compact ? 'py-2 px-3 text-xs' : 'py-2.5 px-4 text-xs'} rounded-full bg-slate-950 hover:bg-black text-white font-semibold border border-slate-700 shadow-sm flex items-center justify-center gap-2 transition`
          }
        >
          <GoogleWalletMark className={compact ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
          <span>Open in Google Wallet</span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-300 shrink-0" />
        </a>
      ) : (
        <button
          type="button"
          disabled={loading}
          onClick={handleGeneratePass}
          className={
            className ||
            `w-full ${compact ? 'py-2 px-3 text-xs' : 'py-2.5 px-4 text-xs'} rounded-full bg-slate-950 hover:bg-black text-white font-semibold border border-slate-700 shadow-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60`
          }
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>Preparing Google Wallet Pass...</span>
            </>
          ) : (
            <>
              <GoogleWalletMark className={compact ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
              <span>{label}</span>
            </>
          )}
        </button>
      )}

      {statusNote && (
        <div
          className={`p-2.5 rounded-xl text-[11px] leading-snug flex items-start gap-2 ${
            statusNote.type === 'ready'
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
              : statusNote.type === 'pending_config'
                ? 'bg-slate-100 border border-slate-200 text-slate-700'
                : 'bg-rose-50 border border-rose-200 text-rose-900'
          }`}
        >
          {statusNote.type === 'ready' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle
              className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                statusNote.type === 'error' ? 'text-rose-600' : 'text-slate-500'
              }`}
            />
          )}
          <span>{statusNote.text}</span>
        </div>
      )}
    </div>
  );
};

export default AddToGoogleWalletButton;
