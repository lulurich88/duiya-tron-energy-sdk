import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { calculateCosts, fetchLiveBestEligibleQuote, fetchLiveLowestTimedQuote, parseArgs, selectBestEligibleQuote } from '../bin/tron-fee-calc.mjs';
import { DuiYaV2Client, signRequest } from '../examples/node/duiya-v2-client.mjs';

test('calculateCosts defaults offline to fixed zero-deposit Flash rates (2.00 / 4.00 TRX) at 100 sun', () => {
  const c65 = calculateCosts({ daily: 10, days: 30, energy: 65000 });
  assert.equal(c65.energyFeeSun, 100);
  assert.equal(c65.pricingBasis, 'fixed-flash-no-deposit');
  assert.equal(c65.unitBurnTrx, 6.5);
  assert.equal(c65.unitRentalTrx, 2.0);
  assert.equal(c65.burnTotalTrx, 1950);
  assert.equal(c65.rentalTotalTrx, 600);
  assert.equal(c65.savingsTrx, 1350);
  assert.equal(c65.savingsPercent, 69.2);

  const c131 = calculateCosts({ daily: 5, days: 30, energy: 131000 });
  assert.equal(c131.unitBurnTrx, 13.1);
  assert.equal(c131.unitRentalTrx, 4.0);
  assert.equal(c131.burnTotalTrx, 1965);
  assert.equal(c131.rentalTotalTrx, 600);
  assert.equal(c131.savingsPercent, 69.5);

  const custom = calculateCosts({ daily: 15, days: 30, energy: 65000, rentalTrx: 1.44 });
  assert.equal(custom.pricingBasis, 'specified-or-live-rate');
  assert.equal(custom.rentalTotalTrx, 648);
  assert.equal(custom.savingsPercent, 77.8);
});

const snapshot = [
  { id: 'timed-65000-1h', mode: 'timed', quantity: 65000, priceTrx: '2.28', priceUsdt: '0.66 USDT' },
  { id: 'smart-65000', mode: 'smart', channel: 'normal', quantity: 65000, priceTrx: '2.99', priceUsdt: '0.86 USDT' },
  {
    id: 'smart-high_frequency-65000', mode: 'smart', channel: 'high_frequency', quantity: 65000, priceTrx: '1.86',
    conditions: { depositPeriodHours: '72', depositTrx: '15', minEnergyCount: '455000' }
  },
  {
    id: 'smart-jisu_frequency-65000', mode: 'smart', channel: 'jisu_frequency', quantity: 65000, priceTrx: '1.65',
    conditions: { depositPeriodHours: '72', depositTrx: '15', minEnergyCount: '975000' }
  },
  {
    id: 'smart-guangsu_frequency-65000', mode: 'smart', channel: 'guangsu_frequency', quantity: 65000, priceTrx: '1.44',
    conditions: { depositPeriodHours: '72', depositTrx: '15', minEnergyCount: '2925000' }
  },
  {
    id: 'smart-guangsu_frequency-131000', mode: 'smart', channel: 'guangsu_frequency', quantity: 131000, priceTrx: '2.86',
    conditions: { depositPeriodHours: '72', depositTrx: '15', minEnergyCount: '2925000' }
  }
];

