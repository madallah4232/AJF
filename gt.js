/* ---------- 🛫 لوحة البوابة GATE: تصعيد الركاب (أديل · عند تعطل GoNow وبدون طابعة) ----------
   تجربة لمدالله فقط. تقرأ ركاب «إنهاء الإجراءات اليدوي» من نفس الجهاز (ajf_ci2) وما تكتب عليها أبدًا.
   البوردنق مكتوب باليد (الاسم والمقعد والسكوينس)، فالتصعيد بكتابة المقعد أو السكوينس من الورقة: يطلع الراكب فورًا، وضغطة وحدة تصعّده.
   التصعيد محفوظ لحاله (ajf_gt1) ومربوط برحلة إنهاء الإجراءات نفسها، وينحذف تلقائيًا بعد يومين. ما فيه اتصال بالسيرفر.
   راكب ببوردنق أونلاين ما مر على الكاونتر (بدون عفش) ينضاف عند البوابة بعد ما يتأكد ما يتعارض مع أي راكب في القبول.
   الإقفال بمطابقة ثلاثية: الصاعدين في التطبيق = كعوب البوردنق المجموعة = عدّ الطاقم في الكابينة.
   كل عملية تنطبق على نسخة وتراجعها audit، وما تنحفظ إلا إذا سلمت. يحتاج محرّك ci.js (CI_ENG). */
