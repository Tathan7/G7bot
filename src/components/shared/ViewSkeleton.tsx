import React from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type { LanguageCode } from '../../types/research';

interface ViewSkeletonProps {
  language?: LanguageCode;
  label?: string;
  variant?: 'default' | 'charts' | 'table' | 'document';
  isEmptyFallback?: boolean;
  onRetry?: () => void;
}

const DEFAULT_LOADING: Record<LanguageCode, string> = {
  fr: 'Chargement du module en cours...',
  en: 'Loading module...',
  zh: '正在加载模块...',
};

const EMPTY_DATA_TITLE: Record<LanguageCode, string> = {
  fr: 'Données de recherche indisponibles pour cette vue',
  en: 'Research data unavailable for this view',
  zh: '当前视图的研究数据暂不可用',
};

const EMPTY_DATA_RETRY: Record<LanguageCode, string> = {
  fr: 'Recharger les données',
  en: 'Reload data',
  zh: '重新加载数据',
};

export const ViewSkeleton: React.FC<ViewSkeletonProps> = ({
  language = 'fr',
  label,
  variant = 'default',
  isEmptyFallback = false,
  onRetry,
}) => {
  if (isEmptyFallback) {
    return (
      <div className="bg-[#f2e4d8] border-2 border-orange-500 rounded-xl p-8 text-center space-y-3">
        <p className="text-sm font-bold text-stone-950">{EMPTY_DATA_TITLE[language]}</p>
        {label && <p className="text-xs text-stone-700">{label}</p>}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{EMPTY_DATA_RETRY[language]}</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-6 space-y-5 animate-pulse"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Loader2 className="w-4 h-4 text-orange-700 animate-spin shrink-0" />
          <span className="text-xs font-bold text-stone-800">
            {label ?? DEFAULT_LOADING[language]}
          </span>
        </div>
        <div className="h-6 w-28 bg-orange-200 rounded-lg" />
      </div>

      {variant === 'charts' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-52 rounded-xl bg-[#e6dad1] border border-stone-400 p-4 space-y-3"
            >
              <div className="h-4 w-48 bg-stone-300 rounded" />
              <div className="h-32 w-full bg-orange-200/60 rounded-lg" />
            </div>
          ))}
        </div>
      )}

      {variant === 'table' && (
        <div className="rounded-xl bg-[#e6dad1] border border-stone-400 p-4 space-y-2.5">
          <div className="h-7 w-full bg-stone-300 rounded" />
          {[0, 1, 2, 3, 4].map((row) => (
            <div key={row} className="h-5 w-full bg-[#ddcfc4] rounded" />
          ))}
        </div>
      )}

      {variant === 'document' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 h-60 rounded-xl bg-[#e6dad1] border border-stone-400 p-4 space-y-2.5">
            <div className="h-4 w-40 bg-orange-200 rounded" />
            <div className="h-4 w-full bg-stone-300 rounded" />
            <div className="h-4 w-5/6 bg-stone-300 rounded" />
            <div className="h-4 w-2/3 bg-stone-300 rounded" />
          </div>
          <div className="lg:col-span-7 h-60 rounded-xl bg-[#e6dad1] border border-stone-400 p-4 space-y-3">
            <div className="h-5 w-52 bg-stone-300 rounded" />
            <div className="h-24 w-full bg-[#ddcfc4] rounded-lg" />
            <div className="h-20 w-full bg-[#ddcfc4] rounded-lg" />
          </div>
        </div>
      )}

      {variant === 'default' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[0, 1, 2].map((card) => (
            <div
              key={card}
              className="h-28 rounded-xl bg-[#e6dad1] border border-stone-400 p-4 space-y-2.5"
            >
              <div className="h-4 w-32 bg-orange-200 rounded" />
              <div className="h-3 w-full bg-stone-300 rounded" />
              <div className="h-3 w-3/4 bg-stone-300 rounded" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
