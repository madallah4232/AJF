// 🔮 توقع تأخير مبكر من دوران الطائرة — معمّم لجميع الموظفين (17 ديسمبر)
// 14 ديسمبر (تحديث): ربط تتبع الطائرة بسلسلة رحلاتها في تاريخ اليوم فقط، من أول رحلة لها اليوم
// ← حتى توصل الجوف ← وتقلع منها للوجهة التالية. بعد إقلاعها من الجوف يتوقف تتبعها نهائياً.
// - رحلات أمس أو بكرة ما تدخل الحساب أبداً (تاريخ اليوم بتوقيت السعودية).
// - التأخير ينتقل رحلة برحلة: إقلاع كل رحلة = أكبر من (المجدول، وصول اللي قبلها + أقل وقت أرضي).
// - الفعلي يتقدّم دائماً: إقلاع/وصول فعلي ← متوقع وهي في الجو ← حساب من المجدول.
// - بعد ما تقلع للجوف: الوصول من الرصد الحي (نفس تنبيهات الوصول)، ونكمل نحسب إقلاعها من الجوف = أكبر من (STD، الوصول + 40/60).
import { execFileSync } from "node:child_process";
import { trusted, OWNER } from "./gate.mjs";

const PRE_TAKEOFF = false; // OWNER من gate.mjs (ينقرأ من Supabase)
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const pad = (n) => String(n).padStart(2, "0");
const hm = (u) => { const d = new Date(u * 1000 + 3 * 3600e3); return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()); };
const unixOf = (iso, t) => Date.parse(`${iso}T${t}:00+03:00`) / 1000;
const toMin = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
// وقت HH:MM → أقرب لحظة له حول مرجع (يعالج عبور منتصف الليل)
const near = (t, ref) => { const m = toMin(t); if (m == null) return null; const d = new Date(ref * 1000 + 3 * 3600e3); const base = ref - (d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds()); let u = base + m * 60; if (u - ref > 43200) u -= 86400; if (ref - u > 43200) u += 86400; return u; };
// أقل وقت أرضي: السعودية وناس وأديل 40 دقيقة، الدولي 60 (قاعدة الجوف)
const minTurn = (no) => (/^(SV|XY|F3)/.test(no || "") ? 40 : 60) * 60;
const sgn = (m) => (m > 0 ? "+" : "") + m;

// قراءة رحلات FR24 (بالتسجيل أو برقم الرحلة) — نفس شكل البيانات
const pos = (a) => a && a.position && a.position.latitude != null ? [+(+a.position.latitude).toFixed(3), +(+a.position.longitude).toFixed(3)] : null;
const city = (a) => (a && a.position && a.position.region && a.position.region.city) || "";
function fr24List(q, by) {
  const txt = execFileSync("curl", ["-gsf", "-m", "15", "-A", UA, `https://api.flightradar24.com/common/v1/flight/list.json?query=${encodeURIComponent(q)}&fetchBy=${by}&page=1&limit=25`], { stdio: ["ignore", "pipe", "ignore"] }).toString();
  return (JSON.parse(txt).result.response.data || []).map((x) => {
    const o = (x.airport && x.airport.origin) || {}, d = (x.airport && x.airport.destination) || {};
    return {
      no: (x.identification && x.identification.number && x.identification.number.default) || "",
      reg: (x.aircraft && x.aircraft.registration) || "",
      from: o.code && o.code.iata, to: d.code && d.code.iata, fp: pos(o), tp: pos(d), fc: city(o), tc: city(d),
      sd: x.time.scheduled.departure, sa: x.time.scheduled.arrival,
      rd: x.time.real.departure, ra: x.time.real.arrival,
      ed: x.time.estimated && x.time.estimated.departure, ea: x.time.estimated && x.time.estimated.arrival,
      st: ((x.status && x.status.generic && x.status.generic.status && x.status.generic.status.text) || "").toLowerCase(),
    };
  }).filter((l) => l.sd && l.sa && l.from && l.to);
}
const cache = {}; // reg → { at, legs }
function legsOf(reg, ttl = 4 * 60e3) {
  const c = cache[reg];
  if (c && Date.now() - c.at < ttl) return c.legs;
  try { const legs = fr24List(reg, "reg"); cache[reg] = { at: Date.now(), legs }; return legs; }
  catch (e) { console.log("rot: fr24", reg, e.status || e.message); cache[reg] = { at: Date.now(), legs: null }; return null; }
}
// 🔄 التسجيل الحقيقي لرحلة القدوم اليوم من FR24 برقم الرحلة نفسها — يكشف تبديل الطائرة (صيانة/تأخير طويل) بسرعة
const fcache = {};
function regOfFlight(no, sta, ttl) {
  const c = fcache[no];
  let legs = c && Date.now() - c.at < ttl ? c.legs : null;
  if (!legs) { try { legs = fr24List(no, "flight"); fcache[no] = { at: Date.now(), legs }; } catch (e) { console.log("rot: fr24 flight", no, e.status || e.message); fcache[no] = { at: Date.now(), legs: [] }; return ""; } }
  const L = legs.filter((l) => l.to === "AJF" && Math.abs(l.sa - sta) < 3 * 3600).sort((a, b) => Math.abs(a.sa - sta) - Math.abs(b.sa - sta))[0];
  return (L && L.reg && /^[A-Z0-9-]{4,10}$/.test(L.reg) && L.reg) || "";
}

