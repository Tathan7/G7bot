import type {
  ProjectDecisions,
  ProjectTask,
  ResearchAlarm,
  TeamMemberOwner,
  WorkspaceApiResponse,
  WorkspaceTab,
} from '../types/research';

export const TEAM_ROSTER: Record<
  TeamMemberOwner,
  {
    name: string;
    partLabel: string;
    scopeFr: string;
    targetTab: WorkspaceTab;
    actionLabel: string;
  }
> = {
  ono: {
    name: 'OnO',
    partLabel: 'Partie 1 · Flux OFDI G7',
    scopeFr: 'Flux annuels OFDI & PIB des 7 pays G7 (2007–2025) : USA, CAN, GBR, FRA, DEU, ITA, JPN.',
    targetTab: 'datalab',
    actionLabel: 'Voir Tableaux G7',
  },
  luca: {
    name: 'Luca',
    partLabel: 'Partie 2 · OFDI par Secteur',
    scopeFr: 'Mining & Quarrying vs Manufacturing pour Canada, USA, Japon & Allemagne (trous confidentiels).',
    targetTab: 'extensions',
    actionLabel: 'Voir Mines vs Usines',
  },
  ethan: {
    name: 'Ethan',
    partLabel: 'Partie 3 · M&A & Entreprises',
    scopeFr: 'Deals miniers canadiens (Barrick, Agnico Eagle) + M&A sortants Allemagne & Japon (2008–2026).',
    targetTab: 'extensions',
    actionLabel: 'Voir Audit M&A',
  },
  via: {
    name: 'Mia',
    partLabel: 'Partie 4 · Séries Macro-Financières',
    scopeFr: 'DFII10, BAA10Y, T10Y2Y, DTWEXBGS, USD/CAD, EUR/USD, USD/JPY + DEXUSUK & Prix de l’Or.',
    targetTab: 'datalab',
    actionLabel: 'Voir Macro & Changes',
  },
  groupe: {
    name: 'Tout le groupe',
    partLabel: 'Synthèse · ARDL & Oral Shandong',
    scopeFr: 'Tests ARDL/Granger sur les 7 pays, PowerPoint, mémoire complet et oral.',
    targetTab: 'econometrics',
    actionLabel: 'Voir Courbes G7',
  },
};

export const DEFAULT_STUDIO_CONFIG = {
  paperTitle: 'The Effects of Gold Price Fluctuations on Outward Foreign Direct Investment (OFDI) in G7 Countries',
  subtitle: 'Annual Empirical Evidence (2007–2025) · Country-Specific ARDL & Toda–Yamamoto Analysis',
  universityName: 'Shandong University · Finance Research Group (OnO, Luca, Ethan & Mia)',
  customOralNote: '',
  customPaperNote: '',
  preferredControl: 'DFII10' as const,
  excludePartial2023Ma: true,
  exportLanguage: 'en' as const,
};

export const EMPTY_MEMBER_DATA = {
  ono: { datasets: [], notes: [] },
  luca: { datasets: [], notes: [] },
  ethan: { datasets: [], notes: [] },
  via: { datasets: [], notes: [] },
  groupe: { datasets: [], notes: [] },
};

export const COUNTRY_META: Record<
  'USA' | 'CAN' | 'GBR' | 'FRA' | 'DEU' | 'ITA' | 'JPN',
  { nameFr: string; nameEn: string; group: 'Core / Ressources & Finance' | 'Comparaison Zone Euro'; fxCode: string; fxQuote: string }
