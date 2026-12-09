import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import type multerType from 'multer';
import type XLSXType from 'xlsx';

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

export interface AnalyzedWorkbookPayload {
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

const MAX_SHEETS = 25;
const MAX_ROWS_PER_SHEET = 5000;
const MAX_COLS = 80;
const PREVIEW_ROW_LIMIT = 10;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const ALLOWED_UPLOAD_EXTS = new Set(['.csv', '.xlsx', '.xls', '.tsv', '.txt']);

function sanitizeHeaderName(raw: unknown, index: number): string {
  const base = String(raw ?? '').trim();
  const candidate = base || `Column_${index + 1}`;
  if (FORBIDDEN_KEYS.has(candidate)) {
    return `Col_${candidate}_${index + 1}`;
  }
  return candidate.slice(0, 120);
}

function normalizeCellValue(val: unknown): string | number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString().slice(0, 10);
  }
  if (typeof val === 'boolean') {
    return val ? 1 : 0;
  }
  const str = String(val).trim();
  if (!str) return null;
  if (/^-?\d+(\.\d+)?$/.test(str)) {
    const n = Number(str);
    return Number.isFinite(n) ? n : str;
  }
  if (/^-?\d+,\d+$/.test(str)) {
    const n = Number(str.replace(',', '.'));
    return Number.isFinite(n) ? n : str;
  }
  return str.slice(0, 500);
}

export function resolveSafeUploadPath(uploadsDir: string, filename: string): string | null {
  const safeBase = path.basename(filename || '');
  if (!safeBase || safeBase.startsWith('.')) return null;
  const ext = path.extname(safeBase).toLowerCase();
  if (!ALLOWED_UPLOAD_EXTS.has(ext)) return null;
  const resolved = path.resolve(uploadsDir, safeBase);
  if (!resolved.startsWith(uploadsDir + path.sep)) return null;
  return resolved;
}

