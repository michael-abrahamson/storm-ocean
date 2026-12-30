# Status

**Now:** built and nearly final. Michael's own slider values are the start values, and the scene opens in a thunderstorm. Phase 12 (speed and finished version) is built and tested. Every push to `main` builds and publishes to https://michael-abrahamson.github.io/storm-ocean/ (`.github/workflows/pages.yml`).

**Michael, 30 December 2026:** no need to check after each phase any more. Report what is done, then go straight on to the next phase. Downloads, commits and publishing still need a yes.

The phases are in `BRIEF.md`. Each one ends with pictures and a short report.

## The thunderstorm opening and Michael's values (30 December 2026)

- **Values:** 21 of Michael's slider values are built in (`design/michael-settings.json`), with the Neutral tone curve.
- **Opening:** 40 s of very heavy rain, 17 strikes (`OPENING_STRIKES` in `src/core/weather.ts`), crackling thunder that arrives by distance, drops on the camera. Then the sky opens over 34 s: rain, then sight, then clouds, the sea last. The lighthouse shows from about 57 s, the reveal shot is at 67 s. A calm follows until the first squall at 2.6 minutes. Sliders: "Thunderstorm at the start" and "Sky opens slowly in". Start place and wave time: `OPENING_START` in `src/camera/opening.ts`; they belong to the shot times.
- **Rain that lands:** `src/scene/rain.ts` has rain near you, rain round the boat, splashes on the deck and splashes on the sea. `src/ocean/water.ts` makes the rings and the rougher water.
- **Loading screen:** the first picture comes up in parts (`src/loading/first-frame.jpg`). Take it again with `node tools/first-frame.mjs` when the opening or the look changes. An early key press plays rain made from noise.
- **Mouse pointer:** a dim ring (in `index.html`) that hides when it lies still.
- **New files:** `src/scene/lightning.ts`, `src/image/lens-drops.ts`. The near thunder is made by `tools/sounds.mjs`, so it needs no credit.
- **Fixed:** in the wilder sea the water on deck could grow without end and push the boat under. It now stands at most 0.6 m above the rail.
- **Slow computers:** the finished version draws fewer dots by itself when a frame takes longer than 20 ms.
- **Good to know:** in Michael's sea the boat can roll over when she lies across the waves with nobody steering (2 of 16 test trips). In the earlier sea she did not. After a roll-over the scene starts again, as designed.
- **Speed:** with drawing size 1.5 the RTX 4050 is right at the limit for 60 pictures a second (about 16 ms, now and then one comes late). Size 1.25 takes 12.6 ms and is steady, size 1 takes 8.8 ms.

## The grey version

- Start: `npm run dev`, then http://localhost:5178. Check everything: `npm test`. Release build: `npm run build`.
- Keys: W and S engine, A and D rudder, 0 chase camera, 1 to 5 fixed cameras, O opening again, P performance view, T tuning panel, F freeze.
- In it: true-speed waves (since replaced by the real sea, see Phase 3), a boat that floats by its own weight and hull shape, engine and rudder, hits and capsize, map A, our models at three detail levels, turning beams, passing squalls, spray, birds, loading screen C, performance view, 238 tuning values (about 50 work now, the rest say "later").
- Measured on the RTX 4050 at 1920 x 1080: about 1.5 ms a frame, slowest 1 percent about 2.2 ms, 46 MB of graphics memory, no growth over a full storm. First visit loads 19.6 MB.
- Boat: 9.8 knots on flat water, floats level with 3.2 m under water.
- The biggest wave of the opening is timed to lift the boat at the reveal (`MEETING` in `src/ocean/waves.ts`).
- Stand-ins, to be replaced: the sea (no FFT yet), foam, light, sky, rain, the plain cliff pieces beside cliff B, and the sound, which is noise made by the computer.
- Known weak points: the opening differs from the storyboard, because real waves pass every 10 to 13 seconds and not once in 25; the boat can leave the water for a moment on the very biggest crest; beams are hard to see in daylight grey; Safari is not tested.
- npm packages: three 0.188.0, vite, typescript, @types/three, @webgpu/types. All free licences, 0 known security problems.

## Decided by Michael

Before sitting 1:

