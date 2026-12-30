# Design lock

**Locked by Michael on 30 December 2026.** Michael's words: "Locked, start building".

Made by `design/make_lock.py`. After approval, every change goes in here first.

## What we are making

A night storm in the North Atlantic off West Cork, in a browser. It is late December, 6 am. You start behind a 24 m trawler, a wave lifts the boat, and you see the lighthouse. Then you steer. The storm lasts 10 minutes, and after that you can stay. It must look and sound real, with no effects that a human eye would not see.

## Choices

| What | Chosen | Picture or file | Why, or source |
|---|---|---|---|
| Map | A, open cliff. Lamp 48 m up, 427 m from the start | `design/layouts.json` | Clear sea to steer in, and the light is always easy to find |
| Opening | A, the reveal | `design/boards/a1.jpg to a8.jpg` | The lighthouse appears as the wave lifts you |
| Mood | Working boat: small, warm and human in a cold sea | `design/looks/final/look1-1.jpg` | Michael's choice |
| Complete look | A, amber deck. Lamps about 2700 K, neutral black sea | `design/looks/final/look1-1.jpg` | The warm boat stands out in the dark |
| Realism | Natural eye, no lens effects |  | Michael's choice |
| Moon | Full, 20 degrees high, bearing 280 | `research/facts-light.json` | The true December moon |
| Brightness | Normal. Lamps strong, moon weak (about 1 to 0.15) | `design/looks/final/final.json` | Dark, but wave shapes stay readable |
| Storm | Passing squalls, 10 minutes | `design/storm/storm.json` | Changes often and still builds up |
| Clouds | Volumetric | `design/tests/risk/clouds-settled.jpg` | The moon really shines through them |
| Rain and mist | A far squall curtain that becomes driving rain. Mist 1.5 km |  | You see weather coming |
| Lightning | One rare strike, far away |  | A single far strike is more real than many |
| Lighthouse beam | Tall and thin, sweeping sea and deck. Five beams in one group, one turn in 20 seconds | `src/scene/tower.ts` | The real Galley Head gives five flashes, then dark, every 20 seconds. The 2.5 seconds between flashes is our guess: no source gives it |
| Opening wave | A, true waves, one every 10 to 13 seconds. The biggest one lifts the boat as the lighthouse appears | `src/ocean/waves.ts` | Real sea timing, not one slow climb |
| Loading screen | C, out of the dark | `design/loading/` | Goes into the opening with no jump |
| Hitting things | Small hits hurt. A hard hit or capsize ends it, then the opening starts again |  | Danger without a game screen |
| Trawler | G, our own 24 m steel boat | `design/boats/G-side.jpg` | Made by us in Blender, so no licence limits |
| Cliff | B, our own West Cork cliff, 70 m | `design/land/cliff-B.jpg` | Made by us to fit the real coast |
| Lighthouse | A, Galley Head | `design/land/lighthouse-A.jpg` | A real tower on this coast |
| Winch | B, our own trawl winch | `design/gear/` | Fits our own boat |
| Hull paint | C, Blue painted steel plates | `design/materials/hull-paint-C.jpg` | Source: Poly Haven, CC0 |
| Rust | A, Rust with old pale paint left on it | `design/materials/rust-A.jpg` | Source: Poly Haven, CC0 |
| Deck | A, Large pattern steel tread plate | `design/materials/deck-A.jpg` | Source: ambientCG, CC0 |
| Tower wall | C, Smooth painted plaster | `design/materials/tower-wall-C.jpg` | Source: Poly Haven, CC0 |
| Rock | A, Dark cracked rock in beds | `design/materials/rock-A.jpg` | Source: Poly Haven, CC0 |
| Cliff top | A, Grass, moss and stones from above | `design/materials/cliff-top-A.jpg` | Source: Poly Haven, CC0 |
| Rope | A, Tan natural rope | `design/materials/rope-A.jpg` | Source: ambientCG, CC0 |
| Net | A, Thin green twine net | `design/materials/net-A.jpg` | Source: ambientCG, CC0 |
| Water | B, Deep black-green | `design/materials/water-B.jpg` | Source: Made by us in Blender and numpy, Ours |
| Foam | C, Thick fresh foam | `design/materials/foam-C.jpg` | Source: Made by us in Blender and numpy, Ours |
| Spray | B, Flying drops and short streaks | `design/materials/spray-B.jpg` | Source: Made by us in Blender and numpy, Ours |

