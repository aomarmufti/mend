import type { NormalizedLandmark } from "@mediapipe/tasks-vision";

/**
 * The avatar: a stylised figure that moves the way the person moves, drawn instead of
 * the camera picture. Everyone gets the same body. Only the direction of each limb is
 * taken from the tracked pose; the lengths are fixed in proportion to the torso, so
 * the figure looks the same whatever someone's build, and a limb pointing at the
 * camera doesn't shrink to nothing.
 */

export type HairStyle = "short" | "long" | "bun" | "none";

export interface AvatarLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  top: string;
  pants: string;
}

export const SKIN_TONES = ["#F5D0B5", "#E8B48A", "#C98B5E", "#A8693F", "#7B4A2D", "#4E2E1D"];
export const HAIR_COLORS = ["#1B1B1F", "#4A2F1B", "#8A5A2B", "#C9A24B", "#B5472F", "#8E8E93"];
export const TOP_COLORS = ["#34D3A0", "#4A9FE0", "#F0A24A", "#E26D6D", "#A78BFA", "#F3F4F6"];
export const PANTS_COLORS = ["#5B7186", "#7C8FA3", "#7E9460", "#B05F63", "#5568B5", "#3A3F47"];
export const HAIR_STYLES: HairStyle[] = ["short", "long", "bun", "none"];

export const DEFAULT_LOOK: AvatarLook = {
  skin: SKIN_TONES[1],
  hair: HAIR_COLORS[1],
  hairStyle: "short",
  top: TOP_COLORS[0],
  pants: PANTS_COLORS[0],
};

const HEX = /^#[0-9a-fA-F]{6}$/;

/** Reads a stored look, falling back to the default for anything that isn't valid. */
export function cleanLook(raw: unknown): AvatarLook {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Record<keyof AvatarLook, unknown>>;
  const colour = (v: unknown, fallback: string) => (typeof v === "string" && HEX.test(v) ? v : fallback);
  return {
    skin: colour(r.skin, DEFAULT_LOOK.skin),
    hair: colour(r.hair, DEFAULT_LOOK.hair),
    hairStyle: HAIR_STYLES.includes(r.hairStyle as HairStyle) ? (r.hairStyle as HairStyle) : DEFAULT_LOOK.hairStyle,
    top: colour(r.top, DEFAULT_LOOK.top),
    pants: colour(r.pants, DEFAULT_LOOK.pants),
  };
}

export interface Pt {
  x: number;
  y: number;
}

/** Index 0 is the person's left, 1 the right, as the pose model labels them. */
export interface Rig {
  torso: number;
  hip: Pt;
  shoulder: Pt;
  head: Pt;
  headRadius: number;
  facing: 1 | -1;
  sh: [Pt, Pt];
  hp: [Pt, Pt];
  elbow: [Pt, Pt];
  wrist: [Pt, Pt];
  knee: [Pt, Pt];
  ankle: [Pt, Pt];
  toe: [Pt, Pt];
}

/** Body proportions in torso lengths (shoulder to hip). The same for everyone. */
export const BODY = {
  neck: 0.16,
  headRadius: 0.27,
  upperArm: 0.58,
  forearm: 0.5,
  thigh: 0.8,
  shin: 0.76,
  foot: 0.3,
  shoulderMax: 0.45,
  hipMax: 0.32,
} as const;

const VISIBLE = 0.35;
const IDX = { nose: 0, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24, lk: 25, rk: 26, la: 27, ra: 28, lf: 31, rf: 32 };

const add = (a: Pt, b: Pt): Pt => ({ x: a.x + b.x, y: a.y + b.y });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const mul = (a: Pt, k: number): Pt => ({ x: a.x * k, y: a.y * k });
const len = (a: Pt) => Math.hypot(a.x, a.y);
const unit = (a: Pt): Pt => {
  const l = len(a);
  return l < 1e-6 ? { x: 0, y: 1 } : { x: a.x / l, y: a.y / l };
};
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const clampLen = (v: Pt, max: number): Pt => (len(v) > max ? mul(unit(v), max) : v);

function seen(lm: NormalizedLandmark[], i: number, w: number, h: number): Pt | null {
  const p = lm[i];
  if (!p || (typeof p.visibility === "number" ? p.visibility : 1) < VISIBLE) return null;
  return { x: p.x * w, y: p.y * h };
}

/** How quickly the figure follows the person. 1 is instant, lower is smoother. */
const FOLLOW = 0.5;

/**
 * Builds this frame's figure from the tracked pose, in pixels of the `w` by `h` frame.
 * `prev` is the figure from the last frame: it smooths the movement and stands in for
 * any joint that isn't visible this frame. Returns null until a torso has been seen.
 */
