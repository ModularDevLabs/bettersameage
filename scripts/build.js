"use strict";
// Builds a 100% self-contained single-file index.html from the modular sources:
// assets/icon.svg, styles.css, data.js, model.js, i18n.js, app.js.

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");

const iconSvg = fs.readFileSync(path.join(ROOT, "assets/icon.svg"), "utf8").trim();
const iconDataUri = "data:image/svg+xml," + encodeURIComponent(iconSvg);

const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8").trim();
const jsFiles = ["data.js", "model.js", "i18n.js", "app.js"];
const bundledJs = jsFiles
  .map((f) => {
    const src = fs.readFileSync(path.join(ROOT, f), "utf8").trim();
    // Strip redundant top-level "use strict"; inside combined IIFE/script and guard against literal </script>
    return `/* === ${f} === */\n` + src.replace(/^"use strict";\s*/, "").replace(/<\/script>/gi, "<\\/script>");
  })
  .join("\n\n");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<link rel="icon" type="image/svg+xml" href="${iconDataUri}">
<title>Same-Age Survival Report — BetterSameAge</title>
<style>
${css}
</style>
</head>
<body>
<div class="stars"></div>
<div class="wrap">
  <nav class="langbar" id="langbar" aria-label="Language">
    <button data-lang="zh">中文</button>
    <button data-lang="ja">日本語</button>
    <button data-lang="ko">한국어</button>
    <button data-lang="en">English</button>
    <button data-lang="es">Español</button>
    <button data-lang="fr">Français</button>
    <button data-lang="de">Deutsch</button>
    <button data-lang="pt">Português</button>
    <button data-lang="ru">Русский</button>
    <button data-lang="ar">العربية</button>
    <button data-lang="id">Bahasa Indonesia</button>
    <button data-lang="vi">Tiếng Việt</button>
    <button data-lang="tr">Türkçe</button>
    <button data-lang="hi">हिन्दी</button>
    <button data-lang="th">ไทย</button>
    <button data-lang="pl">Polski</button>
    <button data-lang="it">Italiano</button>
    <button data-lang="nl">Nederlands</button>
    <button data-lang="ur">اردو</button>
    <button data-lang="fil">Filipino</button>
  </nav>

  <h1 id="h1"></h1>
  <p class="sub" id="sub"></p>

  <section class="live-strip" aria-live="off">
    <span class="dot"></span>
    <span class="lab" id="worldLab"></span>
    <span class="num" id="worldPop">—</span>
    <span class="mini" id="worldMini"></span>
  </section>

  <section class="card">
    <h2 id="formTitle"></h2>
    <p class="hint" id="formHint"></p>
    <div class="date-row">
      <div class="field year"><label id="labY" for="inY"></label><input id="inY" type="number" inputmode="numeric" min="1920" max="2100" value="1998"></div>
      <div class="field"><label id="labM" for="inM"></label><select id="inM"></select></div>
      <div class="field"><label id="labD" for="inD"></label><select id="inD"></select></div>
    </div>
    <div class="date-row" style="margin-top:12px">
      <div class="field"><label id="labPick" for="inPick"></label><input id="inPick" type="date" value="1998-06-15" style="font-size:16px"></div>
    </div>

    <div class="mode-wrap">
      <span class="mode-label" id="modeLabel"></span>
      <div class="mode-toggle" id="modeToggle" role="group" aria-label="Cohort scope">
        <button type="button" data-mode="full" id="btnModeFull" class="on"></button>
        <button type="button" data-mode="births" id="btnModeBirths"></button>
      </div>
    </div>

    <button class="go" id="goBtn"></button>
    <div class="chips"><span id="tryLab"></span>
      <button type="button" data-date="1998-06-15">1998-06-15</button>
      <button type="button" data-date="1960-03-08">1960-03-08</button>
      <button type="button" data-date="2020-09-01">2020-09-01</button>
      <button type="button" data-date="2000-02-29">2000-02-29</button>
    </div>
    <div class="err" id="err"></div>
  </section>

  <main class="report" id="report">
    <section class="card title-card">
      <div class="who" id="whoLine"></div>
      <div><span class="badge" id="badge"></span></div>
      <div class="big-title" id="bigTitle"></div>
      <p class="line" id="titleLine"></p>
      <div class="meta-chips" id="metaChips"></div>
    </section>

    <div class="grid">
      <section class="card stat span2">
        <div class="lab" id="labDay"></div>
        <div class="val gold" id="valDay">—</div>
        <div class="approx" id="approxDay"></div>
        <div class="note" id="noteDay"></div>
      </section>

      <section class="card stat">
        <div class="lab" id="labMonth"></div>
        <div class="val teal" id="valMonth">—</div>
        <div class="approx" id="approxMonth"></div>
        <div class="note" id="noteMonth"></div>
      </section>

      <section class="card stat">
        <div class="lab" id="labYear"></div>
        <div class="val teal" id="valYear">—</div>
        <div class="approx" id="approxYear"></div>
        <div class="tick-note" id="tickYear"></div>
      </section>

      <section class="card stat span2">
        <div class="lab" id="labSurv"></div>
        <div class="val" id="valSurv">—</div>
        <div class="bar">
          <i class="fill-gold" id="barSurv" style="width:0%"></i>
          <i class="fill-slate" id="barDied" style="width:0%"></i>
          <i class="fill-rose" id="barAborted" style="width:0%"></i>
        </div>
        <div class="bar-legend">
          <span id="legAlive"></span>
          <span id="legDied"></span>
          <span id="legAborted"></span>
        </div>

        <div class="breakdown-grid">
          <div class="bcell c-alive">
            <div class="bk" id="bkAlive"></div>
            <div class="bv" id="bvAlive">—</div>
            <div class="bs" id="bsAlive"></div>
          </div>
          <div class="bcell c-died">
            <div class="bk" id="bkDied"></div>
            <div class="bv" id="bvDied">—</div>
            <div class="bs" id="bsDied"></div>
          </div>
          <div class="bcell c-aborted" id="cellAborted">
            <div class="bk" id="bkAborted"></div>
            <div class="bv" id="bvAborted">—</div>
            <div class="bs" id="bsAborted"></div>
          </div>
        </div>

        <div class="note" id="noteSurv"></div>
        <div class="note" id="noteDayGone"></div>

        <div class="compare-box">
          <span id="compareText"></span>
          <button type="button" class="cmp-btn" id="compareBtn"></button>
        </div>
        <div class="uncertainty-note" id="uncertaintyNote"></div>
      </section>

      <section class="card stat span2 abortion-card" id="abortionCard">
        <div class="lab" id="labAbortion"></div>
        <div class="kv">
          <div>
            <div class="k" id="kAbYear"></div>
            <div class="v rose" id="vAbYear">—</div>
            <div class="subv" id="sAbYear"></div>
          </div>
          <div>
            <div class="k" id="kAbMonth"></div>
            <div class="v rose" id="vAbMonth">—</div>
            <div class="subv" id="sAbMonth"></div>
          </div>
          <div>
            <div class="k" id="kAbDay"></div>
            <div class="v rose" id="vAbDay">—</div>
            <div class="subv" id="sAbDay"></div>
          </div>
          <div>
            <div class="k" id="kAbWatch"></div>
            <div class="v rose" id="vAbWatch">—</div>
            <div class="subv" id="sAbWatch"></div>
          </div>
        </div>
        <div class="note" id="noteAbortion"></div>
      </section>

      <section class="card stat span2">
        <div class="lab" id="labRank"></div>
        <div class="val" id="valRank">—</div>
        <div class="bar"><i class="fill-old" id="barOld" style="width:0%"></i><i class="fill-young" id="barYoung" style="width:0%"></i></div>
        <div class="bar-legend"><span id="legOld"></span><span id="legYoung"></span></div>
        <div class="note" id="noteRank"></div>
      </section>

      <section class="card stat span2">
        <div class="lab" id="labLived"></div>
        <div class="kv">
          <div><div class="k" id="kDays"></div><div class="v" id="vDays">—</div></div>
          <div><div class="k" id="kHours"></div><div class="v" id="vHours">—</div></div>
          <div><div class="k" id="kSecs"></div><div class="v teal" id="vSecs">—</div></div>
          <div><div class="k" id="kWatch"></div><div class="v" id="vWatch">—</div></div>
          <div><div class="k" id="kHeart"></div><div class="v" id="vHeart">—</div></div>
          <div><div class="k" id="kBreath"></div><div class="v" id="vBreath">—</div></div>
        </div>
        <div class="note" id="noteLived"></div>
      </section>

      <section class="card stat span2">
        <div class="lab" id="labLast"></div>
        <div class="val gold" id="valLast">—</div>
        <div class="note" id="noteLast"></div>
      </section>
    </div>

    <section class="card">
      <div class="share-row">
        <a class="btn-x" id="shareX" target="_blank" rel="noopener"></a>
        <button type="button" class="btn-copy" id="copyBtn"></button>
      </div>
      <div class="copied" id="copied"></div>
    </section>

    <details class="card method-card" id="methodCard">
      <summary id="methodTitle"></summary>
      <div class="method-body" id="methodBody"></div>
    </details>
  </main>

  <p class="src" id="srcNote"></p>
  <footer id="foot"></footer>
</div>

<script>
"use strict";
${bundledJs}
</script>
</body>
</html>
`;

const outPath = path.join(ROOT, "index.html");
fs.writeFileSync(outPath, html, "utf8");
console.log(`Built self-contained ${outPath} (${(html.length / 1024).toFixed(1)} KB)`);