(function(G){
"use strict";
/* ================= المحرّك (بدون شاشة — يختبره tools/gttest.mjs) ================= */
const KEEP=48*36e5,SEATRE=/^([1-9]|1[0-24-9]|2\d|3[0-2])[A-F]$/;
const dig=v=>String(v==null?"":v).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).trim();
const up=s=>String(s||"").toUpperCase().replace(/[-_.]/g," ").replace(/\s+/g," ").trim();
const tEnd=n=>up(n).replace(/ ?(MR|MRS|MS|MISS|MSTR|CHD)$/,"").replace(/\s/g,"");
const zoneOf=s=>{const r=parseInt(s,10);return r<=11?1:r<=22?2:3};
const seqOf=v=>{const m=/^(\d{1,4})[A-Z]?$/.exec(dig(v));return m?+m[1]:0};
const kgOf=b=>Math.round(b.reduce((s,x)=>s+(+x.kg||0),0)*10)/10;
const stop=m=>{const e=new Error(m);e.gt=1;throw e};
const hm=t=>{const d=new Date(t);return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};
const TY={M:"رجل",F:"امرأة",C:"طفل"};
function blank(S){return{v:1,k:S.at,rev:0,b:{},x:[],xn:1,call:0,closed:0,log:[],at:Date.now()}}
/* كل الركاب: اللي في القبول (c) + الأونلاين اللي انضافوا عند البوابة (x) */
function roster(S,g){
  const L=S.pax.map(p=>({k:"c"+p.id,name:p.name,pnr:p.pnr||"",seat:p.seat,seq:p.seq,ty:p.ty,inf:p.inf,src:p.st,vf:p.vf,mv:p.mv,bags:p.bags,pc:p.bags.length,kg:kgOf(p.bags),z:p.seat?zoneOf(p.seat):0,b:g.b["c"+p.id]||null}));
  for(const x of g.x)L.push({k:"x"+x.id,name:x.name,pnr:x.pnr,seat:x.seat,seq:x.seq,ty:x.ty,inf:x.inf,src:"ol",vf:1,mv:0,bags:[],pc:0,kg:0,z:zoneOf(x.seat),b:g.b["x"+x.id]||null});
  return L}
const entry=(S,g,k)=>roster(S,g).find(e=>e.k===k);
/* صعد ثم انحذف من القبول: اسمه محفوظ في سجل الصعود */
const orphans=(S,g)=>Object.keys(g.b).filter(k=>k[0]==="c"&&!S.pax.some(p=>"c"+p.id===k)).map(k=>g.b[k]);
/* القبول تغيّر بعد إضافة راكب أونلاين عند البوابة */
function conflicts(S,g){const E=[];for(const x of g.x){const s=S.pax.find(p=>p.seat===x.seat),q=S.pax.find(p=>p.seq===x.seq);
  if(s)E.push(`المقعد ${x.seat}: ${x.name} صعد عليه، والقبول سجّله على ${s.name}`);if(q&&q!==s)E.push(`السكوينس ${x.seq}: ${x.name} صعد به، والقبول سجّله على ${q.name}`)}return E}
/* بحث بالكتابة: أرقام فقط = سكوينس، رقم + حرف = مقعد */
function lookup(S,g,raw){const v=up(dig(raw)).replace(/\s/g,"");if(!v)return{e:"اكتب السكوينس أو المقعد"};const L=roster(S,g);
  if(/^\d{1,4}$/.test(v)){const e=L.find(x=>x.seq===+v);return e?{k:e.k}:{e:`السكوينس ${+v} مو مسجل في القبول`}}
  if(/^\d{1,2}[A-F]$/.test(v)&&!SEATRE.test(v))return{e:`المقعد ${v} غير موجود في الطائرة`};
  if(SEATRE.test(v)){const e=L.find(x=>x.seat===v);return e?{k:e.k}:{e:`المقعد ${v} ما عليه راكب مسجل`}}
  return{e:"اكتب السكوينس (أرقام) أو المقعد مثل 12C"}}
/* بوردنق مقروء بالباركود ← راكب في القبول، أو أونلاين جديد، أو خطأ */
function resolve(S,g,bp){const C=G.CI_ENG,e=C.match(S,bp);if(e)return{e};const l=bp.leg,nm=up(bp.name),L=roster(S,g);
  if(bp.isInf){const a=L.filter(x=>x.pnr&&x.pnr===l.pnr&&x.inf);return a.length?{inf:`رضيع ${nm}: يصعد مع ${a.map(x=>x.name).join(" أو ")}`}:{e:`بوردنق رضيع ${nm} وما فيه مرافق معه رضيع بنفس الحجز. راجع المشرف`}}
  const sq=seqOf(l.seq),same=L.find(x=>x.seq===sq);
  if(same){if(same.src==="mn")return{e:`السكوينس ${sq} منصرف يدويًا لـ ${same.name}. هذا البوردنق مو له. راجع المشرف`};
    if(tEnd(same.name)!==tEnd(nm))return{e:`السكوينس ${sq} مسجل على ${same.name}، والبوردنق باسم ${nm}. راجع المشرف`};
    if(same.seat!==l.seat)return{e:`مقعد ${same.name} في القبول ${same.seat||"—"}، والبوردنق ${l.seat}. راجع الكاونتر`};return{k:same.k}}
  const s=L.find(x=>x.seat===l.seat);if(s)return{e:`المقعد ${l.seat} مسجل على ${s.name}، والبوردنق باسم ${nm}. راجع المشرف`};
  if(l.pnr&&L.some(x=>x.pnr===l.pnr&&tEnd(x.name)===tEnd(nm)))return{e:`${nm} مسجل في القبول بمقعد ثاني. راجع الكاونتر`};
  return{ol:{name:nm,pnr:l.pnr||"",seat:l.seat,seq:sq,ty:bp.ty||"",inf:bp.inf?1:0}}}
const OPS={
  board(n,S,{k,m,ok}){const e=entry(S,n,k)||stop("الراكب غير موجود");if(e.b)stop(`${e.name} صعد قبل، الساعة ${hm(e.b.t)}`);
    if(e.mv||!e.seat)stop(`${e.name} ما له مقعد. ارجع لإنهاء الإجراءات`);if(e.src==="mn"&&!e.vf&&!ok)stop("البوردنق اليدوي ما تأكد عند الكاونتر. قارن الاسم والمقعد مع الورقة");
    n.b[k]={t:Date.now(),m:m||"",n:e.name,s:e.seat,q:e.seq};return`صعد ${e.name} · ${e.seat} · رقم ${e.seq}`},
  online(n,S,{bp,ty,inf}){const r=resolve(S,n,bp);if(r.e)stop(r.e);if(!r.ol)stop("هذا الراكب مسجل في القبول");if(!TY[ty])stop("حدد رجل أو امرأة أو طفل");
    const id=n.xn++,o=r.ol;n.x.push({id,name:o.name,pnr:o.pnr,seat:o.seat,seq:o.seq,ty,inf:inf&&ty!=="C"?1:0});n.b["x"+id]={t:Date.now(),m:"ol",n:o.name,s:o.seat,q:o.seq};
    return`صعد أونلاين ${o.name} · ${o.seat} · رقم ${o.seq}`},
  unboard(n,S,{k,r}){const b=n.b[k]||stop("هذا الراكب ما صعد");if(!r)stop("اختر السبب");delete n.b[k];if(k[0]==="x")n.x=n.x.filter(x=>"x"+x.id!==k);return`إنزال ${b.n} · ${b.s} · ${r}`},
  call(n,S,{z}){if(![0,1,2,3].includes(z))stop("زون غير صحيح");n.call=z;return z?"نداء زون "+z:"نداء الكل"},
  close(n,S,a){const B=blockers(S,n,a);if(B.length)stop(B[0]);const T=totals(S,n);n.closed={t:Date.now(),p:T.bd,i:T.infB,s:T.bd};return"إقفال البوابة: "+T.bd+" راكب"},
  open(n){n.closed=0;return"إعادة فتح البوابة"}};
/* المراجعة الشاملة لبيانات البوابة: فاضية = سليمة */
function audit(S,g){const E=[];
  if(!g||g.v!==1||typeof g.b!=="object"||!Array.isArray(g.x)||!Number.isInteger(g.xn)||!Array.isArray(g.log))return["بيانات البوابة تالفة"];
  if(g.k!==S.at)E.push("بيانات البوابة لرحلة ثانية");const ids=new Set(),seats=new Set(),seqs=new Set();
  for(const x of g.x){if(ids.has(x.id)||!Number.isInteger(x.id)||x.id>=g.xn)E.push("سجل أونلاين مكرر");ids.add(x.id);
    if(!SEATRE.test(x.seat)||seats.has(x.seat))E.push("مقعد أونلاين غير صحيح: "+x.seat);seats.add(x.seat);
    if(!Number.isInteger(x.seq)||x.seq<1||seqs.has(x.seq))E.push("سكوينس أونلاين غير صحيح: "+x.seq);seqs.add(x.seq);
    if(!TY[x.ty]||![0,1].includes(x.inf)||!x.name)E.push("بيانات ناقصة: "+(x.name||x.id));if(!g.b["x"+x.id])E.push("راكب أونلاين بدون صعود: "+x.name)}
  for(const k of Object.keys(g.b)){const b=g.b[k];if(!/^[cx]\d+$/.test(k)||!b||!Number.isFinite(b.t))E.push("سجل صعود تالف");else if(k[0]==="x"&&!ids.has(+k.slice(1)))E.push("صعود بدون راكب")}
  return E}
function totals(S,g){const L=roster(S,g),z=()=>({all:0,bd:0}),T={all:L.length,bd:0,rem:0,inf:0,infB:0,M:0,F:0,C:0,pcB:0,kgB:0,pcR:0,kgR:0,remBag:0,ol:g.x.length,Z:{1:z(),2:z(),3:z()}};
  for(const e of L){T.inf+=e.inf;const q=e.z?T.Z[e.z]:null;if(q)q.all++;
    if(e.b){T.bd++;T[e.ty]++;T.infB+=e.inf;T.pcB+=e.pc;T.kgB+=e.kg;if(q)q.bd++}else{T.rem++;T.pcR+=e.pc;T.kgR+=e.kg;if(e.pc)T.remBag++}}
  T.kgB=Math.round(T.kgB*10)/10;T.kgR=Math.round(T.kgR*10)/10;return T}
/* شروط إقفال البوابة: s = كعوب البوردنق، p = عدّ الكابينة، i = عدّ الرضع، off = تأكيد إنزال عفش اللي ما صعدوا */
function blockers(S,g,{s,p,i,off}={}){const B=[],T=totals(S,g);
  if(!S.closed)B.push("أقفل القبول في إنهاء الإجراءات أولًا");if(!T.bd)B.push("ما صعد أحد");
  for(const o of orphans(S,g))B.push(`${o.n} (${o.s}) صعد ثم انحذف من القبول. نزّله أو راجع الكاونتر`);B.push(...conflicts(S,g));
  if(T.remBag&&!off)B.push(`أكّد إنزال عفش اللي ما صعدوا: ${T.pcR} شنطة`);
  const ss=String(dig(s)),pp=String(dig(p)),ii=String(dig(i));
  if(!/^\d{1,3}$/.test(ss))B.push("اكتب عدد كعوب البوردنق المجموعة");else if(+ss!==T.bd)B.push(`الكعوب ${+ss} والصاعدين ${T.bd}. عدّ الكعوب مرة ثانية`);
  if(!/^\d{1,3}$/.test(pp))B.push("اكتب عدد الركاب في الكابينة");else if(+pp!==T.bd)B.push(`عدّ الكابينة ${+pp} والصاعدين ${T.bd}. أعد العدّ`);
  if(!/^\d{1,2}$/.test(ii))B.push("اكتب عدد الرضع في الكابينة");else if(+ii!==T.infB)B.push(`عدّ الرضع ${+ii} والمسجلين ${T.infB}. أعد العدّ`);
  return B.concat(audit(S,g))}
function apply(S,g,op,a){if(g.closed&&op!=="open")stop("البوابة مقفلة. افتحها أولًا للتعديل");
  const n=JSON.parse(JSON.stringify(g)),m=OPS[op](n,S,a||{}),E=audit(S,n);if(E.length)stop("انوقفت العملية: "+E[0]);
  n.rev++;n.log.push([Date.now(),m]);if(n.log.length>600)n.log=n.log.slice(-600);return n}
/* أرقام البوابة النهائية لـ Load Control */
function report(S,g){const T=totals(S,g),L=roster(S,g),no=L.filter(e=>!e.b),d=S.date?S.date.split("-").reverse().slice(0,2).join("/"):"";
  return[`GATE FINAL · F3 ${S.num||"—"} ${S.from||""}-${S.to||""} ${d}`.trim(),`PAX ${T.bd} (M ${T.M} / F ${T.F} / C ${T.C}) + INF ${T.infB}`,
    `ZONE 1: ${T.Z[1].bd} · ZONE 2: ${T.Z[2].bd} · ZONE 3: ${T.Z[3].bd}`,`BAGS ON BOARD: ${T.pcB} PCS / ${T.kgB} KG`,
    no.length?`NO SHOW ${no.length}: `+no.map(e=>`${e.name} ${e.seat||""}`.trim()).join(", "):"NO SHOW: NIL",
    T.pcR?`OFFLOAD ${T.pcR} PCS / ${T.kgR} KG · TAGS: `+no.flatMap(e=>e.bags.map(b=>b.t)).join(", "):"OFFLOAD: NIL",
    g.closed?`GATE CLOSED ${hm(g.closed.t)}`:"GATE OPEN"].join("\n")}
/* بوردنق أونلاين مكتوب من الورقة (ما مر على الكاونتر): يتحول لنفس شكل الباركود ويمر بنفس الفحوصات */
function handBp(S,{l,f,seat,seq,pnr,chk}){const k=G.CI_ENG.mkName(l,f);if(k.e)return{e:k.e};if(!S.num)return{e:"الرحلة بدون رقم. ابدأها برحلة محددة في إنهاء الإجراءات"};
  if(!chk)return{e:"طابق رقم الرحلة والتاريخ على البوردنق أولًا"};const st=up(dig(seat)).replace(/\s/g,""),sq=dig(seq);if(!SEATRE.test(st))return{e:"المقعد غير صحيح"};if(!/^\d{1,4}$/.test(sq)||!+sq)return{e:"السكوينس غير صحيح"};
  return{name:k.n,ty:"",inf:0,legs:[{pnr:up(pnr).replace(/\s/g,""),from:S.from,to:S.to,air:"F3",num:S.num,jd:S.jd,seat:st,seq:sq}]}}
const ENG={handBp,blank,roster,orphans,conflicts,lookup,resolve,apply,audit,totals,blockers,report,zoneOf,KEEP};
G.GT_ENG=ENG;
if(typeof document==="undefined")return;


/* ================= الشاشة ================= */
const KEY="ajf_gt1",DKEY="ajf_gt1d",DCI="ajf_gt_demo",E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const own=()=>{try{return hOK()}catch(e){return false}};
let el=null,S=null,g=null,DEMO_=0,V="pick",ERR="",RES=null,KP="",CF="",TAB="rem",Q="",D=null,SND=1,bad="",MAP=0,FROM="main";
const gk=()=>DEMO_?DKEY:KEY;
const rd=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}};
/* القبول: نسخة الجهاز الحقيقية (ajf_ci2) أو الرحلة التجريبية للبوابة (ما تلمس القبول الحقيقي أبدًا) */
function loadCI(){const d=rd(DEMO_?DCI:"ajf_ci2");if(!d||d.v!==2||Date.now()-d.at>KEEP)return null;try{G.CI_ENG.mig(d)}catch(e){}return G.CI_ENG.audit(d).length?null:d}
function loadG(){bad="";const x=rd(gk());if(x&&x.k===S.at&&!audit(S,x).length)return x;if(x&&x.k===S.at)bad="بيانات البوابة تالفة، وبدأت من جديد";return blank(S)}
function store(n){const s=JSON.stringify(n);try{localStorage.setItem(gk(),s);if(localStorage.getItem(gk())!==s)throw 0}catch(e){stop("ما انحفظ في الجهاز، فالعملية ملغاة")}g=n}
/* القبول ممكن يتغير من شاشة إنهاء الإجراءات: نقرأه من جديد قبل كل عملية */
function run(op,a){ERR="";try{const s=loadCI();if(!s)stop("رحلة إنهاء الإجراءات انحذفت من الجهاز");if(s.at!==S.at)stop("رحلة إنهاء الإجراءات تغيّرت");S=s;
    const x=rd(gk());if(x&&x.k===g.k&&x.rev!==g.rev){g=x;stop("بيانات البوابة تغيّرت من نافذة ثانية. أعد العملية")}
    store(apply(S,g,op,a));return g.log[g.log.length-1][1]}catch(e){ERR=e.gt?e.message:"خطأ غير متوقع، والعملية ملغاة";return""}}
