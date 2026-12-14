// Batch 8: a staff equivalent for every position: named people with a skill, morale and a focus, replaceable, and
// every written piece read by them before it goes out (needsStaffReview for all).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getWorld, ARCH } from './_helpers.js';
import { newGame, applyArchetype } from '../../engine/api.js';
import { memoryStore } from '../../engine/save.js';
import { needsStaffReview, POS_STAFF } from '../../engine/office.js';
import { aideTeam } from '../../engine/aides.js';

async function as(position, extra = {}) {
  const world = await getWorld();
  const choices = { ...applyArchetype(world, ARCH), position, ridingId: null, ridingDeferred: true, ...(position === 'media' ? { outlet: 'O-globe' } : {}), ...extra };
  const g = await newGame(world, choices, { seed: 5, gmMode: 'mock', store: memoryStore(), settings: { turnWeeks: 1 }, mockOptions: { desk: true } });
  g.noAutosave = true;
  return g;
}

test('every position outside the House has its staff, and every written piece goes past them', async () => {
  for (const position of Object.keys(POS_STAFF)) {
    const g = await as(position);
    const o = g.office();
    const keys = Object.keys(o.roles);
    assert.ok(keys.length >= 1, position);
    for (const k of keys) {
      const s = o.staff[k];
      assert.ok(s?.name && s.skill >= 1 && s.morale > 0 && o.roles[k].focuses[s.focus], `${position} ${k}: a named person with a skill, morale and a focus`);
    }
    // the aide who answers the mail is the first person on the staff page
    assert.equal(aideTeam(g.state, g.world).desk.name, o.staff.aide.name, `${position}: one aide, one name`);
    assert.ok(needsStaffReview(g.state, position === 'media' ? 'news_story' : 'press_release'), `${position}: written pieces are reviewed`);
  }
});

test('a mayor: the clerk replaced and refocused, and a release read by the clerk and the executive assistant', async () => {
  const g = await as('mayor', { presentPlace: 'Peterborough' });
  const o0 = g.office();
  assert.equal(o0.roles.aide.label, 'City clerk');
  assert.equal(o0.roles.second.label, 'Executive assistant');
  const focus = Object.keys(o0.roles.aide.focuses).find((f) => f !== o0.staff.aide.focus);
  assert.equal(g.staffFocus('aide', focus).ok, true);
  assert.equal(g.office().staff.aide.focus, focus);
  const old = o0.staff.aide.name;
  const apps = g.openHiring('aide').applicants;
  assert.equal(apps.length, 3);
  const pick = apps.find((a) => a.name !== old) || apps[0];
  assert.equal(g.hireStaff('aide', pick.id).ok, true);
  assert.equal(g.office().staff.aide.name, pick.name);
  assert.equal(aideTeam(g.state, g.world).desk.name, pick.name, 'the new clerk answers the mail');
  const id = g.newDocument('press_release');
  const rv = g.staffReview(id, 'Everyone in town will always remember this. We need help from the province now and we need it fast.');
  assert.deepEqual(rv.notes.map((n) => n.label), ['City clerk', 'Executive assistant']);
  assert.equal(rv.notes[0].name, pick.name);
  assert.ok(rv.notes[0].lines.some((l) => /by-law|Peterborough/.test(l)), rv.notes[0].lines.join(' / '));
  assert.equal(rv.ok, false);
  // let the assistant go: the review says who is missing
  assert.equal(g.fireStaff('second').ok, true);
  const rv2 = g.staffReview(id, 'Council passed the arena by-law tonight: $4 million for Peterborough, ward by ward.');
  assert.deepEqual(rv2.missing, ['executive assistant']);
  assert.equal(g.office().staff.second, null, 'a vacancy stays vacant until the mayor hires');
});
