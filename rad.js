/* ---------- 📡 رادار الجوف ----------
   كل الطائرات حول الجوف حتى 300 كم من وسيط FR24 (adsb.json → rad، يتحدث كل دقيقة)، ورحلاتنا بلون شركتها وعدّاد وصولها.
   الطائرات تتحرك بين التحديثات حسب سرعتها واتجاهها (تقدير لدقيقتين بحد أقصى).
   🔋 الرسم يشتغل فقط والرادار مفتوح والشاشة ظاهرة، 20 إطار بالثانية، ويتوقف تماماً عند الإغلاق. تجربة لمدالله فقط حتى التعميم. */
(function(G){
"use strict";
const AJF=[29.7851,40.1],R=Math.PI/180,KX=111.32*Math.cos(AJF[0]*R),KY=110.57;
const xy=(lat,lon)=>[(lon-AJF[1])*KX,(lat-AJF[0])*KY];/* كم شرق، كم شمال */
const km=(a,b)=>12742*Math.asin(Math.sqrt(Math.sin((b[0]-a[0])*R/2)**2+Math.cos(a[0]*R)*Math.cos(b[0]*R)*Math.sin((b[1]-a[1])*R/2)**2));
const brg=(a,b)=>(Math.atan2(Math.sin((b[1]-a[1])*R)*Math.cos(b[0]*R),Math.cos(a[0]*R)*Math.sin(b[0]*R)-Math.sin(a[0]*R)*Math.cos(b[0]*R)*Math.cos((b[1]-a[1])*R))/R+360)%360;
const E=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const DIR=["شمال","شمال شرق","شرق","جنوب شرق","جنوب","جنوب غرب","غرب","شمال غرب"];
let el=null,cv=null,ctx=null,raf=0,poll=0,RNG=+(localStorage.getItem("ajf_rad_rng")||200),SEL=null,BD=null,PL=null,last=0,t0=performance.now(),HIT=[];

/* حدود الدول والمدن من بيانات خريطة التتبع (مرة وحدة) */
function geo(){if(BD||!G.TRKMAP)return;const M=G.TRKMAP,inv=(x,y)=>[(2*Math.atan(Math.exp(-y/20*R))-Math.PI/2)/R,x/20];
  BD=[];let cur=null,X=0,Y=0;const t=M.bd.match(/[MlLmz]|-?\d+(?:\.\d+)?/g)||[];
  for(let i=0;i<t.length;){const c=t[i++];
    if(c==="M"||c==="m"){X=(c==="m"?X:0)+ +t[i++];Y=(c==="m"?Y:0)+ +t[i++];cur=[inv(X,Y)];BD.push(cur)}
    else if(c==="l"){X+=+t[i++];Y+=+t[i++];cur&&cur.push(inv(X,Y))}
    else if(c==="L"){X=+t[i++];Y=+t[i++];cur&&cur.push(inv(X,Y))}
    else if(c==="z"&&cur){cur.push(cur[0])}
    else if(!isNaN(+c)){X+=+c;Y+=+t[i++];cur&&cur.push(inv(X,Y))}}
  BD=BD.filter(p=>p.some(q=>km(q,AJF)<520));
  PL=M.places.filter(c=>c[3]<=3&&km([c[1],c[2]],AJF)<330).map(c=>({n:c[0],p:[c[1],c[2]],r:c[3]}))}

/* رحلاتنا اليوم: النداء ← الرحلة والاتجاه */
function ours(){const o={};try{for(const f of flightsOn(TODAY)){if(f.off)continue;if(f.ino)o[callsign(f.ino)]={no:f.ino,in:1,f};o[callsign(f.n)]={no:f.n,in:0,f}}}catch(e){}return o}

/* كل الطائرات بموقعها الآن (مع تقدير الحركة منذ آخر رصد) */
function planes(){
  const R0=(typeof RELAY!=="undefined"&&RELAY)||{},rd=R0.rad&&R0.date===iso(TODAY)?R0.rad:null,now=Date.now()/1000,O=ours(),L=[],seen=new Set();
  const add=(cs,lat,lon,alt,gs,trk,typ,fr,to,ts,src)=>{if(!cs||seen.has(cs))return;seen.add(cs);
    const dt=Math.max(0,Math.min(120,now-ts)),air=alt>0&&gs>40,d=air?gs*1.852*dt/3600:0;
    const la=lat+d*Math.cos(trk*R)/KY,lo=lon+d*Math.sin(trk*R)/KX,p=[la,lo],dk=km(p,AJF),o=O[cs]||null;
    L.push({cs,p,alt,gs,trk,typ,fr,to,o,dk,air,age:now-ts,src})};
  if(rd)for(const a of rd.ac)add(...a,"rad");
  for(const[cs,a]of Object.entries(R0.ac||{}))if(O[cs]&&now-a.ts<300)add(cs,a.lat,a.lon,a.alt_baro==="ground"?0:+a.alt_baro||0,a.gs||0,a.track||0,a.t||"","","",a.ts,"ac");
  return{L,rd,O}}
const eta=a=>{if(!a.o||!a.o.in||!a.air)return null;try{return Math.max(1,Math.round(etaLeft(a.dk,a.gs,a.alt)))}catch(e){return null}};
const tail=a=>(typeof TAILC!=="undefined"?TAILC:{})[(a.o&&a.o.no||"").slice(0,2)]||"#ffb340";

function draw(ts){
  raf=0;if(!el||el.hidden||document.hidden)return;
  if(ts-last<48){raf=requestAnimationFrame(draw);return}last=ts;
  const W=cv.clientWidth,H=cv.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
  if(cv.width!==Math.round(W*dpr)){cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr)}
  const c=ctx;c.setTransform(dpr,0,0,dpr,0,0);c.direction="ltr";c.clearRect(0,0,W,H);
  const cx=W/2,cy=H/2,rad=Math.min(W,H)/2-14,s=rad/RNG,P=q=>{const[x,y]=xy(q[0],q[1]);return[cx+x*s,cy-y*s]};
  /* خلفية */
  const g=c.createRadialGradient(cx,cy,0,cx,cy,rad);g.addColorStop(0,"#03210f");g.addColorStop(1,"#010a05");
  c.fillStyle=g;c.beginPath();c.arc(cx,cy,rad,0,7);c.fill();
  c.save();c.beginPath();c.arc(cx,cy,rad,0,7);c.clip();
  /* الحدود */
  if(BD){c.strokeStyle="rgba(48,209,88,.28)";c.lineWidth=1;c.setLineDash([5,4]);for(const p of BD){c.beginPath();p.forEach((q,i)=>{const[x,y]=P(q);i?c.lineTo(x,y):c.moveTo(x,y)});c.stroke()}c.setLineDash([])}
  /* الحلقات والمحاور */
  const step=RNG<=100?25:RNG<=200?50:100;c.strokeStyle="rgba(48,209,88,.35)";c.lineWidth=1;
  for(let r=step;r<=RNG;r+=step){c.beginPath();c.arc(cx,cy,r*s,0,7);c.stroke()}
  c.strokeStyle="rgba(48,209,88,.18)";for(let a=0;a<360;a+=30){c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+Math.sin(a*R)*rad,cy-Math.cos(a*R)*rad);c.stroke()}
  c.fillStyle="rgba(48,209,88,.7)";c.font="600 11px ui-monospace,Menlo,monospace";c.textAlign="center";
  for(let r=step;r<=RNG;r+=step)c.fillText(r+"km",cx+r*s*.71+14,cy-r*s*.71+4);
  /* المدن */
  if(PL){c.font="500 11.5px system-ui,-apple-system,sans-serif";for(const q of PL){if(q.r>2&&RNG>200)continue;const[x,y]=P(q.p);if(Math.hypot(x-cx,y-cy)>rad-10)continue;
    c.fillStyle="rgba(140,230,165,.55)";c.beginPath();c.arc(x,y,2,0,7);c.fill();c.fillText(q.n,x,y-6)}}
  /* المسح الدوّار: لفة كل 4 ثواني */
  const sw=((ts-t0)/4000%1)*360,sg=c.createConicGradient?c.createConicGradient((sw-90-50)*R,cx,cy):null;
  if(sg){sg.addColorStop(0,"rgba(48,209,88,0)");sg.addColorStop(50/360,"rgba(48,209,88,.28)");sg.addColorStop(50/360+.001,"rgba(48,209,88,0)");c.fillStyle=sg;c.beginPath();c.arc(cx,cy,rad,0,7);c.fill()}
  c.strokeStyle="rgba(120,255,160,.85)";c.lineWidth=2;c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+Math.sin(sw*R)*rad,cy-Math.cos(sw*R)*rad);c.stroke();
  /* الجوف */
  c.fillStyle="#fff";c.strokeStyle="#000";c.lineWidth=3;c.font="800 13px system-ui,-apple-system,sans-serif";c.strokeText("AJF",cx,cy+20);c.fillText("AJF",cx,cy+20);
  c.save();c.translate(cx,cy);c.rotate(100*R);c.fillStyle="#fff";c.fillRect(-9,-2,18,4);c.restore();
  /* الطائرات */
  const{L}=D();HIT=[];
  for(const a of L.sort((x,y)=>(!!x.o)-(!!y.o))){const[x,y]=P(a.p);if(Math.hypot(x-cx,y-cy)>rad+4)continue;
    const mine=!!a.o,col=mine?tail(a):"#30d158",ang=((brg(AJF,a.p)-sw)%360+360)%360,glow=mine?1:Math.max(.45,1-ang/300);
    /* خط الاتجاه: موقعها بعد دقيقتين */
    if(a.air){const L2=a.gs*1.852/30*s;c.strokeStyle=mine?col:"rgba(48,209,88,"+(.6*glow)+")";c.lineWidth=mine?2:1.2;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.sin(a.trk*R)*L2,y-Math.cos(a.trk*R)*L2);c.stroke()}
    c.save();c.translate(x,y);c.rotate(a.trk*R);c.globalAlpha=glow;c.fillStyle=col;c.strokeStyle="#000";c.lineWidth=1.5;
    const z=mine?1.25:.85;c.beginPath();c.moveTo(0,-9*z);c.lineTo(6*z,7*z);c.lineTo(0,4*z);c.lineTo(-6*z,7*z);c.closePath();c.fill();c.stroke();c.restore();c.globalAlpha=1;
    if(SEL===a.cs){c.strokeStyle="#fff";c.lineWidth=1.5;c.beginPath();c.arc(x,y,15,0,7);c.stroke()}
    /* البطاقة: رحلاتنا دائماً، والباقي بالنداء والارتفاع */
    c.textAlign="left";const lx=x+11,ly=y-6;
    if(mine){const m=eta(a),t1=a.o.no+(m?"  ≈"+m+"m":""),t2=a.air?"FL"+Math.round(a.alt/100)+"  "+Math.round(a.dk)+"km":"GROUND";
      c.font="800 13px system-ui,-apple-system,sans-serif";const w=Math.max(c.measureText(t1).width,c.measureText(t2).width)+12;
      c.fillStyle="rgba(0,0,0,.75)";c.strokeStyle=col;c.lineWidth=1.5;c.beginPath();c.roundRect?c.roundRect(lx,ly-12,w,34,7):c.rect(lx,ly-12,w,34);c.fill();c.stroke();
      c.fillStyle="#fff";c.fillText(t1,lx+6,ly+3);c.font="600 11px ui-monospace,Menlo,monospace";c.fillStyle=col;c.fillText(t2,lx+6,ly+17)}
    else if(a.air){c.font="600 10.5px ui-monospace,Menlo,monospace";c.fillStyle="rgba(140,255,170,"+(.85*glow)+")";c.fillText(a.cs,lx,ly);c.fillText(String(Math.round(a.alt/100)).padStart(3,"0"),lx,ly+12)}
    c.textAlign="center";HIT.push([x,y,a])}
  c.restore();
  /* الإطار وعلامات الجهات */
  c.strokeStyle="rgba(48,209,88,.8)";c.lineWidth=2;c.beginPath();c.arc(cx,cy,rad,0,7);c.stroke();
  c.fillStyle="#30d158";c.font="700 12px system-ui,-apple-system,sans-serif";[["N",0],["E",90],["S",180],["W",270]].forEach(([t,a])=>c.fillText(t,cx+Math.sin(a*R)*(rad+8),cy-Math.cos(a*R)*(rad+8)+4));
  raf=requestAnimationFrame(draw)}

