"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AppleIcon, GoogleIcon, btnDark, btnSecondary } from "@/components/ui/kit";
import { signIn, type Provider } from "@/lib/profile";
import {
  sendEmailSignIn,
  signInWithProvider,
  useProviderSettings,
  verifyEmailCode,
  type OAuthProvider,
} from "@/lib/cloud/auth";
import { isNativeShell } from "@/lib/device";
import { track } from "@/lib/analytics";

function MailIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="3" />
      <path d="m4 7 8 6 8-6" />
    </svg>
  );
}

/**
 * Sign-in buttons. Each one appears only when its provider is switched on in
 * the Supabase project. With none switched on (a local demo), the buttons fall
 * back to a device-only sign-in so the flow can still be walked through.
 */
export function SignInButtons({
  next = "/start",
  compact = false,
  dark = false,
}: {
  next?: string;
  compact?: boolean;
  /** On a dark background (the welcome screen). */
  dark?: boolean;
}) {
  const router = useRouter();
  const settings = useProviderSettings();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");

  const anyReal = !!settings && (settings.google || settings.apple || settings.email);
  // Google refuses sign-in inside embedded web views, which is what the
  // iPhone app is, so it is offered there only if nothing else is.
  const native = isNativeShell();
  const showGoogle = !settings || !anyReal || (settings.google && !(native && (settings.apple || settings.email)));
  const showApple = !settings || !anyReal || settings.apple;
  const showEmail = !!settings?.email;

  const local = (provider: Provider) => {
    track("signin_started", { provider, local: true });
    signIn(provider);
    router.push(next);
  };

  const oauth = async (provider: OAuthProvider) => {
    if (!settings) return;
    if (!anyReal) return local(provider);
    setError(null);
    setBusy(provider);
    track("signin_started", { provider });
    const e = await signInWithProvider(provider, next);
    // On success the browser is already leaving for the provider.
    if (e) {
      setError(e);
      setBusy(null);
    }
  };

  const sendLink = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Enter a valid email address.");
      return;
    }
    setError(null);
    setBusy("email");
    track("signin_started", { provider: "email" });
    const e = await sendEmailSignIn(email, next);
    setBusy(null);
    if (e) setError(e);
    else setSent(true);
  };

  const checkCode = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setError(null);
    setBusy("code");
    const e = await verifyEmailCode(email, code);
    setBusy(null);
    if (e) setError("That code didn't work. Check it, or use the link in the email.");
    else router.push(next);
  };

  const size = compact ? " py-2.5 text-xs" : "";
  const input =
    "w-full rounded-full bg-white px-4 py-3 font-sans text-sm text-ink shadow-[inset_0_0_0_1px_rgba(30,42,50,0.12)] outline-none focus:shadow-[inset_0_0_0_2px_#2FA67F]";
  const note = `mt-2 text-center font-sans text-xs ${dark ? "text-white/75" : "text-ink/60"}`;

  if (emailOpen) {
    return (
      <div className="grid gap-2.5">
        {!sent ? (
          <form onSubmit={sendLink} className="grid gap-2.5">
            <label htmlFor="signin-email" className="sr-only">
              Email address
            </label>
            <input
              id="signin-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={input}
            />
            <button type="submit" disabled={busy === "email"} className={btnDark + size}>
              {busy === "email" ? "Sending…" : "Email me a sign-in link"}
            </button>
          </form>
        ) : (
          <form onSubmit={checkCode} className="grid gap-2.5">
            <p className={note.replace("mt-2 ", "")}>
              We sent a link to <strong>{email}</strong>. Open it on this device, or enter the code from the email.
            </p>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder="6-digit code"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
              className={`${input} text-center tracking-[0.3em]`}
            />
            <button type="submit" disabled={code.length < 6 || busy === "code"} className={btnDark + size}>
              {busy === "code" ? "Checking…" : "Sign in"}
            </button>
          </form>
        )}
        {error && <p role="alert" className={note}>{error}</p>}
        <button
          type="button"
          onClick={() => {
            setEmailOpen(false);
            setSent(false);
            setError(null);
          }}
          className={`font-sans text-xs font-bold ${dark ? "text-white/80" : "text-ink/55"}`}
        >
          ← Other ways to sign in
        </button>
      </div>
    );
  }

  const count = [showApple, showGoogle, showEmail].filter(Boolean).length;
  return (
    <div>
      <div className={compact && count > 1 ? `grid gap-2 ${count === 3 ? "grid-cols-3" : "grid-cols-2"}` : "grid gap-2.5"}>
        {showApple && (
          <button type="button" onClick={() => oauth("apple")} disabled={busy !== null} className={btnDark + size}>
            <AppleIcon /> {busy === "apple" ? "Opening…" : compact ? "Apple" : "Continue with Apple"}
          </button>
        )}
        {showGoogle && (
          <button
            type="button"
            onClick={() => oauth("google")}
            disabled={busy !== null}
            className={btnSecondary + size + (compact ? " ring-1 ring-[#DCE6EA]" : "")}
          >
            <GoogleIcon /> {busy === "google" ? "Opening…" : compact ? "Google" : "Continue with Google"}
          </button>
        )}
        {showEmail && (
          <button
            type="button"
            onClick={() => setEmailOpen(true)}
            disabled={busy !== null}
            className={btnSecondary + size + (compact ? " ring-1 ring-[#DCE6EA]" : "")}
          >
            <MailIcon /> {compact ? "Email" : "Continue with email"}
          </button>
        )}
      </div>
      {error && <p role="alert" className={note}>{error}</p>}
    </div>
  );
}
