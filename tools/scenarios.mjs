// 🧪 مواقف حقيقية صارت غلط قبل — تنفحص قبل كل نشر عشان ما ترجع. node tools/scenarios.mjs
import { groundedLate } from "../scripts/gate.mjs";
import { _t } from "../scripts/duty.mjs";
import { audit } from "../scripts/watch.mjs";
const S = Date.now() / 1000, T = (t) => { const [h, m] = t.split(":"); return +h * 60 + +m; };
export const F3 = { n: "F3254", ino: "F3253", ia: "17:20", t: "18:00", iata: "RUH", dur: 100 };
const st = (fr, x = {}) => ({ frAt: S, fr, ata: {}, air: {}, eta: {}, rot: {}, ...x });
const late = st({ F3253: { s: "delayed", t: "20:55" }, F3254: { s: "delayed", t: "19:15" } });
const leg = (rd) => ({ F3253: { at: S, legs: [{ no: "F3253", rd, ra: 0 }] } });
const XY = { n: "XY150", ino: "XY149", ia: "13:55", t: "14:50", dur: 95, g: 40 };
const aud = (cls, txt, o, i) => audit({ rows: [{ ...XY, cls, txt }], J: { updated: S, frAt: S, fr: { XY150: o, XY149: i } }, now: T("13:18") }).map((p) => p.k).join();
const C = [
  ["F3254 18:20 الطائرة في الرياض: تأخير ≈21:35", groundedLate(F3, late, T("18:20"))?.dep, T("21:35")],
  ["إقفال 17:15 ما ينرسل والطائرة في الرياض", _t.holdClose(F3, late, T("17:15")), true],
  ["إقفال 17:15 ما ينرسل بدون وقت معلن (سلسلة الطائرة بدون إقلاع)", _t.holdClose(F3, st({}, { rot: leg(0) }), T("17:15")), true],
  ["إقفال 17:15 ما ينرسل وهي في الجو وتصل 18:20", _t.holdClose(F3, st({ F3253: { s: "departed", t: "18:20" } }), T("17:15")), true],
  ["إقفال على الموعد ينرسل: في الجو وتصل 17:15", _t.holdClose(F3, st({ F3253: { s: "departed", t: "17:15" } }), T("17:15")), false],
  ["إقفال على الموعد ينرسل: هبطت", _t.holdClose(F3, st({}, { ata: { F3253: "17:10" } }), T("17:15")), false],
  ["ما فيه دليل = ما نحكم بالتأخير", groundedLate(F3, st({}), T("17:15")), null],
  ["بيانات قديمة = ما نحكم بالتأخير", groundedLate(F3, { ...late, frAt: S - 2000 }, T("18:20")), null],
  ["الظهر وتلحق موعدها = في الموعد", groundedLate(F3, st({ F3253: { s: "delayed", t: "17:25" } }), T("15:00")), null],
  ["وصول بعد منتصف الليل", groundedLate({ ...F3, ia: "22:00", t: "23:00" }, st({ F3253: { s: "delayed", t: "00:30" } }), T("22:30"))?.dep, 1510],
  ["XY150: «ألغيت» على اللوحة بدون موافقة = خطأ", aud("cxl", "ألغيت", { s: "canceled" }, { s: "departed", t: "13:36" }), "CXBXY150"],
  ["إلغاء FR24 غير معتمد = تنبيه للمشرف فقط", aud("ok", "في الموعد", { s: "sched", cxq: 1 }, { s: "departed", t: "13:36" }), "CXLXY150"],
  ["بدون إلغاء = الفاحص ساكت", aud("ok", "في الموعد", undefined, { s: "departed", t: "13:36" }), ""],
];
let bad = 0;
for (const [n, got, want] of C) if (got !== want) { bad++; console.log(`❌ ${n}: طلع ${got} والمفروض ${want}`); }
console.log(bad ? `⛔ ${bad} موقف غلط` : `✔︎ ${C.length} مواقف تشغيلية سليمة`);
if (bad) process.exit(1);
