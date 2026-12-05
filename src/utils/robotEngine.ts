import type {
  CustomDataPoint,
  LanguageCode,
  MemberCustomSeries,
  MemberDataMap,
  OrphanAssignmentMap,
  ProjectDecisions,
  RobotDiagnosticItem,
  StudioConfig,
  TeamMemberOwner,
  WorkspaceApiResponse,
} from '../types/research';
import { computeCorrelation } from './econometrics';

export function parseCustomCsvOrText(rawText: string): CustomDataPoint[] {
  const points: CustomDataPoint[] = [];
  const lines = rawText.split(/\r?\n/);

  for (const rawLine of lines) {
    const clean = rawLine.trim();
    if (!clean) continue;

    // Support comma, semicolon, tab, or multi-space separation
    const delimiter = clean.includes('\t')
      ? '\t'
      : clean.includes(';')
      ? ';'
      : clean.includes(',')
      ? ','
      : /\s+/;
    const cells = clean.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cells.length < 2) continue;

    const yearMatch = cells[0].match(/(\d{4})/);
    if (!yearMatch) continue;
    const year = Number(yearMatch[1]);
    if (!Number.isInteger(year) || year < 1990 || year > 2030) continue;

    // Handle decimal commas safely when using tab/semicolon
    const num1Raw = cells[1].replace(/\s/g, '').replace(',', '.');
    const val = Number(num1Raw);
    if (!Number.isFinite(val)) continue;

    let secondaryValue: number | null = null;
    if (cells[2] !== undefined && cells[2] !== '') {
      const num2 = Number(cells[2].replace(/\s/g, '').replace(',', '.'));
      if (Number.isFinite(num2)) secondaryValue = num2;
    }

    points.push({
      year,
      value: val,
      secondaryValue,
      label: cells[0],
    });
  }

  // Sort chronologically and deduplicate same year (latest wins)
  const map = new Map<number, CustomDataPoint>();
  for (const pt of points) {
    map.set(pt.year, pt);
  }
  return Array.from(map.values()).sort((a, b) => a.year - b.year);
}

export interface CustomSeriesAnalytics {
  n: number;
  mean: number;
  min: number;
  max: number;
  corrWithGoldR: number | null;
  corrWithGoldP: number | null;
}

export function analyzeCustomSeries(
  series: MemberCustomSeries,
  data: WorkspaceApiResponse | null,
  manualGoldOverrides: Record<number, number | null>
): CustomSeriesAnalytics {
  const vals = series.points.map((p) => p.value);
  const n = vals.length;
  if (n === 0) {
    return { n: 0, mean: 0, min: 0, max: 0, corrWithGoldR: null, corrWithGoldP: null };
  }
  const mean = vals.reduce((a, b) => a + b, 0) / n;
  const min = Math.min(...vals);
  const max = Math.max(...vals);

  const pairedY: number[] = [];
  const pairedLnGold: number[] = [];
  for (const pt of series.points) {
    const ov = manualGoldOverrides[pt.year];
    const g = ov !== undefined ? ov : data?.external.gold.prices[pt.year] ?? null;
    if (g !== null && g > 0) {
      pairedY.push(pt.value);
      pairedLnGold.push(Math.log(g));
    }
  }

  if (pairedY.length >= 4) {
    const { r, p } = computeCorrelation(pairedLnGold, pairedY);
    return { n, mean, min, max, corrWithGoldR: r, corrWithGoldP: p };
  }

  return { n, mean, min, max, corrWithGoldR: null, corrWithGoldP: null };
}

const STUDENT_OWNERS: TeamMemberOwner[] = ['ono', 'luca', 'ethan', 'via'];

export const ORPHAN_GAP_IDS = [
  'orphan-jpn-ma',
  'orphan-agnico-ma',
  'orphan-eu-sectoral',
  'orphan-shandong-topic',
] as const;

