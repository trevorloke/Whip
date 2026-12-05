# AllPol: The Federal Budget and the Economy

**Companion to DESIGN.md** (revision 4). It expands §7.1 (governing meters), §7.2 (envelopes and the budget decision), §7.3 (the budget as a confidence vote), §8 (supply and debates), §12.3 (the divergence index), §13 (code owns numbers) and §15 (screens). DESIGN.md is being edited elsewhere, so nothing here changes it directly; §12 of this document lists the edits the DESIGN editor should fold in.

**Owner request (verbatim):** "allow the PM to rename and change ministries; they would decide the agencies, etc... that the minister/ministry is in charge of. Likewise, the federal budget is a big deal and needs a lot of detail to be brought in - the economics in game need to be impacted by the budget, regulatory environment, etc..." This document covers the second half. The machinery half (moving units between ministers) is the subject of its own companion, `design/MACHINERY.md`, and of `data/machinery-1979.json`. The two meet at one point: **every spending line and every regulatory lever in this document belongs to a machinery unit**, so whoever the PM puts in charge of a unit controls its money and its levers (§3.3, §5.1).

**Inputs:** `data/economy-1979.json` (baseline numbers, every value tagged), `data/machinery-1979.json` (24 portfolios, about 140 units, PEMS envelopes), the research notes `research-economy.md` and `research-machinery.md` in the scratchpad.

**Reference implementation:** `design/calibration/econ-sim.mjs` is a runnable prototype of the quarterly model and the fiscal block (`node econ-sim.mjs`, `node econ-sim.mjs --calibrate`). `design/calibration/counterfactuals.mjs` runs the five policy experiments quoted in §2.11. Every number in §2 comes from those files. They are design tools, not shipped code; `engine/econ.js` will port them.

**Tags.** As in DESIGN.md: **[firm]** safe to state as history; **[hi]/[med]/[lo]** recalled, by confidence (from economy-1979.json); **[?]** must be checked in the M0 verification pass; **[est]** a design value, not history. Untagged content is design.

---

## Contents

1. Principles
2. The macro model (equations, coefficients, calibration)
3. The federal budget as an object
4. The budget process as play
5. The regulatory environment as policy levers
6. How ordinary players feel the economy, and how they can change it
7. Screens
8. The AI and code split
9. Data files, modules and saves
10. Tests and calibration gates
11. Sample play
12. Edits for DESIGN.md, open questions, verification list

---

## 1. Principles

1. **Code owns every number** (DESIGN §13.1). The GM never sets a growth rate, a deficit or a tax yield. It writes the budget-night broadcast, voices the governor of the Bank of Canada and the lobbyists, and judges the budget speech. The speech can change how a budget is *received* (framing and credibility), never what it *does*.
2. **The world is real; Canada's response is yours.** World inputs (US rates and growth, world oil, the US dollar, US housing) are hard anchors that follow history, as DESIGN §12.3 already says (`economy` δ = 0). What changes is the **domestic transmission**: taxes, spending, administered energy prices, the governor's reaction, regulation, confidence. A player cannot stop the Volcker shock. A player can decide whether Canada imports it at 21%.
3. **Hands-off reproduces history.** With the NPC government following the historical track (the Crosbie budget defeated, the NEP, 6 and 5, the Lalonde budgets), the model must return the real 1979–84 path within the tolerances of §2.10. Any divergence the player sees is then theirs.
4. **Lags are the drama.** Rates bite after two quarters; a budget's full effect arrives in four to six; a recession raises unemployment for years after (hysteresis). A government is blamed for the economy it inherited, and credited for the one it leaves to its successor. The UI always shows "this quarter's numbers were mostly set by decisions made before 1 January".
5. **Every effect is legible.** Each published number carries a footnote of its inputs, in the style of the poll footnote (DESIGN §9.3): "Unemployment 11.6% (+0.9): US recession −0.5 gap; Bank rate 17% two quarters ago −0.8 gap; business confidence −0.3 gap." That answers the forum polsims' "biased modeller" complaint here as it does for polls.
6. **Detail where a politician would see it.** The budget exposes the tax schedule, credits, excise rates, envelopes, programmes and transfers at the level a 1979 budget paper did. The macro core stays small (about 25 equations) so it can be tuned and explained.
7. **Realism first, with labelled stand-ins.** Every coefficient is [est] until the M0 verification pass replaces the historical inputs it is calibrated against.

---

## 2. The macro model

### 2.1 Clock and data releases

