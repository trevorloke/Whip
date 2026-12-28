# AllPol: setting up the AI service

AllPol's game master is Claude, called through Anthropic's API. Players never see
the API key: a small server sits between the game and Anthropic, holds the key,
and enforces spending limits per player. The owner pays for the AI.

The server is **Cloudflare Pages Functions** in this repository
(`functions/allpol/api/`), deployed with the static site by the `whip` Pages
project. It answers at `https://whip-4wt.pages.dev/allpol/api/` (see
[`API.md`](API.md)). This is the checklist for whoever sets the accounts up;
nothing here needs coding.

**Never paste an API key into a chat, an email, an issue or a commit.** Keys go
only into the Anthropic Console, Cloudflare's secret store, or a password manager.

## 0. The M1a checkpoint: what the owner does to play

The game is at `/allpol/` on the site (`https://whip-4wt.pages.dev/allpol/`). It
is reachable by its address only: the hub card on the front page still says
"In development". It plays **online by default**: on load it asks
`/allpol/api/v1/health` whether the AI game master is in, and uses it if so;
otherwise (no secrets, a preview deployment, a cap reached, the server down) the
week goes on at the desk with a short notice. The header pill and **Settings →
Game master** switch between the two at any time.

1. If not done yet, set the two secrets (§2.4; nothing else is a secret):

   ```bash
   wrangler pages secret put ANTHROPIC_API_KEY --project-name whip
   wrangler pages secret put TOKEN_SECRET --project-name whip
   ```

   The KV binding is already in `wrangler.toml` (`ALLPOL_LIMITS`, namespace
   `allpol-limits`, §2.2); nothing to do in the dashboard.
2. Merge the `allpol-game` branch into `main` and push. Pushing `main` deploys the
   site and the server together (§2.7). The server bundle `_worker.js/index.js` is
   committed on the branch and already contains the game master's prompts.
3. Open `https://whip-4wt.pages.dev/allpol/api/v1/health`. It should say
   `"ok": true`, `"bible_version": "bible@0.5"` and every `configured` value `true`.
4. Open `https://whip-4wt.pages.dev/allpol/`. The title screen says "The AI
   game master is in." Start a new game (Quick start is one click) and play.
   Saves stay in that browser (Settings → Saves; export a `.allpol` file to move
   one). The header pill shows the GM ink left today.

**What it costs.** Each player is capped by the `[vars]` in §4 (at present
$10 a day, while the owner is the only player). The end of a turn (two weeks)
makes one world-turn call, recess weeks included, and a fast-forward of up to
twelve weeks makes one too: about $0.11 to $0.19 each. That is computed, not yet
measured on the live site (DESIGN.md §13.8). Each piece of writing judged or call
answered adds about $0.05–0.10, so an evening's play is a few dollars. The rule
book (about 30k tokens; the end of a turn has a short one of its own, about 5k)
is cached for an hour for each kind of call: about $0.24 to write the first time
each hour ($0.04 for the short one), then about $0.01 a call. The Anthropic
workspace limit (§1.4) and `GLOBAL_MONTHLY_USD` stop all spending well before
the credit runs out. Desk mode costs nothing.

**Before re-checking the judge's calibration:** the server's rule book moved
from `bible@0.2` to `bible@0.3` in this release (the world sections for the
newsroom, the press, the voices and the cartoons were appended after the
judge's sections, which are unchanged). Re-run the judge evals against the live
key before sharing the game with anyone else.

## 1. Anthropic API account (the AI)

1. Create a Claude Console account at <https://platform.claude.com> (this is
   separate from a claude.ai subscription). Use the owner's business details.
2. **Billing:** add a payment method and buy initial credits (US$50–100 is plenty
   for development and testing). Turn on auto-reload only once the limits below
   are set.
3. **Workspace:** create a workspace named `allpol` so AllPol's usage and limits
   are separate from anything else.
4. **Spend limit:** in that workspace, set a monthly spend limit. Suggested:
   US$100/month during development. The server's own monthly stop,
   `GLOBAL_MONTHLY_USD` (§4), must stay a little below it.
5. **API key:** in the `allpol` workspace, create a key named
   `allpol-worker-prod`. Copy it straight into a password manager. It is entered
   once, into Cloudflare (step 2.4), and nowhere else.
6. Optional, for development: a second key `allpol-worker-dev` with its own small
   limit, so testing can't touch production budget.

## 2. Cloudflare account (the server)