### Sound

| What | Chosen | Clip | What you hear |
|---|---|---|---|
| Open sea | B, Five recordings together | `design/sound/clips/sea-b.mp3` | Real storm sea all round, a far roar, deep rumble, passing foam and slop along the boat. |
| Breaking waves | B, Real waves in layers | `design/sound/clips/break-b.mp3` | The top tears, the wave falls at 3.98 s, then fizz, then far waves. |
| Waves on the boat | B, Real water, part live steel | `design/sound/clips/hull-b.mp3` | A deep blow at the bow, water over the deck, drains, then a slap on the side at 17 s. |
| Waves on the cliff | B, Real waves and a tunnel boom | `design/sound/clips/cliff-b.mp3` | A crack and deep boom, spray falling, then water pouring back. |
| Wind | B, Five winds in layers | `design/sound/clips/wind-b.mp3` | Gusts, whistling masts, rattling wires, a howl and flapping cloth. |
| Rain | B, Three rains in layers | `design/sound/clips/rain-b.mp3` | Rain comes over the sea, then first drops, then heavy rain on steel and glass. |
| Engine and boat sound | B, Real engine and gear, live propeller | `design/sound/clips/boat-b.mp3` | Engine, groans, chain, rope, loose gear and wipers. The propeller lifts out at 14.2 s. |
| Lighthouse sound | B, Real wind and rain, live hum | `design/sound/clips/light-b.mp3` | Howling wind, rain on the lantern glass and a quiet motor hum. |
| Bird calls | A, One herring gull | `design/sound/clips/birds-a.mp3` | A real gull calls twice, over a quiet real sea. |
| Thunder sound | B, Far thunder, softened | `design/sound/clips/thunder-b.mp3` | The same real thunder, dulled by distance and spread wide, with a low live roll under it. |
| How the sound is placed | B, 3D for headphones | `design/sound/clips/mix-placing-3d.mp3` | Almost every sound has its own direction around your head. Deep sounds in the steel stay in the middle. |
| Where you listen from | A, Outside, 24 m behind the boat | `design/sound/clips/mix-listen-outside.mp3` | More sea, less engine. You look at the boat. |
| Mood of the mix | B, Filmic | `design/sound/clips/mix-mood-filmic.mp3` | More deep sound, bigger cliff, longer echo, and a short dip just before the big hits. |

The whole chosen mix together (3D, outside, filmic): `design/sound/clips/mix-final-chosen.mp3`. The place you listen from follows the camera. Outside is the main one.

### Birds and final picture

| What | Chosen | Picture | What you see |
|---|---|---|---|
| Which birds you see | C, Both, at different times | `design/birds/when-C-both.jpg` | Left: a few fulmars on the cliff when the beam passes. Right: up to four gulls near the lamps. They come and go and are often not there at all. |
| How bright light fits on the screen | A, AgX | `design/rendering/tone-agx-look1-1.jpg` | The softest picture. Shadows stay open and lamps fade gently to pale. |
| HDR screen | A, Normal picture only | `design/rendering/tone-agx-look1-1.jpg` | The same picture on every screen. Lamps stop at the white of the page. |
| Reflections in the water | C, Software ray tracing | `design/rendering/reflect-traced.jpg` | Each piece of water looks for the real boat and cliff, even outside the picture. The dark cliff stays in the water when you look down. |
| Lamp light inside the wheelhouse | B, One even fill light | `design/rendering/baked-wheelhouse-fill.jpg` | The same, plus a little warm light everywhere. Nearly the same as C. |


## Models and files in the scene

