// ✅ بوابة مراجعة التنبيهات (18 ديسمبر، طلب المشرف): ما ينرسل وقت أو تأخير إلا بعد التأكد منه. «عدم الإرسال أفضل من إرسال خطأ».
// الوقت «مؤكد» إذا تحققت كلها:
//  1) محسوب من رصد حي للطائرة (مو تخمين من الجدول)
//  2) يطابق تقدير FR24 المستقل بفارق 5 دقائق أو أقل
//  3) ثابت دقيقتين على الأقل (ما تغيّر أكثر من 3 دقائق)
//  4) الإشارة ما زالت موجودة، أو انقطعت والطائرة على بعد 70 كم أو أقل وكان وقتها مؤكداً قبل الانقطاع (تغطية الجوف تنقطع عادة عند ~50 كم)
export const TOL = 5, STABLE = 120, FRESH = 180, NEAR_KM = 70;
const toMin = (t) => { const m = String(t || "").match(/(\d{1,2}):(\d{2})/); return m ? +m[1] * 60 + +m[2] : null; };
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
