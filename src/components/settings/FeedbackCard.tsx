"use client";

import { useState } from "react";
import { Card, btnPrimary } from "@/components/ui/kit";
import { accessToken } from "@/lib/cloud/auth";
import { deviceProps } from "@/lib/analytics";
import { useProfile } from "@/lib/profile";
import { CONTACT_EMAIL } from "@/lib/site";

const KINDS = [
  { id: "feedback", label: "Idea or feedback" },
  { id: "problem", label: "Something isn't working" },
  { id: "injury", label: "Pain or injury" },
] as const;

type Kind = (typeof KINDS)[number]["id"];

/** Settings: send feedback, report a problem, or report pain or an injury. */
export function FeedbackCard({ initialKind = "feedback" }: { initialKind?: Kind }) {
  const profile = useProfile();
  const [kind, setKind] = useState<Kind>(initialKind);
  const [message, setMessage] = useState("");
  const [contact, setContact] = useState(profile.account?.email ?? "");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setState("sending");
    setError(null);
    const token = await accessToken();
    const d = deviceProps();
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ kind, message, contact, path: window.location.pathname, device: `${d.os} · ${d.browser}` }),
    }).catch(() => null);
    if (res?.ok) {
      setState("sent");
      setMessage("");
    } else {
      const body = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : {};
      setError(body.error ?? `Couldn't send. You can email us at ${CONTACT_EMAIL}.`);
      setState("idle");
    }
  };

  return (
    <Card className="mt-4 p-5">
      <h2 id="help" className="font-display text-lg font-extrabold">
        Help and feedback
      </h2>
      {state === "sent" ? (
        <div className="mt-2">
          <p className="text-sm font-bold">Thank you, we&apos;ve got it.</p>
          <p className="mt-1 text-sm text-ink/70">
            {kind === "injury"
              ? "Someone from our clinical team will read this. Please don't carry on with the exercise that hurt until you've spoken to a clinician."
              : "We read every message."}
          </p>
          <button type="button" onClick={() => setState("idle")} className="mt-3 text-xs font-bold text-mint-deep">
            Send another
          </button>
        </div>
      ) : (
        <form onSubmit={send} className="mt-3">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="What is this about?">
            {KINDS.map((k) => (
              <button
                key={k.id}
                type="button"
                role="radio"
                aria-checked={kind === k.id}
                onClick={() => setKind(k.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold ${kind === k.id ? "bg-mint-deep text-white" : "bg-chip text-ink/60"}`}
              >
                {k.label}
              </button>
            ))}
          </div>
          {kind === "injury" && (
            <p className="mt-3 rounded-2xl bg-amber-soft px-3.5 py-3 text-xs leading-relaxed text-amber">
              <strong>Stop the exercise that hurt.</strong> If the pain is severe, came on suddenly, or you can&apos;t put
              weight on the limb, call NHS 111 or see a doctor today. In an emergency call 999. Tell us what happened below
              so we can look into it.
            </p>
          )}
          <label htmlFor="fb-message" className="sr-only">
            Message
          </label>
          <textarea
            id="fb-message"
            required
            rows={4}
            maxLength={4000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={
              kind === "injury"
                ? "Which exercise, what you felt, and when it started"
                : kind === "problem"
                  ? "What happened, and what you expected"
                  : "What would make Reknit better for you?"
            }
            className="mt-3 w-full rounded-2xl bg-white px-3.5 py-3 text-sm shadow-[inset_0_0_0_1px_rgba(30,42,50,0.12)] outline-none focus:shadow-[inset_0_0_0_2px_#2FA67F]"
          />
          <label htmlFor="fb-contact" className="mt-2 block text-xs font-bold text-ink/60">
            Email for a reply (optional)
          </label>
          <input
            id="fb-contact"
            type="email"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            className="mt-1 w-full rounded-full bg-white px-4 py-2.5 text-sm shadow-[inset_0_0_0_1px_rgba(30,42,50,0.12)] outline-none focus:shadow-[inset_0_0_0_2px_#2FA67F]"
          />
          {error && (
            <p role="alert" className="mt-2 text-xs font-semibold text-coral">
              {error}
            </p>
          )}
          <button type="submit" disabled={state === "sending" || !message.trim()} className={`${btnPrimary} mt-3`}>
            {state === "sending" ? "Sending…" : "Send"}
          </button>
        </form>
      )}
    </Card>
  );
}