1. Create a Cloudflare account at <https://dash.cloudflare.com> and subscribe to
   **Workers Paid** (US$5/month). Pages Functions are billed as Workers; the free
   plan's CPU limits are too tight for streaming the game master's replies.
2. Create a **KV namespace** named `allpol-limits` (Workers & Pages → KV). The
   server keeps each player's spend ledger, rate counters and the site-wide daily
   total in it. Its ID goes in `wrangler.toml` (already filled in:
   `6cce8d8e180a4e0dbd02a0b0bf9c02f3`, binding name `ALLPOL_LIMITS`). The ID is
   not a secret.
3. Install the Wrangler CLI on the machine that sets secrets
   (`npm install -g wrangler`, then `wrangler login`).
4. Store the **two secrets** on the `whip` Pages project. Type each value at the
   prompt, never on the command line or in a file:

   ```bash
   wrangler pages secret put ANTHROPIC_API_KEY --project-name whip
   wrangler pages secret put TOKEN_SECRET --project-name whip
   ```

   - `ANTHROPIC_API_KEY`: the `allpol-worker-prod` key from the password manager.
   - `TOKEN_SECRET`: a random string of at least 32 characters that signs the
     players' anonymous session tokens. Generate one with `openssl rand -hex 32`
     and paste it at the prompt; keep a copy in the password manager. Changing
     it later signs every player out (they get new anonymous ids, and new-player
     caps, on their next visit).

   Use `wrangler pages secret put`, not `wrangler secret put` (that one targets a
   standalone Worker).

   **Before launch, a third secret, `TURNSTILE_SECRET`** (DESIGN §14.2: a bot
   check before a new anonymous player is created). In the Cloudflare dashboard
   go to **Turnstile → Add widget**, name it `allpol`, add the hostname
   `whip-4wt.pages.dev` (and `localhost` for development), and choose the
   **Managed** mode. Copy the **site key** into the game client (it is public)
   and store the **secret key** the same way as the others:

   ```bash
   wrangler pages secret put TURNSTILE_SECRET --project-name whip
   ```

   Until it is set the server issues sessions without the check, which is fine
   while there is no public game page. Once it is set, `POST /session` refuses new
   players without a valid widget token, so set it only when the game client sends
   one (see `API.md`). Secrets set this way apply to **production** deployments
   only. Preview deployments (any branch other than `main`) have no secrets, so
   their API answers `503 not_configured` and the game plays in desk mode. That is
   deliberate: a preview build can't spend money.
5. **The settings file is `wrangler.toml` at the repository root.** Because it has
   `pages_build_output_dir`, Cloudflare treats it as the source of truth for the
   Pages project: the KV binding, compatibility date and the limits in §4 come
   from it, and the dashboard shows those fields as read-only. Change them by
   editing the file and pushing. Secrets are not in the file and stay in the
   dashboard/Wrangler.
6. In the Pages project's settings (**Settings → Build**), check that **Build
   system version** is 2 or later (needed to read `wrangler.toml`); version 3 is
   preferred. The build command stays empty and the output directory `/`.
   Cloudflare does not install npm packages when the build command is empty, so
   the API is shipped **pre-bundled**: `_worker.js/index.js` at the repo root is
   the compiled server (with `@anthropic-ai/sdk` inside it), and Pages runs it
   directly ("advanced mode"). The source stays in `functions/`; after changing
   it, rebuild and commit the bundle: `npm ci && npm run build:worker` (the script
   deletes the old `_worker.js/` first: while it exists, `wrangler pages functions
   build` silently re-bundles it instead of `functions/`). While
   `_worker.js/` exists Pages ignores `functions/`, so a stale bundle means the
   old server keeps running (`npm test` fails then). (Alternative: set the build command to `npm ci`,
   delete `_worker.js/`, and Pages will bundle `functions/` itself.)
7. **Deploying = pushing to `main`.** Every push to `main` rebuilds the site and
   the API together. There is no `wrangler deploy` step. Then open
   `https://whip-4wt.pages.dev/allpol/api/v1/health`: it should say `"ok": true`
   with every `configured` value `true`.

## 3. Hosting the site and the domain

The Whip site (hub, Floor Fight, AllPol) is served by Cloudflare Pages, project
`whip`, connected to `trevorloke/whip`, branch `main`, no build command, output
directory `/`, at <https://whip-4wt.pages.dev>. The API lives on the same address
under `/allpol/api/`, so the game calls its own origin and needs no cross-site
setup. Pages routes only `/allpol/api/*` to the Functions; everything else is
served as static files.

