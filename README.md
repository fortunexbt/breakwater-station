[![Half Life 3 · The landing deck of Breakwater Station under an eclipse. Click to play.](assets/share.jpg)](https://breakwater-station.vercel.app/)

<p align="center">
  <strong><a href="https://breakwater-station.vercel.app/">PLAY IN YOUR BROWSER</a></strong>
  &nbsp; · &nbsp; <a href="https://github.com/fortunexbt/breakwater-station/releases/tag/v0.1.0-beta.1">Public beta</a>
  &nbsp; · &nbsp; <a href="https://github.com/fortunexbt/breakwater-station/releases/download/v0.1.0-beta.1/Breakwater.mp4">Trailer</a>
  &nbsp; · &nbsp; <a href="#controls">Controls</a>
  &nbsp; · &nbsp; <a href="docs/MASTERPLAN.md">Masterplan</a>
  &nbsp; · &nbsp; <a href="docs/CREDITS.md">Credits</a>
</p>

<h1 align="center">Half Life 3</h1>
<p align="center"><em>Breakwater Station &nbsp; / &nbsp; 61° 07′ N &nbsp; 03° 18′ E</em></p>

> “The launch just called in. Same twelve survivors. Same broken radio. I’ve answered them forty times.”

For forty years the North Sea has been repeating the same **83 seconds**. You have a magnetic inductor, four seconds of personal rewind and a voice on the radio.

Carry a power cell through the storm. Pull a drum out of a stack and send it through a crate. Break your own way into the turbine hall. If you miss a jump, rewind your suit. Everything else keeps moving.

**Four connected sectors. Three lost recordings. Two endings.** The launch is still out there.

<p align="center">
  <a href="https://github.com/fortunexbt/breakwater-station/releases/download/v0.1.0-beta.1/Breakwater.mp4">
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="docs/media/breach.jpg">
      <img width="100%" src="docs/media/breach.webp" alt="A cell flies through cargo, the concrete wall fractures and the player enters the turbine hall. Download the gameplay trailer.">
    </picture>
  </a>
  <br>
  <sub>Captured in engine · <a href="https://github.com/fortunexbt/breakwater-station/releases/download/v0.1.0-beta.1/Breakwater.mp4">Watch the 24-second trailer with sound</a></sub>
</p>

The public beta is the complete Breakwater prologue. The [campaign masterplan](docs/MASTERPLAN.md) takes the two endings out into a flooded North Sea, with 12 more chapters and a 12-hour main story as the design target.

<details>
<summary><strong>Four frames from the station</strong></summary>

| [![Pulling a blue power cell from its cradle](docs/media/tether.jpg)](docs/media/tether.jpg) | [![Concrete exploding out of the side of the airlock](docs/media/breach.jpg)](docs/media/breach.jpg) |
| :--- | :--- |
| **01 / Pull** · Feel the weight settle on the tether. | **02 / Breach** · Make a doorway in the concrete. |
| [![A pulse connects with a drone over the turbine hall](docs/media/spark.jpg)](docs/media/spark.jpg) | [![The burning rings of the array above the North Sea](docs/media/array.jpg)](docs/media/array.jpg) |
| **03 / Survive** · Keep moving between the turbines. | **04 / Decide** · The sea is waiting for an answer. |

</details>

## First minute

[Open the station](https://breakwater-station.vercel.app/) in a browser with WebGL 2 and hardware acceleration. Choose **New game** as soon as the menu appears. You can read the controls while the engine prepares the world. An early start queues until the scene is ready. Tap **Cancel start** to stay in the menu.

Aim at the blue cell, pull it close and take it to the lit socket beside the airlock. Or look left for the cracks in the concrete marked **01** and use **Surge** at full charge. The 83 seconds are part of the story. Take your time.

Prefer to play offline? [Download the offline ZIP](https://github.com/fortunexbt/breakwater-station/releases/download/v0.1.0-beta.1/Half-Life-3-Offline.zip), extract it and open **Half Life 3.html** in a desktop browser. The file contains the entire beta.

## Controls

| Action | Keyboard + mouse | Touch | Standard gamepad |
| --- | --- | --- | --- |
| Move / sprint | WASD / Shift | Drag left side / farther | Left stick / click |
| Look | Mouse or arrow keys | Swipe right side | Right stick |
| Jump | Space | Jump | A |
| Pull, drop, read or use | E or right click | Context button | X |
| Pulse or throw | Left click or F | Pulse, drag to aim | RT |
| Surge | G | Surge | RB |
| Rewind suit | T | Rewind | LB |
| Recall lost cell | R | Recall | Y |
| Focus | Hold Q | Tap Focus | LT |
| Pause | Esc or P | Pause | Start |

Hold Pulse to repeat. If the browser declines mouse capture, drag to look. **M** toggles sound. **V** shows frame rate, internal resolution and draw calls. On a controller, use the D-pad to navigate, A to select and B to go back.

**Continue** restores the latest checkpoint in this browser, including recovered logs and broken structures. **Restart checkpoint** clears loose debris and restores the station to its state at that checkpoint. **New game** replaces the save. Changing browsers or moving the offline file can start a separate save.

## Behind the tide

- **Picture** · Wet steel reflects an eclipsed sun. The WebGL 2 renderer combines a procedural sea and sky, physically based surfaces, contact shadows, sun shafts and temporal filtering. Auto selects a device profile and adjusts render resolution. MAX adds fine spray, sea mist, eclipse plasma and deeper reflections.
- **Weight** · Rapier advances rigid bodies at 120 Hz. Cracked panels, crates and glazing split into convex fragments around the impact. Offshore cranes collapse in sections. The floor, puzzle devices and mission cells remain recoverable.
- **Sound** · Waves, wind, strained metal and footsteps come from recordings. An 83-second orchestral cue follows the tide. Ten radio calls and archive entries use original scripts and synthetic voices. Choose **Settings → Audio mix → Play sample** to balance effects, environment, music and radio. Try Night mode for quieter listening.

Auto targets 60 FPS. Actual performance depends on the device, browser, resolution and load. **Settings → Graphics** also offers Performance, High and MAX on supported hardware. Disable Camera motion for a steadier view.

## Development

Use Node.js 24 and npm. The web build is static and needs no API keys or game server.

```sh
npm ci
npm run build:web
python3 -m http.server 4173 --bind 127.0.0.1 --directory dist/site/public
```

Open [localhost:4173](http://127.0.0.1:4173/). Run `npm run build` for the single-file edition at `dist/Half Life 3.html`.

### Automatic deployment

Vercel builds pushes to `main` for [production](https://breakwater-station.vercel.app/). Other branches get preview deployments. The build runs type checking, lint, device selection, input and fracture tests before publishing the web files. Only `dist/site/public` goes live.

After Vercel reports **Ready**, run `npm run test:deployment -- "$(git rev-parse HEAD)"` from the deployed commit. It checks the public HTML revision, cover, cache headers and the contents of every hashed game asset. The [Git configuration](https://vercel.com/docs/project-configuration/git-configuration) lives in [vercel.json](vercel.json).

<details>
<summary><strong>Run the checks</strong></summary>

The browser checks use installed Google Chrome. Install the matching Playwright runtimes for WebKit and Firefox with `npx playwright install webkit firefox`. Run these commands in a second terminal and keep the local server running for the last three.

```sh
npm run typecheck
npm run lint
npm run build
npm test
npm run test:audio
npm run test:release
node tests/release.mjs --webkit
npm run test:web
npm run test:apple
npm run test:firefox
```

`npm test` exercises graphics selection, controller mapping, fracture geometry, checkpoints, lost-object recovery, encounters and both endings. It creates `dist/test.html`. Only that build includes the simulation controls used by the tests. The audio check renders a 24-second stereo scene to `dist/mix.wav`.

Set `SITE` to test a hosted build, `SCREENSHOTS` for captures and `WEBKIT_PATH` or `FIREFOX_PATH` to select an installed browser executable. Touch profiles simulate devices. Physical hardware and listening checks are tracked in the [masterplan](docs/MASTERPLAN.md).

For scene stills run `node tests/view.mjs` after `npm test`. For frame-time samples on an idle machine run `REPORT=dist/frames.json node tests/perf.mjs`.

</details>

<details>
<summary><strong>Find a system in the source</strong></summary>

| System | Entry points |
| --- | --- |
| Menu, world preparation, controls | [lobby](src/lobby.ts) · [main](src/main.ts) · [touch](src/touch.ts) · [pad](src/pad.ts) |
| World, sea and light | [station](src/station.ts) · [vista](src/vista.ts) · [render](src/render.ts) · [quality](src/quality.ts) |
| Suit, physics and time | [game](src/game.ts) · [physics](src/physics.ts) · [rewind](src/rewind.ts) |
| Structural damage | [fracture](src/fracture.ts) · [damage](src/damage.ts) · [collapse](src/collapse.ts) · [rupture](src/rupture.ts) |
| Sound and music | [mixer](src/audio.ts) · [sound bank](assets/audio) · [audio check](tests/audio.mjs) |
| Packaging | [builder](build.mjs) · [hosting](vercel.json) |

</details>

---

An independent game set at Breakwater Station. Unaffiliated with Valve. All game content is original or sourced separately under the terms in the [credits](docs/CREDITS.md).
