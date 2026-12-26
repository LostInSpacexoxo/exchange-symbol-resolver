import { mkdir, readFile, rename, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import type { Instrument, Loader } from "./model.js";

export interface ResolverOptions {
  ttlMs?: number;
  cacheDir?: string;
  /** Override the SDKs' REST roots, e.g. for local fixtures. */
  baseUrl?: string;
}
interface Entry {
  time: number;
  rows: Instrument[];
}

async function persist(dir: string, file: string, entry: Entry) {
  const tmp = file + "." + randomUUID();
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(tmp, JSON.stringify(entry));
    await rename(tmp, file);
  } catch {
    // A read-only or full cache must not hide a successful public lookup.
    await rm(tmp, { force: true }).catch(() => {});
  }
}

export function catalogCache({
  ttlMs = 300000,
  cacheDir,
  baseUrl,
}: ResolverOptions) {
  if (!Number.isSafeInteger(ttlMs) || ttlMs < 0)
    throw new Error("Invalid TTL in milliseconds");
  const memory = new Map<string, Entry>();
  const pending = new Map<string, Promise<Instrument[]>>();
  const namespace = createHash("sha256")
    .update(baseUrl ?? "default")
    .digest("hex")
    .slice(0, 16);
  function fresh(entry?: Entry) {
    return (
      entry &&
      entry.time <= Date.now() &&
      Date.now() - entry.time < ttlMs &&
      Array.isArray(entry.rows)
    );
  }
  async function load(key: string, loader: Loader) {
    const file =
      cacheDir && ttlMs
        ? join(cacheDir, `v1-${namespace}-${key}.json`)
        : undefined;
    if (file) {
      try {
        const entry: Entry = JSON.parse(await readFile(file, "utf8"));
        if (fresh(entry)) {
          memory.set(key, entry);
          return entry.rows;
        }
      } catch {
        /* Missing or unreadable cache entry. */
      }
    }
    const rows = await loader(baseUrl ? { baseUrl } : {});
    if (ttlMs) {
      const entry = { time: Date.now(), rows };
      memory.set(key, entry);
      if (file && cacheDir) await persist(cacheDir, file, entry);
    }
    return rows;
  }
  return (key: string, loader: Loader) => {
    const cached = memory.get(key);
    if (cached && fresh(cached)) return Promise.resolve(cached.rows);
    const current = pending.get(key);
    if (current) return current;
    const request = load(key, loader).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}
