"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getCatalogExercise, type CatalogExercise } from "@/data/catalog";
import { useDosed } from "@/lib/useDose";
import { ExerciseRunner } from "@/components/coach/ExerciseRunner";
import { canUse, useHydrated, useProfile } from "@/lib/profile";

export function CoachRoute({ slug, manual, from }: { slug: string; manual: boolean; from: "plan" | "try" }) {
  const router = useRouter();
  const exercise = useDosed(getCatalogExercise(slug)!);
  const profile = useProfile();
  const hydrated = useHydrated();
  const allowed = canUse(profile, slug);
  const detail = `/exercise/${slug}?from=${from}`;

  useEffect(() => {
    if (hydrated && !allowed) router.replace(detail);
  }, [hydrated, allowed, router, detail]);

  if (!hydrated || !allowed) return <div className="fixed inset-0 bg-night" />;
  return <FrozenRunner exercise={exercise} from={from} manual={manual} onExit={() => router.push(detail)} />;
}

/**
 * The dose is fixed when the exercise starts: finishing it can move the dose
 * on, and the summary must still show what this run asked for.
 */
function FrozenRunner({
  exercise: live,
  from,
  manual,
  onExit,
}: {
  exercise: CatalogExercise;
  from: "plan" | "try";
  manual: boolean;
  onExit: () => void;
}) {
  const [exercise] = useState(live);
  return (
    <ExerciseRunner
      exercise={exercise}
      camera={!manual}
      exitHref={from === "try" ? "/try" : "/plan"}
      onExit={onExit}
    />
  );
}
