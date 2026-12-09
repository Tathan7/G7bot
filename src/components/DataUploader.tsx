import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  FolderOpen,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { LanguageCode } from '../types/research';
import {
  clearCustomUploadedData,
  loadCustomUploadedData,
  saveCustomUploadedData,
  type ParsedSheetPayload,
  type StoredCustomUploadedData,
  type UploadedAnalysisResponse,
} from '../utils/customUploadedDataStorage';

interface StoredUploadItem {
  filename: string;
  sizeBytes: number;
  uploadedAt: string;
}

interface DataUploaderProps {
  language?: LanguageCode;
  onDataChange?: (data: StoredCustomUploadedData | null) => void;
}

const PAGE_SIZE = 25;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatStat(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (Math.abs(val) >= 1000) return val.toLocaleString('en-US', { maximumFractionDigits: 2 });
  return val.toFixed(3);
}

export const DataUploader: React.FC<DataUploaderProps> = ({ language = 'fr', onDataChange }) => {
  const initialStored = useMemo(() => loadCustomUploadedData(), []);

  const [storedFiles, setStoredFiles] = useState<StoredUploadItem[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<UploadedAnalysisResponse | null>(initialStored);
  const [activeSheet, setActiveSheet] = useState<string>(
    initialStored?.activeSheet || initialStored?.sheetName || ''
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const fetchStoredFiles = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await fetch('/api/uploads');
      const json = (await res.json().catch(() => ({}))) as {
        files?: StoredUploadItem[];
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      setStoredFiles(Array.isArray(json.files) ? json.files : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur chargement de la liste');
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void fetchStoredFiles();
  }, [fetchStoredFiles]);

  const handleSelectSheet = (sheetName: string) => {
    setActiveSheet(sheetName);
    setPage(1);
    if (analysis) {
      const saved = saveCustomUploadedData(analysis, sheetName);
      onDataChange?.(saved);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const res = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const json = (await res.json().catch(() => ({}))) as UploadedAnalysisResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Erreur serveur HTTP ${res.status}`);
      }

      const nextSheet = json.sheetName || json.sheetNames[0] || '';
      setAnalysis(json);
      setActiveSheet(nextSheet);
      setPage(1);
      setSearchQuery('');
      const saved = saveCustomUploadedData(json, nextSheet);
      onDataChange?.(saved);
      await fetchStoredFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’import du fichier');
    } finally {
      setUploading(false);
    }
  };

  const handleLoadStoredFile = async (filename: string) => {
    setUploading(true);
    setError(null);
    try {
      const res = await fetch(`/api/custom-files/${encodeURIComponent(filename)}/analyze`);
      const json = (await res.json().catch(() => ({}))) as UploadedAnalysisResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      const nextSheet = json.sheetName || json.sheetNames[0] || '';
      setAnalysis(json);
      setActiveSheet(nextSheet);
      setPage(1);
      setSearchQuery('');
      const saved = saveCustomUploadedData(json, nextSheet);
      onDataChange?.(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’analyse');
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteStoredFile = async (filename: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/custom-files/${encodeURIComponent(filename)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `HTTP ${res.status}`);
      }
      if (analysis?.file.filename === filename) {
        setAnalysis(null);
        clearCustomUploadedData();
        onDataChange?.(null);
      }
      await fetchStoredFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Suppression impossible');
    }
  };

  const handleClearActiveData = () => {
    setAnalysis(null);
    setActiveSheet('');
    setPage(1);
    setSearchQuery('');
    clearCustomUploadedData();
    onDataChange?.(null);
  };

  const currentSheetData: ParsedSheetPayload | null = analysis
    ? analysis.sheets[activeSheet] || analysis.sheets[analysis.sheetName] || null
    : null;

  const filteredRows = useMemo(() => {
    if (!currentSheetData) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return currentSheetData.rows;
    return currentSheetData.rows.filter((row) =>
      currentSheetData.headers.some((h) => {
        const val = row[h];
        return val !== null && val !== undefined && String(val).toLowerCase().includes(q);
      })
    );
  }, [currentSheetData, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, safePage]);

  const handleExport = async (format: 'xlsx' | 'csv') => {
    if (!analysis || !currentSheetData) return;
    setExporting(true);
    setError(null);
    try {
      const res = await fetch('/api/custom-files/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: analysis.file.originalName || analysis.file.filename,
          sheetName: currentSheetData.sheetName,
          headers: currentSheetData.headers,
          rows: currentSheetData.rows,
          format,
        }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `Erreur export HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const base = (analysis.file.originalName || 'export').replace(/\.[^.]+$/, '');
      a.href = url;
      a.download = `${base}-analyse.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’export');
    } finally {
      setExporting(false);
    }
  };

  const labels = {
    title:
      language === 'zh'
        ? '导入与我的数据（CSV / Excel）'
        : language === 'en'
        ? 'Import & My Data (CSV / Excel)'
        : 'Import & Mes Données (CSV / Excel)',
    sub:
      language === 'zh'
        ? '上传您的本地表格，数据将持久化保存并自动提供给 AI 助手用于交叉分析。'
        : language === 'en'
        ? 'Upload your own spreadsheets. Data persists across tabs and is automatically fed to the AI Assistant for analysis.'
        : 'Importez vos fichiers .csv, .xlsx ou .xls : ils sont mémorisés entre les onglets et transmis automatiquement au Bot IA pour vos analyses croisées.',
    uploadBtn:
      language === 'zh'
        ? '导入 CSV / Excel 文件'
        : language === 'en'
        ? 'Import CSV / Excel'
        : 'Importer un fichier CSV / Excel',
    uploading:
      language === 'zh' ? '正在解析...' : language === 'en' ? 'Parsing...' : 'Import et analyse...',
    clearBtn:
      language === 'zh'
        ? '清除当前数据'
        : language === 'en'
        ? 'Clear imported data'
        : 'Supprimer les données actives',
    savedTitle:
      language === 'zh'
        ? '服务器已保存文件'
        : language === 'en'
        ? 'Uploaded files on server'
        : 'Fichiers importés sur le serveur',
    tableTitle:
      language === 'zh'
        ? '完整数据表'
        : language === 'en'
        ? 'Full Imported Data Table'
        : 'Tableau complet des données importées',
    statsTitle:
      language === 'zh'
        ? '自动统计分析'
        : language === 'en'
        ? 'Column Summary Statistics'
        : 'Analyse statistique automatique par colonne',
    aiBadge:
      language === 'zh'
        ? '已同步至 AI 助手'
        : language === 'en'
        ? 'Synced with AI Assistant'
        : 'Données actives dans le Bot IA',
  };

  return (
    <section className="bg-[#f2e4d8] border-2 border-orange-500 rounded-xl p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-stone-950 flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-orange-700" />
            <span>{labels.title}</span>
          </h2>
          <p className="text-xs text-stone-700 mt-0.5">{labels.sub}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <label className="cursor-pointer px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 transition-colors inline-flex items-center gap-2">
            <Upload className="w-4 h-4" />
            <span>{uploading ? labels.uploading : labels.uploadBtn}</span>
            <input
              type="file"
              accept=".csv,.xlsx,.xls,.tsv,.txt"
              disabled={uploading}
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
          </label>

          {analysis && (
            <button
              type="button"
              onClick={handleClearActiveData}
              className="px-3 py-2 text-xs font-bold bg-red-100 border border-red-400 text-red-900 rounded-lg hover:bg-red-200 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{labels.clearBtn}</span>
            </button>
          )}

          <button
            type="button"
            disabled={loadingList}
            onClick={() => void fetchStoredFiles()}
            className="px-3 py-2 text-xs font-bold bg-[#e6dad1] border border-stone-500 text-stone-900 rounded-lg hover:bg-orange-200 inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            <span>{storedFiles.length}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-200 border border-red-600 text-xs font-bold text-red-950">
          {error}
        </div>
      )}

      {storedFiles.length > 0 && (
        <div className="bg-[#e6dad1] border border-stone-400 rounded-lg p-3 space-y-2">
          <div className="text-[11px] font-bold text-stone-800 flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5 text-orange-700" />
            <span>
              {labels.savedTitle} ({storedFiles.length})
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {storedFiles.map((item) => {
              const isSelected = analysis?.file.filename === item.filename;
              return (
                <div
                  key={item.filename}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                    isSelected
                      ? 'bg-stone-800 text-orange-200 border-stone-900'
                      : 'bg-[#f2e4d8] text-stone-900 border-stone-400'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => void handleLoadStoredFile(item.filename)}
                    className="font-semibold hover:underline text-left"
                  >
                    {item.filename} ({formatBytes(item.sizeBytes)})
                  </button>
                  <button
                    type="button"
                    aria-label={`Supprimer ${item.filename}`}
                    onClick={() => void handleDeleteStoredFile(item.filename)}
                    className="p-0.5 text-stone-500 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {!analysis && (
        <div className="p-8 text-center rounded-xl border-2 border-dashed border-stone-400 bg-[#e6dad1]/60 space-y-2">
          <FileSpreadsheet className="w-8 h-8 text-orange-700 mx-auto" />
          <p className="text-sm font-bold text-stone-900">
            Aucun fichier importé affiché pour le moment
          </p>
          <p className="text-xs text-stone-700 max-w-lg mx-auto">
            Cliquez sur <strong>« {labels.uploadBtn} »</strong> pour charger votre classeur Excel ou
            CSV (ex. <code className="px-1 py-0.5 bg-stone-800 text-orange-200 rounded">Projet_Or_OFDI_G7_v3.xlsx</code>).
            Les données resteront sauvegardées et accessibles par Gemini dans le Bot IA.
          </p>
        </div>
      )}

      {analysis && currentSheetData && (
        <div className="space-y-4 pt-2 border-t border-stone-400">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-1 rounded bg-stone-800 text-orange-200 text-xs font-bold">
                {analysis.file.originalName}
              </span>
              <span className="px-2.5 py-1 rounded bg-emerald-200 border border-emerald-600 text-emerald-950 text-[11px] font-bold inline-flex items-center gap-1">
                <Bot className="w-3.5 h-3.5" />
                <span>{labels.aiBadge}</span>
              </span>
              <span className="text-xs font-mono font-bold text-stone-800">
                {currentSheetData.rowCount} lignes · {currentSheetData.headers.length} colonnes
              </span>
              {analysis.sheetNames.length > 1 && (
                <div className="flex flex-wrap gap-1">
                  {analysis.sheetNames.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => handleSelectSheet(name)}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-md border ${
                        currentSheetData.sheetName === name
                          ? 'bg-orange-600 text-white border-orange-700'
                          : 'bg-[#e6dad1] text-stone-900 border-stone-400 hover:bg-orange-200'
                      }`}
                    >
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport('xlsx')}
                className="px-3 py-1.5 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exporter Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={() => void handleExport('csv')}
                className="px-3 py-1.5 text-xs font-bold bg-stone-800 text-orange-200 rounded-lg hover:bg-stone-700 disabled:opacity-60 inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-orange-400" />
                <span>Exporter CSV</span>
              </button>
            </div>
          </div>

          {currentSheetData.stats.length > 0 && (
            <div className="bg-[#e6dad1] border border-stone-400 rounded-lg p-3 space-y-2">
              <div className="text-xs font-bold text-stone-950 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-orange-700" />
                <span>{labels.statsTitle}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-stone-800 text-orange-200">
                      <th className="text-left py-1.5 px-2.5">Colonne</th>
                      <th className="text-right py-1.5 px-2.5">Numériques</th>
                      <th className="text-right py-1.5 px-2.5">Manquants</th>
                      <th className="text-right py-1.5 px-2.5">Min</th>
                      <th className="text-right py-1.5 px-2.5">Max</th>
                      <th className="text-right py-1.5 px-2.5">Moyenne</th>
                      <th className="text-right py-1.5 px-2.5">Écart-type</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-400 font-mono tabular-nums">
                    {currentSheetData.stats.map((st) => (
                      <tr key={st.column} className="bg-[#f2e4d8]">
                        <td className="py-1.5 px-2.5 font-sans font-bold text-stone-950">
                          {st.column}
                          {st.isYearCandidate && (
                            <span className="ml-1.5 px-1.5 py-0.5 text-[10px] rounded bg-orange-200 text-orange-950">
                              Année
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">{st.numericCount}</td>
                        <td className="py-1.5 px-2.5 text-right">{st.missingCount}</td>
                        <td className="py-1.5 px-2.5 text-right">{formatStat(st.min)}</td>
                        <td className="py-1.5 px-2.5 text-right">{formatStat(st.max)}</td>
                        <td className="py-1.5 px-2.5 text-right font-bold text-orange-900">
                          {formatStat(st.mean)}
                        </td>
                        <td className="py-1.5 px-2.5 text-right">{formatStat(st.stdDev)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Full Paginated & Scrollable Table */}
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div className="text-xs font-bold text-stone-950">
                {labels.tableTitle} ({filteredRows.length} ligne{filteredRows.length > 1 ? 's' : ''})
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-stone-600 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                    placeholder="Filtrer le tableau..."
                    className="pl-7 pr-2.5 py-1 text-xs rounded-lg border border-stone-500 bg-white text-stone-900 focus:outline-none focus:border-orange-600"
                  />
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center gap-1 text-xs font-bold text-stone-900">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-1 rounded border border-stone-500 bg-[#e6dad1] hover:bg-orange-200 disabled:opacity-40"
                      aria-label="Page précédente"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 font-mono">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1 rounded border border-stone-500 bg-[#e6dad1] hover:bg-orange-200 disabled:opacity-40"
                      aria-label="Page suivante"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {paginatedRows.length === 0 ? (
              <div className="p-3 text-xs text-stone-700 bg-[#e6dad1] rounded-lg">
                Aucune ligne de données trouvée.
              </div>
            ) : (
              <div className="overflow-auto max-h-[480px] border border-stone-500 rounded-lg">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr className="bg-stone-800 text-orange-200">
                      <th className="text-left py-2 px-2.5 font-mono">#</th>
                      {currentSheetData.headers.map((col) => (
                        <th key={col} className="text-left py-2 px-2.5 whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-400 font-mono tabular-nums">
                    {paginatedRows.map((row, idx) => {
                      const rowNum = (safePage - 1) * PAGE_SIZE + idx + 1;
                      return (
                        <tr
                          key={rowNum}
                          className={idx % 2 === 0 ? 'bg-[#f2e4d8]' : 'bg-[#e6dad1]'}
                        >
                          <td className="py-1.5 px-2.5 text-stone-600">{rowNum}</td>
                          {currentSheetData.headers.map((col) => {
                            const cell = row[col];
                            return (
                              <td
                                key={col}
                                className="py-1.5 px-2.5 text-stone-950 whitespace-nowrap"
                              >
                                {cell === null || cell === undefined ? '—' : String(cell)}
                              </td>
                            );
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
