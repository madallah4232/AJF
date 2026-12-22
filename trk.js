/* =====================================================================
   شاشة التتبع: الخريطة والطائرة والكرت. العرض فقط؛ البيانات والحسابات من openTrack في index.html
   🔋 رسم واحد مع كل تحديث أو لمسة، بدون أي حركة مستمرة. الخريطة الليلية والنهارية بدون إنترنت.
   ===================================================================== */
(()=>{
const M=window.TRKMAP,$=i=>document.getElementById(i),R=Math.PI/180,SW=1700,SY=-41.13768200192672*20;
const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
const DIR=["شمال","شمال شرق","شرق","جنوب شرق","جنوب","جنوب غرب","غرب","شمال غرب"];
const km=(a,b)=>12742*Math.asin(Math.sqrt(Math.sin((b[0]-a[0])*R/2)**2+Math.cos(a[0]*R)*Math.cos(b[0]*R)*Math.sin((b[1]-a[1])*R/2)**2));
const brg=(a,b)=>(Math.atan2(Math.sin((b[1]-a[1])*R)*Math.cos(b[0]*R),Math.cos(a[0]*R)*Math.sin(b[0]*R)-Math.sin(a[0]*R)*Math.cos(b[0]*R)*Math.cos((b[1]-a[1])*R))/R+360)%360;
const pr=p=>[p[1]*20,-Math.log(Math.tan(Math.PI/4+p[0]*R/2))/R*20];
const gc=(a,b,t)=>{const v=p=>[Math.cos(p[0]*R)*Math.cos(p[1]*R),Math.cos(p[0]*R)*Math.sin(p[1]*R),Math.sin(p[0]*R)],A=v(a),B=v(b),d=Math.acos(Math.min(1,A[0]*B[0]+A[1]*B[1]+A[2]*B[2]));if(d<1e-6)return a;
  const x=A.map((q,i)=>(Math.sin((1-t)*d)*q+Math.sin(t*d)*B[i])/Math.sin(d));return[Math.atan2(x[2],Math.hypot(x[0],x[1]))/R,Math.atan2(x[1],x[0])/R]};
/* شكل الارتفاع التوضيحي 0..1: صعود ثم تحليق ثم نزول */
const sm=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)},lev=p=>Math.min(sm(p/.2),sm((1-p)/.27));

