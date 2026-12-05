import type {
  ArdlAnalysisResult,
  ArdlCoefficient,
  DescriptiveStats,
  GrangerDirectionResult,
  UnitRootResult,
} from '../types/research';

// --- Numerical math helpers (Beta, Gamma, t, F, Chi2 CDFs) ---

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
    // series for P(a, x), return 1 - P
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
  // continued fraction for Q(a, x)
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

// MacKinnon (1994, 2010) approximate tau_c (with intercept, no trend) p-value
function adfMacKinnonPValue(tau: number, n: number): number {
  if (!Number.isFinite(tau)) return 1;
  // Critical values for tau_c with small-sample adjustment (MacKinnon 2010)
  const invN = 1 / Math.max(10, n);
  const cv1 = -3.43035 - 6.5393 * invN - 16.786 * invN * invN;
  const cv5 = -2.86154 - 2.8903 * invN - 4.234 * invN * invN;
  const cv10 = -2.56677 - 1.5384 * invN - 2.809 * invN * invN;
  if (tau <= cv1) return Math.max(0.0001, 0.01 * Math.exp((tau - cv1) * 1.4));
  if (tau <= cv5) return 0.01 + ((tau - cv1) / (cv5 - cv1)) * 0.04;
  if (tau <= cv10) return 0.05 + ((tau - cv5) / (cv10 - cv5)) * 0.05;
  // Above 10% critical value: map smoothly toward 1 using shifted normal
  const z = (tau - cv10) * 1.15 - 1.28155;
  return Math.min(0.999, Math.max(0.10, normalCdf(z)));
}

// --- Matrix & OLS algebra ---

function invertMatrix(M: number[][]): number[][] | null {
  const n = M.length;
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

export interface OlsResult {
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
  sigma: number;
  df: number;
  aic: number;
  bic: number;
  xtxInv: number[][];
}

export function runOls(y: number[], X: number[][]): OlsResult {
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
    // tiny Tikhonov ridge only if strictly singular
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
  const sigma = Math.sqrt(s2);
  const se = inv.map((row, j) => Math.sqrt(Math.max(1e-18, s2 * row[j])));
  const tStats = beta.map((b, j) => b / se[j]);
  const pValues = tStats.map((t) => tPValue(t, df));
  const r2 = tss > 1e-18 ? Math.max(0, Math.min(1, 1 - rss / tss)) : 0;
  const adjR2 = n > k ? 1 - ((1 - r2) * (n - 1)) / (n - k) : r2;
  const logLik = -0.5 * n * (Math.log(2 * Math.PI) + Math.log(Math.max(1e-18, rss / n)) + 1);
  const aic = -2 * logLik + 2 * k;
  const bic = -2 * logLik + k * Math.log(Math.max(1, n));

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
    sigma,
    df,
    aic,
    bic,
    xtxInv: inv,
  };
}

// --- Descriptive statistics & correlation ---