/* صوت قصير: يتفعّل مع أول ضغطة (آيفون) */
let AC=null;const unlock=()=>{if(AC||!SND)return;try{AC=new(G.AudioContext||G.webkitAudioContext)();AC.resume()}catch(e){AC=null}};
function beep(ok){try{navigator.vibrate&&navigator.vibrate(ok?50:[90,60,90])}catch(e){}if(!SND||!AC)return;try{const t=AC.currentTime;(ok?[[1046,0,.09]]:[[240,0,.14],[240,.2,.14]]).forEach(([f,s,d])=>{const o=AC.createOscillator(),v=AC.createGain();o.frequency.value=f;o.type=ok?"sine":"square";v.gain.setValueAtTime(.0001,t+s);v.gain.exponentialRampToValueAtTime(ok?.25:.12,t+s+.01);v.gain.exponentialRampToValueAtTime(.0001,t+s+d);o.connect(v).connect(AC.destination);o.start(t+s);o.stop(t+s+d+.02)})}catch(e){}}
/* وميض كامل الشاشة (ما يمنع اللمس): أخضر صعد، أحمر خطأ، أصفر صعد مع ملاحظة */
function flash(c,big,sub){const f=el.querySelector("#gtF");f.className="fx "+c;f.innerHTML=`<b>${big}</b>${sub?`<span>${sub}</span>`:""}`;f.hidden=false;clearTimeout(flash.t);flash.t=setTimeout(()=>{f.hidden=true},c==="g"?700:1500)}
function result(ok,txt,e){RES={ok,txt,k:e&&e.k,t:Date.now()};beep(ok);
  if(ok)flash(e&&e.warn?"y":"g",e?`✓ ${E(e.seat)}`:"✓",e?`<bdi>${E(e.name)}</bdi> · زون ${e.z}${e.inf?" · + رضيع":""}${e.warn?"<br>"+E(e.warn):""}`:E(txt));else flash("r","⛔",E(txt))}
/* موعد إغلاق البوابة: أديل 20 دقيقة قبل STD (تعليمات المشرف)، وبداية الصعود 40 دقيقة */
function clockH(){try{if(!S.num||S.date!==iso(TODAY))return"";const f=flightsOn(TODAY).find(f=>/^F3/.test(f.n)&&dig(f.n).replace(/\D/g,"").replace(/^0+/,"")===S.num);if(!f)return"";
  const std=stdM(f),gc=std-20,l=gc-NOW.mins,c=l<=5?"r":l<=15?"y":"g",t=x=>fmt((x+1440)%1440);
  return`<div class="gc x${c}"><span>الصعود ${t(std-40)} · إغلاق البوابة <b>${t(gc)}</b> · STD ${t(std)}</span><b>${l>0?`باقي ${l} د`:l>-60?`تأخرت ${-l} د`:"—"}</b></div>`}catch(e){return""}}
const btn=(d,t,c="")=>`<button type="button" class="bt ${c}" ${d}>${t}</button>`;
const inp=(at,l,v="",x="")=>`<label class="sr"><span>${l}</span><input ${at} value="${E(v)}" autocomplete="off" spellcheck="false" dir="ltr" ${x}></label>`;
const srcT=e=>e.src==="ol"?"أونلاين عند البوابة":e.src==="on"?"بوردنق جاهز":"بوردنق يدوي";
const badge=e=>e.b?`<i class="xg">صعد ${hm(e.b.t)}</i>`:e.mv||!e.seat?`<i class="xr">بدون مقعد</i>`:e.src==="mn"&&!e.vf?`<i class="xy">ما تأكد</i>`:e.pc?`<i class="xo">🧳 ${e.pc}</i>`:`<i class="xm">زون ${e.z}</i>`;
const rowE=e=>`<button type="button" class="p${e.b?" pd":""}" data-k="${e.k}"><span class="sq" dir="ltr">${E(e.seat||"—")}</span><span><b dir="ltr">${E(e.name)}</b><small>رقم ${e.seq} · ${TY[e.ty]}${e.inf?" + رضيع":""} · ${srcT(e)}${e.pc?` · ${e.pc} شنطة`:""}</small></span>${badge(e)}</button>`;
const rowN=e=>e.seat?parseInt(e.seat,10)*10+"ABCDEF".indexOf(e.seat.slice(-1)):999;
const norm=s=>dig(s).toUpperCase().replace(/[^A-Z0-9 ]/g," ").replace(/\s+/g," ").trim();
function listH(){const L=roster(S,g),T=totals(S,g),w=norm(Q).split(" ").filter(Boolean);
  let R=L.filter(e=>TAB==="rem"?!e.b:!!e.b);if(TAB==="rem"&&g.call)R=R.filter(e=>e.z===g.call||!e.z);
  if(w.length)R=L.filter(e=>{const t=norm(e.name).split(" ").concat(e.seat||"",String(e.seq),e.pnr,e.bags.map(b=>b.t.slice(-6)));return w.every(x=>t.some(y=>y.startsWith(x)))});
  R.sort(TAB==="bd"&&!w.length?(a,b)=>b.b.t-a.b.t:(a,b)=>(b.pc>0)-(a.pc>0)||rowN(a)-rowN(b));
  return`<div class="sg" role="tablist">${[["rem","باقي",T.rem],["bd","صعدوا",T.bd]].map(([k,t,n])=>`<button type="button" role="tab" data-tab="${k}" aria-selected="${TAB===k}">${t} <b>${n}</b></button>`).join("")}</div>
  ${L.length>6?`<label class="sr"><input id="gtQ" value="${E(Q)}" placeholder="ابحث بالاسم أو المقعد أو السكوينس أو التاق" autocomplete="off" spellcheck="false" dir="ltr" aria-label="بحث"></label>`:""}
  <div id="gtR">${R.slice(0,250).map(rowE).join("")||`<p class="hn">${w.length?"ما فيه نتيجة.":TAB==="rem"?g.call?"خلص زون "+g.call+" 👍":"صعد الكل 👍":"ما صعد أحد إلى الآن."}</p>`}</div>`}
