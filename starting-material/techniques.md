# Techniques from the 3D web field guide

Copied from the guide on 29 December 2026 as starting material for section 1.15 of `BRIEF.md`. Costs marked there are judgements, not measurements.

## Find the bottleneck first

A fix aimed at the wrong part of the machine does nothing. At 60 frames a second you have 16.7 ms per frame, and roughly 10 ms of that is yours.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Frame budget | method | Everything | Time per frame matters more than FPS. Watch the slowest 5% of frames (p95), since a good average can hide stutter. | Log frame times and sort them. One scene had a clean 60 FPS median but a 49.6 ms p95. |  |
| Cheap-material test | built in | CPU or GPU | Swap every material for a plain one. Faster means the GPU is the problem; no change means the CPU is. | scene.overrideMaterial = new MeshBasicMaterial() |  |
| Resolution test | built in | CPU or GPU | Halve the pixel ratio. A big speed-up means too much work per pixel. | renderer.setPixelRatio(0.5) |  |
| renderer.info | built in | Measuring | Counts draw calls, triangles, textures and shaders. | renderer.info.render.calls on WebGL; drawCalls on WebGPU. Set autoReset = false when you have several passes. | On WebGPU, "calls" is a running total, not per frame. |
| three.js Inspector | official addon | Measuring | Panel with CPU and GPU time, memory, a timeline and live parameters. | renderer.inspector = new Inspector() | WebGPURenderer only. |
| stats-gl | separate library | Measuring | FPS, CPU and GPU graphs for both renderers. | trackGPU: true | Safari needs a flag for GPU timing. |
| Spector.js | separate library | Measuring | Records one frame and lists every GPU command in it. | Browser extension. For WebGPU, use the WebGPU Inspector extension. | WebGL only. |
| GPUTimer | built in | Measuring | Times one piece of GPU work in milliseconds. | timer.begin(); render(); await timer.end() | New in r188. Returns null where timing is unsupported. |

## Culling: do not draw what nobody sees

Cheapest first: distance, then view, then precomputed visibility, then live occlusion.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Frustum culling | built in | CPU, vertices | Skips objects outside the camera view. | On by default: object.frustumCulled | Works per object. One giant merged mesh is all or nothing. |
| Back-face culling | built in | Pixels | Skips triangles that face away from you, about half of any solid object. | material.side = FrontSide (default) | DoubleSide switches it off. |
| Occlusion culling | built in | Vertices, pixels | Skips objects hidden behind other objects. | object.occlusionTest = true, then renderer.isOccluded(object). WebGPURenderer. | Answers arrive a few frames late, and you act on them yourself. Pays off indoors and in cities, not in open fields. |
| Hi-Z occlusion | official addon | Vertices, pixels, CPU | Compares each object with a shrunken copy of the depth image, all on the GPU. | Inside MeshletDrawingPipeline | Uses last frame's depth, so new objects can be wrong for a frame. |
| Coherent hierarchical culling | write it ourselves | Vertices, pixels | Assumes what was visible last frame still is, and tests groups before single objects. | Built on occlusion queries | About 4x faster in one city test, with little gain in open views. |
| Software occlusion | write it ourselves | Vertices, pixels | The CPU draws a few big blockers into a tiny depth image and tests boxes against it. | No maintained three.js library found |  |
| Precomputed visibility (PVS) | write it ourselves | CPU, GPU | Works out in advance what each area can see, then looks it up. | Store a list of visible groups per area | Static levels only. |
| Rooms and portals | write it ourselves | CPU, GPU | Draws only rooms you can see through an open doorway. | One Group per room; toggle visible |  |
| Distance culling | write it ourselves | CPU, vertices | Hides things past a set range, small things sooner. | Toggle visible, or add an empty last LOD level | Hide the pop with fog. |
| Small-feature culling | official addon | Vertices | Drops objects only a few pixels wide. | MeshletDrawingPipeline({ minScreenRadius }) |  |
| Cluster (meshlet) culling | official addon | Vertices | Cuts a mesh into groups of 64 triangles and culls each group. | renderer.drawingPipeline = new MeshletDrawingPipeline() | Experimental, WebGPU only. No skinned or transparent meshes. |
| GPU-driven culling | official addon | CPU | A compute shader decides what to draw, so JavaScript never loops over objects. | Meshlet pipeline, or your own compute with geometry.setIndirect() | Draw order is unstable, which breaks transparency. |
| Per-instance culling | built in | CPU, vertices | Tests each copy in a batch instead of the whole batch. | BatchedMesh does it by default; InstancedMesh2 adds it to instancing |  |
| Light culling | official addon | Pixels | Each pixel only calculates lights that reach it. | ClusteredLighting, see below |  |
| Shadow-caster culling | built in | CPU, GPU | Shadows draw the scene again, so fewer casters means less work. | castShadow = false on small and distant props | One point light redraws the scene six times. |
| Layers | built in | CPU | Hides whole categories from one camera, such as props from a mirror. | object.layers.set(n) |  |

## Fewer draw calls

Each draw call is CPU work. Advice varies: about 100 on phones (Utsubo), 1,000 as the ceiling (React Three Fiber team).

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Instancing | built in | CPU | Draws thousands of copies of one mesh in a single call. | new InstancedMesh(geometry, material, count) | Triangles are not reduced: 15,000 instanced trees were still 12 million triangles. No per-copy culling on its own. |
| BatchedMesh | built in | CPU | Draws different shapes that share a material together, with culling per object. | addGeometry(), addInstance(), setMatrixAt() | Buffer sizes are fixed up front. |
| Merging geometry | official addon | CPU | Fuses static scenery into one mesh. The manual's example fell from about 19,000 calls to 1. | BufferGeometryUtils.mergeGeometries() | Pieces can no longer move or be culled. Merge by area, not the whole level. |
| Material sharing | built in | CPU | Objects with the same material need less state switching. | Reuse one material instance |  |
| Palette texture | O | CPU, memory | One tiny image with a pixel per colour, shared by every model. Bruno Simon went from 375 to 222 draw calls. | Point each face's UVs at a pixel |  |
| Texture atlas | O | CPU, memory | Many images in one texture, so many objects share one material. | gltf-transform palette for flat colours | Neighbours can bleed at a distance. |
| Texture arrays | built in | CPU | A stack of same-size images picked by number, with no bleeding. | DataArrayTexture, CompressedArrayTexture | All layers must share a size and format. |
| Render bundles | built in | CPU | Records a list of draws once and replays it. | BundleGroup, WebGPU | Costs more if re-recorded every frame. |
| Indirect draws | built in | CPU | The GPU writes its own list of what to draw. | IndirectStorageBufferAttribute with geometry.setIndirect() | WebGPU only. |
| State sorting | built in | CPU, pixels | Draws solid objects front to back so hidden pixels are skipped. | renderer.sortObjects = true (default) | Not done inside an InstancedMesh. |

