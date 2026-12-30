// node run.mjs shots|probe|measure|video   Starts a tiny local server and its own Chrome. Stops both at the end.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {spawn,execFile} from 'node:child_process';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url));const scratch=process.env.CLOUD_SCRATCH||path.join(process.env.TEMP,'cloudtest');fs.mkdirSync(scratch,{recursive:true});
const mode=process.argv[2]||'shots',args=process.argv.slice(3);let out=mode==='probe'?scratch:here;const port=8791,dbg=9391;
const srv=http.createServer((q,s)=>{const u=new URL(q.url,'http://localhost');if(u.pathname==='/save'){const n=path.basename(u.searchParams.get('name'));const b=[];q.on('data',d=>b.push(d));q.on('end',()=>{fs.writeFileSync(path.join(out,n),Buffer.concat(b));s.end('ok');});return;}
 if(u.pathname==='/'){s.setHeader('content-type','text/html');s.end(fs.readFileSync(path.join(here,'index.html')));}else{s.statusCode=404;s.end();}}).listen(port,'127.0.0.1');
const LOCK=path.join(scratch,'..','gpu.lock');
const lock=async()=>{for(let i=0;i<120;i++){try{fs.mkdirSync(LOCK);return;}catch{await new Promise(r=>setTimeout(r,2000));}}throw Error('GPU lock busy for 4 minutes');};
const smi=()=>new Promise(r=>execFile('nvidia-smi',['--query-gpu=name,pstate,clocks.gr,clocks.mem,power.draw,utilization.gpu,temperature.gpu,memory.used','--format=csv,noheader'],(e,o)=>r(e?String(e):o.trim())));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let chrome,locked=false;
try{
 await lock();locked=true;const before=await smi();
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new',`--remote-debugging-port=${dbg}`,`--user-data-dir=${path.join(scratch,'profile')}`,'--no-first-run','--no-default-browser-check','--force_high_performance_gpu','--enable-unsafe-webgpu','--enable-webgpu-developer-features','--disable-dawn-features=timestamp_quantization','--disable-background-timer-throttling','--window-size=1400,700',`http://localhost:${port}/`],{stdio:'ignore'});
 let page;for(let i=0;i<60&&!page;i++){await sleep(300);try{page=(await(await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find(p=>p.type==='page'&&p.url.includes(String(port)));}catch{}}
 if(!page)throw Error('no page');const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const wait=new Map();
 ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){wait.get(d.id)(d);wait.delete(d.id);}else if(d.method==='Runtime.consoleAPICalled')console.log('[page]',d.params.args.map(a=>a.value).join(' ').slice(0,1500));else if(d.method==='Runtime.exceptionThrown')console.log('[error]',JSON.stringify(d.params.exceptionDetails).slice(0,900));};
 const cdp=(method,params={})=>new Promise(r=>{wait.set(++id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async x=>{const r=await cdp('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails).slice(0,800));return r.result?.result?.value;};
 await cdp('Runtime.enable');for(let i=0;i<80&&!(await ev('!!window.ready'));i++)await sleep(250);
 const info=await ev('window.info');console.log('adapter',JSON.stringify(info));const nv=/nvidia/i.test(info?.vendor+info?.description);
 if(!nv)console.log('WARNING: not the NVIDIA card. Do not trust any number.');
 if(mode==='probe'){for(const a of args){const [m,t,w,h,sw]=a.split(',');console.log(a,JSON.stringify(await ev(`shoot('${m}',${t},'p-${m}-${t}${sw?'-sway':''}.jpg',${w||2228},${h||932},${sw||0})`)));}await ev(`contact('m.jpg')`);}
 if(mode==='shots'){for(const m of 'ABCD'){console.log(m,JSON.stringify(await ev(`shoot('${m}',T0,'cloud-${m.toLowerCase()}.jpg')`)));await ev(`shoot('${m}',T0,'cloud-${m.toLowerCase()}-1080p.jpg',1920,1080)`);
   if(m!=='A')for(const k of [0,4,8])await ev(`shoot('${m}',T0+${k},'cloud-${m.toLowerCase()}-t${k}.jpg')`);}}
 if(mode==='extra'){const o=[];for(const t of [100,240,310,450,560])for(const sw of [0,1])for(const m of 'BCD'){await ev(`T0=${t};setSway(${sw})`);const v=await ev(`measure('${m}',1920,1080,300,120)`);o.push({time:t,cameraMoves:!!sw,...v});console.log(t,sw,m,v.cloudMs,v.cloudP95,v.totalMs);}fs.writeFileSync(path.join(scratch,'extra.json'),JSON.stringify(o));}
 if(mode==='video'){for(const m of 'ABCD')console.log(m,JSON.stringify(await ev(`video('${m}',T0,'cloud-${m.toLowerCase()}')`)));}
 if(mode==='measure'){if(!nv)throw Error('wrong card');const runs=[];const clocks=[];const order=['ABCD','CDAB','DBCA'];
  for(let r=0;r<3;r++)for(const m of order[r])for(const [w,h] of [[1920,1080],[3440,1440]]){let mid;const p=ev(`measure('${m}',${w},${h},${args[0]||400},${args[1]||200})`);const tick=setInterval(async()=>clocks.push({run:r+1,method:m,size:w+'x'+h,smi:await smi()}),700);const v=await p;clearInterval(tick);runs.push({run:r+1,...v});console.log(r+1,m,v.size,'cloud',v.cloudMs,'total',v.totalMs,'p95',v.p95,'wall',v.wallMsPerFrame,JSON.stringify(v.passMs),v.errors.length?v.errors[0]:'',v.bad||'');}
  const memory={};for(const m of 'ABCD')memory[m]={'1920x1080':await ev(`memory('${m}',1920,1080)`),'3440x1440':await ev(`memory('${m}',3440,1440)`)};
  fs.writeFileSync(path.join(scratch,'raw.json'),JSON.stringify({info,before,after:await smi(),runs,memory,clocks},null,1));console.log(clocks.filter((c,i)=>i%6===0).map(c=>c.method+' '+c.size+' '+c.smi).join('\n'));}
 await cdp('Browser.close').catch(()=>{});
}catch(e){console.log('FAILED',e.message);}finally{await sleep(500);try{chrome?.kill();}catch{}if(locked)try{fs.rmdirSync(LOCK);}catch{}srv.close();setTimeout(()=>process.exit(),200);}
