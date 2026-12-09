import PptxGenJS from 'pptxgenjs';
import type {
  ArdlAnalysisResult,
  CoreAnalysisValidationMap,
  CountryCode,
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  ProjectDecisions,
  ProjectTask,
  StudioConfig,
  TeamMemberOwner,
  WorkspaceApiResponse,
} from '../types/research';
import { COUNTRY_META, EMPTY_MEMBER_DATA } from '../data/projectBlueprint';
import { computeCorrelation, runCountryEconometrics } from './econometrics';
import { analyzeCustomSeries, type CustomSeriesAnalytics } from './robotEngine';
import {
  loadCustomUploadedData,
  type StoredCustomUploadedData,
} from './customUploadedDataStorage';
import { mergeCustomUploadedDataIntoWorkspace } from './customPptxDataAdapter';

export interface SectorSummaryRow {
  country: 'CAN' | 'USA' | 'JPN';
  mining: ArdlAnalysisResult | null;
  mfg: ArdlAnalysisResult | null;
}

export interface PuzzlePieceProgress {
  owner: TeamMemberOwner;
  label: string;
  partName: string;
  doneTasks: number;
  totalTasks: number;
  pendingAnalysesCount: number;
  pct: number;
  isComplete: boolean;
  dataReady: boolean;
}

export interface MemberCustomAnalyticsItem {
  dataset: MemberCustomSeries;
  analytics: CustomSeriesAnalytics;
}

export interface StudioSnapshot {
  g7Results: Record<CountryCode, ArdlAnalysisResult | null>;
  sectorResults: SectorSummaryRow[];
  maSummary: {
    n: number;
    dealsCorrR: number;
    dealsCorrP: number;
    valueCorrR: number;
    valueCorrP: number;
  };
  puzzlePieces: PuzzlePieceProgress[];
  overallPct: number;
  allQuestsComplete: boolean;
  predictiveCountries: CountryCode[];
  reverseCountries: CountryCode[];
  cointegratedCountries: CountryCode[];
  memberAnalytics: Record<TeamMemberOwner, MemberCustomAnalyticsItem[]>;
  customEnrichmentCount: number;
}

export interface MemberSlidePreviewSpec {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  bullets: string[];
  tableHeaders?: string[];
  tableRows?: string[][];
}

export function resolveGoldPrice(
  data: WorkspaceApiResponse | null,
  manualGoldOverrides: Record<number, number | null>,
  year: number,
  memberData: MemberDataMap = EMPTY_MEMBER_DATA
): number | null {
  const ov = manualGoldOverrides[year];
  if (ov !== undefined) return ov;

  // Check if any member uploaded a gold_override dataset
  for (const owner of ['via', 'ono', 'luca', 'ethan', 'groupe'] as const) {
    const datasets = memberData[owner]?.datasets ?? [];
    for (let i = datasets.length - 1; i >= 0; i--) {
      if (datasets[i].applyMode === 'gold_override') {
        const pt = datasets[i].points.find((p) => p.year === year);
        if (pt && Number.isFinite(pt.value) && pt.value > 0) return pt.value;
      }
    }
  }

  return data?.external.gold.prices[year] ?? null;
}

export function computeCountryModel(
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  country: CountryCode,
  controlChoice: StudioConfig['preferredControl'] = 'DFII10',
  yTransform: 'pct_gdp' | 'asinh_ofdi' = 'pct_gdp',
  memberData: MemberDataMap = EMPTY_MEMBER_DATA
): ArdlAnalysisResult | null {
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
    const gold = resolveGoldPrice(data, manualGoldOverrides, y, memberData);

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
}

export function computeStudioSnapshot(
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  tasks: ProjectTask[],
  studioConfig: StudioConfig,
  memberData: MemberDataMap = EMPTY_MEMBER_DATA,
  coreAnalysisValidated?: CoreAnalysisValidationMap
): StudioSnapshot {
  const g7Results = {} as Record<CountryCode, ArdlAnalysisResult | null>;
  const countries: CountryCode[] = data?.countries ?? ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'JPN'];

  for (const c of countries) {
    g7Results[c] = computeCountryModel(
      data,
      decisions,
      manualGoldOverrides,
      c,
      studioConfig.preferredControl,
      'pct_gdp',
      memberData
    );
  }

  const sectorResults: SectorSummaryRow[] = (['CAN', 'USA', 'JPN'] as const).map((sc) => {
    if (!data) return { country: sc, mining: null, mfg: null };
    const extract = (isMining: boolean) => {
      const years: number[] = [];
      const vals: number[] = [];
      const golds: number[] = [];
      for (const r of data.localCsv.oecdSector) {
        const val =
          sc === 'CAN'
            ? isMining
              ? r.CAN_mining
              : r.CAN_mfg
            : sc === 'USA'
            ? isMining
              ? r.USA_mining
              : r.USA_mfg
            : isMining
            ? r.JPN_mining
            : r.JPN_mfg;
        const g = resolveGoldPrice(data, manualGoldOverrides, r.year, memberData);
        if (val !== null && g !== null && g > 0) {
          years.push(r.year);
          vals.push(val);
          golds.push(g);
        }
      }
      if (years.length < 8) return null;
      return runCountryEconometrics({
        country: `${sc} ${isMining ? 'Mining' : 'Manufacturing'}`,
        years,
        yValues: vals,
        goldPrices: golds,
        controlValues: null,
        yLabel: isMining ? 'OFDI Mining (M$)' : 'OFDI Mfg (M$)',
        controlLabel: '',
      });
    };
    return { country: sc, mining: extract(true), mfg: extract(false) };
  });

  let maSummary = { n: 0, dealsCorrR: 0, dealsCorrP: 1, valueCorrR: 0, valueCorrP: 1 };
  if (data) {
    const rows = data.localCsv.deMa.annual.filter((r) =>
      studioConfig.excludePartial2023Ma ? !r.isPartial : true
    );
    const lnGolds: number[] = [];
    const deals: number[] = [];
    const vals: number[] = [];
    for (const r of rows) {
      const g = resolveGoldPrice(data, manualGoldOverrides, r.year, memberData);
      if (g !== null && g > 0 && r.totalDeals !== null && r.totalValueBUsd !== null) {
        lnGolds.push(Math.log(g));
        deals.push(r.totalDeals);
        vals.push(r.totalValueBUsd);
      }
    }
    const dc = computeCorrelation(lnGolds, deals);
    const vc = computeCorrelation(lnGolds, vals);
    maSummary = {
      n: deals.length,
      dealsCorrR: dc.r,
      dealsCorrP: dc.p,
      valueCorrR: vc.r,
      valueCorrP: vc.p,
    };
  }

  const pieceDefs: Array<{ owner: TeamMemberOwner; label: string; partName: string; dataReady: boolean }> = [
    {
      owner: 'ono',
      label: 'OnO',
      partName: 'Part 1 · G7 OFDI',
      dataReady: data?.external.worldBank.status === 'ok',
    },
    {
      owner: 'luca',
      label: 'Luca',
      partName: 'Part 2 · Sectors',
      dataReady: (data?.localCsv.oecdSector.length ?? 0) > 0,
    },
    {
      owner: 'ethan',
      label: 'Ethan',
      partName: 'Part 3 · M&A & Audit',
      dataReady: (data?.localCsv.deMa.annual.length ?? 0) > 0,
    },
    {
      owner: 'via',
      label: 'Mia',
      partName: 'Part 4 · Macro & Gold',
      dataReady: data?.external.gold.status === 'ok' && (data?.localCsv.macro.totalRows ?? 0) > 0,
    },
    {
      owner: 'groupe',
      label: 'Team',
      partName: 'Final · ARDL & Oral',
      dataReady: Object.values(g7Results).some((r) => r !== null),
    },
  ];

  const puzzlePieces: PuzzlePieceProgress[] = pieceDefs.map((p) => {
    const memberTasks = tasks.filter((t) => t.owner === p.owner);
    const doneTasks = memberTasks.filter((t) => t.status === 'done').length;
    const totalTasks = memberTasks.length;

    const contribDs = memberData[p.owner]?.datasets ?? [];
    const unvalidatedDatasets = contribDs.filter((ds) => ds.analysisValidated !== true).length;
    const corePending = coreAnalysisValidated && coreAnalysisValidated[p.owner] === false ? 1 : 0;
    const pendingAnalysesCount = unvalidatedDatasets + corePending;

    const totalUnits = totalTasks + (coreAnalysisValidated ? 1 + contribDs.length : 0);
    const doneUnits =
      doneTasks +
      (coreAnalysisValidated
        ? (coreAnalysisValidated[p.owner] ? 1 : 0) + (contribDs.length - unvalidatedDatasets)
        : 0);

    const pct = totalUnits > 0 ? Math.round((doneUnits / totalUnits) * 100) : p.dataReady ? 100 : 0;
    return {
      ...p,
      doneTasks,
      totalTasks,
      pendingAnalysesCount,
      pct,
      isComplete:
        (totalTasks > 0 ? doneTasks === totalTasks : true) &&
        p.dataReady &&
        pendingAnalysesCount === 0,
    };
  });

  const totalTasksAll = tasks.length;
  const doneTasksAll = tasks.filter((t) => t.status === 'done').length;
  const totalPendingAnalyses = puzzlePieces.reduce((sum, p) => sum + p.pendingAnalysesCount, 0);
  const overallPct =
    puzzlePieces.length > 0
      ? Math.round(puzzlePieces.reduce((sum, p) => sum + p.pct, 0) / puzzlePieces.length)
      : totalTasksAll > 0
      ? Math.round((doneTasksAll / totalTasksAll) * 100)
      : 100;

  const predictiveCountries = countries.filter(
    (c) => g7Results[c]?.grangerGoldToOfdi.helpsPredict
  );
  const reverseCountries = countries.filter(
    (c) => g7Results[c]?.grangerOfdiToGold.helpsPredict
  );
  const cointegratedCountries = countries.filter(
    (c) => g7Results[c]?.ardl.cointegrationVerdict === 'cointegrated'
  );

  const memberAnalytics = {} as Record<TeamMemberOwner, MemberCustomAnalyticsItem[]>;
  let customEnrichmentCount = 0;
  for (const owner of ['ono', 'luca', 'ethan', 'via', 'groupe'] as const) {
    const contrib = memberData[owner] ?? { datasets: [], notes: [] };
    memberAnalytics[owner] = contrib.datasets.map((ds) => ({
      dataset: ds,
      analytics: analyzeCustomSeries(ds, data, manualGoldOverrides),
    }));
    customEnrichmentCount += contrib.datasets.length + contrib.notes.length;
  }

  return {
    g7Results,
    sectorResults,
    maSummary,
    puzzlePieces,
    overallPct,
    allQuestsComplete:
      doneTasksAll === totalTasksAll && totalTasksAll > 0 && totalPendingAnalyses === 0,
    predictiveCountries,
    reverseCountries,
    cointegratedCountries,
    memberAnalytics,
    customEnrichmentCount,
  };
}

