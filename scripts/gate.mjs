// ✅ بوابة مراجعة التنبيهات (18 ديسمبر، طلب المشرف): ما ينرسل وقت أو تأخير إلا بعد التأكد منه. «عدم الإرسال أفضل من إرسال خطأ».
// الوقت «مؤكد» إذا تحققت كلها:
//  1) محسوب من رصد حي للطائرة (مو تخمين من الجدول)
//  2) يطابق تقدير FR24 المستقل بفارق 5 دقائق أو أقل
//  3) ثابت دقيقتين على الأقل (ما تغيّر أكثر من 3 دقائق)
//  4) الإشارة ما زالت موجودة، أو انقطعت والطائرة على بعد 70 كم أو أقل وكان وقتها مؤكداً قبل الانقطاع (تغطية الجوف تنقطع عادة عند ~50 كم)
export const TOL = 5, STABLE = 120, FRESH = 180, NEAR_KM = 70;
const toMin = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
// 🌙 (24 ديسمبر، NP119/NP120) وصول قبل منتصف الليل وإقلاع بعده (23:25 ← 00:25): الإقلاع يُحسب في اليوم التالي (1465 دقيقة). نفس القاعدة في index.html (stdM)
export const stdMin = (f) => { const t = toMin(f.t), a = toMin(f.ia); return t == null ? null : t + (a != null && a - t > 720 ? 1440 : 0); };
export const diff = (a, b) => ((a - b) % 1440 + 2160) % 1440 - 720;

// يُستدعى مع كل دورة لرحلة في الجو: يحدّث E.ok (مؤكد أو لا) من آخر رصد وتقدير FR24
export function review(E, frEta, no = "", nowS = Date.now() / 1000) {
  if (!E || nowS - E.at > FRESH) return E;                     // انقطعت الإشارة: الحكم الأخير يبقى كما هو
  const m = toMin(E.t), f = toMin(frEta);
  if (E.c == null || Math.abs(diff(m, E.c)) > 3) { E.c = m; E.since = E.at; }
  E.ok = f != null && Math.abs(diff(m, f)) <= TOL && E.at - E.since >= STABLE
    && (!E.up || /^(SV|XY|F3)/.test(no));                       // الدولي (القاهرة/سوهاج): حساب الصعود يخطئ ~12 دقيقة، ننتظر لين تستقر على ارتفاعها
  return E;
}
// وقت الوصول المؤكد بالدقائق، أو null = لا ترسل
export function trusted(no, state, nowS = Date.now() / 1000) {
  const ata = String((state.ata || {})[no] || ""), E = (state.eta || {})[no], e = E && E.ok ? toMin(E.t) : null;
  if (ata && !/[~≈]/.test(ata)) {                              // هبوط مرصود على الأرض أو سجّله موظف
    const m = toMin(ata);
    return m == null || (e != null && Math.abs(diff(m, e)) > 15) ? null : m; // يخالف الرصد المؤكد بأكثر من 15 دقيقة = خطأ إدخال
  }
  return e != null && (nowS - E.at <= FRESH || E.d <= NEAR_KM) ? e : null;
}

// 🛬 (23 ديسمبر، F3253/F3254) الطائرة القادمة ما أقلعت من محطتها لين الآن: أبكر وصول ممكن = الآن + مدة الطيران، وأبكر إقلاع من الجوف = بعده بالوقت الأرضي.
// إذا هذا يتعدى STD فالتأخير حقيقة مو تقدير. يحتاج دليل صريح إنها على الأرض (FR24 يعرضها متأخرة، أو سلسلة رحلاتها بدون إقلاع).
// يرجع {eta, dep, late, known} بالدقائق أو null. known = الشركة معلنة وقت، فيجوز عرضه بعلامة ≈. نفس المنطق في index.html (groundedLate)
export function groundedLate(f, st, nowMin, nowS = Date.now() / 1000) {
  const std = stdMin(f), sta = toMin(f.ia), fr = (st.fr || {})[f.ino];
  if (std == null || sta == null || !f.ino || !(f.dur > 0) || !st.frAt || nowS - st.frAt > 900) return null;
  if ((st.ata || {})[f.ino] || (st.air || {})[f.ino] || (fr && fr.s !== "delayed")) return null;
  const R = (st.rot || {})[f.ino], leg = R && nowS - R.at < 1200 && R.legs && R.legs[R.legs.length - 1];
  if (!fr && !(leg && leg.no === f.ino && !leg.rd && !leg.ra)) return null;
  const g = /^(SV|XY|F3)/.test(f.n || "") && !(f.iata && INTL.has(f.iata)) ? 40 : 60, floor = nowMin + Math.round(f.dur * 0.75);
  if (floor + g - std < 5) return null;
  const a = fr && toMin(fr.t), ann = a == null ? null : sta + diff(a, sta), known = ann != null && ann >= floor - 10;
  const eta = known ? Math.max(ann, floor) : floor;
  return { eta, dep: eta + g, late: eta + g - std, known };
}
const INTL = new Set(["CAI", "SHJ", "HMB"]);