document.head.insertAdjacentHTML("beforeend",`<style>
.trk.v2:not([hidden]){display:flex;flex-direction:column}
.trk.v2>.trk-top{flex:none}
.trk.v2>#map,.trk.v2>.trk-card,.trk.v2 #trkLive{display:none}
#tk{flex:1;min-height:0;display:flex;flex-direction:column;--c:#30d158;color:#fff;font-family:var(--body)}
#tk *{box-sizing:border-box;min-width:0}#tk button{font:inherit;color:#fff;cursor:pointer}
#tkN{background:#1c1c1e;padding:8px 16px;font-size:15px;font-weight:600;display:flex;gap:10px;align-items:center;justify-content:space-between;line-height:1.35}
#tkN span{font-weight:400;color:#c7c7cc}#tkN em{font-style:normal;font-size:12.5px;font-weight:700;background:var(--c);color:#000;border-radius:99px;padding:4px 10px;white-space:nowrap;flex:none}
#tkB{flex:1;min-height:200px;position:relative;overflow:hidden;background:#0c1d29;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;--halo:#0b0c0d;--lab:#fff;--lab2:#dfe4e8}
#tkB.tk-day{background:#a9cfe0;--halo:#fff;--lab:#111;--lab2:#33383d}#tkB.tk-sat{background:#04060f}
#tkI{position:absolute;inset:0;display:none}#tkB.tk-sat #tkI{display:block}#tkI img{position:absolute;left:0;top:0;transform-origin:0 0;max-width:none;pointer-events:none}
#tkI::after{content:"";position:absolute;inset:0;background:#0000003d}
#tkM{position:absolute;inset:0;width:100%;height:100%;direction:ltr}#tkM text{font-family:inherit;direction:rtl;text-anchor:middle;paint-order:stroke;stroke-linejoin:round}
#tkL{position:absolute;left:10px;bottom:10px;display:flex;background:#000;border-radius:12px;padding:2px}
#tkL button{border:0;background:none;min-height:40px;border-radius:10px;font-size:13px;padding:0 9px}#tkL button[aria-pressed=true]{background:#48484a;font-weight:700}
#tkF{position:absolute;right:10px;bottom:10px;min-height:44px;border:0;border-radius:12px;background:#000;padding:0 14px;font-size:14px;font-weight:600}#tkF[hidden]{display:none}
#tkC{position:absolute;right:4px;top:3px;font-size:10px;color:#fff;background:#0009;border-radius:4px;padding:1px 5px;display:none;direction:ltr}#tkB.tk-sat #tkC{display:block}
.tkc{background:#1c1c1e;padding:12px 16px calc(12px + env(safe-area-inset-bottom));display:grid;gap:10px}
.tkt{display:flex;justify-content:space-between;align-items:end;gap:12px}
.tkl{font-size:14px;color:#aeaeb2;margin-bottom:4px}.tkb{font-size:42px;font-weight:700;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap}.tkb.w{font-size:27px;line-height:1.25}.tkb small{font-size:17px;font-weight:600;margin-inline-start:5px}
.tke{text-align:end}.tke b{font-size:24px;line-height:1.1;display:block;font-variant-numeric:tabular-nums}.tke em{font-style:normal;font-size:14px}
#tkP{display:block;width:100%;height:62px;direction:ltr}#tkP text{font-family:inherit;direction:rtl}
.tkx{display:flex;justify-content:space-between;font-size:14px;color:#d1d1d6}
#tkK{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));row-gap:8px;border-top:.5px solid #48484a;padding-top:9px}
#tkK div{padding-inline:10px 4px;border-inline-start:.5px solid #48484a}#tkK div:nth-child(3n+1){border:0;padding-inline-start:0}
#tkK span{display:block;font-size:13px;color:#aeaeb2}#tkK b{font-size:15.5px;line-height:1.3;display:block;font-variant-numeric:tabular-nums}
#tkO{font-size:12.5px;color:#aeaeb2;text-align:center}#tkO a{color:#ff9f0a;white-space:nowrap}#tkO:empty{display:none}
@media(max-height:700px){.tkb{font-size:34px}#tkP{height:54px}.tkc{gap:7px}}
</style>`);
$("trk").classList.add("v2");
$("trk").insertAdjacentHTML("beforeend",`<div id="tk"><div id="tkN"></div>
<div id="tkB"><div id="tkI"><img id="tkS" alt="" draggable="false"></div><svg id="tkM" role="img" aria-label="خريطة المسار وموقع الطائرة"></svg><span id="tkC">Imagery © Esri, Maxar, Earthstar Geographics</span>
<div id="tkL"><button data-y="sat">قمر صناعي</button><button data-y="night">ليلية</button><button data-y="day">نهارية</button></div><button id="tkF"></button></div>
<section class="tkc"><div class="tkt"><div><div class="tkl" id="tk1"></div><div class="tkb" id="tk2"></div></div><div class="tke"><div class="tkl" id="tk3"></div><b id="tk4"></b><em id="tk5"></em></div></div>
<div><svg id="tkP" role="img" aria-label="مقطع جانبي توضيحي لمراحل الرحلة"></svg><div class="tkx"><span id="tk6"></span><span id="tk7"></span></div></div><div id="tkK"></div><div id="tkO"></div></section></div>`);

/* ---------- الطائرة (المقدمة لأعلى): نصف أيمن يُعكس لليسار ---------- */
const BODY="M0-31C2.5-29.5 3.5-25.500 3.500-20L3.500 13C3.300 20 1.700 27 0 31C-1.700 27-3.300 20-3.500 13L-3.500-20C-3.500-25.500-2.500-29.500 0-31Z",
 WING="M2.500-8L8-3.500L27 9.800Q28.800 11.500 28.800 14.500L26 13.300L13 8.300L2.500 7.800Z",TAILP="M1.500 19.500L10.500 26Q11.300 27 11.300 29L1 26.800Z",ENG="M8.200-8.500Q10.400-9.900 12.600-8.500L12.400 0L8.400 0Z";
