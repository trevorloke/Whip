// The matters of the people who come to the desk, and the words of the two December fortnights (batch S3): every line can
// be said aloud for a man and for a woman, every step leads somewhere, and nobody real wants anything, sells anything or
// is at fault. tools/content/matters-sheet.mjs prints what is tested here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { load, fill, count, wordsFor, outcome, ANSWERS, decemberAsk, comesBack, reading } from '../../tools/content/matters-sheet.mjs';

const D = load(), { index, matters, things, december: M, byId } = D;
const read = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8'));
const FILL = { ...M.fill, day: 'Thursday', Day: 'Thursday' };
const MAN = { ...FILL, ...wordsFor('m', 'Mr. Lunn') }, WOMAN = { ...FILL, ...wordsFor('f', 'Mrs. Lunn') };
const steps = matters.flatMap((m) => m.steps.map((s) => ({ m, s, at: `${m.id}.${s.id}` })));
/** Every string under a value, with where it was. */
const strings = (x, at = '') => (typeof x === 'string' ? [[at, x]] : x && typeof x === 'object' ? Object.entries(x).flatMap(([k, v]) => (k === 'about' || k === 'members_about' ? [] : strings(v, `${at}.${k}`))) : []);
const saidIn = (s) => [...s.says, ...(s.word.due?.says || [])];
const toldIn = (s) => [...ANSWERS.map((k) => s[k]).map((a) => [a, outcome(a, MAN)]).map(([, t]) => t), ...['good', 'flat', 'missed'].filter((k) => s[k]).map((k) => fill(s[k], MAN)), ...(s.word.due ? ['kept', 'later', 'broken'].map((k) => fill(s.word.due[k], MAN)) : [])];

test('the index names every file, and every file holds a list of matters of its own claim', () => {
  const there = readdirSync(new URL('../../data/matters/', import.meta.url)).filter((f) => f.endsWith('.json')).sort();
  assert.deepEqual([...index.files, index.things, index.december, 'index.json'].sort(), there);
  assert.equal(new Set(matters.map((m) => m.id)).size, matters.length, 'an id is used once');
  for (const m of matters) assert.equal(`${m.claim}.json`, m.file, `${m.id} lies in the file of its claim`);
});

test('a matter has the form of Appendix 4: who it is, what he holds, four to six steps, and an echo', () => {
  for (const m of matters) {
    assert.ok(m.fits && typeof m.fits === 'object', m.id);
    assert.ok(m.who.does && m.who.manner && m.who.ages.length === 2 && 'sex' in m.who, `${m.id}: who`);
    assert.ok(['dry', 'blunt', 'warm', 'formal', 'sly', 'tired', 'funny', 'preaching'].includes(m.who.manner), `${m.id}: ${m.who.manner}`);
    assert.ok(m.holds.says, `${m.id}: what he holds, in words`);
    assert.ok(m.steps.length >= 4 && m.steps.length <= 6, `${m.id}: ${m.steps.length} steps`);
    assert.ok(m.echo.says && m.echo.after[0] < m.echo.after[1] && m.echo.by, `${m.id}: the echo`);
    assert.equal(new Set(m.steps.map((s) => s.id)).size, m.steps.length);
    for (const s of m.steps) {
      const at = `${m.id}.${s.id}`;
      assert.ok(['short', 'half', 'long', 'days', 'evenings'].includes(s.size), `${at}: size ${s.size}`);
      assert.ok(['home', 'hill', 'away'].includes(s.place), `${at}: place ${s.place}`);
      assert.equal(s.says.length, 3, `${at}: three openings`);
      for (const k of ['wants', 'gives', 'loses']) assert.ok(s[k], `${at}: ${k}`);
      for (const k of ANSWERS) {
        assert.ok(s[k]?.did, `${at}: what follows from ${k}`);
        assert.ok(s[k].to === null || m.steps.some((x) => x.id === s[k].to), `${at}: ${k} leads to ${s[k].to}`);
        if (s[k].because) assert.doesNotMatch(s[k].because, /^because|\.$/, `${at}: because is only what the player did`);
      }
      if (s.day) for (const k of ['good', 'flat', 'missed']) assert.ok(s[k], `${at}: a marked day that went ${k}`);
      if (s.thing) { assert.ok(things[s.thing], `${at}: ${s.thing}`); assert.ok(things[s.thing].both, 'and what it looks like when two were told yes'); assert.ok(s.side, `${at}: for whom`); }
    }
    // every step but the first is reached by some answer
    const reached = new Set(m.steps.flatMap((s) => ANSWERS.map((k) => s[k].to)));
    for (const s of m.steps.slice(1)) assert.ok(reached.has(s.id), `${m.id}.${s.id} is never reached`);
  }
});

