import type { CountryCode, WorkspaceApiResponse } from '../types/research';
import type {
  ColumnAnalysisStats,
  ParsedSheetPayload,
  StoredCustomUploadedData,
} from './customUploadedDataStorage';

const G7_CODES: CountryCode[] = ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'JPN'];

const COUNTRY_ALIASES: Record<string, CountryCode> = {
  usa: 'USA',
  us: 'USA',
  'united states': 'USA',
  'etats-unis': 'USA',
  'états-unis': 'USA',
  can: 'CAN',
  canada: 'CAN',
  gbr: 'GBR',
  uk: 'GBR',
  'united kingdom': 'GBR',
  'royaume-uni': 'GBR',
  fra: 'FRA',
  fr: 'FRA',
  france: 'FRA',
  deu: 'DEU',
  de: 'DEU',
  ger: 'DEU',
  germany: 'DEU',
  allemagne: 'DEU',
  ita: 'ITA',
  it: 'ITA',
  italy: 'ITA',
  italie: 'ITA',
  jpn: 'JPN',
  jp: 'JPN',
  japan: 'JPN',
  japon: 'JPN',
};

export interface CustomPptxSeriesData {
  name: string;
  labels: string[];
  values: number[];
}

export interface CustomPptxExtractedInfo {
  fileName: string;
  sheetName: string;
  sheetNames: string[];
  rowCount: number;
  headers: string[];
  stats: ColumnAnalysisStats[];
  rows: Array<Record<string, string | number | null>>;
  matchedG7Count: number;
  matchedGoldCount: number;
  labelColumn: string | null;
  numericColumns: string[];
  chartSeries: CustomPptxSeriesData[];
}

