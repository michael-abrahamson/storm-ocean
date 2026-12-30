import { float, Fn, int, texture, uniformArray, uv, vec3 } from 'three/tsl';
import { DoubleSide, MeshBasicNodeMaterial, type Node, Vector4 } from 'three/webgpu';
import { crossFadeMask } from '../core/lod';
import { movedPlace, partOf, ridesTheBoat } from './boat-moves';
import { look } from './boat-paint';
import type { BoatPictures } from './boat-pictures';
import { night } from './night';

/** Colour and strength of each glowing part. Same order as GLOW in tools/boat-model.mjs. The deck lamps follow their own sliders. */
const GLOWS = [
  [0, 0, 0, 0], [1, 0.03, 0.02, 0.9], [0.02, 1, 0.3, 0.45], [1, 0.86, 0.66, 2],
  [1, 0.05, 0.02, 0.5], [0.1, 1, 0.3, 0.35], [1, 0.45, 0.08, 0.5], [0, 0, 0, 0],
] as const;
const FIRST_SCREEN = 8;
const LAMP_GLASS = 4;
const SCREEN = 0.1;
const CABIN_PANEL = 0.6;

/** Lamp glass, signal lights, small bulbs and the instrument screens in the wheelhouse. */
export function boatLights(pictures: BoatPictures): MeshBasicNodeMaterial {
  // The instrument screens face inward in the model.
  const material = new MeshBasicNodeMaterial({ side: DoubleSide });
  const { kind } = partOf();
  const glows = uniformArray(GLOWS.map((g) => new Vector4(...g)), 'vec4');
  material.positionNode = movedPlace();
  ridesTheBoat(material);
  material.maskNode = crossFadeMask();
  material.colorNode = Fn(() => {
    const glow = glows.element(int(kind.min(FIRST_SCREEN - 1))) as unknown as Node<'vec4'>;
    const signal = kind.greaterThan(0.5).and(kind.lessThan(3.5)).select(night.signalPower, float(1));
    const own = glow.xyz.mul(glow.w).mul(signal);
    const lamp = night.lampColour.mul(night.lampPower).mul(LAMP_GLASS).add(vec3(0.05).mul(night.day));
    const panel = night.lampColour.mul(look.cabin).mul(CABIN_PANEL);
    const screen = texture(pictures.screens, uv()).level(int(0)).rgb.mul(SCREEN);
    return kind.lessThan(0.5).select(lamp, kind.greaterThan(FIRST_SCREEN - 0.5).select(screen, kind.greaterThan(6.5).select(panel, own)));
  })();
  return material;
}