export function retarget(lm: NormalizedLandmark[], w: number, h: number, prev: Rig | null, follow = FOLLOW): Rig | null {
  const P = (k: keyof typeof IDX) => seen(lm, IDX[k], w, h);
  const ls = P("ls"), rs = P("rs"), lh = P("lh"), rh = P("rh");
  const shoulderObs = ls && rs ? mid(ls, rs) : (ls ?? rs);
  const hipObs = lh && rh ? mid(lh, rh) : (lh ?? rh);
  if (!shoulderObs || !hipObs) return prev;

  const rawTorso = Math.max(8, len(sub(shoulderObs, hipObs)));
  const torso = prev ? prev.torso + (rawTorso - prev.torso) * 0.25 : rawTorso;
  const up = unit(sub(shoulderObs, hipObs));
  const hip = prev ? lerp(prev.hip, hipObs, follow) : hipObs;
  const shoulder = add(hip, mul(up, torso));

  const nose = P("nose");
  let headDir = nose ? unit(sub(nose, shoulderObs)) : up;
  if (headDir.x * up.x + headDir.y * up.y < 0.3) headDir = up;
  const headRadius = BODY.headRadius * torso;
  const headTarget = add(shoulder, mul(headDir, (BODY.neck + BODY.headRadius) * torso));
  const head = prev ? lerp(prev.head, headTarget, follow) : headTarget;
  // Which way they face only flips on a clear difference, so it never flickers when side-on.
  const noseOff = nose ? nose.x - shoulderObs.x : 0;
  const facing: 1 | -1 = nose && Math.abs(noseOff) > 0.12 * torso ? (noseOff >= 0 ? 1 : -1) : (prev?.facing ?? 1);

  const out: Rig = {
    torso,
    hip,
    shoulder,
    head,
    headRadius,
    facing,
    sh: [shoulder, shoulder],
    hp: [hip, hip],
    elbow: prev ? [...prev.elbow] : [shoulder, shoulder],
    wrist: prev ? [...prev.wrist] : [shoulder, shoulder],
    knee: prev ? [...prev.knee] : [hip, hip],
    ankle: prev ? [...prev.ankle] : [hip, hip],
    toe: prev ? [...prev.toe] : [hip, hip],
  };

  const sides = [
    { s: ls, e: P("le"), wr: P("lw"), hp: lh, k: P("lk"), a: P("la"), f: P("lf") },
    { s: rs, e: P("re"), wr: P("rw"), hp: rh, k: P("rk"), a: P("ra"), f: P("rf") },
  ];
  const ease = (old: Pt | undefined, next: Pt) => (old ? lerp(old, next, follow) : next);
  // With the camera picture behind the figure it must sit on the person's real limbs, so a
  // segment takes its measured length (foreshortening included), kept within sane bounds.
  const seg = (a: Pt | null, b: Pt | null, std: number) => (a && b ? Math.max(0.5 * std, Math.min(1.35 * std, len(sub(b, a)))) : std);

  sides.forEach((sd, i) => {
    // The two shoulders and hips keep their observed spread, so front-on and side-on both read.
    const shOff = sd.s ? clampLen(sub(sd.s, shoulderObs), BODY.shoulderMax * torso) : { x: 0, y: 0 };
    const hpOff = sd.hp ? clampLen(sub(sd.hp, hipObs), BODY.hipMax * torso) : { x: 0, y: 0 };
    const sh = add(shoulder, shOff);
    const hp = add(hip, hpOff);
    out.sh[i] = sh;
    out.hp[i] = hp;

    // Arm: an unseen arm hangs down rather than freezing in the air.
    const elbowDir = sd.s && sd.e ? unit(sub(sd.e, sd.s)) : sd.e ? null : { x: 0, y: 1 };
    if (elbowDir) {
      const elbow = add(sh, mul(elbowDir, seg(sd.s, sd.e, BODY.upperArm * torso)));
      const wristDir = sd.e && sd.wr ? unit(sub(sd.wr, sd.e)) : elbowDir;
      out.elbow[i] = ease(prev?.elbow[i], elbow);
      out.wrist[i] = ease(prev?.wrist[i], add(out.elbow[i], mul(wristDir, seg(sd.e, sd.wr, BODY.forearm * torso))));
    }
    // Leg.
    const kneeDir = sd.hp && sd.k ? unit(sub(sd.k, sd.hp)) : sd.k ? null : { x: 0, y: 1 };
    if (kneeDir) {
      const knee = add(hp, mul(kneeDir, seg(sd.hp, sd.k, BODY.thigh * torso)));
      const ankleDir = sd.k && sd.a ? unit(sub(sd.a, sd.k)) : kneeDir;
      out.knee[i] = ease(prev?.knee[i], knee);
      const ankle = add(out.knee[i], mul(ankleDir, seg(sd.k, sd.a, BODY.shin * torso)));
      out.ankle[i] = ease(prev?.ankle[i], ankle);
      // A foot sits roughly square to the shin, pointing the way they face. The tracked toe
      // is noisy, so it is only used when it agrees with that.
      const shinDir = unit(sub(out.ankle[i], out.knee[i]));
      const square = { x: shinDir.y, y: -shinDir.x };
      const forward = square.x * facing >= 0 ? square : mul(square, -1);
      let footDir = forward;
      if (sd.a && sd.f) {
        const seenDir = unit(sub(sd.f, sd.a));
        if (seenDir.x * forward.x + seenDir.y * forward.y > 0.7) footDir = seenDir;
      }
      out.toe[i] = ease(prev?.toe[i], add(out.ankle[i], mul(footDir, BODY.foot * torso)));
    }
  });
  return out;
}

