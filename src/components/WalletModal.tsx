import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Ticket,
  ShieldCheck,
  QrCode,
  Calendar,
  MapPin,
  Trash2,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Lock,
  Download,
} from 'lucide-react';
import QRCode from 'qrcode';
import type { Booking, ChildProfile } from '../types.ts';
import { downloadScannablePassPdf, type ScannablePassPdfOptions } from '../utils/ticketPdf.ts';
import {
  fetchGoogleWalletStatus,
  fetchGoogleWalletPasses,
  removeGoogleWalletPass,
  getCachedGoogleWalletPasses,
  type GoogleWalletPassRecord,
  type GoogleWalletStatus,
} from '../utils/googleWallet.ts';
import { AddToGoogleWalletButton, GoogleWalletMark } from './wallet/AddToGoogleWalletButton.tsx';

interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBalanceUpdated?: (newBalance: number) => void;
  initialAction?: 'deposit' | 'withdraw' | 'view' | 'balance';
  userProfile?: ChildProfile | null;
  bookingsList?: Booking[];
}

export default function WalletModal({
  isOpen,
  onClose,
  userProfile,
  bookingsList = [],
}: WalletModalProps) {
  const [activeTab, setActiveTab] = useState<'passes' | 'family' | 'status'>('passes');
  const [walletStatus, setWalletStatus] = useState<GoogleWalletStatus | null>(null);
  const [savedPasses, setSavedPasses] = useState<GoogleWalletPassRecord[]>(() =>
    getCachedGoogleWalletPasses()
  );
  const [loading, setLoading] = useState(false);
  const [familyQrUrl, setFamilyQrUrl] = useState<string>('');
  const [selectedPassQr, setSelectedPassQr] = useState<{
    pass: GoogleWalletPassRecord;
    qrUrl: string;
  } | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [downloadingPdfId, setDownloadingPdfId] = useState<string | null>(null);

  const memberCode = useMemo(() => {
    const rawId = userProfile?.id || 'FAMILY';
    return `VRN-FAM-${rawId.replace(/[^A-Za-z0-9]/g, '').slice(-6).toUpperCase() || '001024'}`;
  }, [userProfile?.id]);

  const parentDisplayName = userProfile?.parentName || 'Vernunt Parent';
  const localityDisplay = userProfile?.neighbourhood || 'Bengaluru';
  const verificationBadge =
    userProfile?.aadhaarVerified || userProfile?.verificationStatus === 'VERIFIED'
      ? 'Aadhaar Verified Guardian'
      : 'Parent Account';

  const eventBookings = useMemo(
    () => (bookingsList || []).filter((b) => b.type === 'EventTicket' || !b.type),
    [bookingsList]
  );

  const loadWalletData = async () => {
    setLoading(true);
    try {
      const [statusRes, passesRes] = await Promise.all([
        fetchGoogleWalletStatus().catch(() => null),
        fetchGoogleWalletPasses(userProfile?.id).catch(() => null),
      ]);
      if (statusRes) setWalletStatus(statusRes);
      if (passesRes?.passes) setSavedPasses(passesRes.passes);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setFeedback(null);
    loadWalletData();
  }, [isOpen, userProfile?.id]);

  useEffect(() => {
    if (!isOpen) return;
    const payload = JSON.stringify({
      type: 'VERNUNT_FAMILY_PASS',
      memberCode,
      parentName: parentDisplayName,
      locality: localityDisplay,
      badge: verificationBadge,
    });
    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then(setFamilyQrUrl)
      .catch(() => {});
  }, [isOpen, memberCode, parentDisplayName, localityDisplay, verificationBadge]);

  if (!isOpen) return null;

  const handleInspectPassQr = async (pass: GoogleWalletPassRecord) => {
    try {
      const qrUrl = await QRCode.toDataURL(pass.qrValue || pass.ticketNumber, {
        width: 260,
        margin: 1,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      setSelectedPassQr({ pass, qrUrl });
    } catch {
      setFeedback({ type: 'error', text: 'Could not render QR code for this pass.' });
    }
  };

  const handleRemovePass = async (passId: string) => {
    try {
      await removeGoogleWalletPass(passId, userProfile?.id);
      setSavedPasses((prev) => prev.filter((p) => p.id !== passId));
      if (selectedPassQr?.pass.id === passId) setSelectedPassQr(null);
      setFeedback({ type: 'success', text: 'Pass removed from your Google Wallet sync list.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'Could not remove pass.' });
    }
  };

  const handlePassSaved = (record: GoogleWalletPassRecord) => {
    setSavedPasses((prev) => [
      record,
      ...prev.filter((p) => p.id !== record.id && p.ticketNumber !== record.ticketNumber),
    ]);
  };

  const handleDownloadPdfPass = async (opts: ScannablePassPdfOptions) => {
    setDownloadingPdfId(opts.passId);
    setFeedback(null);
    try {
      const fileName = await downloadScannablePassPdf(opts);
      setFeedback({
        type: 'success',
        text: `Scannable PDF pass downloaded (${fileName}). Ready for QR gate scanning.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'Could not generate scannable PDF pass.',
      });
    } finally {
      setDownloadingPdfId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md overflow-y-auto animate-fade-in"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-950 p-5 text-white flex items-center justify-between shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center shrink-0">
              <GoogleWalletMark className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-300">
                  Google Wallet Integration
                </span>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    walletStatus?.configured
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                      : 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                  }`}
                >
                  {walletStatus?.configured ? 'Live Issuer Ready' : 'Ready for Issuer Key'}
                </span>
              </div>
              <h3 className="text-lg font-bold text-white leading-tight mt-0.5">
                Google Wallet Passes
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={loadWalletData}
              disabled={loading}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              title="Refresh Google Wallet passes"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              aria-label="Close Google Wallet"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('passes')}
            className={`flex-1 py-3 text-center transition flex items-center justify-center gap-1.5 cursor-pointer border-b-2 ${
              activeTab === 'passes'
                ? 'border-slate-950 text-slate-950 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Ticket className="w-3.5 h-3.5" />
            <span>Event Passes ({eventBookings.length + savedPasses.filter((p) => p.kind === 'event_ticket').length > 0 ? Math.max(eventBookings.length, savedPasses.filter((p) => p.kind === 'event_ticket').length) : 0})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('family')}
            className={`flex-1 py-3 text-center transition flex items-center justify-center gap-1.5 cursor-pointer border-b-2 ${
              activeTab === 'family'
                ? 'border-slate-950 text-slate-950 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
            <span>Family Pass</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('status')}
            className={`flex-1 py-3 text-center transition flex items-center justify-center gap-1.5 cursor-pointer border-b-2 ${
              activeTab === 'status'
                ? 'border-slate-950 text-slate-950 font-bold bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <QrCode className="w-3.5 h-3.5 text-blue-600" />
            <span>Saved ({savedPasses.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {feedback && (
            <div
              className={`p-3 rounded-xl border text-xs font-medium flex items-center justify-between gap-2 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              <span className="flex items-center gap-2">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                )}
                {feedback.text}
              </span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="text-slate-500 hover:text-slate-800 font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>
          )}

          {/* TAB 1: EVENT PASSES */}
          {activeTab === 'passes' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-start gap-3">
                <GoogleWalletMark className="w-7 h-7 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="font-bold text-slate-900 text-sm">
                    Exclusive Google Wallet Pass Support
                  </h4>
                  <p className="text-slate-600 leading-relaxed text-[11.5px]">
                    Vernunt supports <strong>Google Wallet</strong> and <strong>scannable PDF passes</strong> for digital event tickets and family member passes—zero stored-value balance fees and zero third-party wallets. Save to Google Wallet or download a high-resolution QR PDF ready for venue scanning.
                  </p>
                </div>
              </div>

              {eventBookings.length === 0 ? (
                <div className="p-6 text-center bg-white rounded-2xl border border-dashed border-slate-300 space-y-2">
                  <Ticket className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="font-bold text-slate-800 text-sm">No Booked Event Passes Yet</p>
                  <p className="text-slate-500 text-xs max-w-sm mx-auto">
                    Book any kids workshop, weekend camp, or neighborhood event in Vernunt and tap <strong>Add to Google Wallet</strong> right from your ticket pass.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {eventBookings.map((booking) => {
                    const ticketNumber =
                      booking.ticketNumber || `VERN-EVT-${booking.id.slice(-6).toUpperCase()}`;
                    return (
                      <div
                        key={booking.id}
                        className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-mono font-bold text-slate-500 uppercase">
                              {ticketNumber}
                            </span>
                            <h5 className="font-bold text-slate-900 text-sm truncate">
                              {booking.itemTitle}
                            </h5>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 mt-1">
                              <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-slate-400" />
                                {booking.dateStr}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-slate-400" />
                                {booking.eventVenue || 'Event Venue'}
                              </span>
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            Confirmed
                          </span>
                        </div>

                        <div className="space-y-2">
                          <AddToGoogleWalletButton
                            kind="event_ticket"
                            compact
                            payload={{
                              userId: userProfile?.id,
                              ticketNumber,
                              eventTitle: booking.itemTitle,
                              attendeeName: booking.childName || booking.buyerName,
                              parentName: booking.buyerName,
                              venue: booking.eventVenue || 'Vernunt Event Venue',
                              eventDate: booking.dateStr,
                              eventTime: booking.timeSelected || 'Scheduled',
                              tierName: booking.ticketTierName || 'Standard Admission',
                              qrPayload: booking.qrPayload || ticketNumber,
                            }}
                            onSaved={handlePassSaved}
                          />

                          <button
                            type="button"
                            disabled={downloadingPdfId === ticketNumber}
                            onClick={() =>
                              handleDownloadPdfPass({
                                kind: 'event_ticket',
                                passId: ticketNumber,
                                title: booking.itemTitle,
                                subtitle: `${booking.ticketTierName || 'Standard Admission'} · ${booking.dateStr}`,
                                holderName: booking.childName || booking.buyerName,
                                parentName: booking.buyerName,
                                date: booking.dateStr,
                                time: booking.timeSelected || 'Scheduled',
                                venue: booking.eventVenue || 'Vernunt Event Venue',
                                tierName: booking.ticketTierName || 'Standard Admission',
                                qrValue: booking.qrPayload || ticketNumber,
                              })
                            }
                            className="w-full py-2 px-3 rounded-full bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                          >
                            <Download className="w-3.5 h-3.5 text-slate-700" />
                            <span>
                              {downloadingPdfId === ticketNumber
                                ? 'Generating Scannable PDF...'
                                : 'Download Scannable PDF Pass'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: VERIFIED FAMILY PASS */}
          {activeTab === 'family' && (
            <div className="space-y-4">
              {/* Google Wallet Card Visual Preview */}
              <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 text-white p-5 border border-slate-700 shadow-lg space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <GoogleWalletMark className="w-5 h-5" />
                    <span className="text-xs font-bold tracking-wide">Vernunt Family Pass</span>
                  </div>
                  <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                    {verificationBadge}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <p className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">
                      Guardian Holder
                    </p>
                    <h4 className="text-xl font-bold text-white truncate">{parentDisplayName}</h4>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300 pt-1">
                      <span>Area: <strong className="text-white">{localityDisplay}</strong></span>
                      <span className="font-mono">ID: <strong className="text-white">{memberCode}</strong></span>
                    </div>
                  </div>

                  {familyQrUrl && (
                    <div className="p-1.5 bg-white rounded-xl shrink-0">
                      <img
                        src={familyQrUrl}
                        alt="Vernunt Family Pass QR Code"
                        className="w-20 h-20 rounded-lg"
                      />
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-white/10 flex items-center justify-between text-[10.5px] text-slate-300">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-emerald-400" />
                    DPDP Child Shield Active (No child PII on pass)
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Sparkles className="w-3 h-3" />
                    Google Wallet Only
                  </span>
                </div>
              </div>

              <div className="space-y-2.5">
                <AddToGoogleWalletButton
                  kind="family_pass"
                  label="Add Family Pass to Google Wallet"
                  payload={{
                    userId: userProfile?.id,
                    parentName: parentDisplayName,
                    locality: localityDisplay,
                    verificationBadge,
                    memberCode,
                  }}
                  onSaved={handlePassSaved}
                />

                <button
                  type="button"
                  disabled={downloadingPdfId === memberCode}
                  onClick={() =>
                    handleDownloadPdfPass({
                      kind: 'family_pass',
                      passId: memberCode,
                      title: 'Vernunt Verified Family Pass',
                      subtitle: `${verificationBadge} · ${localityDisplay}`,
                      holderName: parentDisplayName,
                      locality: localityDisplay,
                      verificationBadge,
                      qrValue: JSON.stringify({
                        type: 'VERNUNT_FAMILY_PASS',
                        memberCode,
                        parentName: parentDisplayName,
                        locality: localityDisplay,
                        badge: verificationBadge,
                      }),
                    })
                  }
                  className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 font-semibold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4 text-slate-700" />
                  <span>
                    {downloadingPdfId === memberCode
                      ? 'Generating Scannable PDF...'
                      : 'Download Family Pass as Scannable PDF'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: SAVED GOOGLE WALLET PASSES & STATUS */}
          {activeTab === 'status' && (
            <div className="space-y-4">
              {/* Issuer Signing Status */}
              <div
                className={`p-4 rounded-2xl border space-y-2 ${
                  walletStatus?.configured
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    : 'bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs flex items-center gap-1.5">
                    {walletStatus?.configured ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-600" />
                    )}
                    Google Wallet Passes API Status
                  </span>
                  <span className="text-[10px] font-mono font-bold">
                    {walletStatus?.configured ? `Issuer ${walletStatus.issuerIdMasked}` : 'Signing Keys Pending'}
                  </span>
                </div>

                {walletStatus?.configured ? (
                  <p className="text-[11px] text-emerald-900 leading-relaxed">
                    RS256 service-account signing is active. Every pass generates a signed{' '}
                    <code className="font-mono">pay.google.com/gp/v/save</code> link for instant Google Wallet import.
                  </p>
                ) : (
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    To activate live one-tap Google Wallet app import, configure{' '}
                    <code className="font-mono text-slate-800">GOOGLE_WALLET_ISSUER_ID</code>,{' '}
                    <code className="font-mono text-slate-800">GOOGLE_WALLET_SERVICE_ACCOUNT_EMAIL</code>, and{' '}
                    <code className="font-mono text-slate-800">GOOGLE_WALLET_PRIVATE_KEY</code> in your server environment secrets (100% free via Google Pay &amp; Wallet Console).
                  </p>
                )}
              </div>

              {/* Selected Pass QR Lightbox */}
              {selectedPassQr && (
                <div className="p-4 rounded-2xl bg-white border-2 border-slate-900 text-center space-y-2">
                  <div className="flex items-center justify-between text-left">
                    <div>
                      <span className="text-[10px] font-mono text-slate-500 block">
                        {selectedPassQr.pass.ticketNumber}
                      </span>
                      <span className="font-bold text-slate-900 text-xs">
                        {selectedPassQr.pass.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPassQr(null)}
                      className="text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Close QR
                    </button>
                  </div>
                  <img
                    src={selectedPassQr.qrUrl}
                    alt="Pass QR Code"
                    className="w-44 h-44 mx-auto rounded-xl border border-slate-100 p-1"
                  />
                </div>
              )}

              {/* Saved Passes List */}
              {savedPasses.length === 0 ? (
                <div className="p-6 text-center bg-slate-50 rounded-2xl border border-slate-200 text-slate-500">
                  No Google Wallet passes generated yet. Add an Event Pass or your Family Pass from the tabs above.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {savedPasses.map((pass) => (
                    <div
                      key={pass.id}
                      className="p-3.5 rounded-2xl bg-white border border-slate-200 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[9.5px] uppercase">
                            {pass.kind === 'family_pass' ? 'Family Pass' : 'Event Ticket'}
                          </span>
                          <span className="font-mono text-[10px] text-slate-500 truncate">
                            {pass.ticketNumber}
                          </span>
                        </div>
                        <p className="font-bold text-slate-900 text-xs truncate mt-0.5">{pass.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">{pass.subtitle}</p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleInspectPassQr(pass)}
                          className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title="Show QR Code"
                        >
                          <QrCode className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={downloadingPdfId === pass.ticketNumber}
                          onClick={() =>
                            handleDownloadPdfPass({
                              kind: pass.kind,
                              passId: pass.ticketNumber,
                              title: pass.title,
                              subtitle: pass.subtitle,
                              holderName: pass.holderName,
                              date: pass.eventDate,
                              time: pass.eventTime,
                              venue: pass.venue,
                              locality: pass.locality,
                              tierName: pass.tierName,
                              verificationBadge: pass.verificationBadge,
                              qrValue: pass.qrValue || pass.ticketNumber,
                            })
                          }
                          className="p-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer disabled:opacity-60"
                          title="Download Scannable PDF Pass"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {pass.saveUrl && (
                          <a
                            href={pass.saveUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-xl bg-slate-950 hover:bg-black text-white"
                            title="Open in Google Wallet"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemovePass(pass.id)}
                          className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                          title="Remove Pass"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
