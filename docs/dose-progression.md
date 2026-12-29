# How exercise doses adjust (for physio review)

Draft clinical content, for sign-off under Shortcut 84. The code is `src/lib/dose.ts` (rules) and
`src/data/doseLimits.ts` (limits); change the numbers there.

## Rules

- **Step up one** after two days in a row at the current dose that were:
  - done in full (every rep or set, with no hold cut short),
  - with good form, where the camera scored it (70/100 or more),
  - with the latest pain check-in at 3/10 or less, from the past week.
- **Step down one** after two days in a row that fell short of the dose, or straight away on a
  day with pain of 7/10 or more.
- Going up, the number of reps or sets rises to its ceiling before holds get longer. Going down
  is the reverse.
- The dose is never outside the limits below. Each exercise shows its range, why it last moved,
  and a "Go back to the starting dose" button.

## Limits

| Exercise | Reps or sets | Hold | Source |
| --- | --- | --- | --- |
| Isometric knee extension | 5–10 (step 1) | 5–45s (step 5) | 5–10 reps · hold 5–45s |
| Hip abduction | 5–15 (step 2) | 5s fixed | 5–15 reps · hold 5s |
| Heel slides | 5–10 (step 1) | | 5–10 reps |
| Mini squat, full squat | 5–15 (step 2) | | 5–15 a day |
| Single leg squat, forward lunge | 5–15 (step 2) | | 5–15 a day |
| Single leg stand | 3 sets fixed | 10–30s (step 5) | Aim for 10s, build up. **The 30s ceiling is provisional**: the guidance gives none. |
| Scapular winging: wall push-ups, wall slides, band rows, retraction | 10–15 (step 1), 2 sets | retraction 5s fixed | 10–15 reps, 2–3 sets daily |
| Scapular winging: chest stretch | 2–3 (step 1) | 20–30s (step 5) | Hold 20–30s, 2–3 times daily |
| Active knee extension, PROM hip flexion, knee hugs, calf stretch | fixed | 15–30s (step 5) | Hold 15–30s |

Exercises not listed (lumbar rolling, quad stretch) keep a fixed dose: their guidance gives no range.

## Questions for the physio

1. Are two days in a row the right evidence to step up, and two short days to step down?
2. Is 30 seconds the right ceiling for the single leg stand?
3. Should the step sizes differ (e.g. +1 rep rather than +2 for squats)?
