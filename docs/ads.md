# Ads (website)

The website can show Google AdSense ads. The Android app never does: AdSense ads inside a
WebView break Google's policy, so the app would need AdMob, which isn't built yet. The page
checks `window.Capacitor` and turns ads off inside the app.

Ads are **off** unless `NEXT_PUBLIC_ADS` says otherwise. Values are read at build time, so a
change needs a redeploy.

| `NEXT_PUBLIC_ADS` | what happens |
|---|---|
| `off` (default) | no ads, no ad code runs, the privacy page says "no ads" |
| `mock` | labelled stand-in boxes, a fake ad break and a fake consent message. No network calls. For checking placements locally |
| `live` | real AdSense. Needs `NEXT_PUBLIC_ADSENSE_CLIENT`; without it, `live` falls back to `off` |

## The rules the code keeps

1. **No ads during a run.** From "play" until the results screen, no ad shows, loads or
   refreshes, and the AdSense tag itself waits until no run is in progress. The games measure
   perception and timing: a moving ad or a busy main thread would change scores. GameScreen
   reports play through `setPlaying()` in `src/lib/ads/client.ts`.
2. **Space is reserved.** Every slot has a fixed size from the first render, so nothing jumps
   when an ad arrives. The footer bar's space stays reserved for the whole visit, so the game
   stage never resizes when a run starts.
3. **Ad breaks only between runs, and rarely** (`BREAK_RULES` in `src/lib/ads/config.ts`):
   - free play / challenges: on "again", once every 3 finished runs
   - daily queue: once per day, when moving on from the 2nd game or later
   - never two breaks within 2 minutes (Google also caps them with `data-ad-frequency-hint`)
   - if the tag is blocked or Google has no ad, the player goes straight on
4. **Rewarded ads are not used.** Everything a reward could give (retries, dailies, scores)
   would undo the anti-cheat and the fairness of the boards.

## Placements

| placement | where | size (mobile / desktop) | file |
|---|---|---|---|
| `results` | results screen, after the board, 2.6 s after it opens | 300×250 | `src/engine/GameScreen.tsx` |
| `home` | home page, below the game grid | 300×250 / 728×90 | `src/app/page.tsx` |
| `page` | daily page below the hub, stats between the grid and "recent", scoring after the 4th game and at the end | 300×250 / 728×90 | `src/app/daily/page.tsx`, `src/components/StatsView.tsx`, `src/app/scoring/page.tsx` |
| `footer` | sticky bar along the bottom, closable for the visit | – / 728×90, only on screens at least 1024 × 900 | `src/components/ads/AdFooter.tsx` |
| ad break | full screen between runs (H5 Games Ads, `adBreak({type:"next"})`) | full screen | `src/lib/ads/client.ts`, `src/components/DailyQueue.tsx` |

No ads: during a run, on the intro screen, inside the daily popup, on a challenge link before
the friend's run, or in the app.

## Checking placements locally

```bash
# .env.local
NEXT_PUBLIC_ADS=mock
```

Then `pnpm dev` and open the pages. Grey boxes show each slot at its real size ("reserved,
waiting" until it would load, then striped "filled (mock)"). Play three free-play runs and
press "again" to see the mock ad break. `/?consent` opens the mock consent message, as does
"privacy choices" in the home footer or on `/privacy`.

## Going live

1. **AdSense account** (done 2026-12-11). The account is nofilterr.agency@gmail.com, publisher
   `pub-9215848662981918`, first created through AdMob, with AdSense for websites added on top.
   AdSense only takes top-level domains, so the site is registered as **`nofilterr.in`**;
   approval covers its subdomains, including `afterimage.nofilterr.in`.
   - Ownership is verified with `https://nofilterr.in/ads.txt`, which lives in the studio
     site's repo (`Sayandeep1013/N0-filtr`, `public/ads.txt`). That file shows no ads.
     **nofilterr.in itself never shows ads**: only pages that load the AdSense tag can, and
     only this app loads it.
   - This app's own `/ads.txt` (served when `NEXT_PUBLIC_ADS=live`) repeats the same line for
     the subdomain.
   - Deploy with `NEXT_PUBLIC_ADS=live` and
     `NEXT_PUBLIC_ADSENSE_CLIENT=ca-pub-9215848662981918` once the site is approved (no slot
     ids yet is fine; only the tag loads).
2. **H5 Games Ads.** In AdSense, apply for H5 Games Ads (the ad breaks) for the same site.
   Until it's approved, `adBreak` simply shows nothing and the game carries on.
3. **Consent message.** AdSense → Privacy & messaging: create the European regulations
   message (EEA, UK, Switzerland) and the US state regulations message, and publish both. They
   are served by the same AdSense tag; no code change. The "privacy choices" link reopens them.
4. **Ad units.** AdSense → Ads → By ad unit → Display ads: make one unit per placement
   (`results`, `home`, `page`, `footer`) as a *fixed size* unit, then put their ids in
   `NEXT_PUBLIC_AD_SLOT_*`. A placement without an id shows nothing.
5. **Vercel.** Add the variables in Project → Settings → Environment Variables (Production),
   redeploy, and check `/ads.txt`, `/privacy` (it switches to the ads text by itself) and one
   results screen. `NEXT_PUBLIC_ADS_TEST=1` marks requests as test traffic for a preview
   deploy; never set it in production.

Don't click your own ads, and don't ask anyone to: AdSense closes accounts for it.
