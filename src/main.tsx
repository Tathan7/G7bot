import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  handleResetStorageAndReload = () => {
    try {
      localStorage.clear();
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#e6dad1] text-stone-900 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-[#f2e4d8] border-2 border-red-600 rounded-xl p-6 space-y-4">
            <h1 className="text-lg font-bold text-red-900">
              Erreur au chargement de l’application
            </h1>
            <p className="text-xs text-stone-800 leading-relaxed">
              {this.state.error.message || 'Une erreur inattendue est survenue.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700"
              >
                Recharger la page
              </button>
              <button
                type="button"
                onClick={this.handleResetStorageAndReload}
                className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700"
              >
                Réinitialiser le cache local et relancer
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);