function parseNum(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  if (typeof raw === 'string') {
    const cleaned = raw.trim().replace(/\s+/g, '').replace(/,/g, '.');
    if (!cleaned) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function normalizeCountry(raw: unknown): CountryCode | null {
  if (typeof raw !== 'string') return null;
  const k = raw.trim().toLowerCase();
  if (!k) return null;
  if (COUNTRY_ALIASES[k]) return COUNTRY_ALIASES[k];
  const upper = k.toUpperCase();
  if ((G7_CODES as string[]).includes(upper)) return upper as CountryCode;
  return null;
}

function normalizeYear(raw: unknown): number | null {
  const n = parseNum(raw);
  if (n === null) return null;
  const y = Math.round(n);
  if (y >= 1950 && y <= 2050) return y;
  return null;
}

export function getActiveCustomSheet(
  customData: StoredCustomUploadedData | null
): ParsedSheetPayload | null {
  if (!customData || !customData.sheets) return null;
  const allSheets = Object.values(customData.sheets);
  if (allSheets.length === 0) return null;

  const isUsefulDataSheet = (sheet: ParsedSheetPayload): boolean => {
    if (sheet.rowCount === 0) return false;
    const lower = sheet.sheetName.toLowerCase();
    if (lower.includes('lisez') || lower.includes('readme') || lower.includes('intro')) {
      return false;
    }
    const hasNumeric = sheet.stats.some((st) => st.numericCount >= 2);
    return hasNumeric;
  };

  const preferredKey = customData.activeSheet || customData.sheetName;
  const preferred = preferredKey ? customData.sheets[preferredKey] : undefined;
  if (preferred && isUsefulDataSheet(preferred)) {
    return preferred;
  }

  const panelG7 = customData.sheets['Panel_G7'];
  if (panelG7 && isUsefulDataSheet(panelG7)) {
    return panelG7;
  }

  const bestUseful = allSheets.find(isUsefulDataSheet);
  if (bestUseful) {
    return bestUseful;
  }

  return preferred ?? allSheets[0] ?? null;
}

function createEmptyWorkspaceSkeleton(): WorkspaceApiResponse {
  const emptyCountryRecord = (): Record<CountryCode, Record<number, number | null>> => ({
    USA: {},
    CAN: {},
    GBR: {},
    FRA: {},
    DEU: {},
    ITA: {},
    JPN: {},
  });

  return {
    retrievedAt: new Date().toISOString(),
    years: [],
    countries: [...G7_CODES],
    localCsv: {
      macro: { columns: [], totalRows: 0, annual: {}, counts: {} },
      oecdG7: { data: {}, status: {} },
      oecdSector: [],
      deMa: { annual: [], indexSummary: [], kpmgRowsCount: 0, barrickFilingsCount: 0 },
    },
    external: {
      worldBank: {
        status: 'ok',
        lastUpdated: new Date().toISOString(),
        ofdiMillions: emptyCountryRecord(),
        gdpMillions: emptyCountryRecord(),
        ofdiPctGdp: emptyCountryRecord(),
      },
      gold: {
        status: 'ok',
        source: 'Custom Uploaded Dataset',
        methodologyNote: 'Imported by user',
        prices: {},
      },
      dexusuk: {
        status: 'ok',
        source: 'Custom',
        annual: {},
        counts: {},
      },
    },
  };
}

function cloneWorkspaceForOverride(baseData: WorkspaceApiResponse | null): WorkspaceApiResponse {
  if (!baseData) return createEmptyWorkspaceSkeleton();
  return {
    ...baseData,
    years: [...baseData.years],
    countries: [...baseData.countries],
    external: {
      ...baseData.external,
      worldBank: {
        ...baseData.external.worldBank,
        ofdiMillions: Object.fromEntries(
          G7_CODES.map((c) => [c, { ...(baseData.external.worldBank.ofdiMillions[c] ?? {}) }])
        ) as Record<CountryCode, Record<number, number | null>>,
        gdpMillions: Object.fromEntries(
          G7_CODES.map((c) => [c, { ...(baseData.external.worldBank.gdpMillions[c] ?? {}) }])
        ) as Record<CountryCode, Record<number, number | null>>,
        ofdiPctGdp: Object.fromEntries(
          G7_CODES.map((c) => [c, { ...(baseData.external.worldBank.ofdiPctGdp[c] ?? {}) }])
        ) as Record<CountryCode, Record<number, number | null>>,
      },
      gold: {
        ...baseData.external.gold,
        prices: { ...baseData.external.gold.prices },
      },
    },
  };
}

function findColumn(headers: string[], patterns: RegExp[]): string | null {
  for (const pat of patterns) {
    const match = headers.find((h) => pat.test(h.trim()));
    if (match) return match;
  }
  return null;
}

export function mergeCustomUploadedDataIntoWorkspace(
  baseData: WorkspaceApiResponse | null,
  customData: StoredCustomUploadedData | null
): {
  effectiveData: WorkspaceApiResponse | null;
  info: CustomPptxExtractedInfo | null;
} {
  if (!customData) {
    return { effectiveData: baseData, info: null };
  }

  const activeSheet = getActiveCustomSheet(customData);
  if (!activeSheet) {
    return { effectiveData: baseData, info: null };
  }

  // Prefer active sheet for tabular/chart display, and inspect both active sheet & Panel_G7 (if multi-sheet workbook) for econometric overrides
  const candidateSheets: ParsedSheetPayload[] = [activeSheet];
  if (customData.sheets['Panel_G7'] && activeSheet.sheetName !== 'Panel_G7') {
    candidateSheets.push(customData.sheets['Panel_G7']);
  }

  const effective = cloneWorkspaceForOverride(baseData);
  const yearSet = new Set<number>(effective.years);
  let matchedG7Count = 0;
  let matchedGoldCount = 0;

  for (const sheet of candidateSheets) {
    const headers = sheet.headers;
    const yearCol =
      findColumn(headers, [/^year$/i, /^ann[eé]e$/i, /^date$/i, /year|ann[eé]e/i]) ||
      sheet.stats.find((s) => s.isYearCandidate)?.column ||
      null;

    if (!yearCol) continue;

    const countryCol = findColumn(headers, [/^country$/i, /^pays$/i, /^iso3?$/i, /^code$/i, /country|pays/i]);
    const goldCol = findColumn(headers, [
      /^gold([_\s/-]*usd([_\s/-]*oz)?)?$/i,
      /^or([_\s/-]*usd([_\s/-]*oz)?|[_\s/-]*annuel)?$/i,
      /(prix|price).*(or|gold)|\b(gold|or)\b.*(usd|oz)|xau/i,
    ]);
    const ofdiCol = findColumn(headers, [
      /^ofdi(_musd|_usd)?$/i,
      /^wb_ofdi/i,
      /^ide(_musd)?$/i,
      /ofdi|fdi/i,
    ]);
    const gdpCol = findColumn(headers, [/^gdp(_musd)?$/i, /^pib(_musd)?$/i, /gdp|pib/i]);
    const ratioCol = findColumn(headers, [/ofdi.*(gdp|pib)/i, /ratio/i]);

    // Check wide columns (e.g., USA_WB_OFDI_MUSD, USA_OFDI, CAN_GDP, USA...)
    const wideOfdiCols: Partial<Record<CountryCode, string>> = {};
    const wideGdpCols: Partial<Record<CountryCode, string>> = {};
    for (const c of G7_CODES) {
      const ofdiWide = headers.find((h) => {
        const up = h.toUpperCase();
        return (
          (up.startsWith(`${c}_`) && (up.includes('OFDI') || up.includes('FDI') || up.includes('IDE')) && !up.includes('PCT') && !up.includes('GDP') && !up.includes('PIB')) ||
          up === c
        );
      });
      if (ofdiWide) wideOfdiCols[c] = ofdiWide;

      const gdpWide = headers.find((h) => {
        const up = h.toUpperCase();
        return up.startsWith(`${c}_`) && (up.includes('GDP') || up.includes('PIB')) && !up.includes('OFDI');
      });
      if (gdpWide) wideGdpCols[c] = gdpWide;
    }

    for (const row of sheet.rows) {
      const y = normalizeYear(row[yearCol]);
      if (y === null) continue;
      yearSet.add(y);

      if (goldCol) {
        const g = parseNum(row[goldCol]);
        if (g !== null && g > 0) {
          effective.external.gold.prices[y] = g;
          matchedGoldCount++;
        }
      }

      if (countryCol) {
        const c = normalizeCountry(row[countryCol]);
        if (c) {
          const ofdiVal = ofdiCol ? parseNum(row[ofdiCol]) : null;
          const gdpVal = gdpCol ? parseNum(row[gdpCol]) : null;
          const ratioVal = ratioCol ? parseNum(row[ratioCol]) : null;

          if (ofdiVal !== null) {
            effective.external.worldBank.ofdiMillions[c][y] = ofdiVal;
            matchedG7Count++;
          }
          if (gdpVal !== null && gdpVal > 0) {
            effective.external.worldBank.gdpMillions[c][y] = gdpVal;
          }
          if (ratioVal !== null) {
            effective.external.worldBank.ofdiPctGdp[c][y] = ratioVal;
            if (ofdiVal === null && gdpVal === null) {
              effective.external.worldBank.ofdiMillions[c][y] = ratioVal;
              effective.external.worldBank.gdpMillions[c][y] = 100;
              matchedG7Count++;
            }
          }
        }
      } else {
        for (const c of G7_CODES) {
          const wOfdiCol = wideOfdiCols[c];
          if (wOfdiCol) {
            const v = parseNum(row[wOfdiCol]);
            if (v !== null) {
              effective.external.worldBank.ofdiMillions[c][y] = v;
              matchedG7Count++;
            }
          }
          const wGdpCol = wideGdpCols[c];
          if (wGdpCol) {
            const g = parseNum(row[wGdpCol]);
            if (g !== null && g > 0) {
              effective.external.worldBank.gdpMillions[c][y] = g;
            }
          }
        }
      }
    }
  }

  effective.years = Array.from(yearSet).sort((a, b) => a - b);

  // Extract chart series directly from activeSheet (works for ANY CSV/Excel structure!)
  const labelColumn =
    findColumn(activeSheet.headers, [/^year$/i, /^ann[eé]e$/i, /^date$/i, /^pays$/i, /^country$/i]) ||
    activeSheet.stats.find((s) => s.isYearCandidate)?.column ||
    activeSheet.headers.find((h) => {
      const st = activeSheet.stats.find((s) => s.column === h);
      return !st || st.numericCount < Math.max(2, Math.floor(activeSheet.rows.length * 0.5));
    }) ||
    activeSheet.headers[0] ||
    null;

  const numericColumns = activeSheet.stats
    .filter((s) => s.numericCount >= 2 && s.column !== labelColumn && !s.isYearCandidate)
    .map((s) => s.column);

  // Fallback if all columns look numeric or stats had only year candidate
  const chartCols =
    numericColumns.length > 0
      ? numericColumns.slice(0, 4)
      : activeSheet.stats
          .filter((s) => s.numericCount >= 2 && s.column !== labelColumn)
          .map((s) => s.column)
          .slice(0, 4);

  const chartSlice = activeSheet.rows.slice(0, 24);
  const labels = chartSlice.map((row, idx) => {
    if (labelColumn && row[labelColumn] !== null && row[labelColumn] !== undefined) {
      return String(row[labelColumn]).slice(0, 18);
    }
    return `#${idx + 1}`;
  });

  const chartSeries: CustomPptxSeriesData[] = chartCols
    .map((col) => {
      const values = chartSlice.map((r) => {
        const n = parseNum(r[col]);
        return n !== null ? Number(n.toFixed(3)) : 0;
      });
      return { name: col, labels, values };
    })
    .filter((s) => s.values.some((v) => v !== 0));

  const info: CustomPptxExtractedInfo = {
    fileName: customData.file.originalName || customData.file.filename,
    sheetName: activeSheet.sheetName,
    sheetNames: customData.sheetNames,
    rowCount: activeSheet.rowCount || activeSheet.rows.length,
    headers: activeSheet.headers,
    stats: activeSheet.stats,
    rows: activeSheet.rows,
    matchedG7Count,
    matchedGoldCount,
    labelColumn,
    numericColumns,
    chartSeries,
  };

  return {
    effectiveData: matchedG7Count > 0 || matchedGoldCount > 0 ? effective : baseData,
    info,
  };
}
