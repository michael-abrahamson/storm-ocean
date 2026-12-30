import { Group, GPUTimer, type Material, Mesh, type Object3D, Quaternion, Scene, Vector3, type WebGPURenderer } from 'three/webgpu';
import { BoatBody } from './boat/body';
import { holdCourse } from './boat/autopilot';
import { Controls } from './boat/controls';
import { OPENING_START } from './camera/opening';
import { CameraRig, type View } from './camera/rig';
import { Clock } from './core/clock';
import { EventBus, type StormEvents } from './core/events';
import { cameraCut, isMesh, LodObject } from './core/lod';
import { clamp, RAD } from './core/math';
import { TOOLS } from './core/release';
import { SIGHT, Weather } from './core/weather';
import { Picture } from './image/picture';
import { CrestSpray } from './ocean/crest-spray';
import { SeaSurface } from './ocean/surface';
import { Water } from './ocean/water';
import { Waves } from './ocean/waves';
import { Birds } from './scene/birds';
import { boatGlass, glassDrops } from './scene/boat-glass';
import { boatLights } from './scene/boat-lights';
import { boatBefore, moves } from './scene/boat-moves';
import { boatDepth, boatPaint, look, setHullColour } from './scene/boat-paint';
import type { BoatPictures } from './scene/boat-pictures';
import { air, createBeams } from './scene/beams';
import { Clouds } from './scene/clouds';
import type { CoastData } from './scene/coast';
import { CliffFoot } from './scene/foot';
import { Land } from './scene/land';
import { land, landPaint, lanternLight, lensGlow, towerGlass, towerPaint } from './scene/land-paint';
import { Lighting } from './scene/lighting';
import { Lightning } from './scene/lightning';
import { Mirror } from './scene/mirror';
import { firstGeometry, type Models } from './scene/models';
import { mist, useMist } from './scene/mist';
import { night } from './scene/night';
import { DeckSplashes, Rain, SeaSplashes } from './scene/rain';
import { DeckWaterView } from './scene/deck-water-view';
import { moveGusts } from './scene/gust-map';
import { HullSpray } from './scene/hull-spray';
import { FUNNEL, Smoke } from './scene/smoke';
import { Spray } from './scene/spray';
import { Surf } from './scene/surf';
import { map } from './scene/terrain';
import { Tower } from './scene/tower';
import { settings } from './settings/store';
import { type Hearing, Sound } from './sound/sound';
import type { PerfData } from './tools/perf-types';

/** The sea clock starts here, because the biggest wave of the first minute then arrives with the reveal. */
/** Pull of the engine in the opening, against the wind of the thunderstorm. 1 is full throttle at engine power 1. */
const OPENING_THROTTLE = 1.65;
const OPENING_SPEED = 4;
/** The big wave of the opening waits for no one, so a stronger engine must not bring the boat there sooner. */
const openingThrottle = () => Math.min(1, OPENING_THROTTLE / Math.max(0.1, settings.num('boat.enginePower')));
/** Light that falling rain and mist take from a strike. */
const FLASH_IN_THE_RAIN = 0.05;
const CURRENT_SECONDS = 20;
const AFTER_LOSS_SECONDS = 4;
const WAKE_ASTERN = 15;
/** Views 0 to 6. */
const VIEWS = 7;
/** Inside the wheelhouse the camera stays dry. */
const WHEELHOUSE = 6;

/** The whole scene. Owns every part and the order they run in each frame. */
export class World {
  readonly scene = new Scene();
  /** Light of lamps and beams in the mist. Drawn small, then enlarged. */
  private readonly air = new Scene();
  /** Everything that flies in the air. It is drawn on its own, over the smoothed scene. */
  readonly drops = new Scene();
  readonly picture: Picture;
  readonly clock = new Clock();
  readonly events = new EventBus<StormEvents>();
  readonly weather = new Weather();
  readonly waves: Waves;
  readonly body: BoatBody;
  readonly rig: CameraRig;
  readonly controls: Controls;
  readonly sound: Sound;
  private readonly hearing: Hearing;
  /** 0 clear to 1 black. Used when a visit ends. */
  darkness = 1;

