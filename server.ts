import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import fs from 'fs';
import path from 'path';
import JSZip from 'jszip';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { FINANCE_COURSE_KNOWLEDGE } from './serverCourseKnowledge.ts';
import { registerTeamSyncRoutes } from './serverTeamSync.ts';

const PORT = Number(process.env.PORT) || 3000;
const ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets', 'aistudio');

const YEARS = Array.from({ length: 19 }, (_, i) => 2007 + i);
const G7_CODES = ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'JPN'] as const;
type CountryCode = (typeof G7_CODES)[number];

const CSV_FILES = {
  macro: 'Macroecomomic_and_Financial_Series_a71f9dfb.csv',
  oecdG7: 'partie_2_OFDI_-_Sector_flows_-_G7_OFDI_Flows_a4dd62b6.csv',
  oecdSector: 'partie_2_OFDI_-_Sector_flows_-_Sector_Flows_ad61b36d.csv',
  oecdNotes: 'partie_2_OFDI_-_Sector_flows_-_Notes___Sources_ac2c6173.csv',
  deMaAnnual: 'Data_MA_Entreprises_2008-2026_-_DE_M_A_sortant_annuel_98213d67.csv',
  deMaDeals: 'Data_MA_Entreprises_2008-2026_-_DE_deals_sortants_07d76d84.csv',
  deMaKpmg: 'Data_MA_Entreprises_2008-2026_-_DE_sortant_KPMG_de5eaa0a.csv',
  barrickEdgar: 'Data_MA_Entreprises_2008-2026_-_Barrick_EDGAR_40F_49097374.csv',
  maIndex: 'Data_MA_Entreprises_2008-2026_-_Index_e170e935.csv',
} as const;