The core steps **quarterly** (as the period's own Finance and Bank models did: RDX2, CANDIDE, FOCUS [hi]). The game runs **weekly**, so:

- Each week the engine linearly interpolates the current quarter's state between the last solved quarter and the next, and adds the week's shocks (a strike, a plant closure, a Bank rate change).
- The quarter is re-solved at its end with everything that happened in it.
- **Players see releases, not the state.** Each indicator has a release day and a sampling error, so the public number can disagree with the truth and be revised later.

| Indicator | Release (in-game) | Error added | Revised |
|---|---|---|---|
| Labour Force Survey: national and provincial unemployment | Monthly, second Friday [?] | ±0.2 pts national, ±0.6 provincial (s.d.) | No (seasonal factors revised each January) |
| CPI | Monthly, third week [?] | ±0.1 pts | No |
| Real GDP | Quarterly, about 9 weeks after quarter end | ±0.5 pts annualized | Twice, at +1 and +4 quarters |
| Bank rate | Administered until 13 Mar 1980, then weekly, Thursday, at the T-bill auction yield + 0.25 [hi] | None | — |
| Exchange rate, prime, mortgage rates | Daily, shown weekly | None | — |
| Federal monthly statement of revenue and spending | Monthly, about 6 weeks after month end [?] | Accounting lags, not error | Final at Public Accounts (autumn) |
| Business and consumer confidence | Quarterly (Conference Board style surveys [?]) | ±3 points | No |

The **release calendar** is on the Economy dashboard (§7.3). Releases are events: a bad LFS Friday is a QP topic the following Monday.

### 2.2 World inputs (exogenous, hard anchors)

Quarterly series from 1979Q1 to 1984Q4 are in `WORLD` in econ-sim.mjs. After 1984 the generated years draw them from a seeded stochastic process around plausible trends (§2.12).

| Series | Source tag | 1979 → 1984 shape |
|---|---|---|
| US federal funds rate | [hi] annual, quarterly [est] | 10.2 → 17.8 (1981Q2) → 8.7 (1983Q1) → 11.4 |
| US real growth (annualized q/q) | [hi] shape, [est] quarters | −8.0 in 1980Q2; −6.1 in 1982Q1; +9.4 in 1983Q2 |
| US CPI inflation | [hi] | 13.5 peak 1980 → 3–4 by 1983 |
| World crude, US$/bbl | [hi] annual (BP) | 16 (1979Q1) → 40 (1979Q4) → 29 (1983) |
| Broad US dollar index (1979 = 100) | [med] | 100 → 152 (the 1981–85 dollar surge) |
| US housing starts (millions) | [med] | 1.8 → 0.9 (1981Q4) → 1.9 |
| Commodity prices: grain, metals, lumber, pulp | [?] to load in M0 | Follow US housing and the world cycle |

### 2.3 State variables

| Symbol | Meaning | Unit | Start (1979Q2) |
|---|---|---|---|
| y | Output gap | % of potential | +1.0 [est] |
| Y* | Potential output | index | growth 3.0%/yr to 1980, 2.6% after [est] |
| u, u* | Unemployment rate and its natural rate | % | 7.5 [med], 7.3 [est] |
| π, πᵉ | CPI inflation (annualized q/q) and expected inflation | % | 9.5, 9.0 [hi]/[est] |
| i | Bank rate | % | 11.25 [med] |
| e, e_ppp | C$ in US cents, and its purchasing-power anchor | ¢ | 85.5 [hi], 84.5 [est] |
| C_b, C_c | Business and consumer confidence | 0–100 | 55, 52 [est] |
| K | Stock of inflation suppressed by controls | pts | 0 |
| cred | Fiscal credibility (§2.8) | 0–100 | 60 [est] |
| P_dom | Domestic blended crude price (administered) | C$/bbl | 13.75 [lo] |

### 2.4 The equations

All rates are annualized percentages; t is the quarter. Coefficients are in the table in §2.5.

**Confidence**

```
C_b(t) = 0.75·C_b(t−1) + 0.25·[50 + 1.5·y(t−1) − 0.8·(i(t−1) − 12)] + Σ policyShocks_b(t)
C_c(t) = 0.70·C_c(t−1) + 0.30·[55 − 2.0·(u(t−1) − 7.5) − 0.8·(π(t−1) − 8) − 0.5·(i(t−1) − 12)] + Σ policyShocks_c(t)
```

Policy shocks are set by code from §3.7 and §5 (the NEP announcement −4 to business, a credible deficit plan +2, a Bank directive −8, FIRA tightening −2, and so on).

**Output gap (IS curve)**

```
F(t)  = aF · stance(t)                       stance = discretionary fiscal stance, % of GDP, vs the June 1979 structure (§3.7)
r(t)  = i(t−2) − πᵉ(t−2)                     real Bank rate, two-quarter lag
y(t)  = φ·(y(t−1) − F(t−1)) + F(t)
        + aUS·(gUS(t) − 2.75)
        − aR·(r(t) − r*)
        + aOil·Δ%oil_world_C$(t)
        + aConf·(C_b(t) − 50)/50 + 0.4·(C_c(t) − 50)/50
        + regulatory and sector terms (§5.2)
```

A sustained stance holds the gap up by aF × stance, and fades only when the stance is withdrawn. That makes a "stimulus" an object with a cost every quarter it runs, which is what the player pays for in the fiscal block.

**Unemployment (Okun, with hysteresis)**

```
u*(t) = u*(t−1) + h·(u(t−1) − u*(t−1)) + UI-generosity term (§5.2)
u(t)  = u(t−1) + κ·(u*(t) − okun·y(t) − u(t−1))
```

Hysteresis is why unemployment stays above 11% in 1984 after growth returns, as it did [firm].

**Inflation (expectations-augmented Phillips curve)**

```
anchor(t) = w_LR·π_LR + (1 − w_LR)·πᵉ(t−1)
π(t) = λ·π(t−1) + μ·πUS(t) + (1 − λ − μ)·anchor(t)
       + β·y(t−1)
       + oilPass·Δ%P_dom(t)                          (domestic administered oil price, not the world price)
       + fxPass·max(−Δ%e(t)·4, −10)                   (depreciation passes through; capped)
       + 2.4·indirectTaxShock(t)                      (a 1% price-level tax shock adds 0.6% to the level)
       + ctrl·controls(t)                             (intensity 0–1; 6 and 5 = 0.5; a full AIB = 1)
       + (controls(t) = 0 ? rebound·K(t−1) : 0)
K(t)  = controls(t) > 0 ? K(t−1) − ctrl·controls(t) : K(t−1)·(1 − rebound)
πᵉ(t) = 0.8·πᵉ(t−1) + 0.2·(π(t) − ctrl·controls(t))  (controls do not buy credibility)
```

The domestic price, not the world price, enters inflation. That is the made-in-Canada oil price's whole political economy: holding P_dom down holds inflation down and the deficit up (§3.5).

**The Bank of Canada (NPC governor, §2.6)**

```
taylor(t) = r* + π(t−1) + 0.5·(π(t−1) − π_tgt) + 0.3·y(t−1)
fxDef(t)  = d·max(0, e_comfort − e(t))
i*(t)     = w_US·(iUS(t) + s_US + fxDef(t)) + (1 − w_US)·taylor(t) + prem(t)
i(t)      = ρ·i(t−1) + (1 − ρ)·i*(t)
prime = i + 0.75 to 1.0;  5-year mortgage = 0.6·i + 0.4·longBond + 1.5;  long bond = 0.4·i + 0.6·(r* + πᵉ) + prem
```

Before 13 March 1980 the Bank rate moves in announced steps of 0.25–1.0 points when i* drifts 0.5 points from it; after, it floats weekly [hi].

**The dollar**

```
e_ppp(t) = e_ppp(t−1)·exp(−(π(t−1) − πUS(t))/400)
e*(t)    = e_ppp(t)·exp([kDiff·(i(t−1) − iUS(t) − s_US) − kUsd·100·ln(USD(t)/100)
                         + kOil·Δ%oil/10 + kConf·(C_b(t) − 50) − credPenalty(t)]/100)
e(t)     = e(t−1) + 0.4·(e*(t) − e(t−1))
```

**Credibility and the risk premium (§2.8)**

```
prem(t)        = max(0, 0.08·(deficit/GDP − 4)) + 0.03·max(0, 60 − cred(t))       percentage points on long rates and i*
credPenalty(t) = 0.05·max(0, 60 − cred(t))                                         % off the C$
```

The prototype does not yet include `prem` (it would add 0.2–0.4 points in 1983–84 on the hands-off track, inside tolerance); it is in the M0 port.

**Levels**

```
Y*(t) = Y*(t−1)·(1 + g*/100)^0.25;   Y(t) = Y*(t)·(1 + y(t)/100);   P(t) = P(t−1)·exp(π(t)/400)
nominal GDP = Y·P scaled to $277bn in 1979 [med];   GDP deflator ≈ CPI − 1 point [est]
```

### 2.5 Coefficients (calibrated, all [est])

Calibrated by bounded coordinate search (`--calibrate`) against the targets in §2.10, then rounded. Each is inside a range the period's literature would accept; two sit at their bounds and are flagged.

| Coefficient | Value | Meaning | Bound |
|---|---|---|---|
| φ | 0.90 | Output-gap persistence per quarter | 0.75–0.90 (at bound) |
| aUS | 0.14 | Gap points per point of US growth above 2.75, per quarter | 0.10–0.30 |
| aR, r* | 0.20, 3.0 | Gap per point of real Bank rate above neutral, two-quarter lag | 0.08–0.20 (at bound) |
| aF | 0.90 | Year-one multiplier on the stance (spending-weighted; §3.7 gives per-instrument multipliers) | — |
| aOil | −0.01 | Gap per 1% rise in world oil in C$ (small: Canada was near balance in oil trade) | — |
| aConf | 1.5 | Gap per 50 points of business confidence | 0.5–1.5 |
| okun, κ, h | 0.65, 0.63, 0.08 | Okun coefficient; speed of adjustment; hysteresis per quarter | — |
| λ, μ | 0.48, 0.22 | Inflation persistence; weight on US inflation | — |
| w_LR, π_LR | 0.17, 4.6 | Weight and level of the long-run anchor in expectations | — |
| β | 0.24 | Phillips slope | 0.15–0.35 |
| oilPass | 0.036 | CPI points per 1% rise in the domestic oil price (economy-1979.json suggests 0.04) | 0.03–0.06 |
| fxPass | 0.20 | CPI points per 1% depreciation | — |
| ctrl, rebound | −1.1, 0.25 | Inflation cut per unit of controls intensity; share of the suppressed stock released per quarter after decontrol | — |
| ρ, w_US, s_US | 0.67, 0.72, 0.6 | Rate smoothing; weight on following the Fed; normal Canada–US spread | — |
| d, e_comfort | 0.42, 85¢ | Dollar defence: extra points per cent below the comfort level | — |
| π_tgt | 6.0 | Gradualism's implicit goal | — |
| kDiff, kUsd, kOil, kConf | 1.08, 0.14, 0.04, 0.06 | C$ sensitivities | — |

### 2.6 The governor as an NPC

The Bank rate is set by the reaction function, and the reaction function belongs to a person.

**Gerald Bouey** [firm: governor 1973–87]. His traits map to the coefficients: `followsFed` (w_US 0.72), `inflationHawk` (π_tgt 6 falling 0.5 a year while inflation is above it), `dollarDefender` (d 0.42), `gradualist` (ρ 0.67), `independent` (resists pressure: see below). His first term ends in **1980** [firm, economy-1979.json]; the PM decides whether to reappoint him, which is a real cabinet decision card (historical default: reappointed [fairly sure]).

**What a PM or Finance minister can do:**

| Action | Mechanism | Effect | Cost |
|---|---|---|---|
| Ask privately | A meeting scene (npc_turn, Bouey's menu) | At most −0.25 on i* for 2 quarters, and only if the case fits his reaction function (inflation falling, gap negative) | Regard; a 15% leak chance ("PM leans on Bank") |
| Public criticism | A speech or scrum line | None on i*; C$ −0.5%; Business confidence −2 | Press "Coyne affair" comparisons |
| Appoint a successor at term end | Order in council | Choose from 3 generated or real candidates with visible trait sets (a dove: w_US 0.5, d 0.2) | Market reaction: C$ ±1–3% and `prem` ±0.3 for 4 quarters by how "political" the pick looks |
| **Written directive** (Bank of Canada Act, after 1967 [firm]; never used) | A cabinet decision, then a public notice in the Canada Gazette | Rates follow the directive | The governor resigns [design default]; C$ −3 to −6%; `prem` +1.0 for 8 quarters; cred −25; Business −10; a constitutional-scale media event |
| Change the mandate | A bill amending the Bank of Canada Act | Changes π_tgt or w_US permanently | A bill arc (§8), market reaction on first reading |

Counterfactual C (§2.11) shows what a dovish governor buys and costs.

### 2.7 Oil

Three prices exist at once, which is the period's whole energy politics:

- **World price** (exogenous, US$).
- **Domestic blended crude price P_dom** (administered by the federal–Alberta schedule; a policy lever, §5.1). Hands-off path [lo]: 13.75 (mid-1979) → 16.75 (late 1980) → 23.5 (1981Q4, after the September 1981 deal) → 31 (1982Q4) → 37 (1984).
- **Consumer price at the pump**: P_dom plus refining plus federal excise (10¢/gal [med]) plus provincial tax plus any federal energy charge (Crosbie's 18¢, the NEP's Canadian Ownership Special Charge).

Effects run through four channels:
1. **Inflation**: oilPass on P_dom changes; the pump-tax change through `indirectTaxShock`.
2. **The federal treasury** (§3.5): oil import compensation = eastern imports × (world C$ − P_dom); export charge = exports × (world C$ − P_dom) until the NEP replaced it; NEP taxes (PGRT 8% [firm], NGGLT, PCC).
3. **Regions**: the producing-province netback `nb = P_dom × (1 − federalShare − royalty)` drives the energy sector index (§2.9), Alberta's treasury and Lougheed's temperature.
4. **Federal–provincial**: the federal share of wellhead revenue (10% → 24% under the NEP [firm]) is a red-line variable for Alberta (§3.8).

### 2.8 Confidence, credibility and markets

- **Business confidence C_b** and **consumer confidence C_c** (equations in §2.4). Both are published quarterly and appear on the dashboard.
- **Fiscal credibility cred** (0–100, start 60 [est]) moves with:
  - a deficit outturn above the budget forecast: −3 per $1bn of surprise;
  - a published medium-term plan that the following year's outturn meets: +5;
  - reversing a budget measure within 6 months: −4 (the MacEachen 1981 retreats);
  - a Bank directive: −25; a leaked budget: −5;
  - the Economic Council's annual review disagreeing with Finance's forecast by more than 1 point of growth: −3.
- Low credibility raises `prem` and lowers the C$ (§2.4). On the hands-off track cred falls to about 40 by 1984; the hard "Wall Street Journal" crisis is a generated-years possibility (deficit above 8% of GDP for 3 years with cred below 25), not a 1979–84 event.

### 2.9 Provinces and ridings

**Provinces.** Each province gets an unemployment rate and an income index from the national state plus sector shocks.

```
u_p(t) = u_p,1979 + β_p·(u(t) − 7.5) + Σ_s L_p,s · S_s(t) + policy_p(t) + noise N(0, 0.3)
```

- `u_p,1979` from economy-1979.json [med].
- `β_p`, cyclical sensitivity [est], fitted to the 1979 → 1982 changes [lo data]: NL 0.4, PE 0.5, NS 0.9, NB 0.8, QC 1.2, ON 0.95, MB 0.9, SK 0.55, AB 0.6, BC 0.8, YT and NT 0.5.
- `L_p,s`, sector loadings, are the `sectorWeightsEst` in economy-1979.json (energy, autos, manufacturing, forestry and mining, farm, fishery, finance, government).
- Sector shocks S_s (unemployment points for a weight of 1.0) [est]:

| Sector | Shock S_s(t) driven by |
|---|---|
| Energy | −20 × 4-quarter % change of the real producer netback × (1 − Canadianization uncertainty); drilling-rig migration to the US when the NEP's federal share exceeds 15% (+4 for 4 quarters); PIP grants (−1 per $500M) |
| Autos | −0.4 × (US auto sales % gap); Auto Pact safeguards; Japanese restraint quotas (+1 to Canadian output) |
| Forestry and mining | −0.12 × (US housing starts % gap) − 0.05 × metal price % gap |
| Farm | Grain price, the Crow rate (§5), drought draws |
| Fishery | Stock events, the 200-mile limit (1977), price support |
| Manufacturing | −0.6 × y − 0.05 × C$ real appreciation % + tariff protection |
| Government | Federal hiring and restraint (6 and 5), relocations |
| Finance | Interest-rate spread, bank failures |

Check against the record [lo data]: the hands-off run must put Alberta near 7.7 in 1982 and 10.8 in 1983 (the energy term carries the rise), BC near 12–14 (forestry), and Newfoundland highest throughout. These are M0 tolerance tests at ±1.5 points because the provincial data are [lo].

**Ridings.** A new data file `data/riding-economy-1979.json` gives each of the 282 ridings:
- `setting` (already in ridings-1979.json: rural 118, urban 98, suburban 66);
- `industryTags[]` with weights (for example `auto`, `steel`, `pulp`, `mining`, `fishery`, `grain`, `dairy`, `public_service`, `port`, `rail`, `defence_base`, `university`, `tourism`, `textiles`);
- `majorEmployers[]` (fictional unless the employer is a crown, a government facility or a public company with a documented closure; real private names only for documented events);
- `uMultiplier` (riding unemployment relative to the province: 0.7–1.6).

```
u_r(t) = u_p(t)·uMult_r + Σ_tag w_r,tag · S_tag(t) + localEvents_r(t)
```

Riding unemployment is shown on the riding office cork board (§6.1) and feeds the seat model's pocketbook term (§6.2).

### 2.10 Calibration targets and fit

The **hands-off run** means: the NPC government follows the historical track. The Crosbie budget is defeated on 13 Dec 1979; the Liberals win in Feb 1980; MacEachen's budgets (1980 with the NEP, 1981, 1982 with 6 and 5) and Lalonde's (1983, 1984) are applied as NPC budget packages; the Canada–Alberta deal lands in September 1981; Bouey is reappointed. Those inputs are the `HIST` and `HIST_FISCAL` objects in econ-sim.mjs.

**Annual fit of the prototype** (model, with the target from economy-1979.json in brackets):

| Year | Real growth % | CPI % | Unemployment % | Bank rate % | C$ (US¢) |
|---|---|---|---|---|---|
| 1980 | 1.7 (2.1 [firm]) | 11.2 (10.2 [firm]) | 7.3 (7.5 [med]) | 13.8 (13.0 [med]) | 86.1 (85.5 [hi]) |
| 1981 | 2.1 (3.5 [med]) | 12.1 (12.5 [firm]) | 7.7 (7.6 [firm]) | 16.3 (17.9 [med]) | 83.9 (83.4) |
| 1982 | −2.6 (−3.2 [firm]) | 10.0 (10.8 [firm]) | 11.1 (11.0 [firm]) | 15.1 (14.0) | 82.3 (81.0) |
| 1983 | 4.0 (2.6 [firm]) | 4.7 (5.8 [firm]) | 12.1 (11.9 [firm]) | 11.1 (9.5) | 79.9 (81.1) |
| 1984 | 5.6 (5.9 [med]) | 4.7 (4.3 [hi]) | 11.0 (11.3 [med]) | 11.4 (11.3) | 77.0 (77.2) |

**Fiscal fit** (fiscal years, $bn, restated basis [firm targets]):

| FY | Revenue | Spending | Deficit | Debt charges |
|---|---|---|---|---|
| 1979-80 | 43.0 (43.3) | 54.9 (55.3) | 11.8 (12.0) | 8.8 (8.5 [med]) |
| 1980-81 | 52.3 (53.2) | 67.7 (67.7) | 15.4 (14.6) | 11.0 (10.7) |
| 1981-82 | 66.5 (67.3) | 82.2 (83.0) | 15.7 (15.7) | 14.4 (15.0) |
| 1982-83 | 65.7 (67.4) | 95.3 (96.5) | 29.6 (29.0) | 16.7 (17.0) |
| 1983-84 | 66.0 (65.3) | 98.4 (97.6) | 32.5 (32.4) | 19.3 (18.0) |
| 1984-85 | 72.4 (72.0) | 107.6 (109.2) | 35.1 (37.2) | 22.7 (22.5) |

**Quarterly shape** (hands-off): the gap peaks at +0.5 in 1981Q1, falls to −7.1 in 1982Q4, and recovers to −1.8 by 1984Q4. Unemployment peaks at 12.5 in 1983Q1 (the real seasonally adjusted peak was about 12–13 in late 1982 [firm]). Inflation falls below 5% in 1983Q1.

**Tolerances for the M0 gate** (headless, 200 seeds with noise on):

| Variable | Tolerance on the annual mean across seeds | Notes |
|---|---|---|
| Real growth | ±1.0 pt each year; the sign of 1982 must be negative in ≥ 95% of seeds | |
| CPI | ±1.0 pt | |
| Unemployment | ±0.6 pt | The most visible number in the game |
| Bank rate | ±1.5 pt; the 1981 peak quarter ≥ 18 | **Currently missed** (model peak 17.2): raise d or add a 1981 dollar-run shock; see below |
| C$ | ±2¢ | |
| Federal deficit | ±$2bn each FY | |
| Provinces | ±1.5 pt (data [lo]) | |

**Known misses to fix in the M0 port:** (1) 1981 growth is low (2.1 against 3.5) because the model has no 1981H1 energy-investment boom: add a Canadianization takeover-financing term (the 1981 takeover wave pushed capital spending up before it pushed the dollar down). (2) The Bank rate peaks at 17.2 against a real 21 [firm]: the 1981 run on the dollar after the NEP needs a capital-flight term tied to the takeover wave, which also raises fxDef. (3) The 1981–82 peak-to-trough fall in output is about 3.3% against 5% [firm]. (4) 1983 rates fall too slowly. All four are the same missing mechanism (the NEP's capital-account shock), so one term should fix them.

### 2.11 What policy can do (counterfactual checks)

`counterfactuals.mjs`, same world inputs, one change each:

| Run | 1982 growth | 1983 unemployment | 1984 CPI | FY1984-85 deficit | Reading |
|---|---|---|---|---|---|
| A. Hands-off | −2.6 | 12.1 | 4.7 | 35.1 | The record |
| B. Crosbie budget passes, no NEP (18¢ tax, Crosbie oil schedule, restraint of 0.5% of GDP) | −1.9 | 11.4 | 4.9 | 26.5 | Inflation +0.9 in 1980; a slightly milder recession (no NEP confidence shock); a much smaller deficit. The political cost is in §3.7, not here. |
| C. Dovish governor (w_US 0.45, no dollar defence) | −2.4 | 12.0 | 5.7 | 28.5 | Rates 2 points lower by 1983; C$ 75¢ by 1984; inflation +1; growth 7.4 in 1984. The recession is still imported. |
| D. AIB-style controls 1980Q3–1982Q2 | −2.5 | 11.8 | 4.1 | 30.2 | CPI 9.9 in 1981 and 7.1 in 1982, then the rebound; rates lower; labour fury (§5.3) |
| E. Stimulus of 1.5% of GDP through 1982 | −1.2 | 11.6 | 5.2 | 35.0 | Unemployment 0.8 lower in 1982; costs $5–6bn; the deficit returns to baseline by 1984 because the economy is bigger |

These ranges are the design's statement of how much power a government has: **a player can move unemployment by about one point and inflation by one to three points over two years, at a price**. They cannot abolish the 1981–82 recession. That matches the consensus of the period's own model simulations [est].

### 2.12 Shocks, noise and the generated years

- **Noise:** N(0, 0.4) on the gap, N(0, 0.3) on inflation, N(0, 0.15) on unemployment each quarter, seeded and saved.
- **Event shocks** drawn by code (DESIGN §10 events): a national rail or postal strike (−0.2 gap for a quarter; postal strikes were real in 1981 [firm in outline]), a drought (farm sector), a major plant closure (riding), a bank failure (finance; CCB and Northland are 1985 [hi]).
- **After 1984** world inputs come from a seeded vector autoregression around trends: US growth 2.8 ± 2.5, US inflation drifting to 3–4, oil with a 15% chance a year of a ±30% shock, and the 1986 oil collapse and 1987 stock crash as soft anchors that fire with p_hist × (1 − δ_economy-world), where δ_economy-world stays 0 unless a rule in §12 changes it.

---
## 3. The federal budget as an object

### 3.1 The fiscal plan

A **FiscalPlan** is the single object a budget changes. The game always has a current one (the June 1979 plan is Chrétien's November 1978 budget carried forward [firm]). A budget, an economic statement or a mini-budget is a **diff** against it. Code projects every plan forward five fiscal years (April to March [firm]) through the macro model.

```json
{
  "id": "fp_1979_12_crosbie",
  "basis": "restated",                       // game simulates on the restated basis; speech text quotes the 1979 basis (economy-1979.json meta.fiscalBasis)
  "presentedBy": "npc_crosbie | player",
  "presentedOn": "1979-12-11",
  "status": "draft | cabinet | locked | tabled | ways_and_means_passed | enacted | defeated | lapsed",
  "tax":        { "...": "TaxParameters, §3.2" },
  "spending":   { "envelopes": ["EnvelopeLimit, §3.3"], "programs": ["ProgramLine, §3.3"] },
  "transfers":  { "...": "TransferRules, §3.4" },
  "energy":     { "...": "EnergyRegime, §3.5" },
  "debt":       { "...": "DebtProgram, §3.6" },
  "measures":   ["Measure, §3.7: the diff against the previous plan, each scored"],
  "forecast":   { "byFY": ["revenue, spending, deficit, debt, growth, CPI, u: Finance's forecast"], "bias": "Finance NPC optimism, §3.6" },
  "narrative":  { "speechDocId": "doc_...", "themes": ["restraint", "energy self-sufficiency"] },
  "secrecy":    { "knownBy": ["npc ids"], "leakRisk": 0.0 }
}
```

### 3.2 Revenue: the tax parameters

Every line is a parameter the builder exposes. Values are the June 1979 settings from economy-1979.json; tags as there.

**Personal income tax (federal)**

| Parameter | 1979 value | Tag | Notes for the model |
|---|---|---|---|
| Rate schedule | 13 brackets, 6% to 43% on taxable income | [med] | Exact thresholds [?]: load from the 1979 T1 General in M0. The builder edits rates and thresholds per bracket. |
| Indexation of brackets and exemptions | On, full CPI, since 1974 | [hi] | Options: full, capped (6 and 5 style: "6% then 5%"), off. Off produces bracket creep (revenue elasticity 1.5 instead of 1.0). Kept by MacEachen in 1980 at a cost of $1.58bn in 1981 [firm]. |
| Basic personal exemption | $2,650 | [lo] | Spouse, age, disability exemptions as further lines |
| Child tax credit | Refundable, since 1978 | [hi] | Amount per child [?]; income-tested |
| Federal–provincial: provincial rate as % of basic federal tax | ON 44, AB 38.5; Quebec runs its own tax with a 16.5-point abatement | [med] | Provinces respond to federal base changes automatically (tax-on-tax): a federal base change moves provincial revenue in the same direction (§3.8) |
| Capital gains inclusion | 50% | [hi] | |
| RRSP limit; RHOSP | RRSP limit [?]; RHOSP deductible since 1974 | [firm] RHOSP | RHOSP ended in 1985 [?] |
| Employment expense deduction, pension income, interest and dividend deduction ($1,000) | [?] | [?] | The $1,000 investment income deduction was a classic 1970s preference |
| Energy Tax Credit (Crosbie) | Did not exist; proposed at $80 per adult, $30 per child, refundable, income-tested | [firm] | A builder template |
| Mortgage Interest and Property Tax Credit (Clark's promise) | Proposed, phased 1980–82 | [firm] | A builder template |
| Canadian Common Stock Investment Plan | Proposed | [firm] | |

**Corporate income tax**

| Parameter | 1979 value | Tag |
|---|---|---|
| General rate, gross / provincial abatement / net federal | 46% / 10 pts / 36% | [med] |
| Small business rate, net federal | 15% | [med] |
| Manufacturing and processing deduction | [?] | [?] |
| Inventory allowance (3% of opening inventory) | [?] | [?] |
| Investment tax credit: general and regional rates | [?] (higher in Atlantic and designated regions) | [?] |
| Capital cost allowance classes (accelerated write-offs for M&P equipment) | [?] | [?] |
| Corporate surtax | None in force; Crosbie proposed 5% of tax (Wikipedia also says 1%) | [med] |
| Resource allowance (25% of resource profits in lieu of royalty deductibility) | [?] | [?] |

**Sales, excise and customs**

| Parameter | 1979 value | Tag |
|---|---|---|
| Manufacturers' sales tax, general rate | 9% (cut from 12% in Nov 1978: verify) | [lo] |
| MST exemptions | Food, drugs, production machinery, others [?] | [?] |
| Federal excise on gasoline (personal use) | 10¢ per imperial gallon (Turner 1975) | [med] |
| Excise on spirits, wine, beer, tobacco | Per-unit rates [?]; Crosbie's proposed increases are firm (spirits +11¢ a bottle, wine +43.9¢, beer +1¢, tobacco +10%) | [firm] proposals |
| Customs tariff | Average about 13–15% on dutiable imports before the Tokyo Round, phased to about 9–10% over 1980–87 | [lo] / [med] |
| Oil export charge | Per barrel, set to the world–domestic gap | [firm] in outline |

**Payroll**: UI premium rates, employee and employer [?]; set by the UI Act formula, but a budget can override them. CPP contribution rates belong to the CPP (joint federal–provincial), not to the budget.

**Scoring a revenue measure** (code):

```
static(yr)      = base(yr) × Δrate                                  base from the revenue block, projected
behavioural(yr) = −ε × static(yr)                                    ε: 0.10 broad PIT, 0.25 top bracket, 0.3 CIT, 0.5 excise on fuel (yr 2+), 0.8 capital gains (realizations)
macro(yr)       = feedback from the model run with and without the measure
cost(yr)        = static + behavioural + macro;   Finance's printed costing shows static + behavioural only (as real budget papers did)
```

The revenue block (econ-sim.mjs `fiscal()`) gives each base its driver: PIT on nominal income (elasticity 1.0 indexed, 1.5 unindexed); CIT on profits, about 7% per point of the gap with a two-quarter lag (so a recession halves it); MST on nominal manufacturing; customs on imports; excise per unit (unindexed, so it erodes with inflation unless raised); energy taxes on volume × price gap; non-tax revenue on nominal GDP and the Bank of Canada's profits (which rise with rates).

### 3.3 Spending: envelopes, programmes and machinery units

Spending is a three-level tree:

```
Envelope (PEMS; machinery-1979.json cabinetStructure.pems.envelopes)
  └ Portfolio (the minister's department; machinery portfolios[].id)
      └ Unit (agency, crown, programme; machinery units[].id)
          └ ProgramLine (what the money buys)
```

The ten 1979–80 envelopes [fairly sure] are: economic development, energy (separate from 1980–81), social affairs, justice and legal, external affairs and aid, defence, services to government, Parliament, fiscal transfers, and public debt. **Statutory** lines (OAS, Family Allowances, equalization, EPF, CAP, UI, debt charges) sit in envelopes but cannot be cut without a bill. The rest are **voted** in the Estimates.

**ProgramLine schema**

```json
{
  "id": "pl_dree_rdia",
  "unitId": "rdia",                         // machinery-1979.json unit; follows the unit if the PM moves it
  "portfolioId": "dree",                    // derived from the unit's current home
  "envelope": "economic_development",       // derived from the portfolio's committee
  "label": "Regional Development Incentives Act grants",
  "authority": "statutory | voted",
  "amount_fy": {"1979-80": 0.18},           // $bn [est]
  "driver": "discretionary | formula:<name>",   // formula lines (OAS, UI, CAP, EPF) are computed, not typed
  "instrument": "grant | transfer_persons | transfer_provinces | goods_services | capital | loan | loan_guarantee | crown_capital | tax_expenditure",
  "multiplier": [0.9, 0.6],                 // year one, year two (§3.7)
  "regionVector": {"NL": 0.12, "NS": 0.14, "NB": 0.12, "QC": 0.35, "MB": 0.07, "SK": 0.05, "...": "..."},
  "ridingTags": ["port", "fishery", "manufacturing"],
  "jobsPer$M": 18,                          // direct job-years per $M (1979 dollars) [est]: capital works 15–25, transfers 0
  "deliveryLag": 2,                         // quarters before money reaches the economy
  "competenceSensitivity": 0.4,             // how much the minister's department competence changes the yield (§3.7)
  "groups": {"Business": 1, "Labour": 1},   // interest-group stakes (DESIGN §4.2 list)
  "conf": "est"
}
```

**The 1979–80 spending tree** is seeded from two sources and reconciled to the firm total ($55.3bn): the 14 envelope lines in economy-1979.json `fiscal.spendingFY1979_80` and the portfolio and unit budget estimates in machinery-1979.json (which sum to about $53.5bn on the 1979 basis). M0 replaces both with the Public Accounts 1979–80 by vote.

| Envelope | FY1979-80 $bn [lo/est] | Main lines (machinery unit ids) |
|---|---|---|
| Public debt | 8.5 | `pdc` |
| Social affairs | about 18 | OAS/GIS 5.6 (`oas`), UI benefits 4.0 (`ui`), Family Allowances 1.7 (`fa`), CAP 1.9 (`cap`), Indian and Inuit Affairs (`iia`), CMHC social housing (`cmhc`), training and job creation (`training`), CBC and culture (`cbc`, `cc`, `cfdc`) |
| Fiscal transfers | about 9.2 | Equalization 3.4 (`equal`), EPF cash 5.2 (`epf_health`, `epf_pse`), other 0.6 |
| Defence | 4.4 | `cf`, `dcl`; veterans in social affairs (`dva`) |
| Economic development | about 5.5 | DREE (`rdia`, `gda`, `devco`, `pfra`), ITC (`itc_industry`, `tcs`, `canadair`), agriculture (`asb`, `cdc_dairy`, `clfb`), fisheries (`dfo_mgmt`, `fpsb`), transport subsidies (`ctc` Crow payments, `via`), science (`nrc`, `nserc`) |
| Energy | 2.0 | Oil import compensation (`emr_energy`), conservation; Petro-Canada capital (`petrocan`) |
| Crowns (spread across envelopes) | about 3.0 | CN, VIA, CBC, AECL, Post Office deficit (`post`), CMHC |
| External affairs and aid | 1.2 + 0.45 | `cida`, `ea_dip` |
| Services to government, justice, Parliament | about 8.3 | Public Works (`dpw`), Supply and Services, RCMP (`rcmp`), CSC (`csc`), Revenue (`rev_tax`) |

**Moving a unit moves its money.** When the PM transfers a unit by order in council (MACHINERY.md), every ProgramLine with that `unitId` changes portfolio and envelope at the next quarter. Its competence yield uses the new department's competence, which drops for 2–4 quarters after a reorganization (research-machinery.md §5). Moving a programme into an envelope with slack lets it grow; moving it into a crowded one squeezes it. The PM can starve or feed a cabinet committee by re-homing programmes, as real PMs did (DREE into DRIE, January 1982 [hi]).

**Competence and yield.** Each department has competence 0–100 (DESIGN §7.2). The real effect of a discretionary line is `amount × (0.6 + 0.4 × competence/100)` for lines with competenceSensitivity 1, scaled down for lower sensitivities. Waste is visible: the Auditor General's annual report (autumn) names the worst-yielding lines, which feed Public Accounts committee play (DESIGN §8.4).

### 3.4 Transfers to provinces

All three are code formulas run on each province's fiscal state (§3.8).

**Equalization** (Federal-Provincial Fiscal Arrangements Act; national-average standard in 1979, 50% of resource revenues included since 1978 [firm]):

```
for each province p and revenue base b in {PIT, CIT, sales, natural resources (50%), property and misc}:
  deficiency_p,b = stdRate_b × (stdBasePC_b − basePC_p,b) × pop_p
E_p = max(0, Σ_b deficiency_p,b)                    // paid by Ottawa
standard: "national_average" (1979) | "five_province" (ON, QC, MB, SK, BC: 1982 [firm]) | player-defined
override: Ontario excluded by agreement (1978 [firm]); a "personal income override" rule [?]
```

Rising oil prices raise Alberta's resource base and so the national-average standard, which raises everyone else's entitlement and threatens to make Ontario a recipient. That is the real 1978–82 problem [firm], and it emerges from the formula without scripting.

**Established Programs Financing** (1977 [firm]): cash plus tax points (13.5 PIT points and 1 CIT point [med]) for health and post-secondary education, escalated by per-capita GNP growth [firm]. Levers: the escalator (GNP, GNP − 2, capped at 6 and 5 as in 1982–83 [firm]), the cash share, conditions (the Canada Health Act's dollar-for-dollar penalty for extra-billing and user fees, 1984 [firm]).

**Canada Assistance Plan**: open-ended 50/50 sharing of provincial welfare [firm]. It is counter-cyclical by construction: `CAP = 0.5 × provincialWelfare`, where welfare rises about 5% per point of unemployment above 7.4 [est]. Lever: a growth cap on the richest provinces (the 1990 "cap on CAP" [fairly sure]), available any year as a bill.

**Tax room.** Abatements and tax-point transfers are budget measures too: the Quebec abatement (16.5 points), the provincial corporate abatement (10 points), and any new transfer of tax points. Giving room is a transfer that never appears as spending; the builder shows it as a "tax expenditure to provinces" line so it cannot hide.

### 3.5 Energy in the budget

The **EnergyRegime** block holds the administered price schedule and every energy tax and subsidy, because they cannot be scored separately: each depends on the gap between world and domestic prices.

| Item | Formula (per quarter) | 1979 setting |
|---|---|---|
| Domestic price schedule | P_dom path, set by federal–producing province agreement or imposed by statute | +$1 each January and July [lo] |
| Oil import compensation (spending) | imports_east × (world C$ − P_dom − PCC) | Imports about 0.4M bbl/day [?] |
| Oil export charge (revenue) | exports × (world C$ − P_dom) | In force [firm] |
| Federal energy excise | consumer volume × rate | 10¢/gal on gasoline [med] |
| PGRT, NGGLT, PCC, COSC, PIP grants, Crown back-in | NEP instruments [firm], available as builder templates whatever the party | Not in force |
| Federal share of wellhead revenue | Derived | About 10% [firm] |

The deficit effect is large and visible. Under the hands-off NEP track the energy lines run at $3–6bn a year on each side of the ledger (econ-sim.mjs `HIST_FISCAL`), which is why counterfactual B (§2.11) ends with a deficit $8.6bn smaller.

### 3.6 Debt, debt management and the forecast

**Debt charges** = Σ over the interest-bearing debt × the effective rate, where the effective rate moves 30% a year toward market rates [est] (economy-1979.json `debtRepricingShareYear`). Interest-bearing debt at March 1979: about $85bn [est], effective rate 9.6% [est]; the accumulated deficit was about $65bn [lo].

**DebtProgram levers** (Finance):
- maturity mix: T-bills / marketable bonds / Canada Savings Bonds / foreign-currency issues. Shorter debt reprices faster (cheap when rates fall, ruinous in 1981);
- the **Canada Savings Bond rate**, set each autumn: too low and the campaign fails (the shortfall goes to T-bills at market); too high and it is a windfall for savers that the Press notices (the November 1981 CSB paid 19.5% in its first year [fairly sure]);
- foreign borrowing: cheaper, but a C$ fall raises the charge (`charge × (e_issue/e_now − 1)`), and it shows up in the Economy dashboard as currency exposure.

**Finance's forecast.** The Finance NPC (or the player) publishes a five-year forecast with each budget. If the Finance minister is an NPC, code biases it by the minister's `optimism` trait (+0.3 to +1.0 points of growth [est]; real budgets of 1980–82 forecast deficits well below outturn [firm]). Outturn against forecast is what moves credibility (§2.8). The Economic Council of Canada (`ecc`, a machinery unit under the PM) publishes an annual review with the model's own unbiased forecast plus noise; a government can abolish it (the real abolition was 1992 [fairly sure]) and lose that check.

### 3.7 From a measure to effects

Every change in a budget is a **Measure**. Templates cover about 80 historical and plausible measures (§9); the builder also allows a generic parameter change, which code scores the same way.

```json
{
  "id": "m_crosbie_energy_tax",
  "label": "Excise tax on transportation fuels: +18¢ per gallon, effective midnight",
  "params": {"excise.gasoline": "+0.18/gal", "excise.diesel": "+0.18/gal"},
  "effectiveOn": "budget_night | next_quarter | next_january | on_royal_assent",
  "legalPath": "ways_and_means_then_bill | estimates | order_in_council | regulation",
  "score": {
    "revenue": {"1979-80": 0.25, "1980-81": 2.5, "1981-82": 2.6},           // $bn, from §3.2 scoring
    "stance": {"1980Q1": -0.55},                                              // % of GDP impulse into F(t) after multipliers
    "priceLevel": 0.5,                                                        // % CPI level, enters indirectTaxShock
    "incidence": {"q1": 0.9, "q2": 1.0, "q3": 1.0, "q4": 1.05, "q5": 1.05},  // relative burden per $ by income quintile
    "regionVector": "by vehicle-kilometres per capita",                       // West and rural pay more per head
    "salience": 0.9                                                           // how visible: pump prices are maximal
  },
  "groups":    {"Business": -1, "Labour": -2, "Farm": -2, "Resource/Energy": 1, "Environment": 1},
  "provinces": {"QC": {"temp": -6, "reason": "occupies provincial sales tax room"}, "AB": {"temp": 2}},
  "caucus":    {"ridingTags": {"rural": -3, "suburban": -2}},
  "promise":   null
}
```

**Instrument multipliers** used to build the stance F(t) [est; within the RDX2/CANDIDE range per research-economy.md]:

| Instrument | Year one | Year two | Price effect |
|---|---|---|---|
| Government goods and services, capital projects | 1.0 | 0.8 | — |
| Transfers to persons (OAS, FA, UI generosity) | 0.6 | 0.5 | — |
| Transfers to provinces | 0.5 | 0.6 | — |
| PIT cut (broad) | 0.5 | 0.6 | — |
| PIT cut (top bracket), capital gains | 0.2 | 0.3 | — |
| CIT cut, investment tax credit | 0.3 | 0.5 | — |
| MST cut | 0.6 | 0.5 | −0.5% CPI level per point of MST |
| Excise increase | −0.4 | −0.4 | +0.6 × the tax's share of the price |
| Energy price held below world (compensation) | 0.3 | 0.3 | Holds P_dom: lower oilPass |
| Crown capital (CN, Petro-Canada) | 0.7 | 0.5 | — |
| Loan guarantee (bailout) | 0.1 | 0.1 | Prevents a sector shock in named ridings (§6.3) |

`F(t) = Σ_m multiplier_m(age) × size_m(t) / nominalGDP(t) × 100`; the engine computes F directly from the measures, and aF in §2.4 is only used for the aggregated historical stance.

**Approval among groups.** Each interest group in DESIGN §4.2 has a national mood toward the government, M_g ∈ [−100, 100], and a per-province mood. After budget night:

```
ΔM_g = Σ_m salience_m × stake_m,g × 6 × frame        stake ∈ [−3, +3]; frame from the speech (§4.7): 0.7–1.3
ΔM_g also drifts each quarter with the group's economic interest: Labour −2 per point of unemployment rise; Business −1 per point of real-rate rise and +3 per point of growth; Farm with grain prices and the Crow; Resource/Energy with the netback
```

**From groups and pocketbooks to the polls.** The weekly Gallup drift (DESIGN §9.3) gains two terms, each footnoted:

```
budgetReception = 0.04 × Σ_g popWeight_g × ΔM_g          once, spread over 3 weeks; typical budget ±1 to ±4 points
economicVote    = −0.6 × Δu(over 6 months) − 0.15 × (π − 6) − 0.10 × (mortgage5y − 12)   per quarter, against the governing party
```

`economicVote` is national; the seat model gets a riding version in §6.2.

**Provinces.** Each measure's provincial fiscal impact (lost transfers, tax-on-tax revenue changes, energy revenue) is computed in dollars, then `Δtemp_p = −8 × impact_p / provincialRevenue_p × 100 + ideology term + red-line hits`. A red-line hit is a −15 temperature shock and a premier action from the premier's menu (§3.8).

**Caucus.** Each government MP NPC computes a riding-exposure score from the measure's ridingTags and regional vector. Exposure below −4 raises that MP's Discontent; above a threshold (Loyalty-adjusted) the MP's whip compliance on the budget votes falls by 5–20 points, and the MP appears in the whip's list as "soft". A backbench player sees the same exposure score for their own riding on the budget-night card.

### 3.8 Provinces as fiscal actors

Each province has a reduced fiscal block (revenue by PIT, CIT, sales, resources, transfers; spending by health, education, welfare, debt) [est from §9A provincial data, to be verified]. It reacts to federal measures automatically (tax-on-tax, transfers, energy shares) and through its premier NPC:

| Premier move | When | Effect |
|---|---|---|
| Public denunciation | Temperature falls 10+ in a week | Press event; Gallup −0.5 in that province |
| Matching or offsetting provincial budget | Next provincial budget | E.g. Parizeau's Quebec response to the energy tax |
| Production cut (producing provinces) | Federal share of wellhead revenue above the premier's red line (Lougheed: 15% [est]) | Lougheed's 60,000 b/d cut over nine months (April 1981 [firm]): an energy-sector shock and a federal import-compensation bill |
| Court reference | Measure touching provincial jurisdiction | A Supreme Court reference arc (the 1982 Alberta export-tax case [?]) |
| Withhold cooperation | Any | Blocks federal–provincial agreements (GDAs, EPF renegotiation, the constitution) |

**Provincial budgets** are events on each province's calendar (spring). An NPC provincial treasurer sets the provincial deficit and taxes by a simple rule (target the previous deficit, adjusted for transfers and the cycle). A player who is a provincial treasurer or premier (DESIGN §9A.4) uses a reduced builder with the same screens (§7.1).

---

## 4. The budget process as play

### 4.1 The budget year

The fiscal year runs from 1 April [firm]. A budget can come in any month; the period's budgets fell in October, November, December, February, April and June (economy-1979.json `historicalBudgets` [firm]). The engine runs this cycle from the date the Finance minister picks:

| Week (B = budget day) | Step | Who acts | Mechanic |
|---|---|---|---|
| B−16 | Fiscal outlook | Finance officials (NPC) | Code produces the status-quo projection and the "fiscal room" memo |
| B−14 to B−10 | Fiscal framework at Priorities and Planning | PM, Finance, P&P | Deficit target, envelope limits (§4.3) |
| B−12 to B−6 | Consultations | Finance minister, groups, provinces | Meetings with lobby NPCs; finance ministers' conference (§4.4) |
| B−10 to B−5 | Envelope fights | Ministers, committee chairs, Treasury Board | Asks, trades, reallocations (§4.5) |
| B−6 to B−3 | Budget building | Finance minister (and the PM's veto) | The builder (§7.1); officials' costing; the speech draft |
| B−3 to B−1 | Lock-down | Finance, printers | Secrecy and leak rolls (§4.6) |
| B | Budget night | Finance minister; the whole House | Lock-up, speech, ways and means motion tabled, broadcast (§4.7) |
| B+1 to B+6 sitting days | Budget debate | All MPs | Amendment and subamendment votes: confidence (§4.8) |
| B+2 to B+30 | Implementation | Finance, House | Ways and means motions, tax bills, regulations; measures can lapse (§4.9) |
| Continuous | Estimates and supply | Treasury Board, committees, opposition days | Main Estimates by 1 March [?], supplementaries, interim supply (§4.10) |

### 4.2 Who plays what

| Player position | What they do in the budget cycle |
|---|---|
| **Prime Minister** | Sets the fiscal framework with Finance; adjudicates envelope fights at P&P; holds a veto on any measure; can move programmes between envelopes by moving their units (MACHINERY.md); decides whether to make the budget vote a confidence matter beyond the convention (it already is). |
| **Minister of Finance** | Builds the budget; runs consultations; writes the budget speech (judged); manages secrecy; pilots the ways and means motion and the tax bills; owns the Bank of Canada relationship, the debt program and the forecast. |
| **President of the Treasury Board** | Owns the Estimates, envelope reserves and spending control (TBS, Comptroller General); runs the restraint exercises ("find 3% in your department"); wage policy for the public service. |
| **Spending minister** | Submits asks with costings (a Memorandum to Cabinet, DESIGN §7.2); defends their envelope; trades support; delivers programmes, whose yield depends on department competence. |
| **Minister of State for Economic Development** (and later MSSD) | Chairs the envelope committee; allocates within the envelope; the real power broker of PEMS. |
| **Government backbencher** | Caucus budget committee submissions; lobbying the Finance minister for a riding measure; voting; selling the budget at home; the riding exposure card shows what it does to their seat. |
| **Opposition critic** (Finance or a spending file) | Pre-budget positioning; the reply speech; the amendment wording; costing attacks; estimates committee grilling; opposition days. |
| **Journalist** | Lock-up story (write it in 3 hours), leak hunting, the Commentariat budget columns. |
| **Premier or provincial treasurer** | Federal–provincial finance ministers' meetings; reactions; the provincial budget. |
| **Lobby-linked player** (party bagman, business or labour background) | Pre-budget submissions on behalf of groups; donor pressure (DESIGN §4.1 donor list reacts to measures). |

When a position is held by an NPC, code runs its step with the NPC's traits and the GM narrates the outcome.

### 4.3 The fiscal framework (P&P)

A negotiation between the PM and the Finance minister, then ratified by Priorities and Planning. It is a group thread (DESIGN §11A) with a code-built menu.

- **Inputs on the table** (from code): the status-quo deficit projection; fiscal credibility; the governor's view (a one-paragraph letter voiced by the GM from code-set content); the Economic Council's forecast; polls; the promise ledger's fiscal promises (mortgage-interest deductibility, Petro-Canada, the stimulus Clark promised [?]).
- **Choices**: a deficit target for the next two fiscal years (in $0.5bn steps); envelope limits for each of the ten envelopes (each ± up to 10% of the status-quo path); the size of the central reserve; the energy pricing stance; whether to cut or index statutory programmes (needs a bill).
- **Resolution**: code checks the framework is arithmetically consistent with the projection (no hidden "savings to be identified" above 1% of spending; above that, a credibility penalty of −3 per $0.5bn). The PM NPC's acceptance uses the DESIGN §7.2 decision weights, where the Finance minister's memo grade is the memo term.

### 4.4 Pre-budget consultations

Historically these were private: the Finance minister met business, labour and provincial treasurers; the Commons finance committee's formal pre-budget hearings began only in 1994 [fairly sure]. The game follows that.

- **Group meetings**: one scene each (npc_turn) with a lobby NPC from a code-built list: Business Council on National Issues (founded 1976 [fairly sure]), Canadian Manufacturers' Association, Canadian Federation of Independent Business, Canadian Labour Congress, Canadian Federation of Agriculture, Canadian Petroleum Association and IPAC, the Canadian Bankers' Association, the Consumers' Association of Canada, the Canadian Council on Social Development. Each brings a **brief** (code: its top three asks from its interest vector and the economy) and a stance. A meeting can move that group's mood by up to ±5 before budget day and commits nothing unless the minister makes a promise, which enters the promise ledger.
- **Finance ministers' meeting**: federal and provincial treasurers. Premiers' red lines are revealed here (code reveals one red line per province per meeting, more with a high regard).
- **Caucus**: the government caucus's budget committee files a submission (written by player backbenchers; judged as a policy memo) whose grade sets the caucus pressure term (DESIGN §7.2, 10%).
- **Leaks during consultation**: every meeting where the minister reveals intent rolls a leak (15% + 10% per hostile participant).

### 4.5 Envelopes and spending fights

PEMS rules [fairly sure] are code rules:

1. Each envelope has a limit and a reserve (3–5% of its limit [est]).
2. A new spending ask must be funded from the envelope's reserve or by cuts inside the envelope. The committee (its chair and members, mostly NPCs) ranks the asks.
3. Crossing envelopes needs P&P: the asking minister writes an MC; the PM decides with the DESIGN §7.2 weights.
4. Statutory programmes count against their envelope but are cut only by a bill.
5. **Treasury Board** controls the release of money even after approval (a 1–3 quarter lag, longer with low TB competence) and runs restraint: an across-the-board cut instruction makes every department choose (the NPC chooses its lowest-salience lines; a player minister chooses on a screen).

**A spending ask** is a ProgramLine draft plus an MC. Code scores its effects with §3.7 and shows them to the committee; the committee's vote depends on members' regional interests (the regionVector against their ridings), regard for the sponsor, and the envelope's remaining room. Trading is explicit: an IOU from the favours ledger can buy a committee vote.

**Restraint exercises** (6 and 5, the November 1984 Wilson cuts of $4.2bn [firm]) are a cut target spread over envelopes. Each line a minister gives up has visible group, riding and provincial costs; the opposition and the press get a list.

### 4.6 Secrecy, the lock-up and leaks

Budget secrecy was a strict convention: a leak of tax measures before the speech was treated as grounds for the Finance minister's resignation [fairly sure; a 1963 precedent and the April 1989 Wilson leak, when Wilson presented the budget early, are both firm in outline]. The game makes secrecy a resource:

- **knownBy** list: everyone who has seen tax measures (Finance officials, the PM, the PMO, printers, ministers briefed early). Each name adds leak risk: officials 0.2% a week each, ministers 1%, the PMO 1.5%, a minister with a high-Rumour aide 3%, printers in the last 10 days 0.5% a day [est].
- **Tax changes are market-sensitive.** A leaked tax measure lets people act on it (forestalling: a rush to the pumps, to sell shares, to buy tobacco), which costs revenue: the measure's first-year yield −10% to −40% [est].
- **Leak consequences**: the opposition demands the minister's resignation (a Pressure meter at 70 immediately, DESIGN §7.4); credibility −5; the PM decides: hold the minister (Press −10), accept resignation (a shuffle), or **bring the budget forward** (as Wilson did in 1989: the speech is delivered that night with a press conference instead of the House; the opposition protests procedure).
- **Who leaks**: code rolls by NPC traits (ambition, grievance, Rumour) or a journalist player's source work (DESIGN §9C.3 pipeline). A journalist who obtains budget papers faces an editor's decision and a police inquiry roll [est 30%].
- **The lock-up**: on budget day, journalists and analysts read the documents for several hours in a locked room before the speech [lock-up existence and length in 1979: ?]. A journalist player gets a 3-hour timed composer slot to file before the speech ends; the story's grade sets its pickup and how the budget is framed in the first news cycle.
- **The shoes.** Finance ministers buy new shoes for budget day [fairly sure as a tradition]. Crosbie wore **mukluks** made by Inuit craftspeople for his December 1979 budget [fairly sure]. The player's choice of footwear (new shoes, old shoes, a regional symbol) is a free cosmetic choice with a small Press and regional effect (±1), and the GM always mentions it in the broadcast.

### 4.7 Budget night and the speech

**If the Finance minister is a player**, they write the budget speech in the Composer.
- Kind `budget_speech`. Judged length cap: 2,000 words (real budget speeches ran longer; text past the cap is printed in Hansard but not judged, and the player is told).
- **Rubric weights** (code, added to DESIGN §13.3's table): clarity .15, message .20, relevance .15, persuasion .25, audience_fit .15, authenticity .10 (here: whether the speech's claims match the fiscal plan).
- **Claim lint (code, before judging).** The speech's numbers are extracted and checked against the FiscalPlan: a stated deficit, tax rate, programme amount or forecast that contradicts the plan by more than rounding is a `factual_error` flag (DESIGN §13.4: −0.15 Q each and a 25% chance the opposition calls it out the next day). Promises in the speech ("no new taxes on…") are written into the promise ledger automatically.
- **What the grade does**: it sets `frame` (0.7 at Score 25 to 1.3 at Score 90) in the group-approval equation (§3.7), adds credibility (+3 for a Success, +6 for a Triumph, −4 for a Flop), and sets the opening Press line on budget night. **It never changes the measures' fiscal or economic effects.** A brilliant speech sells a bad budget for about three weeks; then the pocketbook terms take over.
- **The broadcast**: a `narrate` request after the speech: the speech's key lines, the opposition leaders' reactions (NPC lines from their menus), markets the next morning (code numbers: the C$ and bond yields move by `prem` and confidence effects), the premiers, the lock-up headlines, and the shoes.

**If the Finance minister is an NPC**, code applies the NPC's budget (§4.11) and the GM writes a 300-word speech excerpt in the minister's voice from the measure list; players respond.

### 4.8 The ways and means motion and the budget debate

- With the speech the Finance minister tables a **notice of ways and means motion** for the tax measures [firm in outline]. The House debates the budget motion ("That this House approves in general the budgetary policy of the government"): up to six sitting days [fairly sure, S.O. of the period].
- The Official Opposition moves an **amendment**, and a third party may move a **subamendment** [firm in outline]. The 13 December 1979 defeat came on the NDP subamendment moved by Bob Rae, 139–133 [firm].
- **Every vote in the budget debate is a confidence vote** (DESIGN §8.7). It is resolved by the confidence engine (DESIGN §7.3), with the budget's caucus exposure (§3.7) feeding whip compliance and the SoCred Deal object holding the excise tax term.
- **Player play in the debate**: speeches (DESIGN §8.2, a budget debate slot is a major debate slot), whip work, the SoCred deal, the opposition's amendment wording (a written motion, judged; its grade moves soft NPC votes by up to 2 in a minority).
- **Effective dates**: a measure "effective at midnight" (excise, energy charges) is collected from budget night under the ways and means motion. If the government falls, collection stops and refunds follow [design default; the 1979 18¢ tax was rolled back [firm]].

### 4.9 Implementation

Tax measures need bills (Income Tax Act, Excise Tax Act, Customs Tariff amendments), which follow the DESIGN §8 bill arc: second reading, committee, report, third reading, the Senate. A measure not enacted within its session lapses at prorogation unless reinstated. Spending measures need Estimates authority (§4.10) or a programme bill. Regulatory measures (§5) follow their own instruments. The Implementation tracker on the Fiscal Monitor (§7.2) shows each measure's legal status.

### 4.10 Estimates and supply

- **Main Estimates**: tabled before the fiscal year [?: the 1 March convention], referred to standing committees, which examine them and are deemed to have reported by a fixed date [fairly sure for the post-1968 rules]. Committee hearings are play: grill a minister on a vote (DESIGN §8.4), reduce a vote (an opposition amendment to reduce is allowed; to increase is not [firm in outline]).
- **Supplementary Estimates**: in-year; the vehicle for new money between budgets.
- **Supply periods and opposition days**: the post-1968 business of supply: three supply periods ending in December, March and June, with allotted (opposition) days totalling about 25 a year [fairly sure]. Each supply period ends with the appropriation bill, a confidence vote.
- **Interim supply**: a quarter or so of the year's voted money, passed before 1 April so government can operate.
- **Governor General's special warrants**: when Parliament is dissolved and supply has run out, the government can spend by special warrant [firm in outline; their use in the 1979–80 dissolution is ?]. A warrant is an event card with Press risk.
- **A supply defeat** brings the government down exactly as a budget defeat does.

### 4.11 NPC budgets (hands-off and otherwise)

When the Finance minister is an NPC:
- **On the historical track** (δ_govt low), the NPC applies the real budget's measure set from `historicalBudgets` (Crosbie 1979, MacEachen 1980–82, Lalonde 1983–84) as packages, adjusted for the actual economy (an NPC will not raise a tax already raised by a player government).
- **Off track**, the NPC builds a budget by rule: start from the status quo; hit the framework's deficit target; choose measures from the template library weighted by party ideology (`econ` axis, DESIGN §11.3), the minister's traits, the promise ledger, group moods and the regions the party needs. A PC NPC prefers restraint, energy price convergence and mortgage-interest relief; a Liberal NPC prefers Canadianization, transfers and tax reform; an NDP Finance minister (in a coalition or accord) prefers public investment, tax fairness and price controls on energy. All draw from the same scored templates.

### 4.12 The opposition's budget play

- **Pre-budget**: an alternative budget or a "fiscal stance" statement (judged); positioning questions in QP ("Will the minister rule out a gas tax?") that raise Pressure meters and can box in the Finance minister (a ruled-out measure gets a promise-ledger entry).
- **Budget night**: the Finance critic's reply speech (opening the debate the next sitting day, judged) and the leader's scrum line.
- **Costing attacks**: the opposition can commission a costing from an outside forecaster (the Conference Board, a bank economist, an academic: NPC sources with a credibility score) or the Economic Council. There is no Parliamentary Budget Officer (created 2006 [firm]). A costing that contradicts Finance's by more than 20% becomes a story.
- **Committee**: estimates hearings and the Public Accounts committee (opposition chair; the Auditor General's report).
- **Opposition days**: a motion condemning a measure; in a minority, a confidence-worded motion is the leader's call (DESIGN §7.4).

### 4.13 Mini-budgets, economic statements and emergencies

- **Economic statement** (Wilson, 8 November 1984 [firm]): a mid-year fiscal update with spending cuts and a few measures; it is a FiscalPlan diff without a ways and means vote unless taxes change.
- **Emergency packages**: bailouts (B19 in DESIGN: Chrysler 1980, Massey-Ferguson $250M 1980 [firm], Dome 1982), back-to-work legislation, disaster relief. Each is a cabinet decision record with a fiscal diff and a loan-guarantee contingent liability that can later turn into spending (code rolls default risk by sector health).
- **A budget in an election year**: the "pre-election budget" effect: measures timed to land before polling day carry `salience × 1.3` and `credibility −2`.

---
