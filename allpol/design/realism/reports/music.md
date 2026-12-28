# Music and sound for AllPol: research and prototype

27 December 2026. Everything described here is in `/home/user/realism-work/proto/audio/`. Nothing in the repository was edited.

I cannot hear. Every claim about the audio below is a measurement or a statement about the notes as written. No person has listened to these files yet; that is the first thing to do before any of it is adopted.

## Summary

- A working pipeline exists: a score written as Python data, rendered per instrument by fluidsynth, seated in one synthesised hall, mastered to -18 LUFS and encoded. A full rebuild of both cues and all effects takes 19 seconds and gives byte-identical output each time.
- Two original cues are written and rendered: a main theme (64 s of music, 66 s file) and a desk underscore that loops at exactly 64.000 s.
- The engine is written and passes 26 of 26 checks in headless Chromium, including no audio context and no audio download before the first tap or key.
- Recommended format: MP3, LAME VBR quality 4, 44.1 kHz. Measured 0.90 to 1.05 MB per minute.
- The weak point is brass and woodwind. Both installed soundfonts use the same single-layer horn, trumpet, trombone, flute and oboe samples. A horn-led theme exposes that. The fix is VSCO-2 Community Edition (CC0), which I could not download from this machine.
- Not done: a verified list of recorded sound effects (Wikimedia Commons refused most requests), any test in Safari, and the Gemini music check (the test returned 400, so the condition was not met and nothing was spent).

## 1. The pipeline

| Stage | File | What it does |
|---|---|---|
| Score | `pipeline/score.py`, `cues/*.py` | Parts hold notes in beats. A tempo map (piecewise-linear, integrated exactly) turns beats into seconds. Expression is CC11 curves per phrase. |
| Humanise | `score.py`, `events()` | Each part has a slow shared drift plus a per-note error (6 to 16 ms by instrument), a lead for slow-attack instruments (strings start 40 to 60 ms early), velocity spread, a slight weight on strong beats. Seeds are fixed, so output is repeatable. |
| Stems | `pipeline/render.py` | One MIDI file and one fluidsynth render per part, dry (soundfont reverb and chorus off), 44.1 kHz float, four in parallel. |
| Seating | `render.py`, `seat()` | Width, constant-power pan, optional low and high cut, gain, reverb send per part. |
| Hall | `render.py`, `hall_ir()` | One convolution reverb for everyone. The impulse response is synthesised: nine early reflections per side, then a noise tail in four bands with a shorter decay in the treble. Reverb time 2.3 s for the theme, 1.7 s for the underscore. |
| Master | `render.py` | 28 Hz high-pass, optional air shelf, gain to the loudness target measured by ffmpeg `ebur128`, a look-ahead limiter on the 4x oversampled peak, trim where the hall has finished. |
| Encode | `build.sh` | `ffmpeg -c:a libmp3lame -q:a 4`. |
| Checks | `pipeline/analyse.py`, `pipeline/check_harmony.py` | Loudness, true peak, clipping, silence, spectrum by band, stereo, loop seam; parallel fifths and octaves from the written notes. |

Run `build.sh [OUT_DIR]` to do all of it.

One thing that broke: `python3` on this machine is 3.13 with numpy 2.5.3, and the packaged scipy cannot load under it. The pipeline uses `/usr/bin/python3.12` (numpy 1.26.4, scipy 1.11.4), and the setup script checks for that.

### Soundfonts compared

Counted from the files themselves with `pipeline/sf2info.py` (distinct samples and seconds of sample data behind each preset), and measured from single held notes with `pipeline/compare_sf.py` (results in `compare/soundfont_compare.txt`).