The server accepts browser requests only from `ALLOWED_ORIGINS` (the site).
`ALLOW_LOCALHOST` is `"false"` in `wrangler.toml`, so production refuses
`localhost` too; for local development put `ALLOW_LOCALHOST=true` in `.dev.vars`
(gitignored) or pass `--binding ALLOW_LOCALHOST=true` to `wrangler pages dev`. If a custom
domain is added later, add it to `ALLOWED_ORIGINS` in `wrangler.toml`. A
standalone Worker on a route such as `whip.example/allpol/api/*` would also need
that custom domain; it isn't possible on a `pages.dev` address, which is why the
server is built as Pages Functions.

**The static site serves nothing sensitive.** The game master's prompts and rule
book are in `functions/` (`functions/allpol/api/_lib/bible.js`, `judge.js` and
`prompts/`), which Cloudflare compiles into the server and never uploads as
files (Wrangler's upload skips `functions/`, `_worker.js`, `node_modules` and
`.git`). The game client in `allpol/` sends only game data: no prompt text
ever reaches a player's browser; `node_modules/` is not uploaded either. The files that are
served (pages, docs, `wrangler.toml`, `package.json`, the test files) hold no key
or prompt. The repository itself is on GitHub, so anyone who can see the
repository can read the prompts there; the key and `TOKEN_SECRET` exist only in
Cloudflare and the password manager.

## 4. Spending limits (owner's decisions, defaults shown)

These are `[vars]` in `wrangler.toml`, changeable without code (edit, push to `main`):

| Setting | Default | Meaning |
|---|---|---|
| `NEW_PLAYER_DAILY_USD` | 10.00 | New anonymous players, first 3 days (raised from 0.30 while the owner is the only player; lower it before sharing the game) |
| `PLAYER_DAILY_USD` | 10.00 | Owner's choice: roughly 4–6 hours of play a day |
| `PLAYER_MONTHLY_USD` | 100.00 | Placeholder; owner to confirm |
| `PLAYER_LIFETIME_USD` | 300.00 | Placeholder; a full career to 1984 is about $80–130 |
| `GLOBAL_DAILY_USD` | 30.00 | Daily stop for the whole site; kept well under `GLOBAL_MONTHLY_USD` so one day can't eat the month |
| `GLOBAL_NEW_DAILY_USD` | 100.00 | The new-player pool: all new players together, per day (DESIGN §14.3). It runs out first and alone, so someone creating many new sessions can't push established players into desk mode |
| `GLOBAL_MONTHLY_USD` | 90.00 | Monthly stop for the whole site. Keep it just below the Anthropic workspace spend limit (§1.4) |
| `MODEL` | `claude-opus-5-5` | The game master's model |
| `NEW_PLAYER_DAYS` | 3 | A player is "new" until their first session is this many days old **and** they have played on this many different days |
| `REQUESTS_PER_HOUR` / `REQUESTS_PER_DAY` | 120 / 400 | Per-player request rate limits |
| `SESSIONS_PER_IP_DAILY` | 5 | New anonymous players per network per day (an IPv4 address, or an IPv6 /64) |
| `ALLOWED_ORIGINS`, `ALLOW_LOCALHOST` | the site, `false` | Who may call the API from a browser (localhost only in local development) |

When a player hits a cap, the game keeps running in a cheaper offline "desk"
mode rather than stopping. The Anthropic workspace spend limit (§1.4) is the last
line of defence above the server's caps. `GLOBAL_MONTHLY_USD` ($90) sits just
under the current $100/month workspace limit, so the server switches players to
desk mode before Anthropic starts refusing calls. `GLOBAL_DAILY_USD` ($30) is
kept well under the monthly stop so no single day can use up the month. Note
that one player at the $10/day cap would reach the $90 monthly stop in about
nine days; raise the workspace limit and `GLOBAL_MONTHLY_USD` together if you
play more than that. Before launch, decide the daily and monthly figures
together (for example, a workspace limit of $3,000 a month with
`GLOBAL_MONTHLY_USD` at $2,900 and `GLOBAL_DAILY_USD` at $100). The
account's credit is also a limit: auto-reload is off, so calls stop when the
balance runs out. Days and months run on UTC.

## 5. What to send back to the developer

- Confirmation that both secrets are set (never the values) and the health check
  at `/allpol/api/v1/health` reports `"ok": true`.
- The chosen limits if they differ from §4, and any custom domain.

