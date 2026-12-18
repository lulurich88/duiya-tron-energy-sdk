// Zero-dependency Node.js (18+) client example for DuiYa API V2 (HMAC-SHA256).
// Docs: https://duiya.org/en/api/ | OpenAPI: https://duiya.org/swagger_v2.json
import { createHmac } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function signRequest({ apiKey, apiSecret, timestamp = Math.floor(Date.now() / 1000) }) {
  if (!apiKey || !apiSecret) throw new Error('apiKey and apiSecret are required');
  const ts = String(timestamp);
  const signature = createHmac('sha256', apiSecret).update(apiKey + ts).digest('hex');
  return {
    'x-api-key': apiKey,
    'x-timestamp': ts,
    'x-signature': signature
  };
}

export class DuiYaV2Client {
  constructor({ baseUrl, apiKey, apiSecret, timeoutMs = 10_000 }) {
    let parsed;
    try {
      parsed = new URL(baseUrl);
    } catch {
      throw new Error('Set DUIYA_API_BASE_URL to a valid https:// URL provided during onboarding (@wanglei).');
    }
    if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase().includes('api.invalid')) {
      throw new Error('DUIYA_API_BASE_URL must use https:// and cannot use the placeholder api.invalid host.');
    }
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.apiKey = apiKey;
    this.apiSecret = apiSecret;
    this.timeoutMs = timeoutMs;
  }

  async request(method, path, { query = null, body = null } = {}) {
    const url = new URL(this.baseUrl + path);
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
      }
    }
    let encodedBody;
    if (body) {
      const form = new URLSearchParams();
      for (const [k, v] of Object.entries(body)) {
        if (v !== undefined && v !== null) form.set(k, String(v));
      }
      encodedBody = form.toString();
    }
    const headers = {
      ...signRequest({ apiKey: this.apiKey, apiSecret: this.apiSecret }),
      ...(encodedBody !== undefined ? { 'content-type': 'application/x-www-form-urlencoded' } : {})
    };
    const res = await fetch(url, {
      method,
      headers,
      redirect: 'error',
      body: encodedBody,
      signal: AbortSignal.timeout(this.timeoutMs)
    });
    const data = await res.json();
    if (!res.ok || data?.code !== 1) {
      throw new Error(data?.msg || `API error (HTTP ${res.status})`);
    }
    return data.data;
  }

  getUserInfo() {
    return this.request('GET', '/user_info');
  }

  queryPrice({ type = 'energy', count = 65000, period = '1h' } = {}) {
    return this.request('GET', '/query_price', {
      query: { type, count, period }
    });
  }

  buyEnergy({ address, count = 65000, period = '1h' }) {
    return this.request('POST', '/buy_energy', {
      body: { address, count, period }
    });
  }

  queryResult(orderSn) {
    return this.request('GET', '/query_result', { query: { order_sn: orderSn } });
  }
}

export async function fetchPublicQuotes() {
  const res = await fetch('https://duiya.org/public/market', { redirect: 'error', signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

// Run directly to test public quotes (always works without API credentials) or signed /user_info:
const isEntry = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href;
if (isEntry) {
  const quotes = await fetchPublicQuotes();
  console.log('Public quotes status:', quotes.status, 'count:', quotes.prices?.length ?? 0);

  if (process.env.DUIYA_API_KEY && process.env.DUIYA_API_SECRET && process.env.DUIYA_API_BASE_URL && !process.env.DUIYA_API_BASE_URL.includes('api.invalid')) {
    const client = new DuiYaV2Client({
      baseUrl: process.env.DUIYA_API_BASE_URL,
      apiKey: process.env.DUIYA_API_KEY,
      apiSecret: process.env.DUIYA_API_SECRET
    });
    console.log('Account balances:', await client.getUserInfo());
  } else {
    console.log('Skip signed call: configure DUIYA_API_BASE_URL, DUIYA_API_KEY and DUIYA_API_SECRET in env.');
  }
}
