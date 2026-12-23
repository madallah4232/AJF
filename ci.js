/* ---------- 🧳 إنهاء إجراءات السفر اليدوي (أديل · عند تعطل GoNow) ----------
   تجربة لمدالله فقط، برحلة وهمية وأسماء وهمية. كل شيء محفوظ في هذا الجهاز فقط (ajf_ci1): ما فيه اتصال بالسيرفر ولا يلمس الشيت.
   السكوينس من الطرفين: الأونلاين يصعد من 1، واليدوي ينزل من 186، فما يتقابلان.
   كل عملية تنطبق على نسخة، ثم يراجعها audit كاملة، وما تنحفظ إلا إذا سلمت. بدون أي مؤقت ولا حركة. */
(function(G){
"use strict";
/* ================= المحرّك (بدون شاشة — يختبره tools/citest.mjs) ================= */
const MAX=186,ROWS=[];for(let r=1;r<=32;r++)if(r!==13)ROWS.push(r);
const COLS="ABCDEF",EXIT=[12,14],BAGMAX=32;
const SEATS=ROWS.flatMap(r=>[...COLS].map(c=>r+c)),SEATSET=new Set(SEATS);
const rowOf=s=>parseInt(s,10),zoneOf=s=>{const r=rowOf(s);return r<=11?1:r<=22?2:3},isExit=s=>EXIT.includes(rowOf(s));
const dig=v=>String(v==null?"":v).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).replace(/٫/g,".").trim();
const tagKey=t=>dig(t).slice(-6);
const acc=p=>p.st==="on"||p.st==="mn";
const stop=m=>{const e=new Error(m);e.ci=1;throw e};
const list=d=>d.pax,byId=(d,id)=>d.pax.find(p=>p.id===id)||stop("الراكب غير موجود في الكشف");
const onMax=d=>d.pax.reduce((m,p)=>p.st==="on"?Math.max(m,p.seq):m,d.onBurn||0);
/* الرقم اليدوي التالي: أقل من كل رقم يدوي انصرف قبله، حتى الملغي */
const nextSeq=d=>d.pax.reduce((m,p)=>p.st==="mn"?Math.min(m,p.seq):m,Math.min(MAX+1,...d.burn))-1;
const gap=d=>nextSeq(d)-onMax(d);
const seatState=(d,s,me)=>{for(const p of d.pax){if(p.id===me||p.seat!==s)continue;return acc(p)?"tk":"rs"}return"ok"};
function seatErr(d,p,s){
  if(!SEATSET.has(s))return"المقعد غير موجود في الطائرة";
  const st=seatState(d,s,p.id);if(st==="tk")return"المقعد "+s+" مأخوذ";if(st==="rs")return"المقعد "+s+" محجوز لراكب آخر في الكشف";
  if(isExit(s)&&p.ty==="C")return"مخرج الطوارئ ممنوع للطفل";if(isExit(s)&&p.inf)return"مخرج الطوارئ ممنوع لراكب معه رضيع";
  return""}
function bagErr(d,id,bags){
  const seen=new Map();for(const p of d.pax)if(p.id!==id)for(const b of p.bags)seen.set(tagKey(b.t),p.name);
  for(let i=0;i<bags.length;i++){const t=dig(bags[i].t),k=dig(bags[i].kg),n="القطعة "+(i+1)+": ";
    if(!/^\d{6,10}$/.test(t))return n+"رقم التاق من 6 إلى 10 أرقام";
    if(!/^\d{1,2}(\.\d)?$/.test(k)||+k<=0)return n+"اكتب الوزن بالكيلو";
    if(+k>BAGMAX)return n+"الوزن أكثر من "+BAGMAX+" كيلو";
    const q=tagKey(t);if(seen.has(q))return n+"التاق مكرر، مسجل على "+seen.get(q);seen.set(q,"نفس الراكب")}
  return""}
const kg=b=>Math.round(b.reduce((s,x)=>s+ +dig(x.kg),0)*10)/10;
const over=(p,bags)=>bags.length>p.al||kg(bags)>p.al*20;
const clean=b=>b.map(x=>({t:dig(x.t),kg:+dig(x.kg)}));
/* المراجعة الشاملة: ترجع قائمة المشاكل. فاضية = البيانات سليمة */
function audit(d){
  const E=[],seq=new Map(),seat=new Map(),tag=new Map(),om=onMax(d);
  for(const p of d.pax){
    if(!["no","on","mn"].includes(p.st))E.push("حالة غير معروفة: "+p.name);
    if(acc(p)){
      if(!Number.isInteger(p.seq)||p.seq<1||p.seq>MAX)E.push("سكوينس خارج 1–186: "+p.name);
      if(seq.has(p.seq))E.push("سكوينس "+p.seq+" مكرر");seq.set(p.seq,p.id);
      if(d.burn.includes(p.seq))E.push("سكوينس "+p.seq+" ملغي وانصرف مرة ثانية");
      if(p.st==="mn"&&p.seq<=om)E.push("السكوينس اليدوي "+p.seq+" دخل في أرقام الأونلاين");
      if(!p.seat&&!p.mv)E.push("راكب مقبول بدون مقعد: "+p.name);
    }else if(p.seq!=null||p.bags.length||p.vf||p.mv)E.push("راكب غير مقبول وعليه بيانات قبول: "+p.name);
    if(p.seat){if(!SEATSET.has(p.seat))E.push("مقعد غير موجود: "+p.seat);if(seat.has(p.seat))E.push("المقعد "+p.seat+" لراكبين");seat.set(p.seat,p.id);
      if(isExit(p.seat)&&(p.ty==="C"||p.inf))E.push("طفل أو رضيع في مخرج الطوارئ: "+p.seat)}
    else if(p.vf)E.push("بوردنق مؤكد بدون مقعد: "+p.name);
    for(const b of p.bags){const k=tagKey(b.t);if(tag.has(k))E.push("تاق مكرر: "+b.t);tag.set(k,1);if(!(b.kg>0&&b.kg<=BAGMAX))E.push("وزن غير صحيح: "+b.t)}
  }
  return E}
function totals(d){
  const Z={1:{M:0,F:0,C:0,I:0},2:{M:0,F:0,C:0,I:0},3:{M:0,F:0,C:0,I:0}},T={M:0,F:0,C:0,I:0,on:0,mn:0,no:0,pc:0,kg:0,mv:0,uv:0};
  for(const p of d.pax){T[p.st]++;if(!acc(p))continue;T[p.ty]++;T.I+=p.inf;T.pc+=p.bags.length;T.kg+=kg(p.bags);
    if(p.mv)T.mv++;else if(p.st==="mn"&&!p.vf)T.uv++;
    if(p.seat){const z=Z[zoneOf(p.seat)];z[p.ty]++;z.I+=p.inf}}
  T.kg=Math.round(T.kg*10)/10;T.all=T.M+T.F+T.C;return{Z,T}}
const OPS={
  issue(d,{id,seat,bags,appr}){const p=byId(d,id);if(p.st!=="no")stop("هذا الراكب انتهت إجراءاته من قبل. سكوينس "+p.seq);
    const e=seatErr(d,p,seat)||bagErr(d,id,bags);if(e)stop(e);if(over(p,bags)&&!appr)stop("العفش فوق المسموح ويحتاج موافقة المشرف");
    const n=nextSeq(d);if(n<=onMax(d)||n<1)stop("وصلت أرقام اليدوي لأرقام الأونلاين. أوقف القبول وراجع المشرف");
    p.st="mn";p.seq=n;p.seat=seat;p.bags=clean(bags);p.vf=0;return p.name+" · "+seat+" · سكوينس "+n},
  bags(d,{id,bags,appr}){const p=byId(d,id);if(!acc(p))stop("أكمل قبول الراكب أولًا");const e=bagErr(d,id,bags);if(e)stop(e);
    if(over(p,bags)&&!appr)stop("العفش فوق المسموح ويحتاج موافقة المشرف");p.bags=clean(bags);return"عفش "+p.name+" · "+bags.length+" قطعة"},
  verify(d,{id,seat,seq}){const p=byId(d,id);if(p.st!=="mn"||!p.seat)stop("ما فيه بوردنق يدوي لهذا الراكب");
    if(String(seat||"").toUpperCase().replace(/\s/g,"")!==p.seat)stop("المقعد المكتوب على البوردنق ما يطابق. الصحيح "+p.seat);
    if(+dig(seq)!==p.seq)stop("السكوينس المكتوب على البوردنق ما يطابق. الصحيح "+p.seq);p.vf=1;return"تأكد بوردنق "+p.name},
  seat(d,{id,seat}){const p=byId(d,id);if(p.st==="on")stop("مقعد الأونلاين ثابت وما يتغير من هنا");if(p.st!=="mn")stop("أكمل قبول الراكب أولًا");
    const e=seatErr(d,p,seat);if(e)stop(e);if(p.seat===seat)stop("هذا مقعده الحالي");const o=p.seat;p.seat=seat;p.mv=0;p.vf=0;return p.name+" من "+(o||"—")+" إلى "+seat},
  cancel(d,{id,bagsOut}){const p=byId(d,id);if(p.st!=="mn")stop("الإلغاء لليدوي فقط");if(p.bags.length&&!bagsOut)stop("أكد سحب عفش الراكب أولًا");
    const n=p.seq;d.burn.push(n);p.st="no";p.seq=null;p.seat=null;p.bags=[];p.vf=0;p.mv=0;p.gn=0;return"إلغاء "+p.name+" · الرقم "+n+" ما يُعاد"},
  /* راكب خلّص أونلاين: الأولوية له، واليدوي في نفس المقعد يحتاج نقل */
  online(d,{id,seat}){const p=byId(d,id);if(p.st!=="no")stop("هذا الراكب انتهت إجراءاته من قبل");const n=onMax(d)+1;
    if(n>=nextSeq(d)+1)stop("أرقام الأونلاين وصلت لأرقام اليدوي. أوقف القبول وراجع المشرف");
    let hit=null;for(const q of d.pax)if(q.id!==id&&q.seat===seat){if(q.st!=="mn")stop("المقعد غير متاح");hit=q}
    if(hit){hit.seat=null;hit.mv=1;hit.vf=0}
    if(seatErr(d,p,seat))stop(seatErr(d,p,seat));p.st="on";p.seq=n;p.seat=seat;
    return"أونلاين: "+p.name+" · "+seat+" · سكوينس "+n+(hit?" · يحتاج نقل: "+hit.name:"")},
  gonow(d,{id,on}){const p=byId(d,id);p.gn=on?1:0;return(on?"أُدخل في GoNow: ":"رجع غير مدخل: ")+p.name},
  close(d){const B=blockers(d);if(B.length)stop(B[0]);d.closed=1;return"إقفال القبول"},
  open(d){d.closed=0;return"إعادة فتح القبول"}};
function blockers(d){const T=totals(d).T,B=[];if(T.mv)B.push(T.mv+" راكب يحتاج مقعدًا جديدًا");if(T.uv)B.push(T.uv+" بوردنق ما تأكد من الكتابة");
  const n=d.pax.filter(acc).length;if(n!==T.all||new Set(d.pax.filter(acc).map(p=>p.seq)).size!==n)B.push("عدد الأرقام لا يساوي عدد الركاب");
  if(d.pax.filter(p=>acc(p)&&p.seat).length!==n&&!T.mv)B.push("عدد المقاعد لا يساوي عدد الركاب");return B.concat(audit(d))}
/* تطبيق أي عملية: نسخة ← تعديل ← مراجعة ← نرجع النسخة الجديدة. الأصل ما يتغير أبدًا */
function apply(d,op,a){if(d.closed&&op!=="open"&&op!=="gonow")stop("القبول مقفل. افتحه أولًا للتعديل");
  const n=JSON.parse(JSON.stringify(d)),m=OPS[op](n,a||{}),E=audit(n);if(E.length)stop("انوقفت العملية: "+E[0]);
  n.rev=(d.rev||0)+1;n.log.push([Date.now(),m]);if(n.log.length>400)n.log=n.log.slice(-400);return n}

/* كشف وهمي ثابت: 124 راكبًا، 60 منهم خلّصوا أونلاين */
function demo(){
  let x=20261224;const rnd=n=>{x=(x*1103515245+12345)%2147483648;return Math.floor(x/2147483648*n)};
  const FM=["FAHAD","SULTAN","NASSER","TURKI","BADR","MAJED","SAMI","OMAR","RAKAN","YAZEED","HAMAD","TALAL"],FF=["NOURA","SARA","REEM","HUDA","LAMA","AMAL","MAHA","DANA"],FC=["ZIAD","LEEN","ADAM","JOUD","TALA","RAYAN"],
    L=["ALWAHMI","ALTAJRIBI","TESTER","DEMOSON","SAMPLE","ALIFTIRADI","TRIALMAN","MOCKLEY"],A="BCDFGHJKLMNPQRSTVWXYZ";
  const pax=[];let free=SEATS.slice();const take=(ok)=>{const i=free.findIndex(ok);return i<0?null:free.splice(i,1)[0]};
  const pn=()=>[...Array(6)].map(()=>A[rnd(A.length)]).join("");let seq=0;
  while(pax.length<122){const n=Math.min(122-pax.length,1+rnd(4)),pnr=pn(),ln=L[rnd(L.length)],on=pax.length<60,res=on||rnd(3)===0;
    let r0=ROWS[rnd(ROWS.length)];
    for(let i=0;i<n;i++){const ty=i>1?"C":i===1?"F":rnd(4)?"M":"F",inf=ty==="F"&&rnd(6)===0?1:0,ex=ty==="C"||inf;
      const nm=(ty==="M"?FM:ty==="F"?FF:FC);const st=on&&seq<60?"on":"no";let seat=null;
      if(res)seat=take(s=>rowOf(s)>=r0&&!(ex&&isExit(s)))||take(s=>!(ex&&isExit(s)));
      pax.push({name:ln+"/"+nm[rnd(nm.length)]+" "+({M:"MR",F:"MS",C:"CHD"})[ty],pnr,ty,inf,st,seat,seq:st==="on"?++seq:null,al:rnd(3),bags:[],vf:0,mv:0,gn:0})}}
  /* راكبان بنفس الاسم وحجزين مختلفين: لاختبار التطابق */
  for(let i=0;i<2;i++)pax.push({name:"ALWAHMI/KHALED MR",pnr:pn(),ty:"M",inf:0,st:"no",seat:null,seq:null,al:1,bags:[],vf:0,mv:0,gn:0});
  pax.sort((a,b)=>a.name<b.name?-1:a.name>b.name?1:a.pnr<b.pnr?-1:1);pax.forEach((p,i)=>{p.id=i+1});
  return{v:1,rev:0,flt:"F3 999",sec:"AJF–RUH",pax,burn:[],onBurn:0,closed:0,log:[]}}
const norm=s=>dig(s).toUpperCase().replace(/[^A-Z0-9 ]/g," ").replace(/\s+/g," ").trim();
function find(d,q){const W=norm(q).split(" ").filter(Boolean);if(!W.length)return[];
  if(W.length===1&&/^\d+$/.test(W[0]))return d.pax.filter(p=>p.id===+W[0]);
  return d.pax.filter(p=>{const T=norm(p.name).split(" ").concat(p.pnr);return W.every(w=>T.some(t=>t.startsWith(w)))})}
const ENG={MAX,ROWS,COLS,SEATS,EXIT,zoneOf,isExit,acc,audit,totals,blockers,apply,demo,find,nextSeq,onMax,gap,seatErr,seatState,bagErr,over,kg};
G.CI_ENG=ENG;
if(typeof document==="undefined")return;

/* ================= الشاشة ================= */
const KEY="ajf_ci1",E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const own=()=>{try{return hOK()}catch(e){return false}};
let el=null,S=null,V="home",Q="",D=null,ERR="",OKM="",bad="";
function load(){bad="";let r=null;try{r=localStorage.getItem(KEY)}catch(e){}
  if(!r)return demo();
  try{const d=JSON.parse(r);if(d&&d.v===1&&Array.isArray(d.pax)){const A=audit(d);if(!A.length)return d;bad=A[0]}else bad="ملف التجربة غير مفهوم"}catch(e){bad="ملف التجربة تالف"}
  return demo()}
/* الحفظ يتأكد بالقراءة، ويرفض إذا نافذة ثانية غيّرت البيانات */
function run(op,a){ERR="";OKM="";try{
    let r=null;try{r=JSON.parse(localStorage.getItem(KEY)||"null")}catch(e){}
    if(r&&r.v===1&&r.rev!==S.rev&&!bad){S=load();stop("البيانات تغيّرت من نافذة ثانية. حدّثتها لك، أعد العملية")}
    const n=apply(S,op,a),s=JSON.stringify(n);
    try{localStorage.setItem(KEY,s);if(localStorage.getItem(KEY)!==s)throw 0}catch(e){stop("ما انحفظ في الجهاز، فالعملية ملغاة")}
    S=n;return true}
  catch(e){ERR=e.ci?e.message:"خطأ غير متوقع، والعملية ملغاة";return false}}
const P=()=>S.pax.find(p=>p.id===D.id);
const ST={on:["أونلاين","g"],mn:["يدوي","b"],no:["لم ينهِ","m"]},TY={M:"رجل",F:"امرأة",C:"طفل"};
const tagS=p=>p.mv?`<i class="r">يحتاج مقعدًا</i>`:p.st==="mn"&&!p.vf?`<i class="y">أكّد البوردنق</i>`:`<i class="${ST[p.st][1]}">${ST[p.st][0]}</i>`;
const rowP=p=>`<button type="button" class="p" data-p="${p.id}"><span><b dir="ltr">${E(p.name)}</b><small><bdi>${E(p.pnr)}</bdi> · سطر ${p.id}${p.seat?` · مقعد <bdi>${p.seat}</bdi>`:""}${p.seq?` · رقم ${p.seq}`:""}</small></span>${tagS(p)}</button>`;
const msg=()=>(ERR?`<div class="er" role="alert">⛔ ${E(ERR)}</div>`:"")+(OKM?`<div class="okm" role="status">✅ ${E(OKM)}</div>`:"");
const btn=(d,t,c="")=>`<button type="button" class="bt ${c}" ${d}>${t}</button>`;

function resH(){if(!Q.trim())return`<p class="hn">اكتب أول حروف الاسم بالإنجليزي، أو رقم الحجز، أو رقم السطر.</p>`;
  const R=find(S,Q);if(!R.length)return`<div class="er">⛔ غير موجود في الكشف. لا تقبله، وحوّله للمشرف.</div>`;
  return R.slice(0,12).map(rowP).join("")+(R.length>12?`<p class="hn">و${R.length-12} غيرهم. كمّل الاسم لتضييق البحث.</p>`:"")}
function home(){const{T}=totals(S),g=gap(S),need=S.pax.filter(p=>p.mv||p.st==="mn"&&!p.vf);
  return`<div class="k3"><div><b>${T.on}</b><small>أونلاين</small></div><div><b>${T.mn}</b><small>يدوي</small></div><div><b>${T.no}</b><small>باقي</small></div></div>
  <div class="sq"><div><small>آخر رقم أونلاين</small><b>${onMax(S)||"—"}</b></div><i></i><div><small>الرقم اليدوي القادم</small><b>${g>0?nextSeq(S):"انتهت"}</b></div></div>
  ${g<T.no?`<div class="wn">⚠️ بقي ${Math.max(0,g)} رقمًا فقط، والباقي ${T.no} راكبًا. راجع المشرف.</div>`:""}
  ${need.length?`<h5>يحتاج إجراء (${need.length})</h5>${need.map(rowP).join("")}`:""}
  ${S.closed?`<div class="wn">🔒 القبول مقفل. افتحه من الملخص إذا احتجت تعديل.</div>`:""}
  <label class="sr"><span>ابحث عن الراكب</span><input id="ciQ" value="${E(Q)}" placeholder="ALWAHMI" autocomplete="off" autocapitalize="characters" spellcheck="false" dir="ltr"></label>
  <div id="ciR">${resH()}</div>
  <div class="g2">${btn('data-v="sum"',"📊 الملخص والإقفال")}${btn('data-v="back"',"🔁 رجع GoNow")}</div>
  <details class="sim"><summary>🧪 جرّب الأخطاء</summary>
    ${btn('data-sim="on"',"راكب خلّص أونلاين الآن")}${btn('data-sim="hit"',"أونلاين أخذ مقعدًا أعطيناه يدويًا")}${btn('data-v="log"',"سجل العمليات")}${btn("data-reset","ابدأ التجربة من جديد","rd")}</details>`}

function seatMap(p,sel){const mates=new Set(S.pax.filter(x=>x.pnr===p.pnr&&x.id!==p.id&&x.seat).map(x=>x.seat));
  const one=s=>{const st=seatState(S,s,p.id),x=st==="ok"&&seatErr(S,p,s),c=s===sel?"se":mates.has(s)?"mt":st!=="ok"?st:x?"ex":"ok",t={se:"✓",mt:"●",tk:"✕",rs:"–",ex:"⃠",ok:s.slice(-1)}[c];
    return`<button type="button" class="s ${c}" data-s="${s}" ${c==="ok"||c==="se"?"":"disabled"} aria-label="${s} ${({se:"مختار",mt:"مرافق",tk:"مأخوذ",rs:"محجوز",ex:"ممنوع لهذا الراكب",ok:"متاح"})[c]}" ${c==="se"?'aria-pressed="true"':""}>${t}</button>`};
  return`<div class="lg"><span><i class="s ok">A</i>متاح</span><span><i class="s tk">✕</i>مأخوذ</span><span><i class="s rs">–</i>محجوز</span>${mates.size?`<span><i class="s mt">●</i>مرافقوه</span>`:""}</div>
  <div class="mp" dir="ltr"><div class="rw hd">${[..."ABC"].map(c=>`<b>${c}</b>`).join("")}<b></b>${[..."DEF"].map(c=>`<b>${c}</b>`).join("")}</div>
  ${ROWS.map(r=>`${r===1||r===12||r===23?`<div class="zn" dir="rtl">زون ${zoneOf(r+"A")}</div>`:""}<div class="rw${EXIT.includes(r)?" xt":""}">${[..."ABC"].map(c=>one(r+c)).join("")}<b>${r}</b>${[..."DEF"].map(c=>one(r+c)).join("")}</div>`).join("")}</div>`}
const bagT=p=>{const n=D.bags.length,k=kg(D.bags.map(b=>({kg:/^\d+(\.\d)?$/.test(dig(b.kg))?b.kg:0}))),o=n>p.al||k>p.al*20;return{o,h:`${n} قطعة · ${k} كيلو <small>المسموح ${p.al?`${p.al} قطعة · ${p.al*20} كيلو`:"بدون عفش"}</small>`}};
function bagsH(p){const t=bagT(p);return`<h3>العفش</h3>${D.bags.map((b,i)=>`<div class="bg"><label><span>رقم التاق</span><input data-bt="${i}" value="${E(b.t)}" inputmode="numeric" maxlength="10" autocomplete="off" dir="ltr"></label><label class="w"><span>كيلو</span><input data-bk="${i}" value="${E(b.kg)}" inputmode="decimal" maxlength="4" autocomplete="off" dir="ltr"></label><button type="button" data-bx="${i}" aria-label="حذف القطعة ${i+1}">✕</button></div>`).join("")||`<p class="hn">بدون عفش. أضف قطعة إذا معه.</p>`}
  ${btn("data-badd","+ أضف قطعة")}<div class="bt0" id="ciBT">${t.h}</div><label class="ck" id="ciOv" ${t.o?"":"hidden"}><input type="checkbox" data-appr ${D.appr?"checked":""}><span>فوق المسموح: سُدّد الزائد ووافق المشرف</span></label>`}
function head(p){return`<div class="ph"><b dir="ltr">${E(p.name)}</b><small><bdi>${E(p.pnr)}</bdi> · سطر ${p.id} · ${TY[p.ty]}${p.inf?" · معه رضيع":""}</small></div>`}
const stp=n=>`<div class="sp" aria-label="الخطوة ${n} من 4">${["الاسم","المقعد","العفش","السكوينس"].map((t,i)=>`<span class="${i+1<n?"dn":i+1===n?"on":""}">${t}</span>`).join("")}</div>`;
function paxV(){const p=P(),same=S.pax.filter(x=>x.name===p.name).length>1,s=D.step;
  const dup=same?`<div class="wn">⚠️ يوجد أكثر من راكب بهذا الاسم. طابق رقم الحجز <bdi>${p.pnr}</bdi>.</div>`:"";
  if(s==="id")return stp(1)+head(p)+dup+`<div class="cd"><p>طابق الاسم مع الهوية ومع سطر ${p.id} في الكشف.</p>${p.seat?`<p>مقعده المحجوز <b dir="ltr">${p.seat}</b></p>`:`<p>ليس له مقعد محجوز.</p>`}</div>`+btn("data-idok","الهوية مطابقة","go");
  if(s==="seat"||s==="move")return(s==="seat"?stp(2):"")+head(p)+`<h3>${s==="move"?"اختر المقعد الجديد":"اختر المقعد"}</h3>`+seatMap(p,D.seat)+`<div class="ft">${btn(s==="move"?"data-mvok":"data-stok",D.seat?`${s==="move"?"انقله إلى":"ثبّت"} <bdi>${D.seat}</bdi>`:"اختر مقعدًا","go"+(D.seat?"":" off"))}</div>`;
  if(s==="bags")return stp(3)+head(p)+bagsH(p)+btn("data-bgok","التالي: المراجعة","go");
  if(s==="ebags")return head(p)+bagsH(p)+btn("data-ebok","احفظ العفش","go");
  if(s==="rev")return stp(4)+head(p)+dup+`<div class="cd rv"><div><small>المقعد</small><b dir="ltr">${D.seat}</b></div><div><small>الزون</small><b>${zoneOf(D.seat)}</b></div><div><small>قطع · كيلو</small><b dir="ltr">${D.bags.length} · ${kg(D.bags)}</b></div></div>
    ${D.bags.length?`<div class="cd">${D.bags.map(b=>`<p><bdi>${E(dig(b.t))}</bdi> · ${E(dig(b.kg))} كيلو</p>`).join("")}</div>`:""}
    ${isExit(D.seat)?`<div class="wn">⚠️ مقعد مخرج طوارئ. تأكد أن الراكب تنطبق عليه الشروط.</div>`:""}
    <p class="hn">السكوينس يطلع بعد التأكيد، وما يتكرر.</p>${btn("data-issue","أكّد وأعطه السكوينس","go")}${btn('data-st="seat"',"غيّر المقعد")}${btn('data-st="bags"',"عدّل العفش")}`;
  if(s==="pass")return head(p)+`<h3>انقل هذه البيانات إلى البوردنق اليدوي</h3><div class="bp"><div class="w"><small>الاسم</small><b dir="ltr">${E(p.name)}</b></div><div><small>الرحلة</small><b dir="ltr">${S.flt}</b></div><div><small>القطاع</small><b dir="ltr">${S.sec}</b></div><div><small>المقعد</small><b class="x" dir="ltr">${p.seat}</b></div><div><small>السكوينس</small><b class="x" dir="ltr">${String(p.seq).padStart(4,"0")}</b></div><div><small>الزون</small><b>${zoneOf(p.seat)}</b></div><div><small>العفش</small><b>${p.bags.length} · ${kg(p.bags)} كيلو</b></div></div>
    <h3>اقرأ من البوردنق المكتوب</h3><p class="hn">اكتب اللي على الورقة نفسها، وليس من الشاشة.</p><div class="g2 vf"><label><span>المقعد</span><input id="ciVs" maxlength="3" autocomplete="off" autocapitalize="characters" dir="ltr"></label><label><span>السكوينس</span><input id="ciVn" inputmode="numeric" maxlength="4" autocomplete="off" dir="ltr"></label></div>${btn("data-vok","طابق","go")}${btn('data-v="home"',"أكّده لاحقًا")}`;
  /* راكب مقبول */
  return head(p)+(p.st==="on"?`<div class="okm">خلّص أونلاين. مقعده ورقمه ثابتان، أضف عفشه فقط.</div>`:p.mv?`<div class="er">⛔ مقعده راح لراكب أونلاين. اختر له مقعدًا جديدًا واسحب البوردنق القديم.</div>`:"")+
    `<div class="cd rv"><div><small>المقعد</small><b dir="ltr">${p.seat||"—"}</b></div><div><small>السكوينس</small><b>${p.seq}</b></div><div><small>قطع · كيلو</small><b dir="ltr">${p.bags.length} · ${kg(p.bags)}</b></div></div>`+
    (p.mv?btn('data-st="move"',"اختر مقعدًا جديدًا","go"):"")+(p.st==="mn"&&p.seat&&!p.vf?btn('data-st="pass"',"أكّد البوردنق المكتوب","go"):"")+
    btn('data-st="ebags"',p.bags.length?"عدّل العفش":"أضف عفش",p.st==="on"?"go":"")+
    (p.st==="mn"&&!p.mv?btn('data-st="move"',"غيّر المقعد"):"")+
    (p.st==="mn"?(D.cx?`<div class="cd"><p>الرقم ${p.seq} ينلغي وما يُعاد، والمقعد يرجع متاحًا.</p>${p.bags.length?`<label class="ck"><input type="checkbox" data-bout><span>سُحب عفش الراكب (${p.bags.length})</span></label>`:""}${btn("data-cxok","ألغِ قبول الراكب","rd")}</div>`:btn("data-cx","إلغاء قبول الراكب","rd")):"")}
function sumV(){const{Z,T}=totals(S),B=blockers(S),r=(t,z)=>`<tr><th>${t}</th><td>${z.M}</td><td>${z.F}</td><td>${z.C}</td><td><b>${z.M+z.F+z.C}</b></td><td>${z.I}</td></tr>`;
  const a=S.pax.filter(acc),no=S.pax.filter(p=>p.st==="no");
  return`<h3>المقبولون حسب الزون</h3><table dir="ltr"><tr><th>ZONE</th><th>M</th><th>F</th><th>C</th><th>TOTAL</th><th>INF</th></tr>${r("1 (1–11)",Z[1])}${r("2 (12–22)",Z[2])}${r("3 (23–32)",Z[3])}${r("TOTAL",T)}</table>
  <div class="cd rv"><div><small>العفش</small><b>${T.pc}</b></div><div><small>الوزن</small><b>${T.kg}</b></div><div><small>لم ينهوا</small><b>${T.no}</b></div></div>
  <h3>المطابقة</h3><div class="cd">${[["الركاب المقبولون",a.length],["أرقام السكوينس المختلفة",new Set(a.map(p=>p.seq)).size],["المقاعد المختلفة",new Set(a.filter(p=>p.seat).map(p=>p.seat)).size]].map(x=>`<p class="ln"><span>${x[0]}</span><b>${x[1]}</b></p>`).join("")}${S.burn.length?`<p class="ln"><span>أرقام ملغاة</span><b dir="ltr">${S.burn.join(", ")}</b></p>`:""}</div>
  ${S.closed?`<div class="okm">🔒 القبول مقفل والأعداد متطابقة.</div>${btn("data-op","أعد فتح القبول")}`:B.length?B.map(b=>`<div class="er">⛔ ${E(b)}</div>`).join("")+btn("","الإقفال موقوف","go off"):btn("data-cl","أقفل القبول","go")}
  <details class="sim"><summary>لم ينهوا إجراءاتهم (${no.length})</summary>${no.map(rowP).join("")}</details>`}
function backV(){const L=S.pax.filter(p=>p.st==="mn").sort((a,b)=>b.seq-a.seq),O=S.pax.filter(p=>p.st==="on"&&p.bags.length),n=L.concat(O),dn=n.filter(p=>p.gn).length;
  return`<h3>أدخل هؤلاء في GoNow</h3><p class="hn">أوقف القبول اليدوي أولًا. ثبّت نفس المقعد، وإذا أعطى GoNow رقمًا مختلفًا فالمعتمد رقمه، ويُصحح على البوردنق.</p>
  <div class="bt0">تم ${dn} من ${n.length}</div>${n.map(p=>`<label class="p gn"><span><b dir="ltr">${E(p.name)}</b><small><bdi>${p.pnr}</bdi> · مقعد <bdi>${p.seat||"—"}</bdi> · رقم ${p.seq}${p.st==="on"?" · أونلاين، العفش فقط":""}${p.bags.length?` · عفش ${p.bags.length}/${kg(p.bags)}: <bdi>${p.bags.map(b=>E(b.t)).join(", ")}</bdi>`:" · بدون عفش"}</small></span><input type="checkbox" data-gn="${p.id}" ${p.gn?"checked":""} aria-label="أُدخل في GoNow"></label>`).join("")||`<p class="hn">ما فيه ركاب يدويون إلى الآن.</p>`}`}
const logV=()=>`<h3>سجل العمليات</h3><div class="cd">${S.log.slice().reverse().map(l=>`<p><bdi>${new Date(l[0]).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</bdi> · ${E(l[1])}</p>`).join("")||"<p>فاضي</p>"}</div>`;
function draw(top){const T={home:"إنهاء إجراءات السفر",pax:"الراكب",sum:"الملخص والإقفال",back:"رجع GoNow",log:"السجل"};
  el.querySelector("#ciT").textContent=T[V];
  el.querySelector("#ciB").innerHTML=(bad?`<div class="er">⛔ ${E(bad)}. بدأت تجربة جديدة.</div>`:"")+msg()+({home,pax:paxV,sum:sumV,back:backV,log:logV})[V]();
  if(top)el.scrollTop=0;else if(ERR){const x=el.querySelector(".er");x&&x.scrollIntoView({block:"center"})}}
const go=(v,top=true)=>{V=v;if(v!=="pax")D=null;draw(top)};
const openP=id=>{const p=S.pax.find(x=>x.id===id);if(!p)return;if(p.st==="no"&&S.closed){ERR="القبول مقفل. افتحه من الملخص أولًا";draw();return}
  D={id,step:p.st==="no"?"id":"view",seat:p.st==="no"?p.seat:null,bags:p.bags.map(b=>({t:b.t,kg:b.kg})),appr:false,cx:0};go("pax")};
function back(){ERR=OKM="";if(V==="home"){close();return}
  if(V==="pax"){const u={seat:"id",bags:"seat",rev:"bags",move:"view",ebags:"view"}[D.step];if(u){if(u==="view")openP(D.id);else{D.step=u;draw(true)}return}}go("home")}
function click(e){const b=e.target.closest("button");if(!b||!el.contains(b))return;const d=b.dataset,h=k=>d[k]!=null;
  if(h("x")){back();return}
  if(b.classList.contains("off"))return;
  if(h("p")){ERR=OKM="";openP(+d.p);return}
  if(h("v")){ERR=OKM="";go(d.v);return}
  if(h("s")){ERR="";const y=el.scrollTop;D.seat=d.s;draw();el.scrollTop=y;return}
  if(h("st")){ERR=OKM="";D.step=d.st;if(d.st==="move")D.seat=null;draw(true);return}
  if(h("idok")){ERR="";D.step="seat";draw(true);return}
  if(h("stok")){ERR=seatErr(S,P(),D.seat);if(!ERR)D.step="bags";draw(!ERR);return}
  if(h("badd")){if(D.bags.length<10)D.bags.push({t:"",kg:""});ERR="";draw();const i=el.querySelectorAll("[data-bt]");i.length&&i[i.length-1].focus();return}
  if(h("bx")){D.bags.splice(+d.bx,1);ERR="";draw();return}
  if(h("bgok")){ERR=bagErr(S,D.id,D.bags)||(over(P(),D.bags)&&!D.appr?"العفش فوق المسموح ويحتاج موافقة المشرف":"");if(!ERR)D.step="rev";draw(!ERR);return}
  if(h("ebok")){if(run("bags",{id:D.id,bags:D.bags,appr:D.appr})){openP(D.id);OKM="انحفظ العفش";draw(true)}else draw();return}
  if(h("issue")){if(run("issue",{id:D.id,seat:D.seat,bags:D.bags,appr:D.appr}))D.step="pass";draw(!ERR);return}
  if(h("vok")){const vs=el.querySelector("#ciVs").value,vn=el.querySelector("#ciVn").value;if(run("verify",{id:D.id,seat:vs,seq:vn})){const n=P().name;Q="";go("home");OKM="اكتمل "+n;draw(true)}else{draw();el.querySelector("#ciVs").value=vs;el.querySelector("#ciVn").value=vn}return}
  if(h("mvok")){if(run("seat",{id:D.id,seat:D.seat}))D.step="pass";draw(!ERR);return}
  if(h("cx")){D.cx=1;draw();return}
  if(h("cxok")){const c=el.querySelector("[data-bout]");if(run("cancel",{id:D.id,bagsOut:!!(c&&c.checked)})){go("home");OKM="انلغى القبول";draw(true)}else draw();return}
  if(h("cl")){run("close");draw(true);return}if(h("op")){run("open");draw(true);return}
  if(h("sim")){sim(d.sim);return}
  if(h("reset")){if(!confirm("تمسح كل اللي سجلته في التجربة وتبدأ من جديد؟"))return;try{localStorage.removeItem(KEY)}catch(x){}ERR=OKM="";Q="";S=load();go("home")}}
function sim(k){const c=S.pax.filter(p=>p.st==="no");ERR=OKM="";
  if(!c.length)ERR="كل الركاب أنهوا إجراءاتهم";
  else if(k==="hit"){const m=S.pax.filter(p=>p.st==="mn"&&p.seat).pop(),p=m&&c.find(q=>!(isExit(m.seat)&&(q.ty==="C"||q.inf)));
    if(!p)ERR="اقبل راكبًا يدويًا أولًا، ثم جرّب هذا الزر";else if(run("online",{id:p.id,seat:m.seat}))OKM=S.log[S.log.length-1][1]}
  else{const p=c[Math.floor(Math.random()*c.length)],s=p.seat||SEATS.filter(x=>!seatErr(S,p,x)).pop();
    if(!s)ERR="ما فيه مقعد متاح";else if(run("online",{id:p.id,seat:s}))OKM=S.log[S.log.length-1][1]}
  go("home")}
function css(){if(document.getElementById("ciCss"))return;const s=document.createElement("style");s.id="ciCss";s.textContent=`
#ci{position:fixed;inset:0;z-index:60;background:#000;color:#fff;font:400 16px/1.6 var(--body);overflow-y:auto;overscroll-behavior:contain}
#ci[hidden],#ci [hidden]{display:none!important}#ci *{box-sizing:border-box}#ci button,#ci input{font-family:var(--body);touch-action:manipulation}
#ci .tp{display:flex;align-items:center;gap:10px;padding:calc(8px + env(safe-area-inset-top)) 14px 8px;position:sticky;top:0;background:#000;z-index:3;border-bottom:.5px solid #38383a}
#ci .tp button{border:0;background:none;color:#0a84ff;font-size:17px;min-height:44px;display:flex;align-items:center;gap:2px;padding:0}#ci .tp b{flex:1;font-size:17px}
#ci .ts{background:#ffd60a;color:#000;border-radius:8px;padding:2px 10px;font-size:13px;font-weight:700}
#ciB{max-width:600px;margin:0 auto;padding:12px 14px calc(28px + env(safe-area-inset-bottom));display:grid;gap:10px;grid-template-columns:minmax(0,1fr)}#ciR{display:grid;gap:8px}
#ci p{margin:0}#ci h3{margin:8px 0 0;font-size:18px;line-height:1.4}#ci h5{margin:6px 0 0;font-size:14px;color:#98989f}
#ci small,#ci .hn{color:#98989f;font-size:13.5px}
#ci .k3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}#ci .k3 div,#ci .cd,#ci .sq,#ci .bt0{background:#1c1c1e;border-radius:14px;padding:12px 14px}#ci .k3 div{text-align:center;display:grid}#ci .k3 b{font-size:26px;line-height:1.2}
#ci .sq{display:flex;align-items:center;gap:12px}#ci .sq div{display:grid}#ci .sq div:last-child{text-align:end}#ci .sq b{font-size:22px;line-height:1.3}#ci .sq i{flex:1;border-top:2px dashed #48484a}
#ci .er,#ci .wn,#ci .okm{border-radius:14px;padding:12px 14px;font-weight:600}#ci .er{background:#3a1210;color:#ff8a80}#ci .wn{background:#33290a;color:#ffd60a}#ci .okm{background:#0f2c18;color:#5fe07f}
#ci .bt{min-height:50px;border:0;border-radius:14px;background:#2c2c2e;color:#fff;font-size:16px;font-weight:600;padding:10px 14px;width:100%}#ci .bt.go{background:#1b7a3d;font-size:18px;min-height:56px}#ci .bt.rd{color:#ff6961}#ci .bt.off{background:#2c2c2e;color:#8e8e93}#ci button:active{opacity:.7}
#ci :is(button,input,summary):focus-visible{outline:2px solid #0a84ff;outline-offset:2px}
#ci .g2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#ci label>span{color:#98989f;font-size:13.5px}#ci .sr,#ci .bg label,#ci .vf label{display:grid;gap:4px;min-width:0}
#ci input:not([type=checkbox]){width:100%;height:50px;border:0;border-radius:12px;background:#2c2c2e;color:#fff;font-size:18px;padding:0 14px}#ci input::placeholder{color:#8e8e93}
#ci .bg{display:grid;grid-template-columns:minmax(0,1fr) 84px 48px;gap:8px;align-items:end}#ci .bg button{height:50px;border:0;border-radius:12px;background:#2c2c2e;color:#ff6961;font-size:17px}
#ci .ck{display:flex;gap:12px;align-items:center;min-height:48px}#ci .ck span{color:#fff;font-size:15px}#ci input[type=checkbox]{width:26px;height:26px;flex:none;accent-color:#30d158;margin:0}
#ci .p{display:flex;align-items:center;gap:10px;width:100%;background:#1c1c1e;color:#fff;border:0;border-radius:14px;padding:11px 14px;text-align:start}#ci .p span{flex:1;min-width:0;display:grid}#ci .p b{font-size:16px;text-align:right;overflow-wrap:anywhere;color:#fff}
#ci .p i{font-style:normal;font-size:13px;font-weight:700;white-space:nowrap}#ci i.g{color:#30d158}#ci i.b{color:#64b5ff}#ci i.m{color:#98989f}#ci i.y{color:#ffd60a}#ci i.r{color:#ff6961}
#ci .sim{background:#111113;border-radius:14px;padding:6px 14px}#ci .sim summary{min-height:44px;display:flex;align-items:center;color:#98989f;font-weight:600;cursor:pointer}#ci .sim>:not(summary){margin-bottom:8px}
#ci .sp{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}#ci .sp span{border-top:4px solid #38383a;padding-top:4px;font-size:13px;color:#98989f;text-align:center}#ci .sp .dn{border-color:#30d158}#ci .sp .on{border-color:#0a84ff;color:#fff;font-weight:700}
#ci .ph{display:grid}#ci .ph b{font-size:21px;line-height:1.35;text-align:right;overflow-wrap:anywhere}
#ci .rv{display:grid;grid-template-columns:repeat(3,1fr);text-align:center}#ci .rv div{display:grid}#ci .rv b{font-size:21px}#ci .ln{display:flex;justify-content:space-between}
#ci .bp{display:grid;grid-template-columns:1fr 1fr;gap:12px;background:#fff;color:#000;border-radius:16px;padding:16px}#ci .bp div{display:grid;min-width:0}#ci .bp .w{grid-column:1/-1}#ci .bp small{color:#555}#ci .bp b{font-size:18px;line-height:1.3;text-align:right;overflow-wrap:anywhere}#ci .bp .x{font-size:38px;line-height:1.15}
#ci .lg{display:flex;flex-wrap:wrap;gap:12px;font-size:13.5px;color:#c7c7cc}#ci .lg span{display:flex;align-items:center;gap:6px}#ci .lg .s{width:26px;height:26px;font-size:13px}
#ci .mp{background:#1c1c1e;border-radius:26px;padding:12px 10px;display:grid;gap:5px}#ci .rw{display:grid;grid-template-columns:repeat(3,minmax(0,1fr)) 30px repeat(3,minmax(0,1fr));gap:5px;align-items:center}#ci .rw>b{text-align:center;font-size:13px;color:#98989f}
#ci .s{height:44px;border:0;border-radius:9px;font-size:15px;font-weight:700;font-style:normal;display:grid;place-items:center;padding:0}#ci .s.ok{background:#1b7a3d;color:#fff}#ci .s.tk{background:#4a1a18;color:#ff8a80}#ci .s.rs{background:#3d320c;color:#ffd60a}#ci .s.ex{background:#2c2c2e;color:#8e8e93}#ci .s.mt{background:#123a5e;color:#8cc8ff}#ci .s.se{background:#fff;color:#000}
#ci .xt{border-inline:4px solid #ff9f0a;border-radius:6px;padding-inline:3px}#ci .zn{font-size:13px;color:#98989f;text-align:center;padding-top:4px}
#ci .ft{position:sticky;bottom:calc(10px + env(safe-area-inset-bottom));z-index:2}
#ci table{width:100%;border-collapse:collapse;background:#1c1c1e;border-radius:14px;overflow:hidden;font-size:15px}#ci th,#ci td{padding:9px 4px;text-align:center;border-bottom:.5px solid #38383a}#ci th{color:#98989f;font-weight:600;font-size:13px}`;document.head.appendChild(s)}
function build(){css();el=document.createElement("div");el.id="ci";el.setAttribute("role","dialog");el.setAttribute("aria-label","إنهاء إجراءات السفر اليدوي");
  el.innerHTML=`<div class="tp"><button type="button" data-x><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>رجوع</button><b id="ciT"></b><span class="ts">تجربة · <bdi>F3 999</bdi></span></div><div id="ciB"></div>`;
  document.body.appendChild(el);el.addEventListener("click",click);
  el.addEventListener("input",e=>{const t=e.target,d=t.dataset;if(t.id==="ciQ"){Q=t.value;el.querySelector("#ciR").innerHTML=resH();return}
    if(d.bt!=null)D.bags[+d.bt].t=t.value;else if(d.bk!=null)D.bags[+d.bk].kg=t.value;else return;
    D.appr=false;const c=el.querySelector("[data-appr]");if(c)c.checked=false;const x=bagT(P());el.querySelector("#ciBT").innerHTML=x.h;el.querySelector("#ciOv").hidden=!x.o});
  el.addEventListener("change",e=>{const d=e.target.dataset;if(d.appr!=null)D.appr=e.target.checked;else if(d.gn!=null){const y=el.scrollTop;run("gonow",{id:+d.gn,on:e.target.checked});draw();if(!ERR)el.scrollTop=y}})}
function open(){if(!own())return;if(!el)build();el.hidden=false;ERR=OKM="";Q="";S=load();go("home")}
function close(){if(el)el.hidden=true}
G.CI={open,close};
})(typeof window==="undefined"?globalThis:window);