| Model | Files (grey version) | Triangles: near / middle / far | Size |
|---|---|---|---|
| Boat G, ours | `public/models/boat0.glb` to `boat2.glb` | 227,599 / 98,826 / 29,407 | 8.8 MB / 3.8 MB / 1.2 MB |
| Cliff B, ours | `public/models/cliff0.glb` to `cliff2.glb` | 246,250 / 59,099 / 14,774 | 4.9 MB / 0.8 MB / 0.2 MB |
| Lighthouse A, ours, from photos of Galley Head | `public/models/tower0.glb` to `tower2.glb` | 78,058 / 24,184 / 2,881 | 2.1 MB / 0.7 MB / 0.1 MB |
| Sea rock, see credits.md | `public/models/rock0.glb` to `rock2.glb` | 59,086 / 14,756 / 2,935 | 0.8 MB / 0.2 MB / 0.0 MB |
| Herring gull, ours | `public/models/gull0.glb` to `gull2.glb` | 12,872 / 1,972 / 252 | 0.3 MB / 0.1 MB / 0.0 MB |
| Fulmar, ours | `public/models/fulmar0.glb` to `fulmar2.glb` | 13,104 / 2,016 / 252 | 0.3 MB / 0.1 MB / 0.0 MB |

Every photo, texture, model, sound and program with its author and licence is in `credits.md`. Only CC0 and CC BY, or our own work, goes into the scene.

## Detail levels

| Thing | Changes at |
|---|---|
| Boat | 40 m and 120 m |
| Cliff | 250 m and 600 m |
| Lighthouse | 130 m and 420 m |
| Sea rock | 70 m and 200 m |
| Sea | Pieces get larger with distance and blend into each other |

A change fades over half a second, and at once on a camera cut. Spray, birds, sea pieces, splashes and sound players come from fixed pools and are used again, so nothing new is made while the storm runs.

## Frame time budget

Target: 60 pictures a second at about 1920 x 1080 drawn dots, so 16.6 ms on the RTX 4050. Measured parts: 5.39 ms. Guessed parts: 8.65 ms. Together: 14.04 ms. A careful total with extra room is 19.71 ms, which does not fit, so we measure each part as it is built and give things up in the order below.

| Part | ms | Measured? |
|---|---|---|
| Ocean: waves, foam memory, mesh and water colour | 1.72 | yes |
| Volumetric clouds, moon halo and cloud shadow | 0.95 | yes |
| Lighthouse beams in mist | 0.46 | yes |
| 20,000 spray drops | 0.67 | yes |
| Tone mapping | 0.04 | yes |
| Reflections in the water, by half size ray tracing | 1.55 | yes |
| Real surface materials | 0.9 | guess |
| Moon shadows in steps | 0.8 | guess |
| Beams that light and are blocked | 0.6 | guess |
| Smooth edges from past frames | 0.6 | guess |
| Soft dark in corners | 0.6 | guess |
| Tall splash on the cliff | 0.5 | guess |
| Driving rain | 0.4 | guess |
| Close-up cliff rock | 0.4 | guess |
| Small glow on lamps and moon | 0.4 | guess |
| Waves change near the cliff | 0.35 | guess |
| Warm deck lamps | 0.35 | guess |
| Bow wave, wake and propeller wash | 0.3 | guess |
| Movement data for waves and spray | 0.2 | guess |
| Wet glass | 0.2 | guess |
| Wet surfaces that change | 0.15 | guess |
| Gusts and rain rings on the water | 0.15 | guess |
| Bright light kept until the end | 0.1 | guess |
| Sea mist and distance fade | 0.1 | guess |
| Spray only from real contact | 0.1 | guess |
| Keep the sea out of the hull | 0.1 | guess |
| Churning foam at rocks and hull | 0.1 | guess |
| Film grain and colour grade | 0.1 | guess |
| Many copies in one go | 0.1 | guess |
| Birds that glide and flap | 0.1 | guess |
| Slow exposure control | 0.05 | guess |
| Baked light in tower and wheelhouse | 0.05 | guess |
| Sky photo for fill light | 0.05 | guess |
| Drawing the boat, cliff, tower and rocks themselves | 0.8 | guess |

**Give up first, in this order:**

