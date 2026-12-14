// 🔮 توقع تأخير مبكر من دوران الطائرة (تجريبي للمالك فقط 15024232)
// 14 ديسمبر (تحديث): ربط تتبع الطائرة بسلسلة رحلاتها في تاريخ اليوم فقط، من أول رحلة لها اليوم
// ← حتى توصل الجوف ← وتقلع منها للوجهة التالية. بعد إقلاعها من الجوف يتوقف تتبعها نهائياً.
// - رحلات أمس أو بكرة ما تدخل الحساب أبداً (تاريخ اليوم بتوقيت السعودية).
// - التأخير ينتقل رحلة برحلة: إقلاع كل رحلة = أكبر من (المجدول، وصول اللي قبلها + أقل وقت أرضي).
// - الفعلي يتقدّم دائماً: إقلاع/وصول فعلي ← متوقع وهي في الجو ← حساب من المجدول.
// - بعد ما تقلع للجوف: الوصول من الرصد الحي (نفس تنبيهات الوصول)، ونكمل نحسب إقلاعها من الجوف = أكبر من (STD، الوصول + 40/60).
import { execFileSync } from "node:child_process";

const OWNER = "15024232";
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

const cache = {}; // reg → { at, legs }
function legsOf(reg) {
  const c = cache[reg];
  if (c && Date.now() - c.at < 4 * 60e3) return c.legs;
  try {
    const txt = execFileSync("curl", ["-gsf", "-m", "15", "-A", UA, `https://api.flightradar24.com/common/v1/flight/list.json?query=${encodeURIComponent(reg)}&fetchBy=reg&page=1&limit=25`], { stdio: ["ignore", "pipe", "ignore"] }).toString();
    const data = JSON.parse(txt).result.response.data || [];
    const legs = data.map((x) => ({
      no: (x.identification && x.identification.number && x.identification.number.default) || "",
      from: x.airport && x.airport.origin && x.airport.origin.code && x.airport.origin.code.iata,
      to: x.airport && x.airport.destination && x.airport.destination.code && x.airport.destination.code.iata,
      sd: x.time.scheduled.departure, sa: x.time.scheduled.arrival,
      rd: x.time.real.departure, ra: x.time.real.arrival,
      ed: x.time.estimated && x.time.estimated.departure, ea: x.time.estimated && x.time.estimated.arrival,
      st: ((x.status && x.status.generic && x.status.generic.status && x.status.generic.status.text) || "").toLowerCase(),
    })).filter((l) => l.sd && l.sa && l.from && l.to);
    cache[reg] = { at: Date.now(), legs };
    return legs;
  } catch (e) { console.log("rot: fr24", reg, e.status || e.message); cache[reg] = { at: Date.now(), legs: null }; return null; }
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
export function makeRotation({ rpc, wp, etaOf }) {
  let probed = false;
  const send = async (key, lvl, title, body, N, f) => {
    if (!(await rpc("ajf_push_claim", { p_day: N.iso, p_flight: key, p_stage: String(lvl) }).catch(() => false))) return;
    const subs = (await rpc("ajf_push_targets_emp")).filter((s) => String(s.emp) === OWNER);
    const msg = JSON.stringify({ title, body, tag: "ajf-rot-" + N.iso + "-" + f.ino, url: "./" });
    let ok = 0;
    await Promise.all(subs.map(async (s) => {
      try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 3 * 3600, urgency: "high", topic: ("rot" + f.ino).slice(0, 32) }); ok++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("rot: send", e.statusCode || e.message); }
    }));
    console.log(`push: ${key} +${lvl} → ${ok}/${subs.length}`);
  };
  return async function rotTick(state, N, arrivals) {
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
      const reg = (state.reg || {})[f.ino];
      if (!reg) continue;
      const k = f.ino + reg;
      if (tried[k] && Date.now() - tried[k] < 4 * 60e3) continue;
      tried[k] = Date.now();
      const legs = legsOf(reg);
      if (!legs) continue;
      // الرصد الحي للجوف من الوسيط
      const ataT = (state.ata || {})[f.ino] || (fi && fi.s === "landed" && fi.t);
      const E = etaOf ? etaOf(f, state) : null;
      const live = { ata: ataT ? near(String(ataT).replace(/[~@]/g, ""), sta) : null, eta: E ? near(pad(Math.floor(E.m / 60)) + ":" + pad(E.m % 60), sta) : null, air: !!((state.air || {})[f.ino] || (fi && fi.s === "departed")) };
      const p = predict(f, N.iso, reg, legs, live);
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
        if (p.delay < 15) continue;
        const lvl = Math.floor(p.delay / 15) * 15;
        await send("ROT" + f.ino, lvl, `🔮 توقع تأخير ${f.ino} من ${f.from}`,
          `الطائرة ${reg}${prevs.length ? " متأخرة اليوم:\n" + prevs.join("\n") : ""}\nالوصول المتوقع للجوف ≈${hm(p.eta)} بدل ${hm(p.sta)} (+${p.delay} د)${depLine}`, N, f);
      } else {
        // في الجو للجوف: نكمل الربط لإقلاعها من الجوف — تنبيه لو تأخر الإقلاع 15 دقيقة أو أكثر (كل 15 جديدة)
        if (p.ddelay < 15) continue;
        const lvl = Math.floor(p.ddelay / 15) * 15;
        await send("ROTD" + f.ino, lvl, `🔮 توقع تأخير إقلاع ${p.O ? p.O.no : f.n} إلى ${p.dest}`,
          `الطائرة ${reg} في الجو من ${f.from} وتصل الجوف ≈${hm(p.eta)}${depLine}`, N, f);
      }
    }
  };
}
