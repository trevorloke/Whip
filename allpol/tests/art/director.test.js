// The director's choices (style bible 2, section 6.4; ui/kit/director.js), as plain functions: which photograph stands
// behind a scene, that no photograph of another season or hour is shown, and when rain or snow may be drawn. What it
// does on the page is in tests/ui/title.test.mjs. Plain node, with the art chain's real file index and with made ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SCENES } from '../../ui/kit/stage.js';
import { chainFor, titleChain, shotFor, resolve, fits, weatherFor, cameraOf, isDark, PULL, INDOORS } from '../../ui/kit/director.js';
import { setPlateManifest, setPlateFiles, plateInfo, plateFile, MORE_SLOTS } from '../../art/index.js';
import { PHASES, SEASONS, WEATHERS } from '../../ui/kit/clock.js';

const json = (p) => JSON.parse(readFileSync(new URL(`../../assets/${p}`, import.meta.url), 'utf8'));
const LIST = json('plates/manifest.json'), INDEX = json('gen/index.json');
const load = (index) => { const have = new Set(LIST.map((e) => e.id)); setPlateManifest([...MORE_SLOTS.filter((e) => !have.has(e.id)), ...LIST], { base: 'assets/' }); setPlateFiles(index); };
const only = (...ids) => load({ v: 1, files: Object.fromEntries(ids.map(([id, season, hour]) => [id, { files: { 640: `${id}.avif`, 1280: `${id}.avif`, 1920: `${id}.avif` }, w: 1920, h: 1080, focal: [0.5, 0.5], season, hour }])) });
const clocks = () => PHASES.flatMap((phase) => SEASONS.map((season) => ({ phase, season, weather: 'clear' })));

test('every scene has a chain of slots that exist, and the camera of each is one of the six', () => {
  load(INDEX);
  for (const name of SCENES) {
    assert.ok(['location', 'desk', 'tube', 'none'].includes(cameraOf(name)), name);
    for (const c of clocks()) for (const id of [...chainFor({ ...c, name }), ...titleChain(c)]) {
      assert.ok(plateInfo(id), `${name}: ${id} is a slot`);
    }
  }
  assert.deepEqual([PULL.focus, PULL.settle, PULL.fade], [400, 320, 400], 'the times of section 10');
});

test('no photograph of another season, and none of another hour, is ever put up: all scenes, all lights, the real files', () => {
  load(INDEX);
  let shown = 0;
  for (const name of SCENES) {
    if (name === 'title' || name === 'settings') continue;
    for (const c of clocks()) {
      const { id, cut } = shotFor({ ...c, name, route: 'x' });
      assert.equal(cut === 'none', !id, `${name}: a shot exactly when there is a photograph`);
      if (!id) continue;
      shown++;
      const f = plateFile(id);
      assert.ok(f, `${name}: ${id} is held`);
      assert.ok(!f.season || f.season === c.season, `${name} in ${c.season}: ${id} is ${f.season}`);
      // (a room with lamps of its own has no hour: the House is the House at an evening sitting; the wait is always at night)
      assert.ok(!f.hour || INDOORS.has(id) || name === 'wait' || isDark(f.hour) === isDark(c.phase), `${name} at ${c.phase}: ${id} is by ${f.hour}`);
      for (const weather of WEATHERS) {
        const wx = weatherFor(id, { ...c, weather });
        if (wx === 'snow') assert.equal(f.season, 'winter', `snow over ${id}`);
        if (wx) assert.equal(f.season, c.season, `${wx} over ${id}`);
        assert.ok(wx === null || wx === weather);
      }
    }
  }
  assert.ok(shown > 100, `${shown} scene and light pairs have a photograph`);
});

