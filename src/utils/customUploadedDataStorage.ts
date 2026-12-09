export const CUSTOM_UPLOADED_DATA_STORAGE_KEY = 'custom_uploaded_data';
export const CUSTOM_UPLOADED_DATA_EVENT = 'g7bot:custom-uploaded-data-changed';

export interface ColumnAnalysisStats {
  column: string;
  totalRows: number;
  numericCount: number;
  missingCount: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  stdDev: number | null;
  sum: number | null;
  isYearCandidate: boolean;
}

export interface ParsedSheetPayload {
  sheetName: string;
  headers: string[];
  rowCount: number;
  truncated: boolean;
  preview: Array<Record<string, string | number | null>>;
  rows: Array<Record<string, string | number | null>>;
  stats: ColumnAnalysisStats[];
}

export interface UploadedAnalysisResponse {
  file: {
    filename: string;
    originalName: string;
    sizeBytes: number;
    uploadedAt: string;
  };
  sheetName: string;
  sheetNames: string[];
  headers: string[];
  totalRows: number;
  preview: Array<Record<string, string | number | null>>;
  stats: ColumnAnalysisStats[];
  sheets: Record<string, ParsedSheetPayload>;
}

export interface StoredCustomUploadedData extends UploadedAnalysisResponse {
  savedAt: string;
  activeSheet?: string;
}

function notifyCustomDataChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CUSTOM_UPLOADED_DATA_EVENT));
  }
}

export function loadCustomUploadedData(): StoredCustomUploadedData | null {
  try {
    const raw = window.localStorage.getItem(CUSTOM_UPLOADED_DATA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredCustomUploadedData>;
    if (!parsed || typeof parsed !== 'object' || !parsed.file || !parsed.sheets) {
      return null;
    }
    return parsed as StoredCustomUploadedData;
  } catch {
    return null;
  }
}

export function saveCustomUploadedData(
  analysis: UploadedAnalysisResponse,
  activeSheet?: string
): StoredCustomUploadedData {
  const payload: StoredCustomUploadedData = {
    ...analysis,
    activeSheet: activeSheet || analysis.sheetName,
    savedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(CUSTOM_UPLOADED_DATA_STORAGE_KEY, JSON.stringify(payload));
    notifyCustomDataChanged();
  } catch {
    // Fallback if workbook exceeds localStorage ~5MB quota: keep stats + first 200 rows per sheet
    try {
      const compactSheets: Record<string, ParsedSheetPayload> = {};
      for (const [k, sheet] of Object.entries(analysis.sheets)) {
        compactSheets[k] = {
          ...sheet,
          truncated: true,
          rows: sheet.rows.slice(0, 200),
          preview: sheet.preview.slice(0, 10),
        };
      }
      const compactPayload: StoredCustomUploadedData = {
        ...payload,
        sheets: compactSheets,
      };
      window.localStorage.setItem(
        CUSTOM_UPLOADED_DATA_STORAGE_KEY,
        JSON.stringify(compactPayload)
      );
      notifyCustomDataChanged();
      return compactPayload;
    } catch {
      // ignore if storage is disabled
    }
  }
  return payload;
}

export function clearCustomUploadedData(): void {
  try {
    window.localStorage.removeItem(CUSTOM_UPLOADED_DATA_STORAGE_KEY);
    notifyCustomDataChanged();
  } catch {
    // ignore
  }
}

export function buildAssistantCustomDataContext(stored: StoredCustomUploadedData | null) {
  if (!stored) return null;
  const sheetKey = stored.activeSheet || stored.sheetName;
  const activeSheet = stored.sheets[sheetKey] || stored.sheets[stored.sheetName];
  if (!activeSheet) return null;

  const isSmallDataset = activeSheet.rows.length <= 60;
  const sampleRows = isSmallDataset
    ? activeSheet.rows
    : activeSheet.rows.slice(0, 10);

  return {
    fileName: stored.file.originalName || stored.file.filename,
    sheetName: activeSheet.sheetName,
    sheetNames: stored.sheetNames,
    totalRows: activeSheet.rowCount,
    headers: activeSheet.headers,
    stats: activeSheet.stats,
    includedAllRows: isSmallDataset,
    rowsPreviewOrAll: sampleRows,
  };
}
