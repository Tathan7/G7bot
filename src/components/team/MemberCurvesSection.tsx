import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import type {
  CountryCode,
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  ProjectDecisions,
  StudioConfig,
  TeamMemberOwner,
  WorkspaceApiResponse,
} from '../../types/research';
import { COUNTRY_META } from '../../data/projectBlueprint';
import { TRANSLATIONS } from '../../i18n/translations';
import {
  computeCountryModel,
  resolveGoldPrice,
  type StudioSnapshot,
} from '../../utils/documentEngine';
import { runCountryEconometrics } from '../../utils/econometrics';
import type { CustomSeriesAnalytics } from '../../utils/robotEngine';
import { DualSeriesSvgChart } from '../SvgCharts';
import type { MemberSubTab } from '../TeamMembersView';

interface MemberCurvesSectionProps {
  language: LanguageCode;
  activeMember: TeamMemberOwner;
  workspaceData: WorkspaceApiResponse | null;
  decisions: ProjectDecisions;
  manualGoldOverrides: Record<number, number | null>;
  studioConfig: StudioConfig;
  memberData: MemberDataMap;
  snapshot: StudioSnapshot;
  customAnalytics: Array<{
    dataset: MemberCustomSeries;
    analytics: CustomSeriesAnalytics;
  }>;
  onChangeSubTab: (sub: MemberSubTab) => void;
}

