# 公开行情的来源与口径

`GET /api/market` 读取本地目录 `src/catalog.json`，默认向预设的数据源查询。也可以[在本地部署时指定自有快照源](../docs/custom-feed.md)。服务器不需要用户提供密钥。外部接口受网络、地区、交易时间、上游延迟和限流影响。适用于本地个人观察，不能保证逐笔实时或覆盖全部市场。部署和再分发前应核实各数据源的使用条款。

- `asOf` 是本地生成快照的时间。单项 `at` 是上游报价时间，Coinbase 不提供成交时间，故金银显示本地采样时间。所有时间以 UTC 传输。缺项不会用模拟数据补全。
- `changes` 存百分数，`1.2` 表示上涨 1.2%。`history` 与 `times` 保存近 365 天的价格和相应毫秒时间戳。近 30 天保留所有有效日线，更早部分按每七天取最后一笔可用收盘，休市和缺价时不插值。末根日线可能尚未收盘。`intraday` 包含可用的短周期价格序列。若基准缺失则省略对应字段，和涨幅为零不同。
- `cap`、`volume` 分别是美元市值和 24 小时美元成交额。股数、期权张数和 USDT 名义金额均不会用作美元成交额。资产目录中的展示权重与真实市值分开。

| 类别 | 来源与限制 |
| --- | --- |
| 美股、ETF、期权、外汇、美元指数、美债收益率、原油 | [Yahoo Finance 行情](https://query1.finance.yahoo.com/v7/finance/spark?symbols=AAPL%2CSPY&range=2y&interval=1d)的批量网页接口，没有面向本项目的稳定 API 或可用性保证。24H 取上游当日相对前收盘的变化，跨周末时并非连续 24 小时。1H 以最新报价前约一小时的 5 分钟柱为基准，缺口超过 10 分钟则省略。7D、30D 和 1Y（365 天）对比目标 UTC 日期或此前最近交易日的日线，最多回看 5 天。美债按收益率本身的相对变动计算，不是基点变化。WTI、BRENT 分别对应 CL=F、BZ=F，合约换月会影响历史可比性。 |
| 公司市值 | [Nasdaq 股票筛选器](https://www.nasdaq.com/market-activity/stocks/screener)网页接口前 1,000 条中的美元市值。上游未标记精确时间，市值和价格可能不同步。未匹配或 ETF 无此项时省略。 |
| 加密现货 | [CoinGecko](https://docs.coingecko.com/reference/coins-markets)按项目 ID 取美元价格、各周期涨跌（含 1Y）、市值与成交额。日线及当日 5 分钟图取自 Yahoo Finance，两个来源可能有价差。CoinGecko 缺失时使用 Yahoo 报价及其周期口径。GRAM 对应 [原 Toncoin](https://www.binance.com/en/support/announcement/detail/fe307fba935b44698fde4db01e84a7eb)。 |
| 永续 | [Binance USDⓈ-M](https://developers.binance.com/en/docs/catalog/core-trading-derivatives-trading-usd-s-m-futures/api/rest-api/market-data)的 USDT 合约，24H 采用滚动窗口开盘价与最新成交价。1H、7D、30D 以离目标最近的已完结小时柱收盘价近似，容差 30 分钟。取每日 UTC 最后一根小时柱作日线，仅有近一个月数据，1Y 留空。 |
| 现货金银 | [Coinbase Spot Price](https://docs.cdp.coinbase.com/coinbase-app/track-apis/prices)按 XAU、XAG 各自对 USD、CNY、EUR、JPY 的 8 个交易对取现价和此前第 1、7、30 个 UTC 日期的历史参考价。只有这三个基准，故不绘制连续日线、分时或估算 1H。 |

## 详情与成交口径

- `exchange` 是交易所或市场简称。例如 NASDAQ 和 NYSE 取自 Yahoo 交易所字段。CRYPTO、GOLD、SILVER 和 FX 仅表示类别，OPRA 表示美国期权综合报价。
- `dayHigh` 和 `dayLow` 对 Yahoo 使用最近常规交易时段，对 CoinGecko 和 Binance 使用滚动 24 小时。缺少币种 24 小时高低点时可回退 Yahoo 的交易时段范围。`high52` 是 Yahoo 的 52 周最高报价，与历史最高价不同。
- Yahoo 的 `sessionVolume` 按最近常规时段统计，美股和 ETF 以股或份计，期权以张计。仅对以美元计价的股票和 ETF，`turnoverUSD` 用当前价乘最近交易量估算，没有对每笔成交价格加权，不能当作精确的滚动 24 小时成交金额。
- CoinGecko 的 `shares` 表示流通币量。美股详情通过 [SEC Company Concept](https://www.sec.gov/search-filings/edgar-application-programming-interfaces) 按需查询最近 180 天 10-Q 或 10-K 中披露的在外普通股数量，并以最近报价除以最新完整 10-K 财年的摊薄每股收益计算财年市盈率。股数和收益分别按 `sharesAsOf` 和 `peFiscalEnd` 的披露口径显示，未做拆股调整，可能滞后。财年结束超过 455 天、每股收益非正或披露缺失时不推算市盈率。ETF 和 BRK.B 不作该计算。证券映射缓存一天，财报缓存 12 小时，单进程对 SEC 每秒最多发起 8 个请求。
- 永续的 `funding` 取 Binance 公开 premiumIndex 的最近单期资金费率，按百分数返回，0.01 表示 0.01%，不按固定周期年化。`oi` 用 [Binance 未平仓数量](https://developers.binance.com/docs/derivatives/usds-margined-futures/market-data/rest-api/Open-Interest) 乘最新价格再乘 Coinbase USDT/USD 现价估算美元名义金额，缺少任一项时留空。未平仓量与折算汇率缓存 5 分钟。
- 金银交叉盘是同一种金属在不同货币下的价格，不应将各盘展示权重相加视为总市值。期权隐含波动率没有可靠公开来源时留空。

## K 线

`GET /api/candles?id=AAPL&period=24H` 只接受目录中的标的代码和 1H、24H、7D、30D、1Y。股票等采用 [Yahoo Finance 图表接口](https://query1.finance.yahoo.com/v8/finance/chart/AAPL?interval=5m&range=1d) 的单标的开高低收数据，永续可按需读取 Binance 合约 K 线。1H 和 24H 采用 5 分钟柱，长周期采用日柱。缓存分别为 60 秒和 15 分钟。剔除价格无效、上下界矛盾或时间重复的柱。末柱可能未收盘。24H 对非连续交易的标的仅含可见交易时段，各数据源采样时间与最新报价可能略有差别。

批量快照另外保留永续最近 24 个已结束小时柱和由齐全的 24 个小时柱聚合的 UTC 日柱。金银只有离散基准，不能据此补绘真实蜡烛。演示模式独立生成与模拟曲线收盘价一致的 OHLC 数据。

## 期权

目录里的 `AAPL 340C` 对应苹果看涨期权，340 是行权价，P 表示看跌。报价匹配完整的标的、到期日、方向和以千分之一美元编码的行权价。初始到期日当天（含）仍使用该合约，之后选择今天或未来最近的第三个周五，保持标的和行权价不变。返回的 `expiry` 以实际查询的合约为准，同一简写代码可能随月份对应不同合约。遇到假日调整、未挂牌或成交过旧的合约会缺项。该规则不按市场价格自动调整行权价，也不覆盖完整期权链。合约日历可核对 [OIC](https://www.optionseducation.org/referencelibrary/expiration-calendar)。

## 可用性

同一进程共享并发中的请求和 60 秒快照。日线缓存 15 分钟，永续小时线 5 分钟，Nasdaq 1 小时，金银历史价 24 小时。Yahoo 每批最多 20 个代码，整个请求池最多并行 6 项，单次超时 3 秒，整轮网络截止时间 8 秒。价格为非正数、时间超前 5 分钟以上或早于 5 天前的报价会被过滤。数据源错误或缺项写入 `errors`。服务端不持久化历史数据，重启清空缓存。

离线单测执行 `node --test server/market.test.mjs`。联网抽查执行 `node --input-type=module -e "import {getMarket} from './server/market.mjs'; const r=await getMarket(); console.log(r.asOf,r.assets.length,r.errors)"`。

## 推送与市场背景

- 默认在浏览器通过 [Coinbase Advanced Trade ticker](https://docs.cdp.coinbase.com/coinbase-app/advanced-trade-apis/websocket/websocket-channels) 订阅 BTC、ETH、SOL、XRP、DOGE、LINK、ADA、LTC、AVAX、SUI 的美元现货。只覆盖有更新的相同标的，价格和 24H 取推送，其余周期按原基准重算。约 2.5 秒合并一次，超过 30 秒未更新时该项回到快照。模拟或自定义快照模式停用推送。设置中的实时推送与快照轮询可以分别关掉。
- `GET /api/context` 聚合 [CoinGecko 全局统计](https://docs.coingecko.com/reference/crypto-global)、[Alternative.me 恐贪指数](https://alternative.me/crypto/fear-and-greed-index/)、[DefiLlama](https://defillama.com/) 的稳定币与 TVL、[Cboe 日度期权统计](https://www.cboe.com/markets/us/options/market-statistics/daily/) 和 [XOOMAR 基金样本](https://xoomar.com/markets/etf-flows)。更新日期各自独立。ETF 数值按 IBIT、ARKB、BITB、ETHA、ETHW 五只基金持币变动估算，要求共同完整日期。数据不足时不按零流入处理。
- 加密资金情绪按外部恐贪、ETF 资金流、稳定币净变化和现货上涨占比加权，权重依次为 50%、26%、14%、10%。本地广度情绪另按上涨比例及日、周平均涨跌计分。均为本地定义。新闻标题见 `/api/news`，新闻不可用于确认某次异动的原因。
- 2026-12-12 17:21 UTC 部署抽测返回 174 个报价，1H、24H、7D、30D、1Y 各有 161、174、174、173、141 个有效变动值。16 个永续均有单期费率和 OI，NVDA 的 24H 查询返回 79 根五分钟柱。快照时间仅标识本次采集，不能据此认为每项都在同一时刻成交。

## 财经快讯与日历

- `GET /api/news` 汇总[香港电台](https://news.rthk.hk/rthk/ch/rss.feed)、[美联储](https://www.federalreserve.gov/feeds/feeds.htm)、[Nasdaq](https://www.nasdaq.com/feed/rssoutbound?category=Stocks)、[CNBC](https://www.cnbc.com/rss-feeds/) 和 [Cointelegraph](https://cointelegraph.com/rss)。各来源优先保留近期能匹配目录的标题，按网址去重，合并后按时间倒序展示最多 20 条。标的匹配基于名称、代码和 Nasdaq 自带的股票标签，每条最多展示 4 个标的，可能有误。联网时浏览器可直接加载 Cointelegraph 缩略图，缺图时优先使用本地标志。服务端缓存 10 分钟。
- `GET /api/calendar` 返回未来 14 天的部分日程。美股按纽约日期取工作日，[Alpha Vantage 公开示例 CSV](https://www.alphavantage.co/documentation/#earnings-calendar) 提供预计财报，可能限流或过期。[Nasdaq 分红日历](https://www.nasdaq.com/market-activity/dividends)提供除息日与派发日期，[拆股日历](https://www.nasdaq.com/market-activity/stock-splits)提供拆并股生效日。台股股东会按台北日期取[台湾证交所公开资料](https://openapi.twse.com.tw/v1/opendata/t187ap41_L)，保留公司名和会址原文。每天每类取前 8 项，目录内股票的相关日程全部保留。正常缓存 30 分钟，来源失败时缓存 2 分钟，任一市场跨日即重新查询。
- 两个接口分别返回 `items` 和 `errors`。部分来源失败时界面会提示，全部失败时保留上次成功读取的内容。日历下载为单次全天事件，日后变更不会自动同步。请以发行人公告为准。
- 台股股东会资料经筛选及日期格式转换。资料提供机关为金融监督管理委员会证券期货局（2026），[上市公司股东会日期、地点与电子投票资讯，资料集 33460](https://data.gov.tw/en/datasets/33460)，依[政府资料开放授权条款第 1 版](https://data.gov.tw/license)使用。
