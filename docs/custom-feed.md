# 接入自己的行情快照

管理员可以在启动容器时指定一个受信任的 HTTP 或 HTTPS 地址。未配置时沿用内置公开行情。快照生效时暂停 Coinbase 现货推送，K 线只使用快照附带的蜡烛，新闻和宏观数据仍由独立公开来源提供。请求失败时，服务回退到内置公开行情并在页面显示回退状态。联网持仓与预警共用同一份本机记录。

## 配置

在项目目录中执行以下命令，将示例地址换成容器能访问的真实地址。不要指向本服务自身，否则会形成循环请求。

```sh
export MARKET_FEED_URL=https://feed.example.org/market
docker compose up -d --build
curl -fsS http://127.0.0.1:8787/api/market
```

如需认证，启动前通过受保护的环境变量注入 `MARKET_FEED_TOKEN`。服务端在 GET 请求中发送 `Authorization: Bearer <token>`。有凭据时请使用 HTTPS，不要在网址、源码、浏览器地址栏或截图中放密钥。能查看 Docker 环境变量的主机管理员也能读取密钥。URL 不接受内嵌用户名和密码，请求不跟随重定向。

成功时看板接口返回 `external: true`，每个报价的 `source` 带有「自定义 · 」前缀。上游错误正文不会转给浏览器。恢复内置来源时，清除两个环境变量及本地环境文件中的对应项，再执行 `docker compose up -d`。

## 响应格式

与本应用的 `GET /api/market` 同结构。下例仅展示字段，价格为示意数值，请将时间和价格替换为对应的真实数据。

```json
{
  "asOf": "2026-12-12T12:00:00.000Z",
  "assets": [
    {
      "id": "BTC",
      "source": "内部报价服务",
      "at": "2026-12-12T11:59:58.000Z",
      "price": 50000,
      "currency": "USD",
      "changes": { "24H": 1.2 },
      "times": [],
      "history": []
    }
  ],
  "errors": []
}
```

- `assets` 至少包含一个标的，代码须来自 [本机目录](../src/catalog.json)，不能重复。允许只提供部分市场。若上游有异常，可把说明放入 `errors` 数组，客户端只收到通用异常提示。
- `asOf` 与 `at` 均使用 UTC 时间并以 Z 结尾，精度为秒至毫秒。报价不能晚于快照，最早允许五天前，快照最多可比服务器时钟快五分钟。
- `price` 与历史价格为正数。涨跌幅按百分数传入，1.2 表示上涨 1.2%。支持 `1H`、`24H`、`7D`、`30D`、`1Y`，缺值省略对应字段。期权需传 `expiry`（YYYY-MM-DD），永续需传 `currency: "USDT"`，贵金属需传对应报价币种。
- `times` 为严格递增的 Unix 毫秒整数，不能晚于 `at`，与 `history` 等长。没有历史时均用空数组。可选 `intraday` 里的 `times` 与 `prices` 同理。`candles` 和 `intradayCandles` 为可选数组，每项含 `time`、`open`、`high`、`low`、`close`。每个序列最多 2,000 点。
- 其他可选字段见[数据说明](../server/FEEDS.md)。数值请传 JSON 数字，缺失时省略。单次请求限时 3.5 秒，响应限 4 MiB，压缩后还会检查解压后的大小。任一报价不合法时整批拒绝，避免混用来源。并发请求共用正在获取的快照。
