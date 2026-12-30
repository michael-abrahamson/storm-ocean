import { attribute, cameraPosition, Fn, fract, If, int, mix, positionWorld, smoothstep, texture, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, InterleavedBuffer, InterleavedBufferAttribute, Mesh, MeshBasicNodeMaterial, type Node, Sphere, Vector3 } from 'three/webgpu';
import { DECK_CELLS, DECK_NUMBERS, type DeckWater } from '../boat/deck-water';
import { besideHull, DECK } from '../boat/shape';
import { beamStrength, forLamps, moonGap, night, skyColour } from './night';

type Vec3 = Node<'vec3'>;
type Vec2 = Node<'vec2'>;
type Num = Node<'float'>;

/** Seconds before the foam pattern jumps back while a second copy hides it. */
const FLOW_TIME = 0.9;

/** Draws the water that runs over the deck. It lies in the boat's own space and is a child of the boat. */
export class DeckWaterView {
  readonly mesh: Mesh<BufferGeometry, MeshBasicNodeMaterial>;
  private readonly numbers: InterleavedBuffer;
  private readonly time = uniform(0);

  constructor(private readonly water: DeckWater, pattern: Parameters<typeof texture>[0]) {
    const { nx, nz, cell, x0, z0 } = DECK;
    const geometry = new BufferGeometry();
    const place = new Float32Array(DECK_CELLS * 3);
    const index: number[] = [];
    for (let i = 0, c = 0; i < nx; i++) for (let k = 0; k < nz; k++, c++) {
      place[c * 3] = x0 + (i + 0.5) * cell;
      place[c * 3 + 2] = z0 + (k + 0.5) * cell;
      if (i < nx - 1 && k < nz - 1) index.push(c, c + 1, c + nz, c + 1, c + nz + 1, c + nz);
    }
    geometry.setAttribute('position', new BufferAttribute(place, 3));
    this.numbers = new InterleavedBuffer(water.shown, DECK_NUMBERS);
    this.numbers.setUsage(DynamicDrawUsage);
    geometry.setAttribute('water', new InterleavedBufferAttribute(this.numbers, 3, 0));
    geometry.setAttribute('lean', new InterleavedBufferAttribute(this.numbers, 2, 3));
    geometry.setAttribute('flow', new InterleavedBufferAttribute(this.numbers, 2, 5));
    geometry.setIndex(index);
    geometry.boundingSphere = new Sphere(new Vector3(), 20);
    this.mesh = new Mesh(geometry, this.createMaterial(pattern));
    this.mesh.name = 'deck water';
    this.mesh.renderOrder = 2;
  }

  update(time: number): void {
    this.mesh.visible = this.water.volume > 0.02;
    if (!this.mesh.visible) return;
    this.water.show();
    this.numbers.needsUpdate = true;
    this.time.value = time % 1000;
  }

  private createMaterial(pattern: Parameters<typeof texture>[0]): MeshBasicNodeMaterial {
    const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: 2 });
    const water = attribute<'vec3'>('water', 'vec3');
    const place = varying(vec3(0), 'vDeckPlace');
    const lean = varying(attribute<'vec2'>('lean', 'vec2'));
    const flow = varying(attribute<'vec2'>('flow', 'vec2'));
    const now = varying(water);
    material.positionNode = Fn(() => {
      const flat = attribute<'vec3'>('position', 'vec3');
      const at = vec3(flat.x, water.x, flat.z).toVar();
      place.assign(at);
      return at;
    })();
    const foamAt = (at: Vec2) => texture(pattern, at).depth(int(0)).xyz;
    material.outputNode = Fn(() => {
      const deep = now.y.toVar();
      const world = positionWorld.toVar() as unknown as Vec3;
      const out = besideHull(place as unknown as Vec3).toVar();
      // The pattern runs with the water. Two copies take turns, so it never stretches.
      const one = fract(this.time.div(FLOW_TIME)).toVar();
      const two = fract(this.time.div(FLOW_TIME).add(0.5)).toVar();
      const share = one.mul(2).sub(1).abs();
      const step = (phase: Num, shift: number) => place.xz.sub(flow.mul(phase.sub(0.5)).mul(FLOW_TIME)).add(shift) as unknown as Vec2;
      const a = foamAt(step(one as unknown as Num, 0).div(2.4) as unknown as Vec2);
      const b = foamAt(step(two as unknown as Num, 0.63).div(2.4) as unknown as Vec2);
      const lace = mix(a, b, share).toVar();
      const small = mix(foamAt(step(one as unknown as Num, 0.2).div(0.7) as unknown as Vec2), foamAt(step(two as unknown as Num, 0.9).div(0.7) as unknown as Vec2), share).toVar();

      const rough = flow.length().mul(0.05).add(0.05);
      const bumps = vec2(small.y.sub(0.5), lace.y.sub(0.5)).mul(rough).mul(4);
      const local = vec3(lean.x.negate().sub(bumps.x), 1, lean.y.negate().sub(bumps.y)).normalize();
      // toBoat only turns and moves, so its transpose turns back.
      const normal = vec4(local, 0).mul(night.toBoat).xyz.normalize().toVar() as unknown as Vec3;
      const toEye = cameraPosition.sub(world).normalize().toVar() as unknown as Vec3;

      const lit = night.sky.add(night.moon.mul(moonGap(world)).mul(normal.dot(night.moonWay).max(0)).mul(0.6)).toVar();
      const shine = vec3(0).toVar();
      const add = (way: Vec3, light: Vec3) => {
        lit.addAssign(light.mul(normal.dot(way).mul(0.8).add(0.2).max(0)));
        shine.addAssign(light.mul(normal.dot(way.add(toEye).normalize()).max(0).pow(180)).mul(1.4));
      };
      forLamps(world, (way, strength) => add(way, night.lampColour.mul(strength) as unknown as Vec3));
      const beam = beamStrength(world).toVar();
      If(beam.greaterThan(0.0005), () => add(night.tower.sub(world).normalize() as unknown as Vec3, night.beamColour.mul(beam) as unknown as Vec3));

      const torn = lace.x.mul(0.7).add(small.x.mul(0.45)).add(lace.y.sub(0.5).mul(0.8)).toVar();
      const white = now.z.clamp().toVar();
      const foam = smoothstep(white.oneMinus().mul(0.85), white.oneMinus().mul(0.85).add(0.4), torn).mul(smoothstep(0.02, 0.25, white)).mul(0.92).toVar();
      const glance = normal.dot(toEye).max(0).oneMinus().pow(5).mul(0.9).add(0.02).toVar();
      const back = toEye.negate().reflect(normal).toVar();
      const mirrored = skyColour(vec3(back.x, back.y.abs(), back.z) as unknown as Vec3);
      const body = lit.mul(vec3(0.022, 0.034, 0.032));
      const thick = deep.mul(-3.2).exp().oneMinus().mul(0.8).toVar();
      const see = foam.max(thick).max(glance);
      const colour = mix(body.mul(thick).add(mirrored.mul(glance)).add(shine), lit.mul(0.5).mul(torn.mul(0.5).add(0.6)), foam).toVar();
      colour.assign(mix(colour, mix(vec3(0.11, 0.135, 0.135), vec3(0.6), foam).mul(normal.dot(vec3(-0.75, 0.42, 0.5).normalize()).max(0).add(0.25)), night.day));
      const edge = smoothstep(0.003, 0.03, deep).mul(smoothstep(0.15, 0.02, out.x));
      return vec4(colour.mul(edge), see.mul(edge));
    })();
    material.premultipliedAlpha = true;
    return material;
  }
}
