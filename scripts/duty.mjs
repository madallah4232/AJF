// 🔒 تنبيه إقفال الرحلة + ⚠️ تنبيه تداخل الرحلات — للمشرفين اللي على رأس العمل فقط.
// المشرف = موظف عنده صلاحية مشرف في التطبيق. على رأس العمل = موجود في جدول توزيع العمل (wd_roster)،
// مو في يوم راحة ولا إجازة/انتداب (wd_leaves)، ومو مشال من توزيع اليوم، وشفته يغطي وقت الحدث ووقت الإقلاع.
// ما يحتاج أي ملف SQL جديد: يقرأ الجداول بمفتاح الخادم مثل باقي التنبيهات.

const KSA = new Set(["RUH", "JED", "DMM", "MED", "AHB", "TIF", "TUU", "GIZ", "ELQ", "HAS", "TAB", "AJF", "RAE", "URY", "EAM", "ABT", "BHH", "DWD", "KMX", "WAE", "ULH", "AQI", "YNB", "EJH", "SHW", "HOF", "NUM", "RSI", "AKH"]);

import { trusted, groundedLate, diff, SHIFT, OWNER, always, airlineOk, stdMin } from "./gate.mjs";
const pad = (n) => String(n).padStart(2, "0");
const toMin = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
const fmt = (m) => pad(Math.floor((((m % 1440) + 1440) % 1440) / 60)) + ":" + pad(((m % 60) + 60) % 60);

const pre = (no) => String(no || "").slice(0, 2).toUpperCase();
const domestic = (f) => ["SV", "XY", "F3"].includes(pre(f.n)) && KSA.has(String(f.iata || "").toUpperCase());
const ground = (f) => (domestic(f) ? 40 : 60);                                 // 40 دقيقة محلي، 60 دولي
const closeBefore = (f) => (domestic(f) && pre(f.n) === "F3" ? 45 : 60);       // إقفال الكاونتر: أديل 45، الباقي 60

function departures(F, iso, dow) {
  return F.filter((f) => f.no && (f.days.includes(dow) || (f.extra && f.extra.includes(iso))) && !(f.cxl && f.cxl.includes(iso)) && (!f.until || iso <= f.until) && (!f.start || iso >= f.start))
    .map((f) => { const x = (f.dt && f.dt[iso]) || {};
      return { n: (f.altNo && f.altNo[dow]) || f.no, ino: (f.inAltNo && f.inAltNo[dow]) || f.inNo, ia: x.ia || (f.inAlt && f.inAlt[dow]) || f.inArr,
        t: x.t || (f.alt && f.alt[dow]) || f.time, iata: f.iata, dest: f.dest, airline: f.airline, dur: f.dur }; });
}
// ⏸️ (23 ديسمبر) رحلة تأخيرها ساعة أو أكثر لكن وقتها الجديد ما تأكد: الطائرة ما أقلعت من محطتها، أو في الجو ووصولها المتوقع متأخر.
// تنبيه الإقفال على الوقت المجدول هنا غلط — ينتظر لين يتأكد الوصول (كان يرسل إقفال F3254 الساعة 17:15 وطائرتها في الرياض)
export function holdClose(f, st, nowMin) {
  const G = groundedLate(f, st, nowMin); if (G) return G.late >= 60;
  const a = (st.fr || {})[f.ino], m = a && a.s === "departed" ? toMin(a.t) : null, sta = toMin(f.ia);
  return m != null && sta != null && sta + diff(m, sta) + ground(f) - stdMin(f) >= 60;
}
// وقت الطائرة على الأرض: المجدول، والفعلي/المتوقع لو الوصول مؤكد (هبطت أو أقلعت من مطارها). التأخير يجي من الوصول + زمن الأرض فقط
function windowOf(f, st) {
  const std = stdMin(f), sta = toMin(f.ia);
  if (std == null) return null;
  const fr = st.fr || {}, a = fr[f.ino], d = fr[f.n];
  if ((a && (a.s === "canceled" || a.s === "diverted")) || (d && d.s === "canceled")) return null;
  const s0 = sta != null ? sta : std - ground(f);
  const sched = [s0, Math.max(std, s0 + ground(f))];
  let arr = null, sure = false;
  arr = trusted(f.ino, st); sure = arr != null; // بوابة المراجعة (gate.mjs): وصول غير مؤكد ما ينبني عليه تداخل ولا إقفال
  if (arr != null && sta != null && arr < sta - 720) arr += 1440;
  if (!sure || arr == null) return { sched, act: sched, late: false, std };
  const dep = Math.max(std, arr + ground(f));
  return { sched, act: [arr, dep], late: dep > std, arr, std };
}
const wrap = (m) => ((m % 1440) + 2160) % 1440 - 720;
// 🧪 تجريبي (14 ديسمبر): تنبيه الترحيل وتذكير التقرير اليومي يروحون للمالك فقط وعليها اسم المشرف المقصود، لين يعتمدها
const TEST_NEW = false /* معمّم للمشرفين على رأس العمل (17 ديسمبر) */;
const ov = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));
// 🛬 (26 ديسمبر) تذكير «سجّل الهبوط»: الرصد يفقد الطائرة قبل الجوف بحوالي 50 كم في كل رحلة، فوقت الهبوط ما يتأكد إلا لما يسجّله موظف
// («هبطت الآن» أو ATA في الكوردنيتر شيت)، ومنه يطلع تنبيه الهبوط للموظفين. لما يعدّي الوصول المتوقع بـ3 دقائق وما أحد سجّل الهبوط:
// تذكير واحد للمشرف المناوب على الرحلة. تجريبي (LAND_TEST): يوصل للمالك فقط وعليه اسم المقصود، لين يقول «عمّمها». للتراجع: «رجّع تنبيه الهبوط»
const LAND_TEST = true;
export function landDue(f, st, nowMin, nowS = Date.now() / 1000) {
  if (!f.ino || !f.ia) return null;
  const E = (st.eta || {})[f.ino], a = String((st.ata || {})[f.ino] || ""), fr = (st.fr || {})[f.ino];
  if (!E || !E.ok || !(st.air || {})[f.ino]) return null;                           // ما أقلعت/ما انرصدت في الجو، أو الوقت غير مؤكد
  if (a && !/[~≈]/.test(a)) return null;                                             // الهبوط مسجّل فعلياً
  if (fr && (fr.s === "canceled" || fr.s === "diverted")) return null;
  const m = toMin(E.t); if (m == null || nowS - E.at < 180) return null;              // الإشارة لسا حية: الرصد يسجّل الهبوط بنفسه
  const since = wrap(nowMin - m);
  return since >= 3 && since <= 30 ? { eta: m } : null;
}