test('snow: never on a photograph tagged summer, whatever the clock says; only when the turn\'s weather asks for it', () => {
  only(['hill-summer', 'summer', 'day'], ['hill-winter', 'winter', 'dusk'], ['place-commons', null, null], ['hill-autumn', 'autumn', 'day']);
  for (const season of SEASONS) for (const phase of PHASES) assert.equal(weatherFor('hill-summer', { season, phase, weather: 'snow' }), null);
  assert.equal(weatherFor('hill-winter', { season: 'winter', phase: 'dusk', weather: 'snow' }), 'snow');
  assert.equal(weatherFor('hill-winter', { season: 'winter', phase: 'dusk', weather: 'clear' }), null);
  assert.equal(weatherFor('hill-winter', { season: 'summer', phase: 'dusk', weather: 'snow' }), null);
  assert.equal(weatherFor('place-commons', { season: 'winter', phase: 'dusk', weather: 'snow' }), null, 'never indoors');
  assert.equal(weatherFor('hill-autumn', { season: 'autumn', phase: 'morning', weather: 'rain' }), 'rain');
  assert.equal(weatherFor('hill-summer', { season: 'summer', phase: 'morning', weather: 'rain' }), null, 'never out of a blue sky');
  assert.equal(weatherFor(null, { season: 'winter', phase: 'dusk', weather: 'snow' }), null);
});

test('the Hill by day has a picture of its own in spring and in winter, and no snow falls out of a sunny sky', () => {
  only(['hill-summer', 'summer', 'day'], ['hill-spring', 'spring', 'day'], ['hill-winter', 'winter', 'dusk'], ['hill-winter-day', 'winter', 'day'], ['title-hill', 'summer', 'day'], ['title-hill-spring', 'spring', 'day'], ['place-centre-block', null, 'day'], ['place-peace-tower', null, 'day']);
  const hill = (phase, season) => shotFor({ name: 'hill', route: 'index', phase, season, weather: 'snow' }).id;
  assert.deepEqual([hill('morning', 'spring'), hill('afternoon', 'winter'), hill('dusk', 'winter'), hill('morning', 'autumn')], ['hill-spring', 'hill-winter-day', 'hill-winter', 'place-peace-tower'], 'autumn is not held here: its own fallback');
  assert.equal(weatherFor('hill-winter-day', { season: 'winter', phase: 'morning', weather: 'snow' }), null);
  assert.equal(shotFor({ name: 'title', route: 'title', phase: 'morning', season: 'spring', weather: 'clear' }).id, 'title-hill-spring');
});

test('the title: the season and the hour of the last save where there is such a photograph, else the summer lawn', () => {
  only(['title-hill', 'summer', 'day'], ['title-hill-winter', 'winter', 'dusk'], ['title-hill-night', null, 'night'], ['title-hill-autumn', 'autumn', 'day'], ['hill-dusk', null, 'dusk']);
  const at = (phase, season, more) => shotFor({ name: 'title', route: 'title', phase, season, weather: 'clear' }, more);
  assert.deepEqual(at('morning', 'summer'), { id: 'title-hill', camera: 'location', cut: 'full' });
  assert.equal(at('morning', 'winter').id, 'title-hill-winter');
  assert.equal(at('afternoon', 'autumn').id, 'title-hill-autumn');
  assert.equal(at('night', 'summer').id, 'title-hill-night');
  assert.equal(at('dusk', 'summer').id, 'title-hill-night', 'no dusk picture held: the night one');
  assert.equal(at('morning', 'spring').id, 'title-hill', 'no spring picture held: the summer lawn');
  // the Home menu of an open game keeps the photograph the player came from while it still fits the light
  assert.equal(at('dusk', 'summer', { now: 'hill-dusk', keep: true }).id, 'hill-dusk');
  assert.equal(at('morning', 'summer', { now: 'hill-dusk', keep: true }).id, 'title-hill');
  // the builder before a name is typed stands in the title's scene, under a strip
  assert.equal(shotFor({ name: 'title', route: 'new', phase: 'morning', season: 'summer' }).cut, 'strip');
});

