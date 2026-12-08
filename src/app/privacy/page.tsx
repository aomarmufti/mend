export const metadata = { title: "Privacy — Reknit" };

const sections: { h: string; p: string[] }[] = [
  {
    h: "The short version",
    p: [
      "Your camera video is analysed on your device and is never recorded, uploaded or stored.",
      "If you create an account, your plan and progress are saved to it so they follow you between devices. They are stored in the EU, protected so only you can read them, and you can download or delete them at any time.",
      "We do not sell or share your data, and we do not use advertising or third-party tracking.",
    ],
  },
  {
    h: "What the camera does",
    p: [
      "The camera coach reads your body position frame by frame to check your form. Frames are processed in memory and discarded straight away. Nothing is saved and nothing leaves your device.",
    ],
  },
  {
    h: "What we keep",
    p: [
      "Your chosen area and condition, pain scores, completed sessions, exercise results and app settings. This is health information, so we only use it with your explicit consent (UK GDPR Article 9) and only to run your plan.",
      "Without an account, it stays only in this app on your device. With an account, it is also stored in your account with our database provider, Supabase, on servers in the EU (Ireland), with row-level security so it can only be read with your sign-in.",
    ],
  },
  {
    h: "Your account",
    p: [
      "When you sign in with Apple, Google or email we receive your name (if the provider shares it) and your email address. Apple's Hide My Email addresses work. We use these only to run your account and contact you about it.",
    ],
  },
  {
    h: "Payments",
    p: [
      "Subscriptions are handled by Stripe. Your card details go to Stripe and never reach us. We keep your subscription's status and dates so the app knows what you have access to.",
    ],
  },
  {
    h: "Usage data",
    p: [
      "To improve the app, it can send anonymous usage events, such as which setup step was reached, whether a session was completed, and how long the camera took to start on your type of phone and browser. Each device gets a random ID that is not linked to your account. No health information, no exercise or condition names, and nothing that identifies you is included. They are stored with the rest of our data in the EU, not with an analytics company.",
      "You can turn this off in Settings > Share anonymous usage data. It is also off if your browser sends a Do Not Track or Global Privacy Control signal.",
    ],
  },
  {
    h: "Feedback and safety reports",
    p: [
      "If you send feedback or report a problem or an injury in Settings, we store your message, the email you give for a reply, and your phone and browser type, so we can respond and act on it. Injury reports are reviewed by our clinical lead.",
    ],
  },
  {
    h: "Reminder notifications",
    p: [
      "If you turn on daily notifications, we store the address your browser gives us for delivering them, your reminder time and your time zone, and, if you are signed in, your account, so we can skip the reminder on days you have already trained. The notification is delivered by your browser or phone maker's push service (for example Apple, Google or Mozilla) and never names your condition. Turning notifications off, or deleting your account, deletes this.",
    ],
  },
  {
    h: "The waitlist",
    p: [
      "If you join the waitlist, we store your email address, and the page you joined from (for example a QR code), so we can send you a confirmation, invite you to try early versions of the app, and tell you when it is ready. We use it for nothing else and don't sell or share it. We use an email-sending service to deliver those emails, and it handles your address only for that. To have your address removed, email reknit.support@gmail.com.",
    ],
  },
  {
    h: "Crash reports",
    p: [
      "If the app hits an error, it can send the error message, the page address and your browser type to our server so we can fix it. It never includes your health information, your camera or your name.",
    ],
  },
  {
    h: "Who processes data for us",
    p: [
      "Supabase (database and sign-in, EU), Vercel (hosting), Stripe (payments) and Resend (email). Each processes data only on our instructions.",
    ],
  },
  {
    h: "Delete your data",
    p: [
      "Settings > Delete all my data removes your plan and history from this device and from your account. Settings > Delete my account also closes the account and cancels any subscription straight away. Without an account, deleting the app removes everything.",
    ],
  },
  {
    h: "Not medical advice",
    p: [
      "Reknit supports general exercise and is not a medical device or a substitute for a clinician. If pain is severe, sudden or getting worse, stop and seek medical advice.",
    ],
  },
  {
    h: "Your rights",
    p: [
      "You can download a copy of your data (Settings > Download my data), correct it, and delete it (Settings > Delete all my data, or Delete my account) at any time. You can withdraw consent in Settings. You can also complain to the Information Commissioner's Office (ico.org.uk).",
    ],
  },
  {
    h: "Contact",
    p: ["Questions about privacy: reknit.support@gmail.com"],
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto min-h-screen max-w-md px-6 pt-[calc(1.5rem+env(safe-area-inset-top))] pb-12 font-sans text-ink">
      <h1 className="font-display text-3xl font-extrabold">Privacy</h1>
      <p className="mt-1 text-sm text-ink/60">Last updated 8 December 2026</p>
      {sections.map((s) => (
        <section key={s.h} className="mt-6">
          <h2 className="font-display text-lg font-extrabold">{s.h}</h2>
          {s.p.map((t) => (
            <p key={t} className="mt-2 text-[15px] leading-relaxed text-ink/80">
              {t}
            </p>
          ))}
        </section>
      ))}
    </main>
  );
}
