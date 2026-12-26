"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const DATA = require(path.join(ROOT, "data.js"));
const MODEL = require(path.join(ROOT, "model.js"));
const I18N = require(path.join(ROOT, "i18n.js"));

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log("  [PASS]", name);
}

console.log("=== 1. Demographic Model Verification ===");

check("World anchor population on July 1, 2026 matches UN WPP 2024", () => {
  const pop = MODEL.worldPopAt(Date.UTC(2026, 6, 1));
  assert.strictEqual(Math.round(pop), 8300678396);
});

check("Bearak et al. (2020) & (2025) 5-year global induced abortion benchmarks match", () => {
  const avg = (y0, y1) => {
    let s = 0;
    for (let y = y0; y <= y1; y++) s += MODEL.abortionsInYear(y + 0.5);
    return s / (y1 - y0 + 1);
  };
  const a90_94 = avg(1990, 1994) / 1e6;
  const a15_19 = avg(2015, 2019) / 1e6;
  const a20_24 = avg(2020, 2024) / 1e6;
  console.log(`    1990-94: ${a90_94.toFixed(2)}M/yr | 2015-19: ${a15_19.toFixed(2)}M/yr | 2020-24: ${a20_24.toFixed(2)}M/yr`);
  assert(Math.abs(a90_94 - 55.1) < 0.8, `1990-94 expected ~55.1M, got ${a90_94}`);
  assert(Math.abs(a15_19 - 73.3) < 0.8, `2015-19 expected ~73.3M, got ${a15_19}`);
  assert(Math.abs(a20_24 - 75.6) < 0.8, `2020-24 expected ~75.6M, got ${a20_24}`);
});

check("Calendar day shares sum to 1.000000 for non-leap (1998) and leap (2000) years", () => {
  for (const y of [1998, 2000, 1960, 2024, 2026]) {
    let sumMonth = 0;
    let sumDays = 0;
    for (let m = 1; m <= 12; m++) {
      const sh = MODEL.calendarShares(y, m);
      sumMonth += sh.monthShare;
      sumDays += sh.dayShare * MODEL.daysInMonth(y, m);
    }
    assert(Math.abs(sumMonth - 1.0) < 1e-12, `Year ${y} monthShare sum=${sumMonth}`);
    assert(Math.abs(sumDays - 1.0) < 1e-12, `Year ${y} dayShare sum=${sumDays}`);
  }
});

check("Feb 29, 2000 leap-day bug is fixed (matches Feb 28, 2000 within 1%)", () => {
  const now = Date.UTC(2026, 11, 26);
  const r28 = MODEL.computeReport(2000, 2, 28, now);
  const r29 = MODEL.computeReport(2000, 2, 29, now);
  const ratio = r29.aliveDay / r28.aliveDay;
  assert(ratio > 0.99 && ratio < 1.01, `Expected ~1.0, got ${ratio}`);
  assert.strictEqual(r29.leapDay, true);
  assert.strictEqual(r28.leapDay, false);
});

check("Continuity across 2025-12-31 -> 2026-01-01 boundary", () => {
  const now = Date.UTC(2026, 11, 26);
  const rA = MODEL.computeReport(2025, 12, 31, now);
  const rB = MODEL.computeReport(2026, 1, 1, now);
  assert(Math.abs(rA.survFromBirth - rB.survFromBirth) < 0.005, `Jump: ${rA.survFromBirth} vs ${rB.survFromBirth}`);
  assert(Math.abs(rA.fullSurv - rB.fullSurv) < 0.005, `Full jump: ${rA.fullSurv} vs ${rB.fullSurv}`);
});

