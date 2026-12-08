import { ladder, doseAt, deriveDose, describeChange } from '../src/lib/dose.ts';
import { DOSE_LIMITS } from '../src/data/doseLimits.ts';

const results = [];
const check = (name, cond, got) => results.push([name, cond, got]);
const J = JSON.stringify;

const squat = DOSE_LIMITS['mini-squat']; // 5–15, step 2
const iso = DOSE_LIMITS['isometric-knee-extension']; // 5–10 reps, 5–45s holds
const camSquat = { count: 10, holdSec: null };
const manSquat = { count: 5, holdSec: null };

// Ladder
{
  const l = ladder(camSquat, squat);
  check('squat ladder climbs 10 → 12 → 14 → 15', J(l.up.map((d) => d.count)) === '[12,14,15]', l.up);
  check('squat ladder falls 10 → 8 → 6 → 5', J(l.down.map((d) => d.count)) === '[8,6,5]', l.down);
  const i = ladder({ count: 5, holdSec: 5 }, iso);
  check('isometric: reps rise to 10 before the hold gets longer', i.up[4].count === 10 && i.up[4].holdSec === 5 && i.up[5].holdSec === 10, i.up.slice(0, 7));
  check('isometric: the hold tops out at 45s', i.up.at(-1).holdSec === 45 && i.up.at(-1).count === 10, i.up.at(-1));
  check('no limits, no ladder', ladder(camSquat, undefined).up.length === 0);
  check('doseAt clamps past the top', doseAt(camSquat, squat, 99).count === 15);
  check('doseAt clamps past the bottom', doseAt(camSquat, squat, -99).count === 5);
}

const day = (n) => `2026-11-${String(n).padStart(2, '0')}`;
const rec = (n, reps, extra = {}) => ({ date: day(n), at: n, reps, avgScore: 85, ...extra });
const lowPain = (ns) => ns.map((n) => ({ date: day(n), value: 2 }));
const starts = { camera: camSquat, manual: manSquat };

{
  const s = deriveDose({ records: [rec(1, 10), rec(2, 10)], pain: lowPain([1, 2]), starts, limits: squat });
  check('two strong days in a row → up one step', s.level === 1 && s.change?.dir === 'up' && s.change.to.count === 12, s);
  check('the change says why', describeChange(s.change, 'reps') === 'Up to 12 reps (from 10) after two strong sessions in a row.', describeChange(s.change, 'reps'));
}
{
  const s = deriveDose({ records: [rec(1, 10)], pain: lowPain([1]), starts, limits: squat });
  check('one strong day is not enough', s.level === 0 && s.change === null, s);
}
{
  const s = deriveDose({ records: [rec(1, 10), rec(2, 10), rec(3, 10), rec(4, 10)], pain: lowPain([1, 2, 3, 4]), starts, limits: squat });
  check('doing the old dose twice after a step up steps back down', s.level === 0 && s.change.reason === 'short', s);
}
{
  const s = deriveDose({ records: [rec(1, 10), rec(2, 10), rec(3, 12), rec(4, 12)], pain: lowPain([1, 2, 3, 4]), starts, limits: squat });
  check('keeps climbing as each new dose is done in full', s.level === 2 && s.change.to.count === 14, s);
}
{
  const s = deriveDose({ records: [rec(1, 10), rec(2, 10)], pain: [], starts, limits: squat });
  check('no pain check-in → no step up', s.level === 0, s);
}
{
  const s = deriveDose({ records: [rec(1, 10), rec(2, 10)], pain: [{ date: day(1), value: 5 }, { date: day(2), value: 5 }], starts, limits: squat });
  check('moderate pain → no step up', s.level === 0, s);
}
{
  const s = deriveDose({ records: [rec(1, 10), rec(2, 10)], pain: [{ date: '2026-10-01', value: 1 }], starts, limits: squat });
  check('a month-old check-in is too stale to move up on', s.level === 0, s);
}
{
  const s = deriveDose({ records: [rec(1, 10, { avgScore: 50 }), rec(2, 10, { avgScore: 50 })], pain: lowPain([1, 2]), starts, limits: squat });
  check('poor form → no step up', s.level === 0, s);
}
{
  const s = deriveDose({ records: [rec(1, 10, { partialReps: 2 }), rec(2, 10)], pain: lowPain([1, 2]), starts, limits: squat });
  check('short holds counted anyway are not a full session', s.level === 0, s);
}
{
  const s = deriveDose({ records: [rec(1, 6), rec(2, 7)], pain: lowPain([1, 2]), starts, limits: squat });
  check('two short days → down one step', s.level === -1 && s.change.reason === 'short' && s.change.to.count === 8, s);
}
{
  const s = deriveDose({ records: [rec(1, 6), rec(2, 10), rec(3, 6)], pain: lowPain([1, 2, 3]), starts, limits: squat });
  check('short days that are not in a row do not step down', s.level === 0, s);
}
{
  const s = deriveDose({ records: [rec(1, 10)], pain: [{ date: day(1), value: 8 }], starts, limits: squat });
  check('a high pain day steps down at once', s.level === -1 && s.change.reason === 'pain', s);
}
{
  const recs = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => rec(n, 3));
  const s = deriveDose({ records: recs, pain: lowPain(recs.map((_, i) => i + 1)), starts, limits: squat });
  check('never below the minimum', doseAt(camSquat, squat, s.level).count === 5, s);
}
{
  const recs = Array.from({ length: 30 }, (_, i) => rec(i + 1, 15));
  const s = deriveDose({ records: recs, pain: lowPain(recs.map((_, i) => i + 1)), starts, limits: squat });
  check('never above the maximum', doseAt(camSquat, squat, s.level).count === 15, s);
}
{
  // Timer sessions are judged against the timer's own dose (5 reps).
  const s = deriveDose({
    records: [rec(1, 5, { selfReported: true, avgScore: null }), rec(2, 5, { selfReported: true, avgScore: null })],
    pain: lowPain([1, 2]),
    starts,
    limits: squat,
  });
  check('self-reported sessions use the timer dose and can progress', s.level === 1 && doseAt(manSquat, squat, 1).count === 7, s);
}
{
  const s = deriveDose({ records: [rec(1, 10), rec(2, 10)], pain: lowPain([1, 2]), starts, limits: undefined });
  check('no limits → fixed dose', s.level === 0 && s.change === null, s);
}
{
  const s = deriveDose({ records: [rec(1, 8, { target: 8 }), rec(2, 8, { target: 8 })], pain: lowPain([1, 2]), starts, limits: squat });
  check('a recorded target is what the session is judged against', s.level === 1, s);
}

let failed = 0;
for (const [name, ok, got] of results) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` → ${J(got)}`}`);
  if (!ok) failed += 1;
}
console.log(`\n${results.length - failed}/${results.length} dose cases pass`);
if (failed) process.exit(1);
