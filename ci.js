/* ---------- 🧳 إنهاء إجراءات السفر اليدوي (أديل · عند تعطل GoNow) ----------
   تجربة لمدالله فقط. يبدأ فاضي: راكب أو عائلة بالإضافة اليدوية، أو بوردنق جاهز بقارئ الباركود (PDF417 · IATA BCBP).
   كل شيء محفوظ في هذا الجهاز فقط (ajf_ci2) وينحذف تلقائيًا بعد يومين: ما فيه اتصال بالسيرفر ولا يلمس الشيت.
   السكوينس من الطرفين: بوردنق GoNow/الأونلاين يصعد من 1، واليدوي ينزل من 186. وصاحب البوردنق الجاهز له الأولوية في المقعد.
   كل عملية تنطبق على نسخة، ثم يراجعها audit كاملة، وما تنحفظ إلا إذا سلمت. الكاميرا تشتغل فقط وشاشة القارئ مفتوحة.
   التاق تلقائي من رول التاقات: الموظف يكتب أول رقم في الرول مرة وحدة، والتطبيق يعطي كل شنطة الرقم اللي بعده. أي رقم انصرف (حتى لو انحذف أو تالف) ما يرجع أبدًا. */
(function(G){
"use strict";
/* ================= المحرّك (بدون شاشة — يختبره tools/citest.mjs) ================= */
const MAX=186,ROWS=[];for(let r=1;r<=32;r++)if(r!==13)ROWS.push(r);
const COLS="ABCDEF",EXIT=[12,14],BAGMAX=32,KEEP=48*36e5;
const SEATS=ROWS.flatMap(r=>[...COLS].map(c=>r+c)),SEATSET=new Set(SEATS);
const rowOf=s=>parseInt(s,10),zoneOf=s=>{const r=rowOf(s);return r<=11?1:r<=22?2:3},isExit=s=>EXIT.includes(rowOf(s));
const dig=v=>String(v==null?"":v).replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).replace(/٫/g,".").trim();
const tagKey=t=>dig(t).slice(-6),TYS=["M","F","C"];
/* رول التاقات: d.tg = الرقم الجاي، d.tgl = كل رقم انصرف أو تالف (ما يرجع أبدًا) */
const mig=d=>{if(d&&Array.isArray(d.pax)){if(!Array.isArray(d.tgl))d.tgl=d.pax.flatMap(p=>p.bags.map(b=>dig(b.t)));if(d.tg===undefined)d.tg=""}return d};
const tInc=t=>{const h=t.slice(0,-6),n=+t.slice(-6)+1;return n>999999?"":h+String(n).padStart(6,"0")};
const stop=m=>{const e=new Error(m);e.ci=1;throw e};
const byId=(d,id)=>d.pax.find(p=>p.id===id)||stop("الراكب غير موجود");
const onMax=d=>d.pax.reduce((m,p)=>p.st==="on"?Math.max(m,p.seq):m,0);
/* d.low = أقل رقم يدوي انصرف حتى الآن، حتى الملغي: ما يرجع أبدًا */
const nextSeq=d=>d.low-1,gap=d=>nextSeq(d)-onMax(d);
const seatState=(d,s,me)=>{for(const p of d.pax)if(p.seat===s&&p.id!==me)return"tk";return d.blk.includes(s)?"rs":"ok"};
function seatErr(d,p,s){
  if(!SEATSET.has(s))return"المقعد غير موجود في الطائرة";
  const st=seatState(d,s,p.id);if(st==="tk")return"المقعد "+s+" مأخوذ";if(st==="rs")return"المقعد "+s+" مقفل";
  if(isExit(s)&&p.ty==="C")return"مخرج الطوارئ ممنوع للطفل";if(isExit(s)&&p.inf)return"مخرج الطوارئ ممنوع لراكب معه رضيع";return""}
function bagErr(d,id,bags){
  const own=new Set((d.pax.find(p=>p.id===id)||{bags:[]}).bags.map(b=>tagKey(b.t))),seen=new Map();for(const p of d.pax)if(p.id!==id)for(const b of p.bags)seen.set(tagKey(b.t),p.name);
  for(let i=0;i<bags.length;i++){const t=dig(bags[i].t),k=dig(bags[i].kg),n="الشنطة "+(i+1)+": ";
    if(!/^\d{6,10}$/.test(t))return n+"رقم التاق من 6 إلى 10 أرقام";
    if(!/^\d{1,2}(\.\d)?$/.test(k)||+k<=0)return n+"اكتب الوزن بالكيلو";
    if(+k>BAGMAX)return n+"الوزن أكثر من "+BAGMAX+" كيلو";
    const q=tagKey(t);if(seen.has(q))return n+"التاق مكرر، مسجل على "+seen.get(q);
    if(!bags[i].a&&!own.has(q)&&(d.tgl||[]).some(x=>tagKey(x)===q))return n+"التاق "+t+" انصرف قبل كذا (شنطة محذوفة أو تاق تالف). استخدم تاق جديد";seen.set(q,"نفس الراكب")}
  return""}
const kg=b=>Math.round(b.reduce((s,x)=>s+ +dig(x.kg),0)*10)/10,clean=b=>b.map(x=>({t:dig(x.t),kg:+dig(x.kg)}));
/* يعطي الشنط التلقائية (a:1) أرقامها من الرول بالترتيب، ويتخطى أي رقم مستخدم. يعدّل d.tg فقط */
function fill(d,bags){const used=new Set((d.tgl||[]).map(tagKey));for(const p of d.pax)for(const b of p.bags)used.add(tagKey(b.t));for(const b of bags)if(!b.a&&b.t)used.add(tagKey(b.t));
  return bags.map(b=>{if(!b.a)return b;if(!d.tg)stop(d.tgl&&d.tgl.length?"انتهت أرقام الرول. اكتب أول رقم في الرول الجديد":"اكتب أول رقم في رول التاقات");let t=d.tg,k=0;while(used.has(tagKey(t))){t=tInc(t);if(!t||++k>2000)stop("انتهت أرقام الرول. ابدأ رول جديد")}
    used.add(tagKey(t));d.tg=tInc(t);return{t,kg:b.kg,a:1}})}
/* أرقام التاق المتوقعة قبل الحفظ (نفس اللي بيعطيها الحفظ) */
const peek=(d,bags)=>{try{return fill(JSON.parse(JSON.stringify(mig(JSON.parse(JSON.stringify(d))))),bags.map(b=>({...b}))).map(b=>b.t)}catch(e){return bags.map(b=>b.a?"":dig(b.t))}};
const spend=(d,bags)=>{for(const b of bags){const t=dig(b.t);if(!d.tgl.some(x=>tagKey(x)===tagKey(t)))d.tgl.push(t)}};
const up=s=>String(s||"").toUpperCase().replace(/[-_.]/g," ").replace(/\s+/g," ").trim();
function mkName(last,first){const l=up(last),f=up(first);
  if(!l||!f)return{e:"اكتب اسم العائلة والاسم"};if(!/^[A-Z' ]+$/.test(l+f))return{e:"اكتب الاسم بالإنجليزي مثل الهوية"};if(l.length<2||f.length<2)return{e:"الاسم ناقص"};return{n:l+"/"+f}}
const tEnd=n=>n.replace(/ ?(MR|MRS|MS|MISS|MSTR|CHD)$/,"").replace(/\s/g,"");

/* ---- قراءة باركود البوردنق: مواصفة IATA Resolution 792 ---- */
function parse(raw){
  const r=String(raw||"").replace(/[\r\n]+$/,"");if(!/^M[1-4]/.test(r)||r.length<60)return{e:"هذا ليس باركود بوردنق"};
  const name=r.slice(2,22).trim(),legs=[];let i=23,desc="";
  for(let n=0;n<+r[1];n++){const b=r.slice(i,i+37);if(b.length<37)return{e:"الباركود ناقص. أعد المسح"};
    const hx=b.slice(35,37),cs=/^[0-9A-F]{2}$/i.test(hx)?parseInt(hx,16):NaN;if(isNaN(cs))return{e:"الباركود غير واضح. أعد المسح"};
    const cond=r.slice(i+37,i+37+cs);if(n===0&&cond[0]===">"&&parseInt(cond.slice(2,4),16)>0)desc=cond[4]||"";
    legs.push({pnr:b.slice(0,7).trim(),from:b.slice(7,10),to:b.slice(10,13),air:b.slice(13,16).trim(),num:b.slice(16,21).trim().replace(/^0+/,""),jd:+b.slice(21,24),seat:b.slice(25,29).trim().replace(/^0+/,""),seq:b.slice(29,34).trim()});
    i+=37+cs}
  /* 0 بالغ · 1 ذكر · 2 أنثى · 3 طفل · 4 رضيع · 6 بالغ معه رضيع · 7 طفل بدون مرافق. غير المحدد يسأل عنه الموظف */
  return{name,legs,desc,ty:{1:"M",2:"F",3:"C",7:"C"}[desc]||"",inf:desc==="6"?1:0,isInf:desc==="4"}}
const jday=dt=>{const[y,m,x]=dt.split("-").map(Number);return Math.round((Date.UTC(y,m-1,x)-Date.UTC(y,0,1))/864e5)+1};
const seqOf=v=>{const m=/^(\d{1,4})[A-Z]?$/.exec(dig(v));return m?+m[1]:0};
/* يطابق البوردنق مع الرحلة المفتوحة. الرحلة «من أول بوردنق» تاخذ بياناتها منه */
function match(d,bp){if(bp.e)return bp.e;const F3=bp.legs.filter(l=>l.air==="F3");if(!F3.length)return"البوردنق ليس لأديل: "+(bp.legs[0].air+" "+bp.legs[0].num);
  const l=d.num?F3.find(l=>l.num===d.num&&l.from===d.from):F3[0],s=F3[0];
  if(!l)return`بوردنق رحلة ثانية: F3 ${s.num} من ${s.from} إلى ${s.to}`;
  if(d.num&&l.to!==d.to)return`وجهة البوردنق ${l.to}، والرحلة إلى ${d.to}`;
  if(d.num&&l.jd!==d.jd)return"تاريخ البوردنق مختلف عن تاريخ الرحلة";
  if(!bp.isInf){if(!SEATSET.has(l.seat))return l.seat?`مقعد البوردنق ${l.seat} غير موجود في الطائرة`:"البوردنق بدون مقعد. راجع المشرف";if(!seqOf(l.seq))return"البوردنق بدون سكوينس. راجع المشرف"}
  bp.leg=l;return""}

/* المراجعة الشاملة: فاضية = البيانات سليمة */
function audit(d){
  const E=[],seq=new Map(),seat=new Map(),tag=new Set(),ids=new Set();
  if(!Array.isArray(d.pax)||!Array.isArray(d.blk)||!Array.isArray(d.burn)||!Number.isInteger(d.low)||!Array.isArray(d.tgl)||typeof d.tg!=="string")return["البيانات تالفة"];
  if(d.tg&&!/^\d{6,10}$/.test(d.tg))E.push("رقم الرول غير صحيح");const TG=new Set(d.tgl.map(tagKey));
  for(const p of d.pax){
    if(ids.has(p.id))E.push("سجل مكرر: "+p.name);ids.add(p.id);
    if(!["on","mn"].includes(p.st)||!TYS.includes(p.ty)||![0,1].includes(p.inf)||!p.name)E.push("بيانات ناقصة: "+(p.name||p.id));
    if(p.ty==="C"&&p.inf)E.push("رضيع مسجل مع طفل: "+p.name);
    if(!Number.isInteger(p.seq)||p.seq<1||p.st==="mn"&&(p.seq>MAX||p.seq<d.low))E.push("سكوينس غير صحيح: "+p.name);
    if(seq.has(p.seq))E.push("السكوينس "+p.seq+" لراكبين");seq.set(p.seq,1);
    if(p.st==="mn"&&d.burn.includes(p.seq))E.push("السكوينس "+p.seq+" ملغي وانصرف مرة ثانية");
    if(!p.seat){if(p.st==="on"||!p.mv)E.push("راكب بدون مقعد: "+p.name);if(p.vf)E.push("بوردنق مؤكد بدون مقعد: "+p.name)}
    else{if(!SEATSET.has(p.seat))E.push("مقعد غير موجود: "+p.seat);if(seat.has(p.seat))E.push("المقعد "+p.seat+" لراكبين");seat.set(p.seat,1);
      if(p.mv)E.push("حالة المقعد متناقضة: "+p.name);if(d.blk.includes(p.seat))E.push("المقعد "+p.seat+" مقفل وعليه راكب");
      if(p.st==="mn"&&isExit(p.seat)&&(p.ty==="C"||p.inf))E.push("طفل أو رضيع في مخرج الطوارئ: "+p.seat)}
    for(const b of p.bags){const k=tagKey(b.t);if(tag.has(k))E.push("تاق مكرر: "+b.t);tag.add(k);if(!TG.has(k))E.push("تاق غير مسجل في الرول: "+b.t);if(!(b.kg>0&&b.kg<=BAGMAX))E.push("وزن غير صحيح: "+b.t)}
  }
  return E}
function totals(d){
  const z=()=>({M:0,F:0,C:0,I:0,pc:0,kg:0}),Z={1:z(),2:z(),3:z()},T={M:0,F:0,C:0,I:0,on:0,mn:0,pc:0,kg:0,mv:0,uv:0};
  for(const p of d.pax){T[p.st]++;T[p.ty]++;T.I+=p.inf;T.pc+=p.bags.length;T.kg+=kg(p.bags);if(p.mv)T.mv++;else if(p.st==="mn"&&!p.vf)T.uv++;
    if(p.seat){const q=Z[zoneOf(p.seat)];q[p.ty]++;q.I+=p.inf;q.pc+=p.bags.length;q.kg=Math.round((q.kg+kg(p.bags))*10)/10}}
  T.kg=Math.round(T.kg*10)/10;T.all=T.M+T.F+T.C;return{Z,T}}
function give(d){const n=nextSeq(d);if(n<1||n<=onMax(d))stop("وصلت الأرقام اليدوية لأرقام البوردنق الجاهز. أوقف القبول وراجع المشرف");
  if(d.pax.some(p=>p.seq===n)){d.low=n;return give(d)}d.low=n;return n}
const OPS={
  /* راكب أو عائلة: تنضاف كلها أو ما ينضاف أحد. عفش العائلة يُسجل على أول فرد */
  add(d,{grp,pnr,bags}){if(!grp||!grp.length)stop("أضف راكبًا");if(grp.length>9)stop("الحد 9 أفراد في المرة الواحدة");
    const c=up(pnr).replace(/\s/g,"");if(c&&!/^[A-Z0-9]{5,7}$/.test(c))stop("رقم الحجز 6 خانات، أو اتركه فاضي");
    const g=d.nid,out=[];
    grp.forEach((m,i)=>{const k=mkName(m.l,m.f);if(k.e)stop(`الراكب ${i+1}: ${k.e}`);if(!TYS.includes(m.ty))stop(k.n+": اختر رجل أو امرأة أو طفل");
      const p={id:d.nid++,g,name:k.n,pnr:c,ty:m.ty,inf:m.inf&&m.ty!=="C"?1:0,st:"mn",seat:null,seq:0,bags:[],vf:0,mv:0,old:0,gn:0};
      if(!m.seat)stop(k.n+": اختر المقعد");const e=seatErr(d,p,m.seat);if(e)stop(k.n+": "+e);p.seat=m.seat;
      if(c&&d.pax.some(x=>x.pnr===c&&tEnd(x.name)===tEnd(k.n)))stop(k.n+" مسجل من قبل بنفس الحجز");
      p.seq=give(d);d.pax.push(p);out.push(p)});
    const B=fill(d,bags||[]),e=bagErr(d,out[0].id,B);if(e)stop(e);out[0].bags=clean(B);spend(d,B);
    return(out.length>1?`عائلة ${out.length}: `:"")+out.map(p=>`${p.name} ${p.seat} رقم ${p.seq}`).join("، ")+(B.length?" · تاق "+B.map(b=>dig(b.t)).join("، "):"")},
  /* بوردنق جاهز: مقعده له واليدوي اللي في نفس المقعد ينتقل. أما الرقم المكرر فيوقف (الأرقام الأقل غالبًا منصرفة أونلاين) */
  scan(d,{bp,ty,inf,hand}){const e=match(d,bp);if(e)stop(e);const l=bp.leg;
    if(!d.num){d.num=l.num;d.from=l.from;d.to=l.to;d.jd=l.jd}
    if(bp.isInf){const a=d.pax.filter(p=>p.pnr===l.pnr&&p.ty!=="C");if(!a.length)stop("بوردنق رضيع. سجل مرافقه أولًا");if(d.inf.includes(l.pnr+bp.name))stop("بوردنق الرضيع مقروء من قبل");
      const q=a.find(p=>!p.inf);if(!q)stop("مرافقو هذا الرضيع معهم رضيع آخر. راجع المشرف");q.inf=1;d.inf.push(l.pnr+bp.name);return"رضيع "+bp.name+" مع "+q.name}
    const seq=seqOf(l.seq),same=d.pax.find(p=>p.st==="on"&&p.seq===seq);
    if(same)stop(same.seat===l.seat&&tEnd(same.name)===tEnd(up(bp.name))?`${same.name} مسجل من قبل`:`السكوينس ${seq} مسجل على ${same.name}. راجع المشرف`);
    if(!TYS.includes(ty))stop("حدد رجل أو امرأة أو طفل");if(l.pnr&&d.pax.some(p=>p.st==="mn"&&p.pnr===l.pnr&&tEnd(p.name)===tEnd(up(bp.name))))stop("هذا الراكب مضاف يدويًا من قبل. ألغِ اليدوي ثم أعد المسح");
    const N=d.pax.find(p=>p.seq===seq);if(N)stop(`السكوينس ${seq} منصرف يدويًا لـ ${N.name}. أوقف القبول وراجع المشرف`);
    const S=d.pax.find(p=>p.seat===l.seat),fix=[];if(S&&S.st==="on")stop(`المقعد ${l.seat} في بوردنق ${S.name}. راجع المشرف`);
    if(S){S.seat=null;S.mv=1;S.vf=0;S.old=1;fix.push(S.name+" يحتاج مقعدًا جديدًا")}
    d.blk=d.blk.filter(s=>s!==l.seat);
    d.pax.push({id:d.nid++,g:0,name:up(bp.name),pnr:l.pnr,ty,inf:inf&&ty!=="C"?1:0,st:"on",seat:l.seat,seq,bags:[],vf:0,mv:0,old:0,gn:0,hand:hand?1:0});
    return`${hand?"بوردنق مكتوب":"باركود"}: ${up(bp.name)} ${l.seat} رقم ${seq}`+(fix.length?" · "+fix.join(" · "):"")},
  bags(d,{id,bags}){const p=byId(d,id),B=fill(d,bags),e=bagErr(d,id,B);if(e)stop(e);p.bags=clean(B);spend(d,B);const nw=B.filter(b=>b.a);return`عفش ${p.name}: ${B.length}`+(nw.length?" · تاق جديد "+nw.map(b=>b.t).join("، "):"")},
  /* أول رقم في رول التاقات (أو رول جديد) */
  roll(d,{t}){const v=dig(t);if(!/^\d{6,10}$/.test(v))stop("رقم التاق من 6 إلى 10 أرقام");if(d.tg===v)stop("هذا هو الرقم الجاي");
    if(d.tgl.some(x=>tagKey(x)===tagKey(v))||d.pax.some(p=>p.bags.some(b=>tagKey(b.t)===tagKey(v))))stop("الرقم "+v+" انصرف قبل كذا في هذي الرحلة");d.tg=v;return"رول التاقات يبدأ من "+v},
  /* التاق الجاي تالف أو ضايع: ينحرق وما ينعطى */
  tskip(d){if(!d.tg)stop("ما فيه رول تاقات");const[b]=fill(d,[{a:1,kg:1}]);d.tgl.push(b.t);return"تاق تالف ما ينعطى: "+b.t},
  verify(d,{id,seat,seq}){const p=byId(d,id);if(p.st!=="mn"||!p.seat)stop("ما فيه بوردنق يدوي لهذا الراكب");
    if(up(seat).replace(/\s/g,"")!==p.seat)stop("المقعد المكتوب على البوردنق ما يطابق. الصحيح "+p.seat);
    if(+dig(seq)!==p.seq)stop("السكوينس المكتوب على البوردنق ما يطابق. الصحيح "+p.seq);p.vf=1;p.old=0;return"تأكد بوردنق "+p.name},
  seat(d,{id,seat}){const p=byId(d,id);if(p.st==="on")stop("مقعد البوردنق الجاهز ثابت");const e=seatErr(d,p,seat);if(e)stop(e);if(p.seat===seat)stop("هذا مقعده الحالي");
    const o=p.seat;p.seat=seat;p.mv=0;p.vf=0;p.old=1;return`${p.name} من ${o||"—"} إلى ${seat}`},
  kind(d,{id,ty,inf}){const p=byId(d,id);if(!TYS.includes(ty))stop("حدد النوع");p.ty=ty;p.inf=inf&&ty!=="C"?1:0;if(p.st==="mn"&&p.seat&&isExit(p.seat)&&(ty==="C"||p.inf))stop("غيّر مقعده من مخرج الطوارئ أولًا");return"تعديل نوع "+p.name},
  cancel(d,{id,bagsOut}){const p=byId(d,id);if(p.bags.length&&!bagsOut)stop("أكد سحب عفش الراكب أولًا");if(p.st==="mn")d.burn.push(p.seq);
    if(p.st==="on")d.inf=d.inf.filter(x=>!x.startsWith(p.pnr));d.pax=d.pax.filter(x=>x.id!==id);return`حذف ${p.name} · مقعد ${p.seat||"—"} · رقم ${p.seq}`},
  blk(d,{seat}){if(!SEATSET.has(seat))stop("المقعد غير موجود");if(d.pax.some(p=>p.seat===seat))stop("المقعد عليه راكب");const on=d.blk.includes(seat);d.blk=on?d.blk.filter(s=>s!==seat):d.blk.concat(seat);return(on?"فتح":"قفل")+" المقعد "+seat},
  gonow(d,{id,on}){const p=byId(d,id);p.gn=on?1:0;return(on?"أُدخل في GoNow: ":"رجع غير مدخل: ")+p.name},
  close(d){const B=blockers(d);if(B.length)stop(B[0]);d.closed=1;return"إقفال القبول"},
  open(d){d.closed=0;return"إعادة فتح القبول"}};
function blockers(d){const T=totals(d).T,B=[],n=d.pax.length;if(!n)B.push("ما فيه ركاب مسجلون");if(T.mv)B.push(`يحتاج مقعدًا جديدًا: ${T.mv}`);if(T.uv)B.push(`بوردنق ما تأكد من الكتابة: ${T.uv}`);
  if(T.all!==n||new Set(d.pax.map(p=>p.seq)).size!==n)B.push("عدد الأرقام لا يساوي عدد الركاب");if(new Set(d.pax.filter(p=>p.seat).map(p=>p.seat)).size!==n-T.mv)B.push("عدد المقاعد لا يساوي عدد الركاب");return B.concat(audit(d))}
/* نسخة ← تعديل ← مراجعة. الأصل ما يتغير أبدًا */
function apply(d,op,a){if(d.closed&&op!=="open"&&op!=="gonow")stop("القبول مقفل. افتحه أولًا للتعديل");
  const n=mig(JSON.parse(JSON.stringify(d))),m=OPS[op](n,JSON.parse(JSON.stringify(a||{}))),E=audit(n);if(E.length)stop("انوقفت العملية: "+E[0]);
  n.rev++;n.log.push([Date.now(),m]);if(n.log.length>600)n.log=n.log.slice(-600);return n}
/* رحلة جديدة. num فاضي = تاخذ بياناتها من أول بوردنق */
function fresh({num,from,to,date}={}){const n=dig(num).replace(/^F3\s*/i,"").replace(/^0+/,"");
  if(num!=null&&num!==""){if(!/^\d{1,4}$/.test(n))stop("رقم الرحلة غير صحيح");if(!/^[A-Z]{3}$/.test(from)||!/^[A-Z]{3}$/.test(to)||from===to)stop("رمز المطار 3 حروف");if(!/^\d{4}-\d{2}-\d{2}$/.test(date||""))stop("حدد التاريخ")}
  return{v:2,rev:0,at:Date.now(),num:n,from:n?from:"",to:n?to:"",date:n?date:"",jd:n?jday(date):0,pax:[],nid:1,low:MAX+1,burn:[],blk:[],inf:[],closed:0,log:[],tg:"",tgl:[]}}
/* مقاعد متجاورة للمجموعة: نفس الجهة، ثم نفس الصف، ثم أقرب المتاح */
function suggest(d,grp){const n=grp.length,fit=L=>grp.every((m,i)=>L[i]&&!seatErr(d,m,L[i])),try1=S=>{for(const r of ROWS)for(const cs of S)for(let i=0;i+n<=cs.length;i++){const L=[...cs.slice(i,i+n)].map(c=>r+c);if(fit(L))return L}return null};
  const a=n<=3&&try1(["ABC","DEF"])||n<=6&&try1([COLS]);if(a)return a;
  let best=null,bs=1e9;for(let k=0;k<ROWS.length;k++){const F=SEATS.filter(s=>rowOf(s)>=ROWS[k]&&seatState(d,s)==="ok"),L=[];for(const m of grp){const i=F.findIndex(s=>!seatErr(d,m,s));if(i<0)break;L.push(F.splice(i,1)[0])}
    if(L.length===n){const w=Math.max(...L.map(rowOf))-Math.min(...L.map(rowOf));if(w<bs){bs=w;best=L}}}return best}
const norm=s=>dig(s).toUpperCase().replace(/[^A-Z0-9 ]/g," ").replace(/\s+/g," ").trim();
function find(d,q){const W=norm(q).split(" ").filter(Boolean),L=d.pax.slice().sort((a,b)=>b.id-a.id);if(!W.length)return L;
  return L.filter(p=>{const T=norm(p.name).split(" ").concat(p.pnr,p.seat||"",String(p.seq),p.bags.map(b=>b.t),p.bags.map(b=>tagKey(b.t)));return W.every(w=>T.some(t=>t.startsWith(w)))})}
const ENG={MAX,ROWS,COLS,SEATS,EXIT,KEEP,zoneOf,isExit,audit,totals,blockers,apply,fresh,find,nextSeq,onMax,gap,seatErr,seatState,bagErr,kg,parse,match,jday,suggest,mkName,peek,mig,tInc};
G.CI_ENG=ENG;
if(typeof document==="undefined")return;

/* ================= الشاشة ================= */
const KEY="ajf_ci2",E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const own=()=>{try{return hOK()}catch(e){return false}};
let el=null,S=null,V="home",Q="",D=null,ERR="",OKM="",bad="",FROM="home";
function load(){bad="";try{localStorage.removeItem("ajf_ci1")}catch(e){}let r=null;try{r=localStorage.getItem(KEY)}catch(e){}if(!r)return null;
  try{const d=JSON.parse(r);if(d&&d.v===2){if(Date.now()-d.at>KEEP){localStorage.removeItem(KEY);return null}mig(d);const A=audit(d);if(!A.length)return d;bad=A[0]}else bad="ملف غير مفهوم"}catch(e){bad="ملف الرحلة تالف"}return null}
function store(n){const s=JSON.stringify(n);try{localStorage.setItem(KEY,s);if(localStorage.getItem(KEY)!==s)throw 0}catch(e){stop("ما انحفظ في الجهاز، فالعملية ملغاة")}S=n;try{if(n.tg)localStorage.setItem(RK,n.tg)}catch(e){}}
/* آخر رقم رول: يقترحه في الرحلة الجاية (الموظف يأكده بنفسه) */
const RK="ajf_ci_roll",rollHint=()=>{let v="";try{v=localStorage.getItem(RK)||""}catch(e){}return /^\d{6,10}$/.test(v)&&!S.tgl.some(x=>x.slice(-6)===v.slice(-6))?v:""};
/* الحفظ يتأكد بالقراءة، ويرفض إذا نافذة ثانية غيّرت البيانات */
function run(op,a){ERR="";OKM="";try{let r=null;try{r=JSON.parse(localStorage.getItem(KEY)||"null")}catch(e){}
    if(!r||r.rev!==S.rev||r.at!==S.at){const x=load();if(x)S=x;stop("البيانات تغيّرت من نافذة ثانية. أعد العملية")}
    store(apply(S,op,a));return true}
  catch(e){ERR=e.ci?e.message:"خطأ غير متوقع، والعملية ملغاة";return false}}
const last=()=>S.log.length?S.log[S.log.length-1][1]:"",P=()=>S.pax.find(p=>p.id===D.id);
const TY={M:"رجل",F:"امرأة",C:"طفل"};
const tagS=p=>p.mv?`<i class="r">يحتاج مقعدًا</i>`:p.st==="mn"&&!p.vf?`<i class="y">أكّد البوردنق</i>`:p.st==="on"?`<i class="g">جاهز</i>`:`<i class="b">يدوي</i>`;
const rowP=p=>`<button type="button" class="p" data-p="${p.id}"><span><b dir="ltr">${E(p.name)}</b><small>${p.seat?`مقعد <bdi>${p.seat}</bdi> · `:""}رقم ${p.seq} · ${TY[p.ty]}${p.inf?" + رضيع":""} · ${p.bags.length?`شنط ${p.bags.length}`:"بدون عفش"}</small></span>${tagS(p)}</button>`;
const msg=()=>(ERR?`<div class="er" role="alert">⛔ ${E(ERR)}</div>`:"")+(OKM?`<div class="okm" role="status">✅ ${E(OKM)}</div>`:"");
const btn=(d,t,c="")=>`<button type="button" class="bt ${c}" ${d}>${t}</button>`;
const inp=(at,l,v="",x="")=>`<label><span>${l}</span><input ${at} value="${E(v)}" autocomplete="off" spellcheck="false" dir="ltr" ${x}></label>`;
const tyB=(v,k)=>`<div class="ty" role="group" aria-label="نوع الراكب">${TYS.map(t=>`<button type="button" ${k}="${t}" aria-pressed="${v===t}">${TY[t]}</button>`).join("")}</div>`;
const infC=(v,at,ty)=>`<label class="ck" ${ty==="C"?"hidden":""}><input type="checkbox" ${at} ${v?"checked":""}><span>معه رضيع</span></label>`;

/* بداية الرحلة */
function setup(){let F=[];try{F=flightsOn(TODAY).filter(f=>/^F3/.test(f.n)&&!f.off)}catch(e){}const dt=(()=>{try{return iso(TODAY)}catch(e){return new Date().toISOString().slice(0,10)}})();
  return`<h3>اختر الرحلة</h3>${F.map(f=>btn(`data-fl="${E(f.n)}" data-to="${E(f.iata)}" data-dt="${dt}"`,`<bdi>${E(f.n)}</bdi> · ${E(f.dest)} · ${E(f.t)}`,"go")).join("")||`<p class="hn">ما فيه رحلة لأديل اليوم في اللوحة. اكتبها بالأسفل.</p>`}
  ${btn("data-any","🧪 تجربة: خذ الرحلة من أول بوردنق أمسحه")}
  <details class="sim"><summary>رحلة ثانية</summary><div class="g2">${inp('id="ciFn"',"رقم الرحلة","",'inputmode="numeric" maxlength="4" placeholder="254"')}${inp('id="ciFt"',"إلى","RUH",'maxlength="3" autocapitalize="characters"')}</div><label class="sr"><span>التاريخ</span><input id="ciFd" type="date" value="${dt}"></label>${btn("data-cust","ابدأ")}</details>
  <p class="hn">البيانات في هذا الجهاز فقط، وتنحذف تلقائيًا بعد يومين.</p>`}
/* 📁 الركاب مثل مجلد الآيفون: الأيقونة فيها وجوه أول الركاب، والضغط يفتح المجلد بكل الركاب */
const ini=p=>{const[l,f]=p.name.split("/");return((f||"")[0]||"")+((l||"")[0]||"")},AV={M:"m",F:"f",C:"c"};
const dot=p=>p.mv?`<i class="dt r" aria-label="يحتاج مقعدًا"></i>`:p.st==="mn"&&!p.vf?`<i class="dt y" aria-label="أكّد البوردنق"></i>`:"";
const avB=p=>`<button type="button" class="av" data-p="${p.id}" aria-label="${E(p.name)}، مقعد ${p.seat||"بدون"}"><span class="fc ${AV[p.ty]}" dir="ltr">${E(ini(p))}${dot(p)}</span><b dir="ltr">${E((p.name.split("/")[1]||p.name).split(" ")[0])}</b><small dir="ltr">${p.seat||"—"} · ${p.seq}${p.bags.length?" · "+p.bags.length+"🧳":""}</small></button>`;
function resH(){const R=find(S,Q);if(!S.pax.length)return`<p class="hn ce">المجلد فاضي. أضف أول راكب أو امسح بوردنق.</p>`;if(!R.length)return`<p class="hn ce">ما فيه نتيجة.</p>`;return`<div class="fg">${R.slice(0,200).map(avB).join("")}</div>`}
function paxIcon(){const n=S.pax.length,L=S.pax.slice().sort((a,b)=>b.id-a.id).slice(0,9);
  return`<button type="button" class="ap" data-v="list" aria-label="مجلد الركاب: ${n}"><span class="fo">${L.map(p=>`<i class="${AV[p.ty]}"></i>`).join("")}${n?`<em class="bd">${n>999?"999+":n}</em>`:""}</span><small>الركاب</small></button>`}
function listV(){const{T}=totals(S),need=S.pax.filter(p=>p.mv||p.st==="mn"&&!p.vf).length;
  return`<div class="fh"><p><b>${S.pax.length}</b> راكب${T.I?` + ${T.I} رضيع`:""} · <span class="m">${T.M} رجل</span> · <span class="f">${T.F} امرأة</span> · <span class="c">${T.C} طفل</span></p>${need?`<p class="nd"><i class="dt y"></i> ${need} يحتاج إجراء</p>`:""}</div>
  <div class="fp">${S.pax.length>1?`<div class="sr">${inp('id="ciQ" aria-label="بحث"',"ابحث بالاسم أو المقعد أو السكوينس أو التاق",Q)}</div>`:""}<div id="ciR">${resH()}</div></div>`}
function home(){const{T}=totals(S),need=S.pax.filter(p=>p.mv||p.st==="mn"&&!p.vf),g=gap(S);
  return`<div class="k2"><div><b>${T.all}</b><small>راكب${T.I?` + ${T.I} رضيع`:""}</small></div><div><b>${T.pc}</b><small>شنطة · ${T.kg} كيلو</small></div></div>
  ${S.closed?`<div class="wn">🔒 القبول مقفل. افتحه من الملخص إذا احتجت تعديل.</div>`:`${btn("data-add","+ أضف راكب أو عائلة","go")}${btn("data-scan","▥ امسح بوردنق جاهز","go bl")}`}
  <div class="ic">${paxIcon()}</div>
  ${g<10?`<div class="wn">⚠️ بقي ${Math.max(0,g)} أرقام يدوية فقط. راجع المشرف.</div>`:""}
  ${need.length?`<h5>يحتاج إجراء (${need.length})</h5>${need.map(rowP).join("")}`:""}

  <div class="g2">${btn('data-v="sum"',"📊 الملخص والإقفال")}${btn('data-v="back"',"🔁 رجع GoNow")}</div>
  <details class="sim"><summary>خيارات</summary>${btn('data-v="blk"',`قفل مقاعد أعرف أنها مأخوذة${S.blk.length?` (${S.blk.length})`:""}`)}${btn('data-v="log"',"سجل العمليات")}${btn("data-reset","حذف الرحلة والبدء من جديد","rd")}</details>`}

/* خريطة المقاعد: pick = المقاعد المختارة للمجموعة، me = الراكب الحالي */
function seatMap(me,pick,bl){
  const one=s=>{const i=pick.indexOf(s),st=seatState(S,s,me&&me.id),c=i>=0?"se":st==="tk"?"tk":st==="rs"?"rs":me&&seatErr(S,me,s)?"ex":"ok",on=c==="ok"||c==="se"||bl&&c==="rs",t=i>=0?(pick.length>1?i+1:"✓"):{tk:"✕",rs:"–",ex:"⃠",ok:s.slice(-1)}[c];
    return`<button type="button" class="s ${c}" data-s="${s}" ${on?"":"disabled"} aria-label="${s} ${({se:"مختار",tk:"مأخوذ",rs:"مقفل",ex:"ممنوع لهذا الراكب",ok:"متاح"})[c]}">${t}</button>`};
  return`<div class="lg"><span><i class="s ok">A</i>متاح</span><span><i class="s tk">✕</i>مأخوذ</span><span><i class="s rs">–</i>مقفل</span></div>
  <div class="mp" dir="ltr"><div class="rw hd">${[..."ABC"].map(c=>`<b>${c}</b>`).join("")}<b></b>${[..."DEF"].map(c=>`<b>${c}</b>`).join("")}</div>
  ${ROWS.map(r=>`${r===1||r===12||r===23?`<div class="zn" dir="rtl">زون ${zoneOf(r+"A")}</div>`:""}<div class="rw${EXIT.includes(r)?" xt":""}">${[..."ABC"].map(c=>one(r+c)).join("")}<b>${r}</b>${[..."DEF"].map(c=>one(r+c)).join("")}</div>`).join("")}</div>`}
const bagT=()=>`${D.bags.length} شنطة · ${kg(D.bags.map(b=>({kg:/^\d+(\.\d)?$/.test(dig(b.kg))?b.kg:0})))} كيلو`;
/* الشنطة التلقائية {a:1}: رقمها من الرول. القديمة {o:1}: رقمها ثابت. اليدوية: يكتب رقمها */
const pvT=()=>peek(S,D.bags),nxT=()=>peek(S,D.bags.concat({a:1,kg:1})).pop();
const chkB=id=>{try{const c=mig(JSON.parse(JSON.stringify(S)));return bagErr(c,id,fill(c,D.bags.map(b=>({...b}))))}catch(e){return e.ci?e.message:"خطأ غير متوقع"}};
const rollH=()=>{const h=S.tg?"":rollHint();return`<div class="cd rl"><p><b>${S.tg?"رول تاقات جديد":"رول التاقات"}</b></p><p class="hn">اكتب أول رقم في الرول اللي بيدك، مرة وحدة، والتطبيق يعطي كل شنطة الرقم اللي بعده.${h?" المقترح هو الرقم الجاي من آخر رول، تأكد منه.":""}</p>${inp('id="ciRl"',"أول رقم في الرول",h,'inputmode="numeric" maxlength="10"')}<div class="g2">${btn("data-rl",S.tg?"ابدأ الرول الجديد":"ابدأ","go")}${S.tg?btn("data-rlx","إلغاء"):""}</div></div>`};
const bagsH=()=>{const T=pvT(),nx=S.tg?nxT():"";return`${!S.tg||D.rn?rollH():""}${D.bags.map((b,i)=>`<div class="bg">${b.a||b.o&&!b.e?`<div class="tg"><small>${b.a?"التاق "+(i+1)+" · تلقائي":"التاق "+(i+1)}</small><b dir="ltr">${E(b.a?T[i]||"—":dig(b.t))}</b><button type="button" data-bm="${i}" aria-label="اكتب رقم التاق ${i+1} يدويًا">✎</button></div>`:inp(`data-bt="${i}"`,"رقم التاق (يدوي)",b.t,'inputmode="numeric" maxlength="10"')}${inp(`data-bk="${i}"`,"كيلو",b.kg,'inputmode="decimal" maxlength="4"')}<button type="button" data-bx="${i}" aria-label="حذف الشنطة ${i+1}">✕</button></div>`).join("")||`<p class="hn">بدون عفش. أضف شنطة إذا معه.</p>`}${btn("data-badd","+ أضف شنطة")}
  ${S.tg&&!D.rn?`<div class="nx"><span>التاق الجاي <b dir="ltr">${E(nx||"—")}</b></span><button type="button" data-tsk>تالف؟ تخطّاه</button><button type="button" data-rn>رول جديد</button></div>`:""}${D.bags.some(b=>b.a)?`<p class="hn">ألصق التاقات بنفس الترتيب، وتأكد أن الرقم نفس اللي على التاق.</p>`:""}<div class="bt0" id="ciBT">${bagT()}</div>`};
const stp=n=>`<div class="sp" aria-label="الخطوة ${n} من 4">${["الاسم","المقعد","العفش","السكوينس"].map((t,i)=>`<span class="${i+1<n?"dn":i+1===n?"on":""}">${t}</span>`).join("")}</div>`;
const nmOf=m=>{const k=mkName(m.l,m.f);return k.n||"—"};
function grpV(){const G1=D.grp,s=D.step,fam=G1.length>1;
  if(s==="names")return stp(1)+G1.map((m,i)=>`<div class="cd mb">${fam?`<div class="mh"><b>الفرد ${i+1}</b>${i?`<button type="button" data-mx="${i}" aria-label="حذف الفرد ${i+1}">✕</button>`:""}</div>`:""}
    <div class="g2">${inp(`data-ml="${i}"`,"العائلة",m.l,'autocapitalize="characters" placeholder="ALRUWAILI"')}${inp(`data-mf="${i}"`,"الاسم",m.f,'autocapitalize="characters" placeholder="AHMAD"')}</div>${tyB(m.ty,`data-mi="${i}" data-mt`)}${infC(m.inf,`data-mn="${i}"`,m.ty)}</div>`).join("")+
    btn("data-madd","+ أضف فردًا من العائلة")+`<div class="sr">${inp('id="ciPn"',"رقم الحجز (اختياري)",D.pnr,'maxlength="7" autocapitalize="characters"')}</div>`+btn("data-nmok","التالي: المقعد","go");
  if(s==="seats"){const m=G1[D.cur],done=G1.every(x=>x.seat);
    return stp(2)+(fam?`<div class="ch">${G1.map((x,i)=>`<button type="button" data-cur="${i}" aria-pressed="${i===D.cur}">${i+1}. <bdi>${E(up(x.f))}</bdi>${x.seat?` · <bdi>${x.seat}</bdi>`:""}</button>`).join("")}</div>`:`<div class="ph"><b dir="ltr">${E(nmOf(m))}</b></div>`)+
      btn("data-sug",fam?"اقترح مقاعد متجاورة":"اقترح مقعدًا")+seatMap(m,G1.map(x=>x.seat))+`<div class="ft">${btn("data-stok",done?"التالي: العفش":fam?`اختر مقعد ${E(up(m.f))}`:"اختر مقعدًا","go"+(done?"":" off"))}</div>`}
  if(s==="bags")return stp(3)+`<h3>${fam?"عفش العائلة كلها":"العفش"}</h3>${fam?`<p class="hn">يُسجل على <bdi>${E(nmOf(G1[0]))}</bdi>.</p>`:""}`+bagsH()+btn("data-bgok","التالي: المراجعة","go");
  const dup=G1.filter(m=>S.pax.some(p=>tEnd(p.name)===tEnd(nmOf(m)))).map(nmOf),kids=G1.every(m=>m.ty==="C");
  return stp(4)+(dup.length?`<div class="wn">⚠️ يوجد راكب بنفس الاسم: <bdi>${E(dup.join(", "))}</bdi>. تأكد من الهوية أنه شخص ثاني.</div>`:"")+(kids?`<div class="wn">⚠️ طفل بدون مرافق بالغ. راجع المشرف.</div>`:"")+(G1.some(m=>isExit(m.seat))?`<div class="wn">⚠️ مقعد في مخرج الطوارئ. تأكد أن الراكب تنطبق عليه الشروط.</div>`:"")+
    `<div class="cd">${G1.map(m=>`<p class="ln"><span><bdi>${E(nmOf(m))}</bdi><small> · ${TY[m.ty]}${m.inf?" + رضيع":""}</small></span><b dir="ltr">${m.seat}</b></p>`).join("")}</div><div class="cd"><p><b>${bagT()}</b></p>${(T=>D.bags.map((b,i)=>`<p><bdi>${E(T[i]||"—")}</bdi> · ${E(dig(b.kg))} كيلو${b.a?" · تلقائي":""}</p>`).join(""))(pvT())}</div>`+
    btn("data-issue",fam?`أكّد وأعطهم ${G1.length} أرقام سكوينس`:"أكّد وأعطه السكوينس","go")+btn('data-gs="seats"',"غيّر المقاعد")+btn('data-gs="names"',"عدّل الأسماء")}
function passV(){const p=P(),q=S.pax.filter(x=>x.g===p.g&&p.g&&x.st==="mn"),k=q.findIndex(x=>x.id===p.id)+1;
  return(q.length>1?`<h5>بوردنق ${k} من ${q.length}</h5>`:"")+(p.old?`<div class="wn">⚠️ اسحب البوردنق القديم وأتلفه.</div>`:"")+`<h3>انقل هذه البيانات إلى البوردنق اليدوي</h3><div class="bp"><div class="w"><small>الاسم</small><b dir="ltr">${E(p.name)}</b></div>${S.num?`<div><small>الرحلة</small><b dir="ltr">F3 ${S.num}</b></div><div><small>القطاع</small><b dir="ltr">${S.from}–${S.to}</b></div>`:""}<div><small>المقعد</small><b class="x" dir="ltr">${p.seat}</b></div><div><small>السكوينس</small><b class="x" dir="ltr">${String(p.seq).padStart(4,"0")}</b></div><div><small>الزون</small><b>${zoneOf(p.seat)}</b></div><div><small>شنط · كيلو</small><b dir="ltr">${p.bags.length} · ${kg(p.bags)}</b></div></div>
    <h3>اقرأ من البوردنق المكتوب</h3><p class="hn">اكتب اللي على الورقة نفسها، وليس من الشاشة.</p><div class="g2">${inp('id="ciVs"',"المقعد","",'maxlength="3" autocapitalize="characters"')}${inp('id="ciVn"',"السكوينس","",'inputmode="numeric" maxlength="4"')}</div>${btn("data-vok","طابق","go")}${btn('data-v="home"',"أكّده لاحقًا")}`}
function paxV(){const p=P();if(D.step==="pass")return passV();
  const h=`<div class="ph"><b dir="ltr">${E(p.name)}</b><small>${p.pnr?`<bdi>${E(p.pnr)}</bdi> · `:""}${p.st==="on"?p.hand?"بوردنق جاهز، مكتوب يدويًا":"بوردنق جاهز، بالباركود":"يدوي"}</small></div>`;
  if(D.step==="move")return h+`<h3>اختر المقعد الجديد</h3>`+seatMap(p,[D.seat])+`<div class="ft">${btn("data-mvok",D.seat?`انقله إلى <bdi>${D.seat}</bdi>`:"اختر مقعدًا","go"+(D.seat?"":" off"))}</div>`;
  if(D.step==="bags")return h+`<h3>العفش</h3>`+bagsH()+btn("data-ebok","احفظ العفش","go")+(D.nx?btn("data-scan","بدون عفش: امسح التالي"):"");
  if(D.step==="kind")return h+tyB(D.ty,"data-kt")+infC(D.inf,"data-kn",D.ty)+btn("data-kok","احفظ","go");
  return h+(p.mv?`<div class="er">⛔ مقعده طلع في بوردنق جاهز لراكب آخر. اختر له مقعدًا جديدًا.</div>`:"")+
    `<div class="cd rv"><div><small>المقعد</small><b dir="ltr">${p.seat||"—"}</b></div><div><small>السكوينس</small><b>${p.seq}</b></div><div><small>الزون</small><b>${p.seat?zoneOf(p.seat):"—"}</b></div></div><div class="cd rv"><div><small>النوع</small><b>${TY[p.ty]}</b></div><div><small>رضيع</small><b>${p.inf||"—"}</b></div><div><small>شنط · كيلو</small><b dir="ltr">${p.bags.length} · ${kg(p.bags)}</b></div></div>`+
    (S.closed?"":(p.mv?btn('data-st="move"',"اختر مقعدًا جديدًا","go"):"")+(p.st==="mn"&&p.seat&&!p.vf?btn('data-st="pass"',"أكّد البوردنق المكتوب","go"):"")+btn('data-st="bags"',p.bags.length?"عدّل العفش":"أضف عفش",p.st==="on"&&!p.bags.length?"go":"")+
    (p.st==="mn"&&!p.mv?btn('data-st="move"',"غيّر المقعد"):"")+btn('data-st="kind"',"عدّل النوع أو الرضيع")+
    (D.cx?`<div class="cd"><p>${p.st==="mn"?`الرقم ${p.seq} ينلغي وما يُعاد، والمقعد يرجع متاحًا.`:"ينحذف من القائمة فقط، والبوردنق نفسه يبقى صالحًا في GoNow."}</p>${p.bags.length?`<label class="ck"><input type="checkbox" data-bout><span>سُحب عفش الراكب (${p.bags.length})</span></label>`:""}${btn("data-cxok","احذف الراكب","rd")}</div>`:btn("data-cx","حذف الراكب","rd")))}

/* قارئ البوردنق */
const scanV=()=>`<div class="cam" id="ciCw"><video id="ciCam" playsinline muted autoplay></video><i></i></div><p class="hn" id="ciCs" role="status">جاري تشغيل الكاميرا…</p>
  <label class="bt fl go bl">📷 صوّر البوردنق<input type="file" accept="image/*" capture="environment" data-pic class="vh"></label>
  <div id="ciRt" hidden>${btn("data-cam","أعد تشغيل القارئ المباشر")}</div>${btn("data-hand","الباركود ما ينقرأ؟ اكتبه يدويًا")}<label class="bt fl">اقرأ من صورة محفوظة<input type="file" accept="image/*" id="ciFile" data-pic class="vh"></label>
  <details class="sim"><summary>قارئ باركود USB على الكمبيوتر</summary><div class="sr">${inp('id="ciUsb"',"اضغط هنا ثم امسح البوردنق")}</div></details>`;
function prevV(){const b=D.bp,l=b.leg;return`<h3>${b.isInf?"بوردنق رضيع":"انقرأ البوردنق"}</h3><div class="bp"><div class="w"><small>الاسم</small><b dir="ltr">${E(b.name)}</b></div><div><small>الرحلة</small><b dir="ltr">F3 ${E(l.num)}</b></div><div><small>القطاع</small><b dir="ltr">${E(l.from)}–${E(l.to)}</b></div>${b.isInf?"":`<div><small>المقعد</small><b class="x" dir="ltr">${E(l.seat)}</b></div><div><small>السكوينس</small><b class="x" dir="ltr">${E(l.seq)}</b></div><div><small>الزون</small><b>${zoneOf(l.seat)}</b></div>`}<div><small>الحجز</small><b dir="ltr">${E(l.pnr||"—")}</b></div></div>
  ${b.isInf?"":`${b.ty?"":`<div class="wn">⚠️ الباركود ما يوضح النوع. حدده من الهوية.</div>`}${tyB(D.ty,"data-kt")}${infC(D.inf,"data-kn",D.ty)}`}${btn("data-svb","احفظ وأضف العفش","go")}${b.isInf?"":btn("data-svn","احفظ وامسح التالي","go bl")}${btn("data-scan","تجاهله وأعد المسح")}`}
const handV=()=>`<h3>اكتب من البوردنق الجاهز</h3><p class="hn">للبوردنق اللي طالع من GoNow أو الأونلاين وباركوده ما ينقرأ.</p><div class="g2">${inp('id="ciHl"',"العائلة",D.h.l,'autocapitalize="characters"')}${inp('id="ciHf"',"الاسم",D.h.f,'autocapitalize="characters"')}${inp('id="ciHs"',"المقعد",D.h.s,'maxlength="3" autocapitalize="characters"')}${inp('id="ciHn"',"السكوينس",D.h.n,'inputmode="numeric" maxlength="4"')}</div><div class="sr">${inp('id="ciHp"',"رقم الحجز",D.h.p,'maxlength="7" autocapitalize="characters"')}</div><label class="ck"><input type="checkbox" id="ciHc" ${D.h.c?"checked":""}><span>طابقت رقم الرحلة والتاريخ على البوردنق</span></label>${btn("data-hok","التالي","go")}`;
let zxP=null,st=null,tm=0,run1=0,hold=null,asking=false,badT="";
/* المكتبة محلية في التطبيق (lib/zxing) وتشتغل بدون نت بعد أول فتحة */
const zx=()=>zxP||(zxP=(async()=>{if(!G.ZXingWASM)await ldJs("lib/zxing/zxing-reader.js?v=319");await G.ZXingWASM.prepareZXingModule({overrides:{locateFile:f=>"lib/zxing/"+f},fireImmediately:true});return G.ZXingWASM})().catch(e=>{zxP=null;throw e}));
const read=async src=>{const z=await zx(),R=await z.readBarcodes(src,{formats:["PDF417"],tryHarder:true,tryRotate:true,tryInvert:false,maxNumberOfSymbols:1});return R.length&&R[0].isValid?R[0].text:""};
/* بوردنق مائل أو طباعته باهتة: [الميلان، سماكة تغميق الخطوط، حد الأبيض والأسود] */
const FIXES=[[0,1,0],[-3,1,190],[3,1,190],[0,1,190],[-2,1,0],[2,1,0],[-4,2,190],[4,2,190],[-1,2,0],[1,2,0],[-6,1,190],[6,1,190],[-3,2,0],[3,2,0]];
/* صور الجوال: الجولة الأولى سريعة لتعديل الميلان فقط، والثانية للطباعة الباهتة */
const TILT=[0,-4,4,-8,8,-12,12,-16,16].map(a=>[a,0,0]);
function fix(src,sx,sy,sw,sh,k,[a,e,t]){const c=document.createElement("canvas");c.width=Math.round(sw*k);c.height=Math.round(sh*k);const x=c.getContext("2d",{willReadFrequently:true});
  x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.translate(c.width/2,c.height/2);x.rotate(-a*Math.PI/180);x.imageSmoothingQuality="high";x.globalCompositeOperation="darken";
  for(let o=-e;o<=e;o++)x.drawImage(src,sx,sy,sw,sh,-c.width/2+o,-c.height/2,c.width,c.height);
  const I=x.getImageData(0,0,c.width,c.height);if(t){const d=I.data;for(let i=0;i<d.length;i+=4)d[i]=d[i+1]=d[i+2]=(d[i]*77+d[i+1]*150+d[i+2]*29>>8)>t?255:0}return I}
async function readFile(f){const good=t=>t&&!parse(t).e;let t="";try{t=await read(f)}catch(e){}if(good(t))return t;
  const b=await createImageBitmap(f),k=Math.min(2,2400/Math.min(b.width,b.height)),k1=Math.min(1.5,1700/Math.min(b.width,b.height)),L=TILT.concat(FIXES);
  try{for(let i=0;i<L.length;i++){if(V!=="scan")return"";say(`جاري توضيح الصورة ${i+1} من ${L.length}…`);await new Promise(r=>setTimeout(r,0));t=await read(fix(b,0,0,b.width,b.height,i<TILT.length?k1:k,L[i]));if(good(t))return t}}finally{b.close()}return""}
function camOff(){run1++;clearTimeout(tm);if(st){st.getTracks().forEach(t=>t.stop());st=null}}
const say=t=>{const x=el.querySelector("#ciCs");if(x)x.textContent=t};
const camBad=t=>{say(t);const w=el.querySelector("#ciCw"),b=el.querySelector("#ciRt");if(w)w.hidden=true;if(b)b.hidden=false};
/* طلب الكاميرا أول شيء ومع الضغطة نفسها: آيفون بعد أول رفض ما يعيد السؤال إلا لطلب جاء مباشرة من ضغطة */
async function camOn(){const keep=hold;hold=null;camOff();const my=run1;let s,ask;
  try{ask=keep&&keep.active?Promise.resolve(keep):navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:"environment"},width:{ideal:1920},height:{ideal:1080}}})}catch(e){camBad("القارئ المباشر غير متاح هنا. استخدم «صوّر البوردنق».");return}
  zx().catch(()=>{});asking=true;
  try{s=await ask}catch(e){if(my===run1)camBad(e&&e.name==="NotAllowedError"?"القارئ المباشر غير مسموح. استخدم «صوّر البوردنق»، ما يحتاج إذن.":`ما اشتغل القارئ المباشر (${e&&e.name||"خطأ"}). استخدم «صوّر البوردنق».`);return}finally{asking=false}
  if(my!==run1){s.getTracks().forEach(t=>t.stop());return}st=s;
  try{await zx()}catch(e){if(my===run1){camOff();camBad("ما تحمّل القارئ. اتصل بالنت مرة واحدة ثم أعد المحاولة.")}return}
  if(my!==run1)return;
  const v=el.querySelector("#ciCam");if(my!==run1||!v){s.getTracks().forEach(t=>t.stop());return}st=s;v.srcObject=s;try{await v.play()}catch(e){}
  say("وجّه الكاميرا على الباركود كاملًا.");const c=document.createElement("canvas"),x=c.getContext("2d",{willReadFrequently:true});
  let fi=0;const tick=async()=>{if(my!==run1)return;try{if(v.videoWidth&&!document.hidden){const k=Math.min(1,1600/v.videoWidth);c.width=v.videoWidth*k;c.height=v.videoHeight*k;x.drawImage(v,0,0,c.width,c.height);let t=await read(x.getImageData(0,0,c.width,c.height));if(my!==run1)return;
    /* ما انقرأ: محاولة واحدة على الوسط مع توضيح مختلف كل مرة */
    if(!t){const w=v.videoWidth*.9,h=v.videoHeight*.5;t=await read(fix(v,v.videoWidth*.05,v.videoHeight*.25,w,h,Math.min(2,1800/w),(fi++%2?FIXES[(fi>>1)%FIXES.length]:TILT[1+(fi>>1)%(TILT.length-1)])));if(my!==run1)return;if(t&&parse(t).e)t=""}if(t&&t!==badT){got(t,1);return}}}catch(e){}tm=setTimeout(tick,180)};tick()}
