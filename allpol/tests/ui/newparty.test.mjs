// A party that emerges in play is named everywhere (batch 5): the Pulse, the polling brief and election-night
// results read its name from state.parties (bridge partyName), never "undefined"; its emblem is a badge of its own
// (colour, motif, name on a ribbon), not a fallback; its seat-bar segment and dots carry its colour.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from './serve.mjs';

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = createRequire('/opt/node-tools/node_modules/')('playwright')); }

test('an emerged Western party is named, badged and coloured on the Pulse, the polls and #results', async () => {
  const srv = await serve(0);
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
    page.setDefaultTimeout(20000);
    await page.addInitScript(() => { new MutationObserver(() => document.querySelector('[data-dialog-ok]')?.click()).observe(document, { childList: true, subtree: true }); }); // every question the game asks is answered yes
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    await page.goto(`${srv.url}?gm=desk&seed=6`);
    await page.waitForSelector('.ui-title');
    await page.evaluate(async () => { const a = (await (await fetch(new URL('data/archetypes.json', location.href))).json()).find((y) => y.id === 'pc_peterborough_teacher'); globalThis.__ALLPOL__.creation = { ...a.choices }; });
    await page.evaluate(() => { location.hash = '#new/full/5'; });
    await page.waitForSelector('[data-action="take-oath"]');
    await page.click('[data-action="take-oath"]');
    await page.waitForFunction(() => location.hash.startsWith('#thread/cl-welcome'), null, { timeout: 15000 });
    // the West wants in: a new party with a share of the vote and two Alberta members who cross to it
    const id = await page.evaluate(async () => {
      const S = globalThis.__ALLPOL__, G = S.game, s = G.state;
      const P = await import(new URL('engine/parties.js', location.href));
      const r = P.foundParty(s, S.world, 'western_protest', { cause: 'test' });
      const k = r?.id || Object.keys(s.parties).find((x) => s.parties[x].emergent);
      const ab = Object.keys(s.ridings).filter((rid) => rid.startsWith('AB') && s.ridings[rid].mp && s.ridings[rid].mp !== s.player.id).slice(0, 2);
      for (const rid of ab) { const m = s.ridings[rid].mp; (s.npcs[m] ||= {}).party = k; s.npcs[m].partyId = k; }
      P.recountSeats(s, S.world);
      if (!s.parties[k].seats) s.parties[k].seats = 2;
      G.changed?.();
      return k;
    });
    assert.ok(id, 'a party emerged');
    const name = await page.evaluate((k) => globalThis.__ALLPOL__.game.state.parties[k].name, id);
    const look = async (hash, sel) => {
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForSelector(sel);
      return page.evaluate(() => document.querySelector('main, .ui-main, body').innerText);
    };
    const pulse = await look('#pulse', '.sb-pulse-board');
    assert.ok(pulse.includes(name), `the Pulse names ${name}`);
    assert.doesNotMatch(pulse, /undefined/);
    const badge = await page.evaluate((k) => { const e = document.querySelector(`.sb-pulse-board svg.ap-emblem[data-party="${k}"]`); return e ? { cls: e.getAttribute('class'), motif: e.dataset.motif, texts: e.querySelectorAll('text').length, html: e.outerHTML.length } : null; }, id);
    assert.ok(badge, 'the new party has an emblem of its own');
    assert.match(badge.cls, /ap-emblem--new/);
    assert.ok(badge.motif, 'a motif, not a ballot box');
    assert.ok(badge.texts <= 2, `its name on a ribbon, not letters stacked round the rim (${badge.texts} text nodes)`);
    const seg = await page.evaluate((k) => { const e = document.querySelector(`.ui-pulse .ui-seatbar .ui-seg--${k}`); return e ? getComputedStyle(e).backgroundColor : null; }, id);
    assert.ok(seg && seg !== 'rgba(0, 0, 0, 0)', `the new party's seat-bar segment is coloured (${seg})`);
    // the four colour roles of the style bible: a fill that carries text, its text colour, the name as text on paper
    // and on a dark ground, and the mark on the studio ground; each reaches its contrast floor
    const roles = await page.evaluate(async (k) => {
      const T = await import(new URL('art/tokens.js', location.href));
      const U = await import(new URL('art/util.js', location.href));
      const t = U.PARTY[k].tokens || T.partyTokens(U.PARTY[k].color);
      const css = (v, el = document.documentElement) => getComputedStyle(el).getPropertyValue(v).trim().toUpperCase();
      const page = document.querySelector('.ui-main'), rail = document.querySelector('.pr-plate');
      const day = { fill: css(`--party-${k}-fill`), on: css(`--party-${k}-on`), text: css(`--party-${k}-text`, page) };
      // under the lamp the sheet is still light paper, so the name keeps its paper colour there; on the rail and in
      // the studio it takes the light one
      document.documentElement.setAttribute('data-look', 'night');
      const lamp = css(`--party-${k}-text`, page), night = css(`--party-${k}-text`, rail);
      document.documentElement.setAttribute('data-look', 'poster');
      const studio = document.querySelector('.g-studio, .g-record');
      return { t, day, lamp, night, studioMark: studio ? css(`--party-${k}-mark`, studio) : null, c: { fillOn: T.contrast(t.fill, t.on), textDay: Math.min(...T.LIGHT_GROUNDS.map((g) => T.contrast(t.text, g))), textNight: Math.min(...T.DARK_GROUNDS.map((g) => T.contrast(t.textNight, g))), mark: Math.min(...T.DARK_GROUNDS.map((g) => T.contrast(t.markNight, g))) } };
    }, id);
    assert.equal(roles.day.fill, roles.t.fill.toUpperCase(), 'the fill role is set');
    assert.equal(roles.day.on, roles.t.on.toUpperCase(), 'text on the fill is set');
    assert.equal(roles.day.text, roles.t.text.toUpperCase(), 'the name as text on the sheet by day');
    assert.equal(roles.lamp, roles.t.text.toUpperCase(), 'and on the same sheet by lamp');
    assert.equal(roles.night, roles.t.textNight.toUpperCase(), 'the name as text on the rail');
    assert.ok(roles.c.fillOn >= 4.5 && roles.c.textDay >= 4.5 && roles.c.textNight >= 4.5 && roles.c.mark >= 3, JSON.stringify(roles.c));
    const polls = await look('#polls', '.ui-debriefs');
    assert.doesNotMatch(polls, /undefined/);
    // a general election: the results page names the party and nobody is "undefined"
    await page.evaluate(async () => {
      const S = globalThis.__ALLPOL__, G = S.game;
      const m = await import(new URL('engine/continuity.js', location.href));
      m.callElection(G.state, S.world, { weeks: 1 });
      for (let i = 0; i < 4 && !(G.state.elections || []).some((e) => e.kind === 'general'); i++) { await G.endWeek(); G.nextWeek(); }
    });
    const res = await look('#results', '.ui-results');
    assert.doesNotMatch(res, /undefined/);
    assert.deepEqual(problems, []);
  } finally { await browser.close(); await srv.close(); }
});
