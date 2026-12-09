# Swarm audit and fix pass, 9 December 2026

Branch `claude/swarm-audit-2026-12-09`, base `main` at `ebb6c9f` (v2.18.0, STATE_VERSION 58).
Owner request: audit everything, fix everything, bug test after.

## How it ran

1. Baseline on `main`: type-check 0, type-check:tests 0, lint 0 errors, full suite green
   (1,068 suites / 11,908 tests). `check:liveops` failed, which blocks `preflight`.
2. Eleven auditors, each one domain: weekly tick, saves, economy, monetization, life systems,
   social/legacy, UX copy, performance, release/config, a visual pass over screenshots of the
   production web export, and a 200-week playtest of that export. 107 findings, every one
   checked against source with a file:line and a repro. No P0. Six P1.
3. Thirteen fix agents, each owning a disjoint set of files, so no two edited the same file.
   Every behaviour fix ships with a regression test.
4. Full suite after the fixes, then an independent reviewer who had not written any of it.
   The suite caught two real problems (a top-level AsyncStorage import in
   `utils/checkpointSidecar.ts`, which breaks the iOS startup rule, and an em dash in copy).
   The review found one should-fix and six nits. All fixed.

Finding write-ups were kept outside the repo during the run; the IDs below are the ones in
the commit messages.

## What changed for players

**Release blocker.** The compiled live-ops calendar had 0 days left for mid-game players, so
offline mid-game players have had an empty events card since 7 December and every PR has been
red in Quality ratchets. 13 events added (compiled to June 2027, published to April 2027), and
the compiled calendar now needs 60 days of runway, not 14 (REL-1, REL-2).

**Death and heirs.** A render error on the death screen used to cancel the death. A failed heir
handover did too. Both now keep the death (TICK-2, SAVE-4). Adult children finally get an
education and career, so they no longer inherit less than a minor sibling (SOC-1). The death
screen says what the heir actually receives (SOC-4). Prestige no longer jumps the calendar
decades (SOC-2), Generational Wealth no longer pays a family business twice (SOC-3), heir stats
can't be re-rolled by force-quitting (SOC-7), prestige is blocked while a partner is pregnant
instead of erasing the baby (SOC-8).

**Home warns before you die.** A fresh Quick Play life with no home could die of zero happiness
around week 15 without Home ever saying so. Home now leads with the countdown, names the stat,
and points at the $45 room when housing is the cause (PLAY-1). Decay numbers are unchanged.

**Exploits and money.** Passport buy/sell loop closed (ECON-1). R&D competitions are seeded and
fair, and the quarterly one runs every quarter (ECON-2, ECON-3). Financed car sales show the
cash you get (ECON-4). Refinance keeps PMI and offers real terms (ECON-5). Brand-deal breach
penalties are charged as a bill, not as negative income (TICK-1). Catfish "send money" needs the
money (SOC-10).

**Saves.** Backups keep Time Machine checkpoints (SAVE-2). An unreadable checkpoint file is no
longer overwritten with an empty list (SAVE-3). Cloud apply runs the full tail (SAVE-5). Login
stamps survive prestige (SAVE-1).

**Purchases.** Restore failures say they failed instead of "Nothing to restore" (MON-3),
subscribers don't see "Restored 0 purchases" (MON-5), Verified Pro survives a new life (MON-6),
AdMob waits for the ATT answer and UMP never shows over it (MON-4). Pack copy no longer promises
"lifetime" on consumable products (MON-1, interim).

**Honesty in copy.** Achievements that were free or impossible, talent trees that promised +50%
and gave +5%, Help answers that were wrong, perks that said salary but boosted all income, the
share card saying "Age Unknown", "Player" in place of the character's name, "Own 1 properties".

**Look and feel.** One accent: flat primary CTAs, neutral recap chips, neutral segmented
controls, neutral icon chips. The decisions pill no longer covers the last row of every tab.
Breakdown modals stop showing "+35 Energy" next to 100/100. Onboarding uses one button style.
ui-ratchet ceilings lowered (gradients 135 to 126, heavy weights 645 to 639).

**Performance.** Achievements list virtualized (159 cards were mounted at once), the skill tree's
idle JS animation loop removed, the autosave indicator stopped polling, live streaming commits
every 5 s instead of every second, and the four main tabs stopped subscribing to loading flags.

## Waiting on you

These need a decision, a store console, or a native build, so they were not changed here.

1. **MON-1, App Review risk.** Mega/Premium/Ultimate packs and Work Pay Boost hold permanent
   unlocks but are consumable products, so a reinstall can't restore them. Needs new
   non-consumable SKUs (or a RevenueCat entitlement) in App Store Connect / Play Console.
2. **MON-2.** Real-money banking unlocks and gold upgrades are per save, so a New Game in another
   slot starts without them.
3. **SOC-5.** The genetics system is not wired in. Both "Genetic Traits" panels are always empty.
   Wire it or remove the panels.
4. **SOC-6.** The heir starts with no family (surviving parent and siblings vanish).
5. **SOC-3 follow-up.** Should `legacy_*` bonuses apply on a same-character reset? They do today,
   and the copy says "future generations".
6. **Early-game balance.** Rough sleeping still costs about 10 happiness a week. Now visible,
   not changed. The Bank's watch-ad bonus pays $2,000 a week against a $110 starting wage.
7. **ECON-6.** The miner Buy button skips the warehouse cost and cap.
8. **Native-build items:** PERF-2 (async HMAC, needs expo-crypto), PERF-7 (inline requires),
   REL-3 (the brace-expansion override that breaks EAS fingerprinting), REL-6 (crash screen shows
   build 99), REL-7 (Photos add-only purpose string for Save Image). Each needs a device build.
9. **REL-4.** Check the Play Console Data safety form against the new privacy policy, and confirm
   data deletion requests go through the support email.
10. Jail activity risk text is stored by value in saves, so existing players keep the old wording
    until the next migration that touches it.
11. Small leftovers: Work/Profile header icon colours (VIS-8), the green "Rent" text link in
    `components/work/TransportCard.tsx` (VIS-12), deleting the three legacy company/hack helpers
    once their test callers go (ECON-7), cloud save edge cases (SAVE-6, SAVE-7; cloud save is
    preview-only).

## Verification

See the PR for the final numbers. Every jest and tsc run during the swarm went through one shared
lock so the 2-CPU box never ran two at once.
