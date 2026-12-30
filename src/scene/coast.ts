import { BufferAttribute, BufferGeometry, type DataArrayTexture, Mesh, type Material, Vector3 } from 'three/webgpu';
import coast from './coast.json';
import { layerPictures, openPicture } from './pictures';

/** Rock and wall surfaces for close by, in the order of their layers. */
export const SURFACES = ['rock', 'beds', 'turf', 'plaster'] as const;
const SURFACE_SIZE = 1024;
const FOLDER = `${import.meta.env.BASE_URL}land/`;
const files = (id: string, label: string, name: string) => ({ id, label, url: FOLDER + name });

export const LAND_FILES = [
  files('coast', 'the cliff', 'coast.bin'),
  files('coast-normal', 'the cliff', 'coast-normal.jpg'),
  files('coast-marks', 'the cliff', 'coast-marks.jpg'),
  ...SURFACES.flatMap((name) => ['colour', 'shape'].map((kind) => files(`land-${name}-${kind}`, 'the rock', `${name}-${kind}.jpg`))),
];

export interface CoastPiece { levels: Mesh[]; middle: Vector3 }

/** The finished rock, made by tools/coast.py. One layer of `normal` and `marks` for each piece. */
export interface CoastData {
  shapes: { min: number[]; max: number[]; levels: BufferGeometry[] }[];
  normal: DataArrayTexture;
  /** Tint of the bed, how hollow it lies, and turf. */
  marks: DataArrayTexture;
  colours: DataArrayTexture;
  shapesOfSurface: DataArrayTexture;
}

export const PIECE_LENGTH = coast.pieceLength;
export const COAST_LENGTH = coast.pieces.length * coast.pieceLength;

export async function readCoast(loaded: ReadonlyMap<string, unknown>): Promise<CoastData> {
  const data = loaded.get('coast');
  if (!(data instanceof ArrayBuffer)) throw new Error('The file of the coast did not load.');
  const { wide, tall } = coast;
  const surfaces = async (kind: string) => layerPictures(await Promise.all(SURFACES.map((name) => openPicture(loaded, `land-${name}-${kind}`))), SURFACE_SIZE, SURFACE_SIZE, kind === 'colour');
  const [normal, marks, colours, shapesOfSurface] = await Promise.all([
    openPicture(loaded, 'coast-normal').then((picture) => layerPictures([picture], wide, tall, false, false)),
    openPicture(loaded, 'coast-marks').then((picture) => layerPictures([picture], wide, tall, false, false)),
    surfaces('colour'),
    surfaces('shape'),
  ]);
  const shapes = coast.pieces.map(({ min, max, levels }) => ({
    min, max,
    levels: levels.map((level) => {
      const geometry = new BufferGeometry();
      // Four numbers per corner, because the card wants them in groups of four bytes. The last one is not used.
      geometry.setAttribute('position', new BufferAttribute(new Uint16Array(data, level.at, level.points * 4), 4, true));
      geometry.setAttribute('uv', new BufferAttribute(new Uint16Array(data, level.uv, level.points * 2), 2, true));
      geometry.setIndex(new BufferAttribute(new Uint16Array(data, level.index, level.corners), 1));
      geometry.computeBoundingSphere();
      return geometry;
    }),
  }));
  return { shapes, normal, marks, colours, shapesOfSurface };
}

/** One mesh per detail level for every piece of rock. */
export function buildCoast(data: CoastData, material: Material): CoastPiece[] {
  return data.shapes.map(({ min, max, levels }, piece) => ({
    middle: new Vector3((min[0] + max[0]) / 2, 0, (min[2] + max[2]) / 2),
    levels: levels.map((geometry) => {
      const mesh = new Mesh(geometry, material);
      mesh.position.fromArray(min);
      mesh.scale.set(max[0] - min[0], max[1] - min[1], max[2] - min[2]);
      mesh.userData.piece = piece;
      mesh.updateMatrixWorld();
      return mesh;
    }),
  }));
}
