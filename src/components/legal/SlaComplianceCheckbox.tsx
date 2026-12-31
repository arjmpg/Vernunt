import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { getSLAForRole } from '../../data/slaAgreements.ts';
import ServiceLevelAgreementModal from './ServiceLevelAgreementModal.tsx';

interface SlaComplianceCheckboxProps {
  id?: string;
  roleOrType?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
  compact?: boolean;
  className?: string;
}

export const SlaComplianceCheckbox: React.FC<SlaComplianceCheckboxProps> = ({
  id = 'signup-sla-checkbox',
  roleOrType = 'parent',
  checked,
  onChange,
  error,
  compact = false,
  className = ''
}) => {
  const [showModal, setShowModal] = useState(false);
  const sla = getSLAForRole(roleOrType);

  return (
    <div
      className={`rounded-xl border transition ${
        error
          ? 'bg-rose-50 border-rose-300'
          : checked
          ? 'bg-emerald-50/70 border-emerald-200'
          : 'bg-indigo-50/60 border-indigo-200'
      } ${compact ? 'p-2.5' : 'p-3'} ${className}`}
    >
      <label htmlFor={id} className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          type="checkbox"
          id={id}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 cursor-pointer shrink-0"
        />
        <span className={`${compact ? 'text-[11px]' : 'text-xs'} text-slate-800 leading-snug font-medium`}>
          <span className="inline-flex items-center gap-1 font-bold text-indigo-950 mr-1">
            <ShieldCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
            <span>Service Level Agreement (SLA) Compliance:</span>
          </span>
          I have read and agree to comply with the{' '}
          <button
            type="button"
            onClick={(ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              setShowModal(true);
            }}
            className="text-indigo-700 underline font-extrabold hover:text-indigo-900 cursor-pointer"
          >
            {sla.officialName} (v{sla.version})
          </button>{' '}
          and safety standards. <span className="text-rose-600 font-bold">*</span>
        </span>
      </label>

      {error && (
        <p className="text-[11px] font-bold text-rose-600 mt-1.5 pl-6">
          {error}
        </p>
      )}

      <ServiceLevelAgreementModal
        isOpen={showModal}
        roleOrType={roleOrType}
        onClose={() => setShowModal(false)}
        showAcceptButton
        isAccepted={checked}
        onAccept={() => {
          onChange(true);
          setShowModal(false);
        }}
      />
    </div>
  );
};

export default SlaComplianceCheckbox;