function parseCsvRows(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const text = raw.replace(/^\uFEFF/, '');

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else if (ch === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function readAssetCsv(filename: string): string[][] {
  const resolved = path.resolve(ASSETS_DIR, filename);
  if (!resolved.startsWith(ASSETS_DIR + path.sep)) {
    throw new Error('Invalid asset path');
  }
  const content = fs.readFileSync(resolved, 'utf8');
  return parseCsvRows(content);
}

function toNum(v: string | undefined): number | null {
  if (!v) return null;
  const s = v.trim();
  if (!s || s === '.' || s === '-' || s.toLowerCase() === 'na' || s.toLowerCase() === 'n/a') {
    return null;
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function parseMacroCsv() {
  const rows = readAssetCsv(CSV_FILES.macro);
  const headers = rows[0] ?? [];
  const cols = headers.slice(1);
  const acc: Record<number, Record<string, { sum: number; count: number }>> = {};
  for (const y of YEARS) {
    acc[y] = {};
    for (const c of cols) {
      acc[y][c] = { sum: 0, count: 0 };
    }
  }

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const dateStr = (r[0] ?? '').trim();
    if (dateStr.length < 4) continue;
    const y = Number(dateStr.slice(0, 4));
    if (!acc[y]) continue;
    for (let j = 1; j < headers.length; j++) {
      const col = headers[j];
      const num = toNum(r[j]);
      if (num !== null) {
        acc[y][col].sum += num;
        acc[y][col].count += 1;
      }
    }
  }

  const annual: Record<number, Record<string, number | null>> = {};
  const counts: Record<number, Record<string, number>> = {};
  for (const y of YEARS) {
    annual[y] = {};
    counts[y] = {};
    for (const c of cols) {
      const item = acc[y][c];
      annual[y][c] = item.count > 0 ? item.sum / item.count : null;
      counts[y][c] = item.count;
    }
  }

  return {
    columns: cols,
    totalRows: rows.length - 1,
    annual,
    counts,
  };
}

function parseOecdG7Csv() {
  const rows = readAssetCsv(CSV_FILES.oecdG7);
  // Header is at index 3: Year, United States, Canada, United Kingdom, France, Germany, Italy, Japan
  const headerIdx = rows.findIndex((r) => (r[0] ?? '').trim() === 'Year');
  const data: Record<number, Record<CountryCode, number | null>> = {};
  const status: Record<number, Record<CountryCode, string>> = {};

  const colMap: Array<[number, CountryCode]> = [
    [1, 'USA'],
    [2, 'CAN'],
    [3, 'GBR'],
    [4, 'FRA'],
    [5, 'DEU'],
    [6, 'ITA'],
    [7, 'JPN'],
  ];

  for (const y of YEARS) {
    data[y] = { USA: null, CAN: null, GBR: null, FRA: null, DEU: null, ITA: null, JPN: null };
    status[y] = { USA: 'missing', CAN: 'missing', GBR: 'missing', FRA: 'missing', DEU: 'missing', ITA: 'missing', JPN: 'missing' };
  }

  if (headerIdx >= 0) {
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const y = Number((r[0] ?? '').trim());
      if (!data[y]) continue;
      for (const [idx, code] of colMap) {
        const raw = (r[idx] ?? '').trim();
        const n = toNum(raw);
        if (n !== null) {
          data[y][code] = n;
          status[y][code] = 'ok';
        } else {
          data[y][code] = null;
          status[y][code] = raw || 'Data not available';
        }
      }
    }
  }

  return { data, status };
}

function parseOecdSectorCsv() {
  const rows = readAssetCsv(CSV_FILES.oecdSector);
  const headerIdx = rows.findIndex((r) => (r[0] ?? '').trim() === 'Year');
  const records: Array<{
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
  }> = [];

  if (headerIdx >= 0) {
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const yStr = (r[0] ?? '').trim();
      if (!/^\d{4}$/.test(yStr)) break;
      const year = Number(yStr);
      if (year < 2007 || year > 2025) continue;
      const deuMinRaw = (r[5] ?? '').trim();
      records.push({
        year,
        CAN_mining: toNum(r[1]),
        CAN_mfg: toNum(r[2]),
        USA_mining: toNum(r[3]),
        USA_mfg: toNum(r[4]),
        DEU_mining: toNum(deuMinRaw),
        DEU_mining_note: toNum(deuMinRaw) === null ? deuMinRaw : 'ok',
        DEU_mfg: toNum(r[6]),
        JPN_mining: toNum(r[7]),
        JPN_mfg: toNum(r[8]),
      });
    }
  }
  return records;
}

function parseDeMaCsv() {
  const rows = readAssetCsv(CSV_FILES.deMaAnnual);
  const headerIdx = rows.findIndex((r) => (r[0] ?? '').trim().startsWith('Année'));
  const annual: Array<{
    yearLabel: string;
    year: number;
    isPartial: boolean;
    totalDeals: number | null;
    totalValueBUsd: number | null;
    usaDeals: number | null;
    usaValueBUsd: number | null;
    chinaDeals: number | null;
    chinaValueBUsd: number | null;
  }> = [];

  if (headerIdx >= 0) {
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const r = rows[i];
      const label = (r[0] ?? '').trim();
      if (!label) continue;
      const m = label.match(/^(\d{4})/);
      if (!m) continue;
      const year = Number(m[1]);
      annual.push({
        yearLabel: label,
        year,
        isPartial: label.toLowerCase().includes('aout') || label.toLowerCase().includes('août'),
        totalDeals: toNum(r[1]),
        totalValueBUsd: toNum(r[2]),
        usaDeals: toNum(r[3]),
        usaValueBUsd: toNum(r[4]),
        chinaDeals: toNum(r[5]),
        chinaValueBUsd: toNum(r[6]),
      });
    }
  }

  const indexRows = readAssetCsv(CSV_FILES.maIndex)
    .slice(3)
    .filter((r) => r[0] && r[0].trim().length > 0)
    .map((r) => ({
      request: (r[0] ?? '').trim(),
      found: (r[1] ?? '').trim(),
      sheet: (r[2] ?? '').trim(),
      coverage: (r[3] ?? '').trim(),
    }));

  const kpmgRows = readAssetCsv(CSV_FILES.deMaKpmg);
  const barrickRows = readAssetCsv(CSV_FILES.barrickEdgar);

  return {
    annual,
    indexSummary: indexRows,
    kpmgRowsCount: kpmgRows.length,
    barrickFilingsCount: Math.max(0, barrickRows.length - 4),
  };
}

