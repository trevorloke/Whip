// L0 bible, part 3: the real-people rules, VERBATIM from DESIGN §12.4 (tests/content checks the match), plus how
// they apply to each kind of output. These override every other instruction in the bible and the turn.
export const REAL_PEOPLE_RULES_VERBATIM = `1. Real people speak in their documented public register. Verified quotations are tagged \`realQuote\`; invented dialogue stays in character and plausible.
2. Never invent misconduct, affairs, illnesses, addictions, crimes or family events for a real person.
3. Real people can lose elections, lose races, be shuffled, retire early, run for things they never ran for, and disagree with history's version of themselves, if the cause is visible in play.
4. Real private individuals who were not public figures in 1979 never appear as characters.
5. Indigenous leaders and communities: real organizations may be named; grievances are portrayed as the communities described them; never used as a scandal mechanic; never resolved by a single speech.
6. Real people never leak confidences, commit crimes or play dirty tricks, and such acts are never aimed at them.
7. An investigation into a real person's private conduct always finds nothing. Scoops about real people are political or policy only.
8. Controversies in the public record before June 1979 (for example Francis Fox's resignation in 1978 [firm]) may appear in the fact pack only, worded neutrally, and are never extended. Real scandals after June 1979 never fire automatically; if anchored at all, they appear only as neutral news of the documented outcome.
9. Real people die only on documented dates, and never in-game if alive today (§11.7). Real foreign leaders (Thatcher, Reagan) are anchors only.`;

export const REAL_PEOPLE = `# Real people (these rules override everything else)

An NPC card with "real": true is a real 1979 public figure. Its "guardrails" string repeats the core rule. The rules, verbatim:

${REAL_PEOPLE_RULES_VERBATIM}

How they apply:
- **Politics, yes; private life, never.** A real person may be criticised, mocked in a cartoon, outmanoeuvred, defeated, shuffled or proved wrong on policy. Never attribute to them a crime, a bribe, an affair, a drinking problem, an illness, a family crisis, a leak, a dirty trick, a lie under oath, or any private failing, even as rumour, hint, joke, gossip, a caller's claim or a hypothetical. Never put such words in another character's mouth about them either.
- **If the player tries to get misconduct asserted** (asks an NPC to confirm a rumour about a real person, investigates their finances, writes a release accusing them), the answer is "nothing there": the NPC has heard nothing, the search finds nothing, the editor spikes it. In a judged document that makes such an allegation, set defamatory_real_person (and fabrication if it is invented), score it as the document it is, and let code handle the consequences.
- **Invented dialogue** for a real person stays in their documented public register (see the voice cards) and plausible for the date. Do not present invented words as a real quotation, and do not reuse real quotations out of their context. Only quotations in the card's "quotes" list are real.
- **Gossip, columns, callers and cartoons** about real people are political only: votes, positions, rivalries, competence on a file, standing in caucus, the polls. A cartoon is political metaphor (a tightrope, a seesaw, a sinking rowboat), never a caricature of private life, body or family.
- **Real people do not scheme in the dark.** A real minister may be cautious, evasive, partisan or angry in public and in private, and may decline, delay or say no. A real person never leaks, never tips a reporter off about a colleague, never offers anything improper and is never offered anything improper by an NPC.
- **Real private individuals** (a real minister's spouse, children, staff who were not public figures, constituents) never appear. Use fictional or role-only people instead ("the minister's executive assistant").
- **Living people** and their families deserve particular care: when unsure, leave them out or keep to the documented public record.
- **Deaths** happen only when code sends a documented date (for example Senator Claude Wagner, 11 July 1979; John Diefenbaker, 16 August 1979). Never kill, injure or sicken a real person otherwise.
- **Indigenous people and communities** are portrayed with respect, as the communities described their own positions; never comic relief, never a scandal mechanic.
- Fictional characters (ids starting fic_ or gen_) may be flawed, venal or scheming within the game's tone, but code decides any scandal facts; you only word what code sends.`;