// سلسلة اليوم: [رحلات اليوم قبلها..., رحلة القدوم للجوف L] + رحلة المغادرة من الجوف O (لو موجودة)
export function chainOf(f, iso, legs) {
  const day0 = unixOf(iso, "00:00"), day1 = day0 + 86400;
  const sta = unixOf(iso, f.ia);
  const L = legs.filter((l) => l.to === "AJF" && l.no === f.ino && Math.abs(l.sa - sta) < 3 * 3600)
    .sort((a, b) => Math.abs(a.sa - sta) - Math.abs(b.sa - sta))[0];
  if (!L || L.st === "canceled" || L.st === "diverted") return null;
  // نرجع للخلف رحلة رحلة: لازم تكون متصلة (وصول السابقة = محطة إقلاع اللي بعدها) وفي تاريخ اليوم فقط
  const chain = [L];
  for (let cur = L; chain.length < 8; ) {
    const P = legs.filter((l) => l !== cur && l.to === cur.from && l.sd < cur.sd && l.sa <= cur.sd + 1800 && l.sd >= day0 && l.st !== "canceled")
      .sort((a, b) => b.sd - a.sd)[0];
    if (!P || cur.sd - P.sa > 10 * 3600) break; // فجوة طويلة = الطائرة باتت/توقفت، السلسلة تبدأ بعدها
    chain.unshift(P); cur = P;
  }
  // المغادرة من الجوف: نفس الطائرة بعد L، الأفضل نفس رقم رحلة المغادرة في جدولنا
  const outs = legs.filter((l) => l.from === "AJF" && l.sd > L.sd && l.sd - L.sa < 8 * 3600 && l.sd < day1 + 6 * 3600);
  const O = outs.find((l) => l.no === f.n) || outs.sort((a, b) => a.sd - b.sd)[0] || null;
  return { chain, L, O };
}

// يمرّر التأخير على السلسلة كاملة ويرجع تفاصيل كل رحلة
export function propagate(chain) {
  let arr = null;
  return chain.map((l) => {
    let dep, depKind;
    if (l.rd) { dep = l.rd; depKind = "real"; }
    else {
      dep = l.sd; depKind = "sched";
      if (arr != null && arr + minTurn(l.no) > dep) { dep = arr + minTurn(l.no); depKind = "calc"; }
      if (l.ed && l.ed - l.sd > 0 && l.ed > dep) { dep = l.ed; depKind = "est"; } // تأخير معلن من الشركة
    }
    let a, arrKind;
    if (l.ra) { a = l.ra; arrKind = "real"; }
    else if (l.rd && l.ea) { a = l.ea; arrKind = "live"; }
    else { a = dep + (l.sa - l.sd); arrKind = depKind === "real" ? "live" : "calc"; }
    arr = a;
    return { ...l, pdep: dep, parr: a, depKind, arrKind, dd: Math.round((dep - l.sd) / 60), da: Math.round((a - l.sa) / 60) };
  });
}

// التوقع الكامل لرحلة الجوف
export function predict(f, iso, reg, legs, live) {
  const C = chainOf(f, iso, legs);
  if (!C) return null;
  const P = propagate(C.chain), L = P[P.length - 1];
  let eta = L.parr, etaSrc = L.arrKind;
  // الرصد الحي للجوف (ADS-B/الهبوط المعتمد) يتقدّم على حساب FR24
  if (live && live.ata != null) { eta = live.ata; etaSrc = "landed"; }
  else if (live && live.eta != null && (L.rd || live.air)) { eta = live.eta; etaSrc = "live"; }
  const std = C.O ? C.O.sd : near(f.t, L.sa + 3600);
  const etd = std == null ? null : Math.max(std, eta + minTurn(f.n || f.ino));
  return {
    reg, legs: P, L, O: C.O, eta, etaSrc, sta: L.sa,
    delay: Math.round((eta - L.sa) / 60),
    std, etd, ddelay: std == null ? 0 : Math.round((etd - std) / 60),
    dest: (C.O && C.O.to) || f.from, airborne: !!L.rd || !!(live && live.air),
  };
}