export function analyzeWorkbookFile(
  xlsx: typeof XLSXType,
  filePath: string,
  meta: { filename: string; originalName: string; sizeBytes: number; uploadedAt: string }
): AnalyzedWorkbookPayload {
  const workbook = xlsx.readFile(filePath, { cellDates: true });
  const sheetNames = (workbook.SheetNames ?? []).slice(0, MAX_SHEETS);
  const sheets: Record<string, ParsedSheetPayload> = {};

  for (const sheetName of sheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = xlsx.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: null,
      blankrows: false,
    });

    if (!Array.isArray(matrix) || matrix.length === 0) {
      sheets[sheetName] = {
        sheetName,
        headers: [],
        rowCount: 0,
        truncated: false,
        preview: [],
        rows: [],
        stats: [],
      };
      continue;
    }

    // Smart header row detection (handles workbooks like Panel_G7 where rows 0-1 are titles)
    let headerIdx = 0;
    let bestHeaderScore = -1;
    const headerScanLimit = Math.min(matrix.length, 8);
    for (let rIdx = 0; rIdx < headerScanLimit; rIdx++) {
      const candidateRow = matrix[rIdx];
      if (!Array.isArray(candidateRow)) continue;
      const nonEmptyCells = candidateRow.filter(
        (c) => c !== null && c !== undefined && String(c).trim() !== ''
      );
      if (nonEmptyCells.length < 2) continue;

      const stringCells = nonEmptyCells.filter((c) => typeof c === 'string');
      let score = stringCells.length;
      const hasTimeOrGeo = stringCells.some((c) =>
        /^(pays|country|iso3?|code|ann[eé]e|year|date)$/i.test(String(c).trim())
      );
      const hasFinanceCol = stringCells.some((c) =>
        /(ofdi|fdi|ide|pib|gdp|\bor\b|gold|ln\(|dfii|baa|t10y|ratio|secteur)/i.test(String(c))
      );
      if (hasTimeOrGeo) score += 25;
      if (hasFinanceCol) score += 15;
      // Penalize title banners (1 long string across columns)
      if (nonEmptyCells.length === 1 || stringCells.some((c) => String(c).length > 75)) {
        score -= 20;
      }
      // Bonus if the very next row contains numeric data
      const nextRow = matrix[rIdx + 1];
      if (Array.isArray(nextRow) && nextRow.some((v) => typeof v === 'number')) {
        score += 10;
      }

      if (score > bestHeaderScore) {
        bestHeaderScore = score;
        headerIdx = rIdx;
      }
    }

    const rawHeaderRow = Array.isArray(matrix[headerIdx])
      ? matrix[headerIdx].slice(0, MAX_COLS)
      : [];
    const seenHeaders = new Set<string>();
    const headers: string[] = rawHeaderRow.map((h, idx) => {
      let clean = sanitizeHeaderName(h, idx);
      while (seenHeaders.has(clean)) {
        clean = `${clean}_${idx + 1}`;
      }
      seenHeaders.add(clean);
      return clean;
    });

    const dataMatrix = matrix.slice(headerIdx + 1);
    const truncated = dataMatrix.length > MAX_ROWS_PER_SHEET;
    const boundedRows = dataMatrix.slice(0, MAX_ROWS_PER_SHEET);

    const rows: Array<Record<string, string | number | null>> = [];
    const numericCols: number[][] = headers.map(() => []);
    const missingCounts: number[] = headers.map(() => 0);

    for (const rawRow of boundedRows) {
      if (!Array.isArray(rawRow)) continue;
      const obj: Record<string, string | number | null> = Object.create(null) as Record<
        string,
        string | number | null
      >;
      let hasAnyValue = false;

      for (let c = 0; c < headers.length; c++) {
        const colName = headers[c];
        const cellVal = normalizeCellValue(rawRow[c]);
        obj[colName] = cellVal;
        if (cellVal === null) {
          missingCounts[c] += 1;
        } else {
          hasAnyValue = true;
          if (typeof cellVal === 'number') {
            numericCols[c].push(cellVal);
          }
        }
      }

      if (hasAnyValue) {
        rows.push(Object.assign({}, obj));
      }
    }

    const stats: ColumnAnalysisStats[] = headers.map((col, idx) => {
      const nums = numericCols[idx];
      const n = nums.length;
      if (n === 0) {
        return {
          column: col,
          totalRows: rows.length,
          numericCount: 0,
          missingCount: missingCounts[idx],
          min: null,
          max: null,
          mean: null,
          stdDev: null,
          sum: null,
          isYearCandidate: false,
        };
      }

      let sum = 0;
      let min = Infinity;
      let max = -Infinity;
      let yearLikeCount = 0;

      for (const v of nums) {
        sum += v;
        if (v < min) min = v;
        if (v > max) max = v;
        if (Number.isInteger(v) && v >= 1980 && v <= 2035) {
          yearLikeCount += 1;
        }
      }

      const mean = sum / n;
      let sqDiff = 0;
      for (const v of nums) {
        sqDiff += (v - mean) * (v - mean);
      }
      const stdDev = n > 1 ? Math.sqrt(sqDiff / (n - 1)) : 0;

      return {
        column: col,
        totalRows: rows.length,
        numericCount: n,
        missingCount: missingCounts[idx],
        min,
        max,
        mean,
        stdDev,
        sum,
        isYearCandidate: yearLikeCount >= Math.max(3, Math.floor(n * 0.8)),
      };
    });

    sheets[sheetName] = {
      sheetName,
      headers,
      rowCount: rows.length,
      truncated,
      preview: rows.slice(0, PREVIEW_ROW_LIMIT),
      rows,
      stats,
    };
  }

  // Scan all sheets to automatically pick the best data sheet (preferring Year/Année + OFDI/Or/numeric data over Lisez-moi)
  let primaryName = sheetNames[0] ?? 'Sheet1';
  let bestSheetScore = -Infinity;

  for (const sName of sheetNames) {
    const payload = sheets[sName];
    if (!payload || payload.rowCount === 0) continue;

    let score = 0;
    const lowerName = sName.toLowerCase();
    const hasYearHeader = payload.headers.some((h) =>
      /^(ann[eé]e|year|date)$/i.test(h.trim()) || /ann[eé]e|year/i.test(h)
    );
    const hasYearStat = payload.stats.some((st) => st.isYearCandidate);
    const hasDataKeywords = payload.headers.some((h) =>
      /(ofdi|fdi|ide|\bor\b|gold|pib|gdp)/i.test(h)
    );
    const numericColsCount = payload.stats.filter(
      (st) => st.numericCount >= 3 && !st.isYearCandidate
    ).length;

    if (hasYearHeader || hasYearStat) score += 40;
    if (hasDataKeywords) score += 35;
    score += numericColsCount * 6;
    score += Math.min(payload.rowCount, 200) * 0.1;

    if (lowerName === 'panel_g7') score += 50;
    else if (lowerName.includes('panel') || lowerName.includes('master')) score += 20;
    if (lowerName.includes('lisez') || lowerName.includes('readme') || lowerName.includes('intro')) {
      score -= 80;
    }

    if (score > bestSheetScore) {
      bestSheetScore = score;
      primaryName = sName;
    }
  }

  const primary = sheets[primaryName] ?? {
    sheetName: primaryName,
    headers: [],
    rowCount: 0,
    truncated: false,
    preview: [],
    rows: [],
    stats: [],
  };

  return {
    file: meta,
    sheetName: primaryName,
    sheetNames,
    headers: primary.headers,
    totalRows: primary.rowCount,
    preview: primary.preview,
    stats: primary.stats,
    sheets,
  };
}

