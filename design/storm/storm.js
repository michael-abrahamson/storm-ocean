// Draws the storm graphs. Needs window STORM (storm.json) and <div class="storm" data-k="A">
{const P=[["wind","Wind, m/s",0,45,1],["rain","Rain, mm an hour",0,60,3],["cloud","Cloud cover",0,1,4],["moon","Moonlight on the sea",0,1,5]],H=74,G=30,L=34,NS='http://www.w3.org/2000/svg';
const fmt=t=>Math.floor(t)+':'+String(Math.round(t%1*60)).padStart(2,'0');
function draw(el){const k=el.dataset.k,d=STORM.data[k],ev=STORM.events[k],W=Math.max(300,el.clientWidth),top=22,R=8,h=top+P.length*(H+G)+20,x=t=>L+(W-L-R)*t/10;let s='';
P.forEach(([id,name,a,b,c],i)=>{const y0=top+i*(H+G)+18,y=v=>y0+H*(1-(v-a)/(b-a)),pts=d.map(r=>x(r[0]).toFixed(1)+','+y(r[c]).toFixed(1));
s+=`<text x="${L}" y="${y0-6}" class="n">${name}</text>`;
for(const v of [a,b])s+=`<path d="M${L},${y(v)}H${W-R}" class="g"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v}</text>`;
s+=`<path d="M${x(0)},${y(a)}L${pts.join('L')}L${x(10)},${y(a)}Z" class="a"/><path d="M${pts.join('L')}" class="l"/>`;
if(id=='wind'){s+=`<path d="M${d.map(r=>x(r[0]).toFixed(1)+','+y(r[2]).toFixed(1)).join('L')}" class="q"/>`;const m=d[W<420?52:48];s+=`<text x="${W-R}" y="${y0-6}" text-anchor="end">thin line: gusts</text>`}});
for(let t=0;t<=10;t+=2)s+=`<text x="${x(t)}" y="${h-4}" text-anchor="${t==10?'end':'middle'}">${t} min</text>`;
ev.forEach(([t],i)=>s+=`<path d="M${x(t)},${top+4}V${h-20}" class="e"/><circle cx="${x(t)}" cy="${top-9}" r="9" class="c"/><text x="${x(t)}" y="${top-4.5}" text-anchor="middle" class="i">${i+1}</text>`);
el.querySelector('.plot').innerHTML=`<svg width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" role="img" aria-label="Storm ${k} over ten minutes: wind, rain, cloud and moonlight. The numbers are in the table below."><g>${s}</g><path class="x" d="" /><rect x="${L}" y="0" width="${W-L-R}" height="${h}" fill="transparent"/></svg>`;
const svg=el.querySelector('svg'),cr=svg.querySelector('.x'),out=el.querySelector('.now'),show=t=>{const r=d[Math.max(0,Math.min(120,Math.round(t*12)))];cr.setAttribute('d',`M${x(r[0])},${top}V${h-20}`);out.textContent=`${fmt(r[0])}  Wind ${r[1]} m/s, gusts ${r[2]}. Rain ${r[3]} mm/h. Cloud ${Math.round(r[4]*100)}%. Moonlight ${Math.round(r[5]*100)}%. Waves ${r[6]} m.`;el.t=r[0]};
svg.onpointermove=e=>show((e.offsetX-L)/(W-L-R)*10);svg.onpointerdown=svg.onpointermove;el.show=show;show(el.t??ev[3]?.[0]??5)}
const els=[...document.querySelectorAll('.storm')];
for(const el of els){const k=el.dataset.k;el.innerHTML=`<div class="plot" tabindex="0" aria-label="Storm ${k}. Use the left and right arrow keys to read values."></div><p class="now" aria-live="polite"></p><ol class="ev">${STORM.events[k].map(([t,n])=>`<li>${n}, ${fmt(t)}</li>`).join('')}</ol><details><summary>Show the numbers</summary><table><thead><tr><th>Time</th><th>Wind</th><th>Gusts</th><th>Rain</th><th>Cloud</th><th>Moon</th></tr></thead><tbody>${STORM.data[k].filter((_,i)=>i%6==0).map(r=>`<tr><td>${fmt(r[0])}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${Math.round(r[4]*100)}%</td><td>${Math.round(r[5]*100)}%</td></tr>`).join('')}</tbody></table></details>`;
el.firstChild.addEventListener('keydown',e=>{const s={ArrowLeft:-1/12,ArrowRight:1/12}[e.key];if(s){e.preventDefault();el.show(el.t+s)}})}
const ro=new ResizeObserver(a=>a.forEach(e=>e.target.w!==e.target.clientWidth&&(e.target.w=e.target.clientWidth,draw(e.target))));els.forEach(e=>ro.observe(e))}
