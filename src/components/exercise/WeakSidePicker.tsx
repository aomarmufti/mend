"use client";

import { setPrefs, usePrefs } from "@/lib/prefs";
import { Card } from "@/components/ui/kit";

/** Which side the stroke left weaker. Asked once, used by the instructions, the demos and the coach. */
export function WeakSidePicker({ className = "" }: { className?: string }) {
  const { weakSide } = usePrefs();
  return (
    <Card className={`p-3.5 ${className}`}>
      <p className="font-sans text-sm font-bold">Which side is weaker?</p>
      <p className="mt-0.5 font-sans text-xs text-ink/55">
        Instructions are written for this side, and the camera only counts movement on it.
      </p>
      <div className="mt-2.5 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Weaker side">
        {(["left", "right"] as const).map((s) => (
          <button
            key={s}
            type="button"
            role="radio"
            aria-checked={weakSide === s}
            onClick={() => setPrefs({ weakSide: s })}
            className={`rounded-2xl py-2.5 font-sans text-sm font-extrabold ${weakSide === s ? "bg-mint-deep text-white" : "bg-chip text-ink"}`}
          >
            {s === "left" ? "Left side" : "Right side"}
          </button>
        ))}
      </div>
    </Card>
  );
}