- Everything must be free.
- The trawler is a ready-made model or made in Blender, never from code shapes.
- All design choices are made in Phase 1, before building.
- Localhost version: performance view top left, tuning panel for every value, both can be hidden.
- A designed loading screen.
- A team of agents for the whole project.
- Every asset needs a real reference photo, shown in chat.

Sitting 1, 29 December 2026:

- **Map:** A, open cliff. Lighthouse low on a headland, lamp 48 m up, 427 m from the start point.
- **Opening:** A, the reveal.
- **Listening:** headphones.
- **Who it is for:** Michael now, maybe public later. So use only CC0 and CC BY for anything in the scene. Trawler A (Sketchfab Free Standard) is out unless its licence is shown to allow a public web page.
- **HDR screen:** test it in sitting 5. The normal picture stays the main one.
- **Picture shape:** fill the wide screen. Draw about 1920 x 1080 worth of pixels and upscale.
- **Lighthouse beam:** tall and thin. Narrow sideways, spread downwards, so it sweeps the sea and deck.
- **Season:** December, 6 am. Fulmars on the cliff some of the time, herring gulls near the boat. No kittiwakes or storm petrels.
- **Hitting things:** small hits hurt, a hard hit or capsize ends it under water, then the opening starts again.
- **Sailing away:** endless sea. The light fades last and you can turn back.
- **Visit length:** 10 minutes, one full storm.

Sitting 2, 29 December 2026:

- **Complete look:** A, amber deck. Warm lamps of about 2700 K on wheelhouse, deck and mast, an amber pool on the water, neutral black sea. Lighthouse beam as drawn in look A. Pictures and settings: `design/looks/final/look1-*.jpg` and `final.json`.
- **Mood:** working boat. Small, warm and human in a cold sea.
- **Realism:** natural eye, no lens effects.
- **Moon:** 20 degrees high, in front (true December moon, bearing 280). The cliff stays nearly black until the beam lights it.
- **Moon and lamps:** lamps strong, moon weak (moon to lamps about 0.15 to 1 in the test picture).
- **Brightness:** normal.
- **Storm:** passing squalls.
- **Clouds:** volumetric.
- **Rain:** a squall curtain seen far off, which becomes driving rain when it arrives.
- **Mist:** 1.5 km.
- **Lightning:** a rare strike far away.
- **Wind you can see:** strong.
- **Loading screen:** C, out of the dark. It needs a stored picture that matches the first live frame, now with the strong warm lamps.

Sitting 3 (all chosen):

- **Trawler:** G, our own 24 m steel boat, made in Blender from photos of real boats. Michael: "It looks great". Files in `design/boats/`. Finished for this phase: worn blue and rust as approved, winch B and net drums on deck, fuller hull, baked paint, three detail levels.
- **Cliff:** B, our own West Cork cliff, 70 m.
- **Lighthouse:** A, Galley Head. **Winch:** B, our own trawl winch.
- **Hull paint:** C, blue painted steel plates. **Rust:** A, rust with old pale paint left on it. Tint the leftover paint to the hull blue and hide the repeating pale band.
- **Deck:** A, large pattern steel tread plate. **Tower wall:** C, smooth painted plaster.
- **Cliff rock:** A, dark cracked rock in beds. **Cliff top:** A, grass, moss and stones.
- **Rope:** A, tan. **Net:** A, thin green twine.
- **Water:** B, deep black-green. **Foam:** C, thick fresh foam on breaking crests, with lace below. **Spray:** B, flying drops and short streaks.
- Rust and foam differ from our picks. Boat G's rust is painted by our own script, so match it to rust A when the boat is built. Foam C is the hardest foam: it needs real thickness and movement.

## Known

- Blender 5.3.1 renders on the RTX 4050 and exports glTF. Both tested.
- PC: RTX 4050 laptop card with 6 GB (about 1.1 GB in use), Intel graphics, 32 GB of memory.
- Screens: 3440 x 1440 Dell S3425DW at 120 Hz (main) and a 2560 x 1440 laptop screen at 165 Hz. Both support HDR. HDR is off on both. The earlier note of 3840 x 2160 was wrong.
- Chrome on Windows ignores a page's request for the RTX card. Set Chrome to High performance in Windows graphics settings before any speed test.
- three.js r188 is the current version and has the parts we planned. `GodraysNode` does not take spotlights, so the beams need our own method.
- The effects marked "use" add up to a guessed 16.2 ms of 16.6. That is too much. Newer numbers are under "Found for sittings 4 and 5".