> = {
  USA: { nameFr: 'États-Unis', nameEn: 'United States', group: 'Core / Ressources & Finance', fxCode: 'DTWEXBGS', fxQuote: 'Broad USD Index' },
  CAN: { nameFr: 'Canada', nameEn: 'Canada', group: 'Core / Ressources & Finance', fxCode: 'DEXCAUS', fxQuote: 'CAD par 1 USD' },
  GBR: { nameFr: 'Royaume-Uni', nameEn: 'United Kingdom', group: 'Core / Ressources & Finance', fxCode: 'DEXUSUK', fxQuote: 'USD par 1 GBP (à inverser pour standardiser)' },
  JPN: { nameFr: 'Japon', nameEn: 'Japan', group: 'Core / Ressources & Finance', fxCode: 'DEXJPUS', fxQuote: 'JPY par 1 USD' },
  DEU: { nameFr: 'Allemagne', nameEn: 'Germany', group: 'Comparaison Zone Euro', fxCode: 'DEXUSEU', fxQuote: 'USD par 1 EUR (à inverser pour standardiser)' },
  FRA: { nameFr: 'France', nameEn: 'France', group: 'Comparaison Zone Euro', fxCode: 'DEXUSEU', fxQuote: 'USD par 1 EUR (à inverser pour standardiser)' },
  ITA: { nameFr: 'Italie', nameEn: 'Italy', group: 'Comparaison Zone Euro', fxCode: 'DEXUSEU', fxQuote: 'USD par 1 EUR (à inverser pour standardiser)' },
};

export const INITIAL_TASKS: ProjectTask[] = [
  {
    id: 't1-ono-ofdi-source',
    phase: 'cadrage',
    title: '[OnO · Partie 1] Valider la série OFDI G7 principale (Banque mondiale 2007–2025 vs OCDE 2013–2025)',
    description:
      'L’export OCDE commence en 2013 (13 ans). La Banque mondiale (BM.KLT.DINV.CD.WD) couvre 2007–2025 sans trou (19 ans) en base Actifs/Passifs. Interdit de coller les deux.',
    owner: 'ono',
    status: 'in_progress',
    targetTab: 'datalab',
    actionLabel: 'Comparer WB vs OCDE',
  },
  {
    id: 't2-ono-wb-export',
    phase: 'collecte',
    title: '[OnO · Partie 1] Vérifier les ratios OFDI / PIB % des 7 pays G7 (2007–2025)',
    description:
      'Contrôler que les flux sortants et le PIB nominal (NY.GDP.MKTP.CD) sont tous deux en millions USD et que les valeurs négatives sont conservées sans log.',
    owner: 'ono',
    status: 'todo',
    targetTab: 'datalab',
    actionLabel: 'Voir Tableaux G7',
  },
  {
    id: 't3-via-macro-fx',
    phase: 'collecte',
    title: '[Mia · Partie 4] Contrôler les moyennes annuelles DFII10, BAA10Y, T10Y2Y & taux de change FX',
    description:
      'Vérifier les 5 195 lignes FRED converties en moyennes annuelles, le taux DEXUSUK récupéré en ligne pour le Royaume-Uni, et l’inversion 1/DEXUSEU et 1/DEXUSUK.',
    owner: 'via',
    status: 'in_progress',
    targetTab: 'datalab',
    actionLabel: 'Contrôler Macro & FX',
  },
  {
    id: 't4-via-gold-verify',
    phase: 'collecte',
    title: '[Mia · Partie 4] Vérifier le prix annuel de l’Or 2007–2025 et la note juin 2025',
    description:
      'Série chargée depuis le Pink Sheet Banque mondiale (CMO-Historical-Data-Annual.xlsx). Attention au passage du fixing Londres PM au spot moyen en juin 2025.',
    owner: 'via',
    status: 'todo',
    targetTab: 'datalab',
    actionLabel: 'Inspecter la série Or',
  },
  {
    id: 't5-luca-sector-mining',
    phase: 'extensions',
    title: '[Luca · Partie 2] Comparer Mines vs Usines (Canada, USA, Japon) & documenter l’Allemagne',
    description:
      'Exploiter Canada & USA (2011–2025) et Japon (2014–2025) dans le Dossier 6. Exclure Allemagne Mines des régressions (4 années confidentielles dans l’OCDE).',
    owner: 'luca',
    status: 'todo',
    targetTab: 'extensions',
    actionLabel: 'Voir Mines vs Usines',
  },
  {
    id: 't6-ethan-ma-audit',
    phase: 'extensions',
    title: '[Ethan · Partie 3] Auditer les M&A (garder Allemagne 2008–2022, écarter les fichiers Drive vides)',
    description:
      'Conserver DE_M&A_sortant_annuel sur 2008–2022 en excluant « 2023 (aout) » incomplet. Documenter l’abandon de Barrick EDGAR (0 deal), Agnico Eagle et M&A Japon illisible.',
    owner: 'ethan',
    status: 'in_progress',
    targetTab: 'extensions',
    actionLabel: 'Voir Audit M&A',
  },
  {
    id: 't7-ethan-kpmg-note',
    phase: 'extensions',
    title: '[Ethan · Partie 3] Rédiger la note qualitative M&A (fenêtre glissante KPMG & grands deals miniers)',
    description:
      'Expliquer en 3 phrases dans le Chapitre 5 pourquoi KPMG (T3–T2) sert uniquement d’éclairage qualitatif et pourquoi les M&A complètent l’ARDL sans le remplacer.',
    owner: 'ethan',
    status: 'todo',
    targetTab: 'alarms',
    actionLabel: 'Voir Alerte M&A',
  },
  {
    id: 't8-group-unit-granger',
    phase: 'econometrie',
    title: '[Groupe] Vérifier ADF/PP (zéro I(2)) & Causalité Toda–Yamamoto sur les 7 pays',
    description:
      'Tester Or -> IDE et IDE -> Or pour chacun des 7 pays G7 afin de prouver que l’Or est fixé mondialement (exogène).',
    owner: 'groupe',
    status: 'todo',
    targetTab: 'econometrics',
    actionLabel: 'Voir Courbes & Calculs',
  },
  {
    id: 't9-group-ardl-bounds',
    phase: 'econometrie',
    title: '[Groupe] Analyser ARDL(1,1), Bounds Test, groupe DE/FR/IT & diagnostics CUSUM',
    description:
      'Comparer les résultats entre pays miniers/financiers (CAN, USA, GBR, JPN) et Zone Euro (DEU, FRA, ITA), puis exporter le script Python Colab.',
    owner: 'groupe',
    status: 'todo',
    targetTab: 'econometrics',
    actionLabel: 'Ouvrir Labo ARDL',
  },
  {
    id: 't10-group-oral',
    phase: 'redaction',
    title: '[Groupe] Finaliser la conclusion anglaise (« helps predict ») & préparer l’oral Shandong',
    description:
      'Générer le PowerPoint (.pptx) et le Mémoire complet (.doc) dans le Dossier 7, puis répartir les 4 réponses aux questions pièges du jury entre OnO, Luca, Ethan et Mia.',
    owner: 'groupe',
    status: 'todo',
    targetTab: 'defense',
    actionLabel: 'Préparer l’Oral',
  },
];