1. Ray traced reflections, use screen-space instead: saves about 1.07 ms. Measured. The water then turns grey when the cliff leaves the picture. See the reflection comparison.
2. Soft dark in corners, at half size or only near the boat: saves about 0.4 ms. At night most corners are already dark.
3. Moon shadows in two steps instead of three: saves about 0.3 ms. The moon is weak in the chosen look.
4. Fewer soft spray puffs close to the camera: saves about 0.3 ms. They cost the most just when a wave hits.
5. Clouds updated less often: saves about 0.3 ms. They are far away and slow. Last to go, because you chose them.

## Loading order

1. The black loading screen with faint rain, under one second.
2. What the opening needs: boat, sea, sky, lighthouse, the near cliff.
3. Shaders are built and a few hidden frames are drawn.
4. "Press any key". The key also starts the sound. Then a fade into the opening.
5. The rest, quietly: finer cliff, birds, more sounds.
6. Files are kept, so the second visit is faster.

## Values you can tune

The panel holds 235 values in 15 groups. Each has a name, a plain explanation, a range and a start value. The list is `src/settings/settings.ts`. Many start values are guesses and say so.

## Techniques

### We use (79)

| Technique | What you see | Cost |
|---|---|---|
| FFT ocean | A sea with big swells, chop and ripples all moving at once, never the same twice. | About 1.3 ms GPU. Guess. |
| JONSWAP storm waves at real speed | Slow, heavy waves about 12 m high, and up to 20 m now and then. | Worked out only when the wind setting changes. Almost nothing. Guess. |
| Wave layers at four sizes | Detail from near the hull to the horizon with no repeating pattern. | Included in W1 |
| Sideways wave movement | Sharp crests and long flat troughs. | About 0.1 ms GPU. Guess. |
| Water mesh that follows the camera | Smooth waves up close and a sea that reaches the horizon. | About 0.9 ms GPU, including the basic water colour. Guess. |
| Wave slopes, with tiny ones as roughness | Crisp moonlight on near ripples and a soft, calm glow far away. | About 0.2 ms GPU. Guess. |
| Fresnel reflection | Dark water near the boat, silver water toward the horizon. | Almost nothing. Guess. |
| Moon path from wave slopes | A broken, glittering silver strip that moves with the waves. | About 0.05 ms GPU. Guess. |
| One shared weather state | A gust crosses the sea, hits the boat and is heard in the right order. | Under 0.05 ms CPU. Guess. |
| Bright light kept until the end | The lamp is dazzling while the waves stay dark but readable. | About 0.1 ms GPU and more memory. Guess. |
| Tone mapping | A bright moon with a soft edge and deep shadows. | About 0.05 ms GPU. Guess. |
| Boat body at fixed steps | Slow, heavy movement that never jumps. | About 0.1 ms CPU. Guess. |
| Physics reads the same waves | The hull sits in the water you see. | About 1 to 2 ms CPU. Guess. |
| Floating by water pressure | The boat lifts, rolls and settles like real weight. | About 0.4 ms CPU. Guess. |
| Water drag and bow slam | The bow crashes down, shudders and slows. | About 0.1 ms CPU. Guess. |
| Foam where crests fold | White caps appear exactly on breaking crests. | About 0.05 ms GPU. Guess. |
| Foam that lasts and drifts | Patches that spread, thin out and fade over 5 to 20 seconds. | About 0.35 ms GPU. Guess. |
| Foam streaks along the wind | Long white streaks down the backs of the waves. | About 0.05 ms GPU. Guess. |
| Beams that light and are blocked | Wave crests flash white as a beam passes, and the cliff cuts it off. | About 0.6 ms GPU. Guess. |
| Lighthouse beams through half-size mist | Four soft beams, brighter in thick rain and when they point near you. | About 1.2 ms GPU. Guess. |
| One cloud map for sky, sea and light | Silver patches sweep over the sea when the moon breaks through. | About 0.15 ms GPU. Guess. |
| Sea mist and distance fade | Far waves melt into grey and the cliff looms out of the haze. | About 0.1 ms GPU. Guess. |
| Real surface materials | Paint, steel, rubber and rock all shine differently. | About 0.9 ms GPU for boat, cliff and tower. Guess. |
| Spray only from real contact | Every splash has a visible cause. | About 0.1 ms GPU. Guess. |
| Spray on the graphics card | Torn water and mist flying downwind. | About 1.3 ms GPU, including drawing. Guess. |
| Spray lit by moon, lamps and beams | Spray flares white in a beam and amber by the lamps. | About 0.2 ms GPU. Guess. |
| Wet surfaces that change | Glossy deck, dark rock below the splash line and pale dry rock above. | About 0.15 ms GPU. Guess. |
| Keep the sea out of the hull | A dry hold and a clean waterline. | About 0.1 ms GPU. Guess. |
| Heavy chase camera | It feels filmed from a second boat. | Almost nothing. Guess. |
| Movement data for waves and spray | Waves stay sharp with no ghost trails. | About 0.2 ms GPU. Guess. |
| Smooth edges from past frames | Calm, clean rigging, rails and horizon. | About 0.6 ms GPU. Guess. |
| Impacts built from layers | No two bow slams sound the same. | About 0.2 ms CPU. Guess. |
| Live wind and rigging | Wind that rises, whistles and drops with each gust. | About 0.2 ms CPU, on the sound thread. Guess. |
| Sea bed without loops | A deep, changing roar around you. | About 0.1 ms CPU. Guess. |
| 3D sound for headphones | You can point to the cliff with your eyes shut. | About 0.5 ms CPU, mostly off the main thread. Guess. |
| Measure before fixing | Nothing in the scene. You see it in the performance view. | Under 0.3 ms by our own rule. It is not in the finished version. |
| Moving cloud sheets | Ragged clouds racing past the moon. | About 0.6 ms GPU. Guess. |
| Real moon with halo | A small, bright, believable full moon. | About 0.05 ms GPU. Guess. |
| Second swell from another direction | Crests cross, pile up and break at uneven places. | Almost nothing. Guess. |
| Thick and thin foam | Dense white water at the crest and torn lace behind it. | About 0.15 ms GPU. Guess. |
| Churning foam at rocks and hull | White water around the cliff foot, rocks and waterline. | About 0.1 ms GPU. Guess. |
| Water colour and glowing crests | Near-black sea, with a faint green glow in crests that have light behind them. | About 0.15 ms GPU. Guess. |
| Moon shadows in steps | The rigging, wheelhouse and cliff cast real moon shadows. | About 0.8 ms GPU. Guess. |
| Tall splash on the cliff | Water climbs the rock, hangs and falls back. | About 0.5 ms GPU during an impact. Guess. |
| Waves change near the cliff | Water heaps up and turns messy near the rock. | About 0.35 ms GPU. Guess. |
| Bow wave, wake and propeller wash | White water thrown aside at the bow and a trail behind. | About 0.3 ms GPU. Guess. |
| Warm deck lamps | Amber light in the spray against a cold sea. | About 0.35 ms GPU. Guess. |
| Driving rain | Slanted sheets, brightest in the lamps and beams. | About 0.4 ms GPU. Guess. |
| Slow exposure control | You can read the waves, and the beam does not make the screen pulse. | About 0.05 ms GPU. Guess. |
| Propeller and rudder | Steering feels heavy, and the engine races on a crest. | Under 0.05 ms CPU. Guess. |
| Sound takes time to travel | You see the cliff wave burst, then hear it. | Almost nothing. Guess. |
| Three listening places | The storm turns to a muffled roar when the door shuts. | Almost nothing. Guess. |
| Mix control | Loud hits stay clean and quiet moments stay quiet. | Almost nothing. Guess. |
| Cliff echo and quiet troughs | It goes eerily quiet at the bottom of a trough. | About 0.1 ms CPU. Guess. |
| Heavy detail saved into a light model | A boat that looks like a million triangles but is not. | No live cost. Blender work. |
| Packed textures and models | 4K detail on the boat and a shorter loading screen. | Uses about 4 to 8 times less memory, from the guide. |
| Masks for rust, salt and wear | Rust runs from bolts, and salt sits on edges. | About 10 to 20 MB of memory. Almost nothing. Guess. |
| Close-up cliff rock | Sharp rock with a broken edge, no stretching and no repeats. | About 0.4 ms GPU. Guess. |
| Fewer see-through layers | The same spray without slow frames. | It should save 0.5 to 2 ms. Guess. |
| Prepare everything while loading | A smooth first minute. | Longer loading, smoother play. |
| Gusts and rain rings on the water | Dark patches race over the sea before a gust hits you. | About 0.15 ms GPU. Guess. |
| Path-traced target pictures | Nothing in the live scene. You get a perfect picture to compare with. | No live cost. Minutes for each still. |
| Wind and deck water push the boat | She leans in a gust and rises slowly after a big wave. | Under 0.05 ms CPU. Guess. |
| Baked light in the tower, one even fill light in the wheelhouse | A warm, believable glow inside the rooms. | Almost no GPU time. About 20 MB of memory. Guess. |
| Models with several detail levels | Nothing. That is the goal. | It should save 1 ms or more. Guess. |
| Flags, ropes and nets that flap | Loose gear snaps in each gust. | Almost nothing. Guess. |
| Sky photo for fill light | Metal, glass and wet rock pick up soft sky light. | About 0.05 ms GPU and 8 to 30 MB of memory. Guess. |
| Soft, swirling mist and spray | Mist rolls, tears and wraps around rock and hull. | About 0.15 ms GPU. Guess. |
| Skip hidden work and spread slow work | Nothing. That is the goal. | It should save 0.5 to 1 ms. Guess. |
| Good habits from day one | No tiny random hitches, and no flicker where far rock meets water. | Almost nothing. Guess. |
| Film grain and colour grade | A faint film texture that hides bands in dark skies. | About 0.1 ms GPU. Guess. |
| Many copies in one go | Full ledges, boulders and gear. | About 0.1 ms GPU. Guess. |
| Birds that glide and flap | Birds hang on the wind, tilt and flap only when they must. | About 0.1 ms GPU. Guess. |
| Birds steered by wind | Birds slide sideways, hang and drop behind crests. | About 0.05 ms CPU. Guess. |
| Small glow on lamps and moon | Lamps feel bright in wet air. | About 0.4 ms GPU. Guess. |
| Wet glass | Rain crawls down the wheelhouse window, and the lantern lens sparkles. | About 0.2 ms GPU. Guess. |
| Soft dark in corners | Depth between deck gear, rock cracks and railings. | About 0.6 ms GPU. Guess. |
| Screen-space reflections at half size | Lamp streaks and the dark cliff in the water beside you. | 0.4 ms measured at 1920 x 1080, half size. |
| Software ray tracing for reflections in the water | Lamps and hull reflected even when they are out of view. | 1.0 to 1.5 ms measured at 1920 x 1080, half size. |

