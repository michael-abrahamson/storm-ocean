import { mrt, positionWorld, uniform, vec4 } from 'three/tsl';
import { Matrix4, type MeshBasicNodeMaterial, type Node } from 'three/webgpu';

/**
 * How far things moved over the picture since the last frame, apart from the movement of the camera. The camera part is
 * worked out from the depth, so things that stand still need nothing, and see-through things keep the movement of what is behind them. Moving things call `reportsMotion` with their old place.
 */
export const viewBefore = uniform(new Matrix4());

const onPicture = (place: Node<'vec3'>) => {
  const at = viewBefore.mul(vec4(place, 1)).toVar();
  return at.xy.div(at.w.max(0.01));
};

/** `before` is where this piece stood one frame ago, in the world. `fresh`: 0 to 1, how little of the past still fits, for things that glitter. */
export function reportsMotion(material: MeshBasicNodeMaterial, before: Node<'vec3'>, fresh = 0): void {
  material.mrtNode = mrt({ motion: vec4(onPicture(before).sub(onPicture(positionWorld as unknown as Node<'vec3'>)), fresh, 0) });
}
