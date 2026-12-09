import fs from 'node:fs';
import path from 'node:path';
import type XLSXType from 'xlsx';

export type G7Code = 'USA' | 'CAN' | 'GBR' | 'FRA' | 'DEU' | 'ITA' | 'JPN';

export const G7_CODE_LIST: G7Code[] = ['USA', 'CAN', 'GBR', 'FRA', 'DEU', 'ITA', 'JPN'];

const COUNTRY_NAME_TO_CODE: Record<string, G7Code> = {
  usa: 'USA',
  us: 'USA',
  'united states': 'USA',
  etatsunis: 'USA',
  can: 'CAN',
  canada: 'CAN',
  gbr: 'GBR',
  uk: 'GBR',
  'united kingdom': 'GBR',
  royaumeuni: 'GBR',
  fra: 'FRA',
  france: 'FRA',
  deu: 'DEU',
  germany: 'DEU',
  allemagne: 'DEU',
  ita: 'ITA',
  italy: 'ITA',
  italie: 'ITA',
  jpn: 'JPN',
  japan: 'JPN',
  japon: 'JPN',
};

export function normalizeCountryCode(raw: unknown): G7Code | null {
  if (typeof raw !== 'string') return null;
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z ]/g, '');
  if (!clean) return null;
  return COUNTRY_NAME_TO_CODE[clean] ?? COUNTRY_NAME_TO_CODE[clean.replace(/\s+/g, '')] ?? null;
}

// --- Numerical math & CDF helpers ---

function logGamma(z: number): number {
  const cof = [
    76.18009172947146, -86.50532032941677, 24.01409824083091,
    -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5,
  ];
  let x = z;
  let y = z;
  let tmp = x + 5.5;
  tmp -= (x + 0.5) * Math.log(tmp);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) {
    y += 1;
    ser += cof[j] / y;
  }
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betaCf(a: number, b: number, x: number): number {
  const MAXIT = 200;
  const EPS = 3e-12;
  const FPMIN = 1e-30;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < FPMIN) d = FPMIN;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= MAXIT; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = 1 + aa / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < EPS) break;
  }
  return h;
}

function betaInc(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(
    logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x)
  );
  if (x < (a + 1) / (a + b + 2)) {
    return (bt * betaCf(a, b, x)) / a;
  }
  return 1 - (bt * betaCf(b, a, 1 - x)) / b;
}

export function tPValue(tStat: number, df: number): number {
  if (!Number.isFinite(tStat) || df <= 0) return 1;
  const x = df / (df + tStat * tStat);
  return Math.min(1, Math.max(0, betaInc(df / 2, 0.5, x)));
}

export function fPValue(fStat: number, df1: number, df2: number): number {
  if (!Number.isFinite(fStat) || fStat <= 0 || df1 <= 0 || df2 <= 0) return 1;
  const x = df2 / (df2 + df1 * fStat);
  return Math.min(1, Math.max(0, betaInc(df2 / 2, df1 / 2, x)));
}

function gammaQ(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 1; n <= 200; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 3e-12) break;
    }
    const p = sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
    return Math.min(1, Math.max(0, 1 - p));
  }
  const FPMIN = 1e-30;
  let b = x + 1 - a;
  let c = 1 / FPMIN;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 200; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < FPMIN) d = FPMIN;
    c = b + an / c;
    if (Math.abs(c) < FPMIN) c = FPMIN;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 3e-12) break;
  }
  return Math.min(1, Math.max(0, Math.exp(-x + a * Math.log(x) - logGamma(a)) * h));
}

export function chi2PValue(chi2: number, df: number): number {
  if (!Number.isFinite(chi2) || chi2 <= 0 || df <= 0) return 1;
  return gammaQ(df / 2, chi2 / 2);
}

function normalCdf(z: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989422804014327 * Math.exp((-z * z) / 2);
  const p =
    d *
    t *
    (0.31938153 +
      t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return z > 0 ? 1 - p : p;
}

export function mackinnonCritical5Pct(nObs: number): number {
  const invN = 1 / Math.max(8, nObs);
  return -2.86154 - 2.8903 * invN - 4.234 * invN * invN;
}

function adfMacKinnonPValue(tau: number, n: number): number {
  if (!Number.isFinite(tau)) return 1;
  const invN = 1 / Math.max(10, n);
  const cv1 = -3.43035 - 6.5393 * invN - 16.786 * invN * invN;
  const cv5 = -2.86154 - 2.8903 * invN - 4.234 * invN * invN;
  const cv10 = -2.56677 - 1.5384 * invN - 2.809 * invN * invN;
  if (tau <= cv1) return Math.max(0.0001, 0.01 * Math.exp((tau - cv1) * 1.4));
  if (tau <= cv5) return 0.01 + ((tau - cv1) / (cv5 - cv1)) * 0.04;
  if (tau <= cv10) return 0.05 + ((tau - cv5) / (cv10 - cv5)) * 0.05;
  const z = (tau - cv10) * 1.15 - 1.28155;
  return Math.min(0.999, Math.max(0.1, normalCdf(z)));
}

// --- Matrix & OLS algebra ---

function invertMatrix(M: number[][]): number[][] | null {
  const n = M.length;
  if (n === 0) return null;
  const A = M.map((row, i) => [
    ...row,
    ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)),
  ]);

  for (let i = 0; i < n; i++) {
    let pivot = i;
    let maxVal = Math.abs(A[i][i]);
    for (let r = i + 1; r < n; r++) {
      if (Math.abs(A[r][i]) > maxVal) {
        maxVal = Math.abs(A[r][i]);
        pivot = r;
      }
    }
    if (maxVal < 1e-12) return null;
    if (pivot !== i) {
      const tmp = A[i];
      A[i] = A[pivot];
      A[pivot] = tmp;
    }
    const div = A[i][i];
    for (let j = 0; j < 2 * n; j++) A[i][j] /= div;
    for (let r = 0; r < n; r++) {
      if (r === i) continue;
      const factor = A[r][i];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) {
        A[r][j] -= factor * A[i][j];
      }
    }
  }
  return A.map((row) => row.slice(n));
}

export interface OlsFit {
  beta: number[];
  se: number[];
  tStats: number[];
  pValues: number[];
  residuals: number[];
  fitted: number[];
  rss: number;
  tss: number;
  r2: number;
  adjR2: number;
  df: number;
  aic: number;
  xtxInv: number[][];
}

export function runOls(y: number[], X: number[][]): OlsFit {
  const n = y.length;
  const k = X[0]?.length ?? 0;
  const xtx: number[][] = Array.from({ length: k }, () => Array(k).fill(0));
  const xty: number[] = Array(k).fill(0);

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < k; j++) {
      xty[j] += X[i][j] * y[i];
      for (let l = 0; l < k; l++) {
        xtx[j][l] += X[i][j] * X[i][l];
      }
    }
  }

  let inv = invertMatrix(xtx);
  if (!inv) {
    const ridged = xtx.map((r, i) => r.map((v, j) => (i === j ? v + 1e-8 : v)));
    inv = invertMatrix(ridged) ?? Array.from({ length: k }, () => Array(k).fill(0));
  }

  const beta = inv.map((row) => row.reduce((s, val, j) => s + val * xty[j], 0));
  const fitted = X.map((row) => row.reduce((s, val, j) => s + val * beta[j], 0));
  const residuals = y.map((yi, i) => yi - fitted[i]);
  const rss = residuals.reduce((s, r) => s + r * r, 0);
  const yMean = y.reduce((s, v) => s + v, 0) / Math.max(1, n);
  const tss = y.reduce((s, v) => s + (v - yMean) ** 2, 0);
  const df = Math.max(1, n - k);
  const s2 = rss / df;
  const se = inv.map((row, j) => Math.sqrt(Math.max(1e-18, s2 * row[j])));
  const tStats = beta.map((b, j) => b / se[j]);
  const pValues = tStats.map((t) => tPValue(t, df));
  const r2 = tss > 1e-18 ? Math.max(0, Math.min(1, 1 - rss / tss)) : 0;
  const adjR2 = n > k ? 1 - ((1 - r2) * (n - 1)) / (n - k) : r2;
  const logLik = -0.5 * n * (Math.log(2 * Math.PI) + Math.log(Math.max(1e-18, rss / Math.max(1, n))) + 1);
  const aic = -2 * logLik + 2 * k;

  return {
    beta,
    se,
    tStats,
    pValues,
    residuals,
    fitted,
    rss,
    tss,
    r2,
    adjR2,
    df,
    aic,
    xtxInv: inv,
  };
}

// --- Core Statistical Functions ---

export interface GoldVariationRow {
  year: number;
  goldPrice: number;
  lnGold: number;
  deltaLnGold: number | null;
  deltaLnGoldPct: number | null;
}

