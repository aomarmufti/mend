"use client";

import { useState } from "react";
import {
  BILLING_ENABLED,
  formatPrice,
  restorePurchase,
  startCheckout,
  useBillingConfig,
  type PriceInfo,
} from "@/lib/cloud/billing";
import { useRouter } from "next/navigation";
import { Card, Pill, ProgressBar, btnPrimary, eyebrow } from "@/components/ui/kit";
import { SignInButtons } from "@/components/flow/SignInButtons";
import { track } from "@/lib/analytics";
import { planFor, sessionFor, sessionMinutes } from "@/data/catalog";
import { STROKE_SOURCE_NOTE } from "@/data/strokeExercises";
import { SCAPULAR_SOURCE_NOTE } from "@/data/scapularExercises";
import { WeakSidePicker } from "@/components/exercise/WeakSidePicker";
import {
  TRIAL_DAYS,
  addPlan,
  entitlement,
  setReminder,
  startTrial,
  trialDaysLeft,
  useProfile,
} from "@/lib/profile";

/** Setup step 4: the plan, a reminder time, then the trial. */
export function PlanReady({ conditionSlug, adding }: { conditionSlug: string; adding: boolean }) {
  const router = useRouter();
  const profile = useProfile();
  const plan = planFor(conditionSlug)!;
  const [time, setTime] = useState(profile.reminder ?? "08:00");
  const [restoreNote, setRestoreNote] = useState<string | null>(null);
  const [plan_, setPlanChoice] = useState<"monthly" | "annual">("annual");
  const [busy, setBusy] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const billing = useBillingConfig();
  const paid = BILLING_ENABLED && !!billing?.enabled && !!billing.monthly;
  const full = entitlement(profile) === "full";
  // With paid plans, the trial is one per account and comes from Stripe.
  const trialUsed = paid ? profile.subscription != null : profile.trialStartedAt !== null;
  const trialDays = paid ? (billing?.trialDays ?? 0) : TRIAL_DAYS;
  const left = trialDaysLeft(profile);
  const choice: PriceInfo | null | undefined =
    plan_ === "annual" && billing?.annual ? billing.annual : billing?.monthly;

  const exerciseCount = plan.staged
    ? plan.stages.reduce((n, s) => n + s.exercises.length, 0)
    : sessionFor(plan, "Early").length;
  const minutes = sessionMinutes(sessionFor(plan, "Early"));

  const finish = (withTrial: boolean) => {
    setReminder(time || null);
    if (withTrial) {
      startTrial();
      track("trial_started", { billing: "device" });
    }
    track("plan_created", { adding });
    addPlan(conditionSlug);
    router.push("/today");
  };

  const subscribe = async () => {
    setReminder(time || null);
    addPlan(conditionSlug);
    track("plan_created", { adding });
    track("checkout_started", { plan: billing?.annual ? plan_ : "monthly", trial: !trialUsed });
    setBusy(true);
    setPayError(null);
    const e = await startCheckout(billing?.annual ? plan_ : "monthly", "/today");
    if (e) {
      setPayError(e);
      setBusy(false);
    }
  };

  const restore = async () => {
    setRestoreNote("Checking…");
    const r = await restorePurchase();
    setRestoreNote(
      r === "restored" ? "Subscription restored." : r === "none" ? "No previous purchase found for this account." : r,
    );
  };

  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
      <ProgressBar pct={100} className="mt-1 mb-4" />
      <p className={eyebrow}>Your plan is ready</p>

      <Card className="mt-2">
        <p className="font-display text-lg font-extrabold">{plan.areaLabel}</p>
        <p className="font-sans text-sm text-ink/60">{plan.condition.name}</p>
        <div className="mt-3 flex justify-between font-sans text-xs font-semibold text-ink/70">
          {plan.staged ? <span>3 stages</span> : plan.sessions.length ? <span>{plan.sessions.map((s) => (s.slot === "morning" ? "Morning" : "Night")).join(" + ")}</span> : <span>{plan.daily.length ? "Every day" : "Stretches"}</span>}
          <span>{exerciseCount} exercises</span>
          <span>{minutes} min a day</span>
        </div>
        {!plan.staged && (
          <p className="mt-3 rounded-xl bg-chip px-3 py-2 font-sans text-[11px] leading-relaxed text-ink/60">
            {plan.sessions.length
              ? STROKE_SOURCE_NOTE
              : plan.daily.length
              ? SCAPULAR_SOURCE_NOTE
              : "No clinically sourced programme exists for this condition in Reknit yet, so this plan is general mobility work for the area, not a prescription."}
          </p>
        )}
      </Card>

      {(plan.sessions.length > 0 || plan.daily.length > 0) && (
        <WeakSidePicker pref={plan.daily.length ? "shoulderSide" : "weakSide"} className="mt-2.5" />
      )}

      <Card className="mt-2.5 flex items-center justify-between py-3">
        <label htmlFor="reminder" className="font-sans text-sm font-bold">
          Remind me at
        </label>
        <input
          id="reminder"
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="rounded-full bg-chip px-3 py-1.5 font-sans text-sm font-bold text-ink/70"
        />
      </Card>

      <p className="mt-1.5 px-1 font-sans text-[11px] text-ink/45">
        After your first session you can add a daily event at this time to your phone&apos;s calendar.
      </p>

      {!profile.account ? (
        <Card className="mt-2.5">
          <p className="font-sans text-sm font-extrabold">Sign in to save your plan</p>
          <p className="mt-1 mb-3 font-sans text-xs text-ink/55">
            {trialDays > 0 ? `Then try every plan free for ${trialDays} days.` : "Your plan and progress are saved to your account."}
          </p>
          <SignInButtons compact next={`/start/plan?c=${conditionSlug}${adding ? "&add=1" : ""}`} />
        </Card>
      ) : full ? (
        <Card className="mt-2.5">
          <div className="flex items-center justify-between">
            <p className="font-sans text-sm font-extrabold">
              {left !== null ? "Included in your trial" : "Included in your subscription"}
            </p>
            {left !== null && <Pill tone="ok">{left} days left</Pill>}
          </div>
          <p className="mt-1 font-sans text-xs text-ink/55">Every plan and live camera coaching.</p>
        </Card>
      ) : paid ? (
        <Card className="mt-2.5 bg-white">
          <p className="font-sans text-sm font-extrabold">
            {trialUsed ? "Unlock your full plan" : `Try it free for ${trialDays} days`}
          </p>
          <p className="mt-1 font-sans text-xs leading-relaxed text-ink/60">
            Every plan, live camera coaching and your full progress history.
          </p>
          <div className="mt-3 grid gap-2" role="radiogroup" aria-label="Billing period">
            {billing?.annual && (
              <PriceOption
                selected={plan_ === "annual"}
                onSelect={() => setPlanChoice("annual")}
                title="Yearly"
                price={`${formatPrice(billing.annual)} a year`}
                note={
                  billing.monthly
                    ? `${formatPrice({ ...billing.annual, amount: Math.round(billing.annual.amount / 12) })} a month · save ${Math.max(
                        0,
                        Math.round(100 - (billing.annual.amount / (billing.monthly.amount * 12)) * 100),
                      )}%`
                    : undefined
                }
              />
            )}
            {billing?.monthly && (
              <PriceOption
                selected={plan_ === "monthly" || !billing.annual}
                onSelect={() => setPlanChoice("monthly")}
                title="Monthly"
                price={`${formatPrice(billing.monthly)} a month`}
              />
            )}
          </div>
          <p className="mt-2.5 font-sans text-[11px] leading-relaxed text-ink/50">
            {!trialUsed && trialDays > 0 && choice
              ? `Free for ${trialDays} days, then ${formatPrice(choice)} a ${choice.interval}. `
              : ""}
            Cancel any time in Settings. Payments are handled securely by Stripe.
          </p>
        </Card>
      ) : (
        <Card className="mt-2.5 bg-white">
          <p className="font-sans text-sm font-extrabold">
            {trialUsed ? "Your free trial has ended" : `Try it free for ${TRIAL_DAYS} days`}
          </p>
          <p className="mt-1 font-sans text-xs leading-relaxed text-ink/60">
            Every plan, live camera coaching and your full progress history.
          </p>
        </Card>
      )}

      <div className="flex-1" />

      {payError && (
        <p role="alert" className="mt-4 text-center font-sans text-xs font-semibold text-coral">
          {payError}
        </p>
      )}
      {profile.account && paid && !full && (
        <>
          <button type="button" onClick={subscribe} disabled={busy} className={`${btnPrimary} mt-6`}>
            {busy ? "Opening secure checkout…" : trialUsed ? "Subscribe" : "Start free trial"}
          </button>
          <button
            type="button"
            onClick={() => finish(false)}
            className="mt-3 font-sans text-xs font-bold text-ink/60"
          >
            Not now, continue with the free exercises
          </button>
        </>
      )}
      {profile.account &&
        !(paid && !full) &&
        (full ? (
          <button type="button" onClick={() => finish(false)} className={`${btnPrimary} mt-6`}>
            {adding ? "Add to my plans" : "Go to today"}
          </button>
        ) : trialUsed ? (
          <button type="button" onClick={() => finish(false)} className={`${btnPrimary} mt-6`}>
            Continue with the free exercises
          </button>
        ) : (
          <button type="button" onClick={() => finish(true)} className={`${btnPrimary} mt-6`}>
            Start free trial
          </button>
        ))}
      {profile.account && !full && (
        <button
          type="button"
          onClick={paid ? restore : () => setRestoreNote("No previous purchase found for this account.")}
          className="mt-3 font-sans text-xs font-semibold text-ink/50"
        >
          {restoreNote ?? "Restore purchase"}
        </button>
      )}
    </div>
  );
}

function PriceOption({
  selected,
  onSelect,
  title,
  price,
  note,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  price: string;
  note?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex items-center justify-between rounded-2xl px-3.5 py-3 text-left transition ${
        selected ? "bg-success-soft shadow-[inset_0_0_0_2px_#2FA67F]" : "bg-chip"
      }`}
    >
      <span>
        <span className="block font-sans text-sm font-extrabold">{title}</span>
        {note && <span className="block font-sans text-[11px] font-semibold text-mint-deep">{note}</span>}
      </span>
      <span className="font-sans text-sm font-bold text-ink/75">{price}</span>
    </button>
  );
}
