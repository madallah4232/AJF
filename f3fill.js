/* تعبئة نموذج فلاي اديل FHR من بيانات تطبيق AJF.
   يشتغل على صفحة https://flyadeal.github.io/fhr-form/ فقط، ويقرأ البيانات من الرابط (#ajf=...)
   — البيانات ما تطلع لأي سيرفر. ما يضغط Submit: المراجعة والإرسال بيد الموظف. */
(function () {
  function toast(msg, bad) {
    var t = document.createElement("div");
    t.dir = "rtl";
    t.textContent = msg;
    t.style.cssText = "position:fixed;left:12px;right:12px;top:12px;z-index:99999;padding:14px 16px;border-radius:12px;font:600 15px/1.5 -apple-system,system-ui,sans-serif;color:#fff;box-shadow:0 6px 24px rgba(0,0,0,.3);background:" + (bad ? "#b3261e" : "#1b7f3b");
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, bad ? 7000 : 6000);
  }
  if (!/flyadeal\.github\.io$/.test(location.hostname) || location.pathname.indexOf("/fhr-form") !== 0) {
    toast("هذا الزر يشتغل على نموذج فلاي اديل فقط", true); return;
  }
  var m = location.hash.match(/ajf=([A-Za-z0-9_-]+)/);
  if (!m) { toast("ما فيه بيانات — افتح النموذج من زر «نموذج فلاي اديل» في الكوردنيتر شيت", true); return; }
  var D;
  try {
    var b = m[1].replace(/-/g, "+").replace(/_/g, "/");
    while (b.length % 4) b += "=";
    var bin = atob(b), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    D = JSON.parse(new TextDecoder().decode(bytes));
  } catch (e) { toast("البيانات في الرابط تالفة — افتحه من التطبيق مرة ثانية", true); return; }

  var $ = function (id) { return document.getElementById(id); };
  function setVal(id, v) {
    var el = $(id);
    if (!el || v == null || v === "") return false;
    if (el.disabled) return false; /* مختار N/A يدوياً */
    el.value = String(v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.classList.remove("error");
    var f = el.closest && el.closest(".field"); if (f) f.classList.remove("has-error");
    return true;
  }
  function setCheck(id, on) {
    var el = $(id); if (!el || !on) return;
    el.checked = true;
    var tile = el.closest(".check-tile"); if (tile) tile.classList.add("checked");
  }
  var filled = 0;
  ["staffName", "station", "reportDate", "senderEmail", "arrFlightNum", "depFlightNum", "destination", "acReg",
   "sta", "std", "ata", "atd", "checkInStart", "checkInEnd", "embStart", "embEnd", "disembStart", "disembEnd",
   "arrPax", "depPax", "arrPrm", "depPrm", "lbbCount", "lbbReason", "delayDuration", "delayRemarks", "remarks"
  ].forEach(function (k) {
    if (k === "lbbReason" && typeof window.toggleLbbReason === "function") window.toggleLbbReason();
    if (setVal(k, D[k])) filled++;
  });
  if (typeof window.toggleLbbReason === "function") window.toggleLbbReason();
  if (D.lbbReason) setVal("lbbReason", D.lbbReason);
  if (D.stand && typeof window.selectStand === "function") window.selectStand(D.stand);
  (D.gse || []).forEach(function (g) { setCheck("gse" + g, true); });
  (D.dis || []).forEach(function (g) { setCheck("dis" + g, true); });
  /* وقت التأخير وملاحظته بالأحمر عشان ينتبه لها الموظف */
  ["delayDuration", "delayRemarks"].forEach(function (k) { var el = $(k); if (el && el.value) { el.style.color = "#d0021b"; el.style.fontWeight = "700"; el.style.webkitTextFillColor = "#d0021b"; } });
  document.querySelectorAll(".section-card.collapsed").forEach(function (c) { c.classList.remove("collapsed"); });
  try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {}
  var miss = (D.miss || []).length;
  toast("✓ تعبّى " + filled + " حقل من التطبيق" + (miss ? " — باقي " + miss + " حقول تكملها بيدك" : "") + ". راجع الكل ثم اضغط Submit Report");
})();