## Found in sitting 2

- **Clouds, measured on the RTX 4050 at 1920 x 1080:** photo 0.07 ms, flat sheets 0.92, volumetric 0.87, mixed 1.00. At 3440 x 1440: 0.17, 2.06, 1.85, 2.14. This was a small test on its own, so expect more in the full scene. Not tested: fast camera turns, and boat or cliff edges in front of cloud.
- Chrome started with `--force_high_performance_gpu` really does use the RTX card (checked).
- **Moon and cliff:** a moon at bearing 280 clearly lights about 5 percent of the cliff face, at 255 about 25 percent.
- At 25 degrees or higher the moon is out of the normal view.
- Sourced light and weather numbers are in `research/facts-light.json`. Four were not found: squall rain rate, how fast squall wind rises, winter gale cloud speed, winter lightning count.
- The loading screens A and C need a stored picture that matches the first live frame exactly. B does not.
- The empty south and east views: use far rain curtains, moving cloud gaps and the far lightning glow there. Test in sitting 5.

## Found in sitting 3

- Our picks were: cliff B, lighthouse A (Galley Head), winch B, hull paint C, rust B, deck A, tower wall C, cliff rock A, cliff top A, rope A, net A, water B, foam A, spray B.
- Boat G floats 3.2 m deep and weighs about 242 tonnes from its hull shape. The 260 tonnes used before was our own guess.
- Detail levels change at: boat 40 and 120 m, cliff 250 and 600 m, lighthouse 130 and 420 m, sea rock 70 and 200 m. Compared as still pictures only (no pair for the rock at 200 m); test them moving in sitting 5.
- The recommended textures are about 148 MB before compression.
- Weak points to fix when building: boat blue looks almost black at night and is soft very close up; cliff B blocks a little brick-like close up, and its grass has no blades; cliff top A is more moss than grass; spray C a little like wet cloth; water A and B look alike.
- Boat G's night picture uses a 40 W stand-in lamp for light scattered by spray.
- The time between the five flashes (2.5 seconds) is a guess. The real light flashes five times and then stays dark, every 20 seconds, but no source gives the exact gaps.

## Phase 11: light and final image

- `src/image/picture.ts` turns the drawn scene into the picture: smooth edges from past frames, optional motion blur, the layer of rain and spray, a small glow, an eye that adjusts slowly, AgX tone curve, optional grain. `motion.ts` tells it how the sea, boat and birds moved. Checked: the past frame fits the new one to within a fifth of a dot.
- The beam does not make the picture pulse: over 20 seconds of beams the eye moved less than a tenth of a stop.
- Lit mist (`beams.ts`, `lampsInAir` in `night.ts`): beams, the glow round the lens and lit rain round the deck lamps. Drawn at half size and enlarged without leaking over edges.
- Moon shadows of the cliff (`moon-shade.ts`) and of the boat on the sea.
- 25 sliders did nothing yet. 17 now work and 8 are gone (see the change list in `design-lock.md`). All sound sliders and image sliders were tested at their low and high ends.
- Fixed: the sound could stop the page with an error when the engine raced.
- Pictures: `design/final-image/`. `beside-targets.png` puts them next to the approved pictures, `effects-on-off.png` shows the picture with all effects off.
- Still different from the approved pictures: our lamps light the hull and sea less brightly, the waves near the boat are smoother, and the far beam fades sooner.
- Measured: middle frame 8.0 ms, slowest 1 percent 10.2 ms, 532 MB of graphics memory (limit 2048). Boat test 25 of 25, scene check all passed.

## Phase 12: speed and finished version

