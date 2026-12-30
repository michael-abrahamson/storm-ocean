# Phase 2 shared rules (grey layout)

Michael approved the grey version before the full plan is approved. It must be real, clean code that later phases extend. No final looks.

## Frame
- Axes: three.js, y up. x = east, z = minus north. Map file `design/layouts.json` layout A gives [east, north]; world = (east, up, -north).
- Bearing b (degrees, 0 north, 90 east): direction = (sin b, 0, -cos b). Wind bearings are where it comes FROM.
- Boat model: bow is +x, y=0 is the designed waterline, starboard is +z. Metres, seconds, kilograms. One clock `src/core/clock.ts`, fixed physics step 1/120 s, drawing smoothed between steps. Seeded random only (`src/core/rng.ts`), never Math.random in the scene.
- No new objects inside the frame loop. Repeats use pools or instancing.

## Files and owners
| Path | Owner |
|---|---|
| `src/main.ts`, `src/core/`, `src/scene/`, `src/boat/`, `src/camera/`, `src/ocean/`, `tools/`, `vite.config.ts`, `tsconfig.json`, `index.html` | Lead |
| `src/settings/`, `src/tools/`, `src/loading/`, `mockup.html` | Tools agent |

## Settings (tools agent makes, everyone reads)
`src/settings/types.ts` has the shape. `src/settings/settings.ts` exports `SETTINGS: Setting[]` (data only) and `src/settings/store.ts` exports `settings`:
- `settings.num(id)`, `settings.bool(id)`, `settings.str(id)`: fast reads, safe every frame.
- `settings.set(id, value)`, `settings.on(id, fn)`, `settings.onAny(fn)`, both return an unsubscribe function.
- ids look like `sea.waveHeight`. Groups in this order: sea, foam, storm, clouds, moon, rain, lighthouse, boat, boatLook, cliff, birds, sound, camera, image, quality.
- `inUse: true` means the present build really reacts to it. All other planned values are listed but marked "later" in the panel.
Values the grey scene reads (exact ids): sea.waveHeight (12 m), sea.wavePeriod (13 s), sea.waveDirection (240 from), sea.swellHeight (4 m), sea.swellPeriod (10 s), sea.swellDirection (190), sea.choppiness (0.8, 0..1), storm.windSpeed (30 m/s), storm.windDirection (240), storm.gustiness (0.35), storm.auto (switch, true: follow the ten-minute storm), storm.speed (1, 0..20: how fast storm minutes pass), storm.minute (0..10, start point), moon.bearing 280, moon.height 20, moon.strength 0.3, rain.visibility 1500 m, rain.amount 0.5, lighthouse.flashTurn (rotation seconds; Galley Head shows five flashes every 20 s, use what research says), lighthouse.beamStrength 2, boat.enginePower 1, boat.rudderAuthority 1, boat.rollDamping 1, boat.mass 242 t, boat.heaveResponse 1, boatLook.lampPower 1, cliff.lodNear 250, cliff.lodFar 600, boatLook.lodNear 40, boatLook.lodFar 120, lighthouse.lodNear 130, lighthouse.lodFar 420, birds.count 8 (gulls), birds.fulmars 10, birds.lodNear 40, birds.lodFar 150, camera.fov 50 (up-down degrees), camera.distance 26 m, camera.height 9 m, camera.weight 0.6, camera.shake 0.2, image.exposure 1, image.greyDaylight (switch, true: plain grey light so shapes can be judged; false: night test light), quality.renderScale 1, quality.seaRings, quality.sprayMax 20000, quality.showLodColours (switch, false), quality.freeze (switch, false), quality.lodBias 1.

## Performance view
`src/tools/perf.ts` exports `createPerf(parent: HTMLElement): Perf`. Each frame the scene fills `perf.data` (a fixed object, no allocations) and calls `perf.frame(nowMs)`. Fields in `src/tools/perf-types.ts`.

## Loading
`src/loading/loader.ts` exports `createLoader(parent)` with `load(items)`; real bytes, then "preparing", then "building shaders"; waits for a key; retry; design C "out of the dark" (`design/loading/c.html`).

## Keys
W/S or up/down throttle, A/D or left/right rudder, 1 to 5 fixed cameras, 0 chase camera, O replays the opening, P performance view, T tuning panel, F freeze time. Tools never let typing reach the boat: they stop key events inside their own boxes.

## GPU
`mkdir C:/Users/Michael/AppData/Local/Temp/claude/s/366122297875/scratchpad/gpu.lock` before any timing or render, `rmdir` after, at most 5 minutes. Headless Chrome flags and a working runner: `design/tests/clouds/run.mjs`.
