/**
 * One change signal for everything the prototype keeps in localStorage.
 *
 * The screens read storage through `useSyncExternalStore`. With a no-op
 * subscribe they only ever saw a write if something else happened to
 * re-render them, so logging pain on Today left the streak, the week strip
 * and the session card stale until a reload. Every writer calls `notify()`,
 * and every reader subscribes here, so a write anywhere repaints everything
 * that depends on it, including other open tabs via the `storage` event.
 */

const EVENT = "mend:store";

export function subscribe(onChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function notify() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(EVENT));
}

export function readRaw(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Where a write came from: the app itself, or the cloud copy being applied. */
export type WriteOrigin = "app" | "cloud";
type WriteListener = (key: string, value: string | null, origin: WriteOrigin) => void;
const writeListeners = new Set<WriteListener>();

/** Hear about every write, so the signed-in copy in the cloud can follow it. */
export function onWrite(listener: WriteListener): () => void {
  writeListeners.add(listener);
  return () => writeListeners.delete(listener);
}

export function writeRaw(key: string, value: string | null, origin: WriteOrigin = "app") {
  if (typeof window === "undefined") return;
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    /* private mode / quota: the app still works, it just won't remember */
  }
  writeListeners.forEach((l) => l(key, value, origin));
  notify();
}

/** Every key the app keeps on this device. */
export function appKeys(): string[] {
  if (typeof window === "undefined") return [];
  const keys: string[] = [];
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith("mend:")) keys.push(k);
    }
  } catch {
    /* storage unavailable */
  }
  return keys;
}

/**
 * A snapshot function that returns the same reference until the raw stored
 * string changes. `useSyncExternalStore` loops if getSnapshot returns a fresh
 * object on every call.
 */
export function cachedSnapshot<T>(keys: string[], compute: () => T, extra?: () => string): () => T {
  let cacheKey: string | null = null;
  let cacheValue: T;
  return () => {
    const key = keys.map((k) => readRaw(k) ?? "").join("\u0000") + "|" + (extra ? extra() : "");
    if (cacheKey !== key) {
      cacheKey = key;
      cacheValue = compute();
    }
    return cacheValue;
  };
}
