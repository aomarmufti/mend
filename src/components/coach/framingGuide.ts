/**
 * The on-screen line-up guide (ticket 70): drawn from the same numbers the
 * line-up checks use, so it can never ask for something the checks don't.
 *
 * - A centre column: the body's centre has to sit inside it (CENTRE_TOL).
 * - Two bands along the body's length, top and bottom: with the head in one
 *   and the feet in the other, the body spans between minExtent and
 *   maxExtent of the frame, which is exactly the distance check.
 *
 * Everything is in the model's raw (un-mirrored) image coordinates, 0 to 1,
 * the space the canvas draws in before CSS mirrors it. Pure, so it's tested.
 */

import { CENTRE_TOL, type SetupAssessment, type SetupSpec } from "./setupCheck";

const SWITCH_RATIO = 1.25;

export interface FramingGuide {
  /** "vertical" for someone standing, "horizontal" for someone lying down. */
  axis: "vertical" | "horizontal";
  /** The centring column, as an x range (symmetric, so mirroring keeps it). */
  column: [number, number];
  /** Where the head (or one end) should land, along the axis. */
  startBand: [number, number];
  /** Where the feet (or the other end) should land, along the axis. */
  endBand: [number, number];
  /** The body's ends along the axis right now, or null before it is seen. */
  body: [number, number] | null;
  /** The body centre, raw coords, or null. */
  marker: { x: number; y: number } | null;
  /** Across the axis: the strip the guide is drawn in (the body's width, or height lying down). */
  lane: [number, number];
  distanceOk: boolean;
  framingOk: boolean;
}

export function framingGuide(
  a: Pick<SetupAssessment, "box" | "centre" | "checks">,
  spec: Pick<SetupSpec, "minExtent" | "maxExtent">,
  posture: "standing" | "lying",
  /** Where the bands are centred along the axis (smoothed by the caller); defaults to the body's centre. */
  along?: number,
  /** The axis drawn last frame, so a lean doesn't flip the guide back and forth. */
  prevAxis?: FramingGuide["axis"],
): FramingGuide {
  const box = a.box ?? null;
  const preferred: FramingGuide["axis"] = prevAxis ?? (posture === "lying" ? "horizontal" : "vertical");
  let axis = preferred;
  if (box) {
    const w = box.maxX - box.minX;
    const h = box.maxY - box.minY;
    // Only turn the guide when the body is clearly longer the other way.
    if (preferred === "vertical" && w > h * SWITCH_RATIO) axis = "horizontal";
    if (preferred === "horizontal" && h > w * SWITCH_RATIO) axis = "vertical";
  }
  const body: [number, number] | null = box ? (axis === "vertical" ? [box.minY, box.maxY] : [box.minX, box.maxX]) : null;
  const mid = along ?? (body ? (body[0] + body[1]) / 2 : 0.5);
  const hiHalf = spec.maxExtent / 2;
  const loHalf = spec.minExtent / 2;
  const ok = (id: string) => a.checks.find((c) => c.id === id)?.ok ?? false;
  const pad = 0.04;
  const lane: [number, number] = box
    ? axis === "vertical"
      ? [0.5 - CENTRE_TOL, 0.5 + CENTRE_TOL]
      : [Math.max(0, box.minY - pad), Math.min(1, box.maxY + pad)]
    : axis === "vertical"
      ? [0.5 - CENTRE_TOL, 0.5 + CENTRE_TOL]
      : [0.46, 0.74];
  return {
    axis,
    column: [0.5 - CENTRE_TOL, 0.5 + CENTRE_TOL],
    startBand: [mid - hiHalf, mid - loHalf],
    endBand: [mid + loHalf, mid + hiHalf],
    body,
    marker: a.centre,
    lane,
    distanceOk: ok("distance"),
    framingOk: ok("framing"),
  };
}

const MINT = "52, 211, 153";
const AMBER = "251, 191, 36";

/** Draw the guide on the coach canvas, in raw image space (CSS mirrors it). */
export function drawFramingGuide(ctx: CanvasRenderingContext2D, w: number, h: number, g: FramingGuide) {
  const dist = g.distanceOk ? MINT : AMBER;
  const frame = g.framingOk ? MINT : "255, 255, 255";
  const px = (v: number) => v * w;
  const py = (v: number) => v * h;
  ctx.save();
  ctx.lineWidth = Math.max(2, w / 240);

  if (g.axis === "vertical") {
    const x0 = px(g.column[0]);
    const x1 = px(g.column[1]);
    // Centre column.
    ctx.fillStyle = `rgba(${frame}, 0.07)`;
    ctx.fillRect(x0, 0, x1 - x0, h);
    ctx.setLineDash([py(0.012), py(0.012)]);
    ctx.strokeStyle = `rgba(${frame}, 0.45)`;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.lineTo(x0, h);
    ctx.moveTo(x1, 0);
    ctx.lineTo(x1, h);
    ctx.stroke();
    ctx.setLineDash([]);
    // Head and feet zones.
    ctx.fillStyle = `rgba(${dist}, 0.16)`;
    for (const [a, b] of [g.startBand, g.endBand]) ctx.fillRect(x0, py(a), x1 - x0, py(b) - py(a));
    // Where the head and feet are now.
    if (g.body) {
      ctx.strokeStyle = `rgba(${dist}, 0.95)`;
      ctx.beginPath();
      for (const y of g.body) {
        ctx.moveTo(x0, py(y));
        ctx.lineTo(x1, py(y));
      }
      ctx.stroke();
    }
  } else {
    // Longer than tall (lying down, or a deep lunge): the same idea on its
    // side, spanning the body's height. The centre column is two thin lines.
    const y0 = py(g.lane[0]);
    const y1 = py(g.lane[1]);
    ctx.setLineDash([py(0.012), py(0.012)]);
    ctx.strokeStyle = `rgba(${frame}, 0.45)`;
    ctx.beginPath();
    for (const x of g.column) {
      ctx.moveTo(px(x), y0);
      ctx.lineTo(px(x), y1);
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(${dist}, 0.16)`;
    for (const [a, b] of [g.startBand, g.endBand]) ctx.fillRect(px(a), y0, px(b) - px(a), y1 - y0);
    if (g.body) {
      ctx.strokeStyle = `rgba(${dist}, 0.95)`;
      ctx.beginPath();
      for (const x of g.body) {
        ctx.moveTo(px(x), y0);
        ctx.lineTo(px(x), y1);
      }
      ctx.stroke();
    }
  }

  // Body centre.
  if (g.marker) {
    const r = Math.max(6, w / 70);
    ctx.fillStyle = `rgba(${frame}, 0.95)`;
    ctx.beginPath();
    ctx.arc(px(g.marker.x), py(g.marker.y), r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
