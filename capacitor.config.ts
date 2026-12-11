import type { CapacitorConfig } from "@capacitor/cli";

/**
 * The Android app is a native shell around the live site: the games, dailies and boards
 * all need the server (sessions, re-scoring, the database), so the app loads
 * https://afterimage.nofilterr.in rather than a bundled copy. `mobile/www` holds only an
 * offline fallback page. See docs/android.md.
 */
const config: CapacitorConfig = {
  appId: "in.nofilterr.afterimage",
  appName: "afterimage",
  webDir: "mobile/www",
  server: {
    url: process.env.CAP_SERVER_URL ?? "https://afterimage.nofilterr.in",
    androidScheme: "https",
    cleartext: false,
    errorPath: "offline.html",
  },
  android: {
    backgroundColor: "#000000",
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
