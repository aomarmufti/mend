"use client";

import { useState } from "react";
import { track } from "@/lib/analytics";
import { reminderLabel, setReminder, useProfile } from "@/lib/profile";
import { disablePush, enablePush, usePushStatus } from "@/lib/push";

/**
 * Turn on a daily notification at the reminder time. Hidden where the browser
 * can't do Web Push (the calendar reminder covers those).
 */
export function PushReminderButton({ time, className = "" }: { time: string; className?: string }) {
  const profile = useProfile();
  const status = usePushStatus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const at = profile.reminder ?? time;

  if (status === "unsupported") return null;

  if (status === "blocked") {
    return (
      <p className={`font-sans text-[11px] text-ink/50 ${className}`}>
        Notifications are blocked for Reknit. Allow them in your browser or phone settings to get a daily nudge.
      </p>
    );
  }

  if (status === "on") {
    return (
      <div className={`flex items-center justify-between gap-2 rounded-full bg-success-soft px-4 py-2 ${className}`}>
        <span className="font-sans text-xs font-bold text-success">Notification on · {reminderLabel(at)}</span>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await disablePush();
            setBusy(false);
          }}
          className="font-sans text-[11px] font-bold text-ink/50 underline"
        >
          Turn off
        </button>
      </div>
    );
  }

  return (
    <div className={className}>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          if (!profile.reminder) setReminder(at);
          const result = await enablePush(at);
          setBusy(false);
          if (result === "on") track("reminder_enabled", { channel: "push" });
          else if (result === "failed") setError("Couldn't turn notifications on. Try again in a moment.");
        }}
        className="block w-full rounded-full bg-mint-deep py-2.5 text-center font-sans text-xs font-extrabold text-white disabled:opacity-60"
      >
        {busy ? "Turning on…" : `Notify me at ${reminderLabel(at)} each day`}
      </button>
      {error && <p className="mt-1 font-sans text-[11px] font-bold text-coral">{error}</p>}
    </div>
  );
}
