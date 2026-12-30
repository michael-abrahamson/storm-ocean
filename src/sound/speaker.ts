import { Vector3 } from 'three/webgpu';
import { settings } from '../settings/store';
import type { Way } from './recipe';

/** Your ears cannot tell a smaller turn than this, and every turn makes the browser work out the direction again. */
const SAME = Math.cos((2.5 * Math.PI) / 180);

/** Puts one sound in a direction round your head. Steel sounds come from everywhere, so they only lean a little to a side. */
export class Speaker {
  readonly input: AudioNode;
  readonly output: AudioNode;
  private readonly head: PannerNode | null = null;
  private readonly lean: StereoPannerNode | null = null;
  private readonly told = new Vector3();

  constructor(context: BaseAudioContext, way: Way) {
    if (way === 'steel') this.input = this.output = this.lean = new StereoPannerNode(context);
    else this.input = this.output = this.head = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'linear', rolloffFactor: 0 });
  }

  /** `away` is the way from your head to the sound, in world axes. `right` is your right hand. */
  point(away: Vector3, right: Vector3): void {
    if (this.lean) this.lean.pan.value = (0.35 * away.dot(right)) / Math.max(1, away.length());
    const { head } = this;
    if (!head) return;
    const model = settings.str('sound.output') === 'headphones' ? 'HRTF' : 'equalpower';
    if (head.panningModel !== model) head.panningModel = model;
    const far = Math.max(0.001, away.length());
    const { told } = this;
    if (told.dot(away) > SAME * far) return;
    told.copy(away).divideScalar(far);
    head.positionX.value = told.x;
    head.positionY.value = told.y;
    head.positionZ.value = told.z;
  }
}