### We test first (11)

| Technique | What you see | Cost |
|---|---|---|
| Draw smaller, rebuild sharper | Almost the same picture at a much better speed. | About 0.8 ms GPU, but it can save 4 ms or more. Guess. |
| Volumetric clouds at quarter size | Towering clouds with glowing edges and dark hearts. | About 2.5 ms GPU more than S1. Guess. |
| Water running on deck | Waves come over the bow, run aft and leave through the drain holes. | About 0.4 ms GPU. Guess. |
| AllWeatherJS trial | A quick look at a full storm sky. | About 2 to 3 ms GPU as a full sky. Guess. |
| Beams in a 3D light grid | The same beams, with spray and rain lit by the same light. | About 1.4 ms GPU. Guess. |
| Lightning | Rare glows that show the whole sea for a moment. | About 0.1 ms GPU during a flash. Guess. |
| Hitting the cliff | A grinding, heavy hit. | About 0.2 ms CPU. Guess. |
| Handheld shake | The view trembles as the bow hits. | Almost nothing. Guess. |
| HDR screen output | The moon and lamp really shine. | Little GPU time, but more memory. Guess. |
| Water drops on the lens | A wave hits and the view smears for a moment. | About 0.2 ms GPU. Guess. |
| Slight motion blur | Slams and rain feel more like film. | About 0.4 ms GPU. Guess. |

