// With a helper in the picture, the coach must follow the patient and nobody
// else: not when the model reports them in a different order, not when the
// patient drops out for a moment, not when the helper's arm crosses theirs.
import assert from 'node:assert/strict';
import { PatientLock, OwnArm, distinctPeople, tapToFrame, LOST_MS } from '../src/components/coach/patientLock.ts';

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS ', name); };
const A = 9 / 16;
const pt = (x, y, visibility = 0.95) => ({ x: x / A, y, z: 0, visibility });

/** A body with its shoulders at (cx, top), in square units; `seated` puts the thighs level. */
function body({ cx = 0.28, top = 0.4, torso = 0.2, seated = true, lying = false, id } = {}) {
  const lm = Array.from({ length: 33 }, () => pt(cx, top, 0.1));
  const put = (l, r, x, y) => { lm[l] = pt(x - 0.01, y); lm[r] = pt(x + 0.01, y); };
  if (lying) {
    lm[0] = pt(cx - 0.05, top);
    put(11, 12, cx, top); put(13, 14, cx + 0.08, top); put(15, 16, cx + 0.16, top);
    put(23, 24, cx + torso, top); put(25, 26, cx + torso + 0.1, top); put(27, 28, cx + torso + 0.2, top);
  } else {
    lm[0] = pt(cx, top - 0.08);
    put(11, 12, cx, top); put(13, 14, cx, top + 0.11); put(15, 16, cx + 0.1, top + 0.11);
    put(23, 24, cx, top + torso);
    if (seated) { put(25, 26, cx + 0.15, top + torso); put(27, 28, cx + 0.15, top + torso + 0.15); }
    else { put(25, 26, cx, top + torso + 0.16); put(27, 28, cx, top + torso + 0.32); }
  }
  lm.id = id;
  return lm;
}
const patient = (o) => body({ id: 'patient', ...o });
const helper = (o) => body({ id: 'helper', cx: 0.42, top: 0.25, torso: 0.22, seated: false, ...o });
const settle = (lock, poses) => { let r; for (let i = 0; i < 10; i++) r = lock.update(poses, A, i * 33, true); return r; };

t('lining up picks the seated person over the standing helper, whichever comes first', () => {
  for (const poses of [[patient(), helper()], [helper(), patient()]]) {
    const r = settle(new PatientLock('sitting'), poses);
    assert.equal(r.patient.id, 'patient');
    assert.deepEqual(r.others.map((p) => p.id), ['helper']);
  }
});
t('and the person lying down over the helper standing beside the bed', () => {
  const r = settle(new PatientLock('lying'), [helper({ cx: 0.3 }), body({ lying: true, cx: 0.1, top: 0.7, id: 'patient' })]);
  assert.equal(r.patient.id, 'patient');
});
t('a helper who walked in first is not locked for good', () => {
  const lock = new PatientLock('sitting');
  settle(lock, [helper()]);
  assert.equal(settle(lock, [helper(), patient()]).patient.id, 'patient');
});
t('the order the model reports people in does not matter while counting', () => {
  const lock = new PatientLock('sitting');
  settle(lock, [patient(), helper()]);
  for (let i = 0; i < 200; i++) {
    const poses = i % 2 ? [patient(), helper()] : [helper(), patient()];
    assert.equal(lock.update(poses, A, 400 + i * 33, false).patient.id, 'patient');
  }
});
t('patient not detected: the answer is nobody, never the helper', () => {
  const lock = new PatientLock('sitting');
  settle(lock, [patient(), helper()]);
  let r;
  for (let i = 0; i < 200; i++) {
    r = lock.update([helper()], A, 400 + i * 33, false);
    assert.equal(r.patient, null);
  }
  assert.equal(r.lost, true);
  assert.equal(lock.update([helper(), patient()], A, 7100, false).patient.id, 'patient');
});
t('a short dropout is not called lost', () => {
  const lock = new PatientLock('sitting');
  settle(lock, [patient()]);
  assert.equal(lock.update([], A, 297 + LOST_MS - 100, false).lost, false);
});
t('a helper leaning in close while the patient is hidden is still not the patient', () => {
  const lock = new PatientLock('sitting');
  settle(lock, [patient(), helper()]);
  for (let i = 0; i <= 100; i++) {
    // walks from beside the patient to half a torso away
    const r = lock.update([helper({ cx: 0.42 - 0.001 * Math.min(i, 30), top: 0.3 })], A, 400 + i * 33, false);
    assert.equal(r.patient, null);
  }
});
t('the patient can shift in the chair and stay followed', () => {
  const lock = new PatientLock('sitting');
  settle(lock, [patient(), helper()]);
  for (let i = 0; i < 60; i++) {
    const r = lock.update([helper(), patient({ cx: 0.28 + 0.001 * i })], A, 400 + i * 33, false);
    assert.equal(r.patient?.id, 'patient');
  }
});
t('tapping someone overrides the guess, and sticks', () => {
  const lock = new PatientLock('sitting');
  const poses = [patient(), helper()];
  settle(lock, poses);
  assert.equal(lock.choose(poses, 0.42 / A, 0.36, A, 400), true);
  assert.equal(lock.update(poses, A, 433, true).patient.id, 'helper');
  assert.equal(lock.update(poses, A, 466, false).patient.id, 'helper');
});
t('tapping empty space changes nothing', () => {
  const lock = new PatientLock('sitting');
  settle(lock, [patient()]);
  assert.equal(lock.choose([patient()], 0.05, 0.95, A, 400), false);
  assert.equal(lock.update([patient()], A, 433, false).patient.id, 'patient');
});
t('one person reported twice is one person', () => {
  assert.equal(distinctPeople([patient(), patient({ cx: 0.285 })], A).length, 1);
});

