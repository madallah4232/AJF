// وسيط ADS-B: مواقع الطائرات الحية من adsb.lol (لا يسمح للمتصفح مباشرة)
// يكتب adsb.json في فرع live كل ~30 ثانية + جدول FR24 الفعلي (fr) كل دقيقة، ويرصد وقت الهبوط الفعلي (ATA) والإقلاع (ATD) في الجوف.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync, execFileSync } from "node:child_process";
import { pushTick, loadSched } from "./push.mjs";
import { review, stdMin } from "./gate.mjs";

const html = readFileSync("index.html", "utf8");
const grab = (re) => { const m = html.match(re); if (!m) throw new Error("parse " + re); return m[0]; };
const C = Function(grab(/const C=\{[^}]*\};/) + "return C;")();
// (19 ديسمبر) الجدول الحي من Google Sheet (نفس جدول التطبيق والتنبيهات) يتقدّم على النسخة المدمجة في index.html.
// كان الوسيط يراقب بالنسخة المدمجة القديمة: XY149 كانت فيها 20:05 وهي 13:55، فما انرصدت رحلتها أبداً.
let FLIGHTS = Function("C", grab(/const FLIGHTS=\[[\s\S]*?\n\];/) + "return FLIGHTS;")(C);
const ICAO = Function(grab(/const ICAO=\{[^}]*\};/) + "return ICAO;")();
const AJF = [29.7851, 40.1];
const RUN_MS = (+process.env.RUN_MIN || 175) * 60e3, STEP = 30e3, t0 = Date.now();

