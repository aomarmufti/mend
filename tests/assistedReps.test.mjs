// Assisted reps: one count for each there-and-back of the weak limb, whatever
// the strong limb and the helper are doing. Runs the same pieces the coach runs.
import assert from 'node:assert/strict';
import { MOVEMENTS, RestingPlace, afterRep, evaluateAssisted, limbOf, measure, trunkLean } from '../src/components/coach/assistedMath.ts';
import { PatientLock, OwnArm } from '../src/components/coach/patientLock.ts';
import { trackReps, resolveInPosition, initialRepTrackerState, initialReadability } from '../src/components/coach/holdMath.ts';
import { strokeExercises, strokeCoach } from '../src/data/strokeExercises.ts';
import { scapularExercises, scapularCoach } from '../src/data/scapularExercises.ts';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS ', name); };
const A = 9 / 16, T = 0.2, U = 0.11;
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const P = (x, y, v = 0.95) => ({ x: x / A, y, z: 0, visibility: v });
const at = (o, len, deg) => [o[0] + len * Math.cos((deg * Math.PI) / 180), o[1] + len * Math.sin((deg * Math.PI) / 180)];

/** A body doing `movement` with one side, k from 0 (rest) to 1 (done). */
function frame(movement, side, k, { other = 0, noise = 0 } = {}) {
  const lm = Array.from({ length: 33 }, () => P(0.28, 0.4, 0.05));
  const s = side === 'left' ? 0 : 1;
  const put = (i, [x, y]) => { lm[i] = P(x + noise * rnd(), y + noise * rnd()); };
  const both = (i, p, d = 0.01) => { put(i, [p[0] - d, p[1]]); put(i + 1, [p[0] + d, p[1]]); };
  for (const [which, q] of [[s, k], [1 - s, other]]) {
    const off = which === 0 ? -0.01 : 0.01;
    if (limbOf(movement) === 'arm') {
      const sh = [0.25 + off, 0.4], hip = [0.25 + off, 0.4 + T];
      put(11 + which, sh); put(23 + which, hip);
      let el, wr;
      if (movement === 'elbowBend') { el = at(sh, U, 88); wr = at(el, U, 88 - 88 - 50 * q); }
      if (movement === 'shoulderLift') { el = at(sh, U, 82 - 75 * q); wr = at(el, U, 72 - 70 * q); }
      if (movement === 'tableReach') { wr = [sh[0] + 0.06 + 0.1 * q, sh[1] + 0.13]; el = [(sh[0] + wr[0]) / 2 - 0.02, sh[1] + 0.09]; }
      if (movement === 'wallPush') { el = at(sh, U, 8 + 47 * q); wr = at(el, U, 2 - 65 * q); }
      if (movement === 'bandRow') { el = at(sh, U, 20 + 105 * q); wr = at(el, U, 8 - 18 * q); }
      // Facing the camera: each arm goes out to its own side.
      if (movement === 'wallSlide') {
        const d = which === 0 ? 1 : -1, open = 88 + 58 * q;
        const sx = [0.28 + 0.045 * d, 0.4], hx = [0.28 + 0.03 * d, 0.4 + T];
        put(11 + which, sx); put(23 + which, hx);
        el = [sx[0] + d * U * Math.sin((open * Math.PI) / 180), sx[1] + U * Math.cos((open * Math.PI) / 180)];
        wr = [el[0] + d * 0.02, el[1] - U];
      }
      put(13 + which, el); put(15 + which, wr);
    } else if (movement === 'legOut') {
      // seen from above the foot of the bed: head at the top, feet at the bottom
      const d = which === 0 ? 0.05 : -0.05;
      const sh = [0.28 + d * 1.4, 0.3], hip = [0.28 + d, 0.3 + T];
      const leg = 90 - Math.sign(d) * 30 * q;
      put(11 + which, sh); put(23 + which, hip); put(25 + which, at(hip, 0.15, leg)); put(27 + which, at(hip, 0.3, leg));
    } else {
      const lift = movement === 'bridge' ? 0.07 * q : 0;
      const sh = [0.1, 0.6 + off], hip = [0.1 + T, 0.6 + off - lift];
      put(11 + which, sh); put(23 + which, hip);
      const thigh = movement === 'kneeBend' ? -45 * q : movement === 'legLower' ? 35 * q : -50;
      const kn = at(hip, 0.12, movement === 'bridge' ? -50 : thigh);
      put(25 + which, kn);
      put(27 + which, movement === 'kneeBend' ? at(kn, 0.12, 45 * q) : movement === 'legLower' ? at(kn, 0.12, 50 * q) : at(kn, 0.12, 45));
    }
  }
  if (limbOf(movement) === 'arm') both(25, [0.38, 0.6]);
  return lm;
}
const REPS = Object.fromEntries([
  ...strokeExercises.map((e) => [e.movement, strokeCoach(e)?.rep]),
  ...scapularExercises.map((e) => [e.movement, scapularCoach(e)?.rep]),
]);
const SOLO = ['wallPush', 'wallSlide', 'bandRow'];
/** Smooth there and back, `sec` a rep. */
const cycle = (i, sec = 4) => (1 - Math.cos((i / 30 / sec) * 2 * Math.PI)) / 2;

