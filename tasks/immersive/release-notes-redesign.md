# Release notes: the redesign

> **Used for v2.21.0 / store 1.10.0** (13 December 2026): the in-app entry is in `lib/config/changelog.ts`, the prose in `WHATS_NEW.md`, and the App Store / Play copy in five languages in `marketing/aso/metadata.mjs` (validated by `npm run check:aso`). The draft below is kept as the source.


Draft copy for the release that ships the immersive redesign (Stages 0-10). The owner sets the version number and store record at submission (see CLAUDE.md §9); nothing here bumps `package.json`. The redesign changes no save data: every save loads, and the save format stays where the code release that ships with it leaves it.

## App Store "What's New" (short, store copy)

> A new look for every life.
>
> - Your home is a lit place now. Next Week shows what changed the moment you press it.
> - Big moments get their own scene: a promotion, a wedding, a new baby, a new home, the end of a life and the heir who carries on.
> - Every app on your phone has been rebuilt with its own scene: the Bank's wallet, Real Estate's houses, the Garage, Spark and more.
> - New lives start better: every scenario has its own object, your Mindset changes the light on your character, and the character creator shows you at every age.
> - The store, DeepLife+ and the Legacy Pass are clearer: what you get, what it costs, nothing else.
> - Quieter and faster: fewer flashing effects, a smaller download, and everything respects Reduce Motion.

## WHATS_NEW.md block (paste above the newest entry when the version is set)

```md
## vX.Y.Z - A new look for every life (not yet released; store version and build set at submission)

**Compatibility:** every save loads; no save format change from the redesign.

- **Home:** your home is a lit stage that matches where you live; Next Week
  reacts in place (money, stats, the week) and never blocks a tap.
- **Moments:** promotion, wedding, birth, new home and achievement unlocks
  each have one scene that lights up once; death dims your home to one light,
  the family stands together, and the heir's home lights when the next life
  begins.
- **Apps:** the Bank and Bank Pro are a wallet of cards, Real Estate shows the
  houses you own with their lights on, the Garage, Luxury, Pets, Education,
  Spark, Contacts, Pulse and the rest each have their own scene; the launcher
  is a real home screen.
- **Starting a life:** each life path and challenge has its own object; locked
  perks show as silhouettes until you earn them; choosing a Mindset changes the
  light on your character; the character creator previews you from 18 to 80.
- **Store:** every item is an object with its price shown once; DeepLife+ shows
  its benefits as numbers; the Legacy Pass is a road of rewards you can see.
- **Lighter:** one accent colour, no decorative flashing or shimmer, sentence
  case everywhere, a download about 5 MB smaller, and every animation respects
  Reduce Motion.
```

## Notes for the owner
- The short store copy avoids exclamation marks and feature hype, the same rule the in-app copy follows now.
- The download size line rests on the measured shipped image payload (18.2 MB -> 12.9 MB in Stage 9, plus earlier Stage 0 savings); confirm the real IPA delta on the TestFlight build before quoting a number in the store text.
- If the generated-art batch (pets, cars, luxury, destinations) has not shipped by submission, the Apps line still holds: those apps were rebuilt in Stage 7 with their current art.
