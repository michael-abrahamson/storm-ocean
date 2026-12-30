/**
 * Runs in the page. Reads the finished cloud pictures on the graphics card and compares, for the place you look from:
 * how much of the moon you see through the clouds, and how much moonlight the sea there gets.
 * Returns rows of [storm minute, seen in the sky, light on the sea].
 */
export async function cloudsAgree(storm, minutes, settle = 0) {
  const { world, renderer } = storm;
  const { device } = renderer.backend;
  const { clouds } = world;
  const module = device.createShaderModule({ code: `
    @group(0) @binding(0) var sky: texture_2d_array<f32>; @group(0) @binding(1) var shade: texture_2d<f32>; @group(0) @binding(2) var wrap: sampler;
    struct In { way: vec4f, eye: vec4f, show: vec4f }
    @group(0) @binding(3) var<uniform> I: In; @group(0) @binding(4) var<storage, read_write> o: array<f32>;
    fn seen(w: vec3f) -> f32 {
      let at = vec2f(atan2(w.x, w.z) / 6.2831853 + 0.5, sqrt(asin(clamp(w.y, 0.0, 1.0)) / 1.5707963));
      return mix(textureSampleLevel(sky, wrap, at, i32(I.show.x), 0.0).a, textureSampleLevel(sky, wrap, at, i32(I.show.y), 0.0).a, I.show.z);
    }
    @compute @workgroup_size(1) fn main() {
      let w = I.way.xyz; o[0] = seen(w);
      o[1] = textureSampleLevel(shade, wrap, (I.eye.xz - w.xz / w.y * I.eye.y) / 24000.0, 0.0).x;
    }` });
  const pipeline = device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint: 'main' } });
  const numbers = device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const out = device.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
  const wrap = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [clouds.picture.createView({ dimension: '2d-array' }), clouds.shade.createView(), wrap, { buffer: numbers }, { buffer: out }].map((resource, binding) => ({ binding, resource })) });
  const { night, sky } = await import('/src/scene/night.ts');
  const rows = [];
  for (const minute of minutes) {
    world.clock.reset(788 + minute * 60);
    world.weather.minute = minute;
    world.frame(1 / 60);
    for (let i = 0; i < settle * 60; i++) { world.frame(1 / 60); if (i % 20 === 0) await new Promise(requestAnimationFrame); }
    const eye = world.rig.camera.position;
    const way = night.moonWay.value;
    device.queue.writeBuffer(numbers, 0, new Float32Array([way.x, way.y, way.z, 0, eye.x, eye.y, eye.z, 0, sky.before.value, sky.after.value, sky.blend.value, 0]));
    const read = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(pipeline); pass.setBindGroup(0, group); pass.dispatchWorkgroups(1); pass.end();
    encoder.copyBufferToBuffer(out, 0, read, 0, 16);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const [seen, light] = new Float32Array(read.getMappedRange());
    read.destroy();
    rows.push([+world.weather.minute.toFixed(2), +seen.toFixed(3), +light.toFixed(3)]);
  }
  return rows;
}
