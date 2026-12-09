import { Career } from '@/contexts/game/types';

/**
 * ── Salary scale ──────────────────────────────────────────────────────────
 *
 * Every `salary` here is WEEKLY.
 *
 * The advanced ladders in `advancedCareers.ts` are authored as annual÷52 and say
 * so (`salary: 3850, // ~$200k/yr`); these were not, and sat far below that
 * basis — a Line Cook read $40/week, $2 080 a year, beside a $95 000 studio.
 * Entry doctor to entry cook was 34:1 where reality is nearer 2:1, so the whole
 * sub-professional half of the tree was economically irrelevant.
 *
 * Rescaled by ONE rule, so the result is auditable rather than hand-tuned:
 *
 *   lifted = originalTop x (MIN_ENTRY_WEEKLY_SALARY / originalEntry)
 *   top    = max(originalTop, CEILING x (1 - e^(-lifted / CEILING)))
 *   entry  = MIN_ENTRY_WEEKLY_SALARY
 *   rungs  = each original rung mapped to its SAME relative position between the
 *            two new anchors — a linear rescale of the ladder, not evenly
 *            spaced steps. Fast food ran 50/60/64/70/85/110, so its middle
 *            rungs sit at 0.17/0.23/0.33/0.58 of the span and land on
 *            130/140/150/180 rather than on an even 24 apart. Preserving the
 *            shape keeps each ladder's own pacing — where the jumps come, and
 *            how flat the early years feel.
 *
 * Two anchors rather than a flat multiplier, because a flat one propagates each
 * ladder's internal ratio into its top: the musician ladder spans 40x, so
 * lifting its entry by multiplication put a busker's endgame in the millions.
 * And a SOFT cap rather than `min(CEILING, lifted)`, because a hard one ties
 * every steep ladder at exactly the ceiling and erases the musician's
 * "worst wage, best ceiling" design intent.
 *
 * ── Calibrating the floor ─────────────────────────────────────────────────
 *
 * The floor was FIRST set to 350 and that was too generous by roughly 3x. It
 * was chosen against a plausible real-world wage instead of against the thing
 * that actually decides difficulty: how long the first property takes. At 350 a
 * minimum-wage character bought the $95 000 studio in 5.5 years and finished
 * three game-years with $52 000 in the bank having spent nothing — which is what
 * the owner reported.
 *
 * 110 is calibrated against that goal instead, and the number is measured rather
 * than argued: `__tests__/economy/incomeScale.test.ts` prints the model and
 * fails if the relationships break. Run it after ANY change here.
 *
 * Ladders already at or above the floor — the professional tier — were
 * untouched by that rescale.
 *
 * ── 2026-08-25: what a GATE buys ──────────────────────────────────────────
 *
 * The economy audit found the ladder tops ordered backwards against their
 * entry cost. A $48,000 business degree bought a $600/wk ceiling (teacher)
 * while the free musician reached $2,120 and a reputation-30 celebrity reached
 * $4,600 — tuition was the most expensive investment in the game and bought
 * the worst ceiling, so no degree-gated ladder was ever the rational pick.
 *
 * The rule now: THE GATE SETS THE CEILING. Ungated entry work tops out below
 * anything you had to pay or qualify for (the musician keeps its outlier
 * ceiling but pays for it in tenure — see jobMarket's profile). Cheap
 * certificates ($12k police academy, $18k legal studies) clear the free
 * ladders; the $48k business degree clears the certificates; the $90k+ degrees
 * own the professional tier. Nothing was nerfed to get there — the dominated
 * ladders were raised.
 *
 * ── 2026-10-22: the rule had regressed (audit ECO-6 / ECO-8) ─────────────
 *
 * The ungated ladders were raised after 2026-08-25 and nothing re-checked the
 * gated ones, so the $90k master's bought three dead ladders: therapist and
 * vet topped at $850 (below the free chef's $805 + toll and the $600-phone
 * realtor's $985) and architect at $1,300. Military and firefighter (fitness
 * bars) sat below the free chef too, and journalist cleared it by $30. Raised:
 * therapist and vet $250 -> $1,600, architect $350 -> $2,200, journalist
 * $180 -> $1,150, military top $900, firefighter top $950. On the entry board
 * the chef ($805) dominated janitor ($200), retail ($250) and fast food ($230)
 * on ceiling with the same or a lower bar. Those three ladders were lifted to
 * $520 / $500 / $450 first, and that lifted the whole low-end economy (the
 * common personas' week-250 net worth roughly doubled), so they are back at
 * their old pay and the chef pays for its ceiling instead: a health-50 hiring
 * bar and a -2 happiness toll (jobMarket.ts, ENTRY_JOB_PROFILES).
 *
 * `lib/careers/__tests__/gateSetsTheCeiling.test.ts` now covers EVERY entry
 * here, including a same-requirements dominance check. Careers are stored BY
 * VALUE in the save, so a change to a ladder ships with a migration that
 * adopts it for known ids (v54, v57).
 */