/* البيانات تُقرأ مرة كل ثانية بس (مو كل إطار) */
let DC=null,DCt=0;const D=()=>{const n=Date.now();if(!DC||n-DCt>1000){DC=planes();DCt=n;side()}return DC};

/* اللوحة تحت الرادار: الطائرة المختارة + رحلاتنا القادمة */
function side(){if(!el)return;const{L,rd,O}=DC,now=Date.now()/1000;
  const st=el.querySelector("#rdSt");st.textContent=rd?`${L.filter(a=>a.air).length} طائرة في الجو · تحديث قبل ${Math.max(0,Math.round(now-rd.at))} ث`:"الرادار يبدأ خلال دقيقة…";
  const a=SEL&&L.find(x=>x.cs===SEL),box=el.querySelector("#rdSel");
  if(a){const b=Math.round(brg(AJF,a.p)/45)%8,m=eta(a);
    box.innerHTML=`<b>${E(a.o?a.o.no:a.cs)}</b><span>${E([a.typ,a.fr&&a.to?a.fr+" ← "+a.to:""].filter(Boolean).join(" · "))}</span>
      <div class="rd-k"><div><small>الارتفاع</small>${a.air?Math.round(a.alt).toLocaleString("en")+" قدم":"على الأرض"}</div><div><small>السرعة</small>${a.air?Math.round(a.gs*1.852)+" كم/س":"—"}</div><div><small>من الجوف</small>${Math.round(a.dk)} كم ${DIR[b]}</div>${m?`<div><small>تصل الجوف</small>≈ ${m} د</div>`:""}</div>`;box.hidden=false}
  else box.hidden=true;
  /* رحلاتنا القادمة: كل رحلة وصول في الجو حتى لو بعيدة عن الرادار */
  const inb=L.filter(x=>x.o&&x.o.in&&x.air).sort((x,y)=>x.dk-y.dk);
  el.querySelector("#rdIn").innerHTML=inb.length?inb.map(x=>{const m=eta(x);return`<button data-cs="${E(x.cs)}" style="--t:${tail(x)}"><b>${E(x.o.no)}</b><span>${Math.round(x.dk)} كم${x.dk>RNG?" · خارج الرادار":""}</span><em>${m?"≈ "+m+" د":""}</em></button>`}).join(""):`<p>لا توجد رحلة قادمة للجوف في الجو الآن</p>`}