  private readonly boat = new Group();
  private readonly boatLod: LodObject;
  private readonly rock: LodObject;
  private readonly sea: SeaSurface;
  private readonly water: Water;
  readonly mirror: Mirror;
  private readonly land: Land;
  private readonly tower: Tower;
  private readonly foot: CliffFoot;
  private readonly spray: Spray;
  private readonly hullSpray = new HullSpray();
  private readonly deckWater: DeckWaterView;
  private readonly surf: Surf;
  private readonly crests: CrestSpray;
  private readonly clouds: Clouds;
  private readonly rain: Rain;
  private readonly boatRain: Rain;
  private readonly splashes: DeckSplashes;
  private readonly seaSplashes: SeaSplashes;
  private readonly lightning = new Lightning();
  private strikes = 0;
  private readonly smoke = new Smoke();
  private readonly birds: Birds;
  private readonly lighting: Lighting;
  private readonly timer: GPUTimer;
  private timing = false;
  private gpuMs = -1;
  private lostFor = -1;
  /** How much water still runs off the boat, 0 to 1. */
  private soaked = 0;

  private readonly boatPlace = new Vector3();
  private readonly boatTurn = new Quaternion();
  private readonly forward = new Vector3(1, 0, 0);
  private readonly right = new Vector3(1, 0, 0);
  private readonly wind = new Vector3();
  private readonly at = new Vector3();
  private readonly size = new Vector3();

  constructor(private readonly renderer: WebGPURenderer, models: Models, pictures: BoatPictures, coast: CoastData) {
    this.waves = new Waves(renderer);
    this.clouds = new Clouds(renderer);
    useMist(this.waves.maps);
    this.rain = new Rain(this.waves.maps, 'you');
    this.boatRain = new Rain(this.waves.maps, 'boat');
    this.sea = new SeaSurface(this.waves.maps);
    this.body = new BoatBody(this.waves, this.weather, this.events);
    this.rig = new CameraRig(this.waves, this.weather);
    this.sound = new Sound(this.events, this.waves);
    this.hearing = { time: 0, delta: 0, silent: false, place: 0, eye: this.rig.camera.position, ahead: new Vector3(), up: new Vector3(), right: this.right, boat: this.boatPlace, turn: this.boatTurn, weather: this.weather, body: this.body, thrown: 0, gulls: 0 };
    this.controls = new Controls(this.body);
    this.spray = new Spray(this.waves.maps.pattern);
    this.deckWater = new DeckWaterView(this.body.deck, this.waves.maps.pattern);
    this.boat.add(this.deckWater.mesh);
    this.surf = new Surf(this.waves, this.spray, this.events);
    const { maps } = this.waves;
    const plain = landPaint(coast, maps, false);

    this.lighting = new Lighting(this.scene);
    dress(models.boat, { solid: boatPaint(pictures, this.lighting.sun), glass: boatGlass(), lamps: boatLights(pictures) });
    this.splashes = new DeckSplashes(models.boat[1]);
    this.seaSplashes = new SeaSplashes(this.sea);
    const depth = boatDepth();
    for (const level of models.boat) {
      const solidPart = level.children.find((child) => child.name === 'solid');
      if (!solidPart || !isMesh(solidPart)) throw new Error('The boat model has no solid part.');
      const first = new Mesh(solidPart.geometry, depth);
      first.name = 'depth';
      first.renderOrder = -1;
      first.castShadow = true;
      level.add(first);
    }
    renderer.shadowMap.enabled = true;
    this.boatLod = new LodObject(models.boat);
    this.boat.add(this.boatLod.group);
    this.land = new Land(coast, landPaint(coast, maps, true), plain);
    this.tower = new Tower(models.tower, { solid: towerPaint(coast, maps), glass: towerGlass() });
    dress(models.rock, { solid: plain });
    this.rock = new LodObject(models.rock);
    const reef = map.reefs[0];
    this.rock.group.position.set(reef.pos[0], reef.top - 1.5, -reef.pos[1]);
    this.foot = new CliffFoot(firstGeometry(models.rock[2]), plain);
    this.birds = new Birds({ gull: models.gull.map(firstGeometry), fulmar: models.fulmar.map(firstGeometry), sitting: models.sitting.map(firstGeometry) }, coast, this.waves);
    this.mirror = new Mirror(this.sea, this.boatLod.lightest, [...this.land.lightest, this.tower.lod.lightest, this.rock.lightest]);
    this.water = new Water(this.sea, this.mirror.picture);
    this.crests = new CrestSpray(this.sea);
    // Drawn after everything solid, so hidden water costs nothing.
    this.sea.mesh.renderOrder = 1;
    renderer.setClearColor(0, 0);
    this.picture = new Picture(renderer);
    this.timer = new GPUTimer(renderer);

    this.air.add(createBeams(maps));
    this.scene.add(this.sea.mesh, this.land.group, this.tower.group, this.rock.group, this.foot.group, this.boat, this.birds.group, this.lighting.group);
    this.drops.add(this.lightning.group, this.rain.mesh, this.boatRain.mesh, this.splashes.mesh, this.seaSplashes.mesh, this.spray.mesh, this.crests.mesh, this.smoke.mesh);
    this.drops.fogNode = this.scene.fogNode;
    this.events.on('slam', (e) => this.onSlam(e));
    this.events.on('hit', (e) => this.rig.knock(clamp(e.speed / 4, 0.2, 1)));
    this.events.on('lost', () => { this.lostFor = 0; });
    this.restart();
  }

