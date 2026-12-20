/* ---------- 👆 «زر واحد»: وضع مختصر للكوردنيتر شيت ----------
   معمّم (20 ديسمبر) لكل من عنده صلاحية التسجيل في الشيت. يكتب في نفس خانات الشيت بنفس csCheck و csSet — ما فيه تخزين ولا جدول جديد.
   بدون أي مؤقت ولا حركة: الشاشة ترسم فقط عند الضغط أو وصول تحديث من الشيت. */
(function(G){
"use strict";
const $=id=>document.getElementById(id),E=s=>escT(String(s==null?"":s));
/* التسلسل الأساسي: خطوة بعد خطوة */
const MAIN=[["dm.td","لامست المدرج","Touchdown"],["ata","وقفت الطائرة · تشوكات","On-block (ATA)"],["act.open.s","انفتح الباب","Open Door"],
  ["act.dpF.s","نزل أول راكب","Deplane · First"],["act.dpL.s","نزل آخر راكب","Deplane · Last"],["act.clIn.s","بدأ التنظيف","Cleaning In"],["act.clOut.s","انتهى التنظيف","Cleaning Out"],
  ["act.bdF.s","صعد أول راكب","Boarding · First"],["act.bdL.s","صعد آخر راكب","Boarding · Last"],["act.close.s","تقفل الباب","Close Door"],["atd","بدأ Pushback","Off-block (ATD)"]];
/* الأعمال الموازية: [id, بدأ, انتهى, الاسم في الشيت, الاسم المختصر, تظهر بعد] */
const SIDE=[["bulkU","بدأ تنزيل العفش","انتهى تنزيل العفش","Bulk Unloading","تنزيل العفش","ata"],["bulkL","بدأ تحميل العفش","انتهى تحميل العفش","Bulk Loading","تحميل العفش","act.bulkU.e"],
  ["fuel","بدأت تعبئة الوقود","انتهت تعبئة الوقود","Refuelling","الوقود","act.open.s"],["med","بدأ الميديكال لفت","انتهى الميديكال لفت","Medical Lift","الميديكال لفت","act.open.s"],
  ["sec","بدأ التفتيش في الصالة","انتهى التفتيش في الصالة","Security at TRMNL","التفتيش","act.dpL.s"],["enp","بدأ خروج الركاب للطائرة","انتهى خروج الركاب للطائرة","Pax Enplaning","خروج الركاب","act.dpL.s"],
  ["bus1","بدأ أول باص","انتهى أول باص","1st Bus","أول باص","act.dpL.s"],["busL","بدأ آخر باص","انتهى آخر باص","Last Bus","آخر باص","act.dpL.s"]];
const NAME={};MAIN.forEach(m=>NAME[m[0]]=m[1]);SIDE.forEach(s=>{NAME["act."+s[0]+".s"]=s[1];NAME["act."+s[0]+".e"]=s[2]});
const rd=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||"null")||d}catch(e){return d}},wr=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
let on=!!rd("ajf_one",0),PR=null,LOG={},lock=0,FK="";
const fk=()=>iso(csCur.date)+"_"+csCur.f.n;
const ok=()=>!!csCur&&csCan()&&csLive(csCur.f,csCur.date)&&!csCur.f.off;
const hid=()=>rd("ajf_one_hide",[]),skp=()=>(PR?PR.skip:rd("ajf_one_skip",{})[fk()]||[]);
function skip(k){if(PR){PR.skip.push(k);return}const o=rd("ajf_one_skip",{}),min=iso(addDays(TODAY,-2));for(const x in o)if(x.slice(0,10)<min)delete o[x];(o[fk()]=o[fk()]||[]).push(k);wr("ajf_one_skip",o)}
function get(k){if(PR)return PR.v[k]||"";const d=csData(csCur.f,csCur.date),v=k==="atd"?csDerived(csCur.f,d).atd:csGet(d,k);return hm(v)?v:""}
const logs=()=>PR?PR.log:(LOG[fk()]=LOG[fk()]||[]);
const chain=()=>{const f=csCur.f;return MAIN.filter(([k])=>k==="dm.td"?dcAirOf(f)==="XY":f.ino||!/^(ata|act\.dp[FL]\.s)$/.test(k))};
function state(){
  const C=chain(),sk=skp(),H=hid();let last=-1;C.forEach(([k],i)=>{if(get(k)||sk.includes(k))last=i});
  const next=C[last+1]||null,shut=!!(get("act.close.s")||get("atd")),miss=[],side=[],never=[],off=[];
  C.forEach(([k],i)=>{if(i<=last&&!get(k))miss.push(k)});
  for(const s of SIDE){const a="act."+s[0]+".s",b="act."+s[0]+".e",A=get(a),B=get(b);
    if(A&&B)continue;
    if(shut){if(A)miss.push(b);else if(B)miss.push(a);else if(!H.includes(s[0]))never.push(s);continue}
    if(A){side.push({k:b,t:s[2],en:s[3]+" · Finish",end:1});continue}
    if(B){miss.push(a);continue}
    if(H.includes(s[0])){off.push(s);continue}
    const ci=C.findIndex(m=>m[0]===s[5]),rdy=ci>=0?ci<=last:!!get(s[5])||(s[0]==="bulkL"&&H.includes("bulkU"));
    if(rdy)side.push({k:a,t:s[1],en:s[3]+" · Start",id:s[0]})}
  side.sort((x,y)=>(y.end||0)-(x.end||0));/* اللي شغال الآن أولاً */
  return{next,miss,side,never,off,shut,fin:!!get("atd")}}
