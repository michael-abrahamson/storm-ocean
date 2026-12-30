import { GRID } from './spectrum';

/** One direction of the 256 point transform, in four steps of four. Every list named in `lists` is turned at once. */
export function transformCode(lists: readonly string[]): string {
  const each = (write: (name: string) => string) => lists.map(write).join('\n');
  return /* wgsl */`
override down: bool = false;
${lists.map((n, i) => `@group(0) @binding(${i}) var<storage, read_write> ${n}: array<vec4f>;\nvar<workgroup> w${n}: array<vec4f, ${GRID}>;`).join('\n')}
fn times(v: vec4f, w: vec2f) -> vec4f { return vec4f(v.x * w.x - v.y * w.y, v.x * w.y + v.y * w.x, v.z * w.x - v.w * w.y, v.z * w.y + v.w * w.x); }
struct Four { a: vec4f, b: vec4f, c: vec4f, d: vec4f };
fn four(v0: vec4f, v1: vec4f, v2: vec4f, v3: vec4f) -> Four {
  let p = v0 + v2; let q = v0 - v2; let r = v1 + v3; let t = v1 - v3;
  let s = vec4f(-t.y, t.x, -t.w, t.z);
  return Four(p + r, q + s, p - r, q - s);
}
@compute @workgroup_size(64) fn main(@builtin(workgroup_id) group: vec3u, @builtin(local_invocation_index) j: u32) {
  let base = group.y * ${GRID * GRID}u + select(group.x * ${GRID}u, group.x, down);
  let stride = select(1u, ${GRID}u, down);
  ${each((n) => `var x${n}: array<vec4f, 4>;`)}
  for (var r = 0u; r < 4u; r++) { let n = base + (j + r * 64u) * stride; ${each((n) => `x${n}[r] = ${n}[n];`)} }
  var span = 1u;
  for (var round = 0u; round < 4u; round++) {
    if (round > 0u) {
      for (var r = 0u; r < 4u; r++) { ${each((n) => `x${n}[r] = w${n}[j + r * 64u];`)} }
      let angle = 6.283185307 * f32(j % span) / f32(span * 4u);
      for (var r = 1u; r < 4u; r++) { let t = vec2f(cos(angle * f32(r)), sin(angle * f32(r))); ${each((n) => `x${n}[r] = times(x${n}[r], t);`)} }
    }
    ${each((n) => `let p${n} = four(x${n}[0], x${n}[1], x${n}[2], x${n}[3]);`)}
    let o = (j / span) * span * 4u + j % span;
    workgroupBarrier();
    ${each((n) => `w${n}[o] = p${n}.a; w${n}[o + span] = p${n}.b; w${n}[o + 2u * span] = p${n}.c; w${n}[o + 3u * span] = p${n}.d;`)}
    workgroupBarrier();
    span *= 4u;
  }
  for (var r = 0u; r < 4u; r++) { let n = j + r * 64u; ${each((n) => `${n}[base + n * stride] = w${n}[n];`)} }
}`;
}
