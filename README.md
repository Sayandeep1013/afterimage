<div align="center">

<img src="public/icon.svg" width="72" alt="afterimage logo: a red disc with a cyan ghost behind it" />

# afterimage

**see it. lose it. rebuild it.**

Ten short games about perception and memory.<br/>
Rebuild something from a glimpse, predict what happens next, or place a mark by eye.

[**Play it live →**](https://afterimage.nofilterr.in)

[![CI](https://github.com/Sayandeep1013/afterimage/actions/workflows/ci.yml/badge.svg)](https://github.com/Sayandeep1013/afterimage/actions/workflows/ci.yml)
![Next.js 16](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Tailwind CSS 4](https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss&logoColor=white)
![Supabase Postgres](https://img.shields.io/badge/Supabase-Postgres-3ecf8e?logo=supabase&logoColor=white)
![Vercel](https://img.shields.io/badge/deployed_on-Vercel-000000?logo=vercel&logoColor=white)

</div>

<br/>

![The afterimage home page: the nav lists all ten games, above "see it. lose it. rebuild it." in large type on a black page](docs/images/home.png)

## What it is

afterimage is a personal game shelf in the genre of [Dialed.gg](https://dialed.gg). Each game makes one perceptual judgment the whole challenge. Every run is five rounds, each scored 0 to 10, for a total out of 50.

It is a separate project with its own name, visual design, typeface, palette, sounds and copy. None of the reference site's assets or text are used.

- **Thirteen games** across recall, prediction and estimation, each with easy, hard and brutal modes.
- **A daily section:** everyone gets the same five targets per game each day, one attempt per device. Open it from the nav or the home page, pick the games you want and play them back to back. Your streak, today's results and daily totals come from the database.
- **An Android app** for Google Play: a Capacitor shell around the live site, built in CI ([`docs/android.md`](docs/android.md)).
- **Challenge links:** finish a run, send `/c/ABC123`, and your friend plays your exact targets. Every score on that link shares one board.
- **Leaderboards** for each game and mode, the daily, and each challenge, signed with 1 to 3 initials.
- **Stats** for your device: best and average per game, daily streak, recent runs.
- **No accounts.** The browser keeps a random device id and your initials, nothing else.
- **Optional ads on the website** (Google AdSense), off by default. They never show during a run, and never in the app ([`docs/ads.md`](docs/ads.md)).

![The ten game cards, each with its own accent colour, glyph, one-line pitch, and play and daily buttons. Hovering the color card makes a cyan afterimage glow behind its red disc.](docs/images/home-grid.png)

## The games

Most rounds move from a countdown to the cue, with a timer showing how long it stays, then a short complementary-coloured afterimage, your attempt and a reveal. Rod and angle are prompts rather than memory tests, so their rounds open straight on the number and the controls.

One rule holds in every reveal: the **answer is green and dashed**, **your mark is solid**, green if you hit it and red if you didn't, and the stretch between them is shaded red. Every mark carries a written label ("answer", "you"), so nobody has to work out which line is which. While you answer, your mark is white.

### color

A colour fills the screen for five seconds (2.5 on hard, 1.5 on brutal). You rebuild it on three strips for hue, saturation and brightness. The reveal puts your colour as a disc on top of the original, with both values.

![color: the target colour, the three hue/saturation/brightness strips, and the reveal scoring 9.61](docs/images/color.png)

### sound

You hear a pure tone. The wave on screen only shows that something is playing; it looks the same at every pitch, so you have to listen. Then you drag up or down (or use the step and play buttons) to retune a live tone until it sounds the same. The reveal plays both back and tells you how many semitones off you were.

![sound: the pitch-neutral wave while the tone plays, retuning with the step and play buttons, and the reveal comparing 493 Hz with 576 Hz](docs/images/sound.png)

### time

A light stays on for some duration between 0.4 and 8 seconds, then goes out. You press and hold anywhere (or hold space) to keep it on for what feels like the same length of time. The reveal replays both durations as bars on one timeline.

![time: the light on, holding with the counter at 0.68 s, and the reveal comparing 1.07 s with 0.87 s for a score of 6.05](docs/images/time.png)

### shape

A shape appears at some position, size and angle. You drag it back into place: the body moves it, the area around it resizes, and on hard and brutal you also rotate it.

![shape: a four-pointed spark shown briefly, the spark to be moved into place, and the reveal with the original drawn dashed](docs/images/shape.png)

### split

A bar lights up partway along, with a countdown showing how long you have to look. Once it fades, light the same share of a new bar. The new bar is a different length and sits somewhere else, so holding a finger on the lit edge gives nothing away. On hard and brutal it may stand upright, and on brutal it may fill from the far end. The reveal draws both bars at the same size and shows the gap in percentage points.

![split: the lit bar with its countdown, rebuilding it at 35%, and the reveal comparing 38% with 35% for 9.39](docs/images/split.png)

### trace

Cells light up one at a time on a 4 × 4 grid. Tap them back in order; your taps show as white numbered cells, and you can undo a step before you lock it in. Each cell recalled at the right step earns partial credit. The reveal puts the original and your trail side by side, with right steps in blue and wrong ones in white.

![trace: one cell of the trail lit, four cells tapped back as white numbered cells, and the reveal showing 2 of 4 steps in the right place for 5.00](docs/images/trace.png)

### flight

A ball takes off from a ring on the left and flies right across a runway, drawing its path behind it, then vanishes midair (earlier on harder modes). The take-off point and the path so far stay on screen while you tap or drag along the runway to mark where it would land. The reveal draws the rest of the flight dashed and labels the real landing and yours.

![flight: the ball in flight, marking a landing under the vanished ball's path, and the reveal comparing a landing at 59% with 61% for 9.61](docs/images/flight.png)

### dots

A field of dots flashes on screen, with a countdown showing how long you have to count, and disappears. Type how many you think you saw. The reveal brings the field back next to the actual count, your guess and the difference.

![dots: the dot field with its countdown, typing a guess of 20, and the reveal: 16 dots, 4 off, 6.00](docs/images/dots.png)

### rod

Given a percentage such as 22.5%, drag an "I"-shaped cut along an unmarked rod, marked only 0% and 100% at its ends. The part from the left end to the cut lights up as you go. Arrow keys move the cut by a tenth of a point (Shift for a whole point). The reveal draws the target cut and yours on the same rod, labelled.

![rod: the 90% prompt over the rod, the cut dragged near the right end, and the reveal comparing 90% with 93% for 8.95](docs/images/rod.png)

### angle

Draw the requested angle by turning your white ray anticlockwise from a fixed one, as in maths: on easy the fixed ray points right and 90° points straight up. A small arrow at the joint shows the direction, and the shaded sweep tells a 270° turn apart from the 90° gap between the same rays. Harder modes rotate the fixed ray. The reveal overlays the target ray and yours, labelled, with a key.

![angle: the 225° prompt with the starting ray, the white ray turned near 225°, and the reveal comparing 225° with 234° for 8.78](docs/images/angle.png)

### spot

A dot flashes inside a frame. Tap where it was. The frame comes back a different size and in a different place (on hard and brutal, a different shape too), so what you remember is where the dot sat inside the frame, not where it was on the screen.

### size

A circle (or, on hard and brutal, a square) flashes up. It comes back centred somewhere else; drag out from its centre until it is the size you saw. Sizes are compared as a ratio, so 10% too big costs the same as 10% too small.

### tempo

A click track plays a few beats and stops (eight on easy with a pulse to watch, four on brutal, sound only). Tap the pad, or the space bar, at the same speed: at least four taps. Your tempo comes from the median gap between taps, so one stray tap doesn't sink you.

[Research and detailed plans for the four estimation games](docs/estimation-games.md)

## Results, sharing and challenges

<img src="docs/images/results.png" width="300" align="right" alt="A results screen: 44.64 out of 50, five colour tiles with their round scores, share and challenge buttons, and the board" />

After round five you get your total, a line about how it went, one tile per round, and your place on the board.

**Share** copies a short spoiler-free summary:

```
afterimage · color daily · dec 6
41.27/50  🟢🟢🟡🟠🟢
https://afterimage.nofilterr.in/color?daily=1
```

**Challenge a friend** creates a link that replays your exact five targets. The link has its own share image (rendered by `/api/og`) and its own board.

<br clear="right"/>

## How scoring works

Each game compares what you gave with the original and turns the gap into a score from 0 to 10, to two decimals. The [`/scoring`](https://afterimage.nofilterr.in/scoring) page explains each one in plain language.

| game | distance | score |
|---|---|---|
| color | CIEDE2000 ΔE in CIELAB, the standard measure of how different two colours look | `10 / (1 + (ΔE / 25.25)^1.55)`, nudged up for the right hue family and down for the wrong one |
| sound | distance in semitones, the same at every pitch | `10·e^(−(st / 5.73)^0.8)`: at 440 Hz about 8.9 for 10 Hz off, 8.2 for 20 Hz, 6.6 for 50 Hz, 5.0 for 100 Hz |
| time | `\|ln(yours / target)\|`, so 0.2 s matters more on a 1 s target than on a 5 s one | `10·e^(−k·error²)`, with k = 12, 16 or 20 by mode |
| shape | overlap of the two shapes on the same grid (intersection over union) | `10 · IoU^0.38 · (1 − ½ · rotation error)`, with rotation compared modulo the shape's symmetry |
| split | absolute fill difference in percentage points | `10 · e^(−(gap / 12)²)` |
| trace | fraction of cells recalled at the right step | `10 · correct steps / total steps` |
| flight | landing error as percentage points of the runway | `10 · e^(−(gap / 10)²)` |
| dots | count error relative to the actual count | `10 · e^(−((guess − count) / (0.35 · count))²)` |
| rod | mark error as percentage points of the rod | `10 · e^(−(gap / 9)²)` |
| angle | difference in anticlockwise sweep degrees | `10 · e^(−(gap / 25)²)` |
| spot | distance inside the frame, in percentage points of its sides | `10 · e^(−(gap / 11)²)` |
| size | `\|ln(yours / original)\|` | `10·e^(−16·error²)` |
| tempo | `\|ln(yours / original)\|`, tempo from the median tap gap | `10·e^(−45·error²)` |

### Why the board can be trusted

The browser never sends a score. It sends what you picked, and the server works out the score itself.

1. `POST /api/session` returns a random seed and an HMAC-signed token.
2. The browser derives the five targets from the seed and plays the run.
3. `POST /api/submit` sends the raw picks. The server checks the token's signature, that the run took at least 12 seconds and at most 30 minutes, and that the token has not been used before. Then it regenerates the targets from the seed and scores every pick with the same game code the browser used.
4. A daily accepts one run per device per game per day, enforced by a unique index in the database. `GET /api/daily` works out streaks and daily totals from those stored runs, so they can't drift from the scores.

## Design

The look is called "Afterglow". The page is black, the interface is warm white text at fixed opacity steps, and strong colour only ever comes from the game itself and each game's accent. Numbers are set in Geist Mono at large sizes; everything else is Geist at one weight.

The signature move gives the project its name. When a stimulus disappears, its complementary colour blooms and fades for 700 ms, like the afterimage your eye produces after staring at something bright. A bad round gets a short "signal loss" flicker instead of a shake. Every animation has a reduced-motion version, and all sound is synthesised with the Web Audio API and can be muted.

The copy is lowercase and deadpan. Each game has 20 score bands with at least two lines each, and the line is picked by a hash of the seed, round and score, so the same result always gets the same line.

The full spec, including design tokens, is in [`docs/design.md`](docs/design.md).

## Tech stack

| layer | choice |
|---|---|
| framework | Next.js 16 (App Router) with React 19 and TypeScript in strict mode |
| styling | Tailwind CSS 4, Geist and Geist Mono through the `geist` package |
| database | Supabase Postgres, reached from route handlers through the `postgres` driver |
| hosting | Vercel, functions in Mumbai (`bom1`) next to the database |
| tests | Vitest for every game's targets and scoring, sessions, dailies, share-image parameters, the file store and its stats, and the migration's game list |
| CI | GitHub Actions: install, `next typegen`, typecheck, tests, build; a second workflow builds the Android APK and Play bundle |
| Android | Capacitor 8 shell around the live site ([`docs/android.md`](docs/android.md)) |
| ads | Google AdSense on the website only, off unless `NEXT_PUBLIC_ADS` is set; a `mock` mode for local checks ([`docs/ads.md`](docs/ads.md)) |

The app only talks to the database from server route handlers, as a dedicated role called `afterimage_app` that can read and insert runs and challenges and do nothing else ([`0002_app_role.sql`](supabase/migrations/0002_app_role.sql)). Row-level security is on, and the public `anon` and `authenticated` roles have no access at all.

Without `DATABASE_URL`, the app falls back to a JSON file in `.data/`, so local development needs no database.

## Run it locally

You need Node 22 or later and pnpm.

```bash
pnpm install
cp .env.example .env.local   # set SESSION_SECRET; leave DATABASE_URL empty to use the file store
pnpm dev                     # http://localhost:3000
```

```bash
pnpm test        # vitest
pnpm typecheck   # tsc --noEmit (run `pnpm exec next typegen` first)
pnpm build
```

## Deploy your own

1. **Database.** Create a Supabase project and run the files in [`supabase/migrations/`](supabase/migrations) in order. On an existing database, apply pending migrations before deploying the new game routes. For a new database, give the app role a password.
   ```sql
   alter role afterimage_app with login password '<long random string>';
   ```
2. **Vercel.** Import the repository and set these environment variables:

   | variable | value |
   |---|---|
   | `SESSION_SECRET` | a long random string; it signs game sessions |
   | `DATABASE_URL` | `postgresql://afterimage_app.<project-ref>:<password>@<pooler-host>:6543/postgres`, using the transaction pooler host from Supabase's Connect panel |
   | `DAILY_TZ` | the time zone in which the daily resets, e.g. `UTC` or `Asia/Kolkata` |
   | `NEXT_PUBLIC_SITE_URL` | optional; defaults to the Vercel production URL |

3. **Push.** CI runs on every push and pull request. Vercel deploys `main` to production and builds a preview for each pull request.
4. **Domain (optional).** Add your domain under the Vercel project's Domains settings, then create the DNS record Vercel shows. For a subdomain that is a CNAME, for example `afterimage` → the `*.vercel-dns-*.com` target Vercel gives you. HTTPS is issued automatically once it resolves.

## Project layout

```
src/
  games/<id>/logic.ts    pure rules: targets from a seed, scoring, pick validation (server and browser)
  games/<id>/ui.tsx      the stimulus, afterimage, input, reveal and tile components
  games/<id>/copy.ts     the round lines for each score band
  games/estimation/      shared pieces for flight, dots, rod and angle (scoring curve, legend, reveal layout)
  engine/                the shared round loop (useRun) and the game screen
  lib/                   seeded RNG, colour maths, copy picker, share text, session signing
  lib/store/             the Store interface, Postgres store and file store
  app/                   pages, API route handlers and the share image
supabase/migrations/     database schema and the app role
docs/design.md           the full design spec
```

To add a game, add its ID to `GAME_IDS`, implement `GameLogic` and `GameUI` (set `direct: true` for a prompt-and-answer game with no stimulus), and register them in `src/games/registry.ts` and `src/games/ui-registry.ts`. Add a scoring explanation and a database migration that extends the game checks on both `runs` and `challenges`. The shared engine handles the round loop.

## Credits

The idea of short perception games with a reveal and a shareable score comes from [Dialed.gg](https://dialed.gg). afterimage is an independent personal project and is not affiliated with it.
