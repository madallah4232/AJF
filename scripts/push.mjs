// تنبيهات وصول الرحلات على الجوال (Web Push) — يستدعيها وسيط ADS-B كل 30 ثانية.
// المراحل لكل رحلة وصول: أقلعت من محطتها ← قبل 10 دقائق ← قبل 5 دقائق ← هبطت. كل تنبيه يحل محل اللي قبله (نفس tag).
// الوقت المتوقع من موقع الطائرة الحي (adsb-relay: etaLeft)، ولو تغيّر 5 دقائق أو أكثر بعد التنبيه ينرسل تنبيه «تعديل».
// يحتاج أسرار GitHub: SB_SERVICE_KEY و VAPID_PRIVATE. بدونها ما يسوي شيء.

const SB_URL = "https://izhrblrbjdaujshzqqrp.supabase.co";
const VAPID_PUBLIC = "BMomC-1J0x_63i0lye7d6qV8aAH5loPmXSaC_xGo7ktQWBpgdcuSsBTwjRb62gbG1VUQIHWTaScBS0QpvooTufI";
const SCHED = "https://docs.google.com/spreadsheets/d/15lfKxUHljob3uZ2xaSbvXE3L813g4apDTVQHhQshPn8/gviz/tq?tqx=out:csv&headers=1&sheet=SCHED";
const KEY = process.env.SB_SERVICE_KEY, PRIV = process.env.VAPID_PRIVATE;

const pad = (n) => String(n).padStart(2, "0");
const toMin = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
const fmt = (m) => pad(Math.floor((((m % 1440) + 1440) % 1440) / 60)) + ":" + pad(((m % 60) + 60) % 60);

import { trusted, makeAudience, OWNER } from "./gate.mjs";
import { makeDuty } from "./duty.mjs";
import { makeRotation } from "./rotation.mjs";
import { makeWd } from "./wdnotify.mjs";
let wp = null, ready = null, sched = null, schedAt = 0, dutyTick = null, rotTick = null, wdTick = null, aud = null;
async function init() {
  if (!KEY || !PRIV) { console.log("push: secrets missing, disabled"); return false; }
  try { wp = (await import("web-push")).default; } catch { console.log("push: web-push not installed"); return false; }
  wp.setVapidDetails("https://madallah4232.github.io/AJF/", VAPID_PUBLIC, PRIV);
  // خادم Apple يقرأ topic كـ base64url: طول من مضاعفات 4 زائد 1 (مثل SV1383CLS) مرفوض بخطأ 400 وما يوصل للآيفون
  const W = wp; wp = { sendNotification: (s, m, o) => W.sendNotification(s, m, o && o.topic && o.topic.length % 4 === 1 ? { ...o, topic: o.topic.length < 32 ? o.topic + "0" : o.topic.slice(0, -1) } : o) };
  return true;
}
async function rpc(fn, args) {
  const r = await fetch(SB_URL + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}), "Content-Type": "application/json" }, body: JSON.stringify(args || {}), signal: AbortSignal.timeout(10000) });
  if (!r.ok) throw new Error(fn + " " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}
