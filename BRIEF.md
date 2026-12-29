# Storm ocean at night: design and build brief

Build a real-time 3D scene in the browser: a 24 m fishing trawler in a violent storm at night, under a full moon, close to a sea cliff with a working lighthouse. I steer the trawler. It should look and sound like footage from a real storm, not like a game. The weather is a main character, not a background. Only visuals, sound and physics matter: no score, and no on-screen controls or text in the finished version. The localhost version is different: it has a loading screen, a performance view and a tuning panel (see 1.13 and 1.14).

**Phase 1 is a full design review. We decide everything before any building starts.** Do not write scene code until I have approved the design lock at the end of Phase 1.

## Rules for the whole project

- Work in phases, in order. End each one with pictures (and sound clips where relevant), then wait for my reply.
- **Always offer options.** For each decision, show two to four real choices side by side, with cost, risk and your recommendation. I choose. Do not choose for me and carry on.
- **Everything needs a reference.** Every object, surface, light, cloud and sound is based on a named real one. Show me the photo or play me the clip first. Record its source and licence.
- **Never invent facts about an asset.** Open its page and check that it still exists, its licence, size, texture list and scale. If you cannot confirm something, say so.
- **Everything must be free:** models, textures, sounds, fonts, code and tools. Never suggest anything paid, a trial, or a free sample of a paid pack. Free must include use on a web page. Record any credit the licence asks for.
- **Ask before downloading models, sounds or programs.** Give the name, source, size and licence. I will do any sign-in myself.
- **Work as a team of agents,** as set out in `TEAM.md`. One lead speaks to me.
- Save five fixed cameras: wide shot, boat deck, water level, cliff base, and looking up at the lighthouse. Use them for every comparison.
- When you compare a render with a photo, list the three worst differences: where, what is wrong, what right looks like. Fix them and look again, three rounds at most. Keep the best version, not the last.
- Use the numbers in this brief as tests. Report passes and failures. Never say something looks right without a picture.

## Technology and known limits

- Vite, TypeScript and three.js r188, pinned to that exact version. Use `WebGPURenderer`, TSL node materials, compute shaders and `RenderPipeline`. Check names against the r188 source, because older tutorials use removed classes.
- The scene needs WebGPU. If it is missing, show one plain sentence instead of a broken scene.
- My PC has an RTX 4050 laptop GPU and also Intel graphics. Log which one the browser uses. If it is the Intel one, tell me before judging speed.
- Units are metres, seconds and kilograms. Use one clock and one weather state for everything. Physics runs at a fixed 120 steps a second, with rendering smoothed between steps. Use a fixed random seed so a storm can be replayed.
- Every value that affects the look, sound or physics lives in one settings file, with its name, unit, range and default. Nothing is buried in the code. The tuning panel is made from that file.
- Extra debug views can freeze time and show clay, normals, foam, hull forces and sound sources.

---

# Phase 1: Design review

Make one private web page called the design board. It has a section for each part below, and each option has a letter, a picture or clip, and a short note. Small throwaway tests are allowed here to make fair comparisons. None of that code goes into the final scene.

Do Phase 1 in five sittings, and stop for my choices after each:

1. Gap report, references, world map, storyboards and first technique list
2. Mood, light, realism, weather and loading screen
3. Models, materials and level-of-detail boards
4. Sound and birds
5. Rendering choices (HDR, ray tracing), performance view, tuning panel, risks and the design lock

## 1.1 Gap report

List everything the scene needs, in a table: item, what we already have, what is missing, options to get it, licence, cost, risk. Cover models, textures, skies, sounds, animation, tools, data, skills and hardware. Then list every question that would change the design. Start with these known gaps:

- Blender 5.3.1 is installed through Steam at `C:/Program Files (x86)/Steam/steamapps/common/Blender/blender.exe`. It answers from the command line. Check that it can render and export glTF.
- The graphics card has 6 GB of memory, and about 1 GB is already used by Windows and other programs.
- Is my monitor an HDR screen, and is HDR switched on in Windows? Check with me.
- Headphones or speakers? This changes the sound design.
- Does it need to run on other computers, or only mine? Will it be public or sold? This changes which licences are allowed.
- What happens if I hit the cliff, capsize or sail away? Offer options for each.
- How long should one visit be interesting for: 2 minutes or 20?
- No free storm-ready animated seabird with high detail has been found yet.
- No free recording of a real trawler in heavy sea has been found yet.

## 1.2 Reference board

Collect at least six real photos or video stills for each: storm waves at sea, moonlight on rough water, breaking crests, foam streaks, waves hitting a cliff, wet rock at night, storm clouds lit by the moon, a lighthouse beam in rain, a trawler in heavy seas, deck lights in spray, and seabirds in high wind. Mark on each what we should copy: shape, light, colour, movement or texture.

## 1.3 World map

Draw a top-down map to scale and a side view. Show the cliff line, bays, reefs, sea stacks, water depth, lighthouse, start point, wind, both wave directions, moon direction, current, and where each camera stands. Offer three layouts:

