import { type DataArrayTexture, Texture } from 'three/webgpu';
import { setLampShadows } from './night';
import { finishPicture, layerPictures, openPicture } from './pictures';

const SHEETS = ['paint', 'wear', 'normal', 'surface', 'lamps', 'cabin', 'screens'] as const;
/** Close-up surfaces, in the order of their layers. */
export const SURFACES = ['plate', 'rust', 'tread', 'rubber'] as const;
const SURFACE_SIZE = 1024;
const COLOURED = new Set<string>(['paint', 'screens']);
const FOLDER = `${import.meta.env.BASE_URL}boat/`;

const names = [...SHEETS, ...SURFACES.flatMap((name) => [`${name}-colour`, `${name}-shape`])];
export const PICTURE_FILES = [
  ...names.map((name) => ({ id: `boat-${name}`, label: 'the paint and rust', url: `${FOLDER}${name}.jpg` })),
  { id: 'boat-shadows', label: 'the lamp shadows', url: `${FOLDER}shadows.bin` },
];

/** Every picture the trawler needs. Colours and shapes of the close-up surfaces lie in layers. */
export type BoatPictures = Record<(typeof SHEETS)[number], Texture> & { colours: DataArrayTexture; shapes: DataArrayTexture };

export async function readPictures(files: ReadonlyMap<string, unknown>): Promise<BoatPictures> {
  const shadows = files.get('boat-shadows');
  if (!(shadows instanceof ArrayBuffer)) throw new Error('The file boat-shadows did not load.');
  setLampShadows(shadows);
  const sheets = await Promise.all(SHEETS.map(async (name) => {
    const picture = new Texture(await openPicture(files, `boat-${name}`));
    picture.flipY = false;
    finishPicture(picture, COLOURED.has(name));
    return [name, picture] as const;
  }));
  const [colours, shapes] = await Promise.all((['colour', 'shape'] as const).map(async (kind) =>
    layerPictures(await Promise.all(SURFACES.map((name) => openPicture(files, `boat-${name}-${kind}`))), SURFACE_SIZE, SURFACE_SIZE, kind === 'colour')));
  return { ...(Object.fromEntries(sheets) as Record<(typeof SHEETS)[number], Texture>), colours, shapes };
}
