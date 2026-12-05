// AllPol smoke test: one real judge call through the game-master API.
// Session -> GM ink (GET /budget) -> POST /gm/judge (SSE) -> scores, feedback, cost.
// Everything the model or server returns is shown with textContent, never as HTML.

const API = "/allpol/api/v1";
const TOKEN_KEY = "allpol.smoke.token";
const EST_JUDGE_USD = 0.07; // DESIGN §13.8 estimate per judgement, for the "ink" reading only
const DIMS = [
  ["clarity", "Clarity"],
  ["message", "Message"],
  ["relevance", "Newsworthiness"],
  ["persuasion", "Persuasion"],
  ["audience_fit", "Audience fit"],
  ["authenticity", "1979 voice"],
];
const FLAG_LABELS = {
  off_party_line: "Off the party line",
  attacks_own_leader: "Attacks own leader",
  factual_error: "Factual error",
  anachronism: "Anachronism",
  unparliamentary: "Unparliamentary",
  defamatory_real_person: "Defames a real person",
  offensive: "Offensive",
  meta_tampering: "Addresses the game (meta)",
  too_short: "Too short",
  plagiarised_or_generic: "Generic or copied",
  local_hook: "Local hook",
  crosses_floor_signal: "Floor-crossing signal",
  fabrication: "Fabrication",
  burns_source: "Burns a source",
};
// Ridings held by ministers, leaders, the Speaker and anchored figures (DESIGN §3.3,
// from data/people-1979.json): a player cannot start there.
const LOCKED = {
  "Yellowhead": "Joe Clark", "Elgin": "John Wise", "Kingston and the Islands": "Flora MacDonald", "Central Nova": "Elmer MacKay",
  "Vegreville": "Don Mazankowski", "Egmont": "David MacDonald", "Durham—Northumberland": "Allan Lawrence", "Victoria": "Allan McKinnon",
  "St. Paul's": "Ron Atkey", "Saskatoon West": "Ray Hnatyshyn", "Vancouver South": "John Fraser", "St. John's West": "John Crosbie",
  "St. John's East": "James McGrath", "Provencher": "Jake Epp", "Hamilton West": "Lincoln Alexander", "Nepean—Carleton": "Walter Baker",
  "Yukon": "Erik Nielsen", "Rosedale": "David Crombie", "Joliette": "Roch La Salle", "York—Peel": "Sinclair Stevens",
  "Missisquoi": "Heward Grafftey", "Perth": "William Jarvis", "Wellington—Dufferin—Simcoe": "Perrin Beatty", "York—Sunbury": "Robert Howie",
  "Edmonton North": "Steve Paproski", "Capilano": "Ron Huntington", "Etobicoke Centre": "Michael Wilson", "Prince Albert": "John Diefenbaker",
  "Mount Royal": "Pierre Trudeau", "Oshawa": "Ed Broadbent", "Beauce": "Fabien Roy", "Sudbury": "James Jerome (Speaker)",
};
const DEFAULT_RIDING = { PC: "Peterborough", LIB: "Thunder Bay—Atikokan", NDP: "Sault Ste. Marie", SC: "Lotbinière" };

const $ = (id) => document.getElementById(id);
let token = readToken();
let ridings = [];
let busy = false;

// ------------------------------------------------------------------ helpers

function readToken() {
  try { return localStorage.getItem(TOKEN_KEY); } catch { return null; }
}
function writeToken(t) {
  token = t;
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch { /* private mode: keep it in memory */ }
}
const usd = (n) => (typeof n === "number" ? "$" + n.toFixed(n < 1 ? 4 : 2) : "–");
const usdExact = (n) => (typeof n === "number" ? "$" + n.toFixed(5) : "–"); // the ledger counts microdollars
const releases = (n) => (typeof n === "number" ? `about ${Math.floor(n / EST_JUDGE_USD)} releases' worth` : "");
function el(tag, attrs = {}, text) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined && text !== null) e.textContent = String(text);
  return e;
}
function show(id, on = true) { $(id).classList.toggle("hidden", !on); }
function setStatus(text, live = false) {
  const s = $("status");
  s.textContent = text;
  s.classList.toggle("live", live);
}
function wordCount(s) { return (s.trim().match(/\S+/g) || []).length; }

async function readError(res) {
  try { return await res.json(); } catch { return { error: "http_" + res.status, message: "The server answered with an error." }; }
}

// ------------------------------------------------------------------ session and ink