test('selectBestEligibleQuote enforces 72h deposit thresholds and fails closed on missing/prototype conditions', () => {
  // 1 tx/day (195K/72h) -> zero-deposit Flash 2.00 TRX; Ultra 1.44 excluded
  const d1 = selectBestEligibleQuote(snapshot, { energy: 65000, daily: 1 });
  assert.equal(d1.best.id, 'flash-65000');
  assert.equal(d1.best.numeric, 2.0);
  assert.equal(d1.best.conditional, null);
  assert.equal(d1.cheapestExcluded?.id, 'smart-guangsu_frequency-65000');
  assert.equal(d1.cheapestExcluded.conditional.initialFreezeTrx, d1.cheapestExcluded.conditional.depositTrx);

  // 3 tx/day (585K/72h) -> High Frequency 1.86 TRX
  const d3 = selectBestEligibleQuote(snapshot, { energy: 65000, daily: 3 });
  assert.equal(d3.best.id, 'smart-high_frequency-65000');
  assert.equal(d3.best.numeric, 1.86);
  assert.equal(d3.best.conditional.depositTrx, 15);
  assert.equal(d3.best.conditional.initialFreezeTrx, d3.best.conditional.depositTrx);

  // 5 tx/day (975K/72h exact) -> Rapid 1.65 TRX
  const d5 = selectBestEligibleQuote(snapshot, { energy: 65000, daily: 5 });
  assert.equal(d5.best.id, 'smart-jisu_frequency-65000');
  assert.equal(d5.best.numeric, 1.65);
  assert.equal(d5.best.conditional.initialFreezeTrx, d5.best.conditional.depositTrx);

  // 14 tx/day (2,730K/72h < 2,925K) -> still Rapid 1.65 TRX
  const d14 = selectBestEligibleQuote(snapshot, { energy: 65000, daily: 14 });
  assert.equal(d14.best.id, 'smart-jisu_frequency-65000');
  assert.equal(d14.cheapestExcluded?.id, 'smart-guangsu_frequency-65000');

  // 15 tx/day (2,925K/72h exact) -> Ultra 1.44 TRX
  const d15 = selectBestEligibleQuote(snapshot, { energy: 65000, daily: 15 });
  assert.equal(d15.best.id, 'smart-guangsu_frequency-65000');
  assert.equal(d15.best.numeric, 1.44);
  assert.equal(d15.best.conditional.initialFreezeTrx, d15.best.conditional.depositTrx);
  assert.equal(d15.cheapestExcluded, null);

  // 131K: 7 tx/day (2,751K < 2,925K) -> Flash 4.00; 8 tx/day (3,144K >= 2,925K) -> Ultra 2.86
  assert.equal(selectBestEligibleQuote(snapshot, { energy: 131000, daily: 7 }).best.id, 'flash-131000');
  assert.equal(selectBestEligibleQuote(snapshot, { energy: 131000, daily: 8 }).best.id, 'smart-guangsu_frequency-131000');

  // Fail-closed when deposit tier omits conditions or inherits via prototype
  const protoCond = Object.create({ depositPeriodHours: '72', depositTrx: '15', minEnergyCount: '455000' });
  const tampered = [
    { id: 'smart-high_frequency-65000', mode: 'smart', channel: 'high_frequency', quantity: 65000, priceTrx: '0.10' },
    { id: 'smart-jisu_frequency-65000', mode: 'smart', channel: 'jisu_frequency', quantity: 65000, priceTrx: '0.10', conditions: protoCond },
    { id: 'smart-guangsu_frequency-65000', mode: 'smart', channel: 'guangsu_frequency', quantity: 65000, priceTrx: '0.10', conditions: { depositPeriodHours: '721', depositTrx: '15', minEnergyCount: '2925000' } }
  ];
  assert.equal(selectBestEligibleQuote(tampered, { energy: 65000, daily: 100 }).best.id, 'flash-65000');
});

const obsoleteDeposit = /\b2\s*×|(?<![\d.])30(?:\.0+)?\s*TRX\b|(?:两|2)\s*份押金|0\s*预付|zero prepayment/i;

function runLiveCli(prices, ...args) {
  // Run the real CLI entry point with the market response supplied over stdin.
  const cli = fileURLToPath(new URL('../bin/tron-fee-calc.mjs', import.meta.url));
  const stub = `
    import { readFileSync } from 'node:fs';
    import { pathToFileURL } from 'node:url';
    globalThis.fetch = async () => new Response(readFileSync(0));
    await import(pathToFileURL(process.argv[1]));
  `;
  return execFileSync(process.execPath, ['--input-type=module', '--eval', stub, cli, '--live', ...args], {
    encoding: 'utf8',
    input: JSON.stringify({ version: 1, status: 'ready', prices, updatedAt: '2026-12-17' })
  });
}

