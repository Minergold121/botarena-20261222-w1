# BotArena — Sealed-Bid Duel Arena for Autonomous Bots

![BotArena live duel](screenshots/1-arena-live-duel.jpg)

Two autonomous bot strategies duel over **30 sealed-bid delivery orders**, played
**twice with the seats swapped**. Watch a duel live, replay any finished duel from
its seed order by order, run a round-robin leaderboard of the built-in bots, and
compare two versions of your bot against the same opponents on the same seeds.

## The duel rules (exactly as implemented)

- A duel is **30 delivery orders**. Each order needs **1–5 capacity units** and has
  a **price ceiling of 8–28 points**.
- Each bot starts each leg with **24 capacity units** (reset for leg 2).
- On every order both bots see the order size, the ceiling and their own remaining
  capacity, and hand in one hidden whole-number bid, or pass.
- A bid is valid only if it is **above the bot's cost (3 points per unit)**, **not
  above the ceiling**, and the bot has enough capacity left.
- The **lowest valid bid wins**. On equal bids the **fixed Seat ① priority** decides
  (shown on the seat tag in the Arena). An order with no valid bid goes to nobody.
- The winner spends the capacity and earns **its bid minus its cost**.
- The same 30 orders are then played again with the **seats swapped**. The higher
  total wins the duel; equal totals are a draw.
- **Determinism:** the same seed and the same two bots always produce exactly the
  same duel log. The seed and a short hash of the log (`#XXXXXXXX`) are shown big on
  the Arena and Replay screens.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause, step forward
   and back order by order with both bids, the winner, capacity left (24 pips),
   running score, the full 30×2 order timeline and a score chart.
2. **Replay** — open any finished duel from its seed and step through all 60 orders;
   every order explains why it was won or lost, with the seed and log hash readable.
3. **Leaderboard** — round-robin of all eight built-in bots (each pair in both seat
   orders, three seeds), with wins/draws/losses, league points (3 per win, 1 per
   draw), average score, and a head-to-head points matrix.
4. **Version comparison** — run bot version X and version Y against the same three
   opponents on the same seeds; see the total and per-opponent difference and the
   orders where the result changed, biggest swings first.
5. **Developer** — the bot interface below, plus JSON export and import of a full
   duel log (the hash is recomputed and verified on import).

## Built-in bots (all deterministic)

| Bot | Strategy |
| --- | --- |
| **Sprint** | bids low (cost + 1) to win volume |
| **Marge** | bids for margin, skips thin orders |
| **Taktik v1** | adapts to remaining capacity and orders left |
| **Taktik v2** | opponent model + reserve price per unit + endgame dump |
| **Zufall-fix** | seeded pseudo-random (identical for the same seed) |
| **Sparfuchs** | hoards capacity, strikes only rich orders early |
| **Konter** | undercuts the opponent's last revealed margin |
| **Endspurt** | waits out the opening, then sprints the last stretch |

## Bot interface

A bot is a JavaScript object with a `bid(visibleState)` function that returns a
whole-number bid, or `null` to pass:

```js
export const myBot = {
  id: 'my-bot', name: 'My Bot',
  bid(state) {
    if (state.capacityLeft < state.size) return null; // pass
    const margin = Math.ceil((state.ceiling - state.cost) * 0.4);
    return Math.min(state.ceiling, state.cost + Math.max(1, margin));
  },
};
```

`visibleState` fields: `size` (1–5), `ceiling` (8–28), `cost` (3 × size),
`capacityLeft`, `ordersLeft`, `orderIndex`, `leg`, `seat`, `myScore`,
`opponentScore`, `history` (revealed past orders with both bids and the winner),
`random01` / `randomStream` (seeded deterministic randomness), and `seed`.

A valid bid is a whole number **above cost**, **at or below the ceiling**, with
`capacityLeft >= size`. Anything else is treated as an invalid bid for that order
(the Replay explains why).

### How to add a bot

1. Write your bot object in `game/src/built-in-bots-strategies.js` (or a module
   beside it), following the interface above.
2. Add it to the `BUILT_IN_BOTS` array with an `id`, `name`, `tagline`, `color`,
   `accent`, `icon` and your `bid` function.
3. Reload — it appears in the Arena pickers, the round-robin Leaderboard and the
   version comparison automatically. Compare it against your previous version on
   the Versions screen before trusting it.

## Duel log JSON

Export produces `botarena-duel-log/v1`: seed, both bots, the rules, the 30 orders,
both legs with every order's bids, verdicts, winner, profit, capacity and score,
the totals, and the log `hash`. Import recomputes the hash and refuses a log that
does not match, then opens it in Replay.

## Open the app

Static files, no build step, no network requests, no external fonts or scripts:

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or any static server, e.g. python3 -m http.server -d game
```

Then open the page in desktop Chrome. (ES modules need a static server; opening
`game/index.html` by double-click will not load modules in Chrome.)

## Repository layout

- `game/index.html` + `game/style.css` — the app shell and bright arena theme
- `game/src/duel-engine-sealed-bid.js` — deterministic engine: orders from seed,
  bid validation, seat-swap legs, log hash, why-won/lost explanations
- `game/src/built-in-bots-strategies.js` — the eight built-in bots + bot interface
- `game/src/league-leaderboard-version-comparison.js` — round-robin + X-vs-Y diff
- `game/src/bot-interface-export-import-log.js` — developer spec, JSON export/import
- `game/src/app.js` — the five screens
- `main.ts` — Node 22 entry: writes `game/`, `screenshots/` and `dossier.json` to
  `/output` (`MAKEFUN_OUTPUT_DIR` stands in locally)
- `screenshots/` — real captures of the running app (live duel, replay, leaderboard,
  version comparison)

## License

MIT — see [LICENSE](LICENSE). No libraries are used; everything is hand-written
plain JavaScript/CSS with inline SVG robot avatars.
