#!/usr/bin/env node
// Zero-dependency TRON 100 sun TRC20-USDT transfer fee & energy rental calculator.
// Official references:
//   https://duiya.org/en/compare/stake-vs-rent/
//   https://duiya.org/en/compare/rental-modes/

import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const ENERGY_FEE_SUN = 100; // TRON mainnet getEnergyFee = 100 sun (0.0001 TRX per Energy)
export const TIERS = {
  65000: { label: 'Recipient holds USDT (~65,000 Energy)', burnTrx: 6.5, flashTrx: 2.0 },
  131000: { label: 'Empty / zero-USDT recipient (~131,000 Energy)', burnTrx: 13.1, flashTrx: 4.0 }
};

const DEPOSIT_SMART_CHANNELS = new Map([
  ['high_frequency', 'High Frequency'],
  ['jisu_frequency', 'Rapid'],
  ['guangsu_frequency', 'Ultra']
]);

function quoteLabel({ id, channel }) {
  const name = DEPOSIT_SMART_CHANNELS.get(channel);
  return name ? `${name} (${channel}) [${id}]` : id;
}

function ownField(obj, key) {
  return obj && typeof obj === 'object' && Object.hasOwn(obj, key) ? obj[key] : undefined;
}

function parsePositiveNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) {
    const num = Number(value.trim());
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  return null;
}

export function selectBestEligibleQuote(prices, { energy = 65000, daily = 10 } = {}) {
  if (!Object.hasOwn(TIERS, energy)) throw new RangeError('energy must be 65000 or 131000');
  if (!Number.isInteger(daily) || daily < 1 || daily > 1_000_000) {
    throw new RangeError('daily must be an integer between 1 and 1,000,000');
  }
  const tier = TIERS[energy];
  let best = {
    id: `flash-${energy}`,
    mode: 'flash',
    channel: null,
    quantity: energy,
    priceTrx: tier.flashTrx.toFixed(2),
    priceUsdt: null,
    numeric: tier.flashTrx,
    conditional: null
  };
  let cheapestExcluded = null;

  if (Array.isArray(prices)) {
    for (const item of prices) {
      if (!item || typeof item !== 'object') continue;
      if (ownField(item, 'quantity') !== energy) continue;
      const mode = ownField(item, 'mode');
      if (mode !== 'timed' && mode !== 'smart') continue;
      const rawPrice = ownField(item, 'priceTrx');
      if (typeof rawPrice !== 'string' || !/^\d+\.\d{2}$/.test(rawPrice)) continue;
      const numeric = Number(rawPrice);
      if (!Number.isFinite(numeric) || numeric <= 0 || numeric > 1000) continue;

      const channel = mode === 'smart' ? ownField(item, 'channel') : null;
      let conditional = null;

      if (mode === 'smart' && channel !== 'normal') {
        if (!DEPOSIT_SMART_CHANNELS.has(channel)) continue; // Fail closed on unknown smart channels
        const cond = ownField(item, 'conditions');
        const periodHours = parsePositiveNumber(ownField(cond, 'depositPeriodHours'));
        const minEnergy = parsePositiveNumber(ownField(cond, 'minEnergyCount'));
        const depositTrx = parsePositiveNumber(ownField(cond, 'depositTrx'));
        if (!periodHours || periodHours > 720 || !minEnergy || !depositTrx) continue; // Fail closed when rules are missing or out of range

        const projectedUsage = daily * (periodHours / 24) * energy;
        conditional = {
          depositPeriodHours: periodHours,
          minEnergyCount: minEnergy,
          depositTrx,
          initialFreezeTrx: Number(depositTrx.toFixed(2)), // Deposit only, excluding the first 131K Energy fee.
          projectedUsage: Math.round(projectedUsage)
        };
        if (projectedUsage < minEnergy) {
          if (!cheapestExcluded || numeric < cheapestExcluded.numeric) {
            cheapestExcluded = {
              id: ownField(item, 'id') || `smart-${channel}-${energy}`,
              mode,
              channel,
              priceTrx: rawPrice,
              numeric,
              conditional
            };
          }
          continue;
        }
      }

      if (numeric < best.numeric) {
        best = {
          id: ownField(item, 'id') || `${mode}-${energy}`,
          mode,
          channel,
          quantity: energy,
          priceTrx: rawPrice,
          priceUsdt: typeof ownField(item, 'priceUsdt') === 'string' ? ownField(item, 'priceUsdt') : null,
          numeric,
          conditional
        };
      }
    }
  }

  return {
    best,
    cheapestExcluded: cheapestExcluded && cheapestExcluded.numeric < best.numeric ? cheapestExcluded : null
  };
}