## Level of detail

Aim for at least 10 to 20 pixels per triangle. Detail smaller than that is wasted work.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Discrete LOD | built in | Vertices | Swaps to simpler models with distance. | lod.addLevel(mesh, distance, hysteresis) | Popping. Hysteresis stops flicker at the boundary. |
| Crossfade LOD | built in | Vertices | Fades between two levels with a dot pattern so the swap is hidden. | lod.transition = true with lodDither() | New in r188. Both levels draw during the fade. |
| Billboards | built in | Vertices | A flat picture that always faces the camera. | Sprite | Looks flat up close. |
| Impostors | official addon | Vertices, CPU | Photographs a model from many angles and shows the nearest photo. | ImpostorAtlas and Impostor, WebGPU | Atlas memory and baking time. |
| Octahedral impostors | separate library | Vertices, CPU | Spreads those angles evenly, including from above. One demo shows 200,000 trees. | agargaro/octahedral-impostor | Trim empty card area; one test saved about 30% of pixels. |
| HLOD | O | CPU, vertices | Replaces a whole distant block of buildings with one merged model. | Merge and bake in Blender, use as the far LOD |  |
| Virtual geometry (Nanite) | official addon | Vertices | Splits models into clusters and picks detail for each part of the screen. | MeshletDrawingPipeline({ dag: true }) | Experimental. No measured timings found. |
| Terrain clipmaps | write it ourselves | Vertices | Nested square grids that follow the camera, fine near and coarse far. | Custom geometry plus a height texture |  |
| Terrain quadtree (CDLOD) | separate library | Vertices | Splits land into tiles that get smaller near you and morph between levels. | Demo: tschie/terrain-cdlod |  |
| Animation LOD | write it ourselves | CPU | Updates distant characters every second or third frame. | Skip mixer.update() by distance |  |
| Shader LOD | built in | Pixels | Uses a cheaper material far away. | A different material per LOD level |  |

## Lighter models

One command does most of this: gltf-transform optimize in.glb out.glb. Run inspect first to see what is heavy.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Meshopt compression | official addon | Loading | Small files that unpack very fast, animation included. | gltfLoader.setMeshoptDecoder() |  |
| Draco compression | official addon | Loading | Very small geometry files. | DRACOLoader | Slower to unpack. Covers geometry only. |
| Quantisation | O | Memory | Stores positions in 8 to 16 bits instead of 32. | gltf-transform quantize | Too few bits makes surfaces wobble. |
| Vertex order | O | Vertices | Reorders triangles so the GPU reuses its recent work. | gltf-transform reorder |  |
| Retopology and normal baking | O | Vertices | Puts the detail of a heavy sculpt into a texture on a light model. | Bake in Blender, use as normalMap |  |
| Simplification | official addon | Vertices | Removes triangles that barely change the shape. | SimplifyModifier (now async) or gltf-transform simplify |  |
| Welding | official addon | Memory, vertices | Joins duplicate points. | BufferGeometryUtils.mergeVertices() |  |

## Textures and memory

File size tells you nothing about GPU memory. A 4096 px image takes about 85 MB on the GPU however small the JPEG was.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| KTX2 / Basis | official addon | Memory, loading | Stays compressed inside the GPU, using 4 to 8 times less memory. | KTX2Loader with detectSupport(renderer) | Dimensions must be multiples of 4. |
| ETC1S or UASTC | O | Memory | Two KTX2 modes: ETC1S is small, for colour. UASTC is sharper, for normal maps. | gltf-transform etc1s / uastc |  |
| WebP and AVIF | O | Loading only | Smaller downloads. | gltf-transform webp | They unpack to full size in GPU memory. |
| Mipmaps | built in | Pixels | Smaller copies used at a distance. Faster and less shimmer. | On by default | 33% more memory. |
| Anisotropic filtering | built in | Quality | Keeps floors and roads sharp at shallow angles. | texture.anisotropy = 4 | Use on the ground only. |
| Channel packing | O | Memory | Stores four grey maps in the red, green, blue and alpha of one image. | glTF already packs roughness and metalness |  |
| Upload early | built in | Stutter | Sends textures to the GPU while loading, not on first sight. | renderer.initTexture(texture) |  |
| Texture streaming | write it ourselves | Memory, loading | Shows a small version, then swaps in the big one. | Swap when loaded, or 3DTilesRendererJS for huge worlds |  |
| Virtual texturing | write it ourselves | Memory | Splits one enormous texture into pages and loads only visible ones. | No maintained library found |  |
| Dispose | built in | Memory | JavaScript never frees GPU memory for you. | geometry.dispose(), material.dispose(), texture.dispose() | Load and unload a level five times. A rising count is a leak. |
| Context loss | built in | Crashes | Phones can take the GPU away. Recover instead of showing a black page. | webglcontextlost event, or renderer.onDeviceLost |  |

## Less work per pixel