- **A. Open cliff:** long wall of rock with the lighthouse on a headland. Simplest and widest view.
- **B. Bay with sea stacks:** rocks to steer between, waves bouncing from two sides. Most dramatic.
- **C. Lone rock:** the lighthouse on its own rock with the main cliff behind. Beams visible from every side.

Starting sizes: cliff 70 m, lighthouse 25 m, boat 350 m offshore. Explain what is beyond the map, so I never see an edge.

## 1.4 Storyboards

Draw eight frames for each opening. For each frame give the camera, lens, light, weather, sound and seconds.

- **A. The reveal:** we start low behind the trawler in a deep trough. Black water fills the view. The boat climbs, and at the crest the lighthouse and cliff appear for the first time.
- **B. In the wheelhouse:** rain on the glass, wipers, dim instruments, muffled storm. A beam sweeps through the cabin, and the bow drops away.
- **C. From the sky:** we come down through moonlit cloud, past the lighthouse, and settle behind the boat.

Then storyboard the first five minutes of steering: a calm gap between sets of waves, a rogue wave, a bow slam, a close pass under the cliff, the moon going behind cloud, and the storm at its worst. Show how the world looks from north, south, east and west. Say how control passes to me without any text on screen.

## 1.5 Mood, light and realism

Use the same simple scene, camera and wave moment for every picture, so only the choice changes.

**Mood**

| Option | Feeling | Main light | Colour |
|---|---|---|---|
| A. Cold silver | Vast and lonely | Moon | Near-neutral greys |
| B. Black water | Fear, hidden waves | Lighthouse beams only | Almost black, warm flashes |
| C. Broken storm | Awe | Moon through moving cloud gaps | Silver patches on dark sea |
| D. Working boat | Human and small | Warm deck lamps | Amber against cold sea |

**Light:** show moon height at 10, 25 and 45 degrees; moon behind, beside and in front of us; three moon-to-lamp brightness ratios; and exposure at normal, one stop darker and one stop brighter.

**Realism**

| Option | Looks like | Camera |
|---|---|---|
| A. Documentary | Real footage from another boat | Handheld, noisy, limited range, drops on lens |
| B. Feature film | Shot by a film crew | Smooth, controlled light, faint grain |
| C. Natural eye | Being there | No lens effects, wide brightness range |

After I choose, show three complete combined looks for a final pick, each with a short colour script from the calm to the worst of the storm.

## 1.6 Weather, clouds and storm

This gets the deepest review. Everything reads one shared weather state: wind speed and direction, gusts, rain, cloud cover, cloud speed, mist, visibility and lightning.

**Storm type**

| Option | Behaviour | Moon |
|---|---|---|
| A. Winter gale with broken cloud | Long steady wind, fast ragged clouds, showers | Often visible |
| B. Passing squalls | Calm gaps, then walls of rain and violent gusts | Comes and goes |
| C. Deep storm front | Solid towering cloud, constant rain | Rare glimpses |

**Storm over time:** draw a 10-minute graph for wind, rain, cloud and moonlight. The large waves change slowly over that time; gusts, ripples and spray react at once.

**Clouds:** test each at the wide camera, then compare picture and GPU time.

- **A. Sky photo (HDRI) only:** cheapest and very real, but frozen.
- **B. Layered moving cloud sheets** with moonlight scattering: cheap, good at a distance.
- **C. Volumetric clouds** drawn by marching through 3D noise at quarter size and rebuilt over several frames: best depth and changing light, highest cost. Study Guerrilla's published Nubis talks, including the one on storms.
- **D. Mixed:** volumetric near the moon and horizon, sheets elsewhere.

Check existing work first: three.js r188 `SkyMesh`, AllWeatherJS (MIT licence), and takram three-clouds (WebGL only when last checked, so probably a reference rather than a part).

**Also design, with options for each:**

- **Moon in cloud:** halo, bright cloud edges, and moonlit patches sweeping over the sea. The same cloud must create the sky, the shadow and the reflection.
- **Rain:** drizzle, driving sheets or squall curtains seen from far off. Show it in the beam, under lamps, on deck, on water and on the lens.
- **Wind made visible:** gusts that cross the water as dark patches, tearing foam into streaks and spray off crests, then reaching the boat, rigging, birds and sound in that order.
- **Mist and visibility:** 500 m, 1.5 km or 5 km.
- **Lightning:** none, distant glow inside clouds, or rare strikes. Thunder follows by distance. Warn me if it weakens the lighthouse.

## 1.7 Models

**The trawler must not be built from code.** Use a ready-made model, or make it in Blender. Show me at least four options turning on the same stand, in the same light, next to a real photo.

| Route | Good | Bad |
|---|---|---|
| A. Ready-made, used as it is | Fast | May look generic; wrong size or texture detail |
| B. Ready-made, reworked in Blender | Best balance. Add wetness, rust, lamps, rigging and clean parts | Licence must allow changes |
| C. Made in Blender from real drawings and photos | Exactly what we want | Slowest; needs many review rounds |
| D. Scan of a real boat | Real wear and shape | Messy mesh, lighting baked in, no separate parts |

