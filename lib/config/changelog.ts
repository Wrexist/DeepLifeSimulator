// User-facing NEWS & UPDATES feed shown in the "What's New" popup
// (Main Menu top-right button + Settings).
//
// KEEP THIS PLAYER-FRIENDLY. Every line here is read by players in the app, so:
//   • Describe what changed for the PLAYER — features, balance, fixes they feel.
//   • No engineering/internal jargon (no "backend", "refactor", "migration",
//     "audit", tooling, servers, or how the work was produced). Just the game.
//   • Never name tools, vendors or the development process. A player wants to
//     know what changed in their game, not how the sausage was made.
//   • Newest release goes FIRST (index 0 is treated as the latest).
//
// Each change is a short title plus BULLETS — never a paragraph. Bullets scan in
// a glance on a phone; prose does not, and the popup is something people skim on
// their way back into a save.
//
// When you cut a new release, add an entry at the top with the new version and
// bump nothing else — `LATEST_VERSION` is derived from the first entry.

export type ChangeCategory = 'new' | 'improved' | 'fixed';

export interface ChangelogChange {
  /** Colored tag shown next to the line: New / Improved / Fixed. */
  category: ChangeCategory;
  /** Short bold headline, e.g. "Redeem codes". */
  title: string;
  /**
   * The detail, as scannable bullets. Keep each to one line on a phone —
   * roughly 90 characters — so the list stays a list and not a wall.
   */
  bullets: string[];
}

export interface ChangelogEntry {
  /** Marketing version, matches package.json (e.g. "2.6.0"). */
  version: string;
  /** Friendly date label, e.g. "August 2026". */
  date: string;
  /** Punchy news headline for this release (shown as the post title). */
  headline: string;
  /** One-line summary shown under the headline. */
  summary: string;
  changes: ChangelogChange[];
  /**
   * `true` while this version is built but not yet live in the stores. The
   * in-app popup ignores it (a binary that can show the entry IS that release),
   * but the public support-site page must not announce it as LATEST before
   * players can download it. Delete the flag on release day and update
   * support-site/whats-new.html in the same change;
   * __tests__/support/whatsNewFresh.test.ts enforces both halves.
   */
  pendingRelease?: true;
}