  /**
   * Builds all shaders and sends every shape to the card, also of what the opening does not show.
   * Otherwise the picture would stop for a moment when something is seen for the first time. Call once, before the first frame.
   */
  async prepare(progress: (done: number, total: number) => void = () => {}): Promise<void> {
    const { camera } = this.rig;
    const changed: { thing: Object3D; visible: boolean; culled: boolean }[] = [];
    for (const scene of [this.scene, this.air, this.drops]) scene.traverse((thing) => {
      if (thing.visible && !thing.frustumCulled) return;
      changed.push({ thing, visible: thing.visible, culled: thing.frustumCulled });
      thing.visible = true;
      thing.frustumCulled = false;
    });
    const total = VIEWS + 2;
    const { queue } = (this.renderer.backend as unknown as { device: GPUDevice }).device;
    progress(0, total);
    await this.picture.prepare(this.scene, this.air, this.drops, camera);
    this.picture.render(this.scene, this.air, this.drops, camera, this.lighting.exposure, 1 / 60);
    for (const { thing, visible, culled } of changed) { thing.visible = visible; thing.frustumCulled = culled; }
    progress(1, total);
    for (let view = 0; view < VIEWS; view++) {
      this.show(view as View);
      for (let i = 0; i < 3; i++) this.frame(1 / 60);
      progress(view + 2, total);
      await queue.onSubmittedWorkDone();
    }
    this.restart();
    // The eye must not stay used to the pictures above.
    this.picture.forget();
    for (let i = 0; i < 3; i++) this.frame(1 / 60);
    await queue.onSubmittedWorkDone();
    this.restart();
    progress(total, total);
  }

  /** Back to the first second of the opening. */
  restart(): void {
    this.lostFor = -1;
    this.clock.reset(OPENING_START.sea);
    this.weather.x = OPENING_START.x;
    this.weather.z = OPENING_START.z;
    this.weather.reset();
    this.strikes = this.weather.strikes;
    this.weather.update(this.clock.time, 0);
    this.setWaves();
    this.surf.reset();
    this.rig.startOpening();
    cameraCut.now = true;
    this.body.helm.throttle = openingThrottle();
    this.body.helm.rudder = 0;
    this.body.place(OPENING_START.x, OPENING_START.z, 268 * RAD, this.clock.time, OPENING_SPEED);
    this.controls.touched = false;
    this.smoke.clear();
    this.soaked = 0;
    this.waves.warm(this.clock.time, this.body.position.x, this.body.position.z, this.weather);
  }

  show(view: View): void {
    cameraCut.now = true;
    this.rig.show(view);
  }

