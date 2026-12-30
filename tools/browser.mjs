/** Starts the dev server and a private headless Chrome on the RTX card, for checks. Closes both at the end. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createServer, preview } from 'vite';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function openPage({ width = 1920, height = 1080, port = 5180, query = '', built = false, outDir = 'dist' } = {}) {
  const root = path.resolve(import.meta.dirname, '..');
  const server = built
    ? await preview({ root, build: { outDir }, preview: { port, strictPort: true }, logLevel: 'error' })
    : await createServer({ root, server: { port, strictPort: true, hmr: false }, logLevel: 'error' });
  if (!built) await server.listen();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'storm-check-'));
  const debug = port + 4000;
  const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${debug}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--force_high_performance_gpu', '--enable-unsafe-webgpu', '--enable-webgpu-developer-features', '--disable-dawn-features=timestamp_quantization',
    '--disable-background-timer-throttling', '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--disable-frame-rate-limit', '--disable-gpu-vsync', `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 60 && !target; i++) {
    await sleep(250);
    try { target = (await (await fetch(`http://127.0.0.1:${debug}/json`)).json()).find((t) => t.type === 'page'); } catch { /* not up yet */ }
  }
  if (!target) throw new Error('Chrome did not start');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => { socket.onopen = resolve; });
  let id = 0;
  const waiting = new Map();
  const problems = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) { waiting.get(message.id)?.(message); waiting.delete(message.id); }
    else if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) problems.push(`${message.params.type}: ${message.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 1200)}`);
    else if (message.method === 'Runtime.exceptionThrown') problems.push(`exception: ${message.params.exceptionDetails.exception?.description?.slice(0, 1200)}`);
  };
  const send = (method, params = {}) => new Promise((resolve) => { waiting.set(++id, resolve); socket.send(JSON.stringify({ id, method, params })); });
  const run = async (expression) => {
    const { result } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://localhost:${port}/${query}` });
  return {
    run, send, problems,
    async key(code, key = code.replace(/^(Key|Digit)/, '').toLowerCase()) {
      const virtual = key.toUpperCase().charCodeAt(0);
      await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: virtual });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: virtual });
    },
    async picture(file, quality = 88) {
      const { result } = await send('Page.captureScreenshot', { format: 'jpeg', quality });
      fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
    },
    async close() {
      await Promise.race([send('Browser.close'), sleep(1500)]);
      chrome.kill();
      await server.close();
    },
  };
}
