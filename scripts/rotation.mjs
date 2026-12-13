// 🔮 توقع تأخير مبكر من دوران الطائرة (14 ديسمبر — تجريبي للمالك فقط 15024232)
// لكل رحلة وصول اليوم لم تقلع بعد: نأخذ تسجيل الطائرة (A/C REG من جدول FR24 للجوف) ونقرأ رحلاتها في FR24.
// لو رحلتها السابقة (اللي توصلها لمحطة القدوم) متأخرة، نحسب: وصولها لمحطة القدوم + أقل وقت أرضي هناك
// = أبكر إقلاع ممكن ← + مدة الرحلة المجدولة = الوصول المتوقع للجوف. لو التأخير 15 دقيقة أو أكثر يوصل تنبيه.
import { execFileSync } from "node:child_process";

const OWNER = "15024232";
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148";
const pad = (n) => String(n).padStart(2, "0");
const hm = (u) => { const d = new Date(u * 1000 + 3 * 3600e3); return pad(d.getUTCHours()) + ":" + pad(d.getUTCMinutes()); };
const unixOf = (iso, t) => Date.parse(`${iso}T${t}:00+03:00`) / 1000;
// أقل وقت أرضي في محطة القدوم: السعودية وناس وأديل 40 دقيقة (نفس قاعدة الجوف)، الدولي 60
const minTurn = (no) => (/^(SV|XY|F3)/.test(no) ? 40 : 60) * 60;

const cache = {}; // reg → { at, legs }
function legsOf(reg) {
  const c = cache[reg];
  if (c && Date.now() - c.at < 4 * 60e3) return c.legs;
  try {
    const txt = execFileSync("curl", ["-gsf", "-m", "15", "-A", UA, `https://api.flightradar24.com/common/v1/flight/list.json?query=${encodeURIComponent(reg)}&fetchBy=reg&page=1&limit=12`], { stdio: ["ignore", "pipe", "ignore"] }).toString();
    const data = JSON.parse(txt).result.response.data || [];
    const legs = data.map((x) => ({
      no: (x.identification && x.identification.number && x.identification.number.default) || "",
      from: x.airport && x.airport.origin && x.airport.origin.code && x.airport.origin.code.iata,
      to: x.airport && x.airport.destination && x.airport.destination.code && x.airport.destination.code.iata,
      fromName: x.airport && x.airport.origin && x.airport.origin.position && x.airport.origin.position.region && x.airport.origin.position.region.city,
      sd: x.time.scheduled.departure, sa: x.time.scheduled.arrival,
      rd: x.time.real.departure, ra: x.time.real.arrival,
      ed: x.time.estimated && x.time.estimated.departure, ea: x.time.estimated && x.time.estimated.arrival,
      st: ((x.status && x.status.generic && x.status.generic.status && x.status.generic.status.text) || "").toLowerCase(),
    })).filter((l) => l.sd && l.sa);
    cache[reg] = { at: Date.now(), legs };
    return legs;
  } catch (e) { console.log("rot: fr24", reg, e.status || e.message); cache[reg] = { at: Date.now(), legs: null }; return null; }
}

// الحساب لرحلة وحدة → { delay (دقائق), eta, prev, prevArr, reg } أو null
export function predict(f, iso, reg, legs) {
  const sta = unixOf(iso, f.ia);
  const L = legs.find((l) => l.to === "AJF" && l.no === f.ino && Math.abs(l.sa - sta) < 3 * 3600);
  if (!L || L.rd || L.st === "canceled") return null; // أقلعت (يكملها التتبع الحي) أو ما لقيناها
  const P = legs.filter((l) => l.sd < L.sd && l.to === L.from).sort((a, b) => b.sd - a.sd)[0];
  if (!P || P.st === "canceled") return null;
  // وصول الرحلة السابقة لمحطة القدوم: الفعلي ← المتوقع ← المجدول + تأخير إقلاعها
  let pa = P.ra || P.ea;
  if (!pa) { const dd = P.rd ? P.rd - P.sd : P.ed ? P.ed - P.sd : 0; pa = P.sa + Math.max(0, dd); }
  const dep = Math.max(L.sd, pa + minTurn(f.ino), L.ed || 0);
  const eta = dep + (L.sa - L.sd);
  return { delay: Math.round((eta - L.sa) / 60), eta, sta: L.sa, prev: P.no, prevFrom: P.from, prevTo: P.to, prevArr: pa, prevLive: !!(P.ra || P.rd), reg };
}

