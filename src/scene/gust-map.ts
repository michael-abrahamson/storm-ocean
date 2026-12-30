import { float, int, smoothstep, texture, uniform, vec2 } from 'three/tsl';
import { DataTexture, DataUtils, HalfFloatType, LinearFilter, type Node, RedFormat, RepeatWrapping, Vector2 } from 'three/webgpu';
import { FINER, FINER_SHARE, GUST_DOTS, GUST_SPEED, gustPicture, HILL } from '../core/gusts';
import type { Weather } from '../core/weather';
import { settings } from '../settings/store';
import { mist } from './mist';

type Vec2 = Node<'vec2'>;

const picture = new DataTexture(Uint16Array.from(gustPicture, (value) => DataUtils.toHalfFloat(value)), GUST_DOTS, GUST_DOTS, RedFormat, HalfFloatType);
picture.wrapS = picture.wrapT = RepeatWrapping;
picture.minFilter = picture.magFilter = LinearFilter;
picture.needsUpdate = true;

const run = uniform(new Vector2(1, 0));
const travelled = uniform(0);
const size = uniform(new Vector2(1, 1));

/** Tells the graphics card where the gusts are. They are the same ones that push the boat and the birds. */
export function moveGusts(weather: Weather): void {
  run.value.set(weather.runX, weather.runZ);
  travelled.value = weather.travelled;
  size.value.set(HILL / (settings.num('storm.gustLength') * GUST_SPEED), HILL / settings.num('storm.gustWidth'));
}

/** The gust at a place on the sea, about -1 to 1. Same sum as gust() in core/gusts.ts. */
export function gustAt(place: Vec2): Node<'float'> {
  const at = vec2(place.dot(run).sub(travelled).mul(size.x), place.y.mul(run.x).sub(place.x.mul(run.y)).mul(size.y)).toVar();
  const read = (uv: Node) => texture(picture, uv as Vec2).level(int(0)).x;
  return read(at).mul(1 - FINER_SHARE).add(read(at.mul(FINER).add(vec2(0.37, 0.61))).mul(FINER_SHARE)) as unknown as Node<'float'>;
}

/** 1 where the squall is on the water, 0 outside it. */
export function inSquall(place: Vec2): Node<'float'> {
  const ahead = place.dot(mist.squall.xy).sub(mist.squall.z).toVar();
  return smoothstep(60, -260, ahead).mul(smoothstep(mist.squall.w.negate().sub(500), mist.squall.w.negate(), ahead)).mul(smoothstep(-300, 300, place.y.mul(mist.squall.x).sub(place.x.mul(mist.squall.y)).sub(mist.side))).mul(mist.rain.greaterThan(0).select(float(1), float(0))) as unknown as Node<'float'>;
}
