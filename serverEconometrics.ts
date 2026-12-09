import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import type XLSXType from 'xlsx';
import { resolveSafeUploadPath } from './serverCustomFiles.ts';
import {
  buildEconometricsCsvReport,
  buildEconometricsExcelBuffer,
  compareWithClaudeReference,
  findClaudeReferenceWorkbookPath,
  parseClaudeReferenceWorkbook,
  runDatasetEconometricsSuite,
  runWorkbookCrossCheck,
  type FullEconometricsAnalysisResponse,
} from './src/services/econometrics.ts';

export interface WorkspaceMasterDatasetProvider {
  buildMasterRows: (params: {
    primaryOfdiSource?: 'worldbank' | 'oecd';
    manualGoldOverrides?: Record<string, number | null>;
  }) => Promise<{
    sourceName: string;
    headers: string[];
    rows: Array<Record<string, string | number | null>>;
  }>;
}

function extractMatrixSheet(
  xlsx: typeof XLSXType,
  wb: XLSXType.WorkBook,
  sheetName: string
): {
  sheetName: string;
  headers: string[];
  rows: Array<Record<string, unknown>>;
  score: number;
} {
  const sheet = wb.Sheets[sheetName];
  if (!sheet) {
    return { sheetName, headers: [], rows: [], score: -999 };
  }

  const matrix = xlsx.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: null,
    blankrows: false,
  });
  if (!Array.isArray(matrix) || matrix.length < 2) {
    return { sheetName, headers: [], rows: [], score: -999 };
  }

  // Detect real header row (e.g. Panel_G7 header row is index 2: Pays, Année, ...)
  let headerIdx = 0;
  let bestHeaderScore = -1;
  for (let i = 0; i < Math.min(matrix.length, 8); i++) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;
    const nonNull = r.filter((c) => c !== null && String(c).trim() !== '').length;
    if (nonNull < 2) continue;
    const strCells = r.filter((c) => typeof c === 'string');
    let hScore = strCells.length;
    const hasYearOrCountry = strCells.some((c) =>
      /^(pays|country|iso3?|code|ann[eé]e|year|date)$/i.test(String(c).trim())
    );
    const hasFinance = strCells.some((c) =>
      /(ofdi|fdi|ide|pib|gdp|\bor\b|gold|ln\(|dfii|baa|t10y|ratio|secteur)/i.test(String(c))
    );
    if (hasYearOrCountry) hScore += 25;
    if (hasFinance) hScore += 15;
    if (strCells.some((c) => String(c).length > 75)) hScore -= 20;
    const nextRow = matrix[i + 1];
    if (Array.isArray(nextRow) && nextRow.some((v) => typeof v === 'number')) {
      hScore += 10;
    }
    if (hScore > bestHeaderScore) {
      bestHeaderScore = hScore;
      headerIdx = i;
    }
  }

  const rawHeaders = Array.isArray(matrix[headerIdx]) ? matrix[headerIdx] : [];
  const seen = new Set<string>();
  const headers = rawHeaders.map((h, idx) => {
    let s = String(h ?? '').trim() || `Column_${idx + 1}`;
    while (seen.has(s)) s = `${s}_${idx + 1}`;
    seen.add(s);
    return s;
  });

  const rows: Array<Record<string, unknown>> = [];
  for (let i = headerIdx + 1; i < matrix.length; i++) {
    const r = matrix[i];
    if (!Array.isArray(r)) continue;
    const obj: Record<string, unknown> = {};
    let hasValue = false;
    for (let c = 0; c < headers.length; c++) {
      const val = r[c] ?? null;
      if (val !== null && val !== '') hasValue = true;
      obj[headers[c]] = val;
    }
    if (hasValue) rows.push(obj);
  }

  const hasYearCol = headers.some(
    (h) => /^(ann[eé]e|year|date)$/i.test(h.trim()) || /ann[eé]e|year/i.test(h)
  );
  const hasFinanceCol = headers.some((h) => /(ofdi|fdi|ide|\bor\b|gold|pib|gdp)/i.test(h));
  const lower = sheetName.toLowerCase();

  let score = 0;
  if (hasYearCol) score += 45;
  if (hasFinanceCol) score += 35;
  if (rows.length >= 4) score += 10;
  if (lower === 'panel_g7') score += 50;
  else if (lower.includes('panel') || lower.includes('master')) score += 20;
  if (lower.includes('lisez') || lower.includes('readme') || lower.includes('intro')) score -= 80;

  return { sheetName, headers, rows, score };
}