## Left out

- **Occlusion culling:** Open sea hides very little, so the checks cost more than they save.
- **Cluster (meshlet) culling:** It is experimental and does not work with see-through or bending models.
- **GPU-driven culling:** We have few separate objects, so there is little to save.
- **Impostors:** Our world has few far objects, and the lighthouse needs moving light on it.
- **Virtual geometry (Nanite):** The three.js version is experimental, and normal detail levels are enough for one boat and one cliff.
- **Texture streaming:** Our world is small enough to load once.
- **DLSS:** It is not available to web pages.
- **Depth prepass:** Our own depth picture covers what we need, and drawing the sea twice is costly.
- **Clustered lighting (Forward+):** It helps with hundreds of lights, and we have about ten.
- **Deferred rendering:** It is awkward with water, glass and spray, which fill our picture.
- **Web Workers:** Physics should fit in the main thread, so we add this only if measurements say so.
- **OffscreenCanvas:** It complicates input and panels, and the page has little else to do.
- **WebAssembly and SIMD:** Plain code should handle one hull, but this is the backup if the wave maths is slow.
- **Subgroups:** It could speed up the wave maths, but support varies, so it waits for the last phase.
- **Quality tiers:** We tune for one laptop first, and this waits until you decide who else will use it.
- **Denoising:** TRAA already smooths our noise, and another clean-up pass costs time.
- **Reflection probe:** The faint sky photo and screen reflections cover our metal and glass.
- **Planar reflection:** It works only on flat water, and ours is never flat.
- **SSGI:** It costs too much for bounced light that you would hardly see at night.
- **Lumen:** It belongs to Unreal and does not exist for three.js.
- **PCSS:** The guide lists it for WebGL only.
- **Screen-space contact shadows:** They would hardly show on a dark, wet, moving deck.
- **Transmission:** It draws the scene again just for a few small windows.
- **Parallax mapping:** Real bumps look better on near rock, and far rock does not need it.
- **Fog cards:** Flat cards would clash with the beams, which need real depth.
- **Depth of field:** A storm view should be sharp from bow to horizon.
- **MSAA:** It does not fix shimmer, and it does not mix with TRAA.
- **Gaussian splats:** Their light is fixed, so the beams could not light them.
- **Gerstner waves:** A few waves cannot make a storm, but they may suit very simple tests.
- **Refraction:** Night storm water is almost black, so there is little to see through it.
- **Caustics:** You never see the sea bed.
- **Sky:** SkyMesh is made for daylight, but we may borrow its cloud layer.
- **Cloth simulation:** Simple moving waves are enough for one flag and some nets.
- The full list of 183 left-out techniques, with reasons, is in `design/techniques.json`.

