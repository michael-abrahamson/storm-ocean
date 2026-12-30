// Throwaway Phase 1 test code. Shared by the small test pages. No libraries.
export const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'});
export const dev=await adapter.requestDevice({requiredFeatures:['timestamp-query']});
export const errors=[];dev.addEventListener('uncapturederror',e=>{errors.push(e.error.message);if(errors.length<4)console.error(e.error.message);});
const inf=adapter.info;window.info={vendor:inf.vendor,architecture:inf.architecture,device:inf.device,description:inf.description,driver:inf.driver||'',backend:inf.backend||'',userAgent:navigator.userAgent};
export const B=GPUBufferUsage,X=GPUTextureUsage,SU=X.STORAGE_BINDING|X.TEXTURE_BINDING|X.COPY_SRC,RT=X.RENDER_ATTACHMENT|X.TEXTURE_BINDING|X.COPY_SRC;
const BPP={rgba8unorm:4,rgba16float:8,rg16float:4,r32float:4,depth32float:4,r16float:2,rg32float:8,rgba32float:16};
export const mem={};
export function tex(name,size,format,usage,o={}){const t=dev.createTexture({label:name,size,format,usage,...o});let b=0;for(let m=0;m<(o.mipLevelCount||1);m++)b+=Math.max(1,size[0]>>m)*Math.max(1,(size[1]||1)>>m)*(o.dimension==='3d'?Math.max(1,(size[2]||1)>>m):(size[2]||1))*(BPP[format]||4);mem[name]=b/1048576;return t;}
export const buf=(size,usage,data)=>{const b=dev.createBuffer({size,usage:usage|B.COPY_DST});if(data)dev.queue.writeBuffer(b,0,data);return b;};
export const mod=(code,label)=>dev.createShaderModule({code,label});
export const comp=(code,entryPoint='main',constants)=>dev.createComputePipeline({label:entryPoint,layout:'auto',compute:{module:typeof code==='string'?mod(code):code,entryPoint,constants}});
export const bind=(p,g,o)=>dev.createBindGroup({layout:p.getBindGroupLayout(g),entries:Object.entries(o).map(([binding,r])=>({binding:+binding,resource:r instanceof GPUBuffer?{buffer:r}:r instanceof GPUTexture?r.createView():r}))});
export const sampler=(a,o={})=>dev.createSampler({magFilter:'linear',minFilter:'linear',mipmapFilter:'linear',addressModeU:a,addressModeV:a,addressModeW:a,...o});
export const lv=(t,m,dimension)=>t.createView({baseMipLevel:m,mipLevelCount:1,...(dimension?{dimension}:{})});
export const rad=Math.PI/180;
export const v3={sub:(a,b)=>a.map((x,i)=>x-b[i]),dot:(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross:(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],norm:a=>{const l=Math.hypot(...a);return a.map(x=>x/l);}};
export const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+r]*b[c*4+k];o[c*4+r]=s;}return o;};
export function view(eye,at,up=[0,1,0]){const f=v3.norm(v3.sub(at,eye)),r=v3.norm(v3.cross(f,up)),u=v3.cross(r,f);return {f,r,u,m:new Float32Array([r[0],u[0],-f[0],0,r[1],u[1],-f[1],0,r[2],u[2],-f[2],0,-v3.dot(r,eye),-v3.dot(u,eye),v3.dot(f,eye),1])};}
// far side of the picture is depth 0, near side is depth 1 (keeps precision out to the horizon)
export const persp=(tx,ty,near)=>new Float32Array([1/tx,0,0,0,0,1/ty,0,0,0,0,0,-1,0,0,near,0]);
export const bearing=b=>[Math.sin(b*rad),0,-Math.cos(b*rad)];
export const NOISE=/* wgsl */`
fn pcg(v0:vec3u)->vec3u{var v=v0*1664525u+1013904223u;v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;v^=v>>vec3u(16u);v.x+=v.y*v.z;v.y+=v.z*v.x;v.z+=v.x*v.y;return v;}
fn h3(p:vec3i,per:i32,seed:u32)->vec3f{let q=((p%per)+per)%per;return vec3f(pcg(vec3u(q)+vec3u(seed*71u,seed*13u,seed*37u)))/4294967295.0;}
fn worley2(x:vec3f,per:i32,seed:u32)->vec2f{let p=x*f32(per);let i=vec3i(floor(p));let f=fract(p);var d=vec2f(9.0);
 for(var a=-1;a<2;a++){for(var b=-1;b<2;b++){for(var c=-1;c<2;c++){let o=vec3i(a,b,c);let r=vec3f(o)+h3(i+o,per,seed)-f;let q=dot(r,r);if(q<d.x){d=vec2f(q,d.x);}else if(q<d.y){d.y=q;}}}}return sqrt(d);}
fn grad(p:vec3i,per:i32,seed:u32,f:vec3f)->f32{return dot(h3(p,per,seed)*2.0-1.0,f);}
fn perlin(x:vec3f,per:i32,seed:u32)->f32{let p=x*f32(per);let i=vec3i(floor(p));let f=fract(p);let u=f*f*f*(f*(f*6.0-15.0)+10.0);
 let a=mix(grad(i,per,seed,f),grad(i+vec3i(1,0,0),per,seed,f-vec3f(1,0,0)),u.x);
 let b=mix(grad(i+vec3i(0,1,0),per,seed,f-vec3f(0,1,0)),grad(i+vec3i(1,1,0),per,seed,f-vec3f(1,1,0)),u.x);
 let c=mix(grad(i+vec3i(0,0,1),per,seed,f-vec3f(0,0,1)),grad(i+vec3i(1,0,1),per,seed,f-vec3f(1,0,1)),u.x);
 let d=mix(grad(i+vec3i(0,1,1),per,seed,f-vec3f(0,1,1)),grad(i+vec3i(1,1,1),per,seed,f-vec3f(1,1,1)),u.x);
 return mix(mix(a,b,u.y),mix(c,d,u.y),u.z);}
fn pfbm(x:vec3f,per:i32,oct:i32,seed:u32)->f32{var s=0.0;var a=1.0;var n=0.0;var p=per;for(var k=0;k<oct;k++){s+=a*perlin(x,p,seed+u32(k));n+=a;a*=0.5;p*=2;}return s/n;}
`;
export const TONE=/* wgsl */`
fn sat(x:f32)->f32{return clamp(x,0.0,1.0);}
fn ign(p:vec2f)->f32{return fract(52.9829189*fract(dot(p,vec2f(0.06711056,0.00583715))));}
fn hg(c:f32,g:f32)->f32{return (1.0-g*g)/(4.0*3.14159265*pow(max(1.0+g*g-2.0*g*c,1e-5),1.5));}
fn tone(c0:vec3f,p:vec2f)->vec4f{let c=c0*1.75;let l=dot(c,vec3f(0.3,0.6,0.1));let k=(l*(1.0+l/14.0))/(1.0+l);var r=c*(k/max(l,1e-5));
 r=mix(r,vec3f(k),smoothstep(0.7,1.1,k));let s=pow(clamp(r,vec3f(0),vec3f(1)),vec3f(1.0/2.2));return vec4f(s+(ign(p)-0.5)/255.0,1.0);}
`;
const FS='@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f{return vec4f(f32(i&1u)*4.0-1.0,f32(i>>1u)*4.0-1.0,1.0,1.0);}\n';
export const FULL=FS;
export function pipe(code,fs,targets,o={}){const m=typeof code==='string'?mod(code,fs):code;return dev.createRenderPipeline({label:fs,layout:'auto',vertex:{module:m,entryPoint:o.vs||'vs',buffers:o.buffers||[],constants:o.vc},fragment:fs?{module:m,entryPoint:fs,targets:targets.map(t=>typeof t==='string'?{format:t}:t)}:undefined,primitive:{topology:'triangle-list',cullMode:o.cull||'none'},depthStencil:o.depth});}
let tp=null;
export function tonePass(e,src,out,tw){tp??=pipe(FS+TONE+'@group(0) @binding(0) var t:texture_2d<f32>;@fragment fn fs(@builtin(position) p:vec4f)->@location(0) vec4f{return tone(textureLoad(t,vec2i(p.xy),0).rgb,p.xy);}','fs',['rgba8unorm']);
 const p=e.beginRenderPass({colorAttachments:[{view:out.createView(),loadOp:'clear',storeOp:'store'}],...tw});p.setPipeline(tp);p.setBindGroup(0,bind(tp,0,{0:src}));p.draw(3);p.end();}