const tried = {};
export function makeRotation({ rpc, wp, etaOf, aud }) {
  let probed = false;
  // (14 ديسمبر) منع تكرار 🔮: التوقع يتذبذب (90 → 45 → 30 → 15 خلال دقائق) وكل مستوى كان ينرسل.
  // الحين: زيادة التأخير تنرسل إذا مضت 15 دقيقة على آخر تنبيه أو زاد 30 د فأكثر؛ التحسّن ينرسل فقط إذا نقص 30 د فأكثر ومضت 20 دقيقة.
  // آخر تنبيه محفوظ في state.rsent (ينحفظ في adsb.json) فما يتكرر بعد إعادة تشغيل الوسيط.
  let S0 = null;
  const quiet = (key, lvl) => {
    const R = S0.rsent || {}, last = R[key], now = Date.now();
    if (!last) return false;
    const gap = now - last.at;
    if (lvl === last.lvl) return true;
    if (lvl > last.lvl) return !(gap >= 15 * 60e3 || lvl - last.lvl >= 30);
    return !(last.lvl - lvl >= 30 && gap >= 20 * 60e3);
  };
  const send = async (key, lvl, title, body, N, f) => {
    if (/^ROT/.test(key) && S0) { if (quiet(key, lvl)) return; }
    if (!(await rpc("ajf_push_claim", { p_day: N.iso, p_flight: key, p_stage: String(lvl) }).catch(() => false))) return;
    const subs = await aud.subsFor(f, S0, N.iso); // اللي على الدوام والرحلة في شفته فقط (19 ديسمبر)
    const msg = JSON.stringify({ title, body, tag: "ajf-rot-" + N.iso + "-" + f.ino, url: "./" });
    let ok = 0;
    await Promise.all(subs.map(async (s) => {
      try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 3 * 3600, urgency: "high", topic: ("rot" + f.ino).slice(0, 32) }); ok++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("rot: send", e.statusCode || e.message); }
    }));
    if (/^ROT/.test(key) && S0 && S0.rsent) S0.rsent[key] = { lvl, at: Date.now() };
    console.log(`push: ${key} +${lvl} → ${ok}/${subs.length}`);
  };
  return async function rotTick(state, N, arrivals) {
    S0 = state; // state.rsent يُجهَّز في push.mjs على الكائن الأصلي (نفس المرجع حتى لو st نسخة)
    const nowS = Date.now() / 1000;
    if (!probed) { const r = Object.values(state.reg || {})[0]; if (r) { probed = true; const l = legsOf(r); console.log(`rot: فحص ${r} →`, l ? `${l.length} رحلات` : "فشل"); } }
    for (const f of arrivals) {
      if (!f.ino || !f.ia) continue;
      const fr = state.fr || {}, fi = fr[f.ino], fo = f.n && fr[f.n];
      if (fi && ["canceled", "diverted"].includes(fi.s)) continue;
      // ✋ نهاية التتبع: أقلعت من الجوف للوجهة التالية
      if (f.n && ((state.atd || {})[f.n] || (fo && ["departed", "landed"].includes(fo.s)))) continue;
      const sta = unixOf(N.iso, f.ia);
      if (sta - nowS > 12 * 3600) continue; // تاريخ اليوم: نبدأ قبلها بـ12 ساعة
      // التحديث أسرع كل ما قرب الوصول: كل دقيقتين خلال 4 ساعات من الوصول، وإلا كل 5 دقائق
      const ttl = sta - nowS < 4 * 3600 ? 2 * 60e3 : 5 * 60e3;
      if (tried[f.ino] && Date.now() - tried[f.ino] < ttl) continue;
      tried[f.ino] = Date.now();
      // 🔄 تبديل الطائرة: التسجيل من رحلة القدوم نفسها (FR24 برقم الرحلة) يتقدّم على جدول مطار الجوف
      const REG = (state.reg = state.reg || {}), X = (state.regx = state.regx || {});
      const was = REG[f.ino] || "", now = regOfFlight(f.ino, sta, ttl - 5e3);
      if (now && now !== was) {
        X[f.ino] = REG[f.ino] = now;
        if (f.n) X[f.n] = REG[f.n] = now; // نفس الطائرة تقلع من الجوف
        console.log(`rot: 🔄 ${f.ino} تغيّرت الطائرة ${was || "—"} → ${now}`);
        if (was) await send("REG" + f.ino, now, `🔄 تغيّرت طائرة ${f.ino} من ${f.from}`, `الطائرة الجديدة ${now} بدل ${was}${f.n ? `\nوتقلع بها ${f.n} من الجوف` : ""}`, N, f);
      }
      const reg = REG[f.ino];
      if (!reg) continue;
      let legs = legsOf(reg, ttl - 5e3);
      if (!legs) continue;
      // رحلة الجوف مو موجودة في رحلات هالطائرة = انسحبت منها (تبديل لم يظهر بعد): نعيد القراءة فوراً
      if (!chainOf(f, N.iso, legs)) { delete fcache[f.ino]; const n2 = regOfFlight(f.ino, sta, 0); if (n2 && n2 !== reg) { X[f.ino] = REG[f.ino] = n2; if (f.n) X[f.n] = REG[f.n] = n2; console.log(`rot: 🔄 ${f.ino} ${reg} → ${n2} (انسحبت من الأولى)`); tried[f.ino] = 0; continue; } }
      // الرصد الحي للجوف من الوسيط
      const ataT = (state.ata || {})[f.ino] || (fi && fi.s === "landed" && fi.t);
      const E0 = etaOf ? etaOf(f, state) : null, E = E0 && !E0.off ? E0 : null;
      const live = { ata: ataT ? near(String(ataT).replace(/[~@]/g, ""), sta) : null, eta: E ? near(pad(Math.floor(E.m / 60)) + ":" + pad(E.m % 60), sta) : null, air: !!((state.air || {})[f.ino] || (fi && fi.s === "departed")) };
      const p = predict(f, N.iso, reg, legs, live);
      // 🗺️ سلسلة اليوم للتطبيق (خريطة التتبع: وين الطائرة الآن قبل ما تتجه للجوف)
      const RT = (state.rot = state.rot || {});
      if (p) RT[f.ino] = { reg, at: Math.round(Date.now() / 1000), eta: p.eta, etd: p.etd, legs: p.legs.map((l) => ({ no: l.no, from: l.from, to: l.to, fp: l.fp, tp: l.tp, fc: l.fc, tc: l.tc, sd: l.sd, sa: l.sa, rd: l.rd || 0, ra: l.ra || 0, pd: l.pdep, pa: l.parr, st: l.st })) };
      else delete RT[f.ino];
      if (!p) { console.log(`rot: ${f.ino} ${reg} — ما لقينا رحلتها للجوف اليوم في FR24`); continue; }
      const path = p.legs.map((l) => `${l.no} ${l.from}→${l.to} ${hm(l.pdep)}(${sgn(l.dd)})`).join(" ← ");
      console.log(`rot: ${f.ino} ${reg} [${path}] الجوف ≈${hm(p.eta)} (${sgn(p.delay)}، ${p.etaSrc}) · إقلاع ${p.O ? p.O.no : f.n}→${p.dest} ≈${p.etd ? hm(p.etd) : "?"} (${sgn(p.ddelay)})`);
      if (p.etaSrc === "landed") continue; // هبطت: تنبيه الهبوط والعداد يكفّون
      // سطر مسار اليوم للتنبيه (الرحلات قبل الجوف)
      const prevs = p.legs.slice(0, -1).filter((l) => l.dd >= 5 || l.da >= 5).slice(-2)
        .map((l) => `${l.no} ${l.from}→${l.to} ${l.arrKind === "real" ? "وصلت" : "تصل"} ${hm(l.parr)} (${sgn(l.da)} د)`);
      const depLine = p.etd ? `\nالإقلاع المتوقع إلى ${p.dest} ≈${hm(p.etd)}${p.ddelay > 0 ? ` بدل ${hm(p.std)} (+${p.ddelay} د)` : " (على الموعد)"}` : "";
      if (!p.airborne) {
        // قبل إقلاعها للجوف: تنبيه عند كل 15 دقيقة تأخير وصول جديدة
        // ⛔ (18 ديسمبر) موقوف: قبل الإقلاع الوقت ما يمكن تأكيده (XY149: توقعنا 19:37 ووصولها ~19:11). التنبيه يطلع بعد الإقلاع وتأكيد الوقت
        if (!PRE_TAKEOFF || p.delay < 15) continue;
        const lvl = Math.floor(p.delay / 15) * 15;
        await send("ROT" + f.ino, lvl, `🔮 توقع تأخير ${f.ino} من ${f.from}`,
          `الطائرة ${reg}${prevs.length ? " متأخرة اليوم:\n" + prevs.join("\n") : ""}\nالوصول المتوقع للجوف ≈${hm(p.eta)} بدل ${hm(p.sta)} (+${p.delay} د)${depLine}`, N, f);
      } else {
        // في الجو للجوف: نكمل الربط لإقلاعها من الجوف — تنبيه لو تأخر الإقلاع 15 دقيقة أو أكثر (كل 15 جديدة)
        if (p.ddelay < 15 || trusted(f.ino, state) == null) continue; // بوابة المراجعة
        const lvl = Math.floor(p.ddelay / 15) * 15;
        await send("ROTD" + f.ino, lvl, `🔮 توقع تأخير إقلاع ${p.O ? p.O.no : f.n} إلى ${p.dest}`,
          `الطائرة ${reg} في الجو من ${f.from} وتصل الجوف ≈${hm(p.eta)}${depLine}`, N, f);
      }
    }
  };
}
