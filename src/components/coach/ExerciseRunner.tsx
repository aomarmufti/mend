"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { forSide, type CatalogExercise } from "@/data/catalog";
import { usePrefs } from "@/lib/prefs";
import { ManualCoach } from "@/components/coach/ManualCoach";
import type { CoachResult } from "@/components/coach/HoldCoach";

// Touches navigator.mediaDevices, so it can only run in the browser.
const HoldCoach = dynamic(() => import("@/components/coach/HoldCoach").then((m) => m.HoldCoach), {
  ssr: false,
  loading: () => <div className="fixed inset-0 z-50 bg-night" />,
});

/** One exercise, done with the camera coach or without it. */
export function ExerciseRunner({
  exercise: raw,
  camera,
  onFinish,
  onExit,
  exitHref,
  sessionLabel,
}: {
  exercise: CatalogExercise;
  camera: boolean;
  onFinish?: (r: CoachResult) => void;
  onExit?: () => void;
  exitHref?: string;
  sessionLabel?: string;
}) {
  const prefs = usePrefs();
  const side = raw.oneSided ? prefs[raw.oneSided.pref] : null;
  const exercise = useMemo(() => forSide(raw, side), [raw, side]);
  // The coach can hand over to the timer when the camera can't be used
  // (permission denied, no one detected), without losing the exercise.
  const [useCamera, setUseCamera] = useState(camera);
  if (useCamera && exercise.coach) {
    return (
      <HoldCoach
        config={exercise.coach}
        reference={exercise.reference}
        framing={exercise.framing}
        posture={exercise.posture}
        cues={exercise.cues}
        onFinish={onFinish}
        onExit={onExit}
        exitHref={exitHref}
        sessionLabel={sessionLabel}
        onUseTimer={() => setUseCamera(false)}
      />
    );
  }
  return <ManualCoach exercise={exercise} onFinish={onFinish} onExit={onExit} exitHref={exitHref} />;
}
