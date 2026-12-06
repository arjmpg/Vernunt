import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Home,
  ShieldCheck,
} from 'lucide-react';
import { PartnerApplication } from '../../types/partnerOnboarding.ts';
import VernuntLogo from '../VernuntLogo.tsx';
import CrecheOnboardingWizard from './CrecheOnboardingWizard.tsx';
import CorporateOnboardingWizard from './CorporateOnboardingWizard.tsx';
import PartnerStatusAndWorkspace from './PartnerStatusAndWorkspace.tsx';

type PortalView = 'LANDING' | 'CRECHE_WIZARD' | 'CORPORATE_WIZARD' | 'STATUS_WORKSPACE';

export default function PartnerOnboardingPortal() {
  const [view, setView] = useState<PortalView>('LANDING');
  const [editingApplication, setEditingApplication] = useState<PartnerApplication | null>(null);
  const [activeStatusApp, setActiveStatusApp] = useState<PartnerApplication | null>(null);

  const handleSubmitted = (application: PartnerApplication) => {
    setEditingApplication(null);
    setActiveStatusApp(application);
    setView('STATUS_WORKSPACE');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditResubmit = (application: PartnerApplication) => {
    setEditingApplication(application);
    setView(application.partnerType === 'creche' ? 'CRECHE_WIZARD' : 'CORPORATE_WIZARD');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col antialiased">
      {/* Minimal Institutional Top Bar — Strictly Unlisted B2B Portal */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setEditingApplication(null);
              setView('LANDING');
            }}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <VernuntLogo size="xs" showText={false} animated={false} />
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black tracking-tight text-slate-900 font-serif">
                  <span className="text-rose-600">vern</span>
                  <span className="text-amber-500">unt</span>
                </span>
                <span className="text-slate-300">|</span>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-800">
                  B2B Partner &amp; Corporate Onboarding
                </span>
              </div>
            </div>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setView('STATUS_WORKSPACE')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition cursor-pointer ${
                view === 'STATUS_WORKSPACE'
                  ? 'bg-blue-50 border-blue-600 text-blue-800'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-blue-700" />
              <span>Track Application Status</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {view === 'LANDING' && (
          <div className="space-y-10">
            {/* Hero Intro */}
            <div className="max-w-3xl space-y-3">
              <div className="text-xs font-bold uppercase tracking-wider text-blue-700">
                Bengaluru Statutory Crèche Network &amp; Corporate Childcare Portal
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
                Institutional Onboarding for Crèche Partners &amp; Corporate HR Teams
              </h1>
              <p className="text-base text-slate-600 leading-relaxed">
                Complete compliance verification, execute your Master Service Agreement digitally, and activate statutory 500m crèche hubs or corporate childcare credit pools across Bengaluru.
              </p>
            </div>

            {/* Two Primary Role Selection Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Option 1: Crèche / Daycare Center */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6 hover:border-blue-400 transition">
                <div className="space-y-4">
                  <div className="w-11 h-11 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center">
                    <Home className="w-5 h-5 text-blue-700" />
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-blue-700 mb-1">
                      Partner Facility Onboarding
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">
                      I am a Crèche / Daycare Center
                    </h2>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      Register your Bengaluru crèche or daycare center as a Verified Vernunt Statutory Partner Hub to receive corporate referrals and guaranteed settlement payouts.
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>500m Tech Park Statutory Hub qualification &amp; Verified Partner Badge</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Option A Zero-Retainer Priority or Option B Nominal Standby Retainer</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Auto-generated Master Partner Agreement, Draft PDF &amp; live directory listing</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingApplication(null);
                    setView('CRECHE_WIZARD');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-blue-700 text-white hover:bg-blue-800 transition cursor-pointer"
                >
                  <span>Start Crèche Onboarding</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Option 2: Corporate Employer / HR Team */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col justify-between space-y-6 hover:border-blue-400 transition">
                <div className="space-y-4">
                  <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-slate-800" />
                  </div>
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Corporate Childcare &amp; Compliance Onboarding
                    </div>
                    <h2 className="text-xl font-bold text-slate-900">
                      I am a Corporate Employer / HR Team
                    </h2>
                    <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                      Fulfill Karnataka Maternity Benefit Act 500m crèche compliance while giving Bengaluru employees portable childcare credits near home or office.
                    </p>
                  </div>

                  <ul className="space-y-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Guaranteed ECCE-compliant crèche within 500m + Bengaluru Network Portability</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Direct B2B GST invoicing, tax deduction schedules &amp; monthly audit certificates</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>Auto-generated Corporate MSA &amp; instant 500m Compliance Certificate upon approval</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setEditingApplication(null);
                    setView('CORPORATE_WIZARD');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-xl bg-slate-900 text-white hover:bg-slate-800 transition cursor-pointer"
                >
                  <span>Start Corporate Onboarding</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Process Transparency Strip */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div className="flex items-start gap-3">
                <FileText className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-slate-900">1. Structured Verification</div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Submit entity, GST/PAN, facility or office details, and compliance documents in a guided 4-step workflow.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-slate-900">2. Auto-Generated Legal Execution</div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Review your populated Master Agreement or Corporate MSA, download a Draft PDF, and execute digitally with full audit logging.
                  </p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <ClipboardCheck className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-slate-900">3. Instant Admin Activation</div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                    Once Vernunt Admin verifies and approves, your Partner Workspace, directory listing, or 500m Compliance Certificate unlocks immediately.
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {view === 'CRECHE_WIZARD' && (
          <CrecheOnboardingWizard
            initialApplication={editingApplication}
            onBackToSelection={() => {
              setEditingApplication(null);
              setView('LANDING');
            }}
            onSubmitted={handleSubmitted}
          />
        )}

        {view === 'CORPORATE_WIZARD' && (
          <CorporateOnboardingWizard
            initialApplication={editingApplication}
            onBackToSelection={() => {
              setEditingApplication(null);
              setView('LANDING');
            }}
            onSubmitted={handleSubmitted}
          />
        )}

        {view === 'STATUS_WORKSPACE' && (
          <PartnerStatusAndWorkspace
            initialApplication={activeStatusApp}
            onBackToSelection={() => setView('LANDING')}
            onEditResubmit={handleEditResubmit}
          />
        )}
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Vernunt Institutional Onboarding · Bengaluru, Karnataka, India</span>
          <span>Confidential B2B Portal · Protected Electronic Execution under IT Act, 2000</span>
        </div>
      </footer>
    </div>
  );
}
