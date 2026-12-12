# best-maze-game

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/zhun815110c-lang/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/zhun815110c-lang/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

**Lantern Labyrinth** — an original maze game that plays offline in a desktop browser. You carry a lantern through procedurally generated labyrinths: find the brass key, open the gate door, gather gems, dodge the patrolling sentinels, and reach the glowing EXIT gate. Every run is timed and move-counted against par, earns up to three stars, and fills in an explored map as you go.

- **12 levels** across 6 themes (Ember Halls to Gilded Vault), growing from 13×13 to 36×35, with more and faster sentinels as you climb; progress and best times persist locally.
- **Four maze generators** rotate by level — Recursive Backtracker, Prim's, Kruskal's and Wilson's — plus braiding that knocks loops into dead ends so escapes exist.
- **Lantern fog** with a flickering light radius and a gate beacon; toggle it off for a full view.
- **Keyboard (arrows/WASD), mouse, touch swipe and an on-screen pad**; smooth interpolated movement, particles, screen shake, and WebAudio sound effects — all art and audio generated in code, no assets, no network.
- **Seeded mazes**: the seed lives in the URL hash (`#level=3&seed=ember-42`), so any maze can be shared and replayed exactly. Deterministic screenshot scenes via `?shot=play|fog|win&level=N&seed=S`.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

To produce the judged output (game, screenshots and `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=stgvx63g&utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
