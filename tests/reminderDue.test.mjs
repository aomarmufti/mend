import { reminderDue, localParts } from '../src/lib/reminderDue.ts';

const results = [];
const check = (name, cond, got) => results.push([name, cond, got]);

// 08:10 UTC in winter is 08:10 in London, 09:10 in Paris, 03:10 in New York.
const now = new Date('2026-12-08T08:10:00Z');
check('London local time read correctly', localParts(now, 'Europe/London')?.minutes === 8 * 60 + 10, localParts(now, 'Europe/London'));
check('due just after the reminder time', reminderDue({ reminder: '08:00', tz: 'Europe/London', last_sent_on: null }, now).due);
check('not due before the reminder time', !reminderDue({ reminder: '08:30', tz: 'Europe/London', last_sent_on: null }, now).due);
check('not sent twice in one local day', !reminderDue({ reminder: '08:00', tz: 'Europe/London', last_sent_on: '2026-12-08' }, now).due);
check('sent again the next day', reminderDue({ reminder: '08:00', tz: 'Europe/London', last_sent_on: '2026-12-07' }, now).due);
check('respects the user time zone', !reminderDue({ reminder: '08:00', tz: 'America/New_York', last_sent_on: null }, now).due);
check('catches a missed run within two hours', reminderDue({ reminder: '07:30', tz: 'Europe/Paris', last_sent_on: null }, now).due);
check('gives up after two hours', !reminderDue({ reminder: '06:00', tz: 'Europe/London', last_sent_on: null }, now).due);
check('local date is the user date, not UTC', reminderDue({ reminder: '23:00', tz: 'Pacific/Auckland', last_sent_on: null }, now).localDate === '2026-12-08', reminderDue({ reminder: '23:00', tz: 'Pacific/Auckland', last_sent_on: null }, now));
check('a bad time zone never sends', !reminderDue({ reminder: '08:00', tz: 'Not/AZone', last_sent_on: null }, now).due);

let failed = 0;
for (const [name, ok, got] of results) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${ok ? '' : ` → ${JSON.stringify(got)}`}`);
  if (!ok) failed += 1;
}
console.log(`\n${results.length - failed}/${results.length} reminder checks passed`);
if (failed) process.exit(1);
