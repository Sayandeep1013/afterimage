# afterimage

**See it. Lose it. Rebuild it.** A personal shelf of short memory games. Each game shows you something for a moment, takes it away, and asks for it back. Five rounds, scored out of 50.

| game | you see / hear | you rebuild it with | scored by |
|---|---|---|---|
| **color** | a colour filling the screen | three hue / saturation / brightness rails | CIEDE2000 → S-curve |
| **sound** | a pure tone | a vertical drag that retunes a live tone | ERB-rate pitch distance |
| **time** | a ring sweeping for some duration | press and hold | log-ratio error |
| **shape** | a shape at some position, size and angle | direct manipulation (move / rotate / scale) | raster overlap (IoU) × rotation |

Every game has easy / hard / brutal modes, plus:
- a **daily**: everyone gets the same five targets, one attempt
- **challenge links**: `/c/ABC123` replays your exact targets for a friend
- **boards** with 3-letter initials
- per-device **stats**

No accounts: you get a random device id plus optional initials.

Design and decisions: [`docs/design.md`](docs/design.md). The genre research behind it (Dialed.gg teardown) is kept locally in `research/` and isn't committed.

## Stack
- Next.js 16 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Geist / Geist Mono
- Supabase Postgres in production, accessed **only** from route handlers using the service-role key
- A JSON file store (`.data/store.json`) when Supabase isn't configured, so local dev needs nothing external
- Vitest for the pure scoring and session logic

## How a run stays honest
1. `POST /api/session` returns a seed and an HMAC-signed token.
2. The browser derives the five targets from the seed and plays the run.
3. `POST /api/submit` sends the **raw picks**. The server:
   - verifies the token, run duration and one-time use
   - regenerates the targets from the seed
   - **re-scores every pick** with the same game logic the browser used

## Run it
```bash
pnpm install
cp .env.example .env.local   # set SESSION_SECRET; leave Supabase empty for the file store
pnpm dev
```

## Deploy (Vercel + Supabase)
1. Create a Supabase project and run `supabase/migrations/0001_init.sql` (SQL editor or `supabase db push`).
2. Import the repo in Vercel and set these env vars:
   - `SESSION_SECRET` (long random)
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `DAILY_TZ` (e.g. `UTC` or `Asia/Kolkata`)
   - `NEXT_PUBLIC_SITE_URL`
3. Push. CI (GitHub Actions) runs typecheck, tests and a build. Vercel builds a preview for every PR.

## Layout
```
src/games/<id>/logic.ts   pure game rules: targets, scoring, validation (server + client)
src/games/<id>/ui.tsx     stimulus / ghost / input / reveal / tile components
src/engine/               the shared round loop (useRun) and GameScreen
src/lib/                  rng, colour maths, copy, share text, session signing, store
src/app/                  pages + API route handlers
supabase/migrations/      schema
```
To add a game, implement `GameLogic` + `GameUI` from `src/games/types.ts` and register it.
