// The fixed prompt blocks of the AllPol picture style (style bible 10). The single source for the build-time tools
// (allpol/tools/art/) and the server's live art: every prompt is PREFIX + subject + SUFFIX, verbatim. Pure module, no
// imports. Changing any block changes STYLE_VERSION, which changes every cache key.

export const STYLE_VERSION = 1;

export const PLATE_PREFIX = 'Flat gouache poster illustration in the manner of a late-1970s Canadian travel poster and newsmagazine cover: bold simplified hard-edged shapes, flat unshaded colour, dry-brush edges, no outlines, no gradients, no photographic detail, light paper grain. Limited palette: cream, warm near-black, brick red, deep blue, forest green, ochre gold. Scene: ';
export const PLATE_SUFFIX = ' The year is 1979. Any people are tiny anonymous figures seen from behind or far away, with no visible faces. No text anywhere: no letters, numbers, logos or emblems; every sign, placard, banner, flag, clock face and screen is a plain blank shape. Main subject in the middle third of the height, calm plain areas above and below. No border, no watermark.';

export const WIRE_PREFIX = 'Black-and-white Canadian newspaper wire photograph from 1979, fast 35 mm film in available light: coarse grain, deep blacks, slightly soft focus, plain documentary framing from several metres back. Subject: ';
export const WIRE_SUFFIX = ' Cars, clothes and equipment of the late 1970s. Every person is anonymous: seen from behind or as a small distant figure, nobody faces the camera, no face is recognisable. No readable text anywhere: signs, placards, licence plates, papers and screens are blank or turned away; no logos or emblems. Monochrome only, no border, no watermark.';

export const INK_PREFIX = 'Editorial cartoon background drawn with dip pen and brush in black India ink on white paper, in the manner of a 1970s newspaper cartoonist: loose confident outlines, cross-hatched shadows, generous empty white space in the lower centre where figures will be added later. Scene: ';
export const INK_SUFFIX = ' No people or animals. No lettering, numbers, signs, labels or signature. Black ink on pure white only, no grey wash, no colour, no border.';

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
