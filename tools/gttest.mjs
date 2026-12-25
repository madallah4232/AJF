// 🛫 اختبار محرّك «لوحة البوابة» (gt.js): node tools/gttest.mjs — كل الأسماء والباركودات وهمية
// يبني رحلة قبول بمحرّك ci.js نفسه، ثم يجرّب التصعيد. المراجعة indep مكتوبة مستقلة عن audit في gt.js
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
(0, eval)(readFileSync(new URL("../ci.js", import.meta.url), "utf8"));
(0, eval)(readFileSync(new URL("../gt.js", import.meta.url), "utf8"));
const C = globalThis.CI_ENG, T = globalThis.GT_ENG, J = JSON.stringify;
const bcbp = ({ name = "TESTER/ONE", pnr = "ABC123", from = "AJF", to = "RUH", air = "F3", num = "254", jd = 358, seat = "6D", seq = 26, g = "1" } = {}) => {
  const c = ">1" + "18" + (g + " O6352BF3 ").padEnd(24), z = c + "".padEnd(10);
  return "M1" + name.padEnd(20).slice(0, 20) + " " + pnr.padEnd(7) + from + to + air.padEnd(3) + num.padStart(4, "0").padEnd(5) + String(jd).padStart(3, "0") + "Y" + (seat ? seat.padStart(4, "0") : "    ") + String(seq).padStart(4, "0").padEnd(5) + "1" + z.length.toString(16).toUpperCase().padStart(2, "0") + z; };
const P = (o) => C.parse(bcbp(o));
const m = (l, f, ty, seat, inf = 0) => ({ l, f, ty, seat, inf });
// رحلة قبول: يدوي (عائلة بعفش + فرد بدون عفش) + بوردنق جاهز
let S = C.fresh({ num: "254", from: "AJF", to: "RUH", date: "2026-12-24" });
S = C.apply(S, "roll", { t: "0593100001" });
S = C.apply(S, "add", { pnr: "FAM111", grp: [m("FAM", "DAD", "M", "25A"), m("FAM", "MOM", "F", "25B", 1), m("FAM", "KID", "C", "25C")], bags: [{ a: 1, kg: "20" }, { a: 1, kg: "15" }] });
S = C.apply(S, "add", { grp: [m("SOLO", "MAN", "M", "3A")] });
const bp1 = P({ name: "READY/ONE", pnr: "RDY001", seat: "6D", seq: 26, g: "2" }); S = C.apply(S, "scan", { bp: bp1, ty: "F", inf: 0 });
S = C.apply(S, "bags", { id: S.pax.at(-1).id, bags: [{ a: 1, kg: "18" }] });
const bp2 = P({ name: "READY/TWO", pnr: "RDY002", seat: "14F", seq: 27 }); S = C.apply(S, "scan", { bp: bp2, ty: "M", inf: 0 });
const [dad, mom, kid, solo, r1, r2] = S.pax;
assert.deepEqual(S.pax.map((p) => p.seq), [186, 185, 184, 183, 26, 27]);
S = C.apply(S, "verify", { id: dad.id, seat: "25A", seq: "186" }); S = C.apply(S, "verify", { id: mom.id, seat: "25B", seq: "185" });
function indep(S, g) {
  const L = T.roster(S, g), seats = L.map((e) => e.seat), seqs = L.map((e) => e.seq);
  assert.equal(new Set(seats).size, seats.length, "مقعد مكرر"); assert.equal(new Set(seqs).size, seqs.length, "سكوينس مكرر");
  for (const k of Object.keys(g.b)) assert.ok(L.some((e) => e.k === k) || (k[0] === "c" && !S.pax.some((p) => "c" + p.id === k)), "صعود بدون راكب");
  for (const x of g.x) assert.ok(g.b["x" + x.id], "أونلاين بدون صعود");
  const t = T.totals(S, g); assert.equal(t.bd + t.rem, t.all); assert.equal(t.bd, Object.keys(g.b).filter((k) => L.some((e) => e.k === k)).length); }