function got(raw,live){const b=parse(raw),e=match(S,b);try{navigator.vibrate&&navigator.vibrate(60)}catch(x){}
  if(e){ERR=e;OKM="";badT=raw;if(live){hold=st;st=null}go("scan");return}ERR=OKM="";camOff();V="prev";D={bp:b,ty:b.ty,inf:b.inf};draw(true)}

function sumV(){const{Z,T}=totals(S),B=blockers(S),n=S.pax.length,r=(t,z)=>`<tr><th>${t}</th><td>${z.M}</td><td>${z.F}</td><td>${z.C}</td><td><b>${z.M+z.F+z.C}</b></td><td>${z.I}</td><td>${z.pc}</td><td>${z.kg}</td></tr>`;
  return`<div class="k2"><div><b>${T.all}</b><small>راكب${T.I?` + ${T.I} رضيع`:""}</small></div><div><b>${T.pc}</b><small>شنطة · ${T.kg} كيلو</small></div></div><h3>حسب الزون</h3><table dir="ltr" class="zt"><tr><th>ZONE</th><th>M</th><th>F</th><th>C</th><th>TOTAL</th><th>INF</th><th>PCS</th><th>KG</th></tr>${r("1 (1–11)",Z[1])}${r("2 (12–22)",Z[2])}${r("3 (23–32)",Z[3])}${r("TOTAL",T)}</table>
  <h3>المطابقة</h3><div class="cd">${[["الركاب",n],["أرقام السكوينس",new Set(S.pax.map(p=>p.seq)).size],["المقاعد",new Set(S.pax.filter(p=>p.seat).map(p=>p.seat)).size],["عدد القطع",T.pc],["الوزن",T.kg+" كيلو"]].map(x=>`<p class="ln"><span>${x[0]}</span><b>${x[1]}</b></p>`).join("")}${S.burn.length?`<p class="ln"><span>أرقام ملغاة</span><b dir="ltr">${S.burn.join(", ")}</b></p>`:""}</div>
  ${S.closed?`<div class="okm">🔒 القبول مقفل والأعداد متطابقة.</div>${btn("data-op","أعد فتح القبول")}`:B.length?B.map(b=>`<div class="er">⛔ ${E(b)}</div>`).join("")+btn("","الإقفال موقوف","go off"):btn("data-cl","أقفل القبول","go")}`}
