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
  await b.close(); srv.close();
}
if (bad) { console.log(`\n⛔ ${bad} مشكلة — ما راح ينشر، والنسخة الحالية تبقى شغالة`); process.exit(1); }
console.log("\n✅ كل الفحوصات سليمة");
