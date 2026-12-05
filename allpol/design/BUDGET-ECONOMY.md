# AllPol: The Federal Budget and the Economy

**Companion to DESIGN.md** (revision 4). It expands §7.1 (governing meters), §7.2 (envelopes and the budget decision), §7.3 (the budget as a confidence vote), §8 (supply and debates), §12.3 (the divergence index), §13 (code owns numbers) and §15 (screens). DESIGN.md is being edited elsewhere, so nothing here changes it directly; `design/INTEGRATION-NOTES.md` lists the exact edits the DESIGN maintainer should fold in, and §12 summarizes them. **Revision 2** applies two review passes (realism: an economist and a former PCO official's reading; playability and feasibility).

**Owner request (verbatim):** "allow the PM to rename and change ministries; they would decide the agencies, etc... that the minister/ministry is in charge of. Likewise, the federal budget is a big deal and needs a lot of detail to be brought in - the economics in game need to be impacted by the budget, regulatory environment, etc..." This document covers the second half. The machinery half (moving units between ministers) is the subject of its own companion, `design/MACHINERY.md`, and of `data/machinery-1979.json`. The two meet at one point: **every spending line and every regulatory lever in this document belongs to a machinery unit**, so whoever the PM puts in charge of a unit controls its money and its levers (§3.3, §5.1).

**Inputs:** `data/economy-1979.json` (baseline numbers, every value tagged), `data/machinery-1979.json` (24 portfolios, about 140 units, PEMS envelopes), the research notes `research-economy.md` and `research-machinery.md` in the scratchpad.

**Reference implementation:** `design/calibration/econ-sim.mjs` is a runnable prototype of the quarterly model and the fiscal block (`node econ-sim.mjs`, `node econ-sim.mjs --calibrate`). `design/calibration/counterfactuals.mjs` runs the five policy experiments quoted in §2.11. They are design tools, not shipped code; `engine/econ.js` will port them.

**Prototype version and model spec are not the same thing (revision 2).** The numbers in §2.10 and §2.11 are outputs of the **v0 prototype** as it stands. Two review passes (realism and playability) found that several v0 results come from hand-set plugs rather than from the mechanism: the fiscal stance is typed in rather than computed from the budget, the fiscal fit uses per-year plugs, and wage controls get a free lunch. The equations in §2.4 are now the **v1 spec** that the M0 port must implement. Where v1 differs from v0, the text says so ("v1 change") and states what the rerun is expected to show. No v0 number is quoted as a finding where the reviewers showed it to be an artefact.

**Companions.** `design/MACHINERY.md` (the machinery of government; who holds which unit and lever) and `design/INTEGRATION-NOTES.md` (the exact edits DESIGN.md needs, to be applied by the maintainer).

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
2. **The world is real; Canada's response is yours.** World inputs (US rates and growth, world oil, the US dollar, US housing) are hard anchors that follow history, as DESIGN §12.3 already says (`economy` δ = 0). What changes is the **domestic transmission**: taxes, spending, administered energy prices, the governor's reaction, regulation, confidence. A player cannot stop the Volcker shock. A player can decide whether Canada imports it at 21%. **Nobody in the game can see the world path in advance:** every forecast, including the Budget Builder's preview, projects world inputs from the consensus outlook of its date (§3.6), not from the history the engine will actually play.
3. **Hands-off reproduces history.** With the NPC government following the historical track (the Crosbie budget defeated, the NEP, 6 and 5, the Lalonde budgets), the model must return the real 1979–84 path within the tolerances of §2.10. Any divergence the player sees is then theirs.
4. **Lags are the drama.** Rates bite after two quarters; a budget's full effect arrives in four to six; a recession raises unemployment for years after (hysteresis). A government is blamed for the economy it inherited, and credited for the one it leaves to its successor. The UI always shows "this quarter's numbers were mostly set by decisions made before 1 January".
5. **Every effect is legible.** Each published number carries a footnote of its inputs, in the style of the poll footnote (DESIGN §9.3): "Unemployment 11.6% (+0.9): US recession −0.5 gap; Bank rate 17% two quarters ago −0.8 gap; business confidence −0.3 gap." That answers the forum polsims' "biased modeller" complaint here as it does for polls. The contributions are computed, not narrated, by the attribution method in §2.4.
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
| Federal monthly statement of revenue and spending (the "Monthly Statement"; the title "Fiscal Monitor" may be anachronistic for 1979 [?]) | Monthly, about 6 weeks after month end [?] | Accounting lags, not error | Final at Public Accounts (autumn) |
| Business and consumer confidence | Quarterly (Conference Board style surveys [?]) | ±3 points | No |

The **release calendar** is on the Economy dashboard (§7.3). Releases are events: a bad LFS Friday is a QP topic the following Monday.

### 2.2 World inputs (exogenous, hard anchors)

Quarterly series from 1979Q1 to 1984Q4 are in `WORLD` in econ-sim.mjs. After 1984 the generated years draw them from a seeded stochastic process around plausible trends (§2.12).

| Series | Source tag | 1979 → 1984 shape |
|---|---|---|
| US federal funds rate | [hi] annual, quarterly [est] | 10.2 → 17.8 (1981Q2) → 8.7 (1983Q1) → 11.4. **Narrative only in v1** (the governor's letters, the press); the reaction function reads the T-bill below |
| US 3-month Treasury bill (v1 addition) | [?] load in M0 | Runs 1.5–3 points under fed funds in 1980–81. The comparator for the Bank rate, because from 13 March 1980 the Bank rate was the Canadian 3-month T-bill + 0.25 [hi] |
| US real growth (annualized q/q) | [hi] shape, [est] quarters | −8.0 in 1980Q2; −6.1 in 1982Q1; +9.4 in 1983Q2 |
| US CPI inflation | [hi] | 13.5 peak 1980 → 3–4 by 1983 |
| World crude, US$/bbl | [hi] annual (BP) | 16 (1979Q1) → 40 (1979Q4) → 29 (1983) |
| Broad US dollar index (1979 = 100) | [med] | 100 → 152 (the 1981–85 dollar surge) |
| US housing starts (millions) | [med] | 1.8 → 0.9 (1981Q4) → 1.9 |
| `pcom`: non-energy commodity price index, US$ (Bank of Canada-style: metals, forest products, grain, fish) (v1 addition) | [?] load in M0 | Falls sharply in 1981–82. Canada's 1981–82 recession and the C$ slide were heavily terms-of-trade driven, so `pcom` enters the IS curve, the dollar and the provincial sector shocks (§2.4, §2.9) |

### 2.3 State variables

| Symbol | Meaning | Unit | Start (1979Q2) |
|---|---|---|---|
| y | Output gap | % of potential | +0.3 [est] (v0 used +1.0, which with u* 7.3 contradicted Okun's law and drove u to 6.8 in 1980Q1) |
| Y* | Potential output | index | growth 3.0%/yr to 1980, 2.6% after [est] |
| u, u* | Unemployment rate and its natural rate | % | 7.5 [med]; u*₀ = u₀ + okun·y₀ ≈ 7.6–7.8 [est] |
| lf | Labour-force participation index (v1) | 1979 = 100 | 100 |
| bankCred | The Bank's anti-inflation credibility (v1) | 0–100 | 40 [est] |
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
F(t)  = fiscal impulse computed by the fiscal block (below), % of potential GDP
r(t)  = i(t−2) − πᵉ(t−2)                     real Bank rate, two-quarter lag
y(t)  = φ·(y(t−1) − F(t−1)) + F(t)
        + aUS·(gUS(t) − 2.75)
        − aR·(r(t) − r*)
        + aOil·Δ%oil_world_C$(t)
        + aCom·Δ%pcom(t, 4-quarter)          v1: terms of trade, aCom ≈ 0.06
        + aConf·(C_b(t) − 50)/50 + 0.4·(C_c(t) − 50)/50
        + regulatory and sector terms (§5.4)
```

A sustained impulse holds the gap up, and fades only when it is withdrawn. That makes a "stimulus" an object with a cost every quarter it runs, which is what the player pays for in the fiscal block.

**The budget drives F(t) (v1 change; the reviewers' highest-impact fix).** In v0, `HIST.fiscalImpulse` was a hand-typed series (+1.0% of GDP by 1984), independent of the fiscal block, so the macro model never saw what a budget did. In v1:

```
F(t) = Σ_lines multiplier_line(age) × Δ(cyclically adjusted primary flow_line)(t) / Y*_nominal(t) × 100
       flows on the spending side use deliveredSpending (§3.3), never planned
       revenue-side flows use the measure's static + behavioural yield (§3.2), with the sign reversed
       non-budgetary lines (loans, crown capital; §3.1) enter at their own multipliers but not the deficit
each quarter: iterate run(macro) ⇄ fiscal() to a fixed point (|ΔF| < 0.005), normally 2–3 passes
```

`aF` survives only as a cross-check: the v1 F path for the hands-off run should be within ±0.3 points of the v0 hand series in every year, or the difference must be explained. Every policy change in the game (a measure, a lapse caused by a reorganization, a programme moved to a starved envelope) now reaches output through the same channel.

**Attribution (the footnotes; computed, not narrated).** Each quarter, after the authoritative solve, code re-solves with one input group at a time reset to its hands-off baseline: (1) world inputs, (2) the Bank's deviation from its baseline path, (3) each budget's measures (one group per budget), (4) lever settings, (5) controls, (6) confidence shocks, (7) machinery delivery (lapses and delivery quality), (8) noise. `contribution_g = full − reset_g`. About 10 extra solves of 25 equations a quarter, which is trivial in JS. The save stores about 8 numbers per published series per quarter. The same machinery produces the dotted hands-off line (§7.3), a "without your budget" line, and the Budget report card (§4.7). Contributions do not sum exactly in a lagged, partly non-linear model; the residual is shown as "interaction" and is kept below 15% of the total in tests (§10).

**Unemployment (Okun, with hysteresis)**

```
lf(t)  = lf(t−1) + 0.3·Δy(t)                                  v1: participation responds to the cycle
u*(t)  = u*(t−1) + h·(u(t−1) − u*(t−1))                       h ≤ 0.05 in v1 (v0: 0.08, at its bound)
         − 0.02·(u*(t−1) − u*_struct(t))                       v1: decay toward the structural rate
         + UI-generosity term (§5.2)
u*_struct(t) = 7.5 + UI term + demographic term (baby-boom entry fading after 1980) [est]
u(t)   = u(t−1) + κ·(u*(t) − okun·y(t) − u(t−1)),  with u measured on the labour force lf
```

Hysteresis is why unemployment stays above 11% in 1984 after growth returns, as it did [firm]. In v0 it drove u* from 7.3 to 9.8 by 1984Q4, at the top of published mid-1980s NAIRU estimates (about 8–9.5), which made every recession-era policy look permanent. v1 caps it and adds decay; the 1984 target for u* is 8.5–9.0 (§2.10). The participation term carries part of the cycle that v0 forced onto a too-high Okun coefficient.

**Inflation (expectations-augmented Phillips curve)**

```
π_LR(t)   = π_tgt(t)                                  v1: the governor's goal, not a hidden constant
w_LR(t)   = 0.05 + 0.25·bankCred(t)/100               v1: anchoring depends on the Bank's credibility
anchor(t) = w_LR·π_LR + (1 − w_LR)·πᵉ(t−1)
π(t) = λ·π(t−1) + μ·πUS(t) + (1 − λ − μ)·anchor(t)
       + β·y(t−1)
       + oilPass·Δ%P_dom(t)                          (domestic administered oil price, not the world price)
       + fxPass·max(−Δ%e(t)·4, −10)                   (depreciation passes through; capped)
       + 2.4·indirectTaxShock(t)                      (a 1% price-level tax shock adds 0.6% to the level)
       + ctrl·controls(t)                             (intensity 0–1; a full AIB = 1; 6 and 5 capped at 0.3)
       + (controls(t) = 0 ? rebound·K(t−1) : 0)
K(t)  = controls(t) > 0 ? K(t−1) − ctrl·controls(t)·coverage : K(t−1)·(1 − rebound)
        coverage: AIB-style economy-wide controls 1.0; 6 and 5 (federal pay and administered prices) 0.2
πᵉ(t) = 0.8·πᵉ(t−1) + 0.2·(π(t) − ctrl·controls(t))  (controls do not buy credibility)
bankCred(t) = bankCred(t−1) + 1.25 per quarter while π is falling and above π_tgt
              − 5 on a dovish appointment, −25 on a directive, −2 per quarter that π rises above π_tgt + 3
```

The domestic price, not the world price, enters inflation. That is the made-in-Canada oil price's whole political economy: holding P_dom down holds inflation down and the deficit up (§3.5).

**Why the v1 changes.** v0 used a fixed long-run anchor (π_LR 4.6, w_LR 0.17) that pulled expectations to 4.6% whatever policy did. That made the 1983 disinflation too fast (1983Q1 at 3.5% annualized) and meant even a reckless post-1984 government converged on 4.6%. In v1 the anchor is the governor's goal, weighted by how far markets believe him, so a dovish appointment or a directive de-anchors expectations (the point of §2.6). v0 also released the stock built under 6 and 5 at 25% a quarter on decontrol, giving a spurious 6.2% inflation spike in 1984Q3–Q4 (actual: about 4%). 6 and 5 covered only federal pay and administered prices and had no measurable catch-up, so its coverage is 0.2 and in HIST its intensity is 0.3 for 1982Q3–1984Q2.

**The Bank of Canada (NPC governor, §2.6)**

```
πU(t−1)   = π(t−1) − ctrl·controls(t−1) + rebound·K(t−1)       v1: underlying inflation (the governor looks through controls)
taylor(t) = r* + πU(t−1) + 0.5·(πU(t−1) − π_tgt) + 0.3·y(t−1)
fxDef(t)  = d·max(0, e_comfort − e(t))
i*(t)     = w_US·(tbUS(t) + s_US + fxDef(t)) + (1 − w_US)·taylor(t) + prem(t)    v1: US T-bill, not fed funds
i(t)      = ρ·i(t−1) + (1 − ρ)·i*(t)
prime     = i + 0.8 + 0.08·max(0, i − 12)                         v1: about 1.5 over the Bank rate at 18%
5-year mortgage = 0.6·i + 0.4·longBond + 1.5;  long bond = 0.4·i + 0.6·(r* + πᵉ) + prem
```

Before 13 March 1980 the Bank rate moves in announced steps of 0.25–1.0 points when i* drifts 0.5 points from it; after, it floats weekly [hi].

**Why the v1 changes.** (1) In v0 the Taylor term reacted to measured inflation, so controls suppressed measured inflation, the governor eased, and controls bought a stronger dollar, lower rates and a smaller deficit: a free lunch that contradicted "controls do not buy credibility". Bouey did not ease into AIB-suppressed inflation. (2) v0 compared the Bank rate with fed funds + 0.6. From March 1980 the Bank rate was tied to Canadian T-bills, and in 1980–81 fed funds ran 1.5–3 points above US T-bills, so the spread arithmetic was wrong and is part of why v0 peaks at 17.2 rather than 21. `s_US` is re-estimated against T-bills (about 1.5–2.5 in 1981). (3) economy-1979.json's own averages give prime minus Bank rate of 0.8 (1979), 1.3 (1980), 1.4 (1981), 1.8 (1982), 1.7 (1983), 0.8 (1984); v0's fixed 0.75–1.0 was too narrow exactly when mortgages hurt most.

**The dollar**

```
e_ppp(t) = e_ppp(t−1)·exp(−(π(t−1) − πUS(t))/400)
e*(t)    = e_ppp(t)·exp([kDiff·(i(t−1) − iUS(t) − s_US) − kUsd·100·ln(USD(t)/100)
                         + kOil·Δ%oil/10 + kCom·Δ%pcom(4-quarter) + kConf·(C_b(t) − 50) − credPenalty(t)]/100)
                         v1: kCom ≈ 0.15; kDiff uses tbUS + s_US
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

These are the **v0** values: calibrated by bounded coordinate search (`--calibrate`) against the targets in §2.10, then rounded. **Five sit at their bounds (φ, aR, aConf, okun, hyst): a sign of a missing mechanism, not a finding.** Okun at 0.65 is well above the usual Canadian estimate of about 0.4–0.5 (economy-1979.json's own prior is 0.4), and φ and aUS have drifted far from the data file's priors (0.7 and 0.35). The v1 port adds the missing mechanisms (labour-force participation, commodity prices, the T-bill comparator, the NEP capital-account term of §2.10) and then re-calibrates with **okun bounded to 0.35–0.55** and hyst ≤ 0.05. A coefficient that still ends at a bound after that is reported to the owner, not hidden.

| Coefficient | Value | Meaning | Bound |
|---|---|---|---|
| φ | 0.90 | Output-gap persistence per quarter | 0.75–0.90 (at bound) |
| aUS | 0.14 | Gap points per point of US growth above 2.75, per quarter | 0.10–0.30 |
| aR, r* | 0.20, 3.0 | Gap per point of real Bank rate above neutral, two-quarter lag | 0.08–0.20 (at bound) |
| aF | 0.90 | Year-one multiplier on the stance (spending-weighted; §3.7 gives per-instrument multipliers) | — |
| aOil | −0.01 | Gap per 1% rise in world oil in C$ (small: Canada was near balance in oil trade) | — |
| aConf | 1.5 | Gap per 50 points of business confidence | 0.5–1.5 |
| okun, κ, h | 0.65, 0.63, 0.08 | Okun coefficient; speed of adjustment; hysteresis per quarter | okun and h at bound in v0; v1 bounds okun 0.35–0.55, h ≤ 0.05 |
| participation | 0.3 (v1) | Labour-force index points per point of Δgap | 0.2–0.4 |
| decay to u*_struct | 0.02 (v1) | Share of the u* gap closed per quarter | — |
| aCom, kCom | 0.06, 0.15 (v1) | Gap and C$ response to the 4-quarter % change in `pcom` | to calibrate |
| λ, μ | 0.48, 0.22 | Inflation persistence; weight on US inflation | — |
| w_LR, π_LR | v0: 0.17, 4.6. **v1: 0.05 + 0.25·bankCred/100, and π_tgt** | Weight and level of the long-run anchor in expectations | — |
| β | 0.24 | Phillips slope | 0.15–0.35 |
| oilPass | 0.036 | CPI points per 1% rise in the domestic oil price (economy-1979.json suggests 0.04) | 0.03–0.06 |
| fxPass | 0.20 | CPI points per 1% depreciation | — |
| ctrl, rebound, coverage | −1.1, 0.25; coverage 1.0 (AIB) / 0.2 (6 and 5) (v1) | Inflation cut per unit of controls intensity; share of the suppressed stock released per quarter after decontrol; share of the economy whose catch-up accumulates | — |
| ρ, w_US, s_US | 0.67, 0.72, 0.6 (v0, against fed funds); v1 re-estimates s_US against the US T-bill (≈1.5–2.5 in 1981) | Rate smoothing; weight on following US rates; normal Canada–US spread | — |
| d, e_comfort | 0.42, 85¢ | Dollar defence: extra points per cent below the comfort level | — |
| π_tgt | 6.0 | Gradualism's implicit goal | — |
| kDiff, kUsd, kOil, kConf | 1.08, 0.14, 0.04, 0.06 | C$ sensitivities | — |

### 2.6 The governor as an NPC

The Bank rate is set by the reaction function, and the reaction function belongs to a person.

**Gerald Bouey** [firm: governor 1973–87]. His traits map to the coefficients: `followsFed` (w_US 0.72), `inflationHawk` (π_tgt 6 falling 0.5 a year while inflation is above it), `dollarDefender` (d 0.42), `gradualist` (ρ 0.67), `independent` (resists pressure: see below).

**How a governor is appointed.** Under the Bank of Canada Act (s. 6) the governor is appointed **by the Bank's board of directors, with the approval of the Governor in Council**, for a seven-year term [firm in outline]. Bouey's first term, from 1 February 1973, expired at the start of **February 1980**, in the middle of the 1980 campaign with a caretaker government [fairly sure; verify the date of the 1980 reappointment]. So the game models it as **"the board proposes; cabinet approves or withholds"**: a decision card dated about January 1980 (historical default: the board proposes Bouey and cabinet approves). Refusing the board's choice is a market event (C$ −1 to −2%, `prem` +0.2 for 2 quarters, bankCred −5). If the House is dissolved, the caretaker convention applies: an NPC PM defers or approves, and a player PM who withholds approval during a campaign takes an extra Press −3 and a Commentariat "Coyne affair" piece.

**How he speaks.** The reaction function in §2.4 is a reduced form. Publicly, from 1975 to 1982 the Bank targeted **M1 growth bands** [firm in outline], and Bouey's statements should speak in those terms. The governor's state carries `m1Band` for the GM's voice only (it never enters the numbers), plus a code event **"M1 targeting abandoned"** (default November 1982, or earlier if M1 velocity breaks in the run), after which he speaks of "a range of indicators". The line "we didn't abandon M1, M1 abandoned us" belongs to that event [fairly sure on the quotation; verify before it is quoted in-world].

**What a PM or Finance minister can do:**

| Action | Mechanism | Effect | Cost |
|---|---|---|---|
| Ask privately | A meeting scene (npc_turn, Bouey's menu) | At most −0.25 on i* for 2 quarters, and only if the case fits his reaction function (inflation falling, gap negative) | Regard; a 15% leak chance ("PM leans on Bank") |
| Public criticism | A speech or scrum line | None on i*; C$ −0.5%; Business confidence −2 | Press "Coyne affair" comparisons |
| Approve or withhold the board's nominee at term end | Order in council approving the board's appointment | The board proposes one nominee (normally the incumbent or the senior deputy governor). Cabinet can withhold approval and signal a preference; the board then proposes from 3 generated or real candidates with visible trait sets (a dove: w_US 0.5, d 0.2). A board that is pushed twice may leak | Market reaction: C$ ±1–3%, `prem` ±0.3 for 4 quarters and bankCred −5 to −15 by how "political" the pick looks |
| **Written directive** (Bank of Canada Act, after 1967 [firm]; never used) | A cabinet decision, then a public notice in the Canada Gazette | Rates follow the directive | The governor resigns (90%, MACHINERY.md §6.2); C$ −3 to −6%; `prem` +1.0 for 8 quarters; cred −25; Business −10; a constitutional-scale media event |
| Change the mandate | A bill amending the Bank of Canada Act | Changes π_tgt or w_US permanently | A bill arc (§8), market reaction on first reading |

Counterfactual C (§2.11) shows what a dovish governor buys and costs.

### 2.7 Oil

Three prices exist at once, which is the period's whole energy politics:

- **World price** (exogenous, US$).
- **Domestic blended crude price P_dom** (administered by the federal–Alberta schedule; a policy lever, §5.1). Hands-off path [lo]: 13.75 (mid-1979) → 16.75 (late 1980) → 23.5 (1981Q4, after the September 1981 deal) → 31 (1982Q4) → 37 (1984).
- **Consumer price at the pump**: P_dom plus refining plus federal excise (10¢/gal [med]) plus provincial tax plus any federal energy charge (Crosbie's 18¢, the NEP's Canadian Ownership Special Charge).

Effects run through four channels:
1. **Inflation**: oilPass on P_dom changes; the pump-tax change through `indirectTaxShock`.
2. **The federal treasury** (§3.5): oil import compensation = eastern imports × (world C$ − P_dom); export charge = exports × (world C$ − P_dom) until the NEP replaced it; NEP taxes (PGRT on a schedule, §3.5; NGGLT; PCC; the incremental oil revenue tax).
3. **Regions**: the producing-province netback `nb = P_dom × (1 − federalShare − royalty)` drives the energy sector index (§2.9), Alberta's treasury and Lougheed's temperature.
4. **Federal–provincial**: the federal share of wellhead revenue (10% → 24% under the NEP [firm]) is a red-line variable for Alberta (§3.8).

### 2.8 Confidence, credibility and markets

- **Business confidence C_b** and **consumer confidence C_c** (equations in §2.4). Both are published quarterly and appear on the dashboard.
- **Fiscal credibility cred** (0–100, start 60 [est]) moves with:
  - a deficit outturn above the budget forecast, measured as the **unexplained policy surprise** (v1 change):
    ```
    surprise      = outturn − forecast (deficit, % of GDP)
    worldPart     = the part explained by world inputs differing from the forecast's vintage (§3.6), via the attribution re-solve (§2.4)
    cyclicalPart  = the part explained by domestic growth differing from the consensus forecast
    policyPart    = surprise − worldPart − cyclicalPart
    Δcred         = −4 × policyPart/1% − 2 × cyclicalPart/1%     (worldPart costs nothing; cap −12 per fiscal year)
    ```
    v0 took −3 per $1bn of raw surprise. That gave the June 1982 budget's 1982-83 miss (about $10–19bn against the November 1981 plan) a −30 to −57 hit in one year, contradicting the hands-off path's own target, and punished players for the Volcker shock they cannot control. Real markets separated cyclical misses from policy misses. Test (§10): hands-off cred is 35–45 at 1984Q4;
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
| Forestry and mining | −0.12 × (US housing starts % gap) − 0.05 × `pcom` metals and forest sub-index % gap |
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

**Annual fit of the v0 prototype** (model, with the target from economy-1979.json in brackets; cells outside the M0 tolerance are marked ✗, and 1980 CPI sits exactly on its edge):

| Year | Real growth % | CPI % | Unemployment % | Bank rate % | C$ (US¢) |
|---|---|---|---|---|---|
| 1980 | 1.7 (2.1 [firm]) | 11.2 (10.2 [firm]) | 7.3 (7.5 [med]) | 13.8 (13.0 [med]) | 86.1 (85.5 [hi]) |
| 1981 | 2.1 ✗ (3.5 [med]) | 12.1 (12.5 [firm]) | 7.7 (7.6 [firm]) | 16.3 ✗ (17.9 [med]) | 83.9 (83.4) |
| 1982 | −2.6 (−3.2 [firm]) | 10.0 (10.8 [firm]) | 11.1 (11.0 [firm]) | 15.1 (14.0) | 82.3 (81.0) |
| 1983 | 4.0 ✗ (2.6 [firm]) | 4.7 ✗ (5.8 [firm]) | 12.1 (11.9 [firm]) | 11.1 ✗ (9.5) | 79.9 (81.1) |
| 1984 | 5.6 (5.9 [med]) | 4.7 (4.3 [hi]) | 11.0 (11.3 [med]) | 11.4 (11.3) | 77.0 (77.2) |

**Fiscal fit** (fiscal years, $bn, restated basis [firm targets]):

| FY | Revenue | Spending | Deficit | Debt charges |
|---|---|---|---|---|
| 1979-80 | 43.0 (43.3) | 54.9 (55.3) | 11.8 (12.0) | 8.8 (8.5 [med]) |
| 1980-81 | 52.3 (53.2) | 67.7 (67.7) | 15.4 (14.6) | 11.0 (10.7) |
| 1981-82 | 66.5 (67.3) | 82.2 (83.0) | 15.7 (15.7) | 14.4 (15.0) |
| 1982-83 | 65.7 (67.4) | 95.3 (96.5) | 29.6 (29.0) | 16.7 (17.0) |
| 1983-84 | 66.0 (65.3) | 98.4 (97.6) | 32.5 (32.4) | 19.3 (18.0) |
| 1984-85 | 72.4 (72.0) | 107.6 (109.2) | 35.1 ✗ (37.2) | 22.7 (22.5) |

**This fiscal fit proves little, and the text says so.** v0's `HIST_FISCAL` has about 11 free parameters per fiscal year (PIT, CIT, energy revenue, a `realGrowth` plug and so on) fitted to three targets per year, so a ±$1bn fit is guaranteed. **v1 rule: no per-year plugs.** `HIST_FISCAL` is rebuilt from the historical budgets' published costings, measure by measure, through the §3.2 scoring, on top of the status-quo revenue and spending blocks. The residual is reported as model error. The gate (§10) becomes: revenue and spending residuals each within ±5% per fiscal year, with no per-year plugs. That also tests the measure scorer.

**Quarterly shape** (hands-off, v0): the gap peaks at +0.5 in 1981Q1, falls to −7.1 in 1982Q4, and recovers to −1.8 by 1984Q4. Unemployment peaks at 12.5 in **1983Q1, one quarter late**: the real seasonally adjusted peak was about **12.8–13 in late 1982** [fairly sure; consistent with the 11.9 annual average for 1983], so the v1 shape target is **12.8 ± 0.5 in 1982Q4** (economy-1979.json's `peaks.unemployment` note of "~12% SA" is likely wrong and should be corrected in M0). Inflation falls below 5% in 1983Q1. u* ends v0 at 9.8; the v1 target for u* in 1984Q4 is **8.5–9.0**.

**Tolerances for the M0 gate** (headless, 200 seeds with noise on):

| Variable | Tolerance on the annual mean across seeds | Notes |
|---|---|---|
| Real growth | ±1.0 pt each year; the sign of 1982 must be negative in ≥ 95% of seeds | |
| CPI | ±1.0 pt | |
| Unemployment | ±0.6 pt | The most visible number in the game |
| Bank rate | ±1.5 pt; the 1981 peak quarter ≥ 18 | **Currently missed** (model peak 17.2); see known miss (2) |
| 5-year mortgage rate | ≥ 18% in 1981Q3 in ≥ 80% of seeds | **Gate before M1a ships**, not an M0 nicety: the 1981 renewal shock (18–21%) is the era's most-felt pocketbook number and feeds `mortgageShock` (§6.2) |
| C$ | ±2¢ | |
| Federal deficit | ±$2bn each FY | |
| Revenue and spending (v1) | Residual within ±5% each FY with no per-year plugs | Replaces "fiscal fit ±$1bn" |
| u* | 8.5–9.0 in 1984Q4 | v0: 9.8 |
| Unemployment peak | 12.8 ± 0.5 in 1982Q4 (±1 quarter) | v0: 12.5 in 1983Q1 |
| Provinces | ±1.5 pt (data [lo]) | |

**Known misses of v0 to fix in the M0 port:**
1. 1981 growth is low (2.1 against 3.5): the model has no 1981H1 energy-investment boom. Add a Canadianization takeover-financing term (the 1981 takeover wave pushed capital spending up before it pushed the dollar down).
2. The Bank rate peaks at 17.2 against a real 21 [firm]: the 1981 run on the dollar after the NEP needs a capital-flight term tied to the takeover wave, which also raises fxDef. The wrong US comparator (fed funds instead of T-bills, §2.4) is part of the miss.
3. The 1981–82 peak-to-trough fall in output is about 3.3% against 5% [firm]. Commodity prices (`pcom`, §2.2) carry much of it.
4. 1983 rates fall too slowly (11.1 against 9.5).
5. 1983 growth is too high (4.0 against 2.6, outside ±1.0).
6. 1983 CPI is too low (4.7 against 5.8, outside ±1.0); 1980 CPI (11.2 against 10.2) sits exactly on its tolerance edge.
7. The FY1984-85 deficit is too small (35.1 against 37.2, outside ±$2bn).

Misses (1)–(4) share the NEP capital-account mechanism, so one term should fix most of them, with `pcom` and the T-bill comparator helping (2) and (3). Misses (5) and (6) are an over-fast disinflation and rebound caused by the hidden 4.6% anchor and the spurious 6-and-5 rebound (§2.4 v1 changes). Miss (7) should move once the fiscal block is built from costings rather than plugs. **The capital-flight term is a requirement before M1a**, because the mortgage gate above depends on it.

### 2.11 What policy can do (counterfactual checks)

`counterfactuals.mjs`, same world inputs, one change each. The numeric columns are **v0 outputs**. The "Reading" column says honestly which part is mechanism and which part is an artefact or an assumption, and what the v1 rerun is expected to show.

| Run | 1982 growth | 1983 unemployment | 1984 CPI | FY1984-85 deficit | Reading |
|---|---|---|---|---|---|
| A. Hands-off | −2.6 | 12.1 | 4.7 | 35.1 | The record, with the §2.10 misses |
| B. Crosbie budget passes, no NEP (18¢ tax, Crosbie oil schedule, restraint of 0.5% of GDP) | −1.9 | 11.4 | 4.9 | 26.5 | **v0 is assumption, not result.** The $8.6bn smaller deficit and 0.8 lower 1984 unemployment come from hand overrides (energy revenue ×0.6 + 1.5, energy spending ×0.5, excise +2.0), from removing about 20 points of hand-set NEP confidence shocks, and from hysteresis carrying both into 1984. Economists still dispute the NEP's macro cost, so building a large permanent one into code would be a political stance. **v1:** B's energy lines are computed from the §3.5 EnergyRegime formulas (the Crosbie schedule against the world price, imports × gap), and the NEP business-confidence series is tagged [est, contested] with its total bounded at −12 points. The reading becomes **a range: deficit $4–9bn smaller, unemployment 0–0.6 lower, depending on the contested NEP confidence term**, and the game shows both ends. Inflation is about +0.9 higher in 1980 either way. The political cost is in §3.7, not here. |
| C. Dovish governor (w_US 0.45, no dollar defence) | −2.4 | 12.0 | 5.7 | 28.5 | Rates 2 points lower by 1983; C$ 75¢ by 1984; inflation +1; growth 7.4 in 1984. The recession is still imported. In v1 the dovish pick also cuts bankCred, which loosens the anchor (§2.4), so expect inflation higher than +1 by 1984 and a smaller deficit gain. |
| D. AIB-style controls 1980Q3–1982Q2 | −2.5 | 11.8 | 4.1 | 30.2 | **v0 is an artefact.** It shows controls buying a C$ 4¢ stronger, a Bank rate 1.5 points lower and a deficit $4.9bn smaller by 1984, because the governor's Taylor term eased into suppressed measured inflation. **v1** (the governor reads underlying inflation, §2.4) must leave the 1984 deficit within $1.5bn and the 1984 C$ within 1.5¢ of hands-off (§10 test). What remains is real: CPI about 10 in 1981 and 7 in 1982, then the rebound; labour fury (§5.2) |
| E. Stimulus of 1.5% of GDP through 1982 | −1.2 | 11.6 | 5.2 | 35.0 | **v0 overstates self-financing.** It shows FY82-83 +3.5, FY83-84 −0.3 and FY84-85 −0.1 against baseline, so a deficit-financed stimulus whose extra debt (about $4–5bn at 12%) produces no interest cost two years later. That comes from higher inflation lifting nominal revenue, from hysteresis, and from entering the stimulus as a one-year growth plug. With revenue about 17% of GDP and a 0.9 multiplier, a stimulus recovers about 15% of its cost. **v1** (F computed from the fiscal block, debt charges on the extra debt): expect FY84-85 about $0.5–1.0bn **above** baseline, and unemployment about 0.6–0.8 lower in 1982–83. §10 test: a temporary stimulus of 1% of GDP is never more than 25% self-financing within 3 years |

These ranges are the design's statement of how much power a government has: **a player can move unemployment by about one point and inflation by one to three points over two years, at a price that shows up in the debt.** They cannot abolish the 1981–82 recession. That matches the consensus of the period's own model simulations [est]. The bands are re-checked after the v1 rerun and agreed with the owner (§10, "Policy sanity").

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
  "nonBudgetary": {                          // loans, investments and advances: count toward financial requirements, not the deficit
    "loans":        ["CMHC mortgage lending, EDC, FBDB, farm credit ..."],
    "crownCapital": ["Petro-Canada equity, CN and VIA advances, Canadair ..."],
    "guarantees":   ["contingent liabilities (Chrysler, Massey-Ferguson, Dome ...): spending only on default"]
  },
  "measures":   ["Measure, §3.7: the diff against the previous plan, each scored"],
  "forecast":   { "byFY": ["revenue, spending, deficit, debt, growth, CPI, u: Finance's forecast"], "bias": "Finance NPC optimism, §3.6" },
  "narrative":  { "speechDocId": "doc_...", "themes": ["restraint", "energy self-sufficiency"] },
  "secrecy":    { "knownBy": ["npc ids"], "leakRisk": 0.0 }
}
```

**Budgetary and non-budgetary money (v1).** In federal accounting, loans, investments and advances (CMHC mortgages, EDC and FBDB lending, Petro-Canada equity, CN advances) count toward the government's **financial requirements**, not the budgetary deficit; only write-downs and allowances for losses hit the deficit [firm in outline]. So:
- `nonBudgetary` lines affect borrowing, debt charges and (at their own multipliers, §3.7) the fiscal impulse, but not the deficit;
- the Monthly Statement and the Fiscal Monitor page show both the **deficit** and **financial requirements (excluding foreign-exchange transactions)**;
- a loan guarantee is a **contingent liability**: zero cash until code rolls a default (by sector health), when it becomes budgetary spending;
- a write-down (Canadair's Challenger, MACHINERY.md §3.5) is budgetary spending in the year it is booked.

**Two bases, one engine.** Every amount carries a `basis`: `pa1979` (the 1979 Public Accounts basis, which in-world speeches and documents quote) or `restated` (the later restated series the calibration targets use). The engine simulates on `restated`. The main bridge items are the **UI Account** (on the restated basis both premiums, about $3.3bn, and benefits, about $4.0bn, are budgetary; on the 1979 basis only the government's contribution, about $2.0bn, appeared) and consolidation of some crown and specified-purpose accounts. `data/fiscal-1979.json` stores the bridge per line, and code converts in both directions.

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
| Manufacturing and processing deduction | 6 points off the general rate (5 points for small business M&P) | [fairly sure; verify in M0] |
| Inventory allowance | 3% of opening inventory, deductible (1977–86) | [fairly sure; verify in M0] |
| Investment tax credit: general and regional rates | 7% general; 10% in designated regions; about 20% in the Atlantic provinces and the Gaspé | [fairly sure; verify in M0] |
| Capital cost allowance classes (accelerated write-offs for M&P equipment) | Two-year write-off for M&P machinery (class 29) | [fairly sure; verify in M0] |
| Corporate surtax | None in force; Crosbie proposed 5% of tax (Wikipedia also says 1%) | [med] |
| Resource allowance (25% of resource profits in lieu of royalty deductibility) | 25%, since 1976 | [fairly sure; verify in M0] |

**Sales, excise and customs**

| Parameter | 1979 value | Tag |
|---|---|---|
| Manufacturers' sales tax, general rate | 9% (cut from 12% in Nov 1978: verify) | [lo] |
| MST exemptions | Food, drugs, production machinery, others [?] | [?] |
| Federal excise on gasoline (personal use) | 10¢ per imperial gallon (Turner 1975) | [med] |
| Excise on spirits, wine, beer, tobacco | Per-unit rates [?]; Crosbie's proposed increases are firm (spirits +11¢ a bottle, wine +43.9¢, beer +1¢, tobacco +10%) | [firm] proposals |
| Customs tariff | Average about 13–15% on dutiable imports before the Tokyo Round, phased to about 9–10% over 1980–87 | [lo] / [med] |
| Oil export charge | Per barrel, set to the world–domestic gap | [firm] in outline |

**Payroll and UI** (1979, after Bill C-14 of 1978) [fairly sure; verify in M0]: benefit rate 60% of insurable earnings (cut from 66⅔%); a variable entrance requirement of 10–14 weeks by regional unemployment; 20 weeks for new entrants and repeaters; maximum insurable earnings about $265 a week. Premium rates, employee and employer [?], are set by the UI Act formula, but a budget can override them. The UI Account is stored whole: premiums about $3.3bn and benefits about $4.0bn, both budgetary on the restated basis (§3.1). CPP contribution rates belong to the CPP (joint federal–provincial), not to the budget.

**Measure templates added in revision 2** (all real, all scored by the same code):
- **Housing:** MURBs (multiple-unit residential building write-offs, 1974–81, closed in the November 1981 budget); the Canada Mortgage Renewal Plan (1981); CHOSP ($3,000 first-home grants, 1982) [fairly sure on all three; verify].
- **The Scientific Research Tax Credit** (1983–85) and its "quick flip" losses of several $bn [fairly sure]: the template where the behavioural ε is the whole story. Its static costing looks modest; its behavioural cost is an order of magnitude larger, and code reveals that only as claims arrive.

**Scoring a revenue measure** (code):

```
static(yr)      = base(yr) × Δrate                                  base from the revenue block, projected
behavioural(yr) = −ε × static(yr)                                    ε: 0.10 broad PIT, 0.25 top bracket, 0.3 CIT, 0.5 excise on fuel (yr 2+), 0.8 capital gains (realizations)
macro(yr)       = feedback from the model run with and without the measure
cost(yr)        = static + behavioural + macro;   Finance's printed costing shows static + behavioural only (as real budget papers did)
```

The revenue block (econ-sim.mjs `fiscal()`) gives each base its driver: PIT on nominal income (elasticity 1.0 indexed, 1.5 unindexed); CIT on profits, where (v1) `profits = nominal GDP × share × (1 + 0.045 × gap)` and **CIT cash = 0.6 × last year's profit basis + 0.4 × the current year's**, floored at 0.5 of the prior year, because instalments were based on the prior year (v0's "about 7% per point of the gap with a two-quarter lag, so a recession halves it" was too elastic and too fast: federal CIT fell only modestly from FY81-82 to FY82-83 although pre-tax profits fell about a third); MST on nominal manufacturing; customs on imports; excise per unit (unindexed, so it erodes with inflation unless raised); energy taxes on volume × price gap; non-tax revenue on nominal GDP and the Bank of Canada's profits (which rise with rates).

### 3.3 Spending: envelopes, programmes and machinery units

Spending is a three-level tree:

```
Envelope (PEMS; machinery-1979.json cabinetStructure.pems.envelopes)
  └ Portfolio (the minister's department; machinery portfolios[].id)
      └ Unit (agency, crown, programme; machinery units[].id)
          └ ProgramLine (what the money buys)
```

**PEMS did not exist on 4 June 1979.** The 1979-80 Main Estimates predate it. Clark's government introduced the envelope system with the multi-year fiscal plan of the December 1979 budget, first applied to 1980-81 [fairly sure]. So:
- From June 1979 the game runs the **old Estimates and Treasury Board system**: departments bid to Treasury Board, there are no envelopes and no committee reserves, and Finance and TB settle the totals.
- **Adopting PEMS is a decision card for the Clark government** (default: adopted in autumn 1979, with the fiscal plan). An alternative PM, or a player PM, can decline it or adopt a different scheme; Trudeau kept it in 1980 [fairly sure].
- Once adopted, the ten envelopes [fairly sure] are: economic development, energy (separate from 1980–81), social affairs, justice and legal, external affairs and aid, defence, services to government, Parliament, fiscal transfers, and public debt.

**Statutory** lines (OAS, Family Allowances, equalization, EPF, CAP, UI, debt charges) sit in envelopes but cannot be cut without a bill. The rest are **voted** in the Estimates.

**Envelope and committee ids are different things** and are kept distinct everywhere: a committee (`economic_development`, `social_development`, `foreign_and_defence`, `government_operations`, `priorities_and_planning`) manages one or more envelopes (`economic_development`, `energy`, `social_affairs`, `justice_and_legal`, …).

**ProgramLine schema**

```json
{
  "id": "pl_dree_rdia",
  "unitId": "rdia",                         // machinery-1979.json unit; follows the unit if the PM moves it
  "portfolioId": "dree",                    // derived from the unit's current home
  "envelope": "economic_development",       // derived: the host post's committee's envelope, unless the unit has envelopeOverride (MACHINERY.md §2.5)
  "label": "Regional Development Incentives Act grants",
  "authority": "statutory | voted",
  "budgetary": true,                        // false for loans, investments and advances (§3.1)
  "basis": "restated",                      // pa1979 | restated (§3.1)
  "amount_fy": {"1979-80": 0.15},           // $bn [est]; machinery-1979.json is canonical for unit amounts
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

**The 1979–80 spending tree** is seeded from economy-1979.json `fiscal.spendingFY1979_80`, whose 14 lines sum exactly to the firm restated total of **$55.3bn**, and each line is assigned to **exactly one** envelope. The crown corporations line ($3.0bn) is not an envelope: it is spread into the envelopes of the crowns' hosts. Unit amounts come from machinery-1979.json, which is canonical for units; its unit budgets sum to about **$51.5bn** on a mix of bases (the 1979 Public Accounts basis for UI, about $2.0bn, and CMHC's $1.0bn including about $0.4bn of non-budgetary loans). M0 adds `basis` and `budgetary` to every unit budget, reconciles the two through the bridge (§3.1), and replaces both with the Public Accounts 1979–80 by vote.

Restated for display as **FY1980-81 envelopes (1979-80 amounts restated)**, because the envelopes did not yet exist in 1979-80:

| Envelope | $bn [lo/est] | Built from (economy-1979.json line → amount) | Main machinery units |
|---|---|---|---|
| Public debt | 8.50 | debt_charges 8.5 | `pdc` |
| Fiscal transfers | 9.20 | equalization 3.4 + epf_cash 5.2 + other_prov 0.6 | `equal`, `epf_health`, `epf_pse` |
| Social affairs | 18.05 | elderly 5.6 + ui_benefits 4.0 + family_allowances 1.7 + cap 1.9 + crowns 1.35 (CMHC budgetary 0.6, CBC 0.55, other cultural crowns 0.2) + operations 3.5 (Indian and Inuit Affairs, veterans, training and job creation, health programmes) [split est] | `oas`, `ui`, `fa`, `cap`, `cmhc`, `cbc`, `iia`, `dva`, `training` |
| Defence | 4.40 | defence 4.4 | `cf`, `dcl` |
| Economic development | 6.45 | econ_dev 5.5 + crowns 0.95 (CN and VIA) | `rdia` 0.15, `gda` 0.40, `devco` 0.10, `pfra` 0.04, ITC, agriculture, fisheries, `ctc`, `via` 0.35, science |
| Energy | 2.20 | energy 2.0 + crowns 0.2 (AECL) | `emr_energy`, `aecl` |
| External affairs and aid | 1.65 | aid 1.2 + operations 0.45 (diplomacy) | `cida`, `ea_dip` |
| Justice and legal | 1.20 | operations 1.2 | `rcmp`, `csc`, Justice |
| Parliament | 0.15 | operations 0.15 | — |
| Services to government | 3.50 | operations 3.0 + crowns 0.5 (Post Office deficit) | `dpw`, DSS, `rev_tax`, `post`, PCO |
| **Total** | **55.30** | | |

CAP sits in social affairs here (where PEMS put it) although economy-1979.json lists it among transfers to provinces; the transfers tab (§7.1) still shows it with the provinces. Petro-Canada's capital is **non-budgetary** (§3.1) and is not in this table. The splits of the "operations" and "crowns" lines are [est] until the Public Accounts are loaded. **Test (§10):** for every fiscal year, Σ ProgramLines = the FiscalPlan's total budgetary spending, on one basis.

**Moving a unit moves its money.** When the PM transfers a unit by order in council (MACHINERY.md), authority, levers and crises transfer when the order takes effect; every ProgramLine with that `unitId`, and the matching slice of the envelope *limit*, changes portfolio and envelope at the **next quarter boundary** (both documents use this rule). A unit with `envelopeOverride` keeps its envelope until it moves; the override is cleared on any move. Its competence yield uses the new department's competence, which drops for 2–4 quarters after a reorganization (research-machinery.md §5). Moving a programme into an envelope with slack lets it grow; moving it into a crowded one squeezes it. The PM can starve or feed a cabinet committee by re-homing programmes, as real PMs did (DREE into DRIE, January 1982 [hi]).

**Competence and delivery** (the interface is MACHINERY.md §5.1 and §6.5). Each quarter machinery gives every unit `plannedSpendingM`, `deliveredSpendingM = planned × (1 − lapse)` with `lapse = 1.5% + 0.12% × max(0, 70 − effective)`, applied to **voted** money only and capped at 10% (statutory lines do not lapse), and `deliveryQuality = effective/100`. That gives about 2.5% at a normal effective competence of about 62 and 7–8% for a shattered unit, in line with real lapses of voted appropriations of a few per cent, much of it money simply not needed (v0's `3% + 0.15% × (100 − effective)` gave about 8.7% normally, three times too high). The economy reads:
- **money**: only `deliveredSpending` enters the fiscal stance F(t) and the deficit (lapses lower the deficit and weaken the impulse);
- **policy effect beyond money** (a training programme's skills effect, RDIA's investment pull, CMHC's housing starts): scaled by `0.5 + 0.5 × deliveryQuality` for lines with competenceSensitivity 1, proportionally less for lower sensitivities.

Waste is visible: the Auditor General's annual report (autumn) names the worst-delivering lines, which feed Public Accounts committee play (DESIGN §8.4). One-time reorganization costs appear as a single "Machinery of government" line in services to government (MACHINERY.md §5.7).

### 3.4 Transfers to provinces

All three are code formulas run on each province's fiscal state (§3.8).

**Equalization** (Federal-Provincial Fiscal Arrangements Act; national-average standard in 1979; non-renewable resource revenues included at 50% from the **1977** arrangements [fairly sure]). The real programme used a representative tax system of about 29 revenue sources [fairly sure]; the game uses **7 bases** as a labelled **[design simplification of the ~29-source RTS]**:

```
for each province p and revenue base b in {PIT, CIT, sales, oil and gas (50%), other resources (50%), property, other}:
  deficiency_p,b = stdRate_b × (stdBasePC_b − basePC_p,b) × pop_p
E_p = max(0, Σ_b deficiency_p,b)                    // paid by Ottawa
standard: "national_average" (1979) | "five_province" (ON, QC, MB, SK, BC: 1982 [firm]) | player-defined
override: the personal-income override, which kept Ontario from qualifying; legislated in 1981 and applied
          retroactively from 1977-78 [fairly sure; verify]. Before it passes, Ontario's eligibility is a live
          problem the formula produces.
revenue guarantee: a 1979 transfer line protecting provinces against losses from the 1972 tax reform;
          ended by the 1982 renewal [fairly sure; several $bn over five years, verify]. A lever: keep, phase out, end.
```

Rising oil prices raise Alberta's resource base and so the national-average standard, which raises everyone else's entitlement and threatens to make Ontario a recipient. That is the real 1978–82 problem [firm], and it emerges from the formula without scripting.

**Established Programs Financing** (1977 [firm]): cash plus tax points (13.5 PIT points and 1 CIT point [med]) for health and post-secondary education, escalated by the **three-year moving average of nominal per-capita GNP growth** [fairly sure]. Levers: the escalator (GNP, GNP − 2, a cap); the historical cap applied **only to the post-secondary portion: 6% in 1983-84 and 5% in 1984-85** [firm in outline]; the cash share; conditions (the Canada Health Act's dollar-for-dollar penalty for extra-billing and user fees, 1984 [firm]).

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
| PGRT (petroleum and gas revenue tax) | Rate schedule on net operating revenue: 8% from 1 January 1981; raised to 16% from 1982 under the September 1981 Canada–Alberta agreement, about 12% effective after the 25% resource allowance [fairly sure; verify] | Not in force |
| Incremental oil revenue tax (IORT) | A tax on the windfall when old-oil prices rise under an agreement [fairly sure; rate verify] | Not in force |
| New oil reference price (NORP) | The price for new conventional and frontier oil under the 1981 agreement; $49.22/bbl for July 1982 (economy-1979.json) [firm in the data file] | Not in force |
| NGGLT, PCC, COSC, PIP grants, Crown back-in | NEP instruments [firm], available as builder templates whatever the party | Not in force |
| Federal share of wellhead revenue | Derived | About 10% [firm] |

The deficit effect is large and visible. Under the hands-off NEP track the energy lines run at $3–6bn a year on each side of the ledger. **In v1 every energy line is computed from these formulas**, never overridden: a counterfactual (such as §2.11 B, Crosbie's schedule) changes the schedule and the instruments, and code computes compensation (imports × gap), the export charge and the taxes from the world price. v0's counterfactual B used hand multipliers on the energy lines, which is why its deficit result is restated as a range in §2.11.

**The statute route.** If producing provinces refuse an agreement, Ottawa can impose prices under the Petroleum Administration Act, as it did with the NEP in October–November 1980 [fairly sure]. The lever (§5.2) shows that route, priced: Alberta's production-cut response (§3.8) and a court reference become candidates.

### 3.6 Debt, debt management and the forecast

**Debt charges** = Σ over the interest-bearing debt × the effective rate, where the effective rate moves 30% a year toward market rates [est] (economy-1979.json `debtRepricingShareYear`). Interest-bearing debt at March 1979: about $85bn [est], effective rate 9.6% [est]; the accumulated deficit was about $65bn [lo].

**DebtProgram levers** (Finance):
- maturity mix: T-bills / marketable bonds / Canada Savings Bonds / foreign-currency issues. Shorter debt reprices faster (cheap when rates fall, ruinous in 1981);
- the **Canada Savings Bond rate**, set each autumn: too low and the campaign fails (the shortfall goes to T-bills at market); too high and it is a windfall for savers that the Press notices (the November 1981 CSB paid 19.5% in its first year [fairly sure]);
- foreign borrowing: cheaper, but a C$ fall raises the charge (`charge × (e_issue/e_now − 1)`), and it shows up in the Economy dashboard as currency exposure.

**Debt management in play** is one yearly card for the Finance player (the full tab is expert mode, §7.1): the CSB rate (three options: below market, at market, above market) and the maturity stance (short, balanced, long).

**Forecasts never see the future (v1).** Every forecast and every preview (Finance's printed forecast, the Budget Builder's live impact strip, the Economic Council, the Conference Board, bank economists) projects world inputs from an **expectations vintage**, not the actual path: `data/world-forecast-vintages.json` holds the consensus outlook for US rates, US growth, oil and the US dollar at each historical budget date (verified in M0). As a fallback, and after 1984, the vintage is an AR(1) reversion from the last observed quarter. Projections run with noise off. Only the authoritative quarterly solve on the server uses actual WORLD. Without this rule a player Finance minister in October 1979 would watch the builder foresee Volcker, the 1981 rate peak and the 1982 recession, and the credibility mechanics (outturn against forecast) would mean nothing. Each forecaster applies its own bias to the same vintage.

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
| Crown capital (CN, Petro-Canada) (non-budgetary, §3.1) | 0.7 | 0.5 | — |
| Direct loans (CMHC, EDC, FBDB) (non-budgetary) | 0.3 | 0.3 | — |
| Loan guarantee (bailout) (contingent; no cash unless it defaults) | 0.1 | 0.1 | Prevents a sector shock in named ridings (§6.3) |

`F(t)` is built from these multipliers as specified in §2.4: by line, from delivered spending and measure yields, iterated to a fixed point with the macro model each quarter. aF survives only as a cross-check on the historical path.

**Approval among groups.** Each interest group in DESIGN §4.2 has a national mood toward the government, M_g ∈ [−100, 100], and a per-province mood. After budget night:

```
ΔM_g = clamp(Σ_m salience_m × stake_m,g × 6 × frame, −25, +25)    per group per budget, capped after summing
                                                       stake ∈ [−3, +3]; frame from the speech (§4.7): 0.7–1.3
ΔM_g also drifts each quarter with the group's economic interest: Labour −2 per point of unemployment rise; Business −1 per point of real-rate rise and +3 per point of growth; Farm with grain prices and the Crow; Resource/Energy with the netback
```

The cap keeps a 12-measure budget from swinging a group by 100 points. The builder shows when it binds ("Labour already maximally angry: further measures cost nothing more with this group").

**From groups and pocketbooks to the polls.** The weekly Gallup drift (DESIGN §9.3) gains two terms, each footnoted:

```
budgetReception = 0.04 × Σ_g popWeight_g × ΔM_g          once, spread over 3 weeks; typical budget ±1 to ±4 points

economic vote (v1: a level target, not a flow):
govtTarget_econ = −1.2·(u − u_lastElection) − 0.3·(π − 6) − 0.15·(mortgage5y − 12)    points of government support
each quarter, the economic component of Gallup moves 25% of the way toward govtTarget_econ
```

v0 made the economic vote a per-quarter flow, so 18% mortgages and 12% inflation cost about 1.5 points every quarter, without limit. Canadian vote-function estimates are **level** effects of about 1–1.5 points of government support per point of unemployment [est from the literature], so v1 uses a target with partial adjustment. The seat model's riding version (§6.2) uses only the riding's **deviation from the national economy**, so the national economy is not counted twice.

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

| Week (B = budget day) | Step | Who acts | Mechanic | Hours (DESIGN §5) [est] |
|---|---|---|---|---|
| B−16 | Fiscal outlook | Finance officials (NPC) | Code produces the status-quo projection and the "fiscal room" memo | 0 (a briefing card) |
| B−14 to B−10 | Fiscal framework at Priorities and Planning | PM, Finance, P&P | Deficit target, envelope limits, the PM's theme, must-haves and red lines (§4.3) | 4 for the PM, 4 for Finance |
| B−12 to B−6 | Consultations | Finance minister, groups, provinces; backbenchers' riding asks | Brief cards by default; up to 3 voiced meetings (§4.4) | 0.5 per brief card read; 2 per voiced meeting |
| B−10 to B−5 | Envelope fights (after PEMS is adopted; before it, Treasury Board bids) | Ministers, committee chairs, Treasury Board | Asks, trades, reallocations (§4.5) | 2 per ask for the sponsoring minister |
| B−6 to B−3 | Budget building | Finance minister (and the PM's veto) | The builder (§7.1): the officials' draft, then the minister's changes; the speech draft | A fixed 6 a week for Finance |
| B−3 to B−1 | Lock-down | Finance, printers | Secrecy and leak rolls (§4.6) | 0 |
| B (budget week) | Budget night and the first votes | Finance minister; the whole House | Two mini-turns (below) | A fixed 20 for Finance; 8 for writing the speech; 6 for critics; 4 per budget-debate speech slot |
| B+1 to B+6 sitting days | Budget debate | All MPs | Amendment and subamendment votes: confidence (§4.8) | 4 per speech slot |
| B+2 to B+30 | Implementation | Finance, House | Ways and means motions, tax bills, regulations; measures can lapse (§4.9) | Bill-arc hours (DESIGN §8) |
| B+4 quarters | Budget report card | Code | Forecast against outturn, measure by measure (§4.7) | 0 |
| Continuous | Estimates and supply | Treasury Board, committees, opposition days | Main Estimates by 1 March [?], supplementaries, interim supply (§4.10) | Committee hours (DESIGN §8.4) |

Every step that needs a player decision is a **fast-forward stop** (DESIGN §2.4). For the Crosbie cycle (budget 11 December 1979), B−16 falls in the late-summer batches, so its framework step is the first stop after the Throne Speech.

**Budget week runs as two mini-turns**, because the measures are secret until Tuesday night, so whipping and deal-making have to happen between the reveal and the vote (the 1979 speech was Tuesday 11 December and the subamendment vote Thursday 13 December [firm]):
1. **Budget night**: Tuesday's lock-up, the speech, Wednesday's scrums, the first news cycle, the riding exposure cards and the whip's "soft MP" list.
2. **Negotiate and commit**: deals (the SoCred term), whip work, hold-outs (§4.4) and speeches, ending in Thursday's vote.

### 4.2 Who plays what

| Player position | What they do in the budget cycle |
|---|---|
| **Prime Minister** | Sets the fiscal framework with Finance, including a **budget theme** and up to 2 must-haves and 2 red lines (§4.3); adjudicates envelope fights at P&P; holds a veto on any measure; can move programmes between envelopes before the budget by moving their units (MACHINERY.md §5.6), which reshapes the envelope fights; decides whether to adopt PEMS (§3.3). |
| **Minister of Finance** | Builds the budget; runs consultations; writes the budget speech (judged); manages secrecy; pilots the ways and means motion and the tax bills; owns the Bank of Canada relationship, the debt program and the forecast. |
| **President of the Treasury Board** | Owns the Estimates, envelope reserves and spending control (TBS, Comptroller General); runs the restraint exercises ("find 3% in your department"); wage policy for the public service. |
| **Spending minister** | Submits asks with costings (a Memorandum to Cabinet, DESIGN §7.2); defends their envelope; trades support; delivers programmes, whose yield depends on department competence. |
| **Minister of State for Economic Development** (and later MSSD) | Chairs the envelope committee; allocates within the envelope; the real power broker of PEMS. |
| **Government backbencher** | The **Riding ask** card (§4.4); caucus budget committee submissions; in a minority, a **Hold-out** if badly exposed (§4.4); voting; selling the budget at home; the riding exposure card shows what it does to their seat. |
| **Opposition critic** (Finance or a spending file) | Pre-budget positioning; an alternative budget built in the reduced builder; the reply speech; the amendment wording; costing attacks that can expose Finance's numbers; estimates committee grilling; opposition days (§4.12). |
| **Journalist** | Lock-up story (write it in 3 hours), leak hunting, the Commentariat budget columns. |
| **Premier or provincial treasurer** | Federal–provincial finance ministers' meetings; reactions; the provincial budget. |
| **Lobby-linked player** (party bagman, business or labour background) | Pre-budget submissions on behalf of groups; donor pressure (DESIGN §4.1 donor list reacts to measures). |

When a position is held by an NPC, code runs its step with the NPC's traits and the GM narrates the outcome.

### 4.3 The fiscal framework (P&P)

A negotiation between the PM and the Finance minister, then ratified by Priorities and Planning. It is a group thread (DESIGN §11A) with a code-built menu.

- **Inputs on the table** (from code): the status-quo deficit projection; fiscal credibility; the governor's view (a one-paragraph letter voiced by the GM from code-set content); the Economic Council's forecast; polls; the promise ledger's fiscal promises (mortgage-interest deductibility, Petro-Canada, the stimulus Clark promised [?]).
- **Choices**: a deficit target for the next two fiscal years (in $0.5bn steps); envelope limits for each of the ten envelopes (each ± up to 10% of the status-quo path); the size of the central reserve; the energy pricing stance; whether to cut or index statutory programmes (needs a bill).
- **The PM's part**: a **budget theme** from a code menu ("restraint", "energy security", "jobs", "fairness", "recovery" …; it feeds the speech's `relevance` check), and up to **2 must-haves and 2 red lines** for Finance (for example "the mortgage credit is in", "no new tax on gasoline above 10¢"). Code enforces them in the builder. Breaching one needs a memo from the Finance minister; if the PM's NPC still refuses, the measure is struck; if a player PM is overruled at P&P, the PM's regard toward Finance falls −10.
- **Resolution**: code checks the framework is arithmetically consistent with the projection (no hidden "savings to be identified" above 1% of spending; above that, a credibility penalty of −3 per $0.5bn). The PM NPC's acceptance uses the DESIGN §7.2 decision weights, where the Finance minister's memo grade is the memo term.

### 4.4 Pre-budget consultations

Historically these were private: the Finance minister met business, labour and provincial treasurers; the Commons finance committee's formal pre-budget hearings began only in 1994 [fairly sure]. The game follows that.

- **Brief cards by default; voiced meetings by choice.** Every lobby and premier delivers a **code brief card** (no AI). The Finance player can turn **at most 3** of them into voiced meetings, which count against the DESIGN §11A.5 weekly allowance.
- **Group meetings**: one scene each (npc_turn, when voiced) with a lobby NPC from a code-built list: Business Council on National Issues (founded 1976 [fairly sure]), Canadian Manufacturers' Association, Canadian Federation of Independent Business, Canadian Labour Congress, Canadian Federation of Agriculture, Canadian Petroleum Association and IPAC, the Canadian Bankers' Association, the Consumers' Association of Canada, the Canadian Council on Social Development. Each brings a **brief** (code: its top three asks from its interest vector and the economy) and a stance. A meeting can move that group's mood by up to ±5 before budget day and commits nothing unless the minister makes a promise, which enters the promise ledger.
- **Finance ministers' meeting**: federal and provincial treasurers. Premiers' red lines are revealed here (code reveals one red line per province per meeting, more with a high regard).
- **Caucus**: the government caucus's budget committee files a submission (written by player backbenchers; judged as a policy memo) whose grade sets the caucus pressure term (DESIGN §7.2, 10%).
- **The Riding ask** (a government backbencher's own decision with a visible payoff). Code offers 3 measures tied to the riding's `industryTags` (for example a wharf line, a regional ITC zone, a fuel-tax rebate for fishers), each a real template sized for one riding. The player picks one and writes a 150–300-word letter to the Finance minister, judged as a policy memo. `P(accepted) = memo grade × regard for Finance × envelope room × the player's Loyalty factor` (each normalized to 0–1, then rescaled so a Success letter from a loyal MP with room has about a 50% chance). On budget night the card shows "your measure made it" (Local +3) or "not this year".
- **The Hold-out** (minority only). A government MP whose riding exposure is −4 or worse can open a Deal (DESIGN §2.2) with the whip: the abstention threat against a riding concession. It is priced in Whip and Leader Loyalty per DESIGN §7.5, and it can be refused.
- **Leaks during consultation**: every meeting where the minister reveals intent rolls a leak (15% + 10% per hostile participant).

### 4.5 Envelopes and spending fights

PEMS rules [fairly sure] are code rules:

1. Each envelope has a limit and a reserve (3–5% of its limit [est]).
2. A new spending ask must be funded from the envelope's reserve or by cuts inside the envelope. The committee (its chair and members, mostly NPCs) ranks the asks.
3. Crossing envelopes needs P&P: the asking minister writes an MC; the PM decides with the DESIGN §7.2 weights.
4. Statutory programmes count against their envelope but are cut only by a bill.
5. **Treasury Board** controls the release of money even after approval and runs restraint: an across-the-board cut instruction makes every department choose (the NPC chooses its lowest-salience lines; a player minister chooses on a screen). Timing: a Treasury Board submission takes **4–12 weeks** (longer with low TBS competence). New money outside the Main Estimates waits for the next **Supplementary Estimates**, which pass at supply-period ends (December, March, June) [fairly sure].

**A spending ask** is built from the unit's programme templates in `data/fiscal-1979.json`, not typed in. The player picks a **size** (S, M or L = 0.5×, 1× or 2× the template) and a **region set** from a list; code fills every other field (multipliers, regionVector, jobsPer$M, delivery lag). It goes forward with an MC. Code scores its effects with §3.7 and shows them to the committee; the committee's vote depends on members' regional interests (the regionVector against their ridings), regard for the sponsor, and the envelope's remaining room. Trading is explicit: an IOU from the favours ledger can buy a committee vote.

**Lever changes can ride in the budget.** A lever change that needs a statute or money (§5) may travel in the budget bill or the ways and means motion (the omnibus vehicle) if the minister holding the lever **co-signs**. Without the co-signature, Finance needs a P&P override, which costs the holder's regard toward Finance −10. Getting a lever change into the budget is therefore a goal a spending minister can pursue.

**Restraint exercises** (6 and 5, the November 1984 Wilson cuts of $4.2bn [firm]) are a cut target spread over envelopes. Each line a minister gives up has visible group, riding and provincial costs; the opposition and the press get a list.

### 4.6 Secrecy, the lock-up and leaks

Budget secrecy was a strict convention. The resignation rule comes from **Westminster** (Hugh Dalton, 1947; J.H. Thomas, 1936 [firm]). **In Canada, leaks brought resignation demands but no resignations** [fairly sure]: Marc Lalonde survived the 1983 leak (a page of the speech was filmed by a television camera, and he rewrote parts of the budget [fairly sure]), and Michael Wilson survived the April 1989 leak by presenting the budget early [firm in outline]. Walter Gordon's 1963 budget trouble was about outside consultants working in the department, not a leak; he offered to resign and Pearson refused [fairly sure]. The game makes secrecy a resource:

- **knownBy** list: everyone who has seen tax measures (Finance officials, the PM, the PMO, printers, ministers briefed early). Each name adds leak risk: officials 0.2% a week each, ministers 1%, the PMO 1.5%, a minister with a high-Rumour aide 3%, printers in the last 10 days 0.5% a day [est].
- **Tax changes are market-sensitive.** A leaked tax measure lets people act on it (forestalling: a rush to the pumps, to sell shares, to buy tobacco), which costs revenue: the measure's first-year yield −10% to −40% [est].
- **Leak consequences**: the opposition demands the minister's resignation (a Pressure meter at 70 immediately, DESIGN §7.4); credibility −5; the PM decides: hold the minister (Press −10; **the PM NPC's default**, with a resignation chance of at most 15% driven by the minister's regard and the leak's size), accept resignation (a shuffle), **rewrite the affected measures** (Lalonde 1983: the leaked measures are re-scored, the budget slips a few days) or **bring the budget forward** (as Wilson did in 1989: the speech is delivered that night with a press conference instead of the House; the opposition protests procedure).
- **Who leaks**: code rolls by NPC traits (ambition, grievance, Rumour) or a journalist player's source work (DESIGN §9C.3 pipeline). A journalist who obtains budget papers faces an editor's decision and a police inquiry roll [est 30%].
- **The lock-up**: on budget day, journalists and analysts read the documents for several hours in a locked room before the speech [lock-up existence and length in 1979: ?]. A journalist player gets **3 in-game hours** (no wall-clock timer) to file a 400–700-word story before the speech ends; the story's grade sets its pickup and how the budget is framed in the first news cycle.
- **The shoes.** Finance ministers buy new shoes for budget day [fairly sure as a tradition]. Crosbie wore **mukluks** made by Inuit craftspeople for his December 1979 budget [fairly sure]. The player's choice of footwear (new shoes, old shoes, a regional symbol) is a free cosmetic choice with a small Press and regional effect (±1), and the GM always mentions it in the broadcast.

### 4.7 Budget night and the speech

**If the Finance minister is a player**, they write the budget speech in the Composer.
- Kind `budget_speech`. Judged word band: **600–1,500 words** (real budget speeches ran much longer; text past the cap is printed in Hansard but not judged, and the player is told).
- **The officials' draft** (DESIGN's aide rule): the player may deliver a speech drafted by officials at a fixed 0.5× effect: `frame` 0.9, credibility +0, never a Flop. A busy Finance minister can get through budget week without writing.
- **Rubric weights** (code, added to DESIGN §13.3's table): clarity .15, message .20, relevance .15, persuasion .25, audience_fit .15, authenticity .10 (here: whether the speech's claims match the fiscal plan).
- **Claim lint (code, before judging).** The speech's numbers are extracted and checked against the FiscalPlan: a stated deficit, tax rate, programme amount or forecast that contradicts the plan by more than rounding is a `factual_error` flag (DESIGN §13.4: −0.15 Q each and a 25% chance the opposition calls it out the next day). Promises in the speech ("no new taxes on…") are written into the promise ledger automatically.
- **What the grade does**: it sets `frame` (0.7 at Score 25 to 1.3 at Score 90) in the group-approval equation (§3.7), adds credibility (+3 for a Success, +6 for a Triumph, −4 for a Flop), and sets the opening Press line on budget night. **It never changes the measures' fiscal or economic effects.** A brilliant speech sells a bad budget for about three weeks; then the pocketbook terms take over.
- **The broadcast**: a `narrate` request after the speech: the speech's key lines, the opposition leaders' reactions (NPC lines from their menus), markets the next morning (code numbers: the C$ and bond yields move by `prem` and confidence effects), the premiers, the lock-up headlines, and the shoes.

**If the Finance minister is an NPC**, code applies the NPC's budget (§4.11), and the broadcast `narrate` includes a 300-word speech excerpt in the minister's voice from the measure list (no separate call); players respond. **This NPC path ships in M1a** for the Crosbie budget (§12.1): the PC backbencher's levers in the December 1979 climax (caucus exposure, soft MPs, the riding ask, the hold-out, softening the gas tax in the SoCred deal) all need `measures.js` scoring, riding exposure and the budget-night broadcast. When the SoCred deal changes the gas-tax term, `measures.js` re-scores it, so the exposure cards and the economic path both change.

**The Budget report card** (code, at B + 4 quarters). Using the attribution of §2.4, it compares each measure's forecast cost and effect with its outturn and prints one line: "attributable to this budget: unemployment −0.3, deficit +$2.1bn, CPI +0.2". It appears on the Fiscal Monitor page and in the Finance player's briefing; the Commentariat gets one "one year later" item in that week's `world_turn` (no new call kind). Lagged effects get their payoff moment.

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

- **Pre-budget**: a "fiscal stance" statement (judged); positioning questions in QP ("Will the minister rule out a gas tax?") that raise Pressure meters and can box in the Finance minister (a ruled-out measure gets a promise-ledger entry).
- **The alternative budget**: the critic builds it in the reduced builder (§7.1), scored by the same `measures.js`, so its figures are real and can be linted. Party policy must allow each measure (a critic cannot promise what the leader has ruled out without a Leader Ledger cost). The speech presenting it is judged as usual.
- **Budget night**: the Finance critic's reply speech (opening the debate the next sitting day, judged) and the leader's scrum line.
- **Costing attacks** (mechanics): the critic picks a measure and a forecaster NPC (the Conference Board, a bank economist, an academic, the Economic Council: each with a credibility score). Code reveals the gap between Finance's printed costing (static + behavioural, plus the NPC Finance minister's optimism bias) and the full model cost (with macro feedback and the realistic behavioural ε). A gap over 20% adds Pressure +5 to +10 on the Finance file (scaled by the forecaster's credibility) and becomes a story card. There is no Parliamentary Budget Officer (created 2006 [firm]).
- **Research**: shadow research hours (DESIGN §5.6) can expose hidden "savings to be identified" above 1% of spending (§4.3): Pressure +8 on Finance.
- **Moving the regulatory environment from opposition**: when a Pressure meter on a minister reaches 60, the government's response menu (DESIGN §7.4) includes "move lever L one step toward the critic" as its policy-retreat option, so a critic can shift a regulatory setting without holding it.
- **Committee**: estimates hearings and the Public Accounts committee (opposition chair; the Auditor General's report).
- **Opposition days**: a motion condemning a measure; in a minority, a confidence-worded motion is the leader's call (DESIGN §7.4).

### 4.13 Mini-budgets, economic statements and emergencies

- **Economic statement** (Wilson, 8 November 1984 [firm]): a mid-year fiscal update with spending cuts and a few measures; it is a FiscalPlan diff without a ways and means vote unless taxes change.
- **Emergency packages**: bailouts (B19 in DESIGN: Chrysler Canada 1980; Massey-Ferguson 1980, about $200M of guarantees on preferred shares, about $125M federal and $75M Ontario [verify]; Dome 1982), back-to-work legislation, disaster relief. Each is a cabinet decision record with a fiscal diff and a loan-guarantee contingent liability (§3.1) that can later turn into spending (code rolls default risk by sector health). The data store Ottawa's and the province's shares separately.
- **A budget in an election year**: the "pre-election budget" effect: measures timed to land before polling day carry `salience × 1.3` and `credibility −2`.

---
## 5. The regulatory environment as policy levers

### 5.1 What a lever is

A **lever** is a named, bounded setting with an owner, an instrument, a lag and documented effects. Every lever belongs to a machinery unit (machinery-1979.json `economicLevers[]`), so **whoever the PM puts in charge of the unit holds the lever**. Moving FIRA from Industry, Trade and Commerce to External Affairs, or the CTC from Transport to a new Ministry of State, moves the lever with it (MACHINERY.md).

**One file, two owners.** `data/levers-1979.json` is **one file**, shared with MACHINERY.md, with one record per lever keyed by MACHINERY's lever id. Each record has two halves:
- `machinery: {unit, kind, steps, value1979, control, ministerShare, weight, ideologyLoad, neutral, agendaTags}`, owned by MACHINERY.md §6.1–6.3 (who holds it, how it changes, what an NPC holder wants);
- `econ`, `groups`, `provinces`, `world`, `lobbies`, owned by this section (what each step *does*).

Every lever has **named steps** (3–5, such as "Rubber stamp / Normal / Tight / Blocking"); there are no free 0–100 indexes. The step count in both halves must match, and a test checks it.

**A lever enters the economy through exactly one channel.** Either it has an `econ` entry here (direct effects on the gap, C_b, e*, sector shocks) or it has a `sectorsBurden` entry in the burden index (§5.4, MACHINERY.md §6.4), never both. FIRA is a direct-`econ` lever; it has no burden entry and no `economyInputs` (v0 had FIRA in both places, which would have counted its effect twice). A test fails any record with both.

```json
{
  "lever": "fira_stringency",
  "machinery": {"unit": "fira", "steps": ["Rubber stamp", "Light", "Normal", "Tight", "Blocking"], "value1979": 2,
                "control": "gic_decision", "ministerShare": 0.5, "weight": 3},
  "econ": {
    "gap":   [0.10, 0.05, 0, -0.10, -0.25],          // steady-state gap points via FDI inflows, reached over 4 quarters
    "Cb":    [3, 1, 0, -2, -5],                       // business confidence, once on change
    "eStar": [0.4, 0.2, 0, -0.3, -0.8],               // % on the C$ target (capital flows)
    "sector": {"energy": [0.2, 0.1, 0, -0.3, -0.6]}   // energy-sector S, more when Canadianization is on
  },
  "groups":    {"Business": [2, 1, 0, -1, -3], "Labour": [-1, 0, 0, 1, 1], "Nationalists": [-3, -1, 0, 2, 3]},
  "provinces": {"ON": [-1, 0, 0, 1, 1], "AB": [2, 1, 0, -1, -3]},
  "world":     {"usRelations": [2, 1, 0, -2, -5]},
  "lobbies":   ["BCNI", "CMA", "Committee for an Independent Canada"],
  "conf": "est"
}
```

**FIRA is not a minister's toy.** Under the Foreign Investment Review Act the **Governor in Council** made the "significant benefit" determination, on the minister's recommendation; FIRA and the minister screened applications and negotiated undertakings [fairly sure]. So `control: "gic_decision"` with `ministerShare: 0.5`: the holding minister sets guidelines, screening speed and the recommendation (half the effect, by their own direction), while the final step moves only with a **cabinet decision record**. Moving FIRA to a new minister changes who writes the recommendations and how fast files move, which is real power, but it does not by itself move the whole setting.

**Instruments and their speed** (summary; MACHINERY.md §6.2 is canonical, and a disrupted regulator adds `round((100 − cohesion)/20)` quarters):

| Instrument | Who | Lag | Needs Parliament | Notes |
|---|---|---|---|---|
| Ministerial guideline or policy direction | The minister holding the unit | Next week | No | Only where the statute gives the minister discretion (CMHC programme terms, EDC posture). For FIRA the minister controls guidelines and the recommendation (`ministerShare` 0.5); the determination is cabinet's |
| Order in council / regulation | Cabinet (GIC) | 2–6 weeks | No | Published in the Canada Gazette; the 1979 rules on prepublication were looser than after 1986 [?] |
| Arm's-length agency decision | The agency (CRTC, NEB, CTC, Tariff Board) | 1–4 quarters (hearings) | No | The minister can appoint members at term ends (trait shift), issue directions where the statute allows [?], and cabinet can vary or rescind certain decisions on petition [fairly sure for CRTC and CTC] |
| Federal–provincial agreement | PM or minister with premiers | 1–3 quarters | No (but needs the premier) | Energy pricing, GDAs, EPF |
| Bill | Government (or a PMB for non-money matters) | 2–4 quarters | Yes | New controls, the Crow, the Bank Act, UI, labour code |

### 5.2 The levers

All effect sizes are [est] design values, sized so that one lever at its extreme moves national unemployment by at most 0.3 points or inflation by at most 1 point a year, except energy pricing and controls, which were the period's two big levers. Every lever below has an owner in MACHINERY.md §6.3 (ids in `code`), named steps, and exactly one economic channel. This table lists effects only; ranges, owners and controls are MACHINERY's. The catalogue has **32 levers** (MACHINERY.md §6.3). Grouped rows below map to ids as follows: tariff and quota policy → `tariff_protection`, `import_quotas_textiles`; transport regulation → `crow_rate`, `freight_rates_general`, `airline_entry`; supply management → `dairy_support_price`, `supply_management_quota`; competition law → `combines_enforcement`; housing finance → `mortgage_insurance_ratio`, `social_housing_units`; regional designations → `regional_incentive_rate`; procurement → `procurement_regional_benefits`; broadcasting and telecom → `cancon_quota`, `telecom_rates`. Levers whose effects are specified elsewhere: `boc_policy_rate` (§2.4, §2.6), `oil_import_compensation` (§3.5). Small levers with effects only in the data file: `export_credit_posture`, `small_business_credit`, `fisheries_quotas`, `postal_rates`, `public_service_wages`. `environmental_stringency` is the one burden-only lever.

| Lever (unit) | Range and 1979 setting | Economic effect | Political effect and lobby |
|---|---|---|---|
| **Domestic oil price target** (`domestic_oil_price`, EMR; agreement with AB/SK/BC, or imposed under the Petroleum Administration Act) | Steps: Hold / Gradual ($2/yr) / Convergence path / Near world; 1979 = Gradual [lo]. The **statute route** (unilateral federal pricing, as in November 1980) is shown with Alberta's production-cut response | P_dom path → CPI (oilPass); netback → energy sector S; compensation and export charge → deficit (§3.5); conservation: −0.3% oil demand per 1% price rise | Alberta temperature ±; Ontario and Quebec consumers; Resource/Energy group; CPA/IPAC; the 1979 PC promise of convergence |
| **Federal share of energy revenue** (`energy_revenue_share`, owner **Finance**, set through the FiscalPlan EnergyRegime; EMR's consent through the Energy ↔ Finance overlap pair, MACHINERY.md §7.4) | Steps: ~10% / 15% / 20% / 25%+; 1979 = ~10% [firm] | Treasury +; netback −; drilling rigs leave above 15% (S_energy shock) | Lougheed red line; western alienation index (+) |
| **Canadianization** (`canadianization`, held with `petrocan`; PIP, back-in) | Steps: None / Petro-Canada growth / PIP and back-in / Full NEP targets; 1979 = None | Crown capital (non-budgetary) and PIP grants (budgetary); takeover financing outflow (C$ −1 to −3% at step 2+); C_b −4 at announcement; energy investment shifted to Canada Lands | Nationalist voters +; US relations −; Business −; Petro-Canada privatization promise |
| **NEB gas exports** (`gas_export_licences`, NEB) | Steps on the reserves-surplus test: Strict (25-year) / Moderate (15-year) / Loose [fairly sure on the 25-year test and its later relaxation to 15; verify] | Trade balance; BC/AB revenue; small gap + | Producers vs "security of supply" nationalists |
| **FIRA stringency** (`fira_stringency`; GIC decision on the minister's recommendation) | 5 steps (MACHINERY); 1979 = Normal (≈90% approvals [med]) | FDI inflow → investment (gap −0.25 at Blocking, over a year); C$ −0.8%; C_b −5 (§5.1 record) | Business, US relations (World track), the Reagan administration from 1981; nationalists |
| **Tariff and quota policy** (Finance `tariff_board`, ITC `textile`) | Tokyo Round pace: on schedule / slowed / accelerated; quotas on textiles, clothing, footwear, Japanese autos | Quota on: +3–6% prices in that good (CPI +0.05–0.1), jobs protected in tagged ridings (QC and ON textile towns, Oshawa, Windsor) | GATT partners; consumers; CMA vs retailers; the Auto Pact |
| **Banking** (`foreign_bank_entry`, held with `igb`; Bank Act revision 1980 [hi]) | Schedule B foreign-bank entry steps: Closed / Capped / Open, with the 1980 Act's cap of **8% of total domestic bank assets** as the upper bound of "Capped" [fairly sure]; capital and reserve rules | Credit spread ±0.25; bank-failure hazard | The big five; western regional banks (CCB, Northland); Finance group |
| **Wage and price controls** (`wage_price_controls`, `aib` recreated by bill) | Steps: Off / Public-sector guideline (6 and 5: intensity capped at 0.3, coverage 0.2) / Statutory economy-wide (AIB 1975–78: intensity 1, coverage 1 [hi]); Off in 1979 | §2.4: ctrl −1.1 per unit of intensity; the catch-up stock grows with coverage and is released at 25% a quarter after decontrol; the governor looks through controls; public-sector strike risk ×1.5 | Labour −30 at once; a CLC day of protest risk (the 1976 day drew about 1M [hi]); Business + at first; the Supreme Court reference (1976 [firm]) means a peacetime programme needs an "emergency" case |
| **UI generosity** (`ui_generosity`, CEIC; UI Act) | Steps: Restrictive / 1979 rules (60% rate, VER 10–14 weeks, 20 for new entrants) / 1971-style generous / Expanded regional benefits | u*: −0.2 / 0 / +0.2 / +0.35; spending through the UI Account formula; Atlantic incomes | Atlantic caucus; Business; Labour |
| **Federal labour code and public-service bargaining** (`federal_labour_code`, held with `clrb`; TBS for its own bargaining) | Steps: Restrictive / 1979 / Permissive (back-to-work readiness, public-service right to strike, federal minimum wage) | Strike hazard per federal sector (rail, ports, post, air, grain handling); wage growth in federal sectors | Labour; the Post Office (strikes 1978, 1981 [firm in outline]) |
| **Transport regulation** (`ctc`) | Crow rate (statutory, fixed since 1897 [firm]): keep / reform (WGTA 1983 [firm]); airline regulation strict / loose | Crow kept: rail investment shortfall → grain-handling bottlenecks (farm S −) and CN/CP losses; reform: farm costs + | Prairie farm groups, the Wheat Pools, Quebec farm interests in "method of payment"; a Prairie firestorm (Pepin [hi]) |
| **Supply management** (`cdc_dairy`, `nfpmc`) | Quota growth, support price | Food CPI ±0.1; QC/ON dairy incomes | UPA, dairy farmers vs consumers' association |
| **Environmental stringency** (`environmental_stringency`, held with `eps`; burden-only lever) | Steps: Lax / 1979 / Strict / Very strict; 1979 = "1979" [est] | Through the burden index only (§5.4): resources and manufacturing burden −1 / 0 / +1 / +2 by step; acid-rain diplomacy (World track) | Environment group, Ontario cottage country, Inco and smelter ridings, the US acid-rain dispute (1980s) |
| **Competition law** (`rtpc`, Combines Investigation Act) | Weak (1979) / strengthened (the 1986 Act [hi]) | Markups −; CPI −0.1 over 2 years at strong; merger blocks | Business, consumers' association |
| **Housing finance** (`cmhc`) | Mortgage insurance terms; social housing units; first-time buyer grants (CHOSP 1982 [?]) | Housing starts → gap (+0.1 per 20k starts); mortgage-renewal shock relief (§6.2) | Suburban ridings; builders (HUDAC [?]); the mortgage-interest deductibility promise |
| **Immigration levels** (`immig`) | Annual landings; 1979 ≈ 110k [?] | Potential growth +0.05 per 25k; short-run u +0.03 per 25k in recession | Ethnic community blocs (DESIGN §9.3), Labour in recession |
| **Regional designations** (`rdia`, `gda`) | Which regions qualify for incentives | Investment shifts to designated ridings | Every regional caucus |
| **Procurement regional benefits** (`procure`) | Weight of regional benefits in big contracts | Jobs in named ridings; cost +5–15% | The CF-18 maintenance fight (Montreal over Winnipeg, 1986 [firm]) is the template |
| **Broadcasting and telecom** (`crtc`, `doc`) | Canadian content, cable and pay TV (licensed 1982 [fairly sure]), telephone rates | Small macro; large for media players (DESIGN §9C) | Cultural groups, Quebec, cable owners, the media empire |

### 5.3 Lobbying

Each organized interest is a **lobby NPC** (an organization with a spokesperson), with a budget, an access score per minister, and a position vector over levers and measures.

- **Weekly**: each lobby picks an action from its menu by code: a meeting request, a brief, a public campaign (ads, a rally, a "day of protest"), a donation pattern shift (DESIGN §4.1 donors react), a threat (a plant relocation, an investment freeze: a real channel for Business and Resource/Energy), a court challenge, or recruiting a backbencher.
- **Influence on NPC ministers**: `pull = access × budget^0.5 × regard × alignment`. It enters the NPC holder's lever preference `pref_L(m)` (defined in MACHINERY.md §6.2: the lever's neutral step, plus the minister's ideology times the lever's `ideologyLoad`, plus lobby pull, plus the mandate letter's direction). The holder steps one notch a quarter toward `pref_L` when mandate compliance is ≥ 0.4. This is what the Machinery screen's "Policy" preview shows a PM before a unit is moved.
- **Influence on player ministers**: inbox items, meetings (npc_turn) and offers. Offers include legal ones (support at the next election, donors, an endorsement) and temptations (a post-politics board seat, "consulting"): DESIGN §10A corrupt acts with Evidence and Nerve. There is no lobbyist registry until the Lobbyists Registration Act (1989 [fairly sure]); a player can pass one earlier as a Nomic-style law (DESIGN §8.6) that raises Evidence discovery on lobby-linked acts by 30%.
- **Countervailing groups**: every lever has at least two lobbies on opposite sides, so a minister always hears both, and the GM never invents a consensus that code did not compute.

### 5.4 Regulation and the macro model

Lever effects enter the §2.4 equations through **exactly one channel per lever** (§5.1): either as direct additive terms (gap, u*, π, e*, C_b, sector S) with their lags, or through the burden index. MACHINERY.md §6.4 sums the settings of **burden-only levers** into a **burden index per sector**, `burden_s` (1979 = 0). The economy reads it as:
- sector investment −2% per burden point, over a 2–4 quarter lag [est; the value MACHINERY.md leaves to this document], which enters the gap as `−0.02 × investmentShare_s (≈0.2) × outputShare_s × burden_s × 100` and the sector shock S_s as `+0.15 × burden_s`;
- potential growth g* −0.03 points per burden point averaged over sectors [est]. This is the mechanism by which a deregulating or re-regulating government changes the long run rather than the cycle.

---

## 6. How ordinary players feel the economy, and how they can change it

### 6.1 The riding office cork board

Every MP (and candidate, MLA and mayor) sees an **Economy card** for their riding:

```
┌─ CAPE BRETON–THE SYDNEYS ─────────────── March 1982 ─┐
│ Unemployment (est.)  19.4%   ▲2.1 since the election │
│ Nova Scotia 13.0% · Canada 10.6%                     │
│ Employers to watch                                   │
│   SYSCO steel works (provincial crown)   ■■■■□ stress│
│   Devco coal (federal crown, `devco`)     ■■□□□       │
│   Fish plant, Glace Bay (fictional)       ■■■■■ !     │
│ Mortgages renewing this year: ~1,100 at ~19%         │
│ UI office caseload: heavy (casework +40%)            │
│ Projects in the pipeline: wharf repair (DPW, $1.2M)  │
│   — needs the regional minister; 38% as things stand │
│ Doorstep: jobs 46% · prices 22% · rates 18% · other  │
└──────────────────────────────────────────────────────┘
```

Values come from §2.9 (riding unemployment), §6.3 (employer stress), the mortgage-renewal estimate (§6.2) and the doorstep weights (§6.5). The DESIGN §4 composite **Riding** bar gains an economy pip.

### 6.2 The pocketbook term in the seat model

DESIGN §9.3's riding share formula gains a term for the governing party (and its mirror for the opposition parties, split by their economic-credibility rating):

The national economy already reaches every riding through Gallup (§3.7), so the riding term uses only the riding's **deviation** from the national change (v1), to avoid counting the national economy twice:

```
pocketbook_r = −0.50·[(u_r − u_nat) − (u_r − u_nat)_lastElection]     (cap ±6)
               −0.30·(mortgageShock_r − mortgageShock_nat)       mortgageShock = share of households renewing × (rate now − rate 5 years ago)/5, suburban weight 1.5
               +farm_r + fish_r + energy_r                       sector income terms, ±3, by riding tags
               +0.5 per project delivered in the last 12 months  (cap +2; DESIGN §9.3 already has "project won +2")
               −3 per major plant closure in the riding in the last 12 months unless the government visibly acted (then −1)
```

The term is printed in the poll footnote ("Liberals −2.5 in Windsor ridings: auto layoffs").

### 6.3 Plant closures and openings

Each tagged employer in `riding-economy-1979.json` has a **stress** value from its sector shock, the C$, interest rates and its own debt. Each quarter:

```
P(closure or major layoff) = 0.004 × exp(2.2 × stress)         stress ∈ [0, 2]; about 0.4% a quarter in good times, 3.2% at maximum
P(expansion or new plant)  = 0.006 × exp(1.5 × (1 − stress)) × regionalIncentiveMultiplier
```

A closure is an event (DESIGN §10) with a jobs count, a timetable (90 days' notice), the local MP's response window and government options: a DREE grant, a loan guarantee (§4.13), procurement, a federal–provincial rescue, or nothing. Real documented closures (for example the Massey-Ferguson rescue [firm]) are anchors; everything else is generated with fictional names.

### 6.4 Local projects

Riding money flows through named programmes, each a ProgramLine with a unit: Public Works (`dpw`: wharves, post offices, federal buildings), DREE/GDA infrastructure (`gda`), job-creation programmes under Employment and Immigration (`training`; the period's Canada Works and LEAP [?]), Small Craft Harbours under Fisheries [?], the 1983 Special Recovery Capital Projects [med]. A backbencher's project request (DESIGN §7.1 patronage) now draws from that programme's real envelope room: in a restraint year the queue is long and the odds fall; in a recovery budget the queue clears. Delivered projects carry jobs (jobsPer$M) into riding unemployment for their construction period.

### 6.5 What voters talk about

The doorstep read (DESIGN §2.2) and the Pulse's top issues use weights computed from the economy:

```
jobs   ∝ 2.0·max(0, u_r − 5)
prices ∝ 1.5·max(0, π − 3)
rates  ∝ 1.2·max(0, mortgage5y − 10) × suburban weight
energy ∝ 0.8·|Δ pump price, 12 months| + energy-riding weight
deficit∝ 0.4·max(0, deficit/GDP − 3) × (1 + (60 − cred)/60)
```

In June 1979 the mix is prices first, then jobs and energy; by 1982 it is jobs and rates; the deficit becomes a real issue only as the debt piles up.

### 6.6 How a player's own bills and motions change the economy

The Constitution limits who can do what, and the game follows it:

| Who | What they can do | Constraint |
|---|---|---|
| Any MP: private member's bill | Regulatory changes with no money: competition law, labour code, environmental standards, a lobbyist registry, metric exemptions | DESIGN §8.5's draw and first-hour odds. Bills appropriating money need a **royal recommendation**, which only a minister can give (Constitution Act, 1867, s. 54 [firm]); tax increases need a ways and means motion moved by a minister [firm in outline]. Whether a PMB that only reduces a tax is in order is [?]. |
| Any MP: motion | A non-binding motion (an M-motion or opposition day) | Moves the relevant Pressure meter and the caucus pressure term; if passed in a minority, the government NPC must respond (DESIGN §7.4) |
| Committee member | Amendments to government bills | May reduce a charge or a tax, never increase one [firm in outline]; estimates votes can be reduced, not increased |
| Government backbencher | Caucus budget submission; riding project asks; regional caucus pressure; voting | Feeds §4.4 and §4.5; exposure shown before each budget vote |
| Critic | Alternative budgets, costing attacks, amendment wording | §4.12 |
| Minister | Every lever and ProgramLine in their units | §5, §4.5; the PM can take units away |
| PM | The fiscal framework; the machinery (which minister holds which lever); the governor's appointment | §4.3, §2.6, MACHINERY.md |
| Provincial player | Provincial budget; provincial regulation (labour, resources, royalties); federal–provincial deals | §3.8 |
| Mayor or councillor | City capital budget (debt charges move with rates), property tax, development approvals | DESIGN §9B; housing starts feed the riding economy |
| Journalist | Scoops (leaks, waste stories), the lock-up story, economic columns | Moves credibility and group moods; cannot change a number directly |
| Nomic laws | A passed bill that changes an engine constant: indexation law, a Bank of Canada mandate, a balanced-budget act, a lobbyist registry | Shown in the ledger when it takes effect (DESIGN §8.6) |

---

## 7. Screens

All screens follow DESIGN §15 (manila, newsprint, typewriter; tokens; dark "night sitting" mode; phone width with a 16px gutter). Tables collapse to stacked cards below 600px.

### 7.1 The Budget Builder (Finance, PM; reduced version for provincial treasurers)

**It never starts blank.** The builder opens on the **Officials' draft**: the status-quo plan, already adjusted by officials to hit the P&P deficit target and the PM's must-haves. The default **Minister's view** shows only three things:
1. the **deficit-target slider**, with plain consequences;
2. the **energy-price deal** (three options, from the current negotiation with the producing provinces);
3. **up to 5 signature measures**, chosen from a code-curated shortlist of about 12 templates fitted to the party, the promise ledger, the economy and group moods.

Everything else sits in a collapsed **"Technical package (officials)"**. **Expert mode** (a toggle; §12.2 Q4) opens the full seven tabs below, the 13-bracket PIT schedule and the debt tab. Debt management outside expert mode is the one yearly card of §3.6.

Every change re-scores in code (no AI call). The preview is computed **on the client, with noise off, against the forecast vintage of §3.6**, and is labelled "officials' estimate": it cannot see the world's future, and the authoritative quarterly solve runs on the server (§9).

**The impact strip speaks plain language.** The economist's numbers (stance as % of GDP, growth points) move to the footnotes. The strip shows, all code-computed:
- **jobs**, in thousands, converted from u through the labour force;
- the **pump price** in ¢ a gallon;
- the **monthly payment on a $50,000 mortgage renewal**;
- **three representative households**, $ a year from the incidence vectors: a Windsor autoworker family, a Calgary engineer, a PEI fisher (replaced by households from the player's own riding tags where possible);
- **"your riding: Local ±N"**;
- a **headline preview**: code picks a template headline from the highest-salience measure ("CROSBIE TAXES GAS 18 CENTS").

**Every fiscal number carries a basis toggle.** In-world text and the default display use the **1979 Public Accounts basis** (the "$10.2bn" a 1979 budget paper would print); hovering shows the restated figure the engine simulates (§3.1). The status-quo 1980-81 deficit is about $14bn restated; the bridge (the UI Account, consolidation) is stored per line in `fiscal-1979.json`.

```
┌ BUDGET 1979 — DRAFT 4 — SECRET ─────────────────── Leak risk 6% · [1979 basis ▾] ┐
│ FY80-81 deficit $10.2bn (target $10.0) │ Jobs 1981: −8,000 │ Pump +18¢/gal          │
│ $50k renewal: +$4/month │ Windsor family −$190/yr · Calgary engineer −$240 · PEI fisher −$160 │
│ Your riding: Local −2   │ Headline: "CROSBIE TAXES GAS 18 CENTS"                  │
│ Credibility 60 → 63  │ Groups: Bus +2 Lab −4 Farm −3 Energy +5  │ Provinces: QC −6 AB +4│
├ Minister's view │ Technical package ▸ │ [Expert: Revenue · Spending · Transfers · Energy · Debt · Measures · Speech] ┤
│ Measures                                       FY79-80  FY80-81  FY81-82  Promise │
│ ▸ Energy tax +18¢/gal (midnight)                 +0.25    +2.50    +2.60          │
│ ▸ Energy Tax Credit $80/$30 refundable           −0.00    −0.95    −1.00          │
│ ▸ Mortgage Interest & Property Tax Credit        −0.00    −0.43    −1.10   KEPT ✓ │
│ ▸ Corporate surtax 5% (one year)                 +0.05    +0.20    +0.05          │
│ ▸ Excise: spirits, wine, beer, tobacco            +0.03    +0.24    +0.25          │
│ ▸ Domestic oil +$4/bbl 1980, +$4.50/yr            +0.10    +1.20    +2.10          │
│ [+ Add measure ▾ template | parameter]   Sort: cost · region · group             │
│ Selected: Energy tax +18¢ — prices +0.5% once · West/rural pay more per head ·    │
│ QC: "occupies sales tax room" −6 · Your caucus: 9 MPs exposed ≤−4                  │
│ Footnote: stance −0.55% of GDP (1980Q1) · growth 81 +0.3 · CPI 81 +0.4 · u 81 −0.1 │
└──────────────────────────────────────────────────────────────────────────────────┘
```

The household figures in the mock-up are illustrative placeholders; code computes them.

- **Revenue tab**: the tax parameter tables of §3.2 as editable rows (rate, threshold, exemption, credit, excise rate), each with its base, yield and a sparkline of the five-year projection.
- **Spending tab**: the envelope → portfolio → unit → programme tree (or, before PEMS is adopted, the department → unit → programme tree), with limits, reserves, statutory locks (a padlock icon: "needs a bill"), and each line's minister. Moving a line is not done here: it is a machinery decision (MACHINERY.md), and the tab links to it. Lines **moved by the PM this year** are marked. Each unit row shows planned and delivered spending (the lapse from MACHINERY's cohesion) and a "Machinery of government" line carries reorganization costs. Non-budgetary lines (loans, crown capital) sit in a separate band below the total, so they cannot be mistaken for deficit money.
- **Transfers tab**: equalization by province under the chosen standard; EPF and CAP; tax room. A "what each province gets" table and the premiers' temperatures.
- **Energy tab**: the price schedule chart (world, domestic, the gap), the federal–provincial–industry revenue shares (the NEP pie), compensation cost.
- **Debt tab**: borrowing requirement, maturity mix, CSB rate, debt charges projection.
- **Measures tab**: the diff list (as above), with templates by category.
- **Speech tab**: the Composer, with a sidebar listing the plan's key numbers (so the claim lint passes) and the promises the speech would create.
- **Distribution view** (a toggle on any tab): who pays and who gains by income quintile, province, riding tag and interest group.
- **Officials' advice** (code text from templates, GM-voiced only for colour): warnings such as "This raises the domestic price above the agreement with Alberta" or "MST changes are forestalled if announced in advance".

**The reduced builder** (critics' alternative budgets, provincial treasurers): the Minister's view plus the Revenue and Spending tabs, scored by the same `measures.js`.

### 7.2 The Fiscal Monitor (in-world: the Monthly Statement)

A monthly public page (open to everyone; Finance players see a "Department view" with the forecast). The in-world title is "Monthly Statement of Financial Transactions" until the M0 check confirms when "The Fiscal Monitor" was first published [?]; the game's own menu label can stay "Fiscal Monitor".

| Section | Content |
|---|---|
| Year to date | Revenue, spending, deficit against budget forecast, by month; variance explained ("CIT −$0.6bn: profits down with the recession") |
| Financial requirements | The deficit plus non-budgetary transactions (loans, investments, advances): **financial requirements excluding foreign-exchange transactions** |
| The plan | Current FiscalPlan's five-year projection; the last three budgets' forecasts against outturn (a "how wrong were they" chart) |
| Budget report cards | Each budget at B + 4 quarters (§4.7) |
| Measures tracker | Each measure's legal status (announced, ways and means passed, bill at second reading, enacted, lapsed) |
| Debt | Net debt, debt charges, share of revenue going to interest (the number that becomes politically lethal around 1984) |
| Transfers | By province |
| Credibility | The meter with its last five movements, each explained |

### 7.3 The Economy dashboard (in The Pulse)

- **Headline row**: unemployment, CPI, Bank rate, C$, real growth, the 5-year mortgage rate, with arrows and the release date of each.
- **Charts**: each series since June 1979 with the hands-off "history" line dotted beside it (the divergence made visible), plus a "without your budget" line for a Finance or PM player (§2.4 attribution); release calendar for the next four weeks.
- **Map**: provinces shaded by unemployment; click a province for its sectors and its premier's fiscal temperature; zoom to ridings.
- **Footnotes**: every number's inputs in plain words (§1.5).
- **Forecasts**: the consensus (Economic Council, Conference Board, bank economists: NPC forecasts from the model with noise and their own biases).
- **The governor**: Bouey's latest statement (GM-voiced from code-set content: the direction and size of his next move, framed in M1 terms until the M1 event of §2.6) and his regard for the government.

### 7.4 Other screens

- **Cabinet envelope board** (DESIGN §15 Cabinet screen): each envelope's limit, reserve, committed asks and the asks in queue; drag an IOU onto a committee member.
- **Regulatory desk** (ministers): the levers they hold (MACHINERY.md §6.3), current settings, the mandate letter's `leverDirections`, pending agency decisions, lobbies' positions, and the effect preview from `data/levers-1979.json`.
- **Budget night**: a broadcast card (streamed), the speech's grade, group and province reactions, the riding exposure line for the player's seat, markets the next morning.
- **Budget vote live tally** (DESIGN §8.3): bands, the SoCred deal, "soft" government MPs from the exposure model.

---

## 8. The AI and code split

| Area | Code owns | AI owns |
|---|---|---|
| Macro model, releases, revisions | Every equation, number, noise draw and footnote | Nothing; the GM may quote a number only from the state block it is sent |
| Bank of Canada | The reaction function, the governor's traits, the directive mechanics | Bouey's voice in meetings and statements, chosen from code-set content ("hold", "+0.5 next month") |
| Fiscal plan and measures | Scoring, multipliers, incidence, regional vectors, group and province deltas, caucus exposure | Nothing |
| Budget speech | Claim lint, promise extraction, frame and credibility from the Score | `judge` (kind `budget_speech`), the opening Press line |
| NPC budgets | Measure choice by rule (§4.11) | A 300-word speech excerpt, inside budget night's `narrate` |
| Consultations and envelope fights | Brief cards (template text), menus, deals pre-filtered to what each NPC accepts, votes in committee | NPC voices only for the player's chosen voiced meetings (at most 3) and threads the player is in |
| Leaks | knownBy list, leak rolls, forestalling cost | The leak story's headline and text |
| Lobbies | Positions, budgets, action choice, influence | The lobby's brief and spokesperson's lines |
| Budget night | Market reaction, polls, group moods | `narrate`: the broadcast |
| Regulatory decisions by arm's-length agencies | The decision (from members' traits and the record) | Template text by default; an AI summary only when the decision touches a player's unit or riding |
| Budget report card | Every number (§4.7) | One Commentariat item inside the week's `world_turn` |

**New request kinds**: none. The budget speech is a `judge` kind; consultations are `npc_turn`; budget night is `narrate`. **New rubric row** (DESIGN §13.3): `budget_speech` weights in §4.7.

**Cost (restated in revision 2).** The first estimate ($1.00–1.40) counted too few calls: the cycle as first written had about 9 lobby meetings of 4 exchanges each (about $0.16 a meeting), a finance ministers' round, the P&P thread, envelope fights, a Bouey meeting, the judge and the narrate, which is closer to $3–5. With the defaults above (brief cards, at most 3 voiced meetings counted against the weekly allowance, the NPC speech inside `narrate`, template agency summaries), a budget cycle costs about **$1.50–2.50 for the Finance player** and about **$0.29 (one narrate) for everyone else**. That fits DESIGN §13.8's set-piece week for a Finance player only if the voiced meetings fall in different weeks, which the B−12 to B−6 window allows.

**Prompt-injection and gaming defences** (DESIGN §13.6): the speech is data; the claim lint runs in code before judging; the judge never sees the FiscalPlan's political effects (only its key numbers, for `authenticity`), so it cannot be argued into rewarding a "popular" budget.

---

## 9. Data files, modules and saves

| File | Content | Status |
|---|---|---|
| `data/economy-1979.json` | Baseline macro, fiscal, provincial and energy numbers; model parameters | Exists; [lo] lines to verify |
| `data/machinery-1979.json` | Portfolios, units, levers, envelopes | Exists |
| `data/fiscal-1979.json` | TaxParameters (§3.2); the ProgramLine tree (§3.3) keyed to unit ids, with `basis` and `budgetary` on every line, reconciled to $55.3bn; the per-line bridge between the 1979 and restated bases; programme templates for spending asks (§4.5); historical budgets as measure lists with their published costings (§2.10) | New, M0 (from Public Accounts 1979–80 and the budget papers) |
| `data/world-1979-1984.json` | Quarterly world inputs (§2.2), now including the US T-bill and `pcom` | New, from WORLD in econ-sim.mjs, verified in M0 |
| `data/world-forecast-vintages.json` | The consensus world outlook at each historical budget date (§3.6) | New, M0 |
| `data/measures.json` | About 85 measure templates with scores' parameters: every measure in the six historical budgets, the NEP instruments, Clark's platform, the period's think-tank and NDP proposals, MURB, CMRP, CHOSP, SRTC | New |
| `data/levers-1979.json` | **One file shared with MACHINERY.md**: per lever, the `machinery` half (owner, steps, control, weight, ideology load) and the economic and political half (§5.1). Lever count = the MACHINERY.md §6.3 catalogue (direct-`econ` levers plus burden-only levers) | New |
| `data/lobbies.json` | Lobby NPCs, positions, budgets | New |
| `data/riding-economy-1979.json` | Industry tags, employers, multipliers for 282 ridings | New; generated from census industry data in M0, hand-checked for about 60 one-industry ridings |

| Module | Job |
|---|---|
| `engine/econ.js` | §2.4 equations; quarterly solve; weekly interpolation; releases and revisions |
| `engine/bank.js` | Governor traits, reaction function, pressure, directives |
| `engine/fiscal.js` | Revenue and spending blocks, transfers formulas, debt |
| `engine/measures.js` | Scoring (§3.2, §3.7), incidence, group, province and caucus deltas |
| `engine/budget.js` | The budget-cycle state machine (§4.1), secrecy, votes hook into `house.js` |
| `engine/regulation.js` | Levers, instruments, lags, agency decisions, lobbies |
| `engine/regions.js` | Provinces, ridings, employers, closures, pocketbook term |

**Saves**: quarterly history of about 30 national series plus 12 provincial unemployment rates (a few KB a year); the attribution contributions (about 8 numbers per published series per quarter); the current FiscalPlan and the list of past plans (measures only, about 5 KB each); lever settings; employer stress values. All seeded and deterministic (DESIGN §14.5).

**Where the engine runs, and determinism.** `Math.exp` and `Math.pow` are not guaranteed bit-identical across JS engines. So the **authoritative quarterly solve runs only on the Worker**, and stored state is rounded to 4 decimal places at each quarter end. The client runs the same module with noise off for previews (the builder, the Machinery screen's policy line), labelled "estimate". Determinism tests compare Worker runs only.

---

## 10. Tests and calibration gates

| Test | Pass condition | Milestone |
|---|---|---|
| Hands-off replay, 200 seeds | §2.10 tolerances on every annual series and fiscal year, including all seven v0 known misses | M0 |
| Known misses fixed | 1981 Bank rate peak quarter ≥ 18; 1981–82 output fall ≥ 4%; unemployment peak 12.8 ± 0.5 in 1982Q4 ± 1 quarter; u* 8.5–9.0 in 1984Q4 | M0 |
| **Mortgage gate** | 5-year mortgage rate ≥ 18% in 1981Q3 in ≥ 80% of seeds | **Before M1a ships** |
| No fiscal plugs | Historical budgets enter only as costed measures; revenue and spending residuals each within ±5% per FY; no per-year parameter in `HIST_FISCAL` | M0 |
| Budget drives the economy | F(t) is computed from the fiscal block with delivered spending; the hands-off F path is within ±0.3 points of the v0 hand series each year or the difference is explained | M0 |
| Spending tree sums | For every FY, Σ ProgramLines = total budgetary spending on one basis; non-budgetary lines never touch the deficit | M0 |
| Controls are not a free lunch | Counterfactual D changes the 1984 deficit by less than $1.5bn and the 1984 C$ by less than 1.5¢ against hands-off | M0 |
| Stimulus is not self-financing | A temporary stimulus of 1% of GDP is never more than 25% self-financing within 3 years | M0 |
| Credibility path | Hands-off cred is 35–45 at 1984Q4 | M0 |
| Coefficient bounds | After the v1 re-calibration, okun is 0.35–0.55; every coefficient still at a bound is reported to the owner | M0 |
| Attribution | Contributions plus the "interaction" residual equal the full change; the residual is under 15% of the total in 95% of quarters | M0 |
| Provincial replay | 1982 and 1983 provincial unemployment ±1.5 (after the data are verified) | M0 |
| Policy sanity | Each §2.11 counterfactual (rerun on v1) stays inside a band agreed with the owner (for example, a 1% of GDP spending stimulus lowers unemployment 0.3–0.8 points in year one) | M0 |
| Measure scoring | Each historical measure's static cost within ±25% of its budget-paper costing (once loaded) | M0 |
| Lever records | Every lever in `levers-1979.json` has an owner, named steps matching in both halves, and exactly one economic channel (`econ` or `sectorsBurden`, never both) | M0 |
| Group caps | No group's mood moves more than ±25 from one budget | M0 |
| No foresight | Builder previews and every NPC forecast use the forecast vintage; a test that swaps the actual 1981 world path changes no preview made before 1981 | M0 |
| Exploit tests | A budget that cuts every tax by half: credibility < 20 within 4 quarters, `prem` > 2, C$ −10%; a budget that balances in one year: recession and unemployment +2; a governor directive: resignation and market event | M0 |
| Determinism | Same seed and inputs → byte-identical state on the Worker | M0 |
| Crosbie budget night (NPC path) | The 1979 budget's measures scored by `measures.js`; riding exposure; the SoCred gas-tax term re-scored when changed; the 139–133 replay with no player action | M1a |
| Speech independence | Same FiscalPlan with a Triumph and a Flop speech: identical economic paths; only frame and credibility differ | M2 |
| Riding sanity | No riding above 30% or below 2% unemployment; one-industry ridings react to their sector | M2 |

---

## 11. Sample play

### 11.1 The player is Finance minister, October–December 1979 (PC minority)

(This is the Scenario mode of §12.2 Q6, or a career that has reached Finance by an alternate path; in the standard M1a career the same budget is an NPC budget and the player is a backbencher, as in §11.4.)

- **Week of 15 Oct (B−8).** The fiscal outlook arrives: status-quo deficit for 1980-81 about $14bn restated (shown on the 1979 basis by default, §7.1), cred 60, Bouey's letter (in M1 language) says rates will follow Washington after Volcker's 6 October shift. The **PEMS card** comes first: the player and Clark adopt the envelope system with this fiscal plan. At P&P (4 hours) the player argues for a $10bn target on the 1979 basis; Clark's NPC accepts, sets the theme "short-term pain for long-term gain", one must-have (the mortgage interest and property tax credit) and one red line (no cut to OAS). The social affairs envelope is cut 2%; the external affairs and aid envelope is frozen. The forecast the player sees uses the October 1979 consensus for US rates, not the Volcker path that will actually come.
- **Weeks of 22 Oct to 12 Nov.** Consultations arrive as brief cards; the player voices three: BCNI (wants the domestic price moved toward world quickly), the CLC (no consumer tax) and Ontario's treasurer (red line: no oil price above X without a federal offset). Quebec's red line arrives on its brief card: no federal tax on gasoline that crowds its sales tax. The caucus budget committee submission (a player backbencher's memo, graded Success) warns of rural gas-tax anger; caucus pressure rises. Three backbenchers' riding asks arrive; the player accepts one (a Nova Scotia wharf line).
- **Envelope fight.** The Minister of Transport wants VIA money; the economic development envelope has $40M of reserve; the player trades an IOU for Mazankowski's support on the excise package.
- **The builder (B−6 to B−3, 6 hours a week).** It opens on the officials' draft at $10.0bn. The player picks five signature measures (the 18¢ energy tax, the Energy Tax Credit, the mortgage credit, the corporate surtax, the excise package) and the Crosbie oil schedule. The strip shows a Windsor family paying about $190 a year more and "your riding: Local −2".
- **B−2.** Leak risk 6%: the printers and the PMO are on the knownBy list. The roll fails safe.
- **Budget night, Tuesday 11 Dec (mini-turn 1).** The player wears mukluks (+1 Press, +1 North). The speech grades 71 (Success): frame 1.1. Code applies: CPI level +0.5%, the impulse falls about 0.55% of GDP in 1980Q1 (footnote), Business +2, Labour −4, Farm −3, Quebec −6, Alberta +4, nine PC MPs with exposure ≤ −4. The SoCred Deal wants the gas tax revenue shared with Quebec.
- **Wednesday–Thursday (mini-turn 2).** The whip works the soft list; one exposed MP opens a hold-out for a riding concession. On 13 Dec the confidence engine counts. If the player and the whip did nothing different, PC absences and SoCred abstention reproduce 139–133 (DESIGN §7.3). If the player softened the tax to 12¢ for Quebec in the SoCred deal, `measures.js` re-scores it, the vote can pass, and counterfactual B's economy (§2.11) becomes the game's future: a smaller deficit (by $4–9bn by 1984, depending on the contested NEP confidence term), about 0.9 point higher 1980 inflation, no NEP.
- **December 1980 (B + 4 quarters).** The report card: the energy tax raised about what was forecast; the deficit is $1.4bn above plan, of which $1.1bn is explained by world rates the October 1979 forecast did not foresee (no credibility cost) and $0.3bn by policy (cred −1).

### 11.2 The player is a Liberal backbencher from Cape Breton, 1982

The Economy card shows 19% local unemployment, a fish plant at maximum stress and 1,100 mortgages renewing near 19%. Through June 1982, the player: files casework for UI appeals (the queue is 40% larger); writes a caucus submission against the 6 and 5 cap on public-service wages (graded Muddle: the caucus is not listening); lobbies the regional minister for a wharf repair, whose programme has room again after the 1983 recovery budget; and moves an M-motion asking for regional extended UI benefits. When the plant announces a closure, the response window opens: the player arranges a meeting with the DRIE minister (a unit that only exists because the PM merged DREE and ITC in January 1982), wins a $3M loan guarantee, and the riding's pocketbook term records "the government visibly acted" (−1 instead of −3).

### 11.3 The player is PM in 1981 and reorganizes

The PM moves FIRA and the trade commissioners from Industry, Trade and Commerce to External Affairs, and DREE's incentives into a new regional department under a minister who sits on the social development committee (MACHINERY.md). The PEMS money follows at the next quarter boundary: the **$150M** of RDIA grants (machinery-1979.json) leave the economic development envelope and land in the social affairs envelope, with the matching slice of the limit; the economic development committee loses its largest discretionary programme, and its chair (a rival) loses leverage. FIRA's lever is now held by the External Affairs minister, who is more sensitive to US relations. The new minister immediately speeds screening and changes the recommendations (half the effect, `ministerShare` 0.5); the full move from Tight to Normal needs a **cabinet decision record**, which the PM's agenda carries a quarter later; C_b then recovers 2 points, and the World track's US-relations meter improves by 2. The cost (MACHINERY.md §5.1): both units lose about 25–30 cohesion and recover slowly (a split, r ≈ 0.02 a week, capped at 85 until the department's bill passes), so for about a year RDIA's lapse rises from about 2.5% to about 5% (about $4M of grants unspent, a smaller impulse in Atlantic ridings), its investment pull falls by about a fifth, and two riding projects slip a quarter.

### 11.4 The player is a PC backbencher in the M1a climax (Crosbie, December 1979)

This is the standard M1a path (§12.1). The player is a first-term PC MP for a rural Ontario riding.
- **November (B−4).** A Riding ask card offers three measures from the riding's tags (a farm-fuel rebate, a regional ITC zone, a rural post-office line). The player writes a 220-word letter for the farm-fuel rebate, graded Success; with Loyalty high and some room in the envelope, P(accepted) is 0.46. The player also co-writes the caucus budget committee submission warning about a gas tax.
- **Budget night (mini-turn 1).** The NPC Crosbie delivers the real package; the broadcast `narrate` carries his speech excerpt and the mukluks. The rebate did not make it. The player's riding exposure card reads −5: rural, long commutes, the 18¢ tax. The whip's soft list includes the player.
- **Wednesday–Thursday (mini-turn 2).** The player can (a) hold firm and vote; (b) open a **Hold-out** with the whip (a farm-fuel rebate promised in the spring, at a Whip regard cost); or (c) work the SoCred deal from the caucus side, pressing for 12¢ for Quebec. In the third case `measures.js` re-scores the softened tax, every PC MP's exposure improves, and the confidence engine recounts. What the player does here is the M1a climax's whole economic stake: if the budget passes, the game's economy follows counterfactual B; if it falls, the NEP track.

---

## 12. Edits for DESIGN.md, open questions, verification list

### 12.1 Edits for DESIGN.md, and the milestone plan

The exact edits DESIGN.md needs are in **`design/INTEGRATION-NOTES.md`**, for the maintainer to apply. In summary, this document asks for: the economy model behind DESIGN §7.1's governing meters; the President of the Treasury Board, PEMS (as a Clark decision) and the `fiscal` and `levers` diffs in §7.2; the budget debate, supply periods and special warrants in §7.3 and §8.7; the economic vote (as a level target) and the pocketbook term (as a riding deviation) in §9.3; `economy.world` = 0 in §12.3; the `budget_speech` rubric row in §13.3; the restated cost in §13.8; the screens in §15; and the milestone plan below in §16.

**Milestones** (revised: the budget is needed in M1a, because the 13 December 1979 Crosbie budget vote is the M1a climax):
- **M0:** `econ.js` (v1 equations of §2.4, with attribution), `fiscal.js`, `measures.js` and `bank.js`; the Crosbie package and the historical budgets as costed measure data; `fiscal-1979.json`, `world-1979-1984.json`, `world-forecast-vintages.json`, `levers-1979.json`; the calibration gates of §10. The NEP capital-flight term.
- **M1a:** **Crosbie budget night as an NPC budget** (§4.7 NPC path): the riding exposure card; the Riding ask; the caucus budget committee submission feeding caucus pressure; the soft-MP whip flow and the Hold-out; the SoCred deal's gas-tax term re-scored by `measures.js`; the two budget-week mini-turns; the broadcast. The Economy card and the dashboard (read-only). **The mortgage gate (§10) must pass before M1a ships.**
- **M1b:** the 1980 campaign reads the economy (the economic vote and pocketbook terms); the Bouey reappointment card under the caretaker convention.
- **M2:** the player Finance builder (Minister's view, officials' draft, expert mode), the full budget cycle for promoted players, spending asks, the regulatory desk, the critic's alternative budget and costing attacks, the Budget report card; **Scenario mode "Crosbie's budget, Oct–Dec 1979"** if the owner agrees (§12.2 Q6).
- **M3:** provincial fiscal blocks and the reduced builder for provincial treasurers; equalization and EPF fights at First Ministers' Conferences.
- **M7:** the player PM's fiscal framework and Bank appointments; the NEP, 6 and 5 and the recession as player-shaped history.

### 12.2 Open questions for the owner

1. **Model depth.** The core is about 25 equations, calibrated to annual targets. Should the M0 port also add an explicit investment and housing block (closer to the period's real models, harder to explain)? Recommendation: not before M2.
2. **How much power?** §2.11 says a government can move unemployment by about one point and inflation by one to three. Is that the right amount of agency for a game? Higher values make play more exciting and history less sticky.
3. **Hands-off is the NPC historical track.** Agreed? The alternative is "no new policy after June 1979", which would not reproduce history (the NEP and 6 and 5 matter).
4. **Detail in the builder.** The PIT schedule has 13 brackets. Expose all of them, or offer "simple mode" (a few sliders that code maps to the brackets) with an "expert mode" toggle? Recommendation: both.
5. **Generated years after 1984.** Keep the world inputs stochastic around trends, or replay real world history (the 1986 oil collapse, the 1987 crash, the 1990–91 recession) as hard anchors? Recommendation: replay through 1993, stochastic after.
6. **Scenario mode (needs the owner's sign-off, because it touches a settled decision).** DESIGN §3.1 (owner answer 14) says there is no start as a minister or leader, and a career reaches Finance only years in, so the builder serves almost nobody before M7. Proposal: a separate **Scenario mode**, outside the career, with no Legends credit and labelled as such: "Crosbie's budget, Oct–Dec 1979" (the builder) and "Clark's cabinet, 4 June 1979" (the Machinery screen), both shipped at M2 for owner feedback. Recommendation: yes, as a labelled sandbox that does not change the career's start modes.
7. **Minister's view as the default.** Should the builder's Minister's view (officials' draft plus up to 5 signature measures) be the default for everyone, with expert mode opt-in? Recommendation: yes.
8. **The contested NEP cost.** The NEP's confidence effect is disputed by economists. Show counterfactual B as a range (both ends of the contested term) rather than pick one? Recommendation: yes; the default run uses the midpoint.
9. **The Clark government's PEMS decision.** PEMS becomes a decision card (default: adopted in autumn 1979) rather than a given. Agreed?

### 12.3 Verification list (feeds DESIGN §16 M0)

1. The 1979 federal PIT schedule (thresholds), exemptions, the child tax credit amount, the federal tax reduction, RRSP limits.
2. CIT details now filled as [fairly sure]: the M&P deduction (6 points, 5 for small business), the inventory allowance (3%, 1977–86), ITC rates (7/10/about 20), class 29 CCA, the resource allowance (25% since 1976).
3. MST rate and exemptions in 1979 (9%?), excise rates on alcohol and tobacco.
4. UI parameters in 1979 now filled as [fairly sure] (60% benefit rate, VER 10–14 weeks, 20 for new entrants and repeaters, maximum insurable earnings about $265 a week); premium rates; the UI Account's premiums and benefits on the restated basis; OAS and Family Allowance amounts.
5. Quarterly world inputs (US fed funds, **US 3-month T-bill**, US GDP, US CPI, oil, USD index, US housing starts, **the non-energy commodity index**), and the consensus world outlook at each budget date (forecast vintages).
6. The domestic oil price path 1979–84 and eastern import volumes; the PGRT schedule (8% from 1981; 16% from 1982, about 12% effective); the IORT; the NORP.
7. Public Accounts 1979–80 revenue and spending by line and by vote (replaces the [lo] decompositions and the [est] splits of the "operations" and "crowns" lines); budgetary and non-budgetary amounts per unit; the bridge between the 1979 and restated bases.
8. Provincial unemployment 1979–84 (LFS) and provincial fiscal positions; the seasonally adjusted unemployment peak of late 1982 (12.8–13?) and economy-1979.json's `peaks.unemployment` note.
9. Procedure: the budget debate's length in 1979, the supply calendar and allotted days, special warrants in 1979–80, the Main Estimates tabling date, whether a PMB reducing a tax was in order, Supplementary Estimates timing.
10. Budget lock-up practice in 1979; the 1983 budget leak details; Gordon 1963; Crosbie's mukluks; when "The Fiscal Monitor" was first published.
11. The Bank of Canada Act s. 6 appointment procedure as it stood in 1980; the date and government of Bouey's 1980 reappointment; the Bank rate change dates in 1979; the M1 targeting dates and the "M1 abandoned us" quotation.
12. Equalization: the 1977 resource inclusion; the personal-income override's legislation date and retroactivity; the revenue guarantee's amount and end; EPF's escalator definition and the 1983-85 PSE caps.
13. The NEB export surplus test (25-year, later 15-year); the Schedule B 8% cap; FIRA's GIC determination procedure.
14. Massey-Ferguson (1980) and Chrysler Canada guarantees, federal and provincial shares; MURB, CMRP, CHOSP and SRTC dates and costs.
15. Lobby organizations active in 1979 and their leaders (for real-people rules, DESIGN §12.4).