interface ExternalCache {
  fetchedAt: string | null;
  worldBank: {
    status: 'ok' | 'error';
    error?: string;
    lastUpdated: string | null;
    ofdiMillions: Record<CountryCode, Record<number, number | null>>;
    gdpMillions: Record<CountryCode, Record<number, number | null>>;
    ofdiPctGdp: Record<CountryCode, Record<number, number | null>>;
  } | null;
  gold: {
    status: 'ok' | 'error';
    error?: string;
    source: string;
    methodologyNote: string;
    prices: Record<number, number | null>;
  } | null;
  dexusuk: {
    status: 'ok' | 'error';
    error?: string;
    source: string;
    annual: Record<number, number | null>;
    counts: Record<number, number>;
  } | null;
}

const cache: ExternalCache = {
  fetchedAt: null,
  worldBank: null,
  gold: null,
  dexusuk: null,
};

async function fetchWorldBankData() {
  const ofdiUrl =
    'https://api.worldbank.org/v2/country/USA;CAN;GBR;FRA;DEU;ITA;JPN/indicator/BM.KLT.DINV.CD.WD?date=2007:2025&format=json&per_page=500';
  const gdpUrl =
    'https://api.worldbank.org/v2/country/USA;CAN;GBR;FRA;DEU;ITA;JPN/indicator/NY.GDP.MKTP.CD?date=2007:2025&format=json&per_page=500';

  const [ofdiRes, gdpRes] = await Promise.all([
    fetch(ofdiUrl, { signal: AbortSignal.timeout(8000) }),
    fetch(gdpUrl, { signal: AbortSignal.timeout(8000) }),
  ]);
  if (!ofdiRes.ok || !gdpRes.ok) {
    throw new Error(`World Bank API HTTP ${ofdiRes.status}/${gdpRes.status}`);
  }
  const ofdiJson = (await ofdiRes.json()) as [ { lastupdated?: string }, Array<{ countryiso3code: CountryCode; date: string; value: number | null }> ];
  const gdpJson = (await gdpRes.json()) as [ { lastupdated?: string }, Array<{ countryiso3code: CountryCode; date: string; value: number | null }> ];

  const ofdiMillions: Record<CountryCode, Record<number, number | null>> = {
    USA: {}, CAN: {}, GBR: {}, FRA: {}, DEU: {}, ITA: {}, JPN: {},
  };
  const gdpMillions: Record<CountryCode, Record<number, number | null>> = {
    USA: {}, CAN: {}, GBR: {}, FRA: {}, DEU: {}, ITA: {}, JPN: {},
  };
  const ofdiPctGdp: Record<CountryCode, Record<number, number | null>> = {
    USA: {}, CAN: {}, GBR: {}, FRA: {}, DEU: {}, ITA: {}, JPN: {},
  };

  for (const c of G7_CODES) {
    for (const y of YEARS) {
      ofdiMillions[c][y] = null;
      gdpMillions[c][y] = null;
      ofdiPctGdp[c][y] = null;
    }
  }

  for (const row of ofdiJson[1] ?? []) {
    const c = row.countryiso3code;
    const y = Number(row.date);
    if (ofdiMillions[c] && YEARS.includes(y)) {
      ofdiMillions[c][y] = row.value !== null && Number.isFinite(row.value) ? row.value / 1e6 : null;
    }
  }

  for (const row of gdpJson[1] ?? []) {
    const c = row.countryiso3code;
    const y = Number(row.date);
    if (gdpMillions[c] && YEARS.includes(y)) {
      gdpMillions[c][y] = row.value !== null && Number.isFinite(row.value) ? row.value / 1e6 : null;
    }
  }

  for (const c of G7_CODES) {
    for (const y of YEARS) {
      const o = ofdiMillions[c][y];
      const g = gdpMillions[c][y];
      ofdiPctGdp[c][y] = o !== null && g !== null && g !== 0 ? (o / g) * 100 : null;
    }
  }

  return {
    status: 'ok' as const,
    lastUpdated: ofdiJson[0]?.lastupdated ?? gdpJson[0]?.lastupdated ?? null,
    ofdiMillions,
    gdpMillions,
    ofdiPctGdp,
  };
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

async function fetchWorldBankPinkSheetGold() {
  const url =
    'https://thedocs.worldbank.org/en/doc/18675f1d1639c7a34d463f59263ba0a2-0050012025/related/CMO-Historical-Data-Annual.xlsx';
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`Pink Sheet HTTP ${res.status}`);
  }
  const buf = await res.arrayBuffer();
  const zip = await JSZip.loadAsync(buf);

  const ssXml = await zip.file('xl/sharedStrings.xml')?.async('string');
  const sheet2Xml = await zip.file('xl/worksheets/sheet2.xml')?.async('string');
  if (!ssXml || !sheet2Xml) {
    throw new Error('Pink Sheet XLSX structure unexpected');
  }

  const sharedStrings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(ssXml)) !== null) {
    const inner = siMatch[1];
    let txt = '';
    const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(inner)) !== null) {
      txt += decodeXmlEntities(tMatch[1]);
    }
    sharedStrings.push(txt);
  }

  let methodologyNote =
    'World Bank Commodity Markets (Pink Sheet) — Gold ($/troy oz).';
  for (const s of sharedStrings) {
    if (s.toLowerCase().includes('london afternoon fixing') && s.toLowerCase().includes('gold')) {
      methodologyNote = s;
      break;
    }
  }

  let goldCol = '';
  const prices: Record<number, number | null> = {};
  for (const y of YEARS) prices[y] = null;

  const rowRegex = /<row\b[^>]*>([\s\S]*?)<\/row>/g;
  let rowMatch: RegExpExecArray | null;
  while ((rowMatch = rowRegex.exec(sheet2Xml)) !== null) {
    const rowContent = rowMatch[1];
    const cells: Record<string, string> = {};
    const cellRegex = /<c\b([^>]*)>([\s\S]*?)<\/c>/g;
    let cMatch: RegExpExecArray | null;
    while ((cMatch = cellRegex.exec(rowContent)) !== null) {
      const attrs = cMatch[1];
      const inner = cMatch[2];
      const rMatch = attrs.match(/\br="([A-Z]+)\d+"/);
      if (!rMatch) continue;
      const col = rMatch[1];
      const isShared = /\bt="s"/.test(attrs);
      const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
      if (!vMatch) continue;
      let val = vMatch[1];
      if (isShared) {
        const idx = Number(val);
        val = sharedStrings[idx] ?? '';
      }
      cells[col] = val;
    }

    if (!goldCol) {
      for (const [col, val] of Object.entries(cells)) {
        if (val.trim() === 'Gold') {
          goldCol = col;
          break;
        }
      }
    }

    const a = (cells['A'] ?? '').trim();
    if (/^\d{4}$/.test(a) && goldCol) {
      const y = Number(a);
      if (YEARS.includes(y)) {
        const num = Number(cells[goldCol]);
        prices[y] = Number.isFinite(num) ? num : null;
      }
    }
  }

  return {
    status: 'ok' as const,
    source: 'World Bank Commodity Markets Pink Sheet (CMO-Historical-Data-Annual.xlsx)',
    methodologyNote,
    prices,
  };
}