const pad = (n) => String(n).padStart(2, "0");
const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const fmt = (m) => pad(Math.floor(((m % 1440) + 1440) % 1440 / 60)) + ":" + pad(((m % 60) + 60) % 60);
const cs = (n) => (ICAO[n.slice(0, 2)] || n.slice(0, 2)) + n.slice(2);
const R = Math.PI / 180;
const dist = (a, b) => 6371 * 2 * Math.asin(Math.sqrt(Math.sin((b[0] - a[0]) * R / 2) ** 2 + Math.cos(a[0] * R) * Math.cos(b[0] * R) * Math.sin((b[1] - a[1]) * R / 2) ** 2));
function riyadh(ms = Date.now()) { const d = new Date(ms + 3 * 3600e3); return { iso: d.toISOString().slice(0, 10), dow: d.getUTCDay(), mins: d.getUTCHours() * 60 + d.getUTCMinutes() }; }
function flightsOn(iso, dow) {
  return FLIGHTS.filter((f) => (f.days.includes(dow) || (f.extra && f.extra.includes(iso))) && !(f.cxl && f.cxl.includes(iso)) && (!f.until || iso <= f.until) && (!f.start || iso >= f.start))
    .map((f) => { const x = (f.dt && f.dt[iso]) || {}; return { n: (f.altNo && f.altNo[dow]) || f.no, t: x.t || (f.alt && f.alt[dow]) || f.time, ino: (f.inAltNo && f.inAltNo[dow]) || f.inNo, ia: x.ia || (f.inAlt && f.inAlt[dow]) || f.inArr, dur: f.dur }; });
}
async function get(c) {
  for (const u of ["https://api.adsb.lol/v2/callsign/", "https://opendata.adsb.fi/api/v2/callsign/"]) {
    try { const r = await fetch(u + c, { signal: AbortSignal.timeout(8000) }); if (!r.ok) continue; const j = await r.json(); const a = (j.ac || [])[0]; if (a && a.lat != null) return a; if (j.ac) return null; } catch {}
  }
  return null;
}
// Flightradar24: نفس المصدر اللي يعرضه تطبيق FR24 (يغطي الجوف، بعكس adsb.lol)
const UA = { "user-agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148" };
async function fr24Feed(calls) {
  if (!calls.length) return {};
  try {
    // curl بدل fetch: Cloudflare عند FR24 يرفض بصمة Node (نفس سبب جدول المطار)
    const txt = execFileSync("curl", ["-gsf", "-m", "12", "-A", UA["user-agent"], "https://data-cloud.flightradar24.com/zones/fcgi/feed.js?faa=1&satellite=1&mlat=1&flarm=1&adsb=1&gnd=1&air=1&vehicles=0&estimated=0&maxage=900&gliders=0&stats=0&callsign=" + calls.join(",")], { stdio: ["ignore", "pipe", "ignore"] }).toString();
    const j = JSON.parse(txt), o = {};
    for (const [k, v] of Object.entries(j)) if (Array.isArray(v) && v[16]) o[v[16].trim()] = { hex: v[0], lat: v[1], lon: v[2], track: v[3], alt_baro: v[14] ? "ground" : v[4], gs: v[5], t: v[8], r: v[9], seen: Math.max(0, Date.now() / 1000 - v[10]) };
    return o;
  } catch (x) { if (feedErr++ % 20 === 0) console.log("fr24 feed failed", x.status || x.message); return null; }
}
let feedErr = 0;
// 📡 رادار الجوف (22 ديسمبر): كل الطائرات حول الجوف حتى 320 كم — طلب واحد كل دقيقة لـ FR24 (حدود جغرافية)
// كل طائرة: [النداء، عرض، طول، الارتفاع (0 = أرض)، السرعة kt، الاتجاه، النوع، من، إلى، وقت الرصد]
let radAt = 0, radErr = 0;
function fr24Radar() {
  try {
    const txt = execFileSync("curl", ["-gsf", "-m", "12", "-A", UA["user-agent"], "https://data-cloud.flightradar24.com/zones/fcgi/feed.js?bounds=32.75,26.85,36.7,43.5&faa=1&satellite=1&mlat=1&flarm=1&adsb=1&gnd=1&air=1&vehicles=0&estimated=0&maxage=600&gliders=0&stats=0"], { stdio: ["ignore", "pipe", "ignore"] }).toString();
    const j = JSON.parse(txt), ac = [];
    for (const v of Object.values(j)) {
      if (!Array.isArray(v) || v[1] == null || v[2] == null) continue;
      if (dist([v[1], v[2]], AJF) > 320) continue;
      ac.push([String(v[16] || v[13] || v[9] || "").trim().slice(0, 10), +(+v[1]).toFixed(3), +(+v[2]).toFixed(3), v[14] ? 0 : Math.round(+v[4] || 0), Math.round(+v[5] || 0), Math.round(+v[3] || 0), String(v[8] || "").slice(0, 5), String(v[11] || "").slice(0, 4), String(v[12] || "").slice(0, 4), +v[10] || 0]);
    }
    return { at: Math.round(Date.now() / 1000), ac: ac.slice(0, 60) };
  } catch (x) { if (radErr++ % 20 === 0) console.log("radar failed", x.status || x.message); return null; }
}
// جدول مطار الجوف من FR24: الإقلاع/الهبوط الفعلي والمتوقع والإلغاء — كل دقيقة
async function fr24Board(iso, iso2, iso0) {
  const ts = Math.floor(Date.now() / 1000), out = {}, next = [], regs = {}, prev = {};
  let ok = false;
  for (const page of [-1, 1, 2]) {
    try {
      // curl بدل fetch: Cloudflare عند FR24 يرفض بصمة Node ويقبل curl
      const txt = execFileSync("curl", ["-gsf", "-m", "15", "-A", UA["user-agent"], `https://api.flightradar24.com/common/v1/airport.json?code=AJF&plugin[]=schedule&plugin-setting[schedule][mode]=&plugin-setting[schedule][timestamp]=${ts}&page=${page}&limit=100`], { stdio: ["ignore", "pipe", "ignore"] }).toString();
      const S = JSON.parse(txt).result.response.airport.pluginData.schedule; ok = true;
      for (const kind of ["departures", "arrivals"]) for (const it of S[kind].data || []) {
        const f = it.flight, no = f.identification.number.default, T = f.time, st = (f.status.generic.status.text || "").toLowerCase();
        const sch = kind === "departures" ? T.scheduled.departure : T.scheduled.arrival;
        if (!no || !sch) continue;
        const day = riyadh(sch * 1000).iso;
        if (day === iso2) { if (st === "canceled" && !next.includes(no)) next.push(no); continue; } // إلغاء بكرة
        if (day !== iso && day !== iso0) continue; // iso0 = أمس: رحلات متأخرة عدّت منتصف الليل
        const hm = (u) => fmt(riyadh(u * 1000).mins), reg = f.aircraft && f.aircraft.registration || "";
        if (reg && day === iso) regs[no] = reg; // تسجيل الطائرة لكل رحلة اليوم (حتى قبل أي حدث) — يعبّي A/C REG في الكوردنيشن شيت
        let e = null;
        if (st === "canceled") e = { s: "sched", t: "", cxq: 1 }; // 🔒 (24 ديسمبر) ما تُلغى رحلة إلا بموافقة المشرف: cxq = «ملغاة» في FR24 غير معتمدة، والفاحص ينبّهه
        else if (st === "diverted") e = { s: "diverted", t: "" };
        else if (kind === "departures") {
          if (T.real.departure) e = { s: "departed", t: hm(T.real.departure), note: "إقلاع FR24 " + hm(T.real.departure) };
          else if (T.estimated.departure && T.estimated.departure - sch >= 300) e = { s: "delayed", t: hm(T.estimated.departure) };
        } else {
          if (T.real.arrival) e = { s: "landed", t: hm(T.real.arrival) };
          else if (T.real.departure) { const eta = T.estimated.arrival || T.other && T.other.eta; e = { s: "departed", t: eta ? hm(eta) : "", ft: eta ? hm(eta) : "", dep: hm(T.real.departure), note: "أقلعت من المصدر " + hm(T.real.departure) }; }
          else if (T.estimated.departure && T.estimated.departure - T.scheduled.departure >= 300) e = { s: "delayed", t: hm(T.estimated.arrival || (sch + T.estimated.departure - T.scheduled.departure)) };
        }
        if (e) { if (reg) e.reg = reg; (day === iso ? out : prev)[no] = e; }
      }
    } catch (x) { console.log("fr24 board", x.message); }
  }
  return ok ? { out, next, regs, prev } : null;
}
// وقت الوصول المتوقع من موقع الطائرة الحي (13 ديسمبر): المسافة المستقيمة ÷ السرعة كانت تعطي وقت أبكر من الحقيقي
// لأن الطائرة تبطّئ في النزول والاقتراب. النموذج: آخر 60 كم (الاقتراب ودورة المدرج) ≈ 13 دقيقة،
// من 60 إلى 200 كم (النزول) بسرعة لا تزيد عن 650 كم/س، وما فوق 200 كم بسرعتها الحالية
// (18 ديسمبر) أثناء الصعود السرعة منخفضة وكانت تنحسب كأنها سرعة الرحلة كلها (SV1382: وصول 19:42 ثم 19:16 بدل 18:02 في تنبيه الإقلاع).
// الحين: تحت 28,000 قدم نحسب بسرعة تحليق 800 كم/س + وقت الصعود المتبقي (4 دقائق كحد أقصى)، وفوقها بسرعتها الفعلية (بحد أدنى 600 ضد القراءات الشاذة).
// نفس الدالة في index.html (etaLeft) — أي تعديل هنا لازم ينعمل هناك
export function etaLeft(d, gsKt, altFt) {
  const g = (gsKt || 0) * 1.852, alt = +altFt || 0, climb = d > 200 && alt < 28000, v = Math.max(g, climb ? 800 : d > 200 ? 600 : 300);
  return Math.min(d, 60) / 60 * 13 + Math.max(0, Math.min(d, 200) - 60) / Math.min(v, 650) * 60
    + Math.max(0, d - 200) / v * 60 + (climb ? (1 - alt / 28000) * 4 : 0);
}
// 🔎 مصادر رصد مجانية إضافية (تجربة صامتة): تُسأل بس لرحلة قدوم قريبة (آخر رصد خلال 150 كم) لين بعد الهبوط المتوقع بـ15 دقيقة
let probeAt = 0, osAt = 0;
const probeMin = {};
async function srcProbe(want, state, P) {
  if (Date.now() - probeAt < 30e3) return; probeAt = Date.now();
  const nowS = Date.now() / 1000, live = [];
  for (const w of want) {
    if (w.kind !== "in") continue;
    const S = w.P || state, E = (S.eta || {})[w.no], A = String(S.ata[w.no] || "");
    if (!E || E.d > 150 || (A && !A.startsWith("~")) || nowS - E.at > 35 * 60) continue;
    live.push(w.no);
  }
  if (!live.length) return;
  const note = (src, no, a) => { const d = Math.round(dist([a.lat, a.lon], AJF)), k = src + no; if (probeMin[k] != null && d >= probeMin[k]) return; probeMin[k] = d;
    console.log(`src-probe ${src} ${no} d=${d}km alt=${a.alt} gs=${a.gs} seen=${new Date(a.ts * 1000).toISOString().slice(11, 19)}Z`); };
  for (const no of live) {
    try { const r = await fetch("https://api.airplanes.live/v2/callsign/" + cs(no), { headers: UA, signal: AbortSignal.timeout(8000) }); // (28 ديسمبر) بدون User-Agent يرجع 403
      if (r.ok) { const j = await r.json(), a = (j.ac || [])[0]; if (a && a.lat != null) note("airplanes.live", no, { lat: a.lat, lon: a.lon, alt: a.alt_baro, gs: Math.round(a.gs || 0), ts: Math.round(nowS - (a.seen_pos ?? a.seen ?? 0)) }); }
      else if (probeMin["al-err"] !== r.status) { probeMin["al-err"] = r.status; console.log("src-probe airplanes.live http", r.status); } } catch (e) { console.log("src-probe airplanes.live", e.message); }
  }
  if (Date.now() - osAt < 60e3) return; osAt = Date.now(); // OpenSky بدون حساب: حد يومي محدود، فمرة بالدقيقة بس
  try { const r = await fetch("https://opensky-network.org/api/states/all?lamin=28.8&lomin=39.0&lamax=30.8&lomax=41.2", { signal: AbortSignal.timeout(10000) });
    if (!r.ok) { if (probeMin["os-err"] !== r.status) { probeMin["os-err"] = r.status; console.log("src-probe opensky http", r.status); } return; }
    const j = await r.json(), want2 = new Set(live.map(cs));
    for (const v of j.states || []) { const c = String(v[1] || "").trim(); if (!want2.has(c) || v[6] == null) continue;
      const no = live.find((n) => cs(n) === c); note("opensky", no, { lat: v[6], lon: v[5], alt: v[8] ? "ground" : Math.round((v[7] || 0) * 3.281), gs: Math.round((v[9] || 0) * 1.944), ts: v[4] || nowS }); }
  } catch (e) { console.log("src-probe opensky", e.message); }
}
const sh = (c) => execSync(c, { stdio: ["ignore", "pipe", "inherit"] }).toString();
// استرجاع بيانات اليوم السابقة (ATA/ATD) إن وجدت
let state = { date: "", ata: {}, atd: {}, low: {}, air: {}, fr: {}, reg: {}, eta: {}, anc: {}, rot: {}, regx: {} };
let boardAt = 0;
const Y0 = () => riyadh(Date.now() - 864e5);
const prevOf = (o) => ({ date: o.date, fr: o.fr || {}, ata: o.ata || {}, atd: o.atd || {}, air: o.air || {}, low: o.low || {} });
try {
  const old = JSON.parse(sh("git show origin/live:adsb.json 2>/dev/null || echo '{}'"));
  if (old.date === riyadh().iso) state = { ...state, ...old, prev: old.prev ? { air: {}, low: {}, ...old.prev } : undefined };
  else if (old.date === Y0().iso) state.prev = prevOf(old); // التشغيل بدأ بعد منتصف الليل: بيانات أمس تكمل
} catch {}
let lastOut = "", nearPrev = false, sbAt = 0, sbErr = 0;
// (25 ديسمبر) نسخة احتياطية في Supabase كل دقيقة: للجوالات اللي شبكتها ما توصل GitHub. فشلها ما يوقف التتبع
async function liveCopy(v) {
  const K = process.env.SB_SERVICE_KEY; if (!K) return;
  try {
    const r = await fetch("https://izhrblrbjdaujshzqqrp.supabase.co/rest/v1/rpc/ajf_live_put", { method: "POST", signal: AbortSignal.timeout(6000), headers: { apikey: K, ...(K.startsWith("eyJ") ? { Authorization: "Bearer " + K } : {}), "Content-Type": "application/json" }, body: JSON.stringify({ p_v: v }) });
    if (!r.ok) throw new Error("http " + r.status);
  } catch (e) { if (sbErr++ % 20 === 0) console.log("live copy failed", e.message); }
}
while (Date.now() - t0 < RUN_MS) {
  const loop = Date.now();
  let near = false;
  // حماية: لو صار خطأ في بيانات رحلة وحدة، نتخطى هذي الدورة بس ونكمل — ما يوقف التتبع والتنبيهات
  try {
  const N = riyadh();
  try {
    const F = await loadSched(null);
    const ok = F && F.every((f) => f && f.no && Array.isArray(f.days) && /^\d{1,2}:\d{2}$/.test(f.time || "") && f.dur > 0);
    if (ok && F !== FLIGHTS) { FLIGHTS = F; console.log("sched: من Google Sheet —", flightsOn(N.iso, N.dow).map((f) => `${f.ino} ${f.ia}/${f.n} ${f.t}`).join(" · ")); }
  } catch (e) { console.log("sched:", e.message); }
  // منتصف الليل: بيانات أمس تنتقل لـ prev عشان الرحلات المتأخرة تكمل مراقبتها بعد 12
  if (state.date !== N.iso) state = { date: N.iso, ata: {}, atd: {}, low: {}, air: {}, fr: {}, reg: {}, eta: {}, anc: {}, rot: {}, regx: {}, prev: state.date === Y0().iso ? prevOf(state) : state.prev };
  state.rot = state.rot || {}; state.regx = state.regx || {};
  if (!state.prev || state.prev.date !== Y0().iso) state.prev = prevOf({ date: Y0().iso }); // ما فيه بيانات أمس: جدول FR24 يعبّيها
  const Y = Y0(), P = state.prev && state.prev.date === Y.iso && N.mins < 720 ? state.prev : null; // نكمل رحلات أمس لين 12 الظهر بحد أقصى
  if (loop - boardAt >= (nearPrev ? 25e3 : 55e3)) { const n2 = riyadh(Date.now() + 864e5).iso, b = await fr24Board(N.iso, n2, P ? Y.iso : ""); if (b) { if (P) P.fr = { ...P.fr, ...b.prev }; state.reg = { ...(state.reg || {}), ...b.regs, ...(state.regx || {}) }; /* regx = تبديل طائرة مؤكد من رحلة القدوم نفسها (rotation.mjs) */ state.fr = b.out; state.frx = { date: n2, cxl: b.next }; state.frAt = Math.round(Date.now() / 1000); boardAt = loop; } }
  if (loop - radAt >= 58e3) { radAt = loop; const rd = fr24Radar(); if (rd) state.rad = rd; }
  const want = [];
  // الرحلة المتأخرة: نافذة المراقبة تمشي مع الوقت المتوقع الجديد (من جدول FR24) مو المجدول
  const late = (fr, no) => { const e = (fr || {})[no]; return e && (e.s === "delayed" || e.s === "departed") ? e : null; };
  const tMin = (t, base) => { let m = toMin(t); while (m < base - 720) m += 1440; return m; };
  for (const f of flightsOn(N.iso, N.dow)) {
    const li = f.ino && late(state.fr, f.ino), lo = late(state.fr, f.n) || li;
    const ia = f.ia && toMin(f.ia), eta = li && li.t ? Math.max(ia, tMin(li.t, ia)) : ia;
    if (f.ino && f.ia && !state.ata[f.ino] && (N.mins >= ia - 200 || (li && li.s === "departed")) /* أقلعت فعلياً = تُراقب مهما كان موعدها في الجدول */ && (N.mins <= eta + 90 || li)) want.push({ no: f.ino, kind: "in" });
    if (N.mins >= stdMin(f) - 40 && (N.mins <= stdMin(f) + f.dur + 30 || (lo && !state.atd[f.n] && N.mins <= stdMin(f) + 600))) want.push({ no: f.n, kind: "out" });
  }
  // رحلات أمس اللي عدّت منتصف الليل وهي متأخرة أو في الجو
  // FR24 أحياناً ينقل الرحلة المتأخرة ليوم اليوم (مثل NP109): نأخذها من جدول اليوم إذا رقمها مو من رحلات اليوم
  const todayNos = new Set(flightsOn(N.iso, N.dow).flatMap((f) => [f.n, f.ino]));
  const lateY = (no, base) => { const t = !todayNos.has(no) && late(state.fr, no); if (t) return (P.fr[no] = { ...t }); const e = late(P.fr, no); return e && e.t && tMin(e.t, base) >= 1380 ? e : null; };
  if (P) for (const f of flightsOn(Y.iso, Y.dow)) {
    const li = f.ino && f.ia && lateY(f.ino, toMin(f.ia)), lo = lateY(f.n, stdMin(f));
    if (li && !P.ata[f.ino]) want.push({ no: f.ino, kind: "in", P });
    if ((lo || li || stdMin(f) >= 1440) && !P.atd[f.n] && !(lo && lo.s === "departed" && N.mins > 240)) want.push({ no: f.n, kind: "out", P });
  }
  const ac = {};
  const FR = (await fr24Feed([...new Set(want.map((w) => cs(w.no)))])) || {};
  for (const w of want) {
    const a = FR[cs(w.no)] || (await get(cs(w.no))); if (!a) continue;
    const seenMs = loop - (a.seen_pos != null ? a.seen_pos : a.seen || 0) * 1000;
    const alt = a.alt_baro === "ground" ? 0 : +a.alt_baro || 0, d = dist([a.lat, a.lon], AJF), gs = a.gs || 0;
    ac[cs(w.no)] = { lat: +a.lat.toFixed(4), lon: +a.lon.toFixed(4), alt_baro: a.alt_baro, gs: Math.round(gs), track: a.track != null ? Math.round(a.track) : null, t: a.t || "", r: a.r || "", ts: Math.round(seenMs / 1000) };
    if (a.r && !(state.reg || {})[w.no]) (state.reg = state.reg || {})[w.no] = String(a.r).trim(); // احتياطي: من إشارة الطائرة الحية
    const tl = riyadh(seenMs).mins, S = w.P || state;
    if (w.kind === "in") {
      if (alt > 3000) S.air[w.no] = 1;
      // الوقت المتوقع من آخر رصد حي — يبقى صالح حتى لو انقطعت الإشارة (الحساب من وقت الرصد نفسه)
      if (!S.ata[w.no] && alt > 0 && gs > 80 && loop - seenMs < 180e3) (S.eta = S.eta || {})[w.no] = { ...(S.eta || {})[w.no], t: fmt(Math.round(tl + etaLeft(d, gs, alt))), at: Math.round(seenMs / 1000), d: Math.round(d), up: d > 200 && alt < 28000 };
      if (alt > 0 && d < 150) (S.lastPos = S.lastPos || {})[w.no] = { lat: +a.lat.toFixed(3), lon: +a.lon.toFixed(3), alt, gs: Math.round(gs), trk: a.track != null ? Math.round(a.track) : null, at: Math.round(seenMs / 1000) }; // 📍 آخر موقع قبل انقطاع الإشارة (للمعايرة فقط)
      if (S.air[w.no] && d < 12 && (a.alt_baro === "ground" || (alt < 800 && gs < 100))) { S.ata[w.no] = fmt(tl); const E = (S.eta || {})[w.no]; if (E) console.log(`eta-check ${w.no} المتوقع ${E.t} (على بعد ${E.d} كم) · الهبوط ${S.ata[w.no]}`); } // على الأرض في الجوف
      else if (S.air[w.no] && d < 25 && alt < 3500) S.low[w.no] = { m: tl, d: Math.round(d) };                      // في الاقتراب النهائي
    } else if (!S.atd[w.no] && d < 30 && alt > 300 && alt < 8000 && gs > 120) S.atd[w.no] = fmt(tl - Math.round(d / (gs * 1.852) * 60) - 1); // أقلعت للتو
  }
  // 🔎 (27 ديسمبر) تجربة صامتة أسبوع: هل airplanes.live أو OpenSky يشوفون الطائرة أقرب من 50 كم (بعد ما يفقدها FR24)؟ سجل فقط، بدون أي تنبيه ولا تغيير في البيانات
  if (Date.now() < Date.parse("2027-01-03T21:00:00Z")) srcProbe(want, state, P).catch((e) => console.log("src-probe", e.message));
  // (14 ديسمبر) انقطعت الإشارة قبل الاقتراب (مثل SV1382: آخر رصد 131 كم) ولا رجعت: بعد 10 دقائق من الوصول المتوقع بدون أي رصد جديد = هبطت تقريباً على الوقت المتوقع
  for (const w of want) {
    if (w.kind !== "in") continue;
    const S = w.P || state, E = (S.eta || {})[w.no], frs = ((w.P ? w.P.fr : state.fr) || {})[w.no];
    if (S.ata[w.no] || !S.air[w.no] || !E || E.d > 350 || (frs && (frs.s === "canceled" || frs.s === "diverted"))) continue;
    const em = toMin(E.t), late = ((riyadh().mins - em) % 1440 + 2160) % 1440 - 720;
    if (late >= 10 && late <= 120 && Date.now() / 1000 - E.at >= 12 * 60) { const LP = (S.lastPos || {})[w.no]; if (LP) console.log(`lastpos ${w.no} ${JSON.stringify(LP)}`); S.ata[w.no] = "~" + E.t; console.log(`ata-approx ${w.no} ~${E.t} (آخر رصد قبل ${Math.round((Date.now() / 1000 - E.at) / 60)} د على بعد ${E.d} كم)`); }
  }
  // اختفت الإشارة في الاقتراب النهائي أكثر من 4 دقائق = هبطت (تقريبي مبني على آخر رصد)
  for (const S of P ? [state, P] : [state]) for (const [no, L] of Object.entries(S.low)) if (!S.ata[no] && !ac[cs(no)] && (riyadh().mins - L.m + 1440) % 1440 >= 4 && (riyadh().mins - L.m + 1440) % 1440 < 600) S.ata[no] = "~" + fmt(L.m + Math.max(1, Math.round(L.d / 4)));
  // (18 ديسمبر) FR24 يقفل الرحلة «هبطت» بعد ~30 دقيقة من آخر إشارة ويكتب وقت الإقفال كأنه وقت الهبوط (SV1382 يوم 17: كتب 18:25 والتقدير 18:06)
  // لو وقته بعد آخر رصد بـ 27-40 دقيقة وعندنا هبوط تقديري أبكر منه: نعتمد التقديري
  for (const S of P ? [state, P] : [state]) for (const [no, e] of Object.entries(S.fr || {})) {
    const E = (S.eta || {})[no], A = String(S.ata[no] || "");
    if (!e || e.s !== "landed" || !e.t || !E || !A.startsWith("~")) continue;
    const df = (a, b) => ((a - b) % 1440 + 2160) % 1440 - 720, gap = df(toMin(e.t), riyadh(E.at * 1000).mins);
    if (gap >= 27 && gap <= 40 && df(toMin(e.t), toMin(A.slice(1))) >= 8) S.fr[no] = { ...e, t: A.slice(1), note: "هبوط تقديري" };
  }
  // الوقت المتوقع للرحلة اللي في الجو: من موقعها الحي (أدق من تقدير FR24) إذا الرصد خلال آخر 25 دقيقة
  for (const [no, E] of Object.entries(state.eta || {})) { const e = (state.fr || {})[no]; if (!e || e.s !== "departed") continue;
    // 🛡️ (18 ديسمبر) حماية: حسابنا يختلف عن تقدير FR24 أكثر من 20 دقيقة = مشكوك فيه (off): ما يُكتب في تنبيه الإقلاع ولا ينبني عليه تنبيه تأخير
    const off = !!e.ft && Math.abs(((toMin(E.t) - toMin(e.ft)) % 1440 + 2160) % 1440 - 720) > 20;
    if (off && !E.off) console.log(`eta-guard ${no} حسابنا ${E.t} و FR24 ${e.ft} — موقوف`);
    E.off = off;
    const was = E.ok; review(E, e.ft, no); // ✅ بوابة المراجعة (gate.mjs): مؤكد أو لا
    if (!!was !== !!E.ok) console.log(`gate ${no} ${E.ok ? "✅ مؤكد" : "⛔ غير مؤكد"} حسابنا ${E.t} و FR24 ${e.ft || "—"}`);
    if (!off && Date.now() / 1000 - E.at <= 25 * 60) state.fr[no] = { ...e, t: E.t, src: "adsb" }; }
  // (23 ديسمبر) FR24 يعطي رحلة المغادرة وقت أبكر من وصول طائرتها (F3254: 19:15 والطائرة تصل 20:55): نصححه إلى الوصول + الوقت الأرضي
  for (const f of flightsOn(N.iso, N.dow)) {
    const i = state.fr[f.ino], o = state.fr[f.n]; if (!i || !o || o.s !== "delayed" || !o.t || !i.t || !["delayed", "departed"].includes(i.s)) continue;
    const door = toMin(i.t) + (/^(SV|XY|F3)/.test(f.n) ? 40 : 60);
    if (((door - toMin(o.t)) % 1440 + 2160) % 1440 - 720 > 0) state.fr[f.n] = { ...o, t: fmt(door) };
  }
  const body = { date: state.date, ata: state.ata, atd: state.atd, low: state.low, air: state.air, fr: state.fr, reg: state.reg || {}, eta: state.eta || {}, anc: state.anc || {}, rot: state.rot || {}, regx: state.regx || {}, rad: state.rad && Date.now() / 1000 - state.rad.at < 600 ? state.rad : undefined, rsent: state.rsent || {}, rsentDay: state.rsentDay || "", frx: state.frx, frAt: state.frAt, want: want.map((w) => cs(w.no)), ac, ...(P ? { prev: { date: P.date, fr: P.fr, ata: P.ata, atd: P.atd } } : {}) };
  const out = JSON.stringify(body);
  const sbDue = Date.now() - sbAt >= 55e3;
  if (out !== lastOut || Date.now() - (state.pushed || 0) > 3 * 60e3) {
    writeFileSync("adsb.json", JSON.stringify({ updated: Math.round(Date.now() / 1000), ...body }));
    try {
      sh("git add -f adsb.json && git commit -q --amend -m 'adsb live' --allow-empty && git push -q -f origin HEAD:live");
      lastOut = out; state.pushed = Date.now();
    } catch (e) { console.log("push failed", e.message); }
  }
  if (sbDue) { sbAt = Date.now(); await liveCopy({ updated: Math.round(Date.now() / 1000), ...body }); }
  await pushTick(state, N, FLIGHTS); // تنبيهات الوصول على جوالات الموظفين
  console.log(new Date().toISOString(), want.map((w) => w.no).join(","), Object.keys(ac).join(","), JSON.stringify(state.ata));
  // رحلة وصول قريبة من الجوف (أقل من 250 كم أو في الاقتراب): نرصد كل 10 ثواني بدل 30 عشان يطلع الهبوط بسرعة
  near = nearPrev = want.some((w) => w.kind === "in" && (state.low[w.no] || (ac[cs(w.no)] && dist([ac[cs(w.no)].lat, ac[cs(w.no)].lon], AJF) < 250)));
  } catch (e) { console.log("tick error — skipped this round", (e && e.stack) || e); }
  await new Promise((r) => setTimeout(r, Math.max(2000, (near ? 10e3 : STEP) - (Date.now() - loop))));
}
