// 🩺 فاحص التطبيق (23 ديسمبر، طلب المشرف): يفتح التطبيق المنشور كل 5 دقائق ويقارن المعروض لكل رحلة بالواقع.
// أي مشكلة تتكرر في فحصين ورا بعض ← تنبيه لمدالله فقط، مرة وحدة لكل مشكلة في اليوم. لو توقف وسيط التتبع يشغّله بنفسه.
// قراءة فقط: ما يعدّل رحلة ولا وقت. تجربة بدون إرسال: DRY=1 URL=http://localhost:8080/ node scripts/watch.mjs
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { OWNER, stdMin } from "./gate.mjs";
const URL_ = process.env.URL || "https://madallah4232.github.io/AJF/", DRY = !!process.env.DRY, REPO = process.env.GITHUB_REPOSITORY || "madallah4232/AJF";
const SB = "https://izhrblrbjdaujshzqqrp.supabase.co", KEY = process.env.SB_SERVICE_KEY, PRIV = process.env.VAPID_PRIVATE;
const VAPID_PUBLIC = "BMomC-1J0x_63i0lye7d6qV8aAH5loPmXSaC_xGo7ktQWBpgdcuSsBTwjRb62gbG1VUQIHWTaScBS0QpvooTufI";
const H = { apikey: KEY, ...(KEY && KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}), "Content-Type": "application/json" };
const rest = async (p, o) => { const r = await fetch(SB + "/rest/v1/" + p, { headers: H, signal: AbortSignal.timeout(10000), ...o }); if (!r.ok) throw new Error(p.split("?")[0] + " " + r.status); return r.json(); };
const rpc = (f, a) => rest("rpc/" + f, { method: "POST", body: JSON.stringify(a || {}) });
const toMin = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
const df = (a, b) => ((a - b) % 1440 + 2160) % 1440 - 720;

// rows = المعروض في اللوحة [{n, ino, t, ia, dur, g, cls, txt}] · J = بيانات التتبع · sheet = الرحلات المسجّل إقلاعها في الكوردنيتر شيت
export function audit({ rows, J, now, sheet = new Set(), nowS = Date.now() / 1000 }) {
  const P = [], add = (k, m) => P.push({ k, m });
  if (!J || !J.updated || nowS - J.updated > 900) { add("RELAY", "تتبع الرحلات متوقف من أكثر من 15 دقيقة — جاري تشغيله تلقائياً"); return P; }
  if (!J.frAt || nowS - J.frAt > 1800) { add("FR24", "بيانات Flightradar24 ما تحدّثت من نصف ساعة"); return P; }
  const fr = J.fr || {};
  for (const f of rows) {
    // 🔒 الإلغاء بموافقة المشرف فقط (حقل cxl في الجدول، والرحلة تختفي): أي «ألغيت» على اللوحة = خطأ
    if (/ألغيت/.test(f.txt)) { add("CXB" + f.n, `اللوحة تعرض ${f.n} «ألغيت» بدون موافقتك`); continue; }
    if (f.cls === "off" || f.cls === "cxl" || sheet.has(f.n)) continue;
    const i = fr[f.ino], o = fr[f.n], std = stdMin(f), shown = f.cls === "dly" ? toMin(f.txt) : null;
    const q = (e) => e && (e.cxq || e.s === "canceled"), up = i && ["departed", "landed"].includes(i.s);
    if ((q(o) || q(i)) && f.cls !== "dep" && std < 1440 /* منقولة بعد منتصف الليل: FR24 يلغي الموعد القديم */) add("CXL" + f.n, `Flightradar24 يعرض ${q(o) ? f.n : f.ino} ملغاة${up ? ` لكن طائرتها ${i.s === "landed" ? "وصلت الجوف" : "في الجو للجوف"}` : ""}. ما ألغيناها في التطبيق — تأكد من Amadeus، ولو ملغاة فعلاً أعطني موافقتك`);
    const gone = f.cls === "dep";
    if (o && o.s === "departed" && !gone) add("DEP" + f.n, `${f.n} أقلعت واللوحة تعرض «${f.txt}»`);
    if (gone || (o && o.s === "departed")) {
      const a = toMin((J.ata || {})[f.ino]), d = o && toMin(o.t);
      if (a != null && d != null && df(a, d) >= 0) add("ORD" + f.n, `${f.n}: وقت وصول طائرتها بعد وقت إقلاعها`);
      continue;
    }
    const onWay = i && ["delayed", "departed"].includes(i.s) && !(J.ata || {})[f.ino], eta = onWay ? toMin(i.t) : null;
    const flying = onWay && i.s === "departed", inLate = eta != null ? df(eta + f.g, std) : null;
    // الطائرة ما تلحق الموعد مهما صار، واللوحة ما تعرض تأخير
    const cant = onWay && (flying ? inLate >= 10 : df(now + f.dur * 0.75 + f.g, std) >= 10);
    if (cant && f.cls !== "dly") add("LATE" + f.n, `${f.n} متأخرة (طائرتها ${flying ? "في الجو" : "ما أقلعت لين الآن"}) واللوحة تعرض «${f.txt}»`);
    else if (cant && shown != null && inLate != null && Math.abs(df(shown, eta + f.g)) > 15) add("TIME" + f.n, `${f.n}: اللوحة تعرض «${f.txt}» والمتوقع حسب وصول طائرتها مختلف أكثر من 15 دقيقة`);
    else if (!cant && f.cls === "wait" && std < 1440 && df(now, std) >= 20) add("WAIT" + f.n, `${f.n} مضى على موعدها ${df(now, std)} دقيقة بدون أي تحديث — تحقق منها`);
  }
  return P;
}