/* 👥 الركاب القادمون والمغادرون: نفس خانات PAX LOAD في الشيت (pa.* و pd.*) */
const pax=(g,c)=>{const k=g+"."+c;return PR?PR.v[k]||"":String(csGet(csData(csCur.f,csCur.date),k)||"")};
const tot=g=>{const a=["F","J","Y"].map(c=>pax(g,c));return a.some(x=>x!=="")?a.reduce((s,x)=>s+(+x||0),0):""};
const paxRow=(g,t,need)=>`<div class="o1-px"><div><b>${t}</b><small class="${need&&tot(g)===""?"w":""}" data-ot="${g}">${tot(g)===""?(need?"ناقص":"—"):"المجموع "+tot(g)}</small></div>${["F","J","Y"].map(c=>`<label><span>${c}</span><input data-ox="${g}.${c}" value="${E(pax(g,c))}" inputmode="numeric" maxlength="3" placeholder="0" autocomplete="off" aria-label="${t} ${c}"></label>`).join("")}</div>`;
/* خانة وقت: في الوضع الحقيقي data-k = نفس معالجات الشيت الأصلية (التدقيق والحفظ) */
const tin=(k,v)=>`<input type="time" ${PR?"data-op":"data-k"}="${k}" value="${E(v)}" aria-label="${E(NAME[k])}">`;
function draw(){
  css();const f=csCur.f,S=state(),L=logs();while(L.length&&!get(L[L.length-1]))L.pop();const l=L[L.length-1];
  $("cs").classList.add("one1");$("cs").classList.toggle("o1pr",!!PR);$("csH").hidden=true;
  const row=k=>`<label class="o1-m"><span>${E(NAME[k])}</span>${tin(k,"")}</label>`;
  $("csBody").innerHTML=`<div class="o1">
   <div class="o1-h"><span class="o1-t"><b dir="ltr">STA ${E(f.ia||"—")} · STD ${E(f.t)}</b></span>${PR?"":`<span class="cs-cd" id="csCd" aria-live="off"></span>`}</div>
   ${PR?`<div class="o1-p">🧪 وضع التجربة: لا شيء يُحفظ في الشيت<button type="button" data-o="pr">إنهاء</button></div>`:""}
   ${S.next?`<button type="button" class="o1-b main" data-ok="${S.next[0]}"><b>${E(S.next[1])}</b><small dir="ltr">${E(S.next[2])}</small></button>
     <button type="button" class="o1-s" data-os="${S.next[0]}">فاتني تسجيلها · انتقل للخطوة التالية</button>`
    :`<div class="o1-d">✅ ${S.fin?"اكتملت الرحلة":"انتهت الخطوات"}<small>${S.miss.length?"باقي الأوقات الناقصة بالأسفل":"كل الأوقات الأساسية مسجلة"}</small></div>`}
   ${l?`<div class="o1-l"><div><small>آخر تسجيل</small><b>${E(NAME[l])}</b></div>${tin(l,get(l))}<button type="button" data-o="undo">تراجع</button></div>`:""}
   <div class="o1-c">${csCur.f.ino?paxRow("pa","🛬 الركاب القادمون",S.shut):""}${paxRow("pd","🛫 الركاب المغادرون",S.shut)}</div>
   ${S.side.map(s=>`<div class="o1-r"><button type="button" class="o1-b ${s.end?"end":"st"}" data-ok="${s.k}"><b>${E(s.t)}</b><small dir="ltr">${E(s.en)}</small></button>${s.id?`<button type="button" class="o1-x" data-oh="${s.id}" aria-label="إخفاء ${E(s.t)}">✕</button>`:""}</div>`).join("")}
   ${S.miss.length?`<div class="o1-c"><h5>⚠️ أوقات ناقصة · اكتب وقتها</h5>${S.miss.map(row).join("")}</div>`:""}
   ${S.never.length?`<details class="o1-c"><summary>أعمال لم تُسجل (${S.never.length}) · إذا حصلت اكتب وقت بدايتها</summary>${S.never.map(s=>row("act."+s[0]+".s")).join("")}</details>`:""}
   ${S.off.length?`<div class="o1-o"><small>مخفية · اضغط للإظهار</small>${S.off.map(s=>`<button type="button" data-oh="${s[0]}">+ ${E(s[4])}</button>`).join("")}</div>`:""}
   <div class="o1-f"><button type="button" data-o="full">📋 الشيت الكامل</button>${PR?"":`<button type="button" data-o="pr">🧪 جرّب بدون حفظ</button>`}</div></div>`;
  if(!PR)csCdTick()}
