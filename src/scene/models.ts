import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { BufferGeometry, Group } from 'three/webgpu';
import { isMesh } from '../core/lod';

const THINGS = ['boat', 'tower', 'rock', 'gull', 'fulmar', 'sitting'] as const;
const LABELS: Record<Thing, string> = { boat: 'trawler', tower: 'lighthouse', rock: 'sea rock', gull: 'gulls', fulmar: 'fulmars', sitting: 'fulmars' };
export const LEVELS = 3;
export type Thing = (typeof THINGS)[number];
export type Models = Record<Thing, Group[]>;

/** Every model file, in the order the opening needs them. */
export const MODEL_FILES = THINGS.flatMap((thing) => Array.from({ length: LEVELS }, (_, level) => ({
  id: `${thing}${level}`,
  label: `the ${LABELS[thing]}`,
  url: `${import.meta.env.BASE_URL}models/${thing}${level}.glb`,
})));

export async function parseModels(files: ReadonlyMap<string, unknown>, progress: (done: number, total: number) => void): Promise<Models> {
  const loader = new GLTFLoader();
  const models = {} as Models;
  let done = 0;
  for (const thing of THINGS) {
    models[thing] = [];
    for (let level = 0; level < LEVELS; level++) {
      const data = files.get(`${thing}${level}`);
      if (!(data instanceof ArrayBuffer)) throw new Error(`The model file ${thing}${level}.glb did not load.`);
      models[thing].push((await loader.parseAsync(data, '')).scene);
      progress(++done, MODEL_FILES.length);
    }
  }
  return models;
}

export function firstGeometry(group: Group): BufferGeometry {
  for (const child of group.children) if (isMesh(child)) return child.geometry;
  throw new Error('This model has no mesh.');
}
