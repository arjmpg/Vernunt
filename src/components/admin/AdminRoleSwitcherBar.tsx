import React from 'react';
import { Shield, Calendar, Store, Users, ArrowLeft, Eye } from 'lucide-react';

export type AdminViewAsRole = 'admin' | 'host' | 'vendor' | 'parent';

interface AdminRoleSwitcherBarProps {
  isSuperAdmin: boolean;
  activeView: AdminViewAsRole;
  onSwitchView: (next: AdminViewAsRole) => void;
}

const VIEW_META: Record<Exclude<AdminViewAsRole, 'admin'>, { label: string; badgeClass: string }> = {
  host: { label: 'Event Host', badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-400/40' },
  vendor: { label: 'Marketplace Vendor', badgeClass: 'bg-teal-500/20 text-teal-300 border-teal-400/40' },
  parent: { label: 'Parent App', badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-400/40' },
};

/**
 * Strictly Admin-only floating role view switcher.
 * Never renders for non-admin accounts and never mutates the underlying Admin auth session.
 */
export const AdminRoleSwitcherBar: React.FC<AdminRoleSwitcherBarProps> = ({
  isSuperAdmin,
  activeView,
  onSwitchView,
}) => {
  if (!isSuperAdmin || activeView === 'admin') return null;

  const meta = VIEW_META[activeView];

  return (
    <div
      id="admin-role-switcher-bar"
      className="fixed bottom-16 md:bottom-4 left-1/2 -translate-x-1/2 z-[9995] max-w-[96vw] bg-slate-950/95 backdrop-blur-md text-white border border-slate-700/90 shadow-2xl rounded-2xl px-2.5 py-2 flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar"
      role="region"
      aria-label="Admin role view switcher"
    >
      <div className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold shrink-0 ${meta.badgeClass}`}>
        <Eye className="w-3.5 h-3.5 shrink-0" />
        <span>Viewing as {meta.label}</span>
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
  );
};

export default AdminRoleSwitcherBar;
