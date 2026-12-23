// 🛡️ فحص التطبيق قبل النشر — لو فشل أي فحص ما ينشر، وتبقى النسخة الشغالة الحالية عند الموظفين
// 1) كل ملفات الجافاسكربت والسكربتات المضمّنة في الصفحات سليمة الكتابة  2) ملفات JSON سليمة  3) الصفحة تفتح في متصفح حقيقي بدون أي خطأ برمجي
import { readFileSync, writeFileSync, readdirSync, mkdtempSync, existsSync, statSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { join, extname } from "node:path";
import { tmpdir } from "node:os";

const ROOT = new URL("..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "ajfchk-"));
let bad = 0;
const fail = (m) => { bad++; console.log("❌ " + m); };
const syn = (label, file) => {
  try { execFileSync(process.execPath, ["--check", file], { stdio: "pipe" }); }
  catch (e) { fail(label + "\n" + String(e.stderr || e.message).split("\n").slice(0, 6).join("\n")); }
};
const ls = (d) => readdirSync(join(ROOT, d)).map((f) => join(d, f));

// 1) ملفات الجافاسكربت
const js = [...ls("."), ...ls("scripts"), ...ls("tools")].filter((f) => /\.(m?js)$/.test(f) && statSync(join(ROOT, f)).isFile());
for (const f of js) syn(f, join(ROOT, f));
// السكربتات المضمّنة داخل صفحات HTML
for (const page of ls(".").filter((f) => f.endsWith(".html"))) {
  const s = readFileSync(join(ROOT, page), "utf8"); let i = 0;
  for (const m of s.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/gi)) {
    const attrs = m[1] || ""; i++;
    if (/\bsrc=/.test(attrs) || (/\btype=/.test(attrs) && !/type=["']?(text\/javascript|module)/.test(attrs))) continue;
    const line = s.slice(0, m.index).split("\n").length;
    const f = join(tmp, `inline-${i}${/module/.test(attrs) ? ".mjs" : ".js"}`);
    writeFileSync(f, m[2]); syn(`${page} سكربت رقم ${i} (سطر ${line})`, f);
  }
}
// 2) ملفات JSON
for (const f of [...ls("."), ...ls("scripts")].filter((f) => f.endsWith(".json"))) {
  try { JSON.parse(readFileSync(join(ROOT, f), "utf8")); } catch (e) { fail(f + " — " + e.message); }
}
console.log(`✔︎ فحص الكتابة: ${js.length} ملف + السكربتات المضمّنة`);

// 3) فتح التطبيق في متصفح حقيقي (بدون إنترنت خارجي عشان النتيجة ما تتأثر بالمواقع الخارجية)
if (!process.argv.includes("--no-browser")) {
  const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".mp3": "audio/mpeg", ".svg": "image/svg+xml" };
  const srv = createServer((q, r) => {
    let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
    const f = join(ROOT, p);
    if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream" }); r.end(readFileSync(f));
  }).listen(0);
  const port = srv.address().port;
  const { chromium } = await import("playwright-core");
  const exe = process.env.CHROME || ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(existsSync);
  const b = await chromium.launch({ executablePath: exe, args: ["--no-sandbox"] });
  for (const path of ["/index.html", "/index.html?ios=0", "/v2.html"]) {
    if (!existsSync(join(ROOT, path.split("?")[0]))) continue;
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    await ctx.route("**/*", (rt) => (new URL(rt.request().url()).hostname === "localhost" ? rt.continue() : rt.abort()));
    const pg = await ctx.newPage(); const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e.message || e).slice(0, 300)));
    try { await pg.goto(`http://localhost:${port}${path}`, { waitUntil: "load", timeout: 45000 }); await pg.waitForTimeout(6000); }
    catch (e) { errs.push("ما فتحت الصفحة: " + e.message.slice(0, 200)); }
    if (errs.length) fail(`${path} — أخطاء عند الفتح:\n  ` + errs.join("\n  "));
    else console.log(`✔︎ ${path} فتحت بدون أخطاء`);
    await ctx.close();
  }
  // 🛰️ شاشة التتبع بموقف حقيقي (F3253 يوم 23 ديسمبر 23:40): أقلعت 21:17 و FR24 مسح وقت وصولها — لازم ما تظهر «لم تقلع بعد»
  const { readTrk, auditTrk } = await import("../scripts/watch.mjs"), at = Date.parse("2026-12-23T20:40:00Z"), S = at / 1000;
  const base = { updated: S, frAt: S, date: "2026-12-23", atd: {}, low: {}, ac: {}, reg: {}, eta: {}, rot: {}, ata: {}, air: {} };
  const dep = { s: "departed", t: "", ft: "", dep: "21:17" }, late = { s: "delayed", t: "22:40" };
  const CASES = [
    ["هبوط تقديري بدون وقت FR24", { ...base, ata: { F3253: "~22:41" }, air: { F3253: 1 }, fr: { F3253: dep, F3254: late } }, /يُرجّح أنها وصلت.*أقلعت 21:17/],
    ["في الجو وتصل بعد منتصف الليل", { ...base, fr: { F3253: { ...dep, t: "00:20", ft: "00:20", dep: "22:50" }, F3254: late } }, /باقي على الهبوط.*أقلعت 22:50/],
    ["أقلعت بدون أي وقت", { ...base, fr: { F3253: dep, F3254: late } }, /أقلعت من الرياض/],
    ["إقلاع من الرصد فقط والحالة متأخرة", { ...base, air: { F3253: 1 }, fr: { F3253: { s: "delayed", t: "23:55" }, F3254: late } }, /أقلعت من الرياض/],
    ["ما أقلعت فعلاً", { ...base, fr: { F3253: { s: "delayed", t: "23:55" }, F3254: late } }, /لم تقلع من الرياض/],
  ];
  for (const [name, J, want] of CASES) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", timezoneId: "Asia/Riyadh" });
    await ctx.route("**/*", (rt) => { const u = new URL(rt.request().url()); return u.hostname === "localhost" ? rt.continue() : u.pathname.endsWith("/adsb.json") ? rt.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(J) }) : rt.abort(); });
    const pg = await ctx.newPage(); await pg.clock.setFixedTime(at);
    try {
      await pg.goto(`http://localhost:${port}/index.html`, { waitUntil: "load", timeout: 45000 });
      const T = await pg.evaluate(`(async()=>{useSched({flights:[{airline:"فلاي أديل",no:"F3254",inNo:"F3253",inArr:"17:20",dest:"الرياض",iata:"RUH",time:"18:00",dur:100,days:[0,3,4,6],start:"2026-12-09",until:"2026-12-31",c:C.f3}]});setDepNo();await loadRelay();return(${readTrk})()})()`);
      const x = T.find((t) => t.n === "F3254"), P = auditTrk({ trk: T, J, now: 1420 });
      if (process.env.SHOW) console.log(name, "→", x && x.txt, x && x.err || "");
      if (!x || !want.test(x.txt)) fail(`شاشة التتبع — ${name}: ظهر «${x && x.txt.slice(0, 120)}»`);
      else if (P.length) fail(`شاشة التتبع — ${name}: ${P[0].m}`); else console.log(`✔︎ شاشة التتبع: ${name}`);
      if (process.env.SHOT) { await pg.evaluate(() => openTrack(flightsOn(TODAY)[0], TODAY)); await pg.waitForTimeout(1500); await pg.screenshot({ path: `${process.env.SHOT}${CASES.findIndex((c) => c[0] === name)}.png` }); }
    } catch (e) { fail(`شاشة التتبع — ${name}: ${String(e.message).slice(0, 300)}`); }
    await ctx.close();
  }
  await b.close(); srv.close();
}
if (bad) { console.log(`\n⛔ ${bad} مشكلة — ما راح ينشر، والنسخة الحالية تبقى شغالة`); process.exit(1); }
console.log("\n✅ كل الفحوصات سليمة");
