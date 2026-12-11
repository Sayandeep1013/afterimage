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
   - Ownership verified and review requested on 2026-12-11. The site reads "Getting ready"
     until Google approves it (days to a few weeks). Until then slots come back unfilled and
     hide themselves (`data-ad-status="unfilled"`); nothing is earned.
2. **H5 Games Ads.** The ad breaks only serve once Google enables H5 Games Ads (the Ad
   Placement API) for the account. It needs an approved AdSense account first, then an
   application at `https://adsense.google.com/start/h5-beta/`, signed in as the agency
   account. Until then `adBreak` shows nothing and the game carries on after at most 2.5 s.
3. **Consent messages** (done 2026-12-11). AdSense → Privacy & messaging: "Afterimage –
   European regulations" (Consent, Do not consent and Manage options buttons; 198 common ad
   partners) and "Afterimage – US states" (opt-out link), both published for nofilterr.in with
   site name Afterimage, privacy policy `https://afterimage.nofilterr.in/privacy` and the logo.
   They come with the AdSense tag; no code change. "Privacy choices" reopens the European one;
   it only appears where Google's consent tool loaded (EEA, UK, Switzerland), since elsewhere
   there is nothing to reopen. US state visitors get Google's own opt-out link.
4. **Ad units** (done 2026-12-11). AdSense → Ads → By ad unit → Display ads:

   | placement | AdSense unit | slot id | size the code asks for |
   |---|---|---|---|
   | `results` | afterimage-results (fixed 300×250) | `9094948195` | 300×250 |
   | `footer` | afterimage-footer (fixed 728×90) | `4572028069` | 728×90 |
   | `home` | afterimage-home (responsive) | `9632783057` | 300×250 phone, 728×90 from 768px |
   | `page` | afterimage-page (responsive) | `5693538044` | 300×250 phone, 728×90 from 768px |

   `home` and `page` change size with the screen, so their units are responsive ones; the code
   still gives every `<ins>` a fixed CSS size and no `data-ad-format`, so Google fills exactly
   that box.
5. **Vercel** (Production): `NEXT_PUBLIC_ADS=live`,
   `NEXT_PUBLIC_ADSENSE_CLIENT=ca-pub-9215848662981918` and the four `NEXT_PUBLIC_AD_SLOT_*`
   ids above. These are read at build time, so redeploy after changing them. Check `/ads.txt`,
   `/privacy` (it switches to the ads text by itself) and one results screen.
   `NEXT_PUBLIC_ADS_TEST=1` marks requests as test traffic for a preview deploy; never set it in
   production.

### Still to do

**After Google approves the site** (we do these; watch AdSense → Sites for "Ready"):
- Apply for H5 Games Ads (step 2).
- Open one results screen on production and check the slots fill instead of hiding.
- AdSense → Reports: earnings show up about a day after they happen.

**Only the account owner (Subham), on his Google payments profile:**
- **US tax info (W-8BEN).** AdSense uses the same payments profile (ID 4995-9084-6426) as his
  Google Play developer account, so the US tax info is shared: one W-8BEN covers both, and it
  is already on his list for Play. On the treaty step the AdSense line should read
  *Article 7, business profits, 0%*. Without the form, Google withholds up to 24% of earnings
  from US viewers.
- **Payout bank** once AdSense asks (earnings near the US$100 threshold), and the **identity
  check** if AdSense asks for one at its threshold.

Don't click your own ads, and don't ask anyone to: AdSense closes accounts for it.