- `npm run test:passes` times every step on the graphics card at every camera. Start: 4.0 to 8.9 ms, now 3.8 to 8.5 ms. The limit for 60 pictures a second is 16.6 ms. The biggest steps are the scene (1.6 to 3.5 ms) and the ray traced reflections (up to 1.8 ms).
- The sea draws its nearest tiles first and comes after the boat and land (`surface.ts`), so hidden water is skipped. Nothing on the "give up first" list was used.
- `World.prepare` draws every view and shape once while loading. Slowest picture in the finished version: 246 ms before, 9.7 ms after.
- Loading: 61 MB became 46 MB. `vite.config.ts` packs the models with gzip, the loader unpacks them. The loading screen is its own small file (`src/start.ts`) and shows within 0.2 to 0.9 s. Ready after 8 s on a first visit, 3.4 s on a second, 17 s on a 25 megabit line.
- `npm run finished` builds the finished version and opens it on http://localhost:5179. It has no panels and does not contain their files (`src/core/release.ts`).
- Fixed: overlapping screens in the wheelhouse.
- Sound was left as it is. It never holds up the picture, and a cut could be heard.
- The hidden loading pictures first made the slow eye start a third too bright. Fixed with `Picture.forget` and measured: pictures before and after are within 1 percent. Boat, sound and scene tests pass after the change.
- `credits.html` in the finished version is made from `credits.md`. The loading screen links to it.

## Phase 10: sound

- `npm run sounds` cuts 123 pieces from the approved recordings and packs them into `public/sound` (11.7 MB). `src/sound/clips.json` lists them.
- `src/sound/recipe.ts` holds the approved mix: levels, places, moods and layers. `sound.ts` turns slams, surf, crests, rock and lightning into sound. `mixer.ts` has the three listening places, cliff echo, mood and the hush before big hits. `voices.ts` drops the quietest sound when it is crowded.
- Made live on the sound thread (`live.worklet.ts`): singing wires, propeller, exhaust, rain drops, hull groans, lamp motor. A limiter there stops clipping.
- The bow is also heard when it digs in and throws water, because real hard slams come only once or twice in two minutes.
- Test: `npm run test:sound` sails the real physics without a picture and records it. 21 checks pass: no clipping, no hit repeats within 30 s, far hits late by their distance, thunder 27 s after a strike at 9 km, quiet gaps of 12 dB, a gust 4 dB louder, wheelhouse 7 dB under the deck.
- Tone is within about 3 dB of the chosen clip in the main bands, and deeper at the bottom.
- Recordings: `design/sound/clips/game-outside.mp3` (two minutes) and `game-places.mp3` (outside, deck, wheelhouse, 20 s each).
- Known weak points: nobody has listened to it yet. The sound thread used 56 to 69 percent of one core in the test, so lighten it in Phase 12. Unpacked, the sounds take about 185 MB of memory. Seven CC BY recordings need names on a public page.

## Phase 9: storm, sky, air and birds

- Clouds (`clouds.ts`, `cloud-code.ts`): one cloud field makes the sky, the moving moonlight on the sea and the reflections. They agree within 2.9 percent over 60 moments.
- Full moon at its true size, half a degree, with a halo (`moon.ts`), and a few faint stars. The moon shows in 58 percent of the storm.
- Storm clock (`weather.ts`, `gusts.ts`): the agreed ten-minute graph. Gusts cross the water first and then reach the boat. A squall is a cell that comes over the sea with rain hanging under it.
- Mist, rain in the air, rain streaks and splashes (`mist.ts`, `rain.ts`): brightest in lamps and beams, stopped by the roof. Spray torn from crests: `crest-spray.ts`.
- One far lightning strike in ten minutes, at about 3 minutes. Up to four gulls that come and go, fulmars at the cliff (`birds.ts`).
- Tests: 25 boat and shore tests and 20 page checks pass. Middle frame 8.8 ms, slowest 1 percent 15 ms, 435 MB, no growth.
- Known weak points: from the chase camera about one frame in a hundred takes 33 ms, when spray fills the view (Phase 12). Spray does not fade softly where it touches surfaces yet. The Moon's face is drawn by us, not NASA's map.
- Pictures: `design/storm-sky/`.

## Phase 8: cliff and lighthouse

