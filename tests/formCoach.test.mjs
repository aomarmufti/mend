import { easeReading, easedEntryQuality, initialSupport, initialVoice, stepVoice, STRUGGLE_MS } from '../src/components/coach/formCoach.ts';

const results = [];
const check = (name, cond, got) => results.push([name, cond, got]);

/** Run frames every 100ms; returns what was said, with times. */
function run(mem, frames) {
  const said = [];
  for (const f of frames) {
    const step = stepVoice(mem, { busy: false, idle: false, mode: 'reps', eased: false, quality: 50, inPosition: false, ...f });
    mem = step.memory;
    if (step.say) said.push({ t: f.now, text: step.say });
  }
  return { mem, said };
}
const span = (from, to, f) => Array.from({ length: Math.round((to - from) / 100) }, (_, i) => ({ now: from + i * 100, ...f }));
const BEND = 'Bend your knee further.';

{
  const { said } = run(initialVoice(0, 0), span(0, 1000, { hint: BEND }));
  check('a fault under a second and a bit is not mentioned', said.length === 0, said);
}
{
  const { said } = run(initialVoice(0, 0), span(0, 3000, { hint: BEND }));
  check('a fault that lasts gets one correction', said.length === 1 && said[0].text.includes('knee'), said);
  check('...about 1.2s in, not at once', said[0].t >= 1200 && said[0].t <= 1300, said);
}
{
  const { said } = run(initialVoice(0, 0), span(0, 9000, { hint: BEND }));
  check('the same correction is not repeated every few seconds', said.length === 1, said);
}
{
  const { said } = run(initialVoice(0, 0), span(0, 30_000, { hint: BEND }));
  check('a long struggle hears only a few corrections in 30s', said.length >= 2 && said.length <= 4, said);
  const gaps = said.slice(1).map((s, i) => s.t - said[i].t);
  check('never two in quick succession', gaps.every((g) => g >= 5000), gaps);
}
{
  const { said } = run(initialVoice(0, 0), span(0, 3000, { hint: BEND, busy: true }));
  check('stays quiet while something else is being said', said.length === 0, said);
}
{
  const { said } = run(initialVoice(0, 0), span(0, 3000, { hint: BEND, idle: true }));
  check('stays quiet while resting', said.length === 0, said);
}
{
  const r = run(initialVoice(0, 0), [...span(0, 2000, { hint: BEND }), ...span(2000, 2500, { inPosition: true, quality: 100 })]);
  check('fixing it after a correction earns a word of praise (reps)', r.said.length === 2 && /better|like that|Perfect|that's it/i.test(r.said[1].text), r.said);
}
{
  const r = run(initialVoice(0, 0), span(0, STRUGGLE_MS + 2000, { hint: BEND, quality: 40 }));
  check('a long struggle raises the support level, mid-attempt', r.mem.support === 1, r.mem.support);
}
{
  let mem = initialVoice(2, 0);
  for (let i = 0; i < 3; i++) {
    const base = i * 4000;
    mem = run(mem, [...span(base, base + 500, { quality: 60 }), ...span(base + 500, base + 3500, { inPosition: true, quality: 100 })]).mem;
  }
  check('three clean, quick entries step support back down', mem.support === 1, mem.support);
}
{
  const r = run(initialVoice(2, 0), span(0, 3000, { hint: BEND }));
  check('more support: a gentler phrasing', r.said.length === 1 && /fine|comfortable|No rush/.test(r.said[0].text), r.said);
}
{
  const r = run(initialVoice(1, 0), span(0, 40_000, { hint: BEND, quality: 40 }));
  check('when the corrections run out, someone who needs support is reassured once', r.said.filter((s) => s.text.startsWith('Go as far as is comfortable')).length === 1, r.said);
}
{
  const r = run(initialVoice(0, 0), [...span(0, 300, { quality: 60 }), ...span(300, 6000, { inPosition: true, quality: 75, mode: 'hold' })]);
  check('someone finding it easy is invited a little deeper on a stretch, once', r.said.filter((s) => /deeper|further/.test(s.text)).length === 1, r.said);
  const r2 = run(initialVoice(1, 0), [...span(0, 300, { quality: 60 }), ...span(300, 6000, { inPosition: true, quality: 75, mode: 'hold' })]);
  check('someone who needs support is never pushed deeper', r2.said.length === 0, r2.said);
}

// Leeway
{
  const near = { inPosition: false, quality: 90, side: 'left', kneeAngle: 140, hipAngle: null, hint: BEND };
  check('no leeway at support 0', !easeReading(near, 'jointBand', 0).eased);
  const e = easeReading(near, 'jointBand', 1);
  check('support 1: a few degrees short counts', e.eased && e.reading.inPosition && !e.reading.hint, e);
  check('support 1 leeway is about 3.6 degrees on an angle', easedEntryQuality('jointBand', 1) === 88);
  check('support 2 leeway is about 6 degrees on an angle', easedEntryQuality('jointBand', 2) === 80);
  check('well short never counts', !easeReading({ ...near, quality: 50 }, 'jointBand', 2).eased);
  check('never looser than where a hold stops counting', easedEntryQuality('singleLegStance', 2) === 62);
  check('signals on other scales are never eased', easedEntryQuality('heelSlide', 2) === null);
}

// Starting level
{
  check('no history: no extra support', initialSupport([]) === 0);
  check('good recent form: no extra support', initialSupport([{ avgScore: 85, reps: 10 }, { avgScore: 90, reps: 10 }]) === 0);
  check('middling form: some support', initialSupport([{ avgScore: 55, reps: 10 }, { avgScore: 60, reps: 10 }]) === 1);
  check('low form: more support', initialSupport([{ avgScore: 35, reps: 6 }, { avgScore: 40, reps: 7 }]) === 2);
  check('every recent session cut short: more support', initialSupport([{ avgScore: null, reps: 3, target: 5 }, { avgScore: null, reps: 4, target: 5 }]) === 2);
}

let failed = 0;
for (const [name, ok, got] of results) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` → ${JSON.stringify(got)}`}`);
  if (!ok) failed += 1;
}
console.log(`\n${results.length - failed}/${results.length} form coach cases pass`);
if (failed) process.exit(1);