async function openSession() {
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const res = await fetch(`${API}/session`, { method: "POST", headers });
  if (res.status === 200 || res.status === 201) {
    const j = await res.json();
    writeToken(j.token);
    $("ink-foot").textContent = `${j.renewed ? "Session renewed" : "New session"} · ${j.tier === "new" ? "new player" : "established player"} · expires ${new Date(j.expires_at).toLocaleDateString()}`;
    return true;
  }
  const err = await readError(res);
  deskMode(err.message || "Could not open a session.", `Session refused: ${err.error || res.status}.`);
  $("ink-line").textContent = "No session: the game master can't be reached from here.";
  return false;
}

async function api(path, init = {}, retried = false) {
  if (!token && !(await openSession())) return null;
  const res = await fetch(`${API}${path}`, { ...init, headers: { ...(init.headers || {}), authorization: `Bearer ${token}` } });
  if (res.status === 401 && !retried) {
    writeToken(null);
    if (!(await openSession())) return null;
    return api(path, init, true);
  }
  return res;
}

async function refreshInk() {
  const res = await api("/budget");
  if (!res) return null;
  if (!res.ok) {
    const err = await readError(res);
    $("ink-line").textContent = err.message || "GM ink is unavailable.";
    return null;
  }
  const b = await res.json();
  const caps = b.caps || {};
  const day = caps.new_player_daily || caps.player_daily || {};
  const pct = day.limit_usd ? Math.max(0, Math.min(100, (100 * day.remaining_usd) / day.limit_usd)) : 0;
  $("well-fill").style.width = pct.toFixed(1) + "%";
  $("well").setAttribute("aria-valuenow", pct.toFixed(0));
  $("ink-day").textContent = usd(day.remaining_usd);
  $("ink-day-n").textContent = releases(day.remaining_usd);
  $("ink-month").textContent = usd(caps.player_monthly?.remaining_usd);
  $("ink-month-n").textContent = releases(caps.player_monthly?.remaining_usd);
  $("ink-life").textContent = usd(caps.player_lifetime?.remaining_usd);
  $("ink-life-n").textContent = releases(caps.player_lifetime?.remaining_usd);
  const line = b.desk_mode
    ? "The ink well is dry: the game would carry on at your desk."
    : `${pct.toFixed(0)}% of today's ink left · ${usd(b.remaining_usd)} usable now · ${b.requests?.today ?? 0} GM calls today`;
  $("ink-line").textContent = b.global_available === false ? "The game master is resting for today (site-wide limit)." : line;
  return b;
}

// ------------------------------------------------------------------ context

async function loadRidings() {
  try {
    const res = await fetch("../data/ridings-1979.json");
    const all = await res.json();
    ridings = all.map((r) => ({ name: r.name, prov: r.provinceCode, winner: r.winner1979, margin: r.margin, pct: r.margin1979Pct }));
  } catch {
    ridings = [{ name: "Peterborough", prov: "ON", winner: "PC", margin: "lean", pct: 7.83 }];
  }
  fillRidings();
}

function fillRidings() {
  const party = $("party").value;
  const sel = $("riding");
  sel.textContent = "";
  const mine = ridings.filter((r) => r.winner === party && !LOCKED[r.name]).sort((a, b) => a.prov.localeCompare(b.prov) || a.name.localeCompare(b.name));
  for (const r of mine) {
    const o = el("option", { value: r.name }, `${r.name} (${r.prov}) · ${r.margin}`);
    o.dataset.prov = r.prov;
    sel.append(o);
  }
  const want = DEFAULT_RIDING[party];
  if (mine.some((r) => r.name === want)) sel.value = want;
  const locked = ridings.filter((r) => r.winner === party && LOCKED[r.name]).length;
  $("riding-note").textContent = `${mine.length} ridings your party won on 22 May 1979${locked ? `; ${locked} held by ministers, leaders or anchored figures are not offered` : ""}. In this timeline you won the seat.`;
}

function context() {
  const sel = $("riding");
  const opt = sel.options[sel.selectedIndex];
  const ctx = { speaker: $("speaker").value.trim().slice(0, 80) || "the Member", party: $("party").value, date: $("date").value || "1979-10-16" };
  if (opt && opt.value) { ctx.riding = opt.value; if (opt.dataset.prov) ctx.province = opt.dataset.prov; }
  return ctx;
}

// ------------------------------------------------------------------ desk mode

function deskMode(message, detail = "") {
  $("desk-msg").textContent = message || "The game master is unavailable.";
  $("desk-detail").textContent = detail;
  show("desk", true);
}

