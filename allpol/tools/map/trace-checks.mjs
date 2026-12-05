// Geographic checks on the stage-1 trace (trace_atlas.py report.json), shared by build-map.mjs (which fails the
// build on any error) and allpol/map/map.test.mjs (which runs them on the committed trace-check.json).
//
// The Atlas sheet colours every riding by its 1979 winner, so the trace can be checked against the data:
//  - each riding's dominant fill must be its winner1979 colour, with little solid fill of another party;
//  - no land may be left unlabelled, and no part of a riding may lie far from its main body,
//    unless checks-1976ro.json allows it with a reason;
//  - ridings listed in checks.nationalRequired must be drawn on the national map.

/** Compact the stage-1 report into the committed check file (small, stable, sorted). */
export function compactReport(report) {
  const out = { frames: {}, unlabelled: {}, far: {}, problems: {}, missing: {} };
  for (const [frame, r] of Object.entries(report)) {
    out.frames[frame] = Object.fromEntries(
      Object.entries(r.ridings).sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([id, v]) => [id, [v.fill, v.otherPct, v.area]]),
    );
    if (r.unlabelled_land.length) out.unlabelled[frame] = r.unlabelled_land;
    const far = Object.entries(r.ridings).filter(([, v]) => v.far.length).sort(([a], [b]) => (a < b ? -1 : 1));
    if (far.length) out.far[frame] = Object.fromEntries(far.map(([id, v]) => [id, v.far]));
    if (r.problems.length) out.problems[frame] = r.problems;
    if (r.missing.length) out.missing[frame] = r.missing;
  }
  return out;
}

/**
 * Validate a compacted trace against the checks file and the 1979 results.
 * winners: Map(id -> party code of the 1979 winner). Returns a list of error strings (empty when all is well).
 */
export function validateTrace(trace, checks, winners) {
  const errors = [];
  const maxOther = checks.maxOtherPct ?? 3;
  const exc = checks.colourExceptions || {};
  for (const [frame, ridings] of Object.entries(trace.frames)) {
    for (const [id, [fill, otherPct, area]] of Object.entries(ridings)) {
      const why = exc[frame]?.[id];
      if (why) continue;
      const want = winners.get(id);
      if (!want) errors.push(`${frame}/${id}: not a known riding`);
      else if (fill !== want) errors.push(`${frame}/${id}: traced fill ${fill}, but the 1979 winner is ${want} (area ${area} px)`);
      if (otherPct > maxOther) errors.push(`${frame}/${id}: ${otherPct}% of its land is another party's fill (max ${maxOther}%)`);
    }
  }
  for (const [frame, ids] of Object.entries(exc)) {
    for (const id of Object.keys(ids)) if (!trace.frames[frame]?.[id]) errors.push(`stale colour exception ${frame}/${id}`);
  }
  // unlabelled land: every blob must match an allow-list point (within 20 px)
  const allowU = checks.unlabelledAllowed || {};
  for (const [frame, blobs] of Object.entries(trace.unlabelled)) {
    for (const [x, y, area, party] of blobs) {
      const ok = (allowU[frame] || []).some(([ax, ay]) => Math.hypot(ax - x, ay - y) <= 20);
      if (!ok) errors.push(`${frame}: unlabelled ${party} land of ${area} px at ${x},${y} (add a seed, or allow it with a reason)`);
    }
  }
  for (const [frame, list] of Object.entries(allowU)) {
    for (const [ax, ay, why] of list) {
      if (!(trace.unlabelled[frame] || []).some(([x, y]) => Math.hypot(ax - x, ay - y) <= 20)) errors.push(`stale unlabelled allowance ${frame} ${ax},${ay} (${why})`);
    }
  }
  // parts far from the main body
  const allowF = checks.farPartsAllowed || {};
  for (const [frame, ridings] of Object.entries(trace.far)) {
    for (const [id, parts] of Object.entries(ridings)) {
      if (!allowF[frame]?.[id]) errors.push(`${frame}/${id}: ${parts.length} part(s) far from its main body, e.g. ${parts[0].slice(0, 3).join(',')} (allow it with a reason if real)`);
    }
  }
  for (const [frame, ids] of Object.entries(allowF)) {
    for (const id of Object.keys(ids)) if (!trace.far[frame]?.[id]) errors.push(`stale far-part allowance ${frame}/${id}`);
  }
  for (const id of checks.nationalRequired || []) if (!trace.frames.national?.[id]) errors.push(`national/${id}: required on the national map but not drawn`);
  for (const [frame, p] of Object.entries(trace.problems || {})) errors.push(`${frame}: seed problems ${p.join('; ')}`);
  for (const [frame, m] of Object.entries(trace.missing || {})) errors.push(`${frame}: ridings with seeds but no land ${m.join(', ')}`);
  return errors;
}

/** id -> 1979 winner, from the crosswalk and data/ridings-1979.json. */
export function winners1979(crosswalk, ridings) {
  const byName = new Map(ridings.map((r) => [r.name, r]));
  return new Map(crosswalk.ridings.map((r) => [r.id, byName.get(r.name)?.winner1979]));
}
