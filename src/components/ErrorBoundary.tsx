import React, { Component, ErrorInfo, ReactNode } from 'react';
import { RotateCcw, AlertTriangle } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

const CHUNK_RELOAD_KEY = 'vernunt_chunk_reload_at';

function isChunkLoadError(error: Error | null): boolean {
  if (!error) return false;
  const msg = String(error.message || error);
  return /Failed to fetch dynamically imported module|Loading chunk|Importing a module script failed|error loading dynamically imported module/i.test(msg);
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[Vernunt Uncaught Render Error]:', error, errorInfo);
    if (isChunkLoadError(error)) {
      try {
        const lastAttempt = Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || '0');
        if (Date.now() - lastAttempt > 15000) {
          sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now()));
          window.location.reload();
          return;
        }
      } catch {
        // ignore storage errors
      }
    }
    this.setState({ errorInfo });
  }

  private handleReload = () => {
    try {
      sessionStorage.removeItem(CHUNK_RELOAD_KEY);
    } catch {
      // ignore
    }
    window.location.reload();
  };

  private handleResetCache = () => {
    try {
      localStorage.removeItem('vernunt_auth_session');
      localStorage.removeItem('vernunt_active_user_id');
      localStorage.removeItem('vernunt_language_pref');
      sessionStorage.clear();
    } catch (e) {
      console.debug('Cache reset error:', e);
    }
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      const chunkError = isChunkLoadError(this.state.error);
      return (
        <div className="min-h-screen bg-slate-900 text-slate-100 flex items-center justify-center p-4">
          <div className="max-w-md w-full bg-slate-800 border border-slate-700/80 rounded-3xl p-6 md:p-8 space-y-6 text-center shadow-2xl">
            <div className="w-14 h-14 bg-red-500/10 border border-red-500/30 rounded-2xl flex items-center justify-center mx-auto text-red-400">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <h2 className="text-xl font-bold text-white">
                {chunkError ? 'New update available' : 'Something went wrong'}
              </h2>
              <p className="text-xs text-slate-400 leading-relaxed">
                {chunkError
                  ? 'A module failed to load after a recent update or brief network drop. Reload to fetch the latest version.'
                  : 'An unexpected interface issue occurred. You can safely reload the app or reset the session cache.'}
              </p>
            </div>

            {this.state.error && !chunkError && (
              <div className="bg-slate-950/70 border border-slate-700/60 rounded-xl p-3 text-left">
                <p className="text-[11px] font-mono text-red-300 break-words line-clamp-3">
                  {this.state.error.message || String(this.state.error)}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="w-full py-3 bg-orange-500 hover:bg-orange-600 text-white font-bold text-xs rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reload Application</span>
              </button>

              <button
                type="button"
                onClick={this.handleResetCache}
                className="w-full py-2.5 bg-slate-700 hover:bg-slate-600 text-slate-300 font-semibold text-xs rounded-xl transition cursor-pointer"
              >
                Reset Session & Reload
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export class OptionalChunkErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  public state = { failed: false };

  public static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  public componentDidCatch(error: Error) {
    console.warn('[Vernunt Optional Overlay Skipped]:', error?.message || error);
  }

  public render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

export default ErrorBoundary;
