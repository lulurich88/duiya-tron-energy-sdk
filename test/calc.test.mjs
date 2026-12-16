import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { calculateCosts, parseArgs } from '../bin/tron-fee-calc.mjs';
import { DuiYaV2Client, signRequest } from '../examples/node/duiya-v2-client.mjs';

test('calculateCosts uses TRON 100 sun mainnet burn rates for 65K and 131K', () => {
  const c65 = calculateCosts({ daily: 10, days: 30, energy: 65000, rentalTrx: 1.34 });
  assert.equal(c65.energyFeeSun, 100);
  assert.equal(c65.unitBurnTrx, 6.5);
  assert.equal(c65.burnTotalTrx, 1950);
  assert.equal(c65.rentalTotalTrx, 402);
  assert.equal(c65.savingsTrx, 1548);
  assert.equal(c65.savingsPercent, 79.4);

  const c131 = calculateCosts({ daily: 5, days: 30, energy: 131000, rentalTrx: 2.68 });
  assert.equal(c131.unitBurnTrx, 13.1);
  assert.equal(c131.burnTotalTrx, 1965);
  assert.equal(c131.rentalTotalTrx, 402);
  assert.equal(c131.savingsPercent, 79.5);
});

test('calculateCosts rejects out-of-range and prototype-chain inputs', () => {
  assert.throws(() => calculateCosts({ daily: 0 }), RangeError);
  assert.throws(() => calculateCosts({ energy: 12345 }), RangeError);
  assert.throws(() => calculateCosts({ energy: '__proto__', rentalTrx: 1.5 }), RangeError);
  assert.throws(() => calculateCosts({ energy: 'constructor', rentalTrx: 1.5 }), RangeError);
  assert.throws(() => calculateCosts({ rentalTrx: -1 }), RangeError);
});

test('parseArgs handles flags cleanly', () => {
  const opts = parseArgs(['--daily', '25', '--days', '7', '--empty-recipient', '--rental-trx', '2.55', '--json']);
  assert.deepEqual(opts, { daily: 25, days: 7, energy: 131000, rentalTrx: 2.55, live: false, json: true, help: false });
});

test('signRequest computes lowercase hex HMAC-SHA256(secret, apiKey + timestamp)', () => {
  const headers = signRequest({ apiKey: 'demo_key', apiSecret: 'demo_secret', timestamp: 1711961879 });
  const expected = createHmac('sha256', 'demo_secret').update('demo_key1711961879').digest('hex');
  assert.deepEqual(headers, {
    'x-api-key': 'demo_key',
    'x-timestamp': '1711961879',
    'x-signature': expected
  });
});

test('DuiYaV2Client requires https:// and refuses placeholder api.invalid baseUrl', () => {
  assert.throws(() => new DuiYaV2Client({ baseUrl: 'https://api.invalid/api/v2', apiKey: 'k', apiSecret: 's' }));
  assert.throws(() => new DuiYaV2Client({ baseUrl: 'https://API.INVALID/api/v2', apiKey: 'k', apiSecret: 's' }));
  assert.throws(() => new DuiYaV2Client({ baseUrl: 'http://example.com/api/v2', apiKey: 'k', apiSecret: 's' }));
});
