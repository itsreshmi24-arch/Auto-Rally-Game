# Auto Rally

A cute auto-rickshaw racing game for your phone. Race 3 laps round a looping road, collect coins, grab the
teal boost, dodge the cones and barrels, and beat your best time. It runs in the browser, works with no
internet (flight mode), and needs no login, no paid API and no server.

Built as part of the Week 2 GenAI internship (Project 8, Section B), with an AI agent doing the coding and
me planning, testing and fixing each step.

## How to play
- **Steer** with the two big arrow buttons on the phone (or the arrow keys / A and D on a laptop).
- The auto **speeds up by itself**. **Brake** with the BRAKE button (or Down arrow / Space).
- **Coins** are collected as you drive over them. The **teal bolt** gives a speed boost for about 2 seconds.
- **Cones and barrels** make you crash: you lose most of your speed and flash for a moment.
- **Grass** slows you down a lot. If you get lost far from the road you are put back on it.
- Finish **3 laps** as fast as you can. Your **best time is saved** on the phone, even after a restart.
- **Sound** is made by the code (no sound files). The speaker button (or the M key) turns it off and the choice is remembered.

## What is in the game
| Feature (from the brief) | Where |
|---|---|
| A driveable auto-rickshaw on a looping road | `core.js` (road and physics), `game.js` (drawing) |
| Keyboard and touch controls | `game.js` and the buttons in `index.html` |
| Coins, obstacles and a power-up | cones, barrels, coins and the teal boost in `core.js` and `game.js` |
| 3 laps with a timer | lap counter and timer at the top of the screen |
| A best time that stays saved | `localStorage` through `loadBest` and `saveBest` in `core.js` |
| Sound with a mute button | `sfx` in `game.js` |

Extras: a small map in the corner, a 3-2-1 countdown, a finish screen with lap times, and a hands-free
demo driver that drives behind the start screen.

## Files
| File | What it does |
|---|---|
| `index.html` | The screens, buttons and styles |
| `core.js` | All the rules: road shape, car physics, laps, items, best time. No screen code, so it is easy to test |
| `game.js` | Drawing, touch and keyboard, sound, the game loop |
| `sw.js`, `manifest.json`, `icons/` | Let the phone save the game and open it offline, and install it like an app |
| `test-core.js` | 38 automatic checks (`node test-core.js`) |

## Run it
Open `index.html` in a browser. To put it on a phone, host the folder on any HTTPS site (for example GitHub
Pages), open the link in Chrome on the phone, and choose **Add to Home screen**. After the first open it also
works with the network off.

## How it was tested
- `node test-core.js`: 38 checks. The road never comes near itself (no shortcuts), laps cannot be cheated by
  driving backwards over the line, speeds on road, grass and boost, items always leave room to pass, a hands-free
  driver finishes 3 laps in about 40 seconds, and the best time is saved only when it is faster.
- A real browser at phone size with touch: start, countdown, steering with the touch buttons and the arrow keys,
  brake, grass slowing the auto, mute, and a full 3-lap race to the finish screen.
- The best time and the mute choice were still there after a reload.
- With the network switched off, the game still opened and a race ran.
- Only the game's own files were ever requested, and there were no errors in the console.
- Not tested: a real phone and real speakers (this workspace has neither). Please play it on your phone, and
  have a friend finish a race without any help from you.

## Privacy
Everything stays on your phone. Nothing is uploaded.
