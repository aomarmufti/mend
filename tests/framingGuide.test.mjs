import { framingGuide } from '../src/components/coach/framingGuide.ts';
import { assessSetup, DEFAULT_SETUP } from '../src/components/coach/setupCheck.ts';

const results = [];
const check = (name, cond, got) => results.push([name, cond, got]);
const near = (a, b) => Math.abs(a - b) < 1e-9;

function figure({ h = 0.6, cx = 0.5, top } = {}) {
  const y0 = top ?? (1 - h) / 2;
  const lm = Array.from({ length: 33 }, () => ({ x: cx, y: y0 + h / 2, visibility: 0.99 }));
  const set = (i, x, y) => { lm[i] = { x, y, visibility: 0.99 }; };
  set(0, cx, y0);
  set(11, cx - 0.02, y0 + 0.18 * h); set(12, cx + 0.02, y0 + 0.18 * h);
  set(23, cx - 0.02, y0 + 0.5 * h); set(24, cx + 0.02, y0 + 0.5 * h);
  set(25, cx - 0.02, y0 + 0.72 * h); set(26, cx + 0.02, y0 + 0.72 * h);
  set(27, cx - 0.02, y0 + h); set(28, cx + 0.02, y0 + h);
  return lm;
}
const A = 9 / 16;

{
  const a = assessSetup(figure(), { luma: 0.5 }, A);
  const g = framingGuide(a, DEFAULT_SETUP, 'standing');
  check('standing → vertical guide', g.axis === 'vertical', g);
  check('green when the line-up checks pass', g.distanceOk && g.framingOk, g);
  check('head sits in the top band', g.body[0] >= g.startBand[0] && g.body[0] <= g.startBand[1], g);
  check('feet sit in the bottom band', g.body[1] >= g.endBand[0] && g.body[1] <= g.endBand[1], g);
  check('bands span exactly the allowed distance range', near(g.endBand[1] - g.startBand[0], DEFAULT_SETUP.maxExtent) && near(g.endBand[0] - g.startBand[1], DEFAULT_SETUP.minExtent), g);
}
{
  const a = assessSetup(figure({ h: 0.2 }), { luma: 0.5 }, A);
  const g = framingGuide(a, DEFAULT_SETUP, 'standing');
  check('too far: head and feet fall short of the bands, and the guide is not green', a.hint === 'come-closer' && !g.distanceOk && g.body[0] > g.startBand[1], { hint: a.hint, g });
}
{
  const a = assessSetup(figure({ cx: 0.85 }), { luma: 0.5 }, A);
  const g = framingGuide(a, DEFAULT_SETUP, 'standing');
  check('off to one side: the centre falls outside the column', !g.framingOk && (g.marker.x < g.column[0] || g.marker.x > g.column[1]), g);
}
{
  const a = assessSetup(null, { luma: 0.5 }, A);
  const g = framingGuide(a, DEFAULT_SETUP, 'lying');
  check('nobody seen: lying guide is horizontal and centred', g.axis === 'horizontal' && g.body === null && near((g.startBand[0] + g.endBand[1]) / 2, 0.5), g);
}
{
  const lying = figure().map((p) => ({ ...p, x: p.y, y: 0.6 + (p.x - 0.5) }));
  const a = assessSetup(lying, { luma: 0.5 }, A);
  const g = framingGuide(a, DEFAULT_SETUP, 'lying');
  check('someone lying down gets a horizontal guide', g.axis === 'horizontal' && g.body !== null, g);
}

{
  // A forward lean a little wider than tall stays upright; a much wider one turns.
  const lean = { box: { minX: 0.3, maxX: 0.72, minY: 0.3, maxY: 0.66 }, centre: { x: 0.5, y: 0.5 }, checks: [] };
  check('a slight lean keeps the standing guide upright', framingGuide(lean, DEFAULT_SETUP, 'standing').axis === 'vertical');
  const wide = { ...lean, box: { minX: 0.1, maxX: 0.9, minY: 0.3, maxY: 0.66 } };
  check('a much wider pose turns it', framingGuide(wide, DEFAULT_SETUP, 'standing').axis === 'horizontal');
  check('once turned, it stays turned through a near-square pose', framingGuide(lean, DEFAULT_SETUP, 'standing', undefined, 'horizontal').axis === 'horizontal');
}

let failed = 0;
for (const [name, ok, got] of results) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` → ${JSON.stringify(got)}`}`);
  if (!ok) failed += 1;
}
console.log(`\n${results.length - failed}/${results.length} framing guide cases pass`);
if (failed) process.exit(1);