// ------------------------------------------------------------------ the judge call

async function judge() {
  if (busy) return;
  const text = $("release").value;
  if (wordCount(text) < 5) { setStatus("Write or paste a release first."); return; }
  busy = true;
  $("judge").disabled = true;
  show("desk", false); show("result", false); show("bill", false);
  const before = await refreshInk();
  const started = Date.now();
  let phase = "Sending to the press gallery…";
  setStatus(phase, true);
  const tick = setInterval(() => setStatus(`${phase} ${Math.round((Date.now() - started) / 1000)}s`, true), 1000);
  try {
    const body = { v: 1, data: { doc_kind: "press_release", lang: "en", request: { context: context() }, submission: text } };
    const res = await api("/gm/judge", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (!res) return;
    if (res.status !== 200) {
      const err = await readError(res);
      if (res.status === 422 || res.status === 400) {
        setStatus(`Not sent: ${err.message || err.error}`);
        return;
      }
      const wait = err.retry_after_s ? ` Try again in about ${Math.ceil(err.retry_after_s / 60)} min.` : "";
      deskMode(err.message || "The game master could not take this one.", `Server reply: ${res.status} ${err.error || ""}${err.cap ? ` (${err.cap})` : ""}.${wait}`);
      setStatus("");
      return;
    }
    let outcome = null;
    let done = null;
    for await (const { event, data } of sse(res)) {
      if (event === "meta") phase = "With the judge…";
      else if (event === "progress") phase = data.phase === "thinking" ? "The judge is reading your release…" : "Writing up the verdict…";
      else if (event === "result" || event === "refusal" || event === "error") outcome = { event, data };
      else if (event === "done") done = data;
    }
    clearInterval(tick);
    const seconds = Math.round((Date.now() - started) / 1000);
    if (!outcome) {
      deskMode("The connection to the game master dropped before an answer came back.", "No result event was received.");
    } else if (outcome.event === "result" && outcome.data.valid && outcome.data.judgement) {
      renderResult(outcome.data);
    } else if (outcome.event === "result") {
      deskMode("The game master's answer did not pass the server's checks, so it can't be used.", `Invalid output: ${(outcome.data.errors || []).slice(0, 3).join("; ")}`);
    } else if (outcome.event === "refusal") {
      deskMode(outcome.data.message, `The model declined (category: ${outcome.data.category ?? "none"}). The release would be held for the game master.`);
    } else {
      deskMode(outcome.data.message, `Stream error: ${outcome.data.error}.`);
    }
    const after = await refreshInk();
    renderBill(done, outcome, before, after, seconds);
    setStatus(done ? `Done in ${seconds}s · this call cost ${usdExact(done.cost_usd)}` : "");
  } catch (e) {
    deskMode("The game master could not be reached.", "Network error: the page could not finish the request.");
    setStatus("");
  } finally {
    clearInterval(tick);
    busy = false;
    $("judge").disabled = false;
  }
}

/** Parse a text/event-stream response into {event, data} items. */
async function* sse(res) {
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (value) buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let event = "message";
      let data = "";
      for (const line of block.split("\n")) {
        if (line.startsWith("event: ")) event = line.slice(7);
        else if (line.startsWith("data: ")) data += line.slice(6);
      }
      let parsed = null;
      try { parsed = data ? JSON.parse(data) : null; } catch { parsed = null; }
      yield { event, data: parsed };
    }
    if (done) break;
  }
}

// ------------------------------------------------------------------ rendering

