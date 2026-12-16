#!/usr/bin/env node
// Zero-dependency TRON 100 sun TRC20-USDT transfer fee & energy rental calculator.
// Official reference: https://duiya.org/compare/stake-vs-rent/

import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ENERGY_FEE_SUN = 100; // TRON mainnet getEnergyFee = 100 sun (0.0001 TRX per Energy)
export const TIERS = {
  65000: { label: 'Recipient holds USDT (~65,000 Energy)', burnTrx: 6.5, flashTrx: 2.0, defaultTimedTrx: 1.34 },
  131000: { label: 'Empty / zero-USDT recipient (~131,000 Energy)', burnTrx: 13.1, flashTrx: 4.0, defaultTimedTrx: 2.68 }
};

export function calculateCosts({ daily = 10, days = 30, energy = 65000, rentalTrx = null } = {}) {
  if (!Number.isInteger(daily) || daily < 1 || daily > 1_000_000) {
    throw new RangeError('daily must be an integer between 1 and 1,000,000');
  }
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    throw new RangeError('days must be an integer between 1 and 3650');
  }
  if (!Object.hasOwn(TIERS, energy)) throw new RangeError('energy must be 65000 or 131000');
  const tier = TIERS[energy];

  const unitRentalTrx = rentalTrx === null ? tier.defaultTimedTrx : Number(rentalTrx);
  if (!Number.isFinite(unitRentalTrx) || unitRentalTrx <= 0 || unitRentalTrx > 1000) {
    throw new RangeError('rentalTrx must be a positive number <= 1000');
  }

  const transfers = daily * days;
  const burnTotalTrx = Number((tier.burnTrx * transfers).toFixed(2));
  const rentalTotalTrx = Number((unitRentalTrx * transfers).toFixed(2));
  const flashTotalTrx = Number((tier.flashTrx * transfers).toFixed(2));
  const savingsTrx = Number((burnTotalTrx - rentalTotalTrx).toFixed(2));
  const savingsPercent = Number(((100 * (tier.burnTrx - unitRentalTrx)) / tier.burnTrx).toFixed(1));

  return {
    energyFeeSun: ENERGY_FEE_SUN,
    energy,
    scenario: tier.label,
    daily,
    days,
    transfers,
    unitBurnTrx: tier.burnTrx,
    unitRentalTrx: Number(unitRentalTrx.toFixed(2)),
    unitFlashTrx: tier.flashTrx,
    burnTotalTrx,
    rentalTotalTrx,
    flashTotalTrx,
    savingsTrx,
    savingsPercent
  };
}

export async function fetchLiveLowestTimedQuote(energy = 65000, endpoint = 'https://duiya.org/public/market') {
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`Quote endpoint returned HTTP ${res.status}`);
  const data = await res.json();
  if (data?.version !== 1 || !['ready', 'partial'].includes(data?.status) || !Array.isArray(data?.prices)) {
    throw new Error('Live quote payload is unavailable or invalid');
  }
  const candidates = data.prices
    .filter(p => p && p.quantity === energy && p.mode === 'timed' && typeof p.priceTrx === 'string' && /^\d+\.\d{2}$/.test(p.priceTrx))
    .map(p => ({ ...p, numeric: Number(p.priceTrx) }))
    .filter(p => p.numeric > 0)
    .sort((a, b) => a.numeric - b.numeric);
  if (!candidates.length) throw new Error(`No timed quote found for ${energy} Energy`);
  return { best: candidates[0], updatedAt: data.updatedAt };
}

export function parseArgs(argv) {
  const opts = { daily: 10, days: 30, energy: 65000, rentalTrx: null, live: false, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--empty-recipient' || arg === '--131k') opts.energy = 131000;
    else if (arg === '--recipient-has-usdt' || arg === '--65k') opts.energy = 65000;
    else if (arg === '--live') opts.live = true;
    else if (arg === '--json') opts.json = true;
    else if (arg === '--daily' && argv[i + 1]) opts.daily = Number(argv[++i]);
    else if (arg === '--days' && argv[i + 1]) opts.days = Number(argv[++i]);
    else if (arg === '--rental-trx' && argv[i + 1]) opts.rentalTrx = Number(argv[++i]);
    else throw new Error(`Unknown or incomplete option: ${arg}`);
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(`DuiYa TRON 100 sun TRC20-USDT Fee Calculator

Usage:
  node bin/tron-fee-calc.mjs [options]

Options:
  --daily <n>           Transfers per day (default: 10)
  --days <n>            Number of days to estimate (default: 30)
  --65k                 Recipient already holds USDT (default, ~65,000 Energy)
  --empty-recipient     Recipient has zero USDT (~131,000 Energy, alias: --131k)
  --rental-trx <price>  Custom rental unit price in TRX
  --live                Fetch live lowest timed quote from https://duiya.org/public/market
  --json                Print JSON output
  -h, --help            Show this help`);
    return;
  }

  let liveMeta = null;
  if (opts.live && opts.rentalTrx === null) {
    liveMeta = await fetchLiveLowestTimedQuote(opts.energy);
    opts.rentalTrx = liveMeta.best.numeric;
  }

  const result = calculateCosts(opts);
  if (liveMeta) result.liveQuote = { id: liveMeta.best.id, priceUsdt: liveMeta.best.priceUsdt, updatedAt: liveMeta.updatedAt };

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log(`TRON TRC20-USDT Fee Comparison (${result.energyFeeSun} sun mainnet rate)`);
  console.log(`Scenario:        ${result.scenario}`);
  console.log(`Volume:          ${result.daily}/day x ${result.days} days = ${result.transfers.toLocaleString('en-US')} transfers`);
  console.log(`Direct TRX burn: ${result.unitBurnTrx.toFixed(2)} TRX/tx -> ${result.burnTotalTrx.toLocaleString('en-US')} TRX total`);
  console.log(`Timed rental:    ${result.unitRentalTrx.toFixed(2)} TRX/tx -> ${result.rentalTotalTrx.toLocaleString('en-US')} TRX total`);
  console.log(`Flash rental:    ${result.unitFlashTrx.toFixed(2)} TRX/tx -> ${result.flashTotalTrx.toLocaleString('en-US')} TRX total`);
  console.log(`Estimated saved: ${result.savingsTrx.toLocaleString('en-US')} TRX (${result.savingsPercent}%)`);
  if (liveMeta) console.log(`Live quote used: ${liveMeta.best.id} (${liveMeta.best.priceTrx} TRX / ${liveMeta.best.priceUsdt}, updated ${liveMeta.updatedAt})`);
  console.log('Full comparison: https://duiya.org/en/compare/stake-vs-rent/');
}

const isEntry = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (isEntry) {
  main().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
  });
}
