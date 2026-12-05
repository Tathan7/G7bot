import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import type { LanguageCode } from '../../types/research';

interface ViewErrorBoundaryProps {
  children: React.ReactNode;
  language: LanguageCode;
  viewName: string;
  onRetryData?: () => void;
  onReturnHome?: () => void;
}

interface ViewErrorBoundaryState {
  error: Error | null;
}

const COPY: Record<
  LanguageCode,
  { title: string; subtitle: string; retry: string; home: string }
> = {
  fr: {
    title: 'Incident isolé dans cette vue',
    subtitle:
      'Une donnée manquante ou une erreur de calcul a empêché l’affichage de ce module. Le reste de l’espace de travail reste disponible.',
    retry: 'Réessayer cette vue',
    home: 'Retour au Centre de Contrôle',
  },
  en: {
    title: 'Isolated view error',
    subtitle:
      'A missing value or calculation error prevented this module from rendering. The rest of the workspace remains intact.',
    retry: 'Retry this view',
    home: 'Back to Control Center',
  },
  zh: {
    title: '当前视图出现异常',
    subtitle: '由于缺少数据或计算错误，此模块暂时无法显示。应用的其他部分仍可正常使用。',
    retry: '重试此视图',
    home: '返回控制中心',
  },
};

export class ViewErrorBoundary extends React.Component<
  ViewErrorBoundaryProps,
  ViewErrorBoundaryState
> {
  constructor(props: ViewErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ViewErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error(`[ViewErrorBoundary:${this.props.viewName}]`, error, info.componentStack);
  }

  componentDidUpdate(prevProps: ViewErrorBoundaryProps): void {
    if (prevProps.viewName !== this.props.viewName && this.state.error) {
      this.setState({ error: null });
    }
  }

  handleReset = () => {
    this.setState({ error: null });
    this.props.onRetryData?.();
  };

  render() {
    if (this.state.error) {
      const copy = COPY[this.props.language] ?? COPY.fr;
      return (
        <div
          role="alert"
          className="bg-[#f2e4d8] border-2 border-red-600 rounded-xl p-6 sm:p-8 space-y-4 shadow-sm"
        >
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-lg bg-red-200 border border-red-500 text-red-900 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-red-800">
                {this.props.viewName}
              </div>
              <h2 className="text-base font-bold text-stone-950">{copy.title}</h2>
              <p className="text-xs text-stone-800 leading-relaxed">{copy.subtitle}</p>
              {this.state.error.message && (
                <pre className="mt-2 p-2.5 rounded-lg bg-[#e6dad1] border border-stone-400 text-[11px] font-mono text-red-950 overflow-x-auto">
                  {this.state.error.message}
                </pre>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{copy.retry}</span>
            </button>
            {this.props.onReturnHome && (
              <button
                type="button"
                onClick={this.props.onReturnHome}
                className="px-4 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700"
              >
                {copy.home}
              </button>
            )}
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
