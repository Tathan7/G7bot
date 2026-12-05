import React, { useMemo, useState } from 'react';
import { AlertTriangle, Layers } from 'lucide-react';
import type { LanguageCode, WorkspaceApiResponse } from '../types/research';
import { TRANSLATIONS } from '../i18n/translations';
import { computeCorrelation, runCountryEconometrics } from '../utils/econometrics';
import { DualSeriesSvgChart } from './SvgCharts';

interface ExtensionsViewProps {
  language: LanguageCode;
  data: WorkspaceApiResponse | null;
  manualGoldOverrides: Record<number, number | null>;
}

export const ExtensionsView: React.FC<ExtensionsViewProps> = ({
  language,
  data,
  manualGoldOverrides,
}) => {
  const t = TRANSLATIONS[language];
  const [sectorCountry, setSectorCountry] = useState<'CAN' | 'USA' | 'JPN'>('CAN');
  const [excludePartial2023, setExcludePartial2023] = useState(true);

  const getGold = (y: number): number | null => {
    const ov = manualGoldOverrides[y];
    if (ov !== undefined) return ov;
    return data?.external.gold.prices[y] ?? null;
  };

  const sectorResults = useMemo(() => {
    if (!data) return null;
    const rows = data.localCsv.oecdSector;

    const extract = (getter: (r: (typeof rows)[number]) => number | null) => {
      const years: number[] = [];
      const vals: number[] = [];
      const golds: number[] = [];
      for (const r of rows) {
        const v = getter(r);
        const g = getGold(r.year);
        if (v !== null && g !== null && g > 0) {
          years.push(r.year);
          vals.push(v);
          golds.push(g);
        }
      }
      return { years, vals, golds };
    };

    const miningSeries = extract((r) =>
      sectorCountry === 'CAN'
        ? r.CAN_mining
        : sectorCountry === 'USA'
        ? r.USA_mining
        : r.JPN_mining
    );
    const mfgSeries = extract((r) =>
      sectorCountry === 'CAN' ? r.CAN_mfg : sectorCountry === 'USA' ? r.USA_mfg : r.JPN_mfg
    );

    const miningAnalysis =
      miningSeries.years.length >= 8
        ? runCountryEconometrics({
            country: `${sectorCountry} Mines`,
            years: miningSeries.years,
            yValues: miningSeries.vals,
            goldPrices: miningSeries.golds,
            controlValues: null,
            yLabel: 'IDE Mines (M$)',
            controlLabel: '',
          })
        : null;

    const mfgAnalysis =
      mfgSeries.years.length >= 8
        ? runCountryEconometrics({
            country: `${sectorCountry} Usines`,
            years: mfgSeries.years,
            yValues: mfgSeries.vals,
            goldPrices: mfgSeries.golds,
            controlValues: null,
            yLabel: 'IDE Usines (M$)',
            controlLabel: '',
          })
        : null;

    return { miningSeries, mfgSeries, miningAnalysis, mfgAnalysis };
  }, [data, sectorCountry, manualGoldOverrides]);

  const maCorr = useMemo(() => {
    if (!data) return null;
    const rows = data.localCsv.deMa.annual.filter((r) =>
      excludePartial2023 ? !r.isPartial : true
    );
    const lnGolds: number[] = [];
    const deals: number[] = [];
    const values: number[] = [];
    for (const r of rows) {
      const g = getGold(r.year);
      if (g !== null && r.totalDeals !== null && r.totalValueBUsd !== null) {
        lnGolds.push(Math.log(g));
        deals.push(r.totalDeals);
        values.push(r.totalValueBUsd);
      }
    }
    return {
      n: deals.length,
      dealsCorr: computeCorrelation(lnGolds, deals),
      valueCorr: computeCorrelation(lnGolds, values),
      rows,
    };
  }, [data, excludePartial2023, manualGoldOverrides]);

  if (!data || !sectorResults || !maCorr) {
    return (
      <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-10 text-center text-sm text-stone-800">
        Chargement des extensions Mines & Achats M&A...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <section className="bg-orange-200/80 border-2 border-orange-500 rounded-xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-orange-400 pb-4">
          <div>
            <h1 className="text-lg font-bold text-stone-950 flex flex-wrap items-center gap-2">
              <Layers className="w-5 h-5 text-orange-700 shrink-0" />
              <span>{t.extensions.title}</span>
              <span className="px-2 py-0.5 text-[11px] font-bold bg-stone-800 text-orange-200 rounded-md">
                {t.roster.luca.name} · {t.roster.luca.part}
              </span>
            </h1>
            <p className="text-xs text-stone-800 mt-1">{t.extensions.sub}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['CAN', 'USA', 'JPN'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSectorCountry(c)}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  sectorCountry === c
                    ? 'bg-stone-800 text-orange-200'
                    : 'bg-[#f2e4d8] border border-stone-400 text-stone-900 hover:bg-orange-100'
                }`}
              >
                {c === 'CAN'
                  ? 'Canada (2011–2025)'
                  : c === 'USA'
                  ? 'États-Unis (2011–2025)'
                  : 'Japon (2014–2025)'}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <DualSeriesSvgChart
            title={`${sectorCountry} — Investissements dans les MINES vs Or`}
            subtitle={`N = ${sectorResults.miningSeries.years.length} ans · Lien r = ${
              sectorResults.miningAnalysis?.corrYX.toFixed(3) ?? 'n/a'
            } (p = ${sectorResults.miningAnalysis?.corrYX_p.toFixed(3) ?? 'n/a'})`}
            points={sectorResults.miningSeries.years.map((yr, i) => ({
              year: yr,
              leftValue: sectorResults.miningSeries.vals[i],
              rightValue: sectorResults.miningSeries.golds[i],
            }))}
            leftLabel="IDE Mines (M$)"
            rightLabel="Or ($/oz)"
            leftColor="#C2410C"
            rightColor="#44403C"
          />

          <DualSeriesSvgChart
            title={`${sectorCountry} — Investissements dans les USINES vs Or`}
            subtitle={`N = ${sectorResults.mfgSeries.years.length} ans · Lien r = ${
              sectorResults.mfgAnalysis?.corrYX.toFixed(3) ?? 'n/a'
            } (p = ${sectorResults.mfgAnalysis?.corrYX_p.toFixed(3) ?? 'n/a'})`}
            points={sectorResults.mfgSeries.years.map((yr, i) => ({
              year: yr,
              leftValue: sectorResults.mfgSeries.vals[i],
              rightValue: sectorResults.mfgSeries.golds[i],
            }))}
            leftLabel="IDE Usines (M$)"
            rightLabel="Or ($/oz)"
            leftColor="#EA580C"
            rightColor="#44403C"
          />
        </div>

        <div className="overflow-x-auto border-2 border-stone-400 rounded-xl bg-[#f2e4d8]">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-stone-800 border-b border-stone-700 text-orange-200">
                <th className="text-left py-2.5 px-4 font-bold">Secteur ({sectorCountry})</th>
                <th className="text-right py-2.5 px-4 font-bold">Ans</th>
                <th className="text-right py-2.5 px-4 font-bold">Moyenne (M$)</th>
                <th className="text-right py-2.5 px-4 font-bold">Lien avec Or</th>
                <th className="text-right py-2.5 px-4 font-bold">Or prédit secteur (p)</th>
                <th className="text-right py-2.5 px-4 font-bold">Bounds F</th>
                <th className="text-left py-2.5 px-4 font-bold">Long terme ?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-400 font-mono tabular-nums text-stone-900">
              {[sectorResults.miningAnalysis, sectorResults.mfgAnalysis].map(
                (res) =>
                  res && (
                    <tr key={res.country} className="hover:bg-orange-200/50">
                      <td className="py-2.5 px-4 font-sans font-bold text-stone-950">
                        {res.country}
                      </td>
                      <td className="py-2.5 px-4 text-right">{res.statsY.n}</td>
                      <td className="py-2.5 px-4 text-right">
                        {res.statsY.mean.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {res.corrYX.toFixed(3)} (p={res.corrYX_p.toFixed(3)})
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        {res.grangerGoldToOfdi.pValue.toFixed(3)}
                      </td>
                      <td className="py-2.5 px-4 text-right">{res.ardl.boundsF.toFixed(2)}</td>
                      <td className="py-2.5 px-4 font-sans font-semibold text-orange-800">
                        {res.ardl.cointegrationVerdict === 'cointegrated'
                          ? 'OUI (5%)'
                          : res.ardl.cointegrationVerdict === 'inconclusive'
                          ? 'Incertain'
                          : 'Non'}
                      </td>
                    </tr>
                  )
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Cross-border M&A Germany + Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-stone-400 pb-3">
            <div>
              <h2 className="text-sm font-bold text-stone-950 flex flex-wrap items-center gap-2">
                <span>{t.extensions.maTitle}</span>
                <span className="px-2 py-0.5 text-[11px] font-bold bg-orange-600 text-white rounded-md">
                  {t.roster.ethan.name} · {t.roster.ethan.part}
                </span>
              </h2>
              <p className="text-xs text-stone-700 mt-0.5">
                N = {maCorr.n} · r(Deals, ln Gold) = {maCorr.dealsCorr.r.toFixed(3)} (p ={' '}
                {maCorr.dealsCorr.p.toFixed(3)}) · r(Value $B, ln Gold) ={' '}
                {maCorr.valueCorr.r.toFixed(3)} (p = {maCorr.valueCorr.p.toFixed(3)})
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-900 cursor-pointer shrink-0 bg-orange-200 px-3 py-1.5 rounded-lg border border-orange-400">
              <input
                type="checkbox"
                checked={excludePartial2023}
                onChange={(e) => setExcludePartial2023(e.target.checked)}
                className="rounded border-orange-600 accent-orange-600"
              />
              <span>{t.extensions.exclude2023}</span>
            </label>
          </div>

          <DualSeriesSvgChart
            title={t.extensions.maTitle}
            subtitle="DE Outbound M&A Deals vs Gold"
            points={maCorr.rows.map((r) => ({
              year: r.year,
              leftValue: r.totalDeals,
              rightValue: getGold(r.year),
            }))}
            leftLabel="DE Deals"
            rightLabel="Gold ($/oz)"
          />
        </div>

        <div className="lg:col-span-5 bg-orange-200/80 border-2 border-orange-500 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-orange-400 pb-3">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-orange-700 shrink-0" />
              <h2 className="text-sm font-bold text-stone-950">{t.extensions.auditTitle}</h2>
            </div>
            <span className="px-2 py-0.5 text-[11px] font-bold bg-orange-600 text-white rounded-md">
              {t.roster.ethan.name}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            {data.localCsv.deMa.indexSummary.map((row) => (
              <div key={row.request} className="p-3 border border-stone-400 rounded-lg bg-[#f2e4d8]">
                <div className="font-bold text-stone-950">{row.request}</div>
                <div className="text-stone-800 mt-1">{row.found}</div>
                <div className="text-[11px] text-stone-700 mt-1">
                  Verdict : <span className="font-bold text-orange-800">{row.coverage}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
