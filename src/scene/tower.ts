import { Group, type Material, type Object3D, type PerspectiveCamera, Vector3 } from 'three/webgpu';
import { isMesh, LodObject } from '../core/lod';
import { RAD } from '../core/math';
import { MEETING } from '../ocean/waves';
import { settings } from '../settings/store';
import { castLandShadow, night } from './night';
import { landHeight, map, TOWER_GROUND } from './terrain';

/** The first beam of the group passes the boat as the big wave of the opening lifts it. */
const FIRST_FLASH = MEETING.time;

/** Galley Head lighthouse and its turning beams. */
export class Tower {
  readonly group = new Group();
  readonly lamp: Vector3;
  readonly lod: LodObject;
  /** Turn of the lens now, radians. */
  angle = 0;
  count = 5;
  /** Turn between two beams of the group, radians. */
  step = 1;
  private readonly lenses: Object3D[] = [];
  /** Turn at which the first beam points at the boat in the opening. */
  private readonly aim: number;

  constructor(levels: readonly Group[], materials: { solid: Material; glass: Material }) {
    const { pos, lampHeight } = map.lighthouse;
    this.lamp = new Vector3(pos[0], lampHeight, -pos[1]);
    this.aim = -Math.atan2(MEETING.z - this.lamp.z, MEETING.x - this.lamp.x);
    for (const level of levels) level.traverse((child) => {
      if (!isMesh(child)) return;
      child.material = child.name === 'glass' ? materials.glass : materials.solid;
      if (child.name === 'lens') this.lenses.push(child);
    });
    this.lod = new LodObject(levels);
    this.lod.group.position.set(pos[0], TOWER_GROUND, -pos[1]);
    this.group.add(this.lod.group);
    castLandShadow(this.lamp, landHeight);
  }

  update(time: number, delta: number, camera: PerspectiveCamera): void {
    this.angle = (((time - FIRST_FLASH) / settings.num('lighthouse.flashTurn')) % 1) * Math.PI * 2 + this.aim;
    for (const lens of this.lenses) lens.rotation.y = this.angle;
    this.count = Math.round(settings.num('lighthouse.beams'));
    this.step = beamStep(this.count);
    const middle = -settings.num('lighthouse.beamTilt') * RAD;
    const half = (settings.num('lighthouse.beamTall') / 2) * RAD;
    night.beamTop.value = middle + half;
    night.beamBottom.value = middle - half;
    night.beamBlocked.value = settings.bool('lighthouse.beamShadows') ? 1 : 0;
    this.lod.update(camera.position.distanceTo(this.lamp), settings.num('lighthouse.lodNear'), settings.num('lighthouse.lodFar'), delta);
  }
}

/** Turn between two beams. They spread evenly when the group would not fit in one turn. */
const beamStep = (count: number): number => Math.min(settings.num('lighthouse.flashGap') / settings.num('lighthouse.flashTurn'), 1 / count) * Math.PI * 2;