- The coast (`tools/coast.py`, Blender, 76 s): 2.3 km of our own layered rock in 24 pieces, three detail levels, 8 MB. `src/scene/coast.ts`, `land.ts`, `terrain.ts`. Close-up rock, turf and plaster are four CC0 pictures from Poly Haven, packed by `tools/land-pictures.py`.
- The rock (`src/scene/land-paint.ts`): seaweed, black band, wet dark rock, dry rock, grass on top. Boulders and grass blades: `foot.ts`.
- Waves at the coast (`src/ocean/shore.ts`): one map says how much later and closer each crest arrives over the shallow floor, how sheltered a place is, and what comes back from the rock. The picture, the foam and the boat all read the same map.
- Hits (`surf.ts`): fire when the real crest reaches the rock. A wall of water, drops and mist go up, then white water pours off the ledges.
- Lighthouse: weathered plaster, red gallery rail, glass, glowing lens (`land-paint.ts`, `tower.ts`).
- Beams (`beams.ts`): the lit air inside each beam is added up along the view. Land and boat throw shadows in them (`night.ts`).
- All cliff and lighthouse sliders now work.
- Tests: 18 page checks and 25 boat and shore tests pass, 3 of them new. 120 test balls near the rock sat exactly in the drawn water. Memory 434 MB, no growth. Frame time 5.6 to 7.5 ms, slowest 1 percent 11 to 16 ms.
- Known weak points: rock close up is a little stretched on faces that point sideways. Beyond 1 km the cliff is plain. The splash is soft and blotchy, not fine drops like the photo. In the storm all 20,000 spray drops are in use. The far coast has no surf. The boat's beam shadow is made of simple blocks.
- Pictures: `design/cliff-lighthouse/`.

## Phase 7: water against the boat

- Bow wave, wake and propeller wash (`src/ocean/wake-maps.ts`): a 90 m patch on the graphics card that moves with the boat. The hull pushes the water where it really goes in and out, and the waves then spread by the true rule for deep water.
- The sea is cut away inside the hull (`src/boat/shape.ts`, made from the Blender boat by `tools/boat-deck.py`). A wave higher than the rail leans in over it.
- Water on deck (`src/boat/deck-water.ts`): comes over the rail where the sea stands higher, runs with the tilt around hatch and winch, and drains through the ports. Its weight pushes the boat down.
- Slam spray (`src/scene/hull-spray.ts`, `spray.ts`): starts on the line where hull and water meet. Amount and speed come from the slam force. Three kinds: drops, torn sheets and mist.
- The sliders for deck water, draining and wake now work.
- Boat tests: `npm run test:boat`, all 22 pass, 4 of them new. 8 tonnes on deck runs down to 1.6 in 8.5 s and sinks her 10 cm. In 90 s of storm 4 big seas came aboard, at most 6 tonnes.
- Page check: all 18 pass, 287 MB, no growth. Frame time 4.3 to 5.6 ms, slowest 1 percent 12.4 to 15.5 ms. That slowest part was 7.1 ms before, so watch it. Types and release build pass.
- Known weak points: how high the sea piles up at the rail (1.25 times), wake height and spray amount are set by eye. Spray is a little thick in the middle and has no shadow. The deck does not stay dark and wet after a wave. At the worst moment 17,309 of 20,000 spray drops are in use. Foam in the wake is lit only by the boat, so it looks brown away from the lamps.
- Pictures: `design/hull-water/`.

## Phase 6: boat physics and control

- The boat is one 242 tonne steel body. Only weight, water, wind, propeller, rudder and rock push it. Nothing is glued to the waves.
- `src/boat/hull.ts`: the closed hull of 374 triangles is cut against the water 120 times a second. Each wet piece gets water pressure, friction (ITTC 1957), drag, bobbing loss and slam force. `npm run hull` makes `hull.json` from the Blender hull.
- `src/boat/engine.ts`: propeller and rudder at their real places. Both fade when the stern lifts, and the engine then races.
- `src/boat/body.ts`: puts it together, with wind, rock, damage and capsize.
- Keys: W and S throttle, A and D rudder, C changes camera (chase, deck, wheelhouse), drag to look, wheel to zoom. 0 to 6 pick a camera, O starts the opening again, F freezes.
- Tests without a page: `npm run test:boat`, about 40 seconds. Calm water: floats level within 3 mm, rolls in 6.7 s, 10.1 knots, turning circle 96 m, stops in 52 s. Ten storm minutes: no jumps, no wrong numbers, most roll about 35 degrees.
- Page: `npm test`, 18 checks. The physics costs about 0.3 ms a frame.
- The opening now runs at 0.9 throttle, so she still meets the big wave on time.
- Damage: a soft touch of rock hurts and weakens the engine, a hit over 4 m/s ends the trip.
- Fixed on the way: the wheelhouse screens were dark, because they face inward in the model.
- Known weak points: turning, wind, damping and engine numbers are set by hand to match typical boats, not one measured trawler. She makes only 2 to 5 knots against the storm. A small speckled patch on the radar screen. Water does not come on deck and there is no wake yet (Phase 7). Waves do not change near the cliff yet (Phase 8). The sliders for deck water, draining and wake wait for Phase 7.
- Pictures: `design/physics/`.

