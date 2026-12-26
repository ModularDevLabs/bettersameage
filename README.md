<img src="assets/icon.svg" width="64" height="64" alt="">

# BetterSameAge

An accurate rebuild of the **Same-Age Survival Report** (inspired by [same-age-owen.pages.dev](https://same-age-owen.pages.dev/)) that includes **global induced abortion estimates** alongside **true UN WPP 2024 historical cohort survival**.

## What Changed vs. the Original

1. **Induced Abortions Included in Cohort Survival (Default Mode + Comparison Toggle)**
   - The original site only counts live births in a generation's starting size, which reports ~94–95% survival for recent birth cohorts.
   - According to joint **World Health Organization (WHO)** and **Guttmacher Institute** global Bayesian modeling ([Bearak et al., 2020, *The Lancet Global Health*](https://www.thelancet.com/journals/langlo/article/PIIS2214-109X(20)30315-6/fulltext); [Bearak et al., 2025, *Studies in Family Planning*](https://pmc.ncbi.nlm.nih.gov/articles/PMC12205728/)), an estimated **73.3 million** induced abortions occurred per year globally in 2015–2019 (80% UI: 66.7M–82.0M) and **~75.6 million/year** in 2020–2024.
   - BetterSameAge defaults to **Full cohort (incl. induced abortions)** — aligning abortions by ~6.6 months (`0.55` yr) of average gestation lead time to match the corresponding birth cohort — with a 3-segment breakdown (**Alive today** / **Died after birth** / **Induced abortions**) and a one-click toggle to compare against **Live births only**.
   - The live global strip also ticks **induced abortions today** alongside live births and post-birth deaths.

2. **Exact UN WPP 2024 Cohort Data (Not a Single Approximate Curve)**
   - Replaces the original 14-point decade birth table and single period survival curve with official **UN World Population Prospects 2024** (Medium Variant, World `LocID = 900`) data embedded in [`data.js`](data.js):
     - Exact annual global live births for every year `1950–2035`
     - Exact annual global female population aged `15–49` for `1950–2035`
     - Exact `2026` single-year-of-age world population (`0–100+`, summing to `8,300,678,390`)
     - Exact `2026` complete life-table central mortality rates `m(x)` (`0–100`)
   - Captures each birth cohort's actual historical infant and childhood mortality (e.g., 1960 under-5 mortality of 21.6% vs. 2020's 3.8%).

3. **Calendar & Leap-Day Bug Fixes**
   - Fixes the original site's **February 29** 4× undercount bug (a leap day in a leap year is `1/366` of that year's births, not `1/1461`).
   - Uses exact days-per-month and normalized seasonality weights that sum to `1.000000` over every calendar year.

4. **Full 20-Language Support & Data Transparency**
   - Preserves all 20 languages (including RTL support for Arabic and Urdu) with native translations for every new metric.
   - Displays a pre-1990 historical-uncertainty notice for birth years prior to 1990 (when global totals rely on historical demographic reviews by Tietze & Henshaw rather than post-1990 WHO/Guttmacher Bayesian models).
   - Explicitly notes that figures include **induced abortions only** and exclude spontaneous miscarriages and stillbirths.

## Sample Cohort Comparison (as of Dec 2026)

| Birth Date | Live Births (Year) | Induced Abortions (Cohort) | Alive Today | Live-Birth Survival | Full Cohort Survival (incl. Abortions) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| `1960-03-08` | 102.4M | ~18.8M *(pre-1990 est.)* | 59.8M | 58.4% | **49.3%** |
| `1998-06-15` | 133.9M | ~59.3M | 120.0M | 89.6% | **62.1%** |
| `2000-02-29` | 135.8M | ~58.8M | 122.9M | 90.6% | **63.2%** |
| `2020-09-01` | 134.7M | ~74.7M | 129.5M | 96.1% | **61.8%** |

## Usage & Verification

[`index.html`](index.html) is a **100% self-contained single HTML file** (all CSS, datasets, 20-language translations, JavaScript, and the SVG favicon are inlined) — you can share or open `index.html` by itself offline in any browser with zero external files.

To rebuild `index.html` after editing any modular source file (`styles.css`, `data.js`, `model.js`, `i18n.js`, `app.js`):

```bash
node scripts/build.js
```

Run the demographic, localization, standalone bundle, and DOM verification suite:

```bash
node tests/verify.js
```

## Project Structure

- [`index.html`](index.html) — Built standalone single-file HTML (zero external dependencies)
- [`scripts/build.js`](scripts/build.js) — Bundles the modular sources and favicon into `index.html`
- [`styles.css`](styles.css) — Responsive cosmic dark UI, 3-segment survival bars, RTL styles
- [`data.js`](data.js) — Embedded UN WPP 2024 & WHO/Guttmacher demographic datasets
- [`model.js`](model.js) — Pure demographic & abortion-cohort calculation engine
- [`i18n.js`](i18n.js) — Complete 20-language localization pack
- [`app.js`](app.js) — Interactive UI controller and live tickers
- [`tests/verify.js`](tests/verify.js) — Automated verification suite
