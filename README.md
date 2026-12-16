# Twin Desert Caravan Oasis

A spot-the-difference game set in a painted desert caravan world: ten sets of three scenes, 768 hand-placed differences, priced tools, a rival scout and a finale that banks or accuses.

[![license: MIT](https://img.shields.io/badge/license-MIT-2B8C84)](LICENSE)
[![node: 22.18+](https://img.shields.io/badge/node-22.18%2B-A9762F)](https://nodejs.org)
[![game: static files](https://img.shields.io/badge/game-static%20files-C4602E)](game/index.html)

## Play

```sh
node serve.ts --port 8080
```

Then open http://localhost:8080. It is a desktop game: keyboard and mouse.

- Click a difference in either panel. Keys: arrows move a cursor, Enter clicks, `H` hint, `L` lens, `1`/`2`/`3` tools, `R` route, `P` pause, `M` scene atlas.
- Ten sets, three scenes each. Each set has a Dune Pass fork: take the pass for +20% points (the rival scout is 20% faster and a hint costs double) or the well road (the rival is 20% slower and you get a hint charge).
- Every set ends with a finale: bank the points, or accuse and double them if you are right.
- A wrong click costs 5 seconds. The clock, the stake, the rival and the tools are all in the frame.

## The entry

- `game/` is the playable game as static files with no build step and no network request.
- `screenshots/` holds four real renders of the game, the cover first.
- `tools/validate.mjs` proves every difference record: inside its panel, clickable, and rendered differently in both panels. Its report is `out/validator-report.json`.
- `tools/capture.mjs` and `tools/compress_shots.py` take the screenshots.
- `main.ts` hands the entry in: it copies `game/` and `screenshots/` to the output directory and writes the dossier.

## Check and hand in

```sh
node tools/validate.mjs
node tools/make-screenshots.sh   # optional: re-take the screenshots
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

The make.fun competition page carries the entry's kit rules and its submission commands.
