// 🧳 اختبار محرّك «إنهاء الإجراءات اليدوي» (ci.js): node tools/citest.mjs — كل الأسماء والباركودات هنا وهمية
// المراجعة هنا مكتوبة بشكل مستقل عن audit الموجودة في ci.js، عشان ما يخفي خطأ واحد خطأ ثاني
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
(0, eval)(readFileSync(new URL("../ci.js", import.meta.url), "utf8"));
const C = globalThis.CI_ENG, J = JSON.stringify;
export const bcbp = ({ name = "TESTER/ONE", pnr = "ABC123", from = "AJF", to = "RUH", air = "F3", num = "254", jd = 358, seat = "6D", seq = 26, g = "1" } = {}) => {
  const c = ">1" + "18" + (g + " O6352BF3 ").padEnd(24), z = c + "".padEnd(10);
  return "M1" + name.padEnd(20).slice(0, 20) + " " + pnr.padEnd(7) + from + to + air.padEnd(3) + num.padStart(4, "0").padEnd(5) + String(jd).padStart(3, "0") + "Y" + (seat ? seat.padStart(4, "0") : "    ") + String(seq).padStart(4, "0").padEnd(5) + "1" + z.length.toString(16).toUpperCase().padStart(2, "0") + z; };
function indep(d) {
  const on = d.pax.filter((p) => p.st === "on").map((p) => p.seq), mn = d.pax.filter((p) => p.st === "mn").map((p) => p.seq);
  assert.equal(new Set([...on, ...mn]).size, d.pax.length, "رقم مكرر"); assert.equal(new Set([...mn, ...d.burn]).size, mn.length + d.burn.length, "رقم ملغي رجع"); assert.ok(mn.every((n) => n >= 1 && n <= 186)); assert.ok(on.every((n) => n >= 1));
  const s = d.pax.map((p) => p.seat).filter(Boolean); assert.equal(new Set(s).size, s.length, "مقعد مكرر"); assert.ok(s.every((x) => /^([1-9]|1[0-24-9]|2\d|3[0-2])[A-F]$/.test(x) && !d.blk.includes(x)));
  for (const p of d.pax) { if (!p.seat) assert.ok(p.mv && p.st === "mn"); if (p.st === "mn" && p.seat && /^1[24]/.test(p.seat)) assert.ok(p.ty !== "C" && !p.inf); }
  const t = d.pax.flatMap((p) => p.bags.map((b) => b.t.slice(-6))); assert.equal(new Set(t).size, t.length, "تاق مكرر"); const g = (d.tgl || []).map((x) => x.slice(-6)); assert.equal(new Set(g).size, g.length, "رقم مكرر في الرول"); assert.ok(t.every((x) => g.includes(x)), "تاق خارج الرول"); }
