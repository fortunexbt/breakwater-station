# Breakwater Station

Browser first-person physics adventure titled **Half Life 3**, set at the original Breakwater Station. The public beta (`v0.1.0-beta.1`) is the prologue of the campaign in [docs/MASTERPLAN.md](docs/MASTERPLAN.md). Live at https://breakwater-station.vercel.app/.

## Commands

Node 24 and npm. The build is static and needs no keys.

- `npm ci`
- `npm run check`: typecheck, Biome lint, graphics-tier, pad and fracture tests. Vercel runs it before every deploy.
- `npm test`: `check` core plus `tests/play.mjs`, a headless run through checkpoints, recovery, encounters and both endings in Google Chrome (`npx playwright install --with-deps chrome` on a fresh machine). A change is done when `npm run check` and `npm test` pass.
- `npm run build:web`, then `python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/site/public` for the hosted build. `npm run build` writes the single-file `dist/Half Life 3.html`.
- Against the local server: `npm run test:web`, `npm run test:apple` (WebKit, iPhone, tablet), `npm run test:firefox`. `npm run test:audio` renders `dist/mix.wav`. `npm run test:release` checks the single file.
- `node tests/view.mjs` for scene stills after `npm test`. `REPORT=dist/frames.json node tests/perf.mjs` for frame times.

## Layout

- `src/`: Three.js WebGL 2 renderer, Rapier physics at a fixed 120 Hz, fracture and collapse, audio mixer. The README table "Find a system in the source" maps systems to files.
- `build.mjs` makes both editions. Only `dist/test.html` contains the simulation controls (`__TEST__`). The `--web` build refuses them.
- `assets/`: CC0 textures and the sound bank. Every audio folder has its own `CREDITS.md`. `docs/CREDITS.md` is the asset register.
- `docs/MASTERPLAN.md` sets direction and scope: what is playable, what is proposed, the first-hour milestone and acceptance tests.

## Rules

- The title is "Half Life 3". Keep "unofficial", "fan game" and similar labels out of the title, menus and in-game text. Setting, characters, story and assets stay original with no Valve names or assets. The unaffiliated note lives only in the README and CREDITS footers.
- Ship only assets with a redistributable licence, each recorded in the matching `CREDITS.md`. Sound comes from field recordings, foley and sampled instruments. Do not use oscillator-synthesized effects or music.
- Review visual changes from in-engine captures at the same camera angles before and after, on MAX and Performance. Passing tests do not show how the game looks.
- After fracture or collapse changes, test visible clearance as well as collision, so rubble never looks solid where the player can walk.
- Puzzle devices, mission cells and the main route must stay recoverable after any destruction.
- Measure frame rate only on idle hardware, and report it with the device, browser, tier and build. A 60 FPS floor is a target and has not been verified.
- In the masterplan, mark planned chapters, hours and systems as proposed until they are playable.

## Shipping

Vercel is connected to Git. A push to `main` deploys production and other branches get preview URLs. After Vercel reports Ready, run `npm run test:deployment -- "$(git rev-parse HEAD)"` to check the live revision, headers and every hashed asset. Each release is a GitHub pre-release tag (`v0.1.0-beta.1`) with the offline ZIP, the trailer and checksums.