Most good-looking web scenes are limited here. Cap pixels first, then cut transparent layers, then bake light.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Pixel ratio cap | built in | Pixels | Ratio 3 draws 2.25 times the pixels of ratio 2 for little visible gain. | setPixelRatio(Math.min(devicePixelRatio, 2)) | A cap on total pixels is safer still on big monitors. |
| Dynamic resolution | write it ourselves | Pixels | Lowers sharpness when frames run slow. | Drei PerformanceMonitor, or scenePass.setResolutionScale() | Change in steps, or it flickers. |
| FSR 1 upscaling | official addon | Pixels | Draws small, then enlarges with clever sharpening. | fsr1(scenePass) at 0.5 scale. WebGPU. | Needs an already smooth image. |
| TAAU upscaling | official addon | Pixels | Builds a sharp image from several slightly shifted small frames, like FSR 2. | taau(color, depth, velocity, camera) | Ghost trails if motion data is wrong. Turn MSAA off. |
| DLSS | not available | Pixels | NVIDIA's AI upscaler. | No official web version | A 2026 browser port took about two seconds per image. |
| Half-resolution effects | built in | Pixels | Runs fog, bloom, AO and smoke at half size. An NVIDIA particle test rose from 25 to 61 FPS at quarter scale. | setResolutionScale(0.5) on a pass | Halos at edges unless you upscale with depth. |
| Cutting overdraw | write it ourselves | Pixels | Stacked smoke, glass and leaves shade the same pixel many times. | Fewer, larger particles; trim empty card area |  |
| Alpha test instead of blending | built in | Pixels | Cuts a hole instead of mixing layers, so no sorting. | material.alphaTest = 0.5 | Still slows some phone GPUs. Solid blades beat cut-outs. |
| Depth prepass | official addon | Pixels | Draws depth first so only the front surface gets shaded. | MeshletDrawingPipeline({ depthPrepass: true }) | Sources disagree: good for dense forest, bad on Arm phones. |
| Baked lighting | built in | Pixels | Calculates light once and stores it in a texture. | lightMap from Blender, or the LightMapper addon | Static scenes only. |
| Clustered lighting (Forward+) | official addon | Pixels | Splits the view into boxes, each with a short list of its lights. Up to 1,024 by default. | renderer.lighting = new ClusteredLighting() | WebGPU. Lights with shadows take the slow path. |
| Deferred rendering | write it ourselves | Pixels | Stores surface facts first, then lights each pixel once. | pass() with mrt(); see webgpu_deferred | Transparency and MSAA get awkward. |
| Visibility buffer | official addon | Pixels | Stores only which triangle is at each pixel, then shades once. | VisibilityBufferDrawingPipeline | Experimental. Only for very dense geometry. |
| Frozen shadows | built in | GPU | Redraws the shadow map only when something moves. | light.shadow.autoUpdate = false |  |
| Temporal spreading | write it ourselves | Pixels | Splits reflections, probes or shadows across several frames. | Update one part per frame | Fast motion shows the lag. |
| Variable rate shading | not available | Pixels | Shades unimportant areas at lower detail. | Not exposed to web pages yet |  |
| Checkerboard rendering | write it ourselves | Pixels | Shades half the pixels and rebuilds the rest. | TAAU covers the same need |  |
| Reversed depth buffer | built in | Quality | Stops distant surfaces flickering through each other. | reversedDepthBuffer: true | The logarithmic buffer also works but is slower. |

## Shaders and stutter

A hitch the first time something appears is nearly always a shader compiling or a texture uploading.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Precompile | built in | Stutter | Builds every shader behind the loading screen. | await renderer.compileAsync(scene, camera) | Set lights and environment first. |
| Fewer shader variants | built in | Stutter | Every mix of features is a new shader. | Reuse materials; set light intensity to 0 instead of removing lights |  |
| Move work to vertices | built in | Pixels | There are far fewer vertices than pixels. | Calculate in the vertex stage and pass it on |  |
| Lower precision | built in | Pixels | Phones run 16-bit maths faster. | mediump, or f16 in WGSL | Keep positions at high precision. Test on a phone. |
| Branch with care | built in | Pixels | Skipping an expensive path helps; computing both and mixing does not. | If() in TSL |  |
| Noise from a texture | write it ourselves | Pixels | Reads noise from an image instead of calculating it. | A small tiling noise texture |  |

## CPU and JavaScript

Create nothing inside the frame loop, and stop updating things that do not move.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| No allocations per frame | built in | Stutter | Throwaway objects trigger clean-up pauses. | Reuse one Vector3 declared outside the loop |  |
| Object pooling | write it ourselves | Stutter | Recycles bullets and enemies instead of creating new ones. | Pre-create, hide, reuse | Uses memory from the start. |
| matrixAutoUpdate = false | built in | CPU | Stops recalculating the position of static objects. | Call updateMatrix() after a change |  |
| Fixed timestep | write it ourselves | Stability | Runs physics in equal steps and blends when drawing. | Accumulator loop at 1/60 s | Cap long frames, or it spirals. |
| Sleep what is off screen | write it ourselves | CPU | Stops updates and physics for areas nobody can see, not only their drawing. | Test each area against the view; sleep its bodies | Objects can freeze in mid-air. |
| BVH raycasts | separate library | CPU | Sorts triangles into a tree of boxes. 500 rays against 80,000 polygons at 60 FPS. | three-mesh-bvh | Rebuild or refit after changing the mesh. |
| Spatial hash | write it ourselves | CPU | Files objects by grid square to answer "what is near me?" quickly. | A Map keyed by cell |  |
| Octree | official addon | CPU | A tree of cubes for player-against-world collisions. | three/addons/math/Octree.js |  |
| Web Workers | built in | CPU | Runs physics or terrain building off the main thread. | new Worker() | Data has to be passed as messages. |
| OffscreenCanvas | built in | CPU | Draws in a worker so page code cannot drop frames. | canvas.transferControlToOffscreen() | No page access in there; forward the input. |
| WebAssembly and SIMD | separate library | CPU | Near-native speed for physics and decoding. | Rapier and the Draco, Meshopt and Basis decoders | Threads need special server headers. |
| ECS | separate library | CPU | Keeps data in flat lists for fast loops over many entities. | bitECS, Koota, miniplex | Unneeded in small games. |
| Render on demand | built in | Battery | Draws only when something changes. | Call render() from events | Suits configurators, not action games. |