t("the helper's hand taken for the patient's wrist is refused, and theirs is taken back", () => {
  const own = new OwnArm();
  const lm = patient();
  assert.ok(own.check(lm, 'right', A, 0.2, 0)[16].visibility > 0.9);
  const jumped = lm.map((p, i) => (i === 16 ? pt(0.2, 0.42) : p));
  const r = own.check(jumped, 'right', A, 0.2, 33);
  assert.equal(r[16].visibility, 0);
  assert.equal(r[14].visibility, 0);
  assert.ok(own.check(lm, 'right', A, 0.2, 66)[16].visibility > 0.9);
});
t('an arm longer than an arm is not an arm', () => {
  const lm = patient().map((p, i) => (i === 16 ? pt(0.55, 0.51) : p));
  assert.equal(new OwnArm().check(lm, 'right', A, 0.2, 0)[16].visibility, 0);
});
t('normal assisted movement is never refused', () => {
  const own = new OwnArm();
  for (let i = 0; i < 300; i++) {
    const a = (Math.PI / 4) * (1 - Math.cos((i / 60) * 2 * Math.PI));
    const lm = patient().map((p, k) => (k === 16 ? pt(0.29 + 0.1 * Math.cos(a), 0.51 - 0.1 * Math.sin(a)) : p));
    assert.ok(own.check(lm, 'right', A, 0.2, i * 33)[16].visibility > 0.9, `frame ${i}`);
  }
});

t('a tap lands on the right spot through mirroring, crop and letterbox', () => {
  const video = { width: 1280, height: 720 };
  const box = { width: 400, height: 800 };
  const near = (a, x, y) => { assert.ok(Math.abs(a.x - x) < 1e-6 && Math.abs(a.y - y) < 1e-6, JSON.stringify(a)); };
  near(tapToFrame({ x: 200, y: 400 }, box, video, 'cover'), 0.5, 0.5);
  // The left of a mirrored picture is the right of the raw one.
  near(tapToFrame({ x: 0, y: 400 }, box, video, 'contain'), 1, 0.5);
  assert.equal(tapToFrame({ x: 200, y: 10 }, box, video, 'contain'), null);
});
console.log(`${n} patient-lock checks pass`);
