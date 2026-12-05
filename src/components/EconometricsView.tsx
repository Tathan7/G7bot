import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Download,
  HelpCircle,
  XCircle,
} from 'lucide-react';
import type {
  ArdlAnalysisResult,
  CountryCode,
  LanguageCode,
  ProjectDecisions,
  WorkspaceApiResponse,
} from '../types/research';
import { COUNTRY_META } from '../data/projectBlueprint';
import { TRANSLATIONS } from '../i18n/translations';
import { runCountryEconometrics } from '../utils/econometrics';
import { generateColabPythonScript, generateEViewsSteps } from '../utils/codeGenerators';
import { CusumSvgChart, DualSeriesSvgChart } from './SvgCharts';
import { ViewSkeleton } from './shared/ViewSkeleton';

interface EconometricsViewProps {
  language: LanguageCode;
  data: WorkspaceApiResponse | null;
  decisions: ProjectDecisions;
  manualGoldOverrides: Record<number, number | null>;
  onRetryData?: () => void;
}

type ControlChoice = 'none' | 'DFII10' | 'BAA10Y' | 'T10Y2Y' | 'DTWEXBGS' | 'FX_STD';
type YTransform = 'pct_gdp' | 'asinh_ofdi';
type EconoSubTab = 'all_charts' | 'country' | 'g7_compare' | 'code_export';

function formatP(p: number | null): string {
  if (p === null || !Number.isFinite(p)) return 'n/a';
  if (p < 0.001) return '<0.001***';
  if (p < 0.01) return `${p.toFixed(3)}***`;
  if (p < 0.05) return `${p.toFixed(3)}**`;
  if (p < 0.1) return `${p.toFixed(3)}*`;
  return p.toFixed(3);
}

