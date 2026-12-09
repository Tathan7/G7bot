import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Play,
  RefreshCw,
} from 'lucide-react';
import {
  CUSTOM_UPLOADED_DATA_EVENT,
  loadCustomUploadedData,
  type StoredCustomUploadedData,
} from '../utils/customUploadedDataStorage';

interface ComparisonRow {
  id: string;
  category: 'Δln(Or)' | 'ADF' | 'Granger' | 'ARDL' | 'NARDL' | 'Corrélation';
  entity: string;
  testName: string;
  computedValue: number | null;
  claudeValue: number | null;
  diff: number | null;
  absDiff: number | null;
  matchStatus: 'exact' | 'close' | 'divergent' | 'no_reference';
}

interface EconometricsRunResponse {
  computedAt: string;
  suite: {
    sourceName: string;
    detectedFormat: string;
    seriesCount: number;
    years: number[];
    goldVariations: Array<{
      year: number;
      goldPrice: number;
      lnGold: number;
      deltaLnGold: number | null;
      deltaLnGoldPct: number | null;
    }>;
  };
  claudeReference: {
    found: boolean;
    filename: string | null;
  };
  comparisons: ComparisonRow[];
  summary: {
    totalTests: number;
    comparedTests: number;
    exactMatches: number;
    closeMatches: number;
    divergentCount: number;
    meanAbsDiff: number | null;
  };
}

interface ServerUploadFile {
  filename: string;
  sizeBytes: number;
  uploadedAt: string;
}

interface EconometricsLabPanelProps {
  primaryOfdiSource?: 'worldbank' | 'oecd';
  manualGoldOverrides?: Record<number, number | null>;
}

function fmtNum(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (Math.abs(val) < 0.0001 && val !== 0) return val.toExponential(3);
  return val.toFixed(4);
}