const no = (d, op, a, re) => { const b = J(d); assert.throws(() => C.apply(d, op, a), re); assert.equal(J(d), b, "تغيّر الأصل بعد عملية مرفوضة"); };
const zc = { 1: 0, 2: 0, 3: 0 }; C.SEATS.forEach((s) => zc[C.zoneOf(s)]++); assert.deepEqual(zc, { 1: 66, 2: 60, 3: 60 });
assert.equal(C.jday("2026-12-24"), 358); assert.equal(C.jday("2026-12-19"), 353); assert.equal(C.jday("2028-12-31"), 366); assert.equal(C.jday("2027-01-01"), 1);
const F = () => C.fresh({ num: "F3254", from: "AJF", to: "RUH", date: "2026-12-24" }), m = (l, f, ty, seat, inf = 0) => ({ l, f, ty, seat, inf });
let d = F(); assert.equal(d.num, "254"); assert.equal(d.pax.length, 0); no(d, "close", {}, /ما فيه ركاب/);
// إضافة راكب
for (const [g, re] of [[m("", "AHMAD", "M", "3A"), /العائلة/], [m("الرويلي", "احمد", "M", "3A"), /بالإنجليزي/], [m("ALRUWAILI", "AHMAD", "", "3A"), /رجل/], [m("ALRUWAILI", "AHMAD", "M", "13A"), /غير موجود/], [m("ALRUWAILI", "AHMAD", "M", null), /المقعد/], [m("X Y", "KID", "C", "12A"), /الطوارئ/], [m("X Y", "MAMA", "F", "14C", 1), /الطوارئ/]]) no(d, "add", { grp: [g] }, re);
d = C.apply(d, "add", { grp: [m("alruwaili", "ahmad", "M", "3A")], bags: [{ t: "٠٥٩٣١٢٣٤٥٦", kg: "١٨.٥" }] }); const A = d.pax[0]; assert.equal(A.name, "ALRUWAILI/AHMAD"); assert.equal(A.seq, 186); assert.deepEqual(A.bags, [{ t: "0593123456", kg: 18.5 }]);
// عائلة: كلها أو لا شيء
no(d, "add", { grp: [m("FAM", "DAD", "M", "4A"), m("FAM", "MOM", "F", "4A")] }, /مأخوذ/); no(d, "add", { grp: [m("FAM", "DAD", "M", "4A")], bags: [{ t: "1123456", kg: 9 }] }, /مكرر/); no(d, "add", { grp: [m("FAM", "DAD", "M", "4A")], bags: [{ t: "777777", kg: 33 }] }, /32/);
let L = C.suggest(d, [m("F", "DD", "M"), m("F", "MM", "F", null, 1), m("F", "KK", "C")]); assert.deepEqual(L, ["1A", "1B", "1C"]);
d = C.apply(d, "add", { pnr: "abc123", grp: [m("FAM", "DAD", "M", "1A"), m("FAM", "MOM", "F", "1B", 1), m("FAM", "KID", "C", "1C")], bags: [{ t: "700001", kg: 20 }, { t: "700002", kg: 11 }] }); let T = C.totals(d); assert.deepEqual([T.T.all, T.T.I, T.T.pc, T.T.kg, T.T.C, T.Z[1].F], [4, 1, 3, 49.5, 1, 1]); assert.deepEqual(d.pax.map((p) => p.seq), [186, 185, 184, 183]); no(d, "add", { pnr: "ABC123", grp: [m("FAM", "DAD", "M", "9A")] }, /من قبل/);
// الباركود
const S = (o, x = {}) => { const bp = C.parse(bcbp(o)); return { bp, ty: bp.ty, inf: bp.inf, ...x }; };
const b0 = C.parse(bcbp()); assert.deepEqual([b0.name, b0.ty, b0.legs[0].seat, b0.legs[0].num, b0.legs[0].jd, b0.legs[0].pnr], ["TESTER/ONE", "M", "6D", "254", 358, "ABC123"]);
for (const x of ["", "hello", "M1", bcbp().slice(0, 50), "https://x.com/" + "a".repeat(80)]) assert.ok(C.parse(x).e);
for (const [o, re] of [[{ num: "253" }, /رحلة ثانية/], [{ from: "RUH", to: "AJF" }, /رحلة ثانية/], [{ to: "JED" }, /وجهة/], [{ jd: 357 }, /تاريخ/], [{ air: "SV" }, /ليس لأديل/], [{ seat: "" }, /بدون مقعد/], [{ seat: "40A" }, /غير موجود/], [{ g: "0" }, /حدد/]]) no(d, "scan", S(o), re);
d = C.apply(d, "scan", S({ g: "2" })); assert.equal(d.pax.at(-1).ty, "F"); assert.equal(d.pax.at(-1).seq, 26); no(d, "scan", S({ g: "2" }), /مسجل من قبل/); no(d, "scan", S({ name: "OTHER/GUY" }), /راجع المشرف/); no(d, "scan", S({ name: "OTHER/GUY", seq: 27 }), /راجع المشرف/); no(d, "seat", { id: d.pax.at(-1).id, seat: "20A" }, /ثابت/);
d = C.apply(d, "verify", { id: A.id, seat: "3a", seq: "0186" }); no(d, "verify", { id: 2, seat: "1A", seq: 158 }, /السكوينس/);
d = C.apply(d, "scan", S({ name: "WINNER/SEAT", seat: "3A", seq: 30, pnr: "ZZZ999" })); let a = d.pax.find((p) => p.id === A.id); assert.deepEqual([a.seat, a.mv, a.vf, a.seq], [null, 1, 0, 186]); no(d, "close", {}, /مقعدًا جديدًا/);
d = C.apply(d, "seat", { id: a.id, seat: "3B" }); d = C.apply(d, "scan", S({ name: "WINNER/SEQ", seat: "30A", seq: 160, pnr: "YYY999" })); assert.equal(C.nextSeq(d), 182);
let e = C.apply(F(), "add", { grp: [m("ONE", "MAN", "M", "2A")] }); no(e, "scan", S({ seq: 186 }), /منصرف يدويًا/); e = C.apply(e, "scan", S({ seq: 185 })); no(e, "add", { grp: [m("TWO", "MAN", "M", "2B")] }, /أوقف القبول/);
// رضيع ببوردنق مستقل، وراكب معه رضيع (6)
e = C.apply(F(), "scan", S({ g: "6" }, { ty: "F" })); assert.equal(e.pax[0].inf, 1); e = C.apply(F(), "scan", S({ g: "2" })); no(F(), "scan", S({ g: "4", seat: "INF", name: "BABY/X" }), /مرافقه/); e = C.apply(e, "scan", S({ g: "4", seat: "INF", name: "BABY/X" })); assert.equal(C.totals(e).T.I, 1); no(e, "scan", S({ g: "4", seat: "INF", name: "BABY/X" }), /من قبل/);
// قفل المقاعد: ما ينعطى يدويًا، وينفتح لصاحب البوردنق
e = C.apply(F(), "blk", { seat: "6D" }); no(e, "add", { grp: [m("ONE", "MAN", "M", "6D")] }, /مقفل/); e = C.apply(e, "scan", S()); assert.deepEqual(e.blk, []); no(e, "blk", { seat: "6D" }, /عليه راكب/);
// رحلة تاخذ بياناتها من أول بوردنق
e = C.apply(C.fresh(), "add", { grp: [m("ONE", "MAN", "M", "2A")] }); e = C.apply(e, "scan", S({ num: "253", from: "RUH", to: "AJF", jd: 353 })); assert.deepEqual([e.num, e.from, e.to, e.jd], ["253", "RUH", "AJF", 353]); no(e, "scan", S({ name: "B/BB", seq: 9, seat: "9A" }), /رحلة ثانية/);
// الحذف والإقفال
no(d, "cancel", { id: 1 }, /عفش/); d = C.apply(d, "cancel", { id: 1, bagsOut: true }); assert.ok(d.burn.includes(186)); for (const p of d.pax.filter((p) => p.st === "mn")) d = C.apply(d, "verify", { id: p.id, seat: p.seat, seq: p.seq }); d = C.apply(d, "close"); no(d, "bags", { id: 2, bags: [] }, /مقفل/); indep(d);
let q = F(), k = 0; try { for (; k < 300; k++) { q = C.apply(q, "add", { grp: [m("ONE", "MAN", "M", "2A")] }); q = C.apply(q, "cancel", { id: q.nid - 1 }); indep(q); } } catch (z) { assert.match(z.message, /أوقف القبول/); } assert.equal(k, 186);
// طائرة كاملة: 186 راكبًا
q = F(); while (q.pax.length < 186) { const g = Array.from({ length: Math.min(3, 186 - q.pax.length) }, (_, i) => m("FULL", "P" + "ABC"[i], "M")), s = C.suggest(q, g); g.forEach((x, i) => { x.seat = s[i]; }); q = C.apply(q, "add", { grp: g }); } indep(q); assert.equal(C.suggest(q, [m("A", "B", "M")]), null); assert.deepEqual([1, 2, 3].map((z) => C.totals(q).Z[z].M), [66, 60, 60]);
// 🏷️ التاق التلقائي من الرول: بالترتيب، ما يتكرر، وما يرجع رقم انصرف حتى لو انحذف أو تالف
{ const A1 = { a: 1, kg: 10 }; let r = F(); no(r, "add", { grp: [m("TAG", "ONE", "M", "2A")], bags: [A1] }, /رول التاقات/); no(r, "roll", { t: "12345" }, /6 إلى 10/);
  r = C.apply(r, "roll", { t: "0588000098" }); assert.deepEqual(C.peek(r, [A1, A1, A1]), ["0588000098", "0588000099", "0588000100"]);
  r = C.apply(r, "add", { grp: [m("TAG", "ONE", "M", "2A"), m("TAG", "TWO", "F", "2B")], bags: [A1, A1] }); assert.deepEqual(r.pax[0].bags.map((b) => b.t), ["0588000098", "0588000099"]); assert.equal(r.tg, "0588000100");
  r = C.apply(r, "tskip"); assert.equal(r.tg, "0588000101"); assert.ok(r.tgl.includes("0588000100"));
  r = C.apply(r, "add", { grp: [m("TAG", "THREE", "M", "3A")], bags: [{ t: "0588000101", kg: 7 }, A1] }); assert.deepEqual(r.pax.at(-1).bags.map((b) => b.t), ["0588000101", "0588000102"]); assert.equal(r.tg, "0588000103");
  const id = r.pax.at(-1).id; r = C.apply(r, "bags", { id, bags: [{ t: "0588000101", kg: 7 }] }); r = C.apply(r, "cancel", { id: 1, bagsOut: true });
  for (const t of ["0588000098", "0588000102", "0588000100"]) { no(r, "bags", { id, bags: [{ t: "0588000101", kg: 7 }, { t, kg: 5 }] }, /انصرف قبل/); no(r, "roll", { t }, /انصرف قبل/); }
  r = C.apply(r, "roll", { t: "0588000097" }); assert.deepEqual(C.peek(r, [A1, A1]), ["0588000097", "0588000103"]); r = C.apply(r, "bags", { id, bags: [{ t: "0588000101", kg: 7 }, A1, A1] }); assert.deepEqual(r.pax.find((p) => p.id === id).bags.map((b) => b.t), ["0588000101", "0588000097", "0588000103"]);
  r = C.apply(r, "roll", { t: "999998" }); r = C.apply(r, "add", { grp: [m("TAG", "FOUR", "M", "4A")], bags: [A1] }); no(r, "add", { grp: [m("TAG", "FIVE", "M", "4B")], bags: [A1, A1] }, /انتهت أرقام الرول/); indep(r); assert.deepEqual(C.audit(r), []);
  const old = JSON.parse(J(d)); delete old.tg; delete old.tgl; assert.ok(C.audit(old).length); assert.deepEqual(C.audit(C.mig(old)), []); }