// Newest first. Index 0 is the current release.
export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '2.24.1',
    date: 'December 2026',
    headline: 'A realistic new look',
    summary: 'Every place in your life is redrawn as a detailed scale model, your character becomes a sculpted figure, and the main screens are easier to read.',
    pendingRelease: true,
    changes: [
      {
        category: 'new',
        title: 'Your character, sculpted',
        bullets: [
          'Your character is now a sculpted figure that matches your look and ages with you.',
          'Family, partners and heirs get their own figures too.',
          'The character creator picks the closest figure for the look you build.',
        ],
      },
      {
        category: 'new',
        title: 'Every place, redrawn',
        bullets: [
          'Every place in your life is now a detailed, realistic scale model at night.',
          'Homes from the first flat to the mansion, and every workplace.',
          'The back alley, the date places and the businesses have their own scenes.',
        ],
      },
      {
        category: 'improved',
        title: 'Objects and vehicles',
        bullets: [
          'Everyday objects are redrawn to match the new scenes.',
          'Cars, motorbikes, the jet and the helicopter are redrawn, with no real brands.',
          'The bank card in your wallet is redrawn.',
        ],
      },
      {
        category: 'improved',
        title: 'Luxury and seasons',
        bullets: [
          'Every luxury item is redrawn: the yachts, the jet, the island, the racehorse and the watches.',
          'The four seasons on Home are redrawn to match.',
        ],
      },
      {
        category: 'fixed',
        title: 'Screen fixes',
        bullets: [
          'The tab bar is solid, so nothing shows through it.',
          'On Work, the Career, Street and Crime switch stays at the top as you scroll.',
          'Home shows the whole scene above the card.',
          'Your character stands at the front of the scene.',
          'Cleaner edges on every object, with no stray outlines.',
          'The bank card stays in view as you scroll the Bank app.',
          'Figures and pets stand on their own, with no stone base under them.',
          'Screens and windows in every scene glow softly instead of as flat blocks of colour.',
          'Your age in the top bar no longer gets cut off.',
          'The gym card, the first-week card and the profile timeline are tidied up.',
        ],
      },
      {
        category: 'improved',
        title: 'Plainer titles',
        bullets: [
          'Titles use sentence case on Work, Life and Family.',
          'Your criminal level is shown once on Work, not twice.',
        ],
      },
    ],
  },
  {
    version: '2.22.0',
    date: 'December 2026',
    headline: 'A life that remembers',
    summary: 'Your family stands with you at home, life steps get their moment, and charts show the weeks you lived.',
    pendingRelease: true,
    changes: [
      {
        category: 'new',
        title: 'Your home',
        bullets: [
          'Your partner, up to two children and your car stand with you on Home.',
          'Tap the window, the screen or the lamp to open housing, work or family.',
          'The week lights up what changed: a new job, a raise, a new home or a new bond.',
        ],
      },
      {
        category: 'new',
        title: 'Moments',
        bullets: [
          'Graduating, getting hired, your first $1M and finishing an ambition each get a moment.',
          'Getting engaged, moving in, an arrest, a release and retiring have their own scenes.',
          'Apps open from their icon and close back to it.',
        ],
      },
      {
        category: 'new',
        title: 'Your history',
        bullets: [
          'Charts show the weeks you really lived, and you can drag along them.',
          'Health, happiness, energy and money show why they moved.',
          'Work shows your career ladder, and Profile shows your life as a ribbon.',
          'Travel has a world map and a stamp book, and the Bank lists real transactions.',
        ],
      },
      {
        category: 'improved',
        title: 'Feel',
        bullets: [
          'Routine taps are quiet, and Next Week lands with one beat.',
          'When you cannot do something, the button you pressed shakes.',
          'Sliders have detents, and steppers repeat while held.',
        ],
      },
      {
        category: 'improved',
        title: 'Objects instead of emoji',
        bullets: [
          'Events, ambitions, pets and luxury items show objects, not emoji.',
          'YouVideo and Streaming have a creator desk that lights up as you buy gear.',
        ],
      },
      {
        category: 'fixed',
        title: 'Fair play',
        bullets: [
          'Chapter gems and the first-prestige gems pay once per account.',
          'A Spark rewind takes back the swipe it undid.',
          'A savings goal pays its reward after it stays full for 4 weeks.',
          'Both banks show the same loan figures, and loan rates sit above savings rates.',
          'A rewind no longer rolls market prices back.',
          'A save that fails now tells you.',
        ],
      },
      {
        category: 'improved',
        title: 'Easier to use',
        bullets: [
          'Android back goes back one level at a time in every app.',
          'Reduce Motion is respected from the first frame.',
          'Plainer text, with no emoji in alerts.',
        ],
      },
    ],
  },
  {
    version: '2.21.0',
    date: 'December 2026',
    headline: 'A new look for every life',
    summary: 'Your home, your phone and the big moments of a life now look like places, not menus.',
    pendingRelease: true,
    changes: [
      {
        category: 'improved',
        title: 'Home',
        bullets: [
          'Your home is a lit place that matches where you live.',
          'Next Week shows what changed the moment you press it.',
        ],
      },
      {
        category: 'new',
        title: 'Big moments',
        bullets: [
          'A promotion, a wedding, a new baby and a new home each get their own scene.',
          'When a life ends, your home dims and your family stands together for the heir.',
        ],
      },
      {
        category: 'improved',
        title: 'Your phone',
        bullets: [
          'The Bank is a wallet of cards, and Real Estate shows the houses you own.',
          'The Garage, Pets, Education, Spark and the other apps each have their own scene.',
          'The launcher works like a real home screen.',
        ],
      },
      {
        category: 'improved',
        title: 'Starting a life',
        bullets: [
          'Every life path has its own object, and locked perks show until you earn them.',
          'Your Mindset changes the light on your character.',
          'The character creator shows you at every age from 18 to 80.',
        ],
      },
      {
        category: 'improved',
        title: 'Store and Legacy Pass',
        bullets: [
          'Every item shows what it is and its price, once.',
          'The Legacy Pass is a road of rewards you can see.',
        ],
      },
      {
        category: 'improved',
        title: 'Calmer and lighter',
        bullets: [
          'One accent color, no flashing effects, and a smaller download.',
          'Every animation respects Reduce Motion.',
        ],
      },
    ],
  },
  {
    version: '2.20.0',
    date: 'December 2026',
    headline: 'Families that last, money that adds up',
    summary: 'Heirs keep their families, genes run in the family, and money and health play fair.',
    pendingRelease: true,
    changes: [
      {
        category: 'improved',
        title: 'When something goes wrong',
        bullets: [
          'A screen that breaks now offers Try Again and Go Home instead of a dead end.',
          'A hiccup during play shows a short notice, and the game keeps running.',
        ],
      },
      {
        category: 'new',
        title: 'Genetics',
        bullets: [
          'Children are born with genetic traits from both parents.',
          'Heirs carry their traits into the next life, and the heir list shows their genes.',
        ],
      },
      {
        category: 'fixed',
        title: 'Heirs and family',
        bullets: [
          'An heir who already has children keeps them when they take over.',
          "Your heir keeps their real other parent, even if you never married.",
          'An heir no longer starts the next life in debt when the parent died broke.',
          'After a fresh start you are no longer listed as your own ancestor.',
        ],
      },
      {
        category: 'fixed',
        title: 'Jail and divorce',
        bullets: [
          'Time in jail pauses promotions, coursework and illness countdowns.',
          'Divorce splits what you really own: crypto, cars, savings and debts all count.',
          'A family business you inherited is not split in a divorce.',
          'A home sold in a divorce loses its upgrades, and buying it back does not restore them.',
        ],
      },
      {
        category: 'improved',
        title: 'Money and markets',
        bullets: [
          'Big stock and crypto orders no longer lose most of their value to the price moving.',
          'The trade screen shows the price you will actually pay.',
          "The bank's weekly ad bonus is now 0.2% of net worth, from $300 up to $25,000.",
          'The cash bonus bubble pays 0.3% of net worth, from $1,000 up to $50,000.',
          'With Remove Ads, you can claim the bank bonus without watching an ad.',
        ],
      },
      {
        category: 'improved',
        title: 'Health, pay and mindsets',
        bullets: [
          'Every rental home gives a little more health, and owned homes give more than before.',
          'Musician pay at the top two levels is now $800 and $1,400 a week.',
          'The Optimist mindset now makes happiness fade more slowly.',
          'Healthy lives last a few years longer, fitness adds a bit, chronic illness costs years.',
        ],
      },
      {
        category: 'improved',
        title: 'Look and progress',
        bullets: [
          'One accent color across the whole app, including the death screen, plus many small fixes.',
          'Chapter 3 no longer needs a partner: two close bonds count too.',
          'When close bonds are all Chapter 2 still needs, Home points you to Contacts.',
        ],
      },
    ],
  },
  {
    version: '2.19.0',
    date: 'December 2026',
    headline: 'Warnings in time, heirs done right',
    summary: 'Home warns you before a stat ends your life, deaths and heirs behave, and money plays fair.',
    pendingRelease: true,
    changes: [
      {
        category: 'improved',
        title: 'Home warns you in time',
        bullets: [
          'Home warns you when a stat is close to ending your life, and names the stat.',
          'No home? Home points you to the cheapest room so you can get back on your feet.',
        ],
      },
      {
        category: 'fixed',
        title: 'Death and heirs',
        bullets: [
          'A hiccup on the death screen no longer brings a dead character back.',
          'Grown-up children get their own education and career, and inherit fairly.',
          'The death screen shows what your heir actually receives.',
          'Starting the next generation no longer jumps the calendar decades ahead.',
          'You cannot start a new generation while a baby is on the way, so no child is lost.',
          'Your heir keeps the family: a surviving spouse and grown-up siblings come along.',
        ],
      },
      {
        category: 'fixed',
        title: 'Money and business',
        bullets: [
          'The Travel app charges the same passport price as the Market, closing a money loop.',
          'Research competitions are fair and run every quarter.',
          'Selling a financed car shows the cash you will actually get.',
          'Refinance offers show real terms and keep mortgage insurance where it applies.',
          'Brand deal penalties arrive as a bill instead of as negative income.',
          'Buying a mining rig follows one set of rules, with no false "warehouse full" message.',
        ],
      },
      {
        category: 'fixed',
        title: 'Purchases and saves',
        bullets: [
          'Restore tells you when it fails instead of saying there was nothing to restore.',
          'Verified Pro stays with you into your next life.',
          'Paid banking upgrades carry over to new lives and slots (earlier buyers: Restore once).',
          'Pack descriptions say exactly what you get, with no lifetime promises.',
          'Backups keep your Time Machine checkpoints.',
        ],
      },
      {
        category: 'improved',
        title: 'Cleaner, calmer, smoother',
        bullets: [
          'A calmer look with one accent color, and nothing covers the last row of a tab.',
          'The achievements list and skill tree run smoother on older phones.',
          'Achievements, talents and Help say what the game actually does.',
          'New events every season through spring, for every stage of life.',
        ],
      },
    ],
  },
  {
    version: '2.18.0',
    date: 'October 2026',
    headline: 'Fair play, all the way up',
    summary: 'Sixty more fixes, plus rewards and features that finally do what they say.',
    changes: [
      {
        category: 'improved',
        title: 'Rewards that mean what they say',
        bullets: [
          'Inherited Legacy Bonuses now apply: extra income, faster learning and reputation.',
          'Wedding venues give the happiness and reputation they advertise.',
          'Cancelling Spark premium keeps it running until the time you paid for ends.',
          'Mega Pack owners see DeepLife+ marked as included instead of a subscribe button.',
        ],
      },
      {
        category: 'improved',
        title: 'Money and banking',
        bullets: [
          'A locked CD takes no new deposits, and drops to the savings rate once it matures.',
          'Mortgages and car loans now come with the home or car you are buying.',
          'Net worth counts IPO shares and staked coins correctly.',
          'Retiring from politics pays your pension, not your old salary on top.',
        ],
      },
      {
        category: 'fixed',
        title: 'Love, kids and heirs',
        bullets: [
          'Bonds you pay for with your children stick instead of slipping back.',
          'Marriages count toward your achievements, and you cannot get engaged twice.',
          'Your heirs get their own luck instead of replaying their parent\'s rolls.',
          'Gifts cannot be sent from jail.',
        ],
      },
      {
        category: 'fixed',
        title: 'Life and health',
        bullets: [
          'Resting and other restorative activities no longer cost energy.',
          'Your weekly energy refill is no longer partly thrown away.',
          'Peak Performance gives its boost, and pets that have passed send no vet bills.',
          'Event previews show the happiness you will actually get.',
        ],
      },
      {
        category: 'fixed',
        title: 'Backups and taps',
        bullets: [
          'Heirs can restore their own backups.',
          'Starting a new game after a death no longer brings the old character back.',
          'Restoring from the cloud keeps purchases you just made.',
          'A quick double tap on an alert runs its action only once.',
        ],
      },
    ],
  },
  {
    version: '2.17.0',
    date: 'October 2026',
    headline: 'A life that tells the truth',
    summary: 'Hundreds of fixes so events, money and people behave the way the game says they do.',
    changes: [
      {
        category: 'new',
        title: 'Share your life card',
        bullets: [
          'When a life ends, Share sends a picture of your life card, not just text.',
        ],
      },
      {
        category: 'improved',
        title: 'Events that fit your life',
        bullets: [
          'No boss bonuses without a job, car bills without a car, or festivals in jail.',
          'Appeals, counter-offers and lawyering up are real gambles that can pay off.',
          'Surprise parties, burnout, recessions and lawsuits ask you to actually choose.',
          'Weekly events wait for your choice instead of closing when you tap outside.',
          'Neglect your marriage and your spouse may file for divorce.',
        ],
      },
      {
        category: 'improved',
        title: 'Money and markets',
        bullets: [
          'Your bank balance always matches your wallet, and you can type exact amounts.',
          'Stock and crypto orders tell you whether they went through, taxes included.',
          'Heirs inherit the whole fortune, stocks and crypto included.',
          'Budgeting trims your whole weekly bill pile, from rent to pet food.',
          'Your car burns fuel as you drive: watch the gauge and hit Refuel.',
          'Therapists, vets, architects, journalists, soldiers and firefighters earn more.',
        ],
      },
      {
        category: 'fixed',
        title: 'Family and friends',
        bullets: [
          'Divorce splits what you really own, and tells you about any sale first.',
          'A baby on the way stays on the way if the relationship ends.',
          'Each child gets their own first word, first steps and graduation.',
          'Heirs who take over young grow up first, and the family tree keeps everyone.',
        ],
      },
      {
        category: 'fixed',
        title: 'Saves and screens',
        bullets: [
          'A save that will not load points you to Restore instead of a new game.',
          'Crash screens have a working way back to the main menu.',
          'Labels no longer cut off on small phones, and fields stay above the keyboard.',
          'Screen readers announce your stats and what each choice costs.',
          'Taking a Youth Pill makes you 18 everywhere in the game.',
        ],
      },
    ],
  },
  {
    version: '2.16.1',
    date: 'October 2026',
    headline: 'A fair game for everyone',
    summary: 'Loopholes that paid out for nothing are closed, so every fortune is earned.',
    changes: [
      {
        category: 'fixed',
        title: 'Rewards pay once',
        bullets: [
          'Restarting the game no longer re-pays achievement gems, event rewards or the daily login.',
          'A favour from a contact can be called in once every 12 weeks.',
          'Rewinding time no longer shows you the stock and crypto prices to come.',
          'Rewinding time no longer pays a Life Ambition’s gems twice.',
          'Restarting the game keeps your Legacy Pass progress and rewards.',
        ],
      },
      {
        category: 'fixed',
        title: 'Crime and politics',
        bullets: [
          'You can take on one dark web job a week.',
          'A public apology works once per scandal, and it takes energy.',
          'Campaign donations start at $5,000: one approval point per $5,000.',
          'Elections and lawsuits can no longer be retried by closing the app.',
        ],
      },
      {
        category: 'fixed',
        title: 'Business that adds up',
        bullets: [
          'A company needs 26 weeks of ownership before an IPO, and can go public once per life.',
          'After an IPO you earn, and sell, only the share you kept.',
          'A family business goes with the company when you sell it.',
          'Cancelling a marketing campaign early gives back its brand boost.',
        ],
      },
      {
        category: 'fixed',
        title: 'Honest money',
        bullets: [
          'Borrowed money no longer raises the bank bonus or the reward orb.',
          'Car insurance covers damage done after you buy it, not damage that was already there.',
          'Rent on a property with no value cannot be set above the market.',
          'Selling an heirloom takes it out of the Dynasty Vault.',
          'Selling a home sells its rooms, decor and upgrades with it.',
        ],
      },
    ],
  },
  {
    version: '2.16.0',
    date: 'October 2026',
    headline: 'Fairer choices, bigger rewards',
    summary: 'Events tell you when you cannot afford a choice, new ways to earn gems, and a long list of fixes.',
    changes: [
      {
        category: 'new',
        title: 'Year-end bonus',
        bullets: ['At the end of each year, watch a short optional ad for bonus gems, or skip it.'],
      },
      {
        category: 'new',
        title: 'Double your daily reward',
        bullets: ['Watch one ad to double that day’s gems.'],
      },
      {
        category: 'new',
        title: 'Move into a home you own',
        bullets: ['Make any home you own your residence from its Manage sheet.'],
      },
      {
        category: 'improved',
        title: 'Choices you can afford',
        bullets: ['Events show "Need $X" instead of quietly taking your money.'],
      },
      {
        category: 'improved',
        title: 'Mindsets shape your whole life',
        bullets: [
          'Each Mindset now changes the part of life its name promises, with one upside and one downside.',
          'Workaholics earn more and wear down faster; Socialites bond faster and spend more doing it.',
          'Every number on a Mindset card is exactly what the game applies.',
        ],
      },
      {
        category: 'improved',
        title: 'Bigger prestige rewards',
        bullets: [
          'Prestiging pays about ten times more points, so the shop is finally within reach.',
          'Legacy Shop upgrades now really carry over to your heir.',
          'Achievement Hunter pays 25 points for every achievement you claim in a life.',
          'Claimed the old Legacy Pass top reward in this life? You get the 3 Youth Pills it pays now.',
        ],
      },
      {
        category: 'improved',
        title: 'Choices that matter',
        bullets: [
          'Street job rank now raises your pay.',
          'Employers can turn you down. Entry-level jobs are still easy to land.',
        ],
      },
      {
        category: 'improved',
        title: 'Fairer money',
        bullets: [
          'Brand deals pay for each sponsored post you deliver.',
          'Channel memberships are taxed like the rest of your income.',
          'Company wages now count against your income tax.',
          'Your staff are furloughed while you are in jail, so wages stop when the income does.',
          'Lobbyist pays $4,000 a week, and pet shows are a once-a-week bonus.',
        ],
      },
      {
        category: 'fixed',
        title: 'Things now work the way they say',
        bullets: [
          'A stolen car that is gone for good really is gone.',
          'Votes, investments and treatments do what the button says.',
          'Achievements that could never unlock can now be earned.',
          'Older starts no longer lose half their Bitcoin mining in week one.',
          'Borrowed money from contacts has to be paid back; flipping cars no longer buys reputation.',
          'Selling a car takes back only the reputation buying it gave you.',
          'Rewinding time no longer pays achievements and chapters a second time.',
        ],
      },
    ],
  },
  {
    version: '2.15.6',
    date: 'October 2026',
    headline: 'Your dream car, in full view',
    summary: 'The Exotic Supercar now comes in yellow, and your garage shows every car bigger.',
    changes: [
      {
        category: 'improved',
        title: 'A bigger garage view',
        bullets: ['Your current car fills the garage card, and the Exotic Supercar is now yellow.'],
      },
    ],
  },
  {
    version: '2.15.5',
    date: 'October 2026',
    headline: 'Moments worth celebrating',
    summary:
      'Video recaps, a real skill unlock moment, clearer locked apps and a chapter countdown.',
    changes: [
      {
        category: 'new',
        title: 'Video recaps',
        bullets: ['Every upload ends with its views, subs and earnings - and a title shuffle button.'],
      },
      {
        category: 'improved',
        title: 'Locked apps, explained',
        bullets: ['See every way to unlock an app and which one you are closest to.'],
      },
      {
        category: 'fixed',
        title: 'Streams and chapters',
        bullets: ['Streams run on every save, and the next chapter shows a countdown.'],
      },
    ],
  },
  {
    version: '2.15.4',
    date: 'October 2026',
    headline: 'See how it went',
    summary:
      'A stream recap worth celebrating, one-tap skill unlocks and locked apps that tell you how to open them.',
    changes: [
      {
        category: 'new',
        title: 'Stream recap',
        bullets: ['Every broadcast ends with your viewers, followers, subs, donations and earnings.'],
      },
      {
        category: 'improved',
        title: 'One-tap Life Skills',
        bullets: ['Tap a skill to read it, then unlock it from the panel with its price shown.'],
      },
      {
        category: 'improved',
        title: 'Locked apps explain themselves',
        bullets: ['Tap a locked app to see every way to open it and how close you are.'],
      },
    ],
  },
  {
    version: '2.15.3',
    date: 'October 2026',
    headline: 'Polished from top to bottom',
    summary:
      'Live streams that actually run, a calmer Life Skills screen, fairer diet prices and dozens of small fixes.',
    changes: [
      {
        category: 'fixed',
        title: 'Live streaming works',
        bullets: ['Going live now counts time, drains energy and grows your audience as it should.'],
      },
      {
        category: 'improved',
        title: 'Life Skills, rebuilt',
        bullets: ['The skill tree fits the screen, and skill points are now spent alongside money.'],
      },
      {
        category: 'improved',
        title: 'Diet plans you can afford',
        bullets: ['Basic, Premium and Athlete diets now cost $140, $350 and $595 a week.'],
      },
      {
        category: 'fixed',
        title: 'Cleaner screens everywhere',
        bullets: ['No cut-off tab names or split numbers, and mail now shows the right dates.'],
      },
    ],
  },
  {
    version: '2.15.2',
    date: 'October 2026',
    headline: 'Every milestone has a story',
    summary:
      'A refreshed life journey, clearer progress and original art for 159 milestones.',
    changes: [
      {
        category: 'new',
        title: '159 illustrated milestones',
        bullets: ['Every achievement has its own artwork, from a first paycheck to a legacy.'],
      },
      {
        category: 'improved',
        title: 'A more personal start',
        bullets: ['Optional story chapters help you shape the life you want to build.'],
      },
      {
        category: 'improved',
        title: 'A clearer life journey',
        bullets: ['Home, Profile, Jobs and life apps now share a more connected look.'],
      },
    ],
  },
  {
    version: '2.15.1',
    date: 'October 2026',
    headline: 'Ad-free means ad-free',
    summary:
      'DeepLife+ and Remove Ads stay ad-free in every save, plus a gem wallet and a round of fixes.',
    changes: [
      {
        category: 'fixed',
        title: 'Ad-free purchases',
        bullets: [
          'DeepLife+ members no longer see ads.',
          'Remove Ads now stays on in a new game, another save slot or an older save.',
          'Restore Purchases now brings back ad-free if it had gone missing.',
          'The DeepLife+ welcome gems are given once, not again in every new save.',
        ],
      },
      {
        category: 'new',
        title: 'Gem wallet',
        bullets: [
          'Tap your gems for a wallet: top up or spend gems in one place.',
          'Gem packs show their price in your own currency.',
          'Jobs on the Work tab now have their own artwork.',
        ],
      },
      {
        category: 'fixed',
        title: 'Double taps',
        bullets: [
          'Tapping twice no longer charges you twice for lawsuits, gem boosts, Go Live or rings.',
          'Undoing a swipe in Spark now undoes the right one.',
        ],
      },
      {
        category: 'fixed',
        title: 'Saves and Time Machine',
        bullets: [
          "An heir's parents no longer come back every time you load.",
          'Rewinding keeps your crypto orders, cost basis and gains.',
          'A rare glitch that could wipe your savings to $0 is fixed.',
        ],
      },
      {
        category: 'fixed',
        title: 'Life and career',
        bullets: [
          "The Athlete's Journey challenge can be started again.",
          'Career experience counts the years you have actually worked, not your age.',
          'Older characters and heirs no longer get a forced event in their first week.',
          'The play streak now counts days in a row, not Next Week taps.',
        ],
      },
    ],
  },
  {
    version: '2.15.0',
    date: 'September 2026',
    headline: 'No more frozen Home screen',
    summary:
      'Popups no longer lock up Home, gambles stay a gamble, and a long list of fixes you reported.',
    changes: [
      {
        category: 'fixed',
        title: 'Home screen freeze',
        bullets: [
          'Closing one reward popup no longer leaves Home frozen with nothing responding.',
          'A popup already on screen is never pulled out from under your thumb.',
          'Saving is smoother, with less stutter when you press Next Week.',
        ],
      },
      {
        category: 'fixed',
        title: 'Life events',
        bullets: [
          'Investment tips and other gambles no longer show you the outcome before you choose.',
          'Honesty, loyalty and generosity now change after work and travel choices, as promised.',
          'Workplace events now happen at your very first job.',
          'Friend events are about your friends - not your mom, and not your baby.',
          'A surprise wedding can no longer cancel the wedding you already planned.',
        ],
      },
      {
        category: 'improved',
        title: 'Quick actions and shop',
        bullets: [
          'Long-press a stat ring and every option now actually raises that stat.',
          'Buying something that fails no longer also says "Purchased!".',
          'Save slots show the weeks you have played in that life.',
        ],
      },
    ],
  },
  {
    version: '2.13.0',
    date: 'September 2026',
    headline: 'A calendar that agrees with itself',
    summary:
      'The fixes you sent screenshots of, a new way to meet people, and a game that plays the same life the same way every time.',
    changes: [
      {
        category: 'fixed',
        title: 'Seasons and holidays',
        bullets: [
          'February is winter again, and every holiday lands in its real month.',
          'The season card is readable in dark mode, and every holiday has one.',
          'Each life gets its own festival calendar instead of the same one as everybody else.',
        ],
      },
      {
        category: 'fixed',
        title: 'Screens that looked wrong',
        bullets: [
          'Bank Pro no longer opens on a huge empty box.',
          'The Apps grid lost its dead space, and DeepMail has a proper icon.',
          'A meal advertises exactly what it restores, even after your seventh of the week.',
          'Tapping Buy three times shows one message, not three stacked ones.',
          'The life summary counts the years you actually lived, not your age in weeks.',
        ],
      },
      {
        category: 'new',
        title: 'Meet people without a dating app',
        bullets: [
          'The Contacts app introduces someone new from time to time.',
          'Every relationship remembers where and when it began.',
        ],
      },
      {
        category: 'improved',
        title: 'Relationships that mean something',
        bullets: [
          "A partner's income is shared week by week, the way a real household works.",
          'Close friends lift your mood as well as cost you time; neglect still drags it down.',
          'Catching up with someone you already see every week is worth a little less.',
          'Happiness is harder to push to the top, so a full life and an empty one feel different.',
        ],
      },
      {
        category: 'fixed',
        title: 'Bugs you reported',
        bullets: [
          'Mining that paid nothing, and confirm buttons that did nothing when tapped.',
          'A commitment level that could only fall, and a marriage that hid your spouse.',
          'Milestone pop-ups that replayed every time you opened the game.',
          'Cancelling Spark Premium or Verified Pro now actually asks you first.',
        ],
      },
    ],
  },
  {
    version: '2.12.0',
    date: 'September 2026',
    headline: 'Something new to come back to',
    summary:
      'Limited-time events now run in your game, with rewards you collect on the spot. They change through the year without you having to update anything.',
    changes: [
      {
        category: 'new',
        title: 'Live events on your Home screen',
        bullets: [
          'A Happening Now card shows what is running, what you have done, and what it pays.',
          'Goals are things you were probably doing anyway - hold some cash, buy a home, finish a course.',
          'Finish one and collect the reward right there on the card.',
          'Finished it but closed the app? You still have a few days to collect.',
        ],
      },
      {
        category: 'new',
        title: 'A softer landing when you come back',
        bullets: [
          'Away for a week or more? A short catch-up goal is waiting, worth 150 gems.',
          'It asks almost nothing. Your life is exactly where you left it.',
        ],
      },
      {
        category: 'improved',
        title: 'Events that fit where you are',
        bullets: [
          'New players get starter goals, not ones about owning five businesses.',
          'The card shows a countdown only in the last two days, and never lists what you missed.',
        ],
      },
    ],
  },
  {
    version: '2.11.0',
    date: 'August 2026',
    headline: 'A fairer store, and a clearer deal',
    summary:
      'Prices and offers now say exactly what you get, banking upgrades you could never buy are finally in the shop, and a few purchase bugs that could cost you are fixed.',
    changes: [
      {
        category: 'new',
        title: 'Banking upgrades you can actually buy',
        bullets: [
          'Premium Credit Card, Financial Planning, Business Banking and Private Banking are in the shop.',
          'Each one lists exactly what it does to your money.',
        ],
      },
      {
        category: 'improved',
        title: 'Redeem codes',
        bullets: [
          'Settings → Redeem Code now opens the App Store redemption sheet.',
          'Codes are issued and redeemed through Apple.',
        ],
      },
      {
        category: 'improved',
        title: 'Honest prices everywhere',
        bullets: [
          'Every price shows in your own currency, including on the death screen.',
          'A free trial is only advertised when you can actually claim one.',
        ],
      },
      {
        category: 'fixed',
        title: 'Your purchases stay yours',
        bullets: [
          'Membership no longer switches off when you open the game offline.',
          'Rewinding time can no longer wipe something you just bought.',
        ],
      },
    ],
  },
  {
    version: '2.10.0',
    date: 'August 2026',
    headline: 'Your life tells you what to do next',
    summary:
      'A new card reads your situation and points you toward what matters, the weeks ahead are visible before they land, and every screen finally agrees on what you earn.',
    changes: [
      {
        category: 'new',
        title: 'What next',
        bullets: [
          'A card on your home screen suggests one thing to do now, one soon, and one big dream.',
          'It reads your actual life - no job, low health, a bill piling up - not a generic list.',
          'Reach one and it tells you right there, instead of just quietly moving the goalposts.',
        ],
      },
      {
        category: 'new',
        title: 'See it coming',
        bullets: [
          'Graduation, a loan clearing, a baby due, a wedding booked - shown before they land.',
          'A disease that could turn fatal is flagged early enough to actually do something about it.',
        ],
      },
      {
        category: 'new',
        title: 'A deal that actually rotates',
        bullets: [
          "The shop button lights up gold when there's something worth a look.",
          'One featured item each week, with last week and next week shown so nothing feels random.',
          'The full price and what you get are shown up front - no surprises, no double-counted numbers.',
        ],
      },
      {
        category: 'fixed',
        title: 'The money you see is the money you get',
        bullets: [
          'Your salary read differently on four screens. They all show what you are paid now.',
          'That includes your raise, work boosts, life skills and DeepLife+ - not the base rate.',
          'Political office pay was showing the yearly figure per week. President said $100K/wk.',
          'Cash Flow left out luxury upkeep, pet food and subscriptions. It shows the whole bill.',
          'Owning luxury will look far more expensive. It always cost that; it was never listed.',
        ],
      },
      {
        category: 'fixed',
        title: 'A popup could lock you out of your save',
        bullets: [
          'The wedding celebration could run off screen, taking the only button that closes it.',
          'The whole game sits behind that button. Four popups had it; all four scroll now.',
        ],
      },
      {
        category: 'new',
        title: 'Your save, on your terms',
        bullets: [
          'Back your save up, and move it to a new phone with a code.',
          'Delete it whenever you like - that really deletes it, leaderboard entries included.',
          'A transfer copies rather than moves, so the old phone keeps working. We say so up front.',
        ],
      },
      {
        category: 'fixed',
        title: 'Careers and politics',
        bullets: [
          'Politician, Celebrity and Athlete were missing from the Work tab. They are back.',
          'Elite careers drew two cards for one job, at two different wages. Now one.',
          'Leaving office ends properly: scandals resolve and lobbyists go home.',
          'Losing a run at a higher office no longer wrecks the seat you already hold.',
        ],
      },
      {
        category: 'fixed',
        title: 'Loose ends',
        bullets: [
          'Prices no longer show twice on the same item.',
          'Strengthen a friendship, or remove a contact you would rather not see again.',
          'The starter guide shows on your first life instead of waiting for a new generation.',
          'A new generation no longer re-pays claimed achievements, and rigs can be sold.',
          'Your obituary counts the property you owned.',
        ],
      },
    ],
  },
  {
    version: '2.9.0',
    date: 'August 2026',
    headline: 'New faces, real conversations, nothing left locked',
    summary:
      'Rebuilt character creation, real Spark conversations, and a lot of stuck things moving again.',
    changes: [
      {
        category: 'new',
        title: 'Character creation, rebuilt',
        bullets: [
          'Your face is built from features you choose, not picked from a gallery of portraits.',
          'Every option shows your own face wearing it, so you choose by looking, not by reading.',
          'Your face ages with you instead of being swapped for a stranger at each age band.',
          "Children look like children now, and they inherit their parents' features.",
        ],
      },
      {
        category: 'new',
        title: 'Spark chats are a real conversation',
        bullets: [
          'The text box is gone. Pick a move: break the ice, compliment, joke, or flirt.',
          'Each match keeps its own rapport. Flirting opens at 25, dates at 45, going steady at 75.',
          'Ask them out for coffee, dinner or something reckless - each with its own cost and payoff.',
          'Not feeling it? Any match can become a friend instead.',
        ],
      },
      {
        category: 'fixed',
        title: 'The game could lock you out of itself',
        bullets: [
          'Buying a house or a company could take away the very app that manages it.',
          'Two life chapters asked for apps that those same chapters were the only way to unlock.',
          'Spending money no longer moves you backwards. Progress only ever goes up.',
        ],
      },
      {
        category: 'fixed',
        title: 'Your starting age no longer breaks the early game',
        bullets: [
          'Beginner luck, first-month events and the early grace period only ever worked at age 18.',
          'Week goals like "Survive 4 Weeks" were already complete before you had played a week.',
          'Chapter 1 opened two-thirds done and paid you for it. It starts at zero now.',
        ],
      },
      {
        category: 'new',
        title: 'The dark web sells gear',
        bullets: [
          'The tool shop had no way in, so 18 of the 19 street jobs sat locked behind it.',
          'Deliveries hand over the item you paid for, not the next one on the shelf.',
          'Getting scammed earns buyer standing, and listings rotate instead of freezing for weeks.',
        ],
      },
      {
        category: 'new',
        title: 'Friends, favours, and people who notice you are gone',
        bullets: [
          'Only your first Spark match could ever become a contact. Now any of them can.',
          'Network contacts can be asked for a favour: influence, a discount, heat relief, an intro.',
          'Neglecting family and friends costs happiness, and a neglected friend can drift away.',
        ],
      },
      {
        category: 'fixed',
        title: 'Money numbers that match what you are charged',
        bullets: [
          'Weekly Expenses and the Budget tab left out rent, income tax and student loan payments.',
          'The Net Worth breakdown did not add up to the Net Worth on the card. Now it does.',
          'Billions displayed as "$1500.00M", and losses printed as "$-1.2M" across the game.',
        ],
      },
      {
        category: 'fixed',
        title: 'Six more money fixes',
        bullets: [
          'A $40M save was told "Need $10,000" for a business action it had already paid for.',
          'A fast double-tap could buy a vehicle twice, or duplicate coins in a crypto swap.',
          'Savings had no way to pay into it, so the piggy bank sat at zero for a whole life.',
          'Buying out a rival added no revenue, and one achievement asked for more than the cap.',
          'Ad rewards read your wallet, not your worth - a property millionaire was offered $50.',
          'The poverty scholarship promised free education and paid respect. It covers tuition now.',
        ],
      },
      {
        category: 'fixed',
        title: 'Small things that were quietly wrong',
        bullets: [
          'Your obituary named a job you no longer held after you were voted out of office.',
          "An heir's age and the game clock disagreed from the moment they took over.",
          'Two ways of farming rewards by winding your device clock forward are closed.',
        ],
      },
      {
        category: 'improved',
        title: 'Faster to open, easier to read',
        bullets: [
          'Cold start is about six seconds quicker - the loading bar was waiting on nothing.',
          'The death screen scrolls properly, so every option is reachable on both tabs.',
          'Food, gym and housing cards show what they do to each stat, in the same colors as the HUD.',
          'Life Goals fits in a page or two instead of a dozen, and Contacts stays smooth in a long life.',
        ],
      },
    ],
  },
  {
    version: '2.8.0',
    date: 'August 2026',
    headline: 'A faster start, and a fairer economy',
    summary: 'Get into a life in two taps, keep your first year ad-free, and four money bugs are gone.',
    changes: [
      {
        category: 'improved',
        title: 'Start a life in two taps',
        bullets: [
          'Tap Play and you are in - no scenario, name, ambition or perk screens first.',
          'Want to pick all of that yourself? Custom life is still one tap away.',
        ],
      },
      {
        category: 'new',
        title: 'A guide that walks you to your first paycheck',
        bullets: [
          'One clear next step at a time: find work, live a week, get paid.',
          'It follows what you actually did, so it never asks for something twice.',
        ],
      },
      {
        category: 'improved',
        title: 'Your first year has no banner ads',
        bullets: [
          'New lives get a clean run at the game before any banner appears.',
        ],
      },
      {
        category: 'fixed',
        title: 'Four ways money behaved wrongly',
        bullets: [
          'Dark web jobs could pay out again without costing you any energy.',
          'Gym sessions and warehouse upgrades could be taken without paying.',
          'A warehouse could also pass its maximum level, or leave you below zero.',
          'Vehicle insurance never ran out - it now lasts its term and tells you.',
        ],
      },
      {
        category: 'improved',
        title: 'The pace picker is gone',
        bullets: [
          'Choosing how fast to live before you had played asked too much too early.',
          'Every life runs at the original pace again. Your saves carry over.',
        ],
      },
    ],
  },
  {
    version: '2.7.0',
    date: 'August 2026',
    headline: 'Polish & fixes',
    summary: 'Sharper stories, a working share link, and a lot of small repairs.',
    changes: [
      {
        category: 'improved',
        title: 'Sharing a life now links to the game',
        bullets: [
          'Send someone your obituary and they can actually install it.',
          'Share your life at any point from the Progress tab.',
        ],
      },
      {
        category: 'improved',
        title: 'Two stories that promised drama now follow through',
        bullets: [
          'A partner acting distant, and a suspicious message on their phone.',
          'Both used to resolve into nothing. Now the choices lead somewhere.',
        ],
      },
      {
        category: 'fixed',
        title: 'Advancing quickly could use out-of-date numbers',
        bullets: [
          'Tapping fast meant your stats wore down against a stale snapshot.',
          'A character could also keep ageing after they had already died.',
        ],
      },
    ],
  },
  {
    version: '2.6.0',
    date: 'August 2026',
    headline: 'The Economy Update',
    summary: 'Investing works, wages make sense, and money finally has consequences.',
    changes: [
      {
        category: 'new',
        title: 'Rent a place to live',
        bullets: [
          'A rental ladder from a shared room up to a penthouse lease.',
          'Your home now gives you weekly health, happiness and energy.',
          'Sleeping rough wears you down, so a roof is worth working for.',
          'Buying still beats renting - it stops the rent and keeps the benefits.',
        ],
      },
      {
        category: 'new',
        title: 'Fall behind and you lose the place',
        bullets: [
          'Four straight weeks behind on rent and your landlord evicts you.',
          'You get warned from the second week, with a countdown.',
          'Clearing what you owe resets the clock completely, every time.',
          'Eviction stops the rent but not the debt - and a shared room is always affordable.',
        ],
      },
      {
        category: 'fixed',
        title: 'Your home finally does what it says',
        bullets: [
          'Owned homes listed an energy bonus that was never actually paid.',
          'It is paid now, and owning a home helps your health as well.',
        ],
      },
      {
        category: 'fixed',
        title: 'The stock market works',
        bullets: [
          'Share prices drifted toward zero over a long life, however well you played.',
          'Prices now grow over time, and riskier stocks pay more on average.',
          'Portfolios the old behavior wiped out are restored when you load your save.',
        ],
      },
      {
        category: 'improved',
        title: 'Wages that make sense',
        bullets: [
          'Entry-level jobs paid as little as $40 a week next to a $95,000 apartment.',
          'Every career now starts at a livable wage and keeps its own ceiling.',
          'No job pays less than it did before.',
        ],
      },
      {
        category: 'improved',
        title: 'Work beats hustling',
        bullets: [
          'Street jobs paid more per week than holding down an actual career.',
          'They are now a real bridge out of unemployment, not the better plan.',
          'Your first property is a long-term goal again, not an early purchase.',
        ],
      },
      {
        category: 'improved',
        title: 'Property is an investment, not a printer',
        bullets: [
          'Rent used to repay a property in under four years.',
          'Yields are now realistic, so landlording competes with careers instead of replacing them.',
          'Renting a home costs less too - the same rate drives both.',
        ],
      },
      {
        category: 'new',
        title: 'Bills you can actually miss',
        bullets: [
          'Rent, tax and tuition you cannot cover are no longer quietly forgiven.',
          'They become an overdue balance, paid first out of next week’s income.',
          'Falling behind costs a late fee and drags your credit score.',
          'It never grows on a week you paid what you could, so you can always climb out.',
        ],
      },
      {
        category: 'new',
        title: 'Economic policy has teeth',
        bullets: [
          'Inflation runs for the first time, instead of being a number that never moved.',
          'Policies you enact now push the cost of starting and upgrading a business.',
        ],
      },
      {
        category: 'improved',
        title: 'A much smaller download',
        bullets: [
          'The app installs around 200 MB lighter.',
          'Every piece of artwork looks exactly as it did before.',
        ],
      },
      {
        category: 'fixed',
        title: 'Time, crime and consequences',
        bullets: [
          'The week counter no longer drifts out of step with the month.',
          'Getting arrested can no longer shorten a sentence you were already serving.',
          'Police fines scale with your wealth, so crime still costs something when rich.',
          'A hiccup in any weekly system can no longer swallow your whole week.',
        ],
      },
    ],
  },
  {
    version: '2.5.13',
    date: 'August 2026',
    headline: 'Fair play, and saves you can trust',
    summary: 'Your purchases stay yours, the economy plays straight, and your progress is safe.',
    changes: [
      {
        category: 'fixed',
        title: 'Purchases survive prestige',
        bullets: [
          'Remove Ads, lifetime premium, gold upgrades and unspent youth pills now carry across lives.',
          'Starting a new generation no longer resets anything you paid for.',
        ],
      },
      {
        category: 'fixed',
        title: 'A straight economy',
        bullets: [
          'Closed several ways to mint unlimited money and gems.',
          'Luxury items, hobby tournaments and staking now charge what they show.',
          'Rewards that promised a bonus but delivered nothing are wired up properly.',
        ],
      },
      {
        category: 'fixed',
        title: 'Your saves are safer',
        bullets: [
          'Fixed a recovery path that could lose a save it was meant to rescue.',
          'Older saves keep loading cleanly as the game grows.',
          'Automatic backups are more reliable.',
        ],
      },
      {
        category: 'improved',
        title: 'Honest numbers everywhere',
        bullets: [
          'Family income, property returns and business figures now match what you actually receive.',
          'Prestige bonuses that were advertised but inactive now do what the card says.',
        ],
      },
      {
        category: 'fixed',
        title: 'Events that finish',
        bullets: [
          'Event chains can no longer get stuck part-way and block later stories.',
          'Anniversaries now fire for couples who married while the week advanced.',
        ],
      },
    ],
  },
  {
    version: '2.5.10',
    date: 'July 2026',
    headline: 'DeepLife+, daily rewards and a cleaner store',
    summary: 'A proper membership, a fairer daily claim, and a store that behaves.',
    changes: [
      {
        category: 'new',
        title: 'DeepLife+ membership',
        bullets: [
          'A redesigned in-app membership screen with everything included laid out clearly.',
          'Reachable from your player card, the gem shop and the reward sheet.',
          'Terms and privacy links are right there before you subscribe.',
        ],
      },
      {
        category: 'fixed',
        title: 'A fair daily claim',
        bullets: [
          'Changing your device clock can no longer farm the daily gem reward.',
          'The claim card fits properly on every screen size.',
        ],
      },
      {
        category: 'improved',
        title: 'The store, tidied up',
        bullets: [
          'The shop loads reliably instead of hanging on an empty screen.',
          'Purchases and restores work correctly on Android.',
        ],
      },
      {
        category: 'fixed',
        title: 'Layout polish',
        bullets: [
          'Player card, upsell seals and call-to-action buttons scale correctly on small phones.',
          'The What’s New feed scrolls all the way to the end.',
        ],
      },
    ],
  },
  {
    version: '2.5.8',
    date: 'July 2026',
    headline: 'A fresh main menu and a brand-new What’s New feed',
    summary: 'A smoother first impression, and an easy way to keep up with every update.',
    changes: [
      {
        category: 'new',
        title: 'What’s New feed',
        bullets: [
          'Tap the button on the main menu any time to catch up on every update.',
          'You are reading it right now.',
        ],
      },
      {
        category: 'improved',
        title: 'Brand-new main menu',
        bullets: [
          'A cleaner, perfectly symmetric menu that loads instantly.',
          'Fresh artwork every time you open the game.',
        ],
      },
      {
        category: 'fixed',
        title: 'App-wide polish pass',
        bullets: [
          'A sweep across 20 in-game apps resolved 30 issues.',
          'Everything from small visual glitches to real gameplay bugs.',
        ],
      },
      {
        category: 'fixed',
        title: 'Cleaner fresh installs',
        bullets: [
          'New installs no longer show a stray “Unnamed Character” in your save slots.',
        ],
      },
      {
        category: 'improved',
        title: 'Rock-solid saves',
        bullets: ['Your older saves keep loading safely as the game keeps growing.'],
      },
    ],
  },
  {
    version: '2.5.7',
    date: 'July 2026',
    headline: 'The big one: new life systems, a new look, and a fairer economy',
    summary:
      'A major update touching nearly every corner of the game - new ways to live, a redesigned look, and a huge fix-and-balance sweep.',
    changes: [
      {
        category: 'new',
        title: 'More life to live',
        bullets: [
          'Ten new life-stage systems add fresh events and choices.',
          'From your first job all the way to your final years.',
        ],
      },
      {
        category: 'new',
        title: 'New ways to earn & spend',
        bullets: [
          'Go live with streaming and build an audience.',
          'Pick up subscriptions and memberships.',
          'Set savings goals and track them to the finish.',
        ],
      },
      {
        category: 'new',
        title: 'Your character has a face',
        bullets: [
          'Every character gets a real portrait that ages as you do.',
        ],
      },
      {
        category: 'new',
        title: 'Redeem codes',
        bullets: [
          'Redeem an App Store code under Settings → Redeem Code.',
        ],
      },
      {
        category: 'new',
        title: 'Reward orbs, upgraded',
        bullets: [
          'The reward orb can now fully refill Health, Happiness and Energy.',
          'Not just hand you cash.',
        ],
      },
      {
        category: 'improved',
        title: 'A unified premium look',
        bullets: [
          'One clean dark style across the menu, tabs and onboarding.',
          'Redesigned event pop-ups throughout.',
        ],
      },
      {
        category: 'improved',
        title: 'Simpler navigation',
        bullets: [
          'Four focused tabs: Home, Work, Apps and Life.',
          'Tidy sub-menus instead of a crowded bar.',
        ],
      },
      {
        category: 'improved',
        title: 'Life Ambitions & Scenarios',
        bullets: [
          'Redesigned ambition cards with a milestone timeline.',
          'Crisper, clearer starting-scenario screens.',
        ],
      },
      {
        category: 'fixed',
        title: 'The bugs you reported',
        bullets: [
          'Being unable to have kids, and duplicate partners appearing.',
          'Blank event banners and events that never fired.',
          'Terminal diseases arriving far too early.',
          'Unreachable bank actions and flat company income.',
          'Missing proposal rings, stuck dark-web jobs, and the tab bar covering buttons.',
        ],
      },
      {
        category: 'fixed',
        title: 'A fairer economy',
        bullets: [
          'Selling underwater property or vehicles no longer wipes debt for free.',
          'Closed several money exploits.',
          'Fixed a serious bug where a new game could overwrite the wrong save slot.',
        ],
      },
      {
        category: 'fixed',
        title: 'No more freezes',
        bullets: [
          'Fixed a “Next Week” soft-lock and crashes on older saves.',
          'Fixed a freeze that could happen after watching a reward ad.',
        ],
      },
      {
        category: 'fixed',
        title: 'Everyday fixes',
        bullets: [
          'Corrected money formatting, education completion and upgrade caps.',
          'Aligned the Health tab so vitals never overlap.',
        ],
      },
    ],
  },
  {
    version: '2.5.1',
    date: 'May 2026',
    headline: 'Purchases and the economy, tightened up',
    summary: 'The in-app store and your wealth, made more dependable.',
    changes: [
      {
        category: 'fixed',
        title: 'Purchases fixed',
        bullets: [
          'The in-app store now loads reliably.',
          'Smoother, more dependable checkout and restores.',
        ],
      },
      {
        category: 'improved',
        title: 'Economy rebalanced',
        bullets: [
          'Closed a batch of money exploits.',
          'Your wealth reflects real progress and the late game stays challenging.',
        ],
      },
      {
        category: 'fixed',
        title: 'Season rewards',
        bullets: [
          'Unclaimed rewards are collected automatically when a season rolls over.',
          'You never lose what you earned.',
        ],
      },
      {
        category: 'improved',
        title: 'Stability & polish',
        bullets: ['A range of fixes for a smoother, more reliable experience.'],
      },
    ],
  },
  {
    version: '1.8.7',
    date: 'Earlier',
    headline: 'A big stability and balance pass',
    summary: 'Foundational fixes to how money, health and family play.',
    changes: [
      {
        category: 'improved',
        title: 'Financial overhaul',
        bullets: [
          'Reworked bankruptcy, debt collection and loans.',
          'Rebalanced lifestyle costs for a more believable money game.',
        ],
      },
      {
        category: 'improved',
        title: 'Health & happiness',
        bullets: [
          'Overhauled the disease system.',
          'Tuned how your stats rise and fall.',
        ],
      },
      {
        category: 'improved',
        title: 'Family & poverty',
        bullets: [
          'Balanced child expenses.',
          'Added a clearer path out of poverty.',
        ],
      },
      {
        category: 'fixed',
        title: 'Crime & justice',
        bullets: ['Improved wanted levels and the jail system.'],
      },
    ],
  },
];

/** The current release version — the newest entry in the log. */
export const LATEST_VERSION: string = CHANGELOG[0]?.version ?? '';

/**
 * Work in progress, shown under the released entries.
 *
 * Only list things a player would recognise and genuinely wants, and only when
 * they are actually being built — a roadmap that never ships is worse than no
 * roadmap. Keep it short. Clear this out as each item lands in a release above.
 */
export interface UpcomingItem {
  title: string;
  bullets: string[];
}

// Empty on purpose. The one item that lived here — "Character customization,
// rebuilt" — shipped in 2.9.0, and this file's own rule is to clear an item out
// as it lands. Add the next thing here only once it is actually being built.
export const UPCOMING: UpcomingItem[] = [];