## Compute shaders

WebGPU lets the GPU run general code. This is its real advantage over WebGL.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| GPU particles | built in | CPU | Moves hundreds of thousands of particles without JavaScript. | instancedArray() with Fn().compute(count) |  |
| GPU simulation | built in | CPU | Cloth, water ripples, birds, fluid, rain and snow. | webgpu_compute_* examples | Reading results back takes frames. Keep gameplay on the CPU. |
| GPU terrain | built in | CPU | Generates height maps straight into a texture. | StorageTexture |  |
| Subgroups | built in | GPU | Lets GPU threads share results directly. | Chrome 134 and later | Check support first. |
| WebGL alternative | official addon | CPU | Stores simulation state in textures. | GPUComputationRenderer |  |

## Big worlds and loading

Ship less, show something early, and do the heavy work before the player can notice.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Chunk streaming | write it ourselves | Memory | Loads tiles near the player and drops those behind. | A grid of Groups; compile before showing |  |
| Floating origin | write it ourselves | Quality | Moves the world back to zero as you travel, because numbers lose accuracy far out. | Shift everything past a threshold | Physics and particles must shift too. |
| Code splitting | built in | Loading | Loads three.js only when the 3D section is needed. | await import("./scene.js") |  |
| Progressive loading | built in | Loading | Low-quality model first, full model after. | webgl_loader_gltf_progressive_lod |  |
| Poster image first | write it ourselves | Loading | A still picture until the scene is ready. | Swap on first frame |  |
| CDN and long caching | write it ourselves | Loading | Repeat visits download nothing. | Hashed names, max-age=31536000, immutable | Check that .glb files are compressed too. |

## Phones

Phone GPUs draw in small tiles and are limited by heat and memory traffic. Some desktop advice is wrong there.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Fewer passes | write it ourselves | Bandwidth | Each full-screen effect moves the whole image through slow memory. | Merge effects; keep the chain short |  |
| Heat | write it ourselves | Everything | A phone that is fast for one minute can slow after ten. | Test for 10 minutes; consider a 30 FPS cap |  |
| iOS memory | built in | Crashes | Safari closes the tab when memory runs out. | KTX2, smaller textures, dispose | No official limit is published. |
| Quality tiers | write it ourselves | Everything | Offer low, medium and high, and step down when frames run long. | Measure frame time; do not guess from the device name |  |

## Multiplayer smoothness

Updates arrive late. Hide it.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Client prediction | write it ourselves | Feel | Moves your own player at once, without waiting for the server. | Colyseus gives you rooms and state sync | Correct gently when the server disagrees. |
| Entity interpolation | write it ourselves | Feel | Shows other players slightly in the past, gliding between known positions. | Buffer about 100 ms |  |
| Dead reckoning | write it ourselves | Feel | Guesses ahead from speed and direction. | Good for vehicles, poor for shooters |  |
| Lag compensation | write it ourselves | Fairness | The server rewinds time to where you were aiming. | Keep a short position history |  |

## Ways of drawing, and ray tracing

No browser offers hardware ray tracing today. Two WebGPU proposals opened in October 2026 and are still unmerged. Everything called ray tracing on the web runs in software.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Rasterisation | built in | Low | Projects triangles onto the screen and fills them in. Shadows and reflections have to be added separately. | What three.js does by default |  |
| Ray casting | built in | Low | Fires one ray and asks what it hit. Used for clicking on objects. | Raycaster; three-mesh-bvh to speed it up |  |
| Ray marching | built in | High | Walks along a ray in small steps. Used for clouds, fog, liquid shapes and screen reflections. | RaymarchingBox in TSL | Fewer steps with random offsets look nearly as good. |
| Ray tracing | separate library | Very high | Follows exact bounces for true reflections, shadows and glass. | Software only, through three-mesh-bvh compute |  |
| Path tracing | separate library | Very high | Averages many random light paths per pixel. The reference for realism. | three-gpu-pathtracer | Best for stills and product shots. Its WebGPU version says it is not yet stable. |
| Denoising | official addon | Medium | Cleans up ray noise while keeping edges. | RecurrentDenoiseNode, DenoiseNode | Too much removes the fine texture that looks real. |
| Multiple render targets | built in | Low | Draws colour, normals and motion in one go, to feed later effects. | scenePass.setMRT(mrt({...})) |  |

## Lights

One strong main light with a clear direction does more than five weak ones.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Sun with cascades | official addon | Medium | A sun whose shadows are sharp near you and coarser far away. | SunLight (r186) |  |
| Directional, point and spot | built in | Low | Sun, bulb and torch. | DirectionalLight, PointLight, SpotLight | Point light shadows are expensive. |
| Area lights | built in | Medium | Softboxes and windows with long soft highlights. | RectAreaLight | No shadows by default. |
| Light cookies | built in | Low | Shines light through a picture: leaves, blinds, window frames. Very good value. | spotLight.map = texture |  |
| IES profiles | official addon | Low | Measured shapes of real lamps. | IESSpotLight, WebGPU |  |
| Hemisphere fill | built in | Low | Sky colour from above, ground colour from below. | HemisphereLight | Too much fill hides your shadows. |
| Emissive surfaces | built in | Low | Things that glow. | material.emissive | They do not light other objects by themselves. |

## Reflections