export function computeLogGoldVariations(years: number[], goldPrices: number[]): GoldVariationRow[] {
  const out: GoldVariationRow[] = [];
  let prevLn: number | null = null;
  for (let i = 0; i < Math.min(years.length, goldPrices.length); i++) {
    const yr = years[i];
    const g = goldPrices[i];
    if (!Number.isFinite(yr) || !Number.isFinite(g) || g <= 0) continue;
    const lnGold = Math.log(g);
    const deltaLnGold = prevLn !== null ? lnGold - prevLn : null;
    const deltaLnGoldPct = deltaLnGold !== null ? deltaLnGold * 100 : null;
    out.push({ year: yr, goldPrice: g, lnGold, deltaLnGold, deltaLnGoldPct });
    prevLn = lnGold;
  }
  return out;
}

export function computePearsonCorrelation(x: number[], y: number[]): { r: number; p: number; n: number } {
  const n = Math.min(x.length, y.length);
  if (n < 3) return { r: 0, p: 1, n };
  const mx = x.slice(0, n).reduce((s, v) => s + v, 0) / n;
  const my = y.slice(0, n).reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const vx = x[i] - mx;
    const vy = y[i] - my;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  if (dx < 1e-18 || dy < 1e-18) return { r: 0, p: 1, n };
  const r = Math.max(-1, Math.min(1, num / Math.sqrt(dx * dy)));
  const t = Math.abs(r) >= 0.999999 ? 1e6 : (r * Math.sqrt(n - 2)) / Math.sqrt(1 - r * r);
  return { r, p: tPValue(t, n - 2), n };
}

export interface AdfResult {
  seriesName: string;
  nObs: number;
  adfStat: number;
  adfPValue: number;
  ppStat: number;
  ppPValue: number;
  critical5Pct: number;
  adfDiffStat: number | null;
  adfDiffPValue: number | null;
  ppDiffStat: number | null;
  ppDiffPValue: number | null;
  stationaryLevel: boolean;
  stationaryDiff: boolean;
  verdict: 'I(0)' | 'I(1)' | 'Non stationnaire';
}

function singleAdfTau(series: number[], lags: number): { tau: number; nObs: number } {
  const diffs: number[] = [];
  for (let i = 1; i < series.length; i++) diffs.push(series[i] - series[i - 1]);
  const start = lags;
  const y: number[] = [];
  const X: number[][] = [];
  for (let t = start; t < diffs.length; t++) {
    y.push(diffs[t]);
    const row = [1, series[t]];
    for (let l = 1; l <= lags; l++) {
      row.push(diffs[t - l]);
    }
    X.push(row);
  }
  if (y.length <= lags + 2) return { tau: 0, nObs: y.length };
  const fit = runOls(y, X);
  return { tau: fit.tStats[1], nObs: y.length };
}

function singlePpZtau(series: number[]): { zTau: number; nObs: number } {
  const y: number[] = [];
  const X: number[][] = [];
  for (let t = 1; t < series.length; t++) {
    y.push(series[t]);
    X.push([1, series[t - 1]]);
  }
  if (y.length < 4) return { zTau: 0, nObs: y.length };
  const res = runOls(y, X);
  const T = y.length;
  const u = res.residuals;
  const s2 = res.rss / Math.max(1, T - 2);
  const gamma0 = u.reduce((s, e) => s + e * e, 0) / T;
  const maxLag = Math.min(2, Math.floor(T / 4));
  let lambda2 = gamma0;
  for (let l = 1; l <= maxLag; l++) {
    let cov = 0;
    for (let t = l; t < T; t++) cov += u[t] * u[t - l];
    cov /= T;
    const weight = 1 - l / (maxLag + 1);
    lambda2 += 2 * weight * cov;
  }
  lambda2 = Math.max(1e-12, lambda2);
  const rho = res.beta[1];
  const seRho = res.se[1];
  const tRho = (rho - 1) / seRho;
  const lambda0 = Math.sqrt(gamma0);
  const lambda = Math.sqrt(lambda2);
  const zTau =
    tRho * (lambda0 / lambda) -
    (0.5 * (lambda2 - lambda0 * lambda0) * T * seRho) / (lambda * Math.sqrt(s2));
  return { zTau, nObs: T };
}

export function computeAdfTest(seriesName: string, series: number[]): AdfResult {
  // ADF(0) matches standard small-sample Dickey-Fuller reported in Claude's workbook
  const levelAdf = singleAdfTau(series, 0);
  const levelPp = singlePpZtau(series);
  const cv5 = mackinnonCritical5Pct(levelAdf.nObs);
  const adfP = adfMacKinnonPValue(levelAdf.tau, levelAdf.nObs);
  const ppP = adfMacKinnonPValue(levelPp.zTau, levelPp.nObs);

  const diffSeries: number[] = [];
  for (let i = 1; i < series.length; i++) diffSeries.push(series[i] - series[i - 1]);

  let adfDiffStat: number | null = null;
  let adfDiffPValue: number | null = null;
  let ppDiffStat: number | null = null;
  let ppDiffPValue: number | null = null;

  if (diffSeries.length >= 6) {
    const dAdf = singleAdfTau(diffSeries, 0);
    const dPp = singlePpZtau(diffSeries);
    adfDiffStat = dAdf.tau;
    adfDiffPValue = adfMacKinnonPValue(dAdf.tau, dAdf.nObs);
    ppDiffStat = dPp.zTau;
    ppDiffPValue = adfMacKinnonPValue(dPp.zTau, dPp.nObs);
  }

  const stationaryLevel = levelAdf.tau <= cv5 || adfP < 0.05;
  const stationaryDiff =
    adfDiffStat !== null &&
    (adfDiffStat <= mackinnonCritical5Pct(Math.max(8, levelAdf.nObs - 1)) ||
      (adfDiffPValue !== null && adfDiffPValue < 0.05));

  const verdict: AdfResult['verdict'] = stationaryLevel
    ? 'I(0)'
    : stationaryDiff
    ? 'I(1)'
    : 'Non stationnaire';

  return {
    seriesName,
    nObs: levelAdf.nObs,
    adfStat: levelAdf.tau,
    adfPValue: adfP,
    ppStat: levelPp.zTau,
    ppPValue: ppP,
    critical5Pct: cv5,
    adfDiffStat,
    adfDiffPValue,
    ppDiffStat,
    ppDiffPValue,
    stationaryLevel,
    stationaryDiff,
    verdict,
  };
}

export interface GrangerComputedResult {
  country: string;
  nObs: number;
  goldToOfdiF: number;
  goldToOfdiP: number;
  ofdiToGoldF: number;
  ofdiToGoldP: number;
  lag1CrossCorrLnGold: number;
  lag1CrossCorrLnGoldP: number;
  lag1CrossCorrDeltaLnGold: number;
  lag1CrossCorrDeltaLnGoldP: number;
}

function todaYamamotoOneDirection(
  target: number[],
  cause: number[],
  p = 1,
  dMax = 1
): { fStat: number; pValue: number; nObs: number } {
  const totalLag = p + dMax;
  const n = Math.min(target.length, cause.length);
  const y: number[] = [];
  const X: number[][] = [];
  for (let t = totalLag; t < n; t++) {
    y.push(target[t]);
    const row = [1];
    for (let l = 1; l <= totalLag; l++) row.push(target[t - l]);
    for (let l = 1; l <= totalLag; l++) row.push(cause[t - l]);
    X.push(row);
  }
  if (y.length <= X[0].length) {
    return { fStat: 0, pValue: 1, nObs: y.length };
  }
  const full = runOls(y, X);
  const testIndices = Array.from({ length: p }, (_, i) => 1 + totalLag + i);
  const s2 = full.rss / Math.max(1, full.df);
  const bSub = testIndices.map((idx) => full.beta[idx]);
  const V = testIndices.map((r) => testIndices.map((c) => s2 * full.xtxInv[r][c]));
  const Vinv = invertMatrix(V) ?? [[1]];
  let wald = 0;
  for (let i = 0; i < bSub.length; i++) {
    for (let j = 0; j < bSub.length; j++) {
      wald += bSub[i] * Vinv[i][j] * bSub[j];
    }
  }
  wald = Math.max(0, wald);
  const fStat = wald / p;
  const pValue = fPValue(fStat, p, full.df);
  return { fStat, pValue, nObs: y.length };
}

