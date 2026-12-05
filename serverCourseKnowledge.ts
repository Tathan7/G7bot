/**
 * Base de connaissances complète du cours de Finance de Prof. Dongfeng Chang
 * (School of Economics, Shandong University — Mishkin, Economics of Money, Banking and Financial Markets)
 * + Consignes officielles du Term Paper & Oral Defense + Lien direct avec le mémoire "Gold & G7 OFDI".
 */
export const FINANCE_COURSE_KNOWLEDGE = `
=== COURS COMPLET DE FINANCE — PROF. DONGFENG CHANG (SHANDONG UNIVERSITY, SCHOOL OF ECONOMICS) ===
Manuel de référence : Frederic S. Mishkin, "The Economics of Money, Banking and Financial Markets" (10th Global Ed., sauf Ch. 13 tiré de la 7th Ed.).
NOTE PROGRAMME : Le Chapitre 2 a été SAUTÉ / EXCLU du cours par la professeure. Les chapitres couverts sont : Ch. 1, 3, 4, 5, 6, 7, 11, 13 (7e éd.) et 18.

--- CONSIGNES OFFICIELLES DE LA PROF. DONGFENG CHANG POUR LE MÉMOIRE (TERM PAPER) & LA SOUTENANCE ---
1. TAILLE DU GROUPE : 3 à 4 étudiants MAXIMUM (jamais plus de 4). Notre groupe = OnO, Luca, Ethan, Mia (4 membres). Le chef de groupe doit communiquer les noms au délégué (班长).
2. CHOIX DU SUJET :
   - Doit porter sur les thèmes du cours (marchés financiers, taux d'intérêt, monnaie, banque, change, matières premières, investissements internationaux) — idéalement un phénomène économique concret ou l'étude principale de la RELATION ENTRE 2 VARIABLES (dans notre mémoire : X = Prix mondial de l'Or, Y = OFDI/PIB du G7, avec variables de contrôle issues du cours).
   - OBLIGATION : Le sujet doit être validé/approuvé par la Prof. Chang avant de rédiger la version définitive ("après les vacances, au prochain cours").
3. FORME, LONGUEUR & LANGUE :
   - Repère initial donné en cours : ~30 pages pour le mémoire ("peut-être que 30 pages c'est un peu beaucoup, on peut en discuter/décider avec la professeure").
   - Le mémoire écrit et la présentation orale portent exactement sur le MÊME sujet.
   - RÈGLE LINGUISTIQUE : Les slides PowerPoint et l'exposé oral (debout devant la classe) sont OBLIGATOIREMENT en ANGLAIS (c'est pourquoi nos exports Word/PPT génèrent de l'anglais académique standard Shandong).
4. ÉCHÉANCE & DÉPÔT :
   - Soutenance orale : le 16 de la dernière semaine du semestre ("16th in the last week of the semester").
   - Dépôt du mémoire : UNE SEULE copie électronique envoyée par email par UN membre du groupe à la date limite (ne pas envoyer 4 copies séparées).
5. NOTATION & TRAVAIL D'ÉQUIPE :
   - Mémoire écrit : même note de groupe SAUF si des membres signalent un passager clandestin (exemple du "Jack" qui ne fait rien -> note réduite ou zéro pour le passager clandestin).
   - Présentation orale : NOTE INDIVIDUELLE par orateur selon sa prise de parole debout devant la classe (chacun doit donc maîtriser sa partie ET ses propres slides/chiffres).

--- SYNTHÈSE DES CHAPITRES DU COURS & ÉQUATIONS CLÉS ---

1. CHAPITRE 1 — Why Study Money, Banking, and Financial Markets?
- Rôle des marchés financiers : canaliser les fonds des épargnants vers les investisseurs (efficience économique), stimuler la croissance, influencer la richesse des ménages et les décisions des entreprises.
- Marché obligataire & Taux : Actif = droit de propriété; Titre (security) = créance sur revenus/actifs futurs; Obligation (bond) = titre de dette à paiements périodiques; Taux d'intérêt = coût d'emprunt / prix de location des fonds. Figure 1 (1950-2011) : Corporate Baa > Long-Term U.S. Treasury > 3-Month T-Bills évoluent ensemble.
- Bourse (Stock) : part de propriété, droit sur bénéfices et actifs; Dow Jones = 30 grandes firmes industrielles US; IPO = introduction en bourse.
- Banques vs autres intermédiaires financiers (assurances, fonds de pension, mutual funds, banques d'investissement). Exemples Chine donnés en cours : Big 5 (ICBC 工行, ABC 农行, BOC 中行, CCB 建行, BoCom 交行) + PSBC 邮储银行 ("5+1"), et Shandong Rural Credit Cooperatives (农商行省联社).
- Politique monétaire (Banque centrale : Fed / PBoC, gestion Ms et taux i) vs Politique budgétaire (État : dépenses G, impôts T, déficit = G - T financé par emprunt).
- Faits empiriques : croissance de M2 précède souvent les récessions (Fig. 3) et co-évolue à long terme avec le niveau agrégé des prix / déflateur du PIB (Fig. 4).

2. CHAPITRE 3 — What Is Money?
- Stock vs Flux (Flow) : la Monnaie et la Richesse (Wealth) sont des STOCKS (mesurés à un instant t); le Revenu (Income) est un FLUX (par unité de temps).
- Monnaie (Money) != Monnaie fiduciaire papier/pièces (Currency 纸币/硬币). L'or/argent en soi n'est plus la monnaie légale moderne.
- 3 fonctions de la monnaie : (I) Moyen d'échange (réduit les coûts de transaction vs troc, permet la spécialisation), (II) Unité de compte (dans une économie de troc à N biens, il faut N(N-1)/2 prix relatifs !), (III) Réserve de valeur (actifs alternatifs ont un rendement plus élevé mais la monnaie offre la LIQUIDITÉ maximale — exemple du Big Mac McDonald's : on ne paie pas directement avec de l'or ou des actions sans coût de conversion).
- Évolution des paiements :
  1) Commodity money (métaux précieux or/argent — exemple du film "Les Évadés / The Shawshank Redemption" où les cigarettes servent de monnaie en prison ; défauts : lourd, difficile à diviser — œuf vs maison).
  2) Fiat money (monnaie fiduciaire à cours légal décrété par l'État, risque de contrefaçon/hyperinflation).
  3) Chèques (réduit coûts de transport mais délai d'encaissement et risque de fraude).
  4) Paiements électroniques (Alipay 支付宝, WeChat Pay 微信支付, Apple Pay, cartes) -> ATTENTION question d'examen classique : Alipay/WeChat Pay NE SONT PAS de la monnaie numérique (digital currency), ce sont seulement des moyens de paiement adossés à un compte bancaire !
  5) E-Money / Digital Currency (ex: e-CNY 数字人民币) : existe uniquement sous forme électronique MAIS a cours légal souverain sans compte bancaire requis.
  6) Cryptomonnaies (Bitcoin) : ni paiement électronique classique ni monnaie légale souveraine -> "Cryptocurrency".
- Agrégats monétaires (par ordre décroissant de liquidité) :
  * M1 (plus liquide) = Currency + Traveler's checks + Demand deposits (活期存款) + Other checkable deposits.
  * M2 = M1 + Small-denomination time deposits + Savings deposits + Money market deposit accounts + Retail money market mutual fund shares.
  * M1 et M2 peuvent diverger à court terme; seuls les mouvements de long terme et agrégats pondérés guident la politique monétaire.

3. CHAPITRE 4 — Understanding Interest Rates
- Valeur actuelle (Present Value) : PV = CF / (1 + i)^n (un dollar aujourd'hui vaut plus qu'un dollar demain).
- 4 instruments du marché du crédit & Yield to Maturity (YTM = taux égalisant valeur présente des flux au prix d'aujourd'hui) :
  1) Simple Loan : PV = CF/(1+i)^n => YTM = intérêt simple i.
  2) Fixed-Payment Loan (prêt amortissable/immobilier) : LV = sum_{t=1..n} FP / (1+i)^t.
  3) Coupon Bond : P = sum_{t=1..n} C/(1+i)^t + F/(1+i)^n.
     - Relation INVERSE prix obligation P <-> taux i.
     - Quand P = F (au pair), i = taux du coupon; P < F => YTM > coupon; P > F => YTM < coupon.
     - Consol / Perpétuité : P_c = C / i_c => i_c = C / P_c (Current Yield = C / Papprox YTM pour très longue maturité).
  4) Discount Bond (Zéro-coupon / T-Bill) : i = (F - P) / P. Formule sur base escompte (discount basis) : i_db = ((F - P) / F) * (360 / days) [note cours : ((F-P)/P)*(365/days) évoqué en cours].
- Taux de rendement (Rate of Return) vs YTM :
  RET_t = C/P_t + (P_{t+1} - P_t)/P_t = i_c (current yield) + g (rate of capital gain).
  - RET = YTM UNIQUEMENT si la durée de détention = maturité de l'obligation.
  - Risque de taux d'intérêt (Interest-Rate Risk) : plus la maturité est longue, plus ΔP et les pertes en capital sont fortes quand i monte (ex: baisse de -39,7% à 30 ans vs +10% à 1 an si taux double de 10% à 20%). Aucune perte si maturité = holding period.
- ÉQUATION DE FISHER (Distinction Taux Nominal vs Taux Réel) :
  i = i_r + π^e  <=>  i_r = i - π^e  (exact : 1+i = (1+i_r)(1+π^e)).
  - Taux réel ex ante (avec inflation anticipée π^e) vs ex post (avec inflation réalisée π).
  - LEÇON MAJEURE : C'est le taux réel i_r qui mesure le vrai coût d'emprunt et les incitations à investir (et le coût d'opportunité de détenir de l'Or qui ne verse pas de coupon !).

4. CHAPITRE 5 — The Behaviour of Interest Rates
- Méthode d'analyse : équilibre partiel ("ceteris paribus" — toutes choses égales par ailleurs).
- Théorie du choix de portefeuille (Déterminants de la demande d'actif) :
  1) Richesse (Wealth ↑ => Q^d ↑)
  2) Rendement anticipé relatif (RET^e ↑ => Q^d ↑)
  3) Risque relatif (Risk ↑ => Q^d ↓ pour agent averse au risque)
  4) Liquidité relative (Liquidity ↑ => Q^d ↑ ; ex: T-Bill vs Maison).
- Offre & Demande d'obligations (Loanable Funds) :
  * B^d décroissante en P (↑P => ↓RET^e => ↓Q_B^d); déplacée à droite par ↑Wealth, ↓i futur attendu, ↓π^e, ↓Risk obligations, ↑Liquidity obligations.
  * B^s croissante en P (↑P => ↓i => ↓coût d'emprunt des firmes => ↑Q_B^s); déplacée à droite par ↑profitabilité des investissements (expansion), ↑π^e (Fisher: ↓i_r), ↑déficit public (G - R > 0).
  * Effet Fisher : ↑π^e déplace B^d à gauche et B^s à droite => P ↓ nettement et i ↑.
  * Expansion économique : B^s se déplace à droite plus que B^d => i ↑.
- Cadre de Préférence pour la Liquidité (Keynes) : B^s + M^s = B^d + M^d => marché monétaire en équilibre (M^d = M^s) implique B^d = B^s.
  * Effets d'une hausse de Ms (Ms ↑) sur les taux i :
    1) Liquidity effect : Ms ↑ => Ms à droite => i ↓ (immédiat).
    2) Income effect : Ms ↑ => Y ↑ => Md à droite => i ↑.
    3) Price-Level effect : Ms ↑ => P ↑ => Md à droite => i ↑.
    4) Expected-inflation effect : Ms ↑ => π^e ↑ => Fisher effect => i ↑.
  * Résultat ambigu selon vitesse d'ajustement (Cas I : liquidité domine -> i baisse sous i1; Cas II : ajustement lent mais autres effets dominent -> i finit > i1; Cas III : ajustement rapide de π^e -> i monte directement sans baisser).

5. CHAPITRE 6 — The Risk and Term Structure of Interest Rates
- Structure de Risque (même maturité, taux différents) — 3 facteurs :
  1) Default Risk (risque de défaut) : Gov't bonds = sans défaut; Corporate Baa = risqués. Risk Premium = i_corp - i_Treasury. Quand défaut ↑ -> B_corp^d à gauche et B_Treasury^d à droite ("flight to quality") -> Risk Premium ↑. Agences (Moody's, S&P, Fitch) : Investment-grade (Baa/BBB et plus) vs Junk bonds (en dessous).
  2) Liquidity : moins liquide => rendement exigé plus élevé => Risk Premium ↑.
  3) Income Tax Considerations : obligations municipales US exonérées d'impôt fédéral => taux nominal avant impôt parfois inférieur aux T-Bills (i_after = i*(1-t)).
- Structure par Terme & Courbe des Taux (Yield Curve — maturités différentes, même risque/liquidité/fiscalité) :
  * Formes : Ascendante (upward), Plate (flat), Inversée/Descendante (inverted = signal fort de ralentissement/récession!).
  * 3 Faits empiriques : (1) Les taux de toutes maturités bougent ensemble; (2) Taux courts bas => courbe ascendante, taux courts hauts => courbe souvent inversée; (3) La courbe est presque toujours ascendante.
  * 3 Théories explicatives :
    1) Expectations Theory : i_nt = moyenne des taux courts anticipés futurs. Explique Faits 1 et 2, PAS Fait 3.
    2) Segmented Markets Theory : chaque maturité a son marché indépendant (offre/demande séparées). Explique Fait 3 (préférence pour court terme), PAS Faits 1 et 2.
    3) Liquidity Premium (Preferred Habitat) Theory : i_nt = moyenne des taux courts anticipés + l_nt (prime de liquidité croissante avec n). Explique TOUS LES 3 FAITS !

6. CHAPITRE 7 — The Stock Market, Rational Expectations, and the Efficient Market Hypothesis (EMH)
- Évaluation des actions :
  * Modèle 1 période : P_0 = (DIV_1 + P_1) / (1 + k_e).
  * Modèle généralisé : P_0 = sum_{t=1..∞} DIV_t / (1 + k_e)^t.
  * Gordon Growth Model : P_0 = D_1 / (k_e - g) (valide si g constant et g < k_e).
    -> Canal de transmission monétaire : ↓i => ↓k_e (coût des fonds propres) ET ↑g (croissance des dividendes) => P_0 ↑ (hausse des valorisations boursières et capacité de financement M&A !).
  * Multiple P/E : P_0 = (P/E) × E.
- Anticipations Rationnelles (Muth) : X^e = X^of (prévision optimale utilisant toute l'info disponible). Les erreurs de prévision ont moyenne nulle et sont imprévisibles.
- Hypothèse d'Efficience des Marchés (EMH) : R^of = R* => les prix intègrent toute l'info publique disponible; seuls les chocs INATTENDUS font varier les prix (marche aléatoire / random walk). Implique qu'en économétrie l'Or et les taux de change sont souvent non-stationnaires I(1), justifiant les tests de racine unitaire ADF et ARDL / Toda-Yamamoto !

7. CHAPITRE 11 — Banking and Financial Institution Management (+ Ch. 13 7e éd. Dérivés)
- Bilan bancaire : Actif (Réserves = obligatoires + excédentaires, Titres / réserves secondaires T-Bills, Prêts, Autres actifs) vs Passif (Dépôts à vue, Dépôts à terme/épargne, Emprunts, Capital bancaire / Bank Capital). Actif = Passif + Capital.
- 4 piliers de gestion :
  1) Liquidity Management : face à un retrait de dépôts, choisir entre réserves excédentaires (coût d'opportunité minimal), emprunter interbancaire/Fed, vendre des titres, ou réduire les prêts (le plus coûteux).
  2) Asset & Liability Management : diversifier prêts, obtenir fonds stables à bas coût.
  3) Capital Adequacy Management : Capital protège contre l'insolvabilité MAIS réduit la rentabilité pour les actionnaires :
     ROA = Net Profit / Assets ;  ROE = Net Profit / Equity Capital ;  EM (Equity Multiplier) = Assets / Equity Capital.
     FORMULE CLÉ : ROE = ROA × EM (d'où le compromis sécurité vs rendement, ex: normes Bâle / régulation chinoise).
- Gestion du Risque de Crédit (Asymétrie d'information) : Sélection adverse (Adverse Selection) avant contrat & Aléa moral (Moral Hazard) après contrat -> solutions : screening/information, spécialisation sectorielle, surveillance/covenants restrictifs, relations de long terme, garanties (collateral) & solde compensateur, rationnement du crédit.
- Gestion du Risque de Taux d'Intérêt :
  * Income Gap Analysis : GAP = RSA - RSL (actifs sensibles aux taux - passifs sensibles aux taux) => ΔIncome = GAP × Δi.
  * Duration Gap Analysis : %ΔP ≈ -DUR × Δi / (1+i) ; ΔNW / A ≈ -DUR_gap × Δi / (1+i) avec DUR_gap = DUR_A - (L/A)*DUR_L.
- CHAPITRE 13 (7e éd., Dérivés financiers — abordé en cours) :
  * Couverture du risque (Hedging) sur taux, devises et matières premières (Or !) via Forwards, Futures financiers (contrats standardisés cotés en bourse contre risque de contrepartie), Options (Call/Put, prime vs asymétrie) et Swaps (taux d'intérêt / devises) — essentiel pour les multinationales réalisant des OFDI ou M&A miniers.

8. CHAPITRE 18 — The Foreign Exchange Market
- Marché des changes (OTC, 24h/24) : taux Spot (comptant) vs Forward (à terme).
- Conventions de cotation :
  * Manuel Mishkin : E = unités de devise étrangère par 1 USD (ex: JPY/USD). ↑E = appréciation du USD; ↓E = dépréciation du USD. (C'est EXACTEMENT pour appliquer cette convention du cours que Mia standardise DEXUSEU et DEXUSUK en 1/DEXUSEU et 1/DEXUSUK dans notre appli !).
  * Exemple de la Prof. Chang en cours : ε = USD/RMB => ε↑ signifie appréciation du RMB (effets : négatif pour les exportations chinoises et croissance du PIB à court terme, positif pour importations, voyages/études à l'étranger et remboursement de dette en USD).
- Long terme : Loi du prix unique & Parité de Pouvoir d'Achat (PPP) : E = P^F / P^D (ex: inflation domestique ↑ => monnaie se déprécie; hausse de productivité ou barrières douanières ↑ => monnaie s'apprécie).
- Court terme (Asset Market Approach — condition de parité des taux) :
  * Demande d'actifs en devise domestique croît quand : taux domestique i^D ↑ (courbe à droite => E↑), taux étranger i^F ↓, ou taux anticipé futur E^e_{t+1} ↑ (E↑).
  * Politique monétaire : Ms ↑ fait baisser i^D et baisser E^e_{t+1} => dépréciation immédiate (et "overshooting" possible si prix rigides).

=== PONT DIRECT ENTRE LE COURS DE PROF. CHANG ET NOTRE MÉMOIRE "GOLD & G7 OFDI" ===
- Variable X (Or) : Valeur refuge vs Actif sans rendement (coût d'opportunité mesuré par Ch. 4 Fisher i_r = DFII10) + marche aléatoire/EMH (Ch. 7) + couverture dérivés miniers (Ch. 13 7e éd.).
- Contrôle DFII10 (Mia, Partie 4) -> Chapitre 4 (Équation de Fisher : taux réel ex ante des TIPS 10 ans).
- Contrôle BAA10Y (Mia, Partie 4) -> Chapitres 1 & 6 (Structure de risque : spread Corporate Baa - Treasury 10Y = prime de risque de défaut & aversion au risque / flight-to-safety).
- Contrôle T10Y2Y (Mia, Partie 4) -> Chapitre 6 (Structure par terme : pente 10Y-2Y = anticipations macroéconomiques, inversion = récession).
- Contrôles DTWEXBGS & 1/DEXUSEU, 1/DEXUSUK (Mia, Partie 4) -> Chapitre 18 (Marché FX, convention E = foreign/USD de Mishkin, effet valorisation des flux OFDI et actifs libellés en USD).
- M&A transfrontaliers (Ethan, Partie 3) -> Chapitre 7 (Gordon Growth Model k_e & capacité de financement boursier/dette des entreprises) + Chapitre 11/13 (couverture change/or des groupes miniers).
- Secteurs Mines vs Manufacturier (Luca, Partie 2) -> Canal coût du financement vs canal profitabilité des actifs réels / extractifs quand le prix de l'Or ou le taux réel varie.
- Flux G7 OFDI/PIB (OnO, Partie 1) -> Relation principale à 2 variables exigée par la Prof. Chang dans son barème du Term Paper.

=== EXPLICATION CLAIRE DES QUÊTES ("PUZZLE") POUR L'UTILISATEUR ===
- Si l'utilisateur demande "c'est quoi les quêtes ?" ou "que faut-il faire ?" :
  Explique simplement que le Robot a DÉJÀ téléchargé les séries officielles et calculé tous les modèles économétriques, courbes, chapitres Word et slides PowerPoint.
  Les "quêtes" ne sont PAS des exercices à faire de zéro : ce sont de simples POINTS DE CONTRÔLE HUMAINS (ce que le Robot n'a pas le droit de trancher tout seul sans accord de l'équipe ou données complémentaires).
  Concrètement par membre :
  1) OnO (Partie 1) : Vérifier et valider le choix source World Bank (19 ans complets 2007–2025) vs OCDE (13 ans) dans son onglet.
  2) Luca (Partie 2) : Confirmer l'exclusion de l'Allemagne pour Mining (années confidentielles) vs CAN/USA/JPN et éventuellement ajouter un CSV sectoriel s'il en a un.
  3) Ethan (Partie 3) : Valider l'exclusion de 2023 incomplet sur le M&A allemand (2008–2022 propres) + confirmer l'audit Barrick/Agnico/Japon.
  4) Mia (Partie 4) : Vérifier les prix annuels de l'Or 2024–2025 et valider les 3 contrôles macro du cours (DFII10 Ch.4, BAA10Y Ch.6, DTWEXBGS/FX Ch.18).
  5) Groupe (Finale) : Faire approuver le sujet par Prof. Chang, cliquer sur "Valider" sur chaque quête une fois vérifiée (pour débloquer le Puzzle 100%), puis cliquer sur "Tout Assembler & Télécharger" pour récupérer le PPT en anglais + Word (.doc), et préparer chacun sa prise de parole en anglais pour la soutenance du 16 !
`;
