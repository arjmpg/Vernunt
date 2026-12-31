import React, { useState } from 'react';
import { Download, Eye, Scale, Store, ShieldCheck, FileText, CheckCircle2 } from 'lucide-react';
import type { ChildProfile } from '../../types.ts';
import {
  HOST_AGREEMENT_VERSION,
  HOST_COACHING_FIRST_MONTH_FEE_PERCENT,
  HOST_PLATFORM_FEE_GST_PERCENT,
  HOST_PLATFORM_FEE_PERCENT,
} from '../../data/hostAgreement.ts';
import { buildHostAgreementData, downloadHostAgreementPdf } from '../../utils/hostAgreementPdf.ts';
import { downloadVendorAgreementPdf } from '../../utils/vendorAgreementPdf.ts';
import {
  CURRENT_VENDOR_AGREEMENT_VERSION,
  STANDARD_VENDOR_COMMISSION_PERCENT,
  type VendorAgreementData,
} from '../../types/vendorAgreement.ts';
import { VERNUNT_SLA_DEFINITIONS } from '../../data/slaAgreements.ts';
import { downloadSlaAgreementPdf } from '../../utils/slaAgreementPdf.ts';
import HostEventAgreementModal from './HostEventAgreementModal.tsx';

interface AgreementsDownloadLibraryProps {
  userProfile?: ChildProfile | null;
  compact?: boolean;
}

/**
 * Reusable lifetime Agreements & PDF Downloads library.
 * Accessible to everyone (Hosts, Vendors, Parents, Specialists, and guests)
 * anytime throughout their lifetime with zero expiry and instant client-side PDF downloads.
 */