/* شريط علوي صغير عشان لوحة الأرقام تبقى قريبة من الإبهام */
function head(){const T=totals(S,g),O=orphans(S,g),X=conflicts(S,g),p=T.all?Math.round(T.bd*100/T.all):0;
  return`${clockH()}<div class="hd"><div class="hb"><i style="width:${p}%"></i></div><div class="hs"><div><b>${T.bd}<em>/${T.all}</em></b><small>صعدوا</small></div><div><b>${T.rem}</b><small>باقي</small></div><div><b>${T.infB}<em>/${T.inf}</em></b><small>رضع</small></div><div class="${T.remBag?"o":""}"><b>${T.remBag}</b><small>باقي بعفش</small></div></div></div>
  ${S.closed?"":`<div class="wn">⚠️ القبول لسه مفتوح في إنهاء الإجراءات. الأعداد ممكن تزيد.</div>`}
  ${O.map(o=>`<div class="er">⛔ ${E(o.n)} (${E(o.s)}) صعد ثم انحذف من القبول</div>`).join("")}${X.map(x=>`<div class="er">⛔ ${E(x)}</div>`).join("")}`}
const zcH=()=>{const T=totals(S,g);return`<div class="zc" role="group" aria-label="نداء الزون">${[0,3,2,1].map(z=>{const q=z?T.Z[z]:{all:T.all,bd:T.bd};return`<button type="button" data-z="${z}" aria-pressed="${g.call===z}">${z?"زون "+z:"الكل"}<small>${q.all-q.bd} باقي</small></button>`}).join("")}</div>`};
const resH=()=>RES&&Date.now()-RES.t<6e4?`<div class="${RES.ok?"okm":"er"}" role="status">${RES.ok?"✅":"⛔"} ${E(RES.txt)}${RES.ok&&RES.k&&g.b[RES.k]&&!g.closed?` <button type="button" class="ux" data-undo="${RES.k}">تراجع</button>`:""}</div>`:"";
/* اللوحة: يكتب من الورقة، والراكب يطلع وهو يكتب. أرقام فقط = سكوينس، رقم + حرف = مقعد */
function kpRes(){if(!KP)return null;const r=lookup(S,g,KP);return r.k?{e:entry(S,g,r.k)}:{err:r.e}}
function kpCard(){const v=up(KP),isSeat=/[A-F]$/.test(v),r=kpRes();
  const lab=`<div class="kd" dir="ltr"><small dir="rtl">${!KP?"اكتب من البوردنق المكتوب":isSeat?"مقعد":"سكوينس"}</small><b>${E(KP)||"&nbsp;"}</b></div>`;
  if(!r)return lab+`<div class="pv em"><p>اكتب <b>المقعد</b> (مثل 12C) أو <b>السكوينس</b> (مثل 185) من البوردنق، والراكب يطلع هنا.</p></div>`;
  if(r.err){const nf=/مو مسجل|ما عليه/.test(r.err),part=!isSeat&&/^\d$/.test(v),two=!isSeat&&/^\d\d$/.test(v);
    return lab+`<div class="pv ${part?"em":"bad"}"><p>${part?"كمّل الكتابة، أو أضف حرف المقعد.":E(r.err)+(two?"، أو أضف حرف المقعد.":"")}</p>${nf&&!part?btn("data-oln","بوردنق أونلاين ما مر على الكاونتر؟ أضفه"):""}</div>`}
  const e=r.e,st=e.b?"dn":e.mv||!e.seat?"bad":e.src==="mn"&&!e.vf?"wr":"ok";
  return lab+`<div class="pv ${st}"><div class="pr"><b class="ps" dir="ltr">${E(e.seat||"—")}</b><div><b dir="ltr">${E(e.name)}</b><small>رقم ${e.seq} · زون ${e.z||"—"} · ${TY[e.ty]}${e.inf?" + رضيع":""}${e.pc?` · 🧳 ${e.pc}`:""}</small><small>${srcT(e)}</small></div></div>
    ${e.b?`<p>صعد قبل، الساعة ${hm(e.b.t)}</p>`:e.mv||!e.seat?`<p>ما له مقعد. ارجع لإنهاء الإجراءات.</p>`:e.src==="mn"&&!e.vf?`<p>⚠️ البوردنق ما تأكد عند الكاونتر. قارن الاسم والمقعد والسكوينس مع الورقة.</p>`:""}
    ${g.call&&e.z&&e.z!==g.call&&!e.b?`<p class="hn">زونه ${e.z} والنداء الحالي زون ${g.call}.</p>`:""}</div>`}
function kpBtn(){const r=kpRes(),e=r&&r.e,ok=e&&!e.b&&e.seat&&!e.mv,wr=ok&&e.src==="mn"&&!e.vf;
  return`<button type="button" class="bt go big${ok?"":" off"}" data-go>${!ok?"✓ صعّد":wr&&CF!==e.k?"قارنت الورقة؟ اضغط للتأكيد":`✓ صعّد ${E(e.seat)}`}</button>`}
const KEYS=["1","2","3","4","5","6","7","8","9","⌫","0","مسح"];
function kpH(){return`<div class="kpc"><div id="gtK">${kpCard()}</div><div class="kb" dir="ltr">${KEYS.map(k=>`<button type="button" data-kp="${k}" class="${k==="⌫"||k==="مسح"?"dl":""}" aria-label="${k==="⌫"?"مسح حرف":k}">${k}</button>`).join("")}</div><div class="kl" dir="ltr">${[..."ABCDEF"].map(c=>`<button type="button" data-kp="${c}">${c}</button>`).join("")}</div><div id="gtG">${kpBtn()}</div></div>`}
const kpUpd=()=>{const a=el.querySelector("#gtK"),b=el.querySelector("#gtG");if(a)a.innerHTML=kpCard();if(b)b.innerHTML=kpBtn()};
function mainV(){if(MAP)return head()+resH()+zcH()+mapH();
  return head()+resH()+(g.closed?`<div class="okm">🔒 البوابة مقفلة الساعة ${hm(g.closed.t)} · ${g.closed.p} راكب.</div>`:kpH())+zcH()+
    listH()+`<div class="g2">${btn('data-v="close"',g.closed?"📋 الأرقام النهائية":"📋 إقفال البوابة","go")}${btn("data-map","🛩 خريطة الصعود")}</div>
  <details class="sim"><summary>خيارات</summary>${btn("data-snd",SND?"🔊 الصوت شغال":"🔇 الصوت مقفل")}${btn('data-v="log"',"سجل العمليات")}${btn("data-rst","مسح بيانات البوابة لهذي الرحلة","rd")}${DEMO_?btn("data-dnew","رحلة تجريبية جديدة","rd"):""}</details>`}
/* خريطة الطائرة: أخضر صعد · برتقالي ينتظر · فاضي غامق */
function mapH(){const C=G.CI_ENG,L=roster(S,g),by={};for(const e of L)if(e.seat)by[e.seat]=e;
  const one=s=>{const e=by[s],c=!e?"em":e.b?"sb":e.pc?"wb":"wt";return`<button type="button" class="s ${c}" ${e?`data-k="${e.k}"`:"disabled"} aria-label="${s} ${!e?"فاضي":e.b?"صعد":"ينتظر"}">${e?e.b?"✓":s.slice(-1):""}</button>`};
  return`<div class="lg"><span><i class="s sb">✓</i>صعد</span><span><i class="s wt">A</i>ينتظر</span><span><i class="s wb">A</i>ينتظر ومعه عفش</span></div><div class="mp" dir="ltr"><div class="rw h">${[..."ABC"].map(c=>`<b>${c}</b>`).join("")}<b></b>${[..."DEF"].map(c=>`<b>${c}</b>`).join("")}</div>
  ${C.ROWS.map(r=>`${r===1||r===12||r===23?`<div class="zn" dir="rtl">زون ${zoneOf(r+"A")}</div>`:""}<div class="rw${C.EXIT.includes(r)?" xt":""}">${[..."ABC"].map(c=>one(r+c)).join("")}<b>${r}</b>${[..."DEF"].map(c=>one(r+c)).join("")}</div>`).join("")}</div>${btn("data-map","رجوع للوحة الأرقام")}`}