function renderResult(r) {
  const j = r.judgement;
  const p = j.effects_preview;
  $("band").textContent = p.result;
  $("band").className = `badge b-${p.result}`;
  $("preview-line").textContent = `Quality Q ${p.q.toFixed(2)} · outcome score ${p.score}/100 · ${p.spiked ? "spiked by the party's lawyer, never published" : p.multiplier === null ? "a gaffe event" : p.multiplier + "× base gains"} · pickup chance ${Math.round(p.pickup_chance * 100)}% · risk ${j.risk}/4`;

  const dims = $("dims");
  dims.textContent = "";
  for (const [key, label] of DIMS) {
    const s = j.scores[key];
    const box = el("div", { class: "dim" });
    const top = el("div", { class: "top" });
    top.append(el("span", {}, label), el("span", { class: "money" }, `${s.score} / 4`));
    const bar = el("div", { class: "bar", "aria-hidden": "true" });
    for (let i = 1; i <= 4; i++) bar.append(el("i", { class: i <= s.score ? "on" : i <= s.model_score ? "cut" : "" }));
    box.append(top, bar);
    const quote = s.evidence && !/^\s*none\s*$/i.test(s.evidence) ? `“${s.evidence}”` : "No quotation given.";
    box.append(el("div", { class: "ev" }, quote));
    if (s.model_score !== s.score) box.append(el("div", { class: "adj" }, `The judge gave ${s.model_score}; the code checks made it ${s.score}.`));
    dims.append(box);
  }

  const fb = $("feedback");
  fb.textContent = "";
  const line = (label, text) => { if (!text) return; const pEl = el("p"); pEl.append(el("b", {}, label + ": "), document.createTextNode(text)); fb.append(pEl); };
  line("Weakest point", j.weakest_point);
  line("Strongest point", j.strongest_point);
  line("Standout", j.standout_reason);

  if (j.rewrite && j.rewrite.original && j.rewrite.revised) {
    $("rw-was").textContent = j.rewrite.original;
    $("rw-now").textContent = j.rewrite.revised;
    show("rewrite-wrap", true);
  } else show("rewrite-wrap", false);

  if (j.headline_if_picked_up) {
    $("headline").textContent = j.headline_if_picked_up;
    $("quotable").textContent = j.quotable ? `The line they'd lift: “${j.quotable}”` : "";
    show("headline-wrap", true);
  } else show("headline-wrap", false);

  const flags = $("flags");
  flags.textContent = "";
  if (j.flags.length === 0) flags.append(el("span", { class: "chip" }, "None"));
  for (const f of j.flags) flags.append(el("span", { class: `chip ${f === "local_hook" ? "info" : "bad"}` }, FLAG_LABELS[f] || f));

  const errs = $("errors");
  errs.textContent = "";
  for (const e of j.factual_errors) errs.append(el("li", {}, `${e.claim}${e.fact_pack_id !== "none" ? ` (fact ${e.fact_pack_id})` : ""}`));
  show("errors-wrap", j.factual_errors.length > 0);

  const adj = $("adjust");
  adj.textContent = "";
  for (const a of j.adjustments) adj.append(el("li", {}, a.dim ? `${a.dim}: ${a.from} → ${a.to}, ${a.reason}` : `${a.field}: ${a.reason}`));
  show("adjust-wrap", j.adjustments.length > 0);

  $("effects").textContent = [...p.flag_effects, `Judged ${j.judged_words} words.`, p.assumptions].join(" ");
  show("result", true);
}

function renderBill(done, outcome, before, after, seconds) {
  const rows = $("bill-rows");
  rows.textContent = "";
  const add = (k, v) => { const tr = el("tr"); tr.append(el("td", {}, k), el("td", {}, v)); rows.append(tr); };
  if (done) add("Cost of this call (cost_usd)", usdExact(done.cost_usd));
  const u = outcome && outcome.event === "result" ? outcome.data.usage : null;
  if (u) {
    add("Input tokens (uncached)", String(u.input_tokens ?? "–"));
    add("Cache read / written", `${u.cache_read_input_tokens ?? 0} / ${u.cache_creation_input_tokens ?? 0}`);
    add("Output tokens (incl. thinking)", String(u.output_tokens ?? "–"));
    add("Model", outcome.data.served_by || "–");
  }
  const dayOf = (b) => b && (b.caps.new_player_daily || b.caps.player_daily);
  if (before && after) {
    add("Today's ink before → after", `${usd(dayOf(before)?.remaining_usd)} → ${usd(dayOf(after)?.remaining_usd)}`);
    add("Spent today", usd(dayOf(after)?.spent_usd));
  }
  add("Time", `${seconds}s`);
  show("bill", rows.children.length > 0);
}

// ------------------------------------------------------------------ wiring

function updateCounter() {
  const t = $("release").value;
  const n = wordCount(t);
  const w = $("words");
  w.textContent = `${n} words${n > 450 ? " · only the first 450 are read" : n > 400 ? " · long for a release" : ""}`;
  w.className = n > 400 ? "warn" : "";
  $("chars").textContent = `${[...t].length} / 8000 characters`;
}

$("party").addEventListener("change", fillRidings);
$("release").addEventListener("input", updateCounter);
$("judge").addEventListener("click", judge);
$("refresh").addEventListener("click", () => refreshInk());
updateCounter();
loadRidings();
(async () => {
  if (await openSession()) await refreshInk();
})();