function css(){if(document.getElementById("rdCss"))return;const s=document.createElement("style");s.id="rdCss";s.textContent=`
#rd{position:fixed;inset:0;z-index:60;background:#000;color:#fff;display:flex;flex-direction:column;font-family:var(--body);overflow-y:auto;overscroll-behavior:contain}
#rd[hidden]{display:none}#rd *{box-sizing:border-box}
#rd .rd-t{display:flex;align-items:center;gap:10px;padding:calc(10px + env(safe-area-inset-top)) 14px 10px;position:sticky;top:0;background:#000;z-index:2}
#rd .rd-t button{border:0;background:none;color:#0a84ff;font:600 17px var(--body);display:flex;align-items:center;gap:4px;padding:6px 0}
#rd .rd-t div{flex:1;display:grid}#rd .rd-t b{font:700 17px var(--body)}#rd .rd-t small{color:#8e8e93;font-size:12px}
#rd canvas{width:100%;max-width:560px;aspect-ratio:1;margin:0 auto;display:block;touch-action:manipulation}
#rd .rd-r{display:flex;gap:6px;justify-content:center;padding:6px 14px}
#rd .rd-r button{border:0;border-radius:99px;padding:8px 16px;background:#1c1c1e;color:#fff;font:600 14px var(--body)}#rd .rd-r button[aria-pressed=true]{background:#30d158;color:#000}
#rd .rd-b{padding:8px 14px calc(24px + env(safe-area-inset-bottom));display:grid;gap:10px;max-width:560px;width:100%;margin:0 auto}
#rdSel{background:#1c1c1e;border-radius:16px;padding:12px 14px;display:grid;gap:4px}#rdSel>b{font:700 18px var(--body)}#rdSel>span{color:#8e8e93;font-size:13px;direction:ltr;text-align:right}
#rd .rd-k{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:6px;font:600 15px var(--body)}#rd .rd-k small{display:block;color:#8e8e93;font:500 12px var(--body)}
#rd h5{margin:4px 2px 0;font:600 13px var(--body);color:#8e8e93}
#rdIn{display:grid;gap:8px}#rdIn p{margin:0;color:#8e8e93;font-size:14px;background:#1c1c1e;border-radius:14px;padding:12px}
#rdIn button{border:0;border-inline-start:4px solid var(--t);background:#1c1c1e;color:#fff;border-radius:14px;padding:12px 14px;display:flex;align-items:center;gap:10px;font-family:var(--body);text-align:start}
#rdIn b{font:700 16px var(--body)}#rdIn span{flex:1;color:#8e8e93;font-size:13px}#rdIn em{font-style:normal;font:700 16px var(--body);color:#30d158}`;document.head.appendChild(s)}