| Instrument | FluidR3_GM | MuseScore_General_Full | Verdict |
|---|---|---|---|
| Grand piano | 40 samples, 122 s, 32 kHz; tone does not brighten with force (0%) | 144 samples, 1,138 s; brightens 19% from soft to loud | MuseScore. Salamander is better again (below). |
| Strings (fast) | 34 samples, 88 s, 32 kHz | 414 samples, 1,677 s, three velocity layers | MuseScore, by a wide margin |
| Strings (slow) | 34 samples, 88 s | 216 samples, 1,385 s | MuseScore |
| Pizzicato | 28 samples, 43 s | 342 samples, 582 s | MuseScore |
| Warm pad | 4 samples, 7 s | 40 samples, 276 s | MuseScore |
| Synth strings (the 1979 string machine) | brightens 0% | brightens 42% | MuseScore |
| French horn | 14 samples (7 notes, stereo), 47 s, 32 kHz | the same 7 recordings in mono | Same. Tone brightens only 3% with force; 99% of energy is below 1.2 kHz. |
| Trumpet, trombone, brass section | 6, 13, 10 samples | the same | Same. Trombone sustain is frozen (spectral flux 0.0047, against 0.05 for horn): a short loop, organ-like. |
| Flute, oboe, clarinet | 18, 14, 28 samples | the same recordings | Same |
| Timpani | 6 samples over 3 pitches | the same | Same, thin |
| Steel and nylon guitar, acoustic bass, fiddle, contrabass | 10, 10, 9, 28, 16 samples | the same or near | Same |
| Tine electric piano | 26 samples, 22 kHz | 13 of the same | Same; dark (99% below 800 Hz at medium force) |

FluidR3 shows "9 velocity layers" on most presets, but these are nine filter zones over one sample, not nine recordings.

Conclusion: use MuseScore_General_Full for strings, pizzicato, pads and as the fallback piano. For brass, woodwind and timpani neither is good enough to carry a tune alone; under a hall and inside a chord they pass.

