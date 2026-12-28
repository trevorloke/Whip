// AllPol art kit: the single entry point CLIENT imports (ARCH §9.2). Pure functions return HTML/SVG strings
// (every text value escaped inside); the animation kit and the avatar builder work on elements CLIENT hands in.
// Styles: link art/art.css, then ui/styles/print.css for the game's tokens. Fonts (Google Fonts): Archivo (variable
// width and weight), Newsreader, Courier Prime and UnifrakturMaguntia, each with a fallback. Faces are always drawn:
// no photographs.

// faces
export { face, printOf, caricature, lookFor, portraitCredit, hasPhoto, portraitInfo, assetUrl, portraitCount, faceStack, labelOf, expressionFor, setAssetBase, setGameYear, monogram, renderFor } from './faces.js';
export { printRole, portraitFor, printCredit, setPortraitLibrary, setPeoplePrints, bindPeople, libraryOn, membersPhotographs, markPrintFailed, resetPrintFailures, ageBand, AGE_BANDS } from './people.js';
export { renderCaricature, normalizeLook, randomLook, lookOptions, LOOK_GROUPS, LOOK_ENUMS, LOOK_RANGES, LOOK_BOOLS, EXPRESSIONS, MOOD_TO_EXPRESSION, PRESETS, applyPreset, DEFAULT_LOOK, SKIN, FRAMES, silhouette } from './caricature.js';
export { REAL_LOOKS, FICTIONAL_LOOKS, SIG_MARKS } from './looks.js';
export { avatarBuilder, avatarBuilderHtml, posterPreview, posterInks, POSTER_PAPER } from './builder.js';
// party and place
export { emblem, logo, partyChip, partyTag, PARTY_COLORS } from './emblems.js';
export { seal, letterhead, sealKeyOf, SEALS, SEAL_IDS } from './seals.js';
export { provinceMap, provinceTable, provinceSummary, hemicycle, PROVINCE_CODES } from './maps.js';
export { chamber, divisionText, layoutSeats } from './chamber.js';
// the Big Board: the studio's data kit (elections, the House, polls, conventions)
export { lowerThird, bigNumber, seatStack, seatBoard, seatGrid, seatArc, arcLayout, raceBar, ridingCard, swingometer, declared, callStrip, flapBoard, stageStrip, statTile, sparkPath, partyMark, partyFull, partyOrder, markOf, byRegion, REGIONS, provinceBars, PROVINCES } from './board.js';
export { trend, smallMultiples, diverging, stepLine, ranked, spark, marker, spread, shortName } from './charts.js';
// picture slots: one slot function with a drawn cut underneath (style bible 10)
export { plate, plateBand, stagePicture, shot, plateInfo, plateShows, plateFile, setPlateManifest, setPlateFiles, setLiveResolver, markPlateFailed, resetPlateFailures, MORE_SLOTS, LIVE_ART } from './plates.js';
export { cut, cutTile, cutLabel, hasCut, CUT_IDS, TINTS, DOTS, dotDefs, peaceTower, towerGroup } from './cuts.js';
// news kit
export { masthead, longDate, shortDate, MASTHEAD_STYLES, NAMEPLATE_KEYS, nameplateKey, nameplateThumb } from './news/masthead.js';
export { frontPage, articlePage, editorial, column, letters, obituaries, newspaperIssue, newsstand, leadPicture, storyActions, HAND, insideSection, sectionHead } from './news/frontpage.js';
export { extraEdition, extraHeadline, magazineCover, coverFor } from './news/extra.js';
export { pictureFor, pictureCandidates, captionCut, seasonal, ISSUE_PICTURES, TOPIC_PICTURES, WIRE_IDS } from './news/pictures.js';
export { radioCard, ticker, wireStrip, gossipColumn, hansard, attribution, broadcastKey } from './news/broadcast.js';
export { tvCard, newscast, tvSlide, studioGraphic, placeOf, placePlate, DRESS, dressOf } from './news/newscast.js';
export { pollChart, pollList, pollBox, normalizePoll } from './news/poll.js';
export { cartoon, SCENES, SCENE_IDS, TOON_BACKDROPS, toonFor, SPOTS, spotFor } from './cartoons.js';
// juice
export { badge, badgeShelf, milestoneToast, stamp, STAMP_WORDS, meter, heckleMeter, diary, channelChrome, envelope, resultBox } from './juice.js';
export { icon, iconPaths, ICON_IDS, BADGE_ICONS, BROADCAST_ICONS, glyph } from './icons.js';
// forum
export { forumHeader, breadcrumbs, pager, boardIndex, boardRow, forumLegend, threadList, threadRow, tagChip, post, gmPost, divisionPost, authorCard, thread, composer, whoAround, onlineList, activityFeed, notifications, hoursPanel, chatMessage, conversation, pmList, personCard, nameTag } from './forum.js';
// animation kit
export { animateDivision, revealFrontPage, stampOn, countUp, typeOut, typeDone, pulse, shake, flipCard, slideIn, setHeckle, cascade, setMotion, reduced } from './anim.js';
// helpers CLIENT may want
export { esc, PARTY, registerParty } from './util.js';
export { contrast, luminance, partyTokens, tokensOf, PARTY_TOKENS, GROUNDS } from './tokens.js';
