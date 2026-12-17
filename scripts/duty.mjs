// 🔒 تنبيه إقفال الرحلة + ⚠️ تنبيه تداخل الرحلات — للمشرفين اللي على رأس العمل فقط.
// المشرف = موظف عنده صلاحية مشرف في التطبيق. على رأس العمل = موجود في جدول توزيع العمل (wd_roster)،
// مو في يوم راحة ولا إجازة/انتداب (wd_leaves)، ومو مشال من توزيع اليوم، وشفته يغطي وقت الحدث ووقت الإقلاع.
// ما يحتاج أي ملف SQL جديد: يقرأ الجداول بمفتاح الخادم مثل باقي التنبيهات.

// ساعات الشفتات (جدول عمل ديسمبر 2026): A 06:00–14:00، B 13:00–21:00، C 16:00–00:00
const SHIFT = { A: [360, 840], B: [780, 1260], C: [960, 1440] };
const KSA = new Set(["RUH", "JED", "DMM", "MED", "AHB", "TIF", "TUU", "GIZ", "ELQ", "HAS", "TAB", "AJF", "RAE", "URY", "EAM", "ABT", "BHH", "DWD", "KMX", "WAE", "ULH", "AQI", "YNB", "EJH", "SHW", "HOF", "NUM", "RSI", "AKH"]);

const pad = (n) => String(n).padStart(2, "0");
const toMin = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
const fmt = (m) => pad(Math.floor((((m % 1440) + 1440) % 1440) / 60)) + ":" + pad(((m % 60) + 60) % 60);
const nm = (s) => String(s || "").replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

const pre = (no) => String(no || "").slice(0, 2).toUpperCase();
const domestic = (f) => ["SV", "XY", "F3"].includes(pre(f.n)) && KSA.has(String(f.iata || "").toUpperCase());
const ground = (f) => (domestic(f) ? 40 : 60);                                 // 40 دقيقة محلي، 60 دولي
const closeBefore = (f) => (domestic(f) && pre(f.n) === "F3" ? 45 : 60);       // إقفال الكاونتر: أديل 45، الباقي 60

function departures(F, iso, dow) {
  return F.filter((f) => f.no && (f.days.includes(dow) || (f.extra && f.extra.includes(iso))) && !(f.cxl && f.cxl.includes(iso)) && (!f.until || iso <= f.until) && (!f.start || iso >= f.start))
    .map((f) => { const x = (f.dt && f.dt[iso]) || {};
      return { n: (f.altNo && f.altNo[dow]) || f.no, ino: (f.inAltNo && f.inAltNo[dow]) || f.inNo, ia: x.ia || (f.inAlt && f.inAlt[dow]) || f.inArr,
        t: x.t || (f.alt && f.alt[dow]) || f.time, iata: f.iata, dest: f.dest, airline: f.airline }; });
}
// وقت الطائرة على الأرض: المجدول، والفعلي/المتوقع لو الوصول مؤكد (هبطت أو أقلعت من مطارها). التأخير يجي من الوصول + زمن الأرض فقط
function windowOf(f, st) {
  const std = toMin(f.t), sta = toMin(f.ia);
  if (std == null) return null;
  const fr = st.fr || {}, a = fr[f.ino], d = fr[f.n];
  if ((a && (a.s === "canceled" || a.s === "diverted")) || (d && d.s === "canceled")) return null;
  const s0 = sta != null ? sta : std - ground(f);
  const sched = [s0, Math.max(std, s0 + ground(f))];
  let arr = null, sure = false;
  const ata = (st.ata || {})[f.ino];
  if (ata) { arr = toMin(String(ata).replace(/[~@]/g, "")); sure = true; }
  else if (a && a.s === "landed" && a.t) { arr = toMin(a.t); sure = true; }
  else if (a && a.s === "departed" && a.t) { arr = toMin(a.t); sure = true; }
  if (arr != null && sta != null && arr < sta - 720) arr += 1440;
  if (!sure || arr == null) return { sched, act: sched, late: false, std };
  const dep = Math.max(std, arr + ground(f));
  return { sched, act: [arr, dep], late: dep > std, arr, std };
}
const wrap = (m) => ((m % 1440) + 2160) % 1440 - 720;
// 🧪 تجريبي (14 ديسمبر): تنبيه الترحيل وتذكير التقرير اليومي يروحون للمالك فقط وعليها اسم المشرف المقصود، لين يعتمدها
const TEST_NEW = false /* معمّم للمشرفين على رأس العمل (17 ديسمبر) */, OWNER = "15024232";
const ov = (a, b) => Math.max(0, Math.min(a[1], b[1]) - Math.max(a[0], b[0]));

