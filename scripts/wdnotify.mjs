// 📋 تنبيه شخصي لكل موظف برحلاته من لوحة توزيع العمل (14 ديسمبر)
// 1) أول ما يعتمد المشرف توزيع اليوم (أو بكرة): «تم توزيعك على رحلة SV1383» — بدون بوابة (قابلة للتغيير)
// 2) لو تأخرت رحلته (من وصول الطائرة + الوقت الأرضي، نفس قاعدة لوحة FIDS) أو ألغيت: تنبيه له
// 🧪 TEST: كل التنبيهات تروح للمالك فقط (15024232) وعليها اسم الموظف المقصود، لين يعتمدها ويعمّمها
import { trusted, airlineOk, onLeave, OWNER } from "./gate.mjs";
const TEST = false; // معمّم للجميع (17 ديسمبر)
const pad = (n) => String(n).padStart(2, "0");
const toMin = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
const fmt = (m) => pad(Math.floor((((m % 1440) + 1440) % 1440) / 60)) + ":" + pad(((m % 60) + 60) % 60);
const wrap = (m) => ((m % 1440) + 2160) % 1440 - 720;
const DAYS = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
const gtOf = (no) => (/^(SV|XY|F3)/.test(no) ? 40 : 60); // الوقت الأرضي: السعودية وناس وأديل 40، الدولي 60
const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };

export function makeWd({ SB_URL, KEY, rpc, wp, etaOf, flightsOf, aud }) {
  const H = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}) };
  let at = 0, names = {}, namesAt = 0;
  async function cfg(keys) {
    const r = await fetch(SB_URL + "/rest/v1/ajf_cfg?select=k,v&k=in.(" + keys.join(",") + ")", { headers: H, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new Error("cfg " + r.status);
    return Object.fromEntries((await r.json()).map((x) => [x.k, x.v]));
  }
  async function send(day, key, stage, emp, title, body, ttl) {
    if (!(await rpc("ajf_push_claim", { p_day: day, p_flight: key, p_stage: stage }).catch(() => false))) return;
    const to = TEST ? OWNER : String(emp);
    const subs = (await rpc("ajf_push_targets_emp")).filter((s) => String(s.emp) === to || String(s.emp) === OWNER); // + نسخة للمالك للمتابعة
    const t = TEST ? `🧪 ${names[emp] || emp} · ${title}` : title;
    const J = (title) => JSON.stringify({ title, body, tag: "ajf-wd-" + emp + "-" + key, url: "./" });
    const msg = J(t), copy = J(`👁 ${names[emp] || emp} · ${title}`);
    let ok = 0;
    await Promise.all(subs.map(async (s) => {
      try { await wp.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, String(s.emp) === to ? msg : copy, { TTL: ttl, urgency: "high", topic: ("wd" + emp).replace(/[^A-Za-z0-9]/g, "").slice(0, 32) }); ok++; }
      catch (e) { if (e.statusCode === 404 || e.statusCode === 410) await rpc("ajf_push_drop", { p_endpoint: s.endpoint }).catch(() => {}); else console.log("wd: send", e.statusCode || e.message); }
    }));
    console.log(`wd: ${key} ${stage} → ${names[emp] || emp}${TEST ? " (تجربة للمالك)" : ""} ${ok}/${subs.length}`);
  }
  // الإقلاع المتوقع لرحلة مغادرة: من وصول طائرتها + الوقت الأرضي (ما نحسب تأخير قبل ما تقلع الطائرة القادمة)
  function depOf(f, st, nowMin) {
    const fr = (st.fr || {})[f.n];
    if (fr && fr.s === "canceled") return { cxl: true };
    if (fr && fr.s === "departed") return null;
    const std = toMin(f.t);
    if (!f.ino) return null;
    const ifr = (st.fr || {})[f.ino];
    if (ifr && ifr.s === "canceled") return { cxl: true };
    let arr = null;
    const ata = (st.ata || {})[f.ino] || (ifr && ifr.s === "landed" && ifr.t);
    if (ata || (ifr && ifr.s === "departed")) arr = trusted(f.ino, st); // بوابة المراجعة: وقت غير مؤكد = بدون تنبيه تأخير
    if (arr == null || std == null) return null;
    const door = std + Math.max(0, wrap(arr + gtOf(f.n) - std));
    return { m: door, late: door - std };
  }
  return async function wdTick(st, N, F) {
    if (Date.now() - at < 50e3) return; at = Date.now();
    const D0 = await aud.load(N.iso);
    const d2 = new Date(Date.parse(N.iso + "T12:00:00Z") + 864e5), iso2 = d2.toISOString().slice(0, 10);
    const k1 = "wd_" + N.iso.replace(/-/g, "_"), k2 = "wd_" + iso2.replace(/-/g, "_");
    const C = await cfg(Date.now() - namesAt > 30 * 60e3 ? [k1, k2, "wd_roster"] : [k1, k2]);
    if (C.wd_roster && Array.isArray(C.wd_roster.p)) { names = Object.fromEntries(C.wd_roster.p.map((a) => [String(a[0]), a[1]])); namesAt = Date.now(); }
    for (const [iso, k, today] of [[N.iso, k1, true], [iso2, k2, false]]) {
      const S = C[k];
      if (!S || !S.ok || !S.f) continue;
      const dow = new Date(iso + "T12:00:00Z").getUTCDay();
      const FL = flightsOf(F, iso, dow), byN = Object.fromEntries(FL.map((f) => [f.n, f]));
      const day = today ? "اليوم" : "بكرة " + DAYS[dow];
      for (const [emp, all] of Object.entries(S.f)) {
        // التوزيع المعتمد = الموظف على الرحلة. اللي انضافت له إجازة بعد الاعتماد، أو شركة مو مسموحة له: ما يوصله
        const list = Array.isArray(all) ? all.filter((n) => airlineOk(emp, n)) : [];
        if (!list.length || !D0 || onLeave(D0, emp, iso)) continue;
        // 1) تنبيه التوزيع — مرة وحدة لكل اعتماد (لو انلغى الاعتماد وتغيّرت رحلاته ينرسل من جديد)
        const fs = list.map((n) => byN[n] ? `${n} (${byN[n].from ? "إلى " + byN[n].from + " · " : ""}الإقلاع ${byN[n].t})` : n);
        const title = list.length === 1 ? `📋 تم توزيعك على رحلة ${list[0]}` : `📋 تم توزيعك على ${list.length === 2 ? "رحلتين" : list.length + " رحلات"}`;
        await send(iso, "WD" + iso, emp + "-" + hash(list.join(",")), emp, title, `${day} · ${fs.join(" / ")}`, 12 * 3600);
        // 2) تأخير أو إلغاء رحلته (اليوم فقط)
        if (!today) continue;
        for (const n of list) {
          const f = byN[n]; if (!f) continue;
          const D = depOf(f, st, N.mins);
          if (!D) continue;
          if (D.cxl) { await send(iso, "WDX" + n, emp, emp, `❌ رحلتك ${n} ألغيت`, `${day} · كانت الإقلاع ${f.t}`, 6 * 3600); continue; }
          if (D.late < 15) continue;
          const lvl = Math.floor(D.late / 15) * 15; // تنبيه جديد مع كل 15 دقيقة تأخير إضافية
          await send(iso, "WDD" + n, emp + "-" + lvl, emp, `⏱️ تأخير رحلتك ${n}`, `الإقلاع المتوقع ≈${fmt(D.m)} بدل ${f.t} (+${D.late} د)`, 3 * 3600);
        }
      }
    }
  };
}