  /** Runs one drawn frame. No objects are created in here. */
  frame(realSeconds: number): void {
    const { clock, weather, body, rig } = this;
    const frozen = settings.bool('quality.freeze');
    // The current sets in slowly once you have the wheel.
    this.waves.currentShare = rig.view === 'opening' ? 0 : Math.min(1, this.waves.currentShare + realSeconds / CURRENT_SECONDS);
    weather.x = body.position.x;
    weather.z = body.position.z;
    weather.update(clock.time, frozen ? 0 : Math.min(realSeconds, 0.1));
    this.setWaves();
    this.physicsMs = 0;
    clock.advance(realSeconds, frozen, this.step);
    this.waves.prepare(clock.time);

    body.blended(clock.blend, this.boatPlace, this.boatTurn);
    this.boat.position.copy(this.boatPlace);
    this.boat.quaternion.copy(this.boatTurn);
    this.forward.set(1, 0, 0).applyQuaternion(this.boatTurn);
    const time = clock.drawTime;
    const { delta } = clock;
    if (rig.update(time, delta, this.boatPlace, this.forward, this.boatTurn)) this.events.emit('handover', {});

    const { camera } = rig;
    const eye = camera.position;
    this.sea.update(camera, settings.num('quality.seaRings'), settings.num('sea.choppiness'));
    moveGusts(weather);
    this.moveMist(delta);
    this.water.update(time, weather, this.waves, eye);
    this.land.update(camera, delta);
    this.dressLand(time);
    this.tower.update(time, delta, camera);
    this.foot.update(camera);
    this.boatLod.update(eye.distanceTo(this.boatPlace), settings.num('boatLook.lodNear'), settings.num('boatLook.lodFar'), delta);
    this.rock.update(eye.distanceTo(this.rock.group.position), 70, 200, delta);
    if (cameraCut.now) this.picture.cut = true;
    cameraCut.now = false;
    this.birds.update(time, delta, this.boatPlace, this.forward, eye, weather);
    if (delta > 0) this.surf.update(time, delta, eye, weather);
    this.hullSpray.update(body, time, delta, this.spray);
    this.deckWater.update(time);
    this.rain.update(weather, delta);
    this.boatRain.update(weather, delta);
    this.boat.updateMatrixWorld(true);
    this.lighting.update(weather, this.boat.matrixWorld, this.tower);
    this.splashes.update(time, weather, this.boat.matrixWorld);
    this.seaSplashes.update(time, weather);
    this.lightning.update(weather);
    this.picture.wetLens(rig.view === WHEELHOUSE ? 0 : weather.thunderstorm * settings.num('camera.lensDrops'), delta);
    this.clouds.update(time, delta, weather, eye);
    if (weather.strikes !== this.strikes) {
      this.strikes = weather.strikes;
      this.events.emit('lightning', weather.strike);
    }
    this.dressBoat(time, delta);
    this.hear(time, delta, frozen);
    this.fade(delta);
    this.draw(time, delta);
  }

  physicsMs = 0;

  /** Tells the sound where you are and what happened. */
  private hear(time: number, delta: number, silent: boolean): void {
    const { hearing, rig } = this;
    const { matrixWorld } = rig.camera;
    hearing.time = time;
    hearing.delta = delta;
    hearing.silent = silent;
    hearing.place = rig.ears;
    this.right.setFromMatrixColumn(matrixWorld, 0);
    hearing.up.setFromMatrixColumn(matrixWorld, 1);
    hearing.ahead.setFromMatrixColumn(matrixWorld, 2).negate();
    hearing.thrown = this.hullSpray.thrown;
    hearing.gulls = this.birds.gullsShown;
    this.sound.update(hearing);
  }

  fill(data: PerfData, cpuMs: number): void {
    const { info } = this.renderer;
    data.cpuMs = cpuMs;
    data.physicsMs = this.physicsMs;
    data.gpuMs = this.gpuMs < 0 ? -1 : this.gpuMs + Math.max(0, this.waves.maps.gpuMs);
    data.drawCalls = info.render.drawCalls;
    data.triangles = info.render.triangles;
    data.particles = this.spray.live + this.rain.drops + this.boatRain.drops;
    data.particlesMax = settings.num('quality.sprayMax') + this.rain.capacity + this.boatRain.capacity;
    data.pooled = this.sea.tilesUsed + this.birds.shown + this.sound.playing;
    data.pooledMax = this.sea.tilesMax + this.birds.capacity + this.sound.capacity;
    data.lodBoat = this.boatLod.level;
    data.lodTower = this.tower.lod.level;
    data.lodCliff0 = this.land.counts[0];
    data.lodCliff1 = this.land.counts[1];
    data.lodCliff2 = this.land.counts[2];
    data.geometries = info.memory.geometries;
    data.textures = info.memory.textures;
    data.gpuBytes = info.memory.total;
    data.width = this.renderer.domElement.width;
    data.height = this.renderer.domElement.height;
    data.sounds = this.sound.playing;
  }

