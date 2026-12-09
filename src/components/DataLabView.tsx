import React, { useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Upload,
} from 'lucide-react';
import type { CountryCode, LanguageCode, ProjectDecisions, WorkspaceApiResponse } from '../types/research';
import { COUNTRY_META } from '../data/projectBlueprint';
import { TRANSLATIONS } from '../i18n/translations';
import { ViewSkeleton } from './shared/ViewSkeleton';
import { LazyResearchAssetsPanel } from './shared/LazyResearchAssetsPanel';
import { EconometricsLabPanel } from './EconometricsLabPanel';

interface DataLabViewProps {
  language: LanguageCode;
  data: WorkspaceApiResponse | null;
  decisions: ProjectDecisions;
  manualGoldOverrides: Record<number, number | null>;
  onSaveGoldOverrides: (overrides: Record<number, number | null>) => void;
  onRetryData?: () => void;
}

type DataSubTab = 'master' | 'wb_vs_oecd' | 'macro' | 'gold_editor';

export const DataLabView: React.FC<DataLabViewProps> = ({
  language,
  data,
  decisions,
  manualGoldOverrides,
  onSaveGoldOverrides,
  onRetryData,
}) => {
  const t = TRANSLATIONS[language];
  const [subTab, setSubTab] = useState<DataSubTab>('master');
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('USA');
  const [copiedMsg, setCopiedMsg] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [excelExporting, setExcelExporting] = useState(false);

  if (!data) {
    return (
      <ViewSkeleton
        language={language}
        variant="table"
        isEmptyFallback={Boolean(onRetryData)}
        onRetry={onRetryData}
      />
    );
  }

  const getGold = (y: number): number | null => {
    const ov = manualGoldOverrides[y];
    if (ov !== undefined) return ov;
    return data.external.gold.prices[y] ?? null;
  };

  const getStandardizedFx = (y: number, country: CountryCode): { code: string; value: number | null } => {
    const macro = data.localCsv.macro.annual[y] ?? {};
    const uk = data.external.dexusuk.annual[y] ?? null;
    if (country === 'USA') return { code: 'DTWEXBGS', value: macro.DTWEXBGS ?? null };
    if (country === 'CAN') return { code: 'DEXCAUS', value: macro.DEXCAUS ?? null };
    if (country === 'JPN') return { code: 'DEXJPUS', value: macro.DEXJPUS ?? null };
    if (country === 'GBR') {
      if (uk === null || uk === 0) return { code: '1/DEXUSUK', value: null };
      return {
        code: decisions.standardizeFxToForeignPerUsd ? '1/DEXUSUK (GBP/USD)' : 'DEXUSUK (USD/GBP)',
        value: decisions.standardizeFxToForeignPerUsd ? 1 / uk : uk,
      };
    }
    const eur = macro.DEXUSEU ?? null;
    if (eur === null || eur === 0) return { code: '1/DEXUSEU', value: null };
    return {
      code: decisions.standardizeFxToForeignPerUsd ? '1/DEXUSEU (EUR/USD)' : 'DEXUSEU (USD/EUR)',
      value: decisions.standardizeFxToForeignPerUsd ? 1 / eur : eur,
    };
  };

  const buildMasterCsv = (): string => {
    const headers = [
      'Year',
      'Gold_USD_oz',
      'ln_Gold',
      'Delta_ln_Gold_pct',
      'DFII10',
      'BAA10Y',
      'T10Y2Y',
      'DTWEXBGS',
      'DEXCAUS',
      'DEXJPUS',
      'EUR_per_USD',
      'GBP_per_USD',
      ...data.countries.flatMap((c) => [
        `${c}_WB_OFDI_MUSD`,
        `${c}_WB_GDP_MUSD`,
        `${c}_OFDI_GDP_pct`,
        `${c}_OECD_OFDI_MUSD`,
      ]),
    ];
    const lines = [headers.join(',')];
    let prevLnGold: number | null = null;

    for (const y of data.years) {
      const gold = getGold(y);
      const lnGoldNum = gold !== null && gold > 0 ? Math.log(gold) : null;
      const lnGold = lnGoldNum !== null ? lnGoldNum.toFixed(6) : 'n/a';
      const deltaLnGoldPct =
        lnGoldNum !== null && prevLnGold !== null ? ((lnGoldNum - prevLnGold) * 100).toFixed(6) : 'n/a';
      if (lnGoldNum !== null) prevLnGold = lnGoldNum;
      const m = data.localCsv.macro.annual[y] ?? {};
      const eurRaw = m.DEXUSEU ?? null;
      const gbpRaw = data.external.dexusuk.annual[y] ?? null;
      const eurStd = eurRaw && eurRaw !== 0 ? (1 / eurRaw).toFixed(6) : 'n/a';
      const gbpStd = gbpRaw && gbpRaw !== 0 ? (1 / gbpRaw).toFixed(6) : 'n/a';

      const row = [
        String(y),
        gold !== null ? gold.toFixed(4) : 'n/a',
        lnGold,
        deltaLnGoldPct,
        m.DFII10 !== null && m.DFII10 !== undefined ? m.DFII10.toFixed(4) : 'n/a',
        m.BAA10Y !== null && m.BAA10Y !== undefined ? m.BAA10Y.toFixed(4) : 'n/a',
        m.T10Y2Y !== null && m.T10Y2Y !== undefined ? m.T10Y2Y.toFixed(4) : 'n/a',
        m.DTWEXBGS !== null && m.DTWEXBGS !== undefined ? m.DTWEXBGS.toFixed(4) : 'n/a',
        m.DEXCAUS !== null && m.DEXCAUS !== undefined ? m.DEXCAUS.toFixed(4) : 'n/a',
        m.DEXJPUS !== null && m.DEXJPUS !== undefined ? m.DEXJPUS.toFixed(4) : 'n/a',
        eurStd,
        gbpStd,
      ];

      for (const c of data.countries) {
        const wbOfdi = data.external.worldBank.ofdiMillions[c]?.[y] ?? null;
        const wbGdp = data.external.worldBank.gdpMillions[c]?.[y] ?? null;
        const oecdOfdi = data.localCsv.oecdG7.data[y]?.[c] ?? null;
        const yPct =
          decisions.primaryOfdiSource === 'worldbank'
            ? wbOfdi !== null && wbGdp !== null && wbGdp !== 0
              ? ((wbOfdi / wbGdp) * 100).toFixed(6)
              : 'n/a'
            : oecdOfdi !== null && wbGdp !== null && wbGdp !== 0
            ? ((oecdOfdi / wbGdp) * 100).toFixed(6)
            : 'n/a';

        row.push(
          wbOfdi !== null ? wbOfdi.toFixed(2) : 'n/a',
          wbGdp !== null ? wbGdp.toFixed(2) : 'n/a',
          yPct,
          oecdOfdi !== null ? oecdOfdi.toFixed(2) : 'n/a'
        );
      }

      lines.push(row.join(','));
    }

    return lines.join('\n');
  };

  const handleDownloadMasterCsv = () => {
    const csv = buildMasterCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'G7_Gold_OFDI_Master_2007_2025.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMasterExcel = async () => {
    setExcelExporting(true);
    try {
      const res = await fetch('/api/econometrics/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: 'workspace_master',
          primaryOfdiSource: decisions.primaryOfdiSource,
          manualGoldOverrides,
        }),
      });
      if (!res.ok) return;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'G7_Analyses_Econometriques_vs_Claude.xlsx';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setExcelExporting(false);
    }
  };

  const handleCopyCountryTsv = async () => {
    const lines = [
      ['Year', `${selectedCountry}_OFDI_MUSD`, `${selectedCountry}_GDP_MUSD`, `${selectedCountry}_OFDI_GDP_pct`, 'Gold_USD_oz', 'ln_Gold', 'DFII10', 'BAA10Y'].join('\t'),
    ];
    for (const y of data.years) {
      const wbOfdi = data.external.worldBank.ofdiMillions[selectedCountry]?.[y] ?? null;
      const oecdOfdi = data.localCsv.oecdG7.data[y]?.[selectedCountry] ?? null;
      const ofdi = decisions.primaryOfdiSource === 'worldbank' ? wbOfdi : oecdOfdi;
      const gdp = data.external.worldBank.gdpMillions[selectedCountry]?.[y] ?? null;
      const ratio = ofdi !== null && gdp !== null && gdp !== 0 ? (ofdi / gdp) * 100 : null;
      const gold = getGold(y);
      const m = data.localCsv.macro.annual[y] ?? {};
      lines.push(
        [
          y,
          ofdi !== null ? ofdi.toFixed(2) : 'n/a',
          gdp !== null ? gdp.toFixed(2) : 'n/a',
          ratio !== null ? ratio.toFixed(4) : 'n/a',
          gold !== null ? gold.toFixed(2) : 'n/a',
          gold !== null ? Math.log(gold).toFixed(5) : 'n/a',
          m.DFII10 !== null && m.DFII10 !== undefined ? m.DFII10.toFixed(4) : 'n/a',
          m.BAA10Y !== null && m.BAA10Y !== undefined ? m.BAA10Y.toFixed(4) : 'n/a',
        ].join('\t')
      );
    }
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopiedMsg(`Copié pour Excel (${selectedCountry}) !`);
    setTimeout(() => setCopiedMsg(null), 2500);
  };

  const handleApplyGoldPaste = () => {
    setPasteError(null);
    const next = { ...manualGoldOverrides };
    let parsedCount = 0;
    for (const line of pasteText.split(/\r?\n/)) {
      const clean = line.trim();
      if (!clean) continue;
      const parts = clean.split(/[\t,; ]+/).filter(Boolean);
      if (parts.length < 2) continue;
      const yr = Number(parts[0]);
      const val = Number(parts[1].replace(',', '.'));
      if (Number.isInteger(yr) && yr >= 2007 && yr <= 2025 && Number.isFinite(val) && val > 0) {
        next[yr] = val;
        parsedCount++;
      }
    }
    if (parsedCount === 0) {
      setPasteError('Format non reconnu. Écrivez par exemple : "2007  696.72" (année puis prix).');
      return;
    }
    onSaveGoldOverrides(next);
    setPasteText('');
  };

  return (
    <div className="space-y-6">
      <div className="bg-orange-200 border-2 border-orange-500 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-stone-950 flex flex-wrap items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-orange-700 shrink-0" />
              <span>{t.datalab.title}</span>
              <span className="px-2 py-0.5 text-[11px] font-bold bg-stone-800 text-orange-200 rounded-md">
                {t.roster.ono.name} (P1) & {t.roster.via.name} (P4)
              </span>
            </h1>
            <p className="text-xs text-stone-800 mt-1">{t.datalab.sub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCountryTsv}
              className="px-3.5 py-2 text-xs font-bold bg-[#f2e4d8] border-2 border-stone-500 rounded-lg text-stone-950 hover:bg-stone-300 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              {copiedMsg ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-orange-700" />}
              <span>{copiedMsg || `${t.datalab.copyCountry} (${selectedCountry})`}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadMasterCsv}
              className="px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.datalab.downloadMaster}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleExportMasterExcel()}
              disabled={excelExporting}
              className="px-4 py-2 text-xs font-bold bg-emerald-700 text-white rounded-lg hover:bg-emerald-600 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>{excelExporting ? 'Export...' : 'Exporter Excel (tests)'}</span>
            </button>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-orange-400 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['master', t.datalab.tabs.master],
                ['wb_vs_oecd', t.datalab.tabs.wb_vs_oecd],
                ['macro', t.datalab.tabs.macro],
                ['gold_editor', t.datalab.tabs.gold_editor],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSubTab(k)}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  subTab === k
                    ? 'bg-stone-800 text-orange-200'
                    : 'bg-[#f2e4d8] border border-stone-400 text-stone-900 hover:bg-orange-100'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {subTab === 'master' && (
            <div className="flex flex-wrap items-center gap-1">
              {data.countries.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedCountry(c)}
                  className={`px-2.5 py-1 text-xs font-mono rounded-lg transition-colors ${
                    selectedCountry === c
                      ? 'bg-orange-600 text-white font-bold'
                      : 'bg-[#f2e4d8] border border-stone-400 text-stone-900 hover:bg-orange-100'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {subTab === 'master' && (
        <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-400 bg-stone-800 text-stone-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-orange-200">
                {COUNTRY_META[selectedCountry].nameFr} ({selectedCountry}) — Tableau prêt à coller
              </h2>
              <p className="text-xs text-stone-300">
                Source active :{' '}
                {decisions.primaryOfdiSource === 'worldbank'
                  ? 'Banque mondiale (complet 2007–2025)'
                  : 'OCDE CSV (2013–2025 seulement)'}
              </p>
            </div>
            <div className="text-xs text-orange-300 font-mono font-semibold">
              Change du pays : {getStandardizedFx(2024, selectedCountry).code}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-orange-200 border-b border-stone-400 text-stone-950">
                  <th className="text-left py-2.5 px-4 font-bold">Année</th>
                  <th className="text-right py-2.5 px-4 font-bold">IDE Sortant (M$)</th>
                  <th className="text-right py-2.5 px-4 font-bold">PIB du pays (M$)</th>
                  <th className="text-right py-2.5 px-4 font-bold">IDE / PIB (%)</th>
                  <th className="text-right py-2.5 px-4 font-bold">Prix Or ($/oz)</th>
                  <th className="text-right py-2.5 px-4 font-bold">ln(Or)</th>
                  <th className="text-right py-2.5 px-4 font-bold">Taux réel US</th>
                  <th className="text-right py-2.5 px-4 font-bold">Spread BAA10Y</th>
                  <th className="text-right py-2.5 px-4 font-bold">Change</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-400 font-mono tabular-nums">
                {data.years.map((y) => {
                  const wbOfdi = data.external.worldBank.ofdiMillions[selectedCountry]?.[y] ?? null;
                  const oecdOfdi = data.localCsv.oecdG7.data[y]?.[selectedCountry] ?? null;
                  const ofdi = decisions.primaryOfdiSource === 'worldbank' ? wbOfdi : oecdOfdi;
                  const gdp = data.external.worldBank.gdpMillions[selectedCountry]?.[y] ?? null;
                  const ratio = ofdi !== null && gdp !== null && gdp !== 0 ? (ofdi / gdp) * 100 : null;
                  const gold = getGold(y);
                  const m = data.localCsv.macro.annual[y] ?? {};
                  const fx = getStandardizedFx(y, selectedCountry).value;
                  const isMissingY = ofdi === null;
                  return (
                    <tr
                      key={y}
                      className={`hover:bg-orange-200/50 ${isMissingY ? 'bg-orange-200/70' : 'bg-[#f2e4d8]'}`}
                    >
                      <td className="py-2 px-4 font-bold text-stone-950">{y}</td>
                      <td
                        className={`py-2 px-4 text-right ${
                          ofdi !== null && ofdi < 0 ? 'text-orange-800 font-semibold' : 'text-stone-900'
                        }`}
                      >
                        {ofdi !== null ? ofdi.toLocaleString('en-US', { maximumFractionDigits: 1 }) : 'n/a'}
                      </td>
                      <td className="py-2 px-4 text-right text-stone-800">
                        {gdp !== null ? gdp.toLocaleString('en-US', { maximumFractionDigits: 0 }) : 'n/a'}
                      </td>
                      <td className="py-2 px-4 text-right font-bold text-stone-950">
                        {ratio !== null ? `${ratio.toFixed(3)}%` : 'n/a'}
                      </td>
                      <td className="py-2 px-4 text-right text-orange-800 font-bold">
                        {gold !== null ? gold.toFixed(2) : 'n/a'}
                      </td>
                      <td className="py-2 px-4 text-right text-stone-700">
                        {gold !== null ? Math.log(gold).toFixed(4) : 'n/a'}
                      </td>
                      <td className="py-2 px-4 text-right text-stone-800">
                        {m.DFII10 !== null && m.DFII10 !== undefined ? m.DFII10.toFixed(3) : 'n/a'}
                      </td>
                      <td className="py-2 px-4 text-right text-stone-800">
                        {m.BAA10Y !== null && m.BAA10Y !== undefined ? m.BAA10Y.toFixed(3) : 'n/a'}
                      </td>
                      <td className="py-2 px-4 text-right text-stone-800">
                        {fx !== null ? fx.toFixed(4) : 'n/a'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'wb_vs_oecd' && (
        <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-400 bg-stone-800 text-stone-100">
            <h2 className="text-sm font-bold text-orange-200">
              Pourquoi ne faut-il pas mélanger Banque mondiale et OCDE ?
            </h2>
            <p className="text-xs text-stone-300 mt-1">
              L’OCDE manque de 2007 à 2012 (et 2013 pour l’Italie), alors que la Banque mondiale a les 19 années complètes. De plus, leurs montants 2024 diffèrent.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-orange-200 border-b border-stone-400 text-stone-950">
                  <th className="text-left py-2.5 px-4 font-bold">Pays</th>
                  <th className="text-right py-2.5 px-4 font-bold">Banque mondiale</th>
                  <th className="text-right py-2.5 px-4 font-bold">OCDE (votre CSV)</th>
                  <th className="text-left py-2.5 px-4 font-bold">Années absentes OCDE</th>
                  <th className="text-right py-2.5 px-4 font-bold">2024 WB (M$)</th>
                  <th className="text-right py-2.5 px-4 font-bold">2024 OCDE (M$)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-400 tabular-nums">
                {data.countries.map((c) => {
                  const wbCount = data.years.filter(
                    (y) => data.external.worldBank.ofdiMillions[c]?.[y] !== null
                  ).length;
                  const oecdMissing = data.years.filter(
                    (y) => data.localCsv.oecdG7.data[y]?.[c] === null
                  );
                  const oecdCount = data.years.length - oecdMissing.length;
                  const wb24 = data.external.worldBank.ofdiMillions[c]?.[2024];
                  const oecd24 = data.localCsv.oecdG7.data[2024]?.[c];
                  return (
                    <tr key={c} className="hover:bg-orange-200/50">
                      <td className="py-2.5 px-4 font-bold text-stone-950">
                        {COUNTRY_META[c].nameFr} ({c})
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-emerald-800 font-bold">
                        {wbCount}/19 ans
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-orange-800 font-bold">
                        {oecdCount}/19 ans
                      </td>
                      <td className="py-2.5 px-4 text-stone-800 font-mono">
                        {oecdMissing.length === 0
                          ? 'Aucune'
                          : oecdMissing[0] === 2007 && oecdMissing[5] === 2012 && oecdMissing.length === 6
                          ? '2007–2012'
                          : `${oecdMissing[0]}–${oecdMissing[oecdMissing.length - 1]} (${oecdMissing.length} ans)`}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-stone-900">
                        {wb24 !== null && wb24 !== undefined ? wb24.toFixed(1) : 'n/a'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-stone-900">
                        {oecd24 !== null && oecd24 !== undefined ? oecd24.toFixed(1) : 'n/a'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'macro' && (
        <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-400 bg-stone-800 text-stone-100">
            <h2 className="text-sm font-bold text-orange-200">
              Moyennes par année de vos taux d’intérêt & taux de change (2007–2025)
            </h2>
            <p className="text-xs text-stone-300 mt-1">
              Calculées automatiquement à partir des 5 195 lignes quotidiennes de votre CSV + taux du Royaume-Uni (FRED DEXUSUK).
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-orange-200 border-b border-stone-400 text-stone-950">
                  <th className="text-left py-2.5 px-4 font-bold">Année</th>
                  <th className="text-right py-2.5 px-4 font-bold">DFII10 (%)</th>
                  <th className="text-right py-2.5 px-4 font-bold">BAA10Y (%)</th>
                  <th className="text-right py-2.5 px-4 font-bold">T10Y2Y (%)</th>
                  <th className="text-right py-2.5 px-4 font-bold">DTWEXBGS</th>
                  <th className="text-right py-2.5 px-4 font-bold">DEXCAUS</th>
                  <th className="text-right py-2.5 px-4 font-bold">DEXJPUS</th>
                  <th className="text-right py-2.5 px-4 font-bold">DEXUSEU</th>
                  <th className="text-right py-2.5 px-4 font-bold">DEXUSUK</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-400 font-mono tabular-nums text-stone-900">
                {data.years.map((y) => {
                  const m = data.localCsv.macro.annual[y] ?? {};
                  const uk = data.external.dexusuk.annual[y] ?? null;
                  return (
                    <tr key={y} className="hover:bg-orange-200/50">
                      <td className="py-2 px-4 font-bold text-stone-950">{y}</td>
                      <td className="py-2 px-4 text-right">{m.DFII10?.toFixed(3) ?? 'n/a'}</td>
                      <td className="py-2 px-4 text-right">{m.BAA10Y?.toFixed(3) ?? 'n/a'}</td>
                      <td className="py-2 px-4 text-right">{m.T10Y2Y?.toFixed(3) ?? 'n/a'}</td>
                      <td className="py-2 px-4 text-right">{m.DTWEXBGS?.toFixed(2) ?? 'n/a'}</td>
                      <td className="py-2 px-4 text-right">{m.DEXCAUS?.toFixed(4) ?? 'n/a'}</td>
                      <td className="py-2 px-4 text-right">{m.DEXJPUS?.toFixed(2) ?? 'n/a'}</td>
                      <td className="py-2 px-4 text-right">{m.DEXUSEU?.toFixed(4) ?? 'n/a'}</td>
                      <td className="py-2 px-4 text-right text-orange-800 font-bold">
                        {uk !== null ? uk.toFixed(4) : 'n/a'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'gold_editor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-stone-400 bg-stone-800 text-stone-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Coins className="w-4 h-4 text-orange-400" />
                <div>
                  <h2 className="text-sm font-bold text-orange-200">
                    Prix annuel de l’Or (2007–2025, USD / once)
                  </h2>
                  <p className="text-xs text-stone-300 mt-0.5">{data.external.gold.source}</p>
                </div>
              </div>
              {Object.keys(manualGoldOverrides).length > 0 && (
                <button
                  type="button"
                  onClick={() => onSaveGoldOverrides({})}
                  className="px-2.5 py-1 text-xs font-semibold bg-orange-200 border border-orange-500 rounded-lg text-stone-950 hover:bg-orange-300 flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Revenir au Pink Sheet</span>
                </button>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-orange-200 border-b border-stone-400 text-stone-950">
                    <th className="text-left py-2 px-4 font-bold">Année</th>
                    <th className="text-right py-2 px-4 font-bold">Prix Or ($/oz)</th>
                    <th className="text-right py-2 px-4 font-bold">ln(Or)</th>
                    <th className="text-left py-2 px-4 font-bold">D’où vient le chiffre ?</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-400 font-mono tabular-nums">
                  {data.years.map((y) => {
                    const isOverridden = manualGoldOverrides[y] !== undefined;
                    const val = getGold(y);
                    return (
                      <tr key={y} className="hover:bg-orange-200/50">
                        <td className="py-1.5 px-4 font-bold text-stone-950">{y}</td>
                        <td className="py-1.5 px-4 text-right font-bold text-orange-800">
                          {val !== null ? val.toFixed(2) : 'n/a'}
                        </td>
                        <td className="py-1.5 px-4 text-right text-stone-700">
                          {val !== null ? Math.log(val).toFixed(5) : 'n/a'}
                        </td>
                        <td className="py-1.5 px-4 font-sans text-stone-800">
                          {isOverridden
                            ? 'Saisi par vous'
                            : y === 2025
                            ? 'Pink Sheet (note juin 2025)'
                            : 'Pink Sheet WB (London PM)'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-orange-200 border-2 border-orange-500 rounded-xl p-5">
              <h3 className="text-sm font-bold text-stone-950">
                Attention sur l’année 2025
              </h3>
              <p className="text-xs text-stone-900 mt-2 leading-relaxed">
                {data.external.gold.methodologyNote}
              </p>
              <p className="text-xs text-stone-800 mt-2 leading-relaxed">
                Si votre groupe a le tableau LBMA officiel exact, collez-le juste en dessous pour remplacer les prix en 1 clic.
              </p>
            </div>

            <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5">
              <h3 className="text-sm font-bold text-stone-950 mb-2">
                Coller vos propres prix de l’Or (Année + Prix)
              </h3>
              <textarea
                rows={7}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder={'2007\t695.39\n2008\t871.96\n...\n2025\t3430.00'}
                className="w-full p-3 text-xs font-mono border-2 border-stone-500 rounded-lg bg-[#e6dad1] text-stone-950 placeholder:text-stone-600 focus:outline-none focus:border-orange-600"
              />
              {pasteError && <p className="text-xs text-red-700 mt-2 font-semibold">{pasteError}</p>}
              <button
                type="button"
                onClick={handleApplyGoldPaste}
                className="mt-3 w-full px-4 py-2 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center justify-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Mettre à jour les prix de l’Or</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <EconometricsLabPanel
        primaryOfdiSource={decisions.primaryOfdiSource}
        manualGoldOverrides={manualGoldOverrides}
      />

      <LazyResearchAssetsPanel language={language} />
    </div>
  );
};