test('no opening is over sixteen words, no outcome over twenty-five, and no want over twenty-two', () => {
  for (const w of [MAN, WOMAN]) for (const { s, at } of steps) {
    for (const l of saidIn(s)) assert.ok(count(fill(l, w)) <= 16, `${at}, ${count(fill(l, w))} words: ${fill(l, w)}`);
    for (const l of toldIn(s)) assert.ok(count(l) <= 25, `${at}, ${count(l)} words: ${l}`);
    assert.ok(count(fill(s.wants, w)) <= 22, `${at}: ${s.wants}`);
    assert.ok(count(fill(s.gives, w)) <= 18, `${at}: ${s.gives}`);
    assert.ok(count(fill(s.loses, w)) <= 18, `${at}: ${s.loses}`);
  }
  for (const [at, l] of strings(M.members).filter(([k]) => !/\.(name|call|place|party|offer)/.test(k))) assert.ok(count(l) <= 20, `${at}: ${l}`);
});

test('every brace is known, and with the braces filled a line has none left, for a man and for a woman', () => {
  for (const [at, l] of matters.flatMap((m) => strings(m, m.id))) for (const [, k] of l.matchAll(/\{(\w+)\}/g)) assert.ok(index.braces.includes(k), `${at}: {${k}}`);
  for (const w of [MAN, WOMAN]) for (const { s, at } of steps) for (const l of [...saidIn(s), s.wants, s.gives, s.loses, ...toldIn(s)]) {
    const t = fill(l, w);
    assert.doesNotMatch(t, /[{}]/, `${at}: ${t}`);
    assert.doesNotMatch(t, /\bher (?:her|she)\b|\bhim (?:his|he)\b|undefined|  /, `${at}: ${t}`);
  }
  // a matter can be anybody's: he and she stand in braces, unless the line speaks of somebody else
  const ELSE = /Mrs\. Doyle|Mr\. Comeau|Our man|sick member|\{rival\}|oil man|the man|man who|A man|a man|One of ours|The man|patient|editor|father|mother|grandmother|boy|Ida|doctor|nurse|Two cards|two women|Nobody|yard|landlord|They|railway|new one|furious one|whip|You|I /;
  for (const { s, at } of steps) for (const l of [...saidIn(s), ...ANSWERS.map((k) => s[k].did), ...['good', 'flat', 'missed'].map((k) => s[k] || ''), s.wants, s.gives, s.loses]) {
    if (/(?<!\{)\b(he|him|his|He|His|she|her|She|Her)\b(?!\})/.test(l)) assert.match(l, ELSE, `${at}: who is he? ${l}`);
  }
});

