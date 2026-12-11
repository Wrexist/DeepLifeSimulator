# Stage 6 report: the tabs

Branch `claude/immersive-stage-6`, 11 Dec 2026. Spec: `audit/S2.md` §1-§4 and top 5 #3 and #4. The owner's ask was "more rich and depth, smart and clean". Each tab now has:

- a place: a studio-night scene whose lights mean something,
- one number as the hero,
- one tier-1 card,
- lists that shrink to what matters.

The stage is presentation only. The independent review found no change to game logic, the save format, the economy, purchases or GameState. Every handler, gate, price and confirm is the same as before.

## What changed

### Work

**Stage.** The held job's workplace is shown as a night-baked scene, with its screen and lamp lit while you are employed. Careers are mapped to scenes: restaurant, clinic, office, bank, AI lab, university, studio, gym, garage, cleaning and retail. The caption shows the job and level, with weekly pay as a large `NumberHero`. Unemployed players see the recommended job's workplace with its lights off and "$0/week".

**Tier-1 card.** A 64 pt promotion ring and "42% toward …". Promote is the primary button. Manage is secondary, because it holds Quit.

**Career list.** `nextStepCareers` picks up to 3 next steps; everything else sits behind one "Switch careers (N)" disclosure. Rows are 88 pt with a scene thumb. Money is shown in white, and gates use a lock icon instead of red text. "Quit your current job to apply" now appears once, not as a wall of disabled rows.

**Street Hustle.** An 8-pip weekly cap. Rental passes that are worse than what you own are hidden. Begging, dumpster diving and panhandling fold into "Odd jobs" above $50k net worth.

**Crime.** An "Underworld" scene, the three skills as compact rings, white payouts and an amber "% risk".

### Life

**Shell.** Life has three equal segments: Health · Market · Family. Family is now a place, not a modal.

**Health.** The clinic is the stage. Its heart monitor is green from 60, amber from 30 to 59, and red with a single pulse below 30. Health is the hero number, with the other vitals as rings. Activities are 64 pt rows grouped Free · Paid · Medical, each with one effect line and a white price; descriptions moved to an info sheet. When you are ill, a red tier-1 card leads with the best treatment as its one button. If you can't afford that treatment, the free recovery activities stay at the top.

**Family.** A portrait on the wide plinth: you, your partner, and the children in front by age. The lamp glows when a bond is close. Household mood is the hero number, and household income is shown per year. One family action sits in its own card. New and departed members slide in and fade out. With no partner, the screen shows you alone beside a dashed silhouette.

**Market.**
- Possessions are a shelf, and an owned object lights up. The phone, laptop, bed and gym card have baked art; the rest use an icon in a quiet well.
- Buying and selling happen in a sheet, with the same confirms as before.
- Food is a compact list with satiety pips ("2 of 3 meals left this week").
- The housing ladder uses exactly the scenes the Home stage uses, and your current home's window is lit.
- Moving in or up a tier opens the new-home sheet instead of a toast.
- The inflation note shows only at ±1% or more.

### Profile

**Hall.** The portrait on its plinth with a quiet warm glow, the name and "Generation · Age · Job" above it. The cosmetic frame and theme carry over.

**Tier-1 card.** The prestige card moves here from Home: the gem, prestige net worth as the hero number, and "Review prestige". Otherwise the card shows your next chapter goal.

**Below the card.**
- A trophy shelf with the 5 most recent achievements.
- A StatStrip: weeks lived, relationships, peak net worth.
- Legacy rows.
- One grouped list of tools, now including Life Goals.
- Settings and Help moved to the header.

### Achievements

A 3-column trophy cabinet. Earned art shows in full colour with a rarity glow. Locked art shows as a silhouette (tint at runtime, no new assets). Tapping a trophy opens a sheet with the art, progress and Claim.

### Settings

