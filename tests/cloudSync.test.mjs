import { mergeKey, toCloud, fromCloud } from '../src/lib/cloud/merge.ts';
import { verifyWebhook } from '../src/lib/server/webhookSignature.ts';
import { createHmac } from 'node:crypto';

const results = [];
const check = (name, cond, got) => results.push([name, cond, got]);
const J = JSON.stringify;

// Exercise log: union by id, newest first.
{
  const local = J([{ id: 'b', at: 2 }, { id: 'a', at: 1 }]);
  const remote = J([{ id: 'c', at: 3 }, { id: 'a', at: 1 }]);
  const out = JSON.parse(mergeKey('mend:exercise-log:v1', { raw: local, at: 10 }, { raw: remote, at: 20 }));
  check('exercise logs from two devices are combined, none lost', out.map((r) => r.id).join() === 'c,b,a', out);
}

// Session log: completed days union, pain by date with the newer side winning.
{
  const local = J({ completedDates: ['2026-12-01'], painLog: { '2026-12-01': 4, '2026-12-02': 3 } });
  const remote = J({ completedDates: ['2026-12-02'], painLog: { '2026-12-02': 5 } });
  const out = JSON.parse(mergeKey('mend:session-log:v1', { raw: local, at: 30 }, { raw: remote, at: 20 }));
  check('completed days from both devices are kept', J(out.completedDates) === J(['2026-12-01', '2026-12-02']), out);
  check('a pain score logged on both takes the newer device', out.painLog['2026-12-02'] === 3 && out.painLog['2026-12-01'] === 4, out);
}

// Profile: plans union, furthest stage kept, earliest trial kept.
{
  const local = J({ plans: [{ conditionSlug: 'knee', stage: 'Middle', addedAt: 5 }], trialStartedAt: 100, reminder: '08:00' });
  const remote = J({ plans: [{ conditionSlug: 'knee', stage: 'Early', addedAt: 3 }, { conditionSlug: 'hip', stage: 'Early', addedAt: 4 }], trialStartedAt: 50, reminder: '19:00' });
  const out = JSON.parse(mergeKey('mend:profile:v1', { raw: local, at: 10 }, { raw: remote, at: 20 }));
  const knee = out.plans.find((p) => p.conditionSlug === 'knee');
  check('plans from both devices are kept', out.plans.length === 2, out);
  check('the furthest stage reached is kept', knee.stage === 'Middle' && knee.addedAt === 3, knee);
  check('the earliest trial start is kept', out.trialStartedAt === 50, out);
  check('single settings take the newer side', out.reminder === '19:00', out);
}

// Single values: newer wins; first sign-in uploads local; deletions respected.
check('a newer local preference wins', mergeKey('mend:prefs:v1', { raw: '{"voice":false}', at: 30 }, { raw: '{"voice":true}', at: 20 }) === '{"voice":false}', '');
check('a newer cloud preference wins', mergeKey('mend:prefs:v1', { raw: '{"voice":false}', at: 10 }, { raw: '{"voice":true}', at: 20 }) === '{"voice":true}', '');
check('data made before signing in is kept when the cloud has none', mergeKey('mend:tips:v1', { raw: '{"a2hs":true}', at: 1 }, { raw: null, at: 0 }) === '{"a2hs":true}', '');
check('a fresh device takes the cloud copy', mergeKey('mend:tips:v1', { raw: null, at: 0 }, { raw: '{"a2hs":true}', at: 5 }) === '{"a2hs":true}', '');
check('a newer local deletion wins', mergeKey('mend:demo:v1', { raw: null, at: 50 }, { raw: '{}', at: 20 }) === null, '');
check('the active plan slug round-trips as a bare string', fromCloud('mend:active-condition:v1', toCloud('patellofemoral-pain-syndrome')) === 'patellofemoral-pain-syndrome', '');
check('JSON round-trips unchanged', fromCloud('mend:prefs:v1', toCloud('{"voice":true}')) === '{"voice":true}', '');

// Stripe webhook signatures.
{
  const secret = 'whsec_test';
  const payload = '{"type":"customer.subscription.updated"}';
  const t = 1_800_000_000;
  const sig = createHmac('sha256', secret).update(`${t}.${payload}`).digest('hex');
  check('a correctly signed webhook is accepted', verifyWebhook(payload, `t=${t},v1=${sig}`, secret, t * 1000), '');
  check('a tampered body is rejected', !verifyWebhook(payload + ' ', `t=${t},v1=${sig}`, secret, t * 1000), '');
  check('a replay ten minutes later is rejected', !verifyWebhook(payload, `t=${t},v1=${sig}`, secret, (t + 600) * 1000), '');
  check('a missing header is rejected', !verifyWebhook(payload, null, secret, t * 1000), '');
}

let failed = 0;
for (const [name, ok, got] of results) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : JSON.stringify(got)}`); if (!ok) failed++; }
console.log(`${results.length - failed}/${results.length} cloud sync and billing cases pass`);
process.exit(failed ? 1 : 0);