export function makeDuty({ SB_URL, KEY, rpc, wp, aud }) {
  const hdr = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}) };
  const rest = async (path) => { const r = await fetch(SB_URL + "/rest/v1/" + path, { headers: hdr, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status); return r.json(); };
  let cache = null, last = 0;
  const trhAt = new Map(); // وقت إقلاع كل رحلة أول ما يُعرف

  const covers = (sh, ...ms) => ms.every((m) => m >= SHIFT[sh][0] && m < SHIFT[sh][1]);

  async function send(N, key, stage, emps, msg, ttl) {
    if (!emps.length) { console.log(`duty: ${key} ما فيه مشرف على رأس العمل`); return; }
    if (!(await rpc("ajf_push_claim", { p_day: N.iso, p_flight: key, p_stage: stage }).catch(() => false))) return;
    const to = new Set(emps), subs = (await rpc("ajf_push_targets_emp")).filter((s) => to.has(String(s.emp)));
    let ok = 0;
    await Promise.all(subs.map(async (s) => {
      try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: ttl, urgency: "high", topic: (key + stage).replace(/[^A-Za-z0-9]/g, "").slice(0, 32) }); ok++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("duty: send", e.statusCode || e.message); }
    }));
    console.log(`duty: ${key} ${stage} → ${ok}/${subs.length} (${emps.length} مشرف على رأس العمل)`);
  }

  // نسخة تجريبية من send: للمالك فقط، والعنوان فيه اسم المشرف/المشرفين اللي كان بيوصلهم
  async function sendT(N, key, stage, emps, title, body, extra, ttl, test = TEST_NEW) {
    if (test) {
      const names = emps.map((e) => ((cache && cache.sups) || []).find((x) => String(x.emp) === e)).map((x, i) => (x && x.name) || emps[i]);
      // العنوان يبقى للمطلوب (كان الاسم يغطي العنوان)، والأسماء في سطر صغير آخر النص
      body += "\n🧪 تجربة — المقصود: " + (names.length ? names.join("، ") : "ما فيه مشرف على رأس العمل"); emps = [OWNER];
    }
    await send(N, key, stage, emps, JSON.stringify({ title, body, ...extra }), ttl);
  }
  async function trhDone(iso) {
    const r = await rest("ajf_cfg?select=v&k=eq.trh_" + iso.replace(/-/g, "_")).catch(() => null);
    const o = { ...((r && r[0] && r[0].v) || {}) };
    // «تم الترحيل» المحفوظ في شيت الرحلة (يظهر في لوحة TRC) يوقف التنبيه كذلك
    const c = await rest("ajf_cs?select=flight&k=eq.trh&day=eq." + iso).catch(() => null);
    for (const x of c || []) o[x.flight] = o[x.flight] || { cs: true };
    return o;
  }
  // وقت المغادرة المؤكد = اللي سجّله الموظف في الكوردنيتر شيت فقط (ATD، وإلا Push Back). غير كذا null = ما ينكتب وقت (23 ديسمبر)
  async function sheetAtd(iso, no) {
    const r = await rest(`ajf_cs?select=k,v&day=eq.${iso}&flight=eq.${encodeURIComponent(no)}&k=in.(%22atd%22,%22act.push.s%22)`).catch(() => null);
    const v = Object.fromEntries((r || []).map((x) => [x.k, toMin(x.v)]));
    return v.atd ?? v["act.push.s"] ?? null;
  }
  return async function dutyTick(st, N, F) {
    if (Date.now() - last < 50e3) return; last = Date.now();
    const D = cache = await aud.load(N.iso); if (!D) return;
    const duty = Object.fromEntries(D.sups.map((s) => [String(s.emp), D.duty[String(s.emp)]]).filter((x) => x[1])); // المشرفين على رأس العمل
    const sup = (nos, ...ms) => [...new Set([OWNER, ...D.sups.map((s) => String(s.emp))])].filter((e) => always(e) || (duty[e] && airlineOk(e, ...nos) && covers(duty[e], ...ms)));
    // المناوبين فعلاً على الرحلة (بدون المستثنين اللي يوصلهم كل شي للمتابعة) — هم بس يقدرون يأكدون «تم الترحيل»
    const onDuty = (nos, ...ms) => D.sups.map((s) => String(s.emp)).filter((e) => duty[e] && airlineOk(e, ...nos) && covers(duty[e], ...ms));
    const L = departures(F, N.iso, N.dow).map((f) => ({ f, w: windowOf(f, st) })).filter((x) => x.w);

    // 🔒 إقفال الكاونتر: قبل الإقلاع بـ60 دقيقة (أديل 45). لو الرحلة متأخرة بوصول مؤكد، من وقت الإقلاع الجديد
    for (const { f, w } of L) {
      // التأخير أقل من ساعة ما يغيّر وقت الإقفال — يبقى على المجدول (طلب المشرف 14 ديسمبر)
      const dep = w.act[1] - w.std >= 60 ? w.act[1] : w.std, c = dep - closeBefore(f), late = N.mins - c;
      if (late < 0 || late > 5 || (dep >= 1440 && w.std < 1440)) continue; // المجدول بعد منتصف الليل (NP120 00:25) يوصل تنبيهه 23:25
      if (dep === w.std && holdClose(f, st, N.mins)) { console.log(`duty: ${f.n} متأخرة — إقفال ${fmt(c)} موقوف لين يتأكد الوصول`); continue; }
      const msg = JSON.stringify({ title: `🔒 إقفال ${f.n} الساعة ${fmt(c)}`,
        body: `${f.airline} إلى ${f.dest} · الإقلاع ${fmt(dep)}${dep !== w.std ? ` (متأخرة، المجدول ${f.t})` : ""} — وقت إقفال الكاونتر`, tag: "ajf-cls-" + N.iso + "-" + f.n, url: "./" });
      await send(N, f.n, dep === w.std ? "CLS" : "CLS2", sup([f.n], c, Math.min(dep, 1439)), msg, 10 * 60); // بعد 10 دقائق ما له فايدة
    }
    // 📤 ترحيل رحلات ناس وأديل: بعد الإقلاع بـ5 دقائق، كل 5 دقائق، بحد أقصى 6 تنبيهات (نصف ساعة) لين يضغط المشرف «تم الترحيل» (ajf_cfg: trh_YYYY_MM_DD)
    // لو وصل وقت الإقلاع للنظام متأخر (أكثر من 30 دقيقة) يروح تنبيه واحد فقط. وقت الإقلاع يُثبَّت أول مرة عشان ما يتكرر التنبيه لو تغيّر المصدر
    const TR = departures(F, N.iso, N.dow).filter((f) => ["XY", "F3"].includes(pre(f.n)));
    if (TR.length) {
      let done = null;
      for (const f of TR) {
        const pk = N.iso + f.n;
        let m = trhAt.get(pk);
        if (m == null) {
          const d = (st.fr || {})[f.n], t = (st.atd || {})[f.n] || (d && d.s === "departed" && d.t);
          m = t ? toMin(String(t).replace(/[~@]/g, "")) : null;
          if (m == null) continue;
          trhAt.set(pk, m);
        }
        const since = wrap(N.mins - m);
        if (since < 5 || since > 180) continue;
        done = done || await trhDone(N.iso);
        if (done[f.n]) continue;
        const k = Math.min(Math.floor((since - 5) / 5), 5);              // 0..5 = ست مرات؛ المتأخر يأخذ رقم الأخير فيروح مرة وحدة
        const red = since >= 20, last = k === 5;
        const at = await sheetAtd(N.iso, f.n), gone = at == null ? "أقلعت" : `أقلعت ${fmt(at)}`; // وقت FR24 تقديري: يشغّل التنبيه بس وما ينكتب فيه
        await sendT(N, "TRH" + f.n, String(k), sup([f.n], Math.min(N.mins, 1439)),
          red ? `🔴 لم تُرحَّل! رحلة ${f.n}` : `🟡 مطلوب ترحيل رحلة ${f.n}`,
          `${f.airline} ← ${f.dest} · ${gone}${red && at != null ? ` · مضى ${wrap(N.mins - at)} دقيقة` : ""}\nاضغط وأكّد «تم الترحيل»${last ? " · آخر تنبيه" : ""}`,
          { tag: "ajf-trh-" + N.iso + "-" + f.n, url: "./?trh=" + f.n + "&d=" + N.iso + "&w=" + onDuty([f.n], Math.min(N.mins, 1439)).join(","), ri: true }, 300);
      }
    }
    // 🛬 تذكير تسجيل الهبوط (فوق عند landDue)
    for (const f of departures(F, N.iso, N.dow)) {
      const R = landDue(f, st, N.mins); if (!R) continue;
      // آخر تأكد مباشر من القاعدة (التسجيل خلال آخر دقيقة ما يكون وصل للرصد بسبب مهلة التراجع)
      const rec = await rest(`ajf_ata?select=t&day=eq.${N.iso}&flight=eq.${encodeURIComponent(f.ino)}`).catch(() => null);
      if (!rec || rec.length) continue;
      await sendT(N, "LND" + f.ino, "R", sup([f.ino, f.n], R.eta),
        `🛬 سجّل هبوط ${f.ino}`, `${f.airline} من ${f.dest} · الوصول المتوقع ≈${fmt(R.eta)}\nأول ما تهبط افتح الرحلة واضغط «هبطت الآن» عشان يوصل تنبيه الهبوط للموظفين`,
        { tag: "ajf-lnd-" + N.iso + "-" + f.ino, url: "./", ri: true }, 15 * 60, LAND_TEST);
    }
    // 📝 قبل نهاية الوردية بنصف ساعة: مراجعة التقرير اليومي (لمشرفي هالوردية اللي على رأس العمل)
    for (const [sh, [, end]] of Object.entries(SHIFT)) {
      const at = end - 30, late = N.mins - at;
      if (late < 0 || late > 5) continue;
      const emps = [...new Set([OWNER, ...Object.keys(duty)])].filter((e) => e === OWNER || (duty[e] === sh && airlineOk(e))); // مو تنبيه رحلة: ما يروح للي محدد له شركة معيّنة
      await sendT(N, "RPT", sh, emps, "📝 مراجعة التقرير اليومي", `باقي نصف ساعة على نهاية الوردية ${sh} (${fmt(end)}) — راجع التقرير اليومي قبل التسليم`, { tag: "ajf-rpt-" + N.iso + sh, url: "./" }, 1800);
    }
    // ⚠️ تداخل: رحلتين على الأرض بنفس الوقت بسبب تأخير مؤكد (مو موجود في الجدول المعتاد)، مرة وحدة لكل زوج
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const A = L[i], B = L[j];
      if (!A.w.late && !B.w.late) continue;
      const o = ov(A.w.act, B.w.act);
      if (o < 5 || o - ov(A.w.sched, B.w.sched) < 5) continue;
      const from = Math.max(A.w.act[0], B.w.act[0]), to = Math.min(A.w.act[1], B.w.act[1]);
      if (to <= N.mins || from >= 1440) continue;                               // انتهى التداخل
      const [x, y] = A.w.late ? [A, B] : [B, A];
      const msg = JSON.stringify({ title: `⚠️ تداخل ${x.f.n} مع ${y.f.n}`,
        body: `${x.f.n} المتأخرة (الإقلاع المتوقع ${fmt(x.w.act[1])}) بتكون على الأرض مع ${y.f.n} من ${fmt(from)} إلى ${fmt(to)} — ${o} دقيقة تداخل`, tag: "ajf-ovl-" + N.iso + "-" + x.f.n + y.f.n, url: "./" });
      const at = Math.max(from, N.mins);
      await send(N, "OVL", [x.f.n, y.f.n].sort().join("-"), sup([x.f.n, y.f.n], Math.min(at, 1439)), msg, 2 * 3600);
    }
  };
}

// للاختبار
export const _t = { holdClose, windowOf, departures, SHIFT, landDue };