Score each out of 5 for shape, close-up detail, textures, separate parts, underwater hull, inside of wheelhouse, licence and work needed. The final model needs a full hull below the waterline, separate glass, propeller, rudder and lamps, and a simple closed hull for physics. Do the same board for the cliff, lighthouse, lens, sea stacks, deck gear and birds.

## 1.8 Material and texture board

Show every surface on a flat panel and a ball, dry and wet, under moonlight, lamp light and a passing beam. Give two or three options for each main surface.

| Map | What it does here | Rule |
|---|---|---|
| Base colour | Colour without any light in it | sRGB; no baked shadows |
| Normal | Fine bumps that catch light | OpenGL style, linear |
| Height | Grey map of high and low, used to make the next two | 16-bit; 8-bit causes steps |
| Displacement | Really moves the surface | Only where the edge is seen close up: cliff, ropes, deck damage |
| Roughness | Matt or shiny; most of the wet look | Linear |
| Metalness | Bare metal or not | Paint and rust are not metal |
| Ambient occlusion | Soft dark in gaps | Affects indirect light only |
| Masks | Where rust, salt, wear, wetness and seaweed go | Packed into one image |
| HDRI | Real sky light and reflections | Linear, 32-bit source |

For each surface list: option letter, source, licence, maps included, maps missing, real size in metres, pixels per metre, file size and memory use. Surfaces: hull paint, primer, bare steel, rust, deck, rope, net, rubber, glass, brass, painted masonry, lens glass, dry rock, wet rock, seaweed, grass, wood, plastic floats, bird feathers. Water, foam and spray get their own boards, with three looks each.

**Sky photos** are for comparing light and filling reflections. A sky photo cannot move, so do not use it as the final storm sky unless I choose cloud option A. Remove the moon from it if our own moon is also lit, so the light is not counted twice.

## 1.9 Level-of-detail board

Show each version side by side, as a wireframe and as a finished picture, at the distance where it changes. I should not see the change.

| Object | Closest | Middle | Far | Furthest |
|---|---|---|---|---|
| Trawler | 300,000 triangles, 4K maps | 100,000 | 30,000 | Not needed |
| Cliff section | 250,000 with real displacement | 60,000 | 15,000 | Simple shape with baked normals |
| Lighthouse | 80,000 | 25,000 | 6,000 | Flat picture |
| Sea stack or boulder | 60,000 | 15,000 | 3,000 | Flat picture |
| Bird | 8,000 with moving bones | 1,500 | 300, simple flap | Two triangles |
| Ocean | 10 cm grid | 50 cm | 3 m | Movement in the normals only |

These are starting budgets, so correct them with tests. Keep textures under 2 GB of graphics memory in total. Prepare all versions now; tune the change distances in the final phase.

## 1.10 Sound

Sound is half of the realism, so give it a full review. For each sound below, play me three options in the same 20-second test: **A. one good recording**, **B. several recordings layered and driven by the physics**, **C. sound made live from filtered noise**. Expect B to win for impacts and C to help with wind. Say what each costs.

| Group | Sounds to design | What drives it |
|---|---|---|
| Open sea | Deep rumble, passing swell, hiss of foam, far roar | Wave height and foam near the listener |
| Waves breaking on water | Crest tearing, heavy collapse, fizz afterwards | Actual breaking crests, placed where they happen |
| Waves on the boat | Bow slam, side slap, water sheeting over deck, draining, drips | Slamming force, contact point, water on deck |
| Waves on the cliff | Deep thump, crack in a cave, spray falling, water pouring back | Real impact, size and place |
| Wind | Low roar, gusts, whistle in rigging, flutter, howl past the wheelhouse | Weather state, boat speed and heading |
| Rain | On sea, steel, glass and coat; heavier in squalls | Rain rate and surface |
| Boat | Engine under load, propeller racing in air, hull groan, chains, ropes, loose gear, wipers | Throttle, hull stress and tilt |
| Lighthouse | Machinery hum up close; optional foghorn | Distance and visibility |
| Birds | Colony at the cliff, single calls close by | Bird positions |
| Thunder | Crack or long roll | Lightning distance |

- **Placing:** offer (A) simple stereo, (B) 3D sound for headphones, and (C) a surrounding bed of sea and wind with 3D sounds on top. Sound takes time to travel: a crash 350 m away is heard about one second later.
- **Where I listen from:** design three versions of the mix: outside, on deck and in the wheelhouse with doors shut. Cliffs echo; wave walls block sound when we are in a trough.
- **Mood:** offer three mixes: true to life, filmic and close and frightening. Leave quiet gaps. Constant noise becomes flat and tiring.
- **Rules:** no obvious loops, no repeated impact within 30 seconds, no clipping, even loudness. No music unless I ask.
- **Browser limit:** sound cannot start until I press a key or click. Design the opening so that this feels natural without any on-screen message.

## 1.11 Birds

Be true to a storm at night: most birds are sheltering, so a few well-placed ones beat a flock.

