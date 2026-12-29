// The scapular winging plan: listed under Shoulder, the sheet's exercises and
// doses, done alone, and kept apart from the stroke plans.
import assert from 'node:assert/strict';
import { catalog, conditionIsReady, forSide, planFor, sessionFor } from '../src/data/catalog.ts';
import { conditionsForArea } from '../src/data/conditions.ts';
import { DOSE_LIMITS } from '../src/data/doseLimits.ts';
import { doseAt } from '../src/lib/dose.ts';
import { startsOf, withDose } from '../src/lib/useDose.ts';
import { fillSide } from '../src/data/strokeExercises.ts';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS ', name); };
const plan = planFor('scapular-winging');
const list = sessionFor(plan, 'Early');
const by = (slug) => list.find((e) => e.slug === `scapular-${slug}`);

t('it is a ready plan under Shoulder', () => {
  const c = conditionsForArea('shoulder').find((x) => x.slug === 'scapular-winging');
  assert.ok(c && conditionIsReady(c));
});
t('all of the sheet, in its order, as one daily list', () => {
  assert.deepEqual(list.map((e) => e.slug.replace('scapular-', '')), ['wall-push-up', 'wall-slide', 'band-row', 'prone-y', 'prone-t', 'chest-stretch', 'retraction']);
  assert.equal(plan.sessions.length, 0);
});
t('doses are the sheet\'s, starting at the low end', () => {
  for (const s of ['wall-push-up', 'wall-slide', 'band-row']) {
    assert.deepEqual([by(s).coach.targetReps, by(s).coach.sets], [10, 2]);
    assert.equal(by(s).doseLine, '10 reps × 2 sets');
  }
  assert.equal(by('prone-y').doseLine, '10 reps × 2 sets, hold each 2 seconds');
  assert.equal(by('retraction').doseLine, '10 reps × 2 sets, hold each 5 seconds');
  assert.equal(by('chest-stretch').doseLine, 'Hold 20 seconds, 2 times');
});
t('doses can climb to the top of the sheet\'s range and no further', () => {
  const top = (s) => doseAt(startsOf(by(s)).manual, DOSE_LIMITS[by(s).slug], 99);
  assert.equal(top('wall-push-up').count, 15);
  assert.deepEqual(top('retraction'), { count: 15, holdSec: 5 });
  assert.deepEqual(top('chest-stretch'), { count: 3, holdSec: 30 });
  assert.equal(top('prone-y').count, 10);
});
t('two full, pain-free days add a rep and keep both sets', () => {
  const e = by('wall-push-up');
  const rec = (date, reps) => ({ exerciseSlug: e.slug, date, at: Date.parse(date), reps, avgScore: 90, target: 20 });
  const pain = [{ date: '2026-01-02', value: 1 }];
  const up = withDose(e, [rec('2026-01-02', 20), rec('2026-01-03', 20)], pain, {});
  assert.deepEqual([up.coach.targetReps, up.coach.sets, up.manual.reps, up.manual.block, up.manual.sets], [11, 2, 11, 11, 2]);
  // One set of the two is not the full dose.
  assert.equal(withDose(e, [rec('2026-01-02', 10)], pain, {}).coach.targetReps, 10);
});
t('it is done alone: no helper, nobody\'s weak side, no stroke wording', () => {
  for (const e of list) {
    assert.equal(e.oneSided.helper, false);
    assert.equal(e.oneSided.pref, 'shoulderSide');
    if (e.coach) assert.equal(e.coach.solo, true);
    const words = [...e.steps, ...e.cues, ...e.oneSided.tips, e.oneSided.stop, e.setup, e.doseLine, ...(e.coach?.ready ?? [])].join(' ');
    assert.ok(!/helper|stroke|assisted|weaker/i.test(words), words);
  }
});
t('stroke plans do not pick these up, nor the other way round', () => {
  assert.equal(sessionFor(planFor('stroke-arm-and-leg'), 'Early').length, 8);
  assert.ok(list.every((e) => e.source === 'scapular'));
  assert.equal(planFor('frozen-shoulder')?.daily.length ?? 0, 0);
});
t('text is filled in for either side, or neither', () => {
  for (const e of catalog.filter((x) => x.source === 'scapular')) for (const side of ['left', 'right', null]) {
    const f = forSide(e, side);
    const text = [...f.steps, ...f.cues, f.setup, ...f.oneSided.tips, ...[...(e.coach?.ready ?? []), ...(e.coach?.guide ?? [])].map((r) => fillSide(r, side, 'affected'))].join(' ');
    assert.ok(!/[{}]|weaker/i.test(text), text);
  }
});
t('exercises without a camera check say why, and the hands-free ones run themselves', () => {
  for (const e of list) assert.equal(!e.coach, !!e.noCameraReason);
  assert.deepEqual(list.filter((e) => e.manual.auto).map((e) => e.slug), ['scapular-prone-y', 'scapular-prone-t', 'scapular-retraction']);
});
console.log(`${n} scapular-plan checks pass`);