async function fetchFredDexUsUk() {
  const url =
    'https://fred.stlouisfed.org/graph/fredgraph.csv?id=DEXUSUK&cosd=2007-01-01&coed=2025-12-31';
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    throw new Error(`FRED DEXUSUK HTTP ${res.status}`);
  }
  const csvText = await res.text();
  const rows = parseCsvRows(csvText);
  const acc: Record<number, { sum: number; count: number }> = {};
  for (const y of YEARS) acc[y] = { sum: 0, count: 0 };

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const dateStr = (r[0] ?? '').trim();
    if (dateStr.length < 4) continue;
    const y = Number(dateStr.slice(0, 4));
    if (!acc[y]) continue;
    const num = toNum(r[1]);
    if (num !== null) {
      acc[y].sum += num;
      acc[y].count += 1;
    }
  }

  const annual: Record<number, number | null> = {};
  const counts: Record<number, number> = {};
  for (const y of YEARS) {
    annual[y] = acc[y].count > 0 ? acc[y].sum / acc[y].count : null;
    counts[y] = acc[y].count;
  }

  return {
    status: 'ok' as const,
    source: 'FRED St. Louis (DEXUSUK, USD per 1 GBP, daily averaged)',
    annual,
    counts,
  };
}

async function ensureExternalData(forceRefresh: boolean) {
  if (!forceRefresh && cache.fetchedAt && cache.worldBank?.status === 'ok') {
    return;
  }

  const [wbRes, goldRes, ukRes] = await Promise.allSettled([
    fetchWorldBankData(),
    fetchWorldBankPinkSheetGold(),
    fetchFredDexUsUk(),
  ]);

  cache.fetchedAt = new Date().toISOString();

  if (wbRes.status === 'fulfilled') {
    cache.worldBank = wbRes.value;
  } else {
    cache.worldBank = {
      status: 'error',
      error: wbRes.reason instanceof Error ? wbRes.reason.message : 'Erreur World Bank API',
      lastUpdated: null,
      ofdiMillions: { USA: {}, CAN: {}, GBR: {}, FRA: {}, DEU: {}, ITA: {}, JPN: {} },
      gdpMillions: { USA: {}, CAN: {}, GBR: {}, FRA: {}, DEU: {}, ITA: {}, JPN: {} },
      ofdiPctGdp: { USA: {}, CAN: {}, GBR: {}, FRA: {}, DEU: {}, ITA: {}, JPN: {} },
    };
  }

  if (goldRes.status === 'fulfilled') {
    cache.gold = goldRes.value;
  } else {
    cache.gold = {
      status: 'error',
      error: goldRes.reason instanceof Error ? goldRes.reason.message : 'Erreur Pink Sheet Gold',
      source: 'World Bank Pink Sheet (indisponible)',
      methodologyNote: 'Veuillez importer manuellement les prix annuels LBMA.',
      prices: Object.fromEntries(YEARS.map((y) => [y, null])),
    };
  }

  if (ukRes.status === 'fulfilled') {
    cache.dexusuk = ukRes.value;
  } else {
    cache.dexusuk = {
      status: 'error',
      error: ukRes.reason instanceof Error ? ukRes.reason.message : 'Erreur FRED DEXUSUK',
      source: 'FRED DEXUSUK (indisponible)',
      annual: Object.fromEntries(YEARS.map((y) => [y, null])),
      counts: Object.fromEntries(YEARS.map((y) => [y, 0])),
    };
  }
}

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  registerTeamSyncRoutes(app, server);

  app.get('/api/research/workspace', async (req, res) => {
    try {
      const forceRefresh = req.query.refresh === '1';
      await ensureExternalData(forceRefresh);

      const macro = parseMacroCsv();
      const oecdG7 = parseOecdG7Csv();
      const oecdSector = parseOecdSectorCsv();
      const deMa = parseDeMaCsv();

      res.json({
        retrievedAt: cache.fetchedAt,
        years: YEARS,
        countries: G7_CODES,
        localCsv: {
          macro,
          oecdG7,
          oecdSector,
          deMa,
        },
        external: {
          worldBank: cache.worldBank,
          gold: cache.gold,
          dexusuk: cache.dexusuk,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load workspace data',
      });
    }
  });

  app.post('/api/assistant', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || !apiKey.trim()) {
        res.status(500).json({
          error:
            'Clé API Gemini manquante côté serveur. Vérifiez votre clé dans Settings > Secrets.',
        });
        return;
      }

      const body = (req.body ?? {}) as {
        message?: unknown;
        history?: unknown;
        projectContext?: unknown;
      };

      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!message) {
        res.status(400).json({ error: 'Veuillez écrire une question avant d’envoyer.' });
        return;
      }
      if (message.length > 4000) {
        res.status(400).json({ error: 'Question trop longue (maximum 4000 caractères).' });
        return;
      }

      const rawHistory = Array.isArray(body.history) ? body.history.slice(-10) : [];
      const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
      for (const item of rawHistory) {
        if (
          item &&
          typeof item === 'object' &&
          ((item as { role?: unknown }).role === 'user' ||
            (item as { role?: unknown }).role === 'model') &&
          typeof (item as { text?: unknown }).text === 'string'
        ) {
          const txt = (item as { text: string }).text.trim();
          if (txt) {
            contents.push({
              role: (item as { role: 'user' | 'model' }).role,
              parts: [{ text: txt.slice(0, 3000) }],
            });
          }
        }
      }
      contents.push({ role: 'user', parts: [{ text: message }] });

      const contextText =
        body.projectContext && typeof body.projectContext === 'object'
          ? JSON.stringify(body.projectContext).slice(0, 28000)
          : '';

      const systemInstruction = `Tu es le Robot IA OMNIPOTENT ET OMNISCIENT intégré dans "Robot Or & G7" (Shandong University — Mémoire : "The Effects of Gold Price Fluctuations on Outward Foreign Direct Investment (OFDI) in G7 Countries", 2007–2025).

TES POUVOIRS ILLIMITÉS SUR L'APPLICATION :
1. OMNISCIENCE : Tu as accès en temps réel à TOUT l'état du projet dans le JSON ci-dessous :
   - La langue active de l'app (projectContext.language : 'fr' | 'en' | 'zh'),
   - Toutes les tâches (avec leur ID exact, ordre, responsable, statut, phase),
   - Les contributions personnalisées (CSV et notes écrites) déjà envoyées par chaque membre (projectContext.memberContributions),
   - Toutes les alertes actives/résolues + notes,
   - Tous les réglages et résultats économétriques G7/secteurs/M&A.
2. OMNIPOTENCE : Tu peux TOUT modifier, traduire, injecter, automatiser ou exporter via le tableau "actions" de ta réponse JSON :
   - set_language : changer immédiatement la langue de toute l'application ('fr' | 'en' | 'zh').
   - set_ui_mode : basculer entre le thème 'base' (par défaut) et 'futuristic' (animations d'ouverture des dossiers).
   - add_member_data : ajouter directement des données CSV (csvText au format "Année, Valeur" sur plusieurs lignes, datasetName) OU une note écrite (writtenNote) dans le dossier d'un membre (memberTab: 'ono'|'luca'|'ethan'|'via'|'groupe').
   - navigate : changer de dossier ('overview'|'team'|'alarms'|'datalab'|'econometrics'|'extensions'|'defense') et optionnellement ouvrir l'onglet d'une personne ('ono'|'luca'|'ethan'|'via'|'groupe').
   - update_task_status / update_task_details / add_task / delete_task / reorder_task / complete_member_quest.
   - validate_member_analysis (memberTab ou taskOwner='all', resolved=true|false) : valider ou réouvrir l'analyse du Robot pour un membre.
   - shuffle_orphan_tasks : répartir aléatoirement les données manquantes orphelines entre OnO, Luca, Ethan et Mia.
   - resolve_alarm / set_alarm_note / update_decisions / set_gold_price / update_studio_config / generate_export ('pptx'|'paper_doc'|'master_csv'|'all_bundle').
3. AUCUNE LIMITE SUR LES QUESTIONS : Réponds dans la langue demandée par l'utilisateur (sinon dans projectContext.language) à TOUTE question sans restriction, y compris toute question théorique, formule ou exigence du cours de Finance de Prof. Dongfeng Chang ci-dessous.
4. HONNÊTETÉ SCIENTIFIQUE : N'invente jamais de valeur statistique et utilise "helps predict" ("aide à prédire" / "有助于预测") plutôt que "proves causality".
5. RÉPARTITION ÉQUIPE : OnO = Partie 1, Luca = Partie 2, Ethan = Partie 3, Mia = Partie 4 (clé interne memberTab='via'), Groupe = Synthèse.
6. CONNAISSANCE TOTALE DU COURS & DU BARÈME PROF. CHANG : Appuie-toi systématiquement sur les chapitres exacts (Mishkin Ch. 1, 3, 4, 5, 6, 7, 11, Ch. 13 7e éd., Ch. 18 — jamais Ch. 2), les équations du cours et les consignes de soutenance/mémoire pour relier tes réponses aux attentes de la professeure.

${FINANCE_COURSE_KNOWLEDGE}

Retourne TOUJOURS un objet JSON avec :
- "reply" : ta réponse claire dans la langue active ou demandée.
- "actions" : la liste des actions concrètes à exécuter immédiatement (ou []).

État complet temps réel de l'application :
${contextText || 'Aucun contexte fourni.'}`;

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Réponse détaillée et claire pour l’utilisateur.',
              },
              actions: {
                type: Type.ARRAY,
                description: 'Liste ordonnée des actions à appliquer dans l’application.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: {
                      type: Type.STRING,
                      description:
                        'navigate | set_language | set_ui_mode | add_member_data | update_task_status | update_task_details | add_task | delete_task | reorder_task | complete_member_quest | validate_member_analysis | shuffle_orphan_tasks | resolve_alarm | set_alarm_note | update_decisions | set_gold_price | update_studio_config | generate_export',
                    },
                    language: { type: Type.STRING },
                    uiMode: { type: Type.STRING },
                    targetTab: { type: Type.STRING },
                    memberTab: { type: Type.STRING },
                    datasetName: { type: Type.STRING },
                    csvText: { type: Type.STRING },
                    writtenNote: { type: Type.STRING },
                    taskId: { type: Type.STRING },
                    taskOwner: { type: Type.STRING },
                    taskStatus: { type: Type.STRING },
                    taskTitle: { type: Type.STRING },
                    taskDescription: { type: Type.STRING },
                    taskPhase: { type: Type.STRING },
                    direction: { type: Type.STRING },
                    alarmId: { type: Type.STRING },
                    resolved: { type: Type.BOOLEAN },
                    note: { type: Type.STRING },
                    primaryOfdiSource: { type: Type.STRING },
                    scopeMode: { type: Type.STRING },
                    fxControlMode: { type: Type.STRING },
                    standardizeFxToForeignPerUsd: { type: Type.BOOLEAN },
                    year: { type: Type.INTEGER },
                    goldPrice: { type: Type.NUMBER, nullable: true },
                    paperTitle: { type: Type.STRING },
                    subtitle: { type: Type.STRING },
                    universityName: { type: Type.STRING },
                    customOralNote: { type: Type.STRING },
                    customPaperNote: { type: Type.STRING },
                    preferredControl: { type: Type.STRING },
                    excludePartial2023Ma: { type: Type.BOOLEAN },
                    exportKind: { type: Type.STRING },
                  },
                  required: ['type'],
                },
              },
            },
            required: ['reply', 'actions'],
          },
        },
      });

      const rawText = response.text?.trim() ?? '';
      if (!rawText) {
        res.status(502).json({
          error: 'Le modèle Gemini a renvoyé une réponse vide. Réessayez dans un instant.',
        });
        return;
      }

      let parsedReply = rawText;
      let parsedActions: unknown[] = [];
      try {
        const obj = JSON.parse(rawText) as { reply?: unknown; actions?: unknown };
        if (typeof obj.reply === 'string' && obj.reply.trim()) {
          parsedReply = obj.reply.trim();
        }
        if (Array.isArray(obj.actions)) {
          parsedActions = obj.actions;
        }
      } catch {
        // Fallback if model returned plain text
        parsedReply = rawText;
        parsedActions = [];
      }

      res.json({ reply: parsedReply, actions: parsedActions });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur Gemini API inconnue';
      console.error('Assistant error:', msg);
      res.status(500).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