/** A neutral standing figure, for previews and for before anyone is tracked. */
export function neutralRig(w: number, h: number): Rig {
  const torso = h * 0.24;
  const hip: Pt = { x: w / 2, y: h * 0.52 };
  const shoulder: Pt = { x: w / 2, y: hip.y - torso };
  const sp = torso * 0.34;
  const hs = torso * 0.2;
  const leg = (side: -1 | 1) => {
    const hp = { x: hip.x + side * hs, y: hip.y };
    const knee = { x: hp.x, y: hp.y + BODY.thigh * torso };
    const ankle = { x: knee.x, y: knee.y + BODY.shin * torso };
    return { hp, knee, ankle, toe: { x: ankle.x + 0.2 * torso * side, y: ankle.y + 0.04 * torso } };
  };
  const arm = (side: -1 | 1) => {
    const sh = { x: shoulder.x + side * sp, y: shoulder.y };
    const elbow = { x: sh.x + side * 0.1 * torso, y: sh.y + BODY.upperArm * torso };
    return { sh, elbow, wrist: { x: elbow.x + side * 0.06 * torso, y: elbow.y + BODY.forearm * torso } };
  };
  const [l, r] = [leg(-1), leg(1)];
  const [al, ar] = [arm(-1), arm(1)];
  return {
    torso,
    hip,
    shoulder,
    head: { x: shoulder.x, y: shoulder.y - (BODY.neck + BODY.headRadius) * torso },
    headRadius: BODY.headRadius * torso,
    facing: 1,
    sh: [al.sh, ar.sh],
    hp: [l.hp, r.hp],
    elbow: [al.elbow, ar.elbow],
    wrist: [al.wrist, ar.wrist],
    knee: [l.knee, r.knee],
    ankle: [l.ankle, r.ankle],
    toe: [l.toe, r.toe],
  };
}

// ---------------------------------------------------------------------------
// Motion: filter the tracking, then glide the figure at the screen's own frame rate.
// ---------------------------------------------------------------------------

/**
 * One Euro filter: strong smoothing while a joint is steady, little while it is moving
 * fast, so a still body doesn't shimmer and a moving one doesn't lag.
 */
class OneEuro {
  private lastT: number | null = null;
  private prev = 0;
  private x = 0;
  private dx = 0;
  constructor(
    private minCutoff = 0.8,
    private beta = 12,
    private dCutoff = 1,
  ) {}
  reset() {
    this.lastT = null;
  }
  private static alpha(dt: number, cutoff: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  filter(value: number, t: number): number {
    if (this.lastT === null) {
      this.lastT = t;
      this.prev = value;
      this.x = value;
      this.dx = 0;
      return value;
    }
    const dt = Math.max(1e-3, t - this.lastT);
    this.lastT = t;
    const raw = (value - this.prev) / dt;
    this.prev = value;
    this.dx += OneEuro.alpha(dt, this.dCutoff) * (raw - this.dx);
    this.x += OneEuro.alpha(dt, this.minCutoff + this.beta * Math.abs(this.dx)) * (value - this.x);
    return this.x;
  }
}

const POSE_POINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];

function cloneRig(r: Rig): Rig {
  const c = (a: [Pt, Pt]): [Pt, Pt] => [{ ...a[0] }, { ...a[1] }];
  return {
    torso: r.torso,
    hip: { ...r.hip },
    shoulder: { ...r.shoulder },
    head: { ...r.head },
    headRadius: r.headRadius,
    facing: r.facing,
    sh: c(r.sh),
    hp: c(r.hp),
    elbow: c(r.elbow),
    wrist: c(r.wrist),
    knee: c(r.knee),
    ankle: c(r.ankle),
    toe: c(r.toe),
  };
}

