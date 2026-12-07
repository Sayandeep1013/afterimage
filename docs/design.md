# Afterimage: design spec (v1)

> A personal platform of short perception and memory games. You see or hear something briefly, it disappears, and you rebuild it from memory with analog controls; or you get a number and build it by eye. Inspired by the *genre* and mechanics of Dialed.gg (research in `research/`). Afterimage has its own name, look, typeface, palette and copy. Nothing visual or textual is copied from the reference.

Approved by the user on 2026-12-06. Decisions: the Core 4 games built in phases; Vercel + Supabase; solo + daily + challenge links; players identified by initials + device ID; the "Afterglow" visual direction; dry, deadpan copy.

Expanded on 2026-12-07 to ten games: split and trace (section 8), then the estimation games flight, dots, rod and angle ([`estimation-games.md`](estimation-games.md)). A playtest pass the same day made rod and angle "direct" (no countdown or stimulus), added look timers to dots and split, redesigned time around a lamp, made sound's wave pitch-neutral, and set one colour rule for every game.

---

## 1. Product

### Games
| Phase | Game | Stimulus | Input | Scoring |
|---|---|---|---|---|
| P1 | **color** | full-screen colour | three vertical HSB strips | CIEDE2000 → S-curve → hue-family adjustment |
| P2 | **sound** | sine tone + a pitch-neutral "playing" wave | vertical drag retunes a live tone (log scale) | distance on the ERB-rate scale (fixed span 12.7), dual Gaussian `max(10e^(−650d²), 4e^(−60d²))`: semitone ≈ 6 |
| P2 | **time** | a lamp stays lit for the target duration | press-and-hold anywhere | log-ratio Gaussian |
| P3 | **shape** | a shape at a given position, scale and rotation | one-pointer zones: move (inner), rotate (middle), scale (outer) | raster IoU^0.38 × rotation factor |
| X1 | **split** | a bar lit partway, with a look countdown | one horizontal slider | `10·e^(−(gap/12)²)` on percentage points |
| X1 | **trace** | cells light one at a time on a 4 × 4 grid | tap the cells in order, with undo | correct steps / total steps |
| X2 | **flight** | a ball's arc from a take-off ring, vanishing midair; the path so far stays | tap or drag a landing mark on the runway | `10·e^(−(gap/10)²)` on runway points |
| X2 | **dots** | a seeded dot field, with a look countdown | type a count | `10·e^(−((guess−count)/(0.35·count))²)` |
| X2 | **rod** | none (direct): a percentage prompt | drag an "I" cut along an unmarked rod | `10·e^(−(gap/9)²)` on rod points |
| X2 | **angle** | none (direct): a degree prompt | turn a ray anticlockwise around a joint | `10·e^(−(gap/25)²)` on degrees |

Each game has 5 rounds scored 0–10 (to 2 dp), for a total out of 50.

### Modes
`easy | hard | brutal`. Each game module defines its own timings, ranges and optional input timer per mode.

| Game | easy | hard | brutal |
|---|---|---|---|
| color: memorize | 5.0 s | 2.5 s | 1.5 s, plus a 4 s input timer |
| sound: tone length, range | 2.5 s, 110–1100 Hz | 1.5 s, 80–1400 Hz | 1.0 s, 55–1760 Hz, plus a 6 s input timer |
| time: duration range | 1.0–3.5 s | 0.5–6.0 s | 0.4–8.0 s |
| shape: memorize | 4.0 s (no rotation) | 2.0 s | 1.5 s, plus a 6 s input timer |
| split: look | 3.0 s, your % shown | 2.0 s | 1.2 s, plus a 5 s input timer |
| trace: cells × step | 4 × 780 ms | 5 × 600 ms | 7 × 440 ms, plus a 9 s input timer |
| flight: share of the flight shown | 62 % | 50 % (the top of the arc) | 40 %, plus a 6 s input timer |
| dots: count, look | 8–24, 1.8 s | 14–42, 1.1 s | 22–64, 0.7 s, plus an 8 s input timer |
| rod: targets, rod length | 5 % steps from 10–90 %, full rod | tenths from 8–92 %, rod 74–100 % | tenths from 4–96 %, rod 64–100 %, plus a 6 s input timer |
| angle: targets, fixed ray | 15° steps from 30–330°, pointing right | whole degrees 20–340°, rotated | whole degrees 10–350°, rotated, plus a 7 s input timer |