## Phase 5: trawler

- Our boat G now has its real materials: chipped paint over primer over rust, tread plate, rope, net, rubber, wet steel and glass.
- Blender makes the pictures: `design/boats/src/bake_web.py`, then `pack_web.py`. `npm run boat` makes the models. Results are in `public/boat` (about 9 MB) and `public/models`.
- Chips, rust runs and edges are stored as masks, and the page draws them. So the sliders work and edges stay sharp close up.
- Deck lamp light is baked with shadows and bounced light. A small picture per lamp keeps lamp light from shining through the hull onto the sea.
- Moving parts: radar, five wipers, loose wires, water running off, exhaust smoke. Red, green and white signal lights light the sea and spray a little.
- Code: `src/scene/boat-*.ts` and `smoke.ts`. Lamp places are in `src/scene/boat-parts.json`, shared by the page and the tool.
- Measured at 1920 x 1080: a whole frame takes 5.4 to 6.3 ms close to the boat. The boat is about 1.3 ms of that. All 16 checks pass. All 13 trawler look sliders tested.
- Graphics memory is 297 MB (was 58 MB). Packed KTX2 pictures would cut this about four times. That needs a small free program, so ask Michael in the speed phase.
- Known weak points: no foam where the hull meets the sea, the boat jumps out of the water too easily, ropes on deck do not slide, the light on the net is a simple guess.
- Pictures: `design/trawler/`.

## Phase 4: night water

- The page now opens at night. The slider "Plain grey daylight" brings the grey view back.
- All light comes from one file, `src/scene/night.ts`: moon, sky, ten deck lamps and the lighthouse beams. Water, boat, land and spray all use it.
- Water (`src/ocean/water.ts`): true mirror strength of 0.02, glitter from the wave slopes, black-green body, faint green crests, gust patches, ripples and rain rings close by.
- Foam (`src/ocean/foam-maps.ts`): starts where crests fold, is remembered by the water itself, spreads, fades and gathers in wind lines.
- Reflections (`src/scene/mirror.ts`): half size ray tracing against about 80,000 triangles of boat, cliff and tower. Building the search tree takes about 0.5 s while loading.
- Measured at 1920 x 1080: about 3.6 to 3.8 ms on the graphics card and 1.6 ms of our code. All 16 checks pass.
- Fixed: a piece of land could vanish while the scene was frozen.
- Known weak points: no clouds in the sky yet, so the sky looks flat; beams in the air are still thin sheets; the boat casts no shadow on the water; no foam yet where the hull or rocks meet the sea; rough water hides most of the boat's reflection.
- Pictures: `design/water/`.

## Phase 3: the real sea

- FFT sea on the graphics card: four layers of 256 x 256, 1913, 317, 53 and 11.3 m wide (`src/ocean/sea-maps.ts`). The wave recipe is in `spectrum.ts`.
- The boat, birds and cameras use the same waves, worked out on the processor (`boat-sea.ts`). Both copies match within 8 mm. Waves under 8 m long are left out for the boat.
- The big opening wave is built into the real sea with the NewWave method: 8 m above calm water at the reveal.
- Measured over 12 storm minutes at 40 places: 13.0 m with the swell (12.65 planned), 2817 waves, biggest 22.7 m, average time between waves 10.1 s. No folding, no cracks in 20 views, no shimmer at the horizon.
- The widest layer repeats every 1913 m. No repeat was seen from 1300 m up. Mist hides it in the night scene.
- Known weak points: no foam yet, so crests look too clean; no waves shorter than 20 cm, so water right in front of the lens is a little soft; waves do not change near the cliff yet; the boat's keel can still leave the water for a moment on the biggest crest (Phase 6).
- Pictures: `design/ocean/`.

## Sittings 4 and 5, chosen on 30 December 2026

