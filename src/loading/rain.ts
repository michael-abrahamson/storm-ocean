const WIDTH = 700;
const HEIGHT = 900;
const DROPS = 95;

let tile = '';

/** One tile of rain as a CSS image. The same drops every time, and it repeats without a seam. */
export function rainTile(): string {
  if (tile) return tile;
  let seed = 7;
  const next = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let drops = '';
  for (let i = 0; i < DROPS; i++) {
    const x = next() * (WIDTH - 50);
    const y = next() * (HEIGHT - 60);
    const length = 12 + next() * 46;
    const opacity = 0.08 + next() * next() * 0.5;
    const width = 0.7 + next() * 0.8;
    drops += `<path d='M${x.toFixed()} ${y.toFixed()}l${(length * 0.259).toFixed(1)} ${length.toFixed(1)}' stroke-opacity='${opacity.toFixed(2)}' stroke-width='${width.toFixed(1)}'/>`;
  }
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${WIDTH}' height='${HEIGHT}' stroke='#edf0ec'>${drops}</svg>`;
  return (tile = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}
