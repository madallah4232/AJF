/* 🍏 شكل الآيفون — سلوك بسيط فوق التطبيق (ما يغيّر أي منطق أو بيانات)
   🔋 كل الحركات هنا تشتغل لحظة الضغط فقط (ثلث ثانية) وتوقف، ما فيه أي مؤقت دائم */
(function(){
  if(!document.documentElement.classList.contains("ios"))return;
  const $=id=>document.getElementById(id);
  const EASE="cubic-bezier(.32,.72,0,1)",DUR=340;
  const FULL=".bd,.cs,.fm,.trk,.dlyc,#adm";/* الشاشات الكاملة اللي تنفتح فوق الرئيسية */

  /* ---------- الرئيسية: شبكة أيقونات + شريط سفلي، وترتيبها بالضغط المطول مثل الآيفون ---------- */
  const SHORT={flt:"الرحلات",trc:"TRC",lc:"Load Control",tim:"الاشتراطات",qz:"اختبر معلوماتك",wd:"توزيع العمل",dr:"التقرير اليومي",ci:"إنهاء الإجراءات"};
  const DEF_DOCK=["flt","trc","lc","tim"],DOCK_MAX=4,OKEY="ajf_ios_order";
  /* اللوحات المسموحة لهذا الموظف = نفس اللي ترسمها الرئيسية الأصلية (الصلاحيات ما تتغير) */
  const avail=()=>[...document.querySelectorAll("#hubG [data-b]")].map(c=>c.dataset.b);
  function order(){let o=null;try{o=JSON.parse(localStorage.getItem(OKEY)||"null")}catch(e){}
    const A=avail(),seen=new Set();let dock=[],grid=[];
    if(o&&Array.isArray(o.d)&&Array.isArray(o.g)){dock=o.d.filter(i=>A.includes(i));grid=o.g.filter(i=>A.includes(i))}
    else{dock=DEF_DOCK.filter(i=>A.includes(i))}
    dock=dock.filter(i=>!seen.has(i)&&seen.add(i)).slice(0,DOCK_MAX);grid=grid.filter(i=>!seen.has(i)&&seen.add(i));
    A.forEach(i=>{if(!seen.has(i))grid.push(i)});/* لوحة جديدة انضافت: آخر الشبكة */
    return{d:dock,g:grid}}
  function save(){const ids=el=>[...el.querySelectorAll("[data-i]")].map(x=>x.dataset.i);
    try{localStorage.setItem(OKEY,JSON.stringify({d:ids($("iosDock")),g:ids($("iosGrid"))}))}catch(e){}}
  function icon(id){const B=BOARDS.find(x=>x.id===id);if(!B)return"";
    return`<button class="ios-i" data-i="${id}" style="--c:${B.c}" aria-label="${B.t}"><span class="ic">${svgI(B.ic,29)}</span><b>${SHORT[id]||B.t}</b><small></small><em></em></button>`}
  function homeBuild(){
    const hub=$("hub"),g=$("hubG");if(!hub||!g||typeof BOARDS==="undefined")return;
    let G=$("iosGrid"),D=$("iosDock");
    if(!G){G=document.createElement("div");G.className="ios-grid";G.id="iosGrid";g.after(G);
      D=document.createElement("nav");D.className="ios-dock";D.id="iosDock";D.setAttribute("aria-label","اللوحات الرئيسية");hub.appendChild(D);
      const T=document.createElement("div");T.className="ios-edbar";T.id="iosEd";T.innerHTML=`<button id="iosReset">الترتيب الافتراضي</button><button id="iosDone">تم</button>`;hub.appendChild(T);
      $("iosDone").onclick=editOff;$("iosReset").onclick=()=>{try{localStorage.removeItem(OKEY)}catch(e){}homeBuild()};
      document.documentElement.classList.add("ios-docked");bindHome(hub)}
    const o=order(),key=o.d.join()+"|"+o.g.join()+"|"+avail().join();
    if(G.dataset.k!==key){G.dataset.k=key;D.innerHTML=o.d.map(icon).join("");G.innerHTML=o.g.map(icon).join("")}
    homeSync()}
  /* ينسخ الأرقام والشارات من بطاقات الرئيسية الأصلية */
  function homeSync(){const g=$("hubG");if(!g)return;
    document.querySelectorAll("#hub .ios-i").forEach(b=>{const c=g.querySelector(`[data-b="${b.dataset.i}"]`);
      b.querySelector("small").textContent=c?(c.querySelector(".nf")||{}).textContent||"":"";
      b.querySelector("em").textContent=c?(c.querySelector("em")||{}).textContent||"":""})}
  if(typeof hubPaint==="function"){const o=hubPaint;window.hubPaint=function(){const r=o.apply(this,arguments);try{homeBuild()}catch(e){}return r}}

  /* وضع الترتيب: الاهتزاز يشتغل بس هنا، ويوقف مع «تم» */
  const H=document.documentElement;let editing=false,lp=null,drag=null;
  function editOn(){if(editing)return;editing=true;H.classList.add("ios-edit");try{navigator.vibrate&&navigator.vibrate(15)}catch(e){}}
  function editOff(){if(!editing)return;editing=false;H.classList.remove("ios-edit");save()}
  function bindHome(hub){
    hub.addEventListener("click",e=>{const b=e.target.closest(".ios-i");
      if(editing){e.preventDefault();if(b)b.__lp=0;else if(!e.target.closest(".ios-edbar"))editOff();return}
      if(b&&!b.__lp)openBoard(b.dataset.i,b);if(b)b.__lp=0});
    hub.addEventListener("contextmenu",e=>{if(e.target.closest(".ios-i"))e.preventDefault()});
    /* مستمعي السحب ينضافون وقت اللمس على أيقونة فقط وينشالون بعده — ما يأثرون على تمرير باقي التطبيق */
    const mv=e=>{const t=e.touches[0];
      if(lp&&(Math.abs(t.clientX-lp.x)>10||Math.abs(t.clientY-lp.y)>10)){clearTimeout(lp.tm);lp=null}
      if(drag){e.preventDefault();dragMove(t)}else if(!lp)off()};
    const end=()=>{if(lp){clearTimeout(lp.tm);lp=null}if(drag)dragEnd();off()};
    const on=()=>{document.addEventListener("touchmove",mv,{passive:false});document.addEventListener("touchend",end);document.addEventListener("touchcancel",end)};
    const off=()=>{document.removeEventListener("touchmove",mv,{passive:false});document.removeEventListener("touchend",end);document.removeEventListener("touchcancel",end)};
    hub.addEventListener("touchstart",e=>{const b=e.target.closest(".ios-i");if(!b||e.touches.length!==1||drag)return;const t=e.touches[0];on();
      if(editing){dragStart(b,t);return}
      lp={b,x:t.clientX,y:t.clientY,tm:setTimeout(()=>{b.__lp=1;lp=null;editOn();dragStart(b,t)},480)}},{passive:true})}
  function dragStart(b,t){const r=b.getBoundingClientRect();
    drag={b,dx:t.clientX-r.left,dy:t.clientY-r.top,moved:false,x0:t.clientX,y0:t.clientY};
    b.classList.add("ios-drag");b.style.position="fixed";b.style.left=r.left+"px";b.style.top=r.top+"px";b.style.width=r.width+"px";
    /* مكان فاضي محل الأيقونة */
    const ph=document.createElement("button");ph.className="ios-i ios-ph";ph.dataset.i=b.dataset.i;ph.innerHTML='<span class="ic"></span>';b.before(ph);drag.ph=ph;document.body.appendChild(b)}
  function dragMove(t){const d=drag;if(Math.abs(t.clientX-d.x0)+Math.abs(t.clientY-d.y0)>6)d.moved=true;
    d.b.style.left=(t.clientX-d.dx)+"px";d.b.style.top=(t.clientY-d.dy)+"px";
    const el=document.elementFromPoint(t.clientX,t.clientY);if(!el)return;
    const D=$("iosDock"),tgt=el.closest("#hub .ios-i:not(.ios-ph)"),box=el.closest("#iosDock,#iosGrid");
    if(tgt){const from=d.ph.parentNode,to=tgt.parentNode;
      if(to===D&&from!==D&&D.querySelectorAll(".ios-i").length>=DOCK_MAX){/* الشريط ممتلئ: تبديل */
        const m=document.createElement("i");tgt.before(m);d.ph.before(tgt);m.replaceWith(d.ph);return}
      const sib=[...to.children],a=sib.indexOf(d.ph),c=sib.indexOf(tgt);
      if(from===to&&a>-1&&a<c)tgt.after(d.ph);else tgt.before(d.ph)}
    else if(box&&box!==d.ph.parentNode&&!(box===D&&D.querySelectorAll(".ios-i").length>=DOCK_MAX))box.appendChild(d.ph)}
  function dragEnd(){const d=drag;drag=null;const b=d.b;
    const r=d.ph.getBoundingClientRect();
    const fin=()=>{b.classList.remove("ios-drag");b.style.cssText=`--c:${b.style.getPropertyValue("--c")}`;d.ph.replaceWith(b);save()};
    try{b.animate([{left:b.style.left,top:b.style.top},{left:r.left+"px",top:r.top+"px"}],{duration:180,easing:"ease-out"}).onfinish=fin}catch(e){fin()}}

  /* ---------- حركة فتح ورجوع مثل الآيفون (من اليسار في العربي) ---------- */
  const shown=new WeakSet();let wxPlace=()=>{};
  function push(el){try{el.animate([{transform:"translateX(-100%)"},{transform:"none"}],{duration:DUR,easing:EASE})}catch(e){}}
  function reset(el){try{el.getAnimations().forEach(a=>a.cancel())}catch(e){}el.style.transform="";el.__iosSw=0}
  function watch(el){if(el.__iosW)return;el.__iosW=1;
    if(!el.hidden)shown.add(el);
    new MutationObserver(()=>{wxPlace();
      if(el.hidden){shown.delete(el);reset(el);return}
      if(el.classList.contains("out")){if(el.__iosSw)return;try{el.animate([{transform:"none"},{transform:"translateX(-100%)"}],{duration:250,easing:"ease-in",fill:"forwards"})}catch(e){}return}
      if(!shown.has(el)){shown.add(el);push(el)}
    }).observe(el,{attributes:true,attributeFilter:["hidden","class"]})}/* بدون subtree: ما يراقب محتوى الكوردنيتر شيت */
  function scan(){document.querySelectorAll(FULL).forEach(watch)}
  /* الشاشات اللي تنضاف لاحقاً للصفحة: نراقب أبناء body المباشرين فقط */
  new MutationObserver(ms=>{for(const m of ms)for(const n of m.addedNodes)if(n.nodeType===1&&n.matches&&n.matches(FULL)){watch(n);wxPlace();if(!n.hidden){shown.add(n);push(n)}}})
    .observe(document.body,{childList:true});

  /* ---------- السحب من طرف الشاشة للرجوع ---------- */
  function top(){let best=null,z=-1;document.querySelectorAll(FULL).forEach(el=>{if(el.hidden||!el.isConnected||getComputedStyle(el).display==="none")return;
      const zi=+getComputedStyle(el).zIndex||0;if(zi>=z){z=zi;best=el}});return best}
  let sw=null;
  addEventListener("touchstart",e=>{if(e.touches.length!==1)return;const t=e.touches[0];
    if(t.clientX<innerWidth-22)return;const el=top();if(!el)return;
    const back=el.querySelector(".trk-back");if(!back)return;sw={el,back,x:t.clientX,y:t.clientY,dx:0,on:false}},{passive:true});
  addEventListener("touchmove",e=>{if(!sw)return;const t=e.touches[0],dx=sw.x-t.clientX,dy=Math.abs(t.clientY-sw.y);
    if(!sw.on){if(dy>dx){sw=null;return}if(dx>8)sw.on=true}
    if(sw.on){sw.dx=Math.max(0,dx);sw.el.style.transform=`translateX(-${sw.dx}px)`}},{passive:true});
  addEventListener("touchend",()=>{if(!sw)return;const s=sw;sw=null;if(!s.on)return;
    const el=s.el,done=s.dx>innerWidth*.33;
    const a=el.animate([{transform:`translateX(-${s.dx}px)`},{transform:done?"translateX(-100%)":"none"}],{duration:220,easing:"ease-out"});
    a.onfinish=()=>{if(!done){el.style.transform="";return}
      el.style.transform="translateX(-100%)";el.__iosSw=1;s.back.click();
      /* أمان: إذا الشاشة ما تسكرت (مثلاً تأكيد)، ترجع مكانها */
      setTimeout(()=>{if(el.isConnected&&!el.hidden&&el.__iosSw&&getComputedStyle(el).display!=="none"){el.__iosSw=0;el.animate([{transform:"translateX(-100%)"},{transform:"none"}],{duration:DUR,easing:EASE});el.style.transform=""}},700)}},{passive:true});
  addEventListener("touchcancel",()=>{if(sw){sw.el.style.transform="";sw=null}},{passive:true});

  /* ---------- شاشة القفل: الوقت والتاريخ فوق خانة الدخول (تتحدث فقط وهي ظاهرة) ---------- */
  function lockPaint(){const g=$("gate");if(!g||g.hidden)return;let l=$("iosLk");
    if(!l){l=document.createElement("div");l.className="ios-lk";l.id="iosLk";g.insertBefore(l,g.firstChild)}
    const n=new Date(Date.now()+3*36e5),D=["الأحد","الاثنين","الثلاثاء","الأربعاء","الخميس","الجمعة","السبت"],M=["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    let h=n.getUTCHours()%12||12;
    l.innerHTML=`<small>${D[n.getUTCDay()]}، ${n.getUTCDate()} ${M[n.getUTCMonth()]}</small><b dir="ltr">${h}:${String(n.getUTCMinutes()).padStart(2,"0")}</b>`;
    setTimeout(lockPaint,(60-n.getUTCSeconds())*1000)}
  function gateWatch(){const g=$("gate");if(!g)return;lockPaint();new MutationObserver(lockPaint).observe(g,{attributes:true,attributeFilter:["hidden"]})}
  /* شبكة الرئيسية بخانات ثابتة */
  if(typeof svgI==="undefined")window.svgI=(p,s)=>`<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;


  /* ---------- الطقس: أيقونة صغيرة فيها الدرجة تظهر في الرئيسية وفي كل اللوحات، وبالضغط تنفتح بطاقة الطقس كاملة ----------
     إذا فيه حالة مؤثرة (مطر، رعد، ضباب، غبار، رياح قوية، حر شديد) تكبر الأيقونة شوي ويطلع تحتها اسم الحالة
     🔋 ما فيه أي مؤقت: تتحدث فقط لما الطقس ينرسم من جديد (كل 10 دقائق) أو لما تتنقل بين اللوحات */
  const LVC=["#30d158","#e8c547","#ff9f0a","#ff453a"];
  const WXS={ts:"رعد وبرق",fog:"ضباب",dust:"غبار",heat:"حر شديد"};
  function wxNote(){try{if(typeof WX==="undefined"||!WX.ok||!WX.cur||!WX.cur.obs)return null;/* لا تنبيه بدون رصد رسمي */
      return wxHaz(WX.cur).find(x=>x.k==="ts"||x.k==="rain"||x.k==="fog"||x.k==="dust"||(x.k==="wind"&&x.lv>=2)||(x.k==="heat"&&x.lv>=2))||null}catch(e){return null}}
  function wxBuild(){const wx=$("wx"),sr=document.querySelector(".top .search");if(!wx||!sr||$("iosWx"))return;
    const c=document.createElement("button");c.className="ios-wxc";c.id="iosWx";c.setAttribute("aria-label","طقس الساحة");
    c.innerHTML=`<i></i><span class="r1"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4"/><circle cx="12" cy="12" r="4"/></svg><em></em><b>--°</b></span><small></small>`;
    const row=document.createElement("div");row.className="ios-srow";sr.before(row);row.appendChild(sr);
    const bg=document.createElement("div");bg.className="ios-wxbg";bg.id="iosWxBg";document.body.appendChild(bg);
    const x=document.createElement("button");x.className="ios-wxx";x.textContent="تم";wx.appendChild(x);document.body.appendChild(wx);/* البطاقة نفسها تنتقل لتكون نافذة من تحت */
    const open=()=>{H.classList.add("ios-wx");wx.scrollTop=0;try{wx.animate([{transform:"translateY(100%)"},{transform:"none"}],{duration:DUR,easing:EASE})}catch(e){}};
    const close=()=>H.classList.remove("ios-wx");
    c.onclick=open;bg.onclick=close;x.onclick=close;
    let lastK="";
    const sync=()=>{const t=wx.querySelector(".tmp"),l=wx.querySelector(".wx-lv"),lv=l?+l.dataset.lv||0:0,n=wxNote();
      c.querySelector("b").textContent=t?(t.firstChild&&t.firstChild.textContent||t.textContent).replace(/[^\d\-]/g,"")+"°":"--°";
      const nl=n?Math.max(n.lv,1):lv;
      c.style.setProperty("--lv",LVC[nl]||LVC[0]);c.classList.toggle("alert",lv>0||!!n);c.classList.toggle("big",!!n);
      c.querySelector("em").textContent=n?n.ic:"";c.querySelector("small").textContent=n?(WXS[n.k]||n.t.split(" · ")[0]):"";
      c.setAttribute("aria-label",n?"تنبيه طقس: "+n.t+" — اضغط للتفاصيل":"طقس الساحة");
      /* لفت انتباه: نبضة قصيرة 3 مرات فقط لما تظهر حالة جديدة */
      const k=n?n.k+n.lv:"";if(k&&k!==lastK){try{c.animate([{transform:"scale(1)"},{transform:"scale(1.12)"},{transform:"scale(1)"}],{duration:700,iterations:3,easing:"ease-in-out"})}catch(e){}}lastK=k};
    new MutationObserver(sync).observe(wx.querySelector(".wx-in"),{childList:true});sync();
    /* مكان الأيقونة: فوق الشاشة الظاهرة حالياً (الرئيسية، لوحة الرحلات، أو أي لوحة مفتوحة) */
    let pend=0;
    const place=()=>{pend=0;const el=top(),hub=$("hub");let host=null,first=false;
      if(el){host=el.querySelector(".trk-top")}
      else if(hub&&!hub.hidden){host=hub.querySelector(".hub-top .r");first=true}
      if(!host)host=row;
      if(c.parentNode!==host){if(first)host.prepend(c);else host.appendChild(c)}};
    wxPlace=()=>{if(!pend){pend=1;requestAnimationFrame(place)}};
    const hub=$("hub");if(hub)new MutationObserver(wxPlace).observe(hub,{attributes:true,attributeFilter:["hidden"]});
    place()}
  function init(){homeBuild();scan();gateWatch();wxBuild()}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
})();
