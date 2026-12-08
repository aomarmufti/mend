/** iPhone, iPod or iPad. Newer iPads report themselves as a Mac, so check for a touch screen too. */
export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  return /Macintosh/.test(ua) && navigator.maxTouchPoints > 1;
}

/** Running inside the Reknit iPhone app (the Capacitor shell) rather than a browser. */
export function isNativeShell(): boolean {
  return typeof window !== "undefined" && "Capacitor" in window;
}

/**
 * Camera constraints that match how the phone is held. Asking a phone held
 * upright for 1280×720 gives a landscape stream on Android, which the
 * full-screen preview then crops to a narrow strip, so the body is small and
 * the distance check asks people to come too close. Upright, ask for 720×1280.
 * (iOS already rotates the stream to match the phone either way.)
 */
export function coachVideoConstraints(): MediaTrackConstraints {
  const portrait =
    typeof window !== "undefined" &&
    window.matchMedia?.("(orientation: portrait)").matches === true &&
    navigator.maxTouchPoints > 0;
  return portrait
    ? { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 } }
    : { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };
}
