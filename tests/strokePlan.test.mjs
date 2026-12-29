// The stroke plans: the right exercises under the right part of the body, at
// the sheet's doses, written for whichever side is weak.
import assert from 'node:assert/strict';
import { catalog, conditionIsReady, forSide, planFor, sessionFor } from '../src/data/catalog.ts';
import { conditionsForArea } from '../src/data/conditions.ts';
import { fillSide, strokeExercises } from '../src/data/strokeExercises.ts';
import { DOSE_LIMITS } from '../src/data/doseLimits.ts';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS ', name); };
const slugs = (c) => sessionFor(planFor(c), 'Early').map((e) => e.slug);

t('stroke offers arm, leg, or both, all ready', () => {
  const list = conditionsForArea('stroke');
  assert.equal(list.length, 3);
  assert.ok(list.every(conditionIsReady));
});
t('arm is four in the morning, leg is four at night, both is all eight', () => {
  const both = planFor('stroke-arm-and-leg');
  assert.deepEqual(both.sessions.map((s) => [s.slot, s.exercises.length]), [['morning', 4], ['night', 4]]);
  assert.deepEqual(planFor('stroke-arm').sessions.map((s) => s.slot), ['morning']);
  assert.deepEqual(planFor('stroke-leg').sessions.map((s) => s.slot), ['night']);
  assert.deepEqual([...slugs('stroke-arm'), ...slugs('stroke-leg')], slugs('stroke-arm-and-leg'));
});
t('doses are the sheet\'s: 50 × 2 for the arm, 30 × 2 for the leg, and never stepped up', () => {
  for (const e of strokeExercises) {
    assert.deepEqual([e.reps, e.sets], e.part === 'arm' ? [50, 2] : [30, 2]);
    assert.equal(DOSE_LIMITS[e.slug], undefined);
    const c = catalog.find((x) => x.slug === e.slug);
    if (c.coach) assert.deepEqual([c.coach.targetReps, c.coach.sets, c.coach.restEvery], [e.reps, e.sets, 10]);
  }
});
t('seven have the camera coach; forearm turning says why it does not', () => {
  const none = strokeExercises.filter((e) => !e.movement);
  assert.deepEqual(none.map((e) => e.slug), ['stroke-forearm-turn']);
  assert.ok(none[0].noCameraReason);
});
t('text is filled in for either side, or neither, with nothing left over', () => {
  for (const e of catalog.filter((x) => x.source === 'stroke')) {
    for (const side of ['left', 'right', null]) {
      const f = forSide(e, side);
      const text = [...f.steps, ...f.cues, f.setup, ...f.oneSided.tips, ...(e.coach?.ready ?? []).map((r) => fillSide(r, side)), ...(e.coach?.guide ?? []).map((r) => fillSide(r, side))].join(' ');
      assert.ok(!/[{}]/.test(text), text);
      if (side) assert.ok(text.includes(side));
    }
  }
  assert.equal(fillSide('{side} hand, {other} hand on top', 'left'), 'Left hand, right hand on top');
});
t('other plans are untouched', () => {
  assert.equal(planFor('patellofemoral-pain-syndrome')?.sessions.length ?? 0, 0);
  const plain = catalog.find((e) => !e.oneSided);
  assert.equal(forSide(plain, 'left'), plain);
});
console.log(`${n} stroke-plan checks pass`);