// 🛰️ شاشة التتبع نفسها (23 ديسمبر، F3253): كان الفاحص يقرأ اللوحة فقط، والخطأ كان داخل شاشة التتبع
// trk = [{n, ino, no, txt}] النص المعروض في شاشة تتبع كل رحلة · no = الرحلة اللي تتابعها الشاشة (وصول أو مغادرة)
export function auditTrk({ trk, J, now }) {
  const P = [], fr = (J && J.fr) || {};
  for (const x of trk || []) {
    const add = (k, m) => P.push({ k: k + x.n, m });
    if (x.err || !x.txt) { add("TRKX", `شاشة تتبع ${x.n} ما فتحت${x.err ? ": " + x.err : ""}`); continue; }
    const inb = x.no === x.ino, e = fr[x.no], L = inb && (((J.rot || {})[x.no] || {}).legs || []).slice(-1)[0];
    if (e && ["canceled", "diverted"].includes(e.s)) continue;
    const flew = (e && ["departed", "landed"].includes(e.s)) || (inb && ((J.ata || {})[x.no] || (J.air || {})[x.no] || (L && L.no === x.no && L.rd)));
    if (flew && /لم تقلع/.test(x.txt)) add("TRK", `شاشة تتبع ${x.no} تعرض «لم تقلع بعد» وهي أقلعت${e && e.dep ? " " + e.dep : ""}`);
    if (!flew && e && e.s === "delayed" && /وصلت|هبطت/.test(x.txt)) add("TRKL", `شاشة تتبع ${x.no} تعرض وصولها وهي ما أقلعت لين الآن`);
    const eta = inb && e && e.s === "departed" ? toMin(e.t) : null;
    if (eta != null && df(now, eta) >= 20 && /باقي على الهبوط/.test(x.txt) && !/موقع مباشر/.test(x.txt)) add("TRKT", `شاشة تتبع ${x.no} تعرض وقتاً باقياً على الهبوط ووقت وصولها مضى`);
  }
  return P;
}

// يشتغل داخل الصفحة: يفتح شاشة تتبع كل رحلة اليوم ويقرأ المعروض فيها (يستخدمه tools/check.mjs بعد)
export const readTrk = async () => {
  const R = [];
  for (const f of flightsOn(TODAY)) {
    const o = { n: f.n, ino: f.ino };
    try {
      if (f.off || fidsRemark(f, TODAY)[0] === "cxl") continue;
      openTrack(f, TODAY); const el = document.getElementById("tkN") || document.getElementById("trk"), all = document.getElementById("trk");
      for (let i = 0; i < 50; i++) { await new Promise((r) => setTimeout(r, 400)); if (document.getElementById("tkK") && document.getElementById("tkK").textContent && !/جاري تحديد/.test(all.textContent)) break; }
      o.txt = all.innerText.replace(/\s+/g, " "); if (/جاري تحديد/.test(el.textContent)) o.err = "بقيت على «جاري تحديد الموقع»";
      o.no = (document.getElementById("trkT").textContent.match(/[A-Z0-9]{2}\d{2,4}/) || [""])[0];
    } catch (e) { o.err = String(e.message || e).slice(0, 100); }
    try { closeTrack(); } catch {}
    R.push(o);
  }
  return R;
};

