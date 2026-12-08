"use client";

/**
 * Anonymous product analytics: a handful of named events (the onboarding to
 * day-7 funnel, coach start-up timings) sent to our own server and stored in
 * the same EU database as everything else. No third-party script, no cookies,
 * no account id, no health data.
 *
 * Each device gets a random install id so a funnel can be followed from one
 * day to the next. Turned off by "Share anonymous usage data" in Settings, and
 * never sent when the browser asks not to be tracked (Global Privacy Control
 * or Do Not Track).
 */

import { useSyncExternalStore } from "react";
import { subscribe, notify } from "@/lib/store";

const INSTALL_KEY = "reknit:install:v1";
const OPT_OUT_KEY = "reknit:analytics-off";
const FLUSH_MS = 2000;

type Scalar = string | number | boolean;
interface QueuedEvent {
  name: string;
  props: Record<string, Scalar>;
  path: string;
}

let queue: QueuedEvent[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

function browserOptedOut(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.globalPrivacyControl === true || navigator.doNotTrack === "1";
}

export function analyticsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(OPT_OUT_KEY) !== "1" && !browserOptedOut();
  } catch {
    return false;
  }
}

export function setAnalyticsEnabled(on: boolean) {
  try {
    if (on) window.localStorage.removeItem(OPT_OUT_KEY);
    else window.localStorage.setItem(OPT_OUT_KEY, "1");
  } catch {
    /* storage unavailable */
  }
  if (!on) queue = [];
  notify();
}

export function useAnalyticsEnabled(): boolean {
  return useSyncExternalStore(subscribe, analyticsEnabled, () => false);
}

interface Install {
  id: string;
  /** Local midnight of the first day the app was opened. */
  since: number;
  /** The last local date an app_open was sent. */
  lastOpen?: string;
}

function install(): Install {
  try {
    const raw = window.localStorage.getItem(INSTALL_KEY);
    if (raw) return JSON.parse(raw) as Install;
  } catch {
    /* make a new one */
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const fresh: Install = { id: crypto.randomUUID(), since: today.getTime() };
  try {
    window.localStorage.setItem(INSTALL_KEY, JSON.stringify(fresh));
  } catch {
    /* storage unavailable */
  }
  return fresh;
}

function flush() {
  if (timer) clearTimeout(timer);
  timer = null;
  if (queue.length === 0 || !analyticsEnabled()) return;
  const body = JSON.stringify({ installId: install().id, events: queue.splice(0, 25) });
  try {
    const sent = navigator.sendBeacon?.("/api/events", new Blob([body], { type: "application/json" }));
    if (!sent) void fetch("/api/events", { method: "POST", body, keepalive: true, headers: { "content-type": "application/json" } });
  } catch {
    /* analytics must never break the app */
  }
  if (queue.length) timer = setTimeout(flush, FLUSH_MS);
}

/** Record one event. Properties must be short strings, numbers or booleans. */
export function track(name: string, props: Record<string, Scalar | null | undefined> = {}) {
  if (!analyticsEnabled()) return;
  const clean: Record<string, Scalar> = {};
  for (const [k, v] of Object.entries(props)) if (v !== null && v !== undefined) clean[k] = v;
  queue.push({ name, props: clean, path: window.location.pathname });
  if (!timer) timer = setTimeout(flush, FLUSH_MS);
}

/** Once a day: which day since install this is, for day-3 and day-7 retention. */
export function trackAppOpen() {
  if (!analyticsEnabled()) return;
  const inst = install();
  const now = new Date();
  const key = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  if (inst.lastOpen === key) return;
  const midnight = new Date(now);
  midnight.setHours(0, 0, 0, 0);
  const day = Math.round((midnight.getTime() - inst.since) / 86_400_000);
  try {
    window.localStorage.setItem(INSTALL_KEY, JSON.stringify({ ...inst, lastOpen: key }));
  } catch {
    /* storage unavailable */
  }
  track("app_open", { day, ...deviceProps() });
}

/** Coarse browser and OS names, for the device matrix. Never the full user agent. */
export function deviceProps(): { browser: string; os: string; standalone: boolean } {
  const ua = navigator.userAgent;
  const os = /iPhone|iPad|iPod/.test(ua)
    ? "iOS"
    : /Android/.test(ua)
      ? "Android"
      : /Mac OS X/.test(ua)
        ? navigator.maxTouchPoints > 1
          ? "iPadOS"
          : "macOS"
        : /Windows/.test(ua)
          ? "Windows"
          : /CrOS/.test(ua)
            ? "ChromeOS"
            : /Linux/.test(ua)
              ? "Linux"
              : "other";
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /SamsungBrowser/.test(ua)
      ? "Samsung"
      : /Firefox|FxiOS/.test(ua)
        ? "Firefox"
        : /CriOS|Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "other";
  const standalone =
    window.matchMedia?.("(display-mode: standalone)").matches === true || "Capacitor" in window;
  return { browser, os, standalone };
}

if (typeof window !== "undefined") {
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
}
