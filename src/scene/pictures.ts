import { DataArrayTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from 'three/webgpu';

/** Opens one loaded JPEG without changing its colours. */
export function openPicture(files: ReadonlyMap<string, unknown>, id: string): Promise<ImageBitmap> {
  const data = files.get(id);
  if (!(data instanceof ArrayBuffer)) throw new Error(`The file ${id} did not load.`);
  return createImageBitmap(new Blob([data], { type: 'image/jpeg' }), { colorSpaceConversion: 'none' });
}

/** Puts pictures of one size in the layers of one texture. A tall picture may hold several, from the top down. */
export function layerPictures(pictures: readonly ImageBitmap[], wide: number, tall: number, coloured: boolean, repeat = true): DataArrayTexture {
  const parts = pictures.flatMap((picture) => Array.from({ length: Math.round((picture.height * wide) / picture.width / tall) }, (_, part) => ({ picture, part })));
  const size = wide * tall * 4;
  const bytes = new Uint8Array(size * parts.length);
  const page = new OffscreenCanvas(wide, tall).getContext('2d', { willReadFrequently: true })!;
  parts.forEach(({ picture, part }, i) => {
    const share = (picture.width * tall) / wide;
    page.drawImage(picture, 0, part * share, picture.width, share, 0, 0, wide, tall);
    bytes.set(page.getImageData(0, 0, wide, tall).data, i * size);
  });
  for (const picture of pictures) picture.close();
  const texture = new DataArrayTexture(bytes, wide, tall, parts.length);
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  finishPicture(texture, coloured);
  return texture;
}

export function finishPicture(texture: Texture, coloured: boolean): void {
  texture.colorSpace = coloured ? SRGBColorSpace : NoColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
}
