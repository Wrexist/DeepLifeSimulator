#!/usr/bin/env node
'use strict';
/**
 * UI complexity ratchet: the counts that made the app read as machine-made
 * may fall, must not rise.
 *
 *   npm run ui:ratchet
 *
 * Same mental model as coverage:ratchet / lint:ratchet / type-check:tests:
 * ratchet (deliberate - four gates, one idea). The 2026-09-01 UI audit
 * (tasks/ui-overhaul-blueprint.md) measured the presentation layer and found
 * the "AI-coded" impression was carried by a handful of countable habits:
 * decorative gradients (262 instances, one literally between two identical
 * colors), raw unscaled font sizes bypassing the type ladder, and 61% of all
 * font-weight declarations at 700+. Each phase of the overhaul lowers these;
 * this gate locks every win in and stops new code from quietly re-adding the
 * noise.
 *
 * Lower a ceiling in the commit that earns it. NEVER raise one to get a build
 * unstuck - that converts an honest debt into a false all-clear. If a metric
 * legitimately must grow (it happens - a new semantic gradient, say), the
 * change is arguing for itself in review, and the ceiling bump belongs in the
 * same commit with the reasoning in its message.
 */
const { readFileSync, readdirSync, statSync } = require('fs');
const { join, extname } = require('path');
const { ungatedLoops } = require('./lib/ambientLoops');

const ROOT = join(__dirname, '..');

/** Where UI code lives. lib/ is logic-only (no JSX by layering rules). */
const UI_DIRS = ['app', 'components', 'src', 'contexts', 'hooks'];

/**
 * Ceilings, measured 2026-09-01 after overhaul phases 0-1 over app/,
 * components/, src/, contexts/ and hooks/ (a wider net than the audit's
 * headline numbers, which counted components/ + app/ only). Each entry is
 * { max, goal } - the runner tells you when a metric reaches its goal so the
 * ceiling can be lowered to lock the win in.
 */