function approach(a: Rig, b: Rig, t: number): Rig {
  const p = (x: Pt, y: Pt) => lerp(x, y, t);
  const pair = (x: [Pt, Pt], y: [Pt, Pt]): [Pt, Pt] => [p(x[0], y[0]), p(x[1], y[1])];
  return {
    torso: a.torso + (b.torso - a.torso) * t,
    hip: p(a.hip, b.hip),
    shoulder: p(a.shoulder, b.shoulder),
    head: p(a.head, b.head),
    headRadius: a.headRadius + (b.headRadius - a.headRadius) * t,
    facing: b.facing,
    sh: pair(a.sh, b.sh),
    hp: pair(a.hp, b.hp),
    elbow: pair(a.elbow, b.elbow),
    wrist: pair(a.wrist, b.wrist),
    knee: pair(a.knee, b.knee),
    ankle: pair(a.ankle, b.ankle),
    toe: pair(a.toe, b.toe),
  };
}

/** How long the figure takes to catch up with a new reading. About two detection frames. */
const GLIDE_MS = 55;
/** After this long without a reading, the figure fades to a faint placeholder. */
const LOST_MS = 800;

/**
 * Keeps the avatar moving smoothly. Readings arrive at the camera's pace (often 15 to
 * 30 a second) and carry a little noise. Each one is filtered, becomes the figure's
 * target, and the figure on screen glides towards it every display frame, so the
 * motion stays smooth at the screen's full rate whatever the tracker is doing.
 */
export class AvatarAnimator {
  private filters = new Map<number, { x: OneEuro; y: OneEuro }>();
  private target: Rig | null = null;
  private shown: Rig | null = null;
  private lastReading: NormalizedLandmark[] | null = null;
  private lastSeenAt = 0;
  private lastNow = 0;
  private presence = 0;

  /** Call once per display frame with the newest reading (or null when nobody is tracked). */
  update(lm: NormalizedLandmark[] | null, w: number, h: number, now: number) {
    const dt = this.lastNow ? Math.min(120, Math.max(1, now - this.lastNow)) : 16;
    this.lastNow = now;

    if (lm && lm.length > 0 && lm !== this.lastReading) {
      this.lastReading = lm;
      this.lastSeenAt = now;
      const t = now / 1000;
      const filtered = lm.slice();
      for (const i of POSE_POINTS) {
        const p = lm[i];
        const f = this.filters.get(i) ?? { x: new OneEuro(), y: new OneEuro() };
        this.filters.set(i, f);
        if (!p || (typeof p.visibility === "number" ? p.visibility : 1) < VISIBLE) {
          f.x.reset();
          f.y.reset();
          continue;
        }
        filtered[i] = { ...p, x: f.x.filter(p.x, t), y: f.y.filter(p.y, t) };
      }
      // The filter has already smoothed the joints, so the figure takes them as they are.
      const rig = retarget(filtered, w, h, this.target, 1);
      if (rig) {
        this.target = rig;
        if (!this.shown) this.shown = cloneRig(rig);
      }
    }

    if (this.target && this.shown) this.shown = approach(this.shown, this.target, 1 - Math.exp(-dt / GLIDE_MS));
    const present = this.target !== null && now - this.lastSeenAt < LOST_MS ? 1 : 0;
    this.presence += (present - this.presence) * (1 - Math.exp(-dt / 220));
  }

  /** The figure as it is on screen right now, or null before anyone has been seen. */
  get current(): Rig | null {
    return this.shown;
  }

  /** With `scene` false only the figure is drawn, so whatever is behind the canvas shows through. */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, look: AvatarLook, good: boolean, scene = true) {
    if (this.shown) drawAvatar(ctx, w, h, this.shown, look, { good, alpha: 0.22 + 0.78 * this.presence, scene });
    else if (scene) drawAvatar(ctx, w, h, neutralRig(w, h), look, { good: false, alpha: 0.18 });
  }

  /** How much of the figure is showing, 0 to 1. */
  get visible(): number {
    return this.presence;
  }
}

// ---------------------------------------------------------------------------
// Drawing.
// ---------------------------------------------------------------------------

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** `a` blended towards `b` by `t` (0 to 1). */
export function mix(a: string, b: string, t: number): string {
  const x = a.startsWith("#") ? rgb(a) : (a.match(/\d+/g) ?? ["0", "0", "0"]).map(Number);
  const y = rgb(b);
  const c = (i: number) => Math.round(x[i] + (y[i] - x[i]) * t);
  return `rgb(${c(0)},${c(1)},${c(2)})`;
}
const darken = (c: string, t: number) => mix(c, "#000000", t);
const lighten = (c: string, t: number) => mix(c, "#FFFFFF", t);

