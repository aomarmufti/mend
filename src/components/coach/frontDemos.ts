import type { Vec } from "@/components/coach/exerciseDemos";

/**
 * Demonstrations that have to be seen from the front, from behind or from the
 * head end, where both arms matter and the side-on figure has only one. Each is
 * a value from 0 (start) to 1 (done) over time, and `frontPose` places the
 * joints for it. Arms here may look shorter as they point at the viewer, so
 * unlike the side-on figures they are placed, not solved.
 */
export interface FrontDemo {
  slug: string;
  title: string;
  view: string;
  kind: "slide" | "proneY" | "proneT" | "squeeze";
  frames: { at: number; k: number; label: string }[];
}

export const frontDemos: FrontDemo[] = [
  {
    slug: "scapular-wall-slide",
    title: "Wall slides",
    view: "From the front",
    kind: "slide",
    frames: [
      { at: 0, k: 0, label: "Back against the wall, elbows bent" },
      { at: 700, k: 0, label: "Slide the arms up slowly" },
      { at: 2900, k: 1, label: "Keep your shoulders down" },
      { at: 3600, k: 1, label: "Slide slowly back down" },
      { at: 5800, k: 0, label: "Slide slowly back down" },
    ],
  },
  ...(["Y", "T"] as const).map((l): FrontDemo => ({
    slug: `scapular-prone-${l.toLowerCase()}`,
    title: `Prone ${l} raise`,
    view: "From above",
    kind: l === "Y" ? "proneY" : "proneT",
    frames: [
      { at: 0, k: 0, label: `On your stomach, arms in a ${l}` },
      { at: 800, k: 0, label: "Lift both arms off the floor" },
      { at: 1800, k: 1, label: "Hold for 2 seconds" },
      { at: 3800, k: 1, label: "Lower slowly" },
      { at: 5600, k: 0, label: "Lower slowly" },
    ],
  })),
  {
    slug: "scapular-retraction",
    title: "Scapular retraction",
    view: "From behind",
    kind: "squeeze",
    frames: [
      { at: 0, k: 0, label: "Stand tall, arms relaxed" },
      { at: 800, k: 0, label: "Pull the shoulder blades back and down" },
      { at: 1900, k: 1, label: "Hold for 5 seconds" },
      { at: 5000, k: 1, label: "Relax" },
      { at: 6200, k: 0, label: "Relax" },
    ],
  },
];

export function getFrontDemo(slug: string): FrontDemo | undefined {
  return frontDemos.find((d) => d.slug === slug);
}

/** Inside the hold, for still renders and reduced motion. */
export function frontStill(d: FrontDemo): number {
  return d.frames.find((f) => f.k === 1)!.at + 1;
}

export function frontAt(d: FrontDemo, ms: number): { k: number; label: string } {
  const f = d.frames;
  const len = f[f.length - 1].at;
  const t = ((ms % len) + len) % len;
  let i = 0;
  while (i < f.length - 2 && t >= f[i + 1].at) i++;
  const u = (t - f[i].at) / (f[i + 1].at - f[i].at);
  return { k: f[i].k + (f[i + 1].k - f[i].k) * u * u * (3 - 2 * u), label: f[i].label };
}

const along = (from: Vec, len: number, deg: number): Vec => [
  from[0] + len * Math.cos((deg * Math.PI) / 180),
  from[1] + len * Math.sin((deg * Math.PI) / 180),
];

/** One arm on the right of the picture; the other is its mirror image about x = 120. */
export function frontArm(kind: FrontDemo["kind"], k: number): { shoulder: Vec; elbow: Vec; hand: Vec } {
  if (kind === "slide") {
    // Upper arm level, forearm up; then both reaching up and slightly out.
    const shoulder: Vec = [137, 74];
    const elbow = along(shoulder, 27, 8 - 63 * k);
    return { shoulder, elbow, hand: along(elbow, 27, -90 + 14 * k) };
  }
  if (kind === "squeeze") {
    const shoulder: Vec = [156 - 3 * k, 62 + 3 * k];
    return { shoulder, elbow: [165 - 4 * k, 100 + 2 * k], hand: [167 - 4 * k, 138 + 2 * k] };
  }
  // Seen from above, head at the top. A raised arm is nearer the viewer, so a touch longer.
  const shoulder: Vec = [135, 62];
  const deg = kind === "proneY" ? -48 : 0;
  const elbow = along(shoulder, 25 + 2 * k, deg);
  return { shoulder, elbow, hand: along(shoulder, 50 + 4 * k, deg) };
}
