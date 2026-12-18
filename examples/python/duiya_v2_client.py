"""Zero-dependency Python 3.8+ example for DuiYa API V2 (HMAC-SHA256).

Docs: https://duiya.org/en/api/
OpenAPI: https://duiya.org/swagger_v2.json
"""

from __future__ import annotations

import hashlib
import hmac
import json
import os
import time
import urllib.parse
import urllib.request
from typing import Any, Dict, Optional


def sign_headers(api_key: str, api_secret: str, timestamp: Optional[int] = None) -> Dict[str, str]:
    """Compute DuiYa API V2 authentication headers."""
    ts = str(int(time.time()) if timestamp is None else timestamp)
    sig = hmac.new(api_secret.encode("utf-8"), (api_key + ts).encode("utf-8"), hashlib.sha256).hexdigest()
    return {
        "x-api-key": api_key,
        "x-timestamp": ts,
        "x-signature": sig,
    }


class _NoRedirectHandler(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise RuntimeError(f"Unexpected HTTP redirect ({code}) rejected to protect signed headers")


class DuiYaV2Client:
    def __init__(self, base_url: str, api_key: str, api_secret: str, timeout: int = 10) -> None:
        parsed = urllib.parse.urlparse(base_url or "")
        if parsed.scheme.lower() != "https" or not parsed.hostname or "api.invalid" in parsed.hostname.lower():
            raise ValueError("DUIYA_API_BASE_URL must be an https:// host assigned upon onboarding (https://t.me/wanglei).")
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.api_secret = api_secret
        self.timeout = timeout
        self._opener = urllib.request.build_opener(_NoRedirectHandler())

    def request(
        self,
        method: str,
        path: str,
        query: Optional[Dict[str, Any]] = None,
        body: Optional[Dict[str, Any]] = None,
    ) -> Any:
        url = f"{self.base_url}{path}"
        if query:
            url = f"{url}?{urllib.parse.urlencode(query)}"

        headers = sign_headers(self.api_key, self.api_secret)
        payload = None
        if body is not None:
            payload = urllib.parse.urlencode({k: v for k, v in body.items() if v is not None}).encode("utf-8")
            headers["Content-Type"] = "application/x-www-form-urlencoded"

        req = urllib.request.Request(url, data=payload, headers=headers, method=method.upper())
        with self._opener.open(req, timeout=self.timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        if data.get("code") != 1:
            raise RuntimeError(data.get("msg") or "DuiYa API error")
        return data.get("data")

    def get_user_info(self) -> Any:
        return self.request("GET", "/user_info")

    def query_price(self, resource_type: str = "energy", count: int = 65000, period: str = "1h") -> Any:
        return self.request("GET", "/query_price", query={"type": resource_type, "count": count, "period": period})

    def buy_energy(self, address: str, count: int = 65000, period: str = "1h") -> Any:
        return self.request(
            "POST",
            "/buy_energy",
            body={
                "address": address,
                "count": count,
                "period": period,
            },
        )


def fetch_public_quotes(timeout: int = 5) -> Dict[str, Any]:
    """Read live public retail quotes without an API key (rejects unexpected redirects)."""
    opener = urllib.request.build_opener(_NoRedirectHandler())
    with opener.open("https://duiya.org/public/market", timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


if __name__ == "__main__":
    quotes = fetch_public_quotes()
    print("Public quotes status:", quotes.get("status"), "offers:", len(quotes.get("prices", [])))

    base_url = os.getenv("DUIYA_API_BASE_URL", "")
    api_key = os.getenv("DUIYA_API_KEY", "")
    api_secret = os.getenv("DUIYA_API_SECRET", "")
    if base_url and "api.invalid" not in base_url and api_key and api_secret:
        client = DuiYaV2Client(base_url, api_key, api_secret)
        print("Account balances:", client.get_user_info())
    else:
        print("Configure DUIYA_API_BASE_URL, DUIYA_API_KEY and DUIYA_API_SECRET to run signed API V2 calls.")