export const EconometricsView: React.FC<EconometricsViewProps> = ({
  language,
  data,
  decisions,
  manualGoldOverrides,
  onRetryData,
}) => {
  const t = TRANSLATIONS[language];
  const [selectedCountry, setSelectedCountry] = useState<CountryCode>('CAN');
  const [controlChoice, setControlChoice] = useState<ControlChoice>('DFII10');
  const [yTransform, setYTransform] = useState<YTransform>('pct_gdp');
  const [subTab, setSubTab] = useState<EconoSubTab>('all_charts');
  const [copiedCode, setCopiedCode] = useState(false);

  const computeForCountry = (country: CountryCode): ArdlAnalysisResult | null => {
    if (!data) return null;
    const validYears: number[] = [];
    const yVals: number[] = [];
    const goldVals: number[] = [];
    const ctrlVals: Array<number | null> = [];

    for (const y of data.years) {
      const wbOfdi = data.external.worldBank.ofdiMillions[country]?.[y] ?? null;
      const oecdOfdi = data.localCsv.oecdG7.data[y]?.[country] ?? null;
      const ofdi = decisions.primaryOfdiSource === 'worldbank' ? wbOfdi : oecdOfdi;
      const gdp = data.external.worldBank.gdpMillions[country]?.[y] ?? null;
      const gold =
        manualGoldOverrides[y] !== undefined
          ? manualGoldOverrides[y]
          : data.external.gold.prices[y] ?? null;

      if (ofdi === null || gold === null || gold <= 0) continue;
      if (yTransform === 'pct_gdp' && (gdp === null || gdp === 0)) continue;

      const yVal = yTransform === 'pct_gdp' ? (ofdi / (gdp as number)) * 100 : Math.asinh(ofdi);

      let ctrl: number | null = null;
      const macro = data.localCsv.macro.annual[y] ?? {};
      if (controlChoice === 'DFII10') ctrl = macro.DFII10 ?? null;
      else if (controlChoice === 'BAA10Y') ctrl = macro.BAA10Y ?? null;
      else if (controlChoice === 'T10Y2Y') ctrl = macro.T10Y2Y ?? null;
      else if (controlChoice === 'DTWEXBGS') ctrl = macro.DTWEXBGS ?? null;
      else if (controlChoice === 'FX_STD') {
        if (country === 'USA') ctrl = macro.DTWEXBGS ?? null;
        else if (country === 'CAN') ctrl = macro.DEXCAUS ?? null;
        else if (country === 'JPN') ctrl = macro.DEXJPUS ?? null;
        else if (country === 'GBR') {
          const uk = data.external.dexusuk.annual[y] ?? null;
          ctrl = uk ? (decisions.standardizeFxToForeignPerUsd ? 1 / uk : uk) : null;
        } else {
          const eu = macro.DEXUSEU ?? null;
          ctrl = eu ? (decisions.standardizeFxToForeignPerUsd ? 1 / eu : eu) : null;
        }
      }

      if (controlChoice !== 'none' && ctrl === null) continue;

      validYears.push(y);
      yVals.push(yVal);
      goldVals.push(gold);
      ctrlVals.push(ctrl);
    }

    if (validYears.length < 8) return null;

    return runCountryEconometrics({
      country,
      years: validYears,
      yValues: yVals,
      goldPrices: goldVals,
      controlValues: controlChoice === 'none' ? null : ctrlVals,
      yLabel: yTransform === 'pct_gdp' ? 'OFDI/PIB(%)' : 'asinh(OFDI)',
      controlLabel: controlChoice === 'FX_STD' ? COUNTRY_META[country].fxCode : controlChoice,
    });
  };

  const allCountryResults = useMemo(() => {
    if (!data) return {} as Record<CountryCode, ArdlAnalysisResult | null>;
    const map = {} as Record<CountryCode, ArdlAnalysisResult | null>;
    for (const c of data.countries) {
      map[c] = computeForCountry(c);
    }
    return map;
  }, [data, decisions, manualGoldOverrides, controlChoice, yTransform]);

  const activeResult = allCountryResults[selectedCountry] ?? null;

  const pythonScript = useMemo(() => {
    if (!data) return '';
    const sampleStart = decisions.primaryOfdiSource === 'worldbank' ? 2007 : 2013;
    return generateColabPythonScript({
      countries: data.countries,
      controlKey: controlChoice === 'FX_STD' ? 'DTWEXBGS' : controlChoice,
      sampleStart,
      sampleEnd: 2025,
      sourceLabel:
        decisions.primaryOfdiSource === 'worldbank'
          ? 'World Bank BM.KLT.DINV.CD.WD / NY.GDP.MKTP.CD'
          : 'OECD DF_FDI_FLOW_AGGR',
    });
  }, [data, decisions.primaryOfdiSource, controlChoice]);

  const handleCopyPython = async () => {
    await navigator.clipboard.writeText(pythonScript);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleDownloadPython = () => {
    const blob = new Blob([pythonScript], { type: 'text/x-python;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'g7_gold_ofdi_analysis.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!data) {
    return (
      <ViewSkeleton
        language={language}
        variant="charts"
        isEmptyFallback={Boolean(onRetryData)}
        onRetry={onRetryData}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Control Bar */}
      <div className="bg-orange-200 border-2 border-orange-500 rounded-xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-lg font-bold text-stone-950 flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-orange-700" />
              <span>{t.econometrics.title}</span>
            </h1>
            <p className="text-xs text-stone-800 mt-1">{t.econometrics.sub}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['all_charts', t.econometrics.tabs.all_charts],
                ['country', t.econometrics.tabs.country],
                ['g7_compare', t.econometrics.tabs.g7_compare],
                ['code_export', t.econometrics.tabs.code_export],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setSubTab(k)}
                className={`px-3.5 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  subTab === k
                    ? 'bg-stone-800 text-orange-200'
                    : 'bg-[#f2e4d8] border border-stone-400 text-stone-900 hover:bg-orange-100'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-orange-400 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Pays sélectionné (onglet Détail)</label>
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value as CountryCode)}
              className="w-full px-3 py-2 text-xs border-2 border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950 font-bold"
            >
              {data.countries.map((c) => (
                <option key={c} value={c}>
                  {COUNTRY_META[c].nameFr} ({c}) — {COUNTRY_META[c].group}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">Ce qu’on mesure (Y)</label>
            <select
              value={yTransform}
              onChange={(e) => setYTransform(e.target.value as YTransform)}
              className="w-full px-3 py-2 text-xs border-2 border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950 font-semibold"
            >
              <option value="pct_gdp">IDE Sortant / PIB % (Choix principal)</option>
              <option value="asinh_ofdi">asinh(IDE) (Test de vérification)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-stone-900 mb-1">
              Autre facteur économique ajouté
            </label>
            <select
              value={controlChoice}
              onChange={(e) => setControlChoice(e.target.value as ControlChoice)}
              className="w-full px-3 py-2 text-xs border-2 border-stone-500 rounded-lg bg-[#f2e4d8] text-stone-950 font-semibold"
            >
              <option value="DFII10">Taux réel US (DFII10 — Choix principal)</option>
              <option value="BAA10Y">Risque crédit (BAA10Y)</option>
              <option value="T10Y2Y">Écart taux longs/courts (T10Y2Y)</option>
              <option value="DTWEXBGS">Force du Dollar (DTWEXBGS)</option>
              <option value="FX_STD">Taux de change du pays</option>
              <option value="none">Aucun (seulement le prix de l’Or)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Live All 7 Countries Charts Overview */}
      {subTab === 'all_charts' && (
        <div className="space-y-4">
          <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-stone-900 font-semibold">
              {t.econometrics.allChartsBanner}
            </div>
            <div className="flex flex-wrap gap-2 text-[11px] font-bold">
              <span className="px-2.5 py-1 rounded bg-orange-600 text-white">
                {data.countries.filter((c) => allCountryResults[c]?.grangerGoldToOfdi.helpsPredict).length}/7 Signal Granger
              </span>
              <span className="px-2.5 py-1 rounded bg-stone-800 text-orange-200">
                {data.countries.filter((c) => allCountryResults[c]?.ardl.cointegrationVerdict === 'cointegrated').length}/7 Long terme 5%
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {data.countries.map((c) => {
              const res = allCountryResults[c];
              if (!res) {
                return (
                  <div
                    key={c}
                    className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-6 text-xs text-stone-700"
                  >
                    {COUNTRY_META[c].nameFr} ({c}) — Données insuffisantes.
                  </div>
                );
              }
              return (
                <div
                  key={c}
                  className="bg-[#f2e4d8] border-2 border-stone-500 rounded-xl p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                      <span
                        className={`px-2 py-0.5 rounded ${
                          res.grangerGoldToOfdi.helpsPredict
                            ? 'bg-orange-600 text-white'
                            : 'bg-stone-300 text-stone-900'
                        }`}
                      >
                        Granger Or→IDE : {res.grangerGoldToOfdi.helpsPredict ? 'OUI' : 'Non'} (p={res.grangerGoldToOfdi.pValue.toFixed(3)})
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded ${
                          res.ardl.cointegrationVerdict === 'cointegrated'
                            ? 'bg-emerald-700 text-white'
                            : 'bg-stone-300 text-stone-900'
                        }`}
                      >
                        Bounds F={res.ardl.boundsF.toFixed(2)}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-stone-800 text-orange-200">
                        {res.anyI2Risk ? 'Alerte I(2)' : '0 I(2)'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCountry(c);
                        setSubTab('country');
                      }}
                      className="px-2.5 py-1 text-[11px] font-bold bg-orange-200 border border-orange-500 text-stone-950 rounded-md hover:bg-orange-300"
                    >
                      {t.econometrics.openDetail} ({c})
                    </button>
                  </div>

                  <DualSeriesSvgChart
                    title={`${COUNTRY_META[c].nameFr} (${c}) — N=${res.nEffective} (${res.sampleRange})`}
                    subtitle={`r=${res.corrYX.toFixed(3)} · CUSUM ${res.diagnostics.cusumStable ? 'Stable' : 'Instable'} · ${COUNTRY_META[c].group}`}
                    points={res.seriesPoints.map((pt) => ({
                      year: pt.year,
                      leftValue: pt.y,
                      rightValue: pt.goldPrice,
                    }))}
                    leftLabel={res.yLabel}
                    rightLabel="Or ($/oz)"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Country Detailed View */}
      {subTab === 'country' && activeResult && (
        <div className="space-y-6">
          {/* Plain-French Traffic-Light Verdict Cards */}
          <div className="bg-[#f2e4d8] border-2 border-stone-500 rounded-xl overflow-hidden">
            <div className="px-5 py-3 bg-stone-800 border-b border-stone-700 text-xs font-bold text-orange-200 flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-orange-400" />
              <span>
                En mots simples : ce que disent les maths pour {COUNTRY_META[selectedCountry].nameFr} ({selectedCountry})
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-stone-400 text-xs">
              <div className={`p-4 ${activeResult.anyI2Risk ? 'bg-red-200' : 'bg-emerald-200/80'}`}>
                <div className="text-stone-800 font-semibold">1. Les données sont-elles propres pour le test ?</div>
                <div className="font-bold mt-1.5 flex items-center gap-1.5 text-sm">
                  {activeResult.anyI2Risk ? (
                    <>
                      <XCircle className="w-4 h-4 text-red-700 shrink-0" />
                      <span className="text-red-950">NON (risque I(2))</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0" />
                      <span className="text-emerald-950">OUI (zéro I(2))</span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-stone-700 mt-1">
                  Condition obligatoire avant le modèle ARDL.
                </div>
              </div>

              <div
                className={`p-4 ${
                  activeResult.grangerGoldToOfdi.helpsPredict ? 'bg-orange-200' : 'bg-[#f2e4d8]'
                }`}
              >
                <div className="text-stone-800 font-semibold">2. L’Or aide-t-il à deviner l’IDE ?</div>
                <div className="font-bold mt-1.5 flex items-center gap-1.5 text-sm">
                  {activeResult.grangerGoldToOfdi.helpsPredict ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-orange-700 shrink-0" />
                      <span className="text-orange-950">
                        OUI (p = {activeResult.grangerGoldToOfdi.pValue.toFixed(3)})
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-stone-600 shrink-0" />
                      <span className="text-stone-900">
                        NON (p = {activeResult.grangerGoldToOfdi.pValue.toFixed(3)})
                      </span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-stone-700 mt-1">
                  Test Toda–Yamamoto (Or → IDE).
                </div>
              </div>

              <div
                className={`p-4 ${
                  !activeResult.grangerOfdiToGold.helpsPredict ? 'bg-emerald-200/80' : 'bg-orange-200'
                }`}
              >
                <div className="text-stone-800 font-semibold">3. L’Or reste-t-il bien indépendant du pays ?</div>
                <div className="font-bold mt-1.5 flex items-center gap-1.5 text-sm">
                  {!activeResult.grangerOfdiToGold.helpsPredict ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0" />
                      <span className="text-emerald-950">OUI (exogène)</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-4 h-4 text-orange-700 shrink-0" />
                      <span className="text-orange-950">Attention, lien retour</span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-stone-700 mt-1">
                  Sens inverse IDE → Or (p = {activeResult.grangerOfdiToGold.pValue.toFixed(3)}).
                </div>
              </div>

              <div
                className={`p-4 ${
                  activeResult.ardl.cointegrationVerdict === 'cointegrated'
                    ? 'bg-emerald-200/80'
                    : activeResult.ardl.cointegrationVerdict === 'inconclusive'
                    ? 'bg-orange-200'
                    : 'bg-[#f2e4d8]'
                }`}
              >
                <div className="text-stone-800 font-semibold">4. Lien durable sur plusieurs années ?</div>
                <div className="font-bold mt-1.5 flex items-center gap-1.5 text-sm">
                  {activeResult.ardl.cointegrationVerdict === 'cointegrated' ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-800 shrink-0" />
                      <span className="text-emerald-950">
                        OUI (F={activeResult.ardl.boundsF.toFixed(2)})
                      </span>
                    </>
                  ) : activeResult.ardl.cointegrationVerdict === 'inconclusive' ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-orange-700 shrink-0" />
                      <span className="text-orange-950">
                        INCERTAIN (F={activeResult.ardl.boundsF.toFixed(2)})
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-4 h-4 text-stone-600 shrink-0" />
                      <span className="text-stone-900">
                        NON (F={activeResult.ardl.boundsF.toFixed(2)})
                      </span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-stone-700 mt-1">
                  {activeResult.diagnostics.cusumStable
                    ? 'Courbe CUSUM stable.'
                    : 'Courbe CUSUM instable.'}
                </div>
              </div>
            </div>
          </div>

          <DualSeriesSvgChart
            title={`${COUNTRY_META[selectedCountry].nameFr} (${selectedCountry}) — ${activeResult.yLabel} vs Prix de l'Or (${activeResult.sampleRange})`}
            subtitle={`N = ${activeResult.seriesPoints.length} ans · Corrélation = ${activeResult.corrYX.toFixed(3)} (p = ${formatP(activeResult.corrYX_p)})`}
            points={activeResult.seriesPoints.map((p) => ({
              year: p.year,
              leftValue: p.y,
              rightValue: p.goldPrice,
            }))}
            leftLabel={activeResult.yLabel}
            rightLabel="Or ($/oz)"
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-400 bg-stone-800 text-stone-100 flex items-center justify-between">
                <h2 className="text-sm font-bold text-orange-200">
                  3b. Tests de stabilité (ADF & Phillips–Perron)
                </h2>
                {activeResult.anyI2Risk ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-red-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Risque I(2)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Tout est OK</span>
                  </span>
                )}
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-orange-200 border-b border-stone-400 text-stone-950">
                      <th className="text-left py-2 px-3 font-bold">Série</th>
                      <th className="text-right py-2 px-3 font-bold">ADF Niv (p)</th>
                      <th className="text-right py-2 px-3 font-bold">PP Niv (p)</th>
                      <th className="text-right py-2 px-3 font-bold">ADF Δ1 (p)</th>
                      <th className="text-right py-2 px-3 font-bold">Verdict</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-400 font-mono tabular-nums text-stone-900">
                    {[
                      activeResult.unitRootY,
                      activeResult.unitRootX,
                      ...(activeResult.unitRootControl ? [activeResult.unitRootControl] : []),
                    ].map((ur) => (
                      <tr key={ur.variable}>
                        <td className="py-2 px-3 font-sans font-bold text-stone-950">
                          {ur.variable}
                        </td>
                        <td className="py-2 px-3 text-right">
                          {ur.adfLevelStat.toFixed(2)} ({formatP(ur.adfLevelP)})
                        </td>
                        <td className="py-2 px-3 text-right">
                          {ur.ppLevelStat.toFixed(2)} ({formatP(ur.ppLevelP)})
                        </td>
                        <td className="py-2 px-3 text-right">
                          {ur.adfDiffStat.toFixed(2)} ({formatP(ur.adfDiffP)})
                        </td>
                        <td
                          className={`py-2 px-3 text-right font-bold ${
                            ur.orderVerdict === 'I(2) ou indéterminé'
                              ? 'text-red-700'
                              : 'text-emerald-800'
                          }`}
                        >
                          {ur.orderVerdict}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-400 bg-stone-800 text-stone-100">
                <h2 className="text-sm font-bold text-orange-200">
                  3c. Test de prédiction (Toda–Yamamoto, 2 sens)
                </h2>
                <p className="text-xs text-stone-300 mt-0.5">
                  On veut voir si l’Or prédit l’IDE, et vérifier que l’IDE ne fait pas bouger le prix mondial de l’Or.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-orange-200 border-b border-stone-400 text-stone-950">
                      <th className="text-left py-2 px-3 font-bold">Sens</th>
                      <th className="text-right py-2 px-3 font-bold">Wald χ²</th>
                      <th className="text-right py-2 px-3 font-bold">p (χ²)</th>
                      <th className="text-right py-2 px-3 font-bold">p (F)</th>
                      <th className="text-left py-2 px-3 font-bold">En clair</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-400 tabular-nums text-stone-900">
                    {[activeResult.grangerGoldToOfdi, activeResult.grangerOfdiToGold].map((g) => (
                      <tr key={g.direction}>
                        <td className="py-2.5 px-3 font-mono font-bold text-stone-950">
                          {g.direction}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">
                          {g.waldChi2.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatP(g.pValue)}</td>
                        <td className="py-2.5 px-3 text-right font-mono">{formatP(g.pValueF)}</td>
                        <td
                          className={`py-2.5 px-3 text-xs font-bold ${
                            g.helpsPredict ? 'text-orange-800' : 'text-stone-700'
                          }`}
                        >
                          {g.helpsPredict ? 'OUI, aide à prédire' : 'Non significatif'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-400 bg-stone-800 text-stone-100 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-orange-200">
                  3d. Modèle ARDL(1,1) — Chiffres détaillés
                </h2>
                <span className="text-xs font-mono text-orange-300 font-semibold tabular-nums">
                  R² = {activeResult.ardl.r2.toFixed(3)} · Adj R² ={' '}
                  {activeResult.ardl.adjR2.toFixed(3)} · N = {activeResult.nEffective}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-orange-200 border-b border-stone-400 text-stone-950">
                      <th className="text-left py-2 px-4 font-bold">Variable</th>
                      <th className="text-right py-2 px-4 font-bold">Coef.</th>
                      <th className="text-right py-2 px-4 font-bold">Erreur</th>
                      <th className="text-right py-2 px-4 font-bold">t-stat</th>
                      <th className="text-right py-2 px-4 font-bold">p-value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-400 font-mono tabular-nums text-stone-900">
                    {activeResult.ardl.coefficients.map((c) => (
                      <tr key={c.name} className="hover:bg-orange-200/50">
                        <td className="py-2 px-4 font-sans font-bold text-stone-950">
                          {c.name}
                        </td>
                        <td className="py-2 px-4 text-right">{c.estimate.toFixed(4)}</td>
                        <td className="py-2 px-4 text-right text-stone-700">
                          {c.stdError.toFixed(4)}
                        </td>
                        <td className="py-2 px-4 text-right">{c.tStat.toFixed(2)}</td>
                        <td
                          className={`py-2 px-4 text-right font-bold ${
                            c.pValue < 0.05
                              ? 'text-emerald-800'
                              : c.pValue < 0.1
                              ? 'text-orange-800'
                              : 'text-stone-700'
                          }`}
                        >
                          {formatP(c.pValue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-stone-400 pb-3">
                <h2 className="text-sm font-bold text-stone-950">
                  Bounds Test & Long Terme (Pesaran 2001)
                </h2>
                <span
                  className={`text-xs font-bold ${
                    activeResult.ardl.cointegrationVerdict === 'cointegrated'
                      ? 'text-emerald-800'
                      : activeResult.ardl.cointegrationVerdict === 'inconclusive'
                      ? 'text-orange-800'
                      : 'text-stone-700'
                  }`}
                >
                  {activeResult.ardl.cointegrationVerdict === 'cointegrated'
                    ? 'OUI (5%)'
                    : activeResult.ardl.cointegrationVerdict === 'inconclusive'
                    ? 'Zone indécise'
                    : 'Non'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                <div className="p-3 bg-orange-200 border border-orange-400 rounded-lg">
                  <div className="font-sans text-stone-800 font-medium">F-statistique</div>
                  <div className="text-lg font-bold text-stone-950 mt-1">
                    {activeResult.ardl.boundsF.toFixed(3)}
                  </div>
                </div>
                <div className="p-3 bg-stone-300/80 border border-stone-400 rounded-lg">
                  <div className="font-sans text-stone-800 font-medium">Seuils 5% [Bas ; Haut]</div>
                  <div className="text-sm font-bold text-stone-950 mt-1.5">
                    [{activeResult.ardl.pesaranI0_5pct.toFixed(2)} ;{' '}
                    {activeResult.ardl.pesaranI1_5pct.toFixed(2)}]
                  </div>
                </div>
              </div>

              <div className="text-xs space-y-2 border-t border-stone-400 pt-3 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-stone-700">Vitesse retour ECM(-1) :</span>
                  <span className="font-mono font-bold text-stone-950">
                    {activeResult.ardl.ecmLambda?.toFixed(4) ?? 'n/a'} (p ={' '}
                    {formatP(activeResult.ardl.ecmLambdaP)})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-stone-700">Effet long terme Or :</span>
                  <span className="font-mono font-bold text-stone-950">
                    {activeResult.ardl.longRunGoldCoef?.toFixed(3) ?? 'n/a'} (p ={' '}
                    {formatP(activeResult.ardl.longRunGoldP)})
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-stone-700 leading-relaxed border-t border-stone-400 pt-2">
                Si le Bounds Test dit « Non », on ne commente que le court terme pour rester 100 % honnête devant le jury.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-6 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-400 bg-stone-800 text-stone-100">
                <h2 className="text-sm font-bold text-orange-200">
                  3f. Vérification qualité du modèle (bon si p &gt; 0,05)
                </h2>
              </div>
              <table className="w-full text-xs border-collapse">
                <tbody className="divide-y divide-stone-400 tabular-nums text-stone-900">
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-stone-950">
                      Breusch–Godfrey LM(1) (Pas d’écho dans les erreurs)
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      χ² = {activeResult.diagnostics.bgLmStat.toFixed(3)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-bold ${
                        activeResult.diagnostics.bgLmP >= 0.05 ? 'text-emerald-800' : 'text-red-700'
                      }`}
                    >
                      {activeResult.diagnostics.bgLmP >= 0.05 ? 'OK' : 'Attention'} (p ={' '}
                      {formatP(activeResult.diagnostics.bgLmP)})
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-stone-950">
                      Test ARCH(1) (Erreurs régulières)
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      χ² = {activeResult.diagnostics.archStat.toFixed(3)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-bold ${
                        activeResult.diagnostics.archP >= 0.05 ? 'text-emerald-800' : 'text-red-700'
                      }`}
                    >
                      {activeResult.diagnostics.archP >= 0.05 ? 'OK' : 'Attention'} (p ={' '}
                      {formatP(activeResult.diagnostics.archP)})
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-4 font-semibold text-stone-950">
                      Jarque–Bera (Courbe en cloche)
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      JB = {activeResult.diagnostics.jbStat.toFixed(3)}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-mono font-bold ${
                        activeResult.diagnostics.jbP >= 0.05 ? 'text-emerald-800' : 'text-orange-800'
                      }`}
                    >
                      {activeResult.diagnostics.jbP >= 0.05 ? 'OK' : 'À noter'} (p ={' '}
                      {formatP(activeResult.diagnostics.jbP)})
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="lg:col-span-6">
              <CusumSvgChart
                values={activeResult.diagnostics.cusumValues}
                upper={activeResult.diagnostics.cusumUpper}
                lower={activeResult.diagnostics.cusumLower}
                stable={activeResult.diagnostics.cusumStable}
              />
            </div>
          </div>
        </div>
      )}

      {/* Multi-Country Comparison Table */}
      {subTab === 'g7_compare' && (
        <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-stone-400 bg-stone-800 text-stone-100">
            <h2 className="text-sm font-bold text-orange-200">
              3e. Tableau Résumé des 7 pays G7 (cliquez sur une ligne pour voir les détails)
            </h2>
            <p className="text-xs text-stone-300 mt-1">
              Y = {yTransform === 'pct_gdp' ? 'IDE/PIB %' : 'asinh(IDE)'} · Contrôle = {controlChoice} ·{' '}
              {decisions.primaryOfdiSource === 'worldbank' ? 'Banque mondiale (2007–2025)' : 'OCDE (2013–2025)'}
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-orange-200 border-b border-stone-400 text-stone-950">
                  <th className="text-left py-2.5 px-4 font-bold">Pays</th>
                  <th className="text-left py-2.5 px-3 font-bold">Groupe</th>
                  <th className="text-right py-2.5 px-3 font-bold">Ans</th>
                  <th className="text-right py-2.5 px-3 font-bold">Lien direct r</th>
                  <th className="text-right py-2.5 px-3 font-bold">Or prédit IDE ?</th>
                  <th className="text-right py-2.5 px-3 font-bold">IDE prédit Or ?</th>
                  <th className="text-right py-2.5 px-3 font-bold">Bounds F</th>
                  <th className="text-left py-2.5 px-3 font-bold">Long terme ?</th>
                  <th className="text-left py-2.5 px-3 font-bold">Stable ?</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-400 tabular-nums text-stone-900">
                {data.countries.map((c) => {
                  const res = allCountryResults[c];
                  const meta = COUNTRY_META[c];
                  if (!res) {
                    return (
                      <tr key={c}>
                        <td className="py-2.5 px-4 font-bold text-stone-950">{meta.nameFr} ({c})</td>
                        <td colSpan={8} className="py-2.5 px-3 text-stone-700">
                          Pas assez d’années pour calculer.
                        </td>
                      </tr>
                    );
                  }
                  return (
                    <tr
                      key={c}
                      onClick={() => {
                        setSelectedCountry(c);
                        setSubTab('country');
                      }}
                      className="hover:bg-orange-200/60 cursor-pointer"
                    >
                      <td className="py-2.5 px-4 font-bold text-stone-950">
                        {meta.nameFr} ({c})
                      </td>
                      <td className="py-2.5 px-3 text-stone-700">{meta.group}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{res.nEffective}</td>
                      <td className="py-2.5 px-3 text-right font-mono">{res.corrYX.toFixed(3)}</td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono font-bold ${
                          res.grangerGoldToOfdi.helpsPredict ? 'text-orange-800' : 'text-stone-700'
                        }`}
                      >
                        {res.grangerGoldToOfdi.helpsPredict ? 'OUI ' : 'Non '}({formatP(res.grangerGoldToOfdi.pValue)})
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-stone-700">
                        {formatP(res.grangerOfdiToGold.pValue)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {res.ardl.boundsF.toFixed(2)}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-bold ${
                          res.ardl.cointegrationVerdict === 'cointegrated'
                            ? 'text-emerald-800'
                            : res.ardl.cointegrationVerdict === 'inconclusive'
                            ? 'text-orange-800'
                            : 'text-stone-700'
                        }`}
                      >
                        {res.ardl.cointegrationVerdict === 'cointegrated'
                          ? 'OUI (5%)'
                          : res.ardl.cointegrationVerdict === 'inconclusive'
                          ? 'Incertain'
                          : 'Non'}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-bold ${
                          res.diagnostics.cusumStable ? 'text-emerald-800' : 'text-red-700'
                        }`}
                      >
                        {res.diagnostics.cusumStable ? 'OUI' : 'Non'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Code Export Tab */}
      {subTab === 'code_export' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-stone-400 bg-stone-800 text-stone-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-orange-200">
                  Script Python prêt pour Google Colab
                </h2>
                <p className="text-xs text-stone-300">
                  Pour doubler votre vérification avec le fichier Excel du Dossier 4.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyPython}
                  className="px-3 py-1.5 text-xs font-bold border border-orange-400 rounded-lg text-stone-950 bg-orange-200 hover:bg-orange-300 flex items-center gap-1.5"
                >
                  {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5 text-orange-700" />}
                  <span>{copiedCode ? 'Copié !' : 'Copier'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadPython}
                  className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger .py</span>
                </button>
              </div>
            </div>
            <pre className="p-4 text-[11px] font-mono bg-stone-800 text-orange-100 overflow-x-auto leading-relaxed max-h-[520px]">
              {pythonScript}
            </pre>
          </div>

          <div className="lg:col-span-4 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5">
            <h3 className="text-sm font-bold text-stone-950 mb-3">
              Étapes dans EViews ({selectedCountry})
            </h3>
            <pre className="text-xs font-sans text-stone-900 whitespace-pre-wrap leading-relaxed bg-orange-200/70 p-3.5 rounded-lg border border-orange-400">
              {generateEViewsSteps(selectedCountry, controlChoice)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
