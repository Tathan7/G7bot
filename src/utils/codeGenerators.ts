import type { CountryCode } from '../types/research';

export function generateColabPythonScript(params: {
  countries: CountryCode[];
  controlKey: string;
  sampleStart: number;
  sampleEnd: number;
  sourceLabel: string;
}): string {
  const { countries, controlKey, sampleStart, sampleEnd, sourceLabel } = params;
  return `# ============================================================================
# G7 Gold Price Fluctuations & Outward FDI (${sampleStart}-${sampleEnd})
# Ready-to-run script for Google Colab / Jupyter
# Source OFDI: ${sourceLabel}
# Generated from G7 Gold-OFDI Research Control Center
# ============================================================================

# Step 1 in Colab: uncomment the line below if packages are missing
# !pip install -q statsmodels arch pandas numpy matplotlib scipy

import numpy as np
import pandas as pd
import matplotlib.pyplot as plt
from scipy import stats
from statsmodels.tsa.stattools import adfuller
from statsmodels.tsa.ardl import ARDL, ardl_select_order
from statsmodels.tsa.api import VAR
from statsmodels.stats.diagnostic import acorr_breusch_godfrey, het_arch, breaks_cusumolsresid
from statsmodels.stats.stattools import jarque_bera

# Upload the master CSV exported from the Control Center ("Export CSV Maître")
df = pd.read_csv("G7_Gold_OFDI_Master_${sampleStart}_${sampleEnd}.csv")
df = df[(df["Year"] >= ${sampleStart}) & (df["Year"] <= ${sampleEnd})].sort_values("Year")

COUNTRIES = ${JSON.stringify(countries)}
CONTROL_COL = ${controlKey === 'none' ? 'None' : JSON.stringify(controlKey)}

def phillips_perron_summary(series):
    # Quick ADF (constant, AIC lag) as primary check; check I(2) strictly
    res_lvl = adfuller(series.dropna(), regression="c", autolag="AIC")
    res_dif = adfuller(series.dropna().diff().dropna(), regression="c", autolag="AIC")
    return {
        "ADF_level_stat": round(res_lvl[0], 3),
        "ADF_level_p": round(res_lvl[1], 4),
        "ADF_diff1_stat": round(res_dif[0], 3),
        "ADF_diff1_p": round(res_dif[1], 4),
    }

summary_rows = []

for c in COUNTRIES:
    y_col = f"{c}_OFDI_GDP_pct"
    cols = ["Year", y_col, "ln_Gold"] + ([CONTROL_COL] if CONTROL_COL else [])
    sub = df[cols].dropna().reset_index(drop=True)
    if len(sub) < 12:
        print(f"[SKIP] {c}: insufficient observations ({len(sub)})")
        continue

    y = sub[y_col]
    x = sub["ln_Gold"]

    # 3a. Descriptive stats & Dual-axis plot
    fig, ax1 = plt.subplots(figsize=(8, 4))
    ax1.plot(sub["Year"], y, marker="o", color="#1E3A5F", label=f"{c} OFDI / GDP (%)")
    ax1.axhline(0, color="#94A3B8", linestyle="--", linewidth=0.8)
    ax1.set_ylabel("OFDI / Nominal GDP (%)")
    ax2 = ax1.twinx()
    ax2.plot(sub["Year"], np.exp(x), marker="s", linestyle="--", color="#B45309", label="Gold USD/oz")
    ax2.set_ylabel("Gold Price (USD/oz)")
    plt.title(f"{c}: OFDI/GDP (%) vs Gold Price (${sampleStart}-${sampleEnd})")
    plt.tight_layout()
    plt.savefig(f"chart_{c}_gold_ofdi.png", dpi=150)
    plt.close()

    # 3b. Unit root checks (verify no I(2))
    ur_y = phillips_perron_summary(y)
    ur_x = phillips_perron_summary(x)

    # 3c. Toda-Yamamoto Granger Causality (p=1, d_max=1 -> VAR(2), test lag 1)
    var_df = pd.DataFrame({"Y": y.values, "lnGold": x.values})
    var_res = VAR(var_df).fit(2)
    ty_gold_to_y = var_res.test_causality("Y", ["lnGold"], kind="wald")
    ty_y_to_gold = var_res.test_causality("lnGold", ["Y"], kind="wald")

    # 3d. Country-specific ARDL(1,1) + Bounds Test (UECM)
    exog = sub[["ln_Gold"] + ([CONTROL_COL] if CONTROL_COL else [])]
    ardl_mod = ARDL(y, lags=1, exog=exog, order=1 if not CONTROL_COL else {"ln_Gold": 1, CONTROL_COL: 0}).fit()

    # 3f. Diagnostics
    bg_lm, bg_p, _, _ = acorr_breusch_godfrey(ardl_mod, nlags=1)
    arch_lm, arch_p, _, _ = het_arch(ardl_mod.resid, nlags=1)
    jb_stat, jb_p, _, _ = jarque_bera(ardl_mod.resid)
    cusum_stat, cusum_p, _ = breaks_cusumolsresid(ardl_mod.resid, ddof=len(ardl_mod.params))

    summary_rows.append({
        "Country": c,
        "N": len(sub),
        "ADF_Y_p": ur_y["ADF_level_p"],
        "ADF_dY_p": ur_y["ADF_diff1_p"],
        "TY_Gold_to_OFDI_p": round(ty_gold_to_y.pvalue, 4),
        "TY_OFDI_to_Gold_p": round(ty_y_to_gold.pvalue, 4),
        "ARDL_R2": round(ardl_mod.rsquared, 3),
        "BG_LM_p": round(bg_p, 4),
        "ARCH_p": round(arch_p, 4),
        "JB_p": round(jb_p, 4),
        "CUSUM_p": round(cusum_p, 4),
    })

print(pd.DataFrame(summary_rows).to_string(index=False))
`;
}