## 6. Optional: letting the development session test against the real API

The developer's cloud session can call Anthropic directly for testing if the
owner saves a **dev** key on that session's environment through the secure
credential form the session offers (it is stored by the platform and injected
into requests; the developer never sees it). Use the `allpol-worker-dev` key with
its small limit, never the production key.

## 7. Optional: live art (pictures made during play)

The game already has a drawn picture in every slot and can show committed art.
Live art adds pictures that cannot be made ahead (the player's riding as a place,
a host hall, a trip destination, news scenery) from Google Gemini, OpenAI or xAI.
Each picture is made once and then served to every player. Live art ships switched
off (`ART_LIVE = "off"` in `wrangler.toml`): nobody reviews a picture made during
play, so none is made unless you turn it on. Nothing happens until the switch is on
and at least one key is set, and the page never mentions it either way.

**7.1 Keys.** Create an API key with each provider you want to use (billing must
be on: image models have no free tier), with a low monthly spend limit at the
provider. Then, from the repository root, run one or more of:

```
wrangler pages secret put GEMINI_API_KEY --project-name whip
wrangler pages secret put OPENAI_API_KEY --project-name whip
wrangler pages secret put XAI_API_KEY --project-name whip
```

Paste each key when asked. Never put a key in a file, a commit or a message.
The server uses whichever providers have keys: plates try Gemini, then OpenAI,
then xAI; news scenes try OpenAI, then Gemini, then xAI.

**7.2 Limits** (`wrangler.toml` `[vars]`; changing one is a commit, applied on the next deploy):

| Variable | Default | Meaning |
|---|---|---|
| `ART_LIVE` | `off` | The switch for live art. It ships `off`: every request gets the committed picture or its fallback. Set it to `on` to let the server make pictures during play |
| `ART_DAILY_USD` | 2.00 | Live art spend per day, all players |
| `ART_MONTHLY_USD` | 20.00 | Live art spend per month, all players |
| `ART_DAILY_IMAGES` | 60 | New pictures per day, all players |
| `ART_PLAYER_DAILY_IMAGES` | 6 | New pictures per day caused by one player |

These are separate from the game master's caps. `GET /allpol/api/v1/health`
shows `"art": {"live", "gemini", "openai", "xai"}` as true or false.

**7.3 Retiring a picture.** If a picture is wrong (a stray mark that looks like
lettering, anything that looks like a face), find its key (the last part of its
address, `/allpol/api/v1/art/<key>`, e.g. from the browser's "Open image in new
tab") and run:

```
wrangler kv key put --binding ALLPOL_LIMITS art:d:<key> retired --remote
```

The next request deletes the picture and the slot goes back to its drawn art.
To retire everything at once, set `ART_LIVE = "off"`.

**7.4 The trial (before relying on it).** The provider details (model names,
field names, prices) came from documentation summaries that could not be checked
when this was written. Before leaving live art on, make 12 pictures by hand with
each key you set, and look at every one at full size:

1. With only one key set, play until four different ridings, two convention or
   election nights and one trip abroad have been shown (or ask the developer for
   the 12-request trial list), then open each picture's address.
2. Reject any picture with a letter-like mark, a number, a logo, a readable face
   or a resemblance to anyone; retire it (7.3).
3. Check the provider's usage page against the art spend (about $0.05 to $0.06 a
   picture).
4. If a provider answers nothing at all (every picture stays drawn), its request
   fields may have changed: tell the developer which provider, and remove that
   key until it is fixed. Gemini's person controls (`personGeneration`,
   `prominentPeople`) and its JPEG option are the fields most likely to need it.

A Worker cannot see whether a picture contains a stray mark or a face. The
safeguards are figureless subjects, the strictest person settings the providers
offer, the halftone on news pictures, the caps and the retire command.

## 8. Tools the picture and sound tests use on the developer's machine

None of this is needed to play or to host the game; it is for whoever rebuilds the pictures and sound or runs the tests. The picture tools need the `sharp` package installed at the repository root (`npm install` there), and the texture and treatment scripts (`tools/tex/textures.py`, `tools/art/treat.py`) need `python3` with `numpy` and `Pillow`. The sound tests read the committed audio files with `ffprobe` and `ffmpeg` (the `ffmpeg` package on Debian, Ubuntu and Homebrew). Where one of these is missing the tests that need it are skipped and say which tool was not found; every test that only reads the committed files still runs, so a machine without them can still check the library, the credits and the weight budgets.