const two=s=>s+`<g transform="scale(-1 1)">${s}</g>`,SHAPE=two(`<path d="${WING}"/><path d="${TAILP}"/><path d="${ENG}"/>`)+`<path d="${BODY}"/>`;
const plane=(hd,h,tail,z)=>`<g transform="translate(${h*13*z} ${h*19*z}) rotate(${hd}) scale(${z*(1-h*.14)})" fill="#000" opacity="${.5-h*.16}">${SHAPE}</g>
<g transform="rotate(${hd}) scale(${z})"><g stroke="#0b0c0d" stroke-width="2.600" stroke-linejoin="round" fill="#0b0c0d">${SHAPE}</g>
${two(`<path d="${ENG}" fill="#8d959d"/><path d="M8.300-8.300Q10.400-9.700 12.500-8.300L12.450-6.600L8.350-6.600Z" fill="#e9edf0"/><path d="${WING}" fill="url(#tkw)"/><path d="M4 5.500L13 6L25.500 11.200" fill="none" stroke="#8b949c" stroke-width=".7"/><path d="M25.800 9L27 9.800Q28.800 11.500 28.800 14.500L27.200 13.800Q27 11 25.800 9Z" fill="${tail}"/><path d="${TAILP}" fill="url(#tkw)"/>`)}
<path d="${BODY}" fill="url(#tkb)"/><path d="M-2.100-25.800Q0-28 2.100-25.800L2.600-23.200Q0-24.600-2.600-23.200Z" fill="#12202b"/><path d="M0 14L1.300 20L.8 30.500L-.8 30.500L-1.300 20Z" fill="${tail}"/>
<circle cx="-28.300" cy="12.500" r="1.700" fill="#ff3b30"/><circle cx="28.300" cy="12.500" r="1.700" fill="#34e36a"/></g>`;
const DEFS=`<defs><linearGradient id="tkb"><stop offset="0" stop-color="#c3cad0"/><stop offset=".4" stop-color="#fff"/><stop offset="1" stop-color="#aab3bb"/></linearGradient><linearGradient id="tkw"><stop offset="0" stop-color="#f4f6f8"/><stop offset="1" stop-color="#bcc5cc"/></linearGradient><linearGradient id="tkg" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>`;

let D=null,full=false,man=null,cur=null,lay="night";
try{const v=localStorage.getItem("ajf_trklay");if(["sat","night","day"].includes(v))lay=v}catch(e){}

