# Harbor Cup — Ember Foxes vs Azure Tide

[![Make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/b/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/Kikuk00/makefun-best-soccer-game-20261207-1600/rank.svg)](https://make.fun/b/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/Kikuk00/makefun-best-soccer-game-20261207-1600/reward.svg)](https://make.fun/b/best-soccer-game-20261207-1600)

A complete original 5-a-side arcade soccer game that runs entirely offline in
a desktop browser. Ember Foxes (red/orange) take on Azure Tide (blue) in a
2-minute match — 90 minutes on the clock — with a jumping crowd, a rising
shot, and a full-time whistle.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No network, no downloads, no build step.

| Key | Action |
| --- | --- |
| WASD / arrow keys | Move — you auto-switch to the outfield teammate nearest the ball |
| J / Z / Space | Pass to the best teammate in your facing direction |
| Click | Pass toward the clicked spot |
| K / X | Shoot — hold to charge the power bar, release to shoot |
| L / C / Shift | Sprint — drains stamina, it regens when you ease off |
| Run into the carrier | Tackle — stay close to win the ball back |
| Enter | Kick off / play again |
| R | Restart the match |
| P / Esc | Pause |

Arcade touchlines: the ball bounces softly off the lines instead of going
out, so play never stalls.

## What is in the game

- A marked pitch: halfway line, centre circle, penalty boxes, goal boxes,
  penalty spots and corner arcs, plus goals with nets and crowd stands on
  all four sides.
- Ball physics with friction, passes that lead the receiver, and shots that
  rise — the ball grows and its shadow separates while it is airborne, with
  a trail at speed.
- Teammate AI that makes forward runs and spreads out in attack, presses
  the carrier in defence, and opponent AI that dribbles, passes when
  pressed and shoots in range. Goalkeepers hold the line and dive at shots.
- Stamina and a chargeable shot, a live scoreboard with the clock, a GOAL!
  banner with confetti, a jumping crowd and a synthesised cheer, and a
  full-time screen with the result and a Play Again button.
- All sound is synthesised with WebAudio (whistle, kick, crowd) — no audio files.

## Source layout

- `game/index.html` — the page and canvas
- `game/src/config.js` — pitch size, team colours and names, tuning constants
- `game/src/audio.js` — WebAudio synth: whistle, kick, crowd cheer, UI click
- `game/src/input.js` — keyboard and mouse state
- `game/src/physics.js` — ball and player movement, passes, shots, goals
- `game/src/ai.js` — support runs, pressing, goalkeeper dives, carrier decisions
- `game/src/render.js` — pitch, goals, crowd, players, ball, HUD, menus
- `game/src/game.js` — state machine, scoring, clock, stamina, kickoffs
- `game/src/main.js` — bootstrap, game loop, `?scene=` screenshot snapshots

Screenshot scenes (`?scene=kickoff|attack|goal|fulltime`) build a real match
state through the same code path as normal play and freeze the simulation so
the render is a stable snapshot.