function paxV(){const e=entry(S,g,D.k);if(!e)return`<p class="hn">الراكب ما عاد موجود.</p>`;
  const warn=e.src==="mn"&&!e.vf&&!e.b?`<div class="wn">⚠️ البوردنق ما تأكد عند الكاونتر. قارن الاسم والمقعد والسكوينس مع الورقة قبل التصعيد.</div>`:"";
  return`<div class="bp"><div class="w"><small>الاسم</small><b dir="ltr">${E(e.name)}</b></div><div><small>المقعد</small><b class="x" dir="ltr">${E(e.seat||"—")}</b></div><div><small>السكوينس</small><b class="x" dir="ltr">${String(e.seq).padStart(4,"0")}</b></div><div><small>الزون</small><b>${e.z||"—"}</b></div><div><small>النوع</small><b>${TY[e.ty]}${e.inf?" + رضيع":""}</b></div><div class="w"><small>العفش</small><b dir="ltr">${e.pc?e.bags.map(b=>`${E(b.t)} (${b.kg})`).join(" · "):"—"}</b></div></div>
  ${e.b?`<div class="okm">صعد الساعة ${hm(e.b.t)}${e.b.m==="ol"?" (أونلاين عند البوابة)":""}</div>`+(g.closed?"":D.ub?`<div class="cd"><p>سبب الإنزال</p>${["نزل من الطائرة","صعد بالخطأ","ما يسافر"].map(r=>btn(`data-ubr="${r}"`,r,"rd")).join("")}</div>`:btn("data-ub","إنزال الراكب","rd"))
    :g.closed?"":e.mv||!e.seat?`<div class="er">⛔ ما له مقعد. ارجع لإنهاء الإجراءات.</div>`:warn+btn("data-bd",`✓ صعّد · ${E(e.seat)}`,"go")+(g.call&&e.z!==g.call?`<p class="hn">زونه ${e.z} والنداء الحالي زون ${g.call}.</p>`:"")}`}
/* بوردنق أونلاين (مطبوع من البيت أو بالجوال) لراكب ما مر على الكاونتر: يكتب بياناته من البوردنق */
function olV(){const o=D.o;return`<div class="wn">⚠️ للراكب اللي عنده بوردنق أونلاين وما مر على الكاونتر (بدون عفش). تأكد من الهوية، واكتب من البوردنق نفسه.</div>
  <div class="g2">${inp('id="gtOl"',"العائلة",o.l,'autocapitalize="characters" placeholder="ALANAZI"')}${inp('id="gtOf"',"الاسم",o.f,'autocapitalize="characters" placeholder="FAHAD"')}${inp('id="gtOs"',"المقعد",o.s,'maxlength="3" autocapitalize="characters"')}${inp('id="gtOn"',"السكوينس",o.n,'inputmode="numeric" maxlength="4"')}</div>${inp('id="gtOp"',"رقم الحجز (اختياري)",o.p,'maxlength="7" autocapitalize="characters"')}
  <div class="ty" role="group" aria-label="نوع الراكب">${["M","F","C"].map(t=>`<button type="button" data-ty="${t}" aria-pressed="${o.ty===t}">${TY[t]}</button>`).join("")}</div><label class="ck" ${o.ty==="C"?"hidden":""}><input type="checkbox" id="gtOi" ${o.inf?"checked":""}><span>معه رضيع</span></label>
  <label class="ck"><input type="checkbox" id="gtOc" ${o.c?"checked":""}><span>طابقت رقم الرحلة F3 ${E(S.num||"")} والتاريخ على البوردنق</span></label>
  ${ERR?`<div class="er">⛔ ${E(ERR)}</div>`:""}${btn("data-olok","✓ صعّده أونلاين","go")}${btn('data-v="main"',"إلغاء")}`}
function closeV(){const T=totals(S,g),L=roster(S,g),no=L.filter(e=>!e.b),B=g.closed?[]:blockers(S,g,D||{}),r=(t,v)=>`<p class="ln"><span>${t}</span><b>${v}</b></p>`;
  return`<div class="k2"><div><b>${T.bd}</b><small>صعد${T.infB?` + ${T.infB} رضيع`:""}</small></div><div><b>${T.pcB}</b><small>شنطة · ${T.kgB} كيلو</small></div></div>
  <div class="cd">${r("رجال · نساء · أطفال",`${T.M} · ${T.F} · ${T.C}`)}${r("زون 1 · 2 · 3",`${T.Z[1].bd} · ${T.Z[2].bd} · ${T.Z[3].bd}`)}${r("أونلاين عند البوابة",T.ol)}${r("ما صعدوا",no.length)}</div>
  ${no.length?`<h3>ما صعدوا (${no.length})</h3>${no.map(rowE).join("")}`:""}
  ${T.pcR?`<div class="er">🧳 عفش لازم ينزل: ${T.pcR} شنطة · ${T.kgR} كيلو<br><bdi dir="ltr">${no.flatMap(e=>e.bags.map(b=>E(b.t))).join(" · ")}</bdi></div>`:""}
  ${g.closed?`<div class="okm">🔒 مقفلة الساعة ${hm(g.closed.t)}، والكعوب وعدّ الكابينة مطابقين.</div><pre class="rp" dir="ltr">${E(report(S,g))}</pre>${btn("data-cp","📋 انسخ الأرقام لـ Load Control","go bl")}${btn("data-op","أعد فتح البوابة")}`
  :`<h3>المطابقة الثلاثية</h3><p class="hn">عدّ كعوب البوردنق اللي جمعتها، واطلب من الطاقم عدّ الكابينة. لازم الكل يطابق عدد الصاعدين (${T.bd}).</p>
  <div class="g3">${inp('id="gtS" inputmode="numeric" maxlength="3"',"الكعوب",(D&&D.s)||"")}${inp('id="gtP" inputmode="numeric" maxlength="3"',"عدّ الكابينة",(D&&D.p)||"")}${inp('id="gtI" inputmode="numeric" maxlength="2"',"الرضع",(D&&D.i)||"")}</div>
  ${T.pcR?`<label class="ck"><input type="checkbox" id="gtO" ${D&&D.off?"checked":""}><span>نزّلنا عفش اللي ما صعدوا (${T.pcR} شنطة)</span></label>`:""}
  ${btn("data-chk","طابق")}${B.map(b=>`<div class="er">⛔ ${E(b)}</div>`).join("")}${B.length?btn("","الإقفال موقوف","go off"):btn("data-cl","🔒 أقفل البوابة","go")}`}`}
const logV=()=>`<div class="cd">${g.log.slice().reverse().map(l=>`<p><bdi>${hm(l[0])}</bdi> · ${E(l[1])}</p>`).join("")||"<p>فاضي</p>"}</div>`;
function pickV(){const r=(()=>{const d=rd("ajf_ci2");return d&&d.v===2&&Date.now()-d.at<=KEEP?d:null})();
  return`<p class="hn">البوابة تقرأ ركاب «إنهاء الإجراءات اليدوي» من هذا الجوال، وما تعدّل عليهم. التصعيد بكتابة المقعد أو السكوينس من البوردنق المكتوب.</p>${r?btn("data-real",`رحلة إنهاء الإجراءات · ${r.num?"F3 "+E(r.num):"تجربة"} · ${r.pax.length} راكب`,"go"):`<div class="wn">ما فيه رحلة مفتوحة في إنهاء الإجراءات على هذا الجوال.</div>`}
  ${btn("data-demo","🧪 رحلة تجريبية (ركاب وهميين)","go bl")}<p class="hn">الرحلة التجريبية منفصلة تمامًا، وما تلمس بيانات إنهاء الإجراءات.</p>`}
