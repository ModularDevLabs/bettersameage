"use strict";
/* ============================================================================
   BetterSameAge UI Controller (app.js)
   Depends on data.js (DEMO_DATA), model.js (MODEL), and i18n.js (I18N).
   ============================================================================ */

(function () {
  var lang = "en";
  var mode = "full"; // "full" (incl. induced abortions — default) | "births" (live births only)
  var report = null;
  var animStart = 0;

  var LANG_KEY = "bettersameage-lang";
  var MODE_KEY = "bettersameage-mode";

  var APPROX_UNITS = {
    en: [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]],
    es: [[1e9, "mil millones"], [1e6, "millones"], [1e3, "mil"]],
    fr: [[1e9, "milliards"], [1e6, "millions"], [1e3, "mille"]],
    de: [[1e9, "Milliarden"], [1e6, "Millionen"], [1e3, "Tausend"]],
    pt: [[1e9, "bilhões"], [1e6, "milhões"], [1e3, "mil"]],
    ru: [[1e9, "млрд"], [1e6, "млн"], [1e3, "тыс."]],
    ar: [[1e9, "مليار"], [1e6, "مليون"], [1e3, "ألف"]],
    id: [[1e9, "miliar"], [1e6, "juta"], [1e3, "ribu"]],
    vi: [[1e9, "tỷ"], [1e6, "triệu"], [1e3, "nghìn"]],
    tr: [[1e9, "milyar"], [1e6, "milyon"], [1e3, "bin"]],
    hi: [[1e9, "अरब"], [1e7, "करोड़"], [1e5, "लाख"], [1e3, "हज़ार"]],
    th: [[1e9, "พันล้าน"], [1e6, "ล้าน"], [1e3, "พัน"]],
    pl: [[1e9, "mld"], [1e6, "mln"], [1e3, "tys."]],
    it: [[1e9, "miliardi"], [1e6, "milioni"], [1e3, "mila"]],
    nl: [[1e9, "miljard"], [1e6, "miljoen"], [1e3, "duizend"]],
    ur: [[1e9, "ارب"], [1e7, "کروڑ"], [1e5, "لاکھ"], [1e3, "ہزار"]],
    fil: [[1e9, "bilyon"], [1e6, "milyon"], [1e3, "libo"]]
  };

  function $(id) { return document.getElementById(id); }
  function t() { return I18N[lang] || I18N.en; }
  function fmt(n) { return Math.round(n).toLocaleString(t().locale); }
  function numDec(v, digits) {
    return v.toLocaleString(t().locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  function approx(n) {
    if (APPROX_UNITS[lang]) {
      var units = APPROX_UNITS[lang];
      for (var i = 0; i < units.length; i++) {
        if (n >= units[i][0]) {
          var v = n / units[i][0];
          return "≈ " + (v >= 100 ? fmt(v) : numDec(v, v >= 10 ? 1 : 2)) + " " + units[i][1];
        }
      }
      return "≈ " + fmt(n);
    }
    var cunits = lang === "zh" ? [[1e8, "亿"], [1e4, "万"]]
      : lang === "ja" ? [[1e8, "億"], [1e4, "万"]]
      : [[1e8, "억"], [1e4, "만"]];
    for (var j = 0; j < cunits.length; j++) {
      if (n >= cunits[j][0]) {
        var cv = n / cunits[j][0];
        return "≈ " + (cv >= 100 ? Math.round(cv) : numDec(cv, cv >= 10 ? 1 : 2)) + cunits[j][1];
      }
    }
    return "≈ " + fmt(n);
  }

  function approxBare(n) {
    return approx(n).replace("≈ ", "");
  }

  function pct(p) {
    var clamped = Math.max(0, Math.min(100, p));
    var s = numDec(clamped, clamped >= 10 ? 1 : 2);
    return lang === "tr" ? "%" + s : lang === "ur" ? s + "٪" : s + "%";
  }

  function pad(n) { return (n < 10 ? "0" : "") + n; }

  function titleIndexBirths(age) {
    if (age < 13) return 0;
    if (age < 25) return 1;
    if (age < 45) return 2;
    if (age < 60) return 3;
    if (age < 75) return 4;
    if (age < 90) return 5;
    return 6;
  }

  function titleIndexFull(fullSurvPct, age) {
    if (fullSurvPct < 6) return 5;
    if (fullSurvPct < 20) return 4;
    if (fullSurvPct < 38) return 3;
    if (fullSurvPct < 54) return 2;
    if (age >= 30) return 1;
    return 0;
  }

  function zodiacIndex(m, d) {
    var cut = [19, 18, 20, 19, 20, 20, 22, 22, 22, 22, 21, 21];
    return d <= cut[m - 1] ? m - 1 : m;
  }

  // Chinese zodiac year turns at Lichun (Start of Spring, ~Feb 3-5)
  function lichunDay(y) {
    var yy = y % 100;
    if (yy === 0) return 4;
    var c = y >= 2000 ? 3.87 : 4.6295;
    return Math.floor(yy * 0.2422 + c) - Math.floor((yy - 1) / 4);
  }

  function animalIndex(y, m, d) {
    var zy = (m < 2 || (m === 2 && d < lichunDay(y))) ? y - 1 : y;
    return ((zy - 4) % 12 + 12) % 12;
  }

  function formatEvery(perSec, L) {
    if (perSec <= 0) return L.everyHour("—");
    var perOne = 1 / perSec;
    if (perOne < 1.5) return L.everySec(numDec(perOne, 2));
    if (perOne < 90) return L.everySec(Math.max(1, Math.round(perOne)));
    if (perOne < 5400) return L.everyMin(Math.round(perOne / 60));
    return L.everyHour(numDec(perOne / 3600, 1));
  }

  function buildSelects() {
    var mSel = $("inM"), dSel = $("inD"), mv = mSel.value || "6", dv = dSel.value || "15";
    mSel.innerHTML = "";
    dSel.innerHTML = "";
    for (var m = 1; m <= 12; m++) {
      var o = document.createElement("option");
      o.value = m;
      o.textContent = m;
      mSel.appendChild(o);
    }
    for (var d = 1; d <= 31; d++) {
      var o2 = document.createElement("option");
      o2.value = d;
      o2.textContent = d;
      dSel.appendChild(o2);
    }
    mSel.value = mv;
    dSel.value = dv;
  }

  function readDate() {
    return {
      y: parseInt($("inY").value, 10),
      m: parseInt($("inM").value, 10),
      d: parseInt($("inD").value, 10)
    };
  }

  function setDate(y, m, d) {
    $("inY").value = y;
    $("inM").value = m;
    $("inD").value = d;
    $("inPick").value = y + "-" + pad(m) + "-" + pad(d);
  }

  function syncPicker() {
    var v = readDate();
    if (v.y && v.m && v.d) {
      $("inPick").value = v.y + "-" + pad(v.m) + "-" + pad(v.d);
    }
  }

  function showErr(msg) {
    var e = $("err");
    e.textContent = msg;
    e.classList.add("show");
  }

  function hideErr() {
    $("err").classList.remove("show");
  }

  function applyMode(newMode, remember) {
    mode = newMode === "births" ? "births" : "full";
    if (remember) {
      try { localStorage.setItem(MODE_KEY, mode); } catch (e) {}
    }
    $("btnModeFull").classList.toggle("on", mode === "full");
    $("btnModeBirths").classList.toggle("on", mode === "births");
    if (report) renderReport(false);
  }

  function generate() {
    var v = readDate(), now = new Date(), nowYear = now.getFullYear();
    if (!v.y || !v.m || !v.d || v.y < 1920 || v.y > nowYear) {
      showErr(t().errRange(nowYear));
      return;
    }
    var birth = new Date(v.y, v.m - 1, v.d);
    if (birth.getFullYear() !== v.y || birth.getMonth() !== v.m - 1 || birth.getDate() !== v.d) {
      showErr(t().errBad);
      return;
    }
    if (birth.getTime() > now.getTime()) {
      showErr(t().errFuture);
      return;
    }
    hideErr();
    report = MODEL.computeReport(v.y, v.m, v.d, now.getTime());
    animStart = Date.now();
    renderReport(true);
    $("report").classList.add("show");
  }

  function easeOut(x) { return 1 - Math.pow(1 - x, 3); }

  function renderReport(animate) {
    if (!report) return;
    var r = report, L = t();
    var isFull = mode === "full";
    var dateStr = r.y + "-" + pad(r.m) + "-" + pad(r.d);
    var ageInt = Math.floor(r.age);

    var fullSurvPct = r.fullSurv * 100;
    var fullDiedPct = r.diedPostBirthShare * 100;
    var fullAbPct = r.abortedShare * 100;
    var fullGonePct = r.fullGone * 100;

    var birthSurvPct = r.survFromBirth * 100;
    var birthDiedPct = r.diedFromBirth * 100;

    var activeSurvPct = isFull ? fullSurvPct : birthSurvPct;
    var activeDiedPct = isFull ? fullDiedPct : birthDiedPct;
    var activeAbPct = isFull ? fullAbPct : 0;
    var activeGonePct = isFull ? fullGonePct : birthDiedPct;

    $("whoLine").innerHTML = L.who("<bdi>" + dateStr + "</bdi>", ageInt);
    $("badge").textContent = L.badge;

    var ti = isFull
      ? L.titlesFull[titleIndexFull(fullSurvPct, r.age)]
      : L.titlesBirths[titleIndexBirths(r.age)];
    $("bigTitle").textContent = ti[0];
    $("titleLine").innerHTML = ti[1]
      .replace("{surv}", "<b>" + pct(activeSurvPct) + "</b>")
      .replace("{gone}", "<b>" + pct(activeGonePct) + "</b>")
      .replace("{aborted}", '<b class="rose">' + pct(fullAbPct) + "</b>")
      .replace("{died}", "<b>" + pct(fullDiedPct) + "</b>")
      .replace("{day}", "<b>" + approxBare(r.aliveDay) + "</b>");

    $("metaChips").innerHTML =
      "<span>" + L.chipAge(ageInt) + "</span>" +
      "<span>" + L.chipZodiac(L.zodiac[zodiacIndex(r.m, r.d)]) + "</span>" +
      "<span>" + L.chipAnimal(L.animals[animalIndex(r.y, r.m, r.d)]) + "</span>" +
      "<span><bdi>" + dateStr + "</bdi></span>" +
      '<span class="mode-chip' + (isFull ? "" : " births") + '">' + (isFull ? L.modeChipFull : L.modeChipBirths) + "</span>";

    // Living peers cards
    $("labDay").textContent = L.labDay;
    $("labMonth").textContent = L.labMonth;
    $("labYear").textContent = L.labYear;
    $("approxDay").textContent = approx(r.aliveDay);
    $("approxMonth").textContent = approx(r.aliveMonth);
    $("approxYear").textContent = approx(r.aliveYear);

    var eq = r.aliveDay >= 200000
      ? L.eqIceland(numDec(r.aliveDay / 380000, 1))
      : L.eqStadium(fmt(Math.max(1, Math.round(r.aliveDay / 80000))));
    $("noteDay").innerHTML = r.leapDay ? L.noteDayLeap + " " + eq : L.noteDay(r.aliveDay, eq);
    $("noteMonth").textContent = L.noteMonth;

    // Survival card (3-segment bar + breakdown cells)
    $("labSurv").textContent = isFull ? L.labSurvFull : L.labSurvBirths;
    $("valSurv").textContent = pct(activeSurvPct);
    $("legAlive").innerHTML = '<i class="sw sw-gold"></i>' + L.legAlive(pct(activeSurvPct));
    $("legDied").innerHTML = '<i class="sw sw-slate"></i>' + L.legDied(pct(activeDiedPct));
    $("legAborted").innerHTML = isFull ? '<i class="sw sw-rose"></i>' + L.legAborted(pct(activeAbPct)) : "";
    $("legAborted").style.display = isFull ? "" : "none";

    $("bkAlive").textContent = L.bkAlive;
    $("bvAlive").textContent = approxBare(r.aliveYear);
    $("bsAlive").innerHTML = L.bsDay(fmt(r.aliveDay));

    $("bkDied").textContent = L.bkDied;
    $("bvDied").textContent = approxBare(r.diedPostBirthYear);
    $("bsDied").innerHTML = L.bsDay(fmt(r.diedPostBirthDay));

    $("bkAborted").textContent = L.bkAborted;
    $("bvAborted").textContent = approxBare(r.abortedThatYear);
    $("bsAborted").innerHTML = L.bsDay(fmt(r.abortedThatDay));
    $("cellAborted").style.opacity = isFull ? "1" : "0.45";

    if (isFull) {
      $("noteSurv").innerHTML = L.noteSurvFull(
        r.y,
        approxBare(r.totalCohortYear),
        approxBare(r.bornThatYear),
        approxBare(r.abortedThatYear),
        approxBare(r.diedPostBirthYear),
        approxBare(r.aliveYear)
      );
      $("noteDayGone").innerHTML = L.noteDayGoneFull(
        fmt(r.totalGoneDay),
        pct(fullGonePct),
        fmt(r.diedPostBirthDay),
        fmt(r.abortedThatDay)
      );
      $("compareText").innerHTML = L.compareToBirths(pct(fullSurvPct), pct(birthSurvPct));
      $("compareBtn").textContent = L.switchToBirths;
    } else {
      $("noteSurv").innerHTML = L.noteSurvBirths(
        r.y,
        approxBare(r.bornThatYear),
        approxBare(r.diedPostBirthYear)
      );
      $("noteDayGone").innerHTML = L.noteDayGoneBirths(
        fmt(r.diedPostBirthDay),
        pct(birthDiedPct)
      );
      $("compareText").innerHTML = L.compareToFull(pct(fullSurvPct), pct(birthSurvPct));
      $("compareBtn").textContent = L.switchToFull;
    }

    var uncEl = $("uncertaintyNote");
    if (r.isPre1990) {
      uncEl.textContent = L.pre1990Note(r.y);
      uncEl.classList.add("show");
    } else {
      uncEl.classList.remove("show");
    }

    // Dedicated Induced Abortion Impact Card
    $("labAbortion").textContent = L.labAbortion;
    $("kAbYear").textContent = L.kAbYear;
    $("kAbMonth").textContent = L.kAbMonth;
    $("kAbDay").textContent = L.kAbDay;
    $("kAbWatch").textContent = L.kAbWatch;
    $("sAbYear").textContent = L.sAbShare(pct(fullAbPct));
    $("sAbMonth").textContent = L.sAbRate(numDec(r.abortionRateThatYear, 1));
    $("sAbDay").textContent = approx(r.abortedThatDay);
    $("sAbWatch").textContent = L.sAbEvery(formatEvery(r.worldAbortionsPerSec, L));
    $("noteAbortion").innerHTML = L.noteAbortion(r.y, approxBare(r.abortedThatYear), pct(fullAbPct));

    // Rank in humanity
    $("labRank").textContent = L.labRank;
    $("valRank").textContent = L.valRank(pct(r.youngerPct));
    $("legOld").innerHTML = L.legOld(pct(r.olderPct));
    $("legYoung").innerHTML = L.legYoung(pct(r.youngerPct));
    $("noteRank").textContent = L.noteRank(pct(r.olderPct), pct(r.youngerPct));

    // Lived time
    $("labLived").textContent = L.labLived;
    $("kDays").textContent = L.kDays;
    $("kHours").textContent = L.kHours;
    $("kSecs").textContent = L.kSecs;
    $("kWatch").textContent = L.kWatch;
    $("kHeart").textContent = L.kHeart;
    $("kBreath").textContent = L.kBreath;
    $("noteLived").textContent = L.noteLived;

    // Last survivor
    $("labLast").textContent = L.labLast;
    $("valLast").textContent = L.valLast(r.lastYear);
    $("noteLast").textContent = L.noteLast(r.lastYear);

    // Share & methodology
    $("shareX").textContent = L.shareX;
    $("copyBtn").textContent = L.copy;
    $("methodTitle").textContent = L.methodTitle;
    $("methodBody").innerHTML = L.methodBody;

    var shareText = isFull
      ? L.shareFull(dateStr, approxBare(r.aliveDay), pct(fullSurvPct), pct(fullAbPct), pct(fullDiedPct))
      : L.shareBirths(dateStr, approxBare(r.aliveDay), pct(birthSurvPct), pct(birthDiedPct));
    $("shareX").href = "https://twitter.com/intent/tweet?text=" + encodeURIComponent(shareText);
    report.shareText = shareText;

    // Animate bars next frame
    requestAnimationFrame(function () {
      $("barSurv").style.width = activeSurvPct + "%";
      $("barDied").style.width = activeDiedPct + "%";
      $("barAborted").style.width = activeAbPct + "%";
      $("barOld").style.width = r.olderPct + "%";
      $("barYoung").style.width = r.youngerPct + "%";
    });

    if (animate) animStart = Date.now();
    tick();
  }

  function tick() {
    var now = Date.now(), L = t();
    var wr = MODEL.worldRatesAt(now);
    $("worldPop").textContent = fmt(MODEL.worldPopAt(now));
    var midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    var secToday = (now - midnight.getTime()) / 1000;
    $("worldMini").innerHTML = L.worldMini(
      fmt(wr.birthsPerSec * secToday),
      fmt(wr.deathsPerSec * secToday),
      fmt(wr.abortionsPerSec * secToday),
      numDec(wr.netPerSec, 2)
    );

    if (!report) return;
    var r = report;
    var animP = Math.min(1, (now - animStart) / 900);
    var k = easeOut(animP);
    var elapsedWatch = (now - r.generatedAt) / 1000;
    var goneWatch = r.deathsPerSec * elapsedWatch;
    var abWatch = r.worldAbortionsPerSec * elapsedWatch;

    $("valDay").textContent = fmt(r.aliveDay * k);
    $("valMonth").textContent = fmt(r.aliveMonth * k);
    $("valYear").textContent = fmt(Math.max(0, r.aliveYear - goneWatch) * k);

    $("vAbYear").textContent = fmt(r.abortedThatYear * k);
    $("vAbMonth").textContent = fmt(r.abortedThatMonth * k);
    $("vAbDay").textContent = fmt(r.abortedThatDay * k);
    $("vAbWatch").textContent = abWatch < 10 ? numDec(abWatch, 1) : fmt(abWatch);

    var wm = Math.floor(elapsedWatch / 60), ws = Math.floor(elapsedWatch % 60);
    $("tickYear").textContent = L.tickYear(
      L.watchFmt(wm, ws),
      goneWatch < 10 ? numDec(goneWatch, 2) : fmt(goneWatch),
      formatEvery(r.deathsPerSec, L)
    );

    var livedSec = Math.max(0, (now - r.birthTime) / 1000);
    $("vDays").textContent = fmt(livedSec / 86400);
    $("vHours").textContent = fmt(livedSec / 3600);
    $("vSecs").textContent = fmt(livedSec);
    $("vWatch").textContent = L.watchFmt(wm, ws);
    $("vHeart").textContent = fmt((livedSec * 72) / 60);
    $("vBreath").textContent = fmt((livedSec * 15) / 60);
  }

  function detectLang() {
    try {
      var saved = localStorage.getItem(LANG_KEY);
      if (saved && I18N[saved]) return saved;
    } catch (e) {}
    var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    for (var i = 0; i < list.length; i++) {
      if (!list[i]) continue;
      var primary = String(list[i]).toLowerCase().split(/[-_]/)[0];
      if (primary === "tl") primary = "fil";
      if (primary === "in") primary = "id";
      if (I18N[primary]) return primary;
    }
    return "en";
  }

  function detectMode() {
    try {
      var saved = localStorage.getItem(MODE_KEY);
      if (saved === "births" || saved === "full") return saved;
    } catch (e) {}
    return "full";
  }

  function applyLang(newLang, remember) {
    lang = I18N[newLang] ? newLang : "en";
    if (remember) {
      try { localStorage.setItem(LANG_KEY, lang); } catch (e) {}
    }
    var L = t();
    document.documentElement.lang = L.htmlLang;
    document.documentElement.dir = (lang === "ar" || lang === "ur") ? "rtl" : "ltr";
    document.title = L.h1.replace(/<[^>]+>/g, "") + " — BetterSameAge";
    $("copied").classList.remove("show");

    var btns = document.querySelectorAll("#langbar button");
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute("data-lang") === lang;
      btns[i].classList.toggle("on", on);
      if (on) {
        var bar = $("langbar");
        bar.scrollLeft = Math.max(0, btns[i].offsetLeft - (bar.clientWidth - btns[i].offsetWidth) / 2);
      }
    }

    $("h1").innerHTML = L.h1;
    $("sub").textContent = L.sub;
    $("worldLab").textContent = L.worldLab;
    $("formTitle").textContent = L.formTitle;
    $("formHint").textContent = L.formHint;
    $("labY").textContent = L.labY;
    $("labM").textContent = L.labM;
    $("labD").textContent = L.labD;
    $("labPick").textContent = L.labPick;
    $("modeLabel").textContent = L.modeLabel;
    $("btnModeFull").textContent = L.modeFull;
    $("btnModeBirths").textContent = L.modeBirths;
    $("goBtn").textContent = L.go;
    $("tryLab").textContent = L.tryLab;
    $("srcNote").innerHTML = L.src;
    $("foot").innerHTML = L.foot;
    hideErr();
    if (report) renderReport(false);
    tick();
  }

  function fallbackCopy(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    document.body.removeChild(ta);
  }

  // Init
  buildSelects();
  setDate(1998, 6, 15);
  mode = detectMode();
  $("btnModeFull").classList.toggle("on", mode === "full");
  $("btnModeBirths").classList.toggle("on", mode === "births");

  $("langbar").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-lang]");
    if (b) applyLang(b.getAttribute("data-lang"), true);
  });

  $("modeToggle").addEventListener("click", function (e) {
    var b = e.target.closest("button[data-mode]");
    if (b) applyMode(b.getAttribute("data-mode"), true);
  });

  $("compareBtn").addEventListener("click", function () {
    applyMode(mode === "full" ? "births" : "full", true);
  });

  $("goBtn").addEventListener("click", function () {
    generate();
    if (report) $("report").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  ["inY", "inM", "inD"].forEach(function (id) {
    $(id).addEventListener("change", syncPicker);
  });

  $("inPick").addEventListener("change", function () {
    var p = $("inPick").value.split("-");
    if (p.length === 3) setDate(parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10));
  });

  document.querySelectorAll(".chips button[data-date]").forEach(function (b) {
    b.addEventListener("click", function () {
      var p = b.getAttribute("data-date").split("-");
      setDate(parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10));
      generate();
      if (report) $("report").scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  $("copyBtn").addEventListener("click", function () {
    if (!report) return;
    var text = report.shareText;
    var done = function () {
      $("copied").textContent = t().copied;
      $("copied").classList.add("show");
      setTimeout(function () { $("copied").classList.remove("show"); }, 2600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else {
      fallbackCopy(text);
      done();
    }
  });

  applyLang(detectLang(), false);
  generate();
  setInterval(tick, 100);
})();