function put(k,v){
  if(PR){PR.v[k]=v;return true}
  const{f,date}=csCur,err=csCheck(f,date,csData(f,date),k,v);if(err){csErr(err);return false}csSet(k,v);return true}
function click(e){
  const b=e.target.closest(".o1 button,[data-oneon]");if(!b)return;const D=b.dataset;
  if(D.oneon!=null){on=true;wr("ajf_one",1);renderCS();$("cs").scrollTop=0;return}
  /* منع الضغطة المزدوجة: الزر التالي يطلع في نفس المكان */
  if(D.ok||D.os||D.o==="undo"){if(performance.now()<lock)return}
  if(D.ok){if(get(D.ok)){draw();return}if(!put(D.ok,fmt(Math.floor(nowMin()))))return;lock=performance.now()+1200;const L=logs(),i=L.indexOf(D.ok);if(i>=0)L.splice(i,1);L.push(D.ok);try{navigator.vibrate&&navigator.vibrate(40)}catch(x){}}
  else if(D.os){skip(D.os);lock=performance.now()+1200}
  else if(D.oh){const H=hid(),i=H.indexOf(D.oh);if(i<0)H.push(D.oh);else H.splice(i,1);wr("ajf_one_hide",H)}
  else if(D.o==="undo"){const k=logs().pop();if(k){if(PR)delete PR.v[k];else csSet(k,"")}lock=performance.now()+600}
  else if(D.o==="pr")PR=PR?null:{v:{},log:[],skip:[]};
  else if(D.o==="full"){on=false;PR=null;wr("ajf_one",0);$("cs").scrollTop=0}
  renderCS()}
