/**
 * Which part of the camera picture is on screen.
 *
 * The coach fills the screen (object-fit: cover), so on a tall phone the
 * sides of the picture are cut off and on a wide one the top and bottom are.
 * The line-up checks and the framing guide must judge what the person can
 * see, not the whole camera frame: a foot that is in the stream but off the
 * screen is out of frame. When covering would hide too much (a landscape
 * webcam in a narrow portrait window), the coach letterboxes instead.
 *
 * All coordinates are normalised to the raw (unmirrored) video frame. The
 * crop is centred, so mirroring the preview does not change it. Pure, so it's
 * tested.
 */

export interface View {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type Fit = "cover" | "contain";

export const FULL_VIEW: View = { x0: 0, y0: 0, x1: 1, y1: 1 };

/** Cover only while at least this much of each side stays on screen. */
export const MIN_VISIBLE = 0.6;

export function fitView(videoW: number, videoH: number, boxW: number, boxH: number): { fit: Fit; view: View } {
  if (!(videoW > 0 && videoH > 0 && boxW > 0 && boxH > 0)) return { fit: "cover", view: FULL_VIEW };
  const va = videoW / videoH;
  const ba = boxW / boxH;
  if (Math.abs(va - ba) < 1e-6) return { fit: "cover", view: FULL_VIEW };
  if (va > ba) {
    // Picture is wider than the screen: the sides are cut off.
    const f = ba / va;
    if (f < MIN_VISIBLE) return { fit: "contain", view: FULL_VIEW };
    const m = (1 - f) / 2;
    return { fit: "cover", view: { x0: m, y0: 0, x1: 1 - m, y1: 1 } };
  }
  const f = va / ba;
  if (f < MIN_VISIBLE) return { fit: "contain", view: FULL_VIEW };
  const m = (1 - f) / 2;
  return { fit: "cover", view: { x0: 0, y0: m, x1: 1, y1: 1 - m } };
}

export function isFull(v: View): boolean {
  return v.x0 === 0 && v.y0 === 0 && v.x1 === 1 && v.y1 === 1;
}

/** Landmarks re-expressed in on-screen coordinates (0..1 across what is visible). */
export function toView<T extends { x: number; y: number }>(landmarks: T[] | null, v: View): T[] | null {
  if (!landmarks || isFull(v)) return landmarks;
  const sx = 1 / (v.x1 - v.x0);
  const sy = 1 / (v.y1 - v.y0);
  return landmarks.map((p) => (p ? { ...p, x: (p.x - v.x0) * sx, y: (p.y - v.y0) * sy } : p));
}

/** Width over height of the visible region, given the stream's aspect. */
export function viewAspect(videoAspect: number, v: View): number {
  return (videoAspect * (v.x1 - v.x0)) / (v.y1 - v.y0);
}