const VW={pick:["البوابة",pickV],main:["البوابة",mainV],pax:["الراكب",paxV],ol:["بوردنق أونلاين",olV],close:["إقفال البوابة",closeV],log:["سجل البوابة",logV]};
function draw(top){el.querySelector("#gtT").textContent=VW[V][0];el.querySelector("#gtFl").textContent=S?(S.num?`F3 ${S.num} ${S.from}–${S.to}`:"تجربة")+(DEMO_?" · تجريبي":""):"GATE";
  const B=el.querySelector("#gtB");B.innerHTML=(bad?`<div class="er">⛔ ${E(bad)}</div>`:"")+(ERR&&!["main","ol"].includes(V)?`<div class="er" role="alert">⛔ ${E(ERR)}</div>`:"")+VW[V][1]();if(top)el.scrollTop=0}
function go(v,top=true){V=v;draw(top)}
const stay=()=>{const y=el.scrollTop;draw();el.scrollTop=y};
function begin(demo){DEMO_=demo?1:0;if(demo&&!loadCI())mkDemo();S=loadCI();if(!S){ERR="";V="pick";draw(true);return}g=loadG();RES=null;KP="";CF="";Q="";TAB="rem";MAP=0;go("main")}
function doBoard(k,ok){const m1=run("board",{k,m:"key",ok});const e=entry(S,g,k);if(m1){const w=g.call&&e&&e.z!==g.call?`زون ${e.z} قبل ندائه`:"";result(true,m1,e&&{...e,warn:w});return true}result(false,ERR);return false}

/* ---- الرحلة التجريبية: ركاب وهميين مبنيين بمحرّك إنهاء الإجراءات نفسه ---- */
const bcbp=({name,pnr="",num,jd,seat,seq,g:gd="1",to})=>{const c=">1"+"18"+(gd+" O6352BF3 ").padEnd(24),z=c+"".padEnd(10);
  return"M1"+name.padEnd(20).slice(0,20)+" "+pnr.padEnd(7)+"AJF"+to+"F3 "+String(num).padStart(4,"0").padEnd(5)+String(jd).padStart(3,"0")+"Y"+(seat?seat.padStart(4,"0"):"    ")+String(seq).padStart(4,"0").padEnd(5)+"1"+z.length.toString(16).toUpperCase().padStart(2,"0")+z};
const FN=["ALANAZI","ALRUWAILI","ALSHAMMARI","ALHARBI","ALOTAIBI","ALQAHTANI","ALDOSARI","ALMUTAIRI","ALZAHRANI","ALGHAMDI","ALSHEHRI","ALJOHANI","ALSUBAIE","ALENEZI","ALHAZMI"],
  MN=["AHMAD","FAHAD","SALEH","KHALID","NAIF","SAUD","TURKI","FAISAL","MAJED","OMAR"],WN=["NOURA","SARA","AMAL","HIND","REEM","MONA","HEND","LATIFA"],KN=["YOUSEF","LAYAN","JANA","ZIYAD","RAKAN"];
function mkDemo(){const C=G.CI_ENG;let date;try{date=iso(TODAY)}catch(e){date=new Date().toISOString().slice(0,10)}let num="254",to="RUH";
  try{const f=flightsOn(TODAY).find(f=>/^F3/.test(f.n));if(f){num=f.n.replace(/\D/g,"").replace(/^0+/,"")||num;to=f.iata||to}}catch(e){}
  let d=C.fresh({num,from:"AJF",to,date});d=C.apply(d,"roll",{t:"0593100001"});const pk=a=>a[Math.floor(Math.random()*a.length)];
  const seats=C.SEATS.filter(s=>!C.isExit(s)).sort(()=>Math.random()-.5),take=()=>seats.pop();
  /* أغلب الركاب يدوي (بوردنق مكتوب)، وكم واحد بوردنق أونلاين مرّوا على الكاونتر للعفش */
  for(let i=0;i<20;i++){const fam=i%3===0,l=pk(FN),grp=[{l,f:pk(MN),ty:"M",inf:0,seat:take()}];if(fam)grp.push({l,f:pk(WN),ty:"F",inf:i%2,seat:take()},{l,f:pk(KN),ty:"C",inf:0,seat:take()});
    const bags=[...Array(i%4)].map(()=>({a:1,kg:String(12+Math.floor(Math.random()*18))}));try{d=C.apply(d,"add",{grp,pnr:"D"+String(10000+i),bags})}catch(e){}}
  for(const p of d.pax.filter(p=>p.st==="mn"))try{d=C.apply(d,"verify",{id:p.id,seat:p.seat,seq:String(p.seq)})}catch(e){}
  for(let i=1;i<=6;i++){const bp=C.parse(bcbp({name:pk(FN)+"/"+(i%3?pk(MN):pk(WN)),pnr:"W"+String(20000+i),num:d.num,jd:d.jd,seat:take(),seq:i,g:i%3?"1":"2",to:d.to}));try{d=C.apply(d,"scan",{bp,ty:bp.ty,inf:0});if(i%2)d=C.apply(d,"bags",{id:d.pax[d.pax.length-1].id,bags:[{a:1,kg:"20"}]})}catch(e){}}
  try{d=C.apply(d,"close")}catch(e){}try{localStorage.setItem(DCI,JSON.stringify(d));localStorage.removeItem(DKEY)}catch(e){}}

function pull(){const v=i=>{const x=el.querySelector(i);return x?x.value:""};const o=el.querySelector("#gtO");D={s:v("#gtS"),p:v("#gtP"),i:v("#gtI"),off:!!(o&&o.checked)}}
function pullO(){const v=i=>{const x=el.querySelector(i);return x?x.value:""},c=i=>{const x=el.querySelector(i);return!!(x&&x.checked)};Object.assign(D.o,{l:v("#gtOl"),f:v("#gtOf"),s:v("#gtOs"),n:v("#gtOn"),p:v("#gtOp"),inf:c("#gtOi")?1:0,c:c("#gtOc")})}
function mkClick(e){const b=e.target.closest("button");if(!b||!el.contains(b))return;unlock();const d=b.dataset,h=k=>d[k]!=null;
  if(h("x")){back();return}if(b.classList.contains("off"))return;
  if(h("real")){begin(false);return}if(h("demo")){begin(true);return}
  if(h("dnew")){if(!confirm("تبدأ رحلة تجريبية جديدة؟ يمسح التصعيد التجريبي."))return;try{localStorage.removeItem(DCI);localStorage.removeItem(DKEY)}catch(x){}begin(true);return}
  if(h("kp")){const k=d.kp;CF="";if(k==="⌫")KP=KP.slice(0,-1);else if(k==="مسح")KP="";else if(/[A-F]/.test(k)){if(/^\d{1,2}$/.test(KP))KP+=k;else{beep(false);return}}else if(!/[A-F]$/.test(KP)&&KP.length<4)KP+=k;kpUpd();return}
  if(h("go")){const r=kpRes(),x=r&&r.e;if(!x)return;if(x.src==="mn"&&!x.vf&&CF!==x.k){CF=x.k;kpUpd();return}
    if(doBoard(x.k,1)){KP="";CF="";stay()}else{kpUpd()}return}
  if(h("oln")){const v=up(KP),st=/[A-F]$/.test(v);D={o:{l:"",f:"",s:st?v:"",n:st?"":v,p:"",ty:"",inf:0,c:false}};ERR="";go("ol");return}
  if(h("ty")){pullO();D.o.ty=d.ty;if(d.ty==="C")D.o.inf=0;ERR="";stay();return}
  if(h("olok")){pullO();const o=D.o;ERR="";if(!TY[o.ty]){ERR="حدد رجل أو امرأة أو طفل";stay();return}const bp=handBp(S,{l:o.l,f:o.f,seat:o.s,seq:o.n,pnr:o.p,chk:o.c});if(bp.e){ERR=bp.e;stay();return}
    const m=run("online",{bp,ty:o.ty,inf:o.inf});if(m){const x=roster(S,g).slice(-1)[0];KP="";result(true,m,x);go("main")}else stay();return}
  if(h("v")){ERR="";if(d.v==="close")D={};go(d.v);return}
  if(h("map")){MAP=!MAP;go("main");return}
  if(h("z")){run("call",{z:+d.z});if(ERR)result(false,ERR);stay();return}
  if(h("tab")){TAB=d.tab;Q="";stay();return}
  if(h("k")){D={k:d.k};FROM=V;go("pax");return}
  if(h("bd")){if(doBoard(D.k,1))go("main");else stay();return}
  if(h("ub")){D.ub=1;stay();return}
  if(h("ubr")){const m=run("unboard",{k:D.k,r:d.ubr});if(m){RES={ok:true,txt:m,t:Date.now()};beep(true);go("main")}else stay();return}
  if(h("undo")){if(!confirm("تتراجع عن تصعيد هذا الراكب؟"))return;const m=run("unboard",{k:d.undo,r:"تراجع"});RES=m?{ok:true,txt:m,t:Date.now()}:{ok:false,txt:ERR,t:Date.now()};stay();return}
  if(h("chk")){pull();stay();return}
  if(h("cl")){pull();const m=run("close",D);if(m){RES={ok:true,txt:m,t:Date.now()};beep(true)}stay();return}
  if(h("op")){if(!confirm("تعيد فتح البوابة؟"))return;run("open");stay();return}
  if(h("cp")){const t=report(S,g);(navigator.clipboard?navigator.clipboard.writeText(t):Promise.reject()).then(()=>{b.textContent="✅ انتسخت"},()=>{prompt("انسخ الأرقام:",t)});return}
  if(h("snd")){SND=SND?0:1;try{localStorage.setItem("ajf_gt_snd",String(SND))}catch(x){}stay();return}
  if(h("rst")){if(!confirm("تمسح كل التصعيد المسجل لهذي الرحلة؟"))return;try{localStorage.removeItem(gk())}catch(x){}g=blank(S);RES=null;go("main")}}
