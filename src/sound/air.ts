/** Air takes away high notes with distance: dB lost per metre (ISO 9613-1, 8 degrees, 88 percent damp). */
function lossPerMetre(hertz: number): number {
  const t = 281.15 / 293.15;
  const damp = 88 * 10 ** (-6.8346 * (273.16 / 281.15) ** 1.261 + 4.6151);
  const oxygen = 24 + (4.04e4 * damp * (0.02 + damp)) / (0.391 + damp);
  const nitrogen = t ** -0.5 * (9 + 280 * damp * Math.exp(-4.17 * (t ** (-1 / 3) - 1)));
  const f2 = hertz * hertz;
  return 8.686 * f2 * (1.84e-11 * Math.sqrt(t) + t ** -2.5 * ((0.01275 * Math.exp(-2239.1 / 281.15)) / (oxygen + f2 / oxygen) + (0.1068 * Math.exp(-3352 / 281.15)) / (nitrogen + f2 / nitrogen)));
}

const STEPS = 160;
const LOSSES = Array.from({ length: STEPS }, (_, i) => ({ hertz: 200 * 1.03 ** i, loss: lossPerMetre(200 * 1.03 ** i) }));

/** The note that has lost 6 dB after this many metres. */
export function clearBelow(metres: number, dulling: number): number {
  for (const { hertz, loss } of LOSSES) if (loss * metres * dulling >= 6) return hertz;
  return 20_000;
}

/** A made-up room: noise that dies away, with a few clear early echoes. */
export function echoRoom(context: BaseAudioContext, random: () => number, seconds: number, fade: number, bright: number, early: readonly (readonly [at: number, loud: number])[]): AudioBuffer {
  const rate = context.sampleRate;
  const buffer = context.createBuffer(2, Math.round(seconds * rate), rate);
  const bell = (): number => (random() + random() + random() + random() - 2) * 1.7;
  for (let side = 0; side < 2; side++) {
    const data = buffer.getChannelData(side);
    let y = 0;
    for (let i = 0; i < data.length; i++) {
      const t = i / rate;
      y += (1 - Math.exp((-2 * Math.PI * bright * Math.exp((-t / fade) * 0.6)) / rate)) * (bell() - y);
      data[i] = y * Math.exp(-t / fade) * Math.min(1, t / (early.length ? 0.03 : 0.002));
    }
    for (const [at, loud] of early) {
      const from = Math.round((at + random() * 0.006) * rate);
      for (let i = 0; i < 500; i++) data[from + i] += loud * bell() * Math.exp(-i / 110) * 0.4;
    }
    let sum = 0;
    for (const v of data) sum += v * v;
    const level = 1 / Math.sqrt(sum);
    for (let i = 0; i < data.length; i++) data[i] *= level;
  }
  return buffer;
}
