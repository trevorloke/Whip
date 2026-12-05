# AllPol: integrating the machinery and budget companions into DESIGN.md

**For the DESIGN.md maintainer.** DESIGN.md was being edited by another process while `design/MACHINERY.md` (revision 2) and `design/BUDGET-ECONOMY.md` (revision 2) were written, so neither companion edits it. This file lists the exact edits DESIGN.md needs so that it points to the companions and does not contradict them. Apply them in one pass after the other edit lands.

**How to read the edits.** Each edit names the DESIGN section and quotes the text to find. Line numbers are left out on purpose, because DESIGN.md is moving. "Find" text is quoted from DESIGN revision 4 as it stood when these notes were written; if the wording has changed, apply the intent. Where a companion and DESIGN disagree today, DESIGN wins until these edits are applied (MACHINERY.md says so in its header).

**What the owner asked for (verbatim):** "allow the PM to rename and change ministries; they would decide the agencies, etc... that the minister/ministry is in charge of. Likewise, the federal budget is a big deal and needs a lot of detail to be brought in - the economics in game need to be impacted by the budget, regulatory environment, etc..."

---

## 1. Header and contents

**E1. Companion list.** After DESIGN's opening paragraphs (where other companion documents such as design-npcs-narrative.md are named), add:

> **Companion documents.** `design/MACHINERY.md` (the machinery of government: ministries as containers of movable units; renaming, merging and splitting departments; who holds which agency, crown, regulator and lever; disruption and delivery). `design/BUDGET-ECONOMY.md` (the quarterly economic model, the federal budget as an object and as play, the Bank of Canada, the regulatory levers' economic effects, the riding economy). Both are canonical for their subjects; this document summarizes them where its own sections touch them.

---

## 2. §5.5 Government only

**E2. Portfolio management row.** Find, in the "Ministerial portfolio management" row: "Department competence drifts toward hours × staff quality". Append: "(made concrete at unit level in MACHINERY.md §3.3: competence drifts toward a target set by the minister's hours against the portfolio's hours demand H, the deputy minister's quality, public-service morale and span of control; a post with H above 30 is overloaded by design)".

---

## 3. §6.1 Positions, who decides, and how many there are

**E3. Senior portfolio.** Find the "Senior portfolio / inner cabinet" gate row. Add to its notes: "A senior portfolio is a post with portfolio weight W ≥ 60 (MACHINERY.md §3.1) or one of the five named posts, so a PM who builds a super-ministry creates a new senior post."

**E4. Ministers of state.** Where §6.1 lists tier-3 rungs, add: "Minister of State to assist (a `mos_assist` post; MACHINERY.md §4.5), the PM's cheapest reward. Clark's 1979 ministers of state (Wilson, Beatty, Howie, Asselin, Paproski, Huntington, Grafftey) are real posts with designated units."

---

## 4. §7 Government play

**E5. §7.1 governing meters.** Find: "inflation, unemployment and interest rates, from a background economy fed by the external event track;". Replace with: "inflation, unemployment, interest rates, the dollar and growth, from the quarterly economic model in BUDGET-ECONOMY.md §2: world inputs follow history, and budgets, regulation, the Bank of Canada and the machinery's delivery move the domestic path;". Also change "fiscal balance (deficit, in $bn);" to "fiscal balance (deficit and financial requirements, in $bn; BUDGET-ECONOMY.md §3.1);".

**E6. §7.1 add two government-level meters.** After the governing-meters list, add: "Public Service morale, reorg load and Cabinet balance (MACHINERY.md §2.8, §5.2, §5.4); fiscal credibility and the Bank's credibility (BUDGET-ECONOMY.md §2.4, §2.8)."

**E7. §7.2 envelopes.** Find the bullet beginning "**Envelopes** (PEMS). Each policy area has a yearly envelope". Replace the bullet with:

> - **Envelopes** (PEMS). PEMS did not exist on 4 June 1979; adopting it is a decision card for the Clark government (default: adopted in autumn 1979, with the December budget's fiscal plan; BUDGET-ECONOMY.md §3.3). Once adopted, each cabinet committee manages one or more envelopes with a small reserve. New spending comes out of that reserve or out of cuts within the envelope. Raiding another envelope needs P&P approval. A unit's spending counts against the envelope of its host minister's committee, so **moving a unit moves its money** (MACHINERY.md §2.5, §5.6). Before PEMS, departments bid to Treasury Board.

**E8. §7.2 decision record.** In the decision-record JSON example, add two optional fields after `envelope`: `"fiscal": [Measure, …]` (a Measure list scored by `measures.js`, BUDGET-ECONOMY.md §3.7) and `"levers": [{"lever": id, "toStep": n}]` (MACHINERY.md §6). Note that the example's `"envelope":"energy"` is an envelope id and `"committee":"economic_development"` a committee id; the two id sets are distinct (MACHINERY.md §2.5).

**E9. §7.2 roles.** After the "Sponsoring minister" bullet, add: "**President of the Treasury Board**: owns the Estimates, envelope reserves, the release of approved money (a Treasury Board submission takes 4–12 weeks; new money outside the Main Estimates waits for the next Supplementary Estimates) and restraint exercises (BUDGET-ECONOMY.md §4.5)."

**E10. §7.2 "Decisions every government faces" table.** Replace the Budget row's notes "The Finance minister NPC, or the player; envelope fights" with "The full budget cycle of BUDGET-ECONOMY.md §4 (framework at P&P with the PM's theme, must-haves and red lines; consultations; envelope fights; the builder; secrecy; budget night as two mini-turns; the debate)". Add rows:
- "Machinery of government | On taking office, after elections, at shuffles, on scandals | MACHINERY.md §4, §8: move, merge, split, rename; legal route by OIC, resolution or bill";
- "Bank of Canada governor | February 1980, then every 7 years | The board proposes, cabinet approves or withholds (BUDGET-ECONOMY.md §2.6)";
- "PEMS adoption | Autumn 1979 (Clark) | BUDGET-ECONOMY.md §3.3".

**E11. §7.2 delivery.** Find: "Department competence, which needs your portfolio hours, sets the mishap chance: 30% − 0.3 × competence per quarter." Append: "Department competence is the staff-weighted mean of its units' effective competence (competence × cohesion), so a recent reorganization raises the mishap chance and the lapse of voted money (MACHINERY.md §3.3, §5.1)."

**E12. §7.3 and §8.7 confidence.** Add to §8.7's list of confidence votes: "the budget motion and its amendment and subamendment (the 13 December 1979 defeat came on the NDP subamendment, 139–133); the appropriation bill at the end of each supply period (December, March, June); a supply defeat brings the government down exactly as a budget defeat does (BUDGET-ECONOMY.md §4.8, §4.10). Governor General's special warrants cover spending after a dissolution." Add to §7.3: "Budget measures feed the engine through riding exposure: an MP whose riding exposure is −4 or worse is 'soft', and in a minority may open a Hold-out (BUDGET-ECONOMY.md §3.7, §4.4)."

**E13. §7.4 Opposition.** Add to the response menu for a Pressure meter at 60: "move lever L one step toward the critic (a policy retreat; BUDGET-ECONOMY.md §4.12)". Add: "Critics shadow posts, and when the government reorganizes, critic files re-map automatically; a player critic whose file is split chooses which half to keep within a week (MACHINERY.md §7.6)."

---

## 5. §8 Parliament

**E14. §8.4 Committees.** Add: "Estimates hearings and the Public Accounts committee read the Auditor General's annual report, which names the worst-delivering programme lines and any 'Machinery of government' line above $50M (BUDGET-ECONOMY.md §3.3; MACHINERY.md §5.7)."

**E15. §8 bills.** Add to the list of government bill types: "organization bills (a new legal department, a policy ministry of state's resolution, a Salaries Act amendment; MACHINERY.md §4.1, §4.6) and tax bills implementing a ways and means motion (BUDGET-ECONOMY.md §4.9)."

---

## 6. §9.3 The seat model

**E16. Gallup.** Where the weekly Gallup drift's terms are listed, add, each with its footnote:
- `budgetReception = 0.04 × Σ_g popWeight_g × ΔM_g`, once, spread over 3 weeks; group moods capped at ±25 per budget;
- the **economic vote as a level target**: `govtTarget_econ = −1.2·(u − u_lastElection) − 0.3·(π − 6) − 0.15·(mortgage5y − 12)`, with Gallup's economic component moving 25% of the way each quarter (BUDGET-ECONOMY.md §3.7). It is not a per-quarter flow.

**E17. Riding share.** Add the riding pocketbook term, which uses only the riding's **deviation** from the national economy so the national economy is not counted twice: `pocketbook_r = −0.50·[(u_r − u_nat) − (u_r − u_nat)_lastElection] − 0.30·(mortgageShock_r − mortgageShock_nat) + sector terms + projects − closures` (BUDGET-ECONOMY.md §6.2).

**E18. Cabinet balance.** Add: "Each point of a province's Cabinet-balance gap costs the governing party 0.3 points in that province's poll (MACHINERY.md §5.4)."

---

## 7. §11 NPCs

**E19. §11.3 Data model.** Add to the NPC PM's traits: `reorgAppetite`, `centralizer`, `sizeTarget`, `inclusion`, `stateBuilder` (MACHINERY.md §8.1). Add to NPC ministers: the lever-preference function `pref_L` (MACHINERY.md §6.2), which reads the minister's ideology axes. Add NPC kinds: deputy ministers (`data/mandarins-1979.json`), the Clerk of the Privy Council, the governor of the Bank of Canada (traits mapped to the reaction function), and lobby NPCs (`data/lobbies.json`).

**E20. Real people.** Add to the verification roster: Marcel Massé (Clerk from June 1979), Grant Reuber, Ian Stewart and Mickey Cohen (Finance deputies), Gerald Bouey (governor 1973–87).

---

## 8. §12 The world and how history diverges

**E21. §12.3 divergence index.** Find: "`economy`, which is always 0: external shocks stay real, and the player can only cushion them." Replace with: "`economy.world`, which is always 0: world inputs (US rates and growth, oil, the US dollar, commodity prices) follow history. The domestic economy is not an index but the state of the model in BUDGET-ECONOMY.md §2; the player can change it within the bounds of BUDGET-ECONOMY.md §2.11 (about one point of unemployment and one to three points of inflation over two years, at a price in the debt)."

**E22. §12 anchors.** Add the machinery replay anchors (MSSD 1980, NEP agencies, Canada Post 1981, the January 1982 reorganization, CSIS 1984, Turner and Mulroney 1984, privatizations, ACOA and WD, ISTC, Campbell 1993) as soft anchors (MACHINERY.md §8.4), and the historical budgets as NPC budget packages (BUDGET-ECONOMY.md §4.11).

---

## 9. §13 The AI game master

**E23. §13.1 Code and AI split.** Add rows: "Machinery: code owns routes, disruption, envelopes, W, regard, lever settings; the AI writes announcements, mandate-letter prose, ministers' complaints and columns (MACHINERY.md §10)." "Economy and budget: code owns every equation, score and footnote; the AI voices the governor, lobbyists and NPC ministers and judges the budget speech, which changes only how a budget is received (BUDGET-ECONOMY.md §8)."

**E24. §13.3 rubric weights by kind.** Add three kinds to the table:
- `budget_speech`: clarity .15, message .20, relevance .15, persuasion .25, audience_fit .15, authenticity .10 (whether the speech's claims match the fiscal plan); word band 600–1,500; claim lint in code first; an officials' draft at a fixed 0.5× (BUDGET-ECONOMY.md §4.7);
- `mandate_letter`: clarity .30, message .25, relevance .25, persuasion .10, audience_fit .10, authenticity 0 (MACHINERY.md §10.2);
- `machinery_announcement`: weights as for a press release (MACHINERY.md §10.2).

**E25. §13.3 context blocks.** Add the `MachineryContext` block (≤ 500 tokens) to `world_turn` and to `npc_turn` when a minister or the PM is in the thread (MACHINERY.md §10.1), and the economy state block (published releases only, never the true state) to `world_turn`.

**E26. §13.8 Cost.** Add: "A budget cycle costs about $1.50–2.50 for a Finance player (brief cards by default, at most 3 voiced consultations counted against the weekly allowance, the NPC speech inside budget night's `narrate`) and about $0.29 (one narrate) for everyone else (BUDGET-ECONOMY.md §8). Machinery orders cost one `narrate` at a swearing-in; NPC reactions and NPC mandate-letter prose are generated only when a player is involved (MACHINERY.md §10.2)."

---

## 10. §14 Server and architecture

**E27. Authoritative solve.** Add: "The economic model's authoritative quarterly solve runs only on the Worker, and stored state is rounded to 4 decimals at each quarter end, because `Math.exp` and `Math.pow` are not guaranteed bit-identical across JS engines. The client runs the same module with noise off for previews, labelled 'estimate' (BUDGET-ECONOMY.md §9)."

---

## 11. §15 UI and screens

**E28. Screens table.** Add rows:
- **Machinery** (PM; read-only for ministers and the press gallery): the wall chart of committees, posts and unit chips; the order tray with route, timing, disruption, balance, envelope, Policy line and press odds; list mode below 600 px; filters; starter orders (MACHINERY.md §9.1).
- **Cabinet table**: precedence, overlays, committees, balance, salary lines (MACHINERY.md §9.3).
- **Portfolio card** and **Unit dossier** (MACHINERY.md §9.4–9.5).
- **Budget Builder** (Finance, PM; reduced for critics and provincial treasurers): opens on the officials' draft; Minister's view with up to 5 signature measures; plain-language impact strip (jobs, pump price, a $50k mortgage renewal, three households, your riding, a headline); basis toggle; expert mode (BUDGET-ECONOMY.md §7.1).
- **Fiscal Monitor** (in-world: the Monthly Statement): year to date, financial requirements, the plan, measure tracker, Budget report cards, debt, transfers, credibility (BUDGET-ECONOMY.md §7.2).
- **Economy dashboard** in The Pulse, with the hands-off and "without your budget" lines and every number's footnote (BUDGET-ECONOMY.md §7.3).
- **Regulatory desk** (ministers) and **Cabinet envelope board** (BUDGET-ECONOMY.md §7.4).
- **Riding Economy card** on the riding office cork board (BUDGET-ECONOMY.md §6.1).
- **Canada Gazette** notices column in the Front page (MACHINERY.md §9.6).

**E29. Existing rows.** "The Desk": the Department bar shows cohesion as a hatched overlay below 90. "The Pulse": adds Cabinet balance and PS morale lines, and the economy headline row. "Cabinet": "Memoranda, envelopes, decisions" becomes "Memoranda, envelopes (once PEMS is adopted), decisions, the budget framework".

---

## 12. §16 Build plan

**E30. M0.** Add to the M0 list:
- `engine/econ.js` (the v1 equations of BUDGET-ECONOMY.md §2.4, with attribution), `bank.js`, `fiscal.js`, `measures.js`; `engine/machinery.js`, `levers.js`, `npc_pm.js`.
- Data: `fiscal-1979.json` (with the 1979/restated bridge and budgetary/non-budgetary split), `world-1979-1984.json`, `world-forecast-vintages.json`, `levers-1979.json` (one file shared by both companions, 32 levers), `measures.json`, `lobbies.json`, `riding-economy-1979.json`, the machinery-1979.json extensions (about 6–8 days with kind-level templates), `mandarins-1979.json`, `machinery-names.json`, `machinery-anchors.json`.
- The calibration gates of BUDGET-ECONOMY.md §10, including: no per-year fiscal plugs; F(t) computed from the budget; controls not a free lunch; stimulus at most 25% self-financing in 3 years; hands-off credibility 35–45 in 1984; the NEP capital-flight term. The machinery tests of MACHINERY.md §12.2.
- Add to the verification pass: the items in BUDGET-ECONOMY.md §12.3 and MACHINERY.md §13.1.

**E31. M1a.** Replace item 9 ("**The climax:** the December 1979 budget vote, whip by whip, with the SoCred deal levers.") with:

> 9. **The climax:** the Crosbie budget as an **NPC budget** run by the real engine (BUDGET-ECONOMY.md §4.7, §11.4): the Riding ask card, the caucus budget committee submission feeding caucus pressure, budget night as two mini-turns (Tuesday's speech and broadcast; then negotiate and commit until Thursday's vote), the riding exposure card, the whip's soft list and the Hold-out, and the SoCred deal's gas-tax term re-scored by `measures.js`. If the government falls, a closing "election called" chapter; if it survives, the alt-1980 epilogue on counterfactual B's economy.

Add to M1a: "The Economy card and the Economy dashboard (read-only); the Portfolio card for the scripted cabinet-memo demo; the PEMS card (NPC-decided). ◆ Gate: the 5-year mortgage rate reaches 18% in 1981Q3 in at least 80% of seeds before M1a ships (BUDGET-ECONOMY.md §10)."

**E32. M1b.** Add: "The 1980 campaign reads the economy (the economic vote and pocketbook terms); the Bouey reappointment card under the caretaker convention."

**E33. M2.** Add: "The player Finance builder (officials' draft, Minister's view, expert mode) and the full budget cycle for promoted players; spending asks from programme templates; lever changes riding in the budget with the holder's co-signature; the regulatory desk; the critic's alternative budget and costing attacks; the Budget report card. Machinery for promoted players: ministers' hours, unit crises, NPC-written mandate objectives, turf fights, unit bids; NPC PM shuffles move units; the 1980–81 machinery anchors; the Gazette column. ◆ If the owner agrees (§17 Q32): Scenario mode with 'Crosbie's budget, Oct–Dec 1979' and 'Clark's cabinet, 4 June 1979'."

**E34. M3.** Add: "Provincial fiscal blocks and the reduced builder for provincial treasurers; equalization (7-base simplification of the representative tax system, the personal-income override, the revenue guarantee) and EPF fights at First Ministers' Conferences; Cabinet balance and unit footprints feed federal-provincial temperature."

**E35. M7.** Add: "The player PM: the full Machinery screen with starter orders, transition planning, mandate letters (structured by default; prose judged for up to 3 a quarter), the Cabinet table, the deputy-minister shuffle, the Clerk adviser, renames with lint, judge and issue ownership; the fiscal framework and the Bank governor's approval; the 1982–93 machinery anchors."

**E36. M8.** Add: "Long-run privatization and the regional-agency anchors; legacy scoring ('Builder of the state' or 'Dismantler')."

---

## 13. §17 Open questions for the owner

Add these rows, continuing the numbering (32 onward if the table still ends at 31):

| # | Question | Recommended default |
|---|---|---|
| 32 | **Scenario mode.** §3.1 (owner answer 14) rules out starting as a minister or leader, and a career reaches Finance or the PMO only years in, so the Budget Builder and the Machinery screen would serve almost nobody before M7. Allow a separate, labelled **Scenario mode** outside the career, with no Legends credit: "Crosbie's budget, Oct–Dec 1979" and "Clark's cabinet, 4 June 1979"? | Yes, at M2, as a sandbox; the career's start modes stay exactly as settled. Needs the owner's explicit sign-off because it touches a settled decision. |
| 33 | **The budget builder's default.** Should the Minister's view (the officials' draft plus up to 5 signature measures) be the default for everyone, with the full seven-tab expert mode opt-in? | Yes. |
| 34 | **Issue ownership by title.** Should naming a post after an issue ("Minister of State (Housing)") make its holder the issue's named owner, with 1.5× credit and blame and +10% salience for 4 quarters? | Yes. |
| 35 | **How much economic power?** A government can move unemployment by about one point and inflation by one to three points over two years, at a price in the debt; it cannot abolish the 1981–82 recession. Right amount of agency? | As written; re-checked against the owner after the v1 rerun. |
| 36 | **Hands-off = the NPC historical track** (Crosbie defeated, the NEP, 6 and 5, the Lalonde budgets) rather than "no new policy after June 1979"? | Yes. |
| 37 | **The contested NEP cost.** Economists dispute the NEP's macro cost. Show the Crosbie-passes counterfactual as a range (deficit $4–9bn smaller, unemployment 0–0.6 lower) and run the midpoint by default? | Yes. |
| 38 | **PEMS as a decision.** Envelopes did not exist on 4 June 1979. Make adopting them a Clark decision card (default: adopted in autumn 1979)? | Yes. |
| 39 | **Strict legal realism in the machinery** (bills for legal departments, resolutions for policy ministries, ~3-week OICs) or a lighter director setting where every op is an OIC? | Strict by default; a lighter setting is a director option. |
| 40 | **Mandate letters.** They were confidential in this era. Allow a player PM to publish them, anachronistically, as a deliberate act that costs cabinet trust? | No by default; publication as a deliberate, costly act. |
| 41 | **Model depth and generated years.** Add an explicit investment and housing block before M2? Replay real world history (the 1986 oil collapse, 1987 crash, 1990–91 recession) through 1993, stochastic after? | Not before M2; replay through 1993. |

**Existing Q27 (journalist in the MVP).** Note that the budget lock-up story (BUDGET-ECONOMY.md §4.6) gives an NPC journalist a set piece in M1a and a player journalist one in M4.

---

## 14. Consistency checks after applying

- Every reference in DESIGN to "background economy" or "the player can only cushion" is gone.
- DESIGN's envelope text no longer implies PEMS existed in June 1979.
- DESIGN never says a PSRTDA order takes effect "this week"; the companions use about 3 weeks, or at swearing-in when staged in transition.
- DESIGN's M1a climax names the NPC budget engine, and its M2 names the player builder.
- The rubric table has `budget_speech`, `mandate_letter` and `machinery_announcement`.
- `data/levers-1979.json` is described as one shared file wherever DESIGN mentions it.