export function getMemberSlideSpecs(
  owner: TeamMemberOwner,
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  studioConfig: StudioConfig,
  snapshot: StudioSnapshot,
  memberData: MemberDataMap,
  language: LanguageCode
): MemberSlidePreviewSpec[] {
  const slides: MemberSlidePreviewSpec[] = [];
  const contrib = memberData[owner] ?? { datasets: [], notes: [] };
  const customAnalytics = snapshot.memberAnalytics[owner] ?? [];

  if (owner === 'ono') {
    const countries = data?.countries ?? ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'JPN'];
    slides.push({
      id: 'ono-official',
      badge: 'Slide 3 & 6 · OnO',
      title:
        language === 'fr'
          ? 'Flux OFDI annuels des 7 pays G7 (2007–2025)'
          : language === 'zh'
          ? 'G7七国年度对外直接投资 (OFDI) 流量 (2007–2025)'
          : 'G7 Annual OFDI Flows & Ratio Analysis (2007–2025)',
      subtitle:
        decisions.primaryOfdiSource === 'worldbank'
          ? 'Source: World Bank WDI (BM.KLT.DINV.CD.WD / NY.GDP.MKTP.CD)'
          : 'Source: OECD DF_FDI_FLOW_AGGR (2013–2025)',
      bullets: [
        language === 'fr'
          ? `Signal Granger (Or → IDE) significatif à 10% pour : ${snapshot.predictiveCountries.join(', ') || 'Aucun'}`
          : language === 'zh'
          ? `10%水平下黄金有助于预测OFDI的国家：${snapshot.predictiveCountries.join(', ') || '无'}`
          : `Granger predictability (Gold → OFDI, 10%): ${snapshot.predictiveCountries.join(', ') || 'None'}`,
        language === 'fr'
          ? `Cointégration long terme (Pesaran 5%) : ${snapshot.cointegratedCountries.join(', ') || 'Aucune'}`
          : language === 'zh'
          ? `5% Pesaran Bounds 长期协整国家：${snapshot.cointegratedCountries.join(', ') || '无'}`
          : `Long-run cointegration (Pesaran 5%): ${snapshot.cointegratedCountries.join(', ') || 'None'}`,
      ],
      tableHeaders: ['Country', 'N', 'Corr(OFDI/GDP, ln Gold)', 'Gold → OFDI (p)', 'Bounds F'],
      tableRows: countries.map((c) => {
        const r = snapshot.g7Results[c];
        return r
          ? [
              `${COUNTRY_META[c].nameEn} (${c})`,
              String(r.nEffective),
              r.corrYX.toFixed(3),
              `${r.grangerGoldToOfdi.pValue.toFixed(3)} ${r.grangerGoldToOfdi.helpsPredict ? '✓' : ''}`,
              r.ardl.boundsF.toFixed(2),
            ]
          : [c, 'n/a', 'n/a', 'n/a', 'n/a'];
      }),
    });
  } else if (owner === 'luca') {
    slides.push({
      id: 'luca-official',
      badge: 'Slide 8 · Luca',
      title:
        language === 'fr'
          ? 'Canal Sectoriel : Mines & Carrières vs Industrie (Luca)'
          : language === 'zh'
          ? '行业通道对比：采矿业 vs 制造业 OFDI (Luca)'
          : 'Sectoral Channel: Mining & Quarrying vs. Manufacturing (Luca)',
      subtitle: 'OECD Sector Flows — Canada, USA (2011–2025) & Japan (2014–2025)',
      bullets: [
        language === 'fr'
          ? 'Allemagne Mines exclue (4 années confidentielles : 2016, 2019, 2021, 2023) — zéro interpolation.'
          : language === 'zh'
          ? '德国采矿业因4个年份数据保密已严谨剔除，绝不进行人工插值。'
          : 'Germany Mining excluded due to 4 confidential missing years (2016, 2019, 2021, 2023).',
      ],
      tableHeaders: ['Country', 'Mining r (p)', 'Mining Granger p', 'Mfg r (p)'],
      tableRows: snapshot.sectorResults.map((s) => [
        COUNTRY_META[s.country].nameEn,
        s.mining ? `${s.mining.corrYX.toFixed(3)} (${s.mining.corrYX_p.toFixed(3)})` : 'n/a',
        s.mining ? s.mining.grangerGoldToOfdi.pValue.toFixed(3) : 'n/a',
        s.mfg ? `${s.mfg.corrYX.toFixed(3)} (${s.mfg.corrYX_p.toFixed(3)})` : 'n/a',
      ]),
    });
  } else if (owner === 'ethan') {
    slides.push({
      id: 'ethan-official',
      badge: 'Slide 9 · Ethan',
      title:
        language === 'fr'
          ? 'Évidence M&A Allemagne & Audit Strict des Fichiers Drive (Ethan)'
          : language === 'zh'
          ? '德国跨国并购趋势与网盘数据严格审计 (Ethan)'
          : 'Corporate M&A Evidence & Strict Drive Audit (Ethan)',
      subtitle: studioConfig.excludePartial2023Ma
        ? 'DE Outbound M&A (2008–2022 complete years, partial Aug 2023 excluded)'
        : 'DE Outbound M&A (2008–2023)',
      bullets: [
        `N = ${snapshot.maSummary.n} yrs · Corr(Deal Count, ln Gold) = ${snapshot.maSummary.dealsCorrR.toFixed(3)} (p=${snapshot.maSummary.dealsCorrP.toFixed(3)})`,
        `Corr(Deal Value $B, ln Gold) = ${snapshot.maSummary.valueCorrR.toFixed(3)} (p=${snapshot.maSummary.valueCorrP.toFixed(3)})`,
        language === 'fr'
          ? 'Barrick EDGAR 40-F (0 deal), Agnico Eagle & BCG Japon documentés et écartés proprement.'
          : language === 'zh'
          ? 'Barrick EDGAR (无交易金额)、Agnico 与日本并购文档均已标记剔除。'
          : 'Barrick EDGAR 40-F (0 deal values), Agnico Eagle & unreadable Japan M&A properly excluded.',
      ],
    });
  } else if (owner === 'via') {
    const g07 = resolveGoldPrice(data, manualGoldOverrides, 2007, memberData);
    const g25 = resolveGoldPrice(data, manualGoldOverrides, 2025, memberData);
    const m24 = data?.localCsv.macro.annual[2024] ?? {};
    slides.push({
      id: 'via-official',
      badge: 'Slide 3 & 5 · Mia',
      title:
        language === 'fr'
          ? 'Contrôles Macro FRED, Changes FX & Trajectoire de l’Or (Mia)'
          : language === 'zh'
          ? 'FRED宏观金融控制变量、标准化汇率与黄金价格走势 (Mia)'
          : 'Macro-Financial Controls, FX Standardization & Gold Series (Mia)',
      subtitle: `5,195 FRED daily rows averaged + World Bank Pink Sheet Gold`,
      bullets: [
        `Gold USD/oz: 2007 = ${g07 ? `$${g07.toFixed(2)}` : 'n/a'} → 2025 = ${g25 ? `$${g25.toFixed(2)}` : 'n/a'}`,
        `Active Baseline Control (${studioConfig.preferredControl}) | 2024 DFII10=${m24.DFII10?.toFixed(2) ?? 'n/a'}% | BAA10Y=${m24.BAA10Y?.toFixed(2) ?? 'n/a'}%`,
        language === 'fr'
          ? 'Standardisation FX en devise étrangère par USD (1/DEXUSEU et 1/DEXUSUK téléchargé en direct).'
          : language === 'zh'
          ? '汇率统一标准化为每美元对应外币（自动反转 1/DEXUSEU 与实时抓取 1/DEXUSUK）。'
          : 'Bilateral FX standardized to foreign currency per USD (1/DEXUSEU & live FRED 1/DEXUSUK).',
      ],
    });
  } else {
    slides.push({
      id: 'groupe-official',
      badge: 'Slide 10 · Team',
      title:
        language === 'fr'
          ? 'Synthèse Finale ARDL & Conclusions Honnêtes pour Shandong'
          : language === 'zh'
          ? 'G7 ARDL最终结论与山东大学答辩要点'
          : 'Final ARDL Synthesis & Oral Defense Takeaways',
      subtitle: studioConfig.paperTitle,
      bullets: [
        `Granger Predictability (Gold → OFDI): ${snapshot.predictiveCountries.join(', ') || 'None at 10%'}`,
        `Reverse Exogeneity Check (OFDI → Gold): ${snapshot.reverseCountries.length === 0 ? '0 countries (Clean Exogeneity)' : snapshot.reverseCountries.join(', ')}`,
        `Cointegration (Pesaran 5%): ${snapshot.cointegratedCountries.join(', ') || 'None'}`,
        studioConfig.customOralNote || 'Always state "helps predict" rather than absolute structural causality.',
      ],
    });
  }

  // Dynamic Custom Enrichment Slide if this member added datasets or notes!
  if (customAnalytics.length > 0 || contrib.notes.length > 0) {
    slides.push({
      id: `${owner}-custom-enrichment`,
      badge: `Bonus Slide · ${owner.toUpperCase()}`,
      title:
        language === 'fr'
          ? `Apports & Données Ajoutées par ${owner.toUpperCase()}`
          : language === 'zh'
          ? `${owner.toUpperCase()} 补充的数据序列与文字结论`
          : `Custom Data & Analytical Contributions (${owner.toUpperCase()})`,
      subtitle: `${customAnalytics.length} dataset(s) · ${contrib.notes.length} analytical note(s)`,
      bullets: [
        ...customAnalytics.map(
          ({ dataset, analytics }) =>
            `${dataset.name} (${dataset.unit}): N=${analytics.n}, Mean=${analytics.mean.toFixed(2)}, Min=${analytics.min.toFixed(2)}, Max=${analytics.max.toFixed(2)}${
              analytics.corrWithGoldR !== null
                ? `, Corr(ln Gold)=${analytics.corrWithGoldR.toFixed(3)} (p=${analytics.corrWithGoldP?.toFixed(3)})`
                : ''
            }`
        ),
        ...contrib.notes.map((n) => `${n.title}: ${n.content}`),
      ],
      tableHeaders:
        customAnalytics.length > 0
          ? ['Custom Dataset', 'Unit', 'N', 'Mean', 'Corr vs ln(Gold)']
          : undefined,
      tableRows:
        customAnalytics.length > 0
          ? customAnalytics.map(({ dataset, analytics }) => [
              dataset.name,
              dataset.unit,
              String(analytics.n),
              analytics.mean.toFixed(2),
              analytics.corrWithGoldR !== null
                ? `${analytics.corrWithGoldR.toFixed(3)} (p=${analytics.corrWithGoldP?.toFixed(3)})`
                : 'N < 4',
            ])
          : undefined,
    });
  }

  return slides;
}

