/**
 * Takes the first picture of the opening for the loading screen, without rain or drops on the camera. Run it again when the opening or the look changes:
 * node tools/first-frame.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { openPage, sleep } from './browser.mjs';

/** Wider than nearly every screen. A narrower window shows the middle of it. */
const [WIDE, HIGH] = [3240, 900];
const out = path.resolve(import.meta.dirname, '../src/loading/first-frame.jpg');
const page = await openPage();
try {
  for (let i = 0; i < 300 && !(await page.run('!!window.storm').catch(() => false)); i++) await sleep(200);
  await page.key('Enter', 'Enter');
  await sleep(2500);
  const data = await page.run(`(async () => {
    const { world, renderer, settings } = storm;
    settings.set('camera.lensDrops', 0);
    renderer.setPixelRatio(1);
    renderer.setSize(${WIDE}, ${HIGH}, false);
    world.rig.camera.aspect = ${WIDE / HIGH};
    world.rig.camera.updateProjectionMatrix();
    const drops = [world.rain, world.boatRain, world.splashes, world.seaSplashes];
    for (const thing of drops) { thing.update = () => {}; thing.mesh.visible = false; }
    world.picture.forget();
    world.restart();
    world.darkness = 0;
    for (let i = 0; i < 24; i++) world.frame(1 / 480);
    const blob = await new Promise((done) => renderer.domElement.toBlob(done, 'image/jpeg', 0.82));
    return await new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
  })()`);
  fs.writeFileSync(out, Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
  console.log('saved', out, `${(fs.statSync(out).size / 1024).toFixed(0)} KB`);
} catch (error) {
  console.log('FAILED', error.message, page.problems.slice(0, 3).join('\n'));
  process.exitCode = 1;
}
await page.close();
process.exit();
