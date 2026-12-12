# Asset Bubble field guide

[Project home](../README.md) · [Try the simulator](https://zjywlive.github.io/asset-bubble/?lang=en) · [中文指南](../README.zh-CN.md)

## Choose an edition

| | Web demo | Offline HTML | Self-hosted |
| --- | --- | --- | --- |
| Prices | Simulated | Simulated | Public feeds, your own snapshot, or simulation |
| Personal entries | In memory | In memory | Local to your browser and origin |
| News and calendar | Fictional samples | Fictional samples in the current build | Public sources or samples |
| External indicators, optional Ollama | Unavailable | Unavailable | Available when connected and configured |
| Start | [Open in a browser](https://zjywlive.github.io/asset-bubble/) | [Download and open](https://github.com/zjywlive/asset-bubble/releases/latest/download/asset-bubble-demo.html) | [Docker Compose](../README.md#quick-start) |

The demo opens in English. The local installation starts in Simplified Chinese. Use **Settings → Appearance → Language** or the language control on the dashboard. A URL with `?lang=en` or `?lang=zh` overrides the default. Changing language reloads the interface. Reloading either demo discards temporary entries. Use fictional positions when trying it.

## Read the map

Each bubble is an instrument. In the default sizing mode, market capitalization sets the scale where available. A catalog weight supplies the scale for assets such as currencies. A smaller adjustment follows the signed price move. The result is compressed to fit the chart, so a bubble twice as wide does not imply twice the value.

- **Free float** lets you move bubbles and see neighbors respond. **Sectors** groups related instruments. **Up & down** separates gains and losses. **Orbit** places larger instruments near the center. Position does not measure correlation.
- The default palette uses green for gains and red for losses. Settings also offers the reverse palette and blue/orange. Signs remain visible. Select different mappings for size, color and label from the chart toolbar.
- The market strip selects a universe. The sector strip shows equal-weight changes. In a mixed market, extreme option returns can dominate a mean. Open **Filter assets** to exclude derivatives or narrow the direction.
- Replay uses available historic samples on the current page. Each series counts back from its own last quote. Detail panels use the current quote. Missing bars are not interpolated.
- On a phone, use the top-left menu for analysis, the bottom tabs for market views and the ellipsis for chart tools. Swipe horizontally to reveal more markets and sectors.

| Key | Action |
| --- | --- |
| ⌘ / Ctrl + K or / | Search by symbol, company or sector |
| 1, 2, 3, 4 | Bubbles, Heatmap, Rankings, Split |
| Space | Pause or resume bubble motion |
| [ and ] | Change the polygon shape |
| −, +, 0 | Zoom out, zoom in, reset |
| F, Z, ? | Sentiment, focus mode, guide |
| ⌘ / Ctrl + B | Toggle the sidebar |
| ⌘ / Ctrl + , | Settings |
| Esc | Close the current overlay or return to the map |

## News and calendar

Use **Market news** or **Market calendar** below **Split**. On smaller screens, open the navigation menu. Select the star to show watchlisted assets only. Highlighted tickers open quote details. Other codes identify companies outside current quote coverage.

- **News** shows up to 20 recent headlines across sources. Filter by publication or select **Linked assets** to see headlines matched to known instruments. Up to four tags are matched using names, ticker text and Nasdaq’s issuer tags. Matches can be incomplete. Select a connected headline to open the publisher in a new tab. Thumbnails can load from Cointelegraph’s image service in connected mode.
- **Calendar** shows a selection from the next 14 days. Dates follow New York for US events and Taipei for Taiwan shareholder meetings. Each category shows up to eight entries per day plus all matching stocks in the app catalog. Source links open the provider or its CSV file. Download an individual all-day `.ics` file for a snapshot. Future changes do not update saved events. Verify dates with the issuer.
- The self-hosted app in simulation mode starts with fictional samples. Choose **Load public data online** for connected news and events while keeping prices simulated. The hosted demo and standalone build only contain samples. Search terms and watchlists stay in the browser.

## Your workspace

Watchlists, saved views, notes, holdings, alerts and preferences stay in the browser. Using a different host, port or browser creates a separate workspace. Clearing site data removes its records. **Settings → Data & sharing** exports preferences, hidden instruments, watchlist and saved views. It excludes holdings, alerts and notes. Import validates the file and offers undo.

Holdings use supported US dollar quote units. A listed option is valued per quoted unit, without a contract multiplier. When contracts roll, verify the expiry before recording a new position. Connected and simulated ledgers are separate. The custom feed shares the connected ledger.

Alerts are evaluated on incoming data while the page is open. Background throttling, sleep, outages and missing fields can delay or prevent an alert. A triggered rule has a five-minute cooldown. This is a browser feature with no background notification server.

## Quote sources

| Field | Provider and interpretation |
| --- | --- |
| Stocks, ETFs, options, FX, oil, yields | Yahoo Finance. US equity 24H changes usually compare with the previous close. Treasury returns express a relative change in yield. Oil futures can roll. |
| Market cap, company data | Nasdaq, plus SEC filings for selected stock details. Fiscal P/E uses an annual reporting period. Price times session volume is an estimate of traded value. |
| Crypto | CoinGecko and Yahoo Finance. An optional Coinbase ticker stream updates ten USD pairs. |
| Perpetual contracts | Binance USDⓈ-M with Coinbase FX. Open interest is estimated in USD. Funding is the last single-period rate. Durations can differ. |
| Metals | Coinbase reference prices. Discrete reference points do not supply complete OHLC series. |
| Market context | CoinGecko, Alternative.me, Cboe and DefiLlama. ETF flows are estimates for five funds from XOOMAR. Observation dates can differ. |
| Headlines | RTHK, the US Federal Reserve, Nasdaq, CNBC and Cointelegraph. Original headlines and company names keep their source language. |
| Calendar | [Alpha Vantage](https://www.alphavantage.co/documentation/#earnings-calendar) for expected earnings, [Nasdaq dividends](https://www.nasdaq.com/market-activity/dividends) and [splits](https://www.nasdaq.com/market-activity/stock-splits), and [TWSE](https://data.gov.tw/en/datasets/33460) for shareholder meetings. Public feeds may be delayed or rate limited. |

Taiwan meeting data adapted from the Securities and Futures Bureau, Financial Supervisory Commission, Executive Yuan, R.O.C. (2026), [Listed companies hold shareholders' regular (temporary) meeting dates, locations, and summaries of electronic voting situations and other information](https://data.gov.tw/en/datasets/33460), under the [Open Government Data License 1.0](https://data.gov.tw/en/license). Asset Bubble selects upcoming meetings and converts dates to the Gregorian calendar.

Open asset details to check the provider and quote time. The footer timestamps the snapshot, not every trade. The server caches public snapshots for one minute. Missing values are omitted from averages. An empty IV field means implied volatility is unavailable for that contract. An IV rule cannot trigger without the input.

The local breadth score uses the share of advancers (50%), mean daily return (30%) and mean weekly return (20%). The crypto flow score uses external fear and greed, ETF flow, stablecoin change and spot breadth. Its weights are 50%, 26%, 14% and 10%. An unavailable input prevents a full score. See [the formulas](../src/context.ts) and [the adapter notes](../server/FEEDS.md).

## Custom snapshots

Copy [.env.example](../.env.example) to `.env`. Set `MARKET_FEED_URL` to a trusted endpoint reachable from inside the container. Use HTTPS with the optional `MARKET_FEED_TOKEN`. The server sends it as a bearer token. Keep secrets out of URLs and version control. Container administrators can read environment variables.

The endpoint returns a JSON object matching [Snapshot and Quote](../src/data.ts). Include an ISO UTC `asOf`, a nonempty `assets` array and an `errors` array. Each instrument needs a unique catalog ID, positive price, UTC timestamp, source, percentage changes, and aligned arrays of times and closing prices. A change of 1.2 means 1.2%. Use empty arrays for missing history. See [validation and optional fields](../server/external.mjs) and the [JSON example](custom-feed.md).

Run `docker compose up -d` to pick up new settings. The custom feed suppresses Coinbase push updates and supplies its own candles. News and macro sources remain independent. If validation or loading fails the dashboard labels its fallback to public quotes.

## Local scenarios

Nine scenarios and a six-factor text parser work without a model. For an optional local model, set `OLLAMA_MODEL` to an already installed model and `OLLAMA_URL` to its local endpoint. The default uses `http://host.docker.internal:11434`. On Colima try `http://host.lima.internal:11434`. Enable local AI in the scenario panel to send your text to that endpoint. A failed request falls back to the built-in parser. The model supplies parameters and an explanation. The application calculates impacts using [fixed coefficients](../src/data.ts).

## Operations

- If port 8787 is taken, set `ASSET_BUBBLE_PORT=8877` before starting Compose. Use the same port for `npm run smoke`.
- Check health with `docker compose ps` or `curl -fsS http://127.0.0.1:8787/api/health`. Check the app separately under **Settings → Market data**. Health reports server availability, not upstream freshness.
- For a local read-only embed, copy the iframe under **Data & sharing**. The widget uses public market categories, never the private watchlist. Allowed parent pages are limited to the same origin and local HTTP hosts.
- To stop, run `docker compose down`. The server has no persistent database. Browser records remain at the original address.
