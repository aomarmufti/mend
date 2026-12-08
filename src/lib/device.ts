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
