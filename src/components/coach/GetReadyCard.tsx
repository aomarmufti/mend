"use client";

import { fill } from "@/data/getReady";
import { fillSide } from "@/data/strokeExercises";
import { btnPrimary } from "@/components/ui/kit";

/**
 * The card before an exercise, and between legs: which leg, and exactly how to get into
 * position, in plain numbered steps. The camera keeps running behind it. Nothing counts
 * until "I'm ready" is tapped, and then the coach starts by itself once they are steady.
 */
export function GetReadyCard({
  title,
  steps,
  leg,
  chooseLeg,
  sided = true,
  assisted = false,
  sideKnown = true,
  unknownSide = "weaker",
  sideTitle = "Which side is weaker? Only that side is counted.",
  onLeg,
  cta,
  onReady,
}: {
  title: string;
  steps: string[];
  leg: "left" | "right";
  /** Show the left/right choice. Off when the leg is already decided (the second side). */
  chooseLeg: boolean;
  /** Worked one leg at a time. Off for exercises that use both. */
  sided?: boolean;
  /** About one side of the body: ask which side that is, not which leg first. */
  assisted?: boolean;
  /** False until the weak side has been said once. Nothing starts before then. */
  sideKnown?: boolean;
  /** The question over the two buttons, for one-sided exercises. */
  sideTitle?: string;
  /** What to call the side until they have said which it is. */
  unknownSide?: string;
  onLeg: (l: "left" | "right") => void;
  cta: string;
  onReady: () => void;
}) {
  return (
    <div className="absolute inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-40 max-h-[78%] overflow-y-auto rounded-[26px] bg-white p-4 text-ink shadow-[0_16px_40px_rgba(0,0,0,.4)]">
      <p className="font-display text-xl font-extrabold">{title}</p>
      {chooseLeg || assisted ? (
        <div className="mt-2.5" role="radiogroup" aria-label={assisted ? sideTitle : "Which leg first"}>
          <p className="font-sans text-xs font-bold text-ink/60">
            {assisted ? sideTitle : "Which leg first?"}
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-2">
            {(["left", "right"] as const).map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={sideKnown && leg === l}
                onClick={() => onLeg(l)}
                className={`rounded-2xl py-2.5 font-sans text-sm font-extrabold capitalize ${sideKnown && leg === l ? "bg-mint-deep text-white" : "bg-chip text-ink"}`}
              >
                {l} {assisted ? "side" : "leg"}
              </button>
            ))}
          </div>
        </div>
      ) : (
        sided && <p className="mt-1 font-sans text-sm font-bold text-mint-deep">
          Now your <span className="uppercase">{leg}</span> leg
        </p>
      )}
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-2.5 font-sans text-[13px] leading-snug">
            <span className="mt-px flex h-5 w-5 flex-none items-center justify-center rounded-full bg-night text-[11px] font-extrabold text-white">
              {i + 1}
            </span>
            <span>{assisted ? fillSide(s, sideKnown ? leg : null, unknownSide) : fill(s, leg)}</span>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onReady} disabled={!sideKnown} className={`${btnPrimary} mt-4 w-full`}>
        {cta}
      </button>
    </div>
  );
}
