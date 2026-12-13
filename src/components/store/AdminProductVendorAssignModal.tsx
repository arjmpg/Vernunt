import React, { useEffect, useState } from 'react';
import {
  X,
  Store,
  Plus,
  Trash2,
  CheckCircle2,
  Phone,
  Mail,
  MapPin,
  CreditCard,
  Users,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Search,
} from 'lucide-react';
import { authFetch } from '../../utils/adminAuthHeaders';
import type { StoreProduct } from '../../types/store';

export interface ProductVendorAssignmentEntry {
  vendorId?: string;
  vendorName: string;
  phone: string;
  email?: string;
  lat?: number;
  lng?: number;
  razorpayAccountId?: string;
  awaitingSignup?: boolean;
}

interface RegisteredVendorSummary {
  id: string;
  storeName: string;
  ownerName?: string;
  email: string;
  phone?: string;
  status?: string;
}

interface AdminProductVendorAssignModalProps {
  isOpen: boolean;
  onClose: () => void;
  products: StoreProduct[];
  initialProductId?: string;
  onSaved?: (productId: string, vendors: ProductVendorAssignmentEntry[]) => void;
}

export const AdminProductVendorAssignModal: React.FC<AdminProductVendorAssignModalProps> = ({
  isOpen,
  onClose,
  products,
  initialProductId,
  onSaved,
}) => {
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialProductId || products[0]?.id || ''
  );
  const [productSearch, setProductSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [registeredVendors, setRegisteredVendors] = useState<RegisteredVendorSummary[]>([]);
  const [allAssignments, setAllAssignments] = useState<
    Record<
      string,
      {
        vendors: ProductVendorAssignmentEntry[];
        hideVendorUntilPaid?: boolean;
        vendorSplitPercent?: number;
        commissionPercent?: number;
      }
    >
  >({});

  // Editable assignment list for the currently selected product
  const [assignedVendors, setAssignedVendors] = useState<ProductVendorAssignmentEntry[]>([]);
  const [hideVendorUntilPaid, setHideVendorUntilPaid] = useState<boolean>(true);
  const [vendorSplitPercent, setVendorSplitPercent] = useState<number>(40);
  const [commissionPercent, setCommissionPercent] = useState<number>(10);

  // Form to add a pre-linked / pending vendor (even if they haven't signed up yet!)
  const [newVendorName, setNewVendorName] = useState('');
  const [newVendorPhone, setNewVendorPhone] = useState('');
  const [newVendorEmail, setNewVendorEmail] = useState('');
  const [newVendorLat, setNewVendorLat] = useState('');
  const [newVendorLng, setNewVendorLng] = useState('');
  const [newVendorRzpAcc, setNewVendorRzpAcc] = useState('');

  useEffect(() => {
    if (initialProductId) {
      setSelectedProductId(initialProductId);
    } else if (!selectedProductId && products.length > 0) {
      setSelectedProductId(products[0].id);
    }
  }, [initialProductId, products, selectedProductId]);

  const loadAssignments = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/marketplace/product-vendor-assignments');
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Could not load product-vendor assignments.');
      }
      setRegisteredVendors(Array.isArray(data.registeredVendors) ? data.registeredVendors : []);
      setAllAssignments(data.assignments || {});
    } catch (err: any) {
      setError(err?.message || 'Failed to load vendor assignments.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadAssignments();
      setSuccessMsg('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!selectedProductId) return;
    const existing = allAssignments[selectedProductId];
    if (existing) {
      setAssignedVendors(existing.vendors || []);
      setHideVendorUntilPaid(existing.hideVendorUntilPaid ?? true);
      setVendorSplitPercent(existing.vendorSplitPercent ?? 40);
      setCommissionPercent(existing.commissionPercent ?? 10);
    } else {
      const prod = products.find((p) => p.id === selectedProductId);
      setAssignedVendors([]);
      setHideVendorUntilPaid(Boolean(prod?.hideVendorUntilPaid));
      setVendorSplitPercent(prod?.vendorSplitPercent ?? 40);
      setCommissionPercent(prod?.platformCommissionPercent ?? 10);
    }
    setSuccessMsg('');
  }, [selectedProductId, allAssignments, products]);

  if (!isOpen) return null;

  const filteredProducts = products.filter((p) => {
    if (!productSearch.trim()) return true;
    const q = productSearch.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q)
    );
  });

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  const isRegisteredVendorAssigned = (vendor: RegisteredVendorSummary) => {
    const cleanPhone = String(vendor.phone || '').replace(/\D/g, '').slice(-10);
    return assignedVendors.some(
      (av) =>
        (av.vendorId && av.vendorId === vendor.id) ||
        (cleanPhone && String(av.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone)
    );
  };

  const toggleRegisteredVendor = (vendor: RegisteredVendorSummary) => {
    const cleanPhone = String(vendor.phone || '').replace(/\D/g, '').slice(-10);
    if (isRegisteredVendorAssigned(vendor)) {
      setAssignedVendors((prev) =>
        prev.filter(
          (av) =>
            av.vendorId !== vendor.id &&
            !(cleanPhone && String(av.phone || '').replace(/\D/g, '').slice(-10) === cleanPhone)
        )
      );
    } else {
      setAssignedVendors((prev) => [
        ...prev,
        {
          vendorId: vendor.id,
          vendorName: vendor.storeName,
          phone: vendor.phone || '',
          email: vendor.email || '',
          awaitingSignup: false,
        },
      ]);
    }
  };

  const handleAddPendingVendor = () => {
    setError('');
    const name = newVendorName.trim();
    const phone = newVendorPhone.replace(/\D/g, '').slice(-10);
    if (!name || phone.length < 10) {
      setError('Enter both Vendor Name and a valid 10-digit Mobile Number.');
      return;
    }
    const alreadyExists = assignedVendors.some(
      (v) => String(v.phone || '').replace(/\D/g, '').slice(-10) === phone
    );
    if (alreadyExists) {
      setError('A vendor with this mobile number is already assigned to this product.');
      return;
    }
    const latNum = newVendorLat.trim() ? Number(newVendorLat.trim()) : undefined;
    const lngNum = newVendorLng.trim() ? Number(newVendorLng.trim()) : undefined;

    setAssignedVendors((prev) => [
      ...prev,
      {
        vendorName: name,
        phone,
        email: newVendorEmail.trim() || undefined,
        lat: Number.isFinite(latNum) ? latNum : undefined,
        lng: Number.isFinite(lngNum) ? lngNum : undefined,
        razorpayAccountId: newVendorRzpAcc.trim() || undefined,
        awaitingSignup: true,
      },
    ]);

    setNewVendorName('');
    setNewVendorPhone('');
    setNewVendorEmail('');
    setNewVendorLat('');
    setNewVendorLng('');
    setNewVendorRzpAcc('');
  };

  const handleUpdateAssignedField = (
    idx: number,
    field: keyof ProductVendorAssignmentEntry,
    val: string
  ) => {
    setAssignedVendors((prev) =>
      prev.map((item, i) => {
        if (i !== idx) return item;
        if (field === 'lat' || field === 'lng') {
          const parsed = val.trim() ? Number(val) : undefined;
          return { ...item, [field]: Number.isFinite(parsed) ? parsed : undefined };
        }
        return { ...item, [field]: val };
      })
    );
  };

  const handleRemoveAssigned = (idx: number) => {
    setAssignedVendors((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = async () => {
    if (!selectedProductId) return;
    setSaving(true);
    setError('');
    setSuccessMsg('');
    try {
      const res = await authFetch(
        `/api/marketplace/product-vendor-assignments/${encodeURIComponent(selectedProductId)}`,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            vendors: assignedVendors,
            hideVendorUntilPaid,
            vendorSplitPercent,
            commissionPercent,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || 'Failed to save vendor assignments.');
      }
      setAllAssignments((prev) => ({
        ...prev,
        [selectedProductId]: data.assignment,
      }));
      setSuccessMsg(
        `Saved ${assignedVendors.length} vendor${assignedVendors.length === 1 ? '' : 's'} for "${selectedProduct?.name || selectedProductId}".`
      );
      onSaved?.(selectedProductId, assignedVendors);
    } catch (err: any) {
      setError(err?.message || 'Could not save assignment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[95] bg-slate-900/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl w-full max-w-4xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-teal-900 to-slate-900 text-white px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-500/20 border border-teal-400/30 flex items-center justify-center">
              <Users className="w-5 h-5 text-teal-300" />
            </div>
            <div>
              <h3 className="text-base font-extrabold leading-tight">
                Admin Product-to-Vendor Assignment (Single or Multiple)
              </h3>
              <p className="text-xs text-teal-200">
                Assign any shop product to one or multiple registered or pre-linked vendors (auto-links on signup)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 text-slate-300 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 rounded-xl text-xs font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {successMsg && (
            <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-2.5 rounded-xl text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Product Picker */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
                Filter Products
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search product name or SKU..."
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-teal-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold text-slate-700 uppercase tracking-wider mb-1">
                Selected Product
              </label>
              <select
                value={selectedProductId}
                onChange={(e) => setSelectedProductId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-bold rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-teal-500"
              >
                {filteredProducts.map((p) => {
                  const count = allAssignments[p.id]?.vendors?.length || 0;
                  return (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.category}){count > 0 ? ` — ${count} vendor${count > 1 ? 's' : ''}` : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-10 text-slate-500 gap-2 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
              Loading vendor directory...
            </div>
          ) : (
            <>
              {/* Assigned Vendors List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Store className="w-4 h-4 text-teal-600" />
                    Currently Assigned Vendors ({assignedVendors.length})
                  </h4>
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hideVendorUntilPaid}
                      onChange={(e) => setHideVendorUntilPaid(e.target.checked)}
                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                    />
                    Hide vendor details until payment succeeds
                  </label>
                </div>

                {assignedVendors.length === 0 ? (
                  <div className="text-xs text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4 text-center">
                    No vendors assigned yet. Check one or more registered vendors below, or pre-link a vendor by mobile number.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {assignedVendors.map((v, idx) => (
                      <div
                        key={`${v.phone}-${idx}`}
                        className="bg-teal-50/40 border border-teal-200 rounded-2xl p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-black text-slate-900">{v.vendorName}</span>
                            {v.awaitingSignup ? (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                                Pre-linked • Auto-claims on signup ({v.phone})
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                Registered Vendor
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveAssigned(idx)}
                            className="text-xs font-bold text-rose-600 hover:text-rose-800 flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5 flex items-center gap-1">
                              <Phone className="w-3 h-3" /> Mobile
                            </label>
                            <input
                              type="text"
                              value={v.phone || ''}
                              onChange={(e) => handleUpdateAssignedField(idx, 'phone', e.target.value)}
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5 flex items-center gap-1">
                              <Mail className="w-3 h-3" /> Email (for order alerts)
                            </label>
                            <input
                              type="email"
                              value={v.email || ''}
                              onChange={(e) => handleUpdateAssignedField(idx, 'email', e.target.value)}
                              placeholder="vendor@example.com"
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 mb-0.5 flex items-center gap-1">
                              <CreditCard className="w-3 h-3" /> Razorpay Route Account ID
                            </label>
                            <input
                              type="text"
                              value={v.razorpayAccountId || ''}
                              onChange={(e) =>
                                handleUpdateAssignedField(idx, 'razorpayAccountId', e.target.value)
                              }
                              placeholder="acc_XXXXXXXXXXXXXX"
                              className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 bg-white"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-1.5">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5 flex items-center gap-1">
                                <MapPin className="w-3 h-3" /> Lat
                              </label>
                              <input
                                type="text"
                                value={v.lat ?? ''}
                                onChange={(e) => handleUpdateAssignedField(idx, 'lat', e.target.value)}
                                placeholder="13.0799"
                                className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 mb-0.5">Lng</label>
                              <input
                                type="text"
                                value={v.lng ?? ''}
                                onChange={(e) => handleUpdateAssignedField(idx, 'lng', e.target.value)}
                                placeholder="77.7074"
                                className="w-full px-2 py-1.5 text-xs rounded-lg border border-slate-200 bg-white"
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Split Payment Ratio Settings */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-amber-50/60 border border-amber-200 rounded-2xl p-3.5">
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Razorpay Auto-Settlement to Vendor (% of total)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={95}
                    value={vendorSplitPercent}
                    onChange={(e) => setVendorSplitPercent(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs font-bold rounded-xl border border-amber-300 bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-extrabold text-slate-800 mb-1">
                    Vernunt Platform Commission (% of total)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={commissionPercent}
                    onChange={(e) => setCommissionPercent(Number(e.target.value))}
                    className="w-full px-3 py-1.5 text-xs font-bold rounded-xl border border-amber-300 bg-white"
                  />
                </div>
              </div>

              {/* Multi-Select Registered Vendors */}
              <div className="space-y-2">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800">
                  Select From Registered Vendors (Single or Multiple)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                  {registeredVendors.map((rv) => {
                    const checked = isRegisteredVendorAssigned(rv);
                    return (
                      <label
                        key={rv.id}
                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition-all ${
                          checked
                            ? 'border-teal-500 bg-teal-50/70'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRegisteredVendor(rv)}
                          className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-slate-900 truncate">{rv.storeName}</p>
                          <p className="text-[10px] text-slate-500 truncate">
                            {rv.phone || 'No mobile'} • {rv.email}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Add Pre-Linked / Pending Vendor */}
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
                <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                  <Plus className="w-4 h-4 text-teal-600" />
                  Pre-Link a New / Pending Vendor (Before Signup)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={newVendorName}
                    onChange={(e) => setNewVendorName(e.target.value)}
                    placeholder="Vendor Business Name *"
                    className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                  <input
                    type="tel"
                    value={newVendorPhone}
                    onChange={(e) => setNewVendorPhone(e.target.value)}
                    placeholder="10-Digit Mobile Number *"
                    className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                  <input
                    type="email"
                    value={newVendorEmail}
                    onChange={(e) => setNewVendorEmail(e.target.value)}
                    placeholder="Vendor Email (optional)"
                    className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    value={newVendorRzpAcc}
                    onChange={(e) => setNewVendorRzpAcc(e.target.value)}
                    placeholder="Razorpay Account ID (acc_...)"
                    className="px-3 py-2 text-xs font-mono rounded-xl border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    value={newVendorLat}
                    onChange={(e) => setNewVendorLat(e.target.value)}
                    placeholder="Latitude (e.g. 13.079981)"
                    className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    value={newVendorLng}
                    onChange={(e) => setNewVendorLng(e.target.value)}
                    placeholder="Longitude (e.g. 77.707431)"
                    className="px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddPendingVendor}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Vendor to Product
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />
            When a pre-linked vendor signs up with their mobile number, assigned products auto-link to their dashboard.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-white cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              disabled={saving || !selectedProductId}
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-extrabold shadow-sm disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              Save Assignments
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