// جدول الرحلات من Google Sheet (نفس مصدر التطبيق)، كل 30 دقيقة، وإلا جدول index.html
export async function loadSched(fallback) {
  if (sched && Date.now() - schedAt < 30 * 60e3) return sched;
  try {
    const t = await (await fetch(SCHED + "&t=" + Date.now(), { signal: AbortSignal.timeout(10000) })).text();
    const m = t.match(/"(\{""reviewed""[\s\S]*\})"/);
    const j = m && JSON.parse(m[1].replace(/""/g, '"'));
    if (j && Array.isArray(j.flights) && j.flights.length >= 3) { sched = j.flights; schedAt = Date.now(); return sched; }
  } catch (e) { console.log("push: sched", e.message); }
  return sched || fallback;
}
function arrivals(F, iso, dow) {
  return F.filter((f) => f.inNo && (f.days.includes(dow) || (f.extra && f.extra.includes(iso))) && !(f.cxl && f.cxl.includes(iso)) && (!f.until || iso <= f.until) && (!f.start || iso >= f.start))
    .map((f) => { const x = (f.dt && f.dt[iso]) || {}; return { ino: (f.inAltNo && f.inAltNo[dow]) || f.inNo, ia: x.ia || (f.inAlt && f.inAlt[dow]) || f.inArr,
      n: (f.altNo && f.altNo[dow]) || f.no, t: x.t || (f.alt && f.alt[dow]) || f.time, from: f.dest, airline: f.airline }; });
}
const wrap = (m) => ((m % 1440) + 2160) % 1440 - 720; // فرق دقائق مع عبور منتصف الليل (-720..720)
// الوقت المتوقع لرحلة في الجو: الرصد الحي أولاً (خلال 25 دقيقة)، وإلا تقدير FR24. بدون أي منهما = null (ما نخمّن من الجدول)
export function etaOf(f, state) {
  const E = (state.eta || {})[f.ino];
  if (E && Date.now() / 1000 - E.at <= 25 * 60 && toMin(E.t) != null) return { m: toMin(E.t), live: true, off: !!E.off };
  const fr = (state.fr || {})[f.ino];
  const m = toMin((fr && fr.s === "departed" && fr.t) || "");
  return m == null ? null : { m, live: false };
}
// وقت إقلاع رحلة المغادرة المرتبطة (FR24 أو ADS-B) بالدقائق، أو null — أي هبوط مسجّل بعد Off-block (الإقلاع − 10) مستحيل
export function depMin(f, state) {
  const d = (state.fr || {})[f.n], a = (state.atd || {})[f.n];
  const m = toMin(String((d && d.s === "departed" && d.t) || a || "").replace(/[~@]/g, ""));
  return m == null ? null : m;
}
export const impossibleLand = (f, state, t) => { const dm = depMin(f, state), m = toMin(String(t || "").replace(/[~@]/g, "")); return dm != null && m != null && wrap(m - (dm - 10)) >= 0; };
const landed = (f, state) => (state.ata || {})[f.ino] || ((state.fr || {})[f.ino] && state.fr[f.ino].s === "landed");
// المرحلة الحالية لرحلة وصول، أو null. كل الأوقات من بوابة المراجعة فقط (gate.mjs): غير مؤكد = ما ينرسل شي
export function stageOf(f, state, nowMin) {
  const fr = (state.fr || {})[f.ino], ata = String((state.ata || {})[f.ino] || "");
  if (fr && (fr.s === "canceled" || fr.s === "diverted")) return null;
  const m = trusted(f.ino, state);
  if (ata && !/[~≈]/.test(ata)) { // هبوط فعلي: مرصود على الأرض أو سجّله موظف. الهبوط التقديري (~) ما ينرسل عليه تنبيه
    if (m == null || wrap(nowMin - m) > 20 || wrap(nowMin - m) < -5) return null; // هبوط قديم (مثلاً بعد إعادة تشغيل الوسيط)
    if (impossibleLand(f, state, fmt(m))) return null; // هبوط بعد إقلاع رحلة المغادرة = غلط
    return { stage: "land", t: fmt(m) };
  }
  if (ata || (fr && fr.s === "landed") || m == null) return null;
  const left = wrap(m - nowMin);
  if (left < 1 || left > 10) return { stage: "", eta: m, live: true }; // بعيدة: نتابع الوقت بس بدون تنبيه
  return { stage: left <= 5 ? "5" : "10", t: fmt(m), eta: m, live: true, left };
}
// 🛬 (26 ديسمبر) هبوط من FR24 بدون تسجيل موظف: الرصد عندنا ينقطع قبل الجوف بحوالي 50 كم، بس FR24 أحياناً يعطي وقت الهبوط خلال دقائق
// (NP109 يوم 26: انقطعت 23:13 على 49 كم، وFR24 «هبطت 23:27» ظهر 23:29). ينرسل بس لو:
// وقت FR24 يتفق مع وقتنا المتوقع المؤكد بفرق 5 دقائق أو أقل، وبعد آخر رصد بـ3–22 دقيقة (مو وقت الإقفال الوهمي بعد ~30 دقيقة)، وخلال 10 دقائق من الهبوط.
// تجريبي (LAND_FR_TEST): للمالك فقط عشان يقارنه بالهبوط الفعلي، لين يقول «عمّمها». للتراجع: «رجّع تنبيه الهبوط»
export const LAND_FR_TEST = true;
export function landFr(f, state, nowMin, nowS = Date.now() / 1000) {
  const fr = (state.fr || {})[f.ino], ata = String((state.ata || {})[f.ino] || ""), E = (state.eta || {})[f.ino];
  if (!fr || fr.s !== "landed" || !fr.t || fr.note || (ata && !/[~≈]/.test(ata))) return null; // note = وقت عدّلناه (هبوط تقديري)
  if (!E || !E.ok || !E.at || !(state.air || {})[f.ino]) return null;
  const m = toMin(fr.t), e = toMin(E.t), seen = Math.round(nowMin - (nowS - E.at) / 60); // وقت آخر رصد حي بالدقائق
  if (m == null || e == null || Math.abs(wrap(m - e)) > 5) return null;
  const gap = wrap(m - seen); if (gap < 3 || gap > 22) return null;
  const age = wrap(nowMin - m); if (age < 0 || age > 10) return null;
  if (impossibleLand(f, state, fr.t)) return null;
  return { stage: "land", t: fr.t, approx: true };
}
// 🛬 (27 ديسمبر) الهبوط المحسوب من آخر رصد: الطائرة تختفي على بعد ~50 كم وتهبط بعدها بـ 16 دقيقة تقريباً (+0.15 دقيقة لكل كم فوق 50).
// انقاس على 12 هبوط (18–26 ديسمبر: Touchdown من MVT ناس + تسجيل الموظفين): أكبر فرق 4 دقائق. ينرسل بعد الهبوط المحسوب بدقيقتين
// بشرط: الوصول مؤكد (بوابة المراجعة)، آخر رصد بين 40 و80 كم، الإشارة منقطعة، ما فيه هبوط مسجّل، ولا ملغاة/محوّلة.
// تجريبي (LAND_M_TEST): للمالك فقط، لين يقول «عمّمها». للتراجع: «رجّع تنبيه الهبوط»
export const LAND_M_TEST = true;
export function landModel(f, state, nowMin, nowS = Date.now() / 1000) {
  const E = (state.eta || {})[f.ino], ata = String((state.ata || {})[f.ino] || ""), fr = (state.fr || {})[f.ino];
  if (!E || !E.ok || !E.at || !(state.air || {})[f.ino] || (ata && !/[~≈]/.test(ata))) return null;
  if (fr && (fr.s === "canceled" || fr.s === "diverted")) return null;
  if (!(E.d >= 40 && E.d <= 120) || nowS - E.at < 180) return null; // (31 ديسمبر) لين 120 كم: SV1382 تختفي أحياناً على 100–110 كم
  const td = Math.round(nowMin - (nowS - E.at) / 60 + 16 + 0.15 * (E.d - 50));
  const after = wrap(nowMin - td); if (after < 2 || after > 15) return null;
  if (impossibleLand(f, state, fmt(td))) return null;
  return { stage: "land", t: fmt(td), approx: true };
}
// 🛬 (31 ديسمبر) احتياط لرحلة ما طلع لها أي تنبيه هبوط (مثل SM321 يوم 31: إشارتها ما ثبتت دقيقتين فما تأكد وقتها):
// لما FR24 يقفلها «هبطت» — وهذا يصير وقت الهبوط أو بعده، ما يصير قبله — ينرسل «هبطت» بدون وقت (نفس قاعدة «أقلعت» بدون وقت لو الوقت غير مؤكد).
// تجريبي (LAND_FB_TEST): للمالك فقط. للتراجع: «رجّع تنبيه الهبوط»
export const LAND_FB_TEST = true;
export function landFb(f, state, nowMin) {
  const fr = (state.fr || {})[f.ino], ata = String((state.ata || {})[f.ino] || "");
  if (!fr || fr.s !== "landed" || !fr.t || (ata && !/[~≈]/.test(ata)) || !(state.air || {})[f.ino]) return null;
  const age = wrap(nowMin - toMin(fr.t)); if (!(age >= 0 && age <= 45)) return null;
  return { stage: "land", t: "", nt: true };
}
// 🛫 أقلعت من محطة القدوم، مرة وحدة: ننتظر لين يتأكد وقت الوصول (حتى 10 دقائق)، وإذا ما تأكد ينرسل الإقلاع بدون وقت وصول
export function depOf(f, state, nowMin) {
  if (landed(f, state)) return null;
  const fr = (state.fr || {})[f.ino];
  if (!fr || fr.s !== "departed") return null; // الإقلاع الفعلي المسجّل في FR24 فقط
  const dep = toMin(fr.dep || "");
  if (dep == null || wrap(nowMin - dep) < 0 || wrap(nowMin - dep) > 40) return null; // إقلاع قديم (بعد إعادة تشغيل)
  const m = trusted(f.ino, state);
  if (m == null && wrap(nowMin - dep) < 10) return null;
  if (m != null && wrap(m - nowMin) < 13) return null; // قريبة: تنبيه الـ10 دقائق يكفي
  return { stage: "dep", dep: fmt(dep), eta: m != null ? fmt(m) : "", live: true };
}
// 🛫 (2 يناير) تنبيه «أقلعت» فوري أول ما يظهر الإقلاع في FR24، بدون انتظار وقت وصول مؤكد (كان ينتظر لين 10 دقائق: SM323 أقلعت 19:50 والتنبيه 20:03).
// وقت الوصول ينكتب بس لو مؤكد، وإلا «في الجو» ويجي الوقت في تنبيهات القرب. تجريبي (DEP_NOW_TEST): للمالك فقط، وتنبيه الموظفين يبقى مثل ما هو
// (وما يتكرر عند المالك). للتراجع: «رجّع تنبيه الإقلاع»
export const DEP_NOW_TEST = true;
export function depNow(f, state, nowMin) {
  if (landed(f, state)) return null;
  const fr = (state.fr || {})[f.ino];
  if (!fr || fr.s !== "departed") return null;
  const dep = toMin(fr.dep || "");
  if (dep == null || wrap(nowMin - dep) < 0 || wrap(nowMin - dep) > 40) return null;
  const m = trusted(f.ino, state);
  if (m != null && wrap(m - nowMin) < 13) return null;
  return { stage: "dep", dep: fmt(dep), eta: m != null ? fmt(m) : "", live: true };
}
const depEarly = new Set(); // رحلات وصل المالك فيها الإقلاع الفوري (عشان ما يتكرر عنده تنبيه الموظفين)
function payload(f, s, iso) {
  const head = `${f.ino} من ${f.from}`;
  const next = f.n && f.t ? ` · المغادرة ${f.n} ${f.t}` : "";
  const ap = "≈"; // أي وقت متوقع تقديري (بفارق 5 دقائق كحد أقصى بين المصدرين)
  let title = (s.stage === "land" ? "🛬 " : "✈️ ") + head, body;
  if (s.stage === "land" && s.nt) body = `هبطت${next}`;
  else if (s.stage === "land") body = s.approx ? `هبطت تقريباً الساعة ${s.t}${next}` : `هبطت الساعة ${s.t}${next}`; // بدون عبارات داخلية (انقطاع الرصد) — ما تفيد الموظف (17 ديسمبر)
  else if (s.stage === "dep") { title = "🛫 " + f.ino + " أقلعت من " + f.from; body = (s.dep ? `الإقلاع ${s.dep}` : "في الجو") + (s.eta ? ` · الوصول المتوقع ${ap}${s.eta}` : "") + next; }
  else if (s.stage === "upd") { title = "⚠️ تعديل وصول " + head; body = `الوصول المتوقع الآن ${ap}${s.t} بدل ${s.was}${next}`; }
  else body = `تصل خلال ${s.left === 1 ? "دقيقة" : s.left === 2 ? "دقيقتين" : s.left + " دقائق"} · المتوقع ${ap}${s.t}${next}`;
  return JSON.stringify({ title, body, tag: "ajf-" + iso + "-" + f.ino, url: "./" });
}
// تنبيه المشرف: طلب دخول جديد بانتظار الموافقة (كل دقيقة تقريباً، مرة لكل عدد جديد في اليوم)
let admAt = 0;
async function adminTick(N) {
  if (Date.now() - admAt < 55e3) return; admAt = Date.now();
  let rows; try { rows = await rpc("ajf_admin_alerts"); } catch (e) { if (!/404|PGRST202/.test(e.message)) console.log("push: admin", e.message); return; }
  for (const x of rows || []) {
    const id = x.endpoint.slice(-24);
    if (!(await rpc("ajf_push_claim", { p_day: N.iso, p_flight: "ADM", p_stage: id + "-" + x.pending }).catch(() => false))) continue;
    const msg = JSON.stringify({ title: "👤 طلب دخول جديد", body: x.pending === 1 ? "موظف بانتظار موافقتك على الدخول للوحة — اضغط للمراجعة" : `${x.pending} طلبات بانتظار موافقتك على الدخول للوحة — اضغط للمراجعة`, tag: "ajf-admin", url: "./?acct" });
    try { await wp.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, msg, { TTL: 6 * 3600, urgency: "high", topic: "adminreq" }); console.log("push: admin pending", x.pending); }
    catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: x.endpoint }).catch(() => {}); else console.log("push: admin send", e.statusCode || e.message); }
  }
}
// 🔒 الراديو ورسائله مقفولة مؤقتاً بطلب المشرف (2026-11-19): لا تنبيه كلام ولا رسائل مكتوبة على شاشة القفل.
// دعوات التحدي ⚔️ تبقى شغالة. ملف radio.js انحذف نهائياً (2026-11-23) — يرجع من تاريخ git لو انطلب
const RADIO_LOCK = true;
// 📻 تنبيهات المشرف المكتوبة (من صفحة الراديو في التطبيق) ← كل الموظفين المشتركين، حتى والجوال مقفل
async function bcTick(N) {
  // ajf_bc_due2 ترجع المستلمين (للتنبيه الموجّه لموظفين محددين)؛ لو ما انضاف ملف bc_to.sql نرجع للقديمة (لكل الموظفين فقط)
  let rows, v2 = true;
  try { rows = await rpc("ajf_bc_due2"); }
  catch (e) { v2 = false; try { rows = await rpc("ajf_bc_due"); } catch (e2) { if (!/404|PGRST202/.test(e2.message)) console.log("push: bc", e2.message); return; } }
  for (const x of rows || []) {
    if (!(await rpc("ajf_push_claim", { p_day: N.iso, p_flight: "BC", p_stage: String(x.id) }).catch(() => false))) continue;
    const body = String(x.body || "").slice(0, 300);
    // 🔐 تنبيه أمان من النظام نفسه (مثل: مشرف أعاد تعيين رقم موظف) يوصل لمدالله فقط حتى مع قفل الراديو
    const sec = body.startsWith("🔐") && x.name === "أمان التطبيق" && Array.isArray(x.to_emps) && x.to_emps.length === 1;
    if (RADIO_LOCK && !body.startsWith("⚔️") && !sec) continue;
    // ⚔️ دعوة تحدي: تفتح صفحة التحديات مباشرة، وما لها فايدة بعد مهلة القبول (60 ثانية)
    const du = body.startsWith("⚔️");
    const msg = JSON.stringify(du ? { title: "⚔️ تحدي من " + (x.name || "زميلك"), body: body.replace(/^⚔️\s*/, ""), tag: "ajf-du-" + x.id, url: "./?duel", ri: true }
      : sec ? { title: "🔐 أمان التطبيق", body: body.replace(/^🔐\s*/, ""), tag: "ajf-sec-" + x.id, url: "./", ri: true }
      : { title: (x.urgent ? "🚨 عاجل · " : "📢 ") + (x.name || "المشرف"), body, tag: "ajf-bc-" + x.id, url: "./?bc", ri: !!x.urgent });
    const to = v2 && Array.isArray(x.to_emps) && x.to_emps.length ? new Set(x.to_emps.map(String)) : null;
    const subs = to ? (await rpc("ajf_push_targets_emp")).filter((s) => to.has(String(s.emp))) : await rpc(v2 ? "ajf_push_targets_emp" : "ajf_push_targets");
    let ok = 0;
    await Promise.all(subs.map(async (s) => {
      try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: du ? 75 : 6 * 3600, urgency: "high", topic: ("bc" + x.id).slice(0, 32) }); ok++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("push: bc send", e.statusCode || e.message); }
    }));
    console.log(`push: BC ${x.id}${to ? " (موجّه)" : ""} → ${ok}/${subs.length}`);
  }
}
// 🛂 مراجعة المشرف لحالات اشتراطات السفر: طلب جديد ← المشرف المحوَّل له، وحكم المشرف ← الموظف اللي طلب (حتى والجوال مقفل)
// ما يتأثر بقفل الراديو. يحتاج ملف supabase/tv_review.sql؛ بدونه يتجاهل بصمت
async function tvrTick(N) {
  let rows; try { rows = await rpc("ajf_tvr_due"); } catch (e) { if (!/404|PGRST202/.test(e.message)) console.log("push: tvr", e.message); return; }
  if (!rows || !rows.length) return;
  let subs = null;
  for (const x of rows) {
    if (!(await rpc("ajf_push_claim", { p_day: N.iso, p_flight: "TVR", p_stage: x.id + "-" + x.kind }).catch(() => false))) continue;
    subs = subs || await rpc("ajf_push_targets_emp");
    const to = subs.filter((s) => String(s.emp) === String(x.target));
    const t = String(x.title || "").slice(0, 120);
    const msg = JSON.stringify(x.kind === "new"
      ? { title: "🛂 طلب مراجعة من " + (x.name || "موظف"), body: (t ? t + " · " : "") + (x.lv === "x" ? "الحكم: لا يُقبل" : "الحكم: يُقبل بشرط") + " — اضغط للمراجعة", tag: "ajf-tvr-" + x.id, url: "./?tvr=" + x.id, ri: true }
      : { title: (x.verdict === "ok" ? "✅ Ok to Board — " : "⛔ Don't Board — ") + "رد " + (x.sup_name || "المشرف"), body: (t ? t + "\n" : "") + String(x.reason || "").slice(0, 200), tag: "ajf-tvr-" + x.id, url: "./?tvr=" + x.id, ri: true });
    let ok = 0;
    await Promise.all(to.map(async (s) => {
      try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 3 * 3600, urgency: "high", topic: ("tvr" + x.id).slice(0, 32) }); ok++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("push: tvr send", e.statusCode || e.message); }
    }));
    console.log(`push: TVR ${x.id} ${x.kind} → ${ok}/${to.length}`);
  }
}
let busy = false, bcBusy = false, bcTimer = null;
async function bcFast() {
  if (bcBusy) return; bcBusy = true;
  const N = { iso: new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10) };
  try { await bcTick(N); }
  catch (e) { console.log("push: bc", e.message); }
  try { await tvrTick(N); }
  catch (e) { console.log("push: bc", e.message); }
  finally { bcBusy = false; }
}
// 📻 أحد يتكلم على الراديو ← تنبيه على شاشة القفل لكل الموظفين المشتركين باسم المتكلم (يُفحص كل 5 ثواني)
// مرة وحدة بس كل 10 دقائق مهما تكرر الكلام (طلب المشرف: كان يطلع مع كل ضغطة وهذا مزعج)
const VC_GAP = 10 * 60e3;
let vcBusy = false, vcTimer = null, vcLast = 0;
async function vcTick() {
  if (RADIO_LOCK) return;
  if (vcBusy) return; vcBusy = true;
  try {
    const since = new Date(Date.now() - 90e3).toISOString();
    const r = await fetch(SB_URL + "/rest/v1/ajf_bc?select=id,name,emp&kind=eq.voice&at=gt." + encodeURIComponent(since) + "&order=id",
      { headers: { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}) }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) { console.log("push: vc", r.status); return; }
    const rows = await r.json();
    if (!rows.length) return;
    const iso = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    let subs = null;
    for (const x of rows) {
      if (!(await rpc("ajf_push_claim", { p_day: iso, p_flight: "VC", p_stage: String(x.id) }).catch(() => false))) continue;
      if (Date.now() - vcLast < VC_GAP) { console.log(`push: VC ${x.id} skipped (أقل من 10 دقائق من آخر تنبيه)`); continue; }
      // حجز فترة الـ10 دقائق في القاعدة عشان لو اشتغل وسيطين مع بعض ما يتكرر التنبيه
      if (!(await rpc("ajf_push_claim", { p_day: iso, p_flight: "VC10", p_stage: String(Math.floor(Date.now() / VC_GAP)) }).catch(() => false))) { vcLast = Date.now(); continue; }
      vcLast = Date.now();
      subs = subs || await rpc("ajf_push_targets");
      const msg = JSON.stringify({ title: "📻 " + (x.name || "زميلك") + " يتكلم على الراديو", body: "افتح التطبيق عشان تسمع", tag: "ajf-vc", url: "./" });
      let ok = 0;
      await Promise.all(subs.map(async (s) => {
        try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 120, urgency: "high", topic: "vc" }); ok++; }
        catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("push: vc send", e.statusCode || e.message); }
      }));
      console.log(`push: VC ${x.id} → ${ok}/${subs.length}`);
    }
  } catch (e) { console.log("push: vc", e.message); }
  finally { vcBusy = false; }
}

