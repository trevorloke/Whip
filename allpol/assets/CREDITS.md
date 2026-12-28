# AllPol credits

Every picture and sound in AllPol is listed here with who made it, where it came from, its licence and what was changed. The list is written by a tool from one record kept beside each file, so nothing ships without an entry.

## What the game is made of

- **Photographs of real places** come from archives and libraries under open licences. Only four kinds are accepted, as the source's own record states them: public domain, CC0, CC BY and CC BY-SA. Each entry names the author, the source page, the licence, the licence our own cropped and graded file is offered under, and what we changed. A graded crop of a share-alike photograph is offered under that same licence.
- **Renders and textures** are made for the game by the scripts in `allpol/tools/`: the paper, leather, wood, brass and film-grain tiles from noise alone, and the desk and window plates in Blender. They are original to the project. Where a render contains an outside photograph (the view behind the office window), that photograph has its own line.
- **Generated pictures** of invented people and generic scenes are made on our own machine by an open model, from fixed prompts in the repository. They depict no real person and no real building, and carry no lettering. Each entry names the model, its licence, the checkpoint, the prompt and the seed, and the two people who looked at it.
- **Music and sound** are composed and rendered for the game. Each entry names the sample sets used and their licences. A recording from outside is listed like a photograph.
- **Drawing made in code** under `allpol/art/` (the printed maps, the seating plan of the House, newspaper nameplates, broadcast title cards and the older drawn pictures still in use) is original to the project.

No real person is ever generated, drawn or altered. A real building is only ever shown by a real photograph.

## Real names, original pictures

The game names real 1979 newspapers, magazines and broadcasters. Their nameplates and title cards in AllPol are our own period-style lettering and ornaments: no outlet's logo, wordmark, typeface artwork or emblem is copied or traced. The four 1979 parties are shown with their real logos of the period (see "Party logos" below). Every newspaper page carries the line "AllPol: a work of fiction", and the stories and quotes in them are game inventions, not those outlets' work. Poll numbers are simulated; when the game shows a real polling firm's name, the figures are still game inventions.

## In this build

34 recorded items: 8 photographs, 0 photographs under share-alike, 14 renders and textures, 9 generated pictures, 3 pieces of music and sound.

Share-alike: 0 of the recorded items are under a share-alike licence, and so is one party logo (`pc.png`).

## Photographs

Real photographs under public domain, CC0 or CC BY terms, as each source states them. Our cropped and graded files are offered under the terms shown.

