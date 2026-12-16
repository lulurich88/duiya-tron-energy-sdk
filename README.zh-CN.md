# 兑呀（DuiYa）TRON 能量 API V2 多语言示例与 100 sun 费率计算器

[English README](./README.md) · [兑呀官网](https://duiya.org/) · [实时报价与省费计算器](https://duiya.org/pricing/) · [质押 TRX 2.0 vs 租能量对比](https://duiya.org/compare/stake-vs-rent/) · [1/5/15 笔模式与押金账本](https://duiya.org/compare/rental-modes/) · [API V2 文档](https://duiya.org/api/)

本仓库提供零第三方依赖的 **TRON 100 sun 主网 TRC20-USDT 转账成本计算工具（含 72 小时智能托管门槛校验）**，以及 **Node.js / Python / Go / PHP 四语言 API V2（HMAC-SHA256 签名）接入模板**。

## 1. TRON 100 sun 费率对比速览

按 TRON 主网当前 `getEnergyFee = 100 sun`（`0.0001 TRX / Energy`）核算：

| 转账情形 | 常见能量消耗 | 直接烧 TRX | 固定地址闪租（0 押金） | 公开市场浮动快照（`2026-12-17`） |
| --- | --- | --- | --- | --- |
| 收款地址已有 USDT | 约 65,000 Energy | **约 6.50 TRX** | **2.00 TRX**（固定省 **69.2%**） | 时长租：`2.28 TRX`（省约 64.9%）；达标押金托管：`1.86 / 1.65 / 1.44 TRX`（省 **71.4%–77.8%**） |
| 收款地址无 USDT（新/空地址） | 约 131,000 Energy | **约 13.10 TRX** | **4.00 TRX**（固定省 **69.5%**） | 时长租：`4.56 TRX`（省约 65.2%）；达标押金托管：`3.68 / 3.27 / 2.86 TRX`（省 **71.9%–78.2%**） |

> 说明：
> - 高频（455K/72h）、极速（975K/72h）、光速（2,925K/72h）押金托管档均按**单地址 72 小时用量**考核，单期押金 15 TRX（首次绑定冻 2 份 = 30 TRX），达标自动退回、未达标不退。每天仅 1–2 笔的低频地址建议直接用免押金闪租或时长能量。
> - 带宽（普通单签转账约 345 字节，对比每日 600 免费带宽）与能量分开计费。
> - 完整对比请看：[质押 TRX 2.0 vs 租能量对比](https://duiya.org/compare/stake-vs-rent/) · [每天 1/5/15 笔模式与押金账本](https://duiya.org/compare/rental-modes/)。

## 2. 离线 / 实时省费计算器（Node.js 18+，零依赖）

离线模式默认按免押金固定闪租（`2.00 / 4.00 TRX`）估算；传入 `--live` 会实时读取 `https://duiya.org/public/market` 并按单地址 72 小时用量自动剔除不达标的押金托管档。

```bash
# 离线默认：每天 10 笔、65K 能量、固定免押金闪租基准（2.00 TRX）
node bin/tron-fee-calc.mjs

# 实时校验：每天 1 笔（自动排除押金档，保留 0 押金闪租 2.00 TRX）
node bin/tron-fee-calc.mjs --daily 1 --live

# 实时校验：每天 15 笔（满足 2,925K/72h 光速托管门槛并提示押金规则）
node bin/tron-fee-calc.mjs --daily 15 --live

# 每天 50 笔、对方无 USDT（131K 能量）
node bin/tron-fee-calc.mjs --daily 50 --empty-recipient --live

# 自定义单价并输出 JSON 供脚本集成
node bin/tron-fee-calc.mjs --daily 20 --rental-trx 1.65 --json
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
