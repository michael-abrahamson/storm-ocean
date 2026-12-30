import { float, mix, vec3 } from 'three/tsl';
import type { Node } from 'three/webgpu';

/** Colours the sea tiles by level: green is finest, then amber, red and grey. */
export function levelTintFor(level: Node<'float'>) {
  const near = mix(vec3(0.16, 0.42, 0.2), vec3(0.6, 0.38, 0.07), float(level).div(3).clamp());
  const far = mix(near, vec3(0.52, 0.12, 0.1), float(level).sub(3).div(3).clamp());
  return mix(far, vec3(0.35), float(level).sub(6).div(3).clamp());
}
