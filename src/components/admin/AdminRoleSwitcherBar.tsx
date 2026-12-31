import React, { useMemo, useState } from 'react';
import { Shield, Calendar, Store, Users, ArrowLeft, Eye, Search, UserCheck, X } from 'lucide-react';
import type { ChildProfile } from '../../types.ts';

export type AdminViewAsRole = 'admin' | 'host' | 'vendor' | 'parent';

interface AdminRoleSwitcherBarProps {
  isSuperAdmin: boolean;
  activeView: AdminViewAsRole;
  onSwitchView: (next: AdminViewAsRole) => void;
  impersonatedUser?: ChildProfile | null;
  availableUsers?: ChildProfile[];
  onSwitchAsUser?: (targetUser: ChildProfile) => void;
}

const VIEW_META: Record<Exclude<AdminViewAsRole, 'admin'>, { label: string; badgeClass: string }> = {
  host: { label: 'Event Host', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40' },
  vendor: { label: 'Marketplace Vendor', badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-400/40' },
  parent: { label: 'Parent App', badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/40' },
};

/**
 * Strictly Admin-only floating role & registered-user switcher.
 * Never renders for non-admin accounts and never mutates the underlying Admin Firebase Auth session.
 */
export const AdminRoleSwitcherBar: React.FC<AdminRoleSwitcherBarProps> = ({
  isSuperAdmin,
  activeView,
  onSwitchView,
  impersonatedUser = null,
  availableUsers = [],
  onSwitchAsUser,
}) => {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const filteredUsers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = availableUsers.filter((u) => Boolean(u && u.id));
    if (!q) return list.slice(0, 40);
    return list
      .filter((u) => {
        const hay = `${u.parentName || ''} ${u.childName || ''} ${u.email || ''} ${u.phoneNumber || ''} ${u.userRole || ''} ${(u as any).companyName || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 40);
  }, [availableUsers, searchTerm]);

  if (!isSuperAdmin || (activeView === 'admin' && !impersonatedUser)) return null;

  const meta = VIEW_META[activeView === 'admin' ? 'parent' : activeView];
  const actingLabel = impersonatedUser
    ? `Acting as: ${impersonatedUser.parentName || impersonatedUser.email || 'User'} (${impersonatedUser.userRole || 'Parent'})`
    : `Viewing as ${meta.label}`;

  return (
    <>
      {pickerOpen && onSwitchAsUser && (
        <div
          className="fixed inset-0 z-[9998] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white border border-slate-300 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-slate-950 text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-black">Switch &amp; Act as Any Registered User</span>
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 border-b border-slate-200 bg-slate-50">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search name, email, phone, company, or role..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:border-purple-500"
                  autoFocus
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No matching registered users found.
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const isCurrent = impersonatedUser?.id === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => {
                        onSwitchAsUser(u);
                        setPickerOpen(false);
                        setSearchTerm('');
                      }}
                      className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-2 hover:bg-purple-50 transition cursor-pointer ${
                        isCurrent ? 'bg-purple-50/90' : 'bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {u.parentName || u.childName || 'Unnamed User'}
                          {(u as any).companyName ? ` • ${(u as any).companyName}` : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {u.email || u.phoneNumber || u.id}
                        </p>
                      </div>
                      <span className="shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                        {isCurrent ? 'Active' : u.userRole || 'Parent'}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <div
        id="admin-role-switcher-bar"
        className="fixed bottom-16 md:bottom-4 left-1/2 -translate-x-1/2 z-[9995] max-w-[96vw] bg-slate-950/95 backdrop-blur-md text-white border border-slate-700/90 shadow-2xl rounded-2xl px-2.5 py-2 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar"
        role="region"
        aria-label="Admin role and user switcher"
      >
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold shrink-0 whitespace-nowrap ${
            impersonatedUser
              ? 'bg-purple-500/25 text-purple-100 border-purple-400/50'
              : meta.badgeClass
          }`}
        >
          {impersonatedUser ? (
            <UserCheck className="w-3.5 h-3.5 shrink-0 text-amber-300" />
          ) : (
            <Eye className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="max-w-[180px] sm:max-w-none truncate">{actingLabel}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onSwitchView('host')}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
              activeView === 'host'
                ? 'bg-amber-500 text-slate-950'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 shrink-0" />
            <span>Host</span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchView('vendor')}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
              activeView === 'vendor'
                ? 'bg-teal-500 text-slate-950'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <Store className="w-3.5 h-3.5 shrink-0" />
            <span>Vendor</span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchView('parent')}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap ${
              activeView === 'parent'
                ? 'bg-rose-500 text-white'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
            }`}
          >
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>Parent</span>
          </button>

          {onSwitchAsUser && availableUsers.length > 0 && (
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap"
              title="Switch to act as another registered user"
            >
              <UserCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Switch User</span>
            </button>
          )}
        </div>

        <div className="w-px h-5 bg-slate-700 shrink-0" />

        <button
          type="button"
          onClick={() => onSwitchView('admin')}
          className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-black flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>Back to Admin</span>
        </button>
      </div>
    </>
  );
};

export default AdminRoleSwitcherBar;
