# Poker Coach — learn Texas Hold'em

A mobile-first Progressive Web App that teaches complete beginners to play
No-Limit Texas Hold'em. **Play money only**, no ads, no accounts, no backend.
Works offline and installs on Android and iPhone. English and Hebrew (RTL).

## Features

- **Full NL Hold'em engine**: 2–9 players, button rotation, heads-up blind rules,
  min-raise rules, incomplete all-in raises, side pots, split pots with odd chips,
  correct hand evaluator (wheel straights, kickers).
- **Game modes**: Cash game (fixed 5/10 blinds, 100 BB stacks, rebuy) and
  Tournament / Sit & Go (rising blinds every N hands, finishing places).
- **AI opponents** in three difficulties (Beginner / Intermediate / Advanced),
  each bot with its own name, avatar and style (tight, loose, aggressive, passive).
- **Learning path**: 7 stages (lesson cards + quiz), stars, unlocks the next stage
  and harder opponents.
- **Learning tools** (all toggleable): hand strength in words, outs and odds,
  pot odds, a Hint button (or auto-hints), post-hand summary with feedback on
  every decision, mistake tracking, "Why did the bot do that?".
- Lessons library, searchable glossary, stats, settings (language, sounds,
  animation speed, 2- or 4-color cards).

## Run it

Requirements: [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev        # development server at http://localhost:5173
npm test           # unit tests + simulations (≈20 s)
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build at http://localhost:4173
```

To try it on your phone during development, run `npm run dev -- --host` and open
the "Network" URL shown in the terminal (phone and computer on the same Wi-Fi).
Offline mode and installation need the production build (`build` + `preview`, or a deploy).

## Deploy for free

`npm run build` produces a static `dist/` folder. All paths are relative, so it
works at a domain root or in a sub-folder. Any static host works; three free options:

**GitHub Pages (automatic, included):**
1. Push this project to a GitHub repository (branch `main`).
2. In the repository: *Settings → Pages → Build and deployment → Source: GitHub Actions*.
3. Every push to `main` runs `.github/workflows/deploy.yml` (tests, build, deploy).
   The URL is shown in the workflow run, e.g. `https://<user>.github.io/<repo>/`.

**Netlify:** either drag the `dist/` folder onto <https://app.netlify.com/drop>,
or connect the repository with build command `npm run build` and publish directory `dist`.

**Vercel:** import the repository at <https://vercel.com/new>. It detects Vite;
build command `npm run build`, output directory `dist`.

HTTPS is required for installation and offline use; all three hosts provide it.

## Install on a phone

- **Android (Chrome):** open the site, then tap *Install app* in the banner or
  the ⋮ menu → *Add to Home screen* / *Install app*.
- **iPhone / iPad (Safari):** open the site, tap the Share button → *Add to Home Screen*.

Open it once while online; after that it works fully offline (all files are
cached by the service worker). Progress, stats, settings and the current game
are saved on the device (localStorage).

## Architecture

```
src/
  engine/            Pure game logic — no DOM, no React. Fully unit-tested.
    cards.ts           Card encoding (0–51), parsing ("As Kd")
    rng.ts             Seedable RNG + Fisher–Yates shuffle
    evaluator.ts       Best-5-of-7 hand evaluator, kickers, ties
    pots.ts            Main/side pot construction, split pots, odd chips
    positions.ts       UTG / MP / HJ / CO / BTN / SB / BB labels
    game.ts            The betting state machine (blinds, turn order, raises,
                       all-ins, streets, showdown, eliminations, blind levels)
    odds.ts            Outs, equity (Monte Carlo), pot odds, preflop strength
  ai/
    analysis.ts        Turns a game state into numbers (equity, pot odds, position…)
    bots.ts            Bot roster, styles, Beginner/Intermediate/Advanced logic,
                       each action with a reason for "Why did the bot do that?"
  coach/hints.ts       Hint suggestions and grading of the player's decisions
  learn/path.ts        Unlock rules, stars, generated quiz questions
  i18n/                ALL texts: en.ts (reference) and he.ts (Hebrew, RTL):
                       UI strings, lessons, quizzes, glossary, hand names
  state.tsx            Settings / progress / stats / saved game (React context)
  storage.ts           localStorage wrapper (every call in try/catch)
  ui/
    router.ts          Hash router (#/table, #/lesson/3 …) — works on any static host
    sound.ts           Synthesized sound effects (Web Audio, no files)
    components/        Cards, table felt, action bar, coach panel, hand summary
    screens/           Home, Setup, Table, Learning path, Lesson, Quiz, Library,
                       Glossary, Stats, Settings
tests/                 Vitest: evaluator, pots, betting rules, coach, content,
                       and large random simulations
scripts/
  sw-template.js       Service worker; vite.config.ts fills in the precache list
  make-icons.mjs       Renders the PNG app icons from public/icons/icon.svg
public/                manifest.webmanifest, icons
```

The UI never changes game state directly: it calls `startHand`, `legalActions`
and `applyAction` from the engine, which return new immutable states. This keeps
the rules testable and the whole game JSON-serialisable (saved after every action).

### Tests

`npm test` runs 68 tests, including:

- hand rankings, kickers, the wheel, 7-card best-hand selection, ties;
- side pots with several all-ins, folded chips, odd-chip split rules;
- turn order preflop/postflop (also heads-up), BB option, min-raise rules,
  short all-ins that do / don't re-open betting, uncalled-bet refunds;
- **~16,000 simulated hands** (random legal actions and bot-vs-bot, 2–9 players,
  tiny uneven stacks) checking after *every action* that the total number of
  chips never changes, no stack goes negative, no card is dealt twice and every
  pot is paid out exactly; 30 full tournaments that must end with one winner
  and places 1..N.

### Rules notes

- Moving button: the button always moves to the next player with chips
  (no dead button) — simpler for beginners.
- A short big blind is all-in for what it has; others still call the full big blind.
- Several short all-ins that together add up to a full raise re-open the
  betting (TDA-style); a single short all-in does not.

## Editing texts and lessons

Everything the user reads is in `src/i18n/en.ts` and `src/i18n/he.ts`.
Lesson cards support `**bold**`, line breaks and `• ` bullet lines, plus card
examples written like `'As Kd'`. TypeScript checks that `he.ts` has every UI key
of `en.ts`, and a test checks that lessons and quizzes match between languages.

## Regenerating icons

Edit `public/icons/icon.svg`, then run `node scripts/make-icons.mjs`
(needs the `playwright` package and its Chromium).

## Copyright

© 2026 Nir Amar. All rights reserved. Poker Coach's name, logo, design, lessons, content and code may not be copied or reused without written permission. See [LICENSE](LICENSE).
