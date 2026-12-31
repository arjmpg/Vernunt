import React, { useMemo, useState } from 'react';
import {
  X,
  Scale,
  ShieldCheck,
  CheckCircle2,
  Download,
  FileText,
  Percent,
  Bell,
  BookOpen,
  Printer,
  Mail,
} from 'lucide-react';
import VernuntLogo from '../VernuntLogo.tsx';
import {
  HOST_AGREEMENT_APPLICABLE_ACTS,
  HOST_AGREEMENT_EFFECTIVE_DATE,
  HOST_AGREEMENT_SECTIONS,
  HOST_AGREEMENT_VERSION,
  HOST_COACHING_FIRST_MONTH_FEE_PERCENT,
  HOST_PLATFORM_FEE_GST_PERCENT,
  HOST_PLATFORM_FEE_PERCENT,
  type HostAgreementData,
} from '../../data/hostAgreement.ts';
import { buildHostAgreementData, downloadHostAgreementPdf } from '../../utils/hostAgreementPdf.ts';

interface HostEventAgreementModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAccept?: (agreementData: HostAgreementData) => void;
  isAccepted?: boolean;
  hostName?: string;
  organizationName?: string;
  entityType?: string;
  category?: string;
  email?: string;
  phone?: string;
  address?: string;
  taxOrRegNumber?: string;
  acceptedAt?: string;
  agreementId?: string;
  acceptanceHash?: string;
}

