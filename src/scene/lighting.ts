import { cameraPosition, float, Fn, fog, mix, positionWorld, positionWorldDirection, vec3 } from 'three/tsl';
import { Color, DirectionalLight, Group, type Matrix4, type Node, type Scene, Vector3 } from 'three/webgpu';
import { RAD } from '../core/math';
import type { Weather } from '../core/weather';
import { settings } from '../settings/store';
import { airBetween, cliffMist } from './mist';
import { moon, moonFace, stars } from './moon';
import { castMoonShadow } from './moon-shade';
import { moveLamps, night, sky, skySeen } from './night';
import type { Tower } from './tower';

/** The night is shown this much brighter than daylight, as in the approved pictures. */
const NIGHT_EXPOSURE = 5;
const MOON_STRENGTH = 0.2;
const SKY_STRENGTH = 0.0118;
/** Light of one beam at its source. A white wall 400 m away is then a little brighter than one 5 m from a deck lamp. */
const BEAM_POWER = 60_000;
const FACE = 60;
/** The air is looked through this far for the sky, metres. */
const SKY_DISTANCE = 30_000;
const FLASH_ON_THE_SEA = 0.03;
const LEAN = 38 * RAD;
const turn = new Vector3();
const DAY_SKY = 0.4;
/** Slider value at which corners are exactly as dark as they were baked. */
const CORNERS = 0.6;
const SHADOW_REACH = 15;
/** The eye takes light of this colour, in kelvin, as white. */
const EYE_WHITE = 4500;
const colour = new Color();

/** Sets all light from the sliders and the weather: even grey daylight, or the storm night. */
export class Lighting {
  readonly group = new Group();
  exposure = 1;
  readonly sun = new DirectionalLight(0xffffff, 2);