Glass and metal only look good when there is something worth reflecting.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| HDRI environment | built in | Low | A 360 degree photo lights the scene. The best value upgrade there is. | scene.environment = hdr, using HDRLoader | Add a matching sun for sharp shadows. |
| Reflection probe | built in | Medium | A small camera captures the surroundings for reflections. | CubeCamera | Capture once, not every frame. |
| Box projection | built in | Low | Lines up those reflections with the walls of a room. | getParallaxCorrectNormal() in TSL |  |
| Planar reflection | built in | High | Draws the scene again from a mirrored camera. Exact, for lakes and floors. | reflector({ resolutionScale: 0.5 }); Reflector on WebGL | Flat surfaces only. |
| Screen-space reflections | official addon | High | Traces rays through the picture already drawn. Good for wet streets. | SSRNode, WebGPU | Cannot show what is off screen. |
| Grounded skybox | official addon | Low | Bends the bottom of an HDRI into a floor, so an object seems to stand in the photo. | GroundedSkybox |  |

## Bounced light (global illumination)

Light that bounces off a red wall and tints the floor is what separates real from computer-made.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Baked lightmaps | built in | Very low | Calculates the bounce once and stores it. | Blender Cycles into lightMap, or the LightMapper addon | Nothing in the scene can move. |
| Baked AO | built in | Very low | Darkens corners and creases. | aoMap |  |
| Light probe grid | official addon | Low | Stores light at points in space so moving characters pick it up. | LightProbeGrid | Thin walls can leak. |
| SSGI | official addon | High | Uses the picture on screen as the source of bounced light. | SSGINode, WebGPU | Light from off-screen objects disappears. |
| Voxel cone tracing | official addon | High | Turns the scene into blocks and traces wide cones through them. | vxgi(), WebGPU | Objects should stay still. |
| DDGI | separate library | High | A probe grid refreshed every frame by tracing a few rays. | speedball-gi |  |
| Radiance cascades | write it ourselves | High | Many short-range probes near surfaces, few long-range ones further out. | 2D tutorials exist; no 3D package found |  |
| Lumen | not available | High | Unreal's mix of several of these. | Nearest match: probe grid plus SSGI plus SSR |  |

## Shadows

Fit the shadow camera tightly around what matters. That gives more sharpness than a bigger map.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Shadow map with PCF | built in | Medium | Photographs depth from the light, then softens the edge. | PCFShadowMap (default) | Stripes need bias; too much bias makes objects float. |
| VSM | built in | Medium | Very soft, blurrable shadows. | VSMShadowMap | Light leaks where shadows overlap. |
| PCSS | separate library | High | Sharp where an object touches the ground, softer further away. | Drei SoftShadows | WebGL only. |
| Cascaded shadows | official addon | Medium | Several maps, so large landscapes stay sharp near you. | CSM on WebGL, CSMShadowNode on WebGPU, or SunLight |  |
| Screen-space contact shadows | official addon | Low | Tiny shadows that maps miss. They stop objects looking as if they float. | sss() from SSSNode | SSS here means shadows, not skin. |
| Contact shadow plane | official addon | Low | Soft blurred shadow under a product. | webgpu_shadow_contact, or Drei ContactShadows | Flat ground only. |
| Blob shadow | write it ourselves | Very low | A dark soft circle under a character. | Transparent plane with a gradient |  |
| Paged virtual shadows | separate library | Medium | One huge shadow map where only visible tiles are drawn and kept. | @poqpoq/sundial | New, WebGPU, one sun. |

## Materials and surface detail

If you add only one map beyond colour, make it roughness. Nothing real is evenly shiny.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| PBR: metalness and roughness | built in | Low | Describes a surface physically so it looks right in any light. | MeshStandardMaterial |  |
| Clearcoat | built in | Medium | A second glossy layer: car paint, varnish, wet stone. | clearcoat, clearcoatRoughness |  |
| Transmission | built in | High | True glass and water that bend what is behind. | transmission, thickness, ior | Draws the scene again. Lower transmissionResolutionScale. |
| Dispersion | built in | High | Rainbow edges in glass. | dispersion, with transmission |  |
| Iridescence | built in | Medium | Soap bubble and beetle colours. | iridescence |  |
| Sheen | built in | Low | The soft edge glow of velvet and cloth. | sheen, sheenColor | sheenColor is black by default, so nothing shows. |
| Anisotropy | built in | Medium | Stretched highlights of brushed metal and hair. | anisotropy |  |
| Subsurface scattering | built in | Medium | Light glowing through skin, wax and leaves. | MeshSSSNodeMaterial | An approximation. |
| Normal map | built in | Low | Fakes small bumps through lighting. | normalMap | The outline stays flat. |
| Parallax mapping | built in | Medium | Shifts a texture by height and view angle so bricks in a flat wall look deep. | parallaxUV() in TSL | The fuller version, parallax occlusion, is in the development branch but not in r188. |
| Displacement | built in | Medium | Really moves the surface. | displacementMap | Needs many vertices. |
| Triplanar mapping | built in | Medium | Projects textures from three sides, so cliffs do not stretch. | triplanarTexture() | Three texture reads instead of one. |
| Detail maps | write it ourselves | Low | A second fine texture that appears close up. | Blend two scales in TSL |  |
| Decals | official addon | Low | Stickers, bullet holes and dirt. | DecalGeometry |  |
| Procedural materials | built in | Medium | Builds concrete, plaster or grass from noise, with nothing to download. | TSL noise nodes |  |
| Fake glass | built in | Low | Bends the picture already drawn instead of drawing it again. | viewportSharedTexture on backdropNode |  |

## Fog, light in the air and clouds

Fog is nearly free. It adds depth and hides the edge of your world.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Distance fog | built in | Very low | Fades far things into the sky colour. | scene.fog, or fogNode | Match the colour to the horizon. |
| Height fog | built in | Low | Thick near the ground, for misty valleys. | webgpu_fog_height |  |
| God rays | official addon | Medium | Beams of light through trees or windows. | GodraysNode | The light must cast shadows. |
| Volumetric fog | official addon | High | Real light and shadow inside mist. | VolumeNodeMaterial at quarter resolution | Use few steps, noise offsets and a blur. |
| Froxels | write it ourselves | Medium | Stores fog light in a 3D grid shaped like the view. | Compute plus a 3D texture | No ready version found. |
| Volumetric clouds | separate library | Very high | Marches rays through 3D noise. | webgpu_volume_cloud; takram three-clouds (WebGL only) | A painted sky is often enough. |
| Fog cards | write it ourselves | Low | Soft flat planes of mist that fade as you approach. | Textured planes with softParticles() |  |