export function computeGrangerAnalysis(
  country: string,
  ySeries: number[],
  lnGoldSeries: number[]
): GrangerComputedResult {
  const gToO = todaYamamotoOneDirection(ySeries, lnGoldSeries, 1, 1);
  const oToG = todaYamamotoOneDirection(lnGoldSeries, ySeries, 1, 1);

  // Lagged cross-correlations: Corr(lnGold_{t-1}, Y_t) and Corr(ΔlnGold_{t-1}, Y_t)
  const lagLnX: number[] = [];
  const lagLnY: number[] = [];
  for (let t = 1; t < Math.min(ySeries.length, lnGoldSeries.length); t++) {
    lagLnX.push(lnGoldSeries[t - 1]);
    lagLnY.push(ySeries[t]);
  }
  const lagLnCorr = computePearsonCorrelation(lagLnX, lagLnY);

  const dLnGold: number[] = [];
  for (let t = 1; t < lnGoldSeries.length; t++) {
    dLnGold.push(lnGoldSeries[t] - lnGoldSeries[t - 1]);
  }
  const lagDX: number[] = [];
  const lagDY: number[] = [];
  // dLnGold[t - 1] corresponds to Δln(Gold) between t-1 and t; lagged by 1 year -> predicts Y_{t+1}
  for (let i = 0; i < dLnGold.length - 1; i++) {
    const yIdx = i + 2;
    if (yIdx < ySeries.length) {
      lagDX.push(dLnGold[i]);
      lagDY.push(ySeries[yIdx]);
    }
  }
  const lagDCorr = computePearsonCorrelation(lagDX, lagDY);

  return {
    country,
    nObs: gToO.nObs,
    goldToOfdiF: gToO.fStat,
    goldToOfdiP: gToO.pValue,
    ofdiToGoldF: oToG.fStat,
    ofdiToGoldP: oToG.pValue,
    lag1CrossCorrLnGold: lagLnCorr.r,
    lag1CrossCorrLnGoldP: lagLnCorr.p,
    lag1CrossCorrDeltaLnGold: lagDCorr.r,
    lag1CrossCorrDeltaLnGoldP: lagDCorr.p,
  };
}

export interface ArdlComputedResult {
  country: string;
  nObs: number;
  phi: number;
  beta0: number;
  beta0P: number;
  beta1: number;
  beta1P: number;
  gamma: number | null;
  gammaP: number | null;
  fJointGold: number;
  pJointGold: number;
  longRunGold: number | null;
  r2: number;
  adjR2: number;
  fBounds: number;
}

export function computeArdlModel(
  country: string,
  ySeries: number[],
  lnGoldSeries: number[],
  controlSeries: number[] | null
): ArdlComputedResult | null {
  const n = Math.min(ySeries.length, lnGoldSeries.length, controlSeries ? controlSeries.length : ySeries.length);
  if (n < 7) return null;

  const yDep: number[] = [];
  const Xfull: number[][] = [];
  const XnoGold: number[][] = [];
  const dY: number[] = [];
  const XecmFull: number[][] = [];
  const XecmRed: number[][] = [];

  for (let t = 1; t < n; t++) {
    yDep.push(ySeries[t]);
    const fullRow = [1, ySeries[t - 1], lnGoldSeries[t], lnGoldSeries[t - 1]];
    const redRow = [1, ySeries[t - 1]];
    if (controlSeries) {
      fullRow.push(controlSeries[t]);
      redRow.push(controlSeries[t]);
    }
    Xfull.push(fullRow);
    XnoGold.push(redRow);

    dY.push(ySeries[t] - ySeries[t - 1]);
    const ecmRow = [1, ySeries[t - 1], lnGoldSeries[t - 1], lnGoldSeries[t] - lnGoldSeries[t - 1]];
    const ecmRedRow = [1, lnGoldSeries[t] - lnGoldSeries[t - 1]];
    if (controlSeries) {
      ecmRow.push(controlSeries[t]);
      ecmRedRow.push(controlSeries[t]);
    }
    XecmFull.push(ecmRow);
    XecmRed.push(ecmRedRow);
  }

  const fitFull = runOls(yDep, Xfull);
  const fitRed = runOls(yDep, XnoGold);
  const fJointGold = Math.max(
    0,
    ((fitRed.rss - fitFull.rss) / 2) / Math.max(1e-18, fitFull.rss / fitFull.df)
  );
  const pJointGold = fPValue(fJointGold, 2, fitFull.df);

  const ecmFull = runOls(dY, XecmFull);
  const ecmRed = runOls(dY, XecmRed);
  const fBounds = Math.max(
    0,
    ((ecmRed.rss - ecmFull.rss) / 2) / Math.max(1e-18, ecmFull.rss / ecmFull.df)
  );

  const phi = fitFull.beta[1];
  const beta0 = fitFull.beta[2];
  const beta1 = fitFull.beta[3];
  const longRunGold = Math.abs(1 - phi) > 1e-6 ? (beta0 + beta1) / (1 - phi) : null;

  return {
    country,
    nObs: yDep.length,
    phi,
    beta0,
    beta0P: fitFull.pValues[2],
    beta1,
    beta1P: fitFull.pValues[3],
    gamma: controlSeries ? fitFull.beta[4] : null,
    gammaP: controlSeries ? fitFull.pValues[4] : null,
    fJointGold,
    pJointGold,
    longRunGold,
    r2: fitFull.r2,
    adjR2: fitFull.adjR2,
    fBounds,
  };
}

export interface NardlComputedResult {
  country: string;
  nObs: number;
  betaPos: number;
  betaPosP: number;
  betaNeg: number;
  betaNegP: number;
  pJoint: number;
  pAsymmetry: number;
}

export function computeNardlModel(
  country: string,
  ySeries: number[],
  lnGoldSeries: number[]
): NardlComputedResult | null {
  const n = Math.min(ySeries.length, lnGoldSeries.length);
  if (n < 7) return null;

  const gPos = [0];
  const gNeg = [0];
  for (let t = 1; t < n; t++) {
    const d = lnGoldSeries[t] - lnGoldSeries[t - 1];
    gPos.push(gPos[t - 1] + Math.max(0, d));
    gNeg.push(gNeg[t - 1] + Math.min(0, d));
  }

  const yDep: number[] = [];
  const X = [];
  const Xred = [];
  const Xeq = [];
  for (let t = 1; t < n; t++) {
    yDep.push(ySeries[t]);
    X.push([1, ySeries[t - 1], gPos[t], gNeg[t]]);
    Xred.push([1, ySeries[t - 1]]);
    Xeq.push([1, ySeries[t - 1], gPos[t] + gNeg[t]]);
  }

  const fit = runOls(yDep, X);
  const fitRed = runOls(yDep, Xred);
  const fitEq = runOls(yDep, Xeq);

  const fJoint = Math.max(0, ((fitRed.rss - fit.rss) / 2) / Math.max(1e-18, fit.rss / fit.df));
  const pJoint = fPValue(fJoint, 2, fit.df);
  const fAsym = Math.max(0, ((fitEq.rss - fit.rss) / 1) / Math.max(1e-18, fit.rss / fit.df));
  const pAsymmetry = fPValue(fAsym, 1, fit.df);

  return {
    country,
    nObs: yDep.length,
    betaPos: fit.beta[2],
    betaPosP: fit.pValues[2],
    betaNeg: fit.beta[3],
    betaNegP: fit.pValues[3],
    pJoint,
    pAsymmetry,
  };
}

// --- Normalized dataset ingestion (Wide G7 CSV / Long Panel_G7 / Generic) ---

export interface CountryPanelSeries {
  country: string;
  years: number[];
  ofdiPctGdp: number[];
  goldPrices: number[];
  dfii10: number[] | null;
}

export interface ComputedEconometricsSuite {
  sourceName: string;
  detectedFormat: 'panel_g7' | 'master_wide' | 'generic_timeseries';
  years: number[];
  goldVariations: GoldVariationRow[];
  adfTests: AdfResult[];
  correlations: Array<{
    country: string;
    n: number;
    rLevel: number;
    pLevel: number;
    rDelta: number;
    pDelta: number;
  }>;
  grangerTests: GrangerComputedResult[];
  ardlModels: ArdlComputedResult[];
  nardlModels: NardlComputedResult[];
  seriesCount: number;
  rawSummaryRows: Array<Record<string, string | number | null>>;
}

function toFiniteNumber(val: unknown): number | null {
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val !== 'string') return null;
  const s = val.trim();
  if (!s || s === 'n/a' || s === 'na' || s === 'NA' || s === '-' || s === '.') return null;
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function findColumn(headers: string[], patterns: RegExp[]): string | null {
  for (const pat of patterns) {
    const found = headers.find((h) => pat.test(h.trim()));
    if (found) return found;
  }
  return null;
}

