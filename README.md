# makefun-best-two-player-fighting-game-20261129-1200

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/satscribe-dev/makefun-best-two-player-fighting-game-20261129-1200/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/satscribe-dev/makefun-best-two-player-fighting-game-20261129-1200/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

**Ember Clash** — a complete two-player fighting game that runs offline in a desktop browser from its own files. Two original fighters meet in the Cinder Arena: **Ember**, a heavy fire brawler with slow, crushing kicks, and **Frost**, a swift ice striker with fast jabs and a piercing lance. Best-of-3 rounds, 60-second timer, health bars, blocking, jumps, crouches, a meter that charges as you land hits, and a special projectile when the meter is full. Play against a friend on one keyboard, or against the CPU.

- Player 1: move `A` / `D`, jump `W`, crouch `S`, punch `F`, kick `G`, special `H` (needs a full meter)
- Player 2: move `←` / `→`, jump `↑`, crouch `↓`, punch `K`, kick `L`, special `;` (needs a full meter)
- Hold away from your opponent to block. `R` restarts a finished match, `M` mutes the sound.

The simulation is deterministic: a fixed 60 Hz timestep, a seeded random generator, no wall-clock or unseeded randomness in gameplay, so the same inputs always play the same match.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>
