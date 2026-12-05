# Whip

A home for political games. Open `index.html` (or serve the folder) to pick one.

| Game | Folder | What it is |
|---|---|---|
| **Floor Fight** | [`floorfight/`](floorfight/) | Whip votes in a fictional US Senate. See [its README](floorfight/README.md). |
| **AllPol** | [`allpol/`](allpol/) (in development; open `/allpol/` directly) | A forum game of Canadian federal politics starting after the 1979 federal election, with an AI game master. See [how to play](#playing-allpol), [the design](allpol/DESIGN.md), [the AI setup checklist](allpol/SETUP.md) and [the game-master API](allpol/API.md) (Pages Functions in `functions/allpol/api/`). |

## Run it

```bash
python3 -m http.server 8077
```

Then go to <http://localhost:8077>.

## Playing AllPol

AllPol is not on the hub page yet; open it by its address: `/allpol/` on the
site (<https://whip-4wt.pages.dev/allpol/>), or locally as below.

- **New game.** The Clerk's office swears you in: pick a party, a province, a
  riding and a background, or take a Quick start (a Progressive Conservative
  teacher from Peterborough is the first). Read the "session zero" page once: it
  tells you what the game is and how it judges your writing.
- **The forum is the game.** The board index is the home screen: the House,
  Question Period, your caucus and the whip's office, the press releases board,
  your riding, the provinces, Around Ottawa, the Game Master's Desk and more.
  Read anything; post wherever your role allows (a release, a speech, a caucus
  remark, a letter, a reply). What you write is judged and moves your standing,
  your riding and the press.
- **Messages** are phone calls, notes and letters to anyone on the Hill: the whip,
  ministers, reporters, your riding president. They answer in character.
- **My Office** plans your 60 hours a week; **The House** has the votes (the
  whip's line, or your conscience) and the chamber; the **Newsstand** has the
  Saturday papers, the evening news, the open-line show, the gossip column and
  the polls.
- **End the week** (side panel, or My Office) when you are done. The world
  turns, the papers come out, and the week in review tells you what happened.
- **The game master.** Online by default: the AI game master judges your writing
  and plays everyone else when the server is up. If it is not (or today's GM ink
  is used up) the game carries on in **desk mode**, where your aide reads your
  work at half strength and the world turns on its own rules. Switch with the
  pill in the header or in Settings.
- **Saves** are automatic, in your browser. Settings → Saves lists them; export
  a `.allpol` file to keep one or move it to another browser.

### Running AllPol locally

```bash
npm ci
node allpol/tests/ui/serve.mjs 8077        # the game in desk mode: http://127.0.0.1:8077/allpol/
npx wrangler pages dev . --port 8788       # with the server (needs a .dev.vars, see allpol/SETUP.md §3)
```

Tests: `npm test` (the server and the smoke page), `cd allpol && npm test`
(engine, content, art), `cd allpol && npm run test:ui` (Playwright: the desk
slice, and the online smoke check through `wrangler pages dev` and a local mock
of the Anthropic API; no key and no network needed).
