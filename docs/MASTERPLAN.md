# Breakwater Station · Masterplan

[Play the current build](https://breakwater-station.vercel.app/) · [Field guide](../README.md) · [Release history](https://github.com/fortunexbt/breakwater-station/releases) · [Credits](CREDITS.md)

> The station has been caught in the same 83 seconds for forty years. Give the player four seconds of personal rewind and let the rest of the world keep moving.

## What we’re building

A first-person physics adventure that opens from a link. The first minute should teach the rules through the weight of a suspended cell, a wall that gives way and a voice on the radio. From the landing deck the player can already see the ocean and the machine that will decide the fate of twelve survivors.

The public beta is one continuous, hand-built level. Its four sectors share a skyline, a soundscape and a set of physical rules. The 83 seconds belong to the story and the score. Players have time to explore.

| Passage | Player discovery | What has to hold up |
| --- | --- | --- |
| 01 · Landfall | Carry the blue cell to the airlock or punch through the marked concrete. | Both routes reach the same checkpoint. Broken concrete clears collision. |
| 02 · Turbine hall | Read the room by sound. Deal with the drones and synchronize the two breakers. | A missed window resets cleanly. The radio stays audible over machinery and shattering glass. |
| 03 · North span | Reach over open water, pull the next cell and extend the crossing. | A fall or lost cell always has a recovery path. A toppled rig stays down across a saved checkpoint. |
| 04 · The array | Bring down the shield and decide what to do with the tide. | Both endings work with or without the logs. The three recordings change what comes back over the buoy channel. |

## Beta 1 · Implemented

| Area | In the build | How to check it |
| --- | --- | --- |
| Movement and physics | Rapier rigid bodies step at 120 Hz. Cargo has inertia. A spring carries objects. The suit can recover up to four seconds of movement, health and charge. | Throw a drum into a crate, then rewind. Check that the crate stays broken. |
| Destruction | Impact-dependent convex fragments for marked concrete, cargo and glazing. The 90 most recent pieces can remain physical. Offshore rigs and the array have staged collapses, spray and debris. | Breach the panel, walk through it, save, reload, then restart a checkpoint. Verify the opening as well as the visible pieces. |
| Lighting and water | Three.js and custom WebGL 2 shaders render the eclipse, sea, wet deck, sun shafts, contact shading and reflections. Temporal filtering and sharpening resolve the image. | Compare the dock, interior, span and array from matching positions. Look for halos, crawling reflections, ghost trails and missing shadows. |
| Device selection | Auto selects a tier from GPU and memory hints and graphics capabilities. It adjusts internal resolution inside preallocated targets. MAX adds mist, spray, eclipse detail, deeper reflections and larger shadows. | Cycle Performance → High → MAX → Auto, then rotate a touch screen and resume. Check edge clarity, controls and texture requests. |
| World preparation | An interactive menu loads first. The engine, one set of 15 surface maps, sound bank, fonts and physics prepare in the background. The renderer warms the scene before handing over control. | Delay the engine and a surface in transit. Queue a start, cancel it, queue again and confirm that the player remains in the menu until ready. |
| Sound | 48 local clips cover weather, machinery, movement, destruction, equipment, score and ten voiced transmissions and logs. The mixer changes perspective indoors, places impacts in stereo and makes room for speech. | Audition the 24-second mix, test all five sliders, toggle Night mode and compare the deck with the hall. Check the captions with sound off. |
| Access and saves | Keyboard, mouse, touch and standard controller input. Camera motion can be reduced. Local checkpoints include logs and structural damage. | Lose pointer capture, swap input, disconnect a pad, rotate, pause and reload. Check the first useful action after each transition. |
| Distribution | One public web address, a GitHub pre-release and a self-contained offline HTML build. Static resources have content hashes. | Confirm the production revision, follow the public link without signing in and open the extracted HTML with networking disabled. |

## Release path

### 1 · Protect the first session

- [x] Make the menu useful while the world prepares. Support a queued **New game** or **Continue** and a way to cancel.
- [x] Test both routes into the turbine hall, recovery from falls and lost cells, both endings and restored checkpoints.
- [x] Check production builds for accidental test controls and off-site assets. Keep source recordings and license notes together.
- [ ] Run a cold start on physical iOS and Android hardware over a constrained connection. Interrupt it, return to the tab, start, rotate and reach the first checkpoint. Record device, OS, browser and any failed resources.
- [ ] Play with a physical controller from the opening menu through the final choice. Disconnect during a pull, reconnect and verify that no action stays latched.

### 2 · Tune on idle hardware

**The target is 60 frames per second, or 16.67 ms per frame.** It is a target until measured on each device. The browser chooses the graphics backend. Apple Silicon gets a capability-based profile through WebGL 2.

1. Run three clean passes per browser and tier on an idle machine. Record the chip, OS, display refresh rate, viewport, device pixel ratio, internal resolution and renderer. Separate loading from play.
2. Measure the landing deck, turbine hall, open span and array. Repeat under a concrete breach, crane failure and the final wave. Record median, p95 and p99 frame times, worst stalls, missed frames and resolution changes. Keep raw reports with the test build.
3. Investigate sustained frames over budget and any visible hitch during the first interaction. Check shader compilation, draw calls, physics cost and GPU time independently. Re-run the same camera path after changing one variable.
4. Repeat on battery-powered phones for at least 15 minutes. Track thermal slowdown, reloads, audio dropouts and graphics context loss. Keep Auto conservative where memory or renderer information is missing.

### 3 · Review picture, sound and play together

| Review | Next pass | Acceptance |
| --- | --- | --- |
| Art | Inspect stills and moving sequences from all four sectors at phone and desktop sizes. | The cell, fracture lines and next exit read immediately. No persistent trails after rewind or clipped equipment at narrow aspect ratios. |
| Sound | Listen to the continuous 83-second bed and two loop boundaries on headphones, phone speakers and a living-room system. Compare stereo and mono. | No audible seam or overload. A listener can repeat Mara’s instructions during a collapse. Night mode preserves the direction of impacts. |
| Physics | Repeatedly strike corners, combine simultaneous fractures, recall a submerged cell and revisit each checkpoint. | No invisible walls, stranded mission objects, unbounded debris or permanently blocked route. |
| Story | Observe first-time players without giving instructions. Check what they understand about the launch before the final choice. | Players can identify the objective, explain the two choices and find a way forward after a mistake. |

### 4 · Expand only after the above checks

Prioritize evidence from [player reports](https://github.com/fortunexbt/breakwater-station/issues). First fix blocked playthroughs and lost progress, then input or sound failures, then visible or audible polish. Future possibilities include more routes opened by structural damage, richer material-specific debris, additional radio performances and a wider range of coastal weather. These are candidates for the next build.

## How a change reaches players

1. Run the [local checks](../README.md#development) and review any affected scene or cue. Changes to source recordings need an entry in the [asset register](CREDITS.md).
2. Push a branch for a Vercel preview. Push or merge to `main` to build production. The public address follows successful production builds. A release tag marks a tested snapshot.
3. Verify the public revision against Git, load the game without a session and check the first interaction. If a regression blocks play, restore the previous working deployment, fix the source on `main` and verify the next automated deployment.
4. Publish versioned offline files, checksums and test notes with each GitHub pre-release. Record which checks used browsers, emulated profiles, OS simulators or physical hardware.

The [source and test commands](../README.md#development) are the reproducible record. A screenshot demonstrates a frame. A timed run demonstrates performance on the named machine.