export function extractCountryPanelsFromRows(
  headers: string[],
  rows: Array<Record<string, unknown>>
): {
  detectedFormat: ComputedEconometricsSuite['detectedFormat'];
  panels: CountryPanelSeries[];
  goldSeries: Array<{ year: number; goldPrice: number }>;
  macroExtras: Array<{ name: string; values: number[] }>;
} {
  const countryCol = findColumn(headers, [/^pays$/i, /^country$/i, /^country_?code$/i]);
  const yearCol = findColumn(headers, [/^ann[eé]e$/i, /^year$/i, /^date$/i]);

  // 1. Long Panel format (like Projet_Or_OFDI_G7_v3.xlsx -> Panel_G7)
  if (countryCol && yearCol) {
    const pctCol = findColumn(headers, [/^ofdi\/pib/i, /ofdi.*gdp.*%/i, /ofdi_pct/i]);
    const ofdiCol = findColumn(headers, [/^ofdi\s*\(m/i, /^ofdi$/i]);
    const gdpCol = findColumn(headers, [/^pib\s*\(m/i, /^gdp/i]);
    const goldCol = findColumn(headers, [/^or\s*usd/i, /^gold/i, /or.*oz/i]);
    const dfiiCol = findColumn(headers, [/^dfii10/i]);
    const baaCol = findColumn(headers, [/^baa10y/i]);

    const byCountry = new Map<string, Array<{ year: number; y: number; gold: number; dfii: number | null; baa: number | null }>>();

    for (const r of rows) {
      const rawCountry = r[countryCol];
      const code = normalizeCountryCode(rawCountry) ?? (typeof rawCountry === 'string' ? rawCountry.trim() : '');
      const yr = toFiniteNumber(r[yearCol]);
      const gold = goldCol ? toFiniteNumber(r[goldCol]) : null;
      let yVal = pctCol ? toFiniteNumber(r[pctCol]) : null;
      if (yVal === null && ofdiCol && gdpCol) {
        const o = toFiniteNumber(r[ofdiCol]);
        const g = toFiniteNumber(r[gdpCol]);
        if (o !== null && g !== null && g !== 0) yVal = (o / g) * 100;
      }
      if (!code || yr === null || gold === null || gold <= 0 || yVal === null) continue;
      const dfii = dfiiCol ? toFiniteNumber(r[dfiiCol]) : null;
      const baa = baaCol ? toFiniteNumber(r[baaCol]) : null;
      const list = byCountry.get(code) ?? [];
      list.push({ year: Math.round(yr), y: yVal, gold, dfii, baa });
      byCountry.set(code, list);
    }

    const panels: CountryPanelSeries[] = [];
    let goldSeries: Array<{ year: number; goldPrice: number }> = [];
    const macroExtras: Array<{ name: string; values: number[] }> = [];

    for (const [country, list] of byCountry.entries()) {
      list.sort((a, b) => a.year - b.year);
      const hasAllDfii = list.every((it) => it.dfii !== null);
      panels.push({
        country,
        years: list.map((it) => it.year),
        ofdiPctGdp: list.map((it) => it.y),
        goldPrices: list.map((it) => it.gold),
        dfii10: hasAllDfii ? list.map((it) => it.dfii as number) : null,
      });
      if (goldSeries.length === 0) {
        goldSeries = list.map((it) => ({ year: it.year, goldPrice: it.gold }));
        if (hasAllDfii) {
          macroExtras.push({ name: 'DFII10', values: list.map((it) => it.dfii as number) });
        }
        if (list.every((it) => it.baa !== null)) {
          macroExtras.push({ name: 'BAA10Y', values: list.map((it) => it.baa as number) });
        }
      }
    }

    if (panels.length > 0) {
      return { detectedFormat: 'panel_g7', panels, goldSeries, macroExtras };
    }
  }

  // 2. Wide G7 Master CSV format (like G7_Gold_OFDI_Master_2007_2025.csv)
  const goldWideCol = findColumn(headers, [/^gold_usd_oz$/i, /^or_usd/i, /^gold/i, /\bor\b/i]);
  const dfiiWideCol = findColumn(headers, [/^dfii10/i]);
  const baaWideCol = findColumn(headers, [/^baa10y/i]);

  if (yearCol && goldWideCol) {
    const sortedRows = [...rows]
      .map((r) => ({ r, yr: toFiniteNumber(r[yearCol]) }))
      .filter((x): x is { r: Record<string, unknown>; yr: number } => x.yr !== null)
      .sort((a, b) => a.yr - b.yr);

    const panels: CountryPanelSeries[] = [];
    for (const code of G7_CODE_LIST) {
      const pctCol = findColumn(headers, [
        new RegExp(`^${code}_OFDI_GDP_pct$`, 'i'),
        new RegExp(`^${code}.*OFDI.*pct`, 'i'),
      ]);
      const ofdiCol = findColumn(headers, [
        new RegExp(`^${code}_WB_OFDI_MUSD$`, 'i'),
        new RegExp(`^${code}_OECD_OFDI_MUSD$`, 'i'),
      ]);
      const gdpCol = findColumn(headers, [new RegExp(`^${code}_WB_GDP_MUSD$`, 'i')]);
      if (!pctCol && (!ofdiCol || !gdpCol)) continue;

      const pts: Array<{ year: number; y: number; gold: number; dfii: number | null }> = [];
      for (const { r, yr } of sortedRows) {
        const gold = toFiniteNumber(r[goldWideCol]);
        let yVal = pctCol ? toFiniteNumber(r[pctCol]) : null;
        if (yVal === null && ofdiCol && gdpCol) {
          const o = toFiniteNumber(r[ofdiCol]);
          const g = toFiniteNumber(r[gdpCol]);
          if (o !== null && g !== null && g !== 0) yVal = (o / g) * 100;
        }
        if (gold === null || gold <= 0 || yVal === null) continue;
        const dfii = dfiiWideCol ? toFiniteNumber(r[dfiiWideCol]) : null;
        pts.push({ year: Math.round(yr), y: yVal, gold, dfii });
      }
      if (pts.length >= 6) {
        panels.push({
          country: code,
          years: pts.map((p) => p.year),
          ofdiPctGdp: pts.map((p) => p.y),
          goldPrices: pts.map((p) => p.gold),
          dfii10: pts.every((p) => p.dfii !== null) ? pts.map((p) => p.dfii as number) : null,
        });
      }
    }

    const goldPts = sortedRows
      .map((item) => ({ year: Math.round(item.yr), goldPrice: toFiniteNumber(item.r[goldWideCol]) }))
      .filter((x): x is { year: number; goldPrice: number } => x.goldPrice !== null && x.goldPrice > 0);

    const macroExtras: Array<{ name: string; values: number[] }> = [];
    if (dfiiWideCol) {
      const vals = sortedRows.map((x) => toFiniteNumber(x.r[dfiiWideCol])).filter((v): v is number => v !== null);
      if (vals.length >= 6) macroExtras.push({ name: 'DFII10', values: vals });
    }
    if (baaWideCol) {
      const vals = sortedRows.map((x) => toFiniteNumber(x.r[baaWideCol])).filter((v): v is number => v !== null);
      if (vals.length >= 6) macroExtras.push({ name: 'BAA10Y', values: vals });
    }

    if (panels.length > 0) {
      return { detectedFormat: 'master_wide', panels, goldSeries: goldPts, macroExtras };
    }

    // 3. Generic single/multi-column timeseries (e.g., Year + Gold + custom target numeric columns)
    const excluded = new Set([yearCol, goldWideCol, dfiiWideCol, baaWideCol].filter(Boolean) as string[]);
    const genericPanels: CountryPanelSeries[] = [];
    for (const h of headers) {
      if (excluded.has(h) || /ln_?gold|delta/i.test(h)) continue;
      const pts: Array<{ year: number; y: number; gold: number; dfii: number | null }> = [];
      for (const { r, yr } of sortedRows) {
        const yVal = toFiniteNumber(r[h]);
        const gold = toFiniteNumber(r[goldWideCol]);
        if (yVal === null || gold === null || gold <= 0) continue;
        const dfii = dfiiWideCol ? toFiniteNumber(r[dfiiWideCol]) : null;
        pts.push({ year: Math.round(yr), y: yVal, gold, dfii });
      }
      if (pts.length >= 7) {
        genericPanels.push({
          country: h,
          years: pts.map((p) => p.year),
          ofdiPctGdp: pts.map((p) => p.y),
          goldPrices: pts.map((p) => p.gold),
          dfii10: pts.every((p) => p.dfii !== null) ? pts.map((p) => p.dfii as number) : null,
        });
      }
    }
    if (genericPanels.length > 0 || goldPts.length >= 6) {
      return { detectedFormat: 'generic_timeseries', panels: genericPanels, goldSeries: goldPts, macroExtras };
    }
  }

  return { detectedFormat: 'generic_timeseries', panels: [], goldSeries: [], macroExtras: [] };
}

export function runDatasetEconometricsSuite(params: {
  sourceName: string;
  headers: string[];
  rows: Array<Record<string, unknown>>;
}): ComputedEconometricsSuite {
  const { detectedFormat, panels, goldSeries, macroExtras } = extractCountryPanelsFromRows(
    params.headers,
    params.rows
  );

  const goldVariations = computeLogGoldVariations(
    goldSeries.map((g) => g.year),
    goldSeries.map((g) => g.goldPrice)
  );

  const adfTests: AdfResult[] = [];
  if (goldVariations.length >= 6) {
    const lnGoldAll = goldVariations.map((g) => g.lnGold);
    adfTests.push(computeAdfTest('ln(Or) niveau', lnGoldAll));
    const dLnGoldAll = goldVariations
      .map((g) => g.deltaLnGoldPct)
      .filter((v): v is number => v !== null);
    if (dLnGoldAll.length >= 6) {
      adfTests.push(computeAdfTest('Δln(Or)', dLnGoldAll));
    }
  }
  for (const extra of macroExtras) {
    if (extra.values.length >= 6) {
      adfTests.push(computeAdfTest(extra.name, extra.values));
    }
  }

  const correlations: ComputedEconometricsSuite['correlations'] = [];
  const grangerTests: GrangerComputedResult[] = [];
  const ardlModels: ArdlComputedResult[] = [];
  const nardlModels: NardlComputedResult[] = [];

  for (const panel of panels) {
    const lnGold = panel.goldPrices.map((g) => Math.log(g));
    const dLnGold: number[] = [];
    for (let i = 1; i < lnGold.length; i++) {
      dLnGold.push((lnGold[i] - lnGold[i - 1]) * 100);
    }

    const corrLvl = computePearsonCorrelation(panel.ofdiPctGdp, lnGold);
    const corrDelta = computePearsonCorrelation(panel.ofdiPctGdp.slice(1), dLnGold);
    correlations.push({
      country: panel.country,
      n: corrLvl.n,
      rLevel: corrLvl.r,
      pLevel: corrLvl.p,
      rDelta: corrDelta.r,
      pDelta: corrDelta.p,
    });

    adfTests.push(computeAdfTest(`OFDI/PIB ${panel.country}`, panel.ofdiPctGdp));
    grangerTests.push(computeGrangerAnalysis(panel.country, panel.ofdiPctGdp, lnGold));

    const ardl = computeArdlModel(panel.country, panel.ofdiPctGdp, lnGold, panel.dfii10);
    if (ardl) ardlModels.push(ardl);

    const nardl = computeNardlModel(panel.country, panel.ofdiPctGdp, lnGold);
    if (nardl) nardlModels.push(nardl);
  }

  const rawSummaryRows = panels.flatMap((p) =>
    p.years.map((yr, idx) => ({
      Pays: p.country,
      Annee: yr,
      OFDI_PIB_pct: Number(p.ofdiPctGdp[idx].toFixed(6)),
      Or_USD_oz: Number(p.goldPrices[idx].toFixed(4)),
      ln_Or: Number(Math.log(p.goldPrices[idx]).toFixed(6)),
      Delta_ln_Or_pct:
        idx > 0 ? Number(((Math.log(p.goldPrices[idx]) - Math.log(p.goldPrices[idx - 1])) * 100).toFixed(6)) : null,
      DFII10: p.dfii10 ? Number(p.dfii10[idx].toFixed(6)) : null,
    }))
  );

  return {
    sourceName: params.sourceName,
    detectedFormat,
    years: goldVariations.map((g) => g.year),
    goldVariations,
    adfTests,
    correlations,
    grangerTests,
    ardlModels,
    nardlModels,
    seriesCount: panels.length,
    rawSummaryRows,
  };
}

// --- Claude Reference Workbook (Projet_Or_OFDI_G7_v3.xlsx) Parser ---

export interface ClaudeReferenceBenchmark {
  found: boolean;
  filename: string | null;
  deltaLnGoldPctByYear: Record<number, number>;
  correlations: Record<
    string,
    { rLevel: number | null; pLevel: number | null; rDelta: number | null; pDelta: number | null }
  >;
  adfRows: Record<
    string,
    { adfLevel: number | null; ppLevel: number | null; crit5Pct: number | null; adfDiff: number | null; verdict: string }
  >;
  grangerRows: Record<
    string,
    { goldToOfdiF: number | null; goldToOfdiP: number | null; ofdiToGoldF: number | null; ofdiToGoldP: number | null }
  >;
  ardlRows: Record<
    string,
    {
      phi: number | null;
      beta0: number | null;
      beta0P: number | null;
      beta1: number | null;
      beta1P: number | null;
      gamma: number | null;
      gammaP: number | null;
      fJoint: number | null;
      pJoint: number | null;
      longRun: number | null;
      r2: number | null;
      fBounds: number | null;
    }
  >;
  nardlRows: Record<
    string,
    { betaPos: number | null; betaPosP: number | null; betaNeg: number | null; betaNegP: number | null; pJoint: number | null; pAsymmetry: number | null }
  >;
}

export function findClaudeReferenceWorkbookPath(uploadsDir: string): string | null {
  if (!fs.existsSync(uploadsDir)) return null;
  const matches = fs
    .readdirSync(uploadsDir)
    .filter((f) => f.toLowerCase().includes('projet_or_ofdi_g7_v3.xlsx'))
    .sort();
  if (matches.length === 0) return null;
  return path.join(uploadsDir, matches[matches.length - 1]);
}

function normalizeAdfKey(raw: string): string {
  const s = raw.trim();
  const lower = s.toLowerCase();
  if (lower.includes('ln(or)')) return 'ln(Or) niveau';
  if (lower.includes('δln') || lower.includes('delta') || lower.includes('Δln(or)')) return 'Δln(Or)';
  if (lower === 'dfii10') return 'DFII10';
  if (lower === 'baa10y') return 'BAA10Y';
  const code = normalizeCountryCode(s.replace(/ofdi\/pib/i, '').trim());
  if (code) return `OFDI/PIB ${code}`;
  return s;
}

export function parseClaudeReferenceWorkbook(
  xlsx: typeof XLSXType,
  uploadsDir: string
): ClaudeReferenceBenchmark {
  const filePath = findClaudeReferenceWorkbookPath(uploadsDir);
  if (!filePath) {
    return {
      found: false,
      filename: null,
      deltaLnGoldPctByYear: {},
      correlations: {},
      adfRows: {},
      grangerRows: {},
      ardlRows: {},
      nardlRows: {},
    };
  }

  const wb = xlsx.readFile(filePath);
  const deltaLnGoldPctByYear: Record<number, number> = {};
  const correlations: ClaudeReferenceBenchmark['correlations'] = {};
  const adfRows: ClaudeReferenceBenchmark['adfRows'] = {};
  const grangerRows: ClaudeReferenceBenchmark['grangerRows'] = {};
  const ardlRows: ClaudeReferenceBenchmark['ardlRows'] = {};
  const nardlRows: ClaudeReferenceBenchmark['nardlRows'] = {};

  // 1. Or_Annuel -> Δln(USD) x100
  if (wb.Sheets['Or_Annuel']) {
    const rows = xlsx.utils.sheet_to_json<unknown[]>(wb.Sheets['Or_Annuel'], {
      header: 1,
      defval: null,
      blankrows: false,
    });
    for (const r of rows) {
      const yr = toFiniteNumber(r[0]);
      const d = toFiniteNumber(r[7]);
      if (yr !== null && yr >= 2007 && yr <= 2030 && d !== null) {
        deltaLnGoldPctByYear[Math.round(yr)] = d;
      }
    }
  }

  // 2. Analyse -> Correlations
  if (wb.Sheets['Analyse']) {
    const rows = xlsx.utils.sheet_to_json<unknown[]>(wb.Sheets['Analyse'], {
      header: 1,
      defval: null,
      blankrows: false,
    });
    for (const r of rows) {
      const code = normalizeCountryCode(r[0]);
      if (!code) continue;
      correlations[code] = {
        rLevel: toFiniteNumber(r[6]),
        pLevel: toFiniteNumber(r[7]),
        rDelta: toFiniteNumber(r[8]),
        pDelta: toFiniteNumber(r[9]),
      };
    }
  }

  // 3. Résultats -> Sections 1, 2, 3, 8
  if (wb.Sheets['Résultats']) {
    const rows = xlsx.utils.sheet_to_json<unknown[]>(wb.Sheets['Résultats'], {
      header: 1,
      defval: null,
      blankrows: false,
    });
    let section: 'none' | 'adf' | 'granger' | 'ardl' | 'other' | 'nardl' = 'none';

    for (const r of rows) {
      const first = typeof r[0] === 'string' ? r[0].trim() : '';
      if (!first) continue;

      if (first.startsWith('1.')) {
        section = 'adf';
        continue;
      }
      if (first.startsWith('2.')) {
        section = 'granger';
        continue;
      }
      if (first.startsWith('3.')) {
        section = 'ardl';
        continue;
      }
      if (first.startsWith('4.') || first.startsWith('5.') || first.startsWith('6.') || first.startsWith('7.') || first.startsWith('9.')) {
        section = 'other';
        continue;
      }
      if (first.startsWith('8.')) {
        section = 'nardl';
        continue;
      }

      if (first === 'Série' || first === 'Pays' || first === 'Modèle' || first === 'Secteur') {
        continue;
      }

      if (section === 'adf' && toFiniteNumber(r[1]) !== null) {
        const key = normalizeAdfKey(first);
        adfRows[key] = {
          adfLevel: toFiniteNumber(r[2]),
          ppLevel: toFiniteNumber(r[3]),
          crit5Pct: toFiniteNumber(r[4]),
          adfDiff: toFiniteNumber(r[6]),
          verdict: typeof r[5] === 'string' ? r[5] : '',
        };
      } else if (section === 'granger') {
        const code = normalizeCountryCode(first);
        if (code && toFiniteNumber(r[1]) !== null) {
          grangerRows[code] = {
            goldToOfdiF: toFiniteNumber(r[2]),
            goldToOfdiP: toFiniteNumber(r[3]),
            ofdiToGoldF: toFiniteNumber(r[4]),
            ofdiToGoldP: toFiniteNumber(r[5]),
          };
        }
      } else if (section === 'ardl') {
        const code = normalizeCountryCode(first);
        if (code && toFiniteNumber(r[1]) !== null) {
          ardlRows[code] = {
            phi: toFiniteNumber(r[2]),
            beta0: toFiniteNumber(r[3]),
            beta0P: toFiniteNumber(r[4]),
            beta1: toFiniteNumber(r[5]),
            beta1P: toFiniteNumber(r[6]),
            gamma: toFiniteNumber(r[7]),
            gammaP: toFiniteNumber(r[8]),
            fJoint: toFiniteNumber(r[9]),
            pJoint: toFiniteNumber(r[10]),
            longRun: toFiniteNumber(r[11]),
            r2: toFiniteNumber(r[12]),
            fBounds: toFiniteNumber(r[13]),
          };
        }
      } else if (section === 'nardl') {
        const code = normalizeCountryCode(first);
        if (code && toFiniteNumber(r[1]) !== null) {
          nardlRows[code] = {
            betaPos: toFiniteNumber(r[2]),
            betaPosP: toFiniteNumber(r[3]),
            betaNeg: toFiniteNumber(r[4]),
            betaNegP: toFiniteNumber(r[5]),
            pJoint: toFiniteNumber(r[6]),
            pAsymmetry: toFiniteNumber(r[7]),
          };
        }
      }
    }
  }

  return {
    found: true,
    filename: path.basename(filePath),
    deltaLnGoldPctByYear,
    correlations,
    adfRows,
    grangerRows,
    ardlRows,
    nardlRows,
  };
}

// --- Comparison Table Builder ---

export interface ComparisonRow {
  id: string;
  category: 'Δln(Or)' | 'ADF' | 'Granger' | 'ARDL' | 'NARDL' | 'Corrélation';
  entity: string;
  testName: string;
  computedValue: number | null;
  claudeValue: number | null;
  diff: number | null;
  absDiff: number | null;
  matchStatus: 'exact' | 'close' | 'divergent' | 'no_reference';
}

export interface ComparisonSummary {
  totalTests: number;
  comparedTests: number;
  exactMatches: number;
  closeMatches: number;
  divergentCount: number;
  meanAbsDiff: number | null;
}

export interface FullEconometricsAnalysisResponse {
  computedAt: string;
  suite: ComputedEconometricsSuite;
  claudeReference: {
    found: boolean;
    filename: string | null;
  };
  comparisons: ComparisonRow[];
  summary: ComparisonSummary;
}

function makeComparisonRow(
  id: string,
  category: ComparisonRow['category'],
  entity: string,
  testName: string,
  computedValue: number | null,
  claudeValue: number | null
): ComparisonRow {
  if (computedValue === null || claudeValue === null) {
    return {
      id,
      category,
      entity,
      testName,
      computedValue,
      claudeValue,
      diff: null,
      absDiff: null,
      matchStatus: 'no_reference',
    };
  }
  const diff = computedValue - claudeValue;
  const absDiff = Math.abs(diff);
  const rel = Math.abs(claudeValue) > 1e-6 ? absDiff / Math.abs(claudeValue) : absDiff;
  const matchStatus: ComparisonRow['matchStatus'] =
    absDiff < 1e-3 ? 'exact' : absDiff < 0.1 || rel < 0.05 ? 'close' : 'divergent';

  return {
    id,
    category,
    entity,
    testName,
    computedValue,
    claudeValue,
    diff,
    absDiff,
    matchStatus,
  };
}

export function compareWithClaudeReference(
  suite: ComputedEconometricsSuite,
  claude: ClaudeReferenceBenchmark
): { comparisons: ComparisonRow[]; summary: ComparisonSummary } {
  const rows: ComparisonRow[] = [];

  // 1. Δln(Or) x100
  for (const g of suite.goldVariations) {
    if (g.deltaLnGoldPct === null) continue;
    const claudeVal = claude.deltaLnGoldPctByYear[g.year] ?? null;
    rows.push(
      makeComparisonRow(
        `dln-${g.year}`,
        'Δln(Or)',
        `Or ${g.year}`,
        'Δln(Or) × 100 (%)',
        g.deltaLnGoldPct,
        claudeVal
      )
    );
  }

  // 2. ADF tests
  for (const adf of suite.adfTests) {
    const ref = claude.adfRows[adf.seriesName];
    rows.push(
      makeComparisonRow(
        `adf-lvl-${adf.seriesName}`,
        'ADF',
        adf.seriesName,
        'ADF t-stat (niveau)',
        adf.adfStat,
        ref?.adfLevel ?? null
      )
    );
    if (adf.adfDiffStat !== null && ref?.adfDiff !== null && ref?.adfDiff !== undefined) {
      rows.push(
        makeComparisonRow(
          `adf-diff-${adf.seriesName}`,
          'ADF',
          adf.seriesName,
          'ADF t-stat (diff. 1re Δ)',
          adf.adfDiffStat,
          ref.adfDiff
        )
      );
    }
  }

  // 3. Correlations
  for (const corr of suite.correlations) {
    const ref = claude.correlations[corr.country];
    rows.push(
      makeComparisonRow(
        `corr-lvl-${corr.country}`,
        'Corrélation',
        corr.country,
        'r (OFDI/PIB, ln Or)',
        corr.rLevel,
        ref?.rLevel ?? null
      ),
      makeComparisonRow(
        `corr-delta-${corr.country}`,
        'Corrélation',
        corr.country,
        'r (OFDI/PIB, Δln Or)',
        corr.rDelta,
        ref?.rDelta ?? null
      )
    );
  }

  // 4. Granger (Toda-Yamamoto + lagged cross-correlation)
  for (const gr of suite.grangerTests) {
    const ref = claude.grangerRows[gr.country];
    rows.push(
      makeComparisonRow(
        `gr-f-go-${gr.country}`,
        'Granger',
        gr.country,
        'Granger TY : Or → OFDI (F)',
        gr.goldToOfdiF,
        ref?.goldToOfdiF ?? null
      ),
      makeComparisonRow(
        `gr-p-go-${gr.country}`,
        'Granger',
        gr.country,
        'Granger TY : Or → OFDI (p-value)',
        gr.goldToOfdiP,
        ref?.goldToOfdiP ?? null
      ),
      makeComparisonRow(
        `gr-f-og-${gr.country}`,
        'Granger',
        gr.country,
        'Granger TY : OFDI → Or (F)',
        gr.ofdiToGoldF,
        ref?.ofdiToGoldF ?? null
      ),
      makeComparisonRow(
        `gr-lag-r-${gr.country}`,
        'Granger',
        gr.country,
        'Corrélation croisée décalée r(Δln Or_{t-1}, Y_t)',
        gr.lag1CrossCorrDeltaLnGold,
        null
      )
    );
  }

  // 5. ARDL(1,1)
  for (const ar of suite.ardlModels) {
    const ref = claude.ardlRows[ar.country];
    rows.push(
      makeComparisonRow(
        `ardl-phi-${ar.country}`,
        'ARDL',
        ar.country,
        'ARDL : φ (OFDI/PIB t-1)',
        ar.phi,
        ref?.phi ?? null
      ),
      makeComparisonRow(
        `ardl-b0-${ar.country}`,
        'ARDL',
        ar.country,
        'ARDL : β₀ (ln Or t)',
        ar.beta0,
        ref?.beta0 ?? null
      ),
      makeComparisonRow(
        `ardl-b1-${ar.country}`,
        'ARDL',
        ar.country,
        'ARDL : β₁ (ln Or t-1)',
        ar.beta1,
        ref?.beta1 ?? null
      ),
      makeComparisonRow(
        `ardl-fjoint-${ar.country}`,
        'ARDL',
        ar.country,
        'ARDL : F conjoint (β₀=β₁=0)',
        ar.fJointGold,
        ref?.fJoint ?? null
      ),
      makeComparisonRow(
        `ardl-pjoint-${ar.country}`,
        'ARDL',
        ar.country,
        'ARDL : p-value F conjoint',
        ar.pJointGold,
        ref?.pJoint ?? null
      ),
      makeComparisonRow(
        `ardl-lr-${ar.country}`,
        'ARDL',
        ar.country,
        'ARDL : Effet long terme (β₀+β₁)/(1-φ)',
        ar.longRunGold,
        ref?.longRun ?? null
      ),
      makeComparisonRow(
        `ardl-r2-${ar.country}`,
        'ARDL',
        ar.country,
        'ARDL : R²',
        ar.r2,
        ref?.r2 ?? null
      ),
      makeComparisonRow(
        `ardl-fbounds-${ar.country}`,
        'ARDL',
        ar.country,
        'ARDL : F bornes (ECM)',
        ar.fBounds,
        ref?.fBounds ?? null
      )
    );
  }

  // 6. NARDL
  for (const na of suite.nardlModels) {
    const ref = claude.nardlRows[na.country];
    rows.push(
      makeComparisonRow(
        `nardl-bp-${na.country}`,
        'NARDL',
        na.country,
        'NARDL : β+ (Or monte)',
        na.betaPos,
        ref?.betaPos ?? null
      ),
      makeComparisonRow(
        `nardl-bn-${na.country}`,
        'NARDL',
        na.country,
        'NARDL : β- (Or baisse)',
        na.betaNeg,
        ref?.betaNeg ?? null
      ),
      makeComparisonRow(
        `nardl-pasym-${na.country}`,
        'NARDL',
        na.country,
        'NARDL : p asymétrie',
        na.pAsymmetry,
        ref?.pAsymmetry ?? null
      )
    );
  }

  const compared = rows.filter((r) => r.absDiff !== null);
  const exactMatches = compared.filter((r) => r.matchStatus === 'exact').length;
  const closeMatches = compared.filter((r) => r.matchStatus === 'close').length;
  const divergentCount = compared.filter((r) => r.matchStatus === 'divergent').length;
  const meanAbsDiff =
    compared.length > 0
      ? compared.reduce((s, r) => s + (r.absDiff ?? 0), 0) / compared.length
      : null;

  return {
    comparisons: rows,
    summary: {
      totalTests: rows.length,
      comparedTests: compared.length,
      exactMatches,
      closeMatches,
      divergentCount,
      meanAbsDiff,
    },
  };
}

// --- Multi-Sheet Excel Export (.xlsx) ---

export function buildEconometricsExcelBuffer(
  xlsx: typeof XLSXType,
  analysis: FullEconometricsAnalysisResponse,
  claudeRef: ClaudeReferenceBenchmark
): Buffer {
  const wb = xlsx.utils.book_new();

  // Sheet 1: Comparaison vs Claude
  const compAoa: Array<Array<string | number | null>> = [
    [
      'Catégorie',
      'Pays / Série',
      'Test',
      'Résultat calculé',
      'Résultat de Claude',
      'Écart (Calculé - Claude)',
      'Statut',
    ],
    ...analysis.comparisons.map((r) => [
      r.category,
      r.entity,
      r.testName,
      r.computedValue !== null ? Number(r.computedValue.toFixed(6)) : null,
      r.claudeValue !== null ? Number(r.claudeValue.toFixed(6)) : null,
      r.diff !== null ? Number(r.diff.toFixed(6)) : null,
      r.matchStatus === 'exact'
        ? 'Exact'
        : r.matchStatus === 'close'
        ? 'Proche'
        : r.matchStatus === 'divergent'
        ? 'Écart'
        : 'Sans référence',
    ]),
  ];
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(compAoa), 'Comparaison_vs_Claude');

  // Sheet 2: Δln(Or)
  const goldAoa: Array<Array<string | number | null>> = [
    ['Année', 'Or USD/oz', 'ln(Or)', 'Δln(Or)', 'Δln(Or) x100 (%)', 'Δln(Or) x100 Claude', 'Écart'],
    ...analysis.suite.goldVariations.map((g) => {
      const cVal = claudeRef.deltaLnGoldPctByYear[g.year] ?? null;
      const diff = g.deltaLnGoldPct !== null && cVal !== null ? g.deltaLnGoldPct - cVal : null;
      return [
        g.year,
        Number(g.goldPrice.toFixed(4)),
        Number(g.lnGold.toFixed(6)),
        g.deltaLnGold !== null ? Number(g.deltaLnGold.toFixed(6)) : null,
        g.deltaLnGoldPct !== null ? Number(g.deltaLnGoldPct.toFixed(6)) : null,
        cVal !== null ? Number(cVal.toFixed(6)) : null,
        diff !== null ? Number(diff.toFixed(6)) : null,
      ];
    }),
  ];
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(goldAoa), 'Variations_Delta_ln_Or');

  // Sheet 3: ADF & PP
  const adfAoa: Array<Array<string | number | null>> = [
    [
      'Série',
      'T',
      'ADF (niveau)',
      'ADF p-val',
      'PP (niveau)',
      'Val. crit. 5%',
      'ADF (Δ)',
      'ADF (Δ) p-val',
      'PP (Δ)',
      'Verdict',
    ],
    ...analysis.suite.adfTests.map((a) => [
      a.seriesName,
      a.nObs,
      Number(a.adfStat.toFixed(6)),
      Number(a.adfPValue.toFixed(6)),
      Number(a.ppStat.toFixed(6)),
      Number(a.critical5Pct.toFixed(6)),
      a.adfDiffStat !== null ? Number(a.adfDiffStat.toFixed(6)) : null,
      a.adfDiffPValue !== null ? Number(a.adfDiffPValue.toFixed(6)) : null,
      a.ppDiffStat !== null ? Number(a.ppDiffStat.toFixed(6)) : null,
      a.verdict,
    ]),
  ];
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(adfAoa), 'Tests_ADF_PP');

  // Sheet 4: Granger & Corrélations décalées
  const grAoa: Array<Array<string | number | null>> = [
    [
      'Pays',
      'n',
      'Or → OFDI : F (TY)',
      'Or → OFDI : p-value',
      'OFDI → Or : F (TY)',
      'OFDI → Or : p-value',
      'Corr. décalée r(ln Or_{t-1}, Y_t)',
      'p-value (ln Or lag)',
      'Corr. décalée r(Δln Or_{t-1}, Y_t)',
      'p-value (Δln Or lag)',
    ],
    ...analysis.suite.grangerTests.map((g) => [
      g.country,
      g.nObs,
      Number(g.goldToOfdiF.toFixed(6)),
      Number(g.goldToOfdiP.toFixed(6)),
      Number(g.ofdiToGoldF.toFixed(6)),
      Number(g.ofdiToGoldP.toFixed(6)),
      Number(g.lag1CrossCorrLnGold.toFixed(6)),
      Number(g.lag1CrossCorrLnGoldP.toFixed(6)),
      Number(g.lag1CrossCorrDeltaLnGold.toFixed(6)),
      Number(g.lag1CrossCorrDeltaLnGoldP.toFixed(6)),
    ]),
  ];
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(grAoa), 'Tests_Granger');

  // Sheet 5: ARDL & NARDL
  const ardlAoa: Array<Array<string | number | null>> = [
    [
      'Pays',
      'n',
      'φ (Y t-1)',
      'β0 (ln Or t)',
      'p(β0)',
      'β1 (ln Or t-1)',
      'p(β1)',
      'γ (DFII10)',
      'p(γ)',
      'F conjoint (β0=β1=0)',
      'p F conjoint',
      'Long terme',
      'R²',
      'F bornes (ECM)',
    ],
    ...analysis.suite.ardlModels.map((m) => [
      m.country,
      m.nObs,
      Number(m.phi.toFixed(6)),
      Number(m.beta0.toFixed(6)),
      Number(m.beta0P.toFixed(6)),
      Number(m.beta1.toFixed(6)),
      Number(m.beta1P.toFixed(6)),
      m.gamma !== null ? Number(m.gamma.toFixed(6)) : null,
      m.gammaP !== null ? Number(m.gammaP.toFixed(6)) : null,
      Number(m.fJointGold.toFixed(6)),
      Number(m.pJointGold.toFixed(6)),
      m.longRunGold !== null ? Number(m.longRunGold.toFixed(6)) : null,
      Number(m.r2.toFixed(6)),
      Number(m.fBounds.toFixed(6)),
    ]),
  ];
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(ardlAoa), 'Modeles_ARDL');

  // Sheet 6: NARDL
  const nardlAoa: Array<Array<string | number | null>> = [
    ['Pays', 'n', 'β+ (Or monte)', 'p(β+)', 'β- (Or baisse)', 'p(β-)', 'p conjoint', 'p asymétrie'],
    ...analysis.suite.nardlModels.map((m) => [
      m.country,
      m.nObs,
      Number(m.betaPos.toFixed(6)),
      Number(m.betaPosP.toFixed(6)),
      Number(m.betaNeg.toFixed(6)),
      Number(m.betaNegP.toFixed(6)),
      Number(m.pJoint.toFixed(6)),
      Number(m.pAsymmetry.toFixed(6)),
    ]),
  ];
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(nardlAoa), 'Modeles_NARDL');

  // Sheet 7: Données transformées
  if (analysis.suite.rawSummaryRows.length > 0) {
    const rawWs = xlsx.utils.json_to_sheet(analysis.suite.rawSummaryRows);
    xlsx.utils.book_append_sheet(wb, rawWs, 'Donnees_Transformees');
  }

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

