"use client";

import { setPrefs, usePrefs, type SidePref } from "@/lib/prefs";
import { Card } from "@/components/ui/kit";

const COPY: Record<SidePref, { title: string; note: string }> = {
  weakSide: {
    title: "Which side is weaker?",
    note: "Instructions are written for this side, and the camera only counts movement on it.",
  },
  shoulderSide: {
    title: "Which shoulder blade is winging?",
    note: "Most of these use both arms. The camera watches this side, and the chest stretch is for it.",
  },
};

/** Which side the plan is about. Asked once, used by the instructions, the demos and the coach. */
export function WeakSidePicker({ pref, className = "" }: { pref: SidePref; className?: string }) {
  const side = usePrefs()[pref];
  return (
    <Card className={`p-3.5 ${className}`}>
      <p className="font-sans text-sm font-bold">{COPY[pref].title}</p>
      <p className="mt-0.5 font-sans text-xs text-ink/55">
        {COPY[pref].note}
      </p>
      <div className="mt-2.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label={COPY[pref].title}>
        {(["left", "right"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={side === s}
            onClick={() => setPrefs({ [pref]: s })}
            className={`rounded-2xl py-2.5 font-sans text-sm font-extrabold ${side === s ? "bg-mint-deep text-white" : "bg-chip text-ink"}`}
          >
            {s === "left" ? "Left side" : "Right side"}
          </button>
        ))}
      </div>
    </Card>
  );
}
