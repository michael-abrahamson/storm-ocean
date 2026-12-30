/** Opens the sound bench in a Chrome without picture and without graphics card, and runs one piece of code in it. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PAGE = process.env.PAGE ?? 'http://localhost:5178/tools/sound-bench.html';
export const WORK = path.resolve(import.meta.dirname, '../design/sound/work/game');

export async function runBench(code) {
  fs.mkdirSync(WORK, { recursive: true });
  const server = http.createServer((q, s) => {
    s.setHeader('access-control-allow-origin', '*');
    s.setHeader('access-control-allow-headers', '*');
    if (q.method !== 'POST') return s.end();
    const parts = [];
    q.on('data', (d) => parts.push(d));
    q.on('end', () => {
      const data = Buffer.concat(parts);
      const head = Buffer.alloc(44);
      head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(3, 20); head.writeUInt16LE(2, 22);
      head.writeUInt32LE(48000, 24); head.writeUInt32LE(384000, 28); head.writeUInt16LE(8, 32); head.writeUInt16LE(32, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40);
      fs.writeFileSync(path.join(WORK, `${path.basename(q.url)}.wav`), Buffer.concat([head, data]));
      s.end();
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'storm-sound-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--mute-audio', '--disable-renderer-backgrounding', '--disable-background-timer-throttling', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  try {
    const address = await new Promise((done, fail) => {
      let text = '';
      chrome.stderr.on('data', (d) => { text += d; const found = text.match(/ws:\/\/\S+/); if (found) done(found[0]); });
      setTimeout(() => fail(new Error('Chrome did not start.')), 20_000);
    });
    const socket = new WebSocket(address);
    await new Promise((done) => { socket.onopen = done; });
    const waiting = new Map();
    let id = 0;
    socket.onmessage = ({ data }) => {
      const m = JSON.parse(data);
      if (m.method === 'Runtime.exceptionThrown') console.log('PAGE ERROR', m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === 'Runtime.consoleAPICalled') console.log(...m.params.args.map((a) => a.value ?? a.description));
      waiting.get(m.id)?.(m);
      waiting.delete(m.id);
    };
    const ask = (method, params = {}, sessionId) => new Promise((done) => { waiting.set(++id, done); socket.send(JSON.stringify({ id, method, params, sessionId })); });
    const target = await ask('Target.createTarget', { url: PAGE });
    const { sessionId } = (await ask('Target.attachToTarget', { targetId: target.result.targetId, flatten: true })).result;
    await ask('Runtime.enable', {}, sessionId);
    const run = async (expression) => {
      const answer = await ask('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
      const wrong = answer.result?.exceptionDetails ?? answer.error;
      if (wrong) throw new Error(wrong.exception?.description ?? wrong.message ?? JSON.stringify(wrong));
      return answer.result.result.value;
    };
    for (let i = 0; i < 300 && !(await run('Boolean(window.ready)')); i++) await new Promise((done) => setTimeout(done, 100));
    await run(`window.port = ${server.address().port}`);
    const value = await run(`(async () => { ${code} })()`);
    await ask('Browser.close');
    return value;
  } finally {
    await new Promise((done) => { chrome.on('exit', done); setTimeout(() => { chrome.kill(); done(); }, 3000); });
    server.close();
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

if (import.meta.main && process.argv[2]) console.log(JSON.stringify(await runBench(fs.readFileSync(process.argv[2], 'utf8')), null, 1));