/* ---------- بلاطات القمر الصناعي (Esri): بس المعروض، وبس إذا اختارها الموظف ---------- */
const tiles=new Map();
function sat(W,H){
  const{k,tx,ty}=cur,S=$("tkS");if(!S.getAttribute("src"))S.src="trksat.jpg";
  S.style.width=SW+"px";S.style.transform=`translate(${480*k+tx}px,${SY*k+ty}px) scale(${720*k/SW})`;
  const z=Math.max(4,Math.min(13,Math.ceil(Math.log2(7200*k/256)))),n=2**z,s=7200*k/n,ox=-3600*k+tx,oy=-3600*k+ty,want=new Set();
  for(let x=Math.floor(-ox/s);x*s+ox<W;x++)for(let y=Math.max(0,Math.floor(-oy/s));y*s+oy<H&&y<n;y++){if(x<0||x>=n)continue;const id=z+"/"+y+"/"+x;want.add(id);
    if(!tiles.has(id)){const i=new Image();i.alt="";i.draggable=false;i.style.opacity=0;i.onload=()=>{i.style.opacity=1;i.ok=1;prune()};i.onerror=()=>{i.remove();i.ok=1;i.bad=1;prune()};i.src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/"+id;$("tkI").appendChild(i);tiles.set(id,i)}}
  const place=()=>{for(const[id,i]of tiles){const[a,b,c]=id.split("/").map(Number),q=7200*cur.k/2**a;i.style.transform=`translate(${-3600*cur.k+cur.tx+c*q}px,${-3600*cur.k+cur.ty+b*q}px) scale(${q/256+.002})`}};
  const prune=()=>{if(prune.want!==want&&sat.want!==want)return;if([...want].every(id=>{const i=tiles.get(id);return i&&i.ok}))for(const[id,i]of tiles)if(!want.has(id)){i.onload=i.onerror=null;i.remove();tiles.delete(id)}};
  sat.want=want;place();prune()}
function satOff(){for(const i of tiles.values()){i.onload=i.onerror=null;i.remove()}tiles.clear();sat.want=null}

function draw(){
  if(!D||$("trk").hidden)return;const d=D,W=$("tkB").clientWidth,H=$("tkB").clientHeight;if(!W||!H)return;
  const fly=d.mode==="live"||d.mode==="est",stops=d.stops,A=stops[0].p,B=stops[1]?stops[1].p:A,last=stops[stops.length-1].p,p=Math.max(0,Math.min(1,d.pct||0)),pos=d.pos;
  /* خط المسار: المقطوع من المصدر للطائرة، والباقي من الطائرة الحقيقية للوجهة */
  const gone=[...Array(25)].map((_,i)=>gc(A,pos,i/24)),rest=[...Array(33)].map((_,i)=>gc(pos,B,i/32)),next=[];
  for(let i=1;i<stops.length-1;i++)next.push([...Array(25)].map((_,j)=>gc(stops[i].p,stops[i+1].p,j/24)));
  const fl=[...(fly&&!full?gone.slice(Math.round(24*(1-Math.min(1,.14/Math.max(p,.01))))):gone),...rest,...next.flat(),last].map(pr),xs=fl.map(q=>q[0]),ys=fl.map(q=>q[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const ak=Math.max(.3,Math.min((W-130)/Math.max(x1-x0,1),(H-158)/Math.max(y1-y0,1),9));
  cur=man||{k:ak,tx:W/2-ak*(x0+x1)/2,ty:H/2-20-ak*(y0+y1)/2};const{k,tx,ty}=cur;
  $("tkB").className="tk-"+lay;document.querySelectorAll("#tkL button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.y===lay));
  $("tkF").hidden=!fly&&!man;$("tkF").textContent=man?(fly?"ارجع للطائرة":"ارجع للمسار"):full?"قرّب":"المسار كامل";
  if(lay==="sat")sat(W,H);else if(tiles.size)satOff();
  const S=q=>{const a=pr(q);return[a[0]*k+tx,a[1]*k+ty]},ln=a=>"M"+a.map(q=>S(q).map(v=>v.toFixed(1)).join(" ")).join("L");
  const P=S(pos),to=S(p>=1?B:gc(pos,B,.04)),fr=S(p>=1?gc(A,B,.96):pos);let dx=to[0]-fr[0],dy=to[1]-fr[1],L=Math.hypot(dx,dy)||1;
  const hd=d.mode==="live"&&d.track!=null?d.track:Math.atan2(dx,-dy)/R;
  const n=[-dy/L,dx/L],sd=Math.abs(dy)>Math.abs(dx)?(n[0]>0?1:-1):(n[1]<0?1:-1),N=[n[0]*sd,n[1]*sd];
  const used=[],hit=b=>used.some(u=>Math.abs(u[0]-b[0])<(u[2]+b[2])/2&&Math.abs(u[1]-b[1])<(u[3]+b[3])/2);
  const txt=(x,y,s,z,w,c)=>`<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-size="${z}" font-weight="${w}" fill="${c}" stroke="var(--halo)" stroke-width="${z>14?4:3}">${esc(s)}</text>`;
  const col={night:["#242628","#34373a","#5a5f64"],day:["#e4dccb","#f5efe2","#a79c86"],sat:["none","none","#ffffff88"]}[lay];
  let o=DEFS+`<g transform="translate(${tx} ${ty}) scale(${k})"><path d="${M.land}" fill="${col[0]}"/><path d="${M.sa}" fill="${col[1]}"/><path d="${M.bd}" fill="none" stroke="${col[2]}" stroke-width="1.2" vector-effect="non-scaling-stroke"/></g>`;
  for(const q of next)o+=`<path d="${ln(q)}" fill="none" stroke="#000" stroke-width="7" stroke-linecap="round" opacity=".35"/><path d="${ln(q)}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 8" opacity=".9"/>`;
  o+=`<path d="${ln([...gone,...rest])}" fill="none" stroke="#000" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity=".4"/>`;
  if(p<1)o+=`<path d="${ln(rest)}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".8"/>`;
  if(p>0){const a=S(A);o+=`<defs><linearGradient id="tkr" gradientUnits="userSpaceOnUse" x1="${P[0]}" y1="${P[1]}" x2="${a[0]}" y2="${a[1]+.01}"><stop offset="0" stop-color="var(--c)"/><stop offset="1" stop-color="var(--c)" stop-opacity=".3"/></linearGradient></defs><path d="${ln(gone)}" fill="none" stroke="url(#tkr)" stroke-width="7" stroke-linecap="round"/>`}
  /* المحطات */
  stops.forEach((s,i)=>{const a=S(s.p),ot=S((stops[i+1]||stops[i-1]||s).p),at=!d.nop&&km(s.p,pos)<5?10:0,up=ot[1]<a[1]-12?30+at:-18-at;if(a[1]>H-20||a[1]<-10||a[0]<8||a[0]>W-8)return;
    const s0=s.n+" "+s.c,w=s0.length*9;o+=`<circle cx="${a[0]}" cy="${a[1]}" r="8" fill="#fff" stroke="#000" stroke-width="3"/>`+txt(Math.max(w/2+4,Math.min(W-w/2-4,a[0])),a[1]+up,s0,16,700,"var(--lab)");used.push([a[0],a[1]+up-5,w+8,26],[...a,24,24])});
  let tag="";
  if(fly&&d.left!=null){const w=82,h=42,c=[Math.min(W-w/2-6,Math.max(w/2+6,P[0]+N[0]*76)),Math.min(H-h/2-60,Math.max(h/2+6,P[1]+N[1]*54))];used.push([...c,w+6,h+6]);
    if(P[0]>-20&&P[0]<W+20&&P[1]>-20&&P[1]<H+20)tag=`<line x1="${P[0]}" y1="${P[1]}" x2="${c[0]}" y2="${c[1]}" stroke="var(--c)" stroke-width="2"/><rect x="${c[0]-w/2}" y="${c[1]-h/2}" width="${w}" height="${h}" rx="12" fill="var(--c)"/><text x="${c[0]}" y="${c[1]-2}" font-size="17" font-weight="700" fill="#000">${d.left} د</text><text x="${c[0]}" y="${c[1]+15}" font-size="13" font-weight="600" fill="#000">${d.rem} كم</text>`}
  if(!d.nop)used.push([...P,50,50]);/* nop = موقع الطائرة غير معروف: المسار بدون طائرة */
  /* علامات 30 و20 و10 دقائق قبل الهبوط (بنفس معدل الوقت المتبقي المكتوب) */
  if(d.left>0&&p<1&&d.ticks!==false)[30,20,10].forEach(m=>{if(m>=d.left)return;const t=1-(d.ticks?d.ticks[m]:m/d.left);if(t<.06)return;const a=S(gc(pos,B,t)),l=[a[0]-N[0]*30,a[1]-N[1]*22+5],b=[l[0],l[1]-5,40,20];
    o+=`<line x1="${a[0]-N[0]*9}" y1="${a[1]-N[1]*9}" x2="${a[0]+N[0]*9}" y2="${a[1]+N[1]*9}" stroke="var(--lab)" stroke-width="3" stroke-linecap="round"/>`;if(!hit(b)){used.push(b);o+=txt(l[0],l[1],m+" د",14,700,"var(--lab)")}});
  /* المدن والقرى: الأهم ثم الأقرب للمسار، بدون تداخل، وتزيد مع التقريب */
  const way=[...gone.filter((_,i)=>i%3===0),...rest.filter((_,i)=>i%3===0)].map(S);for(const q of[...gone,...rest,...next.flat()])used.push([...S(q),14,14]);
  const mx=k>1.5?4:k>1?3:2,Z=[0,15,14,12.5,12],vis=[],skip=new Set(stops.map(s=>s.n));
  for(const c of M.places){if(c[3]>mx)break;if(skip.has(c[0]))continue;const x=c[2]*20*k+tx;if(x<30||x>W-30)continue;const q=S([c[1],c[2]]);if(q[1]<20||q[1]>H-60)continue;
    let e=1e9;for(const w of way)e=Math.min(e,Math.hypot(q[0]-w[0],q[1]-w[1]));vis.push([c,q,c[3]*60+e*.6+Math.hypot(q[0]-P[0],q[1]-P[1])*.25])}
  vis.sort((a,b)=>a[2]-b[2]);let n4=0;const cap=k>4?60:26;
  for(const[c,q]of vis){const z=Z[c[3]],b=[q[0],q[1]-7,c[0].length*z*.56+10,z+18];if(c[3]>2&&n4>=cap||hit(b))continue;if(c[3]>2)n4++;used.push(b);
    o+=`<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${c[3]<3?3.5:2.2}" fill="var(--lab)" stroke="var(--halo)" stroke-width="1.5"/>`+txt(q[0],q[1]-9,c[0],z,c[3]<3?700:500,c[3]<3?"var(--lab)":"var(--lab2)")}
  if(d.mode==="est")o+=`<circle cx="${P[0]}" cy="${P[1]}" r="32" fill="var(--c)" fill-opacity=".16" stroke="var(--c)" stroke-width="1.5" stroke-dasharray="4 5"/>`;
  if(fly)o+=`<g transform="translate(${P[0]} ${P[1]}) rotate(${hd})"><path d="M0-15L-13-60Q0-67 13-60Z" fill="url(#tkg)"/></g>`;
  o+=tag+(d.nop?"":`<g transform="translate(${P[0]} ${P[1]})">${plane(hd,fly?(d.alt!=null?Math.max(0,Math.min(1,d.alt/36000)):lev(p)):0,d.tail,fly?.7:.66)}</g>`);
  $("tkM").setAttribute("viewBox",`0 0 ${W} ${H}`);$("tkM").innerHTML=o}

/* أقرب قرية + المسافة والجهة من أقرب مدينة معروفة */
function near(pos){const nr=(mt,ex)=>{let b=null;for(const c of M.places){if(c[3]>mt)break;if(c[0]===ex)continue;const q=km(pos,[c[1],c[2]]);if(!b||q<b[1])b=[c,q]}return b};
  const ref=c=>`${Math.round(c[1])} كم ${DIR[Math.round(brg([c[0][1],c[0][2]],pos)/45)%8]} ${esc(c[0][0])}`,a=nr(4);
  if(a[1]>60){const c=nr(2);return c[1]>700?"":`<span>${ref(c)}</span>`}
  return`${a[1]<6?"فوق":"قرب"} ${esc(a[0][0])} <span>· ${ref(nr(2,a[0][0]))}</span>`}

function card(){
  const d=D,fly=d.mode==="live"||d.mode==="est",p=Math.max(0,Math.min(1,d.pct||0));
  $("tk").style.setProperty("--c",d.mode==="est"?"#ff9f0a":d.mode==="live"||p>=1?"#30d158":"#aeaeb2");
  $("tkN").innerHTML=`<div>${fly?near(d.pos)||"في الجو":esc(d.where||"")}</div><em class="${d.badge==="ملغاة"?"cx":d.badge==="متأخرة"?"dly":""}">${esc(d.badge)}</em>`;
  const B=d.big;$("tk1").textContent=B[0];$("tk2").innerHTML=esc(B[1])+(B[2]?`<small>${esc(B[2])}</small>`:"");$("tk2").className="tkb"+(/^[≈\s\d:]+$/.test(B[1])?"":" w");
  $("tk3").textContent=d.eta[0];$("tk4").textContent=d.eta[1];$("tk5").textContent=d.eta[2]||"";$("tk5").style.color=d.eta[3]||"#aeaeb2";
  $("tk6").textContent=d.ends[0];$("tk7").textContent=d.ends[1];
  $("tkK").innerHTML=d.kv.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join("");$("tkO").innerHTML=d.note||"";
  const w=$("tkP").clientWidth;if(!w)return;
  /* 🛬 مسار الاقتراب (22 ديسمبر · تجربة لمدالله فقط): آخر 40 كم قبل الجوف بإشارة حية — خط الهبوط 3° وموقع الطائرة عليه */
  const ap=d.mode==="live"&&typeof d.alt==="number"&&d.rem!=null&&d.rem<=40&&d.stops[d.stops.length-1].c==="AJF"&&typeof hOK==="function"&&hOK();
  $("tkP").style.height=ap?"132px":"";$("tkP").setAttribute("aria-label",ap?"مسار الاقتراب: ارتفاع الطائرة مقارنة بخط الهبوط":"مقطع جانبي توضيحي لمراحل الرحلة");
  if(ap){const H=132,EL=2261,agl=Math.max(0,d.alt-EL),ide=r=>Math.max(0,r-1.5)*172+50,X=r=>52+Math.min(40,r)/40*(w-78),Y=f=>H-26-Math.min(7600,f)/7600*(H-44);
    const dev=agl-ide(d.rem),st=Math.abs(dev)<=350?["على المسار ✓","#30d158"]:dev>0?["أعلى من المسار","#ffd60a"]:["أقل من المسار","#ff9f0a"],px=X(d.rem),py=Y(agl);
    const sl=Math.atan2(Y(ide(d.rem))-Y(ide(Math.max(0,d.rem-2))),X(d.rem)-X(Math.max(0,d.rem-2)))/R;
    $("tkP").setAttribute("viewBox",`0 0 ${w} ${H}`);$("tkP").setAttribute("preserveAspectRatio","none");
    $("tkP").innerHTML=`<rect x="0" y="0" width="${w}" height="${H}" rx="12" fill="#0b0d10"/>`
      +[10,20,30,40].map(k=>`<line x1="${X(k)}" y1="${H-26}" x2="${X(k)}" y2="18" stroke="#2c2c2e" stroke-width="1"/><text x="${X(k)}" y="${H-10}" font-size="11" fill="#8e8e93" text-anchor="middle">${k} كم</text>`).join("")
      +`<path d="M${X(0)} ${Y(ide(0)+350)}L${X(40)} ${Y(ide(40)+350)}L${X(40)} ${Y(Math.max(0,ide(40)-350))}L${X(0)} ${Y(0)}Z" fill="#30d158" fill-opacity=".12"/>`
      +`<path d="M${X(0)} ${Y(50)}L${X(40)} ${Y(ide(40))}" stroke="#30d158" stroke-width="2" stroke-dasharray="6 5"/>`
      +`<path d="M10 ${H-26}H${w-8}" stroke="#636366" stroke-width="2"/><rect x="12" y="${H-30}" width="40" height="5" rx="2" fill="#fff"/><text x="32" y="${H-10}" font-size="11" font-weight="700" fill="#fff" text-anchor="middle">AJF</text>`
      +`<line x1="${px}" y1="${py}" x2="${px}" y2="${H-26}" stroke="${st[1]}" stroke-width="1" stroke-dasharray="2 3"/>`
      +`<g transform="translate(${px} ${py}) rotate(${Math.max(-12,Math.min(12,sl))})"><path d="M-21 1C-19-3-15-4-11-4H11L17-12H21L18.5-3.5C17 1 12 3.5 4 3.5H-14C-18 3.5-20.5 3-21 1Z" fill="#fff" stroke="#1c1c1e" stroke-width="1.5"/><path d="M17-12H21L18.9-4.5L12.5-5.2Z" fill="${d.tail}"/></g>`
      +`<text x="${w-12}" y="22" font-size="15" font-weight="800" fill="${st[1]}" text-anchor="start">${st[0]}</text>`
      +`<text x="${w-12}" y="40" font-size="12" fill="#c7c7cc" text-anchor="start">${Math.round(agl/10)*10} قدم فوق المطار · خط الهبوط 3°</text>`;
    return}
  const fx=q=>w-10-q*(w-20),fy=q=>54-lev(q)*32,cv=(a,b)=>"M"+[...Array(61)].map((_,i)=>{const q=a+(b-a)*i/60;return fx(q).toFixed(1)+" "+fy(q).toFixed(1)}).join("L");
  const ph=!fly?(p>=1?"وصلت":"على الأرض"):p<.2?"صعود":p<.73?"تحليق":"نزول",sl=p<=0||p>=1||!fly?0:Math.atan2(fy(Math.min(1,p+.01))-fy(Math.max(0,p-.01)),fx(p+.01)-fx(p-.01))/R;
  $("tkP").setAttribute("viewBox",`0 0 ${w} 62`);$("tkP").setAttribute("preserveAspectRatio","none");
  $("tkP").innerHTML=`<path d="${cv(0,1)}L${fx(1)} 58L${fx(0)} 58Z" fill="#2c2c2e"/>`+(p>0?`<path d="${cv(0,p)}L${fx(p)} 58L${fx(0)} 58Z" fill="var(--c)" fill-opacity=".28"/>`:"")+`<path d="${cv(0,1)}" fill="none" stroke="#7c7c80" stroke-width="2"/>`+(p>0?`<path d="${cv(0,p)}" fill="none" stroke="var(--c)" stroke-width="3.5"${d.mode==="est"?' stroke-dasharray="7 5"':""}/>`:"")+`<path d="M4 58H${w-4}" stroke="#7c7c80" stroke-width="2"/>`
  +(d.nop?"":`<g transform="translate(${Math.max(24,Math.min(w-24,fx(p)))} ${fy(p)-4}) rotate(${sl?((sl+360)%360-180)*.5:0})"><path d="M-21 1C-19-3-15-4-11-4H11L17-12H21L18.500-3.500C17 1 12 3.500 4 3.500H-14C-18 3.500-20.500 3-21 1Z" fill="#fff" stroke="#1c1c1e" stroke-width="1.500"/><path d="M17-12H21L18.900-4.500L12.500-5.200Z" fill="${d.tail}"/><path d="M-5 0H4L11 5.500H6.500Z" fill="#9aa3ab"/><path d="M-18.500-1.500L-16-3H-14.500V-1.200Z" fill="#12202b"/></g>`
  +`<text x="${fx(p)>w/2?Math.max(40,Math.min(w-64,fx(p)-34)):Math.min(w-40,Math.max(64,fx(p)+34))}" y="${lev(p)>.6?46:20}" font-size="14" font-weight="700" fill="#fff" text-anchor="middle">${ph}</text>`)}

/* ---------- التحكم ---------- */
const box=$("tkB"),pt=new Map();let raf=0,tap=0;
const later=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})};
const xy=e=>{const b=box.getBoundingClientRect();return[e.clientX-b.left,e.clientY-b.top]};
const zoom=(x,y,f,dx=0,dy=0)=>{if(!cur)return;const k=Math.max(.3,Math.min(40,cur.k*f)),g=k/cur.k;man=cur={k,tx:x-(x-cur.tx)*g+dx,ty:y-(y-cur.ty)*g+dy};later()};
$("tkF").onclick=()=>{if(man)man=null;else full=!full;draw()};
$("tkL").onclick=e=>{const b=e.target.closest("button");if(!b)return;lay=b.dataset.y;try{localStorage.setItem("ajf_trklay",lay)}catch(x){}draw()};
box.onpointerdown=e=>{if(e.target.closest("button")||e.pointerType==="touch"&&e.clientX>innerWidth-22)return;/* طرف الشاشة للسحب رجوع */
  try{box.setPointerCapture(e.pointerId)}catch(x){}pt.set(e.pointerId,xy(e));if(pt.size===1){const t=Date.now(),q=xy(e);if(t-tap<300)zoom(...q,2);tap=t}else tap=0};
box.onpointermove=e=>{if(!pt.has(e.pointerId))return;const a=[...pt.values()],o=pt.get(e.pointerId),q=xy(e);
  if(a.length===1){const m=Math.hypot(q[0]-o[0],q[1]-o[1]);if(man||m>3){if(m>3)tap=0;zoom(0,0,1,q[0]-o[0],q[1]-o[1]);pt.set(e.pointerId,q)}return}
  const c=v=>[(v[0][0]+v[1][0])/2,(v[0][1]+v[1][1])/2,Math.hypot(v[0][0]-v[1][0],v[0][1]-v[1][1])],u=c(a);pt.set(e.pointerId,q);const v=c([...pt.values()]);zoom(u[0],u[1],v[2]/Math.max(1,u[2]),v[0]-u[0],v[1]-u[1])};
box.onpointerup=box.onpointercancel=e=>pt.delete(e.pointerId);
box.addEventListener("wheel",e=>{e.preventDefault();zoom(...xy(e),Math.exp(-e.deltaY*.002))},{passive:false});
if(window.ResizeObserver){const ro=new ResizeObserver(()=>{if(D&&!$("trk").hidden){draw();card()}});ro.observe(box)}

window.TRK={
  /* فتح رحلة جديدة: تصفير التقريب والبيانات القديمة */
  open(){D=null;full=false;man=null;pt.clear();$("tkM").innerHTML="";$("tkN").innerHTML="<div>جاري تحديد الموقع…</div>";for(const i of["tk1","tk2","tk3","tk4","tk5","tk6","tk7","tkK","tkO","tkP"])$(i).innerHTML=""},
  show(d){D=d;card();draw()},
  close(){D=null;satOff();$("tkM").innerHTML=""}
};
})();
