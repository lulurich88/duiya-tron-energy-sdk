# DuiYa TRON Energy SDK & 100 sun Fee Calculator

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-brightgreen.svg)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-blue.svg)](#offline-100-sun-usdt-fee-calculator)

Open-source **TRON TRC20-USDT transfer fee calculator (100 sun mainnet rate, with 72-hour deposit-tier threshold checks)** and **zero-dependency API V2 HMAC-SHA256 client examples** in **Node.js, Python, Go, and PHP** for [DuiYa (兑呀)](https://duiya.org/).

> [简体中文文档 (Chinese README)](./README.zh-CN.md) · [Official Website](https://duiya.org/) · [Live 12-Tier Quotes](https://duiya.org/en/pricing/) · [Stake 2.0 vs Energy Rental](https://duiya.org/en/compare/stake-vs-rent/) · [1 / 5 / 15 tx/day Mode & Deposit Guide](https://duiya.org/en/compare/rental-modes/) · [API V2 Docs](https://duiya.org/en/api/) · [OpenAPI Spec](https://duiya.org/swagger_v2.json)

---

## Why This Repo Exists

On TRON mainnet, `getEnergyFee` is **100 sun** (`0.0001 TRX` per Energy). Without delegated Energy, a single TRC20-USDT transfer burns TRX directly:

| Transfer Scenario | Typical Energy | Direct TRX Burn (100 sun) | Fixed Flash Rental (0 Deposit) | Qualifying Live Market Snapshot (`2026-12-17`) |
| --- | --- | --- | --- | --- |
| Recipient already holds USDT | ~65,000 Energy | **~6.50 TRX** | **2.00 TRX** (**69.2% off**) | Timed: `2.28 TRX` (~64.9% off) · Deposit-gated Smart Custody: `1.86 / 1.65 / 1.44 TRX` (**71.4%–77.8% off**) |
| Recipient holds 0 USDT (empty) | ~131,000 Energy | **~13.10 TRX** | **4.00 TRX** (**69.5% off**) | Timed: `4.56 TRX` (~65.2% off) · Deposit-gated Smart Custody: `3.68 / 3.27 / 2.86 TRX` (**71.9%–78.2% off**) |

### Smart Custody deposits and fees

The table and calculator compare Energy costs. Deposits and bandwidth charges are separate.

- **Deposit tiers** freeze **1× the per-cycle deposit (e.g. 15 TRX) + the first 131K Energy fee** on both first bind and reopening. Each bound address must use at least 455K Energy for High Frequency (high_frequency), 975K for Rapid (jisu_frequency), or 2,925K for Ultra (guangsu_frequency) per 72 hours. The deposit is automatically refunded when the address meets its target and forfeited otherwise.
- **Normal custody (`normal`)** has zero deposit and no 72-hour usage threshold. Opening freezes the first 131K Energy fee. If the transfer uses only 65K, the difference in Energy fees is refunded when the Energy is reclaimed.
- **Optional bandwidth protection** triggers only when the address has **<600 BW and <2 TRX**. When enabled, the base surcharge is **+0.20 TRX** per delegation. The platform quote includes its markup. The bandwidth fee is not refunded on 65K reclaim.

For wallets making 1–2 transfers per day, consider zero-deposit Flash Rental or Timed Energy. A standard single-signature USDT transfer uses about 345 bytes of the daily 600 free Bandwidth units. Check [live prices](https://duiya.org/en/pricing/) and your wallet simulation before broadcasting.

For detailed comparisons, see [TRON Stake 2.0 vs Energy Rental vs Burning TRX](https://duiya.org/en/compare/stake-vs-rent/) and [1, 5, or 15 USDT Transfers/Day: Flash vs Timed vs Smart Custody](https://duiya.org/en/compare/rental-modes/).

---

## Offline & Live 100 sun USDT Fee Calculator (Zero Dependencies)

Requires Node.js 18+. Uses the fixed zero-deposit Flash Rental baseline (`2.00 / 4.00 TRX`) completely offline by default, or pass `--live` to fetch real-time read-only quotes from `https://duiya.org/public/market` (no API key required) and automatically filter out Smart Custody deposit tiers your single-wallet daily volume does not qualify for.

For deposit tiers, `liveQuote.conditional.initialFreezeTrx` in `--live --json` output covers the deposit alone. The first 131K Energy fee is frozen separately.

```bash
# Offline default: 10 transfers/day, 65K Energy, fixed zero-deposit Flash baseline (2.00 TRX)
node bin/tron-fee-calc.mjs

# 1 transfer/day with --live (excludes deposit-gated tiers, recommends zero-deposit Flash 2.00 TRX)
node bin/tron-fee-calc.mjs --daily 1 --live

# 15 transfers/day meets the 2,925K / 72h threshold for Ultra (guangsu_frequency)
node bin/tron-fee-calc.mjs --daily 15 --live

# 50 transfers/day to new/empty USDT wallets (131K Energy)
node bin/tron-fee-calc.mjs --daily 50 --empty-recipient --live

# Custom unit rate + JSON output for scripts or CI cost checks
node bin/tron-fee-calc.mjs --daily 20 --rental-trx 1.65 --json
```

---

## API V2 Authentication (HMAC-SHA256)

DuiYa API V2 authenticates server-side requests with three headers. Keep your `DUIYA_API_SECRET` strictly on your server—never embed it in client-side code.

| Header | Description |
| --- | --- |
| `x-api-key` | Your provisioned API Key |
| `x-timestamp` | Current Unix timestamp in **seconds** (accepted within ±5 minutes of server time) |
| `x-signature` | Lowercase hex `HMAC-SHA256(key = API_SECRET, message = API_KEY + timestamp)` |

### Configuration (Environment Variables Only)

Copy `.env.example` to your local environment (never commit real credentials):

```bash
DUIYA_API_BASE_URL=https://api.invalid/api/v2   # Replace with the API host assigned upon onboarding
DUIYA_API_KEY=your_api_key
DUIYA_API_SECRET=your_api_secret
```

### Multi-Language Examples

| Language | File | Dependencies | Highlights |
| --- | --- | --- | --- |
| **Node.js (18+)** | [`examples/node/duiya-v2-client.mjs`](./examples/node/duiya-v2-client.mjs) | None (`node:crypto`, `fetch`) | Public quotes, `/user_info`, `/query_price`, `/buy_energy`, `/query_result` |
| **Python (3.8+)** | [`examples/python/duiya_v2_client.py`](./examples/python/duiya_v2_client.py) | None (stdlib `hmac`, `urllib`) | HMAC signing, balance check, timed Energy order helper |
| **Go (1.20+)** | [`examples/go/main.go`](./examples/go/main.go) | None (stdlib `crypto/hmac`, `net/http`) | Signed `GET /user_info` and `POST /buy_energy` client |
| **PHP (8.0+)** | [`examples/php/duiya_v2_client.php`](./examples/php/duiya_v2_client.php) | None (`hash_hmac`, `curl`) | Signed balance check and Energy rental request helper |

---

## Core API V2 Endpoints (21 Active Paths)

Full machine-readable OpenAPI 3 specification: [https://duiya.org/swagger_v2.json](https://duiya.org/swagger_v2.json)

- **Account**: `GET /user_info`, `POST /active_account`
- **Timed Energy / Bandwidth**: `GET /query_price`, `POST /buy_energy`, `POST /buy_net`, `POST /reclaim_energy`, `GET /query_result`
- **Fast Recovery**: `POST /query_fast_recover_price`, `POST /buy_fast_recover`, `GET /query_fast_recover_order`
- **Smart Custody**: `GET /get_smart_price`, `POST /delegate_energy_smart`, `GET /query_energy_smart`, `POST /update_energy_smart`, `GET /statistics_smart_by_address`
- **Per-Transfer Units**: `GET /get_times_price`, `POST /delegate_energy_times`, `GET /query_energy_times`, `POST /update_energy_times`, `GET /statistics_times_by_address`
- **Batch Consolidation**: `POST /submit_converge_address`

---

## Security Notes

- **Non-custodial**: DuiYa only delegates TRON Energy/Bandwidth to public addresses and **never** asks for private keys or seed phrases.
- **No secrets in repo**: All API hosts and credentials in this repository are RFC 2606 placeholders (`api.invalid`).
- **IP Allowlist**: Business API accounts enforce outbound server IP allowlists. To onboard an API account, contact official support on Telegram: [@wanglei](https://t.me/wanglei).

---

## Running Tests

```bash
npm test
```

## Official Links

- Website (8 locales): [https://duiya.org/](https://duiya.org/)
- Account Portal: [https://account.duiya.org/login](https://account.duiya.org/login)
- AI / LLM Reference: [https://duiya.org/llms.txt](https://duiya.org/llms.txt) · [https://duiya.org/llms-full.txt](https://duiya.org/llms-full.txt)
- Official X: [@duiyatrx](https://x.com/duiyatrx)
- API Onboarding & Support: [Telegram @wanglei](https://t.me/wanglei)
