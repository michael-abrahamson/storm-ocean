import { cameraFar, cameraNear, Fn, perspectiveDepthToViewZ, positionView, screenUV, smoothstep, texture } from 'three/tsl';
import { AdditiveBlending, CustomBlending, DepthTexture, type MeshBasicNodeMaterial, type Node, OneFactor, SrcAlphaFactor, ZeroFactor } from 'three/webgpu';

/** How far away everything solid is, dot by dot. The scene fills it, and the flying drops read it. */
export const solidDepth = new DepthTexture(1, 1);

/** Metres between this piece and the solid thing behind it. Below 0 it is hidden. */
const room = () => positionView.z.sub(perspectiveDepthToViewZ(texture(solidDepth, screenUV).x, cameraNear, cameraFar)) as unknown as Node<'float'>;

/**
 * Makes a material ready for the layer of drops, which is drawn on its own over the finished scene. It hides behind solid
 * things, and over the last `soft` metres it fades, so a puff never ends in a hard line. Call it when the material is complete.
 */
export function floats(material: MeshBasicNodeMaterial, soft: number): void {
  const opacity = material.opacityNode as Node<'float'>;
  material.depthTest = false;
  material.maskNode = room().greaterThan(0);
  if (soft > 0) material.opacityNode = Fn(() => opacity.mul(smoothstep(0, soft, room())))();
  if (material.blending !== AdditiveBlending) return;
  // Added light must not cover what is behind it.
  Object.assign(material, { blending: CustomBlending, blendSrc: SrcAlphaFactor, blendDst: OneFactor, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor });
}
