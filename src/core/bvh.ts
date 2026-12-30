/** Triangles as nine numbers each. `extra` holds one number per corner that travels along. */
export interface Soup { corners: Float32Array; extra: Float32Array }

/** Boxes and triangles laid out for the graphics card, four numbers at a time. */
export interface Tree { nodes: Float32Array; triangles: Float32Array }

const LEAF = 4;
const BINS = 12;

/**
 * Sorts triangles into boxes within boxes, so a ray can skip almost all of them.
 * Node: low corner + (first triangle or right child), high corner + (triangles in this box, 0 when it holds two boxes).
 * The left child always comes right after its parent. Counting starts at the given places, so trees can share a list.
 */
export function buildTree({ corners, extra }: Soup, firstNode: number, firstTriangle: number): Tree {
  const count = corners.length / 9;
  const order = new Uint32Array(count);
  const low = new Float32Array(count * 3);
  const high = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    order[i] = i;
    for (let k = 0; k < 3; k++) {
      const a = corners[i * 9 + k];
      const b = corners[i * 9 + 3 + k];
      const c = corners[i * 9 + 6 + k];
      low[i * 3 + k] = Math.min(a, b, c);
      high[i * 3 + k] = Math.max(a, b, c);
    }
  }
  const nodes = new Float32Array(count * 2 * 8);
  let used = 0;
  const middle = (i: number, k: number) => (low[i * 3 + k] + high[i * 3 + k]) / 2;
  const binLow = new Float32Array(BINS * 3);
  const binHigh = new Float32Array(BINS * 3);
  const binCount = new Uint32Array(BINS);
  const cost = new Float32Array(BINS);

  const split = (start: number, end: number): number => {
    const at = used++ * 8;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    const mid = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let n = start; n < end; n++) for (let k = 0; k < 3; k++) {
      const i = order[n];
      box[k] = Math.min(box[k], low[i * 3 + k]);
      box[k + 3] = Math.max(box[k + 3], high[i * 3 + k]);
      const m = middle(i, k);
      mid[k] = Math.min(mid[k], m);
      mid[k + 3] = Math.max(mid[k + 3], m);
    }
    nodes.set([box[0], box[1], box[2], firstTriangle + start, box[3], box[4], box[5], end - start], at);
    if (end - start <= LEAF) return at;

    let best = Infinity;
    let axis = -1;
    let cut = 0;
    for (let k = 0; k < 3; k++) {
      const width = mid[k + 3] - mid[k];
      if (width < 1e-5) continue;
      binLow.fill(Infinity);
      binHigh.fill(-Infinity);
      binCount.fill(0);
      for (let n = start; n < end; n++) {
        const i = order[n];
        const b = Math.min(BINS - 1, Math.floor(((middle(i, k) - mid[k]) / width) * BINS));
        binCount[b]++;
        for (let j = 0; j < 3; j++) {
          binLow[b * 3 + j] = Math.min(binLow[b * 3 + j], low[i * 3 + j]);
          binHigh[b * 3 + j] = Math.max(binHigh[b * 3 + j], high[i * 3 + j]);
        }
      }
      cost.fill(0);
      for (const step of [1, -1]) {
        const lo = [Infinity, Infinity, Infinity];
        const hi = [-Infinity, -Infinity, -Infinity];
        let inside = 0;
        for (let b = step > 0 ? 0 : BINS - 1; step > 0 ? b < BINS - 1 : b > 0; b += step) {
          inside += binCount[b];
          for (let j = 0; j < 3; j++) {
            lo[j] = Math.min(lo[j], binLow[b * 3 + j]);
            hi[j] = Math.max(hi[j], binHigh[b * 3 + j]);
          }
          const x = hi[0] - lo[0];
          const y = hi[1] - lo[1];
          const z = hi[2] - lo[2];
          cost[step > 0 ? b : b - 1] += inside === 0 ? Infinity : (x * y + y * z + z * x) * inside;
        }
      }
      for (let b = 0; b < BINS - 1; b++) if (cost[b] < best) {
        best = cost[b];
        axis = k;
        cut = mid[k] + (width * (b + 1)) / BINS;
      }
    }
    if (axis < 0) return at;
    let i = start;
    let j = end - 1;
    while (i <= j) {
      if (middle(order[i], axis) < cut) i++;
      else {
        const swap = order[i];
        order[i] = order[j];
        order[j--] = swap;
      }
    }
    if (i === start || i === end) i = (start + end) >> 1;
    split(start, i);
    nodes[at + 3] = firstNode + split(i, end) / 8;
    nodes[at + 7] = 0;
    return at;
  };
  split(0, count);

  const triangles = new Float32Array(count * 12);
  for (let n = 0; n < count; n++) {
    const from = order[n] * 9;
    for (let c = 0; c < 3; c++) {
      for (let k = 0; k < 3; k++) triangles[n * 12 + c * 4 + k] = corners[from + c * 3 + k] - (c > 0 ? corners[from + k] : 0);
      triangles[n * 12 + c * 4 + 3] = extra[order[n] * 3 + c];
    }
  }
  return { nodes: nodes.slice(0, used * 8), triangles };
}