## Finishing the picture (post-processing)

Work in high dynamic range, run the effects, then tone map once at the end. Lens effects should be barely noticeable.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Tone mapping | built in | Very low | Squeezes bright light into what a screen can show. ACES is contrasty, AgX is gentle, Neutral keeps brand colours true. | renderer.toneMapping | Do it once only. |
| Colour grading (LUT) | official addon | Very low | One lookup table that sets the mood of everything. | lut3D() |  |
| Bloom | official addon | Medium | Bright things glow. | bloom(), or pmndrs Bloom on WebGL | The easiest effect to overdo. |
| Selective bloom | official addon | Medium | Only chosen things glow. | Send emissive to its own render target |  |
| Ambient occlusion | official addon | Medium | Soft darkening where things meet. SSAO is cheapest; GTAO is more accurate. | ao() or ssao() on WebGPU; N8AO on WebGL |  |
| Depth of field | official addon | High | Blurs what is out of focus. Makes scenes feel filmed or miniature. | dof() | Halos on near edges. |
| Motion blur | official addon | Medium | Smooths fast movement. | motionBlur() with velocity |  |
| Grain, vignette, fringing | official addon | Very low | Tiny camera faults. | film(), chromaticAberration() | Fringing looks cheap very quickly. |
| Colour management | built in | Very low | Does the maths in linear light and converts at the end. | Colour textures: SRGBColorSpace. Data maps: none. | Washed-out or dark colours usually mean this is wrong. |

## Smooth edges (anti-aliasing)

MSAA for simple scenes, SMAA with light effects, TRAA when effects are noisy.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| MSAA | built in | Low | Extra samples along edges, in hardware. | antialias: true | Does not fix shimmer inside textures. |
| FXAA | official addon | Very low | Blurs jagged edges in one pass. | fxaa() | A little soft. |
| SMAA | official addon | Low | Finds edges more carefully. | smaa() |  |
| TRAA | official addon | Medium | Blends past frames. Also hides noise from AO, fog and reflections. | traa() | Ghosting behind moving things. |
| SSAA | official addon | Very high | Draws several times and averages. | SSAAPassNode | For stills. |
| Alpha to coverage | built in | Low | Smooths the edges of leaves and fences. | alphaToCoverage: true | Needs MSAA. |

## Cheap to run

These styles remove lighting work, so they are fast as well as good-looking.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Low-poly, flat shaded | built in | Very low | Visible facets, few colours, no textures. | flatShading: true, one palette, one sun, fog in the sky colour |  |
| Matcap | built in | Very low | A picture of a lit ball gives every surface its shading. Great for clay and sculpture looks. | MeshMatcapMaterial | The light follows the camera. |
| Baked diorama | O | Very low | A small island or room, lit once in Blender and shown unlit. | Bake to a texture, MeshBasicMaterial, narrow field of view | The best choice for a first portfolio. |
| PS1 retro | official addon | Very low | Wobbling vertices, warping textures, low resolution, dither, short fog. | RetroPassNode; NearestFilter; about 320 by 240 |  |
| Pixel-art 3D | official addon | Low | Draws tiny, enlarges with hard edges, adds one-pixel outlines. | PixelationPassNode | Move the camera in whole pixels to stop shimmer. |
| Voxel | write it ourselves | Low | A world of cubes. Only outer faces are built, and corners are darkened. | One mesh per chunk, never one per cube |  |
| Monochrome and noir | official addon | Low | Grey, one hard side light, long shadows, grain, one accent colour. | lut3D() plus film() |  |

## Drawn and printed looks

Most of these are one screen pass over an ordinary scene, so you can try them on anything.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Cel and anime | built in | Low | Light in two or three hard bands, a rim light and ink outlines. | MeshToonMaterial with a gradientMap; toonOutlinePass |  |
| Inverted-hull outline | official addon | Low | Draws a slightly larger black copy showing only its back faces. | toonOutlinePass() | Sharp corners split. |
| Anime face shadows | write it ourselves | Low | A painted map decides when each part of a face goes dark. | Compare the map with the light angle in TSL | No three.js version found. |
| Moebius and comic line | write it ourselves | Medium | Edges from depth and normals, wobbled, with hatching in the shade. | Sobel on an MRT normal buffer |  |
| Sketch and hatching | write it ourselves | Medium | Pencil strokes that get denser in shadow. | Custom pass, or strokes in the material | Pin strokes to the surface or they slide. |
| Painterly (Kuwahara) | write it ourselves | High | Turns detail into brush dabs while edges stay sharp. | Custom pass at half resolution |  |
| Watercolour | write it ourselves | Medium | One Kuwahara pass, paper grain, darker edges. | See the Susurrus case study | Hides low-resolution reflections nicely. |
| Halftone | official addon | Low | Printed dots sized by brightness. | DotScreenNode, webgpu_tsl_halftone |  |
| Dither | official addon | Low | Few colours mixed with a dot pattern. | bayerDither |  |
| ASCII | write it ourselves | Low | Builds the picture from letters. | Custom pass choosing a glyph per cell |  |

## Rich and cinematic looks

