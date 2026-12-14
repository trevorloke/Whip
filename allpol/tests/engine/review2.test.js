// The second review of the gap work (7 Dec): what two independent reviewers found still open, pinned down.
// Positions see only what is theirs; no riding means no riding; a by-election agrees with itself; leaders who step
// down stay down; the world's files open and close with the game; the budget of another government is its own;
// Question Period, position work and coverage are varied; interviews give quotations; the dead are reported.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { game, getWorld, playTo, text } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { isSitting } from '../../engine/time.js';
import { issueLive } from '../../engine/issues.js';
import { linesFor, roleLines } from '../../engine/issuemeta.js';
import { ministersNow, ministerFor } from '../../engine/ministry.js';
import { openRace } from '../../engine/continuity.js';
import { staleNames } from '../../engine/history.js';
import { deskAnswer } from '../../engine/askgm.js';

async function as(position, extra = {}, opts = {}) {
  const world = await getWorld();
  const base = applyArchetype(world, 'pc_peterborough_teacher');
  const own = world.ridings.find((r) => r.winner1979 === 'PC' && !r.locked && r.mpNpcId);
  const pos = position === 'mp' ? {} : position === 'candidate' ? { position, ridingId: own.id } : position === 'media' ? { position, outlet: 'O-globe', ridingId: null, ridingDeferred: true } : { position, ridingId: null, ridingDeferred: true };
  const g = await newGame(world, { ...base, ...pos, ...extra }, { seed: opts.seed ?? 21, gmMode: 'desk', store: memoryStore(), settings: { turnWeeks: 1 } });
  g.noAutosave = true;
  return g;
}
const allText = (x, out = []) => { if (typeof x === 'string') out.push(x); else if (Array.isArray(x)) x.forEach((y) => allText(y, out)); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) if (k !== 'look') allText(v, out); return out; };

test('positions see only what is theirs: no door, whip, caucus diary, LA or deal menus for a reporter; no riding people without a riding', async () => {
  const g = await as('media');
  const p = g.state.player;
  // the caucus ladder is a member's; a reporter's door is on the paper's own ladder (careers batch 6)
  assert.equal(g.view('career').nextDoor.post, 'columnist', 'a reporter\'s next door is a column');
  assert.ok(!g.view('career').nextDoor.ladder.some((r) => /caucus|committee|secretary/i.test(r.label)));
  assert.ok(!g.view('career').bars.some((b) => /Whip|Caucus|Riding|Constituents|Donors|Leader/.test(b.label)), 'a reporter has no patrons in a party');
  assert.ok(g.view('desk').bars.find((b) => b.id === 'party').none);
  assert.ok(!g.view('desk').bars.find((b) => b.id === 'purse').parts.some((x) => /Riding|Donors/.test(x.label)));
  assert.ok(!g.state.inbox.slips.some((s) => s.kind === 'hire'), 'no legislative assistant to hire');
  assert.deepEqual(Object.keys(p.people).filter((k) => p.people[k]), [], 'nobody at home');
  assert.equal(p.association.presidentNpcId, null);
  for (let i = 0; i < 10; i++) { await g.endWeek(); g.nextWeek(); }
  const seen = allText([g.view('intray'), g.view('desk').stateBlock, g.view('career').objectives, g.office().questOffers]).join(' ');
  assert.doesNotMatch(seen, /riding association|constituency office|riding executive|your riding|local paper|Ottawa Centre/i);
  assert.ok(g.state.hand.every((h) => !/passport|pension|immigration|committee|whip|colleague/.test(h.cardId)), 'no casework or House cards for a reporter');
  assert.ok(g.state.inbox.slips.every((s) => !/riding executive|donor list|attendance/.test(`${s.subject} ${s.text}`)));
  // a lobbyist and an organiser with no riding: the same at home, and a press conference is paid out of pocket
  const o = await as('organiser');
  const riding0 = o.state.player.money.riding;
  const r = o.holdAppearance('press_conference', { topic: 'jobs' });
  if (r.ok) assert.equal(o.state.player.money.riding, riding0, 'nothing is charged to a riding account that does not exist');
  assert.match(deskAnswer(o.state, o.world, 'How am I doing in my riding?').join(' '), /have not chosen a riding/);
  // the people of a riding arrive when one is chosen
  const target = o.world.ridings.find((x) => x.winner1979 === 'LIB' && x.prov === 'NS');
  assert.equal(o.chooseRiding(target.id).ok, true);
  assert.ok(o.state.player.people.president && o.state.player.people.local_editor, 'the association and the weekly come with the riding');
});