check("All cohort invariants hold across full 1920-2026 range", () => {
  const now = Date.UTC(2026, 11, 26);
  const dates = [
    [1920, 1, 1], [1935, 7, 1], [1950, 6, 15], [1960, 3, 8],
    [1975, 11, 3], [1980, 5, 20], [1990, 1, 15], [1998, 6, 15],
    [2000, 2, 29], [2010, 10, 10], [2020, 9, 1], [2025, 6, 1], [2026, 12, 26]
  ];
  console.log("\n    Date        Age  LiveBirths  Abortions  AliveNow   BirthSurv  FullSurv  AbShare  Older%");
  for (const [y, m, d] of dates) {
    const r = MODEL.computeReport(y, m, d, now);
    assert(Number.isFinite(r.aliveYear) && r.aliveYear >= 0);
    assert(Math.abs((r.aliveYear + r.diedPostBirthYear) - r.bornThatYear) < 1e-3);
    assert(Math.abs((r.aliveYear + r.diedPostBirthYear + r.abortedThatYear) - r.totalCohortYear) < 1e-3);
    assert(Math.abs((r.fullSurv + r.diedPostBirthShare + r.abortedShare) - 1.0) < 1e-10);
    assert(Math.abs((r.olderPct + r.youngerPct) - 100.0) < 1e-10);
    assert(r.fullSurv < r.survFromBirth, `Expected fullSurv < survFromBirth for ${y}`);
    assert.strictEqual(r.isPre1990, y < 1990);
    console.log(
      `    ${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}  ${r.age.toFixed(1).padStart(5)}` +
      `  ${(r.bornThatYear / 1e6).toFixed(2).padStart(8)}M` +
      `  ${(r.abortedThatYear / 1e6).toFixed(2).padStart(8)}M` +
      `  ${(r.aliveYear / 1e6).toFixed(2).padStart(7)}M` +
      `   ${(r.survFromBirth * 100).toFixed(1).padStart(6)}%` +
      `    ${(r.fullSurv * 100).toFixed(1).padStart(6)}%` +
      `   ${(r.abortedShare * 100).toFixed(1).padStart(5)}%` +
      `  ${r.olderPct.toFixed(1).padStart(6)}%`
    );
  }
  console.log("");
});

console.log("=== 2. Localization (20 Languages) & DOM Parity Verification ===");

const REQUIRED_KEYS = Object.keys(I18N.en);
check("All 20 languages have identical complete key sets and valid output", () => {
  const langs = Object.keys(I18N);
  assert.strictEqual(langs.length, 20);
  for (const code of langs) {
    const L = I18N[code];
    for (const k of REQUIRED_KEYS) {
      assert(k in L, `Missing key "${k}" in lang "${code}"`);
      assert.strictEqual(typeof L[k], typeof I18N.en[k], `Type mismatch for "${k}" in "${code}"`);
    }
    // Exercise every function
    const samples = [
      L.worldMini("300,000", "150,000", "180,000", "2.18"),
      L.errRange(2026),
      L.who("1998-06-15", 28),
      L.noteDay(327000, L.eqIceland("0.9")),
      L.eqStadium("4"),
      L.tickYear(L.watchFmt(1, 5), "2.34", L.everySec(6)),
      L.legAlive("62.1%"),
      L.legDied("7.3%"),
      L.legAborted("30.6%"),
      L.bsDay("327,000"),
      L.noteSurvFull(1998, "193M", "134M", "59M", "14M", "120M"),
      L.noteSurvBirths(1998, "134M", "14M"),
      L.noteDayGoneFull("200,000", "37.9%", "38,000", "162,000"),
      L.noteDayGoneBirths("38,000", "10.5%"),
      L.compareToBirths("62.1%", "89.5%"),
      L.compareToFull("62.1%", "89.5%"),
      L.pre1990Note(1960),
      L.sAbShare("30.6%"),
      L.sAbRate("39.0"),
      L.sAbEvery(L.everySec("0.41")),
      L.noteAbortion(1998, "59M", "30.6%"),
      L.valRank("44.2%"),
      L.legOld("55.8%"),
      L.legYoung("44.2%"),
      L.noteRank("55.8%", "44.2%"),
      L.valLast(2120),
      L.noteLast(2120),
      L.chipAge(28),
      L.chipZodiac(L.zodiac[5]),
      L.chipAnimal(L.animals[2]),
      L.shareFull("1998-06-15", "327k", "62.1%", "30.6%", "7.3%"),
      L.shareBirths("1998-06-15", "327k", "89.5%", "10.5%"),
      L.everyMin(3),
      L.everyHour("1.2")
    ];
    for (const s of samples) {
      assert.strictEqual(typeof s, "string");
      assert(s.length > 0, `Empty string in lang ${code}`);
      assert(!s.includes("undefined"), `Found "undefined" in lang ${code}: ${s}`);
      assert(!s.includes("NaN"), `Found "NaN" in lang ${code}: ${s}`);
    }
    assert.strictEqual(L.titlesFull.length, 6, `titlesFull length in ${code}`);
    assert.strictEqual(L.titlesBirths.length, 7, `titlesBirths length in ${code}`);
    // Verify no leftover third-party handle
    assert(!L.foot.includes("@OwenJzhlYzll"), `Leftover promo handle in foot (${code})`);
    assert(!L.shareFull("1998-06-15", "327k", "62.1%", "30.6%", "7.3%").includes("@OwenJzhlYzll"));
  }
});

