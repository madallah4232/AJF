/* ---------- 🔊 إعلانات التصعيد (نداءات البوابة) ----------
   النصوص الرسمية: أديل (FAD Announcements Script) — ناس بنفس نص أديل بالضبط — السعودية (الإعلانات الصوتية للتصعيد، التحديث الأول، بدون فقرة كورونا).
   تصحيح إملائي فقط بدون تغيير المعنى. الصوت من الجوال نفسه (مجاني، بدون إنترنت)، يُشغّل عند الضغط فقط.
   البوابة تتعبّأ تلقائياً وقابلة للتغيير، وتنحفظ لنفس الرحلة ونفس اليوم. */
(function(G){
"use strict";
const $=id=>document.getElementById(id);
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const EN={RUH:"Riyadh",JED:"Jeddah",DMM:"Dammam",ELQ:"Qassim",MED:"Madinah",AHB:"Abha",TUU:"Tabuk",HAS:"Hail",GIZ:"Jazan",TIF:"Taif",AQI:"Qaisumah",RAE:"Arar",TUI:"Turaif",URY:"Gurayat",YNB:"Yanbu",ULH:"AlUla",NUM:"Neom",EJH:"Al Wajh",BHH:"Bisha",KMC:"King Khalid Military City",WAE:"Wadi Al Dawasir",SHW:"Sharurah",NJF:"Najran",
  CAI:"Cairo",HMB:"Sohag",SHJ:"Sharjah",DXB:"Dubai",AMM:"Amman",KWI:"Kuwait",BAH:"Bahrain",DOH:"Doha",AUH:"Abu Dhabi",IST:"Istanbul"};
/* حرف البوابة بالعربي حتى ينطقه الصوت العربي صح */
const ARL={A:"إيه",B:"بي",C:"سي",D:"دي",E:"إي",F:"إف",G:"جي",H:"إتش"};
const gateAr=g=>String(g).replace(/[A-Z]/g,c=>" "+(ARL[c]||c)+" ").replace(/\s+/g," ").trim();
const gateEn=g=>String(g).split("").join(" ");
const noAr=n=>String(n).replace(/^[A-Z0-9]{2}/,"");            /* رقم 1383 */
const noEn=n=>String(n).split("").join(" ");                     /* S V 1 3 8 3 */

/* ---- النصوص ---- {n}=رقم الرحلة {d}=الوجهة {g}=البوابة */
const nasAdeal=(ar,en)=>[
  {k:"c1",t:"النداء الأول · ركاب الأولوية",
   ar:`تعلن ${ar} عن بدء تصعيد ركاب الأولوية ل${ar} لرحلتها رقم {n} والمتجهة إلى {d}، يرجى من ضيوفنا الكرام التوجه للبوابة رقم {g}، شكراً لكم.`,
   en:`This is the first boarding call for ${en} priority passengers on flight number {n} heading to {d}, are kindly requested to proceed to gate number {g}. Thank you.`},
  {k:"c2",t:"النداء الثاني · المنطقة الثالثة",
   ar:`النداء الثاني لرحلة ${ar} رقم {n} والمتجهة إلى {d}، يرجى من ضيوفنا الكرام ركاب المنطقة الثالثة التوجه للبوابة رقم {g}، شكراً لكم.`,
   en:`This is the second boarding call for ${en} passengers in Zone 3 on flight number {n} heading to {d}, are kindly requested to proceed to gate {g} for boarding.`},
  {k:"c3",t:"النداء الثالث · المنطقة الثانية",
   ar:`النداء الثالث لرحلة ${ar} رقم {n} والمتجهة إلى {d}، يرجى من ضيوفنا الكرام ركاب المنطقة الثانية التوجه للبوابة رقم {g}، شكراً لكم.`,
   en:`This is the third boarding call for ${en} passengers in Zone 2 on flight number {n} heading to {d}, are kindly requested to proceed to gate {g} for boarding.`},
  {k:"c4",t:"النداء الأخير · المنطقة الأولى",last:1,
   ar:`النداء الأخير لرحلة ${ar} رقم {n} والمتجهة إلى {d}، يرجى من ضيوفنا الكرام ركاب المنطقة الأولى التوجه للبوابة رقم {g}، شكراً لكم.`,
   en:`This is the final boarding call for ${en} passengers in Zone 1 on flight number {n} heading to {d}, are kindly requested to proceed to gate {g} for boarding.`}
];
const SCRIPTS={
  F3:nasAdeal("طيران أديل","flyadeal"),
  XY:nasAdeal("طيران ناس","flynas"),
  SV:[
    {k:"s0",t:"الإعلان التجهيزي · قبل التصعيد بعشر دقائق",
     ar:"السعودية عضو تحالف سكاي تيم ترحب بكم على الرحلة رقم {n} والمتجهة إلى {d}. بعد قرابة عشر دقائق سيبدأ إجراء تصعيد الضيوف وفق مناطق الإجلاس في الطائرة، حيث سنقوم بتصعيد الضيوف في منطقة الإجلاس رقم 1 من مسار الأولوية الخاص بضيوف سكاي تيم، وسيتم تصعيد باقي الضيوف من المسار المخصص لذلك. تمنياتنا لكم برحلة سعيدة.",
     en:"May I have your attention please. Saudia, SkyTeam member, welcomes you on Saudia flight {n} to {d}. In about 10 minutes, we will begin the boarding process. We will board guests seated in zone number 1 through the SkyTeam priority lane. Boarding will continue with all other guests through the general lane. We wish you a pleasant flight."},
    {k:"s1",t:"الإعلان العام · منطقة الإجلاس 1",
     ar:"أرجو الانتباه، السعودية عضو تحالف سكاي تيم تعلن عن إقلاع رحلتها رقم {n} والمتجهة إلى {d}، ندعو الضيوف في منطقة الإجلاس رقم 1 التوجه إلى مسار الأولوية الخاص بضيوف سكاي تيم، بالنسبة لباقي الضيوف نرجو البقاء في أماكنكم حتى يتم النداء لتصعيدكم إلى الطائرة.",
     en:"May I have your attention please. Saudia, SkyTeam member, welcomes you on Saudia flight {n} to {d}. We would like to invite guests seated in zone number 1 to board at this time using the Sky Priority lane through gate {g}. Remaining guests are kindly requested to remain seated until we call your boarding. Thank you."},
    {k:"s2",t:"منطقة الإجلاس 2",
     ar:"ندعو الضيوف الكرام على الرحلة رقم {n} والمتجهة إلى {d} في منطقة الإجلاس رقم 2 التوجه إلى المسار العام ببوابة الصعود، ضيوف تحالف سكاي تيم يمكنهم الاستمرار في الصعود إلى الطائرة بالتوجه إلى مسار الأولوية.",
     en:"We would like to invite our guests on Saudia flight {n} to {d} seated in zone number 2 to board through the general boarding lane at this time. Our SkyTeam priority eligible guests may continue to board using the Sky Priority lane."},
    {k:"s3",t:"منطقة الإجلاس 3",
     ar:"ندعو الضيوف الكرام على الرحلة رقم {n} والمتجهة إلى {d} في منطقة الإجلاس رقم 3 التوجه إلى المسار العام ببوابة الصعود رقم {g}.",
     en:"We would like to invite our guests on Saudia flight {n} to {d} seated in zone number 3 to board through the general boarding lane at this time. Our SkyTeam priority eligible guests may continue to board using the Sky Priority lane."},
    {k:"s4",t:"باقي الضيوف",
     ar:"ندعو الضيوف الكرام على الرحلة رقم {n} والمتجهة إلى {d} التوجه إلى البوابة رقم {g}.",
     en:"We would like to invite all remaining guests with a seat assignment to board Saudia flight {n} to {d} through gate {g}."},
    {k:"s5",t:"النداء النهائي",last:1,
     ar:"النداء النهائي لرحلة السعودية رقم {n} والمتجهة إلى {d}، الضيوف على الرحلة التوجه في الحال إلى البوابة رقم {g}.",
     en:"May I have your attention please. Final boarding call for Saudia flight {n} to {d}. All guests must be in the final boarding process at this time through gate {g}."}
  ]
};
const AIR={F3:"طيران أديل",XY:"طيران ناس",SV:"السعودية"};
/* ---- الصوت الطبيعي: مقاطع MP3 جاهزة في pa/ تولّدها مهمة GitHub (pa-voice.yml) من نفس النصوص هنا ----
   اسم كل مقطع = اللغة + بصمة النص، فأي تعديل على النص يولّد مقطعاً جديداً تلقائياً.
   البوابات الشائعة: الإعلان كاملاً بصوت واحد متصل. أي بوابة ثانية: الإعلان مقسوم (قبل البوابة + البوابة + بعدها).
   إذا ما فيه مقطع (رحلة جديدة لم تُولَّد بعد) يرجع لصوت الجوال. */
const VV="v1";                                   /* غيّره لإعادة توليد كل الأصوات */
const GSET=["4A","4B","5A","5B"];                /* بوابات تتولّد كاملة */
const GALL=(()=>{const a=[];for(let n=1;n<=9;n++)for(const l of "ABCDEF")a.push(n+l);for(let n=1;n<=9;n++)a.push(String(n));return a})();
function hsh(t){let h=0x811c9dc5;for(let i=0;i<t.length;i++){h^=t.charCodeAt(i);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,"0")}
const clipName=(lang,text)=>lang+"_"+hsh(VV+"|"+lang+"|"+text);
function pieces(tpl,f,lang){/* القالب مقسوم عند البوابة: [قبل، بعد] بدون البوابة */
  const i=tpl.indexOf("{g}");if(i<0)return null;
  const tidy=t=>t.replace(/^[\s،,.]+/,"").trim();
  const pre=fill(tpl.slice(0,i),f,"",lang,1).trim(),post=tidy(fill(tpl.slice(i+3),f,"",lang,1));
  return[pre,post];
}
const gateSpoken=(g,lang)=>lang==="ar"?gateAr(g):gateEn(g);
/* كل المقاطع المطلوبة لقائمة رحلات (تستخدمها مهمة التوليد) */
function jobs(flights){const out=new Map(),add=(lang,text)=>{if(text)out.set(clipName(lang,text),{name:clipName(lang,text),lang,text})};
  for(const f0 of flights||[]){const nos=new Set([f0.no,...Object.values(f0.altNo||{})]);
    for(const no of nos){const S=SCRIPTS[String(no).slice(0,2)];if(!S)continue;const f={...f0,n:no};
      for(const it of S)for(const lang of ["ar","en"]){const tpl=it[lang];
        if(tpl.includes("{g}")){GSET.forEach(g=>add(lang,fill(tpl,f,g,lang,1)));const p=pieces(tpl,f,lang);add(lang,p[0]);add(lang,p[1])}
        else add(lang,fill(tpl,f,"",lang,1))}}}
  for(const lang of ["ar","en"])GALL.forEach(g=>add(lang,gateSpoken(g,lang)));
  return[...out.values()];
}
let IDX=null;
function loadIdx(){return fetch("pa/index.json?t="+Date.now(),{cache:"no-store"}).then(r=>r.ok?r.json():[]).then(a=>{IDX=new Set(Array.isArray(a)?a:[])}).catch(()=>{IDX=IDX||new Set()})}
/* أجزاء نداء بلغة: مقاطع جاهزة أو نص لصوت الجوال */
function parts(tpl,lang){const I=IDX||new Set(),full=fill(tpl,F,GATE,lang,1),n=clipName(lang,full);
  if(I.has(n))return[{clip:n}];
  const p=pieces(tpl,F,lang);
  if(p){const segs=[p[0],gateSpoken(GATE,lang),p[1]].filter(Boolean).map(t=>clipName(lang,t));if(segs.every(x=>I.has(x)))return segs.map(clip=>({clip}))}
  return[{tts:full}];
}
const bufC={};
function getBuf(name){if(bufC[name])return bufC[name];
  return bufC[name]=fetch("pa/"+name+".mp3").then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(ab=>new Promise((ok,no)=>ctx.decodeAudioData(ab,ok,no))).catch(e=>{delete bufC[name];throw e})}
function playBuf(b,id){return new Promise(ok=>{if(id!==run||!ctx)return ok(false);
  try{ctx.resume&&ctx.resume();const s=ctx.createBufferSource();s.buffer=b;s.connect(ctx.destination);let fin=false;const end=()=>{if(!fin){fin=true;ok(true)}};
    s.onended=end;timers.push(setTimeout(end,b.duration*1000+800));s.start(0);curSrc=s}catch(e){ok(false)}})}
let curSrc=null;
const has=f=>!!SCRIPTS[String(f.n||f.no||"").slice(0,2)];

/* نص العرض (كما يُقرأ على الشاشة) ونص النطق (كيف ينطقه الصوت) */
function fill(tpl,f,g,lang,spoken){
  const n=f.n||f.no,d=lang==="ar"?f.dest:(EN[f.iata]||f.iata);
  return tpl.replace(/\{n\}/g,spoken?(lang==="ar"?noAr(n):noEn(n)):(lang==="ar"?noAr(n):n))
    .replace(/\{d\}/g,d).replace(/\{g\}/g,spoken?(lang==="ar"?gateAr(g):gateEn(g)):g);
}

/* ---- الصوت ---- */
let ctx=null,run=0,timers=[];
function unlock(){/* لازم مع اللمسة نفسها: iOS ما يسمح بصوت يبدأ بعدها إلا إذا فُتح هنا */
  try{if(navigator.audioSession)navigator.audioSession.type="playback"}catch(e){}
  try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();const b=ctx.createBuffer(1,1,22050),s=ctx.createBufferSource();s.buffer=b;s.connect(ctx.destination);s.start(0);ctx.resume&&ctx.resume()}catch(e){ctx=null}
  try{const u=new SpeechSynthesisUtterance(" ");u.volume=0;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){}
}
function chime(){/* نغمة المطار: ثلاث نغمات نازلة */
  if(!ctx)return 0;try{ctx.resume&&ctx.resume();const t0=ctx.currentTime+.05;
    [[659.25,0],[523.25,.45],[392,.9]].forEach(([f,t])=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type="sine";o.frequency.value=f;
      g.gain.setValueAtTime(0,t0+t);g.gain.linearRampToValueAtTime(.5,t0+t+.02);g.gain.exponentialRampToValueAtTime(.001,t0+t+1.3);
      o.connect(g).connect(ctx.destination);o.start(t0+t);o.stop(t0+t+1.4)});return 2300}catch(e){return 0}
}
function voice(lang){
  const vs=(speechSynthesis.getVoices()||[]).filter(v=>lang==="ar"?/^ar/i.test(v.lang):/^en/i.test(v.lang));
  const good=/enhanced|premium|neural|siri/i;
  if(lang==="ar")return vs.find(v=>good.test(v.name)&&/maged|majed/i.test(v.name))||vs.find(v=>/maged|majed/i.test(v.name))||vs.find(v=>good.test(v.name))||vs[0]||null;
  return vs.find(v=>good.test(v.name)&&/en-GB/i.test(v.lang))||vs.find(v=>good.test(v.name))||vs.find(v=>/daniel/i.test(v.name))||vs.find(v=>/en-GB/i.test(v.lang))||vs.find(v=>/en-US/i.test(v.lang))||vs[0]||null;
}
function say(text,lang,id){return new Promise(ok=>{
  if(id!==run)return ok(false);
  const u=new SpeechSynthesisUtterance(text);u.lang=lang==="ar"?"ar-SA":"en-GB";u.rate=lang==="ar"?.88:.86;u.pitch=1;u.volume=1;
  const v=voice(lang);if(v)u.voice=v;
  let fin=false;const end=r=>{if(!fin){fin=true;ok(r)}};
  u.onend=()=>end(true);u.onerror=()=>end(false);
  timers.push(setTimeout(()=>end(true),text.length*140+6000));/* احتياط إذا ما وصل onend */
  speechSynthesis.speak(u);
})}
const wait=ms=>new Promise(r=>timers.push(setTimeout(r,ms)));
function stop(){run++;timers.forEach(clearTimeout);timers=[];try{speechSynthesis.cancel()}catch(e){}try{curSrc&&curSrc.stop()}catch(e){}curSrc=null;paint()}