test('phone slips say something once: a subject, and a message written from the game', async () => {
  const g = await game({ seed: 3 });
  const seen = new Map();
  await playTo(g, 16, async (gg) => { for (const s of gg.state.inbox.slips.filter((x) => x.kind === 'opener')) seen.set(s.id, s); });
  const slips = [...seen.values()];
  assert.ok(slips.length >= 5, `${slips.length} slips`);
  assert.ok(new Set(slips.map((s) => s.text)).size >= Math.min(slips.length, 5), 'the messages differ');
  for (const s of slips) {
    assert.match(s.subject, /^[A-Z]/, `a subject that stands alone: ${s.subject}`);
    assert.ok(s.text.length > 40 && /[.?!]$/.test(s.text.trim()), s.text);
    assert.ok(!s.text.toLowerCase().includes(`${s.subject.toLowerCase()}. ${s.subject.toLowerCase()}`));
    assert.doesNotMatch(`${s.subject} ${s.text}`, /^(has|sounds|checks|calls|wants|worries) /, 'never a predicate without its subject');
  }
});

test('a by-election agrees with itself: the candidate named before the vote is on the ballot and in the headline; only parties that ran are advised', async () => {
  const g = await game({ seed: 21 });
  const pa = g.world.ridings.find((r) => r.name === 'Prince Albert');
  await playTo(g, 24);
  const before = g.candidates([pa.id]);
  assert.ok(before.some((c) => c.name === 'Stan Hovdebo' && c.party === 'NDP'), 'the party\'s real candidate is its standing candidate');
  assert.ok(!before.some((c) => c.party === 'SC'), 'a party with no vote in the riding fields nobody');
  await playTo(g, 26);
  const rep = g.state.elections.find((e) => e.kind === 'by' && e.ridingId === pa.id);
  const win = rep.ballot[0];
  assert.ok(rep.headline.includes(win.name), `${rep.headline} / ${win.name}`);
  assert.equal(g.state.ridings[pa.id].mp, win.id, 'the winner on the ballot is the member');
  assert.deepEqual(Object.keys(rep.debrief).sort(), rep.ballot.map((b) => b.party).filter((k) => k !== 'OTH').sort());
  assert.equal(new Set(Object.values(rep.debrief).map((d) => d.advice)).size, Object.keys(rep.debrief).length, 'each party its own advice');
  assert.doesNotMatch(`${rep.headline} ${rep.reading}`, /\(LIB\)|\(OTH\)|Conservatives government/);
  // the beaten can be found by name and met; a note in the House is not offered to someone outside it
  const loser = rep.ballot[1];
  const found = g.findPeople(loser.name.split(' ').slice(-1)[0]);
  assert.ok(found.some((x) => x.name === loser.name), 'a defeated candidate is in the people search');
  const id = g.resolvePerson(found.find((x) => x.name === loser.name).id);
  assert.ok(id && g.state.generated[id]);
  assert.ok(!g.channelsFor(id).includes('note'));
});

