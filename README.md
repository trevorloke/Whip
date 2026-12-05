# Whip

A home for political games. Open `index.html` (or serve the folder) to pick one.

| Game | Folder | What it is |
|---|---|---|
| **Floor Fight** | [`floorfight/`](floorfight/) | Whip votes in a fictional US Senate. See [its README](floorfight/README.md). |
| **AllPol** | `allpol/` (in design) | A text-driven Canadian political roleplay starting after the 1979 federal election, with an AI game master. See [the design](allpol/DESIGN.md), [the AI setup checklist](allpol/SETUP.md) and [the game-master API](allpol/API.md) (Pages Functions in `functions/allpol/api/`; tests: `npm install && npm run test:api`). |

## Run it

```bash
python3 -m http.server 8077
```

Then go to <http://localhost:8077>.
