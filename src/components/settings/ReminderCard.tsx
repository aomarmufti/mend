"use client";

import { Card } from "@/components/ui/kit";
import { PushReminderButton } from "@/components/reminders/PushReminderButton";
import { sessionMinutes } from "@/data/catalog";
import { localDateKey } from "@/lib/exerciseLog";
import { reminderLabel, setReminder, useProfile } from "@/lib/profile";
import { refreshPush } from "@/lib/push";
import { useActivePlan } from "@/lib/usePlan";

/** Daily reminder: the time, a notification where the browser supports it, and a calendar event everywhere. */
export function ReminderCard() {
  const profile = useProfile();
  const active = useActivePlan();
  const time = profile.reminder ?? "08:00";
  const label = active?.shape.areaLabel ?? "Daily";
  const mins = active ? sessionMinutes(active.usable) : 10;
  const icsHref = `/api/reminder?time=${encodeURIComponent(time)}&label=${encodeURIComponent(label)}&mins=${mins}&d=${localDateKey(new Date())}`;

  return (
    <Card className="mt-4 p-5">
      <h2 className="font-display text-lg font-extrabold">Daily reminder</h2>
      <label className="mt-2 flex items-center justify-between text-sm font-bold">
        Remind me at
        <input
          type="time"
          value={time}
          onChange={(e) => {
            const t = e.target.value;
            if (!/^\d{2}:\d{2}$/.test(t)) return;
            setReminder(t);
            void refreshPush(t);
          }}
          className="rounded-full bg-chip px-3 py-1.5 text-sm"
        />
      </label>
      <PushReminderButton time={time} className="mt-3" />
      <a href={icsHref} className="mt-2 block rounded-full bg-chip py-2.5 text-center text-xs font-extrabold text-mint-deep">
        Add it to your calendar instead
      </a>
      <p className="mt-1.5 text-[11px] text-ink/45">
        {profile.reminder
          ? `Set for ${reminderLabel(profile.reminder)}. A notification is skipped on days you've already trained, when you're signed in.`
          : "No reminder set yet."}
      </p>
    </Card>
  );
}