| Picture | What | Author | Date | Source | Licence | Our file is offered under | Changes |
|---|---|---|---|---|---|---|---|
| `cover-unity` | Tour de la Paix de l'édifice du parlement à Ottawa (3933997015).jpg | abdallahh from Montréal, Canada | 2009-08-15 11:49 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Tour_de_la_Paix_de_l%27%C3%A9difice_du_parlement_%C3%A0_Ottawa_(3933997015).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | CC BY 2.0 | Scaled from 2848x4288 to 1920 px wide by Wikimedia's thumbnailer. Graded as a colour slide of the period (tools/art/treat.py grade --balance 0: levels, halation, the stock's curves, a slight fall-off of light). Nothing but the tower, the flag and the sky is in the frame. Cropped to 3:4 (1920x2560 at 0,250); resized to 600 and 330 px wide and encoded as AVIF. |
| `favicon-32` | The Parliament of Canada (27249878088).jpg | Michel Rathwell from Cornwall, Canada | 2010-08-28 09:59 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:The_Parliament_of_Canada_(27249878088).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | CC BY 2.0 | Scaled from 3504x2336 to 1920 px wide by Wikimedia's thumbnailer. Graded as a colour slide of the period (tools/art/treat.py grade --balance 0: levels, halation, the stock's curves, a slight fall-off of light). Nobody and no vehicle is in the frame; two small signs at the side doors and the peak of a tent at the right edge are, a few pixels each. Cropped to 1:1 (280x280 at 835,160); resized to 32 px wide and encoded as PNG. |
| `hill-summer` | The Parliament of Canada (27249878088).jpg | Michel Rathwell from Cornwall, Canada | 2010-08-28 09:59 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:The_Parliament_of_Canada_(27249878088).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | CC BY 2.0 | Scaled from 3504x2336 to 1920 px wide by Wikimedia's thumbnailer. Graded as a colour slide of the period (tools/art/treat.py grade --balance 0: levels, halation, the stock's curves, a slight fall-off of light). Nobody and no vehicle is in the frame; two small signs at the side doors and the peak of a tent at the right edge are, a few pixels each. Cropped to 16:9 (1920x1080 at 0,140); a second 780x975 crop for phones; resized to 1920 and 1280 and 640 px wide and encoded as AVIF and WebP. |
| `place-centre-block` | Centre Block - Canadian Parliament (14579970598).jpg | Tony Webster from Portland, Oregon, United States | 2014-07-26 17:10 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Centre_Block_-_Canadian_Parliament_(14579970598).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | CC BY 2.0 | Scaled from 5760x3840 to 3840 px wide by Wikimedia's thumbnailer. Cut to the upper 3840x2160 px of that copy; graded as a colour slide of the period (tools/art/treat.py grade: levels, halation, the stock's curves, a slight fall-off of light). Nobody and nothing later than 1979 is in the frame. Cropped to 16:9 (3840x2160 at 0,0); resized to 1920 and 1280 and 640 px wide and encoded as AVIF and WebP. |
| `place-peace-tower` | Tour de la Paix de l'édifice du parlement à Ottawa (3933997015).jpg | abdallahh from Montréal, Canada | 2009-08-15 11:49 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Tour_de_la_Paix_de_l%27%C3%A9difice_du_parlement_%C3%A0_Ottawa_(3933997015).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | CC BY 2.0 | Scaled from 2848x4288 to 1920 px wide by Wikimedia's thumbnailer. Graded as a colour slide of the period (tools/art/treat.py grade --balance 0: levels, halation, the stock's curves, a slight fall-off of light). Nothing but the tower, the flag and the sky is in the frame. Cropped to 16:9 (1920x1080 at 0,1600); a second 780x975 crop for phones; resized to 1920 and 1280 and 640 px wide and encoded as AVIF and WebP. |
| `place-senate` | Senate Chamber, Canadian Parliament Centre Block (14579981888).jpg | Tony Webster from Portland, Oregon, United States | 2014-07-26 16:54 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Senate_Chamber,_Canadian_Parliament_Centre_Block_(14579981888).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | CC BY 2.0 | Scaled from 5760x3840 to 3840 px wide by Wikimedia's thumbnailer. Cut to 2258x1270 px of that copy (from 911,1130), which leaves out the modern stage lamps on the upper ledges and the modern office chairs at the table; graded as a colour slide of the period (tools/art/treat.py grade --balance 0.2: levels, halation, the stock's curves, a slight fall-off of light). Small lamps remain on the ledges. Cropped to 16:9 (2258x1270 at 0,0); resized to 1920 and 1280 and 640 px wide and encoded as AVIF and WebP. |
| `title-hill` | The Parliament of Canada (27249878088).jpg | Michel Rathwell from Cornwall, Canada | 2010-08-28 09:59 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:The_Parliament_of_Canada_(27249878088).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | CC BY 2.0 | Scaled from 3504x2336 to 1920 px wide by Wikimedia's thumbnailer. Graded as a colour slide of the period (tools/art/treat.py grade --balance 0: levels, halation, the stock's curves, a slight fall-off of light). Nobody and no vehicle is in the frame; two small signs at the side doors and the peak of a tent at the right edge are, a few pixels each. Cropped to 16:9 (1920x1080 at 0,0); a second 780x975 crop for phones; resized to 1920 and 1280 and 640 px wide and encoded as AVIF and WebP. |
| `title-hill-tall` | The Parliament of Canada (27249878088).jpg | Michel Rathwell from Cornwall, Canada | 2010-08-28 09:59 | [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:The_Parliament_of_Canada_(27249878088).jpg) | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0) | CC BY 2.0 | Scaled from 3504x2336 to 1920 px wide by Wikimedia's thumbnailer. Graded as a colour slide of the period (tools/art/treat.py grade --balance 0: levels, halation, the stock's curves, a slight fall-off of light). Nobody and no vehicle is in the frame; two small signs at the side doors and the peak of a tent at the right edge are, a few pixels each. Cropped to 4:5 (1024x1280 at 463,0); resized to 780 px wide and encoded as AVIF and WebP. |

## Photographs under share-alike

Real photographs under a CC BY-SA licence. Our cropped and graded file of each is offered under that same licence.

None in this build.

## Renders and textures

Made for the game by the scripts in allpol/tools/. Original to the project; an outside photograph inside a render has its own line.

