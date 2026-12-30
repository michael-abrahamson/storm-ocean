// node run.mjs eval <page> "<js>" ["<js>"...]     run code in a page
// node run.mjs measure <out.json> <plan.json>     three shuffled runs of every {page,variant,w,h} in the plan
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import {spawn,execFile} from 'node:child_process';import {fileURLToPath} from 'node:url';
const here=path.dirname(fileURLToPath(import.meta.url)),root=path.resolve(here,'../../..');
const scratch='C:/Users/Michael/AppData/Local/Temp/claude/s/366122297875/scratchpad/risk';fs.mkdirSync(scratch,{recursive:true});
const out=process.env.OUT||scratch;const port=8841,dbg=9441,LOCK=path.join(scratch,'..','gpu.lock');
const types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.jpg':'image/jpeg','.png':'image/png'};
const srv=http.createServer((q,s)=>{const u=new URL(q.url,'http://localhost');if(u.pathname==='/save'){const n=path.basename(u.searchParams.get('name')),b=[];q.on('data',d=>b.push(d));q.on('end',()=>{fs.writeFileSync(path.join(out,n),Buffer.concat(b));s.end('ok');});return;}
 const f=u.pathname.startsWith('/scratch/')?path.join(scratch,u.pathname.slice(9)):path.join(root,u.pathname);if(!fs.existsSync(f)||!fs.statSync(f).isFile()){s.statusCode=404;s.end();return;}s.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');s.end(fs.readFileSync(f));}).listen(port,'127.0.0.1');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const smi=()=>new Promise(r=>execFile('nvidia-smi',['--query-gpu=name,pstate,clocks.gr,clocks.mem,power.draw,utilization.gpu,temperature.gpu,memory.used','--format=csv,noheader'],(e,o)=>r(e?String(e):o.trim())));
const lock=async()=>{for(let i=0;i<50;i++){try{fs.mkdirSync(LOCK);return;}catch{await sleep(2000);}}throw Error('GPU lock busy');};
let chrome,locked=false;const [mode,...args]=process.argv.slice(2);
try{
 await lock();locked=true;const idle=[];for(let i=0;i<3;i++){idle.push(await smi());await sleep(400);}
 const busy=idle.every(s=>parseInt(s.split(',')[5])>25);console.log('idle card:',idle[2]);if(busy&&mode==='measure')throw Error('card is busy with something else: '+idle.join(' | '));
 chrome=spawn('C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new',`--remote-debugging-port=${dbg}`,`--user-data-dir=${path.join(scratch,'profile')}`,'--no-first-run','--no-default-browser-check','--force_high_performance_gpu','--enable-unsafe-webgpu','--enable-webgpu-developer-features','--disable-dawn-features=timestamp_quantization','--disable-background-timer-throttling',...(process.env.FLAGS?process.env.FLAGS.split(' '):[]),'--window-size=1400,700','about:blank'],{stdio:'ignore'});
 let page;for(let i=0;i<60&&!page;i++){await sleep(300);try{page=(await(await fetch(`http://127.0.0.1:${dbg}/json`)).json()).find(p=>p.type==='page');}catch{}}
 if(!page)throw Error('no page');const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.onopen=r);let id=0;const wait=new Map();
 ws.onmessage=m=>{const d=JSON.parse(m.data);if(d.id){wait.get(d.id)(d);wait.delete(d.id);}else if(d.method==='Runtime.consoleAPICalled')if(!String(d.params.args[0]?.value).startsWith('adapter'))console.log('[page]',d.params.args.map(a=>a.value).join(' ').slice(0,1800));else if(d.method==='Runtime.exceptionThrown')console.log('[error]',JSON.stringify(d.params.exceptionDetails).slice(0,900));};
 const cdp=(method,params={})=>new Promise(r=>{wait.set(++id,r);ws.send(JSON.stringify({id,method,params}));});
 const ev=async x=>{const r=await cdp('Runtime.evaluate',{expression:x,awaitPromise:true,returnByValue:true});if(r.result?.exceptionDetails)throw Error(JSON.stringify(r.result.exceptionDetails).slice(0,800));return r.result?.result?.value;};
 await cdp('Runtime.enable');await cdp('Page.enable');
 const open=async p=>{await cdp('Page.navigate',{url:`http://localhost:${port}/design/${p}`});for(let i=0;i<120;i++){await sleep(200);if(await ev(`location.href.includes(${JSON.stringify(p.split('?')[0])})&&!!window.ready`))return;}throw Error('page not ready '+p);};
 if(mode==='eval'){await open(args[0]);console.log('adapter',await ev('window.info?.description'));for(const x of args.slice(1)){const t=Date.now();const v=await ev(x);console.log(x.slice(0,70),'->',JSON.stringify(v)?.slice(0,6000),`(${Date.now()-t} ms)`);}}
 if(mode==='measure'){const plan=JSON.parse(fs.readFileSync(args[1])),runs=[],clocks=[];let info;
  // fixed shuffles, so the order is known
  let sd=7;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
  for(let r=1;r<=3;r++){const o=plan.map(p=>({p,k:rnd()})).sort((a,b)=>a.k-b.k).map(x=>x.p);let cur='';
   for(const c of o){if(cur!==c.page){await open(c.page);cur=c.page;info=await ev('window.info');if(!/nvidia/i.test(info.vendor+info.description))throw Error('wrong card '+JSON.stringify(info));}
    const tick=setInterval(async()=>clocks.push({run:r,page:c.page,variant:c.variant,smi:await smi()}),700);const v=await ev(`measure(${c.w},${c.h},${JSON.stringify(c.variant||'')},${c.n||400},${c.warm||200})`);clearInterval(tick);
    runs.push({run:r,page:c.page,...v});console.log(r,c.page,v.variant,v.size,v.totalMs,'p95',v.p95,'wall',v.wallMsPerFrame,JSON.stringify(v.passMs),v.errors[0]||'',v.bad||'');}}
  await sleep(500);fs.writeFileSync(args[0],JSON.stringify({info,idleBefore:idle,after:await smi(),runs,clocks},null,1));console.log(clocks.filter((c,i)=>i%8===0).map(c=>c.smi).join('\n'));}
 await cdp('Browser.close').catch(()=>{});
}catch(e){console.log('FAILED',e.message);}finally{await sleep(500);try{chrome?.kill();}catch{}if(locked)try{fs.rmdirSync(LOCK);}catch{}srv.close();setTimeout(()=>process.exit(),200);}