export const MemberCurvesSection: React.FC<MemberCurvesSectionProps> = React.memo(
  ({
    language,
    activeMember,
    workspaceData,
    decisions,
    manualGoldOverrides,
    studioConfig,
    memberData,
    snapshot,
    customAnalytics,
    onChangeSubTab,
  }) => {
    const t = TRANSLATIONS[language];
    const memberInfo = t.roster[activeMember];

    const [onoCountry, setOnoCountry] = useState<CountryCode>('CAN');
    const [lucaCountry, setLucaCountry] = useState<'CAN' | 'USA' | 'JPN'>('CAN');
    const [viaMacroCol, setViaMacroCol] = useState<'DFII10' | 'BAA10Y' | 'T10Y2Y' | 'DTWEXBGS'>(
      'DFII10'
    );

    const renderOfficialCharts = () => {
      if (!workspaceData) return null;

      if (activeMember === 'ono') {
        const model = computeCountryModel(
          workspaceData,
          decisions,
          manualGoldOverrides,
          onoCountry,
          studioConfig.preferredControl,
          'pct_gdp',
          memberData
        );
        return (
          <div className="space-y-4">
            <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-stone-950">
                {t.roster.ono.part} — {t.team.curvesTitle}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {workspaceData.countries.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setOnoCountry(c)}
                    className={`px-2.5 py-1 text-xs font-bold rounded-lg ${
                      onoCountry === c
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#e6dad1] border border-stone-400 text-stone-900 hover:bg-orange-200'
                    }`}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
            {model && (
              <DualSeriesSvgChart
                title={`${COUNTRY_META[onoCountry].nameEn} (${onoCountry}) — ${model.yLabel} vs Gold ($/oz)`}
                subtitle={`N=${model.nEffective} (${model.sampleRange}) · r=${model.corrYX.toFixed(3)} · Granger Gold→OFDI p=${model.grangerGoldToOfdi.pValue.toFixed(3)} · Bounds F=${model.ardl.boundsF.toFixed(2)}`}
                points={model.seriesPoints.map((pt) => ({
                  year: pt.year,
                  leftValue: pt.y,
                  rightValue: pt.goldPrice,
                }))}
                leftLabel={model.yLabel}
                rightLabel="Gold ($/oz)"
              />
            )}
          </div>
        );
      }

      if (activeMember === 'luca') {
        const rows = workspaceData.localCsv.oecdSector;
        const extract = (isMining: boolean) => {
          const yrs: number[] = [];
          const vals: number[] = [];
          const golds: number[] = [];
          for (const r of rows) {
            const val =
              lucaCountry === 'CAN'
                ? isMining
                  ? r.CAN_mining
                  : r.CAN_mfg
                : lucaCountry === 'USA'
                ? isMining
                  ? r.USA_mining
                  : r.USA_mfg
                : isMining
                ? r.JPN_mining
                : r.JPN_mfg;
            const g = resolveGoldPrice(workspaceData, manualGoldOverrides, r.year, memberData);
            if (val !== null && g !== null && g > 0) {
              yrs.push(r.year);
              vals.push(val);
              golds.push(g);
            }
          }
          const eco =
            yrs.length >= 8
              ? runCountryEconometrics({
                  country: `${lucaCountry} ${isMining ? 'Mining' : 'Mfg'}`,
                  years: yrs,
                  yValues: vals,
                  goldPrices: golds,
                  controlValues: null,
                  yLabel: isMining ? 'Mining (M$)' : 'Mfg (M$)',
                  controlLabel: '',
                })
              : null;
          return { yrs, vals, golds, eco };
        };
        const mining = extract(true);
        const mfg = extract(false);

        return (
          <div className="space-y-4">
            <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-stone-950">{t.roster.luca.part}</div>
              <div className="flex gap-1.5">
                {(['CAN', 'USA', 'JPN'] as const).map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setLucaCountry(sc)}
                    className={`px-3 py-1 text-xs font-bold rounded-lg ${
                      lucaCountry === sc
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#e6dad1] border border-stone-400 text-stone-900 hover:bg-orange-200'
                    }`}
                  >
                    {sc}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <DualSeriesSvgChart
                title={`${lucaCountry} — Mining & Quarrying OFDI vs Gold`}
                subtitle={`N=${mining.yrs.length} · r=${mining.eco?.corrYX.toFixed(3) ?? 'n/a'} (p=${mining.eco?.corrYX_p.toFixed(3) ?? 'n/a'})`}
                points={mining.yrs.map((yr, i) => ({
                  year: yr,
                  leftValue: mining.vals[i],
                  rightValue: mining.golds[i],
                }))}
                leftLabel="Mining OFDI (M$)"
                rightLabel="Gold ($/oz)"
              />
              <DualSeriesSvgChart
                title={`${lucaCountry} — Manufacturing OFDI vs Gold`}
                subtitle={`N=${mfg.yrs.length} · r=${mfg.eco?.corrYX.toFixed(3) ?? 'n/a'} (p=${mfg.eco?.corrYX_p.toFixed(3) ?? 'n/a'})`}
                points={mfg.yrs.map((yr, i) => ({
                  year: yr,
                  leftValue: mfg.vals[i],
                  rightValue: mfg.golds[i],
                }))}
                leftLabel="Mfg OFDI (M$)"
                rightLabel="Gold ($/oz)"
                leftColor="#EA580C"
              />
            </div>
          </div>
        );
      }

      if (activeMember === 'ethan') {
        const maRows = workspaceData.localCsv.deMa.annual.filter((r) =>
          studioConfig.excludePartial2023Ma ? !r.isPartial : true
        );
        return (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <DualSeriesSvgChart
              title="Germany Outbound M&A Deals Count vs Gold"
              subtitle={`N=${snapshot.maSummary.n} · r=${snapshot.maSummary.dealsCorrR.toFixed(3)} (p=${snapshot.maSummary.dealsCorrP.toFixed(3)})`}
              points={maRows.map((r) => ({
                year: r.year,
                leftValue: r.totalDeals,
                rightValue: resolveGoldPrice(workspaceData, manualGoldOverrides, r.year, memberData),
              }))}
              leftLabel="M&A Deals"
              rightLabel="Gold ($/oz)"
            />
            <DualSeriesSvgChart
              title="Germany Outbound M&A Value ($B) vs Gold"
              subtitle={`N=${snapshot.maSummary.n} · r=${snapshot.maSummary.valueCorrR.toFixed(3)} (p=${snapshot.maSummary.valueCorrP.toFixed(3)})`}
              points={maRows.map((r) => ({
                year: r.year,
                leftValue: r.totalValueBUsd,
                rightValue: resolveGoldPrice(workspaceData, manualGoldOverrides, r.year, memberData),
              }))}
              leftLabel="M&A Value ($B)"
              rightLabel="Gold ($/oz)"
              leftColor="#EA580C"
            />
          </div>
        );
      }

      if (activeMember === 'via') {
        return (
          <div className="space-y-4">
            <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-stone-950">{t.roster.via.part}</div>
              <div className="flex flex-wrap gap-1.5">
                {(['DFII10', 'BAA10Y', 'T10Y2Y', 'DTWEXBGS'] as const).map((col) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setViaMacroCol(col)}
                    className={`px-3 py-1 text-xs font-bold rounded-lg ${
                      viaMacroCol === col
                        ? 'bg-orange-600 text-white'
                        : 'bg-[#e6dad1] border border-stone-400 text-stone-900 hover:bg-orange-200'
                    }`}
                  >
                    {col}
                  </button>
                ))}
              </div>
            </div>
            <DualSeriesSvgChart
              title={`FRED ${viaMacroCol} (Annual Mean) vs World Gold Price ($/oz)`}
              subtitle="5,195 FRED daily rows averaged (2007–2025)"
              points={workspaceData.years.map((y) => ({
                year: y,
                leftValue: workspaceData.localCsv.macro.annual[y]?.[viaMacroCol] ?? null,
                rightValue: resolveGoldPrice(workspaceData, manualGoldOverrides, y, memberData),
              }))}
              leftLabel={viaMacroCol}
              rightLabel="Gold ($/oz)"
            />
          </div>
        );
      }

      return (
        <DualSeriesSvgChart
          title="World Gold Price ($/oz) & Canada OFDI/GDP (%)"
          subtitle="Core G7 benchmark overview — open Folder 5 for all 7 curves side by side"
          points={workspaceData.years.map((y) => ({
            year: y,
            leftValue: snapshot.g7Results.CAN?.seriesPoints.find((p) => p.year === y)?.y ?? null,
            rightValue: resolveGoldPrice(workspaceData, manualGoldOverrides, y, memberData),
          }))}
          leftLabel="CAN OFDI/GDP (%)"
          rightLabel="Gold ($/oz)"
        />
      );
    };

    return (
      <>
        <div className="bg-[#f2e4d8] border-2 border-stone-400 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-stone-950">{t.team.curvesTitle}</h3>
            <p className="text-xs text-stone-700">{t.team.curvesDesc}</p>
          </div>
          <button
            type="button"
            onClick={() => onChangeSubTab('add_data')}
            className="px-3 py-1.5 text-xs font-bold bg-orange-600 text-white rounded-lg hover:bg-orange-700 flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{t.team.subTabs.add_data}</span>
          </button>
        </div>

        {renderOfficialCharts()}

        {customAnalytics.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-stone-950 px-1">
              + {customAnalytics.length} Custom Series Added by {memberInfo.name}
            </h3>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {customAnalytics.map(({ dataset, analytics }) => (
                <DualSeriesSvgChart
                  key={dataset.id}
                  title={`${dataset.name} (${dataset.unit}) vs Gold`}
                  subtitle={`N=${analytics.n} · Mean=${analytics.mean.toFixed(2)} · ${
                    analytics.corrWithGoldR !== null
                      ? `r(ln Gold)=${analytics.corrWithGoldR.toFixed(3)} (p=${analytics.corrWithGoldP?.toFixed(3)})`
                      : 'Insufficient overlap'
                  }`}
                  points={dataset.points.map((pt) => ({
                    year: pt.year,
                    leftValue: pt.value,
                    rightValue: resolveGoldPrice(
                      workspaceData,
                      manualGoldOverrides,
                      pt.year,
                      memberData
                    ),
                  }))}
                  leftLabel={dataset.name}
                  rightLabel="Gold ($/oz)"
                />
              ))}
            </div>
          </div>
        )}
      </>
    );
  }
);