export function calculateCosts({ daily = 10, days = 30, energy = 65000, rentalTrx = null } = {}) {
  if (!Number.isInteger(daily) || daily < 1 || daily > 1_000_000) {
    throw new RangeError('daily must be an integer between 1 and 1,000,000');
  }
  if (!Number.isInteger(days) || days < 1 || days > 3650) {
    throw new RangeError('days must be an integer between 1 and 3650');
  }
  if (!Object.hasOwn(TIERS, energy)) throw new RangeError('energy must be 65000 or 131000');
  const tier = TIERS[energy];

  const isDefaultFlash = rentalTrx === null;
  const unitRentalTrx = isDefaultFlash ? tier.flashTrx : Number(rentalTrx);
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
    pricingBasis: isDefaultFlash ? 'fixed-flash-no-deposit' : 'specified-or-live-rate',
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

function parseSafeHttpsEndpoint(endpoint) {
  let u;
  try {
    u = new URL(String(endpoint || ''));
  } catch {
    throw new Error('Quote endpoint must be a valid https:// URL');
  }
  if (u.protocol !== 'https:' || !u.hostname || u.username || u.password) {
    throw new Error('Quote endpoint must use https:// without embedded credentials');
  }
  return u;
}

export async function fetchLiveLowestTimedQuote(energy = 65000, endpoint = 'https://duiya.org/public/market') {
  const res = await fetch(parseSafeHttpsEndpoint(endpoint), { redirect: 'error', signal: AbortSignal.timeout(7000) });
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

export async function fetchLiveBestEligibleQuote(energy = 65000, daily = 10, endpoint = 'https://duiya.org/public/market') {
  const res = await fetch(parseSafeHttpsEndpoint(endpoint), { redirect: 'error', signal: AbortSignal.timeout(7000) });
  if (!res.ok) throw new Error(`Quote endpoint returned HTTP ${res.status}`);
  const data = await res.json();
  if (data?.version !== 1 || !['ready', 'partial'].includes(data?.status) || !Array.isArray(data?.prices)) {
    throw new Error('Live quote payload is unavailable or invalid');
  }
  const selection = selectBestEligibleQuote(data.prices, { energy, daily });
  return { ...selection, updatedAt: data.updatedAt };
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
  --daily <n>           Transfers per day on one wallet (default: 10)
  --days <n>            Number of days to estimate (default: 30)
  --65k                 Recipient already holds USDT (default, ~65,000 Energy)
  --empty-recipient     Recipient has zero USDT (~131,000 Energy, alias: --131k)
  --rental-trx <price>  Custom rental unit price in TRX (offline default: fixed Flash 2.00 / 4.00 TRX)
  --live                Fetch https://duiya.org/public/market and check 72h usage for deposit tiers
  --json                Print JSON output
  -h, --help            Show this help`);
    return;
  }

  let liveMeta = null;
  if (opts.live && opts.rentalTrx === null) {
    liveMeta = await fetchLiveBestEligibleQuote(opts.energy, opts.daily);
    opts.rentalTrx = liveMeta.best.numeric;
  }

  const result = calculateCosts(opts);
  if (liveMeta) {
    result.pricingBasis = 'live-threshold-checked';
    result.liveQuote = {
      id: liveMeta.best.id,
      mode: liveMeta.best.mode,
      channel: liveMeta.best.channel,
      priceUsdt: liveMeta.best.priceUsdt,
      conditional: liveMeta.best.conditional,
      cheapestExcluded: liveMeta.cheapestExcluded,
      updatedAt: liveMeta.updatedAt
    };
  }

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log(`TRON TRC20-USDT Fee Comparison (${result.energyFeeSun} sun mainnet rate)`);
  console.log(`Scenario:        ${result.scenario}`);
  console.log(`Volume:          ${result.daily}/day x ${result.days} days = ${result.transfers.toLocaleString('en-US')} transfers`);
  console.log(`Direct TRX burn: ${result.unitBurnTrx.toFixed(2)} TRX/tx -> ${result.burnTotalTrx.toLocaleString('en-US')} TRX total`);
  console.log(`Selected rental: ${result.unitRentalTrx.toFixed(2)} TRX/tx -> ${result.rentalTotalTrx.toLocaleString('en-US')} TRX total`);
  console.log(`Fixed Flash ref: ${result.unitFlashTrx.toFixed(2)} TRX/tx -> ${result.flashTotalTrx.toLocaleString('en-US')} TRX total (0 deposit)`);
  console.log(`Estimated saved: ${result.savingsTrx.toLocaleString('en-US')} TRX (${result.savingsPercent}%)`);
  if (liveMeta) {
    const c = liveMeta.best.conditional;
    const priceSuffix = liveMeta.best.priceUsdt ? ` / ${liveMeta.best.priceUsdt}` : '';
    console.log(`Live quote used: ${quoteLabel(liveMeta.best)} (${liveMeta.best.priceTrx} TRX${priceSuffix}, updated ${liveMeta.updatedAt})`);
    if (c) {
      console.log(`Initial freeze:  1× deposit (${c.initialFreezeTrx} TRX) + the first 131K Energy fee, the same for first bind and reopening.`);
      console.log(`Deposit rule:    ${c.depositTrx} TRX/cycle, refunded at >= ${c.minEnergyCount.toLocaleString('en-US')} Energy per ${c.depositPeriodHours}h (est. ${c.projectedUsage.toLocaleString('en-US')}), forfeited below target.`);
    } else if (liveMeta.best.channel === 'normal') {
      console.log('Normal custody:  No deposit or 72h usage threshold. The first 131K Energy fee is frozen at opening.');
      console.log('                 If usage is 65K, the Energy fee difference is refunded on reclaim.');
    } else {
      console.log('Deposit rule:    Zero deposit required for this plan.');
    }
    if (liveMeta.cheapestExcluded) {
      const ex = liveMeta.cheapestExcluded;
      console.log(`Note:            Lower deposit-gated tier ${quoteLabel(ex)} (${ex.priceTrx} TRX) excluded — requires >= ${ex.conditional.minEnergyCount.toLocaleString('en-US')} Energy / ${ex.conditional.depositPeriodHours}h.`);
    }
  } else if (result.pricingBasis === 'fixed-flash-no-deposit') {
    console.log('Offline basis:   Fixed zero-deposit Flash Rental (2.00 / 4.00 TRX). Pass --live for current market & Smart Custody tiers.');
  }
  console.log('Bandwidth note:  Bandwidth (~345 bytes/tx vs 600 daily free BW) is billed separately.');
  console.log('Smart Custody:   Optional bandwidth protection triggers only at <600 BW and <2 TRX.');
  console.log('                 When enabled, each delegation costs an extra 0.20 TRX (base rate) + platform markup.');
  console.log('                 The bandwidth fee is not refunded on 65K reclaim.');
  console.log('Full guides:     https://duiya.org/en/compare/stake-vs-rent/ | https://duiya.org/en/compare/rental-modes/');
}

const isEntry = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (isEntry) {
  main().catch(err => {
    console.error('Error:', err.message);
    process.exit(1);
  });
}