test('a leader who steps down stays down: never a contender again, never in a successor\'s cabinet', async () => {
  const g = await game({ seed: 232 });
  const s = g.state, w = g.world;
  const trudeau = w.partyLeaders.LIB;
  const r1 = openRace(s, w, 'LIB', { cause: 'resignation' });
  assert.ok(!r1.candidates.some((c) => c.id === trudeau));
  const winner = r1.candidates[0].id;
  r1.status = 'decided'; r1.winner = winner; s.parties.LIB.leaderId = winner; s.parties.LIB.leaderSince = s.week;
  assert.ok(s.parties.LIB.formerLeaders.includes(trudeau));
  s.government = { ...s.government, party: 'LIB', pm: winner, since: s.date };
  const mins = ministersNow(s, w);
  assert.ok(!mins.some((m) => m.npcId === trudeau), 'a former leader does not serve under the successor');
  assert.notEqual(ministerFor(s, w, 'Finance')?.npcId, trudeau);
  s.week += 80;
  const r2 = openRace(s, w, 'LIB', { cause: 'review' });
  assert.ok(!r2.candidates.some((c) => c.id === trudeau || c.id === winner), 'neither former leader runs again');
  assert.ok(r2.candidates.filter((c) => s.generated[c.id]).length >= 3, 'later races belong to new faces');
});

test('the world\'s files open and close with the game, and every party speaks from its own side of the House', async () => {
  const g = await game({ seed: 11 });
  const s = g.state, w = g.world;
  const I = (id) => w.issueById[id];
  assert.ok(issueLive(s, I('referendum')) && !issueLive(s, I('constitution')));
  assert.ok(issueLive(s, I('petro_can')) && !issueLive(s, I('recession')));
  // Quebec has voted: the referendum is no longer a coming vote; the constitution takes its place
  s.flags.referendum_no = 58.2; s.date = '1980-05-26';
  assert.ok(!issueLive(s, I('referendum')) && issueLive(s, I('constitution')));
  assert.equal(staleNames(s, w, 'The referendum question takes shape'), true);
  assert.equal(staleNames(s, w, 'Rates, jobs and the regions\' share'), false);
  // another government: the Clark government's own files go with it, and the lines turn round
  assert.deepEqual(linesFor(I('inflation_rates'), 'PC', 'PC'), I('inflation_rates').lines.PC.gov);
  s.government = { ...s.government, party: 'LIB', pm: w.partyLeaders.LIB };
  assert.ok(!issueLive(s, I('petro_can')) && !issueLive(s, I('mortgage_deductibility')));
  assert.equal(staleNames(s, w, 'SELL PETRO-CAN!'), true);
  const rl = roleLines(I('inflation_rates'), 'LIB');
  assert.deepEqual(rl.LIB, I('inflation_rates').lines.LIB.gov); assert.deepEqual(rl.PC, I('inflation_rates').lines.PC.opp);
  assert.ok(Object.values(rl).flat().every((l) => !/Tory policies/.test(l)));
  // the later files arrive in their time, each with its words
  s.date = '1982-09-06';
  const live = w.issues.filter((i) => issueLive(s, i)).map((i) => i.id);
  for (const id of ['recession', 'deficit', 'crow_rate', 'wage_restraint', 'acid_rain', 'farm_debt']) assert.ok(live.includes(id), id);
  for (const id of ['boat_people', 'gas_tax', 'embassy', 'referendum', 'oil_pricing']) assert.ok(!live.includes(id), `${id} is closed by 1982`);
  for (const i of w.issues.filter((x) => x.lines)) { assert.ok(i.file && i.say && i.topic, i.id); if (/gov:PC/.test(i.needs || '') || i.id === 'gas_tax') continue; for (const k of ['PC', 'LIB']) assert.ok(linesFor(i, k, 'PC').length && linesFor(i, k, 'LIB').length, `${i.id}: ${k} has lines on both sides`); }
});