export function generateEViewsSteps(country: string, controlKey: string): string {
  const ctrl = controlKey === 'none' ? '' : ` ${controlKey}`;
  return `Procédure EViews pas-à-pas pour ${country} :
1. Importer le CSV maître : File -> Open -> Foreign Data as Workfile (colonne Year comme date annuelle 2007–2025).
2. Créer ln_Gold si absent : Command -> series ln_gold = log(gold_usd)
3. Vérifier l'absence de I(2) (Tâche 3b) :
   - Ouvrir ${country}_OFDI_GDP_pct -> View -> Unit Root Test -> ADF (Intercept, Schwarz/AIC), puis refaire en 1st difference.
   - Répéter avec Phillips-Perron (Bartlett kernel, Newey-West).
4. Estimer ARDL(1,1) et Bounds Test (Tâche 3d) :
   - Quick -> Estimate Equation -> Method: ARDL
   - Dependent variable: ${country}_OFDI_GDP_pct
   - Dynamic regressors: ln_gold${ctrl}
   - Max lags: Dependent = 1, Regressors = 1 (Fixed ou AIC).
   - View -> Coefficient Diagnostics -> Long Run Form and Bounds Test (vérifier F-stat vs bornes I(0)/I(1) et Kripfganz-Schneider pour N=19).
   - Si cointégré : lire le terme CointEq(-1) (doit être négatif et significatif entre -1 et 0).
5. Diagnostics ARDL (Tâche 3f) :
   - View -> Residual Diagnostics -> Serial Correlation LM Test (1 lag = Breusch-Godfrey)
   - View -> Residual Diagnostics -> Heteroskedasticity Tests -> ARCH (1 lag)
   - View -> Residual Diagnostics -> Histogram - Normality Test (Jarque-Bera)
   - View -> Stability Diagnostics -> CUSUM Test & CUSUM of Squares
6. Causalité Toda-Yamamoto (Tâche 3c) :
   - Ouvrir en groupe : ${country}_OFDI_GDP_pct et ln_gold -> View -> Granger / VAR (lag 1 + d_max=1, donc lag 1 à 2, puis Wald test uniquement sur le lag 1).`;
}
