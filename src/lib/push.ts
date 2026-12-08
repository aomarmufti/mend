"use client";

import { useSyncExternalStore } from "react";
import { accessToken } from "@/lib/cloud/auth";

/**
 * Daily reminder notifications through the browser's Web Push. The server
 * keeps only the subscription, the reminder time and time zone (and the
 * account, when signed in, so a reminder is skipped once the day is done).
 *
 * Works in Chrome, Edge, Firefox, Android, and an iPhone home-screen app on
 * iOS 16.4+. Not in the native shell or an iPhone Safari tab: there the
 * calendar reminder remains.
 */

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export type PushStatus = "unsupported" | "off" | "on" | "blocked";

function supported(): boolean {
  return (
    typeof window !== "undefined" &&
    VAPID.length > 0 &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

let status: PushStatus = "unsupported";
const listeners = new Set<() => void>();
function set(next: PushStatus) {
  if (next === status) return;
  status = next;
  listeners.forEach((l) => l());
}

async function readStatus() {
  if (!supported()) return set("unsupported");
  if (Notification.permission === "denied") return set("blocked");
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  set(sub ? "on" : "off");
}

let started = false;
function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    void readStatus();
  }
  return () => listeners.delete(listener);
}

export function usePushStatus(): PushStatus {
  return useSyncExternalStore(subscribe, () => status, () => "unsupported");
}

function keyBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function save(sub: PushSubscription, reminder: string): Promise<boolean> {
  const token = await accessToken().catch(() => null);
  const res = await fetch("/api/push/subscription", {
    method: "POST",
    headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({
      subscription: sub.toJSON(),
      reminder,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  }).catch(() => null);
  return !!res?.ok;
}

/** Ask permission and turn on the daily notification. Resolves to the outcome. */
export async function enablePush(reminder: string): Promise<PushStatus | "failed"> {
  if (!supported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    set(permission === "denied" ? "blocked" : "off");
    return permission === "denied" ? "blocked" : "off";
  }
  try {
    const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register("/sw.js"));
    await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID) }));
    if (!(await save(sub, reminder))) {
      await sub.unsubscribe().catch(() => {});
      set("off");
      return "failed";
    }
    set("on");
    return "on";
  } catch (err) {
    console.warn("[push] subscribe failed", err);
    set("off");
    return "failed";
  }
}

export async function disablePush(): Promise<void> {
  if (!supported()) return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await fetch("/api/push/subscription", {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => {});
    await sub.unsubscribe().catch(() => {});
  }
  set("off");
}

/**
 * Re-send the subscription with the current time (after the reminder time
 * changes) or with the account (after signing in). Quiet no-op when off.
 */
export async function refreshPush(reminder: string | null): Promise<void> {
  if (!supported() || !reminder || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.getRegistration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) await save(sub, reminder);
}
