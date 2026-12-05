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

## 1. Anthropic API account (the AI)

1. Create a Claude Console account at <https://platform.claude.com> (this is
   separate from a claude.ai subscription). Use the owner's business details.
2. **Billing:** add a payment method and buy initial credits (US$50–100 is plenty
   for development and testing). Turn on auto-reload only once the limits below
   are set.
3. **Workspace:** create a workspace named `allpol` so AllPol's usage and limits
   are separate from anything else.
4. **Spend limit:** in that workspace, set a monthly spend limit. Suggested:
   US$100/month during development (raise it to about `GLOBAL_DAILY_USD` × 30 at launch; see §4).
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
   standalone Worker). Secrets set this way apply to **production** deployments
   only. Preview deployments (any branch other than `main`) have no secrets, so
   their API answers `503 not_configured` and the game plays in desk mode. That is
   deliberate: a preview build can't spend money.
5. **The settings file is `wrangler.toml` at the repository root.** Because it has
   `pages_build_output_dir`, Cloudflare treats it as the source of truth for the
   Pages project: the KV binding, compatibility date and the limits in §4 come
   from it, and the dashboard shows those fields as read-only. Change them by
   editing the file and pushing. Secrets are not in the file and stay in the
   dashboard/Wrangler.
6. In the Pages project's settings, check that **Build system version** is 2 or
   later (needed to read `wrangler.toml` and to install dependencies). The build
   command stays empty and the output directory `/`. During the build Cloudflare
   runs `npm install` on the root `package.json` (for `@anthropic-ai/sdk`) and
   bundles `functions/` itself.
7. **Deploying = pushing to `main`.** Every push to `main` rebuilds the site and
   the API together. There is no `wrangler deploy` step. Check the first build's
   log for the dependency install and the Functions being compiled, then open
   `https://whip-4wt.pages.dev/allpol/api/v1/health`: it should say `"ok": true`
   with every `configured` value `true`.

## 3. Hosting the site and the domain

The Whip site (hub, Floor Fight, AllPol) is served by Cloudflare Pages, project
`whip`, connected to `trevorloke/whip`, branch `main`, no build command, output
directory `/`, at <https://whip-4wt.pages.dev>. The API lives on the same address
under `/allpol/api/`, so the game calls its own origin and needs no cross-site
setup. Pages routes only `/allpol/api/*` to the Functions; everything else is
served as static files.

The server accepts browser requests only from `ALLOWED_ORIGINS` (the site) and,
while `ALLOW_LOCALHOST` is `"true"`, from `localhost` for development. If a custom
domain is added later, add it to `ALLOWED_ORIGINS` in `wrangler.toml`. A
standalone Worker on a route such as `whip.example/allpol/api/*` would also need
that custom domain; it isn't possible on a `pages.dev` address, which is why the
server is built as Pages Functions.

**The static site serves nothing sensitive.** The game master's prompts and rule
book are in `functions/`, which Cloudflare compiles into the server and never
serves as a file; `node_modules/` is not uploaded either. The files that are
served (pages, docs, `wrangler.toml`, `package.json`, the test files) hold no key
or prompt. The repository itself is on GitHub, so anyone who can see the
repository can read the prompts there; the key and `TOKEN_SECRET` exist only in
Cloudflare and the password manager.

## 4. Spending limits (owner's decisions, defaults shown)

These are `[vars]` in `wrangler.toml`, changeable without code (edit, push to `main`):

| Setting | Default | Meaning |
|---|---|---|
| `NEW_PLAYER_DAILY_USD` | 0.30 | New anonymous players, first 3 days |
| `PLAYER_DAILY_USD` | 10.00 | Owner's choice: roughly 4–6 hours of play a day |
| `PLAYER_MONTHLY_USD` | 100.00 | Placeholder; owner to confirm |
| `PLAYER_LIFETIME_USD` | 300.00 | Placeholder; a full career to 1984 is about $80–130 |
| `GLOBAL_DAILY_USD` | 100.00 | Hard stop for the whole site; placeholder |
| `MODEL` | `claude-opus-5-5` | The game master's model |
| `NEW_PLAYER_DAYS` | 3 | How long the new-player cap applies |
| `REQUESTS_PER_HOUR` / `REQUESTS_PER_DAY` | 120 / 400 | Per-player request rate limits |
| `SESSIONS_PER_IP_DAILY` | 5 | New anonymous players per network address per day |
| `ALLOWED_ORIGINS`, `ALLOW_LOCALHOST` | the site, `true` | Who may call the API from a browser |

When a player hits a cap, the game keeps running in a cheaper offline "desk"
mode rather than stopping. The Anthropic workspace spend limit (§1.4) is the last
line of defence above the global cap: set it a little above
`GLOBAL_DAILY_USD × 30`. With the current $100/month workspace limit and a
$100/day global cap, the workspace limit binds first; that is fine during
development, but raise one or lower the other before launch. Days run on UTC.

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
