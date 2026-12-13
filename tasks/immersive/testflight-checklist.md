# TestFlight device checklist: the immersive redesign

Run this on a real build before the redesign goes to review. Tick each line on each device; write the build number and the device at the top of your copy. Anything that fails goes into `tasks/todo.md` with a screenshot.

Build: ________  Date: ________

## Devices

| Device | Why |
|---|---|
| iPhone SE (2nd or 3rd gen), 375x667 | The smallest screen we support; layouts were checked at this size on web only |
| A current iPhone (6.1" or larger) | The size the art and stages were tuned for |
| A mid-range Android (e.g. Pixel 6a, Galaxy A54) | Different blur, shadow and font rendering; the share-card capture path |

## 1. First launch and onboarding (each device)

- [ ] Main menu: the room lights up after the stage lands; Play, Custom life, Save Slots and Settings all respond.
- [ ] What's New opens as a sheet, "Full notes" expands, closes cleanly.
- [ ] Custom life: the intro stage changes across the three chapters; no blank frames.
- [ ] Choose Scenario: every card shows its own object; selecting lights it; Age / Cash / Study never truncate (check "High School" and "$1,500" on SE).
- [ ] Create Character: the avatar sits on the plinth; the age scrubber changes the face; starting age stays the scenario's.
- [ ] Perks / Mindset: picking a Mindset tints the light behind your avatar; locked perks show as silhouettes.
- [ ] Start a life and land on Home with no error screen.

## 2. Core loop (current iPhone and Android)

- [ ] Home stage shows the right home tier for the save; Next Week reacts (money, stats) within about half a second and never blocks a tap.
- [ ] HUD cash never truncates (a late save with $9M+).
- [ ] Work, Life, Profile, Apps tabs: scroll the full length of each, open one sheet in each.
- [ ] Open five apps from the launcher (Bank, Stocks, Real Estate, Spark, Education); each opens, scrolls and closes.
- [ ] A promotion, a birth and an achievement unlock each show their moment once, and never twice after a relaunch.

## 3. Store and money paths (sandbox account)

- [ ] Store: each tab loads prices from the store; one primary button on Featured; Buy on a gem pack completes in sandbox and the gems land.
- [ ] Restore Purchases works on a fresh install.
- [ ] DeepLife+ paywall: plans select, the CTA starts the sandbox subscription; the numbers read +25% / 250 / 0.
- [ ] Legacy Pass: the road scrolls to your tier; Claim works; locked rewards are readable.
- [ ] Youth Pill (if owned): the sheet shows the result after use; age on Home matches.
- [ ] Offline (airplane mode): the store shows one notice, no dead buttons.

## 4. Death and the next life (current iPhone)

- [ ] The home dims to one light; the heir picker shows the family; "Continue as" starts the heir's life and the generation handover plays once.
- [ ] Prestige: points count up, the confirm step works, the sheet closes on success.
- [ ] Share card exports an image on iOS and on Android (the Android capture path is the open owner item).

## 5. Accessibility settings (each device)

- [ ] **Reduce Motion on:** no stage drift, glows appear at their end state, no count-up tweens; nothing waits on an animation to become tappable.
- [ ] **Reduce Transparency on (iOS):** sheets and the onboarding footer turn opaque; text stays legible.
- [ ] **Largest text size (Dynamic Type / Font size):** onboarding, Home, the store and one app: no clipped buttons, no overlapping text, numbers still fit their cells.
- [ ] VoiceOver / TalkBack: the scenario cards, the store rows and the Legacy Pass cells read their name and state.

## 6. 20-minute battery session (current iPhone and Android)

Full charge, brightness 50%, Low Power Mode off, sound on.

- [ ] Note battery % at start: ____
- [ ] Play continuously for 20 minutes: Next Week about every 15 seconds, visit every tab, open the store and two apps.
- [ ] Note battery % at end: ____ (expect under ~8% on a recent iPhone; flag above 10%).
- [ ] The phone is not hot to the touch; no frame drops on Home after 20 minutes.
- [ ] Leave the app on Home for 2 minutes, then background it for 1 minute: no idle animation keeps running (battery and Xcode energy gauge, if attached).

## 7. Sign-off

- [ ] Every line above ticked on its devices, or a todo filed with a screenshot.
- [ ] Crash-free for the whole session (no error screens).
- [ ] Owner signs off on the look before submitting.
