"use strict";
/* ============================================================================
   BetterSameAge Demographic Engine (model.js)
   Pure calculation layer usable in both browser and Node.js tests.
   Depends on DEMO_DATA (from data.js).
   ============================================================================ */

(function (root) {
  var D = root.DEMO_DATA || (typeof require === "function" ? require("./data.js") : null);
  if (!D) throw new Error("DEMO_DATA must be loaded before model.js");

  var SEC_PER_YEAR = D.SEC_PER_YEAR;
  var MS_PER_YEAR = SEC_PER_YEAR * 1000;

  function clamp(v, lo, hi) {
    return v < lo ? lo : v > hi ? hi : v;
  }

  function interp(anchors, x) {
    if (x <= anchors[0][0]) return anchors[0][1];
    for (var i = 1; i < anchors.length; i++) {
      if (x <= anchors[i][0]) {
        var a = anchors[i - 1], b = anchors[i];
        return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]);
      }
    }
    return anchors[anchors.length - 1][1];
  }

  function interpAnnualTable(preAnchorsM, table1950K, yFloat) {
    if (yFloat < 1950) {
      return interp(preAnchorsM, yFloat) * 1e6;
    }
    var maxIdx = table1950K.length - 1;
    var rel = yFloat - 1950;
    if (rel >= maxIdx) return table1950K[maxIdx] * 1e3;
    var i0 = Math.floor(rel);
    var f = rel - i0;
    return (table1950K[i0] + (table1950K[i0 + 1] - table1950K[i0]) * f) * 1e3;
  }

  function birthsInYear(yFloat) {
    return interpAnnualTable(D.BIRTHS_PRE1950_M, D.BIRTHS_1950_2035_K, yFloat);
  }

  function women15to49InYear(yFloat) {
    return interpAnnualTable(D.WOMEN15_49_PRE1950_M, D.WOMEN15_49_1950_2035_K, yFloat);
  }

  function abortionRatePer1000(yFloat) {
    return interp(D.ABORTION_RATE_ANCHORS, yFloat);
  }

  function abortionsInYear(yFloat) {
    return women15to49InYear(yFloat) * abortionRatePer1000(yFloat) / 1000;
  }

  // Abortions that correspond to a birth cohort due around decimal year birthDecYear
  // (accounting for ~6.6-month lead time between first-trimester abortion and full-term birth)
  function abortionsForBirthCohort(birthDecYear) {
    return abortionsInYear(birthDecYear - D.ABORTION_DUE_OFFSET_YEARS);
  }

  function mortalityRateAt(age) {
    if (age <= 0) return D.MX_2026[0];
    if (age < 1) {
      // Smooth front-loaded infant hazard matching UN WPP 2024 IMR (neonatal concentration)
      return D.MX_2026[1] + (D.MX_2026[0] - D.MX_2026[1]) * Math.exp(-3.5 * age);
    }
    if (age >= 100) {
      // Gompertz tail for centenarians & supercentenarians
      return D.MX_2026[100] * Math.exp(0.055 * (age - 100));
    }
    var i0 = Math.floor(age);
    var f = age - i0;
    return D.MX_2026[i0] + (D.MX_2026[i0 + 1] - D.MX_2026[i0]) * f;
  }

  // Integrate mortality hazard m(x) from a0 to a1 using trapezoidal steps
  function integrateMx(a0, a1) {
    if (a0 === a1) return 0;
    var sign = 1;
    if (a1 < a0) {
      var tmp = a0; a0 = a1; a1 = tmp;
      sign = -1;
    }
    var span = a1 - a0;
    var steps = Math.max(4, Math.ceil(span * 4));
    var h = span / steps;
    var sum = 0.5 * (mortalityRateAt(a0) + mortalityRateAt(a1));
    for (var i = 1; i < steps; i++) {
      sum += mortalityRateAt(a0 + i * h);
    }
    return sign * sum * h;
  }

  // Precompute true historical cohort survival S26[k] at exact age (k + 0.5) on July 1, 2026
  // from UN WPP 2024 single-year population divided by the corresponding historical births.
  var S26 = [];
  (function initS26() {
    for (var k = 0; k < 100; k++) {
      var cohortBirths = 0.5 * birthsInYear(2025 - k) + 0.5 * birthsInYear(2026 - k);
      S26.push(clamp((D.POP_2026_K[k] * 1000) / cohortBirths, 0, 1));
    }
  })();

  // Infant survival curve for modern (2026+) cohorts matching UN WPP 2024:
  // S(0)=1, S(1 month)=0.9845, S(0.5 yr)=S26[0] (~0.9784), S(1.0 yr)=0.97414 (1 - q0)
  var INFANT_SURV_ANCHORS = [
    [0, 1.0],
    [1 / 12, 0.9845],
    [0.25, 0.9810],
    [0.5, S26[0]],
    [1.0, 0.97414]
  ];

  function survivalAt2026(a0) {
    if (a0 >= 122) return 0;
    if (a0 <= 0.5) return interp(INFANT_SURV_ANCHORS, Math.max(0, a0));
    var idx = a0 - 0.5;
    if (idx >= 99) {
      // Smooth tail above age 99.5 down to 0 at 122
      var tail = S26[99] * Math.exp(-integrateMx(99.5, a0));
      if (a0 > 115) {
        tail *= clamp((122 - a0) / 7, 0, 1);
      }
      return Math.max(0, tail);
    }
    var i0 = Math.floor(idx);
    var f = idx - i0;
    return S26[i0] + (S26[i0 + 1] - S26[i0]) * f;
  }

  var ANCHOR_DEC_YEAR = 2026 + (181 / 365); // Exact decimal year of July 1, 2026 (181 days after Jan 1)

  function cohortSurvivalFromBirth(birthDecYear, ageYears) {
    if (ageYears <= 0) return 1.0;
    if (ageYears >= 122) return 0.0;
    var a0 = ANCHOR_DEC_YEAR - birthDecYear;
    if (a0 >= 0.5) {
      var s0 = survivalAt2026(a0);
      var s = s0 * Math.exp(-integrateMx(a0, ageYears));
      if (ageYears > 115) s *= clamp((122 - ageYears) / 7, 0, 1);
      return clamp(s, 0, 1);
    }
    // Born in 2026 or later: modern UN WPP 2024 life-table survivorship
    if (ageYears <= 1.0) {
      return clamp(interp(INFANT_SURV_ANCHORS, ageYears), 0, 1);
    }
    var sModern = INFANT_SURV_ANCHORS[INFANT_SURV_ANCHORS.length - 1][1] * Math.exp(-integrateMx(1.0, ageYears));
    return clamp(sModern, 0, 1);
  }

  function isLeapYear(y) {
    return (y % 4 === 0 && y % 100 !== 0) || (y % 400 === 0);
  }

  function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
  }

  function daysInYear(y) {
    return isLeapYear(y) ? 366 : 365;
  }

  function dateToDecimalYear(y, m, d) {
    var start = Date.UTC(y, 0, 1);
    var cur = Date.UTC(y, m - 1, d);
    return y + (cur - start) / (daysInYear(y) * 86400000);
  }

  function msToDecimalYear(ms) {
    return ANCHOR_DEC_YEAR + (ms - D.WORLD_ANCHOR_TIME) / MS_PER_YEAR;
  }

  // Exact normalized share of annual births/abortions occurring in month m (and on a single day of month m)
  function calendarShares(y, m) {
    var totalWeight = 0;
    for (var k = 1; k <= 12; k++) {
      totalWeight += daysInMonth(y, k) * D.MONTH_SEASONALITY[k - 1];
    }
    var dm = daysInMonth(y, m);
    var monthWeight = dm * D.MONTH_SEASONALITY[m - 1];
    return {
      monthShare: monthWeight / totalWeight,
      dayShare: D.MONTH_SEASONALITY[m - 1] / totalWeight
    };
  }

  function worldRatesAt(nowMs) {
    var nowDec = msToDecimalYear(nowMs);
    var birthsPerYear = birthsInYear(nowDec);
    // Annual global deaths smoothly adjusted near 2026 (UN WPP 2024: ~63.64M in 2026, rising ~1.5%/yr with aging)
    var dt = nowDec - ANCHOR_DEC_YEAR;
    var deathsPerYear = D.DEATHS_2026 * Math.exp(0.0145 * clamp(dt, -5, 10));
    var abortionsPerYear = abortionsInYear(nowDec);
    var birthsPerSec = birthsPerYear / SEC_PER_YEAR;
    var deathsPerSec = deathsPerYear / SEC_PER_YEAR;
    var abortionsPerSec = abortionsPerYear / SEC_PER_YEAR;
    return {
      birthsPerYear: birthsPerYear,
      deathsPerYear: deathsPerYear,
      abortionsPerYear: abortionsPerYear,
      birthsPerSec: birthsPerSec,
      deathsPerSec: deathsPerSec,
      abortionsPerSec: abortionsPerSec,
      netPerSec: birthsPerSec - deathsPerSec
    };
  }

  function worldPopAt(nowMs) {
    var r = worldRatesAt(nowMs);
    return D.WORLD_ANCHOR_POP + r.netPerSec * (nowMs - D.WORLD_ANCHOR_TIME) / 1000;
  }

  // Older / younger split across currently living humanity using exact UN WPP 2024 single-year population
  function ageSplit(age, nowDecYear) {
    var dt = nowDecYear - ANCHOR_DEC_YEAR;
    var older = 0;
    var younger = 0;

    function addInterval(lo, hi, pop) {
      if (pop <= 0 || hi <= lo) return;
      if (hi <= age) {
        younger += pop;
      } else if (lo >= age) {
        older += pop;
      } else {
        var fracYoung = (age - lo) / (hi - lo);
        younger += pop * fracYoung;
        older += pop * (1 - fracYoung);
      }
    }

    if (dt > 0) {
      // Births between anchor (2026.5) and nowDecYear occupy ages [0, dt)
      var newBirthsPop = birthsInYear(ANCHOR_DEC_YEAR + dt / 2) * dt * 0.985;
      addInterval(0, dt, newBirthsPop);
    }

    for (var k = 0; k < 100; k++) {
      var lo = k + dt;
      var hi = k + 1 + dt;
      if (hi <= 0) continue;
      var adjPop = D.POP_2026_K[k] * 1000 * Math.exp(-mortalityRateAt(Math.max(0.5, k + 0.5)) * dt);
      if (lo < 0) {
        // Clip interval below age 0 when viewing dates before July 1, 2026
        adjPop *= hi / (hi - lo);
        lo = 0;
      }
      addInterval(lo, hi, adjPop);
    }

    // 100+ bin spread across [100 + dt, 112 + dt]
    var pop100 = D.POP_2026_K[100] * 1000 * Math.exp(-D.MX_2026[100] * dt);
    addInterval(Math.max(0, 100 + dt), Math.max(1, 112 + dt), pop100);

    var total = older + younger;
    if (total <= 0) return { olderPct: 50, youngerPct: 50, livingTotal: D.WORLD_ANCHOR_POP };
    return {
      olderPct: (older / total) * 100,
      youngerPct: (younger / total) * 100,
      livingTotal: total
    };
  }

  function computeReport(y, m, d, nowMs) {
    if (typeof nowMs !== "number") nowMs = Date.now();
    var birthMs = Date.UTC(y, m - 1, d);
    var birthLocal = new Date(y, m - 1, d);
    var nowDec = msToDecimalYear(nowMs);
    var birthDec = dateToDecimalYear(y, m, d);
    var ageYears = Math.max(0, (nowMs - birthLocal.getTime()) / MS_PER_YEAR);

    // Annual cohort figures for birth year y (centered around user's birth date)
    var bornThatYear = birthsInYear(y);
    var abortedThatYear = abortionsForBirthCohort(birthDec);
    var totalCohortYear = bornThatYear + abortedThatYear;

    // Historical cohort survival from live birth to now (UN WPP 2024)
    var survFromBirth = cohortSurvivalFromBirth(birthDec, ageYears);
    var aliveYear = bornThatYear * survFromBirth;
    var diedPostBirthYear = bornThatYear - aliveYear;
    var totalGoneYear = diedPostBirthYear + abortedThatYear;

    // Full cohort survival (denominator = live births + induced abortions)
    var fullSurv = totalCohortYear > 0 ? aliveYear / totalCohortYear : 0;
    var abortedShare = totalCohortYear > 0 ? abortedThatYear / totalCohortYear : 0;
    var diedPostBirthShare = totalCohortYear > 0 ? diedPostBirthYear / totalCohortYear : 0;
    var fullGone = 1 - fullSurv;

    // Exact calendar shares for month & exact day (fixing Feb 29 bug and month-length distortion)
    var shares = calendarShares(y, m);
    var bornThatMonth = bornThatYear * shares.monthShare;
    var abortedThatMonth = abortedThatYear * shares.monthShare;
    var totalCohortMonth = totalCohortYear * shares.monthShare;
    var aliveMonth = aliveYear * shares.monthShare;
    var diedPostBirthMonth = diedPostBirthYear * shares.monthShare;
    var totalGoneMonth = totalGoneYear * shares.monthShare;

    var bornThatDay = bornThatYear * shares.dayShare;
    var abortedThatDay = abortedThatYear * shares.dayShare;
    var totalCohortDay = totalCohortYear * shares.dayShare;
    var aliveDay = aliveYear * shares.dayShare;
    var diedPostBirthDay = diedPostBirthYear * shares.dayShare;
    var totalGoneDay = totalGoneYear * shares.dayShare;

    var split = ageSplit(ageYears, nowDec);
    var mort = mortalityRateAt(ageYears);
    var worldRates = worldRatesAt(nowMs);

    return {
      y: y,
      m: m,
      d: d,
      birthTime: birthLocal.getTime(),
      birthUtc: birthMs,
      birthDec: birthDec,
      age: ageYears,
      leapDay: (m === 2 && d === 29),
      isPre1990: (y < 1990),

      // Annual cohort numbers
      bornThatYear: bornThatYear,
      abortedThatYear: abortedThatYear,
      totalCohortYear: totalCohortYear,
      aliveYear: aliveYear,
      diedPostBirthYear: diedPostBirthYear,
      totalGoneYear: totalGoneYear,

      // Monthly cohort numbers
      bornThatMonth: bornThatMonth,
      abortedThatMonth: abortedThatMonth,
      totalCohortMonth: totalCohortMonth,
      aliveMonth: aliveMonth,
      diedPostBirthMonth: diedPostBirthMonth,
      totalGoneMonth: totalGoneMonth,

      // Daily cohort numbers
      bornThatDay: bornThatDay,
      abortedThatDay: abortedThatDay,
      totalCohortDay: totalCohortDay,
      aliveDay: aliveDay,
      diedPostBirthDay: diedPostBirthDay,
      totalGoneDay: totalGoneDay,

      // Survival proportions (0..1)
      survFromBirth: survFromBirth,
      diedFromBirth: 1 - survFromBirth,
      fullSurv: fullSurv,
      abortedShare: abortedShare,
      diedPostBirthShare: diedPostBirthShare,
      fullGone: fullGone,

      // Humanity rank
      olderPct: split.olderPct,
      youngerPct: split.youngerPct,

      // Live rates
      deathsPerSec: (aliveYear * mort) / SEC_PER_YEAR,
      worldAbortionsPerSec: worldRates.abortionsPerSec,
      worldAbortionsPerYear: worldRates.abortionsPerYear,
      abortionRateThatYear: abortionRatePer1000(birthDec - D.ABORTION_DUE_OFFSET_YEARS),

      generatedAt: nowMs,
      lastYear: y + 122
    };
  }

  var api = {
    interp: interp,
    birthsInYear: birthsInYear,
    women15to49InYear: women15to49InYear,
    abortionRatePer1000: abortionRatePer1000,
    abortionsInYear: abortionsInYear,
    abortionsForBirthCohort: abortionsForBirthCohort,
    mortalityRateAt: mortalityRateAt,
    cohortSurvivalFromBirth: cohortSurvivalFromBirth,
    isLeapYear: isLeapYear,
    daysInMonth: daysInMonth,
    daysInYear: daysInYear,
    calendarShares: calendarShares,
    worldRatesAt: worldRatesAt,
    worldPopAt: worldPopAt,
    ageSplit: ageSplit,
    computeReport: computeReport
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.MODEL = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