Both are MIT-licensed (read from the files' own INFO chunks; MuseScore General notes some parts as public domain or CC0).

### Other sample sets

| Set | Licence | Result |
|---|---|---|
| Salamander Grand Piano V3 (Alexander Holm) | CC BY 3.0 (from its readme) | Downloaded from freepats.zenvoid.org (310 MB, 1.2 GB unpacked) and used for the piano in both cues. 960 samples, 16 velocity layers, 13,191 s at 48 kHz. Dynamic span soft to loud 27.8 dB against 14.0 for MuseScore. Needs a credit line. |
| VSCO-2 Community Edition (Versilian Studios) | CC0 1.0 (LICENSE file read from raw.githubusercontent.com) | Not tried. github.com and its API return 403 from this machine, so the repository could not be fetched. It is in SFZ format, which fluidsynth does not play: it needs sfizz or a conversion to SF2. This is the set to get for horn, trumpet, trombone, woodwind and timpani. |
| Sonatina Symphonic Orchestra | Creative Commons Sampling Plus 1.0 | Not tried and not recommended. That licence is retired, is neither CC0 nor a plain attribution licence, and restricts advertising use. It does not fit the owner's licence rule. |

## 2. The two cues

Both are original. Sources: `cues/main_theme.py`, `cues/desk_underscore.py`. Masters: `out/main_theme.wav`, `out/desk_underscore.wav` (24-bit). MP3s: `engine/audio/music/`.

### (a) "The Hill, 1979": main theme

E flat major, 4/4, 72 beats a minute with a tempo map (69 easing in, 73 to 74 for the second strain, slowing to 46 on the last chord). 18 bars and a held chord.

- Bars 1 to 2: strings on E flat with an added ninth, a soft timpani roll, and a four-note call on the piano in octaves (B flat, E flat, F, B flat).
- Bars 3 to 10: the tune on solo horn over strings, tine electric piano chords and a rolling steel-string guitar figure. The electric piano and guitar under an orchestral horn are what place it in 1979.
- Bars 11 to 16: the tune returns an octave higher on violins with flute, over the relative minor (the bar-10 dominant resolves deceptively), with a horn and trombone chorale, piano figuration and timpani. Bar 15 borrows the minor subdominant for one bar: the tune's C flat falls a semitone to B flat.
- Bars 17 to 18: tonic, the piano call again, a plagal close over a tonic pedal.

Harmony: I, vi7, IVmaj7, Vsus4 to V, I6, IV, ii7, V7sus4 to V7, then vi, IV, I6/4, V, IV to iv, I6/4 to V7, I, IV over I, I.

Instruments and where they came from: strings pad, bass and violins (MuseScore General); solo horn, horn chorale, trombones, flute, timpani, tine piano, steel guitar (MuseScore General, same samples as FluidR3); piano (Salamander).

### (b) "The Desk at Night": working underscore

D minor with no leading tone, 4/4 at 60, 16 bars, which is exactly 64.000 s. Eight chords of two bars each: Dm9, B flat major 7, F major 7 over A, Gm9, Dm9, B flat major 7, C6/9, Am7. The last chord falls back to the first without a cadence.

Only seven pitch classes are used and C sharp never appears, so there is no dominant pull to tire of. The piano plays 22 notes in 64 seconds, in fragments that never repeat inside the loop; each one is a tone of the chord under it. Tine piano rolls each chord slowly, strings hold three voices with common tones kept, and an acoustic bass marks each change.

### Voice leading, checked from the notes

`pipeline/check_harmony.py` looks at every chord change for parallel perfect fifths and octaves between any two of bass, pad voices and melody. Output is in `out/harmony_check.txt`.

My first pass by reasoning missed three real faults, which the checker caught and I fixed:

1. Theme, bar 10 to 11: the bass (B flat to C) and a pad voice moved in parallel octaves. Now the dominant seventh has its root in the bass only and resolves by the textbook V7 to vi (F to E flat, A flat to G, D to E flat, third doubled).
2. Theme, bar 16: a pad voice and the tune moved in parallel fifths. Now all three pad voices fall a step while the tune climbs.
3. Underscore, bar 3 to 5: bass and top string voice in parallel fifths. Now the F is held over.

Current result: 0 problems. Seven places remain where a pad voice doubles the tune at the unison or octave (for example the 4 to 3 suspension in bar 6). That is doubling, not an independent part, and I left it.

### Measurements

| | Main theme | Desk underscore |
|---|---|---|
| File length | 66.05 s | 65.90 s |
| Integrated loudness | -18.0 LUFS | -18.0 LUFS |
| Loudness range | 7.7 LU | 5.1 LU |
| True peak | -2.1 dBTP | -2.6 dBTP |
| Limiter gain reduction | 0.0 dB | 0.0 dB |
| Clipped samples | 0 | 0 |
| Silence over 0.5 s | only the last 0.95 s | only the last 0.7 s |
| Section level (RMS, dBFS) | intro -26.7, strain A -21.8, strain B -19.1, close -23.3 | four quarters: -20.2, -20.8, -20.9, -20.3 |
| Reverb against dry | -6.3 dB | -7.3 dB |
| Spectrum, dB relative to total: under 60 Hz / 60-250 / 250-500 / 500-2k / 2-4k / 4-8k / 8-16k | -26.7 / -6.9 / -5.5 / -3.6 / -11.9 / -19.5 / -38.0 | -27.6 / -4.9 / -3.7 / -6.4 / -19.1 / -34.4 / -65.6 |
| Left minus right | +0.6 dB | -0.85 dB |
| L/R correlation; side minus mid | 0.45; -4.2 dB | 0.59; -5.9 dB |
| Loss when folded to mono | -1.4 dB | -1.0 dB |

What these say:

- Loudness, peaks and balance are in order. Neither cue needed the limiter.
- The first render of the theme had a loudness range of 14.4 LU and the horn 10 dB or more above everything else. I rebalanced from per-stem section levels to get 7.7 LU.
- The first render of the underscore was boomy (the band under 60 Hz was only 7.9 dB below the total, because the bass sat at 49 to 58 Hz). I moved three bass notes up an octave and cut 12 dB.
- Both cues are dark. The underscore has almost nothing above 4 kHz (-34.4 dB) and nothing above 8 kHz. That may read as warm and unobtrusive or as muffled; only listening will tell. The cause is the samples at soft dynamics (the tine piano is a 22 kHz sample), not the mix.

### The loop

The underscore file is the 64.000 s of music plus 1.9 s of dying hall. The engine does not use the browser's loop flag. It starts the next pass exactly 64.000 s after the last one while the tail of the last pass rings on underneath, which is what a continuous performance in a room does.

- Measured on the master: level step across the seam 0.25 dB (the median step elsewhere in the piece is 0.67 dB); sample step at the seam 0.0014 against 0.083 at the largest note attack; peak of the overlapped sum -2.6 dBFS.
- Measured in Chromium with an offline context scheduling three passes as the engine does: the second pass equals music plus previous tail to -164 dB error; no click at the seam.
- This method does not depend on the file's length or on any delay a decoder adds at the start, because every pass has the same offset and the period comes from the manifest.

The title theme has an ending, so it does not loop seamlessly: the manifest restarts it after 70 s (its ending plus a breath).

## 3. Formats and weight

Measured by `pipeline/encode_compare.py` on both masters (`out/encodes/*.encodes.txt`). "Difference" is signal-to-difference ratio against the master after alignment: higher is closer. It is a crude measure and is unfair to Opus, which is tuned for the ear and not for waveform match.

| Format | Theme: kbit/s, MB/min, difference | Underscore: kbit/s, MB/min, difference |
|---|---|---|
| MP3 CBR 128 | 128, 0.96, 22.9 dB | 128, 0.96, 25.1 dB |
| MP3 VBR V5 | 112, 0.84, 25.0 dB | 99, 0.74, 29.1 dB |
| **MP3 VBR V4** | **140, 1.05, 28.7 dB** | **121, 0.90, 33.5 dB** |
| MP3 VBR V2 | 180, 1.35, 32.6 dB | 163, 1.22, 39.1 dB |
| AAC-LC 128 (ffmpeg's own encoder) | 130, 0.98, 23.6 dB | 130, 0.97, 26.9 dB |
| Opus 96 in WebM | 110, 0.83, 21.0 dB | 110, 0.83, 23.8 dB |
| Vorbis q4 | 123, 0.92, 25.8 dB | 109, 0.82, 27.0 dB |

Recommendation: **MP3, LAME VBR quality 4 (`-q:a 4`), 44.1 kHz stereo.**

- It plays everywhere, including Safari on iPhone, with one file per cue and no fallback list. (That iPhone Safari decodes MP3 and AAC but not reliably Ogg or WebM is from my knowledge, not from a test here.)
- At the same size, VBR beats CBR: V5 at 112 kbit/s is closer to the master than CBR 128.
- The AAC encoder in ffmpeg (no libfdk) is worse than LAME V5 at a higher bit rate, and its files decode 475 to 946 samples longer than the master.
- Chromium decodes the MP3 to exactly the WAV's length with zero offset (measured). Safari may leave encoder delay in; the overlap loop does not care.
- True peak after MP3 decoding stays at -2.1 and -2.6 dBTP: the 1.5 dB of headroom is enough.

Budget. The cue sheet below comes to about 22 minutes if the trail has three arrangements and election night three layers. At V4 that is about 21 MB; at V5 about 17 MB. Proposed limits: 24 MB for music, 2 MB for effects, no single cue over 1.6 MB. Only the title (1.15 MB) is fetched at first, and only after the first tap. Each other cue is fetched when its scene is first entered.

Memory: a decoded 66 s cue is 23.2 MB (measured). The engine keeps at most three decoded cues; on phones that should be two.

Effects are light: the 13 synthesised effects total 0.49 MB as MP3.

## 4. The engine

`engine/allpol-audio.js` (one ES module, no dependency), `engine/manifest.js` (the table of which music belongs to which place), `engine/demo.html`.

```js
const audio = createAudio({ base: 'assets/audio/', manifest });
audio.scene('desk');            // one piece per kind of place; a change cross-fades with equal power
audio.stinger('result');        // a short musical moment over the scene; the scene dips 9 dB under it
audio.sfx('stamp');             // an effect; music ducks (60 ms down, hold, 0.7 s back)
audio.ambience('division-bells' /* or null */);   // a looping effect bed
audio.setVolume(0.8); audio.setMusic(false); audio.setSound(true);   // kept in localStorage 'allpol.audio.v1'
audio.state(); audio.level();   // for tests
```

The game speaks to it with one event:

```js
document.dispatchEvent(new CustomEvent('allpol:audio', { detail: { route: 'office' } }));
// detail may also carry { scene }, { stinger }, { sfx }, { ambience }
```

The natural place is `render()` in `ui/app.js`, right after `root.dataset.route = S.route.name`. The manifest maps routes to scenes (`office`, `intray`, `pm`, `compose` to the desk; `house`, `chamber` to the House; `qp`; `vote`; `news`; `night`; `convention`), so screens need not know about music. Moments (a stamp, a gavel, a result) send the same event with `sfx` or `stinger`.

Rules it keeps:

- No `AudioContext` is created and no audio file is fetched before the first pointer or key event. The scene asked for is remembered and starts on that gesture.
- A hidden tab suspends the context; a visible one resumes it.
- Graph: track gain, then music bus (ducking), music switch, master, a safety compressor, output. Effects go through their own bus and switch.
- Every entry point is wrapped. No Web Audio, a constructor that throws, a 404 or a bad file all end in silence and a counter, never an exception.
- `decodeAudioData` is called in the callback form as well as the promise form, for old Safari.

### Testing without ears

`engine/test-engine.mjs` runs headless Chromium against the demo page. 26 of 26 pass (`engine/test-output.txt`, `engine/test-results.json`). What can be asserted, and is:

- Before a gesture: zero contexts constructed (the constructor is wrapped and counted), zero audio requests at the server, wanted scene remembered.
- After the first key: one context, state `running`, track gain 1.0, analyser RMS 0.035 (signal reaches the output).
- A route event changes the scene; the new track's gain is between 0.2 and 0.7 mid-fade and 0.70 at the end.
- The next pass of the loop is booked exactly 64.000 s on.
- An effect ducks the music bus to 0.501 (-6 dB) and it returns to 1.000.
- Music off silences music only (RMS 0.00000) while the bells still sound (RMS 0.10); sound off silences the rest.
- Choices are in localStorage and survive a reload, still with no context.
- Hidden: state `suspended` and the context clock stops. Visible: `running`.
- MP3 decodes sample-aligned with the WAV (lag 0, equal length).
- The loop rendered offline matches music plus previous tail to -164 dB, with no click and a peak of -2.6 dBFS.
- Three failure pages (no Web Audio, constructor throws, every file 404): zero page errors.

What this cannot tell: whether it sounds good, whether the fade lengths feel right, and anything about Safari. Playwright's WebKit on Linux is not iPhone Safari and I did not run it.

One finding from the test: the division bell at manifest gain 0.6 reads RMS 0.10 against 0.035 for the music. The effects are peak-normalised, which makes sustained ones far too loud (telephone -10.5 LUFS, bells -11.6 LUFS, against -21 to -24 for the others). Effects need loudness targets of their own: about -20 LUFS for foreground effects and -30 for beds.

## 5. Sound effects

### Synthesised and analysed

`sfx/synth_sfx.py` builds these from what the object does; `sfx/analyse_sfx.py` checks them against the real numbers (`sfx/out/sfx_analysis.jsonl`).

| Effect | How it is made | Check |
|---|---|---|
| Telephone ring (two-gong desk set) | Clapper at 20 Hz striking two cup gongs at 1,330 and 1,660 Hz with inharmonic partials, a tick per strike, the housing's resonance, a small room. Two seconds on, for the engine to repeat every six. | Strongest partials measured at 1,330 and 1,661 Hz. The 20 Hz strike rate did not show in my envelope measurement, because the gongs ring longer than the gap between strikes; whether it sounds like a ring or a continuous tone needs an ear. |
| Division bells | One 880 Hz gong, 14 strikes a second, stone-corridor reverb, cut to loop at 6.000 s with the ring carried over the seam. | Partials at 880, 2,387, 4,530 Hz as designed. |
| Teletype | Motor hum at 60, 120, 180 Hz and gear noise; a clutch click every cycle and a print strike on 83% of cycles at a machine-steady ten characters a second. Loops at 6.000 s. | Measured strike rate 10.0 Hz, strongly periodic (23 times the median). Hum at 59, 121, 186 Hz. |
| Typewriter | Six single keys (key click, type bar on platen with modes near 190, 410 and 2,350 Hz, bar falling back) and a typed line with uneven human gaps, margin bell and carriage return. | 17 onsets in 4 s; attack under 1 ms. |
| Television switching on | Switch, degaussing hum falling over half a second, line whistle at 15,734 Hz rising, snow with the field rate in it, crackle. | Peaks at 59, 121, 180 and 15,735 Hz. |
| Gavel | Three knocks, five damped wood modes, chamber reverb. | Three onsets; modes at 307, 622, 1,187, 2,059, 3,313 Hz. |
| Rubber stamp | Low thump, rubber slap, lift-off. | Attack 2.7 ms, centroid 237 Hz. |

My judgement on which will convince: the teletype, television, division bells and gavel are mechanical and periodic and should hold up. The telephone is plausible but unproven. The typewriter and stamp are the least sure: real ones have a complexity of rattle that a few modes and noise bursts do not.

### Need recordings

A murmuring chamber, "hear, hear", desk-thumping, applause, the election-night crowd, and paper (a page turned, a sheet pulled from a machine). Human crowds and paper cannot be synthesised convincingly this way. The Peace Tower carillon could be either.

### Sources: not finished

- The Wikimedia Commons API answered 429 or "search too busy" to almost every request from this machine across three attempts with pauses. I have no verified list of files.
- Ordinary Commons pages are reachable. `sfx/find_sources_html.py` reads a category page, then each file page, and extracts licence and author. It worked on one category: `Sounds of telephones` lists 30 audio files, of which the six I checked were two public domain (test tones, not useful) and four CC BY-SA. The other category names I guessed do not exist, so the right categories still have to be found by hand.
- One real finding: the only applause file I reached (from Beeld en Geluid) is CC BY-SA 3.0. Share-alike is not a plain attribution licence; the owner's rule needs a decision on whether BY-SA is acceptable for a sound mixed into the game.
- Reachable and worth trying next: bigsoundbank.com (200), archive.org (200; its search works but mixes in commercial recordings marked public domain, so each item needs checking), nps.gov sound library (200, US government work). freesound.org returns 403 from here.
- Parliamentary recordings are not a source: House of Commons broadcasts are under the Speaker's permission, not public domain. "Hear, hear" and the chamber murmur should be recorded fresh or built from public-domain crowd recordings.

## 6. Cue sheet

18 cues. Loops are bar-exact and carry a tail for the overlap method. All are original unless marked. Lengths at the stated tempo.

| # | Cue | Used for | Mood | Tempo, key | Instruments | Length | Kind |
|---|---|---|---|---|---|---|---|
| 1 | The Hill, 1979 | Title | Stately, warm | 72, E flat major | Horn, strings, tine piano, steel guitar, piano, timpani | 64 s | Through-composed, restarts (done) |
| 2 | Wellington Street | The Hill by day, forums | Brisk, civil, a little wry | 80, B flat major | Pizzicato strings, clarinet, tine piano, bass; distant bell notes | 24 bars, 72 s | Loop |
| 3 | The Desk at Night | Office, in-tray, letters, writing | Quiet, absorbed | 60, D minor (no leading tone) | Tine piano, piano, strings, bass | 16 bars, 64 s | Loop (done) |
| 4 | Order | The House, debate | Grave, spacious | 66, C minor to E flat | Low strings, bassoon, clarinet, horn pedal, soft timpani | 24 bars, 87 s | Loop |
| 5 | Question Period | QP | Quick, combative | 112, D minor | Staccato and pizzicato strings, muted trumpet, snare with brushes, timpani | 32 bars, 69 s | Loop |
| 6 | The Bells | A division | Held breath | 60, G pedal | String tremolo, low piano, timpani pulse, over the division-bell effect | 12 bars, 48 s | Loop, then a 6 s stinger for the result (two endings: carried, lost) |
| 7 | The Wire | Newsroom | Busy, nocturnal | 126, A dorian | Tine piano ostinato, upright bass, string machine, light percussion, over the teletype effect | 32 bars, 61 s | Loop |
| 8 | Top of the Hour | Newscast opening | Authority in eight seconds | 120, D major | Brass, string machine, timpani | 8 s | Stinger. Written fresh; must be checked by ear against every real newscast theme before use. |
| 9 | The Trail | Campaign, by region | Open road | 100, G major | One 32-bar tune in three settings of identical length so the engine can swap them on the bar: East (fiddle, guitar, accordion, foot percussion), Centre (piano, brass band, snare), West (steel-string and 12-string guitar, harmonica, bass) | 32 bars, 77 s each | Loop, three files |
| 10 | The Count | Election night, build | Rising | 96, E minor | Three layers on one grid (pulse and low strings; add ostinato strings and tine piano; add brass and timpani), brought in as results arrive | 24 bars, 60 s each layer | Loop, three stems |
| 11 | Victory | Result, won | Release | 80, E flat major | Full orchestra on the title theme's second strain | 40 s | Stinger with ending |
| 12 | Defeat | Result, lost | Dignified | 54, C minor | Solo cello and piano on the title theme's first strain | 45 s | Stinger with ending |
| 13 | Rideau Hall | Swearing-in | Ceremony | 60, B flat major | Strings, harp, horn, solo trumpet | 15 bars, 60 s | Loop; optional 20 s own-recorded O Canada for the oath |
| 14 | The Floor | Convention | Noise and brass | 120, F major | Brass band, snare, bass drum, over a crowd bed | 32 bars, 64 s | Loop |
| 15 | The Bank and the Court | Bank of Canada, Supreme Court | Sober, exact | 58, A minor | Clarinet, bass clarinet, piano, string quartet | 16 bars, 66 s | Loop |
| 16 | Departures | Travel abroad | Jet-age ease | 96, F major sevenths | Tine piano, nylon guitar, flute, string machine, bass | 24 bars, 60 s | Loop |
| 17 | Waiting | Between turns | Light, patient | 72, C major | Pizzicato, tine piano, a clock-like figure; two middle sections the engine alternates | 12 bars, 40 s | Loop |
| 18 | In Memoriam | Obituary | Still | 50, A flat major | Piano and cello | 50 s | Through-composed, plays once |

The theme, Victory and Defeat share one tune so the score has an identity.

### Existing tunes

Status below is from my knowledge. I did not verify it against sources in this run, and each must be confirmed before use. Canada's term is life plus 70 years since 30 December 2022, without reviving works already expired, so works of authors who died in 1971 or earlier are public domain there.

| Tune | Status | Note |
|---|---|---|
| O Canada | Public domain. Music Calixa Lavallée (died 1891), 1880. The National Anthem Act of 1980 placed words and music in the public domain. | In 1979 it was not yet the anthem by statute (1 July 1980). Use with care for period accuracy. |
| God Save the Queen | Public domain, anonymous, 18th century. | The royal anthem in 1979. |
| The Maple Leaf Forever | Public domain. Alexander Muir (died 1906), 1867. | Instrumental only; the 1997 replacement lyrics are not public domain. |
| Vive la Canadienne | Traditional, public domain. | Published band arrangements may be protected; make our own. |
| À la claire fontaine, Un Canadien errant (1842), Alouette | Traditional or 19th century, public domain. | Useful for the Quebec trail. |
| Westminster Quarters (1793) | Public domain. | What the Peace Tower clock plays. |
| Vice-Regal Salute | Built from God Save the Queen and O Canada, both public domain. | Our own arrangement for Rideau Hall. |

Never use, however tempting for the period: Gens du pays and Mon pays (Vigneault), the hockey broadcast theme, Ca-na-da (Gimby), Log Driver's Waltz, Four Strong Winds, Song for the Mira, Squid Jiggin' Ground. Treat Farewell to Nova Scotia as doubtful (the known version comes from a 1930s collection). No broadcast or sports theme is imitated anywhere.

## 7. Setup

`setup/setup.sh` installs fluidsynth, both soundfont packages (`fluid-soundfont-gm`, `musescore-general-soundfont-lossless`), ffmpeg, sox, lame and Python 3.12 with numpy and scipy, retries when the package lock is held, checks that scipy loads and that ffmpeg has libmp3lame, and fetches Salamander unless `WITH_SALAMANDER=0`. I checked its syntax; I did not run it on a clean machine.

Rule: rendered audio is committed (proposed `allpol/assets/audio/music/*.mp3` and `sfx/*.mp3`), with the sources (`cues/`, `pipeline/`, `sfx/`) beside it. The game needs only the MP3s. Soundfonts, WAV masters and stems are never committed. Every outside sample set gets a line in `assets/CREDITS.md`: FluidR3 GM (Frank Wen, MIT), MuseScore General (S. Christian Collins and others, MIT), Salamander Grand Piano (Alexander Holm, CC BY 3.0).

## 8. Gemini music generation

Not checked. The test request returned 400, not 200, so the condition was not met. Nothing was spent.

## What to decide or do next

1. Someone listens to the two cues and the effects. Everything else waits on that.
2. Get VSCO-2 CE onto a build machine (it needs GitHub access and sfizz) and re-render the theme with its horn; compare.
3. Decide whether CC BY-SA recordings are acceptable, then finish the effects source list.
4. Give effects loudness targets.
5. Test on a real iPhone: first-tap unlock, the silent switch, memory with two decoded cues.

## Files

All under `/home/user/realism-work/proto/audio/` unless a full path is given.

- `build.sh`, `setup/setup.sh`
- `pipeline/score.py`, `render.py`, `analyse.py`, `check_harmony.py`, `compare_sf.py`, `encode_compare.py`, `sf2info.py`
- `cues/main_theme.py`, `cues/desk_underscore.py`
- `out/main_theme.wav`, `out/desk_underscore.wav`, each with `.json` (render facts) and `.analysis.json`; `out/harmony_check.txt`; `out/encodes/` (24 encodes, two `.encodes.txt`, two `.encodes.json`); `out/stems/*/*.mid`
- `compare/soundfont_compare.txt` and `.json`; `compare/main_theme.fluid.wav` and `main_theme.musescore.wav` (the theme through each soundfont alone; rendered before the voicing fixes)
- `sfx/synth_sfx.py`, `sfx/analyse_sfx.py`, `sfx/out/` (13 WAVs, `sfx_meta.json`, `sfx_analysis.jsonl`)
- `sfx/find_sources.py`, `find_sources_by_category.py`, `find_sources_html.py`; `sfx/sources/commons_html.json` and logs
- `engine/allpol-audio.js`, `manifest.js`, `demo.html`, `test-engine.mjs`, `test-output.txt`, `test-results.json`, `engine/audio/music/` (two MP3s, two WAVs), `engine/audio/sfx/` (13 MP3s)
- `/home/user/realism-work/research/downloads/salamander-sf2/` (the Salamander archive and soundfont), `/home/user/realism-work/research/downloads/freepats-page/page.html`
- `/home/user/realism-work/research/music.md` (this report)
