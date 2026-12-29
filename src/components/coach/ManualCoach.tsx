"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { CatalogExercise } from "@/data/catalog";
import { logExercise, type SetDetail } from "@/lib/exerciseLog";
import { readActiveConditionSlug } from "@/lib/activeCondition";
import { markCompletedToday } from "@/lib/localSession";
import { buzz, speak, stopSpeaking, tone } from "@/components/coach/coachVoice";
import { Card, Ring, btnPrimary, btnSecondary } from "@/components/ui/kit";
import type { CoachResult } from "@/components/coach/HoldCoach";

/** Shortest timed hold that still counts when stopped early, matching the camera coach. */
const MIN_PARTIAL_SEC = 5;

const LEAD_IN_MS = 6_000;

/**
 * Doing an exercise without the camera: a hold timer, or a rep counter.
 *
 * Nothing here is measured, so everything it records is marked self-reported
 * and carries no form score. It is still a real record of a real session,
 * which is why it exists at all — an isometric hold has nothing for a camera
 * to see, and plenty of people will not want to prop up a phone every time.
 */
export function ManualCoach({
  exercise,
  onFinish,
  onExit,
  exitHref = "/plan",
}: {
  exercise: CatalogExercise;
  onFinish?: (result: CoachResult) => void;
  onExit?: () => void;
  exitHref?: string;
}) {
  const router = useRouter();
  const dose = exercise.manual;
  const holdSec = dose.kind === "hold" ? dose.holdSec : (dose.holdSec ?? 0);
  // Long doses are ticked off a block at a time: nobody holding a weak arm can tap 100 times.
  const block = dose.kind === "reps" ? (dose.block ?? 1) : 1;
  const doseSets = dose.kind === "reps" ? (dose.sets ?? 1) : 1;
  const target = dose.kind === "hold" ? dose.sets : (dose.reps * doseSets) / block;
  const unit = dose.kind === "hold" ? "Set" : "Rep";
  const timed = holdSec > 0;
  const perSet = target / doseSets;
  // Hands-free: each hold starts by itself, up to the end of the set.
  const auto = dose.kind === "reps" ? dose.auto : undefined;
  const [nextAt, setNextAt] = useState<number | null>(null);

  const [sets, setSets] = useState<SetDetail[]>([]);
  const [runningSince, setRunningSince] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [startedAt] = useState(() => Date.now());
  const spokenRef = useRef<number | null>(null);

  const elapsed = runningSince === null ? 0 : Math.min(holdSec, (now - runningSince) / 1000);


  const bank = (heldSec: number, partial: boolean) => {
    setSets((s) => [...s, { heldMs: Math.round(heldSec * 1000), form: null, partial: partial || undefined }]);
    setRunningSince(null);
    spokenRef.current = null;
    tone(880, 160);
    buzz(100);
  };

  const countRef = useRef(0);
  useEffect(() => {
    countRef.current = sets.length;
  }, [sets.length]);

  // The clock ticks here rather than in render, so banking a finished hold
  // and speaking the countdown happen once each, outside React's render.
  useEffect(() => {
    if (runningSince === null || !timed) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      const el = (t - runningSince) / 1000;
      const left = Math.ceil(holdSec - el);
      if (el >= holdSec) {
        window.clearInterval(id);
        bank(holdSec, false);
        const n = countRef.current + 1;
        const endOfSet = n % perSet === 0;
        if (auto && n < target && !endOfSet) setNextAt(t + auto.relaxSec * 1000);
        if (!auto) speak(n >= target ? "Done. That's all of them." : "Done. Rest, then go again.");
        else if (n >= target) speak(`${auto.release}. That's all of them.`);
        else if (endOfSet) speak(`${auto.release}. That's set ${n / perSet} done. Have a rest.`);
        else speak(`${((n - 1) % perSet) + 1}. ${auto.release}.`);
      } else if (holdSec > 2 && left <= 3 && left > 0 && spokenRef.current !== left) {
        spokenRef.current = left;
        speak(String(left));
      }
    }, 100);
    return () => window.clearInterval(id);
  }, [runningSince, timed, holdSec, target, perSet, auto]);

  useEffect(() => {
    if (nextAt === null || !auto) return;
    const id = window.setTimeout(() => {
      setNextAt(null);
      setNow(Date.now());
      setRunningSince(Date.now());
      speak(auto.go);
    }, Math.max(0, nextAt - Date.now()));
    return () => window.clearTimeout(id);
  }, [nextAt, auto]);

  // A phone that goes to sleep part-way stops counting, and nobody is touching it.
  const handsFree = !!auto && (runningSince !== null || nextAt !== null);
  useEffect(() => {
    if (!handsFree) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    navigator.wakeLock
      ?.request("screen")
      .then((l) => {
        if (over) void l.release();
        else lock = l;
      })
      .catch(() => {});
    return () => {
      over = true;
      void lock?.release();
    };
  }, [handsFree]);

  const start = () => {
    tone(660, 120);
    if (auto) {
      // Time to put the phone down and get into place.
      speak("Get into position.");
      setNextAt(Date.now() + LEAD_IN_MS);
    } else {
      setNow(Date.now());
      setRunningSince(Date.now());
    }
  };

  const finish = () => {
    stopSpeaking();
    const durationMs = Date.now() - startedAt;
    const best = Math.max(0, ...sets.map((s) => s.heldMs));
    const reps = sets.length * block;
    // One entry per set, so it reads the same as a set the camera counted.
    const details: SetDetail[] =
      doseSets === 1
        ? sets
        : Array.from({ length: Math.ceil(sets.length / perSet) }, (_, i) => ({
            heldMs: best,
            form: null,
            partial: sets.length < (i + 1) * perSet || undefined,
          }));
    logExercise({
      conditionSlug: readActiveConditionSlug(),
      exerciseSlug: exercise.slug,
      exerciseName: exercise.name,
      reps,
      sets: dose.kind === "hold" ? sets.length : doseSets === 1 ? 1 : Math.max(1, details.length),
      durationMs,
      avgScore: null,
      selfReported: true,
      target: target * block,
      partialReps: sets.filter((s) => s.partial).length || undefined,
      setDetails: details,
      bestHoldMs: best || undefined,
    });
    if (sets.length > 0) markCompletedToday();
    const result: CoachResult = { reps, partials: 0, sets: details, durationMs };
    if (onFinish) onFinish(result);
    else router.push(exitHref);
  };

  const exit = () => {
    stopSpeaking();
    if (onExit) onExit();
    else router.push(exitHref);
  };

  const complete = sets.length >= target;
  const pct = timed ? (elapsed / holdSec) * 100 : (sets.length / target) * 100;

  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-gradient-to-b from-[#F3F8F4] to-[#EAF3FB]">
      <div className="mx-auto flex min-h-full max-w-md flex-col px-5 pt-[calc(1rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between">
          <button type="button" onClick={exit} aria-label="Close" className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg shadow">
            ×
          </button>
          <span className="font-sans text-sm font-extrabold">{exercise.name}</span>
          <span className="font-sans text-xs font-bold text-ink/50">
            {doseSets === 1
              ? `${unit} ${Math.min(sets.length + 1, target)} of ${target}`
              : `Set ${Math.min(doseSets, Math.floor(sets.length / perSet) + 1)} of ${doseSets}`}
          </span>
        </div>

        {exercise.oneSided && (
          <p className="mt-4 rounded-2xl bg-amber-soft px-3.5 py-3 font-sans text-xs leading-relaxed font-semibold text-ink/80">
            {exercise.oneSided.stop}
          </p>
        )}

        <div className="flex flex-1 flex-col items-center justify-center py-8">
          <Ring pct={pct} size={190} stroke={12}>
            {timed ? `${Math.ceil(holdSec - elapsed)}s` : sets.length * block}
          </Ring>
          <p className="mt-4 text-center font-sans text-sm text-ink/60">
            {complete
              ? "All done. Save when you're ready."
              : nextAt !== null
                ? sets.length % perSet === 0
                  ? "Get into position. It starts by itself."
                  : `${auto?.release}, ready for the next one.`
              : runningSince !== null
                ? exercise.cues[0]
                : auto
                  ? sets.length > 0 && sets.length % perSet === 0
                    ? "That's a set. Have a rest, then start the next one."
                    : `It counts all ${perSet} out loud, so you can put the phone down.`
                : timed
                  ? `Get into position, then start the ${holdSec} second ${dose.kind === "hold" ? "hold" : "rep"}.`
                  : block > 1
                    ? sets.length > 0 && sets.length % perSet === 0
                      ? "That's a set. Have a longer rest before the next one."
                      : sets.length > 0
                        ? `Rest, then do the next ${block}. ${exercise.cues[0]}`
                        : `Do ${block}, then tap. Rest after every ${block}.`
                    : "Tap once for every rep you do."}
          </p>
        </div>

        {sets.length > 0 && (
          <Card className="mb-3 flex flex-wrap gap-1.5 p-3">
            {sets.map((s, i) => (
              <span key={i} className="rounded-full bg-success-soft px-2.5 py-1 font-sans text-[11px] font-bold text-success">
                {block > 1 ? `${(i + 1) * block} reps` : `${unit} ${i + 1}`}
                {timed ? `: ${Math.round(s.heldMs / 1000)}s` : " ✓"}
              </span>
            ))}
          </Card>
        )}

        {!complete &&
          (timed ? (
            handsFree ? (
              <button
                type="button"
                onClick={() => {
                  setNextAt(null);
                  setRunningSince(null);
                  stopSpeaking();
                }}
                className={btnSecondary}
              >
                Pause
              </button>
            ) : runningSince === null ? (
              <button type="button" onClick={start} className={btnPrimary}>
                {auto
                  ? `${sets.length % perSet === 0 ? "Start" : "Carry on with"} set ${Math.floor(sets.length / perSet) + 1}`
                  : `Start ${dose.kind === "hold" ? "hold" : "rep"} ${sets.length + 1}`}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => (elapsed >= MIN_PARTIAL_SEC ? bank(elapsed, true) : setRunningSince(null))}
                className={btnSecondary}
              >
                {elapsed >= MIN_PARTIAL_SEC ? "Stop early (counts as partial)" : "Cancel"}
              </button>
            )
          ) : (
            <button type="button" onClick={() => bank(0, false)} className={btnPrimary}>
              {block > 1 ? `${block} reps done` : "Rep done"}
            </button>
          ))}

        <button
          type="button"
          onClick={finish}
          disabled={runningSince !== null || nextAt !== null}
          className={`${complete ? btnPrimary : "mt-3 w-full font-sans text-xs font-bold text-ink/55"} disabled:opacity-40`}
        >
          {complete ? (onFinish ? "Save and continue" : "Save") : sets.length > 0 ? "Finish and save" : "Skip"}
        </button>
        <p className="mt-3 text-center font-sans text-[11px] text-ink/40">
          Without the camera this is recorded as self-reported.
        </p>
      </div>
    </div>
  );
}
