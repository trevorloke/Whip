# AllPol: the machinery of government

A companion to DESIGN.md. It extends §4 (stats), §5.5 (government activities), §6 (the ladder), §7.1–7.2 (governing meters and cabinet decisions), §8 (Parliament), §11 (NPCs), §12 (divergence), §13 (the AI game master), §15 (UI) and §16 (build plan). **It does not edit DESIGN.md.** Where this document and DESIGN.md disagree, DESIGN.md wins until the owner merges the two.

**What the owner asked for:** "allow the PM to rename and change ministries; they would decide the agencies, etc... that the minister/ministry is in charge of." This document covers that request and the link that lets a portfolio's agencies drive the economy. The budget itself, the tax and spending detail and the economic model are in the budget and economy companion, **`design/BUDGET-ECONOMY.md`** (§2 the model, §3.3 spending and envelopes, §5 the levers' economic effects; its engine module is `engine/econ.js`). This document defines the interface between the two: **who owns which lever, and how well it is delivered.** The exact edits DESIGN.md needs are in `design/INTEGRATION-NOTES.md`.

**Revision 2** applies two review passes: a realism reading (a former PCO official's eye on routes, timing, people and money) and a playability and feasibility reading (phone screens, chores, AI cost, milestone fit).

**Sources:**
- `data/machinery-1979.json`: 24 portfolios and 140 units, the legal instruments, the cabinet structure, PEMS, and the 1966–93 reorganizations.
- `research-machinery.md`, with the statute text of P-34, M-8 and S-3.
- `data/economy-1979.json` and `research-economy.md` §7 (regulators) and §9 (the model).

**Confidence tags** are the ones DESIGN.md uses: [firm], [fairly sure], [?], and [est] for a design value that is not history. **Every number in a formula is [est] unless tagged otherwise.**

---

## Contents

1. Principles
2. The data model
3. Derived quantities: weight, hours, competence and exposure
4. What a PM can do (the instruments)
5. Costs and consequences
6. Regulators and levers: the interface to the economy
7. Ministers: how a portfolio shapes power and play
8. How NPC PMs reorganize
9. Screens
10. How the AI game master uses it
11. Sample play
12. Data files, engine modules and the build plan
13. Verification list and open questions

---

## 1. Principles

1. **A department is a container of movable units.** The atom is the *unit*: a programme, agency, crown, regulator, tribunal or council. Ministries are made from units. A PM never edits a ministry's numbers directly. The PM moves units, and every ministry property (budget, staff, levers, risk, patronage, workload, footprint) is derived from the units it holds.
2. **Each instrument has its own legal route, and each route has a price.** The game uses the real Canadian toolbox:
   - an order in council under the *Public Service Rearrangement and Transfer of Duties Act* (PSRTDA) needs no vote [firm] and normally takes about 3 weeks (drafting, PCO and Justice review, Treasury Board vote restructuring), or takes effect at swearing-in if a transition team prepared it;
   - a policy ministry of state needs a House resolution [firm];
   - a legal new department or statutory crown needs a bill [firm].

   The player can feel why Campbell did everything by order in council in June 1993 and why Trudeau's 1982 reorganization took two years to put into law.
3. **Reorganizing is never free.** Every move costs delivery capacity for months (research-machinery §4: 6–18 months of lost competence in 1982 and 1993 [fairly sure, qualitative]). A PM who reshuffles the machinery every year governs badly, and the game shows it.
4. **Ownership is power.** Whoever holds a unit holds its levers, its patronage, its crises and its hours. Ministers fight for units. The PM uses units to reward, punish, balance regions and steer policy.
5. **The economy reads the machinery.** A regulator's setting is an input to the economic model. A programme's money reaches the economy at a rate set by the competence of whoever delivers it. A disrupted department lapses funds, delays regulatory changes and leaks.
6. **Code owns every number, and the AI owns the words** (DESIGN §13.1). The PM's chosen names are free text, linted by code and flagged by the judge. Legal routes, disruption, regard changes and economic effects are code. Mandate letters, announcements, columns and ministers' complaints are AI.

---

## 2. The data model

### 2.1 Overview

```
Government
 ├─ Posts (ministerial offices; a title + a holder; one person may hold several posts)
 │    └─ Designations: the Units this post answers for
 ├─ Departments (legal and administrative containers; deputy head; staff)
 │    └─ Units (the movable atoms)
 ├─ Standalone Units (crowns, arm's-length regulators and tribunals designated to a post)
 ├─ Cabinet: Inner Cabinet / P&P, Committees (each manages envelopes), the Committee secretariats
 ├─ Envelopes (PEMS): limit, reserve, and the units whose spending counts against each
 ├─ MachineryOrders (pending and in-force instruments)
 └─ Government meters: Public Service morale, Reorg load, Cabinet balance, Cabinet size
```

**Three things must be kept apart.** In 1979, Allan Lawrence was **one person** holding **four posts**: Solicitor General, Consumer and Corporate Affairs, the Metric Commission and the Standards Council [firm]. Those posts answered for **two departments**, Solicitor General and Consumer and Corporate Affairs, plus several **standalone units**: the RCMP, CSC, the Parole Board, the Metric Commission and the Standards Council. The model stores the post, the department and the unit as separate objects:
- a **Post** is a political office;
- a **Department** is a legal and administrative body with a deputy head;
- a **Unit** is a block of work, money and people.

### 2.2 Unit

This extends the `units[]` objects already in `machinery-1979.json`. Fields in **bold** are new and must be added to the data file; the rest exist now.

```json
{
  "id": "cmhc",
  "name": "Canada Mortgage and Housing Corporation",
  "nameFr": "Société canadienne d'hypothèques et de logement",
  "kind": "crown_commercial",            // dept_program | agency | crown_commercial | crown_noncommercial | regulator | tribunal | council | secretariat
  "armsLength": true,
  "legal": {
    "basis": "CMHC Act (1946)",
    "ministerRef": "designated",         // designated | named_in_statute | departmental
    "conventionBound": null,             // e.g. "finance" for the Bank of Canada: legally movable, politically explosive (§4.4)
    "createdBy": "statute",              // statute | oic | administrative
    "sellBy": "bill",                    // bill | oic | n/a
    "abolishBy": "bill"
  },
  "budget": { "votedM": 600, "statutoryM": 0, "nonBudgetaryM": 400, "basis": "restated", "conf": "est" },
                                          // nonBudgetary = loans, investments, advances: financial requirements, not the deficit
                                          // (BUDGET-ECONOMY §3.1). machinery-1979.json today stores CMHC as one 1,000 figure
  "envelopeOverride": "social_affairs",   // the 1979 pemsEnvelope where it differs from the host committee's; cleared on any move
  "staff": 3500,
  "hq": { "city": "Ottawa", "prov": "ON" },
  "footprint": { "ON": 0.34, "QC": 0.24, "BC": 0.11, "AB": 0.09, "MB": 0.05, "SK": 0.05, "NS": 0.05, "NB": 0.04, "NL": 0.02, "PE": 0.01 },
  "francophoneShare": 0.27,
  "workload": 3.0,                        // minister-hours a week at normal tempo (§3.2)
  "visibility": 3,                        // 1–5: how often it makes the news
  "clienteles": { "business": 1, "labour": 1, "municipalities": 2, "ethnic": 0 },
  "levers": ["mortgage_insurance", "housing_starts", "social_housing"],
  "risk": {
    "crisisPerQ": 0.04, "scandalPerQ": 0.03,
    "templates": ["crisis_housing_starts_slump", "scandal_contractor_kickback"]
  },
  "patronage": [
    { "post": "Board of Directors", "count": 10, "termYrs": 3, "prestige": 2 },
    { "post": "Chairman", "count": 1, "termYrs": 5, "prestige": 3 }
  ],
  "state": {
    "competence": 62,                     // delivery quality 0–100 (§3.3)
    "cohesion": 100,                      // falls on a move, recovers (§5.1)
    "settings": { "mortgage_insurance_ratio": 0.90 }, // lever settings (§6)
    "host": { "post": "dree", "department": null },
    "history": [ { "week": 0, "event": "orphaned by the end of MS Urban Affairs, 31 Mar 1979 [firm]" } ]
  },
  "conf": "firm"
}
```

**Unit kinds and their default rules** [est, from the statutes and history]:

| Kind | Examples (1979) | Moved by | Created by | Sold or abolished by | Arm's length | Notes |
|---|---|---|---|---|---|---|
| `dept_program` | RDIA grants, OAS/GIS, the Post Office, Coast Guard | PSRTDA OIC | Estimates vote (new spending) or OIC (new branch) | OIC, unless a statute requires it (OAS: a bill) | No | Statutory programmes (OAS, equalization, EPF) cannot be *cut* without a bill, but can be *moved* by OIC |
| `agency` | Statistics Canada, CIDA, FIRA staff, PSC | Designation order or OIC | OIC if no statute; otherwise a bill | Same | Partly | |
| `crown_commercial` | CN, Air Canada, Petro-Canada, EDC, CMHC, Canadair, de Havilland | Designation order | Bill, or a share purchase under existing authority (Canadair and de Havilland, 1974–76 [fairly sure]) | Bill for a statutory crown; OIC for a share-held company [?] | Yes | No appropriation; borrows and earns. Board appointments are the patronage |
| `crown_noncommercial` | CBC, Canada Council, NCC, NFB, NRC | Designation order | Bill | Bill | Yes | CBC and Canada Council are culture-sensitive (§5.4) |
| `regulator` | NEB, CRTC, CTC, AECB, FIRA (review), Dairy Commission | Designation order | Bill | Bill | Yes | Settings change only through §6.2 channels |
| `tribunal` | Tariff Board, Anti-dumping Tribunal, Immigration Appeal Board, Parole Board | Designation order | Bill | Bill | Yes | Decisions can't be directed; members are patronage |
| `council` | Economic Council, Science Council, MRC, NSERC, SSHRC | Designation order | Bill or OIC | Bill or OIC | Yes | Advice credibility feeds forecasts (economy doc) |
| `secretariat` | PCO, FPRO, TBS, MSED's staff | OIC | OIC (MoS secretariat: by proclamation) | OIC | No | Coordinating power (§3.1, term C) |

### 2.3 Department

```json
{
  "id": "dept_dree",
  "legalName": "Department of Regional Economic Expansion",
  "legalNameFr": "Ministère de l'Expansion économique régionale",
  "appliedName": null,                   // public name if different (§4.1)
  "statute": "Government Organization Act, 1969",
  "created": "1969-04-01",
  "deputyHead": "npc_dm_dree",          // an NPC (§2.7)
  "units": ["rdia", "gda", "pfra"],
  "minister": "post_dree",
  "status": "active"                     // active | amalgamated_into:<id> | pending_abolition
}
```

A department **has no numbers of its own**. Budget, staff, levers, workload and risk are sums or maxima over its units. Department competence (DESIGN §5.5, §7.2) is the staff-weighted mean of its units' `competence × cohesion / 100` (§3.3).

### 2.4 Post

```json
{
  "id": "post_dree",
  "title": "Minister of Regional Economic Expansion",
  "titleFr": "Ministre de l'Expansion économique régionale",
  "kind": "departmental",               // departmental | mos_assist | mos_policy | responsible_for | without_portfolio | pm | leader_senate | house_leader
  "holder": "npc_elmer_mackay",
  "departments": ["dept_dree"],
  "designated": ["cmhc", "devco"],       // standalone units this post answers for
  "assists": null,                       // for mos_assist: the post it assists
  "salaryLine": "salaries_act_dree",     // §4.6
  "innerCabinet": true,
  "committees": ["economic_development"],
  "regionalMinister": ["NS"],            // DESIGN §7.1
  "mandate": "mandate_dree_1979",        // §4.8
  "files": ["regional_development", "housing", "atlantic_coal"]
}
```

`files[]` maps the post to DESIGN §4.7 file-mastery areas. A post's files are the union of its units' files, so a reorganization automatically changes which files a minister needs mastery in, and which opposition critic shadows the post (§7.6).

### 2.5 Cabinet, committees and envelopes

```json
{
  "innerCabinet": { "name": "Inner Cabinet", "members": ["post_pm", "post_finance", "..."], "max": 14 },
  "committees": [
    { "id": "economic_development", "name": "Cabinet Committee on Economic Development",
      "chair": "post_mos_econdev", "members": ["..."], "secretariat": "msed",
      "envelopes": ["economic_development"], "meetsHoursPerWeek": 2, "createdBy": "pm" }
  ],
  "envelopes": [
    { "id": "economic_development", "limitM": 4800, "reserveM": 150,
      "manager": "economic_development", "units": "<derived: every unit whose host post sits on this committee's envelope>" }
  ]
}
```

**PEMS starts with a decision, not on day one.** The 1979-80 Main Estimates predate PEMS; Clark's government introduced envelopes with the multi-year fiscal plan of the December 1979 budget, first applied to 1980-81 [fairly sure]. In June 1979 the game runs the old Estimates and Treasury Board system with no envelopes; adopting PEMS is a decision card for the Clark government (default: adopted in autumn 1979; BUDGET-ECONOMY §3.3). Until then, moving a unit moves its money between departments only.

**Committee ids and envelope ids are different things** and are never used interchangeably: committees are `priorities_and_planning`, `economic_development`, `social_development`, `foreign_and_defence`, `government_operations`; envelopes are `economic_development`, `energy`, `social_affairs`, `justice_and_legal`, `external_affairs_and_aid`, `defence`, `services_to_government`, `parliament`, `fiscal_transfers`, `public_debt`.

**Rules** (PEMS, research-machinery §2 [fairly sure]):
- **One rule for envelopes:** a unit's spending counts against the envelope managed by its host post's committee (for a committee managing two envelopes, the one matching the unit's kind of spending), **unless** the unit has `envelopeOverride` (seeded from the 1979 `pemsEnvelope`, for example CMHC's social affairs while it sits under DREE). The override is cleared when the unit moves.
- New spending comes out of the envelope's reserve, or from cuts inside the envelope. Crossing envelopes needs P&P.
- Statutory spending counts against an envelope but cannot be cut without a bill.
- The envelope *limits* themselves are set in the fiscal plan by P&P and the Minister of Finance (owned by the budget companion).

**Moving a unit moves its money from one envelope to another** (§5.6). This was the real source of the ministries of state's power, and of the line ministers' resentment.

### 2.6 MachineryOrder

Every change is one order. Code validates it, prices it (§5) and runs it through its legal route.

```json
{
  "id": "mo_1980_014",
  "proposedBy": "pm",
  "week": 41,
  "ops": [
    { "op": "move_unit", "unit": "cmhc", "from": "post_dree", "to": "post_mos_housing" },
    { "op": "create_post", "post": { "id": "post_mos_housing", "kind": "mos_assist", "title": "Minister of State (Housing)", "assists": "post_dree" } }
  ],
  "route": "oic",                        // oic | resolution | bill | prerogative (derived: the strictest route any op needs)
  "instrumentText": "P.C. 1980-0412",    // Gazette reference; code formats
  "status": "in_force",                  // draft | announced | in_house | passed | in_force | defeated | withdrawn
  "effectiveWeek": 42,
  "price": { "disruption": {"cmhc": 14}, "regard": {"npc_elmer_mackay": -6}, "oneTimeCostM": 1.8, "pressRisk": 0.25 },
  "announcement": "judged text id, if the player wrote one"
}
```

### 2.7 Deputy ministers

Every department has a deputy head, an NPC drawn from a "mandarin" pool. `data/mandarins-1979.json` is seeded with these first verification targets [fairly sure; check against the PCO lists]:
- **Clerk of the Privy Council:** Marcel Massé under Clark (from June 1979); Michael Pitfield before, and again from March 1980.
- **Finance:** Grant Reuber (1979–80), then Ian Stewart (1980–82), then Mickey Cohen (1982–85). Tommy Shoyama is tagged "pre-June 1979" (he had left Finance).
- **Others:** Gordon Osbaldeston and the rest of the 1979 deputy heads from the PCO lists; generated stand-ins where unknown, under DESIGN §11's stand-in rules.

| Field | Range | Effect |
|---|---|---|
| `quality` | 30–95 | Competence target term (§3.3); cohesion recovery speed (§5.1) |
| `style` | `guardian`, `manager`, `policy_entrepreneur` | Guardians resist cuts and moves (regard −); entrepreneurs propose programmes (more decision records in the minister's in-tray) |
| `loyalty` | regard to the PM and to the minister (§4.5 gauges) | Leaks and foot-dragging when low |

**The PM, not the minister, appoints deputy ministers on the Clerk's advice** [firm, convention]. A PM can move a strong deputy to a troubled department as a cheaper fix than reorganizing it. This is the "deputy-minister shuffle", a separate PM action (§4.7).

### 2.8 Government-level meters (new)

| Meter | Range | Start (June 1979) | Moved by |
|---|---|---|---|
| **Public Service morale** | 0–100 | 50 [est]: Clark promised to cut 60,000 public service jobs by attrition [fairly sure], and the 1978 Trudeau restraint cuts were recent | Reorgs (§5.2), cuts, relocations, wage controls (6 and 5: −10), hiring freezes, PS-bashing rhetoric (judged speech flag) |
| **Reorg load** | 0–∞, shown as 0–100 | 15 (DFO and CSC created in April 1979; MS Urban Affairs wound up) [firm for the events] | Sum of open disruption (§5.1) |
| **Cabinet balance** | 0–100 | Computed (§5.4) | Appointments and portfolio weights by region, language and gender |
| **Cabinet size** | count | 30 [firm] | Posts with a cabinet-rank holder |

---

## 3. Derived quantities: weight, hours, competence and exposure

### 3.1 Portfolio weight W (0–100)

W measures how much a post matters. It drives cabinet clout, Profile, gates and the turf instinct.

```
W = 100 × (0.30·B + 0.20·L + 0.15·S + 0.10·P + 0.10·V + 0.15·C)

B = log10(1 + discretionaryM) / log10(1 + maxDiscretionaryM)
    discretionaryM = votedM + 0.25·statutoryM + 0.10·nonBudgetaryM
    (OAS and equalization swell budgets, but a minister can't steer them; the 0.25 keeps
     Health and Welfare heavy without making it outweigh Finance)
L = Σ leverWeight(levers held) / Σ leverWeight(all levers)      (lever weights in §6.3)
S = log10(1 + staff) / log10(1 + maxStaff)
P = Σ (count × prestige) of patronage posts / max over posts
V = mean visibility of held units / 5
C = 1.0 if the post chairs a committee that manages an envelope; 0.6 if it is Finance,
    Treasury Board or the PM (the central agencies); 0.3 per committee chaired otherwise (cap 1)
```

**Calibration check (1979, rounded; the build reproduces this order exactly or fixes the weights):**

| Post (1979 holder) | W [est] | Why |
|---|---|---|
| Finance (Crosbie) | 90 | Central agency (C), the Bank, tax levers, debt and transfers |
| Energy, Mines and Resources (Hnatyshyn) | 72 | Petro-Canada, the NEB, oil compensation, domestic oil price: the heaviest levers of 1979 |
| Treasury Board (Stevens) | 66 | Central agency; spending control; public-service wages |
| Industry, Trade and Commerce + MoS Economic Development (de Cotret) | 70 | FIRA, EDC, Canadair, de Havilland and StatCan, plus chairing the economic development envelope |
| Transport + Wheat Board (Mazankowski) | 68 | CN, Air Canada, the CTC and the Crow, plus the CWB |
| Health and Welfare (Crombie) | 58 | The largest budget, mostly statutory |
| External Affairs (F. MacDonald) | 55 | Visibility and CIDA, few domestic levers |
| Secretary of State + Communications (D. MacDonald) | 55 | CBC, CRTC, Canada Council, official languages: patronage and visibility |
| Public Works (Nielsen) | 45 | Small levers, the largest patronage engine (wharves, buildings) |
| Labour (Alexander) | 25 | Few units, but strike crises spike its visibility |
| MoS Federal-Provincial Relations (Jarvis) | 20 | No department; weight comes from the files |

Senior-portfolio gates (DESIGN §6.1 tier 5) are defined as **W ≥ 60** or the five named posts, so a PM who builds a super-ministry can create a new tier-5 post.

### 3.2 Hours demand H

```
H = 6 + Σ unit.workload × tempo
tempo = 1.0 normally; 1.5 for a unit with an open crisis; 1.25 while a unit's cohesion is < 70
       (a reorganized unit needs its minister)
```

The minister's portfolio slider (DESIGN §5.5, 10–30 hours) is measured against H. DESIGN's range stays as the slider's range. A post with H above 30 is **overloaded by design**: the PM has given one person too much. That is how the game makes Lawrence's four posts, or Baker's three, a real cost.

**Workload values** [est] run from 0.3 (a small council) to 6 (CN in a strike year). The 1979 portfolios come out between H ≈ 9 (Labour) and H ≈ 34 (Transport + Wheat Board, or Secretary of State + Communications). Those two overloads are worth testing in play.

### 3.3 Competence

DESIGN §5.5 says department competence "drifts toward hours × staff quality". This makes that concrete at unit level:

```
att        = min(1, hoursGiven / H)                  (floor 0.6 for arm's-length units)
targetUnit = 5
           + 45 · att^0.7                            (the minister's attention)
           + 30 · (DM.quality / 100)                 (the deputy)
           + 5  · (PSmorale − 50) / 50               (the public service mood)
           − span                                    (§3.4)
competence(t+1) = competence + 0.10 · (targetUnit − competence)        (weekly)
effective = competence × cohesion / 100              (what delivery, mishaps and the economy read)
```

**Calibration (revision 2).** The first version (a constant of 25 and 25 × DM) put a well-attended unit with a good deputy at about 84, which drove most mishap chances down to about 5% and contradicted the 1979 cards (around 61). Rescaled, an average minister (attention 0.8, DM 65) lands near 63; full attention and a DM of 85 reach about 76; a neglected unit (attention 0.4) with a weak DM (50) sits near 44. **Test:** the 1979 department competences have a mean of 55–65 and a spread (s.d.) of at least 15.

- An arm's-length unit (`armsLength: true`) uses `hoursGiven / H` with a floor of 0.6: crowns and regulators run themselves. Neglect hurts them less, and attention helps them less.
- **Department competence** (DESIGN's single number) = the staff-weighted mean of `effective` over the department's units. DESIGN's mishap rule is unchanged: 30% − 0.3 × competence per quarter.

### 3.4 Span of control

```
span = 3 · max(0, units − 10) + 6 · max(0, departments − 1) + 4 · max(0, posts held − 2)
```

Every unit of a minister with too much loses up to about 15–25 points of target competence. This is the realistic case against super-ministries and against doubling up. It is also why the 1982 reorganization gave MSERD coordinators (federal economic development coordinators in each province [fairly sure]) rather than one giant line department.

### 3.5 Exposure: crises and scandals

Each unit rolls each quarter:

```
P(crisis)  = risk.crisisPerQ  × (1.6 − effective/100) × eventMods
P(scandal) = risk.scandalPerQ × (1.4 − effective/100) × (1 + 0.1·NPC Evidence in unit) × patronageHeat
patronageHeat = 1 + 0.2 × (appointments made from this unit in the last 4 quarters ÷ count of posts)
```

A hit draws from `risk.templates` into the week's event candidates (DESIGN §10, §13.1: code builds the 3–6 candidates, the GM picks). A minister's exposure is the sum over their units, shown on the Portfolio card as "expected crises per year".

**Real anchors for the templates** (all to be written as event templates; dates are history, consequences are code):

| Unit | Template | Real precedent |
|---|---|---|
| RCMP Security Service | `scandal_security_service_illegality` | Barn-burning, break-ins and mail-opening; the McDonald Commission sat 1977–81 [firm]; CSIS split off in 1984 [firm] |
| AECL | `scandal_candu_agent_fees` | Agents' fees on the CANDU sales to Argentina and Korea, 1976–77 [fairly sure] |
| National Harbours Board / Public Works | `scandal_dredging_contracts` | "Harbourgate", the dredging-contract affair, 1975–79 [fairly sure] |
| Transport (airports) | `scandal_airport_concession` | The Sky Shops affair, 1976 [fairly sure] |
| Post Office | `crisis_postal_strike` | CUPW strikes, including 1978, ended by back-to-work legislation [fairly sure] |
| Canadair | `crisis_crown_writedown` | The Challenger programme's write-down of about $1.4bn, 1982–83 [fairly sure on order of magnitude] |
| Fisheries | `scandal_tainted_food_approval` | The StarKist tuna affair; Fraser resigned in Sept 1985 [fairly sure] |
| CSC | `crisis_penitentiary_riot` | The June 1975 B.C. Penitentiary hostage-taking; the 1971 Kingston riot [fairly sure] |
| Coast Guard | `crisis_spill_or_rescue` | The *Kurdistan* tanker break-up off Nova Scotia, March 1979 [fairly sure] |
| CEIC (immigration) | `crisis_refugee_intake` | The boat people, 1979–80 [firm, DESIGN §12.1] |

---

## 4. What a PM can do (the instruments)

### 4.1 The instrument table

All of these are available to a PM (player or NPC) from the **Machinery screen** (§9.1). Routes are in research-machinery §3. "Disruption" is the cohesion loss to each affected unit before the size factor (§5.1).

| # | Action | Legal route | Lead time | Disruption (base) | Notes |
|---|---|---|---|---|---|
| 1 | **Move a unit** between posts or departments | PSRTDA OIC [firm] | 3 weeks [est]; at swearing-in if transition-staged | 18 (into a department); 6 (re-designating an arm's-length unit) | The commonest real move. Money follows to the new envelope at the next quarter boundary |
| 2 | **Merge (amalgamate) departments** under one minister and one deputy | PSRTDA OIC [firm] | 3 weeks; at swearing-in if transition-staged | 28 to every unit of both | Legal names survive until a bill; the applied name changes when the order takes effect |
| 3 | **Split a department**: carve units into a new administrative entity under a new post | OIC for the post and the transfer; **bill** to make it a legal department | OIC 3 weeks (or at swearing-in if staged); bill 12–40 weeks | 22 for units moved; 8 for units left behind | Until the bill passes, the new body is a "portion of the public service" under the new minister |
| 4 | **Create a department** (new legal entity) | Bill (Government Organization Act or a departmental act) [firm] | 12–40 sitting-weeks, Senate included | 30 for units brought in | Can run on OIC in the meantime, as in move 3 (Campbell 1993 → acts of 1994–96 [fairly sure]) |
| 5 | **Abolish a department** | Units moved out by OIC; legal repeal by bill | Effective by OIC in 3 weeks (at swearing-in if staged) | 25 for the dispersed units | DREE in 1982: abolished by OIC and announcement, legally by the 1983 act [fairly sure] |
| 6 | **Rename: applied title** | Prerogative / Federal Identity Program [fairly sure] | Immediate | 3 to every unit (stationery, signage, confusion) | The public name only. Free text, linted (§10.4) |
| 7 | **Rename: legal title** | Bill | As move 4 | 5 | Usually folded into a larger organization bill |
| 8 | **Retitle a minister** ("Minister responsible for X") | Prerogative / OIC | Immediate | 0 | Costs Press if it looks like a bauble (§5.3) |
| 9 | **Create a Minister of State to assist** | M-8 ss. 11–12 [firm]; OIC | Immediate | 0 | Uses the host department's staff. Takes a salary line (§4.6) |
| 10 | **Create a policy Ministry of State** (MSED or MSSD type) | M-8 s. 6: proclamation after a **House resolution**, at most 7 hours of debate [firm] | 1–3 sitting weeks; can be defeated | 10 to units of the departments it will coordinate (turf noise) | Gets a secretariat unit and can chair a committee with an envelope. Ending one needs no vote [firm] |
| 11 | **Designate a minister for an Act or crown** | OIC [firm] | Immediate | 6 | Same as move 1 for standalone units |
| 12 | **Create or abolish a cabinet committee**; set chairs and members; give it envelopes | PM prerogative (Treasury Board alone is statutory [firm]) | Immediate | 0 | Committee seats cost ministers 2 hours a week each (§7.2) |
| 13 | **Set the inner cabinet / P&P** | Prerogative | Immediate | 0 | Membership = power (§7.1) |
| 14 | **Appoint or move a deputy minister** | GIC on the Clerk's advice [firm] | Immediate | 5 to the department (new boss) | §4.7 |
| 15 | **Create a non-statutory agency or task force** | OIC / Treasury Board | 2–4 weeks | — (new unit, cohesion 70) | The "special recovery" offices of 1983; the Nielsen task force of 1984 [firm] |
| 16 | **Create a statutory agency, regulator or crown** | Bill | 12–40 weeks | New unit starts at cohesion 60, competence 40 | Petro-Canada 1975; CSIS 1984; Investment Canada 1985 [firm] |
| 17 | **Privatize or wind up a crown** | Bill for a statutory crown; share sale for a share-held one [?] | 12–60 weeks | Unit leaves the government; its patronage and levers disappear | De Havilland 1986, Canadair 1986, Air Canada 1988–89, Petro-Canada 1991 [firm] |
| 18 | **Relocate a unit's headquarters** (decentralization) | Administrative (Treasury Board) | 26–104 weeks, staged | 25 at the move date; morale −2 nationally, −10 in the unit | Veterans Affairs to Charlottetown (decided 1976, done 1984 [fairly sure]) |
| 19 | **Issue a mandate letter** | Prerogative; confidential in this era [?] | Immediate | 0 | §4.8 |
| 20 | **Royal commission or inquiry** | *Inquiries Act* OIC [firm] | Immediate; reports in 52–156 weeks | 0 | A legitimate way to park a file (DESIGN §7.2's Petro-Canada option C) |

**Lead times and transition planning.** In normal operation an OIC takes about 2–6 weeks (drafting, PCO and Justice review, Treasury Board's restructuring of the votes); the game uses 3 weeks [est]. Only orders staged by a transition team take effect at swearing-in, as Turner's (1984) and Campbell's (1993) did [fairly sure]. So an incoming PM (or a leader expecting to form a government) gets a **"transition planning"** action in the two weeks before swearing-in: orders drafted then take effect the day the ministry is sworn. Prerogative acts (retitling, committees, inner cabinet, mandate letters) remain immediate.

**Route resolution.** An order's route is the strictest any of its ops needs: `bill` > `resolution` > `oic` > `prerogative`. A PM can split one plan into an OIC part now and a bill later. That is the real 1982 and 1993 pattern, and the **"do it now, legalize later"** choice is shown on the order (§9.2).

### 4.2 What the PM cannot do (code blocks these)

- **Create spending authority by OIC.** Money moves with a unit by Treasury Board vote transfer within the year, but new money needs Supply. Supply belongs to the budget companion, and a supply vote is a confidence vote (DESIGN §7.2).
- **Change what a regulator decides** except through the §6.2 channels.
- **Sell a statutory crown, cut a statutory programme, or give a body new legal powers** without a bill.
- **Pay more ministers than the salary lines allow** without a bill (§4.6).
- **Move a unit that is mid-crisis** without paying double disruption: the press frames it as "shuffling off blame". It is allowed and sometimes wise (the RCMP Security Service, 1981–84).

### 4.3 Renaming

- **Applied titles** are free text, 3–80 characters, in English and French. Both must be supplied, or the game offers a translation that the player confirms. The Translation Bureau is a unit: if it is cut or disrupted, the offered French is worse.
- Code lints names for length, reserved words (Crown, Royal and Canada as a prefix are allowed; a name that duplicates another unit is not), and profanity.
- The **judge** sees every new name with its announcement and can flag `anachronism` ("Department of Digital Economy" in 1981): **Press −2** and a Commentariat jab. The name is still accepted. The game does not block the player's choice; the press mocks it.
- **Era vocabulary** helps: names in the 1979–93 style ("Expansion", "Regional Industrial Expansion", "Supply and Services", "State for Social Development") cost nothing.
- **Rename cost** [est]: $0.5M + $0.1M per 1,000 staff for signage and stationery, charged to the services-to-government envelope. A rename within 104 weeks of the last rename of the same post doubles the cost and the Press risk ("the third name in four years").
- **French for player-typed names** is served from the name bank's stem pairs (§10.4) with no AI call; only a free-text name with no stem match asks the player for the French.

**Naming a post after an issue makes its holder the issue's owner** (so a rename is a play, not cosmetics). When a post's title contains a name-bank stem mapped to an issue tag (housing, unemployment, energy, small business, multiculturalism, fitness and amateur sport, seniors, …), that minister becomes the **named owner** of the issue:
- the Pulse attributes the issue's movement to them, for credit and blame, with Profile and Pressure on that file at 1.5× for as long as the title stands;
- the issue's doorstep weight (BUDGET-ECONOMY §6.5) gets +10% salience for 4 quarters: the government is seen to care;
- if the issue gets worse, the named minister is the first target in QP and the Commentariat.

This is realistic signalling, and it makes "Minister of State (Housing)" in a year of 19% mortgages a gamble.

### 4.4 Convention-bound units

Some moves are legal but break convention. Each is flagged in the data and priced with a special consequence:

| Unit | Convention | Consequence of moving it away |
|---|---|---|
| Bank of Canada | Reports to Finance; the directive power belongs to Finance (Bank of Canada Act s. 14, 1967 [firm, research-economy §2]) | The Governor's regard −40; markets: C$ −2% and a risk premium of +50 to +150bp for 2 quarters [est]; the Commentariat runs "Coyne affair" comparisons (1961 [firm]) |
| RCMP | Solicitor General | Provinces with RCMP policing contracts: temperature +5 [est] |
| Auditor General, Commissioner of Official Languages, Chief Electoral Officer | Officers of Parliament: not movable at all | Blocked |
| Statistics Canada | Independence of data | Allowed. If moved to a political post (PMO or Finance), the Economic Council's and the press's trust in the numbers falls: forecast credibility −10 [est] |
| CBC | Arm's length from the government | Moving it is allowed. Any lever direction (§6.2) is a story with Press −5 |

### 4.5 Ministers of state and the policy ministries

- **Minister of State to assist** (move 9): a junior post with no department, attached to a host department and using its staff. **The holder gets the units the PM delegates** (`assists` + `designated[]`). It is a tier-3 rung (DESIGN §6.1) and the PM's cheapest reward. Clark's ministers of state [fairly sure; the names are already in machinery-1979.json under `ministersOfState`] must become **`mos_assist` posts with their designations** in the data, because the 1979 overlaps and hours relief depend on them:
  - Michael Wilson, International Trade (assisting ITC; this is what makes the ITC ↔ External trade overlap real in 1979);
  - Perrin Beatty, Treasury Board;
  - Robert Howie, Transport;
  - Senator Martial Asselin, CIDA and La Francophonie (assisting External);
  - Steve Paproski, Fitness and Amateur Sport and Multiculturalism (assisting Health and Welfare);
  - Ron Huntington, Small Businesses and Industry (assisting ITC);
  - Heward Grafftey, Social Programmes (to 9 October 1979).

  Each takes hours off the host minister's H for the units designated to it, and each counts against the salary lines (§4.6).
- **Policy ministry of state** (move 10): a coordinating body (Urban Affairs 1971–79; Science and Technology 1971–90; Economic Development 1978 → Economic and Regional Development 1982–84; Social Development 1980–84 [firm for dates as listed in the research]).
  - **Mechanics:** it gets a `secretariat` unit (staff 100–250, budget $8–25M [est]). If the PM makes it chair a committee, it manages that committee's envelope. Its minister has W driven by C and L via the envelope (§3.1). Line ministers in the envelope lose regard with it each quarter that it vetoes their proposals (§7.3).
  - **The vote:** in a minority House, the resolution is a full House division (DESIGN §7.3 engine). A defeat costs PM Leader Ledger competence −5 and government Press −3 [est]. It is not a confidence vote unless the PM declares it one.

### 4.6 Salary lines

The *Salaries Act* lists paid ministerial offices. Ministers of state are paid under the M-8 regime "as Parliament provides" [? on the exact mechanism].

- The government has `salaryLines.cabinet` and `salaryLines.mos`. In 1979 they are set to the June 1979 count (including the ministers of state of §4.5) plus 3 slack [est].
- A post with no line can exist, but its holder is unpaid. The holder's regard toward the PM falls 2 a month, and the Commentariat runs "the volunteer minister" once.
- A *Salaries Act* amendment is a small bill: 2–4 sitting weeks, rarely contested, and it adds lines.
- **Cabinet size has a Press price** (§5.3). Mulroney's 40 in 1984 was mocked [fairly sure]; Campbell's cut to 23 in 1993 was praised [fairly sure].

### 4.7 The deputy-minister shuffle

**Action:** swap or appoint deputies (once a quarter, plus on taking office).

**Effects:**
- The department gets 5 cohesion damage. Its competence target uses the new DM's quality, so it improves over about 10 weeks.
- The outgoing DM's regard falls −10. If the DM was a `guardian`, the chance of a leak within 8 weeks is 15% [est].
- A **politically chosen DM** (from outside the public service) brings quality noise of ±15 and PS morale −2. The Commentariat may write a "politicization" story: 30% [est].

### 4.8 Mandate letters

A mandate letter is the PM's written instructions to a minister.
- **In this era they were confidential** [?]. Public mandate letters date from 2015 [fairly sure].
- A leaked letter is a classic story: leak chance = the minister's leak propensity + 5%.

**Structure** (code-owned; the player fills it from menus, and writes the prose):

```json
{
  "id": "mandate_dree_1979",
  "post": "post_dree",
  "priorities": [
    { "file": "housing", "goal": "deliver_program", "program": "mortgage_interest_credit", "byWeek": 52, "weight": 3 },
    { "file": "regional_development", "goal": "cut_spending", "pct": 5, "byWeek": 44, "weight": 2 },
    { "file": "atlantic_coal", "goal": "hold_line", "lever": "devco_subsidy", "weight": 1 }
  ],
  "leverDirections": [ { "lever": "fira_stringency", "toward": 1 } ],     // §6.2; only for levers the post holds
  "constraints": ["no_new_crowns", "envelope_neutral"],
  "coordination": [ { "with": "post_itc", "on": "industrial_incentives" } ],
  "prose": "optional judged text, 150–600 words"
}
```

**The structured part is enough.** A player PM taking office faces about 30 letters; writing them all would be a 9,000-word chore. So:
- by default a letter is **structured only** (menus), and an unwritten letter gets a fixed clarity bonus of +0.05;
- the player writes judged prose only for the letters they choose, **at most 3 a quarter**;
- NPC PMs' letter prose is generated **lazily**: only if a player is the recipient or the letter leaks.

**Effects:**
- **Priorities become the minister's quarterly objectives** on the PM confidence bar (DESIGN §4.5). For a player minister they are the visible objectives; for an NPC they drive what the NPC sponsors (its decision records, DESIGN §7.2).
- **Compliance** for an NPC minister = alignment of the priority with the minister's own agenda (§11.3 ideology) × (0.5 + regard to the PM / 200). Below 0.4, the minister drags their feet: the priority proceeds at half speed, and a "minister at odds with PMO" rumour can surface.
- **The prose, if written, is judged** (new judge kind `mandate_letter`, §10.2). Its grade sets the **clarity bonus**, from 0 to +0.15 on compliance (+0.05 fixed for a structured-only letter), and the leak headline if it leaks. A vague letter gets a vague minister.
- **Constraints** are checked by code. `envelope_neutral` means the minister's decision records cannot draw on the reserve. Breaking a constraint costs PM regard toward the minister −10.

---

## 5. Costs and consequences

### 5.1 Transition disruption

On each order, each affected unit loses cohesion:

```
L = min(reorgLoad, 150)                            (capped inside both formulas)
d = base(op)                                       (table §4.1)
  × size = clamp(0.6 + 0.2·log10(staff/100), 0.6, 1.4)
  × (1 + L/100)                                    (a government already reorganizing does it worse)
  × (1.5 if the unit has an open crisis)
  × (0.8 if the receiving DM is quality ≥ 80)
cohesion = max(20, cohesion − d)
```

**Recovery** (weekly):

```
cohesion += (cap − cohesion) × r,   cap = 85 while a legalizing bill for the unit's new home is pending, else 100
r = r_op × (0.75 + 0.5·DM.quality/100) × (1 − 0.4·min(1, L/100)) × (0.8 + 0.4·PSmorale/100)
r_op = 0.05 (re-designation of an arm's-length unit, retitling)
     = 0.035 (moving a unit between departments)
     = 0.02 (merging or splitting departments, creating or abolishing one)
```

While the bill is pending, dual authorities and the old votes structure persist, so a merged department cannot fully settle until it is a legal department.

**Calibration (revision 2).** The first version used one rate (r ≈ 0.034) for everything, which gave about 60% recovery from a full merger in 26 weeks. But the 1982 DRIE merger and the 1993 HRDC merger took two years or more to settle [fairly sure, qualitative]; research-machinery's "6–18 months" fits re-designations and single moves, not full mergers. Now, with average deputies (quality 65), morale 50 and load 20:
- **merger:** d ≈ 28–34, r ≈ 0.020: two-thirds of the loss back in about 55 weeks; within 5 points after about 90 weeks, and not above 85 until the bill passes;
- **unit move:** r ≈ 0.035: two-thirds back in about 31 weeks;
- **re-designation:** r ≈ 0.05: two-thirds back in about 22 weeks.

**Test:** no single order raises reorg load by more than 80.

**What low cohesion does** (all reading `effective = competence × cohesion/100`):
- **Mishaps** use the DESIGN §7.2 formula on department competence. A department at cohesion 70 with competence 65 has effective 45.5, and its quarterly mishap chance rises from 10.5% to 16.4%.
- **Lapsed funds:** a share of the unit's **voted** budget is not spent this fiscal year: `lapse = 1.5% + 0.12% × max(0, 70 − effective)`, capped at 10% [est]. Statutory lines never lapse. That is about 2.5% for a normally run unit (effective about 62) and 7–8% for a shattered one; real lapses of voted appropriations were a few per cent, much of it money simply not needed (the first version's `3% + 0.15% × (100 − effective)` gave about 8.7% normally, three times too high). Lapses lower the deficit, but they weaken the fiscal impulse (BUDGET-ECONOMY §2.4 reads `deliveredSpending`) and anger the unit's clienteles: interest group −1 per $50M lapsed [est].
- **Regulatory lag:** a setting change ordered through a disrupted regulator takes effect `1 + round((100 − cohesion)/20)` quarters later (§6.2).
- **Leaks:** each unit with cohesion below 60 adds 2% to the weekly leak roll for documents touching it.
- **Programme rollouts** (new programmes from budget measures, owned by the budget companion) use the host unit's effective competence for their rollout quality.

### 5.2 Reorg load and public-service reaction

```
reorgLoad = Σ over units (100 − cohesion) × staff / 2,000     (displayed capped at 100; used capped at 150 in §5.1)
```

Above 60, **"machinery fatigue"** sets in:
- the Clerk (an NPC) warns the PM;
- every new order gets +50% disruption, through the formula above;
- PCO turnaround on cabinet memos slows: decisions take one extra week.

**Public Service morale changes** [est]:

| Cause | Morale |
|---|---|
| A department amalgamation or abolition | −3 each |
| A unit move of more than 2,000 staff | −1 |
| HQ relocation | −2 nationally; −10 in the unit |
| Announced job cuts (per 10,000 jobs) | −4 |
| Wage controls (6 and 5) | −10 |
| A quarter with no reorganization | +1 (cap 70) |
| A judged PM or minister speech flagged `ps_bashing` | −2 |

**Effects of morale:**
- At 35 or below: PSAC strike risk in the next bargaining round is +20% [est], and the leak roll gains 3%.
- At 25 or below: the "work-to-rule" event is a candidate, and every department loses 5 competence target.

**Union and mandarin voices** are NPCs: the PSAC president and the Clerk. They react through the Commentariat and the Conversations screen (DESIGN §11A), voiced by the GM.

### 5.3 Media and public reaction

Each order produces at most one press beat. Code computes the odds and tone; the GM writes it.

```
P(story) = 0.10 + 0.05·opsCount + 0.25·(route=bill) + 0.20·(cabinet size changed by ≥ 3)
         + 0.30·(a renamed post within 104 weeks) + 0.40·(a crown sold)
tone (−5..+5, Press delta for the government) =
         + 2 if the cabinet shrinks by ≥ 3   − 2 if it grows by ≥ 3
         − 1 per post above 32 (cap −5)      ("the bloated cabinet")
         − 2 if a unit is moved mid-crisis   ("shuffling off blame")
         + 1 if the announcement is judged ≥ 3 on message
         − 2 for an anachronism flag on any name
         + regional term: Quebec press +1 if a francophone gains a weight-60+ post; −2 if none holds one
```

**Gallup.** The machinery affects polls only through Press, the Cabinet balance (§5.4) and the economy. Voters don't care about org charts; they care about who governs their region and whether things work.

### 5.4 Regional, language and gender balance

Cabinet balance is computed each time the composition changes:

```
For each province p:  expected_p = max(1, round(cabinetSize × popShare_p))    (PEI ≥ 1)
                      weightShare_p = Σ W of posts held by ministers from p / Σ W
gap_p   = max(0, expected_p − ministers_p) + 3 × max(0, popShare_p − 1.5·weightShare_p)
francophone: expected = round(0.27 × cabinetSize); a gap counts as Quebec's and New Brunswick's
              (Official Languages Act era; 25–27% francophone population [fairly sure])
women: era floor (DESIGN §6.3): 1 in 1979, rising to 4 by 1984 and 7 by 1990 [est]
Balance = 100 − 6·Σ gap_p − 8·francoGap − 5·womenGap  (floor 0)
```

**Effects:**
- Each point of `gap_p` costs the governing party −0.3 points in that province's poll and +2 to that premier's federal-provincial temperature (DESIGN §9A) [est].
- **Senators as ministers** close a gap at 60% value. This is the real fix for a party with no MPs in a region:
  - Clark: Flynn and Asselin for Quebec [firm]; and **Robert de Cotret** for Ontario (ITC and MoS Economic Development), appointed to the Senate to sit in cabinet after losing Ottawa Centre [fairly sure; machinery-1979.json already has `seat: Senate`];
  - Trudeau 1980: senators for the West, with Olson (Alberta), Perrault (BC) and Argue (Saskatchewan) [fairly sure].

  Each senator-minister costs Press −1 a quarter ("unelected").
- **Regional ministers** (DESIGN §7.1): a province with a weight-50+ minister gets a ×1.25 project-approval chance from that minister's patronage queue.

**Units have footprints.** Moving DEVCO to a Cape Breton minister, or the Wheat Board to a prairie minister, is a balance tool as well as a policy tool. Moving a regionally rooted unit to a minister from outside its region costs the unit's clienteles −1 and the region's poll −0.2. Examples: the CWB to a Toronto MP; the Fisheries price support board to an Ontario minister.

### 5.5 Ministers' reactions and turf

On every order, for each post whose W changes by ΔW:

```
Δregard(minister → PM) = +0.3·ΔW if ΔW > 0; +0.5·ΔW if ΔW < 0 (losses hurt more)
Δregard(loser → gainer) = 0.4·ΔW_loss  (negative)
memory salience = 3 if |ΔW| ≥ 10, else 2
```

**NPC traits modify these:** Ambitious ×1.5; Team player ×0.5; Grudge-holder uses the long half-life (DESIGN §4.5).

**Resignation.** A minister who loses ΔW ≤ −20 *and* ends with regard to the PM ≤ −40 rolls a resignation chance of 10% [est]. A resignation is a press beat and a caucus fracture.

### 5.6 Money follows units

- **Timing (the same rule in both companions):** authority, levers and crises transfer when the order takes effect; the unit's **ProgramLine money and the matching slice of the envelope limit transfer at the next quarter boundary**, through a Treasury Board vote transfer [fairly sure on the mechanism].
- **Mid-year moves:** the losing envelope's *limit* drops by the unit's remaining voted budget. Its *reserve* does not drop: reserves belong to the committee, not to the units. Before PEMS is adopted (§2.5), money moves between departments' votes only.
- **Only budgetary money moves an envelope.** A crown's non-budgetary lending (CMHC's mortgage loans, EDC) moves with the unit but counts toward financial requirements, not the envelope (BUDGET-ECONOMY §3.1).
- **Strategic use:** a PM can starve a committee by moving its programmes out, or feed a coordinating minister by moving programmes in. This was the substance of the MSED/MSERD fights [fairly sure].
- **Statutory spending moves too,** as an accounting line, but stays uncuttable (§2.5). Moving OAS to a new "Minister of Seniors" changes W, the files and the crisis exposure, not the cost.

### 5.7 One-time costs [est]

| Cost | Amount |
|---|---|
| Move | $0.2M per 100 staff moved |
| Merge | $1M + $0.3M per 100 staff |
| New department | $5–15M |
| HQ relocation | $25–60k per position moved, staged over the lead time |
| Renames | §4.3 |

All of these are charged to services-to-government and appear as one line, "Machinery of government", in the Budget screen (budget companion). The Auditor General can pick that line up for a report (a DESIGN §10 event candidate) when it exceeds $50M in a fiscal year.

### 5.8 Opportunities

Reorganization is not only a cost. It opens these:
- **New posts** for promotion: every new post creates a slate (DESIGN §6.3), and a player near the gates benefits directly.
- **Credit.** A minister who receives a unit with an announceable programme can take credit (Profile +3) within 8 weeks.
- **Policy windows.** A newly created post gets one "clean slate" decision record within 13 weeks, with P&P support +15 for its sponsor ("the new department's first initiative").
- **Patronage refresh.** Moving a unit lets the receiving minister recommend appointments as its board terms expire. Pre-1984 appointments made by a defeated government were a real campaign issue (Turner's 1984 appointments [firm]), and DESIGN §10A already covers patronage scandals.

---

## 6. Regulators and levers: the interface to the economy

### 6.1 Lever ownership

`economicLevers[]` tags in `machinery-1979.json` say what each unit *touches*. For the model, each **economic lever** is one of three kinds:
- a **setting** (a value in a range, changed only through §6.2);
- a **programme** (money, delivered at the host's effective competence);
- a **flag** (information only, such as `riding_projects`).

**One file, one record per lever, two owners.** `data/levers-1979.json` is shared with BUDGET-ECONOMY.md. Each record has a `machinery` half, owned here (who holds the lever, how it can change, what an NPC holder wants), and an economic half (`econ`, `groups`, `provinces`, `world`, `lobbies`), owned by BUDGET-ECONOMY §5. This document never states a lever's economic effect; that document never states its owner or control.

```json
{
  "lever": "fira_stringency",
  "machinery": {
    "unit": "fira",
    "kind": "setting",
    "steps": ["Rubber stamp", "Light", "Normal", "Tight", "Blocking"],   // every lever has 3–5 named steps; no 0–100 indexes
    "value1979": 2,                       // [est]: about 90% approval rate, slow reviews [fairly sure on the high approval rate]
    "control": "gic_decision",            // minister_direction | gic_decision | gic_regulation | gic_appeal | statute_only | arms_length
    "ministerShare": 0.5,                 // for gic_decision: the share of a step the holder can move alone (guidelines, speed, recommendations)
    "weight": 3,                          // for W (§3.1), 1–5
    "neutral": 2,                         // the step a centrist NPC with no lobby pressure prefers
    "ideologyLoad": { "econ": -0.8, "nationalism": 1.2 },   // steps per unit of the holder's ideology axis (DESIGN §11.3)
    "agendaTags": ["foreign_investment", "economic_nationalism", "us_relations"]
  },
  "econ": "… BUDGET-ECONOMY §5.1 …"
}
```

**FIRA's control is cabinet's, not the minister's.** Under the Foreign Investment Review Act the Governor in Council made the "significant benefit" determination on the minister's recommendation; FIRA and the minister screened applications and negotiated undertakings [fairly sure]. So the holder sets guidelines, screening speed and the recommendation (`ministerShare` 0.5 of a step), and the final step moves only with a cabinet decision record. Moving FIRA still matters (who recommends, how fast files move, who answers in QP), but it does not by itself buy a PM the whole setting.

**A lever enters the economy through exactly one channel**: either a direct `econ` entry (BUDGET-ECONOMY §5.2) or a `sectorsBurden` entry in the burden index (§6.4), never both. `sectorsBurden` is kept only for **burden-only levers** (in 1979, `environmental_stringency`; later regulatory-cost levers such as occupational health or product standards join it), which have no direct `econ` entry. A test fails any record with both. (The first version gave FIRA `economyInputs` and `sectorsBurden` here while BUDGET-ECONOMY gave it direct effects, which would have counted it twice.)

### 6.2 How a setting can change

| Channel | Who | Speed | Cost | Applies to |
|---|---|---|---|---|
| **Minister's direction** (the statute lets the minister direct policy, or the unit is departmental) | The holding minister, with PM consent if the change is in the mandate letter's `leverDirections`; otherwise a cabinet decision record | One step a quarter, after the lag in §5.1 | A decision record if the change goes beyond the mandate | CMHC programme terms, CEIC programmes, the EDC and FBDB lending posture, the Petroleum Administration Act compensation rate; FIRA's guidelines and screening speed only |
| **GIC decision on the minister's recommendation** | The holder recommends; cabinet decides | The holder's share (`ministerShare`) at once; the rest with a decision record, 4–8 weeks | A decision record | FIRA's "significant benefit" determinations |
| **GIC regulation or approval** | Cabinet, on the minister's memo | 4–8 weeks | A decision record | NEB export licences (GIC approval [fairly sure]), tariff and quota orders, Dairy Commission support prices, the domestic oil price under the Petroleum Administration Act (where the provinces fail to agree [fairly sure]) |
| **Cabinet appeal or variance** of a single decision | Cabinet, on a petition | 6–12 weeks | Press −2 ("political interference") unless popular in the region | CTC decisions (National Transportation Act s. 64 appeal [fairly sure]); CRTC licence decisions set aside or referred back [fairly sure] |
| **Appointment** of the chair and members as terms expire | The minister holding the unit, then GIC | When terms expire (data: `terms[]`) | Patronage Press risk | All regulators and tribunals. The board's **disposition** moves the setting one step toward it every 2 quarters |
| **Statute** | Bill | 12–40 weeks | A House fight | The Crow rate (fixed by statute until the 1983 WGTA [firm]); FIRA's existence; the NEP's petroleum incentives; the Bank Act decennial revision (1980) |
| **Jawboning** | Any minister or the PM, in public or in private | Next quarter, 30% success [est] | Arm's-length breach: regulator chair regard −15; if public, a "meddling" story with Press −3 | Any arm's-length unit |
| **Bank of Canada directive** | Minister of Finance, in writing and published (s. 14 [firm]) | Immediate | The Governor resigns (90% [est]); market shock as in §4.4; never used in history [firm] | `boc_policy_rate` only |

**Why ownership matters.** A setting can be changed only by the minister holding the unit, or by cabinet. Moving FIRA from Industry, Trade and Commerce (pro-investment clientele) to a nationalist minister changes who writes the recommendations and direction memos, which settings the NPC minister pushes toward (their ideology), and who answers for them in QP. Moving the unit is how a PM changes a policy without a public fight about the policy. **This is the core mechanic the owner asked for.**

**What an NPC holder wants** (code; the same function BUDGET-ECONOMY §5.3 feeds with lobby pull):

```
pref_L(m) = clamp( round( neutral_L
                        + Σ_k axis_k(m) · ideologyLoad_L,k          (the minister's ideology, DESIGN §11.3)
                        + lobbyPull_L(m)                            (BUDGET-ECONOMY §5.3)
                        + mandateDirection_L ),                     (the mandate letter's leverDirections, §4.8)
                 steps_L )
each quarter, if compliance ≥ 0.4 (§4.8) the holder moves one step toward pref_L
(for a gic_decision lever: its ministerShare at once, the rest when its decision record passes)
```

The Machinery screen's preview (§9.1) shows this before a unit is moved: **"fira_stringency: under Hnatyshyn → Tight by Q+2 (70%); under F. MacDonald → Light (80%)"**, with the expected business-confidence and output effect read from `levers-1979.json`. `agendaTags` also tells the NPC PM's algorithm (§8.3 step 1) which levers serve which agenda.

### 6.3 The 1979 lever catalogue (first pass) [settings and coefficients est]

The full list lives in `data/levers-1979.json`. This is the catalogue both companions read: **32 levers**, of which the one marked (B) is burden-only (§6.4) and the rest have direct `econ` entries (BUDGET-ECONOMY §5.2 maps its grouped rows onto these ids). The count grows only by adding rows here and in BUDGET-ECONOMY together. Each lever's economic channel is named, not computed here. Every lever has named steps; ranges written as numbers below are shorthand for those steps.

| Lever | Unit (1979 host) | Steps and 1979 value | Control | Economic channel | Weight |
|---|---|---|---|---|---|
| `boc_policy_rate` | Bank of Canada (Finance) | Its own reaction function (BUDGET-ECONOMY §2.4, §2.6) | Arm's length; directive; governor approval at term end | Rates, C$, inflation | 5 |
| `domestic_oil_price` | EMR (Petroleum Administration Act) | Hold / Gradual / Convergence / Near world; 1979 = Gradual [lo] | Federal-provincial deal, or GIC under the Act (the **statute route** of November 1980, with Alberta's production-cut response) | CPI, Alberta revenue, the deficit via compensation | 5 |
| `energy_revenue_share` | Finance (FiscalPlan EnergyRegime) | ~10% / 15% / 20% / 25%+; 1979 = ~10% [firm] | Budget measure; EMR consent through the Energy ↔ Finance overlap pair (§7.4) | Treasury, netback, drilling | 4 |
| `canadianization` | Petro-Canada (EMR) | None / Petro-Canada growth / PIP and back-in / Full NEP targets; 1979 = None | Statute and budget | Crown capital, takeovers, C$, confidence | 4 |
| `oil_import_compensation` | EMR | Formula-driven | Minister direction / statute | Deficit (programme, $bn) | 4 |
| `gas_export_licences` | NEB | Surplus test: Strict (25-year) / Moderate (15-year) / Loose [verify] | GIC approval | Exports, Alberta and BC GDP | 3 |
| `fira_stringency` | FIRA (ITC) | Rubber stamp / Light / Normal / Tight / Blocking; 1979 = Normal | **GIC decision** on the minister's recommendation (`ministerShare` 0.5); statute | FDI, US relations, resource investment | 3 |
| `foreign_bank_entry` | Inspector General of Banks (Finance) | Closed / Capped (Schedule B, at most 8% of domestic bank assets [fairly sure]) / Open; 1979 = Closed | Statute (the 1980 Bank Act) | Credit spreads, bank-failure hazard | 2 |
| `crow_rate` | CTC (Transport) | Statutory; frozen at the 1897 level | Statute only (WGTA 1983 [firm]) | Prairie farm income, rail investment, CN and CP losses | 4 |
| `freight_rates_general` | CTC | Regulated / partly deregulated | Cabinet appeal; statute | Shipper costs, regional prices | 2 |
| `airline_entry` | CTC (air licensing) | Closed / regional / open | Statute and policy direction | Air fares, Air Canada profit (deregulation came 1984–88 [fairly sure]) | 2 |
| `cancon_quota` | CRTC (Communications) | % Canadian content | Arm's length; appointments; direction | Cultural sector, media-empire costs (DESIGN §9C) | 2 |
| `telecom_rates` | CRTC | Rate-of-return regime | Arm's length; cabinet variance | Bell and BC Tel prices, Ontario and Quebec CPI | 1 |
| `dairy_support_price` | Canadian Dairy Commission (Agriculture) | $/hl, set yearly | GIC regulation | Quebec and Ontario farm income, CPI food | 3 |
| `supply_management_quota` | CDC / Farm Products Council | Tight / normal / loose | Arm's length; appointments | Farm income against consumer prices | 2 |
| `mortgage_insurance_ratio` | CMHC | 0.75–0.95, 1979 = 0.90 [est] | Minister direction | Housing starts, mortgage risk | 2 |
| `social_housing_units` | CMHC | Units a year | Programme (money) | Construction jobs, the deficit | 2 |
| `export_credit_posture` | EDC (ITC) | Conservative / normal / aggressive | Minister direction | Manufacturing exports, contingent liabilities | 2 |
| `small_business_credit` | FBDB (ITC) | Same | Minister direction | Small-firm investment | 1 |
| `regional_incentive_rate` | DREE (RDIA) | % of capital cost, by zone | Minister direction (regulation) | Regional investment, Atlantic and Quebec unemployment | 3 |
| `tariff_protection` | Tariff Board / Finance | By sector (textiles, autos and so on) | GIC order; Tokyo Round schedule [fairly sure] | Sector output, CPI, US relations | 3 |
| `import_quotas_textiles` | Textile and Clothing Board (ITC) | Quota level | GIC | Quebec garment jobs, CPI clothing | 2 |
| `combines_enforcement` | Combines Director / RTPC (CCA) | Weak / moderate / active | Minister direction; statute (the 1986 Competition Act [firm]) | Markups, merger activity | 1 |
| `environmental_stringency` | Environmental Protection Service (Environment) | Lax / 1979 / Strict / Very strict | Minister direction; GIC regulation | (B) Resource and manufacturing investment; acid-rain diplomacy | 2 |
| `federal_labour_code` | Labour; Canada Labour Relations Board | Restrictive / 1979 / Permissive | Statute; regulation | Strike hazard in federal sectors, federal-sector wages | 2 |
| `ui_generosity` | CEIC | Restrictive / 1979 rules / Generous / Expanded regional | Statute and regulation | Unemployment, labour supply, the deficit | 4 |
| `immigration_levels` | CEIC | Target a year, in 4 steps | Minister direction (levels plan) | Labour force, housing demand | 2 |
| `wage_price_controls` | (none in 1979; the AIB wound up) | Off / public-sector guideline (6 and 5 style) / statutory economy-wide | Statute (a new board unit) | Inflation, labour peace, PS morale | 4 |
| `fisheries_quotas` | DFO | TAC by stock | Minister direction | Atlantic and BC incomes, stock health | 2 |
| `postal_rates` | Post Office | Rate schedule | GIC regulation | The postal deficit, business costs | 1 |
| `public_service_wages` | TBS | Settlement guideline | Minister direction; bargaining | The deficit, PS morale, strike risk | 3 |
| `procurement_regional_benefits` | DSS | Weighting of the regional content rule | Minister direction | Regional jobs, defence costs (the CF-18 maintenance contract, 1986 [firm]) | 2 |

### 6.4 The regulatory environment index

For the economy companion, code sums the settings of **burden-only levers** into a **burden index per sector**. The sectors are resources, energy, manufacturing, agriculture, transport, communications, finance, construction and services.

```
burden_s = Σ over burden-only levers L: L.sectorsBurden[s][L.value]     (1979 baseline normalized to 0)
```

A lever with a direct `econ` entry never appears in this sum (§6.1).

The economy model reads `burden_s` in its investment and productivity terms. That coefficient belongs to the budget companion; [est] starting value: sector investment −2% per burden point, a lag of 2–4 quarters. The **machinery side guarantees** three things:
- every setting has an owner;
- every change has a route and a lag;
- delivery quality is known.

### 6.5 Programmes and delivered spending

The economy companion gets, each quarter and for each unit:
- `plannedSpendingM`, from the budget;
- `deliveredSpendingM = planned × (1 − lapse)` (§5.1; voted money only);
- the budgetary and non-budgetary split of the unit's money, and its `basis` (BUDGET-ECONOMY §3.1);
- `deliveryQuality = effective / 100`. This scales the *policy effect* of a programme beyond its money: training's effect on skills, or RDIA's effect on regional investment, at `0.5 + 0.5·deliveryQuality` [est].

**Statutory transfers** (OAS, EPF, equalization, UI benefits) are paid regardless of competence. Cheques go out even in a chaotic department, but a low-competence CEIC raises UI error and fraud costs: +0.5% of benefits per 10 points below 60 [est].

---

## 7. Ministers: how a portfolio shapes power and play

### 7.1 Clout in cabinet

DESIGN §7.2's PM-decision weights stay as they are. Inside the **P&P support** term (25%), each minister's support counts with weight:

```
clout = 1 + W/50 + 0.5·(inner cabinet) + 0.5·(chairs the deciding committee) + regard_to_sponsor/200
```

Finance and the envelope chair can therefore carry a decision that a dozen light ministers oppose, which matches every memoir of the era [fairly sure, qualitative]. **Finance has a statutory veto on tax measures:** tax is the budget companion's domain, so a decision record with tax effects needs Finance's assent, or a P&P override (which costs Finance's regard toward the PM −10).

### 7.2 Hours and the weekly plan

A minister's fixed load is 6 hours of cabinet and committee meetings (DESIGN §5.5) **plus 2 hours per committee seat beyond the first**, plus the portfolio slider measured against H (§3.2).

**Examples.** A player who is Minister of State (Housing) with CMHC only has H ≈ 9, and can keep riding work alive. A player given Transport + the Wheat Board + Canadian Wheat Board marketing (H ≈ 34) cannot. The Portfolio card shows this before the player accepts a post. **Refusing a post** is allowed:
- PM regard −10;
- the next slate's Merit −5;
- a press line, if the refusal leaks.

### 7.3 Crises and the in-tray

Unit crises and scandals (§3.5) arrive in the **minister's** in-tray as pink slips with a deadline (DESIGN §15). Each gives a choice:
- **Handle personally** (hours), at a success rate set by effective competence and file mastery;
- **Delegate to the DM**, which costs nothing now and succeeds at the DM's quality;
- **Refer to the PM**, which is safe but costs PM regard −5 and the minister's Competence in the Leader Ledger.

**The doctrine of ministerial responsibility:** a grave scandal in a unit the minister holds puts the minister on the DESIGN §7.4 Pressure track, whoever caused it. A minister who received a troubled unit within the last 13 weeks gets "inherited" mitigation: Pressure ×0.5.

### 7.4 Turf fights

**Overlap pairs** are posts whose units share lever *channels* (data-driven). Examples:

| Pair | Overlap | Real precedent |
|---|---|---|
| Energy ↔ Finance | Oil pricing against energy taxation | NEP drafting, 1980 [fairly sure] |
| ITC ↔ External | Trade promotion | Trade moved to External in 1982 [fairly sure] |
| DREE ↔ ITC | Industrial incentives | Merged into DRIE in 1982 [fairly sure] |
| Environment ↔ Fisheries | Habitat and pollution | The two split on 2 Apr 1979 [fairly sure] |
| Secretary of State ↔ Communications | Cultural agencies | Moved to Communications in 1980 [fairly sure] |
| Any line minister ↔ a policy ministry of state | Envelope control | MSED/MSERD and the line departments [fairly sure] |

**Rule.** Each quarter, for each overlap pair where both holders are NPCs, at least one has the Ambitious trait, and their mutual regard < 20:
- P(turf fight) = 0.15 + 0.1 × overlap levels.
- A fight blocks decision records in the overlap, which wait for P&P, and adds a leak chance of 10% ("duelling memos").
- **Resolutions:**
  - the PM arbitrates (2 PM hours; the loser's regard −8);
  - the PM moves the disputed unit (a machinery order);
  - the PM creates a coordinating MoS or committee.

**A player minister in a turf fight** gets a conversation thread with the rival (DESIGN §11A) and can:
- write a cabinet memo claiming the unit;
- trade an IOU;
- go to the PM.

### 7.5 Lobbying the PM for units

Any minister (player or NPC) can make a **unit bid**: a short memo (judged as `cabinet_memo`) asking the PM to move a named unit. The PM's NPC decision is:

```
score = 0.3·memoGrade/4 + 0.2·(PM agenda fit) + 0.2·(regard bidder→PM, normalized)
      + 0.15·(balance gain) − 0.15·(disruption cost, normalized) − 0.2·(holder's clout ÷ bidder's clout − 1)
```

Below 0.5: "Not now." There is a 104-week cooldown per unit after a successful bid. NPC ministers bid at most once a year, Ambitious ones twice.

### 7.6 Backbench and opposition play

- **Backbenchers** can lobby for a **regional office** or an HQ relocation into their riding: the decentralization arc, 13–52 weeks, ending in a Constituency Accomplishment. They can also lobby the PM, through the caucus committee, against moving a unit away from their region.
- **Shadow cabinets mirror the machinery.** When the government reorganizes, critic files re-map to the new posts automatically. A critic whose file is split **chooses which half to keep within 1 week** (default: the larger half), and the leader fills the other (a free promotion slot). An NPC critic keeps the larger half. Pressure meters (DESIGN §7.4) move with the units.
- **Opposition opportunities:**
  - the policy-ministry resolution (move 10) and every organization bill are debates the opposition can win in a minority;
  - "bloated cabinet" and "mid-crisis shuffle" lines get QP rubric relevance +1 that week.

### 7.7 The player as PM

At M7 (the leadership and long-game milestone), a player PM gets:
- the full Machinery screen;
- mandate letters;
- the cabinet table;
- the deputy-minister shuffle;
- a **Clerk of the Privy Council** NPC as adviser, who gives one free machinery critique a quarter: "Prime Minister, three amalgamations in one year will cost you the fall."

**PM hours:** each machinery order takes 2–6 hours to plan, and a mandate letter's prose 1–2 hours to write (structured-only letters take 0.25 hours). A full reorganization on taking office is a 2-week project, which is why real PMs did it in transition and had it take effect at swearing-in (§4.1).

**Starter orders.** On taking office the PM is offered 4 pre-built orders to tweak rather than a blank wall chart: **"As inherited"**, **"Lean cabinet of 25"**, **"Super-ministries (1982-style)"** and **"Regional balance first"**. Each is priced by the normal §5 pricing, so the choice is informed.

Before M7, the Machinery screen is reachable only through the proposed **Scenario mode** (§12.3), never as a career start.

---

## 8. How NPC PMs reorganize

### 8.1 Personality parameters

| Parameter | Meaning | Trudeau | Clark | Turner | Mulroney | Campbell | Broadbent (hypothetical) |
|---|---|---|---|---|---|---|---|
| `reorgAppetite` (0–1) | Willingness to pay disruption | 0.8 | 0.4 | 0.6 | 0.5 | 0.9 | 0.5 |
| `centralizer` (0–1) | Prefers central agencies and MoS coordination | 0.9 | 0.5 | 0.4 | 0.6 | 0.3 | 0.6 |
| `sizeTarget` | Preferred cabinet size | 33–37 | 30 + an inner 12 | 29 | 38–40 | 23–25 | 28 |
| `inclusion` (0–1) | Uses posts to buy caucus peace and regions | 0.5 | 0.6 | 0.4 | 0.9 | 0.3 | 0.5 |
| `stateBuilder` (−1 to +1) | Creates crowns (+) or sells them (−) | +0.6 | −0.4 | 0 | −0.6 | −0.3 | +0.8 |

[est; the qualitative ordering is drawn from the record in research-machinery §4: Trudeau's 1970s rational-management reorganizations, Turner's 29, Mulroney's 40, Campbell's 23.] Generated fictional PMs draw these from their ideology and traits.

### 8.2 When an NPC PM acts

| Trigger | Max ops | Typical content |
|---|---|---|
| Taking office (new PM) | 2 + round(6·appetite) | Size to target; agenda-lead consolidation; balance fixes; signature rename |
| After a general election (same PM) | 1 + round(3·appetite) | Agenda refresh |
| Scheduled shuffle (DESIGN §7.2: every 18–30 months) | 1 + round(2·appetite) | Reward and punish via units; fix overloads |
| Scandal in a unit (grave) | 1 | Move or split the unit; create an inquiry (move 20) |
| Crisis lasting more than 8 weeks with no lead minister | 1 | "Minister responsible for X" (move 8) or a task-force agency (move 15) |
| Fiscal squeeze (deficit above the fiscal plan by 1% of GDP) | 1–2 | Mergers for savings; a "privatization minister" if `stateBuilder` < 0 |
| A historical anchor (§8.4) | As listed | Replay of the real event |

### 8.3 The selection algorithm (code)

1. **Gather candidates.**
   - For each of the PM's top 3 agenda priorities, find the levers that serve it (matched through each lever's `agendaTags`, §6.1). If no single post holds at least 70% of their weight, propose consolidation moves, or a coordinating MoS or committee when `centralizer` ≥ 0.6. Also propose moving a lever's unit to a minister whose `pref_L` (§6.2) is nearer the PM's own.
   - If the cabinet is more than 3 off `sizeTarget`, propose mergers (fold the lowest-W posts) or splits and new MoS posts.
   - For each Cabinet balance gap, propose a post for an under-represented region, which needs a slate candidate from there (DESIGN §6.3).
   - Propose moving units away from ministers below 30 on the PM's Leader bar, as a demotion without dismissal.
2. **Score each candidate:**

   ```
   U = 3·agendaGain + 2·balanceGain + 1.5·sizeGain + 1·loyaltyGain
     − (1.5 − appetite)·disruptionCost/10
     − legalCost  (bill: 2, or 4 in a minority; resolution: 1, or 3 in a minority)
     − 2·(cabinet size Press penalty)
   ```

3. **Take candidates greedily** while U > 0, up to the trigger's max ops. Prefer a single order with an OIC route, then plan the bill.
4. **Name new posts** from an era name bank (§10.4), or let the GM propose from a code-supplied menu.
5. **Issue mandate letters** to every changed post, generated from the PM's agenda (structured part by code). Prose is generated **lazily**, by the GM at low effort, only when a player is the recipient or the letter leaks.

### 8.4 Historical replay

These are soft anchors in the DESIGN §12 sense: each fires when its preconditions hold, and otherwise the generic algorithm runs.

| Real event | Preconditions | What fires |
|---|---|---|
| **Trudeau, 1980**: MSSD [firm], culture to Communications [fairly sure] | Trudeau forms a government in 1980 | MoS Social Development (move 10, with a resolution in a majority); arts agencies move from Secretary of State to Communications |
| **NEP agencies, Oct 1980** [fairly sure] | A Liberal government adopts the NEP decision record | Petroleum Monitoring Agency (move 16); a separate energy envelope; Petro-Canada's mandate expanded |
| **Canada Post Corporation, 16 Oct 1981** [firm] | The Post Office is still a department, ≥ 1 postal strike since 1978, and a Liberal or NDP government | The crown corporation bill (move 16) |
| **January 1982 economic reorganization** [fairly sure]: DREE abolished; MSED → MSERD with provincial coordinators; DRIE from DREE plus ITC's industry branches; trade to External | Trudeau government; recession under way or unemployment ≥ 8% | A three-part order: OIC now, the bill in 1983 |
| **CSIS, 1984** [firm] | The McDonald report delivered and a Security Service scandal surfaced | A bill splits the Security Service out of the RCMP into a new unit |
| **Turner, 30 Jun 1984** [firm] | Turner becomes PM | Cabinet to 29; MSERD and MSSD ended (effective 1 Sep); envelope chairs given back to line ministers |
| **Mulroney, Sep 1984** [firm] | Mulroney becomes PM | 40 ministers; the Nielsen programme review task force; a privatization minister; FIRA → Investment Canada (1985 bill) |
| **1986–91 privatizations** [firm] | `stateBuilder` < 0 and a majority | Crown sales as bills, one or two a year: de Havilland, Canadair, Teleglobe, Eldorado, Air Canada, Petro-Canada |
| **ACOA and WD, 1987–88** [firm] | A PC majority; Atlantic and western balance gaps | Regional agencies carved out of DRIE |
| **ISTC, 1990** [firm] | DRIE exists more than 5 years | DRIE + MoS Science merged |
| **Campbell, 25 Jun 1993** [firm] | Campbell becomes PM | 35 → 23 ministers; Health, Canadian Heritage, Public Security, HRD and others, all by OIC and applied titles |

The player can **pre-empt or block** any of these:
- A player minister whose unit is to be moved can lobby (§7.5, in reverse).
- A player House leader can slow the bill.
- In a minority, an opposition player can defeat the resolution or the bill.

### 8.5 How NPCs react to a player PM's orders

NPC ministers react by the §5.5 rules. Each NPC column-writer gets the order in the week's context and writes a beat if the §5.3 roll fires. Opposition leaders get a menu option (`attack_machinery`) in their weekly NPC intent choice.

---

## 9. Screens

These extend DESIGN §15. The look stays the same: manila, typewriter, PCO "SECRET" stamps.

### 9.1 The Machinery screen (PM only; read-only for ministers and the press gallery)

A wall chart in the style of the government's own organization charts. Columns are the cabinet committees, and the bars of the envelopes each committee manages sit at the top of each column. Each column holds **post cards**, and each post card holds **unit chips**. Units are dragged between posts. Every drag adds an op to the **draft order** in the right-hand tray.

```
┌─ MACHINERY OF GOVERNMENT ─ week 41, 14 Mar 1980 ──────── Reorg load ▓▓░░░░ 22 ─ PS morale 48 ─┐
│ ECON. DEV. COMMITTEE                         │ SOCIAL DEV. COMMITTEE                     │ ... │
│  env economic_development $6.4bn (res 150)   │  env social_affairs $18.1bn (res 210)     │     │
│ ┌ Min. of State, Econ. Dev. ── de Cotret  W70 ┐ ┌ National Health & Welfare ─ Crombie W58  │     │
│ │ [MSED secretariat]                           │ │ [OAS/GIS st.] [Family Allow.] [CAP]    │     │
│ └──────────────────────────────────────────────┘ │ [EPF health st.] [HPB] [Fitness]       │     │
│ ┌ Regional Economic Expansion ── MacKay   W51 ┐ └────────────────────────────────────────┘     │
│ │ [RDIA ▲risk] [GDAs] [PFRA] [DEVCO ▲risk]     │                                              │
│ │ [CMHC] ← drag                                │  DRAFT ORDER ─────────────────────────────────┤
│ └──────────────────────────────────────────────┘  1. Move CMHC → new MoS (Housing)            │
│ ┌ Energy, Mines & Resources ─ Hnatyshyn   W72 ┐  2. Create post: Minister of State (Housing),  │
│ │ [Oil comp. $1.9bn] [Petro-Can] [NEB ⚖] [AECL]│     assisting DREE                            │
│ └──────────────────────────────────────────────┘  Route: ORDER IN COUNCIL · effective wk 44     │
│                                                   Disruption: CMHC −7 cohesion (~22 wks to 2/3) │
│                                                   MacKay W 51→39 · regard −6 · "wounded"       │
│                                                   Balance: Ontario +1 minister → 84 (+3)       │
│                                                   Envelope: no change (already social_affairs) │
│                                                   Policy: mortgage_insurance_ratio → .95 by Q+2 │
│                                                     (70%) · housing starts +3% · Owner: Housing │
│                                                   Salary line: 1 of 3 MoS slack used           │
│                                                   Press: 25% chance · tone +0 · cost $1.8M      │
│                                                   [ Write announcement ]  [ Sign the order ]   │
└──────────────────────────────────────────────────────────────────────────────────────────────┘
```

The tray's **Policy** line is the consequence the PM actually cares about: for each lever the moved units carry, the new holder's `pref_L` (§6.2), how soon they get there and with what probability, and the expected effect read from `levers-1979.json`. Without it, moving a unit to change a policy would be a blind move.

**Phone width and overload.** Below 600 px the wall chart becomes a **list mode**: tap a unit, then "Move to…" with a post picker, and the same live tray. Chips can be filtered by "has levers", "▲ risk" or "my agenda", so the 140 chips are rarely all on screen. On taking office the screen opens on the starter orders of §7.7.

**Chip markers:**
- ▲ risk: crisis or scandal odds in the top quartile.
- ⚖: arm's length (dragging it is a designation, not a merge).
- "st.": statutory spending.
- Grey: a unit with cohesion below 70 (still recovering).
- Hovering a chip shows its dossier (§9.5).

**The preview runs the full §5 pricing live.** Nothing is hidden or rolled at signing except the press roll and resignation rolls, and their odds are shown.

### 9.2 The order tray: route and timing

When an op needs a bill or a resolution, the tray offers:
- **"Do it now by OIC and legalize later"**, where possible (moves 3, 4 and 5), with the bill queued for the next session; or
- **"Wait for Parliament"**: nothing changes until royal assent, and the bill joins the Order Paper (DESIGN §8) as a government bill with an arc.

### 9.3 The Cabinet table

The cabinet room seen from above, with the ministers' chairs. **Seat order follows precedence** (date sworn to the Privy Council) [firm, convention].

**Overlays:**
- region and language;
- W (chair size);
- regard to the PM (chair colour);
- committee memberships;
- **inner cabinet** (a ring).

**Tabs:**
- **Committees:** create, rename and fold committees; drag members; assign envelopes.
- **Balance:** the §5.4 calculation by province, with the "senator option" button.
- **Salaries:** the lines used against the lines available.

### 9.4 The Portfolio card (every minister; a player sees their own in full and others' in part)

```
MINISTER OF REGIONAL ECONOMIC EXPANSION                     ministre de l'Expansion économique régionale
Holder: Hon. Elmer MacKay (Central Nova, NS) · Regional minister NS · Inner cabinet
Weight 51  ▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░   Hours demand 19   (you give 16 → competence target 63)
Dept competence 61 · cohesion 100 · DM: (NPC) quality 74, "manager"
Units  RDIA grants $150M · GDAs $400M · PFRA $40M · DEVCO $100M ▲ · CMHC (designated) ⚖ $600M + $400M loans
Levers regional_incentive_rate 3 (minister) · mortgage_insurance_ratio .90 · social_housing 18,000/yr
Exposure ~0.9 crises/yr · ~0.4 scandals/yr        Patronage 41 posts (9 expire within a year)
Envelope economic_development (CMHC: envelopeOverride social_affairs)
Mandate (CONFIDENTIAL) 1 Mortgage interest credit by wk 52 ●●○  2 Cut 5% by wk 44 ●○○  3 Hold DEVCO
Files  regional_development 64 · housing 38 · atlantic_coal 55
```

### 9.5 Unit dossier

A manila folder for each unit:
- what it does (a one-paragraph brief from the data `notes`);
- budget (voted, statutory and loans), staff and HQ, with a footprint map by province;
- levers with current settings and how each can be changed (§6.2);
- risk and its templates, with history;
- patronage posts with expiry dates and holders (NPC names; DESIGN §10A for the scandal side);
- a timeline: every host it has had, with dates. For the 1966–93 history these are real; after divergence they are generated.

### 9.6 The Canada Gazette page

Every order in force prints as a Part II notice, formatted by code:

> P.C. 1980-412. 13 March 1980. His Excellency the Governor General in Council, on the recommendation of the Prime Minister, pursuant to the Public Service Rearrangement and Transfer of Duties Act, hereby transfers the control and supervision of the Canada Mortgage and Housing Corporation from the Minister of Regional Economic Expansion to the Minister of State (Housing) …

It appears in the Front-page bundle (DESIGN §15) as a "notices" column. Journalists (DESIGN §9C) read it as a story source: every Gazette notice is a story card with low scoop value.

### 9.7 The Desk and the Pulse

- **The Desk** (any minister): the five bars stay. The **Department** confidence bar (DESIGN §4.5) now shows cohesion as a hatched overlay when it is below 90.
- **The Pulse:** adds "Cabinet balance" and "PS morale" lines on the government panel, with inputs footnotes as usual (DESIGN §9.3).

---

## 10. How the AI game master uses it

The rule of DESIGN §13.1 holds: **code decides; the AI proposes and voices.**

### 10.1 Context: the MachineryContext block

This is added to `world_turn` and to `npc_turn` when a minister or the PM is in the thread. It is rebuilt from the save each time and kept to about 500 tokens or fewer:

```json
{
  "pending_orders": [{"id": "mo_1980_014", "summary": "CMHC to new MoS (Housing)", "route": "oic", "effective_week": 42}],
  "recent_orders":  [{"id": "mo_1980_009", "summary": "Culture agencies → Communications", "press_tone": 1}],
  "disrupted_units": [{"unit": "cmhc", "cohesion": 86}, {"unit": "itc_industry", "cohesion": 64}],
  "turf_fights": [{"a": "post_energy", "b": "post_finance", "overlap": "oil pricing", "since_week": 37}],
  "losers_this_quarter": [{"npc": "npc_elmer_mackay", "dW": -12, "mood": "wounded"}],
  "balance_gaps": [{"prov": "QC", "gap": 2}, {"lang": "fr", "gap": 1}],
  "unit_event_candidates": ["E-crisis_postal_strike#post", "E-scandal_dredging_contracts#nhb"],
  "cabinet_size": 32, "ps_morale": 48, "reorg_load": 22
}
```

### 10.2 What the AI writes

| Output | Request kind | Constraints |
|---|---|---|
| The PM's **reorganization announcement** (an NPC PM's, or a ghost draft for a player PM who asks the aide) | `world_turn` field `machinery_announcements[]` (≤ 120 words each) | Must name only the ops in the order |
| **Judging** a player PM's announcement | `judge`, new kind `machinery_announcement`; weights as for a press release | Sets the §5.3 tone bonus |
| **Judging** a player PM's mandate letter (only the letters the player chose to write, at most 3 a quarter) | `judge`, new kind `mandate_letter`; weights clarity .30, message .25, relevance .25, persuasion .10, audience_fit .10, authenticity 0 | Sets the §4.8 clarity bonus; `factual_error` flags only against the fact pack |
| **Judging** a minister's unit bid (§7.5) | `judge`, existing kind `cabinet_memo` | |
| **Name proposals** for NPC-created posts | `world_turn` picks from a code menu of 3–5 era names, or proposes one free name that code lints (§10.4) | Free names: at most 1 a quarter |
| **Ministers' reactions** to losing or gaining units | `npc_turn` (voice, intent from the menu), **only** when the NPC is in a thread with a player or is chosen as a Commentariat item; otherwise code applies the regard change silently and picks the intent from the menu by rule | Regard changes stay code's (§5.5). The AI's `intent` may add `will_leak` or `wants_something` from the menu |
| **The Clerk's critique**, the PSAC president, mandarin gossip | `npc_turn`; Commentariat items in `world_turn` | |
| **Unit crises and scandals** | `world_turn` picks from the candidates and sets parameters inside code's ranges (DESIGN §13.1, Events row) | |
| **Columns** on "the bloated cabinet", "deckchairs", "superministry" | `world_turn` Commentariat, when the §5.3 roll fires | Tone given by code |
| **Swearing-in narration** after a new ministry or major shuffle | `narrate` | The outcome is fixed; the AI narrates |

**Cost.** Name proposals by the GM: at most 1 a quarter. French names come from the name bank's stem pairs (no call). NPC mandate-letter prose and NPC ministers' reactions are lazy (above). A swearing-in with a full reorganization costs one `narrate`, one `world_turn` item and voiced reactions only for NPCs already in a player's threads.

### 10.3 What the AI never does

- It never chooses legal routes, disruption, envelopes, W, regard deltas, lever settings or economic effects.
- It never invents a unit, a post or a lever. Every ID in its output must exist in the save; code drops unknown IDs (DESIGN §13.3 validation).
- It never changes a regulator's setting. A regulator chair NPC can *voice* resistance, but the setting moves only by the §6.2 rules.

### 10.4 Name lint (code) and era name bank

**Lint:**
- 3–80 characters, in both official languages;
- not a duplicate of an existing unit or post;
- reserved words: "Royal" needs a crown or a statutory body;
- profanity;
- a regex list of **anachronism tokens** checked by code: "digital", "cyber", "climate change" (before 1988), "Internet" and so on. A hit sets the anachronism flag without the judge.

**The era name bank** (data file `machinery-names.json`) holds about 120 stems from 1966–1993 usage: "Expansion", "Regional Industrial Expansion", "State for …", "Supply and Services", "Multiculturalism", "Employment and Immigration", "Science and Technology", "Forestry", "Fitness and Amateur Sport", "Western Economic Diversification", "Atlantic Canada Opportunities", "Industry, Science and Technology", "Human Resources Development", "Canadian Heritage", "Public Security", and so on.

---

## 11. Sample play

### 11.1 Player PM, alternate 1980: a housing minister by order in council

**Setup.** Clark survives the December 1979 vote (say the player whipped two absentees back in). It is week 41, March 1980. Mortgage rates are about 14% [fairly sure, order of magnitude] and rising. The mortgage-interest and property-tax credit is a promise (DESIGN §7.1), and Ontario seats are soft.

**The order.** The player drags **CMHC** off MacKay's post and creates **Minister of State (Housing)**, assisting DREE, for a Toronto MP, and seats the new minister on the social development committee. The preview (§9.1):
- route: OIC, effective in 3 weeks (week 44);
- CMHC cohesion −7 (base 6 for a designation × size factor 0.91 for 3,500 staff × load factor 1.22); a re-designation recovers fast (r ≈ 0.05);
- MacKay W 51 → 39, his regard toward the PM −6;
- Ontario balance +3;
- **envelope: no change.** CMHC's budgetary money (about $0.6bn; its $0.4bn of mortgage lending is non-budgetary) already counted against social affairs through its 1979 `envelopeOverride`. The override is cleared by the move, but the new minister sits on the social development committee, so the money stays in social affairs. Had the player seated the new minister on the economic development committee, the tray would have shown "$0.6bn social_affairs → economic_development at the next quarter";
- **policy:** the new minister's preference for `mortgage_insurance_ratio` is 0.95 (70% by Q+2), and the post's title makes them the **named owner** of housing (§4.3);
- 1 MoS salary line used;
- Press roll 25%.

**The announcement.** The player writes 140 words, which the judge scores at message 3. The Press roll succeeds, with tone +1: "Clark puts a face on the mortgage crunch."

**Consequences.**
- **Week 43:** MacKay's `npc_turn` opener in Conversations. He is wounded and asks for DEVCO's capital budget as compensation (intent `wants_something`). The player grants it, a +$15M draw on the economic-development reserve, and MacKay's regard recovers +4.
- **Week 52:** the new minister's mandate priority 1 (deliver the credit) comes due. CMHC's cohesion is back to 98, and its competence has drifted from 62 to about 65 under a minister giving 8 of 9 hours with a DM of 65 (§3.3), so effective competence is about 64, the rollout quality is 0.64 and the programme lapses about 2.2% (§5.1). The economy companion gets `deliveredSpending` and the `mortgage_insurance_ratio` change. Housing starts are +3% against the do-nothing path [est]. Mortgage rates keep climbing, and as the named owner of housing the new minister takes 1.5× Pressure in QP: the gamble of a title.

### 11.2 Player PM, alternate 1982: a superministry and its bill

**Setup.** The player is a Liberal PM in a majority. Unemployment is 11%.

**The order.** The player amalgamates DREE with ITC's industry branches into the **"Department of Industrial and Regional Development"**: move 2 by OIC now, and the move 4 bill next session. Trade goes to External (move 1), and a coordinating MoS (move 10) gets an economic-development envelope with provincial coordinators.

**The preview:**
- 9 units affected;
- reorg load 22 → 71: **machinery fatigue** (the order adds 49, inside the 80 cap of §5.2);
- disruption 28–36 per unit;
- expected recovery: two-thirds by about week +55; cohesion capped at 85 until the bill passes; within 5 points by about week +90;
- the ITC minister loses W 70 → 48 (regard −11, Ambitious ×1.5 = −16.5);
- External gains W +8;
- the resolution passes easily in a majority (debate ≤ 7 hours);
- Press roll 70%, tone −1 ("Ottawa reorganizes while Canada loses jobs").

**Six months later.** Regional incentive approvals are delayed: regulatory lag of 2 quarters at cohesion 62. RDIA's effective competence is about 37, so its lapse is about 5.5% (§5.1; about $8M of its $150M), which the deficit likes and the Atlantic premiers do not (temperature +4). The Clerk's quarterly critique says: "We are spending the recovery reorganizing." The player can:
- accept the cost;
- appoint a quality-90 deputy (move 14) to speed recovery; or
- slow-walk the bill.

**Real-world comparison.** This is close to what happened in January 1982 [fairly sure]. The game will not say it was wrong. It shows the price and lets the player judge.

### 11.3 Player minister: defending the Wheat Board

**Setup.** The player is a PC MP from Saskatchewan, Minister of State (Transport), designated for the CWB. The NPC PM, at a shuffle, scores a candidate move: CWB → Agriculture (agendaGain from "farm income" consolidation; balanceGain 0).

**The warning.** The player sees a pink slip from a PMO confidant (trust ≥ 60): "They're looking at moving the Board."

**The bid.** The player writes a 500-word unit-retention memo, graded 3/4, and calls in an IOU from the regional caucus chair. Then the §7.5 score, in reverse:
- memo 0.225;
- agenda fit 0.10;
- regard 0.14;
- balance 0.15, because the move would put the CWB under an Ontario minister and the prairie gap counts;
- disruption 0.11.

The total of 0.725 beats the move's U. **The NPC PM drops the move.** The player keeps the unit, W stays at 34, and the clientele "Farm" counts it at +1.

### 11.4 NPC replay seen from the backbench: DREE abolished (January 1982)

**Setup.** The player is a Liberal backbencher from Cape Breton. Under Trudeau, the anchor fires: DREE is abolished and its programmes go to DRIE and MSERD.

**Effects on the player's riding:**
- the DREE regional office in Sydney (in the unit's footprint) is listed for consolidation;
- the riding's Local −3 if it closes.

**What the player does.** The player opens the decentralization arc in reverse ("save the office"). The arc uses:
- the regional minister's patronage queue (DESIGN §7.1);
- a caucus committee submission;
- a planted QP question.

**Outcome:** a Constituency Accomplishment. MSERD's federal economic development coordinator for Nova Scotia is placed in Sydney instead of Halifax. That is a fictional outcome on the real structure.

---

## 12. Data files, engine modules and the build plan

### 12.1 Data

| File | Status | Work needed |
|---|---|---|
| `data/machinery-1979.json` | Exists: 24 portfolios, 140 units; it is **canonical for unit amounts** (both companions quote it) | Add the bold §2.2 fields: legal routes, footprint, francophone share, workload, visibility, clienteles, risk templates, patronage posts and board terms; `budgetary`/`nonBudgetary` and `basis` on every budget; `envelopeOverride`. Split portfolios into Posts and Departments (§2.1). Turn `ministersOfState` into `mos_assist` posts with designations (§4.5). Use **kind-level default templates** (workload, risk, visibility and patronage by `kind` and staff band) with hand overrides only for about 30 high-visibility units (CN, Petro-Canada, CMHC, the RCMP, CBC, FIRA, the NEB, the CTC, the Post Office, DEVCO, Air Canada, AECL, Canadair, the CWB, VIA …). **About 6–8 days** of data work; most new values are [est] |
| `data/levers-1979.json` | New | **One file shared with BUDGET-ECONOMY.md** (§6.1): 32 levers, each with a `machinery` half (unit, steps, value1979, control, ministerShare, weight, neutral, ideologyLoad, agendaTags) and an economic half. **About 3 days** |
| `data/machinery-names.json` | New | The era name bank (§10.4), with English–French stem pairs and issue tags |
| `data/machinery-anchors.json` | New | The §8.4 replay rows as event anchors |
| `data/mandarins-1979.json` | New | About 30 deputy heads, seeded with the §2.7 verification targets (Massé, Pitfield, Reuber, Stewart, Cohen, Osbaldeston; Shoyama tagged pre-June 1979); generated stand-ins where unknown, under DESIGN §11's stand-in rules |

### 12.2 Engine

| Module | Responsibility |
|---|---|
| `engine/machinery.js` | The data model; derived W, H and span; order validation and route resolution; pricing (§5); applying orders; cohesion recovery; reorg load; Gazette text |
| `engine/levers.js` | Lever ownership; §6.2 channels; lags; `pref_L`; the burden index; the delivered-spending feed to `engine/econ.js` and `engine/fiscal.js` (BUDGET-ECONOMY §9). BUDGET-ECONOMY's `engine/regulation.js` (agency decisions, lobbies) calls it; the two may be merged in M0 |
| `engine/npc_pm.js` | The §8 algorithm and the anchor replay |

**Changes to existing modules:**
- `careers.js` uses W for the tier-5 definition.
- `events.js` reads unit risk.
- `npc.js` applies the §5.5 regard changes.

**Tests:**
- 1979 W ordering (§3.1);
- H ranges (§3.2);
- 1979 department competence: mean 55–65, s.d. ≥ 15 (§3.3);
- recovery-curve calibration by operation (§5.1), the cohesion cap of 85 while a bill is pending, and no order adding more than 80 to reorg load;
- lever records: every lever has one owner, matching named steps in both halves, and exactly one economic channel (§6.1);
- envelope rule: a unit's envelope follows its host's committee unless `envelopeOverride` is set, and any move clears the override (§2.5);
- the route of each §4.1 move;
- "Campbell 1993" as a property test: 35 → 23 by OIC only, with zero bills required to take effect;
- the Bank of Canada directive path;
- a 2,000-run headless sim showing that an NPC Trudeau with appetite 0.8 lands within ±3 of 37 ministers by 1982 and makes at least one 1982-type consolidation in at least 60% of runs where unemployment is ≥ 8%.

### 12.3 Where it lands in DESIGN §16

| Milestone | Machinery content |
|---|---|
| M0 | Schema, data split into Posts, Departments and Units, derived W and H, `levers-1979.json` (shared), and the tests above (headless). The levers feed `econ.js` from M0 |
| M1a | Read-only: the Portfolio card for the scripted cabinet-memo demo; unit risk feeding the event candidates; the PEMS decision card for the Clark government (NPC-decided) |
| M1b | The Bouey reappointment card and the caretaker convention (BUDGET-ECONOMY §2.6) |
| M2 | Cabinet decisions for promoted players (DESIGN §16 M2), so ministers' hours, crises, mandate objectives (NPC-written), turf fights and unit bids arrive. NPC PM shuffles move units. The 1980–81 anchors (MSSD, culture, NEP agencies, Canada Post) replay. The Gazette column. **Scenario mode "Clark's cabinet, 4 June 1979"** if the owner agrees (below) |
| M3 | Federal-provincial temperature uses Cabinet balance and footprints |
| M7 | **The player PM:** the full Machinery screen (with list mode, filters and starter orders), the order tray with the Policy line, transition planning, mandate letters with optional judging, the Cabinet table, the deputy-minister shuffle, the Clerk adviser, renames with lint, judge and issue ownership. The 1982–93 anchors |
| M8 | Long-run privatization and the regional-agency anchors; legacy scoring ("Builder of the state" or "Dismantler" in Legends) |

**◆ Owner checkpoint (proposed; needs sign-off because it touches a settled decision).** The owner wants PM machinery play, but DESIGN §3.1 (owner answer 14) says there is no start as a minister or leader, and a career reaches the PMO only at M7. So this is **not** a start mode. The proposal is a separate **Scenario mode**, outside the career, with no Legends credit and labelled as a sandbox: **"Clark's cabinet, 4 June 1979"** (the Machinery screen, starter orders and the first two quarters of consequences) alongside BUDGET-ECONOMY's "Crosbie's budget, Oct–Dec 1979". Both ship at M2 for owner feedback, reusing the M2 engine; only the screens are new. Recommended if the owner agrees.

---

## 13. Verification list and open questions

### 13.1 To verify (blocks [firm] status, not the build)

- The 1979–80 Main Estimates by vote, for each unit's budget and staff. Source: the Public Accounts 1979–80, or Finance's Fiscal Reference Tables. Every unit budget is [est] today.
- Clark's inner cabinet membership and committee chairs (PCO's Guide to Canadian Ministries; Simpson, *Discipline of Power*).
- 1979 deputy heads by department (ParlInfo or the PCO lists), starting with Massé (Clerk from June 1979), Reuber, Stewart and Cohen (Finance), and Shoyama's departure date.
- Clark's ministers of state and their designations; de Cotret's Senate appointment.
- Typical OIC lead times in 1979–84, and which transition orders took effect at swearing-in (Turner 1984, Campbell 1993).
- How long the DRIE (1982) and HRDC (1993) mergers took to settle (memoirs, Auditor General reports).
- FIRA's decision procedure (GIC determination on the minister's recommendation) and approval rates by year.
- When PEMS was first applied (the December 1979 fiscal plan for 1980-81?).
- The June 1975 B.C. Penitentiary hostage-taking date.
- CMHC's 1979-80 budgetary and non-budgetary amounts; RDIA, GDA, PFRA and DEVCO amounts against the 1979-80 Main Estimates (DREE's total of about $0.6–0.7bn should be consistent with RDIA ≈ 0.15 and GDAs ≈ 0.4).
- The salary-line mechanism for ministers of state in 1979 (M-8 and S-3 as they stood then).
- The routes by which Canadair and de Havilland (share-held) could be sold, and the actual 1986 instruments.
- The NEB export-licence GIC approval rule, the National Transportation Act s. 64 appeal and the CRTC set-aside power, as they stood in 1979.
- Reporting lines for CCC, NTCL, Canadian Arsenals, PFRA and NRC; the date Parks Canada moved to Environment (research-machinery §6).
- Whether 1979 PMs issued written mandate letters, and in what form.
- The details of the January 1982 reorganization (dates, the DRIE act's year), and whether MSERD's coordinators were in every province.
- The DVA move to Charlottetown (decision and completion dates); the Harbourgate, Sky Shops and AECL agent-fee dates.

### 13.2 Questions for the owner

1. **Scenario mode at M2?** (§12.3) Not a career start (DESIGN §3.1 stays as settled), but a labelled sandbox outside the career with no Legends credit. Recommended yes.
2. **Strict legal realism or a lighter mode?** The default is strict: bills for legal departments, resolutions for policy ministries. A "lighter" director setting could make every op an OIC.
3. **Are player-typed names shown to other players** in a shared world (M9)? If yes, the name lint needs the same moderation path as player writing (DESIGN §13).
4. **Should mandate letters be public?** They were confidential in this era [?]. An option to publish them, anachronistically, would let a player PM gain Press for transparency. Recommend no by default, with publication as a deliberate act that costs cabinet trust.
5. **Should the NPC PM replay history exactly when preconditions hold** (soft anchors), or always run the generic algorithm with the anchors as strong priors? Recommend soft anchors, consistent with DESIGN §12.
6. **Should naming a post after an issue make its holder the issue's named owner** (§4.3: 1.5× credit and blame on that file, +10% doorstep salience for 4 quarters)? Recommended yes: it makes a rename a real political choice.
7. **Should PEMS be a decision rather than a given?** (§2.5) In June 1979 there were no envelopes; adopting them is a Clark decision card, adopted by default in autumn 1979. Recommended yes.