- **Sound:** 3D for headphones, heard mainly from outside (24 m behind the boat), filmic mood. Choice B for every sound, except bird calls: A, one herring gull. The chosen mix: `design/sound/clips/mix-final-chosen.mp3`.
- **Birds:** both, at different times. Fulmars are seen but not heard, so the two fulmar recordings are not needed.
- **Final picture:** AgX, normal picture only, software ray-traced reflections, one even fill light in the wheelhouse.
- **Lighthouse:** five beams in one group, then dark. Built in the grey version. The first one reaches the boat as the big wave of the opening lifts it.
- **Opening wave:** true waves.
- **HDR:** Michael then turned HDR on for the wide Dell screen, and Chrome uses it. Compare with `npm run dev` and http://localhost:5178/design/rendering/hdr-scene.html. The choice stays "normal only" unless Michael changes it.

## Found for sittings 4 and 5

- **Sound:** 39 clips of 20 seconds. 32 recordings are cut and mixed, the gaps are made by the computer. No real steel hull slam and no real fulmar call were available.
- **Birds:** our own fulmar and herring gull, three detail levels each. Advice: both, at different times, never more than about ten.
- **Speed, measured alone at 1920 x 1080:** ocean 1.4 ms, clouds 0.95, beams 0.46, spray 0.29, ray-traced reflections 1.0 to 1.5. The whole plan adds up to about 14 of 16.6 ms, but 8.65 of that is guessed. A careful total is 19.7 ms and does not fit. Measure each part as it is built.
- **Changed advice:** ray-traced reflections at half size instead of screen-space, because screen-space loses the dark cliff when the camera looks down. One even fill light in the wheelhouse instead of baked light.
- **Tone mapping:** AgX is closest to the approved look.
- **HDR:** Chrome and three.js accept it, but it needs its own light curve. Test pages: `design/rendering/hdr-check.html` and `hdr-scene.html`.
- **Not done:** the baked light picture for the lighthouse, smoothing for the ray-traced reflections, and a moving boat in that test.
- One online version of the board may hold 512 files. It has 496, and the sitting 1 photos are packed in `s4/photos1.js`. `design/publish_list.py` shows what must be uploaded.

## Next

1. Michael listens to the sound with headphones.
1. Ask Michael about downloading NASA's free Moon map (public domain, needs a credit). Until then the Moon face is drawn by us.
2. Michael may still say if HDR should be added later.

Fix later from the look pictures: biggest wave 20 m, not the 24 m drawn; a clearer rain curtain; (bow spray that looks like water was done in Phase 7). The loading screen's first picture must use the amber lamps.

## Not done yet

- No free photo was found of moonlight on a stormy sea, or of dark gust patches at night. Most storm cloud photos are daytime, so copy only their shape.
- Nobody has listened to the loading screen sound.
- The team only measured the sound clips. Michael chose from the board. The chosen mix as one clip is new, and nobody has listened to it yet.
- Five of the hardest effects are measured alone. About 8.65 of the 14 ms are still guesses.

## Where things are

- Private board online: https://claude.ai/artifact/1FBsWXqFFP52Gs8CUwhL8W
- `src/`: the scene. `tools/`: model shrinking (`npm run models`) and the automatic check. `public/models/`: the grey models.
- `design/sound/`: sound options, clips and the script that makes them. `design/birds/`, `design/rendering/`, `design/tests/risk/`, `design/panel/`: birds, picture options, speed tests, panel mock-up.
- `design-lock.md` is made by `design/make_lock.py`.
- `design/board/`: the same board on disk. Rebuild with `design/make_maps.py`, `make_text.py`, `build_board.py`, `build_sitting2.py`, `build_sitting3.py` and `build_sitting4.py` (sittings 4 and 5), `build_now.py` (how it looks now), in that order.
- `design/layouts.json`: the shared map, in metres.
- `design/boards/`: storyboards, their data and Blender scripts. The boat, rock and sea in them are stand-ins.
- `design/looks/`: the sitting 2 comparison pictures, their data and scripts. `design/sitting2-text.json`: the board text.
- `design/storm/`: the three ten-minute storm plans. `design/tests/clouds/`: the cloud test and its measurements. `design/loading/`: the three loading screens. All are throwaway tests, not scene code.
- `design/techniques.json`: 90 planned techniques, and the ones left out with reasons.
- `research/`: reference photos and checked facts. `credits.md` is made by `design/make_credits.py`.

## Second computer

Michael also has a MacBook with an Apple M2 chip and 16 GB of memory (no Blender). Plan: use it to test the scene in Safari and Chrome once it runs in a browser. It can also help with long picture jobs if needed. Not connected yet. The grey version can now be tried on it.
