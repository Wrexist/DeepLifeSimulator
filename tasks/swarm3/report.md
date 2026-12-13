# Swarm 3 report - 13 December 2026

Branch `claude/swarm3-audit`, from main `4b3c9cdf` (release 2.21.0). Three commits plus docs. Not merged.

## What ran

1. Ten read-only auditors, one per area (`01`-`10` in this folder): 0 P0, 11 P1, 51 P2, 77 P3. P1s were confirmed by probe tests.
2. Four owner decisions (`00-master.md`).
3. Wave A/B: eight fix agents on separate files (F1a save/rewind, F1b banking, F2 social/legacy, F3 careers/events, U1 Home/HUD, U2 Life/Profile/Settings, U3 apps, U4 onboarding/store).
4. Integration: two agents (logic, UI) on the handoffs, plus ECO-6 (approved by the owner) and the savings-goal payout, done by me.
5. Wave C: C1 accessibility and performance, then C2 copy, then a cleanup pass.
6. Two independent jurors, read-only (logic/save/economy, UI/copy/a11y/perf): 0 P0, 0 P1, 9 P2. The P2s were fixed, apart from one accepted and documented below.

## What changed for players

- **All 11 P1s fixed.** The HUD date shows week 5. The welcome-back bonus is capped by game weeks played. Delivery gigs accept any transport. The Legacy Pass names the rewards that are really waiting. A rewind keeps one market timeline. Ambitions, chapter gems and first-prestige gems pay once per account (STATE_VERSION 60). The Spark rewind farm is closed, and the dating targets are reachable. Prestige keeps the Mindset. A stale offer letter can no longer hire. Purchase dialogs state the real unlock.
- **Money.** One loan-income figure in both banks. The loan rate floor sits above the best savings rate. The savings-goal reward pays after a 4-week hold, and every due goal pays. Card paydown works from savings, and the dead cannot pay. Companies are valued on what they actually pay (ECO-6). Bank Pro has the weekly ad bonus.
- **Save.** A failed save reports failure. No checkpoint on the death week. Backup and cloud restore discard queued writes.
- **UI.** Home cards, the Net Worth sheet, the year-end break and the More cards use one accent with tokens. Android back works one level at a time in every app, and Bank Pro goes back to its overview first. Weeks are shown as weeks of this life. There is a new Stocks row, avatars in Pulse DMs, and made-up dark web brands.
- **Accessibility.** One cached Reduce Motion store, so the first frame is right. Slide modals fade under Reduce Motion. Text uses the readable accent tokens. Touch targets are 44 pt. No label is under 12 pt except badge digits.
- **Performance.** Live ops, nine Home cards, Health and Market subscribe narrowly.
- **Copy.** Exclamation marks went from 327 to 12, and the 12 left are characters speaking. There is no emoji in alerts. a/an comes from one helper. Help states facts. Text uses sentence case and US spelling.

## New guards (each a ratchet that may only fall)

| Guard | What it stops |
|---|---|
| `noExclamationInGameCopy` (ceiling 12) | new "!" in strings or JSX text; emoji in alerts |
| `reduceMotionGuard` | an ungated slide modal; an animated file that ignores Reduce Motion |
| `textContrastTokens` | text coloured with a base accent instead of its readable `*Text` token |
| `identitySelectorGuard` (2) | `useGameSelector((s) => s)` without a reason |
| ui-ratchet `tinyFontSizes` (28) | labels under 12 pt |
| `noNativeAlertInGameUI` | now also scans `contexts/` and `hooks/` |

Ratchets lowered: lint 578 -> 565, hex 339 -> 314, rgba 108 -> 105, gradients 4 -> 3, durations 17 -> 13.

## Proof

- Full jest suite in-band, after wave C and before the jury fixes: 1,334 suites, 14,597 passed, 0 failed (33 skipped are `RUN_*`-gated soaks).
- After the jury fixes: type-check 0, type-check:tests 0, lint:ratchet 0 (565/565), lint:errors 0, ui:ratchet 0, check:routes 0. Every folder the jury fixes touched was re-run green (tooling, stocks, apps, banking, luxury, vehicles, refactor, render: 2,394 passed).
- Before/after screenshots: `swarm/design/shots/a10c` (main) and `shots/s3` (this branch), with a sample opened by eye.

## Known and accepted

- A savings goal that completed in the 4 weeks before the update, and is still full, pays its bonus once more under the new rule. This is one-time, at most $500 per goal, and cannot be farmed. The alternative was a new save field.
- A chapter finished in an earlier life before v60 can pay its gems once more. Guessing the other way would deny gems that were never paid.

## Owner items

1. Version: these fixes land after 2.21.0. Bump to 2.21.1 or 2.22.0 before the next TestFlight build.
2. Decisions still open:
   - Pulse live ring: semantic or decorative?
   - ClaimableBadge: white 11 pt text on red, about 3.8:1 contrast. Use a darker fill?
   - The Decisions inbox has no "Later" (HOME-18).
   - Product-name spelling (TXT-9).
   - Duplicate-goal achievements (TXT-10).
   - Ambition and luxury emoji used as icons.
3. Balance notes: rewind keeps live prices; loan APR floor 5.75%; the welcome-back $100 floor for players without a job; the 500 and 1,000 gem packs give fewer gems per dollar than the 100 pack (OSM-17); old saves keep the real-brand dark web listings for about 5 weeks.
4. Left for later:
   - PERF-1 for Work and Profile (`useAchievements` first).
   - The A11Y-11 `AppText` codemod.
   - A11Y-7.
   - The TXT-12 leftovers ("In Relationship", "Cash Flow").
