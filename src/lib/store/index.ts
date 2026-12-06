/**
 * getStore(): the process-wide Store.
 *
 * SERVER ONLY. Do not import this (or anything under src/lib/store) from client
 * components: it pulls in node:fs, node:crypto and the database connection string.
 * (`server-only` is not installed, so this is enforced by convention.)
 *
 * Uses Postgres when DATABASE_URL is set (in production: Supabase, through its pooler),
 * otherwise the JSON file store in .data/ (development).
 */
import os from "node:os";
import path from "node:path";
import { FileStore } from "./file-store";
import { PgStore } from "./pg-store";
import type { Store } from "./types";

export * from "./types";

// Kept on globalThis so dev hot reloads and separately bundled route handlers share one instance
// (important for the file store's in-memory cache and write queue).
const holder = globalThis as typeof globalThis & { __afterimageStore?: Store };

export function getStore(): Store {
  if (holder.__afterimageStore) return holder.__afterimageStore;
  const databaseUrl = process.env.DATABASE_URL;
  let store: Store;
  if (databaseUrl) {
    store = new PgStore(databaseUrl);
  } else {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[afterimage] DATABASE_URL not set; using the local file store (.data/store.json). This does not persist on serverless hosts.",
      );
    }
    // Serverless hosts (Vercel) only allow writes under the OS temp dir: usable, but ephemeral.
    store = process.env.VERCEL
      ? new FileStore(path.join(os.tmpdir(), "afterimage", "store.json"))
      : new FileStore();
  }
  holder.__afterimageStore = store;
  return store;
}