export function makeDuty({ SB_URL, KEY, rpc, wp }) {
  const hdr = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}) };
  const rest = async (path) => { const r = await fetch(SB_URL + "/rest/v1/" + path, { headers: hdr, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status); return r.json(); };
  let cache = null, cacheAt = 0, last = 0;
  const trhAt = new Map(); // وقت إقلاع كل رحلة أول ما يُعرف

  async function load(iso) {
    if (cache && cache.iso === iso && Date.now() - cacheAt < 5 * 60e3) return cache;
    const day = "wd_" + iso.replace(/-/g, "_");
    const cfg = await rest("ajf_cfg?select=k,v&k=in.(wd_roster,wd_leaves," + day + ")");
    const C = Object.fromEntries(cfg.map((x) => [x.k, x.v]));
    const sups = await rest("employees?select=emp,name&is_admin=eq.true&active=eq.true");
    cache = { iso, roster: C.wd_roster || null, leaves: C.wd_leaves || null, plan: C[day] || null, sups }; cacheAt = Date.now();
    return cache;
  }
  // نفس منطق لوحة توزيع العمل (wd.js): جدول الشهر يغلب القائمة الأساسية
  function people(V, iso) {
    const base = (V.p || []).map((a) => ({ id: String(a[0]), n: a[1], s: a[2], o: [a[3], a[4]] }));
    const L = V.mo && V.mo[iso.slice(0, 7)];
    if (!Array.isArray(L) || !L.length) return base;
    const B = Object.fromEntries(base.map((p) => [p.id, p]));
    return L.map((a) => ({ id: String(a[0]), n: (B[String(a[0])] && B[String(a[0])].n) || a[1], s: a[2], o: [a[3], a[4]] }));
  }
  // المشرفين على رأس العمل اليوم مع شفت كل واحد: {emp: "A"|"B"|"C"}
  function onDuty(D, iso, dow) {
    const out = {};
    if (!D.roster) return out;
    const P = people(D.roster, iso);
    const byId = Object.fromEntries(P.map((p) => [p.id, p])), byName = Object.fromEntries(P.map((p) => [nm(p.n), p]));
    const leaves = Array.isArray(D.leaves) ? D.leaves : (D.roster.lv || []);
    const plan = D.plan && D.plan.g && (D.plan.t || D.plan.ok) ? D.plan : null;
    const inPlan = (id) => !plan || Object.values(plan.g).some((g) => Array.isArray(g) && g.map(String).includes(id));
    for (const s of D.sups) {
      const p = byId[String(s.emp)] || byName[nm(s.name)];
      if (!p || !SHIFT[p.s]) continue;                                            // مو في الجدول أو شفت غير معروف ← ما يوصله شي
      if (dow === p.o[0] || dow === p.o[1]) continue;                             // يوم راحة (أوف)
      if (leaves.some((l) => String(l.id) === p.id && l.from <= iso && (!l.to || iso <= l.to))) continue; // إجازة/انتداب
      if (!inPlan(p.id)) continue;                                                // مشال من توزيع اليوم
      out[String(s.emp)] = p.s;
    }
    return out;
  }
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
  async function sendT(N, key, stage, emps, title, body, extra, ttl) {
    if (TEST_NEW) {
      const names = emps.map((e) => ((cache && cache.sups) || []).find((x) => String(x.emp) === e)).map((x, i) => (x && x.name) || emps[i]);
      // العنوان يبقى للمطلوب (كان الاسم يغطي العنوان)، والأسماء في سطر صغير آخر النص
      body += "\n🧪 تجربة — المقصود: " + (names.length ? names.join("، ") : "ما فيه مشرف على رأس العمل"); emps = [OWNER];
    }
    await send(N, key, stage, emps, JSON.stringify({ title, body, ...extra }), ttl);
  }
  async function trhDone(iso) {
    const r = await rest("ajf_cfg?select=v&k=eq.trh_" + iso.replace(/-/g, "_")).catch(() => null);
    return (r && r[0] && r[0].v) || {};
  }
  return async function dutyTick(st, N, F) {
    if (Date.now() - last < 50e3) return; last = Date.now();
    let D; try { D = await load(N.iso); } catch (e) { console.log("duty: load", e.message); return; }
    const duty = onDuty(D, N.iso, N.dow);
    const sup = (...ms) => Object.keys(duty).filter((e) => covers(duty[e], ...ms));
    const L = departures(F, N.iso, N.dow).map((f) => ({ f, w: windowOf(f, st) })).filter((x) => x.w);

    // 🔒 إقفال الكاونتر: قبل الإقلاع بـ60 دقيقة (أديل 45). لو الرحلة متأخرة بوصول مؤكد، من وقت الإقلاع الجديد
    for (const { f, w } of L) {
      // التأخير أقل من ساعة ما يغيّر وقت الإقفال — يبقى على المجدول (طلب المشرف 14 ديسمبر)
      const dep = w.act[1] - w.std >= 60 ? w.act[1] : w.std, c = dep - closeBefore(f), late = N.mins - c;
      if (late < 0 || late > 5 || dep >= 1440) continue;
      const msg = JSON.stringify({ title: `🔒 إقفال ${f.n} الساعة ${fmt(c)}`,
        body: `${f.airline} إلى ${f.dest} · الإقلاع ${fmt(dep)}${dep !== w.std ? ` (متأخرة، المجدول ${f.t})` : ""} — وقت إقفال الكاونتر`, tag: "ajf-cls-" + N.iso + "-" + f.n, url: "./" });
      await send(N, f.n, "CLS", sup(c, Math.min(dep, 1439)), msg, 30 * 60);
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
        await sendT(N, "TRH" + f.n, String(k), sup(Math.min(N.mins, 1439)),
          red ? `🔴 لم تُرحَّل! رحلة ${f.n}` : `🟡 مطلوب ترحيل رحلة ${f.n}`,
          `${f.airline} ← ${f.dest} · ${red ? `مضى ${since} دقيقة على الإقلاع (${fmt(m)})` : `أقلعت ${fmt(m)}`}\nاضغط وأكّد «تم الترحيل»${last ? " · آخر تنبيه" : ""}`,
          { tag: "ajf-trh-" + N.iso + "-" + f.n, url: "./?trh=" + f.n + "&d=" + N.iso, ri: true }, 300);
      }
    }
    // 📝 قبل نهاية الوردية بنصف ساعة: مراجعة التقرير اليومي (لمشرفي هالوردية اللي على رأس العمل)
    for (const [sh, [, end]] of Object.entries(SHIFT)) {
      const at = end - 30, late = N.mins - at;
      if (late < 0 || late > 5) continue;
      const emps = Object.keys(duty).filter((e) => duty[e] === sh);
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
      await send(N, "OVL", [x.f.n, y.f.n].sort().join("-"), sup(Math.min(at, 1439)), msg, 2 * 3600);
    }
  };
}

// للاختبار
export const _t = { windowOf, departures, SHIFT };