function css(){if($("o1css"))return;const s=document.createElement("style");s.id="o1css";s.textContent=`
.cs.one1 .cs-bar{display:none}
.o1{display:grid;gap:10px;min-width:0}
.o1 button{font-family:var(--body);border:0;touch-action:manipulation}
.o1-h{display:flex;justify-content:space-between;align-items:center;min-height:34px;color:var(--muted);font:600 14px var(--mono)}
.o1-b{width:100%;min-height:68px;border-radius:18px;padding:10px 16px;display:grid;gap:3px;align-content:center;text-align:center;color:#fff}
.o1-b b{font:700 20px/1.35 var(--body)}.o1-b small{font:500 12px var(--mono);opacity:.85}
.o1-b.main{min-height:132px;background:#1b7a3d}.o1-b.main b{font-size:28px}
.o1-b.end{background:#1f5fae}.o1-b.st{background:#7a5600}
.o1-b:active{opacity:.7}
.o1-r{display:flex;gap:8px}.o1-x{flex:0 0 48px;border-radius:18px;background:var(--panel);color:var(--muted);font-size:17px}
.o1-s{min-height:44px;background:transparent;color:var(--muted);font-size:14px}
.o1-l,.o1-c,.o1-p,.o1-d{background:var(--panel);border-radius:16px;padding:12px 14px}
.o1-l{display:flex;align-items:center;gap:10px}.o1-l div{flex:1;min-width:0;display:grid}.o1-l small,.o1-d small{color:var(--muted);font:500 12.5px var(--body)}.o1-l b{font:600 15px var(--body)}
.o1 input[type=time]{-webkit-appearance:none;appearance:none;height:44px;min-width:92px;box-sizing:border-box;border:0;border-radius:11px;background:var(--raise);color:var(--ink);font:600 17px var(--mono);text-align:center;padding:0 8px}
.o1-l button,.o1-p button{height:44px;padding:0 14px;border-radius:11px;background:var(--raise);color:var(--ink);font-weight:700;font-size:14px}
.o1-c{display:grid;gap:8px}.o1-c h5{margin:0;font:700 14px var(--body);color:var(--ink)}.o1-c summary{font:600 13.5px/1.6 var(--body);color:var(--muted);min-height:32px}
.o1-m{display:flex;justify-content:space-between;align-items:center;gap:10px;font:600 15px var(--body);margin-top:4px}
.o1-px{display:grid;grid-template-columns:minmax(0,1fr) repeat(3,58px);gap:8px;align-items:end}.o1-px>div{display:grid;align-self:center;min-width:0}.o1-px b{font:600 14.5px/1.4 var(--body)}.o1-px small{font:500 12.5px var(--body);color:var(--muted)}.o1-px small.w{color:#ffb340;font-weight:700}
.o1-px label{display:grid;gap:3px;text-align:center;font:600 12px var(--mono);color:var(--muted)}.o1-px input{width:100%;height:46px;box-sizing:border-box;border:0;border-radius:11px;background:var(--raise);color:var(--ink);font:600 18px var(--mono);text-align:center;direction:ltr;padding:0}
.o1pr .o1-b{background:#4a4a4e!important;border:2px dashed #c99a2e}
.o1-p{position:sticky;top:78px;z-index:2;display:flex;justify-content:space-between;align-items:center;gap:10px;font:600 14px var(--body);border:1.5px dashed #c99a2e}
.o1-d{text-align:center;font:700 22px var(--body);display:grid;gap:4px;padding:22px}
.o1-o{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.o1-o small{width:100%;color:var(--muted);font:500 12.5px var(--body)}
.o1-o button{height:44px;padding:0 14px;border-radius:22px;background:var(--panel);color:var(--ink);font-size:14px}
.o1-f{display:flex;gap:8px;margin-top:6px}.o1-f button,.o1-on{flex:1;min-height:50px;border-radius:14px;background:var(--panel);color:var(--ink);font:600 15px var(--body)}
.o1-on{border:0;width:100%;background:#1b7a3d;color:#fff;font-weight:700}`;document.head.appendChild(s)}
$("csBody").addEventListener("click",click);
$("csBody").addEventListener("change",e=>{const k=e.target.dataset.op;if(k&&PR)PR.v[k]=e.target.value});
/* حفظ عدد الركاب بدون إعادة رسم، عشان لوحة الأرقام ما تنقفل عند الانتقال للخانة الثانية */
$("csBody").addEventListener("change",e=>{const k=e.target.dataset.ox;if(!k)return;
  const v=e.target.value.replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/[۰-۹]/g,c=>c.charCodeAt(0)-1776).trim();
  if(v&&!/^\d{1,3}$/.test(v)){e.target.value=pax(...k.split("."));csErr("اكتب عدد الركاب بالأرقام فقط",e.target,"ما انحفظ العدد");return}
  const n=v===""?"":String(+v);e.target.value=n;if(PR)PR.v[k]=n;else if(n!==pax(...k.split(".")))csSet(k,n);
  const g=k.split(".")[0],s=$("csBody").querySelector(`[data-ot="${g}"]`),t=tot(g);if(s){s.textContent=t===""?"—":"المجموع "+t;s.className=""}});
$("csBody").addEventListener("focusout",e=>{if(e.target.dataset.op&&PR)setTimeout(renderCS,0)});
G.CS1={
  /* يرجّع true إذا رسم الوضع المختصر بدل الشيت الكامل */
  take(){if(csCur&&FK!==fk()){FK=fk();PR=null}if(on&&ok()){draw();return true}$("cs").classList.remove("one1");return false},
  /* زر الدخول أعلى الشيت الكامل */
  btn(){if(!ok()||on||document.querySelector("[data-oneon]"))return;css();$("csBody").insertAdjacentHTML("afterbegin",`<button type="button" class="o1-on" data-oneon>👆 زر واحد · الوضع المختصر</button>`)},
  get on(){return on}};
})(window);