| Picture | What | Author | Source | Licence | Changes |
|---|---|---|---|---|---|
| `bond` | Bond paper grain (the older 256 px tile, kept until its last use is removed) | AllPol project | `tools/art/grain.mjs` | Original to the project | None: made from noise by the script; no outside image |
| `canary` | Canary paper grain (the older 256 px tile, kept until its last use is removed) | AllPol project | `tools/art/grain.mjs` | Original to the project | None: made from noise by the script; no outside image |
| `film-grain` | Film grain (the live layer over stage plates) | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |
| `leather-green` | Green desk leather | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |
| `manila` | Manila paper grain (the older 256 px tile, kept until its last use is removed) | AllPol project | `tools/art/grain.mjs` | Original to the project | None: made from noise by the script; no outside image |
| `metal-brass` | Brushed brass (the one plate a screen may have) | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |
| `newsprint` | Newsprint grain (the older 256 px tile, kept until its last use is removed) | AllPol project | `tools/art/grain.mjs` | Original to the project | None: made from noise by the script; no outside image |
| `paper-carbon` | Carbon-copy tissue | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |
| `paper-card` | Index card stock (card tabs, seat cards, the seating plan) | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |
| `paper-fine` | Fine paper fibre (bond, pink, canary and carbon stocks) | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |
| `paper-kraft` | Manila and kraft fibre (dossiers, folders, envelopes) | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |
| `paper-newsprint` | Coarse newsprint with flecks (newspapers, the telex roll) | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |
| `pink` | Pink slip paper grain (the older 256 px tile, kept until its last use is removed) | AllPol project | `tools/art/grain.mjs` | Original to the project | None: made from noise by the script; no outside image |
| `wood-walnut` | Walnut (the edge band on wide screens) | AllPol project | `tools/tex/textures.py` | Original to the project | None: made from noise by the script; no outside image |

## Generated pictures

Made on our own machine by an open model from fixed prompts. They depict no real person and no real building, and carry no lettering. Two people looked at every one.

| Picture | What | Model | Model licence | Checkpoint | Prompt and seed | Reviewed by | Changes |
|---|---|---|---|---|---|---|---|
| `fic_anne_marie_kostecki` | File print: Anne-Marie Kostecki | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `e2100ceccadb`, seed 198020 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25/fic_anne_marie_kostecki-c of tools/art/prompts.local.json (generated picture sha256 badd4318dfd0c4a5). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |
| `fic_claudette_vachon` | File print: Claudette Vachon | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `73dc534ff276`, seed 198003 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25/fic_claudette_vachon-a of tools/art/prompts.local.json (generated picture sha256 68e4794f80d72299). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |
| `fic_dorothy_ames` | File print: Dorothy Ames | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `adf26890ef99`, seed 198105 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25b/fic_dorothy_ames-d of tools/art/prompts.local.json (generated picture sha256 31fb6e4c9630286b). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |
| `fic_doug_inkster` | File print: Doug Inkster | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `c8e4e5f64959`, seed 198022 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25/fic_doug_inkster-b of tools/art/prompts.local.json (generated picture sha256 28e9f5a851061ec2). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |
| `fic_murray_fennimore` | File print: Murray Fennimore | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `f36a1c278802`, seed 198001 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25/fic_murray_fennimore-b of tools/art/prompts.local.json (generated picture sha256 0b7f605ac2dfe255). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |
| `fic_phil_garneau` | File print: Phil Garneau | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `666e5a86d597`, seed 198103 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25b/fic_phil_garneau-d of tools/art/prompts.local.json (generated picture sha256 4d173812f215eb9b). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |
| `fic_ray_dubchak` | File print: Ray Dubchak | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `013cd2e3671e`, seed 198101 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25b/fic_ray_dubchak-d of tools/art/prompts.local.json (generated picture sha256 4c8a14a2fe55a473). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |
| `fic_sandy_macrury` | File print: Sandy MacRury | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `8e582b5fc50b`, seed 198027 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25/fic_sandy_macrury-a of tools/art/prompts.local.json (generated picture sha256 5211e595bc64e0af). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |
| `fic_ted_wozniak` | File print: Ted Wozniak | Realistic Vision V6.0 B1 (SG161222/Realistic_Vision_V6.0_B1_noVAE, fp16 single file) with the sd-vae-ft-mse VAE (stabilityai, MIT) | creativeml-openrail-m | `c48bfd159cd7` | prompt `3389d01309c8`, seed 198204 | Art builder (batch A5), Lead reviewer (brief, lettering, period look, uncanny features; likeness to real people not judged) | Depicts no real person. Prompt fic25b/fic_ted_wozniak-e of tools/art/prompts.local.json (generated picture sha256 ff47a28eb1b5678c). File print: cropped to 4:5 on the eyes, grey, one tone curve, softened 0.9, grain 0.2, white border. Converted to one channel; encoded as AVIF at its baked size. |

## Music and sound

Composed and rendered for the game, with the sample sets each piece uses; outside recordings are listed with their own licences.