  private readonly step = (time: number): void => {
    const start = performance.now();
    const dt = 1 / 120;
    if (this.rig.view === 'opening') holdCourse(this.body, this.rig.frame.course, openingThrottle(), dt);
    else this.controls.steer(dt);
    this.body.update(time, dt);
    this.physicsMs += performance.now() - start;
  };

  /** Water, wipers, loose wires and smoke of the boat. */
  private dressBoat(time: number, delta: number): void {
    const { weather } = this;
    this.soaked *= Math.exp(-delta / (settings.num('boatLook.dryTime') / 2.5));
    this.soaked = Math.min(1, Math.max(this.soaked, clamp(this.body.deck.volume / 4, 0, 1)) + this.hullSpray.thrown * delta * 1.5);
    look.soaked.value = this.soaked;
    look.time.value = moves.time.value = time;
    look.rain.value = weather.rain;
    look.rust.value = settings.num('boatLook.rust');
    look.chips.value = settings.num('boatLook.chips');
    look.salt.value = settings.num('boatLook.salt');
    look.wet.value = settings.num('boatLook.wetness');
    look.cabin.value = (settings.num('boatLook.wheelhouseGlow') / 0.4) * (1 - night.day.value);
    setHullColour(settings.str('boatLook.hullColour'));
    glassDrops.value = settings.num('boatLook.glassDrops');
    moves.wiper.value = settings.num('boatLook.wiperSpeed') * (Math.PI / 60);
    moves.swing.value = settings.num('boatLook.ropeSwing') * Math.min(1.5, weather.wind / 25);
    this.at.copy(FUNNEL).applyMatrix4(this.boat.matrixWorld);
    this.wind.set(weather.windX * weather.wind, 0, weather.windZ * weather.wind);
    this.smoke.update(delta, this.at, this.wind, this.body.velocity, Math.abs(this.body.engine.drive), settings.num('boatLook.smoke'));
  }

  private dressLand(time: number): void {
    land.time.value = time;
    land.rain.value = this.weather.rain;
    land.size.value = settings.num('cliff.textureSize');
    land.bright.value = settings.num('cliff.brightness');
    land.wetTo.value = settings.num('cliff.wetHeight');
    land.weedTo.value = settings.num('cliff.weedHeight');
    land.grass.value = settings.num('cliff.grass');
    land.relief.value = settings.num('cliff.displacement');
    land.runoff.value = Math.max(0.1, settings.num('cliff.runoff'));
    air.time.value = time;
    air.frame.value = (air.frame.value + 1) % 64;
    air.rain.value = this.weather.rain;
    air.windX.value = this.weather.windX * this.weather.wind * 0.5;
    air.windZ.value = this.weather.windZ * this.weather.wind * 0.5;
    air.scatter.value = settings.num('rain.mistScatter');
    air.glow.value = settings.num('lighthouse.airGlow');
    // The slider counts steps for all beams together.
    air.steps.value = Math.max(2, Math.round(settings.num('lighthouse.beamSteps') / 2));
    lensGlow.value = settings.num('lighthouse.lensGlow');
    lanternLight.value = settings.num('lighthouse.lanternLight') * 5;
  }

  /** Mist, and the squall that comes over the sea. */
  private moveMist(delta: number): void {
    const { weather } = this;
    // Daylight is for judging shapes, so the air is four times clearer.
    const clear = settings.bool('image.greyDaylight') ? 0.25 : 1;
    const { squall } = weather;
    mist.thick.value = (SIGHT / weather.clearVisibility) * clear;
    mist.top.value = settings.num('rain.mistHeight');
    mist.patches.value = settings.num('rain.mistPatches');
    mist.moved.value.x = (mist.moved.value.x + weather.windX * weather.meanWind * 0.6 * delta) % 1e6;
    mist.moved.value.y = (mist.moved.value.y + weather.windZ * weather.meanWind * 0.6 * delta) % 1e6;
    mist.squall.value.set(weather.runX, weather.runZ, squall.front, squall.length);
    mist.side.value = squall.side;
    mist.rain.value = (SIGHT / settings.num('rain.squallVisibility')) * squall.power * squall.size * squall.thick * clear;
    night.moonRain.value = this.moonInRain();
    mist.strike.value.set(weather.strike.x, weather.strike.y * 0.4, weather.strike.z, weather.flash * FLASH_IN_THE_RAIN * (2600 / Math.max(1500, weather.strike.distance)));
    mist.curtain.value = settings.num('rain.curtain');
    mist.cloudBase.value = settings.num('clouds.base');
    mist.surf.value = clamp(weather.waveHeight / 10, 0, 1.5);
  }