export async function readTex(t,w,h,bpp,o={}){const bpr=Math.ceil(w*bpp/256)*256,l=o.layers||1;const b=dev.createBuffer({size:bpr*h*l,usage:B.COPY_DST|B.MAP_READ});const e=dev.createCommandEncoder();e.copyTextureToBuffer({texture:t,mipLevel:o.mip||0},{buffer:b,bytesPerRow:bpr,rowsPerImage:h},[w,h,l]);dev.queue.submit([e.finish()]);await b.mapAsync(1);const s=new Uint8Array(b.getMappedRange());const r=new Uint8Array(w*bpp*h*l);for(let y=0;y<h*l;y++)r.set(s.subarray(y*bpr,y*bpr+w*bpp),y*w*bpp);b.destroy();return r;}
export const post=(name,blob)=>fetch('/save?name='+name,{method:'POST',body:blob});
export async function picture(t,w,h){const d=await readTex(t,w,h,4);const o=new OffscreenCanvas(w,h);o.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(d.buffer),w,h),0,0);return o;}
export async function saveCanvas(o,name,quality=.9,max=395000){let b;do{b=await o.convertToBlob({type:'image/jpeg',quality});quality-=.06;}while(b.size>max&&quality>.3);await post(name,b);return b.size;}
export const med=a=>{const s=[...a].sort((x,y)=>x-y);return s[s.length>>1];},pc=(a,p)=>{const s=[...a].sort((x,y)=>x-y);return s[Math.min(s.length-1,Math.floor(s.length*p))];};
const r3=x=>+x.toFixed(3);
// A test is {passes(variant):[names], setup(w,h,variant), frame(encoder,tw(k),i)}. Frames are sent back to back so the card stays at full speed.
export async function measure(T,w,h,variant='',N=400,warm=200){T.setup(w,h,variant);const names=T.passes(variant),np=names.length;const qs=dev.createQuerySet({type:'timestamp',count:np*2});
 const ring=[0,1,2].map(()=>({q:dev.createBuffer({size:np*16,usage:B.QUERY_RESOLVE|B.COPY_SRC}),r:dev.createBuffer({size:np*16,usage:B.COPY_DST|B.MAP_READ}),p:null}));
 const per=names.map(()=>[]),tot=[];let bad=0,w0=0;
 const take=async s=>{await s.p;const a=new BigUint64Array(s.r.getMappedRange());if(s.i>=warm){let ok=true;const ds=names.map((_,k)=>{const d=Number(a[k*2+1]-a[k*2])/1e6;if(!(d>=0&&d<200))ok=false;return d;});if(ok){ds.forEach((d,k)=>per[k].push(d));tot.push(ds.reduce((x,y)=>x+y,0));}else bad++;}s.r.unmap();s.p=null;};
 for(let i=0;i<N+warm;i++){const s=ring[i%3];if(s.p)await take(s);if(i===warm)w0=performance.now();const e=dev.createCommandEncoder();T.frame(e,k=>({timestampWrites:{querySet:qs,beginningOfPassWriteIndex:k*2,endOfPassWriteIndex:k*2+1}}),i);e.resolveQuerySet(qs,0,np*2,s.q,0);e.copyBufferToBuffer(s.q,0,s.r,0,np*16);dev.queue.submit([e.finish()]);s.i=i;s.p=s.r.mapAsync(1);}
 for(let i=0;i<3;i++){const s=ring[(N+warm+i)%3];if(s.p)await take(s);}
 const res={variant,size:w+'x'+h,frames:tot.length,bad,passMs:Object.fromEntries(names.map((n,k)=>[n,r3(med(per[k]))])),totalMs:r3(med(tot)),p95:r3(pc(tot,.95)),wallMsPerFrame:r3((performance.now()-w0)/N),errors:errors.slice(0,3)};qs.destroy();return res;}
export async function shoot(T,w,h,variant,frames,name,maxW=1920,start=0,crop){T.setup(w,h,variant);const names=T.passes(variant);for(let i=0;i<frames;i++){const e=dev.createCommandEncoder();T.frame(e,()=>({}),start+i);dev.queue.submit([e.finish()]);if(i%8===7)await dev.queue.onSubmittedWorkDone();}
 const im=await picture(T.out,w,h);const c=crop||[0,0,w,h];const ow=Math.min(maxW,crop?crop[4]||c[2]:w),oh=Math.round(ow*c[3]/c[2]);const o=new OffscreenCanvas(ow,oh),x=o.getContext('2d');x.imageSmoothingQuality='high';if(crop)x.imageSmoothingEnabled=false;x.drawImage(im,c[0],c[1],c[2],c[3],0,0,ow,oh);if(name)await saveCanvas(o,name);return o;}
export const done=T=>{window.T=T;window.measure=(...a)=>measure(T,...a);window.shoot=async(...a)=>{await shoot(T,...a);return {errors:errors.slice(0,3)};};window.mem=mem;window.ready=true;};