function back(){ERR="";if(V==="pick"||V==="main"&&!MAP){close();return}if(V==="main"){MAP=0;go("main");return}go("main")}
function css(){if(document.getElementById("gtCss"))return;const s=document.createElement("style");s.id="gtCss";s.textContent=`#gtp{position:fixed;inset:0;z-index:60;background:#000;color:#fff;font:400 16px/1.6 var(--body);overflow-y:auto;overscroll-behavior:contain}
#gtp[hidden],#gtp [hidden]{display:none!important}#gtp *{box-sizing:border-box}#gtp button,#gtp input{font-family:var(--body);touch-action:manipulation;-webkit-user-select:none;user-select:none}#gtp input{-webkit-user-select:text;user-select:text}
#gtp .tp{display:flex;align-items:center;gap:10px;padding:calc(8px + env(safe-area-inset-top)) 14px 8px;position:sticky;top:0;background:#000;z-index:3;border-bottom:.5px solid #38383a}
#gtp .tp button{border:0;background:none;color:#0a84ff;font-size:17px;min-height:44px;display:flex;align-items:center;gap:2px;padding:0}#gtp .tp b{flex:1;font-size:17px}#gtp .ts{background:#64d2ff;color:#000;border-radius:8px;padding:2px 10px;font-size:13px;font-weight:700}
#gtB{max-width:600px;margin:0 auto;padding:12px 14px calc(28px + env(safe-area-inset-bottom));display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}#gtR{display:grid;gap:8px}
#gtp p{margin:0}#gtp h3{margin:8px 0 0;font-size:18px}#gtp small,#gtp .hn{color:#98989f;font-size:13.5px}
#gtp .er,#gtp .wn,#gtp .okm{border-radius:14px;padding:12px 14px;font-weight:600}#gtp .er{background:#3a1210;color:#ff8a80}#gtp .wn{background:#33290a;color:#ffd60a}#gtp .okm{background:#0f2c18;color:#5fe07f}
#gtp .ux{border:0;background:#1f4d2c;color:#fff;border-radius:10px;padding:4px 12px;margin-inline-start:8px;font-size:14px;font-weight:700}
#gtp .bt{min-height:50px;border:0;border-radius:14px;background:#2c2c2e;color:#fff;font-size:16px;font-weight:600;padding:10px 14px;width:100%}#gtp .bt.go{background:#1b7a3d;font-size:18px;min-height:56px}#gtp .bt.bl{background:#1f5fae}#gtp .bt.rd{color:#ff6961}#gtp .bt.off{background:#2c2c2e;color:#8e8e93}#gtp button:active{opacity:.7}#gtp .bt.big{min-height:64px;font-size:21px}
#gtp :is(button,input,summary):focus-visible{outline:2px solid #0a84ff;outline-offset:2px}#gtp .g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#gtp .g3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
#gtp .gc{display:flex;justify-content:space-between;align-items:center;gap:8px;border-radius:14px;padding:10px 14px;background:#1c1c1e;font-size:14px}#gtp .gc>b{font-size:17px;white-space:nowrap}#gtp .gc.xg>b{color:#30d158}#gtp .gc.xy>b{color:#ffd60a}#gtp .gc.xr{background:#3a1210}#gtp .gc.xr>b{color:#ff6961}
#gtp .hd{background:#1c1c1e;border-radius:16px;padding:8px 10px;display:grid;gap:6px}#gtp .hb{height:6px;border-radius:3px;background:#2c2c2e;overflow:hidden}#gtp .hb i{display:block;height:100%;background:#30d158;border-radius:3px}#gtp .hs{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;text-align:center}#gtp .hs div{display:grid;line-height:1.2}#gtp .hs b{font-size:24px;font-variant-numeric:tabular-nums}#gtp .hs em{font-style:normal;font-size:14px;color:#98989f}#gtp .hs small{font-size:12px}#gtp .hs .o b{color:#ff9f0a}
#gtp .rg{position:relative;width:104px;height:104px}#gtp .rg>div{position:absolute;inset:0;display:grid;place-content:center;text-align:center}#gtp .rg b{font-size:34px;line-height:1;font-variant-numeric:tabular-nums}
#gtp .kp3{display:grid;gap:5px}#gtp .kp3 div{display:flex;align-items:baseline;justify-content:space-between;gap:6px;background:#2c2c2e;border-radius:12px;padding:4px 12px}#gtp .kp3 b{font-size:20px;font-variant-numeric:tabular-nums}#gtp .kp3 em{font-style:normal;font-size:14px;color:#98989f}#gtp .kp3 .o{background:#3d2a0a}#gtp .kp3 .o b{color:#ff9f0a}
#gtp .zc{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}#gtp .zc button{min-height:50px;border:0;border-radius:12px;background:#2c2c2e;color:#fff;font-size:15px;font-weight:700;display:grid;line-height:1.3}#gtp .zc small{font-size:12px;font-weight:400}#gtp .zc [aria-pressed=true]{background:#fff;color:#000}#gtp .zc [aria-pressed=true] small{color:#333}
#gtp .kpc{background:#111113;border-radius:20px;padding:10px;display:grid;gap:8px}
#gtp .kd{height:64px;border-radius:14px;background:#2c2c2e;display:flex;align-items:center;justify-content:space-between;padding:0 16px}#gtp .kd b{font-size:38px;font-weight:700;letter-spacing:3px;font-variant-numeric:tabular-nums}#gtp .kd small{font-size:14px}
#gtp .pv{border-radius:14px;padding:10px 12px;min-height:84px;display:grid;gap:6px;align-content:center;background:#1c1c1e;margin-top:8px}#gtp .pv.em p{color:#98989f;font-size:14.5px}#gtp .pv.bad{background:#3a1210;color:#ff8a80;font-weight:600}#gtp .pv.ok{background:#0f2c18;box-shadow:inset 0 0 0 2px #30d158}#gtp .pv.wr{background:#33290a;color:#ffd60a;box-shadow:inset 0 0 0 2px #ffd60a}#gtp .pv.dn{background:#2a1a08;color:#ff9f0a;box-shadow:inset 0 0 0 2px #ff9f0a}
#gtp .pr{display:flex;gap:12px;align-items:center}#gtp .ps{min-width:74px;height:58px;border-radius:12px;background:#fff;color:#000;display:grid;place-items:center;font-size:28px}#gtp .pr>div{display:grid;min-width:0}#gtp .pr>div>b{font-size:19px;color:#fff;text-align:right;overflow-wrap:anywhere;line-height:1.3}#gtp .pv .bt{margin-top:4px}
#gtp .kb{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#gtp .kb button,#gtp .kl button{min-height:58px;border:0;border-radius:12px;background:#3a3a3c;color:#fff;font-size:26px;font-weight:600}#gtp .kb .dl{background:#2c2c2e;font-size:18px}
#gtp .kl{display:grid;grid-template-columns:repeat(6,1fr);gap:6px}#gtp .kl button{min-height:50px;font-size:20px;background:#123a5e}
#gtp .sg{display:grid;grid-template-columns:1fr 1fr;background:#1c1c1e;border-radius:12px;padding:3px}#gtp .sg button{min-height:42px;border:0;border-radius:10px;background:none;color:#c7c7cc;font-size:15px;font-weight:600}#gtp .sg [aria-selected=true]{background:#3a3a3c;color:#fff}
#gtp .sr{display:grid;gap:4px;min-width:0}#gtp label>span{color:#98989f;font-size:13.5px}#gtp input:not([type=checkbox]){width:100%;height:50px;border:0;border-radius:12px;background:#2c2c2e;color:#fff;font-size:18px;padding:0 14px}#gtp input::placeholder{color:#8e8e93;font-size:15px}
#gtp .p{display:flex;align-items:center;gap:10px;width:100%;background:#1c1c1e;color:#fff;border:0;border-radius:14px;padding:10px 12px;text-align:start}#gtp .p>span:nth-child(2){flex:1;min-width:0;display:grid}#gtp .p b{font-size:16px;text-align:right;overflow-wrap:anywhere}#gtp .p.pd{opacity:.75}
#gtp .p .sq{min-width:50px;height:44px;border-radius:10px;background:#2c2c2e;display:grid;place-items:center;font-weight:700;font-size:17px}#gtp .p i{font-style:normal;font-size:13px;font-weight:700;white-space:nowrap}#gtp i.xg{color:#30d158}#gtp i.xy{color:#ffd60a}#gtp i.xr{color:#ff6961}#gtp i.xo{color:#ff9f0a}#gtp i.xm{color:#98989f}
#gtp .sim{background:#111113;border-radius:14px;padding:6px 14px}#gtp .sim summary{min-height:44px;display:flex;align-items:center;color:#98989f;font-weight:600;cursor:pointer}#gtp .sim>:not(summary){margin-bottom:8px}
#gtp .bp{display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#fff;color:#000;border-radius:16px;padding:16px}#gtp .bp div{display:grid;min-width:0}#gtp .bp .w{grid-column:1/-1}#gtp .bp small{color:#555}#gtp .bp b{font-size:18px;line-height:1.3;text-align:right;overflow-wrap:anywhere}#gtp .bp .x{font-size:40px;line-height:1.15}
#gtp .cd,#gtp .k2 div{background:#1c1c1e;border-radius:14px;padding:12px 14px}#gtp .cd{display:grid;gap:6px}#gtp .ln{display:flex;justify-content:space-between;gap:8px}
#gtp .k2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#gtp .k2 div{text-align:center;display:grid}#gtp .k2 b{font-size:44px;line-height:1.15}
#gtp .ty{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#gtp .ty button{min-height:48px;border:0;border-radius:12px;background:#3a3a3c;color:#fff;font-size:16px;font-weight:600}#gtp .ty [aria-pressed=true]{background:#fff;color:#000}
#gtp .ck{display:flex;gap:12px;align-items:center;min-height:48px}#gtp .ck span{color:#fff;font-size:15px}#gtp input[type=checkbox]{width:26px;height:26px;flex:none;accent-color:#30d158;margin:0}
#gtp .rp{white-space:pre-wrap;background:#1c1c1e;border-radius:14px;padding:12px 14px;font:600 14px/1.6 ui-monospace,Menlo,monospace;margin:0;overflow-wrap:anywhere}
#gtp .lg{display:flex;flex-wrap:wrap;gap:12px;font-size:13.5px;color:#c7c7cc}#gtp .lg span{display:flex;align-items:center;gap:6px}#gtp .lg .s{width:26px;height:26px;font-size:13px}
#gtp .mp{background:#1c1c1e;border-radius:26px;padding:12px 10px;display:grid;gap:5px}#gtp .rw{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) 30px repeat(3,minmax(0,1fr));gap:5px;align-items:center}#gtp .rw>b{text-align:center;font-size:13px;color:#98989f}
#gtp .s{height:40px;border:0;border-radius:9px;font-size:15px;font-weight:700;font-style:normal;display:grid;place-items:center;padding:0}#gtp .s.em{background:#151517}#gtp .s.sb{background:#1b7a3d;color:#fff}#gtp .s.wt{background:#5a3a0a;color:#ffd08a}#gtp .s.wb{background:#ff9f0a;color:#000}
#gtp .xt{border-inline:4px solid #ff9f0a;border-radius:6px;padding-inline:3px}#gtp .zn{font-size:13px;color:#98989f;text-align:center;padding-top:4px}
#gtp .fx{position:fixed;inset:0;z-index:70;display:grid;place-content:center;text-align:center;gap:8px;padding:24px;pointer-events:none;animation:gtF .15s ease-out}#gtp .fx b{font-size:84px;line-height:1}#gtp .fx span{font-size:22px;font-weight:700;line-height:1.5}
#gtp .fx.g{background:rgba(27,122,61,.94)}#gtp .fx.r{background:rgba(160,24,20,.95)}#gtp .fx.y{background:rgba(150,110,0,.95)}@keyframes gtF{from{opacity:0}to{opacity:1}}@media (prefers-reduced-motion:reduce){#gtp .fx{animation:none}}`;document.head.appendChild(s)}
function build(){css();el=document.createElement("div");el.id="gtp";el.setAttribute("role","dialog");el.setAttribute("aria-label","لوحة البوابة");
  el.innerHTML=`<div class="tp"><button type="button" data-x><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>رجوع</button><b id="gtT"></b><span class="ts" id="gtFl" dir="ltr"></span></div><div id="gtB"></div><div class="fx" id="gtF" hidden></div>`;
  document.body.appendChild(el);el.addEventListener("click",mkClick);
  el.addEventListener("input",e=>{if(e.target.id==="gtQ"){Q=e.target.value;const T=document.createElement("div");T.innerHTML=listH();el.querySelector("#gtR").innerHTML=T.querySelector("#gtR").innerHTML}});
  /* كيبورد خارجي أو كيبورد الكمبيوتر: نفس لوحة الأرقام */
  document.addEventListener("keydown",e=>{if(!el||el.hidden||V!=="main"||MAP||g&&g.closed||/^(INPUT|TEXTAREA)$/.test((e.target||{}).tagName||""))return;const k=e.key.toUpperCase(),q=k==="BACKSPACE"?"⌫":k==="ESCAPE"?"مسح":/^[0-9A-F]$/.test(k)?k:k==="ENTER"?"go":"";if(!q)return;e.preventDefault();
    const b=el.querySelector(q==="go"?"[data-go]":`[data-kp="${q}"]`);if(b)b.click()})}
function open(){if(!own())return;if(!el)build();el.hidden=false;ERR="";try{SND=localStorage.getItem("ajf_gt_snd")==="0"?0:1}catch(e){}
  /* يكمل آخر رحلة اشتغل عليها: الحقيقية لو فيها تصعيد، وإلا يسأل */
  const r=rd("ajf_ci2"),gr=rd(KEY);if(r&&gr&&gr.k===r.at&&Object.keys(gr.b||{}).length){begin(false);return}S=null;g=null;go("pick")}
function close(){if(el)el.hidden=true}
G.GT={open,close};
})(typeof window==="undefined"?globalThis:window);