export const HostEventAgreementModal: React.FC<HostEventAgreementModalProps> = ({
  isOpen,
  onClose,
  onAccept,
  isAccepted = false,
  hostName = 'Host Signatory',
  organizationName = '',
  entityType = 'Individual',
  category = 'Events, Activities & Classes',
  email = '',
  phone = '',
  address = '',
  taxOrRegNumber = '',
  acceptedAt,
  agreementId,
  acceptanceHash,
}) => {
  const [activeTab, setActiveTab] = useState<'full' | 'acts' | 'summary'>('full');
  const [confirmChecked, setConfirmChecked] = useState<boolean>(isAccepted);
  const [downloading, setDownloading] = useState<boolean>(false);

  const agreementPreview = useMemo(
    () =>
      buildHostAgreementData({
        hostName: hostName || 'Host Signatory',
        organizationName: organizationName || hostName || 'Event Host',
        entityType,
        category,
        email: email || 'host@example.com',
        phone,
        address,
        taxOrRegNumber,
        acceptedAt,
        agreementId,
        acceptanceHash,
      }),
    [hostName, organizationName, entityType, category, email, phone, address, taxOrRegNumber, acceptedAt, agreementId, acceptanceHash]
  );

  if (!isOpen) return null;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadHostAgreementPdf(agreementPreview);
    } catch (err) {
      console.error('[HostEventAgreementModal] PDF download error:', err);
    } finally {
      setDownloading(false);
    }
  };

  const handleConfirmAccept = () => {
    if (!confirmChecked) return;
    const signedData = buildHostAgreementData({
      hostName: hostName || 'Host Signatory',
      organizationName: organizationName || hostName || 'Event Host',
      entityType,
      category,
      email: email || '',
      phone,
      address,
      taxOrRegNumber,
      acceptedAt: new Date().toISOString(),
    });
    onAccept?.(signedData);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[99999] bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto font-sans"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col max-h-[92vh] overflow-hidden text-left"
      >
        {/* Header */}
        <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-indigo-950 text-white flex items-start justify-between gap-3 shrink-0 border-b border-slate-800">
          <div className="flex items-start gap-3 min-w-0">
            <div className="bg-white p-1 rounded-xl shrink-0">
              <VernuntLogo size="xs" animated={false} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-widest text-amber-400">
                  Vernunt Ventures LLP • Legal Agreement
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-[9.5px] font-bold">
                  {HOST_AGREEMENT_VERSION}
                </span>
                <span className="text-[10px] text-slate-300">
                  Effective {HOST_AGREEMENT_EFFECTIVE_DATE}
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-1.5 mt-0.5 leading-snug">
                <Scale className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Events, Activities &amp; Classes Host Master Agreement</span>
              </h2>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-xl text-[11px] font-bold cursor-pointer disabled:opacity-50"
              title="Download Agreement PDF"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Preparing...' : 'PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="hidden sm:inline-flex p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl cursor-pointer"
              title="Print Agreement"
            >
              <Printer className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 bg-white/10 hover:bg-white/20 text-white rounded-xl cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Commercial Fee Key Notice Strip */}
        <div className="px-4 sm:px-6 py-3 bg-amber-50 border-b border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shrink-0">
          <div className="flex items-start gap-2 text-xs text-amber-950">
            <Percent className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="leading-snug">
              <strong>Flat {HOST_PLATFORM_FEE_PERCENT}% Platform Fee + Taxes ({HOST_PLATFORM_FEE_GST_PERCENT}% GST = 11.8% effective):</strong> Plus statutory pass-through deductions where applicable (GST TCS 0.5%, TDS 0.1% — <strong>5% penalty if no PAN</strong>). Fee <strong>may change anytime as per Vernunt&apos;s decision</strong>, notified via <strong>Email or SMS</strong>.
            </p>
          </div>
          <div className="inline-flex items-center gap-1 text-[10.5px] font-bold text-amber-900 bg-white border border-amber-300 px-2.5 py-1 rounded-lg shrink-0">
            <Mail className="w-3 h-3 text-amber-600" />
            <span>PDF Copy Emailed on Sign-Up</span>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-2 border-b border-slate-200 bg-slate-50 flex items-center gap-1 overflow-x-auto shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('full')}
            className={`px-3 py-2 text-xs font-bold border-b-2 whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'full'
                ? 'border-amber-600 text-amber-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Full Agreement ({HOST_AGREEMENT_SECTIONS.length} Articles)</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('acts')}
            className={`px-3 py-2 text-xs font-bold border-b-2 whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'acts'
                ? 'border-amber-600 text-amber-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>All Applicable Acts ({HOST_AGREEMENT_APPLICABLE_ACTS.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('summary')}
            className={`px-3 py-2 text-xs font-bold border-b-2 whitespace-nowrap flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'summary'
                ? 'border-amber-600 text-amber-800'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Fee &amp; Key Highlights</span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4 text-xs text-slate-800 leading-relaxed">
          {activeTab === 'summary' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-black uppercase text-amber-800">
                    <Percent className="w-3.5 h-3.5" />
                    <span>Platform Fee Structure</span>
                  </div>
                  <div className="text-xl font-black text-slate-900">Flat {HOST_PLATFORM_FEE_PERCENT}% + {HOST_PLATFORM_FEE_GST_PERCENT}% GST</div>
                  <p className="text-[11.5px] text-slate-700">
                    <strong>Events, Activities &amp; Courts:</strong> Effective <strong>11.8%</strong> on gross booking value (on ₹100: ₹10.00 fee + ₹1.80 GST = ₹11.80).
                  </p>
                  <p className="text-[11.5px] text-amber-950 font-semibold pt-1 border-t border-amber-200/80">
                    Coaching Classes &amp; Academies: <strong>{HOST_COACHING_FIRST_MONTH_FEE_PERCENT}% on 1st Month&apos;s Fees</strong> + {HOST_PLATFORM_FEE_GST_PERCENT}% GST (11.8% of Month 1; 0% Month 2+ unless notified).
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 space-y-1">
                  <div className="flex items-center gap-1.5 text-[10.5px] font-black uppercase text-indigo-800">
                    <Bell className="w-3.5 h-3.5" />
                    <span>Fee Revision &amp; Notice Policy</span>
                  </div>
                  <div className="text-sm font-black text-slate-900">Changeable Anytime by Vernunt</div>
                  <p className="text-[11.5px] text-slate-700">
                    Vernunt may revise the fee anytime at its sole decision and will notify you via your registered Email ID ({email || 'sign-up email'}) or SMS mobile number.
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-1.5">
                <h3 className="font-bold text-rose-900 text-xs uppercase tracking-wider">Exact Statutory Tax Rates &amp; Penalties</h3>
                <ul className="space-y-1 text-[11.5px] text-rose-950 list-disc pl-4">
                  <li><strong>GST on Platform Fee:</strong> {HOST_PLATFORM_FEE_GST_PERCENT}% (9% CGST + 9% SGST intra-state Karnataka / 18% IGST inter-state) added on top of the flat {HOST_PLATFORM_FEE_PERCENT}% fee.</li>
                  <li><strong>GST TCS (§ 52 CGST Act):</strong> 0.5% (0.25% CGST + 0.25% SGST / 0.5% IGST) on net taxable value of GST-registered hosts only (filed via GSTR-8; claimable in GST Cash Ledger).</li>
                  <li><strong>Income-tax TDS (§ 194-O / Income-tax Act, 2025 § 393(1)):</strong> 0.1% on gross booking value (from ₹1 for Companies/LLPs/Firms; exempt up to ₹5 lakh/FY for resident Individuals/HUFs with valid PAN/Aadhaar).</li>
                  <li><strong>Missing / Invalid PAN Penalty (§ 206AA):</strong> <strong>5% TDS</strong> deducted on gross booking value instead of 0.1% if valid PAN/Aadhaar is not furnished or is inoperative.</li>
                  <li><strong>Unregistered Service Providers (Notif. 65/2017):</strong> Exempt from mandatory GST registration below ₹20 lakh annual all-India turnover (₹10 lakh special-category states); must register &amp; inform Vernunt upon crossing threshold.</li>
                  <li><strong>Non-Compliance Recovery:</strong> Any statutory interest, late fee, or penalty levied on Vernunt due to inaccurate/missing host tax details is recoverable from host payouts.</li>
                </ul>
              </div>

              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wider">Key Obligations Included in Full Agreement</h3>
                <ul className="space-y-1.5 text-[11.5px] text-slate-700 list-disc pl-4">
                  <li><strong>Child Safety &amp; POCSO Compliance:</strong> Active 1:10 adult-to-child ratio, background-verified staff, zero corporal punishment, mandatory reporting under POCSO Act § 19.</li>
                  <li><strong>Refunds &amp; Rescheduling:</strong> 48-hour advance notice for rescheduling; 100% refund within 48 hours for host-initiated cancellations.</li>
                  <li><strong>Venue &amp; Medical Readiness:</strong> Fire exits, pediatric first-aid kit, FSSAI compliance whenever food/snacks are served.</li>
                  <li><strong>DPDP Act, 2023 Privacy:</strong> Attendee/child data used solely for booked programs; zero spam, zero unauthorized social media photos of children.</li>
                  <li><strong>Non-Circumvention:</strong> No soliciting Vernunt-discovered parents/attendees to pay offline to evade the 10% + taxes fee.</li>
                  <li><strong>Governing Law &amp; Arbitration:</strong> Indian law, Arbitration in Bengaluru under the Arbitration and Conciliation Act, 1996.</li>
                  <li><strong>PDF Record:</strong> A complete executed copy in PDF format is automatically emailed to <strong>{email || 'your registered sign-up email'}</strong> once sign-up finishes.</li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'acts' && (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-600">
                This Host Master Agreement is drafted to align with the following applicable Central and State statutes, statutory rules, and regulatory guidelines of India:
              </p>
              <div className="grid grid-cols-1 gap-2.5">
                {HOST_AGREEMENT_APPLICABLE_ACTS.map((item, idx) => (
                  <div key={idx} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <div className="font-bold text-xs text-slate-900">{idx + 1}. {item.act}</div>
                    <p className="text-[11.5px] text-slate-600 mt-0.5">{item.relevance}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'full' && (
            <div className="space-y-4">
              {HOST_AGREEMENT_SECTIONS.map((sec) => (
                <section key={sec.number} className="border border-slate-200 rounded-2xl overflow-hidden bg-white">
                  <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-200">
                    <h3 className="font-extrabold text-xs text-slate-900">
                      Article {sec.number}: {sec.title}
                    </h3>
                    {sec.statutes.length > 0 && (
                      <p className="text-[10.5px] font-semibold text-indigo-700 mt-0.5">
                        Applicable Statutes: {sec.statutes.join(' • ')}
                      </p>
                    )}
                  </div>
                  <div className="p-4 space-y-2.5">
                    {sec.clauses.map((clause, cIdx) => (
                      <p key={cIdx} className="text-[11.5px] text-slate-700 leading-relaxed">
                        {clause}
                      </p>
                    ))}
                  </div>
                </section>
              ))}

              <section className="border border-slate-200 rounded-2xl overflow-hidden bg-slate-50">
                <div className="px-4 py-2.5 bg-slate-900 text-amber-400">
                  <h3 className="font-extrabold text-xs uppercase tracking-wider">
                    Schedule A — All Applicable Indian Acts &amp; Regulatory Frameworks
                  </h3>
                </div>
                <div className="p-4 space-y-2">
                  {HOST_AGREEMENT_APPLICABLE_ACTS.map((item, idx) => (
                    <div key={idx} className="text-[11.5px]">
                      <strong className="text-slate-900">{idx + 1}. {item.act}:</strong>{' '}
                      <span className="text-slate-700">{item.relevance}</span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Final Section: Quick Overview of Charges to Host (mirrors PDF last page) */}
              <section className="border-2 border-amber-400 rounded-2xl overflow-hidden bg-white shadow-sm">
                <div className="px-4 py-3 bg-slate-900 text-amber-400 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-xs uppercase tracking-wider">
                      Quick Overview of Charges, Taxes &amp; Penalties to Host
                    </h3>
                    <p className="text-[10.5px] text-slate-300 font-medium mt-0.5">
                      Party B Legal Entity Type: <strong className="text-white">{entityType || 'Individual'}</strong> • Version {HOST_AGREEMENT_VERSION}
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[11px] border-collapse">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-slate-800">
                        <th className="py-2 px-3 font-extrabold">Charge / Tax / Term</th>
                        <th className="py-2 px-3 font-extrabold">Exact Rate</th>
                        <th className="py-2 px-3 font-extrabold">Example &amp; Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="py-2 px-3 font-bold text-slate-900">Events, Workshops, Activities &amp; Sports Courts</td>
                        <td className="py-2 px-3 font-bold text-amber-800">Flat {HOST_PLATFORM_FEE_PERCENT}% + {HOST_PLATFORM_FEE_GST_PERCENT}% GST (11.8%)</td>
                        <td className="py-2 px-3 text-slate-700">₹100 booking → ₹10.00 fee + ₹1.80 GST = ₹11.80 deducted (₹88.20 net before TCS/TDS).</td>
                      </tr>
                      <tr className="bg-amber-50/60">
                        <td className="py-2 px-3 font-bold text-amber-950">Coaching Classes &amp; Recurring Academies</td>
                        <td className="py-2 px-3 font-bold text-amber-900">{HOST_COACHING_FIRST_MONTH_FEE_PERCENT}% on 1st Month Fees + {HOST_PLATFORM_FEE_GST_PERCENT}% GST</td>
                        <td className="py-2 px-3 text-amber-950">₹1,000/mo → ₹100.00 + ₹18.00 GST = ₹118.00 one-time. Month 2+ = 0% Vernunt fee unless notified.</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-bold text-slate-900">GST on Platform Fee</td>
                        <td className="py-2 px-3 font-bold text-slate-800">18% (9% CGST + 9% SGST / 18% IGST)</td>
                        <td className="py-2 px-3 text-slate-700">Added over and above the 10% platform fee; tax invoice issued.</td>
                      </tr>
                      <tr className="bg-slate-50/70">
                        <td className="py-2 px-3 font-bold text-slate-900">GST TCS (§ 52 CGST Act)</td>
                        <td className="py-2 px-3 font-bold text-slate-800">0.5%</td>
                        <td className="py-2 px-3 text-slate-700">GST-registered Hosts only; credited to your GST Cash Ledger.</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-bold text-slate-900">Income-tax TDS (§ 194-O / § 393(1))</td>
                        <td className="py-2 px-3 font-bold text-slate-800">0.1%</td>
                        <td className="py-2 px-3 text-slate-700">From ₹1 for Companies/LLPs/Firms; exempt up to ₹5L/FY for Individuals/HUFs with PAN.</td>
                      </tr>
                      <tr className="bg-rose-50/70">
                        <td className="py-2 px-3 font-bold text-rose-900">Missing / Invalid PAN Penalty (§ 206AA)</td>
                        <td className="py-2 px-3 font-black text-rose-800">5.0% TDS</td>
                        <td className="py-2 px-3 text-rose-950">₹5.00 per ₹100 booking (50× higher) if valid PAN is missing/inoperative.</td>
                      </tr>
                      <tr>
                        <td className="py-2 px-3 font-bold text-slate-900">Payouts, Refunds &amp; Fee Updates</td>
                        <td className="py-2 px-3 font-bold text-slate-800">T+3 to T+7 business days</td>
                        <td className="py-2 px-3 text-slate-700">Host cancellation: 100% refund in 48 hrs. Fees revisable anytime via Email/SMS notice.</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Footer Acceptance Area */}
        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 space-y-3 shrink-0">
          {onAccept && (
            <label className="flex items-start gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={confirmChecked}
                onChange={(e) => setConfirmChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-amber-600 shrink-0 cursor-pointer"
              />
              <span className="text-[11px] sm:text-xs font-semibold text-slate-800 leading-snug">
                I have read and accept this complete <strong>Events, Activities &amp; Classes Host Master Agreement</strong>, including the <strong>flat {HOST_PLATFORM_FEE_PERCENT}% + {HOST_PLATFORM_FEE_GST_PERCENT}% GST (11.8% effective)</strong> fee for events/activities/courts, <strong>{HOST_COACHING_FIRST_MONTH_FEE_PERCENT}% on first month&apos;s fees + {HOST_PLATFORM_FEE_GST_PERCENT}% GST</strong> for coaching classes (revisable anytime via Email/SMS notice), statutory tax rates (TCS 0.5%, TDS 0.1%, <strong>5% no-PAN penalty under § 206AA</strong>), and agree to receive a signed PDF copy at <strong>{email || 'my sign-up email address'}</strong>.
              </span>
            </label>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={downloading}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-800 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{downloading ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>

            {onAccept && (
              <button
                type="button"
                disabled={!confirmChecked}
                onClick={handleConfirmAccept}
                className="px-5 py-2.5 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 disabled:opacity-45 text-white rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:cursor-not-allowed"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Accept &amp; Bind to Host Agreement</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default HostEventAgreementModal;