export function buildDynamicAlarms(
  data: WorkspaceApiResponse | null,
  decisions: ProjectDecisions,
  manualGoldOverrides: Record<number, number | null>,
  resolvedAlarmIds: string[]
): ResearchAlarm[] {
  const alarms: ResearchAlarm[] = [];

  // 1. OECD 2007-2012 missing (OnO - Partie 1)
  alarms.push({
    id: 'alarm-oecd-short-sample',
    severity: decisions.primaryOfdiSource === 'oecd' ? 'critical' : 'warning',
    category: 'OnO · Partie 1 (OFDI G7)',
    title: 'Export OCDE DF_FDI_FLOW_AGGR incomplet sur 2007–2012 (seulement 13 obs)',
    detail:
      'Dans votre fichier CSV OCDE, les années 2007 à 2012 sont "Data not available" pour tout le G7 (et 2013 pour l’Italie = 12 obs). Un ARDL(1,1) + contrôle sur 12–13 points manque de degrés de liberté.',
    impact:
      decisions.primaryOfdiSource === 'oecd'
        ? 'Mode principal OCDE actif : les résultats ARDL auront une puissance statistique très faible.'
        : 'Mitigé : Banque mondiale (19 obs, 2007–2025) sélectionnée en série principale, OCDE conservée en robustesse.',
    recommendedAction:
      'OnO : garder World Bank BM.KLT.DINV.CD.WD (2007–2025) en série principale et l’OCDE 2013–2025 en comparaison uniquement.',
    targetTab: 'datalab',
    actionLabel: 'Comparer WB vs OCDE',
    isResolved: resolvedAlarmIds.includes('alarm-oecd-short-sample'),
  });

  // 2. Splicing ban (OnO - Partie 1)
  alarms.push({
    id: 'alarm-bpm6-vs-directional',
    severity: 'warning',
    category: 'OnO · Partie 1 (Méthodologie)',
    title: 'Définitions incompatibles : Actifs/Passifs (Banque mondiale) ≠ Principe directionnel (OCDE)',
    detail:
      'La Banque mondiale (BPM6) suit le principe Actifs/Passifs, tandis que l’OCDE suit le Principe Directionnel (ex. États-Unis 2024 = 218,9 Md$ WB vs 250,9 Md$ OCDE).',
    impact:
      'Il est strictement interdit de coller 2007–2012 (WB) avec 2013–2025 (OCDE) dans une même série.',
    recommendedAction:
      'Garder deux colonnes séparées dans le jeu de données et expliquer cette distinction en Chapitre 3 (Data & Variables).',
    targetTab: 'datalab',
    actionLabel: 'Voir tableau comparatif',
    isResolved: resolvedAlarmIds.includes('alarm-bpm6-vs-directional'),
  });

  // 3. Gold price source & June 2025 methodology break (Mia - Partie 4)
  const goldPrices = data?.external.gold?.prices ?? {};
  const missingGoldYears = (data?.years ?? []).filter((y) => {
    const ov = manualGoldOverrides[y];
    const val = ov !== undefined ? ov : goldPrices[y];
    return val === null || val === undefined;
  });

  if (data?.external.gold?.status === 'error' || missingGoldYears.length > 0) {
    alarms.push({
      id: 'alarm-gold-missing',
      severity: 'critical',
      category: 'Mia · Partie 4 (Prix de l’Or)',
      title: `Prix de l’or manquant pour ${missingGoldYears.length || 19} année(s)`,
      detail:
        'Votre dossier CSV initial ne contenait pas le prix de l’or et la récupération Pink Sheet est incomplète ou en erreur.',
      impact: 'Impossible d’estimer les modèles ARDL ou Granger sans la série complète X.',
      recommendedAction:
        'Mia : ouvrez le Dossier 4 (Onglet 4) et collez la série officielle LBMA Gold Price (2007–2025).',
      targetTab: 'datalab',
      actionLabel: 'Saisir / Importer Or',
      isResolved: resolvedAlarmIds.includes('alarm-gold-missing'),
    });
  } else {
    alarms.push({
      id: 'alarm-gold-june2025-shift',
      severity: 'warning',
      category: 'Mia · Partie 4 (Prix de l’Or)',
      title: 'Pink Sheet Banque mondiale : changement de définition de l’or en juin 2025',
      detail:
        'La note officielle du Pink Sheet indique : "Gold, spot average of daily rates, from June 2025; previously (UK), 99.5% fine, London afternoon fixing, average of daily rates."',
      impact:
        'La série 2007–2025 est complète (696,72 $/oz en 2007 → 3 441,51 $/oz en 2025), mais le second semestre 2025 passe du fixing Londres PM au spot moyen.',
      recommendedAction:
        'Mia : comparer avec les moyennes officielles LBMA PM 2025 si disponibles, ou documenter cette note méthodologique dans le Chapitre 3.',
      targetTab: 'datalab',
      actionLabel: 'Vérifier / Éditer Or',
      isResolved: resolvedAlarmIds.includes('alarm-gold-june2025-shift'),
    });
  }

  // 4. DEXUSUK & FX direction standardization (Mia - Partie 4)
  alarms.push({
    id: 'alarm-fx-direction',
    severity:
      data?.external.dexusuk?.status === 'error' && decisions.fxControlMode === 'bilateral_fx'
        ? 'critical'
        : 'warning',
    category: 'Mia · Partie 4 (Taux FX)',
    title: 'Sens de cotation différent entre USD/CAD, USD/JPY et EUR/USD, GBP/USD',
    detail:
      'DEXCAUS (CAD/USD) et DEXJPUS (JPY/USD) mesurent la devise étrangère par 1 USD, alors que DEXUSEU (USD/EUR) et DEXUSUK (USD/GBP) mesurent le USD par 1 unité étrangère. De plus, DEXUSUK manquait dans le CSV local (récupéré automatiquement via FRED).',
    impact:
      'Sans inversion de DEXUSEU et DEXUSUK (1 / taux), le signe du coefficient de change est inversé entre l’Europe/UK et le Canada/Japon.',
    recommendedAction:
      'Mia : vérifier dans le Dossier 4 que la colonne Change affiche bien EUR/USD (1/DEXUSEU) et GBP/USD (1/DEXUSUK).',
    targetTab: 'datalab',
    actionLabel: 'Contrôler les taux FX',
    isResolved: resolvedAlarmIds.includes('alarm-fx-direction'),
  });

  // 5. DE M&A partial 2023 & KPMG window mismatch (Ethan - Partie 3)
  alarms.push({
    id: 'alarm-de-ma-2023-partial',
    severity: 'warning',
    category: 'Ethan · Partie 3 (M&A Allemagne)',
    title: 'Série DE_M&A_sortant_annuel tronquée en août 2023 + fenêtre glissante KPMG',
    detail:
      'La ligne 2023 indique "2023 (aout)" (334 deals, 15,07 Md$). De plus, DE_sortant_KPMG couvre T3 2024–T2 2025 et T3 2025–T2 2026 (année glissante, pas année civile).',
    impact:
      'Inclure 2023 (8 mois) ou coller les chiffres KPMG fausserait artificiellement toute corrélation annuelle sur ta partie M&A.',
    recommendedAction:
      'Ethan : limiter les calculs M&A Allemagne à 2008–2022 (case cochée par défaut dans le Dossier 6) et garder 2023/KPMG uniquement en remarque écrite.',
    targetTab: 'extensions',
    actionLabel: 'Voir Audit M&A',
    isResolved: resolvedAlarmIds.includes('alarm-de-ma-2023-partial'),
  });

  // 6. Unusable CSV files + Germany Mining confidentiality (Ethan Partie 3 & Luca Partie 2)
  alarms.push({
    id: 'alarm-dead-csv-branches',
    severity: 'info',
    category: 'Ethan (P3) & Luca (P2)',
    title: 'Fichiers Drive à écarter : Barrick EDGAR (0 deal), Agnico/M&A Japon (vides) & Allemagne Mining (confidentiel)',
    detail:
      'Côté Ethan : Barrick_EDGAR_40F ne liste que des dépôts SEC (aucun montant de deal) et le rapport Japon BCG est illisible. Côté Luca : Allemagne Mining (OCDE) a 4 années confidentielles (2016, 2019, 2021, 2023).',
    impact: 'Perdre du temps sur ces fichiers ralentirait inutilement Ethan et Luca sans résultat économétrique.',
    recommendedAction:
      'Luca : comparer Canada & USA Mining vs Manufacturing (2011–2025) + Japon (2014–2025). Ethan : s’appuyer sur M&A Allemagne (2008–2022) comme preuve complémentaire.',
    targetTab: 'extensions',
    actionLabel: 'Voir Dossier 6',
    isResolved: resolvedAlarmIds.includes('alarm-dead-csv-branches'),
  });

  // 7. Small sample bounds critical values (Groupe)
  alarms.push({
    id: 'alarm-small-sample-cv',
    severity: 'info',
    category: 'Tout le groupe (Inférence N=19)',
    title: 'Seuils Bounds Test : N = 19 requiert une lecture prudente (Kripfganz & Schneider, 2020)',
    detail:
      'Les bornes asymptotiques classiques de Pesaran et al. (2001) sont optimistes sur 18–19 observations annuelles. Kripfganz & Schneider (2020) recommandent des valeurs critiques ajustées.',
    impact:
      'Une F-statistique juste au-dessus du seuil 5% de Pesaran peut devenir non significative à petit échantillon.',
    recommendedAction:
      'Mentionner cette prudence méthodologique dans les Chapitres 4 & 5 et devant le jury Shandong.',
    targetTab: 'econometrics',
    actionLabel: 'Voir Bounds Test',
    isResolved: resolvedAlarmIds.includes('alarm-small-sample-cv'),
  });

  return alarms;
}