export async function pushTick(state, N, fallbackFlights) {
  if (busy) return; busy = true;
  try {
    if (ready === null) ready = await init();
    if (!ready) return;
    // 🧹 الراديو مقفول نهائياً: ما نفحص رسائل الصوت كل 5 ثواني (يوفّر ~17 ألف طلب يومياً على Supabase). يرجع لو انفتح الراديو
    if (!vcTimer && !RADIO_LOCK) { vcTimer = setInterval(vcTick, 5000); vcTimer.unref?.(); vcTick(); }
    // التنبيهات المكتوبة ودعوات التحدي تنفحص كل 5 ثواني (دعوة التحدي مهلتها 60 ثانية بس)
    if (!bcTimer) { bcTimer = setInterval(bcFast, 5000); bcTimer.unref?.(); }
    await adminTick(N).catch((e) => console.log("push: admin", e.message));
    const F = await loadSched(fallbackFlights);
    // وقت الهبوط اللي اعتمده موظف من التطبيق يتقدّم على الرصد التلقائي
    const man = await rpc("ajf_ata_day", { p_day: N.iso }).catch(() => null);
    // تنبيه تجريبي يطلبه المشرف من صفحة الحساب (يُسجَّل كـ PUSHTEST بوقت الطلب)
    if (man && man.PUSHTEST) {
      const tm = toMin(man.PUSHTEST), age = tm == null ? 99 : N.mins - tm;
      if (age >= 0 && age <= 5 && (await rpc("ajf_push_claim", { p_day: N.iso, p_flight: "PUSHTEST", p_stage: man.PUSHTEST }).catch(() => false))) {
        // يوصل لصاحب الطلب فقط (كان يوصل لكل الموظفين)
        const rq = await fetch(SB_URL + "/rest/v1/ajf_ata?select=emp&flight=eq.PUSHTEST&day=eq." + N.iso, { headers: { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}) }, signal: AbortSignal.timeout(8000) }).then((r) => r.ok ? r.json() : []).catch(() => []);
        const who = rq[0] && String(rq[0].emp);
        const subs = who ? (await rpc("ajf_push_targets_emp")).filter((s) => String(s.emp) === who) : [], msg = JSON.stringify({ title: "🔔 تنبيه تجريبي · رحلات الجوف", body: "هذا شكل تنبيه وصول الرحلة: يوصلك عند إقلاعها من محطتها، ثم قبل الوصول بـ10 دقائق، ثم 5، ثم عند الهبوط.", tag: "ajf-test", url: "./" });
        let ok = 0;
        await Promise.all(subs.map(async (x) => { try { await wp.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, msg, { TTL: 600, urgency: "high", topic: "pushtest" }); ok++; } catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: x.endpoint }).catch(() => {}); else console.log("push: test send", e.statusCode || e.message); } }));
        console.log(`push: TEST → ${ok}/${subs.length}`);
      }
      delete man.PUSHTEST;
    }
    // حماية (14 ديسمبر): وقت هبوط يدوي بعد إقلاع رحلة المغادرة أو في المستقبل يُتجاهل (ما ينرسل عليه تنبيه)
    if (man) for (const f of arrivals(F, N.iso, N.dow)) {
      const v = man[f.ino]; if (!v) continue;
      const m = toMin(String(v).replace(/[~@]/g, ""));
      if (m == null || wrap(m - N.mins) > 2 || impossibleLand(f, state, v)) { console.log(`push: تجاهل هبوط يدوي غير منطقي ${f.ino} ${v}`); delete man[f.ino]; }
    }
    if (!state.rsent || state.rsentDay !== N.iso) { state.rsent = {}; state.rsentDay = N.iso; } // سجل آخر تنبيه 🔮 (منع التكرار)
    const st = man && Object.keys(man).length ? { ...state, ata: { ...(state.ata || {}), ...man } } : state;
    // 👥 المستلمين: اللي عنده دوام والرحلة في شفته فقط (gate.mjs). بدون جدول دوام ما ينرسل أي تنبيه رحلات
    aud = aud || makeAudience({ SB_URL, KEY, rpc });
    if (!(await aud.load(N.iso))) { console.log("aud: جدول الدوام غير متاح، ما ينرسل شي هالمرة"); return; }
    // 🔒 إقفال الرحلات + ⚠️ التداخل ← المشرفين على رأس العمل فقط (scripts/duty.mjs)
    dutyTick = dutyTick || makeDuty({ SB_URL, KEY, rpc, wp, aud });
    // فقط من جدول Google Sheet الحي — النسخة القديمة داخل index.html ما تُستخدم لتنبيهات الإقفال والتداخل
    if (sched && F === sched) await dutyTick(st, N, F).catch((e) => console.log("duty:", e.message));
    else console.log("duty: جدول Sheet غير متاح، ما فيه تنبيهات إقفال/تداخل هالمرة");
    // 🔮 توقع التأخير المبكر من دوران الطائرة (للمالك فقط — تجريبي)
    rotTick = rotTick || makeRotation({ rpc, wp, etaOf, aud });
    await rotTick(st, N, arrivals(F, N.iso, N.dow)).catch((e) => console.log("rot:", e.message));
    // 📋 تنبيه كل موظف برحلاته من توزيع العمل المعتمد + تأخيرها (تجريبي للمالك — scripts/wdnotify.mjs)
    wdTick = wdTick || makeWd({ SB_URL, KEY, rpc, wp, etaOf, flightsOf: arrivals, aud });
    if (sched && F === sched) await wdTick(st, N, F).catch((e) => console.log("wd:", e.message));
    const send = async (f, s, ttl, test, note, tagx, noOwner) => {
      let subs = await aud.subsFor(f, st, N.iso), msg = payload(f, s, N.iso);
      if (noOwner) subs = subs.filter((x) => String(x.emp) !== String(OWNER)); // وصله الإقلاع الفوري التجريبي قبل
      if (test) { subs = (await rpc("ajf_push_targets_emp")).filter((x) => String(x.emp) === String(OWNER)); const o = JSON.parse(msg); o.body += "\n" + (note || "🧪 تجربة لك بس (FR24) — قارنه بالهبوط الفعلي"); o.tag += tagx || (note ? "-m" : "-t"); msg = JSON.stringify(o); }
      let ok = 0, gone = 0;
      await Promise.all(subs.map(async (x) => {
        try { await wp.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } }, msg, { TTL: ttl, urgency: "high", topic: ("a" + f.ino).slice(0, 32) }); ok++; }
        catch (e) { if (e.statusCode === 404 || e.statusCode === 410) { gone++; await rpc("ajf_push_drop", { p_endpoint: x.endpoint }).catch(() => {}); } else console.log("push: send", e.statusCode || e.message); }
      }));
      console.log(`push: ${f.ino} ${s.stage}${s.t ? " " + s.t : ""}${s.live === false ? " (FR24)" : ""} → ${ok}/${subs.length}${gone ? " (dropped " + gone + ")" : ""}`);
    };
    const claim = (f, stage) => rpc("ajf_push_claim", { p_day: N.iso, p_flight: f.ino, p_stage: stage });
    const A = (state.anc = state.anc || {}); // الوقت المتوقع اللي انبنت عليه تنبيهات كل رحلة
    for (const f of arrivals(F, N.iso, N.dow)) {
      const dn = depNow(f, st, N.mins);
      if (dn && (await claim(f, DEP_NOW_TEST ? "depT" : "dep"))) { await send(f, dn, 1800, DEP_NOW_TEST, "🧪 تجربة لك بس (إقلاع فوري)", "-d"); if (DEP_NOW_TEST) depEarly.add(N.iso + f.ino); }
      const d = DEP_NOW_TEST ? depOf(f, st, N.mins) : null;
      if (d && (await claim(f, "dep"))) await send(f, d, 1800, false, "", "", depEarly.has(N.iso + f.ino));
      const L = landFr(f, st, N.mins);
      if (L && (await claim(f, LAND_FR_TEST ? "landT" : "land"))) await send(f, L, 1800, LAND_FR_TEST);
      const LF = landFb(f, st, N.mins);
      if (LF && (await claim(f, LAND_FB_TEST ? "landF" : "land"))) await send(f, LF, 1800, LAND_FB_TEST, "🧪 تجربة لك بس (احتياط FR24 بدون وقت)");
      const LM = landModel(f, st, N.mins);
      if (LM && (await claim(f, LAND_M_TEST ? "landM" : "land"))) await send(f, LM, 1800, LAND_M_TEST, "🧪 تجربة لك بس (محسوب من آخر رصد) — قارنه بالهبوط الفعلي");
      const s = stageOf(f, st, N.mins);
      if (!s) continue;
      if (s.stage === "land") { if (await claim(f, "land")) await send(f, s, 1800); continue; }
      // تغيّر الوقت المتوقع 5 دقائق أو أكثر: نعتمد الوقت الجديد، ولو سبق تنبيه نرسل «تعديل» وترجع تنبيهات 10 و5 على الوقت الجديد
      let a = A[f.ino];
      if (!a || Math.abs(wrap(s.eta - a.m)) >= 5) {
        if (a && a.sent && (await claim(f, "upd@" + fmt(s.eta)))) await send(f, { stage: "upd", t: fmt(s.eta), was: fmt(a.m), live: s.live }, 600);
        a = A[f.ino] = { m: s.eta, sent: false };
      }
      if (!s.stage) continue;
      const k = "@" + fmt(a.m);
      if (!(await claim(f, s.stage + k))) continue;
      if (s.stage === "5") await claim(f, "10" + k); // لو تأخر الرصد ما نرجع لمرحلة 10
      a.sent = true;
      await send(f, s, 300);
    }
  } catch (e) { console.log("push:", e.message); }
  finally { busy = false; }
}