These cost more, mostly per pixel. Plan a simpler version for phones.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Photoreal | built in | Very high | Scanned textures, HDRI, cascaded shadows, AO, reflections, fog, TRAA and gentle grading. | WebGPURenderer with most of the section above | Bake what you can. |
| Stylised PBR | built in | Medium | Real light on chunky shapes with simple painted textures. | MeshStandardMaterial, coloured shadows, a LUT |  |
| HD-2D | write it ourselves | Medium | Pixel sprites in a lit 3D world with blur and bloom. | Upright planes with alphaTest, DOF, bloom, real point lights |  |
| Clay and miniature | built in | Medium | Fingerprints, soft light, shallow focus, motion at 12 steps a second. | dof(), and step the time value |  |
| Neon and synthwave | official addon | Medium | Very bright unlit lines, selective bloom, wet dark floor. | bloom() on emissive only |  |
| Hologram | write it ourselves | Low | Scrolling lines, glowing edges, small glitches. | Fresnel plus additive blending |  |
| Glass and liquid | built in | High | Bending, rainbow edges, soap colours. | transmission, dispersion, iridescence; Drei MeshTransmissionMaterial | Light it with big white softboxes on black. |
| Fake liquid glass | write it ourselves | Low | A flat plane bends the image behind using a maths-made bevel. | TSL shader, no extra passes |  |
| Metaballs and SDF | write it ourselves | High | Shapes made from distance maths that melt together. | Ray marching in TSL, or MarchingCubes | Keep them small on screen. |
| Gaussian splats | official addon | High | A real place captured as millions of soft blobs. Photoreal without polygons. | GaussianSplat (r186 on), or Spark | About 1 to 3 million on phones. The light is fixed. |

## Water

Good water is a stack of small tricks: ripples, reflection, depth colour, foam and sparkle.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Scrolling normal maps | official addon | Low | Two ripple textures slide over each other on a flat plane. | WaterMesh, Water2Mesh | webgpu_ocean works this way. It is not an ocean simulation. |
| Gerstner waves | write it ourselves | Low | Points move sideways as well as up, which sharpens the crests. | Sum about four waves in positionNode | Too steep and crests fold over. |
| FFT ocean | write it ourselves | High | Adds thousands of waves at once. The film and storm look. | Compute shaders; no official example |  |
| Ripple simulation | built in | Low | A grid where each cell averages its neighbours. Boats and drops make rings. | webgpu_compute_water |  |
| Depth colour | write it ourselves | Low | Clear at the shore, dark where deep. | Compare scene depth with water depth |  |
| Refraction | write it ourselves | Low | Bends what is under the surface. | Offset the scene image by the wave normal |  |
| Foam and shoreline | write it ourselves | Low | Foam where the depth difference is small, broken up by noise. | Depth test plus moving noise |  |
| Flow maps | write it ourselves | Low | A painted map says which way a river runs. | Cross-fade two offset copies |  |
| Caustics | write it ourselves | Medium | Dancing light on the bottom. Cheap version: project a moving cell pattern. | webgpu_caustics, Drei Caustics |  |
| Sun glitter | write it ourselves | Low | Fine ripples plus a low sun make the bright sparkling path. | Small normal detail, low roughness, light bloom |  |
| Wet ground | write it ourselves | Medium | Darker colour, lower roughness, flat normals in puddles. | Mask by noise or height |  |

## Weather, sky, fire and smoke

Most effects are flat cards and scrolling textures arranged with care.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Rain and snow | built in | Low | Stretched quads moved by compute, stopping on roofs. | webgpu_compute_particles_rain and _snow | Wrap a box of drops around the camera. |
| Lightning | write it ourselves | Low | A jagged line, two to four flickers, a flash, then late thunder. | Midpoint offsets plus bloom |  |
| Whole storms | separate library | High | Clouds, fronts, lightning and tornadoes in one library. | AllWeatherJS |  |
| Sky | official addon | Low | Realistic sky colours from the sun's position. | SkyMesh, or takram three-atmosphere |  |
| Flipbook smoke | write it ourselves | Low | Plays a pre-made simulation from a sprite sheet. | spritesheetUV() |  |
| Soft particles | official addon | Low | Fades smoke where it touches solid things, so no hard cut shows. | softParticles() |  |
| Volumetric fire | official addon | High | Really simulates the flame in a 3D grid. | webgpu_volume_fire |  |
| Curl noise | write it ourselves | Low | Makes particles swirl like fluid without simulating one. | Curl of a noise field in compute |  |
| Trails and ribbons | separate library | Low | A strip through the last few positions. | three.quarks |  |
| Explosion recipe | write it ourselves | Medium | White flash, fireball, sparks, shockwave, smoke, scorch mark, camera shake, sound. | Layer cheap pieces with good timing |  |

## Grass, trees and land

Repetition is the enemy. Vary size, colour, lean and spacing.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Instanced blades | built in | Medium | Each blade is a few triangles. False Earth draws over a million, with about 80% culled first. | InstancedMesh, or compute with indirect draw |  |
| Alpha cards | built in | Medium | Crossed pictures of grass or leaves. | alphaTest planes in chunks | Watch overdraw. |
| Wind | write it ourselves | Low | A slow sway plus a fast flutter, stronger at the tip. | Sine and noise in positionNode |  |
| Leaf glow | write it ourselves | Low | Leaves brighten when the sun is behind them. | Add light by view and sun angle |  |
| Normals pointing up | write it ourselves | Very low | Makes a field shade evenly instead of flickering. | Copy the ground normal onto the blades |  |
| Dark roots | write it ourselves | Very low | A gradient from dark base to light tip passes for shading. | Colour by blade height |  |
| Tree generators | separate library | Medium | Trees from about 50 settings. | ez-tree |  |
| Noise terrain (fBm) | write it ourselves | Low | Layers of noise, each finer and weaker. | TSL noise into height | Double by 1.99, not 2, to hide patterns. |
| Domain warping | write it ourselves | Low | Feeds noise into noise for folded, natural shapes. | f(p + h(p)) |  |
| Erosion | write it ourselves | Medium | Carves gullies so hills look old. | Compute simulation, or a filter |  |
| Splat maps | write it ourselves | Low | A painted map mixes grass, rock, sand and snow. | Blend by RGBA |  |
| Hiding tiling | write it ourselves | Low | Random offsets or patterns so textures do not visibly repeat. | Several methods with sample counts |  |
| Scattering | official addon | Low | Places plants by slope, height and noise with even spacing. | MeshSurfaceSampler |  |

## Fur, cloth and breaking things

