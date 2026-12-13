import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  MessageSquareText,
  RotateCcw,
  Send,
  X,
} from 'lucide-react';
import {
  GuideAction,
  GuideActionId,
  GuideReply,
  GuideUserContext,
  QUICK_GUIDE_TOPICS,
  resolveVernuntGuideQuery,
} from '../../data/vernuntGuideKnowledge.ts';

interface ChatEntry {
  id: string;
  sender: 'guide' | 'user';
  text?: string;
  reply?: GuideReply;
  timestamp: string;
}

export interface VernuntGuideChatProps {
  context: GuideUserContext;
  onAction: (actionId: GuideActionId) => void;
}

function formatShortTime(date: Date): string {
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function buildWelcomeEntry(context: GuideUserContext): ChatEntry {
  return {
    id: 'guide-welcome',
    sender: 'guide',
    timestamp: formatShortTime(new Date()),
    reply: {
      topicId: 'welcome',
      title: context.parentName
        ? `Hi ${context.parentName}, how can I help?`
        : 'Welcome to Vernunt Guide',
      body: context.isSignedIn
        ? `Ask any question about completing verification, finding playmates in ${context.localityName}, booking events, shopping in the Store, or joining as a partner.`
        : 'Need help getting started? Ask any question about signing up, Aadhaar verification, playmates, events, the Store, or partner onboarding.',
      actions: context.isSignedIn
        ? [
            ...(context.isKycVerified
              ? [{ id: 'open_radar' as GuideActionId, label: 'Explore Playmates', primary: true }]
              : [{ id: 'open_aadhaar' as GuideActionId, label: 'Complete Aadhaar KYC', primary: true }]),
            { id: 'open_help_center', label: 'Help Center' },
          ]
        : [
            { id: 'open_parent_auth', label: 'Start Parent Sign Up', primary: true },
            { id: 'open_partner_onboarding', label: 'Partner Onboarding' },
          ],
    },
  };
}

export const VernuntGuideChat: React.FC<VernuntGuideChatProps> = ({
  context,
  onAction,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState('');
  const [messages, setMessages] = useState<ChatEntry[]>(() => [
    buildWelcomeEntry(context),
  ]);
  const [showOnboardingChecklist, setShowOnboardingChecklist] = useState(true);
  const [hasBottomActionBar, setHasBottomActionBar] = useState<boolean>(() =>
    typeof document !== 'undefined'
      ? Boolean(document.getElementById('multi-quote-fixed-action-bar'))
      : false
  );

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onBarToggle = (e: Event) => {
      const customEvent = e as CustomEvent<boolean>;
      setHasBottomActionBar(Boolean(customEvent.detail));
    };
    window.addEventListener('vernunt-action-bar-visible', onBarToggle);
    return () => window.removeEventListener('vernunt-action-bar-visible', onBarToggle);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen]);

  useEffect(() => {
    if (isOpen) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 120);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen]);

  const handleSendQuery = (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    const now = formatShortTime(new Date());
    const userMsg: ChatEntry = {
      id: `user-${Date.now()}`,
      sender: 'user',
      text: trimmed,
      timestamp: now,
    };

    const reply = resolveVernuntGuideQuery(trimmed, context);
    const guideMsg: ChatEntry = {
      id: `guide-${Date.now() + 1}`,
      sender: 'guide',
      reply,
      timestamp: now,
    };

    setMessages((prev) => [...prev, userMsg, guideMsg]);
    setInputValue('');
    setShowOnboardingChecklist(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    handleSendQuery(inputValue);
  };

  const handleReset = () => {
    setMessages([buildWelcomeEntry(context)]);
    setShowOnboardingChecklist(true);
    setInputValue('');
  };

  const handleTriggerAction = (action: GuideAction) => {
    onAction(action.id);
    setIsOpen(false);
  };

  const completedStepsCount =
    (context.isSignedIn ? 1 : 0) + (context.isKycVerified ? 1 : 0);

  return (
    <>
      {!isOpen && (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          aria-label="Open Vernunt App Guide Chat"
          className={`fixed right-3 md:right-6 z-[40] inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-full bg-slate-900/95 text-white text-xs sm:text-sm font-semibold shadow-lg hover:bg-slate-800 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-2 whitespace-nowrap shrink-0 cursor-pointer ${
            hasBottomActionBar
              ? 'bottom-[138px] sm:bottom-[142px]'
              : 'bottom-20 md:bottom-6'
          }`}
        >
          <MessageSquareText className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>App Guide</span>
        </button>
      )}

      {isOpen && (
        <aside
          aria-label="Vernunt Onboarding and App Guide Chat"
          className={`fixed right-3 sm:right-6 z-[45] w-[calc(100vw-1.5rem)] sm:w-[400px] max-h-[min(620px,74vh)] flex flex-col bg-white border border-slate-200 rounded-2xl shadow-2xl overflow-hidden ${
            hasBottomActionBar
              ? 'bottom-[138px] sm:bottom-[142px]'
              : 'bottom-20 md:bottom-6'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-4 py-3.5 border-b border-slate-200 bg-white shrink-0">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 leading-tight truncate">
                Vernunt App Guide
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                Onboarding &amp; feature help · Free instant answers
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleReset}
                title="Reset conversation"
                aria-label="Reset conversation"
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                title="Close App Guide"
                aria-label="Close App Guide"
                className="inline-flex items-center justify-center w-10 h-10 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Scrollable body */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-4 space-y-4 bg-slate-50/60"
          >
            {/* Compact Onboarding Progress Checklist (only shown before conversation grows) */}
            {showOnboardingChecklist && (
              <div className="bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-xs font-semibold text-slate-900">
                    Onboarding Checklist
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {completedStepsCount}/2 completed
                  </span>
                </div>
                <div className="divide-y divide-slate-100">
                  <button
                    type="button"
                    onClick={() =>
                      handleTriggerAction({
                        id: context.isSignedIn ? 'open_profile' : 'open_parent_auth',
                        label: 'Account',
                      })
                    }
                    className="w-full flex items-center justify-between gap-2 py-2 text-left hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded"
                  >
                    <span className="flex items-center gap-2 text-xs text-slate-700">
                      {context.isSignedIn ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {context.isSignedIn
                          ? 'Parent account created'
                          : 'Create your parent account & photo'}
                      </span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      handleTriggerAction({ id: 'open_aadhaar', label: 'Aadhaar KYC' })
                    }
                    className="w-full flex items-center justify-between gap-2 py-2 text-left hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 rounded"
                  >
                    <span className="flex items-center gap-2 text-xs text-slate-700">
                      {context.isKycVerified ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle className="w-4 h-4 text-slate-300 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {context.isKycVerified
                          ? 'Aadhaar safety KYC verified'
                          : 'Complete Aadhaar KYC (under 3 MB)'}
                      </span>
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Quick topic buttons */}
            <div>
              <p className="text-xs font-medium text-slate-500 mb-2">
                Common questions
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_GUIDE_TOPICS.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    onClick={() => handleSendQuery(topic.query)}
                    className="px-3 py-1.5 min-h-[34px] text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 whitespace-nowrap"
                  >
                    {topic.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Messages */}
            <div className="space-y-3" role="log" aria-live="polite">
              {messages.map((entry) => {
                if (entry.sender === 'user') {
                  return (
                    <div key={entry.id} className="flex flex-col items-end">
                      <div className="max-w-[85%] px-3.5 py-2.5 rounded-2xl rounded-br-sm bg-slate-900 text-white text-sm leading-relaxed">
                        {entry.text}
                      </div>
                      <span className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {entry.timestamp}
                      </span>
                    </div>
                  );
                }

                const reply = entry.reply;
                if (!reply) return null;

                return (
                  <div key={entry.id} className="flex flex-col items-start">
                    <div className="w-full max-w-[95%] px-4 py-3.5 rounded-2xl rounded-bl-sm bg-white border border-slate-200 text-slate-800 space-y-2.5">
                      <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                        {reply.title}
                      </h3>
                      <p className="text-xs sm:text-[13px] text-slate-600 leading-relaxed">
                        {reply.body}
                      </p>

                      {reply.steps && reply.steps.length > 0 && (
                        <ol className="space-y-1.5 pt-1 text-xs sm:text-[13px] text-slate-700 list-decimal list-inside">
                          {reply.steps.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                      )}

                      {reply.actions && reply.actions.length > 0 && (
                        <div className="flex flex-wrap gap-2 pt-1.5">
                          {reply.actions.map((action) => (
                            <button
                              key={action.id}
                              type="button"
                              onClick={() => handleTriggerAction(action)}
                              className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[36px] text-xs font-semibold rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 whitespace-nowrap ${
                                action.primary
                                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
                              }`}
                            >
                              <span>{action.label}</span>
                              <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      )}

                      {reply.followUps && reply.followUps.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 flex flex-col gap-1">
                          {reply.followUps.map((q) => (
                            <button
                              key={q}
                              type="button"
                              onClick={() => handleSendQuery(q)}
                              className="text-left text-xs text-emerald-700 hover:text-emerald-900 hover:underline py-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded"
                            >
                              {q}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-400 mt-1 tabular-nums">
                      Vernunt Guide · {entry.timestamp}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Input composer */}
          <form
            onSubmit={handleSubmit}
            className="flex items-center gap-2 p-3 border-t border-slate-200 bg-white shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              placeholder="Ask about onboarding, KYC, events, store..."
              aria-label="Ask a question about Vernunt"
              className="flex-1 min-w-0 h-10 px-3 text-sm text-slate-900 placeholder:text-slate-400 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-slate-900 transition-colors"
            />
            <button
              type="submit"
              disabled={!inputValue.trim()}
              aria-label="Send question"
              className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 focus-visible:ring-offset-1 shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
            </button>
          </form>
        </aside>
      )}
    </>
  );
};