- **A. Sheltering colony:** kittiwakes or gulls packed on cliff ledges, shifting and calling, lit briefly by the beam.
- **B. Night flyers:** a few storm petrels or shearwaters low over the troughs. Lighthouses are known to attract some seabirds at night.
- **C. Followers:** two or three gulls hanging in the wind behind the trawler's lamps.
- **D. Mix:** all three, at different times.

Show real species photos, wing shape and size, and video of flight in strong wind. Birds must react to gusts, glide more than they flap, and never circle in a perfect loop. Check with a source that the chosen species would really be on this coast at this time of year.

## 1.12 HDR and ray tracing

These words cover several different things. Show each as an on and off comparison, with GPU time, and let me choose.

**HDR**

| Part | Meaning | Plan |
|---|---|---|
| HDR light | Sky photos that store true brightness | Use |
| HDR rendering | Keeping very bright and dark values until the end | Always use |
| Tone mapping | Fitting that range onto a screen | Compare AgX, ACES and Neutral on the same frame |
| HDR screen output | Really brighter moon and lamps on an HDR monitor | Optional. Only if my screen supports it. three.js support was limited when last checked, so test it, and keep the normal version correct |

**Ray tracing:** normal browsers cannot use the RTX ray tracing hardware yet. Check whether that has changed. The real options are:

- **A. Screen-space reflections and shadow maps:** fast; cannot show things outside the picture.
- **B. Software ray tracing in compute shaders** (three-mesh-bvh) for a few things, such as the boat and cliff reflected in water: more correct, much slower.
- **C. Path-traced still pictures** of our own scene, from Blender Cycles or three-gpu-pathtracer: too slow to play, but perfect as the target to match.
- **D. Light baked in advance** for the lighthouse and wheelhouse: cheap and good for things that do not move.

Recommended start: A and D in the scene, C as the target, and one small test of B.

List what each choice still needs: true lamp brightness, moon-to-sky ratio, water's optical values, mist density, camera exposure, motion vectors, a clean pre-pass, noise removal and graphics memory. Give a source for each number, or mark it as a guess to tune.

## 1.13 Loading screen

There is a lot to load, so design this properly. Show me three finished designs, each as a still and a short moving test:

- **A. Lighthouse:** black screen. A beam sweeps past and lights a little more of the scene as loading goes on.
- **B. Sea chart:** a night chart of our coast. The boat's track draws itself towards the start point.
- **C. Out of the dark:** only sound and faint rain, then the real first frame slowly appears.

Rules for all three:

- Show real progress: bytes downloaded, then textures prepared, then shaders built. Never use a fake bar. Say in plain words what is happening now.
- Load in order: what the opening shot needs first, then nearby things, then the rest quietly after we start.
- The loading screen itself appears in under one second and stays smooth while loading.
- When ready, ask me to press any key. That press also lets the browser start the sound. Then fade straight into the opening shot, with no jump.
- If a file fails, say which one, offer a retry, and carry on without it if we can. Keep files stored so the second visit is much faster.
- Report the time and total size for a first visit and a second visit.

## 1.14 Performance view and tuning panel

Both are on when the localhost version starts. Both can be hidden, and stay hidden or shown as I left them. Neither is in the finished version.

**Performance view, top left.** `P` or its small button hides it. Show:

- Frames per second, frame time, the slowest 1% of frames and a small moving graph
- CPU time, and GPU time for each part: ocean, clouds, beams, particles, shadows and final effects
- Page memory, graphics memory for textures and buffers (say if it is an estimate), draw calls, triangles and particles
- Drawing size, graphics card in use, physics time and sounds playing
- Green, amber or red against our agreed limits

Check the three.js r188 Inspector first, because it may already do part of this. The view must cost under 0.3 ms a frame.

**Tuning panel, right side.** `T` or its small button hides it. I want to be able to change every single value in the game.

- Drop-down groups: Sea, Foam and spray, Storm and wind, Clouds, Moon and sky, Rain and mist, Lighthouse, Boat physics, Boat look, Cliff, Birds, Sound, Camera, Final image, Quality.
- Each value has a slider, a box to type in, its unit, a one-line plain explanation and a reset button. Use drop-down lists for choices, switches for on and off, and colour pickers for colours.
- A search box, undo and redo, and a list of everything I have changed.
- Save my own named versions, compare two with one key, and copy the settings to a file. My saved version can become the new default.
- Changes show at once. If one needs a rebuild, mark it and do it smoothly.
- Mark values that break realism outside a safe range, but still let me use them. Physics must never crash because of a slider.
- Keys used by the panels must not also steer the boat, and typing in a box must not move it.

Show me a clickable mock-up of both, with every planned value listed, before the design lock.

## 1.15 Technique list

