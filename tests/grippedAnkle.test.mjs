import assert from 'node:assert/strict';
import { evaluateSignal } from '../src/components/coach/holdMath.ts';

// Side-on quad stretch: thigh down, heel folded up to the buttock.
const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
const set = (i, x, y, v = 1) => (lm[i] = { x, y, visibility: v });
set(11, 0.5, 0.2); set(12, 0.5, 0.2);
set(23, 0.5, 0.5); set(24, 0.5, 0.5);
set(25, 0.5, 0.72); set(26, 0.5, 0.72);       // knee straight below the hip
set(27, 0.5, 0.9); set(28, 0.5, 0.9);          // far ankle: planted
set(25, 0.5, 0.72); set(27, 0.56, 0.54, 0.3);  // near ankle folded up, hand over it: 0.3 confidence
const signal = { kind: 'jointBand', knee: { max: 105 }, hip: { min: 130 } };

let n = 0;
const t = (name, fn) => { fn(); n++; console.log('PASS ', name); };
t('a quad stretch with the ankle at 0.3 confidence (hand gripping it) is still read', () => {
  const r = evaluateSignal(lm, 0.5, signal, { left: null, right: null }, 0.3);
  assert.ok(r, 'reading must not be null');
  assert.equal(r.inPosition, true);
});
t('an ankle below 0.25 is still treated as unreadable', () => {
  const x = lm.map((p) => ({ ...p })); x[27].visibility = 0.1; x[28].visibility = 0.1;
  assert.equal(evaluateSignal(x, 0.5, signal, { left: null, right: null }, 0.3), null);
});
console.log(`${n}/${n} gripped-ankle cases pass`);