export const EconometricsLabPanel: React.FC<EconometricsLabPanelProps> = ({
  primaryOfdiSource = 'worldbank',
  manualGoldOverrides = {},
}) => {
  const [customData, setCustomData] = useState<StoredCustomUploadedData | null>(() =>
    loadCustomUploadedData()
  );
  const [serverFiles, setServerFiles] = useState<ServerUploadFile[]>([]);
  const [selectedSource, setSelectedSource] = useState<string>(() =>
    loadCustomUploadedData() ? 'uploaded_storage' : 'workspace_master'
  );
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<EconometricsRunResponse | null>(null);

  const refreshSources = useCallback(async () => {
    const latestCustom = loadCustomUploadedData();
    setCustomData(latestCustom);
    try {
      const res = await fetch('/api/uploads');
      const json = (await res.json().catch(() => ({}))) as { files?: ServerUploadFile[] };
      if (res.ok && Array.isArray(json.files)) {
        setServerFiles(json.files);
      }
    } catch {
      // ignore list fetch failure
    }
  }, []);

  useEffect(() => {
    void refreshSources();
    const onCustomChanged = () => {
      const next = loadCustomUploadedData();
      setCustomData(next);
      if (next) {
        setSelectedSource('uploaded_storage');
      }
    };
    window.addEventListener(CUSTOM_UPLOADED_DATA_EVENT, onCustomChanged);
    window.addEventListener('storage', onCustomChanged);
    return () => {
      window.removeEventListener(CUSTOM_UPLOADED_DATA_EVENT, onCustomChanged);
      window.removeEventListener('storage', onCustomChanged);
    };
  }, [refreshSources]);

  const buildRequestPayload = useCallback(() => {
    if (selectedSource === 'uploaded_storage' && customData) {
      const sheetsList = Object.values(customData.sheets);
      const isTimeSeriesSheet = (sheet: {
        sheetName: string;
        headers: string[];
        rowCount: number;
        stats?: Array<{ numericCount: number; isYearCandidate: boolean }>;
      }) => {
        if (sheet.rowCount < 4) return false;
        const hasYear =
          sheet.headers.some((h) => /^(year|ann[eé]e|date)$/i.test(h.trim()) || /year|ann[eé]e/i.test(h)) ||
          Boolean(sheet.stats?.some((st) => st.isYearCandidate));
        const hasData =
          sheet.headers.some((h) => /(ofdi|fdi|ide|\bor\b|gold|pib|gdp)/i.test(h)) ||
          Boolean(sheet.stats?.some((st) => st.numericCount >= 3 && !st.isYearCandidate));
        return hasYear && hasData;
      };

      const activeCandidate = customData.sheets[customData.activeSheet || customData.sheetName];
      const panelCandidate = customData.sheets['Panel_G7'];
      const chosenSheet =
        (panelCandidate && isTimeSeriesSheet(panelCandidate) ? panelCandidate : null) ||
        (activeCandidate && isTimeSeriesSheet(activeCandidate) ? activeCandidate : null) ||
        sheetsList.find(isTimeSeriesSheet) ||
        activeCandidate ||
        sheetsList[0];

      if (chosenSheet) {
        return {
          sourceType: 'uploaded_storage',
          filename: customData.file.filename,
          sourceName: `${customData.file.originalName || customData.file.filename} [${chosenSheet.sheetName}]`,
          headers: chosenSheet.headers,
          rows: chosenSheet.rows,
        };
      }
    }

    if (selectedSource.startsWith('server_file:')) {
      const filename = selectedSource.slice('server_file:'.length);
      return {
        sourceType: 'server_file',
        filename,
      };
    }

    return {
      sourceType: 'workspace_master',
      primaryOfdiSource,
      manualGoldOverrides,
    };
  }, [selectedSource, customData, primaryOfdiSource, manualGoldOverrides]);

  const handleRunAnalysis = async () => {
    setRunning(true);
    setError(null);
    try {
      const payload = buildRequestPayload();
      const res = await fetch('/api/econometrics/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as EconometricsRunResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || `Erreur serveur HTTP ${res.status}`);
      }
      setResult(json);
      setCategoryFilter('ALL');
      setEntityFilter('ALL');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors du calcul statistique.');
    } finally {
      setRunning(false);
    }
  };

  const handleExportExcel = async () => {
    setExporting(true);
    setError(null);
    try {
      const payload = buildRequestPayload();
      const res = await fetch('/api/econometrics/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `Erreur export Excel HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'G7_Analyses_Econometriques_vs_Claude.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’export Excel.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError(null);
    try {
      const payload = buildRequestPayload();
      const res = await fetch('/api/econometrics/export-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(json.error || `Erreur export CSV HTTP ${res.status}`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'G7_Replication_EViews_Stata.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const uniqueEntities = useMemo(() => {
    if (!result) return [];
    const set = new Set<string>();
    for (const r of result.comparisons) set.add(r.entity);
    return Array.from(set);
  }, [result]);

  const filteredComparisons = useMemo(() => {
    if (!result) return [];
    return result.comparisons.filter((row) => {
      if (categoryFilter !== 'ALL' && row.category !== categoryFilter) return false;
      if (entityFilter !== 'ALL' && row.entity !== entityFilter) return false;
      return true;
    });
  }, [result, categoryFilter, entityFilter]);

  return (
    <div className="bg-[#f2e4d8] border-2 border-stone-500 rounded-xl overflow-hidden shadow-sm">
      <div className="px-6 py-4 bg-stone-900 text-stone-100 border-b border-stone-700 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-orange-300 flex items-center gap-2">
            <Calculator className="w-5 h-5 text-orange-400 shrink-0" />
            <span>Moteur Statistique Réel & Comparaison vs Claude (Δln(Or), ADF, Granger, ARDL, NARDL)</span>
          </h2>
          <p className="text-xs text-stone-300 mt-1">
            Calcule les vrais tests économétriques côté serveur sur vos données et les compare ligne par ligne aux résultats de Claude dans{' '}
            <code className="font-mono text-orange-200">Projet_Or_OFDI_G7_v3.xlsx</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleRunAnalysis()}
            disabled={running}
            className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-500 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {running ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            <span>{running ? 'Calcul en cours...' : 'Lancer les analyses'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={exporting}
            className="px-3.5 py-2 text-xs font-bold bg-stone-700 text-white rounded-lg hover:bg-stone-600 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exporter CSV (EViews/Stata)</span>
          </button>

          <button
            type="button"
            onClick={() => void handleExportExcel()}
            disabled={exporting}
            className="px-4 py-2 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-600 disabled:opacity-50 flex items-center gap-1.5 cursor-pointer"
          >
            {exporting ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            <span>{exporting ? 'Export...' : 'Exporter Excel (avec tests)'}</span>
          </button>
        </div>
      </div>

      {/* Source selector bar */}
      <div className="px-6 py-4 bg-orange-100/80 border-b border-stone-400 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <label htmlFor="econ-source-select" className="font-bold text-stone-900 flex items-center gap-1.5">
            <FileSpreadsheet className="w-4 h-4 text-orange-700" />
            <span>Données à analyser :</span>
          </label>
          <select
            id="econ-source-select"
            value={selectedSource}
            onChange={(e) => setSelectedSource(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold bg-white border-2 border-stone-500 rounded-lg text-stone-950 focus:outline-none focus:border-orange-600"
          >
            {customData && (
              <option value="uploaded_storage">
                Fichier importé actif : {customData.file.originalName || customData.file.filename} (
                {customData.activeSheet || customData.sheetName})
              </option>
            )}
            <option value="workspace_master">
              Données Master de l’application ({primaryOfdiSource === 'worldbank' ? 'Banque mondiale' : 'OCDE'}, 2007–2025)
            </option>
            {serverFiles.map((f) => (
              <option key={f.filename} value={`server_file:${f.filename}`}>
                Fichier serveur (uploads/) : {f.filename}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void refreshSources()}
            title="Actualiser la liste des fichiers"
            className="p-1.5 bg-white border border-stone-400 rounded-lg text-stone-700 hover:bg-stone-100"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="text-[11px] text-stone-700 font-medium">
          Tests calculés : <span className="font-bold text-stone-950">Δln(Or), ADF, Granger (TY + décalage), ARDL(1,1), NARDL</span>
        </div>
      </div>

      {error && (
        <div className="mx-6 mt-4 p-3 bg-red-100 border-2 border-red-500 rounded-lg text-xs font-semibold text-red-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {!result ? (
        <div className="p-6 text-xs text-stone-700">
          Cliquez sur <span className="font-bold text-stone-950">« Lancer les analyses »</span> pour exécuter les calculs mathématiques réels sur vos données et générer le tableau comparatif face aux résultats de Claude.
        </div>
      ) : (
        <div className="p-6 space-y-5">
          {/* Summary KPI cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-3.5 bg-white border border-stone-400 rounded-lg">
              <div className="text-[11px] font-semibold text-stone-600">Source analysée</div>
              <div className="text-xs font-bold text-stone-950 mt-1 truncate" title={result.suite.sourceName}>
                {result.suite.sourceName}
              </div>
              <div className="text-[11px] text-stone-600 mt-0.5 font-mono">
                {result.suite.seriesCount} série(s) • {result.suite.years.length} années
              </div>
            </div>

            <div className="p-3.5 bg-white border border-stone-400 rounded-lg">
              <div className="text-[11px] font-semibold text-stone-600">Référence de Claude</div>
              <div className="text-xs font-bold text-stone-950 mt-1 flex items-center gap-1.5">
                {result.claudeReference.found ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">{result.claudeReference.filename}</span>
                  </>
                ) : (
                  <span className="text-amber-700">Projet_Or_OFDI_G7_v3.xlsx absent</span>
                )}
              </div>
              <div className="text-[11px] text-stone-600 mt-0.5">
                {result.summary.comparedTests} tests comparés
              </div>
            </div>

            <div className="p-3.5 bg-white border border-stone-400 rounded-lg">
              <div className="text-[11px] font-semibold text-stone-600">Concordance</div>
              <div className="text-sm font-bold text-emerald-800 mt-1 font-mono">
                {result.summary.exactMatches} exacts / {result.summary.closeMatches} proches
              </div>
              <div className="text-[11px] text-stone-600 mt-0.5">
                {result.summary.divergentCount} écarts (source WB vs UNCTAD/WGC)
              </div>
            </div>

            <div className="p-3.5 bg-white border border-stone-400 rounded-lg">
              <div className="text-[11px] font-semibold text-stone-600">Écart moyen absolu</div>
              <div className="text-sm font-bold text-stone-950 mt-1 font-mono">
                {result.summary.meanAbsDiff !== null ? fmtNum(result.summary.meanAbsDiff) : '—'}
              </div>
              <div className="text-[11px] text-stone-600 mt-0.5">
                {result.summary.totalTests} indicateurs calculés au total
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'Δln(Or)', 'ADF', 'Granger', 'ARDL', 'NARDL', 'Corrélation'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 text-xs font-bold rounded-lg transition-colors ${
                    categoryFilter === cat
                      ? 'bg-stone-900 text-orange-200'
                      : 'bg-white border border-stone-400 text-stone-800 hover:bg-orange-100'
                  }`}
                >
                  {cat === 'ALL' ? 'Tous les tests' : cat}
                </button>
              ))}
            </div>

            <select
              value={entityFilter}
              onChange={(e) => setEntityFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold bg-white border border-stone-400 rounded-lg text-stone-900"
            >
              <option value="ALL">Tous les pays / séries ({uniqueEntities.length})</option>
              {uniqueEntities.map((ent) => (
                <option key={ent} value={ent}>
                  {ent}
                </option>
              ))}
            </select>
          </div>

          {/* Comparison table: Test | Pays | Résultat calculé | Résultat de Claude | Écart */}
          <div className="border-2 border-stone-400 rounded-xl overflow-hidden bg-white">
            <div className="max-h-[460px] overflow-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-orange-200 border-b-2 border-stone-400 text-stone-950">
                  <tr>
                    <th className="text-left py-2.5 px-3 font-bold">Test</th>
                    <th className="text-left py-2.5 px-3 font-bold">Pays / Série</th>
                    <th className="text-right py-2.5 px-3 font-bold">Résultat calculé</th>
                    <th className="text-right py-2.5 px-3 font-bold">Résultat de Claude</th>
                    <th className="text-right py-2.5 px-3 font-bold">Écart</th>
                    <th className="text-center py-2.5 px-3 font-bold">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-300 font-mono tabular-nums">
                  {filteredComparisons.map((row) => (
                    <tr key={row.id} className="hover:bg-orange-50/70">
                      <td className="py-2 px-3 font-sans font-semibold text-stone-900">
                        <span className="inline-block mr-2 px-1.5 py-0.5 text-[10px] font-bold bg-stone-200 text-stone-800 rounded">
                          {row.category}
                        </span>
                        {row.testName}
                      </td>
                      <td className="py-2 px-3 font-sans font-bold text-stone-950">{row.entity}</td>
                      <td className="py-2 px-3 text-right font-bold text-stone-950">
                        {fmtNum(row.computedValue)}
                      </td>
                      <td className="py-2 px-3 text-right text-stone-700">
                        {fmtNum(row.claudeValue)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-bold ${
                          row.matchStatus === 'exact'
                            ? 'text-emerald-700'
                            : row.matchStatus === 'close'
                            ? 'text-amber-700'
                            : row.matchStatus === 'divergent'
                            ? 'text-rose-700'
                            : 'text-stone-400'
                        }`}
                      >
                        {row.diff !== null ? `${row.diff > 0 ? '+' : ''}${fmtNum(row.diff)}` : '—'}
                      </td>
                      <td className="py-2 px-3 text-center font-sans">
                        {row.matchStatus === 'exact' && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-emerald-100 text-emerald-800 rounded">
                            Exact
                          </span>
                        )}
                        {row.matchStatus === 'close' && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded">
                            Proche
                          </span>
                        )}
                        {row.matchStatus === 'divergent' && (
                          <span className="px-2 py-0.5 text-[10px] font-bold bg-rose-100 text-rose-800 rounded">
                            Écart
                          </span>
                        )}
                        {row.matchStatus === 'no_reference' && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold bg-stone-100 text-stone-600 rounded">
                            Calculé
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
