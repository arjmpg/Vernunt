import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  FileWarning,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  adminRecordInspectionOverride,
  adminSeedDemoInspectionOrder,
  adminSubmitStage2Inspection,
  type AdminSwapRentRequest,
  type Stage2ChecklistItem,
  type VerificationCategory,
} from '../../utils/swapRentApi';

interface VernuntInspectorPortalProps {
  requests: AdminSwapRentRequest[];
  onRefresh: () => Promise<void>;
  onStatusMessage: (msg: { type: 'success' | 'error'; text: string }) => void;
}

const DEFAULT_CHECKLISTS: Record<VerificationCategory, Stage2ChecklistItem[]> = {
  Toys: [
    {
      id: 'toys_pieces_match',
      label: 'All Pieces & Accessories Count Match',
      description: 'Confirm every block, puzzle piece, or accessory matches the listing description.',
      passed: null,
    },
    {
      id: 'toys_electronics_test',
      label: 'Battery / Electronic & Sound Module Test',
      description: 'Verify battery contacts are clean and lights/sounds work (mark Pass if non-electronic).',
      passed: null,
    },
    {
      id: 'toys_edges_stability',
      label: 'Smooth Edges & Structural Stability',
      description: 'Inspect for cracks, chipped paint, loose fasteners, or sharp/pinch hazards.',
      passed: null,
    },
    {
      id: 'toys_hygiene_sanitization',
      label: 'Hygiene & Sanitization Readiness',
      description: 'Confirm item is clean, odor-free, and passes Vernunt child-safe sanitization.',
      passed: null,
    },
  ],
  Books: [
    {
      id: 'books_edition_match',
      label: 'Exact Edition & Title Match',
      description: 'Confirm author, edition, ISBN/format, and cover match the verified listing.',
      passed: null,
    },
    {
      id: 'books_spine_binding',
      label: 'Intact Spine & Binding Check',
      description: 'Confirm spine is secure with no detached signatures or loose pages.',
      passed: null,
    },
    {
      id: 'books_mold_odor',
      label: 'Mold, Dampness & Odor Check',
      description: 'Verify zero mildew spots, moisture warping, or smoke/musty odor.',
      passed: null,
    },
    {
      id: 'books_interior_grade_match',
      label: 'Interior Wear Matches Stage 1 AI Grade',
      description: 'Flip through interior spreads to confirm no unreported tears or heavy scribbles.',
      passed: null,
    },
  ],
  Consumables: [
    {
      id: 'consumables_factory_seal',
      label: 'Unbroken Factory Shrink-Wrap / Tamper Seals',
      description: 'Physically verify original manufacturer seal is completely intact and untampered.',
      passed: null,
    },
    {
      id: 'consumables_mrp_match',
      label: 'Printed MRP & Authentic Packaging',
      description: 'Confirm printed MRP, brand hologram/barcode, and intact outer carton.',
      passed: null,
    },
    {
      id: 'consumables_expiry_ocr_match',
      label: 'Physical Expiry & Batch Match Stage 1 OCR',
      description: 'Confirm printed expiry date matches Stage 1 OCR and has >= 6 months shelf life.',
      passed: null,
    },
  ],
};

function resolveCategory(raw?: string): VerificationCategory {
  const lower = String(raw || '').toLowerCase();
  if (lower === 'books' || lower === 'book') return 'Books';
  if (lower === 'consumables' || lower === 'consumable') return 'Consumables';
  return 'Toys';
}

function readPhotoAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Please select a JPG, PNG, or WebP photo.'));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('Each discrepancy photo must be under 2 MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const VernuntInspectorPortal: React.FC<VernuntInspectorPortalProps> = ({
  requests,
  onRefresh,
  onStatusMessage,
}) => {
  const inspectableOrders = useMemo(() => {
    return requests.filter(
      (r) =>
        r.status === 'ACCEPTED' ||
        Boolean(r.stage2Inspection) ||
        (r.escrowStatus && r.escrowStatus !== 'NOT_APPLICABLE')
    );
  }, [requests]);

  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [inspectorName, setInspectorName] = useState<string>('Vernunt Trust Hub Inspector');
  const [hubOrAgent, setHubOrAgent] = useState<'Vernunt Trust Hub' | 'Doorstep Pickup Agent'>(
    'Vernunt Trust Hub'
  );
  const [checklistState, setChecklistState] = useState<
    Record<string, { passed: boolean | null; note: string }>
  >({});
  const [physicalExpiryDate, setPhysicalExpiryDate] = useState('');
  const [physicalBatchNumber, setPhysicalBatchNumber] = useState('');
  const [discrepancySummary, setDiscrepancySummary] = useState('');
  const [discrepancyPhotos, setDiscrepancyPhotos] = useState<string[]>([]);
  const [suggestedAdjustment, setSuggestedAdjustment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [seedingCat, setSeedingCat] = useState<VerificationCategory | null>(null);

  // Admin Override Log Form State
  const [overrideActor, setOverrideActor] = useState('QA Lead Admin');
  const [overrideAction, setOverrideAction] = useState<
    'FORCE_PASS_VERIFIED' | 'FORCE_CANCEL_REFUND' | 'RELEASE_ESCROW' | 'RESET_TO_PENDING' | 'MANUAL_AUDIT_NOTE'
  >('MANUAL_AUDIT_NOTE');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideSubmitting, setOverrideSubmitting] = useState(false);

  const discrepancyInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedOrderId && inspectableOrders.length > 0) {
      setSelectedOrderId(inspectableOrders[0].id);
    } else if (
      selectedOrderId &&
      inspectableOrders.length > 0 &&
      !inspectableOrders.some((o) => o.id === selectedOrderId)
    ) {
      setSelectedOrderId(inspectableOrders[0].id);
    }
  }, [inspectableOrders, selectedOrderId]);

  const activeOrder = useMemo(
    () => inspectableOrders.find((o) => o.id === selectedOrderId) || inspectableOrders[0] || null,
    [inspectableOrders, selectedOrderId]
  );

  const activeCategory: VerificationCategory = useMemo(() => {
    if (!activeOrder) return 'Toys';
    return activeOrder.stage2Inspection?.category || resolveCategory(activeOrder.targetCategory);
  }, [activeOrder]);

  const checklistTemplate: Stage2ChecklistItem[] = useMemo(() => {
    if (activeOrder?.stage2Inspection?.checklist && activeOrder.stage2Inspection.checklist.length > 0) {
      return activeOrder.stage2Inspection.checklist;
    }
    return DEFAULT_CHECKLISTS[activeCategory];
  }, [activeOrder, activeCategory]);

  // Sync local draft state when switching orders
  useEffect(() => {
    if (!activeOrder) return;
    const insp = activeOrder.stage2Inspection;
    const nextMap: Record<string, { passed: boolean | null; note: string }> = {};
    for (const item of checklistTemplate) {
      nextMap[item.id] = {
        passed: item.passed,
        note: item.note || '',
      };
    }
    setChecklistState(nextMap);
    setInspectorName(insp?.inspectorName || 'Vernunt Trust Hub Inspector');
    setHubOrAgent(insp?.hubOrAgent || 'Vernunt Trust Hub');
    setPhysicalExpiryDate(insp?.physicalExpiryDate || activeOrder.targetStage1ExpiryDate || '');
    setPhysicalBatchNumber(insp?.physicalBatchNumber || activeOrder.targetStage1BatchNumber || '');
    setDiscrepancySummary(insp?.discrepancySummary || '');
    setDiscrepancyPhotos(insp?.discrepancyPhotos || []);
    const baseTotal = activeOrder.escrowAmount || activeOrder.totalPayable || activeOrder.proposedRentPrice || 500;
    setSuggestedAdjustment(
      String(insp?.suggestedPriceAdjustment ?? Math.max(50, Math.round(baseTotal * 0.2)))
    );
  }, [activeOrder, checklistTemplate]);

  const handleSeedDemo = async (category: VerificationCategory) => {
    setSeedingCat(category);
    try {
      const res = await adminSeedDemoInspectionOrder({ category });
      onStatusMessage({ type: 'success', text: res.message });
      await onRefresh();
      if (res.request?.id) {
        setSelectedOrderId(res.request.id);
      }
    } catch (err) {
      onStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not queue demo QA order.',
      });
    } finally {
      setSeedingCat(null);
    }
  };

  const handleDiscrepancyPhotoAdd = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (discrepancyPhotos.length >= 3) {
      onStatusMessage({ type: 'error', text: 'Up to 3 discrepancy photos can be attached.' });
      return;
    }
    try {
      const dataUrl = await readPhotoAsDataUrl(file);
      setDiscrepancyPhotos((prev) => [...prev, dataUrl]);
    } catch (err) {
      onStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not load discrepancy photo.',
      });
    }
    e.target.value = '';
  };

  const handleSubmitVerdict = async (verdict: 'PASS' | 'FAIL') => {
    if (!activeOrder) return;

    const evaluatedChecklist = checklistTemplate.map((item) => {
      const draft = checklistState[item.id];
      return {
        id: item.id,
        passed: draft?.passed === true,
        note: draft?.note?.trim() || undefined,
      };
    });

    if (verdict === 'PASS') {
      const anyUncheckedOrFailed = checklistTemplate.some(
        (item) => checklistState[item.id]?.passed !== true
      );
      if (anyUncheckedOrFailed) {
        onStatusMessage({
          type: 'error',
          text: 'All physical inspection checklist items must be toggled to PASS before issuing a Vernunt Verified Certificate.',
        });
        return;
      }
    } else if (!discrepancySummary.trim()) {
      onStatusMessage({
        type: 'error',
        text: 'Please describe the physical discrepancy found so the buyer can be notified clearly.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await adminSubmitStage2Inspection({
        requestId: activeOrder.id,
        verdict,
        inspectorName: inspectorName.trim() || 'Vernunt Inspector',
        hubOrAgent,
        checklist: evaluatedChecklist,
        physicalExpiryDate: activeCategory === 'Consumables' ? physicalExpiryDate.trim() : undefined,
        physicalBatchNumber: activeCategory === 'Consumables' ? physicalBatchNumber.trim() : undefined,
        discrepancySummary: verdict === 'FAIL' ? discrepancySummary.trim() : undefined,
        discrepancyPhotos: verdict === 'FAIL' ? discrepancyPhotos : undefined,
        suggestedPriceAdjustment:
          verdict === 'FAIL' && activeCategory !== 'Consumables'
            ? Math.max(0, Math.round(Number(suggestedAdjustment) || 0))
            : undefined,
      });
      onStatusMessage({ type: 'success', text: res.message });
      await onRefresh();
    } catch (err) {
      onStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not submit Stage 2 physical inspection.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOrder) return;
    if (!overrideReason.trim()) {
      onStatusMessage({ type: 'error', text: 'Please enter a reason for the admin override log.' });
      return;
    }
    setOverrideSubmitting(true);
    try {
      const res = await adminRecordInspectionOverride({
        requestId: activeOrder.id,
        actor: overrideActor.trim() || 'Vernunt QA Admin',
        action: overrideAction,
        reason: overrideReason.trim(),
      });
      setOverrideReason('');
      onStatusMessage({ type: 'success', text: res.message });
      await onRefresh();
    } catch (err) {
      onStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not record admin override.',
      });
    } finally {
      setOverrideSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top Quick-Queue Bar for Mobile & Trust Hub Inspectors */}
      <div className="p-3.5 rounded-xl border border-stone-200 bg-stone-50 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold text-stone-900 flex items-center gap-1.5">
            <ClipboardCheck className="w-4 h-4 text-indigo-700" />
            Stage 2 Physical QA &amp; Escrow Inspector Portal
          </p>
          <p className="text-[11px] text-stone-600 mt-0.5">
            Mobile-first checklist for Vernunt Trust Hub &amp; Doorstep Pickup Agents. Pass issues a Digital Verification Certificate; Fail triggers Escrow Refund or Partial Adjustment.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {(['Toys', 'Books', 'Consumables'] as VerificationCategory[]).map((cat) => (
            <button
              key={`seed-${cat}`}
              type="button"
              disabled={seedingCat !== null}
              onClick={() => handleSeedDemo(cat)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-stone-300 hover:border-stone-900 text-[11px] font-bold text-stone-800 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3 h-3" />
              {seedingCat === cat ? 'Queuing...' : `Queue ${cat} QA`}
            </button>
          ))}
        </div>
      </div>

      {inspectableOrders.length === 0 ? (
        <div className="p-8 rounded-xl border border-dashed border-stone-300 bg-white text-center space-y-2">
          <ClipboardCheck className="w-9 h-9 text-stone-300 mx-auto" />
          <p className="text-sm font-bold text-stone-900">No Escrow Orders Waiting for Physical QA</p>
          <p className="text-xs text-stone-500 max-w-md mx-auto">
            Once a buyer completes a rent payment or an owner approves a swap, the order enters Stage 2 Escrow automatically. You can also queue a live QA test order above for Toys, Books, or Consumables.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* LEFT RAIL: Escrow Order Queue */}
          <div className="lg:col-span-4 space-y-2.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-stone-500">
              Escrow Inspection Queue ({inspectableOrders.length})
            </p>
            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {inspectableOrders.map((order) => {
                const selected = activeOrder?.id === order.id;
                const cat = order.stage2Inspection?.category || resolveCategory(order.targetCategory);
                const qaStatus = order.stage2Inspection?.status || 'PENDING';

                return (
                  <button
                    key={order.id}
                    type="button"
                    onClick={() => setSelectedOrderId(order.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-stone-900 bg-stone-900 text-white shadow-sm'
                        : 'border-stone-200 bg-white hover:border-stone-400 text-stone-900'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wider ${
                          selected ? 'text-[#6EE200]' : 'text-indigo-700'
                        }`}
                      >
                        {cat} · {order.logisticsTrackingId || order.id.slice(-8)}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          qaStatus === 'PASSED'
                            ? 'bg-emerald-100 text-emerald-900'
                            : qaStatus === 'FAILED_DISCREPANCY'
                            ? 'bg-amber-100 text-amber-900'
                            : qaStatus === 'AUTO_CANCELLED_CONSUMABLE'
                            ? 'bg-rose-100 text-rose-900'
                            : 'bg-sky-100 text-sky-900'
                        }`}
                      >
                        {qaStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs font-bold mt-1 line-clamp-1">{order.targetTitle}</p>
                    <div
                      className={`mt-1.5 flex items-center justify-between text-[11px] ${
                        selected ? 'text-stone-300' : 'text-stone-500'
                      }`}
                    >
                      <span>Buyer: {order.requesterDisplayName}</span>
                      <span className="font-bold tabular-nums">
                        Escrow {formatInr(order.escrowAmount || order.totalPayable || 0)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* RIGHT WORKSPACE: Mobile-Friendly Stage 2 Physical Checklist */}
          {activeOrder && (
            <div className="lg:col-span-8 space-y-4">
              {/* Order Summary & Escrow Header */}
              <div className="p-4 rounded-xl border border-stone-200 bg-white space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex gap-3">
                    <img
                      src={activeOrder.targetImageUrl}
                      alt={activeOrder.targetTitle}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover bg-stone-100 shrink-0 border border-stone-200"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[10px] font-extrabold text-indigo-800 uppercase">
                          {activeCategory} Checklist
                        </span>
                        {activeOrder.targetStage1AiGrade && (
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-[10px] font-bold text-stone-700">
                            Stage 1 AI: {activeOrder.targetStage1AiGrade}
                          </span>
                        )}
                        {activeOrder.targetEcdAgeBracket && (
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-[10px] font-bold text-stone-700">
                            ECD {activeOrder.targetEcdAgeBracket}
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-extrabold text-stone-900 mt-1">
                        {activeOrder.targetTitle}
                      </h3>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Seller: <strong>{activeOrder.targetOwnerDisplayName}</strong> · Buyer:{' '}
                        <strong>{activeOrder.requesterDisplayName}</strong>
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-stone-100 border border-stone-200 text-[11px] font-extrabold text-stone-800">
                      <Lock className="w-3 h-3 text-emerald-700" />
                      {(activeOrder.escrowStatus || 'HELD_IN_ESCROW').replace(/_/g, ' ')}
                    </span>
                    <p className="text-xs font-extrabold text-stone-900 mt-1 tabular-nums">
                      Escrow: {formatInr(activeOrder.escrowAmount || activeOrder.totalPayable || 0)}
                    </p>
                  </div>
                </div>

                {/* Inspector Assignment Controls */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-stone-100">
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Inspector Name
                    </label>
                    <input
                      type="text"
                      value={inspectorName}
                      onChange={(e) => setInspectorName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs font-semibold text-stone-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-stone-600 mb-1">
                      Verification Channel
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['Vernunt Trust Hub', 'Doorstep Pickup Agent'] as const).map((channel) => (
                        <button
                          key={channel}
                          type="button"
                          onClick={() => setHubOrAgent(channel)}
                          className={`py-2 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                            hubOrAgent === channel
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 bg-stone-50 text-stone-700'
                          }`}
                        >
                          {channel === 'Vernunt Trust Hub' ? 'Trust Hub' : 'Doorstep Agent'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Issued Digital Verification Certificate (if Passed) */}
              {activeOrder.stage2Inspection?.certificate && (
                <div className="p-4 rounded-xl bg-emerald-50 border-2 border-emerald-300 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award className="w-5 h-5 text-emerald-700" />
                      <div>
                        <p className="text-xs font-extrabold text-emerald-950">
                          Digital Verification Certificate Issued · Vernunt Verified
                        </p>
                        <p className="text-[11px] font-mono font-bold text-emerald-800">
                          {activeOrder.stage2Inspection.certificate.certificateId}
                        </p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-extrabold">
                      PASSED QA
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-emerald-900">
                    <span>
                      Verified by: <strong>{activeOrder.stage2Inspection.certificate.verifiedBy}</strong> (
                      {activeOrder.stage2Inspection.certificate.hubOrAgent})
                    </span>
                    <span>
                      Grade: <strong>{activeOrder.stage2Inspection.certificate.verifiedGrade}</strong>
                    </span>
                    {activeOrder.stage2Inspection.certificate.expiryVerified && (
                      <span>
                        Expiry Verified:{' '}
                        <strong>{activeOrder.stage2Inspection.certificate.expiryVerified}</strong>
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Buyer Resolution Result (if Buyer already chose Cancel or Partial Adjustment) */}
              {activeOrder.stage2Inspection?.buyerResolution && (
                <div className="p-3.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950">
                  <strong>Buyer Discrepancy Resolution:</strong>{' '}
                  {activeOrder.stage2Inspection.buyerResolution.choice === 'CANCEL_FULL_REFUND'
                    ? `Cancelled for Instant 100% Escrow Refund (${formatInr(
                        activeOrder.stage2Inspection.buyerResolution.refundAmount || 0
                      )}).`
                    : `Accepted Partial Price Adjustment — Adjusted Price ${formatInr(
                        activeOrder.stage2Inspection.buyerResolution.adjustedPrice || 0
                      )} (Partial Refund ${formatInr(
                        activeOrder.stage2Inspection.buyerResolution.refundAmount || 0
                      )}). Order resumed for dispatch.`}
                </div>
              )}

              {/* Dynamic Category Checklist (Touch-Friendly Pass / Fail Toggles) */}
              <div className="p-4 rounded-xl border border-stone-200 bg-white space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-800">
                    {activeCategory} Physical Checklist ({checklistTemplate.length} Mandatory Checks)
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<string, { passed: boolean | null; note: string }> = {};
                      for (const item of checklistTemplate) {
                        next[item.id] = { passed: true, note: checklistState[item.id]?.note || '' };
                      }
                      setChecklistState(next);
                    }}
                    className="text-[11px] font-bold text-emerald-700 hover:underline cursor-pointer"
                  >
                    Mark All Pass
                  </button>
                </div>

                <div className="space-y-2.5">
                  {checklistTemplate.map((item) => {
                    const entry = checklistState[item.id] || { passed: null, note: '' };
                    return (
                      <div
                        key={item.id}
                        className={`p-3 rounded-xl border transition-colors ${
                          entry.passed === true
                            ? 'border-emerald-300 bg-emerald-50/40'
                            : entry.passed === false
                            ? 'border-rose-300 bg-rose-50/50'
                            : 'border-stone-200 bg-stone-50/50'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-stone-900">{item.label}</p>
                            <p className="text-[11px] text-stone-600 mt-0.5">{item.description}</p>
                          </div>

                          {/* Large Mobile Pass / Fail Toggles */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setChecklistState((prev) => ({
                                  ...prev,
                                  [item.id]: { ...entry, passed: true },
                                }))
                              }
                              className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-extrabold border cursor-pointer ${
                                entry.passed === true
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : 'bg-white border-stone-300 text-stone-700 hover:border-emerald-500'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Pass
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setChecklistState((prev) => ({
                                  ...prev,
                                  [item.id]: { ...entry, passed: false },
                                }))
                              }
                              className={`inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-extrabold border cursor-pointer ${
                                entry.passed === false
                                  ? 'bg-rose-700 border-rose-700 text-white'
                                  : 'bg-white border-stone-300 text-stone-700 hover:border-rose-500'
                              }`}
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Fail
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          value={entry.note}
                          onChange={(e) =>
                            setChecklistState((prev) => ({
                              ...prev,
                              [item.id]: { ...entry, note: e.target.value },
                            }))
                          }
                          placeholder="Optional inspector note for this check..."
                          className="mt-2 w-full px-2.5 py-1.5 rounded-lg border border-stone-200 bg-white text-[11px] text-stone-800 placeholder:text-stone-400"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* Consumables Physical Expiry Cross-Check vs Stage 1 OCR */}
                {activeCategory === 'Consumables' && (
                  <div className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-extrabold text-indigo-950">
                        Consumables Physical Expiry Cross-Check
                      </span>
                      <span className="text-[11px] font-bold text-indigo-700">
                        Stage 1 OCR: {activeOrder.targetStage1ExpiryDate || 'Not recorded'} · Batch{' '}
                        {activeOrder.targetStage1BatchNumber || '—'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                          Physical Printed Expiry Date
                        </label>
                        <input
                          type="date"
                          value={physicalExpiryDate}
                          onChange={(e) => setPhysicalExpiryDate(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-stone-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-indigo-900 mb-1">
                          Physical Printed Batch Number
                        </label>
                        <input
                          type="text"
                          value={physicalBatchNumber}
                          onChange={(e) => setPhysicalBatchNumber(e.target.value)}
                          placeholder="Match batch printed on box"
                          className="w-full px-3 py-2 rounded-lg border border-indigo-200 bg-white text-xs font-bold text-stone-900"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Discrepancy Evidence Upload & Verdict Controls */}
              <div className="p-4 rounded-xl border border-stone-200 bg-white space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-800 flex items-center gap-1.5">
                    <FileWarning className="w-4 h-4 text-amber-600" />
                    Discrepancy Evidence (Required if Failing QA)
                  </h4>
                  <input
                    ref={discrepancyInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    onChange={handleDiscrepancyPhotoAdd}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => discrepancyInputRef.current?.click()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-stone-300 bg-stone-50 hover:bg-stone-100 text-[11px] font-bold text-stone-800 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Add Defect Photo ({discrepancyPhotos.length}/3)
                  </button>
                </div>

                {discrepancyPhotos.length > 0 && (
                  <div className="grid grid-cols-3 gap-2.5">
                    {discrepancyPhotos.map((photoUrl, idx) => (
                      <div
                        key={`disc-photo-${idx}`}
                        className="relative aspect-[4/3] rounded-lg overflow-hidden border border-rose-200 bg-stone-100"
                      >
                        <img
                          src={photoUrl}
                          alt={`Discrepancy evidence ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDiscrepancyPhotos((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1 right-1 p-1 rounded-full bg-stone-950/80 text-white cursor-pointer"
                          aria-label="Remove discrepancy photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <textarea
                  rows={2}
                  value={discrepancySummary}
                  onChange={(e) => setDiscrepancySummary(e.target.value)}
                  placeholder="Describe any missing piece, hairline crack, crayon mark, or broken factory seal found during physical inspection..."
                  className="w-full px-3 py-2 rounded-lg border border-stone-300 text-xs text-stone-900"
                />

                {activeCategory === 'Consumables' ? (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-900 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Consumables Safety Rule:</strong> Failed Consumables (broken seal or expiry mismatch) are <strong>automatically cancelled with an instant 100% escrow refund</strong>. Partial price adjustments are disabled for Consumables.
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <label className="font-bold text-stone-700">
                      Suggested Partial Price Adjustment for Minor Defect (₹):
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={suggestedAdjustment}
                      onChange={(e) => setSuggestedAdjustment(e.target.value)}
                      className="w-28 px-3 py-1.5 rounded-lg border border-stone-300 text-xs font-extrabold text-stone-900 tabular-nums"
                    />
                  </div>
                )}

                {/* Primary Inspector Decision Buttons */}
                <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitVerdict('PASS')}
                    className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {submitting ? 'Saving...' : 'Pass & Issue Vernunt Verified Certificate'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitVerdict('FAIL')}
                    className="inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-extrabold shadow-xs disabled:opacity-50 cursor-pointer"
                  >
                    <AlertTriangle className="w-4 h-4" />
                    {activeCategory === 'Consumables'
                      ? 'Fail & Auto-Cancel (100% Refund)'
                      : 'Fail & Hold Delivery (Notify Buyer)'}
                  </button>
                </div>
              </div>

              {/* Admin Override Log Panel */}
              <div className="p-4 rounded-xl border border-stone-200 bg-stone-50 space-y-3">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-stone-800">
                  Admin Override &amp; Audit Log (
                  {activeOrder.stage2Inspection?.adminOverrideLog?.length || 0})
                </h4>

                {activeOrder.stage2Inspection?.adminOverrideLog &&
                activeOrder.stage2Inspection.adminOverrideLog.length > 0 ? (
                  <div className="space-y-1.5">
                    {activeOrder.stage2Inspection.adminOverrideLog.map((entry) => (
                      <div
                        key={entry.id}
                        className="p-2.5 rounded-lg bg-white border border-stone-200 text-[11px] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-extrabold text-stone-900">{entry.action}</span>{' '}
                          <span className="text-stone-500">by {entry.actor}</span>
                          <p className="text-stone-700 mt-0.5">{entry.reason}</p>
                        </div>
                        <span className="text-[10px] text-stone-400 tabular-nums">
                          {new Date(entry.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-stone-500">
                    No manual admin overrides recorded for this order.
                  </p>
                )}

                <form
                  onSubmit={handleRecordOverride}
                  className="pt-2 border-t border-stone-200 grid grid-cols-1 sm:grid-cols-12 gap-2"
                >
                  <input
                    type="text"
                    value={overrideActor}
                    onChange={(e) => setOverrideActor(e.target.value)}
                    placeholder="Admin name"
                    className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-900"
                  />
                  <select
                    value={overrideAction}
                    onChange={(e) =>
                      setOverrideAction(e.target.value as typeof overrideAction)
                    }
                    className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-900"
                  >
                    <option value="MANUAL_AUDIT_NOTE">Audit Note</option>
                    <option value="FORCE_PASS_VERIFIED">Force Pass &amp; Certify</option>
                    <option value="FORCE_CANCEL_REFUND">Force Cancel &amp; Refund</option>
                    <option value="RELEASE_ESCROW">Release Seller Escrow</option>
                    <option value="RESET_TO_PENDING">Reset QA to Pending</option>
                  </select>
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Mandatory override justification..."
                    className="sm:col-span-4 px-2.5 py-2 rounded-lg border border-stone-300 bg-white text-xs text-stone-900"
                  />
                  <button
                    type="submit"
                    disabled={overrideSubmitting}
                    className="sm:col-span-2 px-3 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {overrideSubmitting ? 'Logging...' : 'Log Override'}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default VernuntInspectorPortal;
