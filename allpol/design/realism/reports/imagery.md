# Realistic imagery: sources and tested recipes

Research run of 27 December 2026 (UTC 22:51 to 23:33, about 42 minutes). Nothing in the repository was edited. Scripts are in `/home/user/realism-work/proto/imagery/`, downloads in `/home/user/realism-work/research/downloads/commons-*`, working data in `/home/user/realism-work/research/commons/`.

## Summary

- **No image-generation key is in place.** All three providers rejected the dummy key, so no image was generated and nothing was spent. The recipe, style source, prompts and a generation script (dry-run tested only) are ready for the moment a key exists.
- **Real photographs under open licences exist in quantity for places and objects, thinly for the period itself, and unevenly for people.** Parliament Hill outside and inside (Senate chamber, Hall of Honour, Confederation Hall, corridors, Library), Rideau Hall, the Bank of Canada, prairie elevators and period office machines are well covered by CC BY and CC BY-SA photographs, almost all taken 2005 to 2022. Genuine 1979 colour photographs of Canada under CC BY exist but are few (one photographer's cross-country set, plus public-domain railway slides).
- **Real people:** of the 60 most prominent figures, 20 have a period photograph (1968 to 1985) on Commons that the API reports as public domain or CC; 13 of those 20 rest only on a United States public-domain tag for 1978 to 1989 wire photographs, which does not settle their status in Canada. 9 more have only a non-period free photograph. 31 have none that I found.
- **The importer works** (`commons_import.py`): licence facts come from the Commons API for each file, only public domain, CC0, CC BY and CC BY-SA pass, and it writes a manifest and a `CREDITS.md` table. Results of the test run are in section 2.5.
- **A blocker the lead needs to know about:** Wikimedia limits clients without contact details in the User-Agent to 10 requests a minute per IP address, shared by every agent on this machine. Searches and downloads were refused (HTTP 429) most of the time. A User-Agent with a contact address or URL raises this to 200 a minute. I did not put any contact in the User-Agent; whether to do so, and which contact, is the owner's call.

## Part 1. Image generation

### 1.1 Key test (dummy key)

| Provider | Request | HTTP | Body |
|---|---|---|---|
| Google Gemini | `GET https://generativelanguage.googleapis.com/v1beta/models?pageSize=5` with `x-goog-api-key: dummy` | 400 | `API_KEY_INVALID`, "API key not valid" |
| OpenAI | `GET https://api.openai.com/v1/models` with `Authorization: Bearer dummy` | 401 | `invalid_api_key` |
| xAI | `GET https://api.x.ai/v1/models` with `Authorization: Bearer dummy` | 400 | "Incorrect API key provided" |
| xAI, second host | `GET https://api.grok.com/v1/models`, same header | 400 | not read |

No provider answered 200, so no key is being added by the proxy. No image was generated, no cost was incurred, and I cannot judge from evidence whether generated images would pass as photographs or hold one look. Canva was not used.

One thing to check when a key is saved: xAI's documentation now lives at `docs.grok.com` and gives the endpoint host as `api.grok.com`. A network secret is bound to one host, so a key saved for `api.x.ai` would not be added to requests for `api.grok.com`, and the other way round.

### 1.2 What the providers' documentation says (read 27 December 2026)

How this was read: the providers' own pages through WebFetch, which returns a summary written by a small model; two of the pages were too long to read whole. Model ids, field names and prices below are as that reading gave them. Before the first paid run, list the models from the live API (`GET .../models`) and correct any id that differs.

#### Google Gemini API

- Pages: `aistudio.google.com/docs/image-generation` and `.../docs/pricing` (the old `ai.google.dev` addresses redirect there).
- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/interactions`. Headers: `x-goog-api-key`, `Content-Type: application/json`, `Api-Revision: 2026-05-20`.
- Body:

```json
{
  "model": "gemini-nano-banana-2.1",
  "input": [{"type": "text", "text": "PROMPT"}],
  "response_format": {"type": "image", "mime_type": "image/jpeg", "aspect_ratio": "16:9", "image_size": "2K"}
}
```

- Image models named: `gemini-nano-banana-3`, `gemini-nano-banana-2.1`, `gemini-3.1-flash-image`, `gemini-3.1-flash-lite-image`, `gemini-3-pro-image`, `gemini-2.5-flash-image` (deprecated, shuts down 15 March 2027). Imagen is no longer offered through this API.
- Aspect ratios: 1:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9 on every model; the Nano Banana models and 3.1 Flash Image add 1:4, 4:1, 1:8, 8:1.
- Sizes (`image_size`, upper-case K): 1K, 2K, 4K; Nano Banana 3 adds 8K; 3.1 Flash Image adds 512 px. Examples for Nano Banana 2.1: 16:9 is 1376x768 at 1K, 2752x1536 at 2K, 5504x3072 at 4K; 3:4 is 896x1200, 1792x2400, 3584x4800; 4:3 is 1200x896, 2400x1792, 4800x3584.
- Price per image, standard / batch:

| Model | 1K | 2K | 4K | 8K |
|---|---|---|---|---|
| `gemini-nano-banana-3` | $0.0336 / $0.0168 | $0.0504 / $0.0252 | $0.113 / $0.0567 | $0.3402 / $0.1701 |
| `gemini-nano-banana-2.1` | $0.0336 / $0.0168 | $0.0504 / $0.0252 | $0.113 / $0.0567 | not offered |
| `gemini-3.1-flash-lite-image` | $0.0336 / $0.0168 | not listed | not listed | not offered |
| `gemini-3.1-flash-image` | $0.067 | $0.101 | $0.151 | not offered (512 px: $0.045) |
| `gemini-3-pro-image` | $0.134 | $0.134 | $0.24 | not offered |

- No free tier for image output. "Thinking" tokens are billed on top by default.
- Batch: every image capability can run through the Batch API at half price.
- Limits and rules stated: up to 14 reference images per request (the documented way to hold characters and objects consistent); the model may not return the exact number of images asked for; `max_output_tokens` must be omitted; allow a 300-second client timeout for large outputs; every generated image carries an invisible SynthID watermark; Search grounding will not use real-world images of people.
- People: the documentation shows photographic portraits of invented people as ordinary examples and names no person-generation switch. Google's Generative AI Prohibited Use Policy forbids "impersonating an individual (living or dead) without explicit disclosure, in order to deceive", "misleading claims related to governmental or democratic processes" made to deceive, and "misrepresenting the provenance of generated content by claiming it was created solely by a human, in order to deceive".

#### OpenAI

- Page: `developers.openai.com/api/docs/guides/image-generation` (redirect from `platform.openai.com`).
- Endpoint: `POST https://api.openai.com/v1/images/generations` (edits: `/v1/images/edits`). Header: `Authorization: Bearer KEY`.
- Body:

```json
{
  "model": "gpt-image-2.5-flare",
  "prompt": "PROMPT",
  "n": 1,
  "size": "1536x864",
  "quality": "high",
  "output_format": "jpeg",
  "output_compression": 92,
  "moderation": "auto"
}
```

- Models named: `gpt-image-2.5-flare` (fast everyday generation), `gpt-image-2.5-sunburst` (editing precision), `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`; `gpt-image-2` still appears in the price table.
- Sizes: recommended 1024x1024, 1536x1024, 1024x1536. The 2.5 and 2.6 models take any `WIDTHxHEIGHT` with both sides multiples of 16, aspect between 1:3 and 3:1, no side over 3840, total pixels between 655,360 and 8,294,400. Above 2560x1440 is called experimental on 2.5.
- Quality: `low`, `medium`, `high`, `xhigh`, `max`, `auto`. Output: `png` (default), `jpeg`, `webp`; `background` may be transparent.
- Price per image (output tokens at $30 per million, input tokens extra), 1024x1024 / 1536x1024:

| Model | low | medium | high | xhigh | max |
|---|---|---|---|---|---|
| GPT-Image-2.5 | $0.0059 / $0.0047 | $0.0132 / $0.0103 | $0.0527 / $0.0412 | $0.0937 / $0.0738 | $0.2107 / $0.1646 |
| GPT-Image-2.6 | $0.0247 / $0.0199 | $0.0435 / $0.0340 | $0.0527 / $0.0412 | $0.0937 / $0.0738 | $0.2107 / $0.1646 |
| GPT-Image-2 | $0.0059 / $0.0047 | $0.0527 / $0.0412 | $0.2107 / $0.1646 | n/a | n/a |

- Limits stated: up to about two minutes per complex image; text placement, recurring characters and exact composition are named weak points. API Organization Verification may be required before the image models can be used. `moderation` is `auto` or `low`; a blocked request returns `moderation_blocked`.
- Batch pricing for images: not found in what I read. Not confirmed either way.
- People: OpenAI's Usage Policies (effective 17 December 2026) prohibit "use of someone's likeness, including their photorealistic image or voice, without their consent", and prohibit political campaigning, election interference, deception and impersonation.

#### xAI

- Pages: `docs.grok.com/docs/guides/image-generations` and `docs.grok.com/developers/pricing` (redirect from `docs.x.ai`).
- Endpoint as documented: `POST https://api.grok.com/v1/images/generations`. Header: `Authorization: Bearer KEY`.
- Body as documented: `{"model": "grok-imagine-image-2.0", "prompt": "PROMPT"}`. The guide says count, aspect ratio, resolution and response format can be set but the part I could read did not give the field names; `n`, `aspect_ratio` and `response_format` in my script are assumptions to verify.
- Models and prices: `grok-imagine-image` $0.02 an image, `grok-imagine-image-2.0` $0.04 an image, flat. Up to 10 images a request. Batch API is supported with no discount.
- A request blocked for breaking the usage guidelines is still charged.
- People: nothing stated in the pages read.

#### Cost of a library (documented prices)

| Library size | Gemini Nano Banana 2.1 at 2K | same, batch | OpenAI 2.5 `high` 1536x1024 | xAI 2.0 |
|---|---|---|---|---|
| 100 images | $5.04 | $2.52 | $4.12 | $4.00 |
| 300 images | $15.12 | $7.56 | $12.35 | $12.00 |

Budget three times that: a fair share will be rejected at review for letter-like marks, wrong period detail or a face that could be taken for someone real.

### 1.3 The generation script

`/home/user/realism-work/proto/imagery/gen_image.py PROVIDER OUT_DIR [--only ID ...] [--cap-usd 1.00] [--size 2K] [--quality high] [--dry-run]`

- Tested with `--dry-run` only (prints the exact request; prompts are about 2,000 to 2,400 characters). **Not tested against a live provider.**
- A prompt is always style + people rule + subject + exclusions, and the subject comes only from `prompts.json`. There is no argument through which free text can reach a prompt, so player-typed text cannot.
- Any prompt containing the name of a person in `data/people-1979.json` is refused.
- A spend cap is counted from the documented price before each request (default $1.00).
- Each request, its duration, price, output file and hash go to `generation-log.jsonl` with `reviewed: false`.
- The key never appears: the header carries a placeholder and the proxy substitutes the saved secret.

### 1.4 The style source (shared by every prompt)

Kept in `/home/user/realism-work/proto/imagery/prompts.json`.

**Style paragraph (prefix):**

> Colour photograph made in Canada in 1979 by a working press or government photographer. 35 mm Kodak Ektachrome 200 slide film pushed one stop, or Kodacolor 400 negative for interiors; a 35 mm or 50 mm prime lens at f/2.8 to f/5.6, eye level, on a tripod or braced against a doorframe. Available light only: low winter sun, overcast sky, tungsten desk lamps, fluorescent tubes, with no flash and no studio lighting. Warm tungsten and cool daylight are left mixed and uncorrected. The palette is the film's own: slightly faded blacks, amber and oak browns, olive and bottle green, oxblood leather, brass, cream paper, slate-blue snow shadows. Visible fine film grain, gentle halation around lamps and windows, slight vignetting, natural lens softness at the edges; highlights roll off softly. Period-correct materials and wear: wood veneer, wool, brass, Bakelite, enamelled steel, newsprint, cigarette-era patina, scuffed floors. Plain documentary framing with the subject in the middle third and calm areas above and below.

**Exclusions (suffix):**

> No lettering of any kind: no words, letters, numerals, signs, labels, nameplates, newspaper headlines, book titles, licence plates, clock numerals or screen captions; every surface that would carry writing is blank, blurred, turned away or out of frame. No logos, emblems, flags with devices, coats of arms or trademarks. No real person and no likeness of any real person, living or dead. No modern objects (nothing made after 1979). No illustration, painting, 3D render, HDR, lens flare effects, borders, frames, watermarks or captions.

**People rule for places, objects and events:**

> Any people are small, anonymous and incidental: seen from behind, in silhouette or at a distance, never facing the camera.

**People rule for fictional portraits (replaces the one above):**

> The sitter is an invented person who resembles no real individual, public figure or politician. Ordinary, unremarkable features; not glamorous. Official portrait of the period: seated or standing three-quarter view against a plain mottled grey-brown studio backdrop, one large soft key light from camera left and a weak fill, head and shoulders with space above the head. Wardrobe of 1979: wool suit with wide notched lapels, wide patterned tie, or a tailored jacket with a bow blouse; period haircut and, sometimes, large plastic-framed glasses. No pins, badges, rosettes or insignia.

**Example subjects** (the full set of seven is in `prompts.json`):

- Place: "A Gothic Revival parliament building with a tall central clock tower, seen across a wide snow-covered lawn at dusk in January. Deep blue sky with the last orange light on the horizon, warm yellow windows, sodium street lamps just coming on, ploughed paths, bare elms, breath-cold air. The clock face is too distant and softly lit to read."
- Object: "A black rotary-dial desk telephone and a grey office electric typewriter side by side on a scratched oak desk, photographed from a seated person's eye line. A sheet of blank paper is in the typewriter. The dial's finger wheel is seen at an angle so its ring is plain and unmarked. Window light from the left, a cold cup of coffee at the edge of frame."
- Event: "Election night in a hotel ballroom: a crowd of campaign workers seen from the back of the room, all facing away toward a brightly lit empty stage with a plain curtain and a bare lectern with a cluster of microphones. Balloons in nets at the ceiling, plain coloured placards held up with their blank backs to the camera, cigarette haze in the television lights, a film camera on a tripod in silhouette."
- Fictional portrait: "A man of about fifty-five with thinning grey hair combed to the side and a heavy, tired, kindly face, in a brown wool suit and a wide rust-striped tie. Composed, mouth closed, looking just past the lens."

**Rules that bind every generated image** (from the owner's note, enforced in the script or at review):

1. It never depicts or resembles a real person. No real name ever enters a prompt (script check), and a reviewer rejects any face that could be taken for a known person. A generated face is never given to a real person in the game.
2. It carries no lettering. The prompt forbids it, and a reviewer looks at every image at full size, because models still put pseudo-letters on signs, dials, book spines and clock faces. Rotary dials, typewriter keys and television knobs are the likely failures; the prompts angle or blank them.
3. No player-typed text reaches a prompt (prompts come from a fixed file).
4. A spend cap applies to every run.

**Holding one look across a library** (untested, because nothing could be generated): fix the style paragraph; generate three or four anchor images first, have them approved, then pass them as reference images on every later request (Gemini documents up to 14 references; OpenAI's edits endpoint takes input images); and run every image, generated or real, through the same finishing grade (`grade1979.sh`, section 2.6). Portrait consistency is the weak point each provider itself names.

## Part 2. Real photographs under open licences

### 2.1 How it was searched, and what got in the way

- Tooling: `commons.py` (API helper: search, category listing, `imageinfo` with `extmetadata`, licence classifier, disk cache, pacing and Retry-After handling), `commons_find.py` and `commons_batch.py` (search plans), `commons_import.py` (importer).
- **Rate limits.** Wikimedia's published limit for a client identified only by IP address is 10 requests a minute, across the API, the wiki pages and the media host. This machine's address is shared with the other agents, one of which was also querying Commons. In practice most direct requests returned 429. A 125-query search plan completed 1 query in about five minutes and was abandoned.
- **Search filter.** Adding `filetype:bitmap` to a search made Commons answer `cirrussearch-too-busy-error`; through the search generator that error arrives as an empty result, which looks like "no hits". The helper no longer uses the filter and no longer caches empty answers.
- **What worked.** Discovery was done by reading the same Commons API URLs through WebFetch (a different network path), listing title, size, licence, author and date. Category listings always worked; full-text searches failed when several ran at once. Every file actually imported had its licence read again directly from the API by the importer.
- **Not available:** Openverse (which also indexes Flickr, including Library and Archives Canada's account) allows 10 anonymous searches a day per address and that allowance was already used up. Flickr's own API needs a key.
- **Consequence:** coverage below is a sample, not a census. Categories I could not list or search before time ran out: the House of Commons chamber interior as a category of its own, the Press Gallery, the Langevin Block and Supreme Court (my guessed category names were empty), the old Ottawa airport, Toronto, Vancouver, Alberta, the North, newsrooms, 1970s televisions, campaign buttons, election night and Question Period.

### 2.2 What exists, by subject

Licences are as the Commons API reported them. "Modern" means taken 2005 to 2022.

| Subject | What was found | Licence | Period or modern | Verdict |
|---|---|---|---|---|
| Centre Block exterior | Dozens of high-resolution frontal and oblique views: `File:Centre Block - Parliament Hill.jpg` (Saffron Blaze, 3384 px), DXR's 2017 set (5358 px), Ken Lund's 2016 set (about 25 files), Concierge.2C's 2011 set | CC BY-SA 2.0 to 4.0 | Modern | Good. The building is unchanged; watch for cranes, stages, security bollards and tourists. |
| Parliament in winter, dusk or night | `File:Library of the Parliament in Ottawa during Winter.jpg` (1985x3530); `File:Parliament Hill, Ottawa, Canada, night view.jpg` | CC BY-SA 4.0 | Modern | Thin. The night view has a concert stage in it. A winter-dusk hero view was not found; a candidate for generation or a 3D render. |
| Senate chamber | Tony Webster's 2014 set, five files up to 5760x3840 | CC BY 2.0 | Modern | Excellent. Room unchanged since the 1920s. |
| House of Commons chamber | Not found as an open photograph in what I could list. `File:Canadian Parliament (14579991959).jpg` and `File:House of Commons Foyer (14763463191).jpg` (Tony Webster) are the nearest | CC BY 2.0 | Modern | Gap. See 2.5 for what those two files show. |
| Hall of Honour, Confederation Hall, corridors | `File:Hall Peace Tower Centre Block Ottawa Parliament.jpg`, `File:Inside Rotunda Center Block Peace Tower Parliament Ottawa.jpg`, `File:Brass railing stairs Interior Centre Block.jpg` (EgorovaSvetlana, 2010); `File:Corridor au Parlement (2184561158).jpg`; `File:Hallway leading to the library (2289587288).jpg`; shankar s.'s 2015 set of the central lobby and Memorial Chamber | CC BY-SA 4.0, CC BY 2.0, CC BY-SA 2.0 | Modern | Good. Several have Christmas decorations. |
| Library of Parliament | About 50 files, mostly exteriors; `File:Library of Parliament March 2012.jpg` (3264x4928); `File:Library at Parliament Hill.jpg` is dated 6 April 1980 and tagged public domain | CC BY, CC BY-SA, one PD | Mostly modern | Exterior good. Interior reading room not confirmed. |
| Prime Minister's office (period interior) | `File:Kakuei Tanaka and Prime Minister Trudeau in the Prime Minister's office 1974.jpg`, 600x471, Canadian government photograph | Public domain | 1974 | Shows the room in period, but two real people are the subject and it is small. Reference only. |
| Rideau Hall | `File:Ottawa - Rideau Hall.JPG` (3872x2592), `File:Rideau Hall - 01.jpg`, winter rink views | CC BY-SA 3.0 and 4.0, CC BY 2.0 | Modern | Good. |
| Bank of Canada | 20 files, for example `File:Bank of Canada March 2012.jpg` (4928x3264) | CC BY 2.0, CC BY-SA | Modern | Usable with care: the glass towers were finished in 1979, so the building is right, but street furniture is modern. |
| Langevin Block, Supreme Court, old airport | Guessed category names were empty; not searched further | | | Not covered. |
| Canada in 1979, colour | Barry Lewis's "Trans Canada 1979" set: five files at about 4400x3100 plus `File:Downtown Ottawa - 1979 (13544240635).jpg`; `File:MV Mardi Gras - Montreal, 1979.jpg` (René Beauchamp, CC BY-SA 3.0) | CC BY 2.0 | 1979 | The real thing: grain, colour and cars of the year. Few in number. The "Downtown Ottawa" title is doubtful (see 2.5). |
| Canadian railways and stations, 1979 | Roger Puta's slides posted by Marty Bernard and "railfan 44": Montreal Central Station, Mount Royal, St-Luc yard, September 1979, 2000 px | Public domain (dedicated by the uploader) | 1979 | Good period colour for travel scenes. |
| Prairie grain elevators | About 40 files, for example `File:Aneroid, Saskatchewan (3637466791).jpg` (6048x4032), `File:Chamberlain grain elevator.jpg` (5432x3617), `File:Avonlea Elevator (2194396650).jpg` | CC BY-SA 2.0 to 4.0, CC BY 2.0 | Modern | Good. Wooden elevators read as period. Painted company names are visible on most. |
| Atlantic harbour | `File:Peggy's Cove, Nova Scotia.jpg` (3872x2592) | CC BY-SA 2.0 | Modern | One confirmed; more surely exist. |
| Quebec, Toronto, Vancouver, Alberta, the North | Not reached | | | Not covered. |
| Typewriters | 30 files of IBM Selectrics, many museum photographs: `File:IBM Selectric I (1).jpg` (3543x2558, CC BY 4.0), `File:IBM Correcting Selectric II (1).jpg`, `File:IBM 72 im Unterricht (Sp).JPG` (about 1975, CC BY-SA 2.0 de) | CC BY 4.0, CC BY-SA, one CC0 | Mixed | Good. Museum shots on plain grounds suit cut-outs. |
| Rotary telephones | 40 files: `File:A classic rotary telephone sits on a wooden table beside an old typewriter.jpg` (4016x6016, CC BY 2.0), `File:2018-09-22 Yellow rotary dial telephone.jpg`, two CC0 studio shots | CC BY, CC BY-SA, CC0 | Modern | Good. |
| Teletype and wire copy | `File:Associated Press teletype.jpg` (1280x853), `File:Associated Press Wire Dallas Bulletin.jpg` (6000x4000, CC0), `File:CNCP TT.jpg` (a Canadian CNCP telex set, 714x462), museum teleprinters | CC BY 2.0, CC0, CC BY-SA 3.0 | Modern photographs of period machines | Usable; the Canadian one is small. |
| Ballot boxes | 20 files, none Canadian among those listed | CC BY-SA, CC BY, PD, CC0 | Modern | Weak for this game. |
| Televisions, newsrooms, campaign buttons | Category names I tried were empty; searches refused | | | Not covered. |
| Conventions | Alasdair Roberts's photographs of the June 1983 PC leadership convention (`File:Joe Clark PC LeadershipConvention 1983.jpg`, `File:Crosbie 1983.jpg`, 1500x2250) | CC BY 3.0 | 1983 | Real event photographs, properly licensed, but their subjects are real politicians. |
| Library and Archives Canada | Pre-1949 portraits by Arthur Roy (public domain by age), a 1968 National Film Board portrait, a 1974 Secretary of State photograph. No 1979 LAC photograph turned up in what I could list | Public domain | Not period | See 2.4 on Crown copyright: 1979 federal photographs are not public domain until 2030. |

### 2.3 The 60 most prominent real figures

List built from `data/people-1979.json`: 4 party leaders, the Governor General, the 30-member Clark cabinet, 10 premiers, House officers, the two listed NDP critics, and nine senior Liberals. For each, I read the lead image of the English Wikipedia article and that file's licence from the Commons API, and listed the Commons category for eight of them. Per-person searches were refused by the rate limit, so "none found" means none by this method, not that none exists. Working list: `/home/user/realism-work/research/commons/people60.json`.

**A. Period photograph (1968 to 1985) with a licence that does not depend on the UPI tag: 7 people**

| Person | File | Author | Year | Licence |
|---|---|---|---|---|
| Joe Clark | `File:JoeClark.jpg` (910x1102), `File:Joe Clark 1979.jpg` | "Canada Jack aka Jeremy Gilbert" | 17 May 1979 | CC BY-SA 3.0 |
| Joe Clark | Tokyo summit photographs from the Carter Library | United States government | June 1979 | Public domain (US federal work) |
| John Crosbie | `File:Crosbie 1983.jpg` (1500x2250) | Alasdair Roberts | 11 June 1983 | CC BY 3.0 |
| John Buchanan | `File:John Buchanan portrait 1973.jpg` (1434x1912) | Nova Scotia House of Assembly | 1973 | Public domain |
| René Lévesque | `File:Jean-Paul Bordeleau, René Lévesque, et Francois Gendron (1979).jpg` (5728x3824, group) | Ronald Brisson | 1979 | CC BY-SA 4.0 |
| Bill Davis | `File:William Grenville Davis (1979).jpg` (436x581) | Rob Croes for Anefo (Dutch National Archives) | 21 Sept 1979 | CC BY-SA 3.0 as reported |
| Bill Bennett | `File:Bill Bennett.jpg` (257x377, very small) | "Northwest" | 11 Dec 1985 | CC BY-SA 4.0 |
| Jean-Luc Pépin | `File:Jean-Luc Pepin portrait 1968 (edited).jpg` (883x1177) | National Film Board of Canada, via LAC | 1968 | Public domain |

**B. Period photograph whose only basis is the UPI public-domain tag: 13 people**

All are United Press International wire photographs from the Bettmann Archive, tagged `{{PD-US-1978-1989}}` (published in the United States without a copyright notice and not registered within five years). The uploader's stated reasoning is that UPI did not register or mark its photographs and that the country of origin is the United States because UPI published there first.

| Person | File | Year |
|---|---|---|
| Pierre Trudeau | `File:Pierre Trudeau 1979 (UPI press photo).jpg` (2457x1569); also a 1975 portrait | 1979 |
| Ed Broadbent | `File:Ed Broadbent 1980 (cropped).jpg` (898x1198) | 1980 |
| Edward Schreyer | `File:Edward Schreyer delivering Speech from the Throne 1980 (cropped).jpg` (511x682) | 1980 |
| Flora MacDonald | `File:Flora MacDonald 1979.jpg` (1641x2385) | 1979 |
| Jean Chrétien | `File:Jean Chrétien pictured in Ottawa, 1979.jpg` (1641x2385) | 1979 |
| Roméo LeBlanc | `File:Roméo LeBlanc 1979.jpg` (2457x1569) | 1979 |
| Herb Gray | `File:Herb Gray 1980 (cropped).jpg` (960x1279) | 1980 |
| Lloyd Axworthy | `File:Lloyd Axworthy 1980 (cropped).jpg` (826x1101) | 1980 |
| Brian Peckford | `File:Brian Peckford in 1980.jpg` (411x549) | 1980 |
| Angus MacLean | `File:Angus MacLean 1980 (cropped).jpg` (1034x1380) | 1980 |
| Allan Blakeney | `File:Allan Blakeney 1980 (cropped).jpg` (781x1041) | 1980 |
| Sterling Lyon | `File:Sterling Lyon, Allan Blakeney, Peter Lougheed And Bill Bennett 1980.jpg` (612x407, group of four) | 1980 |
| Peter Lougheed | the same group photograph. `File:Peter Lougheed - Premier of Alberta - 1983.jpg` (Provincial Archives of Alberta) is marked "No restrictions", which is not one of the accepted licences | 1980 |

The same UPI series also has Joe Clark (three 1978 to 1979 photographs), René Lévesque (1980) and Hugh Faulkner (1979).

**C. Only a non-period free photograph: 9**

David MacDonald (2016, CC BY-SA 4.0), David Crombie (2016, public domain), Sinclair Stevens (2013, CC BY 2.0), Lincoln Alexander (undated, 308x450, tagged CC0 with a third-party website as source, which I would not rely on), Allan MacEachen (about 1954, public domain), Stanley Knowles (1940s, public domain), Bob Rae (2025, CC BY 4.0), James Fulton (2002, CC BY-SA 3.0), Don Jamieson (undated own-work upload, CC BY-SA 3.0).

**D. None found: 31**

- Wikipedia shows a locally hosted file that is not on Commons (normally a non-free image used under fair use, which this project cannot use): Ray Hnatyshyn, Erik Nielsen, John Allen Fraser, Heward Grafftey, Jake Epp, Martial Asselin, Allan Lawrence, Michael Wilson, Sterling Lyon (individual portrait), Richard Hatfield, Thomas Lefebvre.
- Wikipedia article has no picture at all: Fabien Roy, John Wise, Elmer MacKay, Don Mazankowski, Allan McKinnon, Robert de Cotret, Ron Atkey, James McGrath, Jacques Flynn, Walter Baker, Roch La Salle, William Jarvis, Perrin Beatty, Robert Howie, Steve Paproski, Ron Huntington, James Jerome, Bill Kempling, Marc Lalonde, Monique Bégin, André Ouellet.

Sterling Lyon appears in both the first line above and group B (he is in the 1980 group photograph but has no free portrait of his own); he is counted in group B. That makes 10 in the first line and 21 in the second.

Count: 20 with a period photograph (7 + 13), 9 non-period only, 31 none.

**What this means for the decision** (the choice is the lead's and the owner's):

- Photographs could cover the four party leaders except Fabien Roy, about a third of the Clark cabinet's best-known names, and eight of ten premiers, but not the cabinet as a whole. Any design that uses photographs of real politicians needs a second treatment for the 31 with none, and the owner's rule forbids giving them generated faces.
- Group B is a legal judgement, not a licence. The tag is a United States status. Canada gives photographs protection by its own rules whatever the United States position, and a 1979 photograph is not old enough to be out of copyright in Canada on age alone. Getty Images sells the same Bettmann photographs. Wikimedia hosts them because its servers follow United States law. If the game is published from Canada, this is the weakest part of the whole library.
- Group A obligations: attribution for all; share-alike for the CC BY-SA ones (Clark, Lévesque, Davis, Bennett), which means any crop or grade of them must be offered under the same licence.
- Separate from copyright: personality and reputation. The owner's rule 36 already says never invent misconduct by real people. A real photograph beside an invented quotation or event raises that risk more than a drawn likeness does, and Commons marks many such files with a personality-rights notice.

### 2.4 Licence obligations

| Licence | What must be done | Notes |
|---|---|---|
| Public domain | Nothing in law. Record the source and the reason it is public domain | Check the reason covers Canada. United States government works and `PD-US-...` tags are United States statuses. |
| CC0 | Nothing. Credit as a courtesy | Trust it only when the author applied it, not a third party. |
| CC BY 2.0, 3.0, 4.0 | Credit the author, name and link the licence, link the source, say whether changes were made, add no extra restrictions | A credit table in `assets/CREDITS.md` reachable from the game's About screen meets this. |
| CC BY-SA 2.0, 3.0, 4.0 | All of CC BY, and the adapted image itself (a crop, grade or cut-out) must be offered under the same or a compatible BY-SA licence | Share-alike attaches to the adapted picture, not to the game's code or text. A composite that merges a BY-SA photograph with other art into one picture becomes BY-SA as a whole, so keep BY-SA photographs as separate picture files and say in CREDITS that those files are available under BY-SA. |
| "No restrictions" (Flickr Commons) | Not a licence: an institution's statement that it knows of none | The importer refuses these pending a human decision. |
| GFDL only, NC, ND, fair use | Not accepted | The importer refuses these. |

Canadian Crown copyright lasts 50 years from publication, so federal and provincial government photographs published in 1975 or earlier are now public domain in Canada and those of 1979 are not until 2030. That is why the 1968 NFB and 1973 Nova Scotia portraits qualify and why no 1979 government photograph did. The API's credit field on the Arthur Roy files reads "Library and Archives Canada does not allow free use of its..." (cut off in what I received): LAC's own terms and the public-domain status of an old photograph are two different things, and I did not get to LAC's copyright page (it redirected to a general landing page).

For every file the importer records: source page, author, licence and licence URL, date, original size, what was changed, a hash, and the obligations line. Later edits (crop, grade, cut-out) must be added to the "changes" column by whoever makes them.

### 2.5 The importer, and the test run

`/home/user/realism-work/proto/imagery/commons_import.py LIST.txt OUT_DIR [--width 1280] [--max-mb 150] [--preview]`

- Input: one Commons file title per line, optionally a TAB and a slot label.
- For each title it asks the Commons API for `imageinfo` with `extmetadata`, classifies the licence from the API's own `License` and `LicenseShortName` values, and refuses anything that is not public domain, CC0, CC BY or CC BY-SA, including "No restrictions", GFDL-only and missing files.
- It downloads a copy scaled by Wikimedia's own thumbnailer at a standard width (never upscaled), and writes `manifest.json`, `rejected.json` and `CREDITS-fragment.md` (a table ready to paste into `assets/CREDITS.md`).
- It honours Retry-After and paces itself; expect minutes, not seconds, while the address is rate-limited.

**Test run, 27 December 2026.** The importer was run on 44 real candidates in three lists (`/home/user/realism-work/research/commons/lists/`). Licences for all 44 were read from the API. 22 files were downloaded (5.1 MB in total, far under the 150 MB cap); 3 were refused, correctly; the last 19 were accepted on licence but not downloaded: the run stalled twice at the same file, `Associated Press teletype.jpg`, with the media host answering 429 and a wait of two minutes or more on every retry, and I stopped it. That file is 1280 px wide, so the importer asked for the original rather than a scaled copy; every file that did download was a scaled copy at a standard width. Original files appear to be limited more strictly than scaled copies for clients without contact details, so the importer should ask for the next standard width down instead of the original when a file is small.

| List | Candidates | Downloaded | Refused | Folder |
|---|---|---|---|---|
| `places-a.txt` (1280 px) | 11 | 11 | 0 | `downloads/commons-places` |
| `people-preview.txt` (500 px previews) | 9 | 7 | 2: "No restrictions" (Lougheed 1983); not on Commons (`Erik Nielsen.png`) | `downloads/commons-people-previews` |
| `mixed-b.txt` (1280 px) | 24 | 4 | 1: GFDL-only test file | `downloads/commons-mixed` |

Each folder holds `manifest.json`, `rejected.json` and `CREDITS-fragment.md`. Contact sheets I looked at: `/home/user/realism-work/research/commons/sheets/places-a.jpg`, `mixed-b.jpg`, `people-previews.jpg`.

After the first run I added one check: the importer now reads the public-domain basis from the file's Commons categories and marks a file whose only basis is a United States status. The five UPI portraits come out as "Public domain (PD US no notice 1989) **check: US status only**"; the Nova Scotia portrait as "Public domain (PD Canada)".

**What I saw, file by file (22 downloaded):**

| File (Commons title) | Licence | Year | Verdict |
|---|---|---|---|
| Centre Block - Parliament Hill.jpg | CC BY-SA 3.0 | 2013 | Use. Clean frontal view, deep blue sky, no cranes or crowds. Summer only. |
| Senate Chamber, Canadian Parliament Centre Block (14579981888).jpg | CC BY 2.0 | 2014 | Use. Best interior found: whole chamber, throne, ceiling. Strong HDR colour that needs the grade. |
| Senate Chamber, Canadian Parliament Centre Block (14743608036).jpg | CC BY 2.0 | 2014 | Use. Near-duplicate, slightly tighter. |
| Senate ceiling.jpg | CC BY 2.0 | 2005 | Use as texture or detail. |
| Hall Peace Tower Centre Block Ottawa Parliament.jpg | CC BY-SA 4.0 | 2010 | Use with care. Good depth and stone; Christmas lights on the arches, a modern sign at the far end. |
| Centre Block, Parliament Hill, Ottawa, Ontario, Canada (29442182363).jpg | CC BY-SA 2.0 | 2016 | Use with care. The same hall, wider and darker, wreaths and Christmas trees. |
| Peace Tower Centre Block Ottawa Parliament.jpg | CC BY-SA 4.0 | 2010 | Use. Tower top against cloud; a detail, not a scene. |
| Ottawa Centre Block and Library of Parliament seen from Major's Hill Park.jpg | CC BY-SA 4.0 | 2017 | Reject as is: a construction crane stands beside the tower. |
| Parliament Hill, Ottawa, Canada, night view.jpg | CC BY-SA 4.0 | 2010 | Reject: a lit concert stage fills the right side. |
| Parliament buildings from Major Hill Park, Ottawa, Canada, 1901.jpg | Public domain | 1901 | Reject for 1979: it shows the building that burned in 1916, and it carries a printed caption. |
| Downtown Ottawa - 1979 (13544240635).jpg | CC BY 2.0 | 1979 | Use as a period street, not as Ottawa. Genuine 1979 slide: cars, buses, hard shadow. The buildings, signs and orange buses do not look like Ottawa to me and may be another city; I could not confirm. Readable signs and one person seen from behind. |
| Trans Canada - 1979 (13544587185).jpg | CC BY 2.0 | 1979 | Use. Passenger train at a small-town station, a few distant figures. The uploader believes it is Ignace, Ontario. |
| Trans Canada 1979. (13669825604).jpg | CC BY 2.0 | 1979 | Use. Lake and dry hills through a train window, heavy grain. Good atmosphere for travel. |
| IBM Selectric I (1).jpg | CC BY 4.0 | 2006 | Use as a cut-out object. Museum photograph on white. Maker's badge and key legends are visible. |
| A classic rotary telephone sits on a wooden table beside an old typewriter.jpg | CC BY 2.0 | 2021 | Mood only. A European Bakelite telephone of the 1940s or 1950s, not a North American desk set of the 1970s; numerals on the dial. |
| Joe Clark being interviewed 1979.jpg (preview) | PD, US status only | 1979 | Photograph quality is high: sharp colour press portrait. Legal basis as in 2.3 B. |
| Pierre Trudeau 1979 (UPI press photo).jpg (preview) | PD, US status only | 1979 | Colour, wide framing at a lectern with flags; the sitter is small in frame. |
| Flora MacDonald 1979.jpg (preview) | PD, US status only | 1979 | Sharp colour head and shoulders. |
| Jean Chrétien pictured in Ottawa, 1979.jpg (preview) | PD, US status only | 1979 | Sharp colour half-length, speaking. |
| Ed Broadbent 1980 (cropped).jpg (preview) | PD, US status only | 1980 | Sharp colour head and shoulders, speaking. |
| William Grenville Davis (1979).jpg (preview) | CC BY-SA 3.0 | 1979 | Black and white, 436x581: too small for anything but a thumbnail. |
| John Buchanan portrait 1973.jpg (preview) | Public domain (PD Canada) | 1973 | Black and white studio portrait, good quality. |

Good enough to use now: 12 of the 15 place, period and object files, three of them with care. The seven portrait previews show that the photographs themselves are good, but as a set they are not one look: five are colour press shots and two are black-and-white studio portraits, with framing from tight head shots to a wide lectern view. A common treatment (one crop, one tone) would be needed.

Accepted on licence but not downloaded or looked at (verify before use): Associated Press teletype.jpg (CC BY 2.0); Aneroid, Saskatchewan (3637466791).jpg (CC BY-SA 2.0); Peggy's Cove, Nova Scotia.jpg (CC BY-SA 2.0); House of Commons Foyer (14763463191).jpg and Canadian Parliament (14579991959).jpg (CC BY 2.0); Library of Parliament March 2012.jpg (CC BY 2.0); Corridor au Parlement (2184561158).jpg (CC BY 2.0); Inside Rotunda Center Block Peace Tower Parliament Ottawa.jpg (CC BY-SA 4.0); Ottawa - Rideau Hall.JPG (CC BY-SA 3.0); Bank of Canada March 2012.jpg (CC BY 2.0); MV Mardi Gras - Montreal, 1979.jpg (CC BY-SA 3.0); CN 6532 at Montreal Central Station in September 1979 (34584507932).jpg (public domain); two more Trans Canada 1979 files (CC BY 2.0); CNCP TT.jpg (CC BY-SA 3.0); IBM 72 im Unterricht (Sp).JPG (CC BY-SA 2.0 de); Library at Parliament Hill.jpg (public domain, 1980, no author stated); Chamberlain grain elevator.jpg (CC BY-SA 4.0); Associated Press Wire Dallas Bulletin.jpg (CC0). To fetch them: `python3 commons_import.py /home/user/realism-work/research/commons/lists/mixed-b.txt /home/user/realism-work/research/downloads/commons-mixed --width 1280` (the licence answers are cached; only the downloads remain).

### 2.6 One grade for a mixed library

`/home/user/realism-work/proto/imagery/grade1979.sh IN OUT.jpg [WIDTH]` (ImageMagick): cuts saturation to 78 per cent, lifts blacks and softens whites, warms the balance, adds a soft-light bloom, luminance grain and a vignette.

Tested on five imported photographs. Sheets: `/home/user/realism-work/research/commons/sheets/grade-compare.jpg` (first setting, before and after) and `grade-compare-2.jpg` (final setting, beside an ungraded 1979 slide). What I saw: the over-saturated modern Senate and Centre Block photographs move clearly toward the look of the genuine 1979 slides, which is the point, and the three graded pictures sit plausibly beside the untouched 1979 station photograph. The first setting's vignette was too heavy and crushed the already dark 1979 street slide; the script now uses a lighter one. Real period film should get a lighter pass than modern digital files. This is a starting point for the art direction, not a finished look.

### 2.7 Other sources, one paragraph each

**Natural Earth (shaded relief map of Canada).** Natural Earth's terms state that all versions of its raster and vector data are in the public domain, that crediting is unnecessary, and suggest "Made with Natural Earth." The 10 m raster set is 21,600 x 10,800 pixels for the whole world (16,200 x 8,100 low resolution) with world files, in these themes: Shaded Relief (grey, land only), Gray Earth, Natural Earth 1 and 2 (land cover with relief), Cross-blended Hypsometric Tints, Ocean Bottom. At that size Canada is roughly 5,000 pixels wide before reprojection, enough for a full-screen map but soft if zoomed to a single province. Its 10 m vector layers (coast, lakes, rivers, provincial boundaries) register with the rasters. For more detail, Natural Resources Canada's elevation data (CDEM/HRDEM) is published under the Open Government Licence, Canada, which requires an attribution statement; I did not test a download of either.

**Unsplash.** The Unsplash Licence is an irrevocable, worldwide copyright licence to download, copy, modify and use photographs, including commercially, with no attribution required. It is not public domain and not CC0. Two restrictions: photographs cannot be sold without significant modification, and they cannot be compiled to replicate a similar or competing service. It fits use inside a game. It does not fit the owner's stated list ("public-domain, CC0 or attribution-style licences") by name, so using it needs the owner to accept it; it also gives no assurance about people or trademarks shown, and Unsplash+ photographs are under different terms. Unsplash photographs uploaded to Commons before June 2017 were CC0 (one turned up in the ballot-box category) and can be taken through the importer as CC0.

**Also worth knowing.** (1) The largest free stock of genuine 1970s colour documentary photography is the United States National Archives' DOCUMERICA series (public domain, on Commons): right film look, wrong country, usable only for objects and interiors with no place identity. (2) The Dutch National Archives' Anefo press collection is CC0 at source and covers visiting foreign politicians in the 1970s; the 1979 Bill Davis portrait comes from it, and Commons reported that copy as CC BY-SA 3.0, so the source record should be checked before relying on either. (3) City archives (Toronto, Vancouver) and BAnQ have 1970s street photography; some is public domain or CC, each with its own terms, none checked here. (4) Another agent's folder `downloads/loc-photos` holds Library of Congress photographs (Highsmith, Detroit Publishing), a good public-domain source for some subjects but mostly American. (5) Real photographs contain lettering and logos (shop signs, company names on grain elevators, licence plates). The no-lettering rule is written for generated images; whether incidental real signage in a real photograph is acceptable is a decision for the lead. (6) Titles on Commons are not always right, as the "Downtown Ottawa" example shows; every picture used as a named place needs a human check.

## What was not covered

- No image was generated, so there is no evidence on photographic quality or consistency from any provider.
- The generation script has not made a live request; xAI's field names for size and count are unverified.
- Commons coverage is partial (list in 2.1). The House of Commons chamber, the Press Gallery, Langevin Block, Supreme Court, the old airport, Toronto, Vancouver, Alberta, Quebec villages, the North, televisions, newsrooms, campaign buttons, election night and Question Period still need searching.
- Flickr (including LAC's account) and Openverse were not searched.
- For people, only Wikipedia lead images and eight Commons categories were read; 52 per-person searches were not possible.
- LAC's own reuse terms were not read.
