/* ---------- 🎨 تحسينات الشكل (22 ديسمبر) — تجربة لمدالله فقط حتى التعميم ----------
   1) شريط التنقّل ثابت داخل اللوحات  3) ألوان حالة موحّدة  5) حجم النص لكل موظف
   بدون أي مؤقت ولا حركة مستمرة: كل شيء يتغير لحظة فتح لوحة أو ضغط زر فقط. */
(function(G){
"use strict";
if(G.LOOK)return;
const $=id=>document.getElementById(id),H=document.documentElement;
H.classList.add("lk");

/* ---- 5) حجم النص: يُحفظ على الجوال ويطبّق قبل أي رسم ---- */
const SIZES=[["عادي",1],["كبير",1.12],["كبير جداً",1.25]];
const zget=()=>{const v=+localStorage.getItem("ajf_zoom");return SIZES.some(s=>s[1]===v)?v:1};
function zset(v){try{localStorage.setItem("ajf_zoom",v)}catch(e){}zapply()}
/* text-size-adjust يكبّر الخط فقط بدون ما يوسّع التصميم (zoom كان يقص أطراف الشاشة) */
function zapply(){const v=zget(),p=v===1?"":Math.round(v*100)+"%";H.style.webkitTextSizeAdjust=p;H.style.textSizeAdjust=p}
zapply();

/* ---- 3) ألوان الحالة الموحّدة: أخضر تم/في الموعد · أصفر تأخير · أحمر ملغاة ---- */
const css=document.createElement("style");css.id="lkCss";css.textContent=`
html.lk{--s-ok:#30d158;--s-dly:#ffd60a;--s-cx:#ff453a;--s-wait:#8e8e93}
html.lk .fr.ok,html.lk .fr.dep{color:var(--s-ok)}html.lk .fr.dly{color:var(--s-dly)}html.lk .fr.cxl,html.lk .fr.off{color:var(--s-cx)}
html.lk .bf .st.g{color:var(--s-ok)}html.lk .bf .st.x{color:var(--s-cx)}html.lk .bf .st.y{color:var(--s-dly);background:color-mix(in srgb,var(--s-dly) 14%,transparent)}
html.lk .cs-cd.late{color:var(--s-dly);border-color:color-mix(in oklab,var(--s-dly) 45%,transparent);background:color-mix(in oklab,var(--s-dly) 10%,transparent)}
html.lk .cs-cd.ok{color:var(--s-ok)}
html.lk #tkN em.cx{background:var(--s-cx);color:#fff}html.lk #tkN em.dly{background:var(--s-dly);color:#000}
/* 1) الشريط الثابت داخل اللوحات */
#lkDock{position:fixed;z-index:25;left:10px;right:10px;bottom:calc(6px + env(safe-area-inset-bottom));max-width:540px;margin:0 auto;display:none;grid-template-columns:repeat(4,1fr);gap:2px;padding:6px 6px 5px;border-radius:24px;background:#1c1c1e;box-shadow:0 0 0 .5px #38383a}
html.lk.lkb #lkDock{display:grid}
#lkDock button{all:unset;display:flex;flex-direction:column;align-items:center;gap:3px;padding:4px 0;border-radius:16px;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;min-width:0}
#lkDock .ic{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;color:#fff;background:var(--c);opacity:.55}
#lkDock .ic svg{width:21px;height:21px}
#lkDock b{font:500 10.5px -apple-system,system-ui,sans-serif;color:#8e8e93;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
#lkDock button[aria-current=page] .ic{opacity:1}#lkDock button[aria-current=page] b{color:#fff;font-weight:700}
html.lk.lkb .bd-b{padding-bottom:calc(96px + env(safe-area-inset-bottom))}
html.lk.lkb .wrap{padding-bottom:calc(96px + env(safe-area-inset-bottom))}
/* 5) أزرار حجم النص في صفحة الحساب */
.lk-z{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.lk-z button{border:0;border-radius:12px;padding:10px 4px;background:var(--raise);color:var(--ink);font-family:var(--body);font-weight:600;display:grid;gap:2px;justify-items:center}
.lk-z button i{font-style:normal;font-weight:800;line-height:1.1}
.lk-z button[aria-pressed=true]{background:#0a84ff;color:#fff}`;
document.head.appendChild(css);

/* ---- 1) الشريط: نفس لوحات شريط الرئيسية وبنفس ترتيب الموظف ---- */
const SHORT={flt:"الرحلات",trc:"TRC",lc:"Load Control",tim:"الاشتراطات",qz:"اختبر معلوماتك",wd:"توزيع العمل",dr:"التقرير اليومي",ci:"إنهاء الإجراءات",rad:"الرادار"};
function ids(){const A=[...document.querySelectorAll("#hubG [data-b]")].map(c=>c.dataset.b);let d=null;
  try{d=(JSON.parse(localStorage.getItem("ajf_ios_order")||"null")||{}).d}catch(e){}
  d=(Array.isArray(d)&&d.length?d:["flt","trc","lc","tim"]).filter(i=>A.includes(i)).slice(0,4);
  return d.length?d:["flt","trc","lc","tim"].filter(i=>A.includes(i))}
let D=null;
function dock(){if(!D){D=document.createElement("nav");D.id="lkDock";D.setAttribute("aria-label","التنقل بين اللوحات");document.body.appendChild(D);
    D.addEventListener("click",e=>{const b=e.target.closest("[data-g]");if(!b)return;const id=b.dataset.g;if(id===BOARD)return;
      if(BOARD&&BOARD!=="flt"){$("bd").hidden=true}openBoard(id)})}
  const I=ids(),k=I.join();if(D.dataset.k!==k){D.dataset.k=k;D.style.gridTemplateColumns=`repeat(${I.length},1fr)`;
    D.innerHTML=I.map(id=>{const B=BOARDS.find(x=>x.id===id);return B?`<button type="button" data-g="${id}" style="--c:${B.c}" aria-label="${B.t}"><span class="ic">${svgI(B.ic,21)}</span><b>${SHORT[id]||B.t}</b></button>`:""}).join("")}
  D.querySelectorAll("[data-g]").forEach(b=>b.setAttribute("aria-current",b.dataset.g===BOARD?"page":"false"))}
function sync(){const on=BOARD!=null&&BOARD!=="rad"&&$("hub").hidden;H.classList.toggle("lkb",on);if(on)dock()}
const wrap=(n,after)=>{const o=G[n];if(typeof o!=="function")return;G[n]=function(){const r=o.apply(this,arguments);try{after()}catch(e){}return r}};
wrap("openBoard",sync);wrap("hubShow",()=>H.classList.remove("lkb"));wrap("boardBack",()=>setTimeout(sync,300));

/* ---- 3) TRC و LC: الرحلة المتأخرة تاخذ نفس شارة لوحة الرحلات (أصفر) ---- */
wrap("bdRender",()=>{if(BOARD!=="trc"&&BOARD!=="lc")return;const d=hubDays()[bdDay];
  document.querySelectorAll('#bdB .bf[data-trc],#bdB .bf[data-lc]').forEach(b=>{const n=b.dataset.trc||b.dataset.lc,st=b.querySelector(".st");if(!st||st.classList.contains("g")||st.classList.contains("x"))return;
    const f=flightsOn(d).find(x=>x.n===n);if(!f)return;let r;try{r=fidsRemark(f,d)}catch(e){return}
    if(r[0]==="dly"){st.classList.add("y");st.innerHTML="⏱ "+r[1]}})});

/* ---- 5) قسم حجم النص في صفحة الحساب ---- */
const oA=G.admRender;G.admRender=async function(){const r=await oA.apply(this,arguments);try{zui()}catch(e){}return r};
function zui(){const B=$("admB");if(!B||B.querySelector(".lk-zs"))return;const v=zget();
  const s=document.createElement("div");s.className="adm-s lk-zs";
  s.innerHTML=`<h3>🔠 حجم النص</h3><div class="lk-z">${SIZES.map(([t,z])=>`<button type="button" data-z="${z}" aria-pressed="${z===v}"><i style="font-size:${Math.round(15*z)}px">أ</i>${t}</button>`).join("")}</div>`;
  B.firstElementChild?B.firstElementChild.after(s):B.prepend(s);
  s.addEventListener("click",e=>{const b=e.target.closest("[data-z]");if(!b)return;zset(+b.dataset.z);s.querySelectorAll("[data-z]").forEach(x=>x.setAttribute("aria-pressed",x===b))})}

G.LOOK={off(){H.classList.remove("lk","lkb");H.style.webkitTextSizeAdjust=H.style.textSizeAdjust="";css.remove();D&&D.remove()}};
sync();
})(window);
