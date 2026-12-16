# 兑呀（DuiYa）TRON 能量 API V2 多语言示例与 100 sun 费率计算器

[English README](./README.md) · [兑呀官网](https://duiya.org/) · [实时报价与省费计算器](https://duiya.org/pricing/) · [质押 TRX 2.0 vs 租能量对比](https://duiya.org/compare/stake-vs-rent/) · [API V2 文档](https://duiya.org/api/)

本仓库提供零第三方依赖的 **TRON 100 sun 主网 TRC20-USDT 转账成本计算工具**，以及 **Node.js / Python / Go / PHP 四语言 API V2（HMAC-SHA256 签名）接入模板**。

## 1. TRON 100 sun 费率对比速览

按 TRON 主网当前 `getEnergyFee = 100 sun`（`0.0001 TRX / Energy`）估算：

| 转账情形 | 常见能量消耗 | 直接烧 TRX | 兑呀按需租能量 | 预计节省 |
| --- | --- | --- | --- | --- |
| 收款地址已有 USDT | 约 65,000 Energy | **约 6.5 TRX** | **约 1.28–2.00 TRX**（时长 / 闪租） | **约 69%–80%** |
| 收款地址无 USDT（新/空地址） | 约 131,000 Energy | **约 13.1 TRX** | **约 2.55–4.00 TRX**（时长 / 闪租） | **约 69%–80%** |

> 完整 30 天费用账本与 Stake 2.0（14 天解押锁仓）对比请看：[质押 TRX 2.0 vs 租能量对比](https://duiya.org/compare/stake-vs-rent/)。

## 2. 离线 / 实时省费计算器（Node.js 18+，零依赖）

```bash
# 默认：每天 10 笔、65K 能量（收款地址已有 USDT）、30 天估算
node bin/tron-fee-calc.mjs

# 每天 50 笔、对方无 USDT（131K 能量）
node bin/tron-fee-calc.mjs --daily 50 --empty-recipient

# 实时读取官网公开只读报价 https://duiya.org/public/market（无需 API Key）
node bin/tron-fee-calc.mjs --daily 20 --live

# 输出 JSON 供脚本集成
node bin/tron-fee-calc.mjs --daily 100 --rental-trx 1.34 --json
```

## 3. API V2 多语言接入示例

接口鉴权使用三个请求头：`x-api-key`、`x-timestamp`（Unix 秒，±5 分钟内）、`x-signature`（`HMAC-SHA256(API_SECRET, API_KEY + timestamp)` 小写十六进制）。

配置环境变量（参考 `.env.example`，正式 API 域名与白名单请联系官方客服 [@wanglei](https://t.me/wanglei) 开户获取）：

- **Node.js**：[`examples/node/duiya-v2-client.mjs`](./examples/node/duiya-v2-client.mjs)
- **Python**：[`examples/python/duiya_v2_client.py`](./examples/python/duiya_v2_client.py)
- **Go**：[`examples/go/main.go`](./examples/go/main.go)
- **PHP**：[`examples/php/duiya_v2_client.php`](./examples/php/duiya_v2_client.php)

## 4. 安全说明

- 兑呀为纯链上非托管资源委托，**全程绝不索取钱包私钥或助记词**。
- 本仓库所有接口域名与密钥均为占位符（`api.invalid`），不含任何生产配置或敏感信息。
- 运行仓库自测：`npm test`。
