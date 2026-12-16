// Zero-dependency Go (1.20+) example for DuiYa API V2 (HMAC-SHA256).
// Docs: https://duiya.org/en/api/ | OpenAPI: https://duiya.org/swagger_v2.json
package main

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"time"
)

func sign(apiKey, apiSecret string, ts int64) (string, string) {
	tsStr := strconv.FormatInt(ts, 10)
	mac := hmac.New(sha256.New, []byte(apiSecret))
	mac.Write([]byte(apiKey + tsStr))
	return tsStr, hex.EncodeToString(mac.Sum(nil))
}

func doSignedRequest(baseURL, apiKey, apiSecret, method, path string, payload any) ([]byte, error) {
	parsed, err := url.Parse(baseURL)
	if err != nil || !strings.EqualFold(parsed.Scheme, "https") || parsed.Hostname() == "" || strings.Contains(strings.ToLower(parsed.Hostname()), "api.invalid") {
		return nil, fmt.Errorf("DUIYA_API_BASE_URL must be an https:// host assigned upon onboarding (https://t.me/wanglei)")
	}
	var bodyReader io.Reader
	if payload != nil {
		b, err := json.Marshal(payload)
		if err != nil {
			return nil, err
		}
		bodyReader = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, strings.TrimRight(baseURL, "/")+path, bodyReader)
	if err != nil {
		return nil, err
	}
	tsStr, sig := sign(apiKey, apiSecret, time.Now().Unix())
	req.Header.Set("x-api-key", apiKey)
	req.Header.Set("x-timestamp", tsStr)
	req.Header.Set("x-signature", sig)
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	client := &http.Client{
		Timeout: 10 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error {
			return http.ErrUseLastResponse
		},
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	return io.ReadAll(resp.Body)
}

func main() {
	baseURL := os.Getenv("DUIYA_API_BASE_URL")
	apiKey := os.Getenv("DUIYA_API_KEY")
	apiSecret := os.Getenv("DUIYA_API_SECRET")
	if baseURL == "" || strings.Contains(baseURL, "api.invalid") || apiKey == "" || apiSecret == "" {
		fmt.Println("Configure DUIYA_API_BASE_URL, DUIYA_API_KEY and DUIYA_API_SECRET in environment variables.")
		fmt.Println("Public quotes endpoint (no API key): https://duiya.org/public/market")
		return
	}

	raw, err := doSignedRequest(baseURL, apiKey, apiSecret, http.MethodGet, "/user_info", nil)
	if err != nil {
		fmt.Fprintf(os.Stderr, "request failed: %v\n", err)
		os.Exit(1)
	}
	fmt.Println(string(raw))
}
