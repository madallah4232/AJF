// تنبيه عام من المشرف ← شاشة القفل لكل الموظفين المشتركين. يقرأ notice.json (id, title, body) ويُرسل مرة وحدة لكل id
import fs from "node:fs";
const SB_URL = "https://izhrblrbjdaujshzqqrp.supabase.co";
const VAPID_PUBLIC = "BMomC-1J0x_63i0lye7d6qV8aAH5loPmXSaC_xGo7ktQWBpgdcuSsBTwjRb62gbG1VUQIHWTaScBS0QpvooTufI";
const KEY = process.env.SB_SERVICE_KEY, PRIV = process.env.VAPID_PRIVATE;
if (!KEY || !PRIV) { console.log("notice: secrets missing"); process.exit(0); }
let n; try { n = JSON.parse(fs.readFileSync("notice.json", "utf8")); } catch { console.log("notice: no file"); process.exit(0); }
if (!n.id || !n.body) { console.log("notice: empty"); process.exit(0); }
const wp = (await import("web-push")).default;
wp.setVapidDetails("https://madallah4232.github.io/AJF/", VAPID_PUBLIC, PRIV);
const rpc = async (fn, args) => { const r = await fetch(SB_URL + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}), "Content-Type": "application/json" }, body: JSON.stringify(args || {}) }); if (!r.ok) throw new Error(fn + " " + r.status + " " + (await r.text()).slice(0, 200)); return r.json(); };
const day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
if (!(await rpc("ajf_push_claim", { p_day: day, p_flight: "NTC", p_stage: String(n.id) }))) { console.log("notice: already sent", n.id); process.exit(0); }
const msg = JSON.stringify({ title: n.title || "📢 تنبيه", body: String(n.body).slice(0, 300), tag: "ajf-ntc-" + n.id, url: "./", ri: true });
const subs = await rpc("ajf_push_targets");
let ok = 0;
await Promise.all(subs.map(async (s) => {
  try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, msg, { TTL: 6 * 3600, urgency: "high", topic: ("ntc" + n.id).slice(0, 32) }); ok++; }
  catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("notice: send", e.statusCode || e.message); }
}));
console.log(`notice ${n.id} → ${ok}/${subs.length}`);
