"use client";

import { useEffect, useRef, useState } from "react";
import { frontArm, frontAt, frontStill, getFrontDemo, type FrontDemo } from "@/components/coach/frontDemos";
import { BAND_ANCHOR, FOREARM_DEMO, getDemo, skeleton, stillTime, type Demo, type Skeleton, type SupportPoint, type Vec } from "@/components/coach/exerciseDemos";

/**
 * An animated demonstration of what an exercise should look like, for the
 * exercises that have no filmed clip. The figure is solved from joint
 * geometry in `exerciseDemos.ts`; this file only draws it.
 */

function seg(a: Vec, b: Vec) {
  return { x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
}

const mid = (a: Vec, b: Vec): Vec => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Where on the body a helper's hand goes. */
function supportPoint(s: Skeleton, at: SupportPoint): Vec {
  switch (at) {
    case "forearm":
      return mid(s.elbow, s.hand);
    case "hand":
      return s.hand;
    case "elbow":
      return s.elbow;
    case "knee":
      return s.nearKnee;
    case "shin":
      return mid(s.nearKnee, s.nearAnkle);
  }
}

const HELPER = "#3B8FE6";

function Held({ demo, s }: { demo: Demo; s: Skeleton }) {
  const [x, y] = s.hand;
  if (demo.held === "glass") return <path d={`M${x - 1} ${y - 9}h9l-1.5 13h-6z`} className="fill-white stroke-ink/40" strokeWidth="1.5" />;
  if (demo.held === "cloth") return <rect x={x - 8} y={y + 0.5} width="22" height="4" rx="2" className="fill-amber/60" />;
  if (demo.held === "ball") return <circle cx={s.nearAnkle[0]} cy={s.nearAnkle[1] + 13} r="9" className="fill-amber/40 stroke-amber" strokeWidth="1.5" />;
  if (demo.held === "band") return <line {...seg(s.hand, BAND_ANCHOR)} className="stroke-amber" strokeWidth="3" strokeLinecap="round" />;
  return null;
}

const flipX = ([x, y]: Vec): Vec => [240 - x, y];

function BothArms({ kind, k }: { kind: FrontDemo["kind"]; k: number }) {
  const arm = frontArm(kind, k);
  return [arm, { shoulder: flipX(arm.shoulder), elbow: flipX(arm.elbow), hand: flipX(arm.hand) }].map((a, i) => (
    <g key={i}>
      <line {...seg(a.shoulder, a.elbow)} className="stroke-moss" strokeWidth="7" strokeLinecap="round" />
      <line {...seg(a.elbow, a.hand)} className="stroke-moss" strokeWidth="7" strokeLinecap="round" />
      <circle cx={a.shoulder[0]} cy={a.shoulder[1]} r="5" className="fill-pine" />
      <circle cx={a.hand[0]} cy={a.hand[1]} r="4.5" className="fill-pine" />
    </g>
  ));
}

/** The figures that need both arms: from the front, from behind, or from above. */
function FrontFigure({ kind, k }: { kind: FrontDemo["kind"]; k: number }) {
  if (kind === "squeeze") {
    const [sx, sy] = frontArm(kind, k).shoulder;
    // Each blade slides in towards the spine and down.
    const blade = `translate(${(-8 * k).toFixed(2)} ${(5 * k).toFixed(2)})`;
    return (
      <>
        <circle cx="120" cy="30" r="15" className="fill-ink/25" />
        <path d={`M112 44v8L${240 - sx} ${sy}L92 150h56L${sx} ${sy}L128 52v-8Z`} className="fill-ink/10 stroke-ink/25" strokeWidth="3" strokeLinejoin="round" />
        <line x1="120" y1="58" x2="120" y2="146" className="stroke-ink/20" strokeWidth="3" strokeDasharray="2 5" strokeLinecap="round" />
        <BothArms kind={kind} k={k} />
        {[undefined, "translate(240 0) scale(-1 1)"].map((side, i) => (
          <g key={i} transform={side}>
            <path d="M133 70L149 68L139 101Z" transform={blade} className="fill-amber/50 stroke-amber" strokeWidth="2.5" strokeLinejoin="round" />
            <path d="M152 112h-14m5-5l-5 5l5 5" opacity={k} className="fill-none stroke-amber" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ))}
      </>
    );
  }
  if (kind === "slide") {
    return (
      <>
        <rect x="40" y="4" width="160" height="160" className="fill-mist/40" />
        <line x1="10" y1="164" x2="230" y2="164" className="stroke-mist" strokeWidth="3" strokeLinecap="round" />
        <path d="M112 118L110 162M128 118L130 162" className="stroke-ink/25" strokeWidth="7" strokeLinecap="round" />
        <path d="M103 74H137L129 118H111Z" className="fill-ink/15 stroke-ink/25" strokeWidth="4" strokeLinejoin="round" />
        <circle cx="120" cy="54" r="11" className="fill-ink/25" />
        <BothArms kind={kind} k={k} />
      </>
    );
  }
  // Face down on a mat seen from above, with the lift itself shown end-on underneath.
  const lift = 13 * k;
  const out = kind === "proneY" ? 34 : 50;
  return (
    <>
      <rect x="62" y="8" width="116" height="104" rx="6" className="fill-mist/40 stroke-mist" strokeWidth="2" />
      <path d="M114 98L112 110M126 98L128 110" className="stroke-ink/25" strokeWidth="7" strokeLinecap="round" />
      <path d="M105 62H135L128 98H112Z" className="fill-ink/15 stroke-ink/25" strokeWidth="4" strokeLinejoin="round" />
      <circle cx="120" cy="44" r="10" className="fill-ink/30" />
      <BothArms kind={kind} k={k} />
      <line x1="62" y1="147" x2="178" y2="147" className="stroke-mist" strokeWidth="3" strokeLinecap="round" />
      <ellipse cx="120" cy="137" rx="19" ry="8" className="fill-ink/15 stroke-ink/25" strokeWidth="2.5" />
      <circle cx="120" cy="136" r="7" className="fill-ink/30" />
      {[1, -1].map((d) => (
        <line key={d} x1={120 + 19 * d} y1="137" x2={120 + (19 + out * 0.75) * d} y2={142 - lift} className="stroke-moss" strokeWidth="5" strokeLinecap="round" />
      ))}
    </>
  );
}

function Figure({ demo, s }: { demo: Demo; s: Skeleton }) {
  const emphasise = demo.highlight === "nearThigh" && s.target;
  const armWork = demo.work === "arm";
  const legLine = armWork ? "stroke-ink/30" : "stroke-moss";
  const legDot = armWork ? "fill-ink/30" : "fill-moss";
  return (
    <>
      {/* The resting leg first, flat and quiet, so the working leg sits on top. */}
      <line {...seg(s.farHip, s.farKnee)} className="stroke-ink/20" strokeWidth="5" strokeLinecap="round" />
      <line {...seg(s.farKnee, s.farAnkle)} className="stroke-ink/20" strokeWidth="5" strokeLinecap="round" />
      {demo.foot && <line {...seg(s.farAnkle, s.farToe)} className="stroke-ink/20" strokeWidth="4" strokeLinecap="round" />}

      {/* Torso and head. From above, the trunk has a width and both arms show. */}
      {demo.above ? (
        <>
          <path
            d={`M${s.hip[0]} ${s.hip[1] - 11}L${s.shoulder[0]} ${s.shoulder[1] - 17}V${s.shoulder[1] + 17}L${s.hip[0]} ${s.hip[1] + 11}Z`}
            className="fill-ink/15 stroke-ink/25"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          {[-1, 1].map((k) => (
            <line key={k} x1={s.shoulder[0] + 2} y1={s.shoulder[1] + 20 * k} x2={s.shoulder[0] + 50} y2={s.shoulder[1] + 25 * k} className="stroke-ink/25" strokeWidth="3.5" strokeLinecap="round" />
          ))}
        </>
      ) : (
        <line {...seg(s.hip, s.shoulder)} className="stroke-ink/35" strokeWidth="6" strokeLinecap="round" />
      )}
      <circle cx={s.head[0]} cy={s.head[1]} r="9" className="fill-ink/25" />
      {!demo.above && !armWork && (
        <>
          <line {...seg(s.shoulder, s.elbow)} className="stroke-ink/30" strokeWidth="3.5" strokeLinecap="round" />
          <line {...seg(s.elbow, s.hand)} className="stroke-ink/30" strokeWidth="3.5" strokeLinecap="round" />
        </>
      )}

      {/* The working leg. */}
      {emphasise && (
        <line {...seg(s.nearHip, s.nearKnee)} className="stroke-amber/40" strokeWidth="13" strokeLinecap="round" />
      )}
      <line {...seg(s.nearHip, s.nearKnee)} className={legLine} strokeWidth="5.5" strokeLinecap="round" />
      <line {...seg(s.nearKnee, s.nearAnkle)} className={legLine} strokeWidth="5.5" strokeLinecap="round" />
      {demo.foot && <line {...seg(s.nearAnkle, s.nearToe)} className={legLine} strokeWidth="4" strokeLinecap="round" />}

      <circle cx={s.nearHip[0]} cy={s.nearHip[1]} r="4.5" className={armWork ? "fill-ink/30" : "fill-pine"} />
      <circle cx={s.nearKnee[0]} cy={s.nearKnee[1]} r="4.5" className={legDot} />
      <circle cx={s.nearAnkle[0]} cy={s.nearAnkle[1]} r="3.5" className={legDot} />

      <Held demo={demo} s={s} />

      {/* The working arm, on top of everything it passes in front of. */}
      {armWork && (
        <>
          <line {...seg(s.shoulder, s.elbow)} className="stroke-moss" strokeWidth="5.5" strokeLinecap="round" />
          <line {...seg(s.elbow, s.hand)} className="stroke-moss" strokeWidth="5.5" strokeLinecap="round" />
          <circle cx={s.shoulder[0]} cy={s.shoulder[1]} r="4.5" className="fill-pine" />
          <circle cx={s.elbow[0]} cy={s.elbow[1]} r="4" className="fill-moss" />
          <circle cx={s.hand[0]} cy={s.hand[1]} r="4" className="fill-moss" />
        </>
      )}

      {/* The helper: hands and forearms only, in their own colour. */}
      {demo.support?.map(({ at, from }) => {
        const p = supportPoint(s, at);
        const r = (from * Math.PI) / 180;
        const near: Vec = [p[0] + 5 * Math.cos(r), p[1] + 5 * Math.sin(r)];
        const far: Vec = [p[0] + 34 * Math.cos(r), p[1] + 34 * Math.sin(r)];
        return (
          <g key={at} opacity="0.75">
            <line {...seg(near, far)} stroke={HELPER} strokeWidth="5" strokeLinecap="round" />
            <circle cx={near[0]} cy={near[1]} r="5" fill={HELPER} />
          </g>
        );
      })}
    </>
  );
}

const TURN_MS = 5_600;

/**
 * Forearm turning, seen from above: a close-up of the hand, because on a whole
 * figure the movement would be invisible. Turning about the forearm squashes the
 * hand to its edge and opens it again showing the other face.
 */
function ForearmFigure({ ms }: { ms: number }) {
  // 1 palm up, -1 palm down.
  const face = Math.cos((ms / TURN_MS) * 2 * Math.PI);
  const up = face >= 0;
  const h = Math.max(0.16, Math.abs(face));
  return (
    <>
      <rect x="14" y="26" width="212" height="122" rx="10" className="fill-mist/40 stroke-mist" strokeWidth="3" />
      <line x1="22" y1="90" x2="108" y2="90" className="stroke-moss" strokeWidth="24" strokeLinecap="round" />
      <g transform={`translate(0 90) scale(1 ${(up ? -h : h).toFixed(3)})`}>
        {/* A right hand: the thumb is nearest the viewer palm up, and goes to the far side palm down. */}
        <line x1="122" y1="-14" x2="146" y2="-31" className="stroke-moss" strokeWidth="9" strokeLinecap="round" />
        {[-14, -5, 4, 13].map((y, i) => (
          <line key={y} x1="146" y1={y} x2={[176, 182, 179, 169][i]} y2={y * 1.15} className="stroke-moss" strokeWidth="8" strokeLinecap="round" />
        ))}
        <rect x="108" y="-19" width="44" height="38" rx="13" className="fill-moss" />
        {up && <path d="M116 -8Q130 0 122 14M120 -12Q136 -8 146 -10" className="fill-none stroke-white/70" strokeWidth="2" strokeLinecap="round" />}
        <g opacity={up ? 1 : 0.25}>
          <line x1="156" y1="26" x2="156" y2="-34" className="stroke-ink/50" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="156" cy="-44" rx="8" ry="12" className="fill-ink/50" />
        </g>
      </g>
      <g opacity="0.75">
        <line x1="86" y1="142" x2="94" y2="106" stroke={HELPER} strokeWidth="9" strokeLinecap="round" />
        <circle cx="95" cy="103" r="9" fill={HELPER} />
      </g>
    </>
  );
}

export function ExerciseDemo({
  slug,
  className = "",
  compact = false,
  mirror = false,
}: {
  slug: string;
  className?: string;
  compact?: boolean;
  /** Draw it for the left side: the figures are built with the right side nearest. */
  mirror?: boolean;
}) {
  const demo = getDemo(slug);
  const front = getFrontDemo(slug);
  const forearm = slug === FOREARM_DEMO;
  const still = demo ? stillTime(demo) : front ? frontStill(front) : 0;
  // Start on the target position, so the server render, and anyone who prefers
  // reduced motion, sees the position the exercise is about rather than a
  // neutral rest pose.
  const [ms, setMs] = useState(still);
  const raf = useRef<number | null>(null);

  useEffect(() => {
    if (!demo && !front && !forearm) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;
    const start = performance.now() - Math.max(0, still - 600);
    const tick = () => {
      setMs(performance.now() - start);
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, [demo, front, forearm, still]);

  if (!demo && !front && !forearm) return null;
  const f = front ? frontAt(front, ms) : null;
  const s = demo ? skeleton(demo, ms) : null;
  const title = demo ? demo.title : front ? front.title : "Forearm turning with a spoon";
  const view = demo ? demo.view : front ? front.view : "From above";
  const turn = (((ms % TURN_MS) + TURN_MS) % TURN_MS) / TURN_MS;
  const label = s ? s.label : f ? f.label : turn < 0.25 || turn > 0.9 ? "Palm up" : turn < 0.5 ? "With help, turn the palm down" : turn < 0.6 ? "Palm down" : "With help, turn the palm up";
  const helped = forearm || !!demo?.support;
  // From above, left and right swap top to bottom. Side-on, they swap end to end.
  const flip = !mirror ? undefined : forearm || demo?.above ? "translate(0 180) scale(1 -1)" : "translate(240 0) scale(-1 1)";

  return (
    <div className={className}>
      <div className="relative overflow-hidden rounded-xl border border-mist bg-white/70">
        <svg
          viewBox="0 0 240 180"
          className="block aspect-[4/3] w-full"
          role="img"
          aria-label={`Animated demonstration: ${title}. ${label}`}
        >
          <g transform={flip}>
            {demo && s ? (
              <>
                {demo.props.map((p, i) => (
                  <line key={i} {...{ x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 }} className="stroke-mist" strokeWidth="3" strokeLinecap="round" />
                ))}
                <Figure demo={demo} s={s} />
              </>
            ) : front && f ? (
              <FrontFigure kind={front.kind} k={f.k} />
            ) : (
              <ForearmFigure ms={ms} />
            )}
          </g>
        </svg>

        {!compact && (
          <>
            <span className="absolute top-1.5 left-2 rounded-full bg-pine/90 px-2 py-0.5 font-sans text-[9px] font-semibold tracking-wide text-paper uppercase">
              Target movement
            </span>
            <span className="absolute top-1.5 right-2 rounded-full bg-white/80 px-2 py-0.5 font-sans text-[9px] font-semibold tracking-wide text-ink/50 uppercase">
              {view}
            </span>
            {helped && (
              <span className="absolute top-7 right-2 flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 font-sans text-[9px] font-semibold tracking-wide text-ink/60 uppercase">
                <span className="h-1.5 w-1.5 rounded-full" style={{ background: HELPER }} /> Helper
              </span>
            )}
            <p className="absolute inset-x-2 bottom-1.5 rounded-lg bg-white/85 px-2 py-1 text-center font-sans text-[11px] leading-snug font-semibold text-ink/70">
              {label}
            </p>
          </>
        )}
      </div>
    </div>
  );
}
