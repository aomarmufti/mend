"use client";

/**
 * Keeps a signed-in user's data in the cloud (Supabase `user_documents`, one
 * row per stored key, guarded by row-level security) and this device's
 * localStorage in step.
 *
 * - On sign-in the two are merged (see merge.ts). Data made before signing in
 *   is uploaded once; nothing is lost on either side.
 * - Every later write is queued and uploaded shortly after, so the screens
 *   stay instant and work offline; the queue is retried when the network
 *   returns or the app comes back to the foreground.
 * - If a different account signs in on this device, the previous account's
 *   local copy is cleared first, so nobody sees someone else's history.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { appKeys, onWrite, readRaw, writeRaw } from "@/lib/store";
import { fromCloud, mergeKey, toCloud } from "@/lib/cloud/merge";

const META_KEY = "reknit:sync:v1";
const FLUSH_DELAY_MS = 800;
const PULL_EVERY_MS = 60_000;

interface Meta {
  /** The account this device's data belongs to; null for data made signed out. */
  userId: string | null;
  /** When each key last changed on this device. */
  changed: Record<string, number>;
  /** Keys changed here and not yet uploaded. */
  dirty: string[];
  lastPull: number;
}

function readMeta(): Meta {
  try {
    const raw = window.localStorage.getItem(META_KEY);
    const m = raw ? (JSON.parse(raw) as Partial<Meta>) : {};
    return {
      userId: typeof m.userId === "string" ? m.userId : null,
      changed: m.changed && typeof m.changed === "object" ? m.changed : {},
      dirty: Array.isArray(m.dirty) ? m.dirty : [],
      lastPull: typeof m.lastPull === "number" ? m.lastPull : 0,
    };
  } catch {
    return { userId: null, changed: {}, dirty: [], lastPull: 0 };
  }
}

function writeMeta(m: Meta) {
  try {
    window.localStorage.setItem(META_KEY, JSON.stringify(m));
  } catch {
    /* storage unavailable */
  }
}

export type SyncState = "off" | "syncing" | "synced" | "offline";
let state: SyncState = "off";
const stateListeners = new Set<() => void>();
function setState(s: SyncState) {
  state = s;
  stateListeners.forEach((l) => l());
}
export function syncState(): SyncState {
  return state;
}
export function onSyncState(l: () => void): () => void {
  stateListeners.add(l);
  return () => stateListeners.delete(l);
}

let client: SupabaseClient | null = null;
let userId: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let flushing: Promise<void> | null = null;
let stopListening: (() => void) | null = null;

/** Record every local write, whether or not anyone is signed in yet. */
export function trackWrites() {
  if (stopListening || typeof window === "undefined") return;
  stopListening = onWrite((key, _value, origin) => {
    if (origin !== "app") return;
    const m = readMeta();
    m.changed[key] = Date.now();
    if (userId && !m.dirty.includes(key)) m.dirty.push(key);
    writeMeta(m);
    if (userId) scheduleFlush();
  });
  window.addEventListener("online", () => void flush());
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !userId) return;
    if (Date.now() - readMeta().lastPull > PULL_EVERY_MS) void pullAndMerge();
    else void flush();
  });
}

function scheduleFlush() {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void flush(), FLUSH_DELAY_MS);
}

/** Upload everything changed here since the last upload. */
export async function flush(): Promise<void> {
  if (!client || !userId) return;
  if (flushing) return flushing;
  flushing = (async () => {
    const m = readMeta();
    const keys = [...m.dirty];
    if (keys.length === 0) return;
    setState("syncing");
    const upserts: { user_id: string; key: string; value: unknown; updated_at: string }[] = [];
    const deletes: string[] = [];
    for (const key of keys) {
      const raw = readRaw(key);
      if (raw === null) deletes.push(key);
      else upserts.push({ user_id: userId!, key, value: toCloud(raw), updated_at: new Date(m.changed[key] ?? Date.now()).toISOString() });
    }
    const results = await Promise.all([
      upserts.length ? client!.from("user_documents").upsert(upserts) : Promise.resolve({ error: null }),
      deletes.length
        ? client!.from("user_documents").delete().eq("user_id", userId!).in("key", deletes)
        : Promise.resolve({ error: null }),
    ]);
    if (results.some((r) => r.error)) {
      setState("offline");
      return;
    }
    const after = readMeta();
    // Keys written again while uploading stay queued.
    after.dirty = after.dirty.filter((k) => !keys.includes(k) || (after.changed[k] ?? 0) > (m.changed[k] ?? 0));
    writeMeta(after);
    setState("synced");
    if (after.dirty.length) scheduleFlush();
  })().finally(() => {
    flushing = null;
  });
  return flushing;
}

/** Fetch the cloud copy and merge it with this device's. */
export async function pullAndMerge(): Promise<void> {
  if (!client || !userId) return;
  setState("syncing");
  const { data, error } = await client.from("user_documents").select("key, value, updated_at");
  if (error || !data) {
    setState("offline");
    return;
  }
  const m = readMeta();
  const remote = new Map(data.map((r) => [r.key as string, r]));
  const keys = new Set([...appKeys(), ...remote.keys()]);
  for (const key of keys) {
    const row = remote.get(key);
    const localRaw = readRaw(key);
    const remoteRaw = row ? fromCloud(key, row.value) : null;
    const merged = mergeKey(
      key,
      { raw: localRaw, at: m.changed[key] ?? 0 },
      { raw: remoteRaw, at: row ? Date.parse(row.updated_at as string) : 0 },
    );
    if (merged !== localRaw) writeRaw(key, merged, "cloud");
    if (merged !== remoteRaw) {
      // The merged value is new to the cloud: date it now so other devices take it.
      if (!m.dirty.includes(key)) m.dirty.push(key);
      m.changed[key] = Date.now();
    }
  }
  m.lastPull = Date.now();
  writeMeta(m);
  await flush();
  setState("synced");
}

/** Clear this device's copy of the app's data. */
export function clearLocalData() {
  for (const key of appKeys()) writeRaw(key, null, "cloud");
  writeMeta({ userId: null, changed: {}, dirty: [], lastPull: 0 });
}

/** Called when a session is known: start syncing for this user. */
export async function startSync(sb: SupabaseClient, id: string): Promise<void> {
  client = sb;
  const m = readMeta();
  if (m.userId && m.userId !== id) {
    // Another account used this device last. Its data is safe in the cloud;
    // remove it here before loading this account's.
    clearLocalData();
  }
  userId = id;
  const fresh = readMeta();
  fresh.userId = id;
  // Anything made signed-out is uploaded with the first sync.
  for (const key of appKeys()) if (!fresh.dirty.includes(key) && !fresh.changed[key]) fresh.changed[key] = 1;
  writeMeta(fresh);
  await pullAndMerge();
}

/** Called on sign-out: stop syncing. The caller decides what to clear. */
export function stopSync() {
  if (timer) clearTimeout(timer);
  userId = null;
  client = null;
  setState("off");
}

/** Remove this account's cloud copy (used before deleting the account). */
export async function deleteCloudData(): Promise<boolean> {
  if (!client || !userId) return true;
  const { error } = await client.from("user_documents").delete().eq("user_id", userId);
  return !error;
}