/** A limb that tapers from radius `ra` at `a` to `rb` at `b`, with round ends. */
function limb(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, ra: number, rb: number, fill: string) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  ctx.fillStyle = fill;
  ctx.beginPath();
  if (d < 1e-3) {
    ctx.arc(a.x, a.y, Math.max(ra, rb), 0, Math.PI * 2);
  } else {
    const ang = Math.atan2(dy, dx);
    const phi = Math.acos(Math.max(-1, Math.min(1, (ra - rb) / d)));
    ctx.arc(a.x, a.y, ra, ang + phi, ang - phi + Math.PI * 2, false);
    ctx.arc(b.x, b.y, rb, ang - phi, ang + phi, false);
    ctx.closePath();
  }
  ctx.fill();
}

function disc(ctx: CanvasRenderingContext2D, c: Pt, r: number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.fill();
}

export interface DrawOptions {
  /** The exercise is going well: the ground glow turns mint. */
  good?: boolean;
  /** 0 to 1. The figure fades when nobody is being tracked. */
  alpha?: number;
  /** Paint the backdrop too. False lays the figure over whatever is already behind the canvas. */
  scene?: boolean;
}

function backdrop(ctx: CanvasRenderingContext2D, w: number, h: number, rig: Rig, good: boolean) {
  const T = rig.torso;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#1D5349");
  g.addColorStop(1, "#0F302B");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // A soft light behind the figure lifts it off the background.
  const cx = (rig.hip.x + rig.shoulder.x) / 2;
  const cy = (rig.hip.y + rig.shoulder.y) / 2;
  const spot = ctx.createRadialGradient(cx, cy, 0, cx, cy, T * 3.4);
  spot.addColorStop(0, "rgba(255,255,255,0.11)");
  spot.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  const floorY = Math.max(rig.ankle[0].y, rig.ankle[1].y, rig.toe[0].y, rig.toe[1].y) + T * 0.07;
  const fx = (rig.hp[0].x + rig.hp[1].x) / 2;
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, floorY);
  ctx.lineTo(w, floorY);
  ctx.stroke();
  const glow = ctx.createRadialGradient(fx, floorY, 0, fx, floorY, T * 1.7);
  glow.addColorStop(0, good ? "rgba(52,211,160,0.5)" : "rgba(255,255,255,0.14)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(fx, floorY, T * 1.7, T * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();
}

// Light comes from the top left of the screen, so every form is shaded the same way.
const LIGHT = unitVec(-0.55, -0.83);
function unitVec(x: number, y: number): Pt {
  const d = Math.hypot(x, y) || 1;
  return { x: x / d, y: y / d };
}

/**
 * A limb shaded like a soft cylinder: darker on the side away from the light, a broad
 * highlight just inside the lit edge, and a touch of reflected light on the rim. It is what
 * turns a flat shape into something that reads as solid, the way a Memoji does.
 */
function solid(ctx: CanvasRenderingContext2D, a: Pt, b: Pt, ra: number, rb: number, color: string, tone = 1) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  let n = { x: -dy / d, y: dx / d };
  if (n.x * LIGHT.x + n.y * LIGHT.y < 0) n = { x: -n.x, y: -n.y };
  const r = Math.max(ra, rb);
  const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const g = ctx.createLinearGradient(m.x - n.x * r, m.y - n.y * r, m.x + n.x * r, m.y + n.y * r);
  g.addColorStop(0, darken(color, 0.3 * tone));
  g.addColorStop(0.32, darken(color, 0.1 * tone));
  g.addColorStop(0.66, lighten(color, 0.17 * tone));
  g.addColorStop(0.9, lighten(color, 0.04 * tone));
  g.addColorStop(1, darken(color, 0.06 * tone));
  limb(ctx, a, b, ra, rb, g as unknown as string);
}

/** A glossy sphere: soft highlight toward the light, shadow on the far side. */
function ball(ctx: CanvasRenderingContext2D, c: Pt, r: number, color: string, tone = 1) {
  const g = ctx.createRadialGradient(c.x + LIGHT.x * r * 0.45, c.y + LIGHT.y * r * 0.45, r * 0.08, c.x, c.y, r * 1.05);
  g.addColorStop(0, lighten(color, 0.2 * tone));
  g.addColorStop(0.55, color);
  g.addColorStop(1, darken(color, 0.24 * tone));
  disc(ctx, c, r, g);
}

/** A sneaker: white upper, a grey sole, pointing the way the foot does. */
function shoe(ctx: CanvasRenderingContext2D, heel: Pt, toe: Pt, T: number, far: boolean) {
  const dx = toe.x - heel.x;
  const dy = toe.y - heel.y;
  const d = Math.hypot(dx, dy) || 1;
  let n = { x: -dy / d, y: dx / d };
  if (n.y < 0) n = { x: -n.x, y: -n.y }; // the sole is on the lower side
  const tone = far ? 0.8 : 1;
  const sole = { x: n.x * T * 0.05, y: n.y * T * 0.05 };
  solid(ctx, { x: heel.x + sole.x, y: heel.y + sole.y }, { x: toe.x + sole.x, y: toe.y + sole.y }, T * 0.07, T * 0.052, far ? "#8E96A0" : "#B8C0C9", 0.8);
  solid(ctx, heel, toe, T * 0.088, T * 0.066, far ? "#C9CFD6" : "#F6F8FA", tone);
}