An iOS-style grouped list: Preferences, Game, Purchases, Community & support, Privacy, and Developer (dev builds only). Restart Game is a plain red word, alone in the last group. Its confirm dialog is unchanged. Life Goals stays reachable, including while in prison.

### Art

24 new studio-night entries (workplaces, clinic, wide plinth, possessions). Total studio-night art is 94 files, about 1.0 MB, against an app payload budget of 30 MB. The budget test cap was raised with the reason written in the test.

## Review fixes (independent reviewer: 0 blockers, 5 should-fix, ~10 nits)

1. **Family rows sat under the floating tab bar.** The embedded list now uses the same tab-bar padding as Health and Market. Tested.
2. **The analytics privacy text had become accessibility-only.** The full disclosure is back on screen, word for word: device identifiers, Google Firebase, optional, not ad permission. It is never clipped. Tested.
3. **Two primary buttons on Work.** Manage is now secondary. Tested.
4. **Free recovery could end up behind a remembered fold.** When the lead treatment can't be done, the free recovery activities now sit in the tier-1 block and appear only once. Tested, including a check that they are not shown twice.
5. **Work computed net worth three times per render.** It is now one memoised pass, passed into `nextStepCareers`. A parity test checks the result is unchanged.

Nits fixed:
- A claimable trophy is now never a silhouette; the earned and claimable checks share one epsilon.
- The Health test now asserts that Doctor is reachable.
- A misplaced doc comment is back in place.

## Found in the screenshots

- **Avatar in front of the house.** With Home's scene behind the 120 pt Profile avatar, the roof rose out of the head. The hall is now the portrait alone, on its plinth with a quiet pool.
- **Prestige gem.** It was a yellow pebble again (S6E lit the whole stone gold), and the card's gold glow turned the navy card olive. The stone now lights in its own blue, the gold is only the ring, and the card has no wash. This is the same rule as Stage 5.

## Verification

- Full jest suite, in-band: 13,558 tests passed, 33 skipped.
- After the review fixes, the affected directories were re-run (work, health, life, family, market, profile, settings, render, tooling, home, components, startup): 262 suites and 2,221 tests passed. The last two visual fixes were re-run on their own suites.
- All 9 gates pass. Lint is at 628 warnings and its ceiling was lowered 642 → 628.
- 12 ui ratchet ceilings were lowered, none raised. Examples: gradients 93 → 87, hex 1,112 → 1,068, rgba 1,237 → 1,132, raw modals 55 → 54.
- `lib/family`, `lib/health`, `lib/market`, `lib/work` and `lib/profile` were added to the `as any` error list. CLAUDE.md now says 69 of 70 lib folders.

## Evidence

`tasks/immersive/evidence/stage-6/`: before/after pairs at 393 × 852 for Work, Street Hustle, Crime, Health, Market, Family, Profile, Achievements and Settings, plus 375 × 667 sheets. The shots come from a web export, so motion, blur and haptics are not visible.

## Owner decisions

1. **Remove Ads row.** S-1 calls it a duplicate store row. It is kept, because removing it changes where an offer appears.
2. **Privacy copy.** The analytics row's text was shortened in the agent's draft and is restored in full. Keep it as is, or approve a shorter text?
3. **Odd jobs fold at $50k** (S2 owner item 4). It is presentation only, but it hides options. The threshold is yours to set.
4. **Family as a third Life segment** (S2 owner item 5) is now built.
5. **Missing art:** suit, bike, passport and guitar (Market); a street-lamp mask for the city (Underworld); masks for the 8 small work scenes, so being employed there lights nothing.

## Left

**Not built:**
- The HUD ring glow after a health activity and the monitor tick (both need a new HUD signal).
- The child sheet (raw Modal), the Manage sheet, and the criminal-record card restyle.
- The H3 Details redesign.
- Achievement art re-encode from 512 to 384 px.
- Removing FamilyTab's old modal mode (now unused) and Settings' unused style keys.

**Not checked on a device:**
- Android old-architecture layout animation for the Family shift.
- The Work sweep corners.