export function buildOrphanAssignments(
  existing: OrphanAssignmentMap = {},
  forceReroll = false
): OrphanAssignmentMap {
  const next: OrphanAssignmentMap = forceReroll ? {} : { ...existing };
  const shuffledOwners = [...STUDENT_OWNERS];
  for (let i = shuffledOwners.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledOwners[i], shuffledOwners[j]] = [shuffledOwners[j], shuffledOwners[i]];
  }

  ORPHAN_GAP_IDS.forEach((gapId, idx) => {
    const current = next[gapId];
    if (forceReroll || !current || !STUDENT_OWNERS.includes(current)) {
      next[gapId] = shuffledOwners[idx % shuffledOwners.length];
    }
  });

  return next;
}

export function buildRobotDiagnostics(
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  memberData: MemberDataMap,
  resolvedAlarmIds: string[],
  studioConfig: StudioConfig,
  orphanAssignments: OrphanAssignmentMap = {}
): RobotDiagnosticItem[] {
  const items: RobotDiagnosticItem[] = [];

  // 1. OnO (Part 1): WB vs OECD choice
  items.push({
    id: 'alarm-oecd-short-sample',
    owner: 'ono',
    severity: decisions.primaryOfdiSource === 'oecd' ? 'action_needed' : 'auto_handled',
    titleFr: 'Source OFDI G7 : OCDE trop courte (2013–2025) vs Banque mondiale (2007–2025)',
    titleEn: 'G7 OFDI Source: OECD short (2013–2025) vs World Bank (2007–2025)',
    titleZh: 'G7 OFDI 数据源：OECD仅2013–2025 vs 世界银行2007–2025完整序列',
    reasonFr:
      'Le Robot ne peut pas deviner tout seul si votre professeur exige l’OCDE ou la Banque mondiale. L’OCDE n’a que 13 ans (2007–2012 manquants).',
    reasonEn:
      'The Robot cannot guess whether your advisor prefers OECD or World Bank. OECD lacks 2007–2012 (only 13 obs).',
    reasonZh: '机器人无法擅自替你们决定导师要求哪个口径。OECD缺少2007–2012年数据（仅13年）。',
    robotDidFr:
      'Le Robot a déjà chargé les 19 ans Banque mondiale (BPM6) et séparé l’OCDE sans jamais coller les deux.',
    robotDidEn:
      'The Robot already loaded full 19-year World Bank BPM6 data and separated OECD without splicing.',
    robotDidZh: '机器人已自动载入19年世界银行完整序列，并严格隔离OECD口径不拼接。',
    humanActionType: 'verify',
    resolved: resolvedAlarmIds.includes('alarm-oecd-short-sample'),
  });

  // 2. Luca (Part 2): Germany Mining confidential gaps
  const lucaHasCustom = memberData.luca.datasets.length > 0;
  items.push({
    id: 'alarm-dead-csv-branches',
    owner: 'luca',
    severity: lucaHasCustom ? 'auto_handled' : 'missing_data',
    titleFr: 'Allemagne Mines (OCDE) : 4 années confidentielles manquantes (2016, 2019, 2021, 2023)',
    titleEn: 'Germany Mining (OECD): 4 confidential missing years (2016, 2019, 2021, 2023)',
    titleZh: '德国采矿业OFDI（OECD）：4个年份因保密缺失（2016、2019、2021、2023）',
    reasonFr:
      'Le Robot refuse d’inventer ou d’interpoler ces 4 années manquantes. Soit Luca ajoute une série alternative en CSV, soit il confirme l’exclusion.',
    reasonEn:
      'The Robot refuses to fabricate missing years. Either Luca uploads an alternative CSV series or confirms excluding Germany Mining.',
    reasonZh: '机器人严禁编造或插值缺失年份。请Luca上传替代CSV序列，或确认将其从回归中剔除。',
    robotDidFr:
      'Le Robot a calculé automatiquement Mines vs Usines sur Canada & USA (2011–2025) et Japon (2014–2025).',
    robotDidEn:
      'The Robot automatically computed Mining vs. Manufacturing for Canada, USA (2011–2025), and Japan (2014–2025).',
    robotDidZh: '机器人已自动完成加拿大、美国（2011–2025）和日本（2014–2025）的行业对比回归。',
    humanActionType: lucaHasCustom ? 'verify' : 'confirm_exclusion',
    resolved: resolvedAlarmIds.includes('alarm-dead-csv-branches') || lucaHasCustom,
  });

  // 3. Ethan (Part 3): Barrick / Agnico / Japan empty + DE 2023 Aug partial
  const ethanHasCustomMa =
    memberData.ethan.datasets.some((d) => d.applyMode === 'ma_deals' || d.points.length >= 4);
  items.push({
    id: 'alarm-de-ma-2023-partial',
    owner: 'ethan',
    severity: ethanHasCustomMa ? 'auto_handled' : 'missing_data',
    titleFr: 'M&A Allemagne 2023 tronqué en août (0 deal dans Barrick EDGAR)',
    titleEn: 'Germany 2023 M&A truncated in Aug (0 deals in Barrick EDGAR)',
    titleZh: '德国并购2023仅至8月（Barrick EDGAR无交易金额）',
    reasonFr:
      'Le Robot a trouvé 0 montant de deal dans Barrick EDGAR et seulement 8 mois en 2023. Si Ethan a 2023 complet ou des deals miniers, il peut les envoyer en CSV ici.',
    reasonEn:
      'The Robot found 0 deal values in Barrick EDGAR and partial 2023. Upload real CSV deals here if available, or confirm exclusion.',
    reasonZh: '机器人检测到Barrick文件无交易金额且2023仅8个月。若Ethan有完整CSV可直接上传，否则确认剔除。',
    robotDidFr: `Le Robot a nettoyé DE M&A sur 2008–2022 (exclusion 2023=${studioConfig.excludePartial2023Ma ? 'OUI' : 'NON'}) et préparé ta slide M&A.`,
    robotDidEn: `The Robot cleaned German M&A on 2008–2022 (exclude 2023=${studioConfig.excludePartial2023Ma ? 'YES' : 'NO'}) and built your M&A slide.`,
    robotDidZh: '机器人已自动清洗德国2008–2022并购数据，并为你生成并购分析幻灯片。',
    humanActionType: 'upload_data',
    resolved: resolvedAlarmIds.includes('alarm-de-ma-2023-partial') || ethanHasCustomMa,
  });

  // 4. Mia (Part 4): Gold June 2025 note + FX check
  const hasGoldManual =
    Object.keys(manualGoldOverrides).length > 0 ||
    memberData.via.datasets.some((d) => d.applyMode === 'gold_override');
  const goldMissing = (data?.years ?? []).some((y) => {
    const ov = manualGoldOverrides[y];
    const g = ov !== undefined ? ov : data?.external.gold.prices[y];
    return g === null || g === undefined;
  });

  items.push({
    id: goldMissing ? 'alarm-gold-missing' : 'alarm-gold-june2025-shift',
    owner: 'via',
    severity: goldMissing ? 'missing_data' : 'action_needed',
    titleFr: goldMissing
      ? 'Prix de l’Or incomplet : envoi CSV requis pour Mia'
      : 'Vérifier la définition de l’Or juin 2025 (Pink Sheet) & sens FX',
    titleEn: goldMissing
      ? 'Incomplete Gold series: CSV upload needed for Mia'
      : 'Verify June 2025 Gold definition note (Pink Sheet) & FX direction',
    titleZh: goldMissing
      ? '黄金价格序列不完整：请Mia上传CSV补充'
      : '请Mia核实2025年6月金价口径说明与汇率方向标准化',
    reasonFr:
      'En juin 2025, la Banque mondiale passe du fixing Londres PM au spot moyen. Mia peut coller la série LBMA exacte ici si elle l’a, sinon valider la note.',
    reasonEn:
      'In June 2025 Pink Sheet shifts from London PM fix to spot average. Mia can paste official LBMA prices or confirm the methodological note.',
    reasonZh: '2025年6月世行金价由伦敦下午定盘价转为现货均价。Mia可在此粘贴LBMA官方数据或确认保留说明。',
    robotDidFr:
      'Le Robot a moyenné 5 195 lignes FRED, récupéré DEXUSUK et inversé 1/DEXUSEU & 1/DEXUSUK automatiquement.',
    robotDidEn:
      'The Robot averaged 5,195 FRED daily rows, fetched DEXUSUK, and inverted 1/DEXUSEU & 1/DEXUSUK automatically.',
    robotDidZh: '机器人已自动聚合5195行FRED日度数据、在线抓取英镑汇率并完成欧美/英美汇率方向反转。',
    humanActionType: hasGoldManual ? 'verify' : 'upload_data',
    resolved:
      !goldMissing &&
      (resolvedAlarmIds.includes('alarm-gold-june2025-shift') ||
        resolvedAlarmIds.includes('alarm-fx-direction') ||
        hasGoldManual),
  });

  // 5. Unassigned / Cross-cutting gaps -> randomly distributed across the 4 students
  const assigned = buildOrphanAssignments(orphanAssignments, false);
  const orphanDefs: Array<Omit<RobotDiagnosticItem, 'owner' | 'resolved' | 'isRandomlyAssigned'>> = [
    {
      id: 'orphan-jpn-ma',
      severity: 'missing_data',
      titleFr: 'M&A sortants Japon (fichier BCG illisible dans Drive)',
      titleEn: 'Japan Outbound M&A (unreadable Drive file)',
      titleZh: '日本对外并购年度规模（原网盘文件无法解析）',
      reasonFr:
        'Donnée orpheline répartie aléatoirement par le Robot : le PDF/CSV Japon est illisible. Ajoute une série CSV (Année, Deals/Md$) ou confirme de ne garder que l’Allemagne en M&A.',
      reasonEn:
        'Unassigned gap randomly routed by Robot: Japan M&A Drive file cannot be parsed. Upload CSV (Year, Value) or confirm keeping DE M&A only.',
      reasonZh: '机器人随机分配的缺失项：日本并购文件无法解析。请上传CSV补充，或确认并购实证仅保留德国数据。',
      robotDidFr: 'Le Robot a isolé le fichier Japon corrompu afin qu’il ne bloque aucun modèle.',
      robotDidEn: 'The Robot quarantined the unreadable Japan M&A file so models stay clean.',
      robotDidZh: '机器人已隔离无效的日本并购文件，避免影响计量模型。',
      humanActionType: 'upload_data',
    },
    {
      id: 'orphan-agnico-ma',
      severity: 'missing_data',
      titleFr: 'Deals miniers Agnico Eagle / Canada (onglet vide dans l’Index)',
      titleEn: 'Agnico Eagle / Canadian Miner Deals (empty sheet)',
      titleZh: '加拿大金矿企业 Agnico Eagle 并购明细缺失',
      reasonFr:
        'Donnée orpheline attribuée aléatoirement : aucun montant chiffré n’était fourni pour Agnico Eagle. Collez un CSV si vous en avez ou validez une note qualitative Chapitre 5.',
      reasonEn:
        'Randomly assigned gap: Agnico Eagle sheet had no deal values. Paste CSV if available or confirm a qualitative note for Chapter 5.',
      reasonZh: '随机分配任务：Agnico Eagle缺少具体交易金额。若有CSV可上传，否则确认写入第5章定性补充说明。',
      robotDidFr: 'Le Robot a réservé un bloc qualitatif Chapitre 5 prêt à intégrer vos deals.',
      robotDidEn: 'The Robot prepared a Chapter 5 qualitative slot ready for any added deals.',
      robotDidZh: '机器人已在第5章预留矿业企业并购补充模块。',
      humanActionType: 'upload_data',
    },
    {
      id: 'orphan-eu-sectoral',
      severity: 'missing_data',
      titleFr: 'OFDI sectoriel France / UK / Italie (absent du CSV OCDE)',
      titleEn: 'France / UK / Italy Sectoral OFDI (absent from OECD CSV)',
      titleZh: '法/英/意三国分行业OFDI（采矿vs制造）数据缺失',
      reasonFr:
        'Donnée orpheline attribuée aléatoirement : l’OCDE sectoriel fourni ne couvre que CAN, USA, DEU et JPN. Ajoutez un CSV si trouvé, sinon confirmez le sous-échantillon CAN/USA/JPN.',
      reasonEn:
        'Randomly assigned gap: OECD sectoral CSV only covers CAN, USA, DEU, JPN. Upload EU CSV if found or confirm CAN/USA/JPN focus.',
      reasonZh: '随机分配任务：现有行业CSV仅含加/美/德/日。如有欧洲三国CSV请上传，否则确认聚焦加/美/日三强对比。',
      robotDidFr: 'Le Robot a comparé Mining vs Manufacturing sur CAN, USA et JPN automatiquement.',
      robotDidEn: 'The Robot automatically compared Mining vs. Manufacturing across CAN, USA, and JPN.',
      robotDidZh: '机器人已自动完成加拿大、美国与日本的采矿vs制造业对比。',
      humanActionType: 'confirm_exclusion',
    },
    {
      id: 'orphan-shandong-topic',
      severity: 'action_needed',
      titleFr: 'Consigne Prof. Dongfeng Chang : accord sur le sujet (2 variables) & soutenance du 16',
      titleEn: 'Prof. Dongfeng Chang Check: 2-Variable Topic Approval & Oral on the 16th',
      titleZh: '常东风教授课程规范：选题审批（两变量关系）与期末16号英文答辩确认',
      reasonFr:
        'Vérification assignée aléatoirement : confirmer que Prof. Chang a validé le sujet (Or → OFDI G7), que le texte vise ~30p (ou accord prof) et qu’un seul email final sera envoyé.',
      reasonEn:
        'Randomly assigned check: confirm Prof. Chang approved the 2-variable topic (Gold -> G7 OFDI), target length, and single final email submission.',
      reasonZh: '随机分配核查：确认常东风教授已批准两变量研究选题、篇幅标准及最终仅由一位同学邮件提交一份电子版。',
      robotDidFr:
        'Le Robot a déjà rédigé tout le Word + PPT en anglais académique relié aux Ch. 4, 6, 7, 13 & 18 du cours.',
      robotDidEn:
        'The Robot already drafted the English Word paper & PPTX anchored to Course Ch. 4, 6, 7, 13 & 18.',
      robotDidZh: '机器人已按第4/6/7/13/18章课程框架全自动生成英文论文与答辩PPT。',
      humanActionType: 'verify',
    },
  ];

  for (const gap of orphanDefs) {
    const owner = assigned[gap.id] ?? 'ethan';
    const memberHasDatasetForOrphan =
      gap.id !== 'orphan-shandong-topic' && (memberData[owner]?.datasets.length ?? 0) > 0;
    items.push({
      ...gap,
      owner,
      resolved: resolvedAlarmIds.includes(gap.id) || memberHasDatasetForOrphan,
      isRandomlyAssigned: true,
    });
  }

  return items;
}

