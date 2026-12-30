import { attribute, cameraWorldMatrix, float, Fn, mix, mx_noise_float, smoothstep, uniform, uv, varying, vec3, vec4 } from 'three/tsl';
import { DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, MeshBasicNodeMaterial, type Node, Vector3 } from 'three/webgpu';
import { floats } from '../image/depth';
import { airborneLight } from './night';
import { createStreak } from './spray';

const PUFFS = 64;
const LIFE = 3.2;
const RISE = 2.4;
/** Top of the exhaust pipe on the boat. */
export const FUNNEL = new Vector3(-7.08, 7.95, 1.55);

/** Thin exhaust smoke that the wind tears away. A fixed set of puffs is used again and again. */
export class Smoke {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicNodeMaterial>;
  private readonly amount = uniform(0.5);
  private readonly place = new InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
  private readonly speed = new Float32Array(PUFFS * 3);
  private readonly age = new Float32Array(PUFFS).fill(LIFE);
  private next = 0;
  private wait = 0;

  constructor() {
    const geometry = createStreak(PUFFS);
    this.place.setUsage(DynamicDrawUsage);
    geometry.setAttribute('puff', this.place);
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const puff = attribute<'vec4'>('puff', 'vec4');
    const age = puff.w;
    const corner = attribute<'vec3'>('position', 'vec3');
    const size = mix(float(0.16), 2.1, age.sqrt());
    const across = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz as unknown as Node<'vec3'>;
    const up = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz as unknown as Node<'vec3'>;
    material.positionNode = puff.xyz.add(across.mul(corner.x.mul(size))).add(up.mul(corner.y.sub(0.5).mul(2).mul(size)));
    material.colorNode = varying(airborneLight(puff.xyz as unknown as Node<'vec3'>)).mul(vec3(0.2, 0.195, 0.19));
    material.opacityNode = Fn(() => {
      const at = uv().sub(0.5).mul(2).toVar();
      const round = smoothstep(1, 0.1, at.length());
      const torn = mx_noise_float(vec3(at.mul(1.7), age.mul(3).add(puff.x.mul(0.2)))).mul(0.5).add(0.5);
      return round.mul(torn).mul(age.oneMinus().pow(2)).mul(smoothstep(0, 0.04, age)).mul(this.amount).mul(0.55);
    })();
    floats(material, 0.5);
    this.mesh = new Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  update(delta: number, from: Vector3, wind: Vector3, boat: Vector3, throttle: number, amount: number): void {
    this.amount.value = amount * (0.5 + 0.8 * throttle);
    this.mesh.visible = amount > 0;
    this.wait -= delta;
    const list = this.place.array as Float32Array;
    for (let i = 0; i < PUFFS; i++) {
      if (this.age[i] >= LIFE) continue;
      this.age[i] += delta;
      const hold = Math.min(1, delta * 2.5);
      for (let k = 0; k < 3; k++) {
        this.speed[i * 3 + k] += (wind.getComponent(k) * 0.75 + (k === 1 ? 0.4 : 0) - this.speed[i * 3 + k]) * hold;
        list[i * 4 + k] += this.speed[i * 3 + k] * delta;
      }
      list[i * 4 + 3] = Math.min(1, this.age[i] / LIFE);
    }
    if (this.wait <= 0 && delta > 0) {
      this.wait = LIFE / PUFFS;
      const i = (this.next = (this.next + 1) % PUFFS);
      this.age[i] = 0;
      from.toArray(list, i * 4);
      list[i * 4 + 3] = 0;
      boat.toArray(this.speed, i * 3);
      this.speed[i * 3 + 1] += RISE;
    }
    this.place.needsUpdate = true;
  }

  clear(): void {
    this.age.fill(LIFE);
    for (let i = 0; i < PUFFS; i++) (this.place.array as Float32Array)[i * 4 + 3] = 1;
  }
}