/**
 * Paints the avatar scene: backdrop, a soft ground glow, and the figure. Everything is
 * drawn from the rig's joints with shaded, tapered shapes, a soft contact shadow and a
 * glossy face, so it reads as a polished 3D character rather than a flat drawing.
 */
export function drawAvatar(ctx: CanvasRenderingContext2D, w: number, h: number, rig: Rig, look: AvatarLook, opts: DrawOptions = {}) {
  const { good = false, alpha = 1, scene = true } = opts;
  if (scene) backdrop(ctx, w, h, rig, good);

  const T = rig.torso;
  const f = rig.facing;
  const skin = look.skin;

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // A soft contact shadow under the feet grounds the figure on any background.
  const floorY = Math.max(rig.ankle[0].y, rig.ankle[1].y, rig.toe[0].y, rig.toe[1].y) + T * 0.1;
  const fx = (rig.ankle[0].x + rig.ankle[1].x + rig.toe[0].x + rig.toe[1].x) / 4;
  const sh = ctx.createRadialGradient(fx, floorY, 0, fx, floorY, T * 0.95);
  sh.addColorStop(0, "rgba(0,0,0,0.34)");
  sh.addColorStop(1, "rgba(0,0,0,0)");
  ctx.save();
  ctx.translate(fx, floorY);
  ctx.scale(1, 0.2);
  ctx.translate(-fx, -floorY);
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.arc(fx, floorY, T * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const arm = (i: 0 | 1, far: boolean) => {
    const tone = far ? 0.78 : 1;
    const skinC = far ? darken(skin, 0.16) : skin;
    const topC = far ? darken(look.top, 0.22) : look.top;
    solid(ctx, rig.elbow[i], rig.wrist[i], T * 0.078, T * 0.06, skinC, tone);
    ball(ctx, rig.wrist[i], T * 0.07, skinC, tone);
    solid(ctx, rig.sh[i], rig.elbow[i], T * 0.108, T * 0.086, topC, tone);
  };
  const leg = (i: 0 | 1, far: boolean) => {
    const tone = far ? 0.78 : 1;
    const pants = far ? darken(look.pants, 0.24) : look.pants;
    solid(ctx, rig.knee[i], rig.ankle[i], T * 0.112, T * 0.078, pants, tone);
    solid(ctx, rig.hp[i], rig.knee[i], T * 0.15, T * 0.116, pants, tone);
    shoe(ctx, rig.ankle[i], rig.toe[i], T, far);
  };

  // Far side first.
  leg(1, true);
  arm(1, true);

  // Torso: rounded shoulders, a gentle waist, shaded across its width.
  const axis = unit(sub(rig.shoulder, rig.hip));
  const nrm = { x: -axis.y, y: axis.x };
  const span = len(sub(rig.sh[0], rig.sh[1]));
  const front = Math.max(0, Math.min(1, span / (0.55 * T)));
  const ws = T * (0.2 + 0.14 * front);
  const wh = T * (0.185 + 0.12 * front);
  const wm = T * (0.165 + 0.11 * front);
  const mid = { x: (rig.shoulder.x + rig.hip.x) / 2, y: (rig.shoulder.y + rig.hip.y) / 2 };
  const P = (c: Pt, k: number, side: number): Pt => ({ x: c.x + nrm.x * k * side, y: c.y + nrm.y * k * side });
  const lightSide = nrm.x * LIGHT.x + nrm.y * LIGHT.y >= 0 ? 1 : -1;
  const tg = ctx.createLinearGradient(mid.x - nrm.x * ws * lightSide, mid.y - nrm.y * ws * lightSide, mid.x + nrm.x * ws * lightSide, mid.y + nrm.y * ws * lightSide);
  tg.addColorStop(0, darken(look.top, 0.26));
  tg.addColorStop(0.35, darken(look.top, 0.06));
  tg.addColorStop(0.7, lighten(look.top, 0.15));
  tg.addColorStop(1, darken(look.top, 0.04));
  ctx.fillStyle = tg;
  // The body itself: a smooth path through shoulders, waist and hips.
  ctx.beginPath();
  const top = ((side: number) => P(rig.shoulder, ws, side));
  const waist = ((side: number) => P(mid, wm, side));
  const bot = ((side: number) => P(rig.hip, wh, side));
  ctx.moveTo(top(1).x, top(1).y);
  ctx.quadraticCurveTo(waist(1).x * 1.0 + (waist(1).x - mid.x) * 0.06, waist(1).y + (waist(1).y - mid.y) * 0.06, bot(1).x, bot(1).y);
  ctx.quadraticCurveTo(rig.hip.x - axis.x * T * 0.12, rig.hip.y - axis.y * T * 0.12, bot(-1).x, bot(-1).y);
  ctx.quadraticCurveTo(waist(-1).x + (waist(-1).x - mid.x) * 0.06, waist(-1).y + (waist(-1).y - mid.y) * 0.06, top(-1).x, top(-1).y);
  ctx.quadraticCurveTo(rig.shoulder.x + axis.x * T * 0.1, rig.shoulder.y + axis.y * T * 0.1, top(1).x, top(1).y);
  ctx.closePath();
  ctx.fill();
  // Rounded shoulder caps so the sleeves join the body softly.
  for (const i of [0, 1] as const) ball(ctx, rig.sh[i], T * 0.1, i === 1 ? darken(look.top, 0.2) : look.top, 0.7);
  // A darker hem along the bottom edge.
  ctx.strokeStyle = darken(look.top, 0.18);
  ctx.lineWidth = T * 0.035;
  ctx.beginPath();
  ctx.moveTo(bot(1).x - axis.x * T * 0.03, bot(1).y - axis.y * T * 0.03);
  ctx.lineTo(bot(-1).x - axis.x * T * 0.03, bot(-1).y - axis.y * T * 0.03);
  ctx.stroke();

  // Neck and head.
  const r = rig.headRadius;
  const up = unit(sub(rig.head, rig.shoulder));
  solid(ctx, rig.shoulder, { x: rig.head.x - up.x * r * 0.7, y: rig.head.y - up.y * r * 0.7 }, T * 0.082, T * 0.07, darken(skin, 0.05), 0.9);
  // Collar shadow where the neck meets the top.
  ctx.fillStyle = "rgba(0,0,0,0.18)";
  ctx.beginPath();
  ctx.ellipse(rig.shoulder.x + up.x * T * 0.02, rig.shoulder.y + up.y * T * 0.02, T * 0.1, T * 0.045, Math.atan2(nrm.y, nrm.x), 0, Math.PI * 2);
  ctx.fill();

  const hx = rig.head.x;
  const hy = rig.head.y;
  const hairDark = darken(look.hair, 0.12);
  if (look.hairStyle === "long") {
    const hg = ctx.createLinearGradient(hx, hy - r, hx, hy + r * 2.7);
    hg.addColorStop(0, lighten(look.hair, 0.06));
    hg.addColorStop(1, hairDark);
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(hx - f * r * 0.1, hy - r * 0.9);
    ctx.bezierCurveTo(hx - f * r * 1.5, hy - r * 0.4, hx - f * r * 1.45, hy + r * 1.8, hx - f * r * 0.7, hy + r * 2.5);
    ctx.quadraticCurveTo(hx - f * r * 0.1, hy + r * 2.7, hx + f * r * 0.1, hy + r * 1.2);
    ctx.closePath();
    ctx.fill();
  }
  if (look.hairStyle === "bun") ball(ctx, { x: hx - f * r * 0.55, y: hy - r * 1.05 }, r * 0.46, look.hair, 0.9);

  // Ear behind the face, then the face as a lit sphere.
  ball(ctx, { x: hx - f * r * 0.16, y: hy + r * 0.1 }, r * 0.2, darken(skin, 0.08), 0.8);
  ball(ctx, rig.head, r, skin, 1);
  // A soft nose, a blush on the cheek and a gentle jaw shadow.
  ball(ctx, { x: hx + f * r * 0.96, y: hy + r * 0.14 }, r * 0.12, skin, 0.9);
  const cheek = ctx.createRadialGradient(hx + f * r * 0.34, hy + r * 0.42, 0, hx + f * r * 0.34, hy + r * 0.42, r * 0.34);
  cheek.addColorStop(0, "rgba(232,110,110,0.30)");
  cheek.addColorStop(1, "rgba(232,110,110,0)");
  ctx.fillStyle = cheek;
  ctx.beginPath();
  ctx.arc(hx + f * r * 0.34, hy + r * 0.42, r * 0.34, 0, Math.PI * 2);
  ctx.fill();

  if (look.hairStyle !== "none") {
    const hg = ctx.createLinearGradient(hx - r, hy - r, hx + r, hy);
    hg.addColorStop(0, lighten(look.hair, 0.14));
    hg.addColorStop(0.5, look.hair);
    hg.addColorStop(1, hairDark);
    ctx.fillStyle = hg;
    const a0 = Math.PI * 0.9;
    const a1 = Math.PI * 2.1;
    ctx.beginPath();
    ctx.arc(hx, hy, r * 1.07, a0, a1, false);
    ctx.bezierCurveTo(hx + f * r * 0.9, hy - r * 0.2, hx + f * r * 0.2, hy - r * 0.55, hx - f * r * 0.15, hy - r * 0.25);
    ctx.bezierCurveTo(hx - f * r * 0.6, hy - r * 0.1, hx + Math.cos(a0) * r * 1.07, hy + Math.sin(a0) * r * 0.6, hx + Math.cos(a0) * r * 1.07, hy + Math.sin(a0) * r * 1.07);
    ctx.closePath();
    ctx.fill();
    // A glossy sheen across the hair.
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = r * 0.1;
    ctx.beginPath();
    ctx.arc(hx, hy, r * 0.9, Math.PI * 1.15, Math.PI * 1.6, false);
    ctx.stroke();
  }

  // Eye with a catch-light, a soft brow and a gentle smile.
  const ex = hx + f * r * 0.44;
  const ey = hy + r * 0.04;
  ctx.fillStyle = "#231C19";
  ctx.beginPath();
  ctx.ellipse(ex, ey, r * 0.085, r * 0.115, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.beginPath();
  ctx.arc(ex + r * 0.03, ey - r * 0.04, r * 0.03, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = darken(look.hair, 0.1);
  ctx.lineWidth = Math.max(1.8, r * 0.075);
  ctx.beginPath();
  ctx.moveTo(hx + f * r * 0.3, hy - r * 0.18);
  ctx.quadraticCurveTo(hx + f * r * 0.46, hy - r * 0.3, hx + f * r * 0.64, hy - r * 0.2);
  ctx.stroke();
  ctx.strokeStyle = darken(skin, 0.42);
  ctx.lineWidth = Math.max(1.6, r * 0.06);
  ctx.beginPath();
  ctx.arc(hx + f * r * 0.5, hy + r * 0.3, r * 0.19, Math.PI * 0.18, Math.PI * 0.82, false);
  ctx.stroke();

  // Near side last, in front of the body.
  leg(0, false);
  arm(0, false);
  ctx.restore();
}

/**
 * Hides the real person behind the avatar, like a video-call avatar: the room stays,
 * the body is replaced. Without a segmentation model this paints a soft, blurred patch of
 * the camera picture over the body's shape (a thick stroke along the skeleton), which the
 * figure then sits on. It is cheap (quarter resolution, no canvas filters, so it works in
 * Safari) and fades with the figure.
 */
export class FigureCover {
  private mask: HTMLCanvasElement | null = null;
  private tiny: HTMLCanvasElement | null = null;

  paint(ctx: CanvasRenderingContext2D, video: HTMLVideoElement, rig: Rig, w: number, h: number, alpha: number) {
    if (alpha <= 0.02) return;
    const k = 4;
    const mw = Math.max(1, Math.round(w / k));
    const mh = Math.max(1, Math.round(h / k));
    const mask = (this.mask ??= document.createElement("canvas"));
    const tiny = (this.tiny ??= document.createElement("canvas"));
    if (mask.width !== mw || mask.height !== mh) {
      mask.width = mw;
      mask.height = mh;
    }
    tiny.width = 10;
    tiny.height = Math.max(8, Math.round((10 * h) / w));
    const m = mask.getContext("2d");
    const t = tiny.getContext("2d");
    if (!m || !t) return;
    t.drawImage(video, 0, 0, tiny.width, tiny.height);

    const T = rig.torso;
    m.clearRect(0, 0, mw, mh);
    m.globalCompositeOperation = "source-over";
    m.strokeStyle = "#fff";
    m.fillStyle = "#fff";
    m.lineCap = "round";
    m.lineJoin = "round";
    const P = (pt: Pt) => [pt.x / k, pt.y / k] as const;
    const line = (pts: Pt[], width: number) => {
      m.lineWidth = width / k;
      m.beginPath();
      pts.forEach((pt, i) => (i ? m.lineTo(...P(pt)) : m.moveTo(...P(pt))));
      m.stroke();
    };
    line([rig.sh[0], rig.sh[1], rig.hp[1], rig.hp[0], rig.sh[0]], T * 0.62);
    line([rig.shoulder, rig.hip], T * 0.78);
    for (const i of [0, 1] as const) {
      line([rig.sh[i], rig.elbow[i], rig.wrist[i]], T * 0.3);
      line([rig.hp[i], rig.knee[i], rig.ankle[i], rig.toe[i]], T * 0.34);
    }
    m.beginPath();
    m.arc(...P(rig.head), (rig.headRadius * 1.25) / k, 0, Math.PI * 2);
    m.fill();
    // Keep only the camera picture inside that shape.
    m.globalCompositeOperation = "source-in";
    m.imageSmoothingEnabled = true;
    m.imageSmoothingQuality = "high";
    m.drawImage(tiny, 0, 0, mw, mh);

    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha) * 0.92;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(mask, 0, 0, w, h);
    ctx.restore();
  }
}
