/** Rain made from noise, for a first key press while the files are still on their way. No sound file is needed for it. */
export class EarlyRain {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;

  get playing(): boolean {
    return this.context !== null;
  }

  /** Only works from a key press or a click. Browsers block sound before that. */
  start(): void {
    if (this.context) return;
    const context = (this.context = new AudioContext());
    const noise = context.createBuffer(2, context.sampleRate * 4, context.sampleRate);
    for (let side = 0; side < 2; side++) {
      const data = noise.getChannelData(side);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const source = new AudioBufferSourceNode(context, { buffer: noise, loop: true });
    const patter = new BiquadFilterNode(context, { type: 'bandpass', frequency: 3800, Q: 0.4 });
    const far = new BiquadFilterNode(context, { type: 'lowpass', frequency: 210 });
    this.out = new GainNode(context, { gain: 0 });
    source.connect(patter).connect(new GainNode(context, { gain: 0.1 })).connect(this.out);
    source.connect(far).connect(new GainNode(context, { gain: 0.25 })).connect(this.out);
    this.out.connect(context.destination);
    this.out.gain.setTargetAtTime(0.22, context.currentTime, 0.8);
    source.start();
  }

  /** Fades away under the real sound of the storm. */
  stop(): void {
    const { context, out } = this;
    if (!context || !out) return;
    out.gain.setTargetAtTime(0, context.currentTime, 0.9);
    setTimeout(() => void context.close(), 5000);
    this.context = null;
  }
}