test('another government\'s budget is its own: no Crosbie, no 18 cents, in the headline, the body, the television or the teaser', async () => {
  const g = await game({ seed: 11 });
  await playTo(g, 27);
  g.state.parties.LIB.leaderId = 'npc_allan_maceachen'; (g.state.parties.LIB.formerLeaders ||= []).push('npc_pierre_trudeau');
  g.state.government = { ...g.state.government, party: 'LIB', pm: 'npc_allan_maceachen', since: g.state.date };
  const fin = ministerFor(g.state, g.world, 'Finance');
  assert.ok(fin && fin.npcId !== 'npc_john_crosbie');
  await g.endWeek();
  assert.doesNotMatch(String(g.view('wrap').teaser || g.state.lastWrap?.teaser || ''), /Crosbie/);
  g.nextWeek(); await g.endWeek();
  const f = g.state.press.feed[28];
  const t = allText(f).join('\n');
  assert.match(t, new RegExp(`${fin.name.split(' ').slice(-1)[0]} budget`));
  assert.doesNotMatch(t, /Crosbie|18[ -]cents?|Eighteen cents|mortgage-interest credit the Tories/i);
  const lead = f.pages.find((p) => p.lead.anchorId === 'S-1979-12-11-budget');
  if (lead?.lead.photo) assert.notEqual(lead.lead.photo.id, 'npc_john_crosbie');
});

test('Question Period over a long game: many sentences, few of them heard often, the player\'s result told in fresh words', async () => {
  const g = await game({ seed: 21 });
  const split = (t) => String(t || '').replace(/\([^)]*\)/g, ' ').replace(/^(A supplementary,? ?|Supplementary,? ?)?Mr\. Speaker[,.]?\s*/i, '').split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.split(/\s+/).length >= 5);
  const where = new Map(); const results = new Set(); let sit = 0;
  for (let n = 0; n < 120 && sit < 20; n++) {
    if (isSitting(g.world, g.week) && !g.state.flags.campaign) {
      const sc = g.live('qp');
      if (sc?.sitting && sc.turn?.options?.length) {
        sit++;
        results.add(g.liveAct('qp', sc.turn.options[sit % sc.turn.options.length].id).text);
        const seen = new Set(g.live('qp').exchanges.filter((x) => !x.mine).flatMap((x) => [...split(x.q), ...split(x.a)]));
        for (const s of seen) where.set(s, (where.get(s) || 0) + 1);
      }
    }
    await g.endWeek(); if (g.state.ending) break; g.nextWeek();
  }
  assert.ok(sit >= 18, `${sit} sittings`);
  const counts = [...where.values()];
  assert.ok(where.size >= 550, `${where.size} distinct sentences in ${sit} sittings`);
  assert.ok(counts.filter((n) => n >= 8).length <= 6, `${counts.filter((n) => n >= 8).length} sentences heard in eight or more of ${sit} sittings`);
  assert.ok(counts.filter((n) => n >= sit / 2 + 2).length === 0, 'nothing is heard in most sittings');
  assert.ok(results.size >= Math.min(12, sit * 0.6), `${results.size} different result texts in ${sit} turns`);
  assert.doesNotMatch([...where.keys()].join('\n'), /There are \d+(\.\d+)? per cent of Canadians|undefined|NaN/);
  assert.ok(JSON.stringify(g.state.live.said).length < 60000, 'the memory stays small');
});