async function look(b) {
  const out = { errs: [], rows: null, J: null };
  const cx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", timezoneId: "Asia/Riyadh" }), pg = await cx.newPage();
  pg.on("pageerror", (e) => out.errs.push(String(e.message || e).slice(0, 160)));
  try {
    await pg.goto(URL_ + "?w=" + Date.now(), { waitUntil: "load", timeout: 45000 });
    Object.assign(out, await pg.evaluate(async () => {
      await loadSched(); const J = await loadRelay(); NOW = riyadhNow();
      return { J, now: NOW.mins, day: iso(TODAY), rows: flightsOn(TODAY).map((f) => { const [cls, h] = fidsRemark(f, TODAY); return { n: f.n, ino: f.ino, t: f.t, ia: f.ia, dur: f.dur, g: minGT(f), cls, txt: h.replace(/<[^>]*>/g, "") }; }) };
    }));
    out.trk = await pg.evaluate(readTrk);
    out.ver = await pg.evaluate(async () => ((await (await fetch("sw.js?" + Date.now(), { cache: "no-store" })).text()).match(/ajf-v\d+/) || [""])[0]);
  } catch (e) { out.fail = String(e.message).slice(0, 160); }
  await cx.close(); return out;
}
async function sheetGone(day) { // المغادرة المسجّلة من الموظف تتقدّم: الفاحص ما يشوفها في الصفحة لأنه بدون دخول
  if (!KEY) return new Set();
  const r = await rest(`ajf_cs?select=flight,v&day=eq.${day}&k=in.(%22atd%22,%22act.push.s%22)`);
  return new Set(r.filter((x) => toMin(x.v) != null).map((x) => x.flight));
}
let wp = null;
async function tell(p) {
  console.log(`🚨 ${p.k}: ${p.m}`); if (DRY || !KEY || !PRIV) return;
  const day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
  if (!(await rpc("ajf_push_claim", { p_day: day, p_flight: "AUDIT", p_stage: p.k }))) return;
  if (!wp) { wp = (await import("web-push")).default; wp.setVapidDetails("https://madallah4232.github.io/AJF/", VAPID_PUBLIC, PRIV); }
  const msg = JSON.stringify({ title: "🩺 فاحص التطبيق", body: p.m, tag: "ajf-aud-" + p.k, url: "./" });
  for (const s of (await rpc("ajf_push_targets_emp")).filter((s) => String(s.emp) === OWNER))
    await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 3600, urgency: "high" }).catch((e) => console.log("send", e.statusCode || e.message));
}
const heal = (wf) => { if (DRY) return; try { execFileSync("gh", ["workflow", "run", wf, "--ref", "main", "-R", REPO], { stdio: "ignore" }); console.log("🔧 تشغيل", wf); } catch { console.log("ما قدرت أشغّل", wf); } };

async function main() {
  const { chromium } = createRequire(new URL("../tools/package.json", import.meta.url))("playwright-core");
  const exe = process.env.CHROME || ["/usr/bin/google-chrome", "/usr/bin/chromium"].find(existsSync), end = Date.now() + (+process.env.RUN_MIN || 0) * 60e3;
  let prev = new Set();
  do {
    const t0 = Date.now(); let P = [];
    try {
      const b = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
      const L = await look(b).finally(() => b.close());
      if (L.fail) P.push({ k: "OPEN", m: "التطبيق ما فتح أو توقف أثناء الفتح" });
      else {
        if (L.errs.length) P.push({ k: "JS", m: "خطأ برمجي في الصفحة: " + L.errs[0] });
        P.push(...audit({ rows: L.rows, J: L.J, now: L.now, sheet: await sheetGone(L.day) }), ...auditTrk({ trk: L.trk, J: L.J, now: L.now }));
        console.log(new Date().toISOString(), L.ver, L.rows.map((r) => `${r.n} ${r.txt}`).join(" · "), "|", P.length ? P.map((x) => x.k).join(",") : "✅ سليم");
      }
    } catch (e) { console.log("watch:", e.message); }
    for (const p of P) if (DRY || prev.has(p.k)) { if (p.k === "RELAY") heal("adsb.yml"); await tell(p).catch((e) => console.log("tell", e.message)); }
    prev = new Set(P.map((p) => p.k));
    if (Date.now() >= end) break;
    await new Promise((r) => setTimeout(r, Math.max(5000, 5 * 60e3 - (Date.now() - t0))));
  } while (Date.now() < end);
}
if (process.argv[1] && process.argv[1].endsWith("watch.mjs")) await main();