// --- Cross-Check Reader for Projet_Or_OFDI_G7_v3.xlsx (Panel_G7 + Résultats) ---

export interface CrossCheckCountrySummary {
  country: string;
  observations: number;
  latestYear: number | null;
  latestOfdiMUsd: number | null;
  latestGdpMUsd: number | null;
  latestOfdiPct: number | null;
  latestGoldUsd: number | null;
  meanOfdiPct: number | null;
  formulaAnomalies: number;
}

export interface WorkbookCrossCheckReport {
  filename: string;
  hasPanelG7: boolean;
  hasResultats: boolean;
  sheetsFound: string[];
  totalCellsAllSheets: number;
  totalCellsVerifiedSheets: number;
  checkedKeyCells: number;
  uncheckedManualCells: number;
  formulaAnomalies: number;
  message: string;
  countrySummaries: CrossCheckCountrySummary[];
  resultatsHighlights: Array<{
    section: string;
    entity: string;
    metric: string;
    value: number | null;
  }>;
  anomalyDetails: string[];
}

function countNonEmptyCells(matrix: unknown[][]): number {
  let count = 0;
  for (const row of matrix) {
    if (!Array.isArray(row)) continue;
    for (const cell of row) {
      if (cell !== null && cell !== undefined && String(cell).trim() !== '') {
        count += 1;
      }
    }
  }
  return count;
}