  constructor(scene: Scene) {
    this.group.add(this.sun, this.sun.target);
    // Only the boat throws and catches this shadow, so the picture covers just the boat.
    const { shadow } = this.sun;
    shadow.mapSize.setScalar(settings.num('quality.shadowSize'));
    Object.assign(shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 60, far: 140 });
    shadow.normalBias = 0.03;
    const to = positionWorld.sub(cameraPosition).toVar();
    const distance = to.length().max(0.01).toVar() as unknown as Node<'float'>;
    const air = airBetween(to.div(distance) as unknown as Node<'vec3'>, distance).toVar();
    scene.fogNode = fog(air.xyz as unknown as Node<'vec3'>, air.w.oneMinus().mul(cliffMist(positionWorld as unknown as Node<'vec3'>, distance).oneMinus()).oneMinus() as unknown as Node<'float'>);
    scene.backgroundNode = Fn(() => {
      const way = positionWorldDirection.normalize().toVar() as unknown as Node<'vec3'>;
      const up = vec3(way.x, way.y.max(0), way.z) as unknown as Node<'vec3'>;
      const seen = skySeen(up, 0).toVar();
      const colour = seen.xyz.add(moonFace(way).add(stars(way)).mul(seen.w).mul(night.day.oneMinus())).toVar();
      const before = airBetween(up, float(SKY_DISTANCE) as unknown as Node<'float'>).toVar();
      return mix(colour, before.xyz, before.w);
    })();
  }

  update(weather: Weather, boat: Matrix4, tower: Tower): void {
    const day = settings.bool('image.greyDaylight');
    night.day.value = day ? 1 : 0;
    const bearing = settings.num('moon.bearing') * RAD;
    const height = settings.num('moon.height') * RAD;
    night.moonWay.value.set(Math.sin(bearing) * Math.cos(height), Math.sin(height), -Math.cos(bearing) * Math.cos(height));
    castMoonShadow(night.moonWay.value);
    night.corners.value = settings.num('image.cornerShade') / CORNERS;
    const moonlight = settings.num('moon.strength') * MOON_STRENGTH;
    kelvin(settings.num('moon.kelvin'), night.moon.value);
    this.sun.color.setRGB(night.moon.value.x, night.moon.value.y, night.moon.value.z);
    night.moon.value.multiplyScalar(moonlight);
    this.sun.intensity = day ? 3.4 : moonlight * Math.PI;
    if (day) {
      this.sun.color.set(0xffffff);
      this.sun.position.set(-75, 42, 50);
    } else this.sun.position.copy(night.moonWay.value).multiplyScalar(100);
    night.sunWay.value.copy(this.sun.position).normalize();
    night.sun.value.set(this.sun.color.r, this.sun.color.g, this.sun.color.b).multiplyScalar(this.sun.intensity / Math.PI);
    this.sun.target.position.setFromMatrixPosition(boat);
    this.sun.position.copy(night.sunWay.value).multiplyScalar(100).add(this.sun.target.position);
    const skyLight = settings.num('moon.skyLight') * (0.55 + 0.45 * (1 - weather.squallHere));
    night.skyLevel.value = skyLight;
    if (day) night.sky.value.setScalar(DAY_SKY);
    else night.sky.value.set(0.97, 1.04, 1.09).multiplyScalar(SKY_STRENGTH * skyLight);
    // Lightning lights the sea and the boat a little, from the whole sky.
    night.sky.value.addScalar(day ? 0 : weather.flash * FLASH_ON_THE_SEA * Math.max(1, 2600 / Math.max(1000, weather.strike.distance)));
    sky.flash.value = day ? 0 : weather.flash;
    night.cloudShade.value = settings.num('clouds.shadow');
    night.shadowDark.value = settings.num('moon.shadowDark');
    moon.size.value = Math.cos((settings.num('moon.size') / 2) * RAD);
    moon.bright.value = settings.num('moon.discBrightness') * FACE;
    moon.stars.value = settings.num('moon.stars');
    // The north of the moon leans to the right when it goes down in the west.
    turn.set(0, 1, 0).addScaledVector(night.moonWay.value, -night.moonWay.value.y).normalize();
    moon.side.value.crossVectors(night.moonWay.value, turn);
    moon.up.value.copy(turn).multiplyScalar(Math.cos(LEAN)).addScaledVector(moon.side.value, Math.sin(LEAN));
    moon.side.value.crossVectors(night.moonWay.value, moon.up.value);
    // Daylight is for judging shapes, so the air is four times clearer.
    night.haze.value = 3.912 / (weather.visibility * (day ? 4 : 1));

    kelvin(settings.num('boatLook.lampKelvin'), night.lampColour.value);
    night.lampPower.value = settings.num('boatLook.lampPower') * (day ? 0 : 1);
    night.signalPower.value = settings.num('boatLook.navLights') * (day ? 0 : 1);
    moveLamps(boat);
    kelvin(settings.num('lighthouse.kelvin'), night.beamColour.value);
    night.tower.value.copy(tower.lamp);
    night.beam.value.set(tower.angle, tower.step, tower.count, day ? 0 : settings.num('lighthouse.beamStrength') * BEAM_POWER);
    night.beamHalf.value = (settings.num('lighthouse.beamWidth') / 2) * RAD;
    this.exposure = settings.num('image.exposure') * (day ? 1 : NIGHT_EXPOSURE);
  }
}

/** Colour of a glowing body as the eye sees it at night, scaled so its strongest part is 1. */
function kelvin(degrees: number, out: Vector3): void {
  glow(EYE_WHITE);
  const { r, g, b } = colour;
  glow(degrees);
  out.set(colour.r / r, colour.g / g, colour.b / b);
  out.divideScalar(Math.max(out.x, out.y, out.z));
}

function glow(degrees: number): void {
  const t = degrees / 100;
  const red = t <= 66 ? 255 : 329.7 * (t - 60) ** -0.1332;
  const green = t <= 66 ? 99.47 * Math.log(t) - 161.12 : 288.12 * (t - 60) ** -0.0755;
  const blue = t >= 66 ? 255 : t <= 19 ? 0 : 138.52 * Math.log(t - 10) - 305.04;
  colour.setRGB(Math.min(1, red / 255), Math.min(1, green / 255), Math.min(1, Math.max(0, blue / 255)), 'srgb');
}