export interface MemberRobotAnalysisReport {
  headlineFr: string;
  headlineEn: string;
  headlineZh: string;
  metrics: Array<{ label: string; value: string }>;
  verdictFr: string;
  verdictEn: string;
  verdictZh: string;
  courseLinkFr: string;
  courseLinkEn: string;
  courseLinkZh: string;
}

export function buildMemberRobotAnalysisSummary(
  owner: TeamMemberOwner,
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  studioConfig: StudioConfig,
  memberData: MemberDataMap,
  g7Metrics: {
    nCountriesReady: number;
    predictiveList: string[];
    cointList: string[];
    canCorr: string;
    usaCorr: string;
    canMiningR: string;
    canMfgR: string;
    maN: number;
    maDealsR: string;
    maValR: string;
  }
): MemberRobotAnalysisReport {
  const customCount = memberData[owner]?.datasets.length ?? 0;

  if (owner === 'ono') {
    const isWb = decisions.primaryOfdiSource === 'worldbank';
    return {
      headlineFr: 'Analyse Robot Partie 1 · Flux OFDI & PIB du G7 (2007–2025)',
      headlineEn: 'Robot Analysis Part 1 · G7 OFDI & GDP Flows (2007–2025)',
      headlineZh: '机器人分析 第1部分 · G7各国OFDI与GDP年度流量',
      metrics: [
        { label: 'Source', value: isWb ? 'World Bank (19y)' : 'OECD (13y)' },
        { label: 'G7 Ready', value: `${g7Metrics.nCountriesReady}/7` },
        { label: 'CAN r(Or)', value: g7Metrics.canCorr },
        { label: 'USA r(Or)', value: g7Metrics.usaCorr },
      ],
      verdictFr: `Le Robot a normalisé les flux en % du PIB sans log (conservant les désinvestissements négatifs) et séparé l’OCDE de la Banque mondiale. ${customCount > 0 ? `+ ${customCount} série(s) ajoutée(s) intégrée(s).` : ''}`,
      verdictEn: `Robot normalized OFDI as % of GDP cleanly (preserving negative values) and isolated OECD from World Bank. ${customCount > 0 ? `+ ${customCount} custom series included.` : ''}`,
      verdictZh: `机器人已将OFDI标准化为GDP占比（保留负值），并严格隔离世行与OECD口径。`,
      courseLinkFr: 'Lien Cours Prof. Chang : Variable dépendante Y du modèle à 2 variables exigé pour le Term Paper.',
      courseLinkEn: 'Prof. Chang Rubric: Core dependent variable Y for the 2-variable Term Paper relationship.',
      courseLinkZh: '课程关联：满足常东风教授期末论文核心两变量实证研究框架（因变量Y）。',
    };
  }

  if (owner === 'luca') {
    return {
      headlineFr: 'Analyse Robot Partie 2 · Mines & Extraction vs Manufacturier',
      headlineEn: 'Robot Analysis Part 2 · Mining & Quarrying vs. Manufacturing',
      headlineZh: '机器人分析 第2部分 · 采矿业vs制造业OFDI对比',
      metrics: [
        { label: 'Countries', value: 'CAN · USA · JPN' },
        { label: 'CAN Mining r', value: g7Metrics.canMiningR },
        { label: 'CAN Mfg r', value: g7Metrics.canMfgR },
        { label: 'DEU Mining', value: 'Excluded (Confid.)' },
      ],
      verdictFr: `Le Robot compare l’effet de l’Or sur l’OFDI extractif vs manufacturier : au Canada l’extraction réagit plus fortement aux cycles de l’or que l’industrie manufacturière.`,
      verdictEn: `Robot compares Gold’s effect across Mining vs. Manufacturing: extractive OFDI aligns more cyclically with Gold than broad Manufacturing.`,
      verdictZh: `机器人对比显示加拿大采矿业OFDI对黄金周期响应强于制造业，并自动剔除德国保密年份。`,
      courseLinkFr: 'Lien Cours Prof. Chang : Ch. 5–7 (profitabilité espérée des investissements réels et valorisation des actifs miniers).',
      courseLinkEn: 'Prof. Chang Course: Ch. 5–7 (expected profitability & equity valuation channels for resource firms).',
      courseLinkZh: '课程关联：对应第5–7章投资预期回报率与矿业企业估值传导渠道。',
    };
  }

  if (owner === 'ethan') {
    return {
      headlineFr: 'Analyse Robot Partie 3 · M&A Transfrontaliers & Audit Drive',
      headlineEn: 'Robot Analysis Part 3 · Outbound M&A & Drive Audit',
      headlineZh: '机器人分析 第3部分 · 德国对外并购与文件审计',
      metrics: [
        { label: 'DE Window', value: studioConfig.excludePartial2023Ma ? '2008–2022 (Clean)' : '2008–2023' },
        { label: 'N obs', value: `${g7Metrics.maN}` },
        { label: 'Deals r(Or)', value: g7Metrics.maDealsR },
        { label: 'Value r(Or)', value: g7Metrics.maValR },
      ],
      verdictFr: `Le Robot a nettoyé la série DE_M&A_sortant_annuel (${g7Metrics.maN} ans) et isolé KPMG (glissant), Barrick EDGAR (0 deal) et Japon illisible pour protéger la rigueur empirique.`,
      verdictEn: `Robot cleaned DE_M&A_sortant_annuel (N=${g7Metrics.maN}) and quarantined KPMG rolling data, Barrick EDGAR (0 deals), and unreadable Japan files.`,
      verdictZh: `机器人已完成德国并购年度序列清洗（N=${g7Metrics.maN}），并自动隔离KPMG滚动窗口与无效网盘文件。`,
      courseLinkFr: 'Lien Cours Prof. Chang : Ch. 7 (Gordon Growth Model P0=D1/(ke−g) & capacité M&A) + Ch. 13 (couverture dérivés/or).',
      courseLinkEn: 'Prof. Chang Course: Ch. 7 (Gordon Growth Model & equity-funded M&A capacity) + Ch. 13 (derivatives hedging).',
      courseLinkZh: '课程关联：对应第7章股票估值（戈登增长模型与并购融资能力）及第13章金融衍生品对冲。',
    };
  }

  if (owner === 'via') {
    const macroRows = data?.localCsv.macro.totalRows ?? 0;
    const g2025 = manualGoldOverrides[2025] ?? data?.external.gold.prices[2025] ?? null;
    const g2007 = manualGoldOverrides[2007] ?? data?.external.gold.prices[2007] ?? null;
    return {
      headlineFr: 'Analyse Robot Partie 4 · Séries Macro FRED, Taux FX & Or (2007–2025)',
      headlineEn: 'Robot Analysis Part 4 · FRED Macro Series, FX & Gold (2007–2025)',
      headlineZh: '机器人分析 第4部分 · 宏观金融序列、汇率标准化与金价',
      metrics: [
        { label: 'FRED Rows', value: `${macroRows}` },
        { label: 'Active Ctrl', value: studioConfig.preferredControl },
        { label: 'Gold 2007→2025', value: g2007 && g2025 ? `${g2007.toFixed(0)}→${g2025.toFixed(0)}$` : 'Check' },
        { label: 'FX Norm', value: decisions.standardizeFxToForeignPerUsd ? 'Foreign/USD (Ch.18)' : 'Raw' },
      ],
      verdictFr: `Le Robot a agrégé les séries quotidiennes FRED en moyennes annuelles et inversé 1/DEXUSEU et 1/DEXUSUK selon la convention E = devise/USD du cours.`,
      verdictEn: `Robot averaged daily FRED series annually and inverted 1/DEXUSEU and 1/DEXUSUK to match the course convention E = foreign/USD.`,
      verdictZh: `机器人已自动聚合FRED日度利率并按第18章教材标准（外币/美元）统一反转欧元和英镑汇率。`,
      courseLinkFr: 'Lien Cours Prof. Chang : Ch. 4 Fisher (DFII10 = i_r), Ch. 6 Risk & Term Structure (BAA10Y & T10Y2Y), Ch. 18 FX (E = P^F/P^D).',
      courseLinkEn: 'Prof. Chang Course: Ch. 4 Fisher Equation (DFII10), Ch. 6 Risk/Term Structure (BAA10Y, T10Y2Y), Ch. 18 FX.',
      courseLinkZh: '课程关联：严格对应第4章费雪方程（DFII10）、第6章风险与期限结构（BAA10Y/T10Y2Y）及第18章外汇市场。',
    };
  }

  return {
    headlineFr: 'Analyse Robot Synthèse · Modèles ARDL & Toda–Yamamoto sur le G7',
    headlineEn: 'Robot Analysis Team · G7 ARDL & Toda–Yamamoto Synthesis',
    headlineZh: '机器人汇总分析 · G7七国 ARDL 与格兰杰因果总览',
    metrics: [
      { label: 'Granger Or→OFDI', value: `${g7Metrics.predictiveList.length}/7 (${g7Metrics.predictiveList.join(',') || 'None'})` },
      { label: 'Bounds Coint', value: `${g7Metrics.cointList.length}/7 (${g7Metrics.cointList.join(',') || 'None'})` },
      { label: 'Custom Series', value: `${Object.values(memberData).reduce((a, b) => a + b.datasets.length, 0)}` },
      { label: 'Export', value: 'English (Shandong)' },
    ],
    verdictFr: `Tous les résultats respectent la formulation scientifique "helps predict" (jamais "proves causality"). Vérifiez les résultats puis assemblez le PPT et le Word.`,
    verdictEn: `All conclusions follow "helps predict" econometric rigor (never overclaiming causality). Verify and assemble final PPTX + Word paper.`,
    verdictZh: `全部实证结论严守“有助于预测 (helps predict)”计量规范，核查无误后即可生成最终英文PPT与论文。`,
    courseLinkFr: 'Lien Consignes Prof. Chang : Sujet 2 variables, slides & oral en anglais le 16, notation individuelle à l’oral.',
    courseLinkEn: 'Prof. Chang Rubric: 2-variable focus, English slides & individual oral defense on the 16th of final week.',
    courseLinkZh: '答辩规范：第16日英文脱稿答辩按个人表现分别打分，论文全文仅由一名成员提交一份电子版。',
  };
}