List every technique we plan to use, grouped by water, foam, sky, light, materials, models, particles, physics, sound, camera, final image and speed. Start from our own guide, [3D web field guide](https://claude.ai/artifact/BR7ELCCceVZHbWHUp3macf). Its list is saved in `starting-material/techniques.md`. For each one give:

| Field | Meaning |
|---|---|
| Technique | Name, and one plain sentence on how it works |
| What you will see | What changes in our picture, sound or movement |
| Without it | What would look or feel wrong |
| Options | Cheaper and better versions |
| Cost | GPU time guess first, then the measured time |
| Needs | What must exist first, and anything it clashes with |
| Decision | Use, test, or leave out, and why |

Rank them by how much they change the look for their cost. Also list good techniques from the guide that we are leaving out, with the reason. Show an on and off picture for every important one as soon as we can make it. Start this in sitting 1 and complete it before the design lock.

## 1.16 Risk tests

Before the design lock, build four tiny separate tests: the ocean alone, the chosen cloud method alone, one beam through mist, and 20,000 spray particles. Measure GPU time for each on the RTX 4050. Add them up against 16.6 ms, and tell me honestly what will not fit and what we should give up first.

## 1.17 Design lock

Write `design-lock.md` with every choice, its picture or clip, source, licence, budget and the reason. Add the asset list with exact files, the credits page, the final technique list, the settings list, the loading order, the frame-time budget, open questions and things we agreed to leave out. Read it back to me in plain language. **Do not start Phase 2 until I say the design is locked.** Later changes go into this file first.

---

# Building phases

Use the choices in `design-lock.md`. Where a number below differs from the design lock, the design lock wins.

## Phase 2: Grey layout

- Build the chosen world map with simple shapes at true size, and the chosen opening as a rough moving sequence with temporary sound.
- Check it against each storyboard frame. Agree the five cameras with me before adding detail.
- Set up the shared weather state now, even if only the wind uses it.
- Build the performance view, the settings file and the tuning panel first. Every later phase adds its values to the panel as it is built.
- Build the chosen loading screen with real progress, and keep it working as files are added.

## Phase 3: Water shape and movement

This matters most. Judge it in plain grey before adding colour.

- **Waves:** an FFT ocean, not a few sine waves and not scrolling textures. Use a directional JONSWAP spectrum with significant height 12 m, peak period 13 s, peak factor about 4 and wind 30 m/s. Add a second, weaker swell from about 50 degrees away so crests cross and peak unevenly. The largest waves should reach roughly 20 m from trough to crest.
- **Scales:** four 256 x 256 wave layers covering patches of roughly 1000, 230, 53 and 11 m. Give each layer its own band of wavelengths so no wave is counted twice. Patch sizes must not divide evenly, or repeats will show.
- **Speed:** each wavelength moves at its real speed (deep water: frequency squared = 9.81 x wave number). Storm waves this large look slow and heavy. If they look quick, they look small.
- **Shape:** horizontal displacement for sharp crests and flat troughs, with no surface folding through itself. Take normals from exact wave slopes, not from neighbouring vertices.
- **Mesh:** dense near the camera and coarse at the horizon, moving in whole grid steps so the surface never swims. Fade out waves too small for the mesh and move them into the normals, then into roughness.
- **Tests:** measured wave height within 10% of 12 m, no visible repeat from 200 m up, no shimmer at the horizon, no cracks.

## Phase 4: Water surface

- **Reflection:** true Fresnel with a base value of 0.02. Reflect the sky and moon, plus screen-space reflections for the cliff, boat and lamps, falling back to the sky where the screen has no data.
- **Moon path:** a broken, glittering strip that comes from the wave slopes. Never paint it on. Slopes too small to see must widen the highlight, not vanish.
- **Body colour:** near-black blue-green. Absorb red first, then green, with depth. Thin crests glow slightly green when the moon or lighthouse beam is behind them. Keep this subtle.
- **Foam:** starts where crests fold (the wave Jacobian). Store it in a world-space map so it lasts, spreads, fades over 5 to 20 seconds and stretches into long streaks along the wind. Thick foam is rough, bright and bubbly; old foam is thin lace. It must move with the water, not slide over it.
- **Fine detail:** wind ripples and rain rings close to the camera only.

## Phase 5: Trawler

- Use the chosen ready-made or Blender model. Do not make boat shapes from code.
- **In Blender:** set true scale and origin, repair the mesh, split moving parts, glass and lamps, add missing gear, bake normals and masks from the detailed version, make the detail levels, and make a closed simple hull for physics.
- **Check the shape:** match the camera of each reference photo, draw the model's outline over it, list errors in centimetres and fix the largest first. If two rounds do not fix it, show me the next option from the board.
- **Export:** glTF with KTX2 textures and compressed meshes. Keep the uncompressed Blender file, because compressed files may not open again. Check the export looks the same as Blender.
- **Materials:** each part has its own. Use chipped paint over primer over steel, rust running down from fixings, salt marks, worn deck, rubber and wet rope. Everything is wet, but unevenly: water beads, runs and pools.
- **Lamps:** warm deck floodlights, a dim wheelhouse glow, red port light, green starboard light and white masthead light. Each must light nearby spray and water.

## Phase 6: Boat physics and control

- Rigid body of about 220 tonnes with a low centre of mass and realistic inertia. Gravity, buoyancy, water and wind are the only outside forces, apart from propeller and rudder. Never glue the boat to the wave height or play a rocking animation.
- **Buoyancy:** use a closed, simplified hull of 200 to 400 triangles. Cut it against the water surface, and add water pressure on each submerged triangle at its own depth.
- **Water forces per triangle:** skin friction (ITTC 1957 line), pressure drag, and a slamming force when the hull hits the water quickly. Add damping scaled by how much of the hull is under water. Use the speed of the moving water, not still water.
- **Same water as the picture:** physics must read the waves I see, including their sideways movement. Leave out waves shorter than about 3 m, which are too small to move the hull. Avoid delayed GPU read-back; calculate the long waves on the CPU from the same seed, or run the hull forces on the GPU. Test: physics and drawn heights agree within 10 cm at 100 random points, with the same short waves left out of both.
- **Engine and steering:** propeller thrust and rudder force act at their real positions. Both fade when the stern lifts out of the water. Rudder force depends on water flow past it. Top speed is about 10 knots in calm water.
- **Tests before the storm:** in calm water it floats level at its waterline and stops bobbing. Pushed to 20 degrees, it rolls back with a period of 6 to 7 seconds. At full storm for 10 minutes there are no jumps, spins or invalid numbers.
- **Controls:** W and S for throttle, A and D for rudder, mouse to look, wheel to zoom, C to change between chase, deck and wheelhouse cameras. Tell me these in chat, not on screen. Throttle and rudder move gradually.
- **Chase camera:** heavy and slightly late, keeps the horizon mostly level, never goes under water, and gets drops on the lens only when spray reaches it.

## Phase 7: Water against the boat

- Bow wave, wake and propeller wash as extra height and foam added to the ocean, driven by the hull's real movement.
- Keep the sea out of the inside of the hull. Let real waves come over the bow, run across the deck and drain through the scuppers.
- When the bow slams, throw spray from the exact contact line. Its amount and speed come from the slamming force.

## Phase 8: Cliff and lighthouse

- **Cliff:** use the chosen scans or Blender model, with real rock layers, cracks, ledges, overhangs, fallen boulders and sea stacks. Shape the large forms first. If scans are joined or stacked to reach full height, hide the joins and repeats with rotation, boulders and a second rock texture projected from three directions. Add displacement up close, and grass only on the top.
- **Wetness:** dark, shiny rock up to the splash line, with seaweed below and pale dry rock above.
- **Waves at the cliff:** they slow, steepen and shorten in shallow water, then hit and partly reflect back out. Each impact sends a tall sheet of water up the face, timed by the actual crest arriving. Water then pours back down the ledges, with thick churning foam at the base.
- **Lighthouse:** worn painted masonry, gallery, railings, a lantern room with real glass and a visible Fresnel lens.
- **Beams:** four narrow beams, 90 degrees apart, one full turn every 20 seconds, so one passes every 5 seconds. They show only because rain, spray and mist scatter the light: brighter where the air is thicker and stronger when pointing nearly at the camera. The cliff, tower and boat block them. They must also light the waves, spray, rock and boat as they pass. Flat transparent cones are not acceptable.

## Phase 9: Storm, sky, air and birds

- **Moon:** a real full moon, half a degree wide, using NASA's Moon map, with a halo in thin cloud. Do not enlarge it.
- **Clouds:** build the chosen method. One cloud field creates the sky, the moving moonlight on the sea and the reflection. Test: freeze time and check all three agree.
- **Storm over time:** follow the agreed 10-minute graph. Gusts cross the water, then reach the boat, spray, rain, birds and sound at the right moment.
- **Air:** sea mist, thicker near the water and cliff, driven by the wind. Distant waves fade into it at the agreed visibility.
- **Rain:** wind-blown sheets, brightest inside the beams and lamps, stopped by the boat's roof.
- **Lightning:** only if chosen. It lights the clouds from inside, and thunder follows by distance.
- **Birds:** the chosen species and behaviour, steered by the wind, with no visible loops.
- **Spray:** GPU particles in three kinds: heavy drops that fall, torn sheets and strands, and fine mist that hangs in the wind. They start from breaking crests, the bow and cliff impacts, and nowhere else. They take the colour of the light around them and fade softly where they meet surfaces.

## Phase 10: Sound

- Build the chosen version of every sound in the sound table with Web Audio. Run live-made sound in an AudioWorklet so it cannot slow the picture.
- Trigger impacts from physics events, with place, size and delay. Mix several recordings and vary pitch and length, so no hit repeats.
- Three listening places: outside, deck and closed wheelhouse, with smooth changes between them.
- Limit how many sounds play at once, and drop the quietest first.
- Test: record two minutes with the picture hidden. I should be able to tell where the cliff is, when the bow slams and when a gust arrives.

## Phase 11: Light and final image

- Only real lights: moon, sky, lighthouse, boat lamps and lightning if chosen. No hidden fill lights. Follow the chosen mood and colour script, with no strong blue tint.
- Work in high dynamic range with believable brightness ratios. Set exposure like a night film camera: shadows are deep, but wave shapes can still be read. Use the chosen tone mapping, with slow exposure changes so the beam does not make the screen pulse.
- Match the path-traced target pictures from the design review. List what still differs.
- Moon shadows near the boat and on the cliff, contact shadows on deck, and gentle ambient occlusion.
- Post effects in this order: temporal anti-aliasing, slight motion blur, small bloom on lamps and moon only, tone mapping, faint film grain. Water and particles need correct motion vectors, or they will smear.
- Test: with post effects off, the image must already look real.
- Sit with me while I use the tuning panel, then save my version as the default.

## Phase 12: Optimise last

Until now, only write clean code: no new objects created inside the frame loop, shared materials and buffers, instancing for repeats, wave and particle simulation on the GPU, and each wave layer calculated once a frame. Do not lower quality early to gain speed.

Then:

1. Measure GPU time for each pass at all five cameras and show me the table.
2. Fix the slowest pass first and measure again after each change.
3. Try these in order: run mist, beams and clouds at half or quarter size with a depth-aware upscale; update distant or slow parts less often; reduce hidden particles and overdraw; tune where the prepared detail levels change; then render at a lower resolution with temporal upscaling.
4. Target 60 frames a second at 1920 x 1080 on the RTX 4050, and never below 45.
5. Finish the loading order and file sizes. Then make the finished version, with both panels removed. Take the five pictures and a two-minute sound recording before and after. If I can see a difference, undo that change or ask me.

## Must not happen

- Water that looks like plastic, jelly, oil or blue paint.
- Waves that look fast, evenly spaced or the same size.
- Plain random noise used as foam, or round white dots used as spray.
- A boat that floats above the water, slides sideways like ice or tips without weight.
- A blue-tinted daytime scene pretending to be night.
- A sky that does not match the light and reflections on the sea.
- One looping wave recording, or impacts heard at a different time from when they should be.
- Cheerful daytime seagulls circling in a storm.
- A trawler made from code shapes.

---

# Starting shortlist

These were found on 29 December 2026. They are starting points, not decisions. Open each page again, and add better ones. "CC BY" means credit is required. "CC0" means free for any use with no credit needed.

## Trawlers

| Option | Model | Licence | Notes |
|---|---|---|---|
| A | [Trawler, IrisProcess](https://sketchfab.com/3d-models/trawler-4d8ea74825e9465dab5e182cb9f625e9) | Sketchfab Free Standard: read the terms for web use | Aged red and white steel boat. 47 textures, with 4K and 8K available. 1.35 million triangles, so it must be reduced. No nets |
| B | [Smal Fishing Trawler II, gogiart](https://sketchfab.com/3d-models/smal-fishing-trawler-ii-8b2961255d51493eb8cd73f344f2f807) | CC BY | Modern working boat with full deck gear. 154,000 triangles. Looks clean, so it needs new materials |
| C | [Smal Fishing Trawler, gogiart](https://sketchfab.com/3d-models/smal-fishing-trawler-e3175ce6f47d47f6ac3dfd7fc5122789) | CC BY | Older style with cranes. 266,000 triangles. Needs new materials |
| D | [Malpas Trawler, 7reasons](https://sketchfab.com/3d-models/malpas-trawler-e9030a6faac6429e8488c49037ad608b) | CC BY | Wooden boat rebuilt from the scan of a real Cornish wreck. 206,000 triangles |
| E | [Agios Spyridon, 7reasons](https://sketchfab.com/3d-models/agios-spyridon-trawler-1fd6cbf0ddfa4c0dba6077476aaa7ed6) | CC BY | A real wooden trawler, exactly 24 m, rebuilt from its drawings. 294,000 triangles |
| F | Our own, made in Blender | Ours | Base it on one real 24 m steel trawler with drawings and photos |

## Cliffs and lighthouses

| Option | Asset | Licence | Notes |
|---|---|---|---|
| Cliff A | [coastal_cliff_04](https://polyhaven.com/a/coastal_cliff_04) | CC0 | Real scan, 87 m long but only 11 m high. Must be stacked or used at the base |
| Cliff B | [coastal_cliff_02](https://polyhaven.com/a/coastal_cliff_02) | CC0 | Real scan, 41 m long, 10 m high, strong cracks |
| Cliff C | [namaqualand_cliff_02](https://polyhaven.com/a/namaqualand_cliff_02) | CC0 | Real scan, 20 m long, blocky rock |
| Cliff D | [Cliffs of Moher, PGSimulation](https://sketchfab.com/3d-models/cliffs-of-moher-01b5531d899e4a0fb01d96c21292e1c1) | CC BY | Drone scan of very tall cliffs. Good for overall shape; likely soft up close |
| Cliff E | [Tillamook Rock Lighthouse, PGSimulation](https://sketchfab.com/3d-models/tillamook-rock-lighthouse-b28848015b134700ac9cfb8b94ee962f) | CC BY | Real lighthouse on a lone storm-beaten rock. Fits world map C |
| Lighthouse A | Our own, made in Blender | Ours | Regular shape, so it suits Blender well. Name a real tower first |
| Lighthouse B | [Lighthouse, Troublesome.](https://sketchfab.com/3d-models/lighthouse-3a479e4262384bbb95ff4058565fa6ea) | CC BY | 252,000 triangles with full material maps. Slightly storybook in style |
| Lens | [Light House Lamp, fuglee](https://sketchfab.com/3d-models/light-house-lamp-4a02a7afd1544057a3c424044dd6cdab) | CC BY | Round glass lens. No textures |

Poly Haven also has free CC0 buoys, life rings, life jackets, crates, lamps and coastal boulders for dressing the scene.

## Textures and skies

All Poly Haven, CC0. The three rock textures checked (dark_rock, seaside_rock and low_tide_rocks) include displacement, normal, roughness and ambient occlusion maps; check the rest.

- **Rock:** [dark_rock](https://polyhaven.com/a/dark_rock), [marble_cliff_05](https://polyhaven.com/a/marble_cliff_05), [rock_face_04](https://polyhaven.com/a/rock_face_04), [seaside_rock](https://polyhaven.com/a/seaside_rock), [low_tide_rocks](https://polyhaven.com/a/low_tide_rocks)
- **Boat and tower:** [metal_plate](https://polyhaven.com/a/metal_plate), [green_metal_rust](https://polyhaven.com/a/green_metal_rust), [rusty_metal_04](https://polyhaven.com/a/rusty_metal_04), [worn_plaster_wall](https://polyhaven.com/a/worn_plaster_wall). Also compare the Rust and PaintedMetal sets on [ambientCG](https://ambientcg.com).
- **Night skies:** [kloppenheim_07_puresky](https://polyhaven.com/a/kloppenheim_07_puresky) (cloudy, closest to our storm), [kloppenheim_02_puresky](https://polyhaven.com/a/kloppenheim_02_puresky) (strong moon), [qwantani_moonrise_puresky](https://polyhaven.com/a/qwantani_moonrise_puresky) (low moon), [satara_night_no_lamps](https://polyhaven.com/a/satara_night_no_lamps) (almost no light)
- **Moon:** [NASA CGI Moon Kit](https://science.nasa.gov/svs/cgi-moon-kit/), with colour and height maps. Check NASA's credit rules.

## Sounds

Freesound results filtered to CC0. Chosen by title only and not yet listened to, so check quality and licence.

- **Storm sea:** [Powerful storm waves](https://freesound.org/people/bassimat/sounds/867645/), [Storm waves, Bournemouth](https://freesound.org/people/chris_dagorne/sounds/426076/)
- **Cliff:** [Waves on rocks and cliffs, Portugal](https://freesound.org/people/khenshom/sounds/768359/), [Cliffside ocean waves](https://freesound.org/people/black_trillium/sounds/711903/)
- **Impacts:** [Waves against a breakwater](https://freesound.org/people/Ali_6868/sounds/384359/)
- **Wind:** [Heavy storm gusts](https://freesound.org/people/SignatureSoundsOrg/sounds/876000/), [Storm wind through boat masts](https://freesound.org/people/dangale/sounds/463373/), [Rattling masts and rigging](https://freesound.org/people/Pfannkuchn/sounds/360633/)
- **Boat:** [Ferry engine room](https://freesound.org/people/mrmayo/sounds/74914/), [Ship creak](https://freesound.org/people/Walter_Odington/sounds/31574/)
- **Rain:** [Big rain on a metal roof](https://freesound.org/people/musmaster/sounds/693095/)
- **Foghorn:** [Multiple foghorns](https://freesound.org/people/richwise/sounds/806022/)
- **Larger sets:** the yearly free [Sonniss game audio bundles](https://sonniss.com/gdc-bundle-license). Read the licence for the exact year.
- **Still to find:** seabird colony at night, storm petrel calls, wave slamming a steel hull, water running off a deck.

## Birds

| Option | Model | Licence | Notes |
|---|---|---|---|
| A | [Seagull, Dayvable](https://sketchfab.com/3d-models/seagull-dc42ffc81c86480e9e7f7752fa134174) | CC BY | 4,400 triangles, one animation. Middle distance at best |
| B | [Low-poly seagull, Jamie McFarlane](https://sketchfab.com/3d-models/low-poly-seagull-animated-bff3cd3d48e249e8b5afa7416c6c39f8) | CC BY | 1,100 triangles, one animation. Far birds only |
| C | [Storm petrel, Virtual Museums of Malopolska](https://sketchfab.com/3d-models/storm-petrel-8bb167b9a8144b97a011f50aabcdc270) | CC0 | Museum scan, 194,000 triangles, no movement. Good shape reference |
| D | Our own, made and rigged in Blender from photos and option C | Ours | Likely needed for any close bird |

---

Start with Phase 1, sitting 1 only: the gap report, reference board, world maps, storyboards and first technique list. Ask me your questions, show me the options, then wait.
