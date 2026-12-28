// The fixed prompt blocks of the AllPol picture style, version two (design/STYLE-2.md): photographs, not posters. The
// single source for the build-time tools (allpol/tools/art/) and the server's live art: every prompt is
// PREFIX + subject + SUFFIX, verbatim. The look, the people line and the exclusions are the short lines that batch A3
// chose by measurement for the local model (allpol/tools/art/prompts.local.json, "scene"), put as sentences because
// none of the providers' requests has a field for a negative prompt. The year stands in the subject, not here.
// Pure module, no imports. Changing any block changes STYLE_VERSION, which changes every cache key.

export const STYLE_VERSION = 2;

/** The look: what the picture is, how it was taken, and nothing about what is in it. */
export const LOOK = 'press photograph, 35mm film, available light, grain';
/** Who may be in a picture of a place. */
export const PEOPLE_LINE = 'Any people are small, anonymous and incidental: seen from behind or far away, never facing the camera.';
/** What must not be in it. A real place is only ever a real photograph, so a generated one is never a known building. */
export const EXCLUDE_LINE = 'Exclude: text, letters, numerals, signs, placards, banners, logos, watermarks, faces, portraits, smartphones, modern cars or anything newer than the year given, cartoon, illustration, painting, render, borders. No real person. No real, recognisable building or landmark.';

export const PLATE_PREFIX = `Colour ${LOOK}, muted colour, eye level, plain documentary framing. Subject: `;
export const PLATE_SUFFIX = ` ${PEOPLE_LINE} ${EXCLUDE_LINE}`;

export const WIRE_PREFIX = `Black and white ${LOOK}, deep blacks, no colour, eye level, plain documentary framing. Subject: `;
export const WIRE_SUFFIX = ` ${PEOPLE_LINE} ${EXCLUDE_LINE}`;

// The one drawn thing left: an ink cartoon printed in a newspaper. Objects only.
export const INK_PREFIX = 'Pen-and-ink editorial drawing for a 1979 broadsheet: black India ink on white paper, confident brush line, cross-hatching for tone, no colour, no grey wash. Subject: ';
export const INK_SUFFIX = ' Objects, animals and weather only. No people, no faces, no caricature, no lettering, no numerals, no labels, no signature, no border. No real, recognisable building.';

/** The prefix and suffix of each picture family. */
export const FAMILY_BLOCKS = {
  plate: { prefix: PLATE_PREFIX, suffix: PLATE_SUFFIX },
  wire: { prefix: WIRE_PREFIX, suffix: WIRE_SUFFIX },
  ink: { prefix: INK_PREFIX, suffix: INK_SUFFIX },
};

/** The full prompt for a subject in a family: prefix + subject + suffix. */
export function composeFamilyPrompt(family, subject) {
  const b = FAMILY_BLOCKS[family];
  if (!b) throw new Error(`unknown picture family: ${family}`);
  return b.prefix + String(subject).trim() + b.suffix;
}