### Run kinds
- **solo**: a fresh server-issued seed.
- **daily**: seed = `daily:{game}:{YYYY-MM-DD}`. The date comes from timezone `DAILY_TZ` (default `UTC`). The mode is always `hard`. One attempt per device per day.
- **challenge**: a creator finishes a solo run and makes a challenge with code `[A-Z0-9]{6}`. The challenge reuses the creator's seed and mode. Anyone with `/c/{code}` plays the same targets, and every score on the challenge is listed together.

### Routes
| Route | Purpose |
|---|---|
| `/` | home: game grid, today's dailies |
| `/{game}` | intro → play → results. `?mode=` preselects a mode, `?daily=1` starts the daily |
| `/c/{code}` | challenge landing: who challenged you, their score, play, then the board |
| `/stats` | this device's history: per-game bests, averages, recent runs, daily streak |
| `/scoring` | a plain-language explanation of each scoring formula |
| `/api/session` POST | issues `{seed, token, issuedAt}` for `{game, mode, kind, code?}` |
| `/api/submit` POST | verifies the token, re-scores the picks on the server, stores the run, returns `{runId, total, roundScores, rank, total count}` |
| `/api/leaderboard` GET | `?game&mode&kind&date&code&limit` → entries |
| `/api/challenge` POST | `{runId}` → `{code}` (only the run's own device may create it) |
| `/api/challenge/{code}` GET | the challenge plus its scores |
| `/api/stats` GET | `?device=` → per-game best, average and daily dates over all of this device's runs, plus its 25 latest runs |
| `/api/og` GET | a share image for a challenge or daily result |

---

## 2. Architecture

```
src/
  app/                    Next.js App Router pages + route handlers
  games/
    types.ts              GameLogic + GameUI interfaces
    registry.ts           id → logic (server-safe) ; ui-registry.ts id → UI (client)
    color/ logic.ts       pure: targets, initial pick, score, pick validation, describe
           ui.tsx         Stimulus, Ghost, Input, Reveal, Tile, Glyph (client)
           copy.ts        round lines per band
    sound/ time/ shape/ split/ trace/ flight/ dots/ rod/ angle/
                          same shape as color/
    estimation/           shared scoring curve, seeded start, legend and reveal layout
                          for flight, dots, rod and angle
  engine/
    useRun.ts             round-loop state machine (client)
    GameScreen.tsx        renders the phases using the game's UI
  lib/
    rng.ts                string hash (xmur3) + mulberry32, seeded helpers
    color-math.ts         HSB↔RGB, RGB→Lab, CIEDE2000
    copy.ts               deterministic line picker + total-score lines
    share.ts              share text builder
    session.ts            HMAC sign/verify (server only)
    store/                Store interface; file store (dev) and Postgres store (prod)
    client/               device id + initials (localStorage), api client, audio synth
  components/             design-system primitives
supabase/migrations/      SQL schema
```

### Game module contract (`src/games/types.ts`)
- `GameLogic<T, P>` is pure, has no React, and is imported by the server too. It provides:
  - `id`, `name`, `tagline`, `intro`, `accent`, `noun`, `modes`, `modeHint(mode)`
  - `stimulusMs(target, mode)`, `inputTimerMs(mode)` (null = no limit), and `stimulusLabel`, the words under the look countdown (null hides it)
  - `targets(seed, mode, rounds)` → `T[]` (deterministic)
  - `initialPick(seed, round, target, mode)` → `P`; estimation games start it a seeded distance away from the answer
  - `parsePick(unknown)` → `P | null`
  - `score(target, pick, mode)` → number (0–10, 2 dp)
  - `describeTarget(target)`, `describePick(pick)` → short labels, e.g. `H12 S80 B64` / `440 Hz` / `2.31 s`
  - `roundLines`, and optionally `challengePrompt`
  - `direct?: boolean`: the round is a prompt shown with the controls (rod, angle). The engine skips the countdown, stimulus and afterimage and opens straight on input.
- `GameUI<T, P>` is client-only. It provides `Stimulus`, `Ghost` (the afterimage), `Input`, `Reveal`, `Tile` and `Glyph`, plus optional `ownsSubmit` (input submits itself, e.g. time's hold-and-release) and `inkFor` (black or white overlay ink on bright full-screen colour).
- The engine never branches on the game id.

### Anti-cheat and integrity
1. The client asks `/api/session` for a seed. The server returns `token = HMAC_SHA256(SESSION_SECRET, game|mode|kind|code|seed|issuedAt)`.
2. The client generates targets from the seed. The server can regenerate the same targets.
3. `/api/submit` sends the raw `picks[]`, not scores. The server:
   - verifies the token and checks that `now − issuedAt` is at least `MIN_RUN_MS` (12 s) and at most 30 min
   - checks the token hasn't already been used (unique `token_hash`)
   - parses each pick and re-scores it
   - for a daily, checks there's one run per device per date
   - stores the run
4. The server's scores are authoritative. The client display uses the same scoring code, so the two match.

### Data (Supabase Postgres, accessed only from route handlers)
- A check constraint on `runs.game` and `challenges.game` lists the ten game ids; the latest version is `0003_more_games.sql`, and a test keeps it equal to `GAME_IDS`.
- `runs`: id, game, mode, kind, seed, token_hash (unique), device_id, initials, picks jsonb, round_scores numeric[], total numeric, daily_date, challenge_code, created_at
- `challenges`: code (pk), game, mode, seed, creator_run_id, creator_initials, created_at
- The app connects with `DATABASE_URL` through Supabase's transaction pooler as `afterimage_app`, a role that can only select and insert on `runs` and `challenges` (`supabase/migrations/0002_app_role.sql`). No update, no delete, no other tables.
- Row-level security is on for both tables. anon and authenticated have no grants and no policies, so `device_id` is never exposed to other players.
- Indexes:
  - `(game, mode, kind, total desc)`
  - `(game, daily_date, total desc)`
  - `(challenge_code, total desc)`
  - `(device_id, created_at desc)`
  - a unique `(game, daily_date, device_id)` where `kind='daily'`
- Dev fallback: when `DATABASE_URL` is unset, a JSON file store in `.data/` implements the same `Store` interface.

---

## 3. Design system: "Afterglow"

**Principles**
1. The stage is black. The interface is warm-white ink at fixed opacity steps. Saturated colour comes **only** from game content and each game's accent.
   Inside a game, the accent marks the answer and white marks yours, while answering and in the reveal; every reveal labels both.
2. At the key moments, the content takes over the whole screen.
3. One sans at one weight. All numerals are mono and tabular. Hierarchy comes from scale contrast: 12px labels against 96px+ numbers.
4. **The signature move is the afterimage.** When a stimulus disappears, a complementary ghost blooms and fades over about 700 ms.
   - color: the complementary hue at low brightness, blurred
   - sound: an inverted (pitch-neutral) waveform trace
   - time: the lamp goes out, leaving a fading glow
   - shape: the complementary outline
   - split, dots, trace: a soft glow where the bar, field or grid was
   - flight: the runway glows while the path so far stays drawn
   - rod, angle: none; they are direct
5. All motion uses one house curve and a fixed set of durations. Numbers roll with blur. Bad rounds get a short "signal loss" flicker instead of a shake. Every effect has a reduced-motion variant.
6. Sound is synthesized with Web Audio and can be muted. There are no audio files.

**Tokens**
| Token | Value |
|---|---|
| `--stage` | `#000` (game), `#070707` (pages) |
| `--ink` | `#F4F3EF` |
| ink steps | 4, 8, 12, 20, 36, 56, 72, 90 % |
| `--panel` | `#111110` (cards), `#181816` (raised) |
| fonts | Geist (500) / Geist Mono (500) via `geist` |
| accents | color `#FF5A4E` · sound `#2EE6C5` · time `#8A7CFF` · shape `#F5C431` · split `#FF79B9` · trace `#72C2FF` · flight `#FFA263` · dots `#BBF777` · rod `#76F1EA` · angle `#B7A0FF` |
| radii | 999 (pill), 50 % (circle), 28 (card), 16 (tile), 10 (chip) |
| spacing | 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 |
| ease | `--ease: cubic-bezier(.2,.9,.25,1)`; `--ease-pop: cubic-bezier(.3,1.5,.5,1)` |
| durations | 90 (press) · 160 · 240 · 360 · 480 (screen) · 700 (ghost) · 1800 (count-up) |
| overlay ink on colour fields | black or white chosen by relative luminance; label 56 %, value 100 % |

**Layout**
- Mobile is full-bleed (`100dvh`). On desktop the game sits on a centred portrait stage (max 440×760) on the black page.
- Pages have a 1040px max width and a 24/32px gutter.

**Components:** Pill (primary white / ghost outline), CircleButton (64 / 52 / 40), ModeSwitch, DigitRoll, CountUp, SplitTile, Sheet, Leaderboard list, Nav, GameGlyph (own SVG glyph per game, drawn in black on the accent squircle).

## 4. Copy
- Lowercase, dry, deadpan. It teases but never insults.
- Round lines: 20 bands of 0.5 points, 2 variants each, per game. Total lines: 10 bands of 5 points, shared. The variant is picked by `hash(seed:round:score)`, so the same result always shows the same line.
- All copy is original.

## 5. Sharing
```
afterimage · color daily · dec 6
41.27/50  🟢🟢🟡🟠🟢
https://<host>/color?daily=1
```
- 🟢 ≥ 9 · 🟡 ≥ 7.5 · 🟠 ≥ 5 · 🔴 < 5
- Challenge share text: `can you remember colour better than me? 41.27/50 → https://<host>/c/ABC123`
- `/api/og` renders a 1200×630 black card: the game name, the score, and the five split tiles.

## 6. Engineering
- Next.js 16 (App Router), React 19, TypeScript 5.9, Tailwind CSS 4, Vitest, pnpm.
- **CI** (GitHub Actions): `pnpm install --frozen-lockfile`, typecheck, vitest, `next build`. Vercel builds a preview deploy for each PR.
- **Local rule:** no full builds or suites on the laptop. Run at most a single test file or one dev server, and stop it after.
- Env vars: `SESSION_SECRET`, `DATABASE_URL`, `DAILY_TZ`, `NEXT_PUBLIC_SITE_URL`.

## 7. Out of scope (v1)
Live rooms, sign-in, Pattern, Tempo, licensed-asset games, ads and payments, native apps.

## 8. Game expansion

The expansion favours games that add a distinct kind of recall, work with simple touch and keyboard controls, and can replay the same five targets on a daily or challenge link.

| Idea | Decision | Reason |
|---|---|---|
| **Split** | Built | One slider isolates proportion recall. The reveal gives immediate feedback in percentage points. |
| **Trace** | Built | The ordered trail adds spatial sequence recall and gives a tap-based option alongside the existing analog controls. |
| Tilt | Superseded by angle | Rebuilding a remembered line angle overlaps with shape's rotation control. Angle instead asks you to build a stated angle, a different task (see `estimation-games.md`). |
| Tempo | Deferred | Reproducing a beat could work well, though tapping cadence and browser audio timing need their own playtest. It sits close to sound and time on the shelf. |
| Motion | Deferred | Rebuilding a vanished dot's heading and speed adds a different visual task. Drag distance and timing across screen sizes need prototyping first. |

Split uses an unmarked horizontal bar. Cleveland and McGill's graphical-perception experiments compare proportion judgments across position, length and angle. A bar makes both the whole and the lit fraction visible, and the slider lets players rebuild that same fraction directly. The stimulus lasts 3 s, 2 s or 1.2 s. Easy shows your percentage, and brutal adds a 5 s input limit. The scoring curve gives 8.41 for a 5-point miss in any mode. [Graphical Perception, Cleveland and McGill](https://faculty.washington.edu/aragon/classes/hcde411/w13/readings/cleveland84.pdf)

Trace draws on spatial sequence recall in the Corsi literature. Afterimage uses a fixed 4 × 4 board, a whole-grid afterimage, editable recall and partial credit for each exact step. Easy shows 4 cells at 780 ms per step, hard shows 5 at 600 ms, and brutal shows 7 at 440 ms with a 9 s input limit. The reveal lines up numbered grids for the original and the attempt. [Digital Corsi task, Journal of Vision](https://pmc.ncbi.nlm.nih.gov/articles/PMC11305427/)

Both games use the same five-round loop, with results out of 50. The home grid gives each game a solo and daily entry point. Dailies use hard, challenge links replay the creator's seed and mode, and stats and leaderboards stay per game. The server regenerates and scores both targets from the existing session data. Migration `0003_more_games.sql` extends both database checks for all six new games so results and challenge links can be saved.