export function computeDescriptiveStats(values: number[]): DescriptiveStats {
  const n = values.length;
  if (n === 0) {
    return { n: 0, mean: 0, sd: 0, min: 0, max: 0, median: 0, skewness: 0, kurtosis: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((s, v) => s + v, 0) / n;
  const m2 = values.reduce((s, v) => s + (v - mean) ** 2, 0);
  const sd = n > 1 ? Math.sqrt(m2 / (n - 1)) : 0;
  const popSd = Math.sqrt(m2 / n);
  const skewness =
    popSd > 1e-15 ? values.reduce((s, v) => s + ((v - mean) / popSd) ** 3, 0) / n : 0;
  const kurtosis =
    popSd > 1e-15 ? values.reduce((s, v) => s + ((v - mean) / popSd) ** 4, 0) / n : 3;
  const median =
    n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2;

  return {
    n,
    mean,
    sd,
    min: sorted[0],
    max: sorted[n - 1],
    median,
    skewness,
    kurtosis,
  };
}

export function computeCorrelation(x: number[], y: number[]): { r: number; p: number } {
  const n = Math.min(x.length, y.length);
  if (n < 3) return { r: 0, p: 1 };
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
  if (dx < 1e-18 || dy < 1e-18) return { r: 0, p: 1 };
  const r = Math.max(-1, Math.min(1, num / Math.sqrt(dx * dy)));
  const t = Math.abs(r) >= 0.999999 ? 1e6 : (r * Math.sqrt(n - 2)) / Math.sqrt(1 - r * r);
  return { r, p: tPValue(t, n - 2) };
}

// --- Unit root tests: ADF & Phillips-Perron ---

function singleAdf(series: number[], lags: number): { tau: number; aic: number; nObs: number } {
  const diffs: number[] = [];
  for (let i = 1; i < series.length; i++) diffs.push(series[i] - series[i - 1]);
  const start = lags;
  const y: number[] = [];
  const X: number[][] = [];
  for (let t = start; t < diffs.length; t++) {
    y.push(diffs[t]);
    const row = [1, series[t]]; // intercept + y_{t-1} (note diffs[t] = y_{t+1} - y_t)
    for (let l = 1; l <= lags; l++) {
      row.push(diffs[t - l]);
    }
    X.push(row);
  }
  const res = runOls(y, X);
  return { tau: res.tStats[1], aic: res.aic, nObs: y.length };
}

function singlePp(series: number[]): { zTau: number; nObs: number } {
  const y: number[] = [];
  const X: number[][] = [];
  for (let t = 1; t < series.length; t++) {
    y.push(series[t]);
    X.push([1, series[t - 1]]);
  }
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

export function runUnitRootSuite(variable: string, series: number[]): UnitRootResult {
  const adf0 = singleAdf(series, 0);
  const adf1 = series.length >= 8 ? singleAdf(series, 1) : adf0;
  const bestLevelAdf = adf1.aic < adf0.aic ? adf1 : adf0;
  const ppLevel = singlePp(series);

  const diffSeries: number[] = [];
  for (let i = 1; i < series.length; i++) diffSeries.push(series[i] - series[i - 1]);

  const dAdf0 = singleAdf(diffSeries, 0);
  const dAdf1 = diffSeries.length >= 8 ? singleAdf(diffSeries, 1) : dAdf0;
  const bestDiffAdf = dAdf1.aic < dAdf0.aic ? dAdf1 : dAdf0;
  const ppDiff = singlePp(diffSeries);

  const adfLevelP = adfMacKinnonPValue(bestLevelAdf.tau, bestLevelAdf.nObs);
  const ppLevelP = adfMacKinnonPValue(ppLevel.zTau, ppLevel.nObs);
  const adfDiffP = adfMacKinnonPValue(bestDiffAdf.tau, bestDiffAdf.nObs);
  const ppDiffP = adfMacKinnonPValue(ppDiff.zTau, ppDiff.nObs);

  let orderVerdict: UnitRootResult['orderVerdict'] = 'I(2) ou indéterminé';
  if (adfLevelP < 0.05 || ppLevelP < 0.05) {
    orderVerdict = 'I(0)';
  } else if (adfDiffP < 0.05 || ppDiffP < 0.05) {
    orderVerdict = 'I(1)';
  }

  return {
    variable,
    nLevel: series.length,
    adfLevelStat: bestLevelAdf.tau,
    adfLevelP,
    ppLevelStat: ppLevel.zTau,
    ppLevelP,
    nDiff: diffSeries.length,
    adfDiffStat: bestDiffAdf.tau,
    adfDiffP,
    ppDiffStat: ppDiff.zTau,
    ppDiffP,
    orderVerdict,
  };
}

// --- Toda-Yamamoto Granger Causality ---

function todaYamamotoOneWay(
  target: number[],
  cause: number[],
  p: number,
  dMax: number,
  direction: string
): GrangerDirectionResult {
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
  const full = runOls(y, X);
  // Test coefficients on cause_{t-1} .. cause_{t-p} (indices 1 + totalLag .. 1 + totalLag + p - 1)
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
  const pValue = chi2PValue(wald, p);
  const pValueF = fPValue(fStat, p, full.df);

  return {
    direction,
    lagUsed: p,
    dMax,
    nObs: y.length,
    waldChi2: wald,
    df: p,
    pValue,
    fStat,
    pValueF,
    helpsPredict: pValue < 0.1 || pValueF < 0.1,
  };
}

// --- Full country / sector econometric pipeline ---

export function runCountryEconometrics(params: {
  country: string;
  years: number[];
  yValues: number[];
  goldPrices: number[];
  controlValues: Array<number | null> | null;
  yLabel: string;
  controlLabel: string;
}): ArdlAnalysisResult {
  const { country, years, yValues, goldPrices, controlValues, yLabel, controlLabel } = params;
  const lnGold = goldPrices.map((g) => Math.log(g));
  const hasControl = controlValues !== null && controlValues.every((v) => v !== null);
  const ctrl = hasControl ? (controlValues as number[]) : null;

  const statsY = computeDescriptiveStats(yValues);
  const statsX = computeDescriptiveStats(lnGold);
  const corr = computeCorrelation(lnGold, yValues);

  const unitRootY = runUnitRootSuite(yLabel, yValues);
  const unitRootX = runUnitRootSuite('ln(Gold)', lnGold);
  const unitRootControl = ctrl ? runUnitRootSuite(controlLabel, ctrl) : null;

  const anyI2Risk =
    unitRootY.orderVerdict === 'I(2) ou indéterminé' ||
    unitRootX.orderVerdict === 'I(2) ou indéterminé' ||
    (unitRootControl !== null && unitRootControl.orderVerdict === 'I(2) ou indéterminé');

  const dMax =
    unitRootY.orderVerdict === 'I(0)' &&
    unitRootX.orderVerdict === 'I(0)' &&
    (!unitRootControl || unitRootControl.orderVerdict === 'I(0)')
      ? 0
      : 1;

  const grangerGoldToOfdi = todaYamamotoOneWay(
    yValues,
    lnGold,
    1,
    dMax,
    'ln(Gold) → OFDI'
  );
  const grangerOfdiToGold = todaYamamotoOneWay(
    lnGold,
    yValues,
    1,
    dMax,
    'OFDI → ln(Gold)'
  );

  // --- ARDL(1,1) as specified in Section 4.1 of Paper Plan ---
  // Y_t = a + phi * Y_{t-1} + b0 * ln(Gold_t) + b1 * ln(Gold_{t-1}) [+ gamma * Control_t] + e_t
  const n = yValues.length;
  const yDep: number[] = [];
  const Xardl: number[][] = [];
  const dY: number[] = [];
  const Xecm: number[][] = [];

  for (let t = 1; t < n; t++) {
    yDep.push(yValues[t]);
    const row = [1, yValues[t - 1], lnGold[t], lnGold[t - 1]];
    if (ctrl) row.push(ctrl[t]);
    Xardl.push(row);

    // Unrestricted ECM for Bounds F-test:
    // dY_t = c + pi_y * Y_{t-1} + pi_x * ln(Gold_{t-1}) [+ pi_c * Ctrl_{t-1}] + b0 * dlnGold_t [+ g0 * dCtrl_t]
    dY.push(yValues[t] - yValues[t - 1]);
    const ecmRow = [1, yValues[t - 1], lnGold[t - 1]];
    if (ctrl) ecmRow.push(ctrl[t - 1]);
    ecmRow.push(lnGold[t] - lnGold[t - 1]);
    if (ctrl) ecmRow.push(ctrl[t] - ctrl[t - 1]);
    Xecm.push(ecmRow);
  }

  const ardlFit = runOls(yDep, Xardl);
  const ecmFit = runOls(dY, Xecm);

  const ardlNames = ['Constante (α)', `${yLabel}(t-1)`, 'ln(Gold_t)', 'ln(Gold_{t-1})'];
  if (ctrl) ardlNames.push(`${controlLabel}_t`);

  const ardlCoefficients: ArdlCoefficient[] = ardlNames.map((name, i) => ({
    name,
    estimate: ardlFit.beta[i],
    stdError: ardlFit.se[i],
    tStat: ardlFit.tStats[i],
    pValue: ardlFit.pValues[i],
  }));

  // Bounds test: H0: pi_y = pi_x (= pi_c) = 0 in UECM
  const levelIndices = ctrl ? [1, 2, 3] : [1, 2];
  const s2Ecm = ecmFit.rss / Math.max(1, ecmFit.df);
  const bLevel = levelIndices.map((idx) => ecmFit.beta[idx]);
  const Vlevel = levelIndices.map((r) =>
    levelIndices.map((c) => s2Ecm * ecmFit.xtxInv[r][c])
  );
  const VlevelInv = invertMatrix(Vlevel) ?? [[1]];
  let boundsWald = 0;
  for (let i = 0; i < bLevel.length; i++) {
    for (let j = 0; j < bLevel.length; j++) {
      boundsWald += bLevel[i] * VlevelInv[i][j] * bLevel[j];
    }
  }
  const boundsF = Math.max(0, boundsWald / levelIndices.length);

  // Pesaran, Shin & Smith (2001) Case III (unrestricted intercept, no trend)
  // k=1: 10% [4.04, 4.78], 5% [4.94, 5.73]
  // k=2: 10% [3.17, 4.14], 5% [3.79, 4.85]
  const pesaranI0_5pct = ctrl ? 3.79 : 4.94;
  const pesaranI1_5pct = ctrl ? 4.85 : 5.73;
  const pesaranI0_10pct = ctrl ? 3.17 : 4.04;
  const pesaranI1_10pct = ctrl ? 4.14 : 4.78;

  let cointegrationVerdict: 'cointegrated' | 'inconclusive' | 'no_cointegration' = 'no_cointegration';
  if (boundsF > pesaranI1_5pct) {
    cointegrationVerdict = 'cointegrated';
  } else if (boundsF >= pesaranI0_5pct) {
    cointegrationVerdict = 'inconclusive';
  }

  // Long-run Gold coefficient: -(pi_x / pi_y) = (b0 + b1) / (1 - phi)
  const phi = ardlFit.beta[1];
  const b0 = ardlFit.beta[2];
  const b1 = ardlFit.beta[3];
  const denom = 1 - phi;
  let longRunGoldCoef: number | null = null;
  let longRunGoldP: number | null = null;
  if (Math.abs(denom) > 1e-4) {
    longRunGoldCoef = (b0 + b1) / denom;
    // Delta method SE for (b0+b1)/(1-phi)
    const s2A = ardlFit.rss / Math.max(1, ardlFit.df);
    const grad = [0, (b0 + b1) / (denom * denom), 1 / denom, 1 / denom];
    if (ctrl) grad.push(0);
    let varLr = 0;
    for (let i = 0; i < grad.length; i++) {
      for (let j = 0; j < grad.length; j++) {
        varLr += grad[i] * s2A * ardlFit.xtxInv[i][j] * grad[j];
      }
    }
    const seLr = Math.sqrt(Math.max(1e-18, varLr));
    longRunGoldP = tPValue(longRunGoldCoef / seLr, ardlFit.df);
  }

  const ecmLambda = ecmFit.beta[1];
  const ecmLambdaP = ecmFit.pValues[1];
  const ecmNames = ['Constante', 'ECM(-1) [π_y]', 'ln(Gold_{t-1})'];
  if (ctrl) ecmNames.push(`${controlLabel}_{t-1}`);
  ecmNames.push('Δln(Gold_t)');
  if (ctrl) ecmNames.push(`Δ${controlLabel}_t`);
  const ecmCoefficients: ArdlCoefficient[] = ecmNames.map((name, i) => ({
    name,
    estimate: ecmFit.beta[i],
    stdError: ecmFit.se[i],
    tStat: ecmFit.tStats[i],
    pValue: ecmFit.pValues[i],
  }));

  // --- Diagnostics on ARDL residuals ---
  const res = ardlFit.residuals;
  const m = res.length;

  // 1. Breusch-Godfrey LM(1)
  const bgY = res.slice(1);
  const bgX = Xardl.slice(1).map((row, idx) => [...row, res[idx]]);
  const bgFit = runOls(bgY, bgX);
  const bgLmStat = bgY.length * bgFit.r2;
  const bgLmP = chi2PValue(bgLmStat, 1);

  // 2. ARCH-LM(1)
  const res2 = res.map((r) => r * r);
  const archY = res2.slice(1);
  const archX = res2.slice(0, -1).map((v) => [1, v]);
  const archFit = runOls(archY, archX);
  const archStat = archY.length * archFit.r2;
  const archP = chi2PValue(archStat, 1);

  // 3. Jarque-Bera
  const resStats = computeDescriptiveStats(res);
  const jbStat =
    (m / 6) * (resStats.skewness ** 2 + 0.25 * (resStats.kurtosis - 3) ** 2);
  const jbP = chi2PValue(jbStat, 2);

  // 4. CUSUM (recursive residuals)
  const k = Xardl[0].length;
  const cusumValues: number[] = [];
  const cusumUpper: number[] = [];
  const cusumLower: number[] = [];
  const recRes: number[] = [];
  for (let r = k + 1; r <= m; r++) {
    const subFit = runOls(yDep.slice(0, r - 1), Xardl.slice(0, r - 1));
    const xNext = Xardl[r - 1];
    const pred = xNext.reduce((s, v, j) => s + v * subFit.beta[j], 0);
    const err = yDep[r - 1] - pred;
    let xVx = 0;
    for (let i = 0; i < k; i++) {
      for (let j = 0; j < k; j++) {
        xVx += xNext[i] * subFit.xtxInv[i][j] * xNext[j];
      }
    }
    const w = err / Math.sqrt(Math.max(1e-12, 1 + xVx));
    recRes.push(w);
  }
  const sigmaRec =
    recRes.length > 0
      ? Math.sqrt(recRes.reduce((s, w) => s + w * w, 0) / recRes.length)
      : 1;
  let cum = 0;
  const nRec = Math.max(1, m - k);
  let cusumStable = true;
  for (let idx = 0; idx < recRes.length; idx++) {
    cum += recRes[idx] / Math.max(1e-12, sigmaRec);
    const step = idx + 1;
    const bound = 0.948 * Math.sqrt(nRec) + (2 * 0.948 * step) / Math.sqrt(nRec);
    cusumValues.push(cum);
    cusumUpper.push(bound);
    cusumLower.push(-bound);
    if (Math.abs(cum) > bound) cusumStable = false;
  }

  return {
    country,
    sampleRange: `${years[0]}–${years[years.length - 1]}`,
    nEffective: yDep.length,
    yLabel,
    xLabel: 'ln(Gold)',
    controlLabel: ctrl ? controlLabel : 'Aucun contrôle',
    statsY,
    statsX,
    corrYX: corr.r,
    corrYX_p: corr.p,
    unitRootY,
    unitRootX,
    unitRootControl,
    anyI2Risk,
    grangerGoldToOfdi,
    grangerOfdiToGold,
    ardl: {
      r2: ardlFit.r2,
      adjR2: ardlFit.adjR2,
      aic: ardlFit.aic,
      bic: ardlFit.bic,
      sigma: ardlFit.sigma,
      coefficients: ardlCoefficients,
      boundsF,
      pesaranI0_5pct,
      pesaranI1_5pct,
      pesaranI0_10pct,
      pesaranI1_10pct,
      cointegrationVerdict,
      longRunGoldCoef,
      longRunGoldP,
      ecmLambda,
      ecmLambdaP,
      ecmCoefficients,
    },
    diagnostics: {
      bgLmStat,
      bgLmP,
      archStat,
      archP,
      jbStat,
      jbP,
      cusumValues,
      cusumUpper,
      cusumLower,
      cusumStable,
    },
    seriesPoints: years.map((yr, i) => ({
      year: yr,
      y: yValues[i],
      goldPrice: goldPrices[i],
      lnGold: lnGold[i],
      control: ctrl ? ctrl[i] : null,
    })),
  };
}