function readSheetFromWorkbook(
  xlsx: typeof XLSXType,
  filePath: string,
  preferredSheet?: string
): {
  sourceName: string;
  headers: string[];
  rows: Array<Record<string, unknown>>;
} {
  const wb = xlsx.readFile(filePath, { cellDates: true });
  const sheetNames = wb.SheetNames ?? [];
  if (sheetNames.length === 0) {
    throw new Error('Aucun onglet détecté dans le fichier Excel.');
  }

  // First try preferredSheet if explicitly requested AND it actually contains valid time-series data
  if (preferredSheet && sheetNames.includes(preferredSheet)) {
    const prefParsed = extractMatrixSheet(xlsx, wb, preferredSheet);
    if (prefParsed.rows.length > 0) {
      const prefSuite = runDatasetEconometricsSuite({
        sourceName: `${path.basename(filePath)} [${preferredSheet}]`,
        headers: prefParsed.headers,
        rows: prefParsed.rows,
      });
      if (prefSuite.goldVariations.length > 0 || prefSuite.seriesCount > 0) {
        return {
          sourceName: `${path.basename(filePath)} [${preferredSheet}]`,
          headers: prefParsed.headers,
          rows: prefParsed.rows,
        };
      }
    }
  }

  // Otherwise scan ALL sheets in the workbook and choose the highest-scoring valid time-series sheet (e.g. Panel_G7)
  const candidates = sheetNames
    .map((name) => extractMatrixSheet(xlsx, wb, name))
    .filter((c) => c.rows.length > 0)
    .sort((a, b) => b.score - a.score);

  for (const cand of candidates) {
    const testSuite = runDatasetEconometricsSuite({
      sourceName: `${path.basename(filePath)} [${cand.sheetName}]`,
      headers: cand.headers,
      rows: cand.rows,
    });
    if (testSuite.goldVariations.length > 0 || testSuite.seriesCount > 0) {
      return {
        sourceName: `${path.basename(filePath)} [${cand.sheetName}]`,
        headers: cand.headers,
        rows: cand.rows,
      };
    }
  }

  throw new Error(
    `Aucun onglet valide (avec colonnes Année/Year et données OFDI/Or) n'a été trouvé parmi [${sheetNames.join(', ')}]. Veuillez choisir un autre onglet.`
  );
}

async function executeEconometricsPipeline(
  reqBody: unknown,
  deps: {
    xlsx: typeof XLSXType;
    uploadsDir: string;
    workspaceProvider: WorkspaceMasterDatasetProvider;
  }
): Promise<{
  analysis: FullEconometricsAnalysisResponse;
  claudeRef: ReturnType<typeof parseClaudeReferenceWorkbook>;
}> {
  const body = (reqBody && typeof reqBody === 'object' ? reqBody : {}) as {
    sourceType?: unknown;
    filename?: unknown;
    preferredSheet?: unknown;
    sourceName?: unknown;
    headers?: unknown;
    rows?: unknown;
    primaryOfdiSource?: unknown;
    manualGoldOverrides?: unknown;
  };

  let sourceName = 'Donnees_Master_G7';
  let headers: string[] = [];
  let rows: Array<Record<string, unknown>> = [];

  if (body.sourceType === 'server_file' && typeof body.filename === 'string') {
    const safePath = resolveSafeUploadPath(deps.uploadsDir, body.filename);
    if (!safePath || !fs.existsSync(safePath)) {
      throw new Error('Fichier uploadé introuvable sur le serveur.');
    }
    const parsed = readSheetFromWorkbook(
      deps.xlsx,
      safePath,
      typeof body.preferredSheet === 'string' ? body.preferredSheet : undefined
    );
    sourceName = parsed.sourceName;
    headers = parsed.headers;
    rows = parsed.rows;
  } else if (
    body.sourceType === 'uploaded_storage' &&
    Array.isArray(body.headers) &&
    Array.isArray(body.rows) &&
    body.rows.length > 0
  ) {
    sourceName =
      typeof body.sourceName === 'string' && body.sourceName.trim()
        ? body.sourceName.trim()
        : 'Fichier_Importe';
    headers = body.headers.filter((h): h is string => typeof h === 'string');
    rows = body.rows.filter(
      (r): r is Record<string, unknown> => Boolean(r) && typeof r === 'object'
    );
  } else {
    const primaryOfdiSource = body.primaryOfdiSource === 'oecd' ? 'oecd' : 'worldbank';
    const manualGoldOverrides =
      body.manualGoldOverrides && typeof body.manualGoldOverrides === 'object'
        ? (body.manualGoldOverrides as Record<string, number | null>)
        : undefined;

    const master = await deps.workspaceProvider.buildMasterRows({
      primaryOfdiSource,
      manualGoldOverrides,
    });
    sourceName = master.sourceName;
    headers = master.headers;
    rows = master.rows;
  }

  let suite = runDatasetEconometricsSuite({ sourceName, headers, rows });

  // Rescue fallback: if client sent an uploaded_storage sheet with no valid series (e.g. Lisez-moi)
  // and the original file exists on server, automatically scan ALL sheets on disk (e.g. Panel_G7)
  if (
    suite.goldVariations.length === 0 &&
    suite.seriesCount === 0 &&
    body.sourceType === 'uploaded_storage' &&
    typeof body.filename === 'string'
  ) {
    const safePath = resolveSafeUploadPath(deps.uploadsDir, body.filename);
    if (safePath && fs.existsSync(safePath)) {
      const rescued = readSheetFromWorkbook(deps.xlsx, safePath);
      sourceName = rescued.sourceName;
      headers = rescued.headers;
      rows = rescued.rows;
      suite = runDatasetEconometricsSuite({ sourceName, headers, rows });
    }
  }

  if (suite.goldVariations.length === 0 && suite.seriesCount === 0) {
    throw new Error(
      'Aucune série temporelle numérique valide (Année/Year + Prix Or/OFDI) n’a été détectée dans cet onglet. Veuillez choisir un autre onglet (ex. Panel_G7) ou réimporter votre fichier.'
    );
  }

  const claudeRef = parseClaudeReferenceWorkbook(deps.xlsx, deps.uploadsDir);
  const { comparisons, summary } = compareWithClaudeReference(suite, claudeRef);

  return {
    analysis: {
      computedAt: new Date().toISOString(),
      suite,
      claudeReference: {
        found: claudeRef.found,
        filename: claudeRef.filename,
      },
      comparisons,
      summary,
    },
    claudeRef,
  };
}