check("Every DOM ID referenced in app.js exists in index.html & app.js syntax is valid", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");
  // Syntax check app.js
  new vm.Script(appSrc);
  const idMatches = [...appSrc.matchAll(/\$\("([A-Za-z0-9_-]+)"\)/g)].map(m => m[1]);
  const uniqueIds = [...new Set(idMatches)];
  const missingIds = uniqueIds.filter(id => !html.includes(`id="${id}"`));
  assert.deepStrictEqual(missingIds, [], `Missing DOM IDs in index.html: ${missingIds.join(", ")}`);
  console.log(`    Verified ${uniqueIds.length} unique DOM element bindings in index.html`);
});

check("End-to-end UI simulation of app.js across all 20 languages, both modes, and all preset dates", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const appSrc = fs.readFileSync(path.join(ROOT, "app.js"), "utf8");

  function makeEl(id, attrs = {}) {
    const classes = new Set();
    const listeners = {};
    return {
      id,
      attrs,
      value: attrs.value || "",
      textContent: "",
      innerHTML: "",
      href: "",
      style: {},
      offsetLeft: 0,
      offsetWidth: 60,
      clientWidth: 400,
      scrollLeft: 0,
      children: [],
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        toggle(c, force) { force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c)); },
        contains(c) { return classes.has(c); }
      },
      appendChild(ch) { this.children.push(ch); },
      getAttribute(k) { return this.attrs[k] || null; },
      addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
      dispatch(ev, eObj = {}) { (listeners[ev] || []).forEach(fn => fn(eObj)); },
      scrollIntoView() {}
    };
  }

  const els = {};
  for (const m of html.matchAll(/id="([A-Za-z0-9_-]+)"/g)) {
    els[m[1]] = makeEl(m[1]);
  }
  const langBtns = Object.keys(I18N).map(code => makeEl("lb-" + code, { "data-lang": code }));
  const chipBtns = ["1998-06-15", "1960-03-08", "2020-09-01", "2000-02-29"].map(d => makeEl("chip-" + d, { "data-date": d }));

  const doc = {
    documentElement: { lang: "en", dir: "ltr" },
    title: "",
    body: { appendChild() {}, removeChild() {} },
    getElementById(id) {
      if (!els[id]) throw new Error("Unknown DOM id requested: " + id);
      return els[id];
    },
    createElement(tag) { return makeEl(tag); },
    querySelectorAll(sel) {
      if (sel === "#langbar button") return langBtns;
      if (sel === ".chips button[data-date]") return chipBtns;
      return [];
    }
  };

  let intervalFn = null;
  const ctx = {
    window: null,
    document: doc,
    navigator: { languages: ["en-US"], language: "en-US" },
    localStorage: { getItem() { return null; }, setItem() {} },
    requestAnimationFrame(fn) { fn(); },
    setInterval(fn) { intervalFn = fn; return 1; },
    setTimeout(fn) { return 1; },
    DEMO_DATA: DATA,
    MODEL: MODEL,
    I18N: I18N,
    Date: Date,
    Math: Math,
    parseInt: parseInt,
    encodeURIComponent: encodeURIComponent,
    String: String
  };
  ctx.window = ctx;
  vm.runInNewContext(appSrc, ctx);

  // Check initial render (English, Full mode, 1998-06-15)
  assert(els.valSurv.textContent.includes("%"), "valSurv should render %");
  assert(els.barAborted.style.width !== "0%", "barAborted should be non-zero in full mode");
  assert(els.valDay.textContent.length > 0 && els.valDay.textContent !== "—");
  assert(els.report.classList.contains("show"));

  // Exercise all 20 languages, both modes, and all 4 preset dates
  for (const lb of langBtns) {
    els.langbar.dispatch("click", { target: { closest() { return lb; } } });
    const code = lb.getAttribute("data-lang");
    assert.strictEqual(doc.documentElement.dir, (code === "ar" || code === "ur") ? "rtl" : "ltr");
    for (const cb of chipBtns) {
      cb.dispatch("click", {});
      if (intervalFn) intervalFn();
      for (const key of ["valSurv", "valDay", "valMonth", "valYear", "vAbYear", "vAbDay", "valRank", "bigTitle", "titleLine", "noteSurv", "noteAbortion"]) {
        const txt = els[key].textContent || els[key].innerHTML;
        assert(txt && txt.length > 0, `Empty ${key} in ${code}`);
        assert(!txt.includes("NaN") && !txt.includes("undefined"), `Bad value in ${key} (${code}): ${txt}`);
      }
    }
  }

  // Toggle to births-only mode and verify barAborted collapses to 0%
  els.compareBtn.dispatch("click", {});
  assert.strictEqual(els.barAborted.style.width, "0%");
  // Toggle back to full mode
  els.compareBtn.dispatch("click", {});
  assert(parseFloat(els.barAborted.style.width) > 10);
});