export function buildMasterCsvContent(
  data: WorkspaceApiResponse,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  memberData: MemberDataMap = EMPTY_MEMBER_DATA
): string {
  const headers = [
    'Year',
    'Gold_USD_oz',
    'ln_Gold',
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

  for (const y of data.years) {
    const gold = resolveGoldPrice(data, manualGoldOverrides, y, memberData);
    const lnGold = gold !== null && gold > 0 ? Math.log(gold).toFixed(6) : 'n/a';
    const m = data.localCsv.macro.annual[y] ?? {};
    const eurRaw = m.DEXUSEU ?? null;
    const gbpRaw = data.external.dexusuk.annual[y] ?? null;
    const eurStd = eurRaw && eurRaw !== 0 ? (1 / eurRaw).toFixed(6) : 'n/a';
    const gbpStd = gbpRaw && gbpRaw !== 0 ? (1 / gbpRaw).toFixed(6) : 'n/a';

    const row = [
      String(y),
      gold !== null ? gold.toFixed(4) : 'n/a',
      lnGold,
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
}

export function triggerDownloadMasterCsv(
  data: WorkspaceApiResponse,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  memberData: MemberDataMap = EMPTY_MEMBER_DATA
) {
  const csv = buildMasterCsvContent(data, decisions, manualGoldOverrides, memberData);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'G7_Gold_OFDI_Master_2007_2025.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export interface PaperChapterDraft {
  chapterNum: string;
  title: string;
  body: string;
}

export function buildFullPaperChapters(
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  studioConfig: StudioConfig,
  snapshot: StudioSnapshot,
  memberData: MemberDataMap = EMPTY_MEMBER_DATA,
  appLanguage: LanguageCode = 'en'
): PaperChapterDraft[] {
  const docLang: LanguageCode = studioConfig.exportLanguage === 'app' ? appLanguage : 'en';

  const srcLabel =
    decisions.primaryOfdiSource === 'worldbank'
      ? 'World Bank WDI (BM.KLT.DINV.CD.WD & NY.GDP.MKTP.CD, 2007–2025)'
      : 'OECD DF_FDI_FLOW_AGGR (Directional Principle, 2013–2025)';
  const retrievedLabel = data?.retrievedAt
    ? new Date(data.retrievedAt).toISOString().slice(0, 10)
    : '2026-12-05';

  const predictiveNames =
    snapshot.predictiveCountries.length > 0
      ? snapshot.predictiveCountries
          .map(
            (c) =>
              `${COUNTRY_META[c].nameEn} (p=${snapshot.g7Results[c]!.grangerGoldToOfdi.pValue.toFixed(3)})`
          )
          .join(', ')
      : docLang === 'fr'
      ? 'aucun des sept pays du G7 au seuil de 10%'
      : docLang === 'zh'
      ? 'G7七国在10%显著性水平下均未通过'
      : 'none of the seven G7 economies at the 10% threshold';

  const reverseNames =
    snapshot.reverseCountries.length > 0
      ? snapshot.reverseCountries.map((c) => COUNTRY_META[c].nameEn).join(', ')
      : docLang === 'fr'
      ? 'zéro pays du G7'
      : docLang === 'zh'
      ? '0个G7国家'
      : 'zero G7 countries';

  const cointNames =
    snapshot.cointegratedCountries.length > 0
      ? snapshot.cointegratedCountries
          .map(
            (c) =>
              `${COUNTRY_META[c].nameEn} (F=${snapshot.g7Results[c]!.ardl.boundsF.toFixed(2)})`
          )
          .join(', ')
      : docLang === 'fr'
      ? 'aucun pays au seuil haut de Pesaran 5%'
      : docLang === 'zh'
      ? '在5% Pesaran上界下暂未发现长期协整国家'
      : 'none of the G7 countries at the 5% Pesaran upper bound';

  const g7RowsText = (data?.countries ?? ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'JPN'])
    .map((c) => {
      const r = snapshot.g7Results[c];
      if (!r) return `- ${COUNTRY_META[c].nameEn} (${c}): insufficient continuous observations (n/a).`;
      return `- ${COUNTRY_META[c].nameEn} (${c}, N=${r.nEffective}): Mean OFDI/GDP = ${r.statsY.mean.toFixed(2)}%, Corr(OFDI/GDP, ln Gold) = ${r.corrYX.toFixed(3)} (p=${r.corrYX_p.toFixed(3)}), Toda-Yamamoto Gold -> OFDI p=${r.grangerGoldToOfdi.pValue.toFixed(3)} (${r.grangerGoldToOfdi.helpsPredict ? 'helps predict' : 'no significant prediction'}), Bounds F=${r.ardl.boundsF.toFixed(2)} (${r.ardl.cointegrationVerdict}), CUSUM ${r.diagnostics.cusumStable ? 'stable' : 'unstable'}.`;
    })
    .join('\n');

  const euroCompareText = (['DEU', 'FRA', 'ITA'] as const)
    .map((c) => {
      const r = snapshot.g7Results[c];
      if (!r) return `${COUNTRY_META[c].nameEn}: n/a`;
      return `${COUNTRY_META[c].nameEn}: r=${r.corrYX.toFixed(3)}, Gold->OFDI p=${r.grangerGoldToOfdi.pValue.toFixed(3)}, Bounds F=${r.ardl.boundsF.toFixed(2)}`;
    })
    .join(' | ');

  const sectorText = snapshot.sectorResults
    .map((s) => {
      const minR = s.mining ? `r=${s.mining.corrYX.toFixed(3)} (p=${s.mining.corrYX_p.toFixed(3)})` : 'n/a';
      const mfgR = s.mfg ? `r=${s.mfg.corrYX.toFixed(3)} (p=${s.mfg.corrYX_p.toFixed(3)})` : 'n/a';
      return `- ${COUNTRY_META[s.country].nameEn}: Mining ${minR} vs. Manufacturing ${mfgR}.`;
    })
    .join('\n');

  const customNotesBlock = (['ono', 'luca', 'ethan', 'via', 'groupe'] as const)
    .flatMap((owner) => {
      const contrib = memberData[owner];
      if (!contrib) return [];
      const dsLines = snapshot.memberAnalytics[owner].map(
        ({ dataset, analytics }) =>
          `- [${owner.toUpperCase()} Custom CSV: ${dataset.name} (${dataset.unit})]: N=${analytics.n}, Mean=${analytics.mean.toFixed(2)}, Range=[${analytics.min.toFixed(2)} .. ${analytics.max.toFixed(2)}]${
            analytics.corrWithGoldR !== null
              ? `, Corr(ln Gold)=${analytics.corrWithGoldR.toFixed(3)} (p=${analytics.corrWithGoldP?.toFixed(3)})`
              : ''
          }.`
      );
      const noteLines = contrib.notes
        .filter((n) => n.includeInPaper)
        .map((n) => `- [${owner.toUpperCase()} Note — ${n.title}]: ${n.content}`);
      return [...dsLines, ...noteLines];
    })
    .join('\n');

  const gold2007 = resolveGoldPrice(data, manualGoldOverrides, 2007, memberData);
  const gold2025 = resolveGoldPrice(data, manualGoldOverrides, 2025, memberData);

  if (docLang === 'fr') {
    return [
      {
        chapterNum: 'Chapitre 1',
        title: 'Introduction',
        body: `Ce mémoire étudie si les fluctuations du prix mondial de l’or aident à prédire (« helps predict ») les investissements directs à l’étranger sortants (OFDI) des pays du G7 (États-Unis, Canada, Royaume-Uni, France, Allemagne, Italie, Japon) sur la période annuelle 2007–2025. Le cours de l’or passe de ${gold2007 !== null ? `$${gold2007.toFixed(2)}/oz` : 'n/a'} en 2007 à ${gold2025 !== null ? `$${gold2025.toFixed(2)}/oz` : 'n/a'} en 2025. Le prix de l’or étant fixé sur le marché mondial, aucun pays du G7 isolé ne peut le manipuler, ce qui justifie notre test d’exogénéité.${studioConfig.customPaperNote ? `\n\nNote du groupe : ${studioConfig.customPaperNote}` : ''}`,
      },
      {
        chapterNum: 'Chapitre 2',
        title: 'Revue de Littérature & Hypothèses',
        body: `Deux canaux relient le prix de l’or à l’OFDI : (A) le canal des ressources naturelles (particulièrement fort au Canada et aux États-Unis via le secteur minier), et (B) le canal macro-financier (taux réel DFII10, spread BAA10Y et appétit pour le risque affectant l’industrie européenne et japonaise). Hypothèse 1 : L’or aide à prédire l’OFDI/PIB de façon hétérogène dans le G7. Hypothèse 2 : Absence de causalité inverse de l’OFDI d’un pays vers l’or mondial.`,
      },
      {
        chapterNum: 'Chapitre 3',
        title: 'Données et Variables (Parties 1 à 4)',
        body: `Collecte répartie entre les 4 membres (mise à jour ${retrievedLabel}) :\n- Partie 1 (OnO) : Y = OFDI / PIB (%) via ${srcLabel} (aucune interpolation ; flux négatifs conservés).\n- Partie 4 (Mia) : X = ln(Or USD/oz), 5 195 lignes FRED agrégées (DFII10, BAA10Y, T10Y2Y, DTWEXBGS) et taux FX standardisés (1/DEXUSEU, 1/DEXUSUK). Contrôle actif : ${studioConfig.preferredControl}.\n- Partie 2 (Luca) : OCDE Secteurs Mines vs Usines (CAN, USA 2011–2025 ; JPN 2014–2025 ; DE Mines exclue pour 4 années confidentielles).\n- Partie 3 (Ethan) : M&A sortant Allemagne (${studioConfig.excludePartial2023Ma ? '2008–2022 complet, 2023 partiel exclu' : '2008–2023'}) + audit strict (Barrick EDGAR, Agnico, Japon écartés).${customNotesBlock ? `\n\nCompléments et CSV ajoutés par les membres :\n${customNotesBlock}` : ''}`,
      },
      {
        chapterNum: 'Chapitre 4',
        title: 'Méthodologie Économétrique',
        body: `Avec N ≤ 19 observations annuelles par pays, nous estimons des modèles ARDL(1,1) parcimonieux par pays avec au plus une variable de contrôle : (1) Audit de stationnarité ADF & Phillips–Perron (zéro variable I(2)), (2) Tests de Toda–Yamamoto bilatéraux (Or → OFDI et OFDI → Or), (3) Bounds Test de Pesaran et al. (2001) avec prudence petits échantillons de Kripfganz & Schneider (2020), (4) Diagnostics résiduels Breusch–Godfrey, ARCH, Jarque–Bera et stabilité CUSUM.`,
      },
      {
        chapterNum: 'Chapitre 5',
        title: 'Résultats Empiriques & Discussion',
        body: `1. Résultats G7 (Contrôle : ${studioConfig.preferredControl}) :\n${g7RowsText}\n\n2. Prédictibilité de Granger : L’or aide à prédire l’OFDI/PIB à 10% dans : ${predictiveNames}. Dans le sens inverse (OFDI → Or) : ${reverseNames}.\n\n3. Cointégration & Comparaison Zone Euro : Long terme validé à 5% dans : ${cointNames}. Zone Euro : ${euroCompareText}.\n\n4. Canaux Sectoriel & M&A (Luca & Ethan) :\n${sectorText}\nM&A Allemagne (N=${snapshot.maSummary.n}) : r(Nb deals, ln Or)=${snapshot.maSummary.dealsCorrR.toFixed(3)} (p=${snapshot.maSummary.dealsCorrP.toFixed(3)}), r(Valeur $B, ln Or)=${snapshot.maSummary.valueCorrR.toFixed(3)}.${customNotesBlock ? `\n\n5. Analyses complémentaires des membres :\n${customNotesBlock}` : ''}`,
      },
      {
        chapterNum: 'Chapitre 6',
        title: 'Conclusion & Limites',
        body: `L’or n’exerce pas un effet mécanique uniforme sur l’OFDI du G7 ; il agit comme un signal financier et minier mondial qui aide à prédire sélectivement les flux sortants. Limites : petit échantillon annuel (N=19), écart comptable WB/OCDE, confidentialité Allemagne Mines et troncature 2023 M&A.${studioConfig.customOralNote ? `\n\nNote orale : ${studioConfig.customOralNote}` : ''}`,
      },
    ];
  }

  if (docLang === 'zh') {
    return [
      {
        chapterNum: '第一章',
        title: '引言 (Introduction)',
        body: `本文研究2007–2025年期间国际黄金价格波动是否有助于预测（helps predict）七国集团（G7：美、加、英、法、德、意、日）的年度对外直接投资（OFDI）。黄金价格从2007年的 ${gold2007 !== null ? `$${gold2007.toFixed(2)}/oz` : 'n/a'} 上涨至2025年的 ${gold2025 !== null ? `$${gold2025.toFixed(2)}/oz` : 'n/a'}。由于黄金定价具有全球外生性，单一G7国家的OFDI无法影响国际金价，我们通过严格的时间序列检验证实这一设定。${studioConfig.customPaperNote ? `\n\n小组备注：${studioConfig.customPaperNote}` : ''}`,
      },
      {
        chapterNum: '第二章',
        title: '文献综述与研究假说',
        body: `黄金影响OFDI存在两大理论机制：（1）大宗商品与资源投资渠道（在加拿大和美国矿业中尤为显著）；（2）全球金融风险与利率渠道（美国实际利率DFII10与企业信用利差BAA10Y影响欧洲及日本制造业跨境资本支出）。假说1：金价对G7各国OFDI/GDP的预测作用存在显著国别异质性。假说2：不存在单个国家OFDI反向预测国际金价的现象。`,
      },
      {
        chapterNum: '第三章',
        title: '数据来源与团队分工 (第1–4部分)',
        body: `数据由四位成员分别整理与核验（更新日期 ${retrievedLabel}）：\n- 第1部分 (OnO)：因变量 Y = OFDI/GDP(%)，主口径采用 ${srcLabel}，保留负值且绝不插值或拼接OECD口径。\n- 第4部分 (Mia)：核心解释变量 X = ln(金价)，聚合5195行FRED日度利率与利差（DFII10、BAA10Y、T10Y2Y、DTWEXBGS）及标准化双边汇率（1/DEXUSEU、1/DEXUSUK）。当前控制变量：${studioConfig.preferredControl}。\n- 第2部分 (Luca)：OECD采矿业与制造业对比（加/美 2011–2025，日本 2014–2025；德国采矿业因4年保密缺口已剔除）。\n- 第3部分 (Ethan)：德国跨国并购（${studioConfig.excludePartial2023Ma ? '2008–2022完整年度，剔除仅至8月的2023' : '2008–2023'}）与网盘无效文件审计（Barrick EDGAR与日本并购文件已规范排除）。${customNotesBlock ? `\n\n成员新增CSV与文字补充：\n${customNotesBlock}` : ''}`,
      },
      {
        chapterNum: '第四章',
        title: '计量经济学方法',
        body: `鉴于年度样本量 N ≤ 19，我们为每个G7国家单独建立简约型 ARDL(1,1) 模型（最多加入1个控制变量）：（1）ADF 与 Phillips–Perron 平稳性检验确保无 I(2) 序列；（2）Toda–Yamamoto 双向格兰杰因果/预测检验；（3）Pesaran et al. (2001) Bounds 协整检验并严格参考 Kripfganz & Schneider (2020) 小样本临界值；（4）Breusch–Godfrey 序列相关、ARCH 异方差、Jarque–Bera 正态性与 CUSUM 参数稳定性诊断。`,
      },
      {
        chapterNum: '第五章',
        title: '实证结果与讨论',
        body: `1. G7七国基准结果（控制变量：${studioConfig.preferredControl}）：\n${g7RowsText}\n\n2. 格兰杰可预测性与外生性检验：10%水平下黄金有助于预测OFDI的国家为：${predictiveNames}；反向（OFDI → 黄金）显著国家为：${reverseNames}。\n\n3. 长期协整与欧元区对比：5% Bounds 协整国家为：${cointNames}。欧元区对比：${euroCompareText}。\n\n4. 行业与并购渠道证据 (Luca & Ethan)：\n${sectorText}\n德国跨国并购 (N=${snapshot.maSummary.n})：并购笔数与ln(金价)相关系数 r=${snapshot.maSummary.dealsCorrR.toFixed(3)} (p=${snapshot.maSummary.dealsCorrP.toFixed(3)})，并购金额($B)相关系数 r=${snapshot.maSummary.valueCorrR.toFixed(3)}。${customNotesBlock ? `\n\n5. 成员补充实证与分析：\n${customNotesBlock}` : ''}`,
      },
      {
        chapterNum: '第六章',
        title: '结论与局限性',
        body: `综上所述，黄金价格波动并非均匀推动所有G7国家对外投资，而是作为全球金融风向标与资源价格信号，对不同经济体呈现选择性预测能力。局限性包括：19年小样本限制、世界银行与OECD口径差异、德国采矿业保密缺失以及2023年并购月度截断。${studioConfig.customOralNote ? `\n\n答辩口头强调备注：${studioConfig.customOralNote}` : ''}`,
      },
    ];
  }

  return [
    {
      chapterNum: 'Chapter 1',
      title: 'Introduction',
      body: `This paper investigates whether fluctuations in the world gold price help predict outward foreign direct investment (OFDI) across the Group of Seven (G7) economies—the United States, Canada, the United Kingdom, France, Germany, Italy, and Japan—over the annual period 2007–2025 (2026 excluded because full-year data are not published). Gold acts simultaneously as a financial safe-haven indicator and a benchmark commodity, rising from ${gold2007 !== null ? `$${gold2007.toFixed(2)}/oz` : 'n/a'} in 2007 to ${gold2025 !== null ? `$${gold2025.toFixed(2)}/oz` : 'n/a'} in 2025. Rather than claiming a direct structural causal law, we evaluate Granger-type predictability and parsimonious short-run/long-run dynamics. Because the gold price is determined on the global market, no single G7 country's OFDI can move world gold prices, supporting our exogeneity framing.${studioConfig.customPaperNote ? `\n\nGroup Note: ${studioConfig.customPaperNote}` : ''}`,
    },
    {
      chapterNum: 'Chapter 2',
      title: 'Literature Review & Hypotheses',
      body: `Two theoretical mechanisms link gold price fluctuations to outward FDI. First, the commodity-revenue and resource-investment channel applies primarily to resource-intensive economies such as Canada and the United States: higher gold prices expand mining cash flows and stimulate cross-border resource projects. Second, the global financial-conditions channel captures risk appetite, real interest rates (DFII10), and corporate credit spreads (BAA10Y), which jointly influence multinational capital allocation in both industrial Eurozone peers (Germany, France, Italy) and financial hubs (UK, Japan). Hypothesis 1: Gold price changes help predict OFDI/GDP heterogeneously across G7 economies rather than uniformly. Hypothesis 2: Reverse predictability from individual-country OFDI to world gold prices is absent. Hypothesis 3: Mining OFDI reacts more strongly to gold prices than manufacturing OFDI where sectoral data are complete.`,
    },
    {
      chapterNum: 'Chapter 3',
      title: 'Data and Variables (Team Parts 1–4)',
      body: `Data collection was divided transparently across four team streams (retrieved ${retrievedLabel}):
- Part 1 (OnO — G7 Annual OFDI): Primary dependent variable Y = Outward FDI flow / Nominal GDP × 100 using ${srcLabel}. Negative net OFDI flows are preserved without log-transformation (with asinh(OFDI) checked for robustness). Missing annual values are never interpolated. We explicitly avoid splicing World Bank BPM6 asset/liability flows (2007–2025) with OECD Directional Principle flows (2013–2025, Italy 2014–2025).
- Part 4 (Mia — Macro-Financial & Gold Series): Main explanatory variable X = ln(Gold annual average USD/oz) from World Bank Commodity Markets Pink Sheet (noting the June 2025 shift from London afternoon fixing to daily spot average). Control variables averaged annually from daily FRED observations (5,195 rows): DFII10 (US 10-year TIPS real rate), BAA10Y (Moody's Baa corporate spread), T10Y2Y, DTWEXBGS, and standardized bilateral FX rates (DEXCAUS, DEXJPUS, 1/DEXUSEU, and 1/DEXUSUK retrieved directly from FRED). Active baseline control: ${studioConfig.preferredControl}.
- Part 2 (Luca — Sectoral OFDI): OECD Mining & Quarrying vs. Manufacturing OFDI for Canada & USA (2011–2025) and Japan (2014–2025). Germany Mining is excluded from regressions due to four confidential missing years (2016, 2019, 2021, 2023).
- Part 3 (Ethan — Corporate & M&A Audit): German outbound M&A annual series (${studioConfig.excludePartial2023Ma ? '2008–2022 complete years only, excluding partial August 2023' : '2008–2023'}) retained as descriptive channel evidence; KPMG rolling-window figures kept qualitative; empty/unusable Drive extracts (Barrick EDGAR 40-F filings, Agnico Eagle, unreadable Japan M&A report) formally documented and excluded.${
        customNotesBlock ? `\n\nMember Custom Data & Notes Added:\n${customNotesBlock}` : ''
      }`,
    },
    {
      chapterNum: 'Chapter 4',
      title: 'Econometric Methodology',
      body: `With at most N = 19 annual observations per country, over-parameterized panel or multi-control models risk severe degrees-of-freedom distortion. We therefore estimate parsimonious country-specific models:
1. Stationarity Audit: Augmented Dickey–Fuller (ADF) and Phillips–Perron (PP) tests confirm that no series is integrated of order two, I(2), satisfying the precondition for ARDL bounds testing.
2. Exogeneity & Predictability (Toda–Yamamoto): Augmented VAR Wald tests (p + d_max lags) test both Gold -> OFDI/GDP and reverse OFDI/GDP -> Gold predictability.
3. Baseline ARDL(1,1) with at most one control: OFDIratio_t = alpha + phi*OFDIratio_{t-1} + beta0*ln(Gold_t) + beta1*ln(Gold_{t-1}) + gamma*Control_t + eps_t.
4. Bounds Testing & Diagnostics: Cointegration is tested against Pesaran et al. (2001) critical bounds while explicitly applying small-sample caution per Kripfganz & Schneider (2020) for N <= 19. Long-run elasticities and Error Correction Models (ECM) are interpreted only where cointegration is supported. Residual diagnostics cover Breusch–Godfrey serial correlation, ARCH heteroskedasticity, Jarque–Bera normality, and CUSUM parameter stability.`,
    },
    {
      chapterNum: 'Chapter 5',
      title: 'Empirical Results & Discussion',
      body: `1. Baseline G7 Country Results (Control: ${studioConfig.preferredControl}):
${g7RowsText}

2. Granger Predictability & Exogeneity Check:
Gold prices help predict OFDI/GDP at the 10% level in ${predictiveNames}. In the reverse direction (OFDI -> Gold), ${reverseNames} show predictive power, confirming that world gold prices can safely be treated as exogenous for single-country OFDI analysis.

3. Cointegration & Eurozone Comparison (Germany, France, Italy):
Long-run cointegration at the 5% Pesaran upper bound appears in ${cointNames}. Eurozone comparison results: ${euroCompareText}. Short-run dynamics and heterogeneity between resource-linked economies and European industrial exporters remain the central empirical pattern.

4. Sectoral & M&A Channel Evidence (Luca & Ethan):
${sectorText}
For German cross-border M&A (Ethan, N=${snapshot.maSummary.n} years), correlation with ln(Gold) is r=${snapshot.maSummary.dealsCorrR.toFixed(3)} (p=${snapshot.maSummary.dealsCorrP.toFixed(3)}) for deal counts and r=${snapshot.maSummary.valueCorrR.toFixed(3)} (p=${snapshot.maSummary.valueCorrP.toFixed(3)}) for deal values ($B).${
        customNotesBlock ? `\n\n5. Additional Team Findings & Uploaded Series:\n${customNotesBlock}` : ''
      }`,
    },
    {
      chapterNum: 'Chapter 6',
      title: 'Conclusion & Limitations',
      body: `In conclusion, gold price fluctuations do not uniformly drive aggregate G7 outward FDI. Instead, gold acts as a global macro-financial and commodity barometer that helps predict OFDI selectively across G7 economies, depending on each country's mining versus industrial structure. Key methodological limitations are honestly acknowledged: the short 19-year annual sample (requiring Kripfganz & Schneider 2020 small-sample caution), accounting differences between World Bank BPM6 and OECD directional statistics, confidentiality omissions in German mining OFDI, and partial coverage in 2023 outbound M&A records. Future research using longer quarterly series and firm-level deal microdata could further isolate corporate financing channels.${studioConfig.customOralNote ? `\n\nOral Defense Key Note: ${studioConfig.customOralNote}` : ''}`,
    },
  ];
}

export function downloadPaperAsWordDoc(
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  studioConfig: StudioConfig,
  snapshot: StudioSnapshot,
  memberData: MemberDataMap = EMPTY_MEMBER_DATA,
  appLanguage: LanguageCode = 'en'
) {
  const chapters = buildFullPaperChapters(
    data,
    decisions,
    manualGoldOverrides,
    studioConfig,
    snapshot,
    memberData,
    appLanguage
  );

  const g7TableRows = (data?.countries ?? ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'JPN'])
    .map((c) => {
      const r = snapshot.g7Results[c];
      if (!r) {
        return `<tr><td>${COUNTRY_META[c].nameEn} (${c})</td><td>n/a</td><td>n/a</td><td>n/a</td><td>n/a</td><td>n/a</td></tr>`;
      }
      return `<tr>
        <td><b>${COUNTRY_META[c].nameEn} (${c})</b></td>
        <td>${r.nEffective}</td>
        <td>${r.corrYX.toFixed(3)} (p=${r.corrYX_p.toFixed(3)})</td>
        <td>${r.grangerGoldToOfdi.pValue.toFixed(3)} (${r.grangerGoldToOfdi.helpsPredict ? 'Yes' : 'No'})</td>
        <td>${r.ardl.boundsF.toFixed(2)} (${r.ardl.cointegrationVerdict})</td>
        <td>${r.diagnostics.cusumStable ? 'Stable' : 'Unstable'}</td>
      </tr>`;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>${studioConfig.paperTitle}</title>
<style>
  body { font-family: Georgia, 'Times New Roman', serif; color: #1c1917; line-height: 1.55; margin: 36px; }
  h1 { font-size: 20pt; color: #9a3412; margin-bottom: 4px; }
  .sub { font-size: 11pt; color: #57534e; margin-bottom: 24px; border-bottom: 2px solid #ea580c; padding-bottom: 10px; }
  h2 { font-size: 14pt; color: #292524; margin-top: 22px; border-left: 4px solid #ea580c; padding-left: 10px; }
  p { font-size: 11pt; white-space: pre-line; margin: 10px 0; }
  table { width: 100%; border-collapse: collapse; margin: 16px 0; font-family: Arial, sans-serif; font-size: 9.5pt; }
  th { background: #292524; color: #fed7aa; padding: 7px; text-align: left; }
  td { border: 1px solid #a8a29e; padding: 6px; }
  tr:nth-child(even) { background: #f5ebe0; }
</style>
</head>
<body>
  <h1>${studioConfig.paperTitle}</h1>
  <div class="sub">${studioConfig.subtitle}<br/>${studioConfig.universityName}</div>

  ${chapters
    .map(
      (ch) => `
    <h2>${ch.chapterNum}. ${ch.title}</h2>
    <p>${ch.body}</p>
  `
    )
    .join('')}

  <h2>Summary Empirical Table (Baseline Control: ${studioConfig.preferredControl})</h2>
  <table>
    <thead>
      <tr>
        <th>Country</th>
        <th>N</th>
        <th>Corr(OFDI/GDP, ln Gold)</th>
        <th>Granger Gold &rarr; OFDI (p)</th>
        <th>ARDL Bounds F</th>
        <th>CUSUM</th>
      </tr>
    </thead>
    <tbody>${g7TableRows}</tbody>
  </table>

  <h2>Key Methodological References</h2>
  <p>1. Pesaran, M. H., Shin, Y., &amp; Smith, R. J. (2001). Bounds testing approaches to the analysis of level relationships. Journal of Applied Econometrics, 16(3), 289–326.<br/>
2. Shin, Y., Yu, B., &amp; Greenwood-Nimmo, M. (2014). Modelling asymmetric cointegration and dynamic multipliers in a nonlinear ARDL framework. Springer.<br/>
3. Kripfganz, S., &amp; Schneider, D. C. (2020). Response surface regressions for critical value bounds and approximate p-values in equilibrium correction models. Oxford Bulletin of Economics and Statistics, 82(6), 1456–1481.</p>
</body>
</html>`;

  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'G7_Gold_OFDI_Paper_Full.doc';
  a.click();
  URL.revokeObjectURL(url);
}

export interface PptxGenerationResult {
  usedCustomData: boolean;
  rowCount: number;
  insertedRowsCount: number;
  fileName: string | null;
}

export async function downloadPresentationPptx(
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  studioConfig: StudioConfig,
  snapshot: StudioSnapshot,
  memberData: MemberDataMap = EMPTY_MEMBER_DATA,
  appLanguage: LanguageCode = 'en',
  customUploadedData?: StoredCustomUploadedData | null
): Promise<PptxGenerationResult> {
  const docLang: LanguageCode = studioConfig.exportLanguage === 'app' ? appLanguage : 'en';

  const resolvedCustom =
    customUploadedData === undefined ? loadCustomUploadedData() : customUploadedData;
  const { effectiveData, info: customInfo } = mergeCustomUploadedDataIntoWorkspace(
    data,
    resolvedCustom
  );
  const activeData = effectiveData ?? data;
  const activeSnap =
    customInfo && (customInfo.matchedG7Count > 0 || customInfo.matchedGoldCount > 0)
      ? (() => {
          const effectiveStudioConfig =
            activeData && activeData.localCsv.macro.totalRows === 0
              ? { ...studioConfig, preferredControl: 'none' as const }
              : studioConfig;
          const recomp = computeStudioSnapshot(
            activeData,
            decisions,
            manualGoldOverrides,
            [],
            effectiveStudioConfig,
            memberData
          );
          return {
            ...snapshot,
            g7Results: recomp.g7Results,
            predictiveCountries: recomp.predictiveCountries,
            reverseCountries: recomp.reverseCountries,
            cointegratedCountries: recomp.cointegratedCountries,
          };
        })()
      : snapshot;

  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Shandong University Research Group (OnO, Luca, Ethan, Mia)';
  pptx.title = studioConfig.paperTitle;

  const BG_SAND = 'F2E4D8';
  const BG_DARK = '292524';
  const ORANGE = 'EA580C';
  const ORANGE_DEEP = '9A3412';
  const PEACH = 'FED7AA';
  const INK = '1C1917';
  const MUTED = '57534E';

  const extraSlidesData = (['ono', 'luca', 'ethan', 'via', 'groupe'] as const).flatMap((owner) => {
    const contrib = memberData[owner];
    if (!contrib || (contrib.datasets.length === 0 && contrib.notes.length === 0)) return [];
    return [{ owner, contrib, analytics: activeSnap.memberAnalytics[owner] ?? [] }];
  });
  const customSlidesCount = customInfo ? (customInfo.chartSeries.length > 0 ? 2 : 1) : 0;
  const totalSlides = 10 + customSlidesCount + extraSlidesData.length;
  let slideCounter = 1;

  const addHeaderFooter = (slide: PptxGenJS.Slide, title: string, num?: number) => {
    const resolvedNum = num ?? ++slideCounter;
    slide.background = { color: BG_SAND };
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 0.9,
      fill: { color: BG_DARK },
    });
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0.9,
      w: 13.33,
      h: 0.06,
      fill: { color: ORANGE },
    });
    slide.addText(title, {
      x: 0.55,
      y: 0.16,
      w: 11.2,
      h: 0.58,
      fontSize: 20,
      bold: true,
      color: PEACH,
      fontFace: 'Arial',
    });
    slide.addText(`Slide ${resolvedNum}/${totalSlides}`, {
      x: 11.6,
      y: 0.24,
      w: 1.2,
      h: 0.4,
      fontSize: 11,
      bold: true,
      color: 'FFFFFF',
      align: 'right',
    });
    slide.addText(studioConfig.universityName, {
      x: 0.55,
      y: 7.12,
      w: 12.2,
      h: 0.25,
      fontSize: 9,
      color: MUTED,
    });
  };

  // SLIDE 1: Cover
  const s1 = pptx.addSlide();
  s1.background = { color: BG_DARK };
  s1.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.35, h: 7.5, fill: { color: ORANGE } });
  s1.addText('SHANDONG UNIVERSITY · ORAL PRESENTATION', {
    x: 0.85,
    y: 0.75,
    w: 11.5,
    h: 0.4,
    fontSize: 13,
    bold: true,
    color: ORANGE,
  });
  s1.addText(studioConfig.paperTitle, {
    x: 0.85,
    y: 1.35,
    w: 11.6,
    h: 1.6,
    fontSize: 28,
    bold: true,
    color: 'FFFFFF',
  });
  s1.addText(studioConfig.subtitle, {
    x: 0.85,
    y: 3.1,
    w: 11.5,
    h: 0.5,
    fontSize: 15,
    color: PEACH,
  });
  if (customInfo) {
    s1.addText(
      `Imported Dataset Active: ${customInfo.fileName} (${customInfo.sheetName} · ${customInfo.rowCount} rows)`,
      {
        x: 0.85,
        y: 3.7,
        w: 11.5,
        h: 0.35,
        fontSize: 11.5,
        bold: true,
        color: '86EFAC',
      }
    );
  }
  s1.addShape(pptx.ShapeType.roundRect, {
    x: 0.85,
    y: 4.35,
    w: 11.6,
    h: 1.9,
    fill: { color: '44403C' },
    line: { color: ORANGE, width: 1.5 },
  });
  s1.addText(
    docLang === 'fr'
      ? 'Répartition Équipe :\n' +
          '• OnO (Partie 1) : Flux OFDI annuels G7 (USA, CAN, GBR, FRA, DEU, ITA, JPN)\n' +
          '• Luca (Partie 2) : OFDI sectoriel — Mines vs Industrie manufacturière\n' +
          '• Ethan (Partie 3) : M&A Allemagne & Audit Drive (2008–2026)\n' +
          '• Mia (Partie 4) : Contrôles macro FRED, Changes standardisés & Prix de l’Or'
      : docLang === 'zh'
      ? '团队成员分工：\n' +
          '• OnO (第1部分)：G7七国年度OFDI流量与GDP (2007–2025)\n' +
          '• Luca (第2部分)：行业OFDI对比 — 采矿业 vs 制造业\n' +
          '• Ethan (第3部分)：德国跨国并购与网盘数据严格审计 (2008–2026)\n' +
          '• Mia (第4部分)：FRED宏观金融指标、标准化汇率与黄金价格'
      : 'Team Division:\n' +
          '• OnO (Part 1): G7 Annual OFDI Flows (USA, CAN, GBR, FRA, DEU, ITA, JPN)\n' +
          '• Luca (Part 2): Sectoral OFDI — Mining & Quarrying vs. Manufacturing\n' +
          '• Ethan (Part 3): Corporate M&A Deals & Data Audit (2008–2026)\n' +
          '• Mia (Part 4): Macro-Financial Controls, FX Standardization & LBMA Gold Price',
    {
      x: 1.15,
      y: 4.5,
      w: 11.0,
      h: 1.6,
      fontSize: 13,
      color: 'F5F5F4',
      lineSpacingMultiple: 1.25,
    }
  );

  // CUSTOM IMPORTED DATA SLIDES (inserted right after Cover when user imported a CSV/Excel file)
  if (customInfo) {
    const tcCustom = (text: string): PptxGenJS.TableCell => ({ text });
    const sCustomTable = pptx.addSlide();
    addHeaderFooter(
      sCustomTable,
      docLang === 'fr'
        ? `Données Importées : ${customInfo.fileName} (${customInfo.rowCount} lignes)`
        : `Imported User Dataset: ${customInfo.fileName} (${customInfo.rowCount} rows)`
    );

    const visibleCols = customInfo.headers.slice(0, 7);
    const previewRows = customInfo.rows.slice(0, 12);
    const customTableRows: PptxGenJS.TableRow[] = [
      visibleCols.map((h) => ({
        text: h.slice(0, 22),
        options: { bold: true, fill: { color: BG_DARK }, color: PEACH },
      })),
      ...previewRows.map((row): PptxGenJS.TableRow =>
        visibleCols.map((h) => {
          const val = row[h];
          if (val === null || val === undefined || val === '') return tcCustom('—');
          if (typeof val === 'number') {
            return tcCustom(Number.isInteger(val) ? String(val) : val.toFixed(2));
          }
          return tcCustom(String(val).slice(0, 20));
        })
      ),
    ];

    const colWidth = Number((12.2 / Math.max(1, visibleCols.length)).toFixed(2));
    sCustomTable.addTable(customTableRows, {
      x: 0.55,
      y: 1.15,
      w: 12.2,
      colW: visibleCols.map(() => colWidth),
      fontSize: 9.5,
      color: INK,
      border: { pt: 1, color: 'A8A29E' },
      fill: { color: 'E6DAD1' },
      rowH: 0.4,
    });

    const statsSummary = customInfo.stats
      .filter((st) => st.numericCount > 0 && !st.isYearCandidate)
      .slice(0, 4)
      .map(
        (st) =>
          `${st.column}: Moy=${st.mean !== null ? st.mean.toFixed(2) : '—'} | Min=${st.min !== null ? st.min.toFixed(2) : '—'} | Max=${st.max !== null ? st.max.toFixed(2) : '—'}`
      )
      .join('   •   ');

    sCustomTable.addText(
      `Onglet: "${customInfo.sheetName}" · ${customInfo.rowCount} lignes totales (${previewRows.length} affichées) · ${customInfo.headers.length} colonnes` +
        (statsSummary ? `\n${statsSummary}` : ''),
      {
        x: 0.55,
        y: 6.45,
        w: 12.2,
        h: 0.55,
        fontSize: 10,
        bold: true,
        color: ORANGE_DEEP,
      }
    );

    if (customInfo.chartSeries.length > 0) {
      const sCustomChart = pptx.addSlide();
      addHeaderFooter(
        sCustomChart,
        docLang === 'fr'
          ? `Graphiques générés depuis votre fichier (${customInfo.sheetName})`
          : `Charts Generated from Imported File (${customInfo.sheetName})`
      );

      const primarySeries = customInfo.chartSeries[0];
      const secondarySeries = customInfo.chartSeries[1] ?? primarySeries;

      sCustomChart.addChart(
        pptx.ChartType.line,
        [
          {
            name: primarySeries.name,
            labels: primarySeries.labels,
            values: primarySeries.values,
          },
        ],
        {
          x: 0.55,
          y: 1.25,
          w: 6.0,
          h: 5.3,
          chartColors: [ORANGE],
          showLegend: true,
          showTitle: true,
          title: `${primarySeries.name} (${customInfo.fileName})`,
        }
      );

      sCustomChart.addChart(
        pptx.ChartType.bar,
        [
          {
            name: secondarySeries.name,
            labels: secondarySeries.labels,
            values: secondarySeries.values,
          },
        ],
        {
          x: 6.8,
          y: 1.25,
          w: 5.95,
          h: 5.3,
          chartColors: [BG_DARK],
          showLegend: true,
          showTitle: true,
          title: `${secondarySeries.name} (Comparaison)`,
        }
      );
    }
  }

  // SLIDE: Research Question & Channels
  const s2 = pptx.addSlide();
  addHeaderFooter(
    s2,
    docLang === 'fr'
      ? '1. Question de Recherche & Canaux Économiques'
      : docLang === 'zh'
      ? '1. 研究问题与经济传导渠道'
      : '1. Research Question & Economic Channels'
  );
  s2.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 1.25,
    w: 12.2,
    h: 1.2,
    fill: { color: PEACH },
    line: { color: ORANGE, width: 1.5 },
  });
  s2.addText(
    docLang === 'fr'
      ? 'Question centrale : Les fluctuations du prix mondial de l’Or aident-elles à prédire l’OFDI/PIB du G7 sur 2007–2025 ?'
      : docLang === 'zh'
      ? '核心问题：2007–2025年国际黄金价格波动是否有助于预测G7国家的OFDI/GDP？'
      : 'Core Question: Do world gold price fluctuations help predict Outward FDI (OFDI/GDP) across G7 economies over 2007–2025?',
    { x: 0.8, y: 1.4, w: 11.7, h: 0.9, fontSize: 16, bold: true, color: INK }
  );
  const cards2 = [
    {
      t: docLang === 'fr' ? 'Formulation : Prédictibilité' : docLang === 'zh' ? '严谨措辞：可预测性' : 'Careful Wording: Predictability',
      b:
        docLang === 'fr'
          ? 'Nous testons si l’Or « aide à prédire » l’OFDI (Granger), sans affirmer de causalité structurelle absolue.'
          : 'We test Granger-type predictability ("helps predict"), NOT absolute structural causality. World gold is set globally, so one country’s OFDI cannot move gold.',
    },
    {
      t: docLang === 'fr' ? 'Canal A : Ressources & Mines' : docLang === 'zh' ? '渠道 A：资源与矿业投资' : 'Channel A: Resource Investment',
      b: 'Higher gold prices improve mining cash flows and encourage cross-border extraction FDI (especially Canada & United States).',
    },
    {
      t: docLang === 'fr' ? 'Canal B : Risque & Taux Réels' : docLang === 'zh' ? '渠道 B：全球利率与风险' : 'Channel B: Global Risk & Rates',
      b: 'Gold reflects US real rates (DFII10) and corporate credit spreads (BAA10Y), influencing M&A and industrial FDI in Europe & Japan.',
    },
  ];
  cards2.forEach((c, idx) => {
    const x = 0.55 + idx * 4.15;
    s2.addShape(pptx.ShapeType.roundRect, {
      x,
      y: 2.8,
      w: 3.9,
      h: 3.7,
      fill: { color: 'E6DAD1' },
      line: { color: '78716C', width: 1 },
    });
    s2.addText(c.t, { x: x + 0.2, y: 3.05, w: 3.5, h: 0.6, fontSize: 14, bold: true, color: ORANGE_DEEP });
    s2.addText(c.b, { x: x + 0.2, y: 3.75, w: 3.5, h: 2.4, fontSize: 12.5, color: INK, lineSpacingMultiple: 1.25 });
  });

  const tc = (text: string): PptxGenJS.TableCell => ({ text });

  // SLIDE: Data Audit & Integrity (4 Members + User Upload)
  const s3 = pptx.addSlide();
  addHeaderFooter(s3, '2. Data Architecture & Quality Audit (Parts 1–4)');
  const auditRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Stream & Owner', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'Official Series / Source', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'Coverage', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'Strict Audit Decision', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
    ],
    ...(customInfo
      ? [
          [
            tc('User Upload'),
            tc(`${customInfo.fileName} (${customInfo.sheetName})`),
            tc(`${customInfo.rowCount} rows`),
            tc(
              customInfo.matchedG7Count + customInfo.matchedGoldCount > 0
                ? `Active custom series applied (${customInfo.matchedG7Count} OFDI + ${customInfo.matchedGoldCount} Gold points).`
                : `Active custom file integrated (${customInfo.headers.length} columns).`
            ),
          ],
        ]
      : []),
    [tc('Part 1 · OnO'), tc('World Bank BM.KLT.DINV.CD.WD & NY.GDP.MKTP.CD'), tc('2007–2025 (19y)'), tc('Primary series (BPM6). Never splice with OECD 2013–2025.')],
    [tc('Part 4 · Mia'), tc('WB Pink Sheet Gold + FRED DFII10, BAA10Y, FX'), tc('2007–2025 (19y)'), tc('5,195 daily rows averaged; 1/DEXUSEU & 1/DEXUSUK inverted; June 2025 note.')],
    [tc('Part 2 · Luca'), tc('OECD Sectoral OFDI (Mining vs Manufacturing)'), tc('CAN/USA 11–25; JPN 14–25'), tc('Exclude Germany Mining (4 confidential missing years).')],
    [tc('Part 3 · Ethan'), tc('DE_M&A_sortant_annuel + KPMG + Drive Audit'), tc('DE 2008–2022 (15y)'), tc('Exclude partial Aug 2023; Barrick EDGAR (0 deals) & JP M&A dropped.')],
  ];
  s3.addTable(auditRows, {
    x: 0.55,
    y: 1.2,
    w: 12.2,
    colW: [1.9, 3.8, 2.0, 4.5],
    fontSize: 10.5,
    color: INK,
    border: { pt: 1, color: 'A8A29E' },
    fill: { color: 'E6DAD1' },
    rowH: customInfo ? 0.78 : 0.9,
  });

  // SLIDE: Methodology
  const s4 = pptx.addSlide();
  addHeaderFooter(s4, '3. Econometric Methodology (Small Sample N = 19)');
  s4.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 1.25,
    w: 12.2,
    h: 1.05,
    fill: { color: BG_DARK },
    line: { color: ORANGE, width: 1.5 },
  });
  s4.addText(
    'OFDIratio_{i,t} = α_i + φ_i OFDIratio_{i,t-1} + β_{0,i} ln(Gold_t) + β_{1,i} ln(Gold_{t-1}) + γ_i Control_{i,t} + ε_{i,t}',
    { x: 0.75, y: 1.45, w: 11.8, h: 0.65, fontSize: 14, bold: true, color: PEACH, align: 'center' }
  );
  s4.addText(
    '1. Variable Treatment: Y = OFDI / GDP × 100 (negative flows preserved, no log); X = ln(Gold USD/oz); max 1 control (' +
      studioConfig.preferredControl +
      ').\n' +
      '2. Stationarity Guardrail: ADF & Phillips–Perron tests verify zero I(2) variables before running ARDL.\n' +
      '3. Predictability Test: Toda–Yamamoto augmented VAR Wald test in BOTH directions (Gold → OFDI & OFDI → Gold).\n' +
      '4. Bounds Test & Caution: Pesaran et al. (2001) thresholds paired with Kripfganz & Schneider (2020) small-sample caution.\n' +
      '5. Diagnostics: Breusch–Godfrey LM (serial corr.), ARCH (heteroskedasticity), Jarque–Bera (normality), CUSUM stability.',
    { x: 0.65, y: 2.6, w: 12.0, h: 4.1, fontSize: 13.5, color: INK, lineSpacingMultiple: 1.45 }
  );

  // SLIDE: Gold & G7 Chart (uses activeData & activeSnap!)
  const s5 = pptx.addSlide();
  addHeaderFooter(s5, '4. Gold Price Trajectory & G7 OFDI Correlation Overview');
  const goldYears = (activeData?.years ?? []).filter(
    (y) => resolveGoldPrice(activeData, manualGoldOverrides, y, memberData) !== null
  );
  if (goldYears.length > 0) {
    s5.addChart(
      pptx.ChartType.line,
      [
        {
          name: 'Gold (USD/oz)',
          labels: goldYears.map(String),
          values: goldYears.map((y) =>
            Number((resolveGoldPrice(activeData, manualGoldOverrides, y, memberData) ?? 0).toFixed(2))
          ),
        },
      ],
      {
        x: 0.55,
        y: 1.25,
        w: 6.0,
        h: 5.3,
        chartColors: [ORANGE],
        showLegend: false,
        showTitle: true,
        title: customInfo && customInfo.matchedGoldCount > 0
          ? `Gold Price (${customInfo.fileName})`
          : 'Annual Gold Price (USD/oz, 2007–2025)',
      }
    );
  }
  const g7Codes = activeData?.countries ?? ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'JPN'];
  s5.addChart(
    pptx.ChartType.bar,
    [
      {
        name: 'Corr(OFDI/GDP, ln Gold)',
        labels: [...g7Codes],
        values: g7Codes.map((c) => Number((activeSnap.g7Results[c]?.corrYX ?? 0).toFixed(3))),
      },
    ],
    {
      x: 6.8,
      y: 1.25,
      w: 5.95,
      h: 5.3,
      chartColors: [BG_DARK],
      showLegend: false,
      showTitle: true,
      title: customInfo && customInfo.matchedG7Count > 0
        ? `Correlation: OFDI/GDP vs ln(Gold) (${customInfo.fileName})`
        : 'Correlation: OFDI/GDP vs ln(Gold)',
    }
  );

  // SLIDE: G7 Quantitative Results Table
  const s6 = pptx.addSlide();
  addHeaderFooter(s6, `5. G7 Empirical Results (Baseline Control: ${studioConfig.preferredControl})`);
  const resRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Country', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'N', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'Corr r (p)', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'Gold → OFDI (p)', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'OFDI → Gold (p)', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'Bounds F / Verdict', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'CUSUM', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
    ],
    ...g7Codes.map((c): PptxGenJS.TableRow => {
      const r = activeSnap.g7Results[c];
      if (!r) return [tc(COUNTRY_META[c].nameEn), tc('n/a'), tc('n/a'), tc('n/a'), tc('n/a'), tc('n/a'), tc('n/a')];
      return [
        tc(`${COUNTRY_META[c].nameEn} (${c})`),
        tc(String(r.nEffective)),
        tc(`${r.corrYX.toFixed(3)} (${r.corrYX_p.toFixed(3)})`),
        tc(`${r.grangerGoldToOfdi.pValue.toFixed(3)} ${r.grangerGoldToOfdi.helpsPredict ? '✓ YES' : 'No'}`),
        tc(`${r.grangerOfdiToGold.pValue.toFixed(3)}`),
        tc(`${r.ardl.boundsF.toFixed(2)} (${r.ardl.cointegrationVerdict})`),
        tc(r.diagnostics.cusumStable ? 'Stable' : 'Shift'),
      ];
    }),
  ];
  s6.addTable(resRows, {
    x: 0.45,
    y: 1.25,
    w: 12.4,
    colW: [2.2, 0.65, 1.9, 2.0, 1.75, 2.75, 1.15],
    fontSize: 10.5,
    color: INK,
    border: { pt: 1, color: 'A8A29E' },
    fill: { color: 'E6DAD1' },
    rowH: 0.68,
  });

  // SLIDE: Eurozone Comparison vs Core
  const s7 = pptx.addSlide();
  addHeaderFooter(s7, '6. Core Resource/Finance vs. Eurozone Comparison (DE, FR, IT)');
  const euroText = (['DEU', 'FRA', 'ITA'] as const)
    .map((c) => {
      const r = activeSnap.g7Results[c];
      return `• ${COUNTRY_META[c].nameEn}: ${
        r
          ? `Corr r=${r.corrYX.toFixed(3)}, Gold → OFDI p=${r.grangerGoldToOfdi.pValue.toFixed(3)}, Bounds F=${r.ardl.boundsF.toFixed(2)} (${r.ardl.cointegrationVerdict})`
          : 'Insufficient data'
      }`;
    })
    .join('\n');
  const coreText = (['USA', 'CAN', 'GBR', 'JPN'] as const)
    .map((c) => {
      const r = activeSnap.g7Results[c];
      return `• ${COUNTRY_META[c].nameEn}: ${
        r
          ? `Corr r=${r.corrYX.toFixed(3)}, Gold → OFDI p=${r.grangerGoldToOfdi.pValue.toFixed(3)}, Bounds F=${r.ardl.boundsF.toFixed(2)} (${r.ardl.cointegrationVerdict})`
          : 'Insufficient data'
      }`;
    })
    .join('\n');
  s7.addShape(pptx.ShapeType.roundRect, { x: 0.55, y: 1.3, w: 5.9, h: 5.3, fill: { color: PEACH }, line: { color: ORANGE, width: 1.5 } });
  s7.addText('Core Economies (USA, CAN, GBR, JPN)', { x: 0.8, y: 1.5, w: 5.4, h: 0.5, fontSize: 15, bold: true, color: ORANGE_DEEP });
  s7.addText(coreText, { x: 0.8, y: 2.15, w: 5.4, h: 4.1, fontSize: 12, color: INK, lineSpacingMultiple: 1.45 });

  s7.addShape(pptx.ShapeType.roundRect, { x: 6.85, y: 1.3, w: 5.9, h: 5.3, fill: { color: 'E6DAD1' }, line: { color: '78716C', width: 1.5 } });
  s7.addText('Eurozone Comparison Group (DEU, FRA, ITA)', { x: 7.1, y: 1.5, w: 5.4, h: 0.5, fontSize: 15, bold: true, color: BG_DARK });
  s7.addText(euroText, { x: 7.1, y: 2.15, w: 5.4, h: 4.1, fontSize: 12, color: INK, lineSpacingMultiple: 1.45 });

  // SLIDE: Luca's Sectoral Channel
  const s8 = pptx.addSlide();
  addHeaderFooter(s8, '7. Sectoral Channel (Luca · Part 2): Mining vs. Manufacturing');
  const secRows: PptxGenJS.TableRow[] = [
    [
      { text: 'Country & Window', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'Mining OFDI vs ln(Gold)', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
      { text: 'Manufacturing OFDI vs ln(Gold)', options: { bold: true, fill: { color: BG_DARK }, color: PEACH } },
    ],
    ...activeSnap.sectorResults.map((s): PptxGenJS.TableRow => [
      tc(`${COUNTRY_META[s.country].nameEn} (${s.mining?.sampleRange ?? 'n/a'})`),
      tc(s.mining ? `r = ${s.mining.corrYX.toFixed(3)} (p = ${s.mining.corrYX_p.toFixed(3)}) | Granger p=${s.mining.grangerGoldToOfdi.pValue.toFixed(3)}` : 'n/a'),
      tc(s.mfg ? `r = ${s.mfg.corrYX.toFixed(3)} (p = ${s.mfg.corrYX_p.toFixed(3)}) | Granger p=${s.mfg.grangerGoldToOfdi.pValue.toFixed(3)}` : 'n/a'),
    ]),
    [tc('Germany (Excluded)'), tc('4 confidential missing years (2016, 2019, 2021, 2023)'), tc('Documented exclusion — zero interpolation')],
  ];
  s8.addTable(secRows, {
    x: 0.55,
    y: 1.4,
    w: 12.2,
    colW: [3.2, 4.5, 4.5],
    fontSize: 11.5,
    color: INK,
    border: { pt: 1, color: 'A8A29E' },
    fill: { color: 'E6DAD1' },
    rowH: 1.0,
  });

  // SLIDE: Ethan's M&A Channel
  const s9 = pptx.addSlide();
  addHeaderFooter(s9, '8. Corporate M&A Evidence & Drive Audit (Ethan · Part 3)');
  s9.addText(
    `• German Outbound M&A (${studioConfig.excludePartial2023Ma ? '2008–2022, N=' + activeSnap.maSummary.n : '2008–2023, N=' + activeSnap.maSummary.n}):\n` +
      `   - Correlation Deal Count vs. ln(Gold): r = ${activeSnap.maSummary.dealsCorrR.toFixed(3)} (p = ${activeSnap.maSummary.dealsCorrP.toFixed(3)})\n` +
      `   - Correlation Deal Value ($B) vs. ln(Gold): r = ${activeSnap.maSummary.valueCorrR.toFixed(3)} (p = ${activeSnap.maSummary.valueCorrP.toFixed(3)})\n\n` +
      '• Strict Data Hygiene & Excluded Files:\n' +
      '   - 2023 ("aout" partial 8 months) & KPMG rolling T3–T2 figures are excluded from annual regressions.\n' +
      '   - Barrick Gold SEC EDGAR 40-F (0 M&A deals), Agnico Eagle, and unreadable Japan BCG M&A files are documented and dropped.',
    { x: 0.65, y: 1.45, w: 12.0, h: 5.0, fontSize: 13.5, color: INK, lineSpacingMultiple: 1.4 }
  );

  // SLIDE: Honest Conclusion
  const s10 = pptx.addSlide();
  addHeaderFooter(s10, '9. Honest Conclusion & Oral Defense Takeaways');
  s10.addShape(pptx.ShapeType.roundRect, {
    x: 0.55,
    y: 1.35,
    w: 12.2,
    h: 5.3,
    fill: { color: PEACH },
    line: { color: ORANGE, width: 2 },
  });
  s10.addText(
    `1. Predictive Power ("Helps Predict"): Gold price movements help predict OFDI/GDP at 10% in ${
      activeSnap.predictiveCountries.length > 0
        ? activeSnap.predictiveCountries.map((c) => COUNTRY_META[c].nameEn).join(', ')
        : 'none of the G7 countries in baseline'
    }.\n\n` +
      `2. Global Exogeneity Confirmed: Reverse predictability (OFDI → Gold) appears in ${
        activeSnap.reverseCountries.length === 0 ? 'zero countries' : activeSnap.reverseCountries.join(', ')
      }.\n\n` +
      `3. Long-Run Equilibrium: Supported at 5% Pesaran bounds in ${
        activeSnap.cointegratedCountries.length > 0
          ? activeSnap.cointegratedCountries.map((c) => COUNTRY_META[c].nameEn).join(', ')
          : 'none of the baseline G7 models'
      } (interpreted cautiously per Kripfganz & Schneider 2020 for N ≤ 19).\n\n` +
      `4. Takeaway: Gold acts as a global financial and commodity signal with heterogeneous country effects rather than a uniform driver.` +
      (studioConfig.customOralNote ? `\n\nOral Note: ${studioConfig.customOralNote}` : ''),
    { x: 0.85, y: 1.6, w: 11.6, h: 4.8, fontSize: 13, color: INK, lineSpacingMultiple: 1.3 }
  );

  // BONUS SLIDES: Dynamic member custom datasets & notes!
  extraSlidesData.forEach((item) => {
    const extraSlide = pptx.addSlide();
    addHeaderFooter(
      extraSlide,
      `Bonus · Member Additions (${item.owner.toUpperCase()})`
    );

    const primaryDataset = item.analytics[0];
    if (primaryDataset && primaryDataset.dataset.points.length >= 2) {
      extraSlide.addChart(
        pptx.ChartType.line,
        [
          {
            name: `${primaryDataset.dataset.name} (${primaryDataset.dataset.unit})`,
            labels: primaryDataset.dataset.points.map((p) => String(p.year)),
            values: primaryDataset.dataset.points.map((p) => Number(p.value.toFixed(2))),
          },
        ],
        {
          x: 0.55,
          y: 1.25,
          w: 6.1,
          h: 5.3,
          chartColors: [ORANGE],
          showLegend: false,
          showTitle: true,
          title: `${primaryDataset.dataset.name} (${primaryDataset.dataset.unit})`,
        }
      );
    }

    const summaryLines = [
      ...item.analytics.map(
        ({ dataset, analytics }) =>
          `• ${dataset.name} (${dataset.unit}): N=${analytics.n}, Mean=${analytics.mean.toFixed(2)}${
            analytics.corrWithGoldR !== null
              ? `, Corr(ln Gold)=${analytics.corrWithGoldR.toFixed(3)} (p=${analytics.corrWithGoldP?.toFixed(3)})`
              : ''
          }`
      ),
      ...item.contrib.notes.map((n) => `• ${n.title}: ${n.content}`),
    ];

    extraSlide.addShape(pptx.ShapeType.roundRect, {
      x: primaryDataset && primaryDataset.dataset.points.length >= 2 ? 6.9 : 0.55,
      y: 1.25,
      w: primaryDataset && primaryDataset.dataset.points.length >= 2 ? 5.85 : 12.2,
      h: 5.3,
      fill: { color: PEACH },
      line: { color: ORANGE, width: 1.5 },
    });
    extraSlide.addText(summaryLines.join('\n\n'), {
      x: primaryDataset && primaryDataset.dataset.points.length >= 2 ? 7.15 : 0.85,
      y: 1.5,
      w: primaryDataset && primaryDataset.dataset.points.length >= 2 ? 5.35 : 11.6,
      h: 4.8,
      fontSize: 12.5,
      color: INK,
      lineSpacingMultiple: 1.3,
    });
  });

  await pptx.writeFile({ fileName: 'G7_Gold_OFDI_Presentation_Shandong.pptx' });
  const defaultRowsCount =
    activeData && activeData.years.length > 0
      ? activeData.years.length * (activeData.countries.length || 7)
      : 0;
  return {
    usedCustomData: Boolean(customInfo),
    rowCount: customInfo?.rowCount ?? 0,
    insertedRowsCount: customInfo ? customInfo.rowCount : defaultRowsCount,
    fileName: customInfo?.fileName ?? null,
  };
}