Fake first. Simulate only what the player looks at.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Fur shells | write it ourselves | Medium | Draws the mesh many times, each slightly larger, keeping only strand dots. | Instanced layers | Gaps show at the silhouette. |
| Hair cards | write it ourselves | Medium | Textured strips with a stretched highlight. | alphaHash plus anisotropy |  |
| Cloth simulation | built in | Medium | Points joined by springs, on the GPU. | webgpu_compute_cloth |  |
| Fake cloth | write it ourselves | Very low | Sine waves on flags and capes, pinned at one edge. | positionNode with a vertex-colour mask |  |
| Fracture | separate library | Medium | Splits a model into shards at run time. | three-pinata plus Rapier |  |
| Pre-broken swap | O | Low | Break it in Blender, swap on impact, hide the swap with dust. | Hidden pieces, pooled |  |
| Boolean cuts | separate library | Medium | Cuts holes in meshes. | three-bvh-csg |  |

## Faking space

Games are film sets. Build only what the camera can see.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Interior mapping | write it ourselves | Low | Windows show full rooms that do not exist. | Ray against an imaginary box in the shader |  |
| Portals | built in | Medium | Shows another world through a doorway. | Render target or stencil; Drei MeshPortalMaterial |  |
| Layered backdrops | write it ourselves | Very low | Models near, flat cards in the middle, a painting far away. | Planes moving at different speeds |  |
| Forced perspective | write it ourselves | Very low | Shrinks distant buildings so a small set feels huge. | Keep the camera on a safe path |  |
| Panorama as backdrop and reflection | built in | Very low | One photo surrounds the scene and appears in every reflection. | Same image for background and environment | Chetan Ankola's live bubbles page uses one 3 MB panorama. |

## Everyday shader tricks

Small pieces of maths that turn up in almost every polished scene.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Fresnel | built in | Very low | Edges glow or reflect more than the centre. | pow(1 - dot(normal, view), n) |  |
| Dissolve | write it ourselves | Very low | Hides pixels where noise is below a rising value, with a glowing edge. | discard plus emissive |  |
| UV scroll | built in | Very low | Moves a texture over time: lava, energy, waterfalls. | uv().add(time) | Two speeds look better than one. |
| Vertex displacement | built in | Low | Moves points with noise. | positionNode | Update the normals too, or the light is wrong. |
| Screen distortion | built in | Low | Heat haze and shockwaves. | Bend viewportSharedTexture |  |
| Vertex animation textures | write it ourselves | Low | Saves a whole animation in an image, for crowds. | Read positions by frame | No ready-made loader found. |
| Dithered fade | built in | Very low | Fades objects with a dot pattern instead of transparency. | alphaHash, or a mask |  |
| Scan and shield | write it ourselves | Very low | A bright band moving outwards, or a glow where things touch a force field. | Distance against time; depth difference |  |

## Movement and game feel

These cost almost nothing to run and change how a game feels more than any shader.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Damping | built in | Very low | Everything eases towards its target. | MathUtils.damp(), not a fixed lerp | A fixed lerp changes with frame rate. |
| Screen shake | write it ourselves | Very low | Shake by trauma squared, and let it fade. | Smooth noise on camera rotation | Offer an off switch. |
| Hit stop | write it ourselves | Very low | Freezes for 40 to 150 ms on impact. | Scale delta time to zero |  |
| FOV kick | write it ourselves | Very low | Widens the view with speed. | camera.fov, then updateProjectionMatrix() |  |
| Squash and stretch | write it ourselves | Very low | Stretches one way and thins the other. | Keep the volume the same |  |
| Inverse kinematics | official addon | Low | Puts feet on slopes and hands on handles. | CCDIKSolver |  |
| Animation blending | built in | Low | Cross-fades between walk and run. | AnimationMixer.crossFadeTo() |  |
| Morph targets | built in | Low | Blends face shapes for talking and expressions. | morphTargetInfluences |  |

## Procedural generation

Always use a fixed seed, so the same place looks the same when you return.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Wave function collapse | write it ourselves | Loading | Fits tiles together by rules, like a self-solving jigsaw. | Your own solver plus BatchedMesh | Big maps take seconds. Mix with noise for nature. |
| L-systems | write it ourselves | Loading | Grows plants and roads from simple rewriting rules. | Build geometry from the string |  |
| City and building generators | official addon | Loading | Official examples. | webgpu_generator_city, webgpu_generator_building |  |

## Website tricks

Keep real text and links in HTML. Google says its crawler does not support WebGL.

| Technique | Where from | Helps or costs | What it does | How | Watch out |
|---|---|---|---|---|---|
| Scroll-driven camera | separate library | Low | Scrolling moves the camera along a path. | GSAP ScrollTrigger, or Drei ScrollControls | Bake heavily: visitors cannot leave the path. |
| Smooth scroll | separate library | Very low | Softens the wheel so the camera glides. | Lenis, driven by the same clock as your render loop | Two clocks make 3D drift from the page. |
| Matching HTML and 3D | write it ourselves | Low | Keeps the real image for layout, and lays a 3D plane exactly over it. | getBoundingClientRect() |  |
| Scene transitions | write it ourselves | Medium | Draws the next scene into a texture and dives through a screen or shape. | Render targets; webgpu_postprocessing_transition | Skip scenes that are out of range. |
| MSDF text | separate library | Low | Letters stay sharp at any size and accept shaders. | three-msdf-text-utils; troika on WebGL |  |
| Image distortion | write it ourselves | Low | Bends and splits images with scroll speed or the cursor. | Displace the plane and offset UVs per colour |  |
| Cursor fluid | separate library | Medium | The mouse stirs a small fluid that bends the page. | three-fluid-fx (v0.1), or a fading flow texture |  |
| Recorded film instead of live 3D | O | Very low | Plays a perfect recording that visitors drag through. | A video scrubbed by scroll or drag | What most of Chetan Ankola's public pages do. |
| Reduced motion | built in | Very low | Stops movement for people it makes ill. | prefers-reduced-motion |  |