check("index.html is 100% self-contained (zero external assets) and executes standalone", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  assert(!/<link[^>]+rel=["']stylesheet["']/i.test(html), "index.html must not reference external stylesheets");
  assert(!/<script[^>]+src=/i.test(html), "index.html must not reference external scripts");
  assert(!/href=["']assets\//i.test(html), "index.html must not reference local assets/");
  assert(html.includes('href="data:image/svg+xml,'), "index.html should inline its SVG favicon");

  const styleMatch = html.match(/<style>([\s\S]*?)<\/style>/);
  assert(styleMatch && styleMatch[1].length > 5000, "inline <style> missing or too small");

  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.strictEqual(scriptMatches.length, 1, "index.html should have exactly one inline <script> block");
  const inlineJs = scriptMatches[0][1];

  // Run the inline script in a completely isolated VM with NO pre-loaded DEMO_DATA/MODEL/I18N
  function makeEl(id, attrs = {}) {
    const classes = new Set();
    const listeners = {};
    return {
      id, attrs, value: attrs.value || "", textContent: "", innerHTML: "", href: "", style: {},
      offsetLeft: 0, offsetWidth: 60, clientWidth: 400, scrollLeft: 0, children: [],
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        toggle(c, force) { force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c)); },
        contains(c) { return classes.has(c); }
      },
      appendChild(ch) { this.children.push(ch); },
      getAttribute(k) { return this.attrs[k] || null; },
      addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
      dispatch(ev, eObj = {}) { (listeners[ev] || []).forEach(fn => fn(eObj)); },
      scrollIntoView() {}
    };
  }
  const els = {};
  for (const m of html.matchAll(/id="([A-Za-z0-9_-]+)"/g)) els[m[1]] = makeEl(m[1]);
  const langBtns = Object.keys(I18N).map(code => makeEl("lb-" + code, { "data-lang": code }));
  const chipBtns = ["1998-06-15", "1960-03-08", "2020-09-01", "2000-02-29"].map(d => makeEl("chip-" + d, { "data-date": d }));

  const ctx = {
    window: null,
    document: {
      documentElement: { lang: "en", dir: "ltr" },
      title: "",
      body: { appendChild() {}, removeChild() {} },
      getElementById(id) { if (!els[id]) throw new Error("Missing id: " + id); return els[id]; },
      createElement(tag) { return makeEl(tag); },
      querySelectorAll(sel) {
        if (sel === "#langbar button") return langBtns;
        if (sel === ".chips button[data-date]") return chipBtns;
        return [];
      }
    },
    navigator: { languages: ["en-US"], language: "en-US" },
    localStorage: { getItem() { return null; }, setItem() {} },
    requestAnimationFrame(fn) { fn(); },
    setInterval() { return 1; },
    setTimeout() { return 1; },
    Date, Math, parseInt, encodeURIComponent, String
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(inlineJs, ctx);

  assert(els.report.classList.contains("show"), "Standalone index.html did not render report");
  assert(els.valSurv.textContent.includes("%"), "Standalone index.html did not populate survival rate");
  assert(parseFloat(els.barAborted.style.width) > 20, "Standalone index.html did not render abortion bar");
  assert(els.worldPop.textContent.length > 5 && els.worldPop.textContent !== "—", "Standalone index.html did not render world pop");
  console.log(`    Standalone index.html (${(html.length / 1024).toFixed(1)} KB) executed cleanly with zero external dependencies`);
});

console.log(`\nAll ${passed} verification checks passed!`);
