// 🧳 اختبار محرّك «إنهاء الإجراءات اليدوي» (ci.js): node tools/citest.mjs
// المراجعة هنا مكتوبة بشكل مستقل عن audit الموجودة في ci.js، عشان ما يخفي خطأ واحد خطأ ثاني
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
(0, eval)(readFileSync(new URL("../ci.js", import.meta.url), "utf8"));
const C = globalThis.CI_ENG;
const bagKeys = (d) => d.pax.flatMap((p) => p.bags.map((b) => b.t.slice(-6)));
function indep(d) {
  const a = d.pax.filter((p) => p.st !== "no"), on = a.filter((p) => p.st === "on").map((p) => p.seq), mn = a.filter((p) => p.st === "mn").map((p) => p.seq);
  assert.equal(new Set([...on, ...mn, ...d.burn]).size, on.length + mn.length + d.burn.length, "رقم مكرر");
  assert.ok([...on, ...mn].every((n) => n >= 1 && n <= 186)); if (on.length && mn.length) assert.ok(Math.max(...on) < Math.min(...mn), "تقابل الطرفان");
  const s = d.pax.map((p) => p.seat).filter(Boolean); assert.equal(new Set(s).size, s.length, "مقعد مكرر"); assert.ok(s.every((x) => /^([1-9]|1[0-24-9]|2\d|3[0-2])[A-F]$/.test(x)));
  for (const p of a) if (!p.seat) assert.equal(p.mv, 1); for (const p of d.pax) if (p.seat && /^1[24]/.test(p.seat)) assert.ok(p.ty !== "C" && !p.inf);
  const t = bagKeys(d); assert.equal(new Set(t).size, t.length, "تاق مكرر");
}
assert.equal(C.SEATS.length, 186); const zc = { 1: 0, 2: 0, 3: 0 }; C.SEATS.forEach((s) => zc[C.zoneOf(s)]++); assert.deepEqual(zc, { 1: 66, 2: 60, 3: 60 });
let d = C.demo(); indep(d); assert.deepEqual(C.audit(d), []); assert.equal(JSON.stringify(d), JSON.stringify(C.demo()));
const no = (d, op, a, re) => { const b = JSON.stringify(d); assert.throws(() => C.apply(d, op, a), re); assert.equal(JSON.stringify(d), b, "تغيّر الأصل بعد عملية مرفوضة"); };
const P = d.pax.filter((p) => p.st === "no" && p.ty === "M" && !p.seat), [x, y] = P, freeS = (d, p) => C.SEATS.find((s) => !C.seatErr(d, p, s) && !C.isExit(s)), s1 = freeS(d, x);
const taken = d.pax.find((p) => p.st === "on").seat, resv = d.pax.find((p) => p.st === "no" && p.seat).seat;
no(d, "issue", { id: x.id, seat: taken, bags: [] }, /مأخوذ/); no(d, "issue", { id: x.id, seat: resv, bags: [] }, /محجوز/);
for (const s of ["13A", "33A", "1G", null]) no(d, "issue", { id: x.id, seat: s, bags: [] }, /غير موجود/);
const kid = d.pax.find((p) => p.st === "no" && p.ty === "C"), ex = C.SEATS.find((s) => C.isExit(s) && C.seatState(d, s, kid.id) === "ok"); if (ex) no(d, "issue", { id: kid.id, seat: ex, bags: [] }, /الطوارئ/);
no(d, "issue", { id: x.id, seat: s1, bags: [{ t: "123", kg: 10 }] }, /التاق/); no(d, "issue", { id: x.id, seat: s1, bags: [{ t: "123456", kg: 33 }] }, /32/);
no(d, "issue", { id: x.id, seat: s1, bags: [{ t: "123456", kg: 5 }, { t: "0593123456", kg: 5 }], appr: true }, /مكرر/); no(d, "issue", { id: x.id, seat: s1, bags: Array.from({ length: 5 }, (_, i) => ({ t: "10000" + i, kg: 5 })) }, /المشرف/);
d = C.apply(d, "issue", { id: x.id, seat: s1, bags: [{ t: "٠٥٩٣١٢٣٤٥٦", kg: "١٨.٥" }], appr: true }); let X = d.pax.find((p) => p.id === x.id);
assert.equal(X.seq, 186); assert.deepEqual(X.bags, [{ t: "0593123456", kg: 18.5 }]); no(d, "issue", { id: x.id, seat: s1, bags: [] }, /من قبل/);
no(d, "verify", { id: x.id, seat: "32F", seq: 186 }, /المقعد/); no(d, "verify", { id: x.id, seat: s1, seq: 168 }, /السكوينس/); no(d, "close", {}, /ما تأكد/);
d = C.apply(d, "verify", { id: x.id, seat: s1.toLowerCase(), seq: "0186" });
d = C.apply(d, "online", { id: y.id, seat: s1 }); X = d.pax.find((p) => p.id === x.id); assert.equal(X.seat, null); assert.equal(X.mv, 1); assert.equal(X.seq, 186); assert.equal(d.pax.find((p) => p.id === y.id).seq, 61); no(d, "close", {}, /مقعدًا جديدًا/);
no(d, "cancel", { id: x.id }, /عفش/); let e = C.apply(d, "cancel", { id: x.id, bagsOut: true }); assert.equal(C.nextSeq(e), 185);
d = C.apply(d, "seat", { id: x.id, seat: freeS(d, X) }); X = d.pax.find((p) => p.id === x.id); no(d, "close", {}, /ما تأكد/); d = C.apply(d, "verify", { id: x.id, seat: X.seat, seq: 186 }); d = C.apply(d, "close"); no(d, "bags", { id: x.id, bags: [] }, /مقفل/);
// قبول وإلغاء متكرر حتى تنتهي الأرقام: لازم يوقف ولا يتقابل
let q = C.demo(), k = 0; const w = q.pax.find((p) => p.st === "no" && p.ty === "M"); try { for (; k < 500; k++) { q = C.apply(q, "issue", { id: w.id, seat: freeS(q, w), bags: [] }); indep(q); q = C.apply(q, "cancel", { id: w.id }); } } catch (z) { assert.match(z.message, /أوقف القبول/); } assert.equal(k, 126);
// عشوائي
let r = 7; const R = (n) => ((r = (r * 48271) % 2147483647), r % n); let okN = 0, rej = {};
for (let run = 0; run < 60; run++) { let d = C.demo();
  for (let i = 0; i < 500; i++) { const p = d.pax[R(d.pax.length)], seat = R(6) ? C.SEATS[R(186)] : ["13A", "", "99Z"][R(3)], bags = Array.from({ length: R(3) }, () => ({ t: String(100000 + R(R(4) ? 9e5 : 40)), kg: String(R(36)) }));
    const op = ["issue", "issue", "issue", "bags", "verify", "seat", "cancel", "online", "close", "open", "gonow"][R(11)], a = { id: p.id, seat: op === "verify" && R(3) ? p.seat : seat, seq: R(3) ? p.seq : R(187), bags, appr: !!R(2), bagsOut: !!R(2), on: R(2) }, b = JSON.stringify(d);
    try { d = C.apply(d, op, a); okN++; if (d.closed) { const T = C.totals(d).T; assert.equal(T.mv + T.uv, 0); assert.equal(T.all, T.on + T.mn); if (R(2)) d = C.apply(d, "open"); } }
    catch (z) { if (!z.ci) throw z; assert.ok(!/انوقفت العملية/.test(z.message), op + " " + z.message); rej[op] = (rej[op] || 0) + 1; assert.equal(JSON.stringify(d), b); }
    indep(d); assert.deepEqual(C.audit(d), []); const { Z, T } = C.totals(d); assert.equal([1, 2, 3].reduce((s, z) => s + Z[z].M + Z[z].F + Z[z].C, 0) + T.mv, T.all); } }
console.log(`✅ المحرّك سليم: ${okN} عملية مقبولة، ومرفوضة`, rej);