/* ---- الحالة ---- */
let F=null,D="",GATE="",playing=null,phase="",DONE={};
const key=()=>"ajf_pa_"+D+"_"+(F.n||F.no);
function load(){try{const j=JSON.parse(localStorage.getItem(key())||"{}");GATE=j.g||"";DONE=j.done||{}}catch(e){GATE="";DONE={}}}
function save(){try{localStorage.setItem(key(),JSON.stringify({g:GATE,done:DONE}))}catch(e){}
  try{for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k&&k.startsWith("ajf_pa_")&&k.slice(7,17)<new Date(Date.now()-3*864e5).toISOString().slice(0,10))localStorage.removeItem(k)}}catch(e){}}

async function play(it){
  if(!GATE.trim()){const g=$("paG");g&&g.focus();toast("اكتب رقم البوابة أولاً");return}
  unlock();stop();const id=++run;playing=it.k;
  const L={ar:parts(it.ar,"ar"),en:parts(it.en,"en")};
  /* تحميل المقاطع أثناء العدّ */
  const pre={};[...L.ar,...L.en].forEach(x=>{if(x.clip&&ctx)pre[x.clip]=getBuf(x.clip).catch(()=>null)});
  /* عدّ 3 ثواني: وقت تقرّب الجوال من المايك وتضغط زره */
  for(let s=3;s>0;s--){phase=String(s);paint();await wait(1000);if(id!==run)return}
  phase="🔔";paint();await wait(chime());if(id!==run)return;
  for(const lang of ["ar","en"]){phase=lang==="ar"?"ع":"EN";paint();
    for(const x of L[lang]){let b=x.clip&&pre[x.clip]?await pre[x.clip]:null;if(id!==run)return;
      if(b)await playBuf(b,id);else await say(x.tts||fill(it[lang],F,GATE,lang,1),lang,id);
      if(id!==run)return;if(!b&&x.clip)break;/* مقطع ناقص: قرأ الجوال النداء كاملاً */}
    if(lang==="ar"){await wait(700);if(id!==run)return}}
  DONE[it.k]=Date.now();save();playing=null;phase="";paint();
}