// عشوائي
let r = 7; const R = (n) => ((r = (r * 48271) % 2147483647), r % n); let okN = 0; const rej = {}, W = (n) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[n % 26] + "ABCDEFGHIJ"[Math.floor(n / 26) % 10] + "X";
for (let run = 0; run < 80; run++) { let d = R(2) ? C.apply(F(), "roll", { t: String(100000 + R(9e5)) }) : F();
  for (let i = 0; i < 500; i++) { const p = d.pax[R(d.pax.length || 1)] || { id: 0 }, sx = () => R(8) ? C.SEATS[R(186)] : ["13A", "", null][R(3)], bags = Array.from({ length: R(3) }, () => R(2) ? { a: 1, kg: String(R(36)) } : ({ t: String(100000 + R(R(4) ? 9e5 : 40)), kg: String(R(36)) })), ty = ["M", "F", "C", ""][R(40) % 4 === 3 && R(3) ? 0 : R(4)];
    const op = ["add", "add", "add", "scan", "scan", "scan", "bags", "verify", "seat", "cancel", "blk", "kind", "close", "open", "gonow", "roll", "tskip"][R(17)];
    let grp = Array.from({ length: 1 + R(4) }, () => m(W(R(260)), W(R(260)), ty || "M", sx(), R(5) ? 0 : 1)); if (R(2)) { const s = C.suggest(d, grp); if (s) grp.forEach((x, i) => { x.seat = s[i]; }); }
    const a = { grp, bags, id: p.id, seat: op === "verify" && R(3) ? p.seat : sx(), seq: R(3) ? p.seq : R(187), ty, inf: R(2), bagsOut: !!R(2), on: R(2), t: String(100000 + R(R(4) ? 9e5 : 40)), ...(op === "scan" ? S({ name: W(R(260)) + "/" + W(R(260)), seat: sx() || "", seq: 1 + R(R(5) ? 90 : 200), pnr: "P" + R(99999), g: String(R(8)) }) : {}) }, b = J(d);
    try { const t0 = d.tgl; d = C.apply(d, op, a); okN++; assert.deepEqual(d.tgl.slice(0, t0.length), t0, "رقم رجع من الرول"); if (d.closed) { const T = C.totals(d).T; assert.equal(T.mv + T.uv, 0); assert.equal(T.all, d.pax.length); if (R(3)) d = C.apply(d, "open"); } }
    catch (z) { if (!z.ci) throw z; assert.ok(!/انوقفت العملية/.test(z.message), op + " " + z.message); rej[op] = (rej[op] || 0) + 1; assert.equal(J(d), b); }
    indep(d); assert.deepEqual(C.audit(d), []); const { Z, T } = C.totals(d); assert.equal([1, 2, 3].reduce((s, z) => s + Z[z].M + Z[z].F + Z[z].C, 0) + T.mv, d.pax.length); assert.equal(T.pc, d.pax.reduce((s, p) => s + p.bags.length, 0)); const zs = (k) => [1, 2, 3].reduce((s, z) => s + Z[z][k], 0), lost = d.pax.filter((p) => p.mv).flatMap((p) => p.bags); assert.equal(zs("pc") + lost.length, T.pc); assert.ok(Math.abs(zs("kg") + lost.reduce((s, b) => s + b.kg, 0) - T.kg) < 0.05); } }
console.log(`✅ المحرّك سليم: ${okN} عملية مقبولة، ومرفوضة ${J(rej)}`);
