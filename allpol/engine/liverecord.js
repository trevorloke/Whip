// The player's live-scene record (owner feedback 7 Dec): what they asked or answered in Question Period and how it
// landed, the nomination fight, the leadership race they run in or endorsed, debate plans and results, campaign tour
// stops, press conferences and scrums. Every scene writes a short entry here as it is played; the game master (the
// live GM's context, and the copy desk in desk mode) reads the entries of the turn so the news, the columns, the
// newscasts and what people say refer to what the player actually did.
//
// An entry: {week, kind, what, quote?, how?, won?, private?, topic?, vs?, ref?}
//   what   a verb phrase with no subject ("asked the Minister of Finance about interest rates in Question Period")
//   quote  the player's own words, when there were any
//   how    one sentence on how it landed
//   private  true for a plan nobody outside the player's office knows yet (a debate plan): the GM may let it colour
//            its advice but the press never reports it
import { truncWords } from './util.js';

const CAP = 80;
export const LIVE_LABEL = { qp: 'Question Period', race: 'leadership race', campaign: 'campaign trail', nomination: 'nomination', press: 'press', seat: 'by-election', party: 'party membership', convention: 'party convention', bank: 'the Bank of Canada', court: 'the Supreme Court', airport: 'abroad', rideau: 'Rideau Hall', treasury: 'cabinet business', elections: 'Elections Canada', auditor: 'the Auditor General', pressclub: 'the National Press Club', clc: 'the Canadian Labour Congress', bcni: 'the Business Council', fmc: 'Ottawa and the provinces' };

/** Record what the player just did in a live scene. */
export function logLive(state, entry) {
  const L = (state.live ||= {});
  const log = (L.log ||= []);
  const e = { week: state.week, ...entry };
  for (const k of Object.keys(e)) if (e[k] == null || e[k] === '') delete e[k];
  if (e.quote) e.quote = truncWords(String(e.quote).replace(/\s+/g, ' ').trim(), 60);
  log.push(e);
  if (log.length > CAP) log.splice(0, log.length - CAP);
  return e;
}

/** How many weeks one turn covers (the record of "this turn" reaches back that far). */
export const turnSpan = (state) => Math.max(1, Math.min(4, state.settings?.turnWeeks ?? 2));

/** The entries of the last `weeks` weeks (default: this turn), oldest first. */
export function liveRecord(state, world, { weeks = null, publicOnly = false } = {}) {
  const span = Math.max(1, weeks ?? turnSpan(state));
  const from = state.week - span + 1;
  const out = (state.live?.log || []).filter((e) => e.week >= from && e.week <= state.week && (!publicOnly || !e.private));
  // a scrum is logged when it opens; what was said in it is read from the thread when the record is asked for
  return out.map((e) => {
    if (e.kind !== 'press' || !e.ref || e.quote) return e;
    const t = state.threads?.[e.ref];
    const said = (t?.exchanges || []).find((x) => x.who === state.player.id && x.text);
    return said ? { ...e, quote: truncWords(String(said.text).replace(/\s+/g, ' ').trim(), 40) } : e;
  });
}

/** One entry's deed as it is said to the player, after "You" ("were sworn in", "lent your name to the candidate"). */
const TO_YOU = { was: 'were', is: 'are', has: 'have', sits: 'sit', plans: 'plan' };
export const youDid = (e) => String(e.what).replace(/[.]$/, '').replace(/^(was|is|has|sits|plans)\b/, (w) => TO_YOU[w]).replace(/\band now sits\b/, 'and now sit')
  .replace(/^(lent|sent) their\b/, '$1 your').replace(/\b(in|of) their own\b/, '$1 your own').replace(/\bspeak for them$/, 'speak for you');
/** Whether the deed was worth it, in half a sentence; nothing where the deed says so itself ("won the by-election"). */
const SAYS_SO = /^(?:won|lost|was|left|refused|faced|cast|did not)\b|^backed (?!the .+ bid )|, and (?:it won|was refused)$/;
export const cameOff = (e) => (e.won == null || SAYS_SO.test(e.what) ? '' : e.won ? ', and it worked' : ', and it did not come off');

/** One entry as a sentence about the player, in the third person (or to them, when `name` is "you"). */
export function liveSentence(state, e, { name = state.player.name } = {}) {
  const q = e.quote ? `: "${String(e.quote).replace(/"/g, '\'')}"` : '.';
  return `${name} ${/^you$/i.test(name) ? youDid(e) : e.what}${q}${e.how ? ` ${e.how}` : ''}`.replace(/\.\./g, '.').trim();
}

/** The record as short fact lines for the game master's context. */
export function recordLines(state, world, { weeks = null, max = 10 } = {}) {
  const rec = liveRecord(state, world, { weeks });
  // the latest entries matter most; keep one line per scene and act where the same thing was done twice
  const seen = new Set();
  const out = [];
  for (const e of rec.slice().reverse()) {
    const key = `${e.kind}|${e.week}|${e.what}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(truncWords(`wk ${e.week}, ${LIVE_LABEL[e.kind] || e.kind}${e.private ? ' (private plan, not public)' : ''}: ${liveSentence(state, e)}`, 110));
    if (out.length >= max) break;
  }
  return out.reverse();
}
