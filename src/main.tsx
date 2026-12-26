import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

async function clearCachesAndReload() {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((k) => window.caches.delete(k)));
    }
  } catch {
    // Ignore storage/SW errors on restricted domains
  }
  window.location.reload();
}

function recoverFromChunkError() {
  try {
    const key = 'kartx-chunk-reload-done';
    if (!window.sessionStorage.getItem(key)) {
      window.sessionStorage.setItem(key, '1');
      void clearCachesAndReload();
    }
  } catch {
    // Ignore sessionStorage restrictions
  }
}

window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  recoverFromChunkError();
});

window.addEventListener('unhandledrejection', (event) => {
  const msg = String(event?.reason?.message || event?.reason || '');
  if (/Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk/i.test(msg)) {
    recoverFromChunkError();
  }
});

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Something went wrong while loading Kartx.' };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error captured cleanly by UI fallback to avoid blank white screen
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F9FAFB] dark:bg-[#0B1220] px-6 text-center">
          <div className="max-w-md w-full rounded-2xl border border-gray-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 shadow-sm space-y-4">
            <h1 className="text-xl font-bold text-[#1E3A8A] dark:text-[#0EA5E9]">Kartx</h1>
            <p className="text-sm text-gray-600 dark:text-slate-300">
              Page couldn&apos;t load properly. Please refresh once.
            </p>
            <p className="text-xs text-gray-400 break-words">{this.state.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#1E3A8A] hover:bg-[#172D6B] text-white text-sm font-semibold cursor-pointer active:scale-[0.97] transition"
              >
                Reload Kartx
              </button>
              <button
                type="button"
                onClick={() => void clearCachesAndReload()}
                className="inline-flex items-center justify-center px-4 py-2.5 rounded-lg border border-gray-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-gray-700 dark:text-slate-200 hover:border-[#F97316] text-sm font-semibold cursor-pointer active:scale-[0.97] transition"
              >
                Clear Cache &amp; Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  try {
    window.sessionStorage.removeItem('kartx-chunk-reload-done');
  } catch {
    // Ignore storage errors
  }
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>,
  );
}