// 👥 مين يستلم التنبيه (19 ديسمبر، طلب المشرف): فقط الموظف اللي عنده دوام اليوم والرحلة في وقت شفته.
// غير موجود في الجدول، راحة، إجازة/انتداب، أو مشال من توزيع اليوم = ما يوصله شي. لو تعذّرت قراءة الجدول ما ينرسل شي (إعادة المحاولة بالدورة الجاية).
// ساعات الشفتات (جدول العمل ابتداءً من 22 ديسمبر 2026): A 05:00–13:00، B 13:00–21:00، C 16:00–00:00
// (قبلها كان A 06:00–14:00)
export const SHIFT = { A: [300, 780], B: [780, 1260], C: [960, 1440] };
// 🔒 (26 ديسمبر، حزمة «نظّف الكود»): الأرقام الوظيفية ما تنكتب في الكود العام. تنقرأ من Supabase (ajf_sec: alert_rules):
// owner = المالك (توصله كل التنبيهات دائماً لمتابعة الأخطاء)، always = مستثنى يوصله كل الرحلات حتى خارج دوامه، only = موظف توصله رحلات شركة وحدة فقط
export let OWNER = "";
let ALWAYS = new Set(), ONLY = {};
export async function loadRules() {
  const K = process.env.SB_SERVICE_KEY; if (!K) return false;
  try {
    const r = await fetch("https://izhrblrbjdaujshzqqrp.supabase.co/rest/v1/ajf_sec?select=v&k=eq.alert_rules", { headers: { apikey: K, ...(K.startsWith("eyJ") ? { Authorization: "Bearer " + K } : {}) }, signal: AbortSignal.timeout(10000) });
    if (!r.ok) return false;
    const [row] = await r.json(), v = JSON.parse((row && row.v) || "{}");
    if (!v.owner) return false;
    OWNER = String(v.owner);
    ALWAYS = new Set([OWNER, ...(v.always || []).map(String)]);
    ONLY = Object.fromEntries(Object.entries(v.only || {}).map(([e, re]) => [String(e), new RegExp(re)]));
    return true;
  } catch (e) { console.log("rules:", e.message); return false; }
}
if (process.env.SB_SERVICE_KEY) for (let i = 0; i < 3 && !(await loadRules()); i++) await new Promise((ok) => setTimeout(ok, 3000));
export const airlineOk = (emp, ...nos) => { const r = ONLY[String(emp)]; return !r || nos.some((n) => r.test(String(n || ""))); };
export const always = (emp) => ALWAYS.has(String(emp));
const nm = (s) => String(s || "").replace(/[إأآ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/\s+/g, " ").trim();

// الشفتات المسؤولة عن الرحلة: اللي تغطي وقتها على الأرض كامل (من الوصول للإقلاع)، وإذا ما فيه شفت يغطيه كامل فاللي يغطي جزء منه.
// الوقت المؤكد يتقدّم على المجدول؛ رحلة تأخرت بعد منتصف الليل لشفت C
export function shiftsOf(f, state) {
  const std = stdMin(f), g = /^(SV|XY|F3)/.test(f.n || f.ino || "") ? 40 : 60;
  let sta = toMin(f.ia); if (sta == null) sta = std == null ? null : std - g;
  if (sta == null) return [];
  let out = std == null ? sta + g : std; if (out < sta) out += 1440;
  const pick = (a, d) => {
    const E = Object.entries(SHIFT), full = E.filter(([, [s, e]]) => a >= s && d < e);
    return (full.length ? full : E.filter(([, [s, e]]) => Math.min(d, e) > Math.max(a, s))).map(([k]) => k);
  };
  const m = trusted(f.ino, state);
  if (m != null) { const a = sta + diff(m, sta); if (a >= 1440) return ["C"]; const r = pick(a, Math.max(out, a + g)); if (r.length) return r; }
  return pick(sta, out);
}

// نفس pickKey في wd.js: "YYYY-MM" لشهره فقط، و"YYYY-MM-DD" يسري من تاريخه لين يجي جدول أحدث
export function pickKey(mo, d) {
  let best = null, bs = "";
  for (const k in mo || {}) {
    const L = mo[k]; if (!Array.isArray(L) || !L.length) continue; let st;
    if (/^\d{4}-\d{2}$/.test(k)) { if (d.slice(0, 7) !== k) continue; st = k + "-01"; }
    else if (/^\d{4}-\d{2}-\d{2}$/.test(k)) { if (k > d) continue; st = k; } else continue;
    if (st >= bs) { bs = st; best = k; }
  }
  return best;
}
// دوام اليوم من لوحة توزيع العمل (نفس منطق wd.js): { emp: "A"|"B"|"C" }
export function dutyOf(D, iso) {
  const V = D.roster, out = {};
  if (!V) return out;
  const dow = new Date(iso + "T12:00:00Z").getUTCDay();
  const base = (V.p || []).map((a) => ({ id: String(a[0]), n: a[1], s: a[2], o: [a[3], a[4]] }));
  const mk = pickKey(V.mo, iso), L = mk ? V.mo[mk] : null; // جدول الشهر (أو الجدول الساري من تاريخه) يغلب القائمة الأساسية
  const B = Object.fromEntries(base.map((p) => [p.id, p]));
  const P = Array.isArray(L) && L.length ? L.map((a) => ({ id: String(a[0]), n: (B[String(a[0])] && B[String(a[0])].n) || a[1], s: a[2], o: [a[3], a[4]] })) : base;
  const byId = Object.fromEntries(P.map((p) => [p.id, p])), byName = Object.fromEntries(P.map((p) => [nm(p.n), p]));
  const S = D.plan && D.plan.g ? D.plan : null;
  const removed = (id) => !!S && (S.ok ? !Object.values(S.g).some((g) => Array.isArray(g) && g.map(String).includes(id)) : (S.rem || []).map(String).includes(id));
  for (const e of D.emps) {
    const p = byId[String(e.emp)] || byName[nm(e.name)];
    if (!p || !SHIFT[p.s] || dow === p.o[0] || dow === p.o[1]) continue;
    if (onLeave(D, p.id, iso) || removed(p.id)) continue;
    out[String(e.emp)] = p.s;
  }
  return out;
}
// wd.js يحفظ الإجازات بالشكل {l:[...]}
export function onLeave(D, id, iso) {
  const w = D.leaves, L = Array.isArray(w) ? w : w && Array.isArray(w.l) ? w.l : (D.roster && D.roster.lv) || [];
  return L.some((l) => String(l.id) === String(id) && l.from <= iso && (!l.to || iso <= l.to));
}
export const mayGet = (emp, f, state, duty) => always(emp) || (airlineOk(emp, f.n, f.ino) && !!duty[String(emp)] && shiftsOf(f, state).includes(duty[String(emp)]));

export function makeAudience({ SB_URL, KEY, rpc }) {
  const hdr = { apikey: KEY, ...(KEY.startsWith("eyJ") ? { Authorization: "Bearer " + KEY } : {}) };
  const rest = async (path) => { const r = await fetch(SB_URL + "/rest/v1/" + path, { headers: hdr, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw new Error(path.split("?")[0] + " " + r.status); return r.json(); };
  let c = null, at = 0;
  // يرجع {duty, emps, ...} أو null لو تعذّرت القراءة وما فيه نسخة لنفس اليوم
  async function load(iso) {
    if (!OWNER) await loadRules();
    if (c && c.iso === iso && Date.now() - at < 2 * 60e3) return c;
    try {
      const day = "wd_" + iso.replace(/-/g, "_");
      const [cfg, emps] = await Promise.all([rest("ajf_cfg?select=k,v&k=in.(wd_roster,wd_leaves," + day + ")"), rest("employees?select=emp,name,is_admin&active=eq.true")]);
      const C = Object.fromEntries(cfg.map((x) => [x.k, x.v]));
      if (!C.wd_roster) throw new Error("wd_roster فاضي");
      const D = { iso, roster: C.wd_roster, leaves: C.wd_leaves || null, plan: C[day] || null, emps };
      D.duty = dutyOf(D, iso); D.sups = emps.filter((e) => e.is_admin);
      if (!c || c.iso !== iso) console.log(`aud: ${iso} على الدوام ${Object.keys(D.duty).length} من ${emps.length} · ${Object.keys(SHIFT).map((s) => s + " " + Object.values(D.duty).filter((x) => x === s).length).join(" ")}`);
      c = D; at = Date.now();
    } catch (e) { console.log("aud:", e.message); }
    return c && c.iso === iso ? c : null;
  }
  // أجهزة الموظفين المسموح لهم بتنبيه هالرحلة
  async function subsFor(f, state, iso) {
    const D = await load(iso); if (!D) return [];
    return (await rpc("ajf_push_targets_emp")).filter((s) => mayGet(s.emp, f, state, D.duty));
  }
  return { load, subsFor };
}