const tried = {};
export function makeRotation({ rpc, wp }) {
  let probed = false;
  return async function rotTick(state, N, arrivals) {
    const nowS = Date.now() / 1000;
    // فحص مرة وحدة عند التشغيل: هل قراءة رحلات الطائرة من FR24 تشتغل؟
    if (!probed) { const r = Object.values(state.reg || {})[0]; if (r) { probed = true; const l = legsOf(r); console.log(`rot: فحص ${r} →`, l ? `${l.length} رحلات، آخرها ${l[0] && l[0].no} ${l[0] && l[0].from}→${l[0] && l[0].to}` : "فشل"); } }
    for (const f of arrivals) {
      if (!f.ino || !f.ia) continue;
      const fr = (state.fr || {})[f.ino];
      if (fr && ["departed", "landed", "canceled", "diverted"].includes(fr.s)) continue;
      if ((state.air || {})[f.ino] || (state.ata || {})[f.ino]) continue;
      const sta = unixOf(N.iso, f.ia);
      if (sta - nowS > 7 * 3600 || sta - nowS < -2 * 3600) continue; // نافذة: 7 ساعات قبل الوصول
      const reg = (state.reg || {})[f.ino];
      if (!reg) continue;
      const k = f.ino + reg;
      if (tried[k] && Date.now() - tried[k] < 4 * 60e3) continue;
      tried[k] = Date.now();
      const legs = legsOf(reg);
      if (!legs) continue;
      const p = predict(f, N.iso, reg, legs);
      if (!p) { console.log(`rot: ${f.ino} ${reg} — ما فيه رحلة سابقة واضحة`); continue; }
      console.log(`rot: ${f.ino} ${reg} السابقة ${p.prev} ${p.prevFrom}→${p.prevTo} تصل ${hm(p.prevArr)}${p.prevLive ? "" : " (مجدول)"} · الجوف ≈${hm(p.eta)} (${p.delay >= 0 ? "+" : ""}${p.delay} د)`);
      if (p.delay < 15) continue;
      // تنبيه عند كل 15 دقيقة تأخير جديدة (15، 30، 45...) — مرة وحدة لكل مستوى
      const lvl = Math.floor(p.delay / 15) * 15;
      if (!(await rpc("ajf_push_claim", { p_day: N.iso, p_flight: "ROT" + f.ino, p_stage: String(lvl) }).catch(() => false))) continue;
      const subs = (await rpc("ajf_push_targets_emp")).filter((s) => String(s.emp) === OWNER);
      const msg = JSON.stringify({
        title: `🔮 توقع تأخير ${f.ino} من ${f.from}`,
        body: `الطائرة ${reg} متأخرة في رحلتها السابقة ${p.prev} (${p.prevFrom}→${p.prevTo}) تصل ${p.prevTo} ≈${hm(p.prevArr)}\nالوصول المتوقع للجوف ≈${hm(p.eta)} بدل ${hm(p.sta)} (+${p.delay} د)`,
        tag: "ajf-rot-" + N.iso + "-" + f.ino, url: "./",
      });
      let ok = 0;
      await Promise.all(subs.map(async (s) => {
        try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 3 * 3600, urgency: "high", topic: ("rot" + f.ino).slice(0, 32) }); ok++; }
        catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("rot: send", e.statusCode || e.message); }
      }));
      console.log(`push: ROT ${f.ino} +${p.delay} → ${ok}/${subs.length}`);
    }
  };
}