test('no two lines are the same, and no two people open in the same way', () => {
  const said = steps.flatMap(({ s }) => saidIn(s)), told = steps.flatMap(({ s }) => toldIn(s));
  for (const list of [said, told, steps.map(({ s }) => s.wants), steps.map(({ s }) => s.loses)]) assert.equal(new Set(list).size, list.length, `twice: ${list.filter((x, i) => list.indexOf(x) !== i)}`);
  const three = (l) => l.toLowerCase().replace(/[^a-z' ]/g, '').split(' ').slice(0, 3).join(' '), n = {};
  for (const l of said) (n[three(l)] ||= []).push(l);
  for (const [k, v] of Object.entries(n)) assert.ok(v.length <= 2, `${v.length} openings begin "${k}": ${v.join(' / ')}`);
  // outcomes do not lean on one verb: "has put" may come a few times, never as a habit
  const verb = {};
  for (const { s } of steps) for (const k of ANSWERS) { const v = (s[k].did.match(/^\{Name\} (has \w+|\w+)/) || [])[1]; if (v) verb[v] = (verb[v] || 0) + 1; }
  for (const [v, c] of Object.entries(verb)) assert.ok(c <= steps.length * 4 * 0.05, `"{Name} ${v}" begins ${c} outcomes`);
});

test('a line speaks like a person of 1979: no game words, no figures of the player, no other history', () => {
  const all = [...matters.flatMap((m) => strings(m, m.id)), ...strings(M, 'december'), ...strings(things, 'things')].filter(([at]) => !/\.(kind|when|id|to|file)$/.test(at));
  for (const [at, l] of all) {
    assert.doesNotMatch(l, /\b(click|press the button|player|level up|score|points|turn \d|alternate|in our world|in reality|history will|timeline|NPC|AI|AI-|engine|save game)\b/, `${at}: ${l}`);
    assert.doesNotMatch(l, /\b(per cent likely|\d+%)/, `${at}: ${l}`);
    assert.doesNotMatch(l, /eighteen cents|18 cents|18¢/i, `${at}: nobody knows the budget before it is read: ${l}`);
    assert.doesNotMatch(l, /[‘’“”]|…|--/, `${at}: plain quotation marks, as in the rest of data/: ${l}`);
    assert.doesNotMatch(l, /\b(litre|kilomet|internet|e-?mail|cell ?phone|website)/i, `${at}: ${l}`);
  }
});

test('they speak like Canadians: one phones or calls, runs in an election, and has a leg in a cast', () => {
  const all = [...matters.flatMap((m) => strings(m, m.id)), ...strings(M, 'december'), ...strings(things, 'things'), ...strings(D.voices, 'voices')];
  // a bell, a telephone and an egg timer ring; a person does not ring a person
  const RINGS = /(?:bells?|timer|telephone|None of them is|coffee|put a) ring(?:s|ing)?\b|timer rang|timer keeps ringing|telephone rang|coffee rings/g;
  for (const [at, l] of all) {
    assert.doesNotMatch(l.replace(RINGS, ''), /\b(ring|rings|rang|rung|ringing)\b/i, `${at}: nobody in Saint John rings anybody: ${l}`);
    assert.doesNotMatch(l, /\b(I|You|We|They)'ve (a|an|no|nobody|some|two|another)\b/, `${at}: he has got it, or he has it: ${l}`);
    assert.doesNotMatch(l, /yearly meeting|(?:not|won't) stand(?: again)?\.|will not stand|in plaster|\byour lot\b|\bsums\b|, mind\.|\bfetch\b|in the wet\b/i, `${at}: ${l}`);
  }
});

test('a matter is never dealt where its words would be false: what a line takes for granted stands in "fits"', () => {
  const PROVINCES = ['Atlantic', 'Quebec', 'Ontario', 'Prairies', 'BC', 'North'], KINDS = ['port', 'fishery', 'shipyard'], winter = (f) => f.months?.length && f.months.every((x) => [11, 12, 1, 2, 3].includes(x));
  const NEEDS = [
    [/Digby|Lily Lake|west side/, (f) => f.ridings?.join() === 'Saint John', 'a place in Saint John'],
    [/shipyard|boatyard|yard gate|\bforeman\b/, (f) => f.kinds.length && f.kinds.every((k) => KINDS.includes(k)), 'a yard that builds boats'],
    [/oil man|oil truck/, (f) => winter(f) && f.regions.length && !f.regions.includes('Prairies'), 'a house that burns oil, in the winter'],
    [/sleet|snow|\bice\b|frozen|winter boat/, winter, 'the winter'],
    [/port report|first line of the port/, (f) => f.trades.join() === 'mp' && (f.kinds.includes('port') || f.ridings), 'a member of the committee, from a port'],
    [/over your office|in the riding|over my office/, (f) => !f.trades.includes('mayor'), 'an office in the riding, which a mayor has not'],
    [/other party|your party/, (f) => !f.trades.includes('mayor') && !f.trades.includes('business'), 'somebody who sits for a party'],
    [/school board|grade (two|nine)/, (f) => f.months?.length && !f.months.some((x) => [6, 7, 8].includes(x)), 'a school that is open'],
    [/MacDonalds/, (f) => f.regions.length && !f.regions.includes('Quebec'), 'a riding with MacDonalds in it'],
    [/\btides?\b|Halifax|Waterloo Street|forty-fives|south end/, (f) => f.ridings?.length, 'one town and no other'],
  ];
  for (const m of matters) {
    for (const r of m.fits.regions) assert.ok(PROVINCES.includes(r), `${m.id}: ${r} is no region of data/ridings-1979.json`);
    const said = [m.who.does, m.holds.says, m.echo.says, ...m.steps.flatMap((s) => [s.thing ? things[s.thing].name : '', ...strings(s)]).map((x) => (Array.isArray(x) ? x[1] : x))];
    for (const [re, ok, what] of NEEDS) for (const l of said) if (re.test(l)) assert.ok(ok(m.fits), `${m.id} needs ${what}, and "fits" does not ask for it: ${l}`);
  }
  // who comes from somewhere else says from where: his wharf and his gulls are not the player's
  assert.deepEqual(byId.ten_minutes.who.from, ['fishery']);
});

test('an echo can be said of a man or of a woman, and what two were told names what it is about', () => {
  for (const m of matters) for (const w of [MAN, WOMAN]) assert.doesNotMatch(fill(m.echo.says, w), /[{}]/, m.id);
  assert.match(fill(byId.five_names.echo.says, WOMAN), /the man she counted twice/);
  assert.doesNotMatch(byId.air_cushion.echo.says, /There's a man/, 'mufflers may be hers');
  for (const [k, t] of Object.entries(things)) assert.doesNotMatch(t.both, /^They\b|^Page one/, `${k}: who? ${t.both}`);
});

test('December: the oil lasts as long as the word does, and a member is offered what his answer thanks you for', () => {
  // ten days' oil on the 3rd, and the word falls due on the 28th: somebody has to have put some in
  assert.match(byId.oil_stick.steps[0].word.did, /half a tank/);
  // the ward keeps her from Saturday the 22nd for longer than to Christmas Day
  assert.doesNotMatch(byId.oil_stick.steps.find((x) => x.id === 'keys').word.did, /day\b/);
  // a member has one staffer in the riding and one on the Hill, and those are the two with the folders
  for (const c of Object.values(M.cast)) assert.doesNotMatch(c.does, /\bruns your office\b/, `${c.name}: ${c.does}`);
  for (const m of Object.values(M.members)) for (const k of m.wants) {
    const l = `${m.ask[k]} ${m.promise_away[k]} ${m.offer[k]}`;
    if (k === 'vote') assert.match(m.offer[k], /\bvote\b/, `${m.name} is promised a vote: ${l}`);
    if (k === 'seat') assert.match(m.offer[k], /\bseat\b/, `${m.name} is promised a seat: ${l}`);
  }
  // one of them has a son who has moved to Toronto, and others are sixty
  for (const l of M.kerr.next) assert.doesNotMatch(l, /children/, l);
});

test('a word falls due on a day of its own: the card names no other day beside it', () => {
  // Terry's word came due on a Friday, and his card still asked for "a Saturday"
  for (const m of matters) for (const s of m.steps) if (s.word.due) for (const k of ['wants', 'gives', 'loses']) assert.doesNotMatch(s[k], /\b(Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/, `${m.id}.${s.id}.${k}: ${s[k]}`);
});

test('the desk shows the first sentence of an opening: it is the one that nobody else could say', () => {
  const first = (l) => l.match(/^.*?(?<!\bMrs?|\bDr)[.?!](?=\s|$)/)[0], hook = { macisaac: /Doug Sorensen twice.*one short/, vail: /no member has ever read one/, crowell: /grandmother.*stove/ };
  for (const F of [M.fortnights.vote, M.fortnights.recess]) for (const a of F.asks) if (hook[a.who]) assert.match(first(a.says), hook[a.who], a.says);
  // and the four of a fortnight are not all three short sentences
  for (const [k, F] of Object.entries(M.fortnights)) assert.ok(F.asks.filter((a) => a.says.replace(/\b(Mrs?|Miss|Dr)\./g, '$1').split(/[.?!](?:\s|$)/).filter(Boolean).length > 2).length <= 1, `${k}: ${F.asks.map((a) => a.says).join(' / ')}`);
});

test('the people are invented: none has the name of a real member, candidate or minister, or of a leader', () => {
  const real = new Set([...read('npcs-mps.json'), ...read('npcs-core.json')].map((x) => x.name));
  for (const r of read('ridings-1979.json')) for (const k of ['winner1979Name', 'secondPlace1979Name']) if (r[k]) real.add(r[k]);
  const people = [...Object.values(M.cast), M.rival, ...Object.values(M.aides), ...Object.values(M.members), ...Object.values(M.ours), M.kerr];
  const LEADERS = /^(Clark|Trudeau|Broadbent|Roy|Hatfield|Davis|Lévesque|Levesque|Buchanan|MacLean|Peckford|Lyon|Blakeney|Lougheed|Bennett|Schreyer|Wagner|Stanfield|Diefenbaker)$/;
  for (const p of people) {
    assert.ok(!real.has(p.name), `${p.name} is somebody`);
    assert.doesNotMatch(p.name.split(' ').at(-1), LEADERS, p.name);
  }
  // no two of them can be taken for one another
  const last = people.map((p) => p.name.split(' ').slice(1).join(' ')), first = people.map((p) => p.name.split(' ')[0]);
  assert.equal(new Set(last).size, last.length, 'surnames'); assert.equal(new Set(first).size, first.length, `first names: ${first.filter((x, i) => first.indexOf(x) !== i)}`);
  assert.ok(last.filter((n) => /^Ma?c/.test(n)).length <= 2);
  // and no line names a real person at all, but for the town's own geography
  const lines = [...matters.flatMap((m) => strings(m, m.id)), ...strings(M, 'december')];
  for (const name of real) for (const [at, l] of lines) assert.ok(!l.includes(name), `${at} names ${name}: ${l}`);
});

test('December: four people for the vote with the deputy whip among them, six after it, and what they say is short', () => {
  const V = M.fortnights.vote, R = M.fortnights.recess, C = M.fortnights.campaign;
  assert.equal(V.asks.length, 4); assert.ok(V.asks.some((a) => a.who === 'macisaac' && a.evenings === 3));
  assert.equal(comesBack(D, { burry: 'yes', ernst: 'no', zinck: 'left' }).length + R.asks.length, 6);
  assert.equal(C.asks.length + comesBack(D, { burry: 'yes', ernst: 'no', zinck: 'left' }, true).length, 5);
  assert.ok([...C.asks.map((a) => a.who), ...M.returns.people.filter((p) => M.cast[p].side === 'home')].every((p) => M.cast[p].side === 'home'), 'only people from home come in a campaign');
  assert.ok(!R.asks.some((a) => a.who === 'macisaac'), 'the House is shut, and the whip wants nothing');
  // there is never time for all of them
  assert.ok(V.asks.reduce((s, a) => s + a.hours, 0) > V.open, 'the vote'); assert.ok(R.asks.reduce((s, a) => s + a.hours, 0) + 30 > R.open, 'the recess'); assert.ok(C.asks.reduce((s, a) => s + a.hours, 0) + 26 > C.open, 'the campaign');
  for (const [key, F] of Object.entries(M.fortnights)) for (const a of F.asks) {
    const x = decemberAsk(D, key, a);
    assert.ok(count(x.says) <= 16, x.says); assert.ok(count(x.wants) <= 22, x.wants);
    for (const k of ANSWERS) assert.ok(count(x.how[k]) <= 25, x.how[k]);
    assert.doesNotMatch(JSON.stringify([x.says, x.wants, x.gives, x.loses, x.how]), /[{}]\w|undefined/);
  }
});

test('December: the two evenings that two people want, the one thing that two sides want, and the way to one of the five', () => {
  for (const F of Object.values(M.fortnights)) {
    const by = {};
    for (const a of F.asks) if (a.day) (by[a.date] ||= []).push(a.who);
    const clash = Object.values(by).filter((x) => x.length === 2);
    assert.equal(clash.length, 1, JSON.stringify(by));
    if (F !== M.fortnights.campaign) assert.deepEqual(clash[0].map((p) => M.cast[p].side).sort(), ['home', 'work']);
  }
  const wanting = (t) => new Set(steps.filter(({ s }) => s.thing === t).map(({ m }) => m.id));
  for (const t of Object.keys(things)) assert.ok(wanting(t).size >= 2, `${t} is wanted from two sides`);
  const e = M.fortnights.vote.asks.find((a) => a.who === 'ernst');
  assert.ok(e.reaches.some((r) => M.members[r.member] && r.line && r.did) && e.reaches.some((r) => r.member === null), 'and a way when that name is not on the card');
});

test('December: whoever was answered comes back, whatever the answer was, and a word falls due', () => {
  for (const p of M.returns.people) {
    const a = M.fortnights.vote.asks.find((x) => x.who === p), s = byId[M.cast[p].matter].steps.find((x) => x.id === a.step);
    for (const k of ['yes', 'no', 'left']) { assert.ok(M.returns.asks[s[k].to], `${p} after ${k}: ${s[k].to}`); assert.equal(M.returns.asks[s[k].to].who, p); }
    assert.ok(s.word.due && M.returns.due[a.step], `${p}: the word falls due`);
  }
  for (const p of ['macisaac', ...M.returns.people]) for (const k of ANSWERS) assert.ok(M.slips[p][k], `${p}: a slip after ${k}`);
  const keyFor = (c) => D.matters.find((m) => m.id === c.matter);
  for (const c of Object.values(M.cast)) assert.ok(keyFor(c), c.name);
});

test('December: the names on the card are of three parties, want different things, and each has every line', () => {
  const list = Object.values(M.members);
  assert.ok(list.length >= 5); assert.ok(new Set(list.map((m) => m.party)).size >= 3);
  assert.ok(new Set(list.map((m) => m.wants[0])).size >= 4, 'and they do not all want the same');
  for (const m of list) {
    for (const k of m.wants) for (const f of ['ask', 'promise_away', 'offer']) assert.ok(m[f][k], `${m.name}: ${f}.${k}`);
    for (const k of ['argue_yes', 'argue_no', 'promise_with', 'promise_hold', 'promise_near', 'promise_no', 'press_yes', 'press_no', 'door', 'heard']) assert.ok(m[k], `${m.name}: ${k}`);
    if (m.bar) assert.ok(m.bar_line && m[m.bar], `${m.name}: what he will not have done to him`);
    assert.ok(m.bells.with && m.bells.away && m.bells.against, m.name); assert.match(m.heard, /Kerr/);
  }
  const all = strings(M.members).filter(([k]) => !/\.(party|bar|sex|wants\.\d)$|place$/.test(k)).map(([, l]) => l);
  assert.equal(new Set(all).size, all.length, `twice: ${all.filter((x, i) => all.indexOf(x) !== i)}`);
});

test('December: the folders bet, the morning tells it, and somebody asks for the last time', () => {
  for (const F of Object.values(M.fortnights)) {
    assert.equal(F.folders.length, 2);
    for (const f of F.folders) for (const k of ['says', 'up', 'down', 'bet']) assert.ok(k === 'bet' ? f.bet.line && f.bet.right && f.bet.wrong : f[k], `${f.aide}: ${k}`);
  }
  assert.ok(M.fortnights.recess.asks.some((a) => a.last && a.going === 'Last time I ask.' && !/Last time/.test(a.says)));
  assert.ok(M.fortnights.vote.slips.some((s) => s.who === 'parsons'), 'and she warned you a fortnight before');
  for (const p of Object.keys(M.cast)) assert.match(M.morning.last_time[p], /^Last time I ask[.,]/, p);
  for (const o of ['stands', 'falls']) for (const k of ['result', 'changed', 'same', 'idle', 'your_vote']) assert.ok(M.morning.vote[o][k], `${o}.${k}`);
  for (const k of ['vote', 'recess', 'campaign']) assert.deepEqual(Object.keys(M.morning.stories[k].at(-1).when).filter((x) => x !== 'vote'), [], `${k}: the last story is always true`);
  assert.ok(['stands', 'falls'].every((v) => M.morning.stories.vote.some((s) => s.when.vote === v && Object.keys(s.when).length === 1)));
  for (const [k, l] of Object.entries(M.morning.losses)) if (k !== 'about') for (const x of ['line', 'because', 'back']) assert.ok(l[x], `${k}: ${x}`);
});

test('December: the dates are the dates of 1979', () => {
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  let n = 0;
  for (const [at, l] of strings(M, 'december')) for (const [, wd, d, mo, y] of l.matchAll(/\b(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday) (\d{1,2}) ([A-Z][a-z]+)(?: (\d{4}))?/g)) {
    if (!MONTHS.includes(mo)) continue;
    n += 1;
    assert.equal(new Date(Date.UTC(Number(y || 1979), MONTHS.indexOf(mo), Number(d))).toLocaleDateString('en-CA', { weekday: 'long', timeZone: 'UTC' }), wd, `${at}: ${l}`);
  }
  assert.ok(n >= 10, `${n} dates`);
});

test('the fortnight with the vote reads in 1,500 words with the count, and the others in 1,000; the desk in 250', () => {
  const v = reading(D, 'vote'), r = reading(D, 'recess'), c = reading(D, 'campaign');
  assert.ok(v.all <= 1500, JSON.stringify(v)); assert.ok(r.all <= 1000, JSON.stringify(r)); assert.ok(c.all <= 1000, JSON.stringify(c));
  for (const x of [v, r, c]) { assert.ok(x.desk <= 250, `the desk: ${x.desk}`); assert.ok(x.morning <= 250, `the morning: ${x.morning}`); }
});