export function registerEconometricsRoutes(
  app: Express,
  deps: {
    xlsx: typeof XLSXType;
    uploadsDir: string;
    workspaceProvider: WorkspaceMasterDatasetProvider;
  }
): void {
  app.get('/api/econometrics/claude-reference', (_req: Request, res: Response) => {
    try {
      const ref = parseClaudeReferenceWorkbook(deps.xlsx, deps.uploadsDir);
      res.json({
        found: ref.found,
        filename: ref.filename,
        countriesCount: Object.keys(ref.ardlRows).length,
        adfCount: Object.keys(ref.adfRows).length,
        grangerCount: Object.keys(ref.grangerRows).length,
        nardlCount: Object.keys(ref.nardlRows).length,
      });
    } catch (err) {
      res.status(500).json({
        error:
          err instanceof Error
            ? err.message
            : 'Erreur lors de la lecture du fichier de référence Claude.',
      });
    }
  });

  app.post('/api/econometrics/run', async (req: Request, res: Response) => {
    try {
      const { analysis } = await executeEconometricsPipeline(req.body, deps);
      res.json(analysis);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur calcul économétrique.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/econometrics/export', async (req: Request, res: Response) => {
    try {
      const { analysis, claudeRef } = await executeEconometricsPipeline(req.body, deps);
      const buffer = buildEconometricsExcelBuffer(deps.xlsx, analysis, claudeRef);
      const safeName =
        analysis.suite.sourceName
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 60) || 'G7_Analyses';

      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      );
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeName}_Tests_vs_Claude.xlsx"`
      );
      res.send(buffer);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur export Excel économétrique.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/econometrics/export-csv', async (req: Request, res: Response) => {
    try {
      const { analysis } = await executeEconometricsPipeline(req.body, deps);
      const csvText = buildEconometricsCsvReport(analysis);
      const safeName =
        analysis.suite.sourceName
          .replace(/\.[^.]+$/, '')
          .replace(/[^a-zA-Z0-9._-]/g, '_')
          .slice(0, 60) || 'G7_Analyses';

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${safeName}_Replication_EViews_Stata.csv"`
      );
      res.send(csvText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur export CSV économétrique.';
      res.status(400).json({ error: msg });
    }
  });

  app.post('/api/econometrics/cross-check', (req: Request, res: Response) => {
    try {
      const body = (req.body && typeof req.body === 'object' ? req.body : {}) as {
        filename?: unknown;
      };
      let targetPath: string | null = null;
      if (typeof body.filename === 'string' && body.filename.trim()) {
        targetPath = resolveSafeUploadPath(deps.uploadsDir, body.filename.trim());
      } else {
        targetPath = findClaudeReferenceWorkbookPath(deps.uploadsDir);
      }

      if (!targetPath || !fs.existsSync(targetPath)) {
        res.status(404).json({
          error:
            "Le fichier Excel Projet_Or_OFDI_G7_v3.xlsx n'a pas été trouvé dans public/assets/uploads/. Importez-le d'abord ci-dessus.",
        });
        return;
      }

      const report = runWorkbookCrossCheck(deps.xlsx, targetPath);
      res.json(report);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Erreur lors du cross-check du fichier Excel.';
      res.status(400).json({ error: msg });
    }
  });
}