function build(){css();el=document.createElement("div");el.id="rd";el.setAttribute("role","dialog");el.setAttribute("aria-label","رادار الجوف");
  el.innerHTML=`<div class="rd-t"><button type="button" data-x><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>رجوع</button><div><b>📡 رادار الجوف</b><small id="rdSt"></small></div></div>
  <canvas id="rdC" aria-label="شاشة الرادار"></canvas>
  <div class="rd-r">${[100,200,300].map(r=>`<button type="button" data-r="${r}" aria-pressed="${r===RNG}">${r} كم</button>`).join("")}</div>
  <div class="rd-b"><div id="rdSel" hidden></div><h5>🛬 رحلاتنا القادمة للجوف</h5><div id="rdIn"></div></div>`;
  document.body.appendChild(el);cv=el.querySelector("canvas");ctx=cv.getContext("2d");
  el.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
    if(b.dataset.x!=null){close();return}
    if(b.dataset.r){RNG=+b.dataset.r;try{localStorage.setItem("ajf_rad_rng",RNG)}catch(x){}el.querySelectorAll("[data-r]").forEach(x=>x.setAttribute("aria-pressed",x===b));side();return}
    if(b.dataset.cs){SEL=b.dataset.cs;const a=DC&&DC.L.find(x=>x.cs===SEL);if(a&&a.dk>RNG){const r=[100,200,300].find(v=>v>=a.dk);if(r){RNG=r;el.querySelectorAll("[data-r]").forEach(x=>x.setAttribute("aria-pressed",+x.dataset.r===r))}}DCt=0;el.scrollTo({top:0,behavior:"smooth"})}});
  cv.addEventListener("click",e=>{const b=cv.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let best=null,bd=28;for(const[hx,hy,a]of HIT){const d=Math.hypot(hx-x,hy-y);if(d<bd){bd=d;best=a}}SEL=best?best.cs:null;DCt=0});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&el&&!el.hidden&&!raf)raf=requestAnimationFrame(draw)})}

function open(){if(!el)build();el.hidden=false;SEL=null;DC=null;geo();
  const tick=()=>{if(!el||el.hidden)return;if(!document.hidden)Promise.resolve(loadRelay()).then(()=>{DCt=0}).catch(()=>{})};
  tick();clearInterval(poll);poll=setInterval(tick,15000);if(!raf)raf=requestAnimationFrame(draw);
  if(!G.TRKMAP)ldJs("trkmap.js?v=1").then(geo).catch(()=>{})}
function close(){if(!el)return;el.hidden=true;clearInterval(poll);if(raf)cancelAnimationFrame(raf);raf=0}
G.RAD={open,close};
})(window);
