import { canonicalUtcTimestamp, isValidHostToken, normalizeIp, normalizeLabel, zeekEpochToUtc } from './validate';

let failures = 0;
function check(name: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL ${name}\n     got      ${a}\n     expected ${e}`);
  }
}
function checkTrue(name: string, value: boolean): void {
  check(name, value, true);
}

check('timestamp Z canonical', canonicalUtcTimestamp('2026-11-10T09:14:22.481Z'), {
  ok: true,
  iso: '2026-11-10T09:14:22.481Z',
});
check('timestamp compact offset', canonicalUtcTimestamp('2026-11-10T09:14:22.481234+0000'), {
  ok: true,
  iso: '2026-11-10T09:14:22.481Z',
});
check('timestamp +02:00 converts to UTC', canonicalUtcTimestamp('2026-11-10T09:14:22+02:00'), {
  ok: true,
  iso: '2026-11-10T07:14:22.000Z',
});
check('timestamp -05:30 converts to UTC', canonicalUtcTimestamp('2026-11-10T09:14:22-05:30'), {
  ok: true,
  iso: '2026-11-10T14:44:22.000Z',
});
check('timestamp leap day accepted', canonicalUtcTimestamp('2024-02-29T23:59:59Z'), {
  ok: true,
  iso: '2024-02-29T23:59:59.000Z',
});
check('timestamp missing zone rejected', canonicalUtcTimestamp('2026-11-10T09:14:22'), {
  ok: false,
  message: 'Timestamp must include a time zone.',
});
check('timestamp bad calendar date rejected', canonicalUtcTimestamp('2026-02-30T09:14:22Z'), {
  ok: false,
  message: 'Timestamp date components are out of range.',
});
check('timestamp non-leap Feb 29 rejected', canonicalUtcTimestamp('2026-02-29T09:14:22Z'), {
  ok: false,
  message: 'Timestamp date components are out of range.',
});
check('timestamp hour 24 rejected', canonicalUtcTimestamp('2026-11-10T24:00:00Z'), {
  ok: false,
  message: 'Timestamp time components are out of range.',
});
check('timestamp offset out of range', canonicalUtcTimestamp('2026-11-10T09:14:22+15:00'), {
  ok: false,
  message: 'Timestamp time zone offset is out of range.',
});
check('timestamp offset 14:01 rejected', canonicalUtcTimestamp('2026-11-10T09:14:22+14:01'), {
  ok: false,
  message: 'Timestamp time zone offset is out of range.',
});
check('timestamp non-text rejected', canonicalUtcTimestamp(123), {
  ok: false,
  message: 'Timestamp is missing or not text.',
});
checkTrue('timestamp bad text rejected', !canonicalUtcTimestamp('yesterday').ok);

check('zeek epoch converts to UTC ms', zeekEpochToUtc('1700000000.123456'), {
  ok: true,
  iso: '2023-11-14T22:13:20.123Z',
});
checkTrue('zeek epoch rejects junk', !zeekEpochToUtc('not-an-epoch').ok);
checkTrue('zeek epoch rejects overflow', !zeekEpochToUtc('999999999999999').ok);

check('ipv4 normalized', normalizeIp('192.0.2.21'), '192.0.2.21');
check('ipv4 leading zero rejected', normalizeIp('192.0.2.021'), null);
check('ipv4 out of range rejected', normalizeIp('192.0.2.256'), null);
check('ipv6 expanded', normalizeIp('2001:db8::1'), '2001:0db8:0000:0000:0000:0000:0000:0001');
check('ipv6 compressed matches expanded', normalizeIp('2001:0db8:0:0:0:0:0:1'), normalizeIp('2001:db8::1'));
check('ipv6 embedded ipv4', normalizeIp('::ffff:192.0.2.1'), '0000:0000:0000:0000:0000:ffff:c000:0201');
check('ipv6 double :: rejected', normalizeIp('2001::db8::1'), null);
check('ipv6 zone rejected', normalizeIp('fe80::1%eth0'), null);
check('host token rejects markup', isValidHostToken('<img src=x onerror=alert(1)>'), false);
check('host token rejects url separators', isValidHostToken('http://example.test/path'), false);
check('host token rejects colon schemes', isValidHostToken('javascript:alert(1)'), false);
check('host token accepts hostname', isValidHostToken('egov-portal'), true);
check('label normalizes name and hostname', [normalizeLabel('Egov Portal'), normalizeLabel('egov-portal')], ['egov portal', 'egov portal']);

if (failures > 0) throw new Error(`${failures} validate check(s) failed`);
console.log('all passed');