test('a page may name its own slot first; a screen that is read has half a shot; Settings keeps the one before it', () => {
  only(['place-commons', null, null], ['place-centre-block', null, 'day'], ['hill-dusk', null, 'dusk'], ['room-mp-office', null, null], ['inst-rideau-hall', null, 'day']);
  const day = { phase: 'morning', season: 'summer' }, dusk = { phase: 'dusk', season: 'summer' };
  assert.deepEqual(shotFor({ ...day, name: 'board', route: 'board' }, { cue: 'place-commons' }), { id: 'place-commons', camera: 'location', cut: 'strip' });
  assert.equal(shotFor({ ...day, name: 'thread', route: 'thread' }, { cue: 'place-commons' }).cut, 'half');
  assert.equal(shotFor({ ...day, name: 'board', route: 'board' }, { cue: null }).id, null, 'a board that names no place has no shot');
  // the Centre Block by dark is the Hill at that hour; the office by dark looks out of its window
  assert.equal(shotFor({ ...dusk, name: 'thread', route: 'thread' }, { cue: 'place-centre-block' }).id, 'hill-dusk');
  assert.equal(shotFor({ ...day, name: 'office', route: 'office' }, { cue: 'room-mp-office' }).id, 'room-mp-office');
  assert.equal(shotFor({ ...dusk, name: 'office', route: 'office' }, { cue: 'room-mp-office' }).id, 'hill-dusk');
  assert.deepEqual(shotFor({ ...day, name: 'settings', route: 'settings' }, { now: 'place-commons' }), { id: 'place-commons', camera: 'keep', cut: 'strip' });
  assert.equal(shotFor({ ...day, name: 'settings', route: 'settings' }).cut, 'none');
  // a photograph by day is not shown by dark, and nothing at all is better than the wrong one
  assert.equal(resolve('inst-rideau-hall', dusk), null);
  assert.equal(fits(null, day), false);
  assert.equal(fits({ season: 'winter', hour: 'day' }, day), false);
});

test('with no file index there is no shot anywhere', () => {
  load(null);
  for (const name of SCENES) for (const c of clocks()) assert.equal(shotFor({ ...c, name, route: 'x' }).cut, name === 'title' ? 'strip' : 'none', name);
  assert.equal(shotFor({ name: 'title', route: 'title', phase: 'morning', season: 'summer' }).id, null);
  // a dark picture that is lost sends nobody round in a circle: the Hill by dark falls back on the Tower, and the
  // Tower by dark is the Hill
  only(['place-peace-tower', null, null]);
  assert.equal(shotFor({ name: 'hill', route: 'index', phase: 'dusk', season: 'winter' }).id, 'place-peace-tower');
  only(['place-peace-tower', null, 'day']);
  assert.equal(shotFor({ name: 'hill', route: 'index', phase: 'dusk', season: 'winter' }).id, null);
  load(INDEX);
});

test('the shot settles: a place seen before in the session, and a page to read, have half the strip; the oath a tall one, the wait the whole window', () => {
  load(INDEX);
  const at = (d, been) => shotFor({ season: 'summer', phase: 'morning', ...d }, { been });
  const first = at({ name: 'hill', route: 'index' });
  assert.deepEqual([first.id, first.cut], ['hill-summer', 'strip']);
  assert.equal(at({ name: 'hill', route: 'index' }, new Set(['hill-summer'])).cut, 'half');
  assert.equal(shotFor({ season: 'summer', phase: 'morning', name: 'thread', route: 'thread' }, { cue: 'place-commons' }).cut, 'half');
  assert.equal(at({ name: 'oath', route: 'thread' }).cut, 'tall');
  for (const phase of PHASES) { const w = at({ name: 'wait', phase }); assert.deepEqual([w.id, w.cut], ['win-night', 'full'], `the wait at ${phase}`); }
  for (const phase of PHASES) assert.equal(at({ name: 'house', route: 'house', phase }).id, 'place-commons', `the House at ${phase} is the chamber`);
});

test('the desk has frames of its own: the lamp is lit at dusk, and the letters and the people are at the other end of it', () => {
  load(INDEX);
  const at = (name, phase, route = 'x') => shotFor({ name, phase, season: 'summer', weather: 'clear', route }).id;
  assert.equal(at('office', 'morning', 'office'), 'room-mp-office');
  assert.equal(at('office', 'dusk', 'office'), 'room-mp-office.lamp');
  assert.equal(at('office', 'night', 'office'), 'win-night');
  for (const [name, route] of [['messages', 'pm'], ['people', 'rolodex'], ['office', 'intray']]) {
    assert.equal(at(name, 'morning', route), 'room-mp-office.day-2', name);
    assert.equal(at(name, 'dusk', route), 'room-mp-office.lamp-2', name);
  }
  assert.equal(at('review', 'morning'), 'win-morning', 'the morning after');
});
