import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Download, FileText, FolderOpen, Loader2 } from 'lucide-react';
import type { LanguageCode } from '../../types/research';

interface ResearchAssetItem {
  filename: string;
  kind: 'pdf' | 'csv' | 'markdown';
  sizeBytes: number;
}

interface LazyResearchAssetsPanelProps {
  language: LanguageCode;
}

const LABELS: Record<
  LanguageCode,
  { title: string; subtitle: string; toggleOpen: string; toggleClose: string; loading: string; err: string }
> = {
  fr: {
    title: 'Archives PDF du cours & CSV sources (chargement à la demande)',
    subtitle:
      'Ces documents volumineux ne sont jamais téléchargés au démarrage pour garder l’app rapide. Cliquez pour lister et ouvrir un fichier.',
    toggleOpen: 'Charger la liste des fichiers',
    toggleClose: 'Masquer la liste',
    loading: 'Chargement du catalogue...',
    err: 'Impossible de charger la liste des archives.',
  },
  en: {
    title: 'Course PDFs & Source CSV Archives (Lazy On-Demand)',
    subtitle:
      'Heavy documents stay on the server until requested so startup remains fast. Click to browse and download any source file.',
    toggleOpen: 'Load archive list',
    toggleClose: 'Hide list',
    loading: 'Loading archive catalog...',
    err: 'Could not load research archives.',
  },
  zh: {
    title: '课程 PDF 与原始 CSV 资料库（按需懒加载）',
    subtitle: '大型文件仅在点击查看时按需从服务器加载，确保页面启动迅速。',
    toggleOpen: '按需加载文件目录',
    toggleClose: '收起目录',
    loading: '正在加载资料目录...',
    err: '无法加载资料库列表。',
  },
};

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export const LazyResearchAssetsPanel: React.FC<LazyResearchAssetsPanelProps> = ({ language }) => {
  const lbl = LABELS[language] ?? LABELS.fr;
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [assets, setAssets] = useState<ResearchAssetItem[] | null>(null);

  const handleToggle = async () => {
    const nextOpen = !expanded;
    setExpanded(nextOpen);
    if (nextOpen && assets === null && !loading) {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/research/assets');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as { assets?: ResearchAssetItem[] };
        setAssets(Array.isArray(json.assets) ? json.assets : []);
      } catch (err) {
        setError(err instanceof Error ? err.message : lbl.err);
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <section className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-stone-950 flex items-center gap-2">
            <FolderOpen className="w-4 h-4 text-orange-700" />
            <span>{lbl.title}</span>
          </h3>
          <p className="text-xs text-stone-700 mt-0.5">{lbl.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => void handleToggle()}
          className="px-3.5 py-2 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 inline-flex items-center gap-1.5 shrink-0"
        >
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          <span>{expanded ? lbl.toggleClose : lbl.toggleOpen}</span>
        </button>
      </div>

      {expanded && (
        <div className="pt-3 border-t border-stone-400">
          {loading && (
            <div className="flex items-center gap-2 text-xs text-stone-800 py-3">
              <Loader2 className="w-4 h-4 text-orange-700 animate-spin" />
              <span>{lbl.loading}</span>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-200 border border-red-600 text-xs text-red-950 font-semibold">
              {lbl.err} ({error})
            </div>
          )}

          {!loading && !error && assets && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {assets.map((asset) => (
                <a
                  key={asset.filename}
                  href={`/api/research/assets/${encodeURIComponent(asset.filename)}`}
                  download={asset.filename}
                  className="p-3 rounded-lg bg-[#e6dad1] border border-stone-400 hover:bg-orange-200/70 transition-colors flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-orange-800 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-bold text-stone-950 truncate">{asset.filename}</div>
                      <div className="text-[10px] font-mono text-stone-700 uppercase">
                        {asset.kind} · {formatSize(asset.sizeBytes)}
                      </div>
                    </div>
                  </div>
                  <Download className="w-3.5 h-3.5 text-orange-700 shrink-0" />
                </a>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