const no = (g, op, a, re) => { const b = J(g); assert.throws(() => T.apply(S, g, op, a), re); assert.equal(J(g), b, "تغيّر الأصل بعد عملية مرفوضة"); };
let g = T.blank(S); assert.deepEqual(T.audit(S, g), []); let t = T.totals(S, g); assert.deepEqual([t.all, t.bd, t.rem, t.inf, t.remBag, t.pcR], [6, 0, 6, 1, 2, 3]);
// البحث بالكتابة
assert.deepEqual(T.lookup(S, g, "186"), { k: "c" + dad.id }); assert.deepEqual(T.lookup(S, g, "٠٢٦"), { k: "c" + r1.id }); assert.deepEqual(T.lookup(S, g, "25b"), { k: "c" + mom.id });
for (const [q, re] of [["", /اكتب/], ["99", /مو مسجل/], ["13A", /غير موجود/], ["7C", /ما عليه/], ["ABC", /اكتب السكوينس/]]) assert.match(T.lookup(S, g, q).e, re);
// تصعيد يدوي، وتكرار
g = T.apply(S, g, "board", { k: "c" + dad.id, m: "key" }); no(g, "board", { k: "c" + dad.id }, /صعد قبل/); no(g, "board", { k: "c999" }, /غير موجود/);
g = T.apply(S, g, "board", { k: "c" + mom.id }); t = T.totals(S, g); assert.deepEqual([t.bd, t.infB, t.M, t.F, t.remBag], [2, 1, 1, 1, 1]); indep(S, g);
// الباركود: راكب القبول الصحيح يصعد، وأي اختلاف يوقف
assert.deepEqual(T.resolve(S, g, P({ name: "READY/ONE", pnr: "RDY001", seat: "6D", seq: 26 })), { k: "c" + r1.id });
for (const [o, re] of [[{ name: "OTHER/GUY", seat: "6D", seq: 26 }, /مسجل على READY\/ONE/], [{ name: "READY/ONE", seat: "7A", seq: 26 }, /مقعد READY\/ONE/], [{ name: "X/Y", seat: "9A", seq: 186 }, /منصرف يدويًا/],
  [{ name: "X/Y", seat: "3A", seq: 40 }, /مسجل على SOLO\/MAN/], [{ num: "253" }, /رحلة ثانية/], [{ jd: 357 }, /تاريخ/], [{ air: "SV" }, /ليس لأديل/], [{ to: "JED" }, /وجهة/], [{ name: "READY/TWO", pnr: "RDY002", seat: "9C", seq: 55 }, /بمقعد ثاني/]])
  assert.match(T.resolve(S, g, P(o)).e || "", re, J(o));