function backV(){const L=S.pax.filter(p=>p.st==="mn"||p.bags.length).sort((a,b)=>a.id-b.id),dn=L.filter(p=>p.gn).length;
  return`<h3>أدخل هؤلاء في GoNow</h3><p class="hn">أوقف القبول اليدوي أولًا. ثبّت نفس المقعد، وإذا أعطى GoNow رقمًا مختلفًا صحّحه على البوردنق.</p><div class="bt0">تم ${dn} من ${L.length}</div>${L.map(p=>`<label class="p gn"><span><b dir="ltr">${E(p.name)}</b><small>${p.pnr?`<bdi>${E(p.pnr)}</bdi> · `:""}مقعد <bdi>${p.seat||"—"}</bdi> · رقم ${p.seq}${p.st==="on"?" · العفش فقط":""}${p.bags.length?` · ${p.bags.map(b=>`<bdi>${E(b.t)}</bdi> (${b.kg})`).join("، ")}`:" · بدون عفش"}</small></span><input type="checkbox" data-gn="${p.id}" ${p.gn?"checked":""} aria-label="أُدخل في GoNow"></label>`).join("")||`<p class="hn">ما فيه أحد يحتاج إدخال.</p>`}`}
const logV=()=>`<div class="cd">${S.log.slice().reverse().map(l=>`<p><bdi>${new Date(l[0]).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</bdi> · ${E(l[1])}</p>`).join("")||"<p>فاضي</p>"}</div>`;
const blkV=()=>`<p class="hn">اضغط المقعد لقفله أو فتحه. المقفل ما ينعطى لراكب يدوي، وينفتح وحده لصاحبه عند مسح بوردنقه.</p>`+seatMap(null,[],1);
const VW={setup:["رحلة جديدة",setup],home:["إنهاء الإجراءات",home],grp:["إضافة ركاب",grpV],pax:["الراكب",paxV],scan:["قارئ البوردنق",scanV],prev:["بوردنق جاهز",prevV],hand:["بوردنق جاهز",handV],list:["الركاب",listV],sum:["الملخص والإقفال",sumV],back:["رجع GoNow",backV],log:["سجل العمليات",logV],blk:["قفل مقاعد",blkV]};
function draw(top){el.querySelector("#ciT").textContent=VW[V][0];el.querySelector("#ciFl").textContent=S&&S.num?`F3 ${S.num} ${S.from}–${S.to}`:"تجربة";
  const B=el.querySelector("#ciB");B.classList.toggle("sh",V==="list");B.innerHTML=(bad?`<div class="er">⛔ ${E(bad)}. ابدأ رحلة جديدة.</div>`:"")+msg()+VW[V][1]();
  if(top)el.scrollTop=0;else if(ERR){const x=el.querySelector(".er");x&&x.scrollIntoView({block:"center"})}}
function go(v,top=true){camOff();V=v;if(!["pax","grp","prev","hand"].includes(v))D=null;draw(top);if(v==="scan")camOn()}
const openP=(id,step="view")=>{const p=S.pax.find(x=>x.id===id);if(!p){go("home");return}D={id,step,seat:null,bags:p.bags.map(b=>({t:b.t,kg:b.kg,o:1})),ty:p.ty,inf:p.inf,cx:0};go("pax")};
const afterV=()=>{const p=P(),n=p.g&&S.pax.find(x=>x.g===p.g&&x.st==="mn"&&x.seat&&!x.vf&&x.id!==p.id),nm=p.name;if(n){openP(n.id,"pass");OKM="تأكد "+nm;draw(true)}else{Q="";go("home");OKM="اكتمل "+nm;draw(true)}};
const dirty=()=>V==="grp"&&D.grp.some(m=>m.l||m.f);
function back(){ERR=OKM="";if(V==="home"||V==="setup"){close();return}
  if(V==="grp"){const u={seats:"names",bags:"seats",rev:"bags"}[D.step];if(u){D.step=u;draw(true);return}if(dirty()&&!confirm("تترك الإضافة؟ الأسماء ما انحفظت."))return}
  if(V==="pax"&&D.step!=="view"&&D.step!=="pass"){openP(D.id);return}if(V==="list"){go("home");return}
  if(V==="prev"||V==="hand"){go("scan");return}go(V==="pax"&&FROM==="list"?"list":"home")}
const start=a=>{ERR="";try{const n=fresh(a);store(n);bad="";Q="";go("home")}catch(e){ERR=e.ci?e.message:"ما بدأت الرحلة";draw()}};
function pullH(){const g=i=>el.querySelector(i).value;D.h={l:g("#ciHl"),f:g("#ciHf"),s:g("#ciHs"),n:g("#ciHn"),p:g("#ciHp"),c:el.querySelector("#ciHc").checked}}
function saveB(next){const b=D.bp;if(!run("scan",{bp:b,ty:D.ty,inf:D.inf,hand:D.hd})){draw();return}const m=last();
  if(b.isInf||next){go(b.isInf?"home":"scan");OKM=m;if(V==="scan"){el.querySelector("#ciB").insertAdjacentHTML("afterbegin",msg())}else draw(true);return}
  openP(S.pax[S.pax.length-1].id,"bags");D.nx=1;OKM=m;draw(true)}
function click(e){const b=e.target.closest("button");if(!b||!el.contains(b))return;const d=b.dataset,h=k=>d[k]!=null;
  badT="";if(h("x")){back();return}if(h("cam")){ERR=OKM="";go("scan");return}if(b.classList.contains("off"))return;
  if(h("fl")){start({num:d.fl,from:"AJF",to:d.to,date:d.dt});return}if(h("any")){start();return}
  if(h("cust")){const g=i=>el.querySelector(i).value;const n=g("#ciFn");if(!n){ERR="اكتب رقم الرحلة";draw();return}start({num:n,from:"AJF",to:up(g("#ciFt")),date:g("#ciFd")});return}
  if(h("add")){ERR=OKM="";D={grp:[{l:"",f:"",ty:"",inf:0,seat:null}],pnr:"",bags:[],step:"names",cur:0};go("grp");return}
  if(h("scan")){ERR=OKM="";go("scan");return}if(h("hand")){ERR=OKM="";D={h:{l:"",f:"",s:"",n:"",p:"",c:false}};go("hand");return}
  if(h("p")){ERR=OKM="";FROM=V;openP(+d.p);return}if(h("v")){ERR=OKM="";go(d.v);return}
  if(h("mi")){const m=D.grp[+d.mi];m.ty=d.mt;if(m.ty==="C")m.inf=0;keep();return}
  if(h("madd")){if(D.grp.length>=9){ERR="الحد 9 أفراد في المرة الواحدة";draw();return}D.grp.push({l:D.grp[0].l,f:"",ty:"",inf:0,seat:null});ERR="";draw();const L=el.querySelectorAll("[data-mf]");L[L.length-1].focus();return}
  if(h("mx")){D.grp.splice(+d.mx,1);D.cur=0;keep();return}
  if(h("nmok")){ERR="";const c=up(D.pnr).replace(/\s/g,"");D.grp.forEach((m,i)=>{if(ERR)return;const k=mkName(m.l,m.f),n=D.grp.length>1?`الفرد ${i+1}: `:"";if(k.e)ERR=n+k.e;else if(!m.ty)ERR=n+"اختر رجل أو امرأة أو طفل";else if(D.grp.some((x,j)=>j<i&&nmOf(x)===k.n))ERR=n+"الاسم مكرر في نفس العائلة"});
    if(!ERR&&c&&!/^[A-Z0-9]{5,7}$/.test(c))ERR="رقم الحجز 6 خانات، أو اتركه فاضي";if(ERR){draw();return}D.grp.forEach(m=>{if(m.seat&&seatErr(S,m,m.seat))m.seat=null});D.cur=Math.max(0,D.grp.findIndex(m=>!m.seat));D.step="seats";draw(true);return}
  if(h("cur")){D.cur=+d.cur;keep();return}
  if(h("sug")){const L=suggest(S,D.grp);if(!L){ERR="ما فيه مقاعد كافية";draw();return}L.forEach((s,i)=>{D.grp[i].seat=s});ERR="";draw();const x=el.querySelector(".s.se[data-s]");x&&x.scrollIntoView({block:"center"});return}
  if(h("s")){if(V==="blk"){const y=el.scrollTop;run("blk",{seat:d.s});draw();if(!ERR)el.scrollTop=y;return}
    if(V==="pax"){D.seat=d.s;keep();return}
    const o=D.grp.findIndex(m=>m.seat===d.s);if(o>=0){D.grp[o].seat=null;D.cur=o}else{D.grp[D.cur].seat=d.s;const n=D.grp.findIndex(m=>!m.seat);if(n>=0)D.cur=n}keep();return}
  if(h("stok")){D.step="bags";ERR="";draw(true);return}
  if(h("gs")){D.step=d.gs;ERR="";draw(true);return}
  if(h("badd")){if(D.bags.length<20)D.bags.push({t:"",kg:"",a:1});ERR="";draw();const L=el.querySelectorAll("[data-bt]");L.length&&L[L.length-1].focus();return}
  if(h("bx")){D.bags.splice(+d.bx,1);keep();return}
  if(h("bm")){const i=+d.bm;D.bags[i]={t:D.bags[i].a?"":D.bags[i].t,kg:D.bags[i].kg,e:1};ERR=OKM="";draw();const x=el.querySelector(`[data-bt="${i}"]`);x&&x.focus();return}
  if(h("rl")){const v=el.querySelector("#ciRl").value;if(run("roll",{t:v})){D.rn=0;OKM=last()}stay();return}
  if(h("rn")){D.rn=1;ERR=OKM="";draw();const x=el.querySelector("#ciRl");x&&x.focus();return}if(h("rlx")){D.rn=0;keep();return}
  if(h("tsk")){const n=nxT();if(!confirm("التاق "+n+" تالف أو ضايع؟ ما راح ينعطى لأي شنطة."))return;if(run("tskip"))OKM=last();stay();return}
  if(h("bgok")){ERR=chkB(0);if(!ERR)D.step="rev";draw(!ERR);return}
  if(h("issue")){const n=S.nid;if(run("add",{grp:D.grp,pnr:D.pnr,bags:D.bags}))openP(n,"pass");else draw();return}
  if(h("vok")){const a=el.querySelector("#ciVs").value,c=el.querySelector("#ciVn").value;if(run("verify",{id:D.id,seat:a,seq:c}))afterV();else{draw();el.querySelector("#ciVs").value=a;el.querySelector("#ciVn").value=c}return}
  if(h("st")){ERR=OKM="";const s=d.st;openP(D.id,s);return}
  if(h("ebok")){const nx=D.nx;if(run("bags",{id:D.id,bags:D.bags})){const m=last();if(nx)go("home");else openP(D.id);OKM=m;draw(true)}else draw();return}
  if(h("mvok")){if(run("seat",{id:D.id,seat:D.seat}))openP(D.id,"pass");else draw();return}
  if(h("kt")){D.ty=d.kt;if(D.ty==="C")D.inf=0;keep();return}
  if(h("kok")){if(run("kind",{id:D.id,ty:D.ty,inf:D.inf}))openP(D.id);else draw();return}
  if(h("svb")){saveB(false);return}if(h("svn")){saveB(true);return}
  if(h("hok")){pullH();ERR="";const H=D.h,k=mkName(H.l,H.f);if(k.e)ERR=k.e;else if(!S.num)ERR="امسح أول بوردنق بالباركود، أو ابدأ برحلة محددة";else if(!H.c)ERR="طابق رقم الرحلة والتاريخ أولًا";
    else{const bp={name:k.n||"",ty:"",inf:0,legs:[{pnr:up(H.p),from:S.from,to:S.to,air:"F3",num:S.num,jd:S.jd,seat:up(H.s).replace(/\s/g,""),seq:dig(H.n)}]};ERR=match(S,bp);if(!ERR){V="prev";D={bp,ty:"",inf:0,hd:1}}}draw(!ERR);return}
  if(h("cx")){D.cx=1;draw();return}
  if(h("cxok")){const c=el.querySelector("[data-bout]");if(run("cancel",{id:D.id,bagsOut:!!(c&&c.checked)})){const m=last();go("home");OKM=m;draw(true)}else draw();return}
  if(h("cl")){run("close");draw(true);return}if(h("op")){run("open");draw(true);return}
  if(h("reset")){if(!confirm("تحذف كل الركاب والعفش المسجلين نهائيًا؟"))return;try{localStorage.removeItem(KEY)}catch(x){}ERR=OKM=Q="";S=null;go("setup")}}
const keep=()=>{ERR=OKM="";stay()},stay=()=>{const y=el.scrollTop;draw();el.scrollTop=y};
function css(){if(document.getElementById("ciCss"))return;const s=document.createElement("style");s.id="ciCss";s.textContent=`#ci{position:fixed;inset:0;z-index:60;background:#000;color:#fff;font:400 16px/1.6 var(--body);overflow-y:auto;overscroll-behavior:contain}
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
#ci table{width:100%;border-collapse:collapse;background:#1c1c1e;border-radius:14px;overflow:hidden;font-size:15px}#ci th,#ci td{padding:9px 4px;text-align:center;border-bottom:.5px solid #38383a}#ci th{color:#98989f;font-weight:600;font-size:13px}
#ci .k2{display:grid;grid-template-columns:1fr 1fr;gap:8px}#ci .k2 div{background:#1c1c1e;border-radius:18px;padding:14px;text-align:center;display:grid}#ci .k2 b{font-size:44px;line-height:1.15}
#ci .bt.bl{background:#1f5fae}#ci .fl{display:grid;place-items:center;cursor:pointer}
#ci .g2 label,#ci .mb{display:grid;gap:4px;min-width:0}#ci .mb{gap:10px}#ci .mb input:not([type=checkbox]){background:#3a3a3c}#ci .mh{display:flex;justify-content:space-between;align-items:center}#ci .mh button{width:44px;height:44px;border:0;border-radius:12px;background:#2c2c2e;color:#ff6961;font-size:16px}
#ci .ty{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}#ci .ty button{min-height:46px;border:0;border-radius:12px;background:#3a3a3c;color:#fff;font-size:16px;font-weight:600}#ci .ty [aria-pressed=true],#ci .ch [aria-pressed=true]{background:#fff;color:#000}
#ci .ch{display:flex;flex-wrap:wrap;gap:6px}#ci .ch button{min-height:44px;border:0;border-radius:22px;padding:0 14px;background:#2c2c2e;color:#fff;font-size:15px;font-weight:600}
#ci .cam{position:relative;border-radius:18px;overflow:hidden;background:#111113;aspect-ratio:4/3}#ci .cam video{width:100%;height:100%;object-fit:cover;display:block}#ci .cam i{position:absolute;inset:30% 6%;border:3px solid #30d158;border-radius:14px}
#ci input[type=date]{-webkit-appearance:none;appearance:none}#ci .ln small{font-weight:400}#ci .vh{position:absolute!important;width:1px!important;height:1px!important;opacity:0;overflow:hidden;padding:0!important}#ci .fl{position:relative}#ci .fl:focus-within{outline:2px solid #0a84ff;outline-offset:2px}#ci .zt th,#ci .zt td{padding:10px 2px;white-space:nowrap}#ci .zt :is(th,td):nth-child(n+7){color:#64b5ff}#ci .zt th{font-size:12.5px}
#ci .tg{position:relative;display:grid;align-content:end;min-width:0;background:#1c1c1e;border-radius:12px;height:50px;padding:2px 40px 2px 12px}#ci .tg small{font-size:12px;line-height:1.3}#ci .tg b{font-size:18px;line-height:1.3;text-align:left;font-variant-numeric:tabular-nums}#ci .tg button{position:absolute;right:4px;top:5px;width:36px;height:40px;border:0;border-radius:10px;background:#2c2c2e;color:#64b5ff;font-size:17px}
#ci .bg label>span{white-space:nowrap}#ci .nx{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:#111113;border-radius:14px;padding:8px 12px}#ci .nx span{flex:1;color:#98989f;font-size:14px}#ci .nx b{color:#fff;font-size:16px}#ci .nx button{min-height:40px;border:0;border-radius:10px;background:#2c2c2e;color:#64b5ff;font-size:14px;font-weight:600;padding:0 10px}
#ci .rl{display:grid;gap:8px}
#ci .ic{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:8px 2px}#ci .ap{border:0;background:none;color:#fff;display:grid;justify-items:center;gap:7px;padding:4px 0;font-family:var(--body)}#ci .ap small{color:#fff;font-size:13px}
#ci .fo{position:relative;width:70px;height:70px;border-radius:17px;background:#3a3a3c;display:grid;grid-template-columns:repeat(3,14px);grid-auto-rows:14px;gap:5px;place-content:center;box-shadow:inset 0 .5px 0 rgba(255,255,255,.18)}#ci .ap:active .fo{transform:scale(.92)}
#ci .fo i{border-radius:50%;background:#636366}#ci .fo i.m,#ci .fc.m{background:#0a84ff}#ci .fo i.f,#ci .fc.f{background:#ff375f}#ci .fo i.c,#ci .fc.c{background:#ff9f0a}
#ci .bd{position:absolute;top:-8px;left:-8px;min-width:26px;height:26px;border-radius:13px;background:#ff3b30;color:#fff;font:700 14px/22px var(--body);font-style:normal;padding:0 6px;text-align:center;border:2px solid #000;font-variant-numeric:tabular-nums}
#ci .fh{text-align:center;padding:6px 0 2px;display:grid;gap:2px}#ci .fh h2{margin:0;font-size:30px;line-height:1.25}#ci .fh p{color:#c7c7cc;font-size:14.5px}#ci .fh .m{color:#64b5ff}#ci .fh .f{color:#ff7a95}#ci .fh .c{color:#ffb340}#ci .fh .nd{color:#ffd60a}
#ci .fp{background:#1c1c1e;border-radius:34px;padding:14px 10px 16px;display:grid;gap:12px}#ci .fp .sr{padding:0 4px}#ci .fp input{background:#2c2c2e}#ci .ce{text-align:center;padding:18px 0}
#ci .fg{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:16px 4px}#ci .av{border:0;background:none;color:#fff;display:grid;justify-items:center;gap:2px;padding:2px 0;min-width:0;font-family:var(--body)}#ci .av:active .fc{transform:scale(.9)}
#ci .fc{position:relative;width:58px;height:58px;border-radius:50%;display:grid;place-items:center;font-size:21px;font-weight:700;color:#fff;letter-spacing:.5px;box-shadow:inset 0 -2px 0 rgba(0,0,0,.18)}
#ci .av b{font-size:13px;font-weight:600;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;margin-top:4px}#ci .av small{font-size:11.5px;color:#98989f;white-space:nowrap}
#ci .dt{position:absolute;top:0;left:0;width:15px;height:15px;border-radius:50%;border:2.5px solid #1c1c1e}#ci .fh .dt{position:static;display:inline-block;vertical-align:-2px;border:0;width:11px;height:11px}#ci .dt.y{background:#ffd60a}#ci .dt.r{background:#ff453a}
#ciB.sh{animation:ciUp .3s cubic-bezier(.2,.9,.25,1);transform-origin:85% 0}@keyframes ciUp{from{opacity:0;transform:scale(.6)}to{opacity:1;transform:none}}@media (prefers-reduced-motion:reduce){#ciB.sh{animation:none}}`;document.head.appendChild(s)}
function build(){css();el=document.createElement("div");el.id="ci";el.setAttribute("role","dialog");el.setAttribute("aria-label","إنهاء إجراءات السفر اليدوي");
  el.innerHTML=`<div class="tp"><button type="button" data-x><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>رجوع</button><b id="ciT"></b><span class="ts" id="ciFl" dir="ltr"></span></div><div id="ciB"></div>`;
  document.body.appendChild(el);el.addEventListener("click",click);
  el.addEventListener("input",e=>{const t=e.target,d=t.dataset;if(t.id==="ciQ"){Q=t.value;el.querySelector("#ciR").innerHTML=resH();return}
    if(d.ml!=null)D.grp[+d.ml].l=t.value;else if(d.mf!=null)D.grp[+d.mf].f=t.value;else if(t.id==="ciPn")D.pnr=t.value;
    else if(d.bt!=null||d.bk!=null){if(d.bt!=null)D.bags[+d.bt].t=t.value;else D.bags[+d.bk].kg=t.value;el.querySelector("#ciBT").textContent=bagT()}});
  el.addEventListener("change",async e=>{const t=e.target,d=t.dataset;if(d.mn!=null)D.grp[+d.mn].inf=t.checked?1:0;else if(d.kn!=null)D.inf=t.checked?1:0;
    else if(d.gn!=null){const y=el.scrollTop;run("gonow",{id:+d.gn,on:t.checked});draw();if(!ERR)el.scrollTop=y}
    else if(d.pic!=null&&t.files[0]){const f=t.files[0];camOff();const w=el.querySelector("#ciCw");if(w)w.hidden=true;say("جاري قراءة الصورة…");let r="";try{r=await readFile(f)}catch(x){}if(V!=="scan")return;if(r)got(r);else{ERR="ما انقرأ الباركود من الصورة. صوّره من قريب ومستقيم وبدون ظل";go("scan")}}});
  el.addEventListener("keydown",e=>{if(e.target.id==="ciUsb"&&e.key==="Enter"){e.preventDefault();got(e.target.value)}});
  document.addEventListener("visibilitychange",()=>{if(!el||el.hidden||V!=="scan"||asking)return;if(document.hidden&&st){camOff();camBad("توقف القارئ المباشر.")}})}
function open(){if(!own())return;if(!el)build();el.hidden=false;ERR=OKM=Q="";S=load();go(S?"home":"setup");zx().catch(()=>{})}
function close(){camOff();if(el)el.hidden=true}
G.CI={open,close};
})(typeof window==="undefined"?globalThis:window);
