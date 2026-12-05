# AllPol: setting up the AI service

AllPol's game master is Claude, called through Anthropic's API. Players never see
the API key: a small Cloudflare Worker sits between the game and Anthropic, holds
the key, and enforces spending limits per player. The owner pays for the AI.

This is the checklist for whoever sets the accounts up. The Worker code itself
is written in this repository (`allpol/worker/`, coming with milestone M0/M1);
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
   once, into Cloudflare (step 2.5), and nowhere else.
6. Optional, for development: a second key `allpol-worker-dev` with its own small
   limit, so testing can't touch production budget.

## 2. Cloudflare account (the server)

1. Create a Cloudflare account at <https://dash.cloudflare.com>.
2. Subscribe to **Workers Paid** (US$5/month). The free plan's CPU limits are too
   tight for streaming the game master's replies.
3. Create a **KV namespace** named `allpol-limits` (Workers & Pages → KV). The
   Worker uses it to count each player's daily and monthly spend.
4. Install the Wrangler CLI on the machine that will deploy
   (`npm install -g wrangler`, then `wrangler login`).
5. When the Worker code is in the repo, store the key as a secret, typed in at the
   prompt, never on the command line or in a file:

   ```bash
   cd allpol/worker && wrangler secret put ANTHROPIC_API_KEY
   ```

6. Deploy with `wrangler deploy` (the repo will include `wrangler.toml` with the
   KV binding and the limits below as plain settings).

## 3. Hosting the site and the domain

The Whip site (hub, Floor Fight, AllPol) is static files. Decide where it is
served from:

- **Recommended: Cloudflare Pages**, connected to the GitHub repository
  `trevorloke/whip`, branch `main`, no build command, output directory `/`.
  Then the site and the Worker share one Cloudflare account and one domain.
- Add the domain (for example `whip.example`) to Cloudflare and route the Worker
  at `whip.example/allpol/api/*`, so the game calls its own domain and no
  cross-site setup is needed.
- If the site stays on GitHub Pages or elsewhere, the Worker gets its own
  subdomain (for example `api.whip.example`), and the Worker's allowed-origins
  setting must list the site's address.

Tell the developer the final site URL and the Worker URL.

## 4. Spending limits (owner's decisions, defaults shown)

These are settings in `wrangler.toml`, changeable without code:

| Setting | Default | Meaning |
|---|---|---|
| `NEW_PLAYER_DAILY_USD` | 0.30 | New anonymous players, first 3 days |
| `PLAYER_DAILY_USD` | 10.00 | Owner's choice: roughly 4–6 hours of play a day |
| `PLAYER_MONTHLY_USD` | 100.00 | Placeholder; owner to confirm |
| `PLAYER_LIFETIME_USD` | 300.00 | Placeholder; a full career to 1984 is about $80–130 |
| `GLOBAL_DAILY_USD` | 100.00 | Hard stop for the whole site; placeholder |
| `MODEL` | `claude-opus-5-5` | The game master's model |

When a player hits a cap, the game keeps running in a cheaper offline "desk"
mode rather than stopping. The Anthropic workspace spend limit (§1.4) is the last
line of defence above the global cap: set it a little above
`GLOBAL_DAILY_USD × 30`.

## 5. What to send back to the developer

- Confirmation that the Anthropic workspace, key and spend limit exist (not the key).
- The Cloudflare account is on Workers Paid, the KV namespace ID, and who will run
  `wrangler deploy`.
- The site URL and the Worker URL / route.
- The chosen limits if they differ from §4.

## 6. Optional: letting the development session test against the real API

The developer's cloud session can call Anthropic directly for testing if the
owner saves a **dev** key on that session's environment through the secure
credential form the session offers (it is stored by the platform and injected
into requests; the developer never sees it). Use the `allpol-worker-dev` key with
its small limit, never the production key.