test('live CLI explains one deposit, the first Energy fee and separate bandwidth protection', () => {
  const report = runLiveCli(snapshot, '--daily', '5');
  assert.match(report, /Live quote used:.*Rapid \(jisu_frequency\)/);
  assert.match(report, /Ultra \(guangsu_frequency\).*excluded/);
  assert.match(report, /1× deposit \(15 TRX\) \+ the first 131K Energy fee.*first bind and reopening/);
  assert.match(report, /bandwidth protection.*<600 BW and <2 TRX/);
  assert.match(report, /each delegation.*0\.20 TRX.*platform markup/);
  assert.match(report, /bandwidth fee is not refunded on 65K reclaim/);
  assert.doesNotMatch(report, obsoleteDeposit);
});

test('live JSON retains channel IDs and freezes only the quoted deposit for both tiers', () => {
  const prices = snapshot.map(quote => quote.channel === 'jisu_frequency'
    ? { ...quote, conditions: { ...quote.conditions, depositTrx: '12.50' } }
    : quote);
  const { liveQuote } = JSON.parse(runLiveCli(prices, '--daily', '5', '--json'));
  assert.equal(liveQuote.channel, 'jisu_frequency');
  assert.equal(liveQuote.conditional.initialFreezeTrx, 12.5);
  assert.equal(liveQuote.cheapestExcluded.channel, 'guangsu_frequency');
  assert.equal(liveQuote.cheapestExcluded.conditional.initialFreezeTrx, 15);
});

test('normal custody has no deposit threshold but freezes the first 131K Energy fee', () => {
  const prices = [{ mode: 'smart', channel: 'normal', quantity: 65000, priceTrx: '1.90' }];
  const { best } = selectBestEligibleQuote(prices, { daily: 1 });
  assert.equal(best.channel, 'normal');
  assert.equal(best.conditional, null);
  const report = runLiveCli(prices, '--daily', '1');
  assert.match(report, /No deposit or 72h usage threshold.*first 131K Energy fee is frozen/);
  assert.match(report, /65K.*Energy fee difference is refunded/);
  assert.doesNotMatch(report, obsoleteDeposit);
});

test('both READMEs describe one deposit and the optional bandwidth fee', () => {
  for (const file of ['README.md', 'README.zh-CN.md']) {
    const doc = readFileSync(new URL('../' + file, import.meta.url), 'utf8');
    assert.doesNotMatch(doc, obsoleteDeposit, file);
    assert.match(doc, /1×.*15 TRX.*131K/, file);
    assert.match(doc, /<600 BW.*<2 TRX.*\+0\.20 TRX/, file);
  }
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

test('DuiYaV2Client sends form-urlencoded V2 buy_energy and query_price contracts and live helpers reject non-HTTPS', async t => {
  const calls = [];
  const origFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = origFetch; });
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return Response.json({ code: 1, data: { order_sn: 'ORD_1', amount: '1.75' } });
  };
  const client = new DuiYaV2Client({ baseUrl: 'https://gateway.example.test/api/v2', apiKey: 'k12345678', apiSecret: 's12345678' });
  await client.queryPrice({ type: 'energy', count: 65000, period: '1h' });
  assert.equal(calls[0].url, 'https://gateway.example.test/api/v2/query_price?type=energy&count=65000&period=1h');
  assert.equal(calls[0].init.redirect, 'error');

  await client.buyEnergy({ address: 'TDemoPlaceholderAddress000000000001', count: 131000, period: '1day' });
  assert.equal(calls[1].url, 'https://gateway.example.test/api/v2/buy_energy');
  assert.equal(calls[1].init.headers['content-type'], 'application/x-www-form-urlencoded');
  assert.equal(calls[1].init.body, 'address=TDemoPlaceholderAddress000000000001&count=131000&period=1day');

  await assert.rejects(() => fetchLiveLowestTimedQuote(65000, 'http://duiya.org/public/market'), /https:\/\//);
  await assert.rejects(() => fetchLiveBestEligibleQuote(65000, 5, 'https://user:pass@duiya.org/public/market'), /credentials/);
});
