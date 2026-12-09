export type LanguageCode = 'fr' | 'en' | 'zh';
export type UiMode = 'base' | 'futuristic';

export type CountryCode = 'USA' | 'CAN' | 'GBR' | 'FRA' | 'DEU' | 'ITA' | 'JPN';

export type WorkspaceTab =
  | 'overview'
  | 'team'
  | 'alarms'
  | 'datalab'
  | 'econometrics'
  | 'extensions'
  | 'defense'
  | 'quality'
  | 'my_data';

export type TaskStatus = 'todo' | 'in_progress' | 'done' | 'blocked';
export type TaskPhase = 'cadrage' | 'collecte' | 'econometrie' | 'extensions' | 'redaction';

export type TeamMemberOwner = 'ono' | 'luca' | 'ethan' | 'via' | 'groupe';

export interface ProjectTask {
  id: string;
  phase: TaskPhase;
  title: string;
  description: string;
  owner: TeamMemberOwner;
  status: TaskStatus;
  targetTab?: WorkspaceTab;
  actionLabel?: string;
  isCustom?: boolean;
  isRobotGenerated?: boolean;
  robotFixKind?: 'upload_csv' | 'resolve_alarm' | 'decision_wb' | 'exclude_2023' | 'gold_check';
  notes?: string;
}

export interface CustomDataPoint {
  year: number;
  value: number;
  secondaryValue?: number | null;
  label?: string;
}

export interface MemberCustomSeries {
  id: string;
  name: string;
  unit: string;
  applyMode: 'supplemental_chart' | 'gold_override' | 'ma_deals';
  points: CustomDataPoint[];
  createdAt: string;
  analysisValidated?: boolean;
  analysisValidatedAt?: string;
}

export interface MemberWrittenNote {
  id: string;
  title: string;
  content: string;
  includeInPaper: boolean;
  createdAt: string;
}

export interface MemberContribution {
  datasets: MemberCustomSeries[];
  notes: MemberWrittenNote[];
}

export type MemberDataMap = Record<TeamMemberOwner, MemberContribution>;
export type OrphanAssignmentMap = Record<string, TeamMemberOwner>;
export type CoreAnalysisValidationMap = Record<TeamMemberOwner, boolean>;

export interface RobotDiagnosticItem {
  id: string;
  owner: TeamMemberOwner;
  severity: 'action_needed' | 'missing_data' | 'auto_handled';
  titleFr: string;
  titleEn: string;
  titleZh: string;
  reasonFr: string;
  reasonEn: string;
  reasonZh: string;
  robotDidFr: string;
  robotDidEn: string;
  robotDidZh: string;
  humanActionType: 'verify' | 'upload_data' | 'confirm_exclusion';
  resolved: boolean;
  isRandomlyAssigned?: boolean;
}

export type AlarmSeverity = 'critical' | 'warning' | 'info';

export interface ResearchAlarm {
  id: string;
  severity: AlarmSeverity;
  category: string;
  title: string;
  detail: string;
  impact: string;
  recommendedAction: string;
  targetTab?: WorkspaceTab;
  actionLabel?: string;
  isResolved: boolean;
}

export interface ProjectDecisions {
  primaryOfdiSource: 'worldbank' | 'oecd';
  scopeMode: 'fast_track' | 'g7_only' | 'full';
  fxControlMode: 'common_macro' | 'bilateral_fx';
  standardizeFxToForeignPerUsd: boolean;
}

export interface StudioConfig {
  paperTitle: string;
  subtitle: string;
  universityName: string;
  customOralNote: string;
  customPaperNote: string;
  preferredControl: 'none' | 'DFII10' | 'BAA10Y' | 'T10Y2Y' | 'DTWEXBGS' | 'FX_STD';
  excludePartial2023Ma: boolean;
  exportLanguage: 'en' | 'app';
}

export type BotActionType =
  | 'navigate'
  | 'set_language'
  | 'set_ui_mode'
  | 'add_member_data'
  | 'update_task_status'
  | 'update_task_details'
  | 'add_task'
  | 'delete_task'
  | 'reorder_task'
  | 'complete_member_quest'
  | 'validate_member_analysis'
  | 'shuffle_orphan_tasks'
  | 'resolve_alarm'
  | 'set_alarm_note'
  | 'update_decisions'
  | 'set_gold_price'
  | 'update_studio_config'
  | 'generate_export';

export interface BotAction {
  type: BotActionType;
  language?: LanguageCode;
  uiMode?: UiMode;
  targetTab?: WorkspaceTab;
  memberTab?: TeamMemberOwner;
  datasetName?: string;
  csvText?: string;
  writtenNote?: string;
  taskId?: string;
  taskOwner?: TeamMemberOwner | 'all';
  taskStatus?: TaskStatus;
  taskTitle?: string;
  taskDescription?: string;
  taskPhase?: TaskPhase;
  direction?: 'up' | 'down' | 'top' | 'bottom';
  alarmId?: string;
  resolved?: boolean;
  note?: string;
  primaryOfdiSource?: 'worldbank' | 'oecd';
  scopeMode?: 'fast_track' | 'g7_only' | 'full';
  fxControlMode?: 'common_macro' | 'bilateral_fx';
  standardizeFxToForeignPerUsd?: boolean;
  year?: number;
  goldPrice?: number | null;
  paperTitle?: string;
  subtitle?: string;
  universityName?: string;
  customOralNote?: string;
  customPaperNote?: string;
  preferredControl?: 'none' | 'DFII10' | 'BAA10Y' | 'T10Y2Y' | 'DTWEXBGS' | 'FX_STD';
  excludePartial2023Ma?: boolean;
  exportKind?: 'pptx' | 'paper_doc' | 'master_csv' | 'all_bundle';
}