/**
 * No career starts below this. Calibrated so the first property is a long-term
 * goal on the bottom rung (~17 years) rather than an incidental purchase.
 * Raising it makes the whole early game easier; check the income-scale model.
 */
export const MIN_ENTRY_WEEKLY_SALARY = 110;

/**
 * Asymptote for a rescaled ladder's TOP rung. Approached, never reached; marquee
 * ladders already above it — celebrity, athlete, politician — keep their own.
 */
export const TOP_WEEKLY_SALARY_CEILING = 2600;

export const INITIAL_CAREERS: Career[] = [
    {
        id: 'fast_food',
        levels: [
            { name: 'Fast Food Worker', salary: 110 },
            { name: 'Crew Member', salary: 130 },
            { name: 'Shift Leader', salary: 140 },
            { name: 'Assistant Manager', salary: 150 },
            { name: 'Restaurant Manager', salary: 180 },
            { name: 'District Manager', salary: 230 },
        ],
        level: 0,
        description: 'Flip burgers in a fast-food restaurant',
        requirements: {},
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'retail',
        levels: [
            { name: 'Retail Associate', salary: 110 },
            { name: 'Senior Associate', salary: 120 },
            { name: 'Floor Supervisor', salary: 140 },
            { name: 'Assistant Manager', salary: 165 },
            { name: 'Store Manager', salary: 205 },
            { name: 'Regional Manager', salary: 250 },
        ],
        level: 0,
        description: 'Assist customers and manage inventory in retail',
        requirements: {},
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'janitor',
        levels: [
            { name: 'Janitor', salary: 110 },
            { name: 'Senior Janitor', salary: 130 },
            { name: 'Maintenance Lead', salary: 135 },
            { name: 'Maintenance Supervisor', salary: 135 },
            { name: 'Facility Manager', salary: 165 },
            { name: 'Facilities Director', salary: 200 },
        ],
        level: 0,
        description: 'Keep buildings clean and operational',
        requirements: {},
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'teacher',
        levels: [
            { name: 'Teaching Assistant', salary: 220 },
            { name: 'Substitute Teacher', salary: 330 },
            { name: 'School Teacher', salary: 450 },
            { name: 'Senior Teacher', salary: 600 },
            { name: 'Department Head', salary: 800 },
            { name: 'Principal', salary: 1100 },
        ],
        level: 0,
        description: 'Educate the next generation',
        requirements: { education: ['business_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'nurse',
        levels: [
            { name: 'Nursing Assistant', salary: 300 },
            { name: 'LPN', salary: 400 },
            { name: 'Registered Nurse', salary: 530 },
            { name: 'Senior Nurse', salary: 700 },
            { name: 'Nurse Practitioner', salary: 940 },
            { name: 'Nurse Manager', salary: 1250 },
        ],
        level: 0,
        description: 'Provide healthcare services',
        requirements: { fitness: 40, education: ['business_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'software',
        levels: [
            { name: 'Junior Developer', salary: 1100 },
            { name: 'Developer', salary: 1400 },
            { name: 'Software Engineer', salary: 1700 },
            { name: 'Senior Engineer', salary: 2000 },
            { name: 'Lead Engineer', salary: 2400 },
            { name: 'Engineering Manager', salary: 3000 },
        ],
        level: 0,
        description: 'Develop software applications',
        // computer_science is the direct route (its catalog description has
        // always promised "Software engineering track" — until 2026-08-25 it
        // gated nothing and was a $72k trap purchase); the masters remains the
        // generalist route that also opens architect/vet/therapist.
        requirements: { items: ['computer'], education: ['masters_degree'], educationAnyOf: ['computer_science'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'doctor',
        levels: [
            { name: 'Medical Intern', salary: 1700 },
            { name: 'Resident Doctor', salary: 2200 },
            { name: 'Senior Resident', salary: 2700 },
            { name: 'Medical Doctor', salary: 3200 },
            { name: 'Senior Doctor', salary: 3800 },
            { name: 'Chief of Medicine', salary: 4800 },
        ],
        level: 0,
        description: 'Practice medicine and heal patients',
        // medical_school is the direct route: its catalog line has always said
        // "Doctor track", yet until 2026-10-21 only the PhD opened this ladder,
        // so a $150k / 180-week degree led to no doctor job at all (its one
        // other reader, surgeon, also wants 60 reputation). The PhD route stays.
        requirements: { education: ['phd'], educationAnyOf: ['medical_school'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'lawyer',
        levels: [
            { name: 'Paralegal', salary: 1400 },
            { name: 'Junior Associate', salary: 1750 },
            { name: 'Associate Lawyer', salary: 2100 },
            { name: 'Senior Associate', salary: 2600 },
            { name: 'Senior Lawyer', salary: 3100 },
            { name: 'Partner', salary: 4000 },
        ],
        level: 0,
        description: 'Practice law and represent clients',
        // law_school is the professional route (it cost $132k and gated no
        // career at all until 2026-08-25 — only the Federal Judge appointment);
        // the cheaper legal_studies+masters pairing stays valid.
        requirements: { items: ['suit'], education: ['legal_studies', 'masters_degree'], educationAnyOf: ['law_school'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'corporate',
        levels: [
            { name: 'Business Intern', salary: 1750 },
            { name: 'Analyst', salary: 2400 },
            { name: 'Senior Analyst', salary: 3000 },
            { name: 'Manager', salary: 3600 },
            { name: 'Senior Manager', salary: 4800 },
            { name: 'CEO', salary: 6000 },
        ],
        level: 0,
        description: 'Climb the corporate ladder',
        requirements: { items: ['suit', 'computer'], education: ['mba'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'police',
        levels: [
            { name: 'Police Cadet', salary: 150 },
            { name: 'Police Officer', salary: 240 },
            { name: 'Senior Officer', salary: 350 },
            { name: 'Sergeant', salary: 480 },
            { name: 'Lieutenant', salary: 660 },
            { name: 'Captain', salary: 900 },
        ],
        level: 0,
        description: 'Protect and serve the community',
        requirements: { fitness: 50, education: ['police_academy'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'legal',
        levels: [
            { name: 'Junior Legal Assistant', salary: 130 },
            { name: 'Legal Assistant', salary: 200 },
            { name: 'Senior Legal Assistant', salary: 300 },
            { name: 'Paralegal Manager', salary: 440, experienceRequired: 40, description: 'Coordinate the paralegal team' },
            { name: 'Legal Operations Lead', salary: 650, experienceRequired: 90, description: 'Run legal operations for the firm' },
            { name: 'Director of Legal Services', salary: 950, experienceRequired: 150, description: 'Head the legal support division' },
        ],
        level: 0,
        description: 'Support legal professionals',
        requirements: { items: ['smartphone', 'computer'], education: ['legal_studies'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'bank',
        levels: [
            { name: 'Bank Teller', salary: 230 },
            { name: 'Loan Officer', salary: 350 },
            { name: 'Bank Manager', salary: 510 },
            { name: 'Branch Director', salary: 720, experienceRequired: 40, description: 'Oversee an entire branch' },
            { name: 'Regional Banking Director', salary: 1000, experienceRequired: 90, description: 'Manage a region of branches' },
            { name: 'VP of Retail Banking', salary: 1350, experienceRequired: 150, description: 'Lead retail banking strategy' },
        ],
        level: 0,
        description: 'Manage banking operations',
        requirements: { items: ['smartphone', 'computer', 'suit'], education: ['business_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'accountant',
        levels: [
            { name: 'Accounting Clerk', salary: 155 },
            { name: 'Accountant', salary: 270 },
            { name: 'Senior Accountant', salary: 390 },
            { name: 'Accounting Manager', salary: 560, experienceRequired: 40, description: 'Manage the accounting team' },
            { name: 'Controller', salary: 760, experienceRequired: 90, description: 'Own the company books' },
            { name: 'Chief Accountant', salary: 1000, experienceRequired: 150, description: 'Direct all accounting operations' },
        ],
        level: 0,
        description: 'Handle financial records',
        requirements: { items: ['computer'], education: ['business_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'politician',
        levels: [
            { name: 'Campaign Volunteer', salary: 190 },
            { name: 'Field Organizer', salary: 340 },
            { name: 'Campaign Manager', salary: 560 },
            { name: 'Legislative Aide', salary: 820, experienceRequired: 52, description: 'Draft the bills someone else signs' },
            { name: 'Policy Director', salary: 1120, experienceRequired: 130, description: 'Own the platform behind the candidate' },
            { name: 'Chief of Staff', salary: 1500, experienceRequired: 220, description: 'Run the office - the name on the door is not yours' },
        ],
        level: 0,
        description: 'Work the machine behind the candidates - staff, not office',
        requirements: { reputation: 20 },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'celebrity',
        levels: [
            { name: 'Influencer', salary: 310 },
            { name: 'TV Star', salary: 700 },
            { name: 'Movie Icon', salary: 1370 },
            { name: 'A-List Celebrity', salary: 2200, experienceRequired: 40, description: 'Top billing and red carpets' },
            { name: 'Global Superstar', salary: 3300, experienceRequired: 100, description: 'Worldwide fame and sold-out tours' },
            { name: 'Entertainment Mogul', salary: 4600, experienceRequired: 170, description: 'Own studios and franchises' },
        ],
        level: 0,
        description: 'Live in the spotlight',
        requirements: { reputation: 30 },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'athlete',
        levels: [
            { name: 'Rookie', salary: 270 },
            { name: 'Pro', salary: 620 },
            { name: 'Champion', salary: 1170 },
            { name: 'All-Star', salary: 1900, experienceRequired: 40, description: 'A league-wide household name' },
            { name: 'League MVP', salary: 2900, experienceRequired: 100, description: 'The best in the game this season' },
            { name: 'Hall of Famer', salary: 4200, experienceRequired: 170, description: 'An all-time legend of the sport' },
        ],
        level: 0,
        description: 'Compete at the highest level',
        requirements: { fitness: 60 },
        progress: 0,
        applied: false,
        accepted: false,
    },
    // ─── New careers added in Phase 3 ───────────────────────────────
    {
        id: 'chef',
        levels: [
            { name: 'Line Cook', salary: 110 },
            { name: 'Sous Chef', salary: 165 },
            { name: 'Head Chef', salary: 235 },
            { name: 'Executive Chef', salary: 335 },
            { name: 'Restaurant Owner-Chef', salary: 470 },
            { name: 'Celebrity Chef', salary: 805 },
        ],
        level: 0,
        description: 'Create culinary masterpieces',
        requirements: {},
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'military',
        levels: [
            { name: 'Private', salary: 120 },
            { name: 'Corporal', salary: 180 },
            { name: 'Sergeant', salary: 270 },
            { name: 'Lieutenant', salary: 400 },
            { name: 'Captain', salary: 590 },
            { name: 'Colonel', salary: 900 },
        ],
        level: 0,
        description: 'Serve your country in the armed forces',
        requirements: { fitness: 50 },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'pilot',
        levels: [
            { name: 'Flight Student', salary: 110 },
            { name: 'Co-Pilot', salary: 330 },
            { name: 'Commercial Pilot', salary: 525 },
            { name: 'Senior Pilot', salary: 725 },
            { name: 'Captain', salary: 970 },
            { name: 'Chief Pilot', salary: 1220 },
        ],
        level: 0,
        description: 'Fly commercial aircraft around the world',
        requirements: { education: ['business_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'journalist',
        levels: [
            { name: 'Intern Reporter', salary: 180 },
            { name: 'Staff Writer', salary: 300 },
            { name: 'Senior Reporter', salary: 450 },
            { name: 'Editor', salary: 650 },
            { name: 'Managing Editor', salary: 880 },
            { name: 'Editor-in-Chief', salary: 1150 },
        ],
        level: 0,
        description: 'Report the news and uncover stories',
        requirements: { education: ['business_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'architect',
        levels: [
            { name: 'Draftsperson', salary: 350 },
            { name: 'Junior Architect', salary: 600 },
            { name: 'Architect', salary: 900 },
            { name: 'Senior Architect', salary: 1300 },
            { name: 'Principal Architect', salary: 1700 },
            { name: 'Firm Partner', salary: 2200 },
        ],
        level: 0,
        description: 'Design buildings and structures',
        requirements: { items: ['computer'], education: ['masters_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'veterinarian',
        levels: [
            { name: 'Vet Assistant', salary: 250 },
            { name: 'Vet Technician', salary: 420 },
            { name: 'Veterinarian', salary: 620 },
            { name: 'Senior Vet', salary: 850 },
            { name: 'Specialist Vet', salary: 1150 },
            { name: 'Clinic Owner', salary: 1600 },
        ],
        level: 0,
        description: 'Care for animals and treat their illnesses',
        requirements: { education: ['masters_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'musician',
        levels: [
            { name: 'Street Performer', salary: 110 },
            { name: 'Session Musician', salary: 130 },
            { name: 'Band Member', salary: 175 },
            { name: 'Solo Artist', salary: 575, experienceRequired: 40, description: 'Your own name on the poster' },
            // L4/L5 were $1,090 / $2,120 (BAL-5, swarm pass 2, 2026-12-09): a free
            // ladder with no hiring bar paid the same as a $72k software degree at
            // the same week (POOR START busker $303k vs OPTIMIZER $325k at week
            // 250). Still the best free ladder, now clearly below a degree career.
            // Stored by value in saves: v59 re-adopts it (adoptStoredCatalogueValues).
            { name: 'Recording Artist', salary: 800, experienceRequired: 100, description: 'A label, a studio, a record' },
            { name: 'Rock Star', salary: 1400, experienceRequired: 170, description: 'Arenas, and everyone knows the words' },
        ],
        level: 0,
        description: 'Make music and perform for audiences',
        requirements: {},
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'electrician',
        levels: [
            { name: 'Apprentice', salary: 110 },
            { name: 'Journeyman', salary: 190 },
            { name: 'Electrician', salary: 270 },
            { name: 'Master Electrician', salary: 385 },
            { name: 'Electrical Contractor', salary: 535 },
            { name: 'Business Owner', salary: 705 },
        ],
        level: 0,
        description: 'Install and repair electrical systems',
        requirements: {},
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'truck_driver',
        levels: [
            { name: 'Delivery Driver', salary: 110 },
            { name: 'Local Hauler', salary: 160 },
            { name: 'Long-Haul Trucker', salary: 240 },
            { name: 'Specialized Hauler', salary: 325 },
            { name: 'Fleet Supervisor', salary: 430 },
            { name: 'Fleet Manager', salary: 565 },
        ],
        level: 0,
        description: 'Transport goods across the country',
        requirements: {},
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'farmer',
        levels: [
            { name: 'Farm Hand', salary: 110 },
            { name: 'Farm Worker', salary: 160 },
            { name: 'Senior Farm Hand', salary: 225 },
            { name: 'Farm Foreman', salary: 330 },
            { name: 'Farm Manager', salary: 480 },
            { name: 'Farm Owner', salary: 790 },
        ],
        level: 0,
        description: 'Work the land and grow crops',
        requirements: {},
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'real_estate_agent',
        levels: [
            { name: 'Trainee Agent', salary: 110 },
            { name: 'Junior Agent', salary: 185 },
            { name: 'Real Estate Agent', salary: 325 },
            { name: 'Senior Agent', salary: 505 },
            { name: 'Broker', salary: 720 },
            { name: 'Agency Owner', salary: 985 },
        ],
        level: 0,
        description: 'Buy and sell properties for clients',
        requirements: { items: ['smartphone'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'therapist',
        levels: [
            { name: 'Counseling Intern', salary: 250 },
            { name: 'Licensed Counselor', salary: 380 },
            { name: 'Therapist', salary: 580 },
            { name: 'Senior Therapist', salary: 880 },
            { name: 'Clinical Director', salary: 1200 },
            { name: 'Private Practice Owner', salary: 1600 },
        ],
        level: 0,
        description: 'Help people with their mental health',
        requirements: { education: ['masters_degree'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'firefighter',
        levels: [
            { name: 'Probationary Firefighter', salary: 130 },
            { name: 'Firefighter', salary: 200 },
            { name: 'Senior Firefighter', salary: 300 },
            { name: 'Lieutenant', salary: 450 },
            { name: 'Captain', salary: 650 },
            { name: 'Fire Chief', salary: 950 },
        ],
        level: 0,
        description: 'Fight fires and save lives',
        requirements: { fitness: 55 },
        progress: 0,
        applied: false,
        accepted: false,
    },
    {
        id: 'graphic_designer',
        levels: [
            { name: 'Junior Designer', salary: 110 },
            { name: 'Graphic Designer', salary: 185 },
            { name: 'Senior Designer', salary: 295 },
            { name: 'Art Director', salary: 460 },
            { name: 'Creative Director', salary: 675 },
            { name: 'Design Studio Owner', salary: 895 },
        ],
        level: 0,
        description: 'Create visual designs and brand identities',
        requirements: { items: ['computer'] },
        progress: 0,
        applied: false,
        accepted: false,
    },
];