test('an interview gives quotations: the answer is a position, the notebook keeps it, nothing is bargained', async () => {
  const g = await as('media', { name: 'Helen Sinclair', gender: 'f' });
  await playTo(g, 3);
  const src = g.office().press.sources;
  assert.match(src[0].note, /Prime Minister/); assert.ok(src.slice(0, 6).some((x) => /Broadbent/.test(x.name)), 'the leaders can be reached from the desk');
  let iv = null, who = null;
  for (const n of src) { iv = g.pressInterview(n.id, 'the mortgage interest credit'); if (iv.ok) { who = n; break; } }
  assert.ok(iv.ok);
  const opts = g.responseOptions(iv.threadId);
  assert.ok(opts.every((o) => !/Interview, on the record/.test(o.text)), 'reply starters never carry the thread\'s label');
  const r1 = await g.sendMessage(iv.threadId, opts[0].text);
  assert.ok(r1.noted && r1.noted.text.split(' ').length >= 6);
  assert.doesNotMatch(r1.noted.text, /^(You asked|On your question|I saw that you|Let me think|I'm with you)/i);
  assert.doesNotMatch(r1.reply || '', /helped me first|three letters|Interview, on the record/i);
  const r2 = await g.sendMessage(iv.threadId, opts[2].text);
  assert.notEqual(r2.noted?.text, r1.noted.text, 'a second question gets a second answer');
  assert.deepEqual(g.view(`thread:${iv.threadId}`).menus, [], 'no deal menus in an interview');
  assert.equal(g.state.player.promises.length, 0, 'asking a question promises nothing');
  const bg = await g.sendMessage(iv.threadId, opts[3].text);
  assert.equal(bg.noted.background, true);
  // the story runs in the reporter's own paper, under the reporter's own name, as it was filed
  const id = g.newDocument('news_story');
  const q = g.notebook().find((x) => !x.background);
  const body = `OTTAWA — ${who.name} set out a position on the mortgage interest credit this week that leaves little room for retreat.\n\n${q.line}\n\nThe government is six votes short of a majority, and the credit is one of the files on which the count is being made. Officials in the Finance Department would not say on Tuesday when legislation would be tabled, or what the measure would cost in its first full year.\n\nOpposition members said they would press the matter in Question Period for as long as the House sits.`;
  await g.submitDocument(id, { text: body, title: 'Mortgage credit: the lines harden' });
  await g.endWeek();
  const f = g.state.press.feed[g.week];
  const mine = f.pages.flatMap((p) => [p.lead, ...p.stories].map((s) => ({ s, p }))).find((x) => x.s.tag === 'player');
  assert.ok(mine, 'the story is in the paper');
  assert.equal(mine.p.outlet.id, 'O-globe');
  assert.equal(mine.s.byline?.id, g.state.player.id, 'under her own by-line');
  assert.ok(mine.s.body.length >= 3 && mine.s.body.join(' ').includes(q.text.slice(0, 40)), 'as she filed it, with the quotation');
  assert.doesNotMatch(allText(f.pages).join(' '), /Among those heard from was Helen Sinclair/);
});

test('position work is told many ways; the client pitched is the client signed; a lobbyist with room is approached', async () => {
  const g = await as('lobbyist');
  const firsts = new Set(), sents = new Map();
  let signedOk = true;
  for (let w = 0; w < 16; w++) {
    for (const id of ['lob_brief', 'lob_reception', 'lob_client']) {
      const before = (g.state.player.office?.book?.clients || []).map((c) => c.name);
      const r = g.doWork(id, {});
      if (!r.ok) continue;
      if (id === 'lob_brief') firsts.add(r.narration.split(/(?<=[.!?])\s+/)[0].replace(/\d+/g, '#'));
      for (const s of r.narration.split(/(?<=[.!?])\s+/).filter((x) => x.split(' ').length >= 6 && !/^What moved|^Nothing moved/.test(x))) sents.set(s.replace(/\d+(\.\d+)?/g, '#'), (sents.get(s.replace(/\d+(\.\d+)?/g, '#')) || 0) + 1);
      if (id === 'lob_client' && /They signed before the coffee came/.test(r.narration)) {
        const now = g.state.player.office.book.clients.filter((c) => c.status === 'active').map((c) => c.name);
        const fresh = now.find((n) => !before.includes(n)) || now[now.length - 1];
        if (!r.narration.toLowerCase().includes(String(fresh).toLowerCase().replace(/^the /, ''))) signedOk = false;
      }
      assert.doesNotMatch(r.narration, /s's\b|undefined|NaN/);
    }
    await g.endWeek(); g.nextWeek();
  }
  assert.ok(firsts.size >= 4, `${firsts.size} different openings for one kind of work`);
  assert.ok(sents.size >= 110, `${sents.size} distinct sentences`);
  assert.ok(signedOk, 'the firm that signs is the firm that was pitched');
  // an empty book does not stay empty
  const h = await as('lobbyist', {}, { seed: 5 });
  for (const c of h.state.player.office?.book?.clients || []) { c.status = 'delivered'; c.doneWeek = h.week; }
  h.office();
  let got = false;
  for (let w = 0; w < 5 && !got; w++) { await h.endWeek(); h.nextWeek(); got = h.state.player.office.book.clients.some((c) => c.status === 'active'); }
  assert.ok(got, 'a prospect walks in within a few weeks');
  assert.ok(h.state.inbox.slips.some((s) => /new client/i.test(s.subject)), 'and the desk says so');
});

test('the dead are reported, and remembered as they were: tributes fit the record, nobody is friend and enemy both', async () => {
  const g = await game({ seed: 11 });
  await playTo(g, 7);
  const p = g.state.player;
  p.meters.caucus = 5; p.meters.leader.loyalty = 10;
  // a rival who has become a friend is a friend
  const rival = p.rivals[0];
  if (rival) { g.state.npcs[rival].rel = { ...(g.state.npcs[rival].rel || {}), memory: [{ week: 3, what: 'stood by you', effect: 40 }], lastContact: 3 }; g.state.npcs[rival].regard = 60; }
  const old = p.name;
  g.endCharacter('death');
  const ob = g.state.ending.obituary;
  const boss = ob.tributes[0];
  assert.doesNotMatch(boss.text, /relied on/, 'the leader does not claim to have relied on a member who sat apart');
  const names = ob.paragraphs.join(' ');
  const m = /counted (.+?) among (?:his|her|their) friends(?:, and never made peace with (.+?))?\./.exec(names);
  if (m && m[2]) for (const n of m[2].split(/, | and /)) assert.ok(!m[1].includes(n.trim()), `${n} is not both friend and enemy`);
  if (ob.paragraphs.some((x) => /is the one people quote: "/.test(x))) assert.match(ob.paragraphs.find((x) => /is the one people quote/.test(x)), /quote: "[A-Z].{20,}[.!?…]"/, 'a whole sentence, not a fragment');
  const world = await getWorld();
  await g.succeed({ ...applyArchetype(world, 'pc_peterborough_teacher'), name: 'Marguerite Lachance', position: 'organiser', ridingId: null, ridingDeferred: true });
  await g.endWeek();
  const f = g.state.press.feed[g.week];
  const story = f.pages.flatMap((pg) => [pg.lead, ...pg.stories]).find((s) => (s.headline || '').includes(old.split(' ').slice(-1)[0]));
  assert.ok(story, 'the papers carry the death the week after');
  assert.doesNotMatch(story.body.join(' '), /applauded|seating plan/, 'an obituary, not a political story');
  assert.ok(story.body.length >= 3);
});

test('the desk quotes whole sentences and reads a reporter as an editor would', async () => {
  const g = await as('media');
  const id = g.newDocument('news_story');
  const res = await g.submitDocument(id, { text: `OTTAWA — The government will not say when it means to settle the price of oil with Alberta. Officials said on Tuesday that talks continue. ${text(60)}`, title: 'Oil talks drag on' });
  const all = [res.weakest, res.strongest, ...(res.advice || [])].join(' ');
  assert.doesNotMatch(all, /local name is what gets the piece into the weekly|party's line is missing|Name [A-Z][a-z]+ and one person/);
  assert.ok(!res.quotable || (res.quotable.split(' ').length >= 5 && !/^OTTAWA\.?$/.test(res.quotable)), String(res.quotable));
  assert.doesNotMatch(all, /""|“"/);
});