export interface WorkspaceApiResponse {
  retrievedAt: string | null;
  years: number[];
  countries: CountryCode[];
  localCsv: {
    macro: {
      columns: string[];
      totalRows: number;
      annual: Record<number, Record<string, number | null>>;
      counts: Record<number, Record<string, number>>;
    };
    oecdG7: {
      data: Record<number, Record<CountryCode, number | null>>;
      status: Record<number, Record<CountryCode, string>>;
    };
    oecdSector: Array<{
      year: number;
      CAN_mining: number | null;
      CAN_mfg: number | null;
      USA_mining: number | null;
      USA_mfg: number | null;
      DEU_mining: number | null;
      DEU_mining_note: string;
      DEU_mfg: number | null;
      JPN_mining: number | null;
      JPN_mfg: number | null;
    }>;
    deMa: {
      annual: Array<{
        yearLabel: string;
        year: number;
        isPartial: boolean;
        totalDeals: number | null;
        totalValueBUsd: number | null;
        usaDeals: number | null;
        usaValueBUsd: number | null;
        chinaDeals: number | null;
        chinaValueBUsd: number | null;
      }>;
      indexSummary: Array<{
        request: string;
        found: string;
        sheet: string;
        coverage: string;
      }>;
      kpmgRowsCount: number;
      barrickFilingsCount: number;
    };
  };
  external: {
    worldBank: {
      status: 'ok' | 'error';
      error?: string;
      lastUpdated: string | null;
      ofdiMillions: Record<CountryCode, Record<number, number | null>>;
      gdpMillions: Record<CountryCode, Record<number, number | null>>;
      ofdiPctGdp: Record<CountryCode, Record<number, number | null>>;
    };
    gold: {
      status: 'ok' | 'error';
      error?: string;
      source: string;
      methodologyNote: string;
      prices: Record<number, number | null>;
    };
    dexusuk: {
      status: 'ok' | 'error';
      error?: string;
      source: string;
      annual: Record<number, number | null>;
      counts: Record<number, number>;
    };
  };
}

export interface DescriptiveStats {
  n: number;
  mean: number;
  sd: number;
  min: number;
  max: number;
  median: number;
  skewness: number;
  kurtosis: number;
}

export interface UnitRootResult {
  variable: string;
  nLevel: number;
  adfLevelStat: number;
  adfLevelP: number;
  ppLevelStat: number;
  ppLevelP: number;
  nDiff: number;
  adfDiffStat: number;
  adfDiffP: number;
  ppDiffStat: number;
  ppDiffP: number;
  orderVerdict: 'I(0)' | 'I(1)' | 'I(2) ou indéterminé';
}

export interface GrangerDirectionResult {
  direction: string;
  lagUsed: number;
  dMax: number;
  nObs: number;
  waldChi2: number;
  df: number;
  pValue: number;
  fStat: number;
  pValueF: number;
  helpsPredict: boolean;
}

export interface ArdlCoefficient {
  name: string;
  estimate: number;
  stdError: number;
  tStat: number;
  pValue: number;
}

export interface ArdlAnalysisResult {
  country: string;
  sampleRange: string;
  nEffective: number;
  yLabel: string;
  xLabel: string;
  controlLabel: string;
  statsY: DescriptiveStats;
  statsX: DescriptiveStats;
  corrYX: number;
  corrYX_p: number;
  unitRootY: UnitRootResult;
  unitRootX: UnitRootResult;
  unitRootControl: UnitRootResult | null;
  anyI2Risk: boolean;
  grangerGoldToOfdi: GrangerDirectionResult;
  grangerOfdiToGold: GrangerDirectionResult;
  ardl: {
    r2: number;
    adjR2: number;
    aic: number;
    bic: number;
    sigma: number;
    coefficients: ArdlCoefficient[];
    boundsF: number;
    pesaranI0_5pct: number;
    pesaranI1_5pct: number;
    pesaranI0_10pct: number;
    pesaranI1_10pct: number;
    cointegrationVerdict: 'cointegrated' | 'inconclusive' | 'no_cointegration';
    longRunGoldCoef: number | null;
    longRunGoldP: number | null;
    ecmLambda: number | null;
    ecmLambdaP: number | null;
    ecmCoefficients: ArdlCoefficient[];
  };
  diagnostics: {
    bgLmStat: number;
    bgLmP: number;
    archStat: number;
    archP: number;
    jbStat: number;
    jbP: number;
    cusumValues: number[];
    cusumUpper: number[];
    cusumLower: number[];
    cusumStable: boolean;
  };
  seriesPoints: Array<{
    year: number;
    y: number;
    goldPrice: number;
    lnGold: number;
    control: number | null;
  }>;
}