/* ---- الواجهة ---- */
function css(){if($("paCss"))return;const s=document.createElement("style");s.id="paCss";s.textContent=`
.pa{position:fixed;inset:0;z-index:80;background:var(--night,#000);color:var(--ink);display:flex;flex-direction:column;overscroll-behavior:contain}
.pa[hidden]{display:none}
.pa-top{display:flex;align-items:center;gap:10px;padding:calc(env(safe-area-inset-top) + 10px) 14px 10px;border-bottom:1px solid var(--line)}
.pa-top b{display:block;font-size:17px}.pa-top span{font-size:13px;color:var(--muted)}
.pa-x{margin-inline-start:auto;width:40px;height:40px;border-radius:12px;border:1px solid var(--line);background:var(--raise);color:var(--ink);font-size:18px}
.pa-body{flex:1;overflow:auto;padding:14px 14px calc(env(safe-area-inset-bottom) + 24px);-webkit-overflow-scrolling:touch}
.pa-gate{display:flex;align-items:center;gap:8px;padding:12px;border:1px solid var(--line);border-radius:14px;background:var(--raise);margin-bottom:10px}
.pa-gate label{font-weight:600}
.pa-gate input{width:84px;height:40px;border-radius:10px;border:1px solid var(--line);background:var(--night,#000);color:var(--amber);font-family:inherit;font-size:22px;font-weight:700;text-align:center;direction:ltr;text-transform:uppercase}
.pa-gate small{color:var(--muted);font-size:12px;line-height:1.4}
.pa-tip{font-size:12.5px;color:var(--muted);line-height:1.6;margin:0 2px 12px}
.pa-it{border:1px solid var(--line);border-radius:14px;margin-bottom:10px;overflow:hidden}
.pa-it.on{border-color:var(--amber)}
.pa-it.last .pa-h b{color:var(--warn)}
.pa-h{display:flex;align-items:center;gap:10px;padding:12px}
.pa-h b{flex:1;font-size:15px}
.pa-h .ok{color:var(--go);font-size:13px;white-space:nowrap}
.pa-play{min-width:92px;height:42px;border-radius:12px;border:0;background:var(--amber);color:#000;font-weight:700;font-size:15px}
.pa-play.st{background:var(--warn);color:#fff}
.pa-play.re{background:var(--raise);color:var(--ink);border:1px solid var(--line)}
.pa-tx{padding:0 12px 12px;font-size:13px;line-height:1.7;color:var(--muted)}
.pa-tx p{margin:0 0 6px}.pa-tx p[dir=ltr]{text-align:left}
.pa-big{font-family:inherit;font-size:44px;font-weight:700;line-height:1;color:var(--amber);text-align:center;padding:6px 0 0}
.pa-toast{position:fixed;left:14px;right:14px;bottom:calc(env(safe-area-inset-bottom) + 18px);z-index:90;padding:12px 14px;border-radius:12px;background:var(--warn);color:#fff;font-weight:600;text-align:center}
`;document.head.appendChild(s)}
function toast(m){const t=document.createElement("div");t.className="pa-toast";t.textContent=m;document.body.appendChild(t);setTimeout(()=>t.remove(),3500)}
function shell(){if($("pa"))return;css();const d=document.createElement("div");d.className="pa";d.id="pa";d.hidden=true;d.setAttribute("role","dialog");d.setAttribute("aria-modal","true");
  d.innerHTML=`<div class="pa-top"><div><b id="paT">🔊 إعلانات التصعيد</b><span id="paS"></span></div><button class="pa-x" id="paX" aria-label="إغلاق">✕</button></div><div class="pa-body" id="paB"></div>`;
  document.body.appendChild(d);
  $("paX").onclick=close;
  $("paB").addEventListener("click",e=>{const b=e.target.closest("[data-k]");if(!b)return;const k=b.dataset.k;
    if(playing===k){stop();playing=null;phase="";paint();return}
    const it=list().find(x=>x.k===k);if(it)play(it)});
  $("paB").addEventListener("input",e=>{if(e.target.id!=="paG")return;GATE=e.target.value.toUpperCase().replace(/[^0-9A-Z]/g,"").slice(0,4);e.target.value=GATE;save();texts()});
}
const list=()=>SCRIPTS[String(F.n||F.no).slice(0,2)]||[];
function texts(){list().forEach(it=>{const x=$("paTx_"+it.k);if(x)x.innerHTML=`<p>${E(fill(it.ar,F,GATE||"…","ar"))}</p><p dir="ltr">${E(fill(it.en,F,GATE||"…","en"))}</p>`})}
function paint(){const B=$("paB");if(!B||!F)return;
  const keepG=document.activeElement&&document.activeElement.id==="paG";
  B.innerHTML=`<div class="pa-gate"><label for="paG">البوابة</label><input id="paG" value="${E(GATE)}" inputmode="text" autocomplete="off" maxlength="4"><small>تتعبّأ تلقائياً — غيّرها إذا تغيّرت البوابة، وتنحفظ لهذه الرحلة</small></div>
  <p class="pa-tip">قرّب أسفل الجوال (مكان السماعة) 3–5 سم من المايك، الصوت قرابة 80٪، والوضع الصامت مغلق. بعد الضغط عندك 3 ثواني تضغط زر المايك، ثم نغمة ← العربي ← الإنجليزي.</p>`+
  list().map(it=>{const on=playing===it.k,dn=DONE[it.k];
    return`<div class="pa-it${on?" on":""}${it.last?" last":""}"><div class="pa-h"><b>${E(it.t)}</b>${dn&&!on?`<span class="ok">✓ ${new Date(dn).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit"})}</span>`:""}
      <button class="pa-play${on?" st":dn?" re":""}" data-k="${it.k}">${on?"⏹ إيقاف":dn?"↻ إعادة":"▶ تشغيل"}</button></div>
      ${on&&phase?`<div class="pa-big">${E(phase)}</div>`:""}
      <div class="pa-tx" id="paTx_${it.k}"></div></div>`}).join("");
  texts();if(keepG){const g=$("paG");g.focus();try{g.setSelectionRange(g.value.length,g.value.length)}catch(e){}}
}
function open(f,date,gate0){
  shell();F=f;D=date;load();if(!GATE)GATE=gate0||"";save();
  $("paS").textContent=`${AIR[String(f.n||f.no).slice(0,2)]||f.airline} · ${f.n||f.no} · ${f.dest}`;
  playing=null;phase="";paint();$("pa").hidden=false;
  try{speechSynthesis.getVoices()}catch(e){}
  loadIdx();
}
function close(){stop();playing=null;phase="";const p=$("pa");if(p)p.hidden=true}
addEventListener("pagehide",()=>{try{stop()}catch(e){}});
G.PA={open,close,has,jobs,clipName};
})(window);
