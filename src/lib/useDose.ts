"use client";

import { useSyncExternalStore } from "react";
import { doseLine, type CatalogExercise, type ManualDose } from "@/data/catalog";
import { DOSE_LIMITS } from "@/data/doseLimits";
import type { ExerciseRecord } from "@/lib/exerciseLog";
import { deriveDose, describeChange, describeRange, doseAt, type Dose, type DoseStarts } from "@/lib/dose";
import { useAllRecords, usePainEntries } from "@/lib/progress";
import { readRaw, subscribe, writeRaw } from "@/lib/store";

/** When each exercise was last put back to its starting dose: slug → epoch ms. */
export const DOSE_RESETS_KEY = "mend:dose-resets:v1";

type Resets = Record<string, number>;
const NO_RESETS: Resets = {};
let cache: { raw: string | null; value: Resets } = { raw: null, value: NO_RESETS };

function readResets(): Resets {
  const raw = readRaw(DOSE_RESETS_KEY);
  if (raw === cache.raw) return cache.value;
  let value: Resets = NO_RESETS;
  try {
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && typeof parsed === "object") value = parsed as Resets;
  } catch {
    value = NO_RESETS;
  }
  cache = { raw, value };
  return value;
}

export function useDoseResets(): Resets {
  return useSyncExternalStore(subscribe, readResets, () => NO_RESETS);
}

/** Put an exercise back to its starting dose. History before now no longer moves it. */
export function resetDose(slug: string) {
  writeRaw(DOSE_RESETS_KEY, JSON.stringify({ ...readResets(), [slug]: Date.now() }));
}

function kindOf(e: CatalogExercise): "reps" | "hold" {
  return (e.coach ? e.coach.mode === "reps" : e.manual.kind === "reps") ? "reps" : "hold";
}

export function startsOf(e: CatalogExercise): DoseStarts {
  const c = e.coach;
  const camera: Dose | null = c
    ? { count: c.targetReps, holdSec: c.mode === "reps" ? null : Math.round((c.hold?.minHoldMs ?? 15_000) / 1000) }
    : null;
  const m = e.manual;
  const manual: Dose = m.kind === "hold" ? { count: m.sets, holdSec: m.holdSec } : { count: m.reps, holdSec: m.holdSec ?? null };
  return { camera, manual };
}

/** The exercise at this person's dose, worked out from their history. */
export function withDose(
  e: CatalogExercise,
  records: ExerciseRecord[],
  pain: { date: string; value: number }[],
  resets: Resets,
): CatalogExercise {
  const limits = DOSE_LIMITS[e.slug];
  if (!limits) return e;
  const since = resets[e.slug] ?? 0;
  const mine = records.filter((r) => r.exerciseSlug === e.slug && !r.demo && r.at > since);
  const starts = startsOf(e);
  const state = deriveDose({ records: mine, pain: pain.filter((p) => Date.parse(`${p.date}T23:59:59`) > since), starts, limits });
  const kind = kindOf(e);

  const cam = starts.camera ? doseAt(starts.camera, limits, state.level) : null;
  const coach =
    e.coach && cam
      ? {
          ...e.coach,
          targetReps: cam.count,
          hold: cam.holdSec !== null ? { ...e.coach.hold, minHoldMs: cam.holdSec * 1000 } : e.coach.hold,
        }
      : e.coach;
  const man = doseAt(starts.manual, limits, state.level);
  const manual: ManualDose =
    e.manual.kind === "hold"
      ? { kind: "hold", holdSec: man.holdSec ?? e.manual.holdSec, sets: man.count }
      : {
          ...e.manual,
          reps: man.count,
          // Ticked off a set at a time, the block grows with the set.
          ...(e.manual.block === e.manual.reps ? { block: man.count } : {}),
          ...(man.holdSec !== null ? { holdSec: man.holdSec } : {}),
        };

  return {
    ...e,
    coach,
    manual,
    doseLine: doseLine(manual, coach),
    dose: {
      level: state.level,
      range: describeRange(limits, kind),
      change: state.change ? describeChange(state.change, kind) : null,
      provisional: limits.provisional ?? null,
    },
  };
}

export function useDosed(e: CatalogExercise): CatalogExercise;
export function useDosed(e: CatalogExercise | undefined): CatalogExercise | undefined;
export function useDosed(e: CatalogExercise | undefined): CatalogExercise | undefined {
  const records = useAllRecords();
  const pain = usePainEntries();
  const resets = useDoseResets();
  return e ? withDose(e, records, pain, resets) : e;
}
