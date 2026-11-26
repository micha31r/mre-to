import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { createMemoryRedis } from '../src/memory-redis.js';
import { base32Decode, base32Encode, matchTotp, totpCode, totpCounter } from '../src/totp.js';

// RFC 6238 test secret: the ASCII string "12345678901234567890".
const RFC_SECRET = base32Encode(new TextEncoder().encode('12345678901234567890'));

test('matches the RFC 6238 SHA-1 test vectors', async () => {
  assert.equal(RFC_SECRET, 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
  assert.deepEqual(base32Decode(RFC_SECRET), new TextEncoder().encode('12345678901234567890'));
  for (const [seconds, expected] of [[59, '94287082'], [1111111109, '07081804'], [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']]) {
    assert.equal(await totpCode(RFC_SECRET, totpCounter(seconds * 1000), 8), expected);
  }
});

test('accepts the current code and one step of drift either way, nothing further', async () => {
  const now = 1_800_000_000_000;
  const at = async (offsetSteps) => totpCode(RFC_SECRET, totpCounter(now) + offsetSteps);
  assert.equal(await matchTotp(RFC_SECRET, await at(0), now), totpCounter(now));
  assert.equal(await matchTotp(RFC_SECRET, await at(-1), now), totpCounter(now) - 1);
  assert.equal(await matchTotp(RFC_SECRET, await at(1), now), totpCounter(now) + 1);
  assert.equal(await matchTotp(RFC_SECRET, await at(-2), now), null);
  assert.equal(await matchTotp(RFC_SECRET, '', now), null);
});

test('sign-in needs the password and a fresh code when ADMIN_TOTP_SECRET is set', async () => {
  const now = 1_800_000_000_000;
  const app = createApp({
    env: { ADMIN_PASSWORD: 'hunter2', SESSION_SECRET: 's', ADMIN_TOTP_SECRET: RFC_SECRET },
    redis: createMemoryRedis(),
    now: () => now,
  });
  const login = (body) => app(new Request('https://mre.to/admin/api/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://mre.to' }, body: JSON.stringify(body) }));
  const code = await totpCode(RFC_SECRET, totpCounter(now));

  const signedOut = await app(new Request('https://mre.to/admin/api/session'));
  assert.equal((await signedOut.json()).totp, true);

  assert.equal((await login({ password: 'hunter2' })).status, 401);
  assert.equal((await login({ password: 'wrong', code })).status, 401);
  // A wrong password doesn't burn the code.
  const ok = await login({ password: 'hunter2', code });
  assert.equal(ok.status, 200);
  assert.match(ok.headers.get('set-cookie'), /^mre_admin=/);
  // The same code can't be used again.
  assert.equal((await login({ password: 'hunter2', code })).status, 401);
});