export function listStoredUploads(
  uploadsDir: string
): Array<{ filename: string; sizeBytes: number; uploadedAt: string }> {
  if (!fs.existsSync(uploadsDir)) return [];
  const entries = fs.readdirSync(uploadsDir, { withFileTypes: true });
  const files: Array<{ filename: string; sizeBytes: number; uploadedAt: string }> = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const ext = path.extname(entry.name).toLowerCase();
    if (!ALLOWED_UPLOAD_EXTS.has(ext)) continue;
    const fullPath = resolveSafeUploadPath(uploadsDir, entry.name);
    if (!fullPath) continue;
    const st = fs.statSync(fullPath);
    files.push({
      filename: entry.name,
      sizeBytes: st.size,
      uploadedAt: st.mtime.toISOString(),
    });
  }

  return files.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export function registerCustomFileRoutes(
  app: Express,
  deps: {
    upload: multerType.Multer;
    uploadsDir: string;
    xlsx: typeof XLSXType;
  }
): void {
  const { upload, uploadsDir, xlsx } = deps;

  const handleUpload = (req: Request, res: Response) => {
    upload.single('file')(req, res, (uploadErr: unknown) => {
      if (uploadErr) {
        const msg =
          uploadErr instanceof Error ? uploadErr.message : 'Fichier invalide ou trop volumineux.';
        res.status(400).json({ error: msg });
        return;
      }

      try {
        if (!req.file) {
          res.status(400).json({ error: 'Aucun fichier reçu.' });
          return;
        }
        const safePath = resolveSafeUploadPath(uploadsDir, req.file.filename);
        if (!safePath || !fs.existsSync(safePath)) {
          res.status(400).json({ error: 'Chemin de fichier invalide.' });
          return;
        }

        const analyzed = analyzeWorkbookFile(xlsx, safePath, {
          filename: req.file.filename,
          originalName: req.file.originalname,
          sizeBytes: req.file.size,
          uploadedAt: new Date().toISOString(),
        });

        res.json(analyzed);
      } catch (err) {
        if (req.file) {
          const maybePath = resolveSafeUploadPath(uploadsDir, req.file.filename);
          if (maybePath && fs.existsSync(maybePath)) {
            try {
              fs.unlinkSync(maybePath);
            } catch {
              // ignore cleanup failure
            }
          }
        }
        const parseMsg =
          err instanceof Error ? err.message : 'Impossible de lire ce fichier CSV/Excel.';
        res.status(400).json({ error: parseMsg });
      }
    });
  };

  const handleListUploads = (_req: Request, res: Response) => {
    try {
      res.json({ files: listStoredUploads(uploadsDir) });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lecture des fichiers importés',
      });
    }
  };

  // Exact routes requested + alias routes
  app.post('/api/upload', handleUpload);
  app.post('/api/custom-files/upload', handleUpload);

  app.get('/api/uploads', handleListUploads);
  app.get('/api/custom-files', handleListUploads);

  app.get('/api/custom-files/:filename/analyze', (req: Request, res: Response) => {
    try {
      const safePath = resolveSafeUploadPath(uploadsDir, req.params.filename || '');
      if (!safePath || !fs.existsSync(safePath)) {
        res.status(404).json({ error: 'Fichier introuvable.' });
        return;
      }
      const st = fs.statSync(safePath);
      const analyzed = analyzeWorkbookFile(xlsx, safePath, {
        filename: path.basename(safePath),
        originalName: path.basename(safePath),
        sizeBytes: st.size,
        uploadedAt: st.mtime.toISOString(),
      });
      res.json(analyzed);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur d’analyse du fichier',
      });
    }
  });

  app.delete('/api/custom-files/:filename', (req: Request, res: Response) => {
    try {
      const safePath = resolveSafeUploadPath(uploadsDir, req.params.filename || '');
      if (!safePath || !fs.existsSync(safePath)) {
        res.status(404).json({ error: 'Fichier introuvable.' });
        return;
      }
      fs.unlinkSync(safePath);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Impossible de supprimer le fichier',
      });
    }
  });

  app.post('/api/custom-files/export', (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as {
        filename?: unknown;
        sheetName?: unknown;
        headers?: unknown;
        rows?: unknown;
        format?: unknown;
      };

      const format = body.format === 'csv' ? 'csv' : 'xlsx';
      const rawName = typeof body.filename === 'string' ? body.filename : 'export-analyse';
      const safeBaseName =
        rawName
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 80) || 'export-analyse';
      const sheetName =
        (typeof body.sheetName === 'string' ? body.sheetName : 'Analysis')
          .replace(/[\\/?*[\]:]/g, '_')
          .slice(0, 31) || 'Analysis';

      const headers = Array.isArray(body.headers)
        ? body.headers.slice(0, MAX_COLS).map((h, idx) => sanitizeHeaderName(h, idx))
        : [];
      const rows = Array.isArray(body.rows) ? body.rows.slice(0, MAX_ROWS_PER_SHEET) : [];

      if (headers.length === 0) {
        res.status(400).json({ error: 'Aucune colonne à exporter.' });
        return;
      }

      const aoa: Array<Array<string | number | null>> = [headers];
      for (const r of rows) {
        if (!r || typeof r !== 'object') continue;
        const rec = r as Record<string, unknown>;
        aoa.push(
          headers.map((col) => {
            if (FORBIDDEN_KEYS.has(col) || !Object.prototype.hasOwnProperty.call(rec, col)) {
              return null;
            }
            const val = rec[col];
            if (val === undefined || val === null) return null;
            if (typeof val === 'number') return Number.isFinite(val) ? val : null;
            return String(val).slice(0, 500);
          })
        );
      }

      const ws = xlsx.utils.aoa_to_sheet(aoa);
      const wb = xlsx.utils.book_new();
      xlsx.utils.book_append_sheet(wb, ws, sheetName);

      if (format === 'csv') {
        const csvOutput = xlsx.utils.sheet_to_csv(ws);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeBaseName}.csv"`);
        res.send('\uFEFF' + csvOutput);
        return;
      }

      const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader('Content-Disposition', `attachment; filename="${safeBaseName}.xlsx"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur export Excel/CSV',
      });
    }
  });

  // Read exports/firebase-backup.json safely
  app.get('/api/export/firebase', (_req: Request, res: Response) => {
    try {
      const exportsDir = path.resolve(process.cwd(), 'exports');
      const backupPath = path.resolve(exportsDir, 'firebase-backup.json');
      if (!backupPath.startsWith(exportsDir + path.sep)) {
        res.status(400).json({ error: 'Chemin invalide.' });
        return;
      }
      if (!fs.existsSync(backupPath)) {
        res.status(404).json({
          exists: false,
          error:
            'Fichier exports/firebase-backup.json introuvable. Générez-le d’abord avec : node exports/fetch-firebase.js <PROJECT_ID>',
        });
        return;
      }
      const raw = fs.readFileSync(backupPath, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      const st = fs.statSync(backupPath);
      res.json({
        exists: true,
        updatedAt: st.mtime.toISOString(),
        sizeBytes: st.size,
        data: parsed,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la lecture de exports/firebase-backup.json',
      });
    }
  });
}
