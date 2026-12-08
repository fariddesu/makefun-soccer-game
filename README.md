# Solstice Derby

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/fariddesu/makefun-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/fariddesu/makefun-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A 5v5 golden-hour stadium soccer game built for [make.fun's $100 Make the best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

## Play Locally

Served offline from static files under `game/` (no network requests, no build step):

```bash
npx http-server game -p 8080 -c-1
# or
node serve.ts
```

Then open `http://localhost:8080` in desktop Chrome.

## Controls

- **W A S D / Arrow Keys** — Move active Solaris player
- **Mouse** — Aim passes and rising shots
- **Space / Left Click (hold & release)** — Charge rising lofted shot (tap off-ball to lunge-tackle)
- **E / Right Click** — Directional pass (hold briefly for through-ball; off-ball switches defender)
- **Shift** — Sprint / Press (drains stamina, recovers when jogging or holding shape)
- **Q / Tab** — Switch active player · **C** — Call teammate press
- **H** — How to Play · **M** — Toggle procedural Web Audio SFX · **R** — Restart match

## Hand-In Build

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
