"use client";

import { useId } from "react";

type Props = {
  slug: string;
  className?: string;
  /** Draw the rounded tile behind the glyph. Off when the caller supplies its own background. */
  tile?: boolean;
};

/**
 * The body-area icons, drawn as one set on a 64-unit grid: a solid
 * silhouette of the region in the brand's mint-to-sky gradient with a soft
 * sheen, and the joint that hurts marked with a warm coral point and glow, the
 * way a physio marks a body chart. Filled shapes rather than outlines, so they
 * read at a glance and do not look like the system's line icons.
 */
const GLYPHS: Record<string, { d: string; joint: [number, number] }> = {
  knee: {
    d: "M2 8C14 12 28 18 38 23C46 27 49 33 45 40C42 46 41 52 41 60H28C28.5 54 28 49 29 45C30 41.5 28 39.5 25 38C17 34 9 30 2 27Z",
    joint: [41, 32],
  },
  hip: {
    d: "M20 6H44C46 14 51 20 52 30C53 40 51 50 50 60H36L33 40Q32 37 31 40L28 60H14C13 50 11 40 12 30C13 20 18 14 20 6Z",
    joint: [16, 28],
  },
  foot: {
    d: "M25 4H37V34C37 38 39 41 43 43L53 48C57 50 58.5 53 58.5 56C58.5 58 57.5 59 55.5 59H42C39 59 37 56.5 34 56.5C31 56.5 29 59 26 59H24.5C20 59 18 56 18.5 52C19 48 22 46 24 42C25 38 25 34 25 30Z",
    joint: [31, 44],
  },
  shoulder: {
    d: "M6 60C6 48 10 40 20 37C24 36 27 34 28 29H36C37 34 40 36 44 37C54 40 58 48 58 60Z M32 6A9.5 9.5 0 1 1 31.99 6Z",
    joint: [48, 40],
  },
  elbow: {
    d: "M8 2H24C24 12 25 24 27 33L45 18C47.5 16 51 16 53 18.5C55 21 54.5 24 52.5 26L31 45.5C26 50 18 50.5 13 46.5C9 43 8 37 8 30Z M55 8.5A7.5 7.5 0 1 1 54.99 8.5Z",
    joint: [18, 40],
  },
  back: {
    d: "M10 8C16 5 24 4 32 4C40 4 48 5 54 8C56 18 52 28 49 36C47 44 48 52 50 60H14C16 52 17 44 15 36C12 28 8 18 10 8Z",
    joint: [32, 46],
  },
  // A whole figure with one arm marked: the weakness, rather than a joint.
  stroke: {
    d: "M32 5A8 8 0 1 1 31.99 5Z M22 24H42C47 24 50 27 51 32L54 46C54.8 50 49 51.5 47.8 47.5L44 35V60H34V46H30V60H20V35L16.2 47.5C15 51.5 9.2 50 10 46L13 32C14 27 17 24 22 24Z",
    joint: [15, 38],
  },
};

/** Vertebrae marked down the middle of the back glyph. */
const SPINE = [10, 16, 22, 28, 34, 40];

export function BodyAreaIcon({ slug, className = "h-9 w-9", tile = true }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const glyph = GLYPHS[slug];
  const fill = `url(#${id}-g)`;

  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-g`} gradientUnits="userSpaceOnUse" x1="8" y1="4" x2="56" y2="60">
          <stop offset="0" stopColor="#3DD19E" />
          <stop offset="1" stopColor="#3B8FE6" />
        </linearGradient>
        <linearGradient id={`${id}-s`} gradientUnits="userSpaceOnUse" x1="4" y1="2" x2="40" y2="40">
          <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}-t`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E2F2EC" />
        </linearGradient>
        <radialGradient id={`${id}-h`}>
          <stop offset="0" stopColor="#FF7B5C" stopOpacity="0.6" />
          <stop offset="1" stopColor="#FF7B5C" stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${id}-c`}>
          <rect width="64" height="64" rx="18" />
        </clipPath>
      </defs>
      {tile && (
        <>
          <rect width="64" height="64" rx="18" fill={`url(#${id}-t)`} />
          <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="17.25" fill="none" stroke="#fff" strokeWidth="1.5" />
        </>
      )}
      {glyph ? (
        <>
          <g clipPath={`url(#${id}-c)`}>
            <path d={glyph.d} fill={fill} />
            <path d={glyph.d} fill={`url(#${id}-s)`} />
            {slug === "back" &&
              SPINE.map((y) => (
                <rect key={y} x="30" y={y} width="4" height="3.4" rx="1.7" fill="#fff" fillOpacity="0.75" />
              ))}
          </g>
          <circle cx={glyph.joint[0]} cy={glyph.joint[1]} r="12" fill={`url(#${id}-h)`} />
          <circle cx={glyph.joint[0]} cy={glyph.joint[1]} r="4.6" fill="#FF7B5C" stroke="#fff" strokeWidth="2.4" />
        </>
      ) : (
        <circle cx="32" cy="32" r="8" fill={fill} />
      )}
    </svg>
  );
}
