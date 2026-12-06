/**
 * getStore(): the process-wide Store.
 *
 * SERVER ONLY. Do not import this (or anything under src/lib/store) from client
 * components: it pulls in node:fs, node:crypto and the service-role Supabase key.
 * (`server-only` is not installed, so this is enforced by convention.)
 *
 * Uses Supabase when SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are both set,
 * otherwise the JSON file store in .data/ (development).
 */
import os from "node:os";
import path from "node:path";
import { FileStore } from "./file-store";
import { SupabaseStore } from "./supabase-store";
import type { Store } from "./types";

export * from "./types";

// Kept on globalThis so dev hot reloads and separately bundled route handlers share one instance
// (important for the file store's in-memory cache and write queue).
const holder = globalThis as typeof globalThis & { __afterimageStore?: Store };

export function getStore(): Store {
  if (holder.__afterimageStore) return holder.__afterimageStore;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  let store: Store;
  if (url && key) {
    store = new SupabaseStore(url, key);
  } else {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[afterimage] SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set; using the local file store (.data/store.json). This does not persist on serverless hosts.",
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
