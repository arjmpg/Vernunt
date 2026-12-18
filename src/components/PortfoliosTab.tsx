import React, { useState } from 'react';
import { ChildProfile } from '../types.ts';
import { Award, ShieldCheck, Sparkles, Activity } from 'lucide-react';
import confettiDefault from 'canvas-confetti';

interface PortfoliosTabProps {
  currentProfile: ChildProfile | null;
}

export default function PortfoliosTab({ currentProfile }: PortfoliosTabProps) {
  const childName = currentProfile?.childName || 'Your Child';

  const [safetyChecklist] = useState([
    { name: 'Verified Parent Profile & Neighborhood Check', date: '2026-03-01', status: 'Verified', reference: 'VER-PAR-1042' },
    { name: 'Emergency Contact & Pickup Preferences Ready', date: '2026-03-05', status: 'Active', reference: 'VER-EMG-2219' },
    { name: 'Playdate Drop-Off Handshake PIN Enabled', date: '2026-03-10', status: 'Enabled', reference: 'VER-PIN-8840' },
  ]);

  const [medals, setMedals] = useState([
    { title: 'Junior Swimming level-1 certificate', class: 'YMCA Play Athletics 2025', date: '2025-08-11' },
    { title: 'Master Crayon Sketch honor', class: 'Central Park Little Painters 2026', date: '2026-01-10' }
  ]);

  const [activityLogs] = useState([
    { date: '2026-01-01', milestone: 'Outdoor Park Play', badge: '5 Playdates' },
    { date: '2026-03-01', milestone: 'Art & Craft Workshop', badge: '3 Sessions' },
    { date: '2026-05-01', milestone: 'Toy Swap & Reading Circle', badge: '4 Books' },
  ]);

  const [showAddMedal, setShowAddMedal] = useState(false);
  const [newMedalTitle, setNewMedalTitle] = useState('');
  const [newMedalClass, setNewMedalClass] = useState('');

  const handleAddMedal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMedalTitle.trim() || !newMedalClass.trim()) return;

    setMedals([...medals, {
      title: newMedalTitle.trim(),
      class: newMedalClass.trim(),
      date: new Date().toISOString().substring(0, 10)
    }]);

    setNewMedalTitle('');
    setNewMedalClass('');
    setShowAddMedal(false);

    confettiDefault({
      particleCount: 60,
      spread: 45,
      colors: ['#3b82f6', '#f59e0b']
    });
  };

  return (
    <div id="portfolios-tab" className="space-y-6">
      {/* Header */}
      <div>
        <h3 id="portfolio-title" className="text-xl font-bold text-slate-800 font-serif flex items-center gap-1.5">
          <Award className="w-6 h-6 text-orange-500" /> Digital Milestone Portfolio & Safety Vault
        </h3>
        <p id="portfolio-subtitle" className="text-xs text-slate-500">Document {childName}'s playdate safety preferences, creative milestones, and playground achievements.</p>
      </div>

      <div id="portfolio-grid-layout" className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Card 1: Playdate Safety Credentials */}
        <div id="safety-vault-card" className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-4">
          <div id="safety-header" className="flex justify-between items-center">
            <h4 className="font-bold text-sm uppercase tracking-wider text-slate-400 font-serif flex items-center gap-1.5">
              <ShieldCheck className="w-5 h-5 text-emerald-500 fill-emerald-50" /> Playdate Safety Readiness
            </h4>
            <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 border border-emerald-100 px-2 py-0.5 rounded-full uppercase">
              100% Verified
            </span>
          </div>

          <div id="safety-checklist" className="space-y-3">
            {safetyChecklist.map((item, idx) => (
              <div id={`safety-item-${idx}`} key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between text-xs transition hover:bg-slate-100/50">
                <div className="space-y-1">
                  <span className="font-bold text-slate-800 block">{item.name}</span>
                  <span className="text-[10px] text-slate-400 font-medium select-all">Reference ID: {item.reference}</span>
                </div>
                <div className="text-right">
                  <span className="block font-bold text-emerald-600">{item.status}</span>
                  <span className="text-[10.5px] text-slate-400 font-medium">Updated: {item.date}</span>
                </div>
              </div>
            ))}
          </div>

          <p id="safety-warning-spec" className="text-[10px] text-slate-400">
            * Playdate safety preferences and neighborhood verification checks are managed directly by parents. Verified profiles receive the Green Verified badge.
          </p>
        </div>

        {/* Card 2: Agility achievements & honors */}
        <div id="achievements-vault-card" className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-5">
          <div id="medals-header" className="flex justify-between items-center">
            <h4 className="font-bold text-sm uppercase tracking-wider text-slate-400 font-serif flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-orange-500 animate-spin-slow" /> Creative Milestones & Awards
            </h4>
            
            <button
              id="btn-trigger-add-medal"
              onClick={() => setShowAddMedal(!showAddMedal)}
              type="button"
              className="text-xs font-bold text-orange-600 hover:text-orange-700 hover:underline flex items-center gap-1"
            >
              + Log Achievement
            </button>
          </div>

          {showAddMedal && (
            <form id="add-medal-form" onSubmit={handleAddMedal} className="p-4 bg-amber-50/50 rounded-2xl border border-amber-100 space-y-3 animate-fade-in">
              <p className="text-[11px] font-bold text-amber-800">Add custom child medal, certificate, or learning skill banner</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <input
                  id="input-medal-title"
                  type="text"
                  required
                  placeholder="e.g. Master Lego Builder"
                  value={newMedalTitle}
                  onChange={(e) => setNewMedalTitle(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:ring-4 focus:ring-amber-200"
                />
                <input
                  id="input-medal-class"
                  type="text"
                  required
                  placeholder="e.g. Daycare Painting Class 1"
                  value={newMedalClass}
                  onChange={(e) => setNewMedalClass(e.target.value)}
                  className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs outline-none focus:ring-4 focus:ring-amber-200"
                />
              </div>
              <div className="flex justify-end gap-2 text-xs pt-1">
                <button 
                  id="btn-medal-cancel"
                  type="button" 
                  onClick={() => setShowAddMedal(false)} 
                  className="px-2.5 py-1 text-slate-500 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button 
                  id="btn-medal-save"
                  type="submit" 
                  className="px-3 py-1 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white font-bold rounded-lg shadow-sm"
                >
                  Confirm Award
                </button>
              </div>
            </form>
          )}

          <div id="medals-list" className="space-y-3">
            {medals.map((med, idx) => (
              <div id={`medal-item-${idx}`} key={idx} className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex items-center justify-between text-xs transition hover:bg-slate-100/50">
                <div className="flex items-center gap-3">
                  <div className="p-2 bg-amber-100 text-amber-700 rounded-xl">
                    <Award className="w-5 h-5 animate-bounce" />
                  </div>
                  <div>
                    <span className="font-bold text-slate-800 block">{med.title}</span>
                    <span className="text-[10px] text-slate-400 font-semibold">{med.class}</span>
                  </div>
                </div>
                <span className="text-[10.5px] text-slate-400 font-medium">Earned: {med.date}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Card 3: Activity & Playtime Milestones */}
        <div id="activity-milestones-card" className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-4 lg:col-span-2">
          <h4 className="font-bold text-sm uppercase tracking-wider text-slate-400 font-serif flex items-center gap-1.5">
            <Activity className="w-5 h-5 text-indigo-500" /> Playtime &amp; Learning Milestones
          </h4>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {activityLogs.map((log, idx) => (
              <div id={`activity-log-${idx}`} key={idx} className="p-4 bg-indigo-50/30 rounded-2xl border border-indigo-150 flex justify-between items-center text-xs">
                <div>
                  <span className="text-slate-400 font-medium block text-[10px] uppercase">Milestone Date</span>
                  <span className="font-bold text-slate-700">{log.date}</span>
                </div>
                <div className="text-right">
                  <span className="text-slate-400 font-medium block text-[10px] uppercase">{log.milestone}</span>
                  <span className="font-black text-indigo-700 text-base">{log.badge}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