| Piece | What | Author | Source | Licence | Made with | Changes |
|---|---|---|---|---|---|---|
| `desk-at-night` | The Desk at Night | Composed for the project | `tools/audio/scores/desk_at_night.py` | Original to the project | MuseScore General (MuseScore_General_Full.sf2, v0.2.1); Salamander Grand Piano V3+20200602 (SF2 by FreePats) | none: rendered from our own score with the sample sets listed under samples |
| `hill-1979` | The Hill, 1979 | Composed for the project | `tools/audio/scores/hill_1979.py` | Original to the project | MuseScore General (MuseScore_General_Full.sf2, v0.2.1); Salamander Grand Piano V3+20200602 (SF2 by FreePats) | none: rendered from our own score with the sample sets listed under samples |
| `wellington-street` | Wellington Street | Composed for the project | `tools/audio/scores/wellington_street.py` | Original to the project | MuseScore General (MuseScore_General_Full.sf2, v0.2.1); Salamander Grand Piano V3+20200602 (SF2 by FreePats) | none: rendered from our own score with the sample sets listed under samples |

### Sample sets

The instruments are played from these sample sets. Each is listed once, with its author and its licence as its own notes state it.

| Sample set | Author | Source | Licence | Used in |
|---|---|---|---|---|
| MuseScore General (MuseScore_General_Full.sf2, v0.2.1) | S. Christian Collins, Michael Cowgill, Frank Wen and others | Debian package musescore-general-soundfont-lossless 0.2.1-1 | MIT; its ensemble strings are from Versilian Studios Chamber Orchestra 2 Community Edition (CC0) and some parts are public domain, as its own notes say | `desk-at-night`, `hill-1979`, `wellington-street` |
| Salamander Grand Piano V3+20200602 (SF2 by FreePats) | Alexander Holm | [freepats.zenvoid.org](https://freepats.zenvoid.org/Piano/SalamanderGrandPiano/SalamanderGrandPiano-SF2-V3+20200602.tar.xz) | Creative Commons Attribution 3.0 (http://creativecommons.org/licenses/by/3.0/) | `desk-at-night`, `hill-1979`, `wellington-street` |

## Party logos

The game identifies the four 1979 federal parties by their real logos of the period, in `allpol/assets/logos/`. They are the parties' marks, used only to identify the parties; AllPol is not affiliated with or endorsed by any party. Trademark rights, where they still exist, belong to the parties or their successors.

| File | What | Author | Source | Licence | Changes |
|---|---|---|---|---|---|
| `pc.png` | Progressive Conservative Party of Canada logo, 1968–1988 | The party's mark; drawn by Fer1997 | Wikimedia Commons, `File:PC Party logo, 1968-1988.svg` | CC BY-SA 4.0 | Wikimedia's 500-pixel rendering of the drawing, unaltered |
| `lib.png` | Liberal Party of Canada logo, 1968 | The party's mark; the drawing's uploader is named on the source page | Wikimedia Commons, `File:Liberal Party logo 1968.svg` | Public domain (simple text and shapes) | Wikimedia's 500-pixel rendering of the drawing, unaltered |
| `ndp.png` | New Democratic Party logo, 1974–1984 | The party's mark; the drawing's uploader is named on the source page | Wikimedia Commons, `File:NDP logo, 1974-1984.svg` | Public domain (simple text and shapes) | Wikimedia's 500-pixel rendering of the drawing, unaltered |
| `sc.png` | Social Credit Party of Canada logo, 1979–80 elections | The party's mark; the drawing's uploader is named on the source page | English Wikipedia, `File:Social Credit fed logo 79-80.svg` | Copyrighted logo, shown on Wikipedia as fair use for identification | Wikimedia's 500-pixel rendering of the drawing, unaltered |

## Fonts

Web fonts are loaded from Google Fonts in one request. Every use has a system-font fallback.

| Family | Used for | Author | Source | Licence | Changes |
|---|---|---|---|---|---|
| Archivo | Labels, keys, numerals, brass and broadcast graphics | Omnibus-Type | Google Fonts, https://fonts.google.com/specimen/Archivo | SIL Open Font License 1.1 | None |
| Newsreader | Everything meant to be read | Production Type | Google Fonts, https://fonts.google.com/specimen/Newsreader | SIL Open Font License 1.1 | None |
| Courier Prime | Everything typed: memoranda, slips, telex, card tabs | Alan Dague-Greene | Google Fonts, https://fonts.google.com/specimen/Courier+Prime | SIL Open Font License 1.1 | None |
| UnifrakturMaguntia | Blackletter nameplates of the classic broadsheets | j. 'mach' wust | Google Fonts, https://fonts.google.com/specimen/UnifrakturMaguntia | SIL Open Font License 1.1 | None |

## About this file

This file and `credits.json` are written by `allpol/tools/credits/build.mjs` from the record kept beside each asset (`items/<id>.json`) and from `allpol/assets/credits/static.md`. To change a credit, change the record and run the tool.
