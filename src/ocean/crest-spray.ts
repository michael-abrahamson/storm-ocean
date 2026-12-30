import { attribute, cameraPosition, cross, Fn, hash, If, instancedArray, instanceIndex, int, smoothstep, texture, uint, uniform, uv, varying, vec2, vec3, vec4 } from 'three/tsl';
import { type InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Node, Vector2, Vector3, type WebGPURenderer } from 'three/webgpu';
import type { Weather } from '../core/weather';
import { floats } from '../image/depth';
import { airborneLight } from '../scene/night';
import { misted } from '../scene/mist';
import { createStreak } from '../scene/spray';
import { settings } from '../settings/store';
import type { SeaSurface } from './surface';
import type { Waves } from './waves';

type Vec3 = Node<'vec3'>;

export const CREST_PUFFS = 5000;
/** Crests are looked for this far around you, metres. */
const REACH = 150;

/**
 * Spray that the wind tears off breaking crests. A free puff looks at a random piece of sea near you each frame. Only where
 * new foam is breaking on a tight crest does it start, on the water itself, and then flies with the wind.
 */
export class CrestSpray {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  private readonly u = {
    delta: uniform(0), seed: uniform(0), eye: uniform(new Vector2()), wind: uniform(new Vector3()), chance: uniform(0), amount: uniform(1), shift: uniform(new Vector2()), size: uniform(500),
  };
  private readonly program;

  constructor(sea: SeaSurface) {
    const { u } = this;
    const { maps } = sea;
    const place = instancedArray(CREST_PUFFS, 'vec4');
    const motion = instancedArray(CREST_PUFFS, 'vec4');
    this.program = Fn(() => {
      const p = place.element(instanceIndex);
      const v = motion.element(instanceIndex);
      const r = (n: number) => hash(instanceIndex.add(uint(u.seed).mul(uint(6007))).add(uint(n * 91_711)));
      If(p.w.lessThan(v.w), () => {
        const moved = v.xyz.add(u.wind.sub(v.xyz).mul(hash(instanceIndex).mul(1.6).add(0.9).mul(u.delta).min(1))).sub(vec3(0, u.delta.mul(1.9), 0)).toVar();
        v.assign(vec4(moved, v.w));
        p.assign(vec4(p.xyz.add(moved.mul(u.delta)), p.w.add(u.delta)));
      }).ElseIf(r(1).lessThan(u.chance), () => {
        const angle = r(2).mul(Math.PI * 2);
        const flat = u.eye.add(vec2(angle.cos(), angle.sin()).mul(r(3).pow(0.7).mul(REACH))).toVar();
        const fresh = texture(maps.foam, flat.sub(u.shift).div(u.size)).depth(int(0)).level(int(0)).x;
        const spot = sea.placeAt(flat as unknown as Node<'vec2'>);
        const tight = spot.w;
        If(fresh.greaterThan(0.6).and(tight.lessThan(0.62)), () => {
          p.assign(vec4(spot.xyz.add(vec3(0, 0.15, 0)), 0));
          v.assign(vec4(u.wind.mul(r(4).mul(0.35).add(0.25)).add(vec3(r(5).sub(0.5).mul(2), r(6).mul(2.4).add(0.9), r(7).sub(0.5).mul(2))), r(8).mul(1.3).add(0.7)));
        });
      });
    })().compute(CREST_PUFFS);

    const at = place.toAttribute() as unknown as Node<'vec4'>;
    const going = motion.toAttribute() as unknown as Node<'vec4'>;
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    material.fog = false;
    const age = at.w.div(going.w.max(0.001)).toVar();
    const corner = attribute<'vec3'>('position', 'vec3');
    const chance = hash(instanceIndex.add(uint(311)));
    material.positionNode = Fn(() => {
      const speed = going.xyz.length().max(0.01);
      const across = cross(going.xyz, cameraPosition.sub(at.xyz)).normalize();
      const width = chance.mul(0.22).add(0.08).mul(age.mul(3).add(1)).toVar();
      const long = width.mul(2.2).add(speed.mul(0.05));
      return at.w.lessThan(going.w).select(at.xyz.add(going.xyz.div(speed).mul(corner.y.sub(0.5).mul(2).mul(long))).add(across.mul(corner.x.mul(width))), vec3(0, -10_000, 0));
    })();
    material.colorNode = varying(misted(at.xyz as unknown as Vec3, airborneLight(at.xyz as Vec3).mul(0.8) as unknown as Vec3));
    const ageHere = varying(age);
    const chanceHere = varying(chance);
    const near = varying(at.xyz.distance(cameraPosition));
    material.opacityNode = Fn(() => {
      const from = uv().sub(0.5).mul(2);
      const torn = texture(maps.pattern, uv().mul(vec2(0.12, 0.2)).add(vec2(chanceHere, chanceHere.mul(37).fract()))).depth(int(0)).level(int(1)).xy;
      const round = smoothstep(1, 0.05, from.length());
      return round.mul(torn.y.mul(1.2).add(torn.x.mul(0.6)).sub(ageHere.mul(0.25).add(0.36)).max(0)).mul(1.5).mul(smoothstep(0, 0.1, ageHere)).mul(ageHere.oneMinus().max(0).pow(1.4)).mul(smoothstep(1.5, 9, near)).mul(u.amount).clamp();
    })();
    floats(material, 0.7);
    this.mesh = new Mesh(createStreak(CREST_PUFFS), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  update(renderer: WebGPURenderer, delta: number, weather: Weather, waves: Waves, eye: Vector3): void {
    const { u } = this;
    const amount = settings.num('foam.mist');
    this.mesh.visible = amount > 0;
    if (delta <= 0 || amount <= 0) return;
    u.delta.value = delta;
    u.seed.value = (u.seed.value + 1) % 4096;
    u.eye.value.set(eye.x, eye.z);
    u.wind.value.set(weather.windX, 0, weather.windZ).multiplyScalar(weather.wind * 0.8);
    u.chance.value = Math.min(1, Math.max(0, (weather.wind - settings.num('foam.crestTear')) / 14) * settings.num('foam.sprayAmount'));
    u.amount.value = mixAmount(amount);
    u.shift.value.set(waves.foam.shiftX, waves.foam.shiftZ);
    u.size.value = waves.foam.size;
    renderer.compute(this.program);
  }
}

const mixAmount = (slider: number): number => Math.min(1, slider * 0.62);