export const AgreementsDownloadLibrary: React.FC<AgreementsDownloadLibraryProps> = ({
  userProfile,
  compact = false,
}) => {
  const [showHostModal, setShowHostModal] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);

  const profileAny = userProfile as any;
  const hostEntityType =
    profileAny?.businessType || userProfile?.hostingEntityType || 'Individual';
  const hostAgreementId = profileAny?.hostAgreementId;
  const hostAcceptanceHash = profileAny?.hostAgreementHash;
  const hostAcceptedAt = profileAny?.hostAgreementAcceptedAt || userProfile?.slaAcceptedAt;
  const hasSignedHost = Boolean(
    profileAny?.hostAgreementAccepted ||
      (userProfile?.userRole === 'Event Organizer' && userProfile?.slaAccepted)
  );

  const handleDownloadHostPdf = async () => {
    setDownloadingKey('host');
    try {
      const agr = buildHostAgreementData({
        hostName: userProfile?.parentName || 'Event / Class / Court Host',
        organizationName: userProfile?.companyName || userProfile?.parentName || 'Vernunt Host Copy',
        entityType: hostEntityType,
        category: userProfile?.hostCategory || 'Events, Activities, Courts & Classes',
        email: userProfile?.email || 'support@vernunt.com',
        phone: userProfile?.phoneNumber || '',
        address: userProfile?.location?.address || '',
        taxOrRegNumber: userProfile?.companyRegNumber || '',
        acceptedAt: hostAcceptedAt,
        agreementId: hostAgreementId,
        acceptanceHash: hostAcceptanceHash,
      });
      await downloadHostAgreementPdf(agr);
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadVendorPdf = async () => {
    setDownloadingKey('vendor');
    try {
      const acceptedAt = userProfile?.slaAcceptedAt || new Date().toISOString();
      const vendorAgreementData: VendorAgreementData = {
        agreementId: `VRN-VEND-${CURRENT_VENDOR_AGREEMENT_VERSION}`,
        vendorId: userProfile?.id || 'public-reference',
        storeName: userProfile?.companyName || userProfile?.parentName || 'Vernunt Marketplace Seller',
        ownerName: userProfile?.parentName || 'Authorized Seller Signatory',
        email: userProfile?.email || 'support@vernunt.com',
        phone: userProfile?.phoneNumber || '',
        businessType: profileAny?.businessType || 'Sole Proprietorship',
        commissionPercent: STANDARD_VENDOR_COMMISSION_PERCENT,
        commissionTerms: `Standard ${STANDARD_VENDOR_COMMISSION_PERCENT}% marketplace commission plus applicable GST and statutory deductions.`,
        acceptedAt,
        acceptanceHash: hostAcceptanceHash || 'VERNUNT-LIFETIME-REFERENCE-COPY',
        version: CURRENT_VENDOR_AGREEMENT_VERSION,
      };
      await downloadVendorAgreementPdf(vendorAgreementData);
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleDownloadSlaPdf = async (slaKey: string) => {
    setDownloadingKey(`sla_${slaKey}`);
    try {
      const sla = VERNUNT_SLA_DEFINITIONS[slaKey];
      if (!sla) return;
      await downloadSlaAgreementPdf(sla, {
        name: userProfile?.parentName || undefined,
        email: userProfile?.email || undefined,
        role: userProfile?.userRole || sla.role,
        entityType: profileAny?.businessType || undefined,
        acceptedAt: userProfile?.slaAccepted ? userProfile?.slaAcceptedAt : undefined,
        version: userProfile?.slaVersion || '2026-v2.1',
      });
    } finally {
      setDownloadingKey(null);
    }
  };

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      <div className="p-3.5 rounded-2xl bg-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Scale className="w-5 h-5 text-amber-400 shrink-0" />
          <div>
            <h3 className="text-xs sm:text-sm font-black tracking-tight">
              Lifetime Agreements &amp; PDF Downloads
            </h3>
            <p className="text-[11px] text-slate-300">
              Available anytime for everyone — view full terms or download your PDF copy anytime with no expiry.
            </p>
          </div>
        </div>
        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold">
          Lifetime Access
        </span>
      </div>

      {/* Host Master Agreement Card */}
      <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-black text-xs text-slate-900">
              Events, Activities, Sports Courts &amp; Coaching Host Master Agreement
            </span>
            <span className="px-1.5 py-0.5 rounded bg-amber-200/80 text-amber-950 text-[10px] font-bold">
              {HOST_AGREEMENT_VERSION}
            </span>
            {hasSignedHost && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                <CheckCircle2 className="w-3 h-3" /> Accepted
              </span>
            )}
          </div>
          <p className="text-[11px] text-slate-700 leading-snug">
            Flat {HOST_PLATFORM_FEE_PERCENT}% + {HOST_PLATFORM_FEE_GST_PERCENT}% GST (events/courts) •{' '}
            {HOST_COACHING_FIRST_MONTH_FEE_PERCENT}% on 1st month&apos;s fees + {HOST_PLATFORM_FEE_GST_PERCENT}% GST (coaching classes) •
            Includes all applicable Indian Acts, DPDP/CERT-In/Aadhaar data protection, and Quick Charges Overview on the last page.
          </p>
          {hostAgreementId && (
            <p className="text-[10px] font-mono text-amber-900">
              Ref: {hostAgreementId} • Entity: {hostEntityType}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowHostModal(true)}
            className="px-3 py-2 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>View</span>
          </button>
          <button
            type="button"
            disabled={downloadingKey === 'host'}
            onClick={handleDownloadHostPdf}
            className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{downloadingKey === 'host' ? 'Preparing...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* Vendor / Seller Agreement Card */}
      <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <Store className="w-3.5 h-3.5 text-teal-700 shrink-0" />
            <span className="font-black text-xs text-slate-900">
              Marketplace Vendor / Seller Master Agreement
            </span>
            <span className="px-1.5 py-0.5 rounded bg-teal-200/80 text-teal-950 text-[10px] font-bold">
              {CURRENT_VENDOR_AGREEMENT_VERSION}
            </span>
          </div>
          <p className="text-[11px] text-slate-700 leading-snug">
            Standard {STANDARD_VENDOR_COMMISSION_PERCENT}% commission, seller indemnity, shipping/returns, GST/TCS/TDS, and consumer protection rules.
          </p>
        </div>
        <button
          type="button"
          disabled={downloadingKey === 'vendor'}
          onClick={handleDownloadVendorPdf}
          className="px-3 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{downloadingKey === 'vendor' ? 'Preparing...' : 'Download PDF'}</span>
        </button>
      </div>

      {/* Role SLAs Grid (Parent, Daycare, Specialist, Creator Ambassador, Event Organizer) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {Object.entries(VERNUNT_SLA_DEFINITIONS).map(([key, sla]) => (
          <div
            key={key}
            className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {key === 'Parent' ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                )}
                <span className="text-[11.5px] font-bold text-slate-900 truncate">
                  {sla.title}
                </span>
              </div>
              <span className="text-[10px] text-slate-500 block truncate mt-0.5">
                {sla.role}
              </span>
            </div>
            <button
              type="button"
              disabled={downloadingKey === `sla_${key}`}
              onClick={() => handleDownloadSlaPdf(key)}
              className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-lg text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3 h-3" />
              <span>{downloadingKey === `sla_${key}` ? '...' : 'PDF'}</span>
            </button>
          </div>
        ))}
      </div>

      <HostEventAgreementModal
        isOpen={showHostModal}
        onClose={() => setShowHostModal(false)}
        isAccepted={hasSignedHost}
        hostName={userProfile?.parentName || 'Host Signatory'}
        organizationName={userProfile?.companyName || userProfile?.parentName || 'Vernunt Host Copy'}
        entityType={hostEntityType}
        category={userProfile?.hostCategory || 'Events, Activities, Courts & Classes'}
        email={userProfile?.email || ''}
        phone={userProfile?.phoneNumber || ''}
        address={userProfile?.location?.address || ''}
        taxOrRegNumber={userProfile?.companyRegNumber || ''}
        acceptedAt={hostAcceptedAt}
        agreementId={hostAgreementId}
        acceptanceHash={hostAcceptanceHash}
      />
    </div>
  );
};

export default AgreementsDownloadLibrary;