## Changes after the lock

- **30 December 2026, wave layers.** The widest wave layer is 1913 m instead of about 1000 m, and the next is 317 m instead of 230 m. The storm waves are 260 m long, so only four fitted in 1000 m and the pattern would repeat. Still four layers, same speed.
- **30 December 2026, small waves.** Short waves carry a little more energy than plain JONSWAP gives. The slope of the water is then 0.159. About 0.156 is measured at sea in a 30 m/s wind (Cox and Munk).
- **30 December 2026, sharp crests.** The value is 1, not 0.8. One is how real water moves, and the water still does not fold.
- **30 December 2026, foam start point.** Crests break at 0.65, not 0.35. At 0.35 no foam formed at all.
- **30 December 2026, foam brightness and reach.** Foam brightness is 0.75, not 0.6, to match the approved picture. Foam is remembered out to 1000 m, not 400 m.
- **30 December 2026, balance point.** The centre of weight is 0.25 m above the waterline, not 0.3 m below. The boat then rolls in 6.7 seconds. At -0.3 m it was 4.6 seconds, too quick for a trawler.
- **30 December 2026, short waves.** The boat ignores waves shorter than 8 m, not 3 m. Waves that short are only about 25 cm high and do not move 242 tonnes.
- **30 December 2026, squalls have a side.** A squall is a cell that passes with its open side towards the moon, and covers the moon only when it arrives. Before, one squall hid the moon for the first five minutes. The moon now shows in 58% of the storm.
- **30 December 2026, sound balance.** Seen from behind the boat, wind, wires and hits on the hull are a little louder than in the chosen clip, and the steady sea is softer. In a storm that goes on you could not hear gusts arrive otherwise. The wheelhouse is about 7 dB softer than the deck.
- **30 December 2026, glow in the rain.** The rain and mist round the deck lamps and the lighthouse lens now light up. The approved pictures had this and the scene did not. It is light from the real lamps, not a hidden light.
- **30 December 2026, drops on their own layer.** Rain and spray are drawn after the edges are smoothed, so they stay sharp and never smear.
- **30 December 2026, dark corners.** Darkness in corners is baked into the boat and the rock. The screen effect that was first on the list is not needed, so it costs nothing and leaves no halos.
- **30 December 2026, moon shadows.** The cliff and the boat now throw moon shadows on the sea.
- **30 December 2026, current.** The current of 0.7 m/s carries the boat, but only starts after the opening. The opening needs the boat in one exact place.
- **30 December 2026, fewer sliders.** Eight sliders are gone, because the locked choices made them pointless: HDR screen, HDR brightness, drops on the lens, length of the opening, wave map size, wave layers, largest texture and physics steps. Every slider that is left works. "Biggest single wave" is now "Big wave of the opening".
- **30 December 2026, loading order.** The sea, wind and rain sounds are waited for. The other sounds arrive while the shaders are built. The finer cliff and the birds still load before the start: loading them later would make the picture stop for a moment, and the birds are only half a megabyte.
- **30 December 2026, everything is drawn once while loading.** Every view and every shape is drawn hidden before "Press any key". Without this the picture stopped for up to a quarter of a second when something came into view for the first time.
- **30 December 2026, no quality given up for speed.** Every camera is well inside the limit, so nothing on the "give up first" list was used.
- **30 December 2026, wheelhouse screens.** The chart and the radio screen lay partly on top of the next screen and flickered. They are now cut off where the next one starts.
- **30 December 2026, Michael's start values.** Michael tuned 21 values with the sliders and they are now the built-in ones (`design/michael-settings.json`). The biggest changes: higher and more mixed waves, a 10 m second swell, much more spray, a camera farther back, half the brightness, and a sharper picture. The tone curve is Neutral, not AgX. A few lie outside the range marked as realistic, by Michael's choice.
- **30 December 2026, the opening is a thunderstorm.** Michael: "I want us to begin in a thunder storm, there should be very heavy rain, water drops on the camera, thunder crackling and we should be able to see lightning in the distance, and 20 seconds in it should open up the sky and calm down". This replaces the light shower of the opening. Its back edge passes over you from 20 seconds on, so the sky opens from the moon's side and the lighthouse still appears on the big wave.
- **30 December 2026, lightning you can see.** The storm of the opening has eight strikes, 1 to 5 km away: two behind you and six in view, with a real channel between cloud and sea. Thunder comes later by distance, and near strikes crackle. The one far strike later in the storm stays.
- **30 December 2026, drops on the camera.** Only in the thunderstorm of the opening. This is the one exception to "no lens effects". They dry in the seconds after the rain stops.
- **30 December 2026, a calm after the opening.** Wind and storm waves ease for about a minute and a half after the sky opens. The first squall comes at 2.3 minutes, not 1.6.
- **30 December 2026, longer thunderstorm, slow clearing.** Michael asked for "a smoother transition from the very stormy to it being calm", and to extend the first 20 seconds. The thunderstorm now lasts 40 seconds with 17 strikes and three more camera shots. Then the sky opens over 34 seconds: the rain gets thinner, you see farther, the clouds break up, and the sea calms down last. The reveal comes at 67 seconds, not 33. The first squall comes at 2.6 minutes and the second at 4.3.
- **30 December 2026, rain that lands.** Michael asked to see the rain hit the water and the boat near her, and affect the water a bit. Rain now also falls all round the boat, not only near the camera. Drops splash on the deck and on the sea around her, make rings, and roughen the water.
- **30 December 2026, loading screen as agreed.** The real first picture now comes up in parts while it loads, an early key press turns on soft rain, and the picture melts into the moving scene. The letters use a font of the computer, because Barlow is not downloaded.
- **30 December 2026, mouse pointer.** Michael found that the white mouse pointer stands out too much. It is now a small dim ring that hides when it lies still for about two seconds.