const METRICS = {
  /**
   * JSX gradient instances (<Gradient .../<LinearGradient ...). The audit's
   * rule: gradients are for MEANING (a season, a state), never decoration.
   * Goal reflects the blueprint's "< 20, semantic only" target.
   */
  gradientElements: {
    // 155 -> 153 on 2026-09-02 (Program 4): the seasonal indicator's disc and
    // its modal header went flat - one more filled circle competing with the
    // HUD's primary action for information the player cannot act on.
    // 153 -> 152 on 2026-09-02 (Program 5): Streaming's dashboard link became a
    // GradientButton (no JSX gradient) and its old hero link went.
    // 141 -> 136 on 2026-10-10: locked in at the measured count after the
    // Life Skills / shared-control layout pass.
    // 136 -> 135 on 2026-10-21: the weekly event's pre-selected green first
    // choice went flat, so every choice reads as an equal option.
    // 135 -> 126 on 2026-12-09 (swarm audit VIS-6/7/8/12/17/18): flat primary
    // CTAs, neutral recap chips and Family actions, flat onboarding button.
    // 126 -> 113 on 2026-12-09 (swarm pass 2, VIS2-8/10/24): Settings toggle
    // rows and reward button, the onboarding tab pills (Scenarios, Perks),
    // Legacy & Lineage, the Store balance chip and the Prestige shop went flat.
    // 113 -> 105 on 2026-12-09 (swarm pass 2, fixer V3): the Settings Discord
    // reward card lost its indigo film, top stripe and gem disc gradients;
    // locked at the measured count with the other pass-2 fixers' edits.
    // 105 -> 104 on 2026-12-10 (immersive Stage 0, task D): Politics "Run for"
    // CTA went flat (S3 B8).
    // 104 -> 102 on 2026-12-10 (immersive Stage 0, integration): one more
    // flat surface from the Stage 0 fixers and the dead ProgressOverview was
    // deleted; locked at the measured count.
    // 102 -> 95 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 95 -> 93 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 93 -> 87 on 2026-12-11 (immersive Stage 6: the tabs).
    // 87 -> 86 on 2026-12-12 (immersive Stage 7 wave C: Education, Spark, Contacts, Pulse, Hustle, Travel).
    // 86 -> 81 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 81 -> 4 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 4 -> 3 on 2026-12-13 (swarm 3, measured).
    max: 3,
    // goal 20 reached on 2026-12-12 (plain pass); the goal follows the ceiling down.
    goal: 3,
    pattern: /<(?:LinearGradient|Gradient)[\s/>]/g,
  },
  /**
   * Raw numeric fontSize literals (fontSize: 14) - type that bypasses BOTH
   * fontScale() and the responsiveFontSize ladder, so it neither scales with
   * the device nor sits on the type scale.
   */
  rawFontSizes: {
    // 368 -> 243 on 2026-09-02 (Program 4): 567 dead keys deleted from
    // components/work/workScreenStyles.ts, 122 of them raw sizes.
    // 243 -> 94 on 2026-09-02 (Program 5): modal and screen titles moved to the
    // tier tokens, bodies to fontScale(); the splash, the crash screens and
    // the tab-bar label keep their raw values on purpose (documented there).
    // 94 -> 93 on 2026-10-10: locked in at the measured count.
    // 93 -> 91 on 2026-12-09 (swarm pass 2): Perks tab badge and Legacy rank title.
    // 91 -> 87 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 87 -> 48 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 48,
    goal: 0,
    pattern: /fontSize:\s*\d/g,
  },
  /**
   * Text set below 11 pt through fontScale (swarm 3 A11Y-12). The owner's "no
   * tiny labels" rule and the body/meta floor of tier3 (12-13). 70 styles at
   * the audit; 28 after swarm 3 C1 raised the labels, kickers and notes. The
   * rest are badge digits in fixed circles, tab labels and pills, which need a
   * layout change rather than a bigger number.
   */
  tinyFontSizes: {
    max: 28,
    goal: 0,
    pattern: /fontSize:\s*fontScale\(\s*(?:[0-9]|10)(?:\.\d+)?\s*\)/g,
  },
  /**
   * Heavy font weights (700/800/900/bold). 61% of all weight declarations at
   * the time of the audit - when everything is bold, nothing is. The goal is
   * the blueprint's "< 25% of declarations", frozen here as an absolute count
   * against the audit-time total (~2,168 declarations).
   */
  heavyWeights: {
    // 755 -> 693 on 2026-09-02 (Program 4): the same dead sheet, plus the
    // tier scale (lib/config/hierarchy.ts) putting 600 where 700/800 stood.
    // 693 -> 652 on 2026-09-02 (Program 5): the tier tokens put 600/700 where
    // 800 stood on the prestige, legacy and jail surfaces.
    // 645 -> 639 on 2026-12-09 (swarm audit): sentence-case buttons, lighter kickers.
    // 639 -> 638 on 2026-12-09 (jury round: tonal Rent button, lighter onboarding).
    // 638 -> 634 on 2026-12-09 (swarm pass 2, one accent): Legacy Pass, Legacy
    // & Lineage, Hobbies and the Perks tab badge dropped seven 700-900 labels;
    // locked at the measured count while other pass-2 edits were in flight.
    // 634 -> 633 on 2026-12-10 (immersive Stage 0, task D): the Stocks row's
    // sector label became muted 500 text instead of a 700 coloured chip.
    // 633 -> 632 on 2026-12-10 (immersive Stage 0, integration): the dead
    // ProgressOverview was deleted.
    // 632 -> 627 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 627 -> 618 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 618 -> 589 on 2026-12-11 (immersive Stage 6: the tabs).
    // 589 -> 566 on 2026-12-11 (immersive Stage 7 wave A: finance apps, Recipe B retired).
    // 566 -> 564 on 2026-12-12 (immersive Stage 7 wave C: Education, Spark, Contacts, Pulse, Hustle, Travel).
    // 564 -> 562 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 562 -> 550 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 550 -> 537 on 2026-12-12 (plain pass; goal 540 reached).
    // 537 -> 429 on 2026-12-12 (immersive Stage 9: onboarding, store, Legacy Pass).
    // 429 -> 2 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 2,
    // goal 540 reached on 2026-12-12 (plain pass); the goal follows the ceiling down.
    goal: 2, // reached in Stage 10; the goal follows the ceiling down.
    pattern: /fontWeight:\s*'(?:700|800|900|bold)'/g,
  },

  // ── Immersive program metrics (tasks/immersive/audit/SYSTEM.md §6.2) ──────
  // Added 2026-12-10 (immersive Stage 1, S1C). Every ceiling is the count
  // MEASURED on the Stage 1 tree that day, not the audit's figure (the audit
  // measured an earlier tree; where they differ, the difference is noted).
  // Goals are SYSTEM §6.2's targets. Same rule as above: lower in the commit
  // that earns it, never raise.

  /** Hex colour literals in UI code. Colours belong to lib/config tokens. */
  hexLiterals: {
    // 1183 on 2026-12-10 (S1C). SYSTEM measured 1226 on the Stage 0 base.
    // 1183 -> 1153 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 1153 -> 1112 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 1112 -> 1068 on 2026-12-11 (immersive Stage 6: the tabs).
    // 1068 -> 1067 on 2026-12-12 (immersive Stage 7 wave B: Real Estate, Garage, Luxury, Pets).
    // 1067 -> 1064 on 2026-12-12 (immersive Stage 7 wave C: Education, Spark, Contacts, Pulse, Hustle, Travel).
    // 1064 -> 1056 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 1056 -> 1023 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 1023 -> 971 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 971 -> 915 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 864 -> 344 on 2026-12-13 (immersive Stage 10: the literal sweep).
    // 344 -> 339 on 2026-12-13 (immersive Stage 10 acceptance fixes).
    // 339 -> 314 on 2026-12-13 (swarm 3 fixes, measured).
    // 314 -> 312 on 2026-12-14 (Immersive 2 E2: Money's green hero became a
    // neutral NumberHero, two literals gone).
    max: 312,
    goal: 150, // the in-phone app DNA palettes may keep theirs
    pattern: /'#[0-9A-Fa-f]{3,8}'/g,
  },
  /** rgb()/rgba() literals: the hand-mixed translucency the depth tokens replace. */
  rgbaLiterals: {
    // 1350 on 2026-12-10 (S1C). SYSTEM: 1353.
    // 1350 -> 1276 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 1276 -> 1237 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 1237 -> 1132 on 2026-12-11 (immersive Stage 6: the tabs).
    // 1132 -> 1099 on 2026-12-11 (immersive Stage 7 wave A: finance apps, Recipe B retired).
    // 1099 -> 1087 on 2026-12-12 (immersive Stage 7 wave B: Real Estate, Garage, Luxury, Pets).
    // 1087 -> 1064 on 2026-12-12 (immersive Stage 7 wave C: Education, Spark, Contacts, Pulse, Hustle, Travel).
    // 1064 -> 1024 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 1024 -> 999 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 999 -> 961 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 961 -> 862 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 722 -> 109 on 2026-12-13 (immersive Stage 10: the literal sweep).
    // 109 -> 108 on 2026-12-13 (immersive Stage 10 acceptance fixes).
    // 108 -> 105 on 2026-12-13 (swarm 3 fixes, measured).
    max: 105,
    goal: 100,
    pattern: /rgba?\(/g,
  },
  /** `color + '33'` / `${color}33` alpha suffixes: use withAlpha() or a tint token. */
  alphaSuffixHacks: {
    // 70 on 2026-12-10 (S1C). SYSTEM: 73.
    // 70 -> 68 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 68 -> 65 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 65 -> 61 on 2026-12-11 (immersive Stage 6: the tabs).
    // 61 -> 57 on 2026-12-11 (immersive Stage 7 wave A: finance apps, Recipe B retired).
    // 57 -> 52 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 49 -> 1 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 1,
    goal: 0,
    pattern: /\+ ?'[0-9A-Fa-f]{2}'|\$\{[\w.]+\}[0-9A-Fa-f]{2}`/g,
  },
  /** Raw <Modal>: everything should go through Sheet / AlertHost. */
  rawModals: {
    // 82 on 2026-12-10 (S1C). SYSTEM: 82.
    // 82 -> 82 on 2026-12-10, Stage 2 S2D step 0: Sheet's Modal counted
    // honestly (+1, the alias is gone), BaseModal now wraps Sheet (-1).
    // 82 -> 73 on 2026-12-10, Stage 2 S2D batch 1: ConfirmDialog,
    // CureSuccessModal, LifeMomentModal, CommunityRewardPopup, HelpModal,
    // AchievementsModal, WeeklyEventModal, SicknessModal, HobbiesModal.
    // 73 -> 65 on 2026-12-10, Stage 2 S2D batch 2: YouthPillModal,
    // FamilyTreeModal, Journal, LifeTimelineModal, IdentityCard,
    // PrestigeInfoModal, PrestigeHistoryModal, SmartNotificationCenter.
    // 65 -> 55 on 2026-12-10, Stage 2 S2D batch 3: banking AddBillModal,
    // AmountInputModal, ApplyCardModal, LoanQuoteModal, OpenAccountModal;
    // education EnrollModal; politics EnactPolicyModal; darkweb LaunderModal,
    // StartJobModal; crypto DCAModal.
    // 55 -> 54 on 2026-12-11 (immersive Stage 6: the tabs).
    // 54 -> 52 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 52 -> 50 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 50 -> 49 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    max: 47,
    goal: 3, // Sheet, AlertHost, one system dialog
    pattern: /<Modal\b/g,
  },
  /** <TouchableOpacity>: opacity-only press feedback; MotionPressable/Button replace it. */
  rawTouchables: {
    // 627 on 2026-12-10 (S1C). SYSTEM: 632.
    // 627 -> 613 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 613 -> 603 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 603 -> 590 on 2026-12-11 (immersive Stage 6: the tabs).
    // 590 -> 572 on 2026-12-11 (immersive Stage 7 wave A: finance apps, Recipe B retired).
    // 572 -> 554 on 2026-12-12 (immersive Stage 7 wave B: Real Estate, Garage, Luxury, Pets).
    // 554 -> 539 on 2026-12-12 (immersive Stage 7 wave C: Education, Spark, Contacts, Pulse, Hustle, Travel).
    // 539 -> 528 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 528 -> 526 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 526 -> 505 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 469 -> 0 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 0,
    goal: 0, // reached in Stage 10; the goal follows the ceiling down.
    pattern: /<TouchableOpacity\b/g,
  },
  /** shadowColor in UI code. Shadows come from elevationStyle() in lib/config/depth.ts. */
  rawShadowColor: {
    // 72 on 2026-12-10 (S1C). SYSTEM: 74.
    // 72 -> 56 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 56 -> 55 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 55 -> 53 on 2026-12-11 (immersive Stage 6: the tabs).
    // 53 -> 52 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 52 -> 50 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 50 -> 47 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 47 -> 45 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 40 -> 0 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 0,
    goal: 0,
    pattern: /shadowColor:/g,
  },
  /** Literal Android elevation. Same owner as shadowColor. */
  rawElevation: {
    // 67 on 2026-12-10 (S1C). SYSTEM: 69.
    // 67 -> 53 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 53 -> 51 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 51 -> 49 on 2026-12-11 (immersive Stage 6: the tabs).
    // 49 -> 48 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 48 -> 46 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 46 -> 43 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 43 -> 41 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 36 -> 1 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 1,
    goal: 0,
    pattern: /elevation:\s*\d/g,
  },
  /** Literal animation durations. Timing comes from lib/config/motion.ts `duration`. */
  durationLiterals: {
    // 153 on 2026-12-10 (S1C). SYSTEM: 154.
    // 153 -> 142 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // Stage 4 (S4D) moved ConfettiBurst's default fall into named ms
    // constants (flakeTiming). That hides the literal from this pattern but
    // removes nothing, so the ceiling stays at 142 (review nit 6, 2026-12-11).
    // It drops when the confetti timing is expressed in duration.* tokens.
    // 142 -> 135 on 2026-12-11 (immersive Stage 5). Measured 134; +1 holds
    // ConfettiBurst's constants (Stage 4 review nit 6), which hide a literal
    // without removing it.
    // 135 -> 134 on 2026-12-11 (immersive Stage 7 wave A: finance apps, Recipe B retired).
    // 134 -> 132 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 132 -> 113 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 113 -> 96 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 96 -> 88 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 81 -> 17 on 2026-12-13 (immersive Stage 10: the literal sweep).
    // 17 -> 13 on 2026-12-13 (swarm 3 fixes, measured).
    max: 13,
    goal: 13, // reached in Stage 10; the goal follows the ceiling down.
    pattern: /duration:\s*\d/g,
  },
  /** fontScale(13.5) and friends: half steps are off the type ladder (hierarchy.ts TYPE_LADDER). */
  halfStepFontScale: {
    // 117 on 2026-12-10 (S1C). SYSTEM: 117.
    // 117 -> 116 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 116 -> 109 on 2026-12-11 (immersive Stage 6: the tabs).
    // 109 -> 107 on 2026-12-12 (immersive Stage 7 wave C: Education, Spark, Contacts, Pulse, Hustle, Travel).
    // 107 -> 104 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 104 -> 100 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 72 -> 0 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 0,
    goal: 0,
    pattern: /fontScale\(\d+\.5\)/g,
  },
  /** Literal borderRadius. Radii come from depth.ts `radius` / responsiveBorderRadius. */
  rawBorderRadius: {
    // 228 on 2026-12-10 (S1C). SYSTEM: 228.
    // 228 -> 218 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 218 -> 213 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 213 -> 202 on 2026-12-11 (immersive Stage 6: the tabs).
    // 202 -> 201 on 2026-12-11 (immersive Stage 7 wave A: finance apps, Recipe B retired).
    // 201 -> 200 on 2026-12-12 (immersive Stage 7 wave C: Education, Spark, Contacts, Pulse, Hustle, Travel).
    // 200 -> 196 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 196 -> 191 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 191 -> 190 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 190 -> 166 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 148 -> 6 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 6,
    goal: 0,
    pattern: /borderRadius:\s*\d/g,
  },
  /**
   * FILES with an `Animated.loop(` that is neither gated (the file uses
   * useAmbientActive / useIsFocused / AppState) nor marked
   * `// ambient-exempt: <reason>` within the 3 lines above it. SYSTEM §6.2's
   * per-file predicate plus the exemption __tests__/tooling/ambientLoopGuard
   * honours, so the two gates agree.
   */
  unpausedLoops: {
    // 22 -> 0 on 2026-12-10 (immersive Stage 1, S1B): useAmbientActive gates 35
    // loops; 4 are ambient-exempt busy/one-shot loops (the guard test caps them).
    max: 0,
    goal: 0,
    count: countUnpausedLoopFiles,
  },
  /** JS-driven animation (useNativeDriver: false): only NumberHero text and HUD vitals should remain. */
  jsDrivenAnimations: {
    // 12 on 2026-12-10 (S1C). SYSTEM: 12.
    // 12 -> 11 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 11 -> 10 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 9 -> 6 on 2026-12-13 (Immersive 2 Stage A: the Spark swipe drag, fling
    // and snap-back moved to the native driver via gesture-handler, IM1-09b).
    max: 6,
    goal: 4,
    pattern: /useNativeDriver:\s*false/g,
  },
  /**
   * Literal fontWeight '800' / '900'. Not in SYSTEM §6.2: added because Stage 1
   * (S1A) retired both weights in the tokens (hierarchy.ts HEAVIEST_FONT_WEIGHT
   * '700'), so every remaining one is a literal the sweep still has to reach.
   * A subset of heavyWeights, counted separately so it can fall to zero.
   */
  heavyLiteralWeights: {
    // 171 on 2026-12-10 (S1C): 151 x '800' + 20 x '900' (matches S1A's count).
    // 171 -> 169 on 2026-12-11 (immersive Stage 2: depth tokens on shared
    // surfaces, quiet HUD, primitives, Modal->Sheet batches 1-3).
    // 169 -> 167 on 2026-12-11 (immersive Stage 5: Home stage, event sheets,
    // PrestigeButton and HomeScene deleted).
    // 167 -> 161 on 2026-12-11 (immersive Stage 6: the tabs).
    // 161 -> 153 on 2026-12-11 (immersive Stage 7 wave A: finance apps, Recipe B retired).
    // 153 -> 152 on 2026-12-12 (immersive Stage 7 wave D: launcher, icons, Mail, Statistics, Dark Web, Politics, YouVideo, Streaming).
    // 152 -> 147 on 2026-12-12 (immersive Stage 8 wave A: the moments on MilestoneSheet - promotion, wedding, birth, achievement toast).
    // 147 -> 144 on 2026-12-12 (plain pass: decorative gradients and glows flat, caps labels and tracking gone, app-wide).
    // 144 -> 137 on 2026-12-12 (immersive Stage 8 wave B: death, heir, prestige, share cards).
    // 93 -> 2 on 2026-12-13 (immersive Stage 10: the literal sweep).
    max: 2,
    goal: 0,
    pattern: /fontWeight:\s*'(?:800|900)'/g,
  },
};

/**
 * See METRICS.unpausedLoops. Returns 1 when the file has any loop that is
 * neither gated in its own enclosing hook nor ambient-exempt, else 0. Per LOOP,
 * not per file (Codex review, PR #291): a file that gates one loop used to
 * pass a second, ungated one.
 */
function countUnpausedLoopFiles(src) {
  return ungatedLoops(src).length > 0 ? 1 : 0;
}

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (['.tsx', '.ts'].includes(extname(name)) && !/\.(test|spec)\.tsx?$/.test(name)) {
      out.push(full);
    }
  }
}

/** One metric over one file's source: a regex match count or a custom counter. */
function countIn(metric, src) {
  if (metric.count) return metric.count(src);
  const m = src.match(metric.pattern);
  return m ? m.length : 0;
}

function measure() {
  const files = [];
  for (const dir of UI_DIRS) {
    try {
      walk(join(ROOT, dir), files);
    } catch {
      /* missing dir - fine */
    }
  }
  const counts = Object.fromEntries(Object.keys(METRICS).map((k) => [k, 0]));
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    for (const [key, metric] of Object.entries(METRICS)) {
      counts[key] += countIn(metric, src);
    }
  }
  return counts;
}

function main() {
  const counts = measure();
  let failed = false;
  for (const [key, { max, goal }] of Object.entries(METRICS)) {
    const n = counts[key];
    if (n > max) {
      failed = true;
      console.error(
        `[ui-ratchet] FAIL - ${key} rose to ${n} (ceiling ${max}). ` +
          'New UI code must not add to this count; see tasks/ui-overhaul-blueprint.md.'
      );
    } else if (n <= goal && max <= goal) {
      console.log(`[ui-ratchet] ${key}: ${n} - at goal (${goal}); the ceiling holds it there.`);
    } else if (n <= goal) {
      console.log(
        `[ui-ratchet] ${key}: ${n} - GOAL REACHED (${goal}). Consider lowering the ceiling to ${n}.`
      );
    } else if (n < max) {
      console.log(
        `[ui-ratchet] ${key}: ${n} (ceiling ${max}) - improved; lower the ceiling in the commit that earned it.`
      );
    } else {
      console.log(`[ui-ratchet] ${key}: ${n} (at ceiling ${max}).`);
    }
  }
  if (failed) process.exit(1);
  console.log('[ui-ratchet] OK');
}

if (require.main === module) main();

module.exports = { METRICS, measure, countIn, countUnpausedLoopFiles };
