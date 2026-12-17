# 兑呀（DuiYa）TRON 能量 API V2 多语言示例与 100 sun 费率计算器

[English README](./README.md) · [兑呀官网](https://duiya.org/) · [实时报价与省费计算器](https://duiya.org/pricing/) · [质押 TRX 2.0 vs 租能量对比](https://duiya.org/compare/stake-vs-rent/) · [1/5/15 笔模式与押金账本](https://duiya.org/compare/rental-modes/) · [API V2 文档](https://duiya.org/api/)

本仓库提供零第三方依赖的 **TRON 100 sun 主网 TRC20-USDT 转账成本计算工具（含押金托管档 72 小时用量门槛校验）**，以及 **Node.js / Python / Go / PHP 四语言 API V2（HMAC-SHA256 签名）接入模板**。

## 1. TRON 100 sun 费率对比速览

按 TRON 主网当前 `getEnergyFee = 100 sun`（`0.0001 TRX / Energy`）核算：

| 转账情形 | 常见能量消耗 | 直接烧 TRX | 固定地址闪租（0 押金） | 公开市场浮动快照（`2026-12-17`） |
| --- | --- | --- | --- | --- |
| 收款地址已有 USDT | 约 65,000 Energy | **约 6.50 TRX** | **2.00 TRX**（固定省 **69.2%**） | 时长租：`2.28 TRX`（省约 64.9%）；达标押金托管：`1.86 / 1.65 / 1.44 TRX`（省 **71.4%–77.8%**） |
| 收款地址无 USDT（新/空地址） | 约 131,000 Energy | **约 13.10 TRX** | **4.00 TRX**（固定省 **69.5%**） | 时长租：`4.56 TRX`（省约 65.2%）；达标押金托管：`3.68 / 3.27 / 2.86 TRX`（省 **71.9%–78.2%**） |

### 智能托管押金与费用

上表和计算器仅比较能量费，押金与带宽费另计。

- **押金托管**首绑与重开均冻结 **1× 单期押金（例如 15 TRX）+ 首笔 131K 能量费**。按单地址 72 小时能量用量考核，高频（`high_frequency`）门槛为 455K，极速（Rapid，`jisu_frequency`）为 975K，光速（Ultra，`guangsu_frequency`）为 2,925K。达标自动退回押金，未达标不退。
- **普通托管（`normal`）**为 0 押金，无 72 小时用量门槛。开户冻结首笔 131K 能量费，实际只用 65K 时，回收后退还能量费差价。
- **可选带宽保护**仅在地址同时满足 **<600 BW 且 <2 TRX** 时触发。开启后，每笔委托按供价 **+0.20 TRX** 计费，平台报价包含加价。65K 回收时不退带宽费。

每天仅 1–2 笔的低频地址可考虑免押金闪租或时长能量。普通单签转账约消耗 345 字节带宽，每日免费带宽为 600 BW。

完整对比请看 [质押 TRX 2.0 vs 租能量对比](https://duiya.org/compare/stake-vs-rent/) · [每天 1/5/15 笔模式与押金账本](https://duiya.org/compare/rental-modes/)。

## 2. 离线 / 实时省费计算器（Node.js 18+，零依赖）

离线模式默认按免押金固定闪租（`2.00 / 4.00 TRX`）估算；传入 `--live` 会实时读取 `https://duiya.org/public/market` 并按单地址 72 小时用量自动剔除不达标的押金托管档。

对于押金托管档，`--live --json` 输出中的 `liveQuote.conditional.initialFreezeTrx` 仅表示押金冻结额，首笔 131K 能量费另行冻结。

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