/** Drive the real chain, 30 frames a second. `scene(i)` gives every body in the picture. */
function run(movement, side, frames, scene, posture = SOLO.includes(movement) ? 'standing' : limbOf(movement) === 'arm' ? 'sitting' : 'lying') {
  const lock = new PatientLock(posture), own = new OwnArm(), rest = new RestingPlace(movement);
  let rep = initialRepTrackerState, read = initialReadability, reps = 0;
  const warns = new Set();
  const start = lock.update(scene(0), A, 0, true).patient;
  rest.set(measure(start, movement, side, A, T), 0);
  const lean = trunkLean(start, side, A);
  for (let i = 1; i <= frames; i++) {
    const now = i * 33;
    let lm = lock.update(scene(i), A, now, false).patient;
    if (lm && limbOf(movement) === 'arm') lm = own.check(lm, side, A, T, now);
    const v = lm && measure(lm, movement, side, A, T);
    if (v === null) rest.hold(now); else rest.update(v, now);
    const r = lm && evaluateAssisted(lm, A, movement, side, { value: rest.current, lean }, T, rep.phase !== 'ready');
    if (r?.warn) warns.add(r.warn);
    const res = resolveInPosition(read, r, now);
    read = res.tracker;
    if (res.unreadable && !res.inPosition) rep = initialRepTrackerState;
    const out = trackReps(rep, res.inPosition, now, REPS[movement]);
    rep = out.tracker;
    if (out.repBanked) reps++;
  }
  return { reps, warns: [...warns] };
}
const helperAt = (movement, k) => frame('elbowBend', 'right', k).map((p) => ({ ...p, x: p.x + 0.17 / A, y: p.y - 0.12 }));

for (const m of Object.keys(MOVEMENTS)) {
  for (const side of ['left', 'right']) {
    t(`${m} (${side}): ten slow reps count ten`, () =>
      assert.equal(run(m, side, 1200, (i) => [frame(m, side, cycle(i), { noise: 0.0015 })]).reps, 10));
  }
  t(`${m}: the strong limb moving counts nothing`, () =>
    assert.equal(run(m, 'right', 1200, (i) => [frame(m, 'right', 0, { other: m === 'bridge' ? 0 : cycle(i) })]).reps, 0));
  t(`${m}: a small twitch counts nothing`, () =>
    assert.equal(run(m, 'right', 1200, (i) => [frame(m, 'right', 0.2 * cycle(i), { noise: 0.0015 })]).reps, 0));
  t(`${m}: a helper moving beside a still patient counts nothing`, () =>
    assert.equal(run(m, 'right', 1200, (i) => {
      const both = [frame(m, 'right', 0), helperAt(m, cycle(i))];
      return i % 3 ? both : both.reverse();
    }).reps, 0));
}
t('the patient moving with a helper moving too still counts the patient', () =>
  assert.equal(run('elbowBend', 'right', 1200, (i) => {
    const both = [frame('elbowBend', 'right', cycle(i)), helperAt('elbowBend', cycle(i, 1.7))];
    return i % 2 ? both : both.reverse();
  }).reps, 10));
t('patient hidden while the helper keeps moving: the count waits', () =>
  assert.equal(run('elbowBend', 'right', 1200, (i) => (i < 5 ? [frame('elbowBend', 'right', 0)] : [helperAt('elbowBend', cycle(i))])).reps, 0));
t('losing sight at the top of a rep does not finish it', () =>
  assert.equal(run('elbowBend', 'right', 300, (i) => (i < 60 ? [frame('elbowBend', 'right', cycle(i))] : [])).reps, 0));
t('an arm that comes to rest somewhere new starts counting again', () => {
  // Rests at the starting place for 3 reps, then settles where a rep was "still going".
  const reps = run('elbowBend', 'right', 360 + 240 + 600, (i) => {
    if (i < 360) return [frame('elbowBend', 'right', cycle(i))];
    if (i < 600) return [frame('elbowBend', 'right', Math.min(0.4, (i - 360) / 60))];
    return [frame('elbowBend', 'right', 0.4 + 0.75 * cycle(i - 600))];
  }).reps;
  assert.ok(reps >= 7 && reps <= 9, `${reps}`);
});
t('a long pause at the top is one rep, and the next ones still count', () =>
  assert.equal(run('elbowBend', 'right', 60 + 300 + 60 + 600, (i) =>
    [frame('elbowBend', 'right', i < 60 ? cycle(i) : i < 360 ? 1 : cycle(i - 300))]).reps, 6));
t('lifting above shoulder level is warned about, up to it is not', () => {
  const lift = (top) => run('shoulderLift', 'right', 240, (i) => {
    const lm = frame('shoulderLift', 'right', 0);
    const sh = [0.26, 0.4], a = 82 - top * cycle(i), el = at(sh, U, a), wr = at(el, U, a);
    lm[14] = P(...el); lm[16] = P(...wr);
    return [lm];
  }).warns;
  assert.equal(lift(78).length, 0);
  assert.equal(lift(125).length, 1);
});
t('leaning the whole trunk instead of sliding is warned about', () => {
  const lean = (deg) => run('tableReach', 'right', 240, (i) => {
    const lm = frame('tableReach', 'right', cycle(i));
    const hip = [0.26, 0.6];
    lm[12] = P(...at(hip, T, -90 + deg * cycle(i)));
    return [lm];
  }).warns;
  assert.equal(lean(5).length, 0);
  assert.equal(lean(35).length, 1);
});
t('two sets of 50: a rest after every 10, a longer one between sets, then the end', () => {
  for (const [reps, rests] of [[50, 4], [30, 2]]) {
    const seen = [];
    for (let set = 0; set < 2; set++) for (let i = 1; i <= reps; i++) seen.push(afterRep(i, set, { reps, sets: 2, restEvery: 10 }));
    assert.equal(seen.filter((x) => x === 'rest').length, rests * 2);
    assert.deepEqual([seen[9], seen[reps - 1], seen[2 * reps - 1]], ['rest', 'nextSet', 'done']);
    assert.equal(seen.filter((x) => x === 'nextSet' || x === 'done').length, 2);
  }
});
console.log(`${n} assisted-rep checks pass`);
