// وسيط ADS-B: مواقع الطائرات الحية من adsb.lol (لا يسمح للمتصفح مباشرة)
// يكتب adsb.json في فرع live كل ~30 ثانية + جدول FR24 الفعلي (fr) كل دقيقة، ويرصد وقت الهبوط الفعلي (ATA) والإقلاع (ATD) في الجوف.
import { readFileSync, writeFileSync } from "node:fs";
import { execSync, execFileSync } from "node:child_process";
import { pushTick, loadSched } from "./push.mjs";

const html = readFileSync("index.html", "utf8");
const grab = (re) => { const m = html.match(re); if (!m) throw new Error("parse " + re); return m[0]; };
const C = Function(grab(/const C=\{[^}]*\};/) + "return C;")();
const FLIGHTS = Function("C", grab(/const FLIGHTS=\[[\s\S]*?\n\];/) + "return FLIGHTS;")(C);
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
// الجدول الفعلي من Google Sheet (نفس مصدر التطبيق وتنبيهات الجوال)، وإذا ما توفر أو كان ناقص نرجع للجدول المدمج في index.html
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const okFlight = (f) => f && HM.test(f.time) && Number.isInteger(f.dur) && Array.isArray(f.days) && (!f.inArr || HM.test(f.inArr));
let FL = FLIGHTS;
async function refreshSched() { const s = await loadSched(FLIGHTS); FL = Array.isArray(s) && s.length && s.every(okFlight) ? s : FLIGHTS; }
function flightsOn(iso, dow) {
  return FL.filter((f) => f.days.includes(dow) && (!f.until || iso <= f.until) && (!f.start || iso >= f.start) && !(f.cxl || []).includes(iso))
    .map((f) => ({ n: (f.altNo && f.altNo[dow]) || f.no, t: (f.alt && f.alt[dow]) || f.time, ino: (f.inAltNo && f.inAltNo[dow]) || f.inNo, ia: (f.inAlt && f.inAlt[dow]) || f.inArr, dur: f.dur }));
}
// ⏱️ نافذة الرحلات: الوسيط يشتغل بس من قبل كل رحلة لين بعدها (نفس حدود المراقبة تحت + هامش)، وبرّاها يطلع بنفسه
function inWindow(N) {
  const on = (iso, dow, m) => flightsOn(iso, dow).some((f) => {
    const a = Math.min(f.ia ? toMin(f.ia) - 200 : 1e9, toMin(f.t) - 40) - 20, b = toMin(f.t) + f.dur + 45;
    return m >= a && m <= b;
  });
  const Y = riyadh(Date.now() - 864e5);
  return on(N.iso, N.dow, N.mins) || on(Y.iso, Y.dow, N.mins + 1440); // رحلات أمس اللي تمتد بعد منتصف الليل
}
// 🌦️ الرصد الرسمي لمطار الجوف (METAR/TAF) كل 20 دقيقة وقت الرحلات ← wx.json في main
// (مهمة METAR المجدولة باقية احتياط، بس GitHub يأخرها ساعات فما نعتمد عليها وقت الرحلات)
const WXD = "/tmp/ajf-wx";
let wxAt = 0, wxLast = "";
async function wxTick() {
  if (Date.now() - wxAt < 20 * 60e3) return;
  wxAt = Date.now();
  const j = async (u) => { try { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); const x = r.ok ? await r.json() : []; return Array.isArray(x) ? x : []; } catch { return []; } };
  const m = await j("https://aviationweather.gov/api/data/metar?ids=OESK&format=json&hours=3");
  const t = await j("https://aviationweather.gov/api/data/taf?ids=OESK&format=json");
  if (!m.length && !t.length) return;
  const key = JSON.stringify([m, t]);
  if (key === wxLast) return;
  try {
    sh("git fetch -q --depth 1 origin +main:refs/remotes/origin/main");
    sh(`git -C ${WXD} checkout -q -f --detach origin/main 2>/dev/null || git worktree add -q -f --detach ${WXD} origin/main`);
    let old = {}; try { old = JSON.parse(readFileSync(WXD + "/wx.json", "utf8")); } catch {}
    if (JSON.stringify([old.metar, old.taf]) !== key) {
      writeFileSync(WXD + "/wx.json", JSON.stringify({ fetched: new Date().toISOString().slice(0, 19) + "Z", metar: m, taf: t }, null, 2) + "\n");
      sh(`git -C ${WXD} add wx.json && git -C ${WXD} commit -q -m "METAR OESK update [skip ci]" && git -C ${WXD} push -q origin HEAD:main`);
      console.log("wx: METAR updated");
    }
    wxLast = key;
  } catch (e) { console.log("wx failed", e.message); wxAt = Date.now() - 17 * 60e3; } // نعيد بعد 3 دقائق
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
        if (st === "canceled") e = { s: "canceled", t: "" };
        else if (st === "diverted") e = { s: "diverted", t: "" };
        else if (kind === "departures") {
          if (T.real.departure) e = { s: "departed", t: hm(T.real.departure), note: "إقلاع FR24 " + hm(T.real.departure) };
          else if (T.estimated.departure && T.estimated.departure - sch >= 300) e = { s: "delayed", t: hm(T.estimated.departure) };
        } else {
          if (T.real.arrival) e = { s: "landed", t: hm(T.real.arrival) };
          else if (T.real.departure) { const eta = T.estimated.arrival || T.other && T.other.eta; e = { s: "departed", t: eta ? hm(eta) : "", note: "أقلعت من المصدر " + hm(T.real.departure) }; }
          else if (T.estimated.departure && T.estimated.departure - T.scheduled.departure >= 300) e = { s: "delayed", t: hm(T.estimated.arrival || (sch + T.estimated.departure - T.scheduled.departure)) };
        }
        if (e) { if (reg) e.reg = reg; (day === iso ? out : prev)[no] = e; }
      }
    } catch (x) { console.log("fr24 board", x.message); }
  }
  return ok ? { out, next, regs, prev } : null;
}
const sh = (c) => execSync(c, { stdio: ["ignore", "pipe", "inherit"] }).toString();
// استرجاع بيانات اليوم السابقة (ATA/ATD) إن وجدت
let state = { date: "", ata: {}, atd: {}, low: {}, air: {}, fr: {}, reg: {} };
let boardAt = 0;
const Y0 = () => riyadh(Date.now() - 864e5);
const prevOf = (o) => ({ date: o.date, fr: o.fr || {}, ata: o.ata || {}, atd: o.atd || {}, air: o.air || {}, low: o.low || {} });
try {
  const old = JSON.parse(sh("git show origin/live:adsb.json 2>/dev/null || echo '{}'"));
  if (old.date === riyadh().iso) state = { ...state, ...old, prev: old.prev ? { air: {}, low: {}, ...old.prev } : undefined };
  else if (old.date === Y0().iso) state.prev = prevOf(old); // التشغيل بدأ بعد منتصف الليل: بيانات أمس تكمل
} catch {}
let lastOut = "", nearPrev = false, idleAt = 0, idleExit = false;
while (Date.now() - t0 < RUN_MS) {
  await refreshSched(); // كل 30 دقيقة فعلياً (التخزين داخل loadSched)
  const loop = Date.now(), N = riyadh();
  // منتصف الليل: بيانات أمس تنتقل لـ prev عشان الرحلات المتأخرة تكمل مراقبتها بعد 12
  if (state.date !== N.iso) state = { date: N.iso, ata: {}, atd: {}, low: {}, air: {}, fr: {}, reg: {}, prev: state.date === Y0().iso ? prevOf(state) : state.prev };
  if (!state.prev || state.prev.date !== Y0().iso) state.prev = prevOf({ date: Y0().iso }); // ما فيه بيانات أمس: جدول FR24 يعبّيها
  const Y = Y0(), P = state.prev && state.prev.date === Y.iso && N.mins < 720 ? state.prev : null; // نكمل رحلات أمس لين 12 الظهر بحد أقصى
  if (loop - boardAt >= (nearPrev ? 25e3 : 55e3)) { const n2 = riyadh(Date.now() + 864e5).iso, b = await fr24Board(N.iso, n2, P ? Y.iso : ""); if (b) { if (P) P.fr = { ...P.fr, ...b.prev }; state.reg = { ...(state.reg || {}), ...b.regs }; state.fr = b.out; state.frx = { date: n2, cxl: b.next }; state.frAt = Math.round(Date.now() / 1000); boardAt = loop; } }
  const want = [];
  // الرحلة المتأخرة: نافذة المراقبة تمشي مع الوقت المتوقع الجديد (من جدول FR24) مو المجدول
  const late = (fr, no) => { const e = (fr || {})[no]; return e && (e.s === "delayed" || e.s === "departed") ? e : null; };
  const tMin = (t, base) => { let m = toMin(t); while (m < base - 720) m += 1440; return m; };
  for (const f of flightsOn(N.iso, N.dow)) {
    const li = f.ino && late(state.fr, f.ino), lo = late(state.fr, f.n) || li;
    const ia = f.ia && toMin(f.ia), eta = li && li.t ? Math.max(ia, tMin(li.t, ia)) : ia;
    if (f.ino && f.ia && !state.ata[f.ino] && N.mins >= ia - 200 && (N.mins <= eta + 90 || li)) want.push({ no: f.ino, kind: "in" });
    if (N.mins >= toMin(f.t) - 40 && (N.mins <= toMin(f.t) + f.dur + 30 || (lo && !state.atd[f.n] && N.mins <= toMin(f.t) + 600))) want.push({ no: f.n, kind: "out" });
  }
  // رحلات أمس اللي عدّت منتصف الليل وهي متأخرة أو في الجو
  // FR24 أحياناً ينقل الرحلة المتأخرة ليوم اليوم (مثل NP109): نأخذها من جدول اليوم إذا رقمها مو من رحلات اليوم
  const todayNos = new Set(flightsOn(N.iso, N.dow).flatMap((f) => [f.n, f.ino]));
  const lateY = (no, base) => { const t = !todayNos.has(no) && late(state.fr, no); if (t) return (P.fr[no] = { ...t }); const e = late(P.fr, no); return e && e.t && tMin(e.t, base) >= 1380 ? e : null; };
  if (P) for (const f of flightsOn(Y.iso, Y.dow)) {
    const li = f.ino && f.ia && lateY(f.ino, toMin(f.ia)), lo = lateY(f.n, toMin(f.t));
    if (li && !P.ata[f.ino]) want.push({ no: f.ino, kind: "in", P });
    if ((lo || li) && !P.atd[f.n] && !(lo && lo.s === "departed" && N.mins > 240)) want.push({ no: f.n, kind: "out", P });
  }
  // برّا نافذة الرحلات وما فيه رحلة نتابعها (ولا متأخرة) 3 دقائق متواصلة ← نطلع، والجدولة تشغّلنا قبل الرحلة الجاية
  if (want.length || inWindow(N)) idleAt = 0;
  else if (!idleAt) idleAt = loop;
  else if (loop - idleAt >= 3 * 60e3) { idleExit = true; console.log("outside flight window, exiting"); break; }
  await wxTick();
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
      if (S.air[w.no] && d < 12 && (a.alt_baro === "ground" || (alt < 800 && gs < 100))) S.ata[w.no] = fmt(tl);          // على الأرض في الجوف
      else if (S.air[w.no] && d < 25 && alt < 3500) S.low[w.no] = { m: tl, d: Math.round(d) };                      // في الاقتراب النهائي
    } else if (!S.atd[w.no] && d < 30 && alt > 300 && alt < 8000 && gs > 120) S.atd[w.no] = fmt(tl - Math.round(d / (gs * 1.852) * 60) - 1); // أقلعت للتو
  }
  // اختفت الإشارة في الاقتراب النهائي أكثر من 4 دقائق = هبطت (تقريبي مبني على آخر رصد)
  for (const S of P ? [state, P] : [state]) for (const [no, L] of Object.entries(S.low)) if (!S.ata[no] && !ac[cs(no)] && (riyadh().mins - L.m + 1440) % 1440 >= 4 && (riyadh().mins - L.m + 1440) % 1440 < 600) S.ata[no] = "~" + fmt(L.m + Math.max(1, Math.round(L.d / 4)));
  const body = { date: state.date, ata: state.ata, atd: state.atd, low: state.low, air: state.air, fr: state.fr, reg: state.reg || {}, frx: state.frx, frAt: state.frAt, want: want.map((w) => cs(w.no)), ac, ...(P ? { prev: { date: P.date, fr: P.fr, ata: P.ata, atd: P.atd } } : {}) };
  const out = JSON.stringify(body);
  if (out !== lastOut || Date.now() - (state.pushed || 0) > 3 * 60e3) {
    writeFileSync("adsb.json", JSON.stringify({ updated: Math.round(Date.now() / 1000), ...body }));
    try {
      sh("git add -f adsb.json && git commit -q --amend -m 'adsb live' --allow-empty && git push -q -f origin HEAD:live");
      lastOut = out; state.pushed = Date.now();
    } catch (e) { console.log("push failed", e.message); }
  }
  await pushTick(state, N, FLIGHTS); // تنبيهات الوصول على جوالات الموظفين
  console.log(new Date().toISOString(), want.map((w) => w.no).join(","), Object.keys(ac).join(","), JSON.stringify(state.ata));
  // رحلة وصول قريبة من الجوف (أقل من 250 كم أو في الاقتراب): نرصد كل 10 ثواني بدل 30 عشان يطلع الهبوط بسرعة
  const near = nearPrev = want.some((w) => w.kind === "in" && (state.low[w.no] || (ac[cs(w.no)] && dist([ac[cs(w.no)].lat, ac[cs(w.no)].lon], AJF) < 250)));
  await new Promise((r) => setTimeout(r, Math.max(2000, (near ? 10e3 : STEP) - (Date.now() - loop))));
}
// انتهى وقت التشغيلة ونحن وسط نافذة الرحلات ← نشغّل التالية بأنفسنا فوراً (ما ننتظر جدولة GitHub اللي تتأخر)
if (!idleExit && process.env.GH_TOKEN && process.env.GITHUB_REPOSITORY) {
  try {
    const r = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/actions/workflows/adsb.yml/dispatches`, {
      method: "POST", headers: { authorization: "Bearer " + process.env.GH_TOKEN, accept: "application/vnd.github+json" }, body: JSON.stringify({ ref: "main" }) });
    console.log("next relay run dispatched", r.status);
  } catch (e) { console.log("dispatch failed", e.message); }
}
process.exit(0);