g = T.apply(S, g, "board", { k: T.resolve(S, g, P({ name: "READY/ONE", pnr: "RDY001", seat: "6D", seq: 26 })).k, m: "scan" });
assert.ok(T.resolve(S, g, P({ name: "READY/ONE", pnr: "RDY001", seat: "6D", seq: 26 })).k); no(g, "board", { k: "c" + r1.id }, /صعد قبل/);
// رضيع: يصعد مع مرافقه
assert.match(T.resolve(S, g, P({ name: "FAM/BABY", pnr: "FAM111", seat: "INF", seq: 0, g: "4" })).inf, /FAM\/MOM/); assert.ok(T.resolve(S, g, P({ name: "Z/BABY", pnr: "ZZZ999", seat: "INF", seq: 0, g: "4" })).e);
// أونلاين ما مر على الكاونتر
const ob = P({ name: "WEB/ONLY", pnr: "WEB001", seat: "10C", seq: 30 }); const r = T.resolve(S, g, ob); assert.deepEqual(r.ol, { name: "WEB/ONLY", pnr: "WEB001", seat: "10C", seq: 30, ty: "M", inf: 0 });
no(g, "online", { bp: ob, ty: "" }, /حدد/); no(g, "online", { bp: P({ name: "X/Y", seat: "3A", seq: 40 }), ty: "M" }, /SOLO/); no(g, "online", { bp: P({ name: "READY/TWO", pnr: "RDY002", seat: "14F", seq: 27 }), ty: "M" }, /مسجل في القبول/);
g = T.apply(S, g, "online", { bp: ob, ty: "M", inf: 0 }); assert.equal(g.x.length, 1); assert.ok(g.b["x1"]); indep(S, g);
assert.match(T.resolve(S, g, ob).k, /^x1$/); no(g, "board", { k: "x1" }, /صعد قبل/); no(g, "online", { bp: P({ name: "WEB/TWIN", seat: "10C", seq: 31 }), ty: "M" }, /10C/); no(g, "online", { bp: P({ name: "WEB/TWIN", seat: "10D", seq: 30 }), ty: "F" }, /السكوينس 30/);
assert.deepEqual(T.lookup(S, g, "30"), { k: "x1" }); t = T.totals(S, g); assert.deepEqual([t.all, t.bd, t.ol], [7, 4, 1]);
// يدوي ما تأكد بوردنقه عند الكاونتر: يحتاج تأكيد
no(g, "board", { k: "c" + kid.id }, /ما تأكد/); g = T.apply(S, g, "board", { k: "c" + kid.id, ok: 1 }); S = C.apply(S, "verify", { id: solo.id, seat: "3A", seq: "183" }); g = T.apply(S, g, "board", { k: "c" + solo.id });
// الإنزال: يرجع باقي، والأونلاين ينحذف
no(g, "unboard", { k: "c" + r2.id, r: "x" }, /ما صعد/); no(g, "unboard", { k: "c" + solo.id }, /السبب/);
let g2 = T.apply(S, g, "unboard", { k: "x1", r: "صعد بالخطأ" }); assert.equal(g2.x.length, 0); assert.equal(g2.b.x1, undefined); assert.ok(T.resolve(S, g2, ob).ol, "يقدر يرجع يصعد");
g2 = T.apply(S, g2, "unboard", { k: "c" + solo.id, r: "نزل من الطائرة" }); assert.equal(T.totals(S, g2).bd, 4); indep(S, g2);
// نداء الزون
g = T.apply(S, g, "call", { z: 3 }); assert.equal(g.call, 3); no(g, "call", { z: 5 }, /زون/);
// الإقفال: القبول مفتوح، عدّ الكابينة، العفش المتبقي
t = T.totals(S, g); assert.deepEqual([t.bd, t.rem, t.infB, t.remBag, t.pcR], [6, 1, 1, 0, 0]);
assert.ok(T.blockers(S, g, { p: "6", i: "1" }).some((b) => /أقفل القبول/.test(b)));
const Sc = C.apply(S, "verify", { id: kid.id, seat: "25C", seq: "184" }); const S2 = C.apply(Sc, "close");
S = S2; no(g, "close", { s: "6", p: "5", i: "1" }, /عدّ الكابينة 5/); no(g, "close", { s: "6", p: "6", i: "0" }, /عدّ الرضع/); no(g, "close", { s: "6", p: "", i: "1" }, /اكتب عدد/); no(g, "close", { s: "5", p: "6", i: "1" }, /الكعوب 5/); no(g, "close", { p: "6", i: "1" }, /كعوب/);
// بوردنق أونلاين مكتوب من الورقة
assert.match(T.handBp(S, { l: "WEB", f: "HAND", seat: "9F", seq: "50" }).e, /طابق/); assert.match(T.handBp(S, { l: "", f: "HAND", seat: "9F", seq: "50", chk: 1 }).e, /العائلة/); assert.match(T.handBp(S, { l: "WEB", f: "HAND", seat: "13F", seq: "50", chk: 1 }).e, /المقعد/);
{ const hb = T.handBp(S, { l: "web", f: "hand", seat: "9f", seq: "٥٠", chk: 1 }); assert.deepEqual(T.resolve(S, g, hb).ol, { name: "WEB/HAND", pnr: "", seat: "9F", seq: 50, ty: "", inf: 0 }); assert.match(T.resolve(S, g, T.handBp(S, { l: "XX", f: "YY", seat: "3A", seq: "50", chk: 1 })).e, /SOLO/); }
// راكب معه عفش ما صعد: لازم تأكيد الإنزال
let g3 = T.apply(S, g, "unboard", { k: "c" + r1.id, r: "ما يسافر" }); no(g3, "close", { s: "5", p: "5", i: "1" }, /إنزال عفش/); g3 = T.apply(S, g3, "close", { s: "5", p: "٥", i: "1", off: true }); assert.equal(g3.closed.p, 5);
no(g3, "board", { k: "c" + r1.id }, /مقفلة/); const rep = T.report(S, g3); assert.match(rep, /PAX 5 \(M 3 \/ F 1 \/ C 1\) \+ INF 1/); assert.match(rep, /NO SHOW 2: READY\/ONE 6D, READY\/TWO 14F/); assert.match(rep, /OFFLOAD 1 PCS \/ 18 KG/); assert.match(rep, /GATE CLOSED/);
g3 = T.apply(S, g3, "open"); assert.equal(g3.closed, 0);
g = T.apply(S, g, "close", { s: "6", p: "6", i: "1" }); assert.match(T.report(S, g), /NO SHOW 1: READY\/TWO 14F/);
// القبول تغيّر بعد الصعود: راكب انحذف، ومقعد أونلاين انعطى لغيره
let Sx = C.apply(S, "open"); Sx = C.apply(Sx, "cancel", { id: solo.id }); let gx = T.apply(Sx, T.apply(S, g, "open"), "call", { z: 0 }); assert.equal(T.orphans(Sx, gx).length, 1); assert.ok(T.blockers(Sx, gx, { p: "6", i: "1" }).some((b) => /انحذف/.test(b)));
gx = T.apply(Sx, gx, "unboard", { k: "c" + solo.id, r: "صعد بالخطأ" }); assert.equal(T.orphans(Sx, gx).length, 0);
let gy = T.apply(S, T.apply(S, g, "open"), "online", { bp: P({ name: "WEB/LATE", seat: "30F", seq: 60 }), ty: "F" }); let Sy = C.apply(S, "open"); Sy = C.apply(Sy, "scan", { bp: P({ name: "DESK/LATE", pnr: "DSK1", seat: "30F", seq: 61 }), ty: "M", inf: 0 });
assert.equal(T.conflicts(Sy, gy).length, 1); assert.ok(T.blockers(Sy, gy, { p: "7", i: "1" }).some((b) => /30F/.test(b)));
// بيانات تالفة أو لرحلة ثانية
assert.deepEqual(T.audit(S, { v: 9 }), ["بيانات البوابة تالفة"]); assert.ok(T.audit({ ...S, at: 1 }, g).some((e) => /رحلة ثانية/.test(e)));
// عمليات عشوائية: البيانات تبقى سليمة دائمًا، والمرفوض ما يغيّر شيء
let rnd = 7; const R = (n) => (rnd = (rnd * 1103515245 + 12345) % 2147483648) % n;
for (let run = 0; run < 40; run++) {
  let s = C.apply(C.fresh({ num: "254", from: "AJF", to: "RUH", date: "2026-12-24" }), "roll", { t: "0593200001" }), gg; const seats = C.SEATS.filter((x) => !C.isExit(x));
  for (let i = 0; i < 25; i++) { const st = seats[R(seats.length)]; try { s = R(2) ? C.apply(s, "add", { grp: [m("RND", "P" + "ABCDEFGHIJ"[i % 10] + "QRSTUVWXYZ"[R(10)], R(2) ? "M" : "F", st)], bags: R(3) ? [] : [{ a: 1, kg: "10" }] }) : C.apply(s, "scan", { bp: P({ name: "ON/P" + i, pnr: "ON" + String(1000 + i), seat: st, seq: 1 + i }), ty: "M", inf: 0 }); } catch (e) { assert.ok(e.ci); } }
  gg = T.blank(s);
  for (let i = 0; i < 120; i++) {
    const L = T.roster(s, gg), e = L[R(L.length)], before = J(gg), k = R(6);
    try {
      if (k === 0) gg = T.apply(s, gg, "board", { k: e.k, ok: R(2) });
      else if (k === 1) gg = T.apply(s, gg, "unboard", { k: e.k, r: "x" });
      else if (k === 2) gg = T.apply(s, gg, "online", { bp: P({ name: "WEB/W" + i, pnr: "W" + i, seat: C.SEATS[R(C.SEATS.length)], seq: 1 + R(60) }), ty: "MFC"[R(3)], inf: R(2) });
      else if (k === 3) { const r = T.resolve(s, gg, P({ name: e.name, pnr: e.pnr, seat: e.seat || "1A", seq: e.seq })); if (r.k) gg = T.apply(s, gg, "board", { k: r.k }); }
      else if (k === 4) gg = T.apply(s, gg, "call", { z: R(4) });
      else { const L2 = T.lookup(s, gg, String(R(190))); if (L2.k) gg = T.apply(s, gg, "board", { k: L2.k, ok: 1 }); }
    } catch (x) { assert.ok(x.gt, x.message); assert.equal(J(gg), before); }
    assert.deepEqual(T.audit(s, gg), []); indep(s, gg);
  }
}
console.log("✔︎ محرّك البوابة: كل الاختبارات نجحت");
