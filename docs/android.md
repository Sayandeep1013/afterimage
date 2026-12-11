# The Android app

The Play Store app is a [Capacitor](https://capacitorjs.com) shell around the live site. The
games need the server for everything that matters (issuing seeds, re-scoring picks, the
boards, dailies and streaks), so the app loads `https://afterimage.nofilterr.in` instead of
carrying a copy of the site. Every deploy of the site updates the app at once. Only a change
to the native shell (icon, name, permissions, Capacitor version) needs a new Play release.

| piece | where |
|---|---|
| app id | `in.nofilterr.afterimage` (permanent once published) |
| config | [`capacitor.config.ts`](../capacitor.config.ts) |
| native project | [`android/`](../android) |
| offline page | [`mobile/www/offline.html`](../mobile/www/offline.html), shown when the site can't load |
| icon | vector drawables in `android/app/src/main/res` (no PNGs to keep in sync) |
| build | [`.github/workflows/android.yml`](../.github/workflows/android.yml) |

The Android back button steps back through the site's history and closes the app from the
home page (`@capacitor/app`). The page pads itself for the status and navigation bars
(`--sat` / `--sab` in `globals.css`).

## Builds happen in CI

Nothing here needs Java or the Android SDK on your machine.

- **Every push or PR that touches the app** builds a debug APK. Download it from the
  workflow run's *Artifacts* (`afterimage-debug-apk`) and install it on a phone to test.
- **A manual run** (Actions → Android → *Run workflow*, optionally with a version name) or
  **a tag** such as `v1.0.0` also builds a signed release APK and AAB (if the secrets below
  are set). A tag publishes them as a GitHub release: the `.apk` installs on a phone, the
  `.aab` goes to Google Play.

`versionCode` is the workflow's run number, so it grows with every build, as Play requires.

## One-time setup for Google Play

1. **Make an upload key** (keep the file and passwords safe; losing them means asking Google
   to reset the upload key):
   ```bash
   keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 4096 -validity 10000
   ```
2. **Add four repository secrets** (Settings → Secrets and variables → Actions):

   | secret | value |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | `base64 -w0 upload.jks` (on Windows: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload.jks"))`) |
   | `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
   | `ANDROID_KEY_ALIAS` | `upload` |
   | `ANDROID_KEY_PASSWORD` | the key password |

3. **Create the app in the Play Console**, turn on *Play App Signing* (the default), and upload
   the `.aab` from a release build to an internal testing track first.
4. **Store listing** needs, besides the bundle: a 512 × 512 icon, a 1024 × 500 feature
   graphic, at least two phone screenshots, a privacy policy URL (`https://afterimage.nofilterr.in/privacy`), the content rating
   questionnaire and the data safety form. For data safety: the app stores a random device
   id and 1–3 letter initials with each score, has no accounts, and shares nothing with
   third parties.

## Trying it against another server

`CAP_SERVER_URL=https://your-preview.vercel.app pnpm exec cap sync android` points a local
build at a preview deployment. CI always uses the live site.
