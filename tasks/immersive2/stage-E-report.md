# Immersive 2 Stage E report: the game remembers

Branch `claude/immersive2-e`, on top of main (Stages A to D merged). This stage holds the one owner-approved save change: **STATE_VERSION 61, `history`**.

## What changed
- **`history` (v61).**
  - What it is: a per-life record of 52 weeks of net worth, cash, health, happiness, energy, company revenue, portfolio value and up to 12 held or watched stock prices.
  - How it is written: by `applyHistory`, a guarded and deterministic step on the weekly tick.
  - Size: about 14 KB in the worst case.
  - Save rules: a carve-out with no backfill, so old saves invent no past weeks. A new life starts empty.
  - Rewind and checkpoints: the field is stripped from checkpoint snapshots, and a rewind truncates it to the restored week.
  - Also fixed: a stale validator rule that would have skipped every post-tick autosave.
- **One shared TrendChart.** It needs two or more real points, supports scrubbing and stepping with a screen reader, and replaces four private sparklines.
  - Statistics, Crypto and Stocks draw only recorded prices; the illustrative stock curve is gone.
  - Every recorded series now has a screen: the vitals and cash in their breakdown sheets, company revenue in Hustle.
- **Breakdowns as waterfalls.** Health, happiness, energy and money each get a "why it moved" line. Money's hero is neutral.
- **Work:** a career ladder, with the next step taken from the real promotion check, and a career history ribbon.
- **Education:** a lit object for each credential and a ring for weeks done.
- **Profile:** the life ribbon is now the body of the tab, and "See all" shows the same rows.
- **Travel:**
  - A baked world map with lit pins (12 KB).
  - A stamp book.
  - A boarding pass for the last trip.
  - "First trip" is claimed only when the history provably reaches back to it.
- **Bank:** transactions built from mail documents that really moved money. Billing summaries are marked "Billed", and estimates, rent with arrears, and loan or portfolio statements are left out.
- **Art:** studio-night is at 1,958 KB, against a ceiling of 1,960 (owner approved about 2,000).

## Proof
- Full suite before the jury fixes: 1,391 suites, **15,286 passed, 0 failed**.
- Jury: 0 P0, 1 P1 (a service estimate shown as a charge) and 7 P2. All are fixed with tests.
- After the fixes:
  - type-check, type-check:tests, ui:ratchet, lint:ratchet (565) and audit:save (the same 2 warnings as main) all exit 0.
  - banking, mail, profile, travel, work, careers, stocks, statistics, hud, hustle, history, render and tooling are green.
  - All 14 startup files are green.

## Owner items
- Rent is not in the bank's transaction list, because no document states what was paid in a given week. The alternative is a muted "Billed" row.
- Degrees have no completion week in the save, so the ribbon lists them as undated. Dating them would need a save field.
- A sold, unwatched stock stops being recorded, which keeps the history bounded at 12 series.