  /** Share of the moonlight that is left after its way through the rain of the squall to the boat. */
  private moonInRain(): number {
    const { weather } = this;
    const { squall, runX, runZ } = weather;
    if (mist.rain.value <= 0) return 1;
    const way = night.moonWay.value;
    const along = way.x * runX + way.z * runZ || 1e-4;
    const start = weather.x * runX + weather.z * runZ - squall.front;
    const a = -start / along;
    const b = (-squall.length - start) / along;
    const aside = way.z * runX - way.x * runZ;
    const room = weather.z * runX - weather.x * runZ - squall.side;
    const end = Math.min(settings.num('clouds.base') / Math.max(way.y, 0.05), aside < 0 ? room / -aside : Infinity, Math.max(a, b));
    return Math.exp(-Math.max(0, end - Math.max(0, Math.min(a, b))) * mist.rain.value * 0.7);
  }

  private setWaves(): void {
    this.waves.setHeights(this.weather.waveHeight, settings.num('sea.swellHeight'));
  }

  private fade(delta: number): void {
    if (this.lostFor >= 0) {
      this.lostFor += delta;
      this.darkness = clamp(this.lostFor / (AFTER_LOSS_SECONDS * 0.7), 0, 1);
      if (this.lostFor > AFTER_LOSS_SECONDS) this.restart();
    } else this.darkness = Math.max(0, this.darkness - delta / 2.5);
  }

  private draw(time: number, delta: number): void {
    this.wind.set(this.weather.windX * this.weather.wind, 0, this.weather.windZ * this.weather.wind);
    const { camera } = this.rig;
    this.stirWater();
    this.waves.draw(time, delta, camera.position.x, camera.position.z, this.weather);
    const measure = TOOLS && !this.timing;
    if (measure) this.timer.begin();
    this.spray.update(this.renderer, time, delta, this.wind, settings.num('quality.sprayMax'));
    this.crests.update(this.renderer, delta, this.weather, this.waves, camera.position);
    if (night.day.value === 0) this.mirror.render(this.renderer, camera, this.boat.matrixWorld);
    this.picture.render(this.scene, this.air, this.drops, camera, this.lighting.exposure, delta);
    boatBefore.value.copy(this.boat.matrixWorld);
    if (measure) void this.readTimer();
  }

  /** Tells the sea where the hull is, so it can make the bow wave, the wake and the propeller wash. */
  private stirWater(): void {
    const { wake } = this.waves;
    const { body } = this;
    this.at.copy(this.boatPlace).sub(body.carried(this.size));
    wake.boatX = this.at.x;
    wake.boatZ = this.at.z;
    // More room behind the boat than in front of it.
    wake.x = this.at.x - this.forward.x * WAKE_ASTERN;
    wake.z = this.at.z - this.forward.z * WAKE_ASTERN;
    wake.toBoat.copy(this.boat.matrixWorld).invert();
    wake.speed = Math.abs(body.waterSpeed);
    wake.wash = clamp(Math.abs(body.engine.thrust) / 70_000, 0, 1.2);
    wake.strength = settings.num('boat.wake');
  }

  /** The answer comes back a few frames later. One measurement runs at a time. */
  private async readTimer(): Promise<void> {
    this.timing = true;
    try {
      const result = await this.timer.end();
      this.gpuMs = result ? result.delta : -1;
    } finally {
      this.timing = false;
    }
  }

  private onSlam({ force }: StormEvents['slam']): void {
    const strength = clamp(force / 0.3, 0.15, 1);
    this.rig.knock(strength * 0.7);
    this.body.deck.splash(1.6 * strength);
  }
}

/** Gives every part of a model the plain material for its job. */
function dress(levels: readonly Group[], materials: Record<string, Material>): void {
  for (const level of levels) level.traverse((child) => { if (isMesh(child)) child.material = materials[child.name] ?? materials.solid; });
}