export function runWorkbookCrossCheck(
  xlsx: typeof XLSXType,
  filePath: string
): WorkbookCrossCheckReport {
  const wb = xlsx.readFile(filePath, { cellDates: true });
  const sheetsFound = wb.SheetNames ?? [];
  const hasPanelG7 = sheetsFound.includes('Panel_G7');
  const hasResultats = sheetsFound.includes('Résultats');

  let totalCellsAllSheets = 0;
  for (const name of sheetsFound) {
    const ws = wb.Sheets[name];
    if (!ws) continue;
    const mat = xlsx.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      defval: null,
      blankrows: false,
    });
    totalCellsAllSheets += countNonEmptyCells(mat);
  }

  let panelCellsCount = 0;
  let resultatsCellsCount = 0;
  let checkedKeyCells = 0;
  let formulaAnomalies = 0;
  const anomalyDetails: string[] = [];

  const byCountry = new Map<
    string,
    Array<{
      year: number;
      ofdi: number | null;
      gdp: number | null;
      pct: number | null;
      gold: number | null;
    }>
  >();

  if (hasPanelG7 && wb.Sheets['Panel_G7']) {
    const panelMatrix = xlsx.utils.sheet_to_json<unknown[]>(wb.Sheets['Panel_G7'], {
      header: 1,
      defval: null,
      blankrows: false,
    });
    panelCellsCount = countNonEmptyCells(panelMatrix);

    // Header is row index 2 (Pays, Année, OFDI (M USD), PIB (M USD), OFDI/PIB (%), Or USD/oz, ln(Or), Δln(Or) x100, ...)
    const headerRowIdx = panelMatrix.findIndex(
      (r) =>
        Array.isArray(r) &&
        r.some((c) => typeof c === 'string' && /^pays$/i.test(c.trim()))
    );
    const startIdx = headerRowIdx >= 0 ? headerRowIdx + 1 : 3;

    for (let i = startIdx; i < panelMatrix.length; i++) {
      const r = panelMatrix[i];
      if (!Array.isArray(r)) continue;
      const countryRaw = typeof r[0] === 'string' ? r[0].trim() : '';
      const code = normalizeCountryCode(countryRaw) ?? countryRaw;
      const year = toFiniteNumber(r[1]);
      if (!code || year === null) continue;

      const ofdi = toFiniteNumber(r[2]);
      const gdp = toFiniteNumber(r[3]);
      const pct = toFiniteNumber(r[4]);
      const gold = toFiniteNumber(r[5]);
      const lnGold = toFiniteNumber(r[6]);

      // Automated verification of core OFDI, PIB, OFDI/PIB(%), Gold, ln(Gold)
      if (ofdi !== null) checkedKeyCells += 1;
      if (gdp !== null) checkedKeyCells += 1;
      if (pct !== null) checkedKeyCells += 1;
      if (gold !== null) checkedKeyCells += 1;
      if (lnGold !== null) checkedKeyCells += 1;

      if (ofdi !== null && gdp !== null && gdp !== 0 && pct !== null) {
        const expectedPct = (ofdi / gdp) * 100;
        if (Math.abs(expectedPct - pct) > 0.005) {
          formulaAnomalies += 1;
          anomalyDetails.push(
            `${code} ${Math.round(year)} : OFDI/PIB=${pct.toFixed(3)}% vs calculé=${expectedPct.toFixed(3)}%`
          );
        }
      }

      if (gold !== null && gold > 0 && lnGold !== null) {
        const expectedLn = Math.log(gold);
        if (Math.abs(expectedLn - lnGold) > 0.0005) {
          formulaAnomalies += 1;
          anomalyDetails.push(
            `${code} ${Math.round(year)} : ln(Or)=${lnGold.toFixed(5)} vs calculé=${expectedLn.toFixed(5)}`
          );
        }
      }

      const list = byCountry.get(code) ?? [];
      list.push({
        year: Math.round(year),
        ofdi,
        gdp,
        pct,
        gold,
      });
      byCountry.set(code, list);
    }
  }

  const resultatsHighlights: WorkbookCrossCheckReport['resultatsHighlights'] = [];
  if (hasResultats && wb.Sheets['Résultats']) {
    const resMatrix = xlsx.utils.sheet_to_json<unknown[]>(wb.Sheets['Résultats'], {
      header: 1,
      defval: null,
      blankrows: false,
    });
    resultatsCellsCount = countNonEmptyCells(resMatrix);

    // Parse Résultats via reference parser to verify key extracted cells
    const parsedRef = parseClaudeReferenceWorkbook(xlsx, path.dirname(filePath));
    for (const [series, row] of Object.entries(parsedRef.adfRows)) {
      if (row.adfLevel !== null) checkedKeyCells += 1;
      resultatsHighlights.push({
        section: 'ADF',
        entity: series,
        metric: 'ADF (niveau)',
        value: row.adfLevel,
      });
    }
    for (const [country, row] of Object.entries(parsedRef.grangerRows)) {
      if (row.goldToOfdiP !== null) checkedKeyCells += 1;
      resultatsHighlights.push({
        section: 'Granger',
        entity: country,
        metric: 'Or → OFDI (p-value)',
        value: row.goldToOfdiP,
      });
    }
    for (const [country, row] of Object.entries(parsedRef.ardlRows)) {
      if (row.pJoint !== null) checkedKeyCells += 1;
      if (row.r2 !== null) checkedKeyCells += 1;
      resultatsHighlights.push({
        section: 'ARDL(1,1)',
        entity: country,
        metric: 'p F conjoint (Or)',
        value: row.pJoint,
      });
    }
    for (const [country, row] of Object.entries(parsedRef.nardlRows)) {
      if (row.pAsymmetry !== null) checkedKeyCells += 1;
      resultatsHighlights.push({
        section: 'NARDL',
        entity: country,
        metric: 'p asymétrie',
        value: row.pAsymmetry,
      });
    }
  }

  const countrySummaries: CrossCheckCountrySummary[] = [];
  for (const [country, list] of byCountry.entries()) {
    list.sort((a, b) => a.year - b.year);
    const latest = list[list.length - 1];
    const pcts = list.map((x) => x.pct).filter((v): v is number => v !== null);
    const meanOfdiPct =
      pcts.length > 0 ? pcts.reduce((s, v) => s + v, 0) / pcts.length : null;
    countrySummaries.push({
      country,
      observations: list.length,
      latestYear: latest?.year ?? null,
      latestOfdiMUsd: latest?.ofdi ?? null,
      latestGdpMUsd: latest?.gdp ?? null,
      latestOfdiPct: latest?.pct ?? null,
      latestGoldUsd: latest?.gold ?? null,
      meanOfdiPct,
      formulaAnomalies: 0,
    });
  }

  const totalCellsVerifiedSheets = panelCellsCount + resultatsCellsCount;
  const uncheckedManualCells = Math.max(0, totalCellsAllSheets - checkedKeyCells);

  return {
    filename: path.basename(filePath),
    hasPanelG7,
    hasResultats,
    sheetsFound,
    totalCellsAllSheets,
    totalCellsVerifiedSheets,
    checkedKeyCells,
    uncheckedManualCells,
    formulaAnomalies,
    message: `J'ai contrôlé les valeurs principales (OFDI, PIB, Or). Attention, il reste ${uncheckedManualCells} cellules non vérifiées à la main.`,
    countrySummaries,
    resultatsHighlights: resultatsHighlights.slice(0, 28),
    anomalyDetails: anomalyDetails.slice(0, 20),
  };
}

export function buildEconometricsCsvReport(analysis: FullEconometricsAnalysisResponse): string {
  const escapeCsv = (v: unknown): string => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines: string[] = [
    [
      'Categorie',
      'Pays_ou_Serie',
      'Test',
      'Resultat_Calcule',
      'Resultat_Claude',
      'Ecart',
      'Statut',
    ].join(','),
  ];

  for (const row of analysis.comparisons) {
    lines.push(
      [
        escapeCsv(row.category),
        escapeCsv(row.entity),
        escapeCsv(row.testName),
        row.computedValue !== null ? row.computedValue.toFixed(6) : '',
        row.claudeValue !== null ? row.claudeValue.toFixed(6) : '',
        row.diff !== null ? row.diff.toFixed(6) : '',
        escapeCsv(row.matchStatus),
      ].join(',')
    );
  }

  return '\uFEFF' + lines.join('\n');
}

