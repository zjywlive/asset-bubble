<div align="center">
  <a href="https://zjywlive.github.io/asset-bubble/?lang=en"><img src="docs/readme/banner.svg" width="100%" alt="Asset Bubble · Eight asset classes on one interactive map"></a>
  <h3>See what moved, check the chart, then test a change to your portfolio.</h3>
  <p>
    <a href="https://zjywlive.github.io/asset-bubble/?lang=en"><strong>Try the demo</strong></a> &nbsp;·&nbsp;
    <a href="https://github.com/zjywlive/asset-bubble/releases/latest/download/asset-bubble-demo.html">Offline HTML</a> &nbsp;·&nbsp;
    <a href="#quick-start">Run locally</a> &nbsp;·&nbsp;
    <a href="docs/guide.md">Field guide</a> &nbsp;·&nbsp;
    <a href="README.zh-CN.md">简体中文</a>
  </p>
  <p>
    <a href="https://github.com/zjywlive/asset-bubble/actions/workflows/checks.yml"><img alt="Checks" src="https://github.com/zjywlive/asset-bubble/actions/workflows/checks.yml/badge.svg"></a>
    <a href="https://github.com/zjywlive/asset-bubble/actions/workflows/pages.yml"><img alt="Demo deployment" src="https://github.com/zjywlive/asset-bubble/actions/workflows/pages.yml/badge.svg"></a>
    <a href="https://github.com/zjywlive/asset-bubble/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/zjywlive/asset-bubble?color=157b68&amp;label=release"></a>
  </p>
  <a href="https://zjywlive.github.io/asset-bubble/?lang=en"><img alt="An actual recording of the dashboard switching from free-floating bubbles to gainers and losers, hexagons, heatmap and split view" src="docs/readme/walkthrough.gif" width="100%"></a>
  <sub>Screen recording with simulated quotes. <a href="docs/readme/workspace.jpg">Still image</a> · <a href="https://zjywlive.github.io/asset-bubble/?lang=zh">中文演示</a></sub>
</div>

## Quick start

**Just exploring?** The [web demo](https://zjywlive.github.io/asset-bubble/) runs in your browser. The [single-file edition](https://github.com/zjywlive/asset-bubble/releases/latest/download/asset-bubble-demo.html) opens offline. Both use synthetic prices and clear temporary entries when you reload. No account or API key is required.

**For connected quotes and persistent settings**, use Docker Compose.

```sh
git clone https://github.com/zjywlive/asset-bubble.git
cd asset-bubble
docker compose up -d --build
```

Open [English](http://127.0.0.1:8787/?lang=en) or [简体中文](http://127.0.0.1:8787/?lang=zh) on your machine. Use the language button at the top or **Settings → Appearance** to switch. The service binds to loopback. Stop it with `docker compose down`.

## Is it one stock or the whole sector?

Start with [US stocks](https://zjywlive.github.io/asset-bubble/?lang=en&market=stock). Select **Semiconductors** and change the interval from 24H to 7D. The same filter follows you between views.

<table>
<tr>
<td width="50%" valign="top">
<a href="https://zjywlive.github.io/asset-bubble/?lang=en&amp;view=heat"><img src="docs/readme/heat.jpg" alt="Heatmap grouped by sector" width="100%"></a>
<strong>01 &nbsp; Scan the sector</strong><br>
Compare each tile with its sector’s equal-weight return. A large bubble can mean a large company, even on a quiet day.
</td>
<td width="50%" valign="top">
<a href="https://zjywlive.github.io/asset-bubble/?lang=en&amp;view=both"><img src="docs/readme/split.jpg" alt="Bubble map linked to a sortable table" width="100%"></a>
<strong>02 &nbsp; Check the numbers</strong><br>
Hover over a row in Split to locate its bubble. Sort by the selected interval to find the largest moves.
</td>
</tr>
<tr>
<td valign="top">
<a href="https://zjywlive.github.io/asset-bubble/?lang=en&amp;asset=NVDA"><img src="docs/readme/candles.jpg" alt="Asset detail with a simulated NVDA candlestick chart" width="100%"></a>
<strong>03 &nbsp; Inspect a quote</strong><br>
Open NVDA. Switch between candles, a price line and a BTC overlay. Use the arrow keys to inspect a single bar.
</td>
<td valign="top">
<a href="docs/readme/compare.jpg"><img src="docs/readme/compare.jpg" alt="Normalized returns for NVDA, Apple and Bitcoin" width="100%"></a>
<strong>04 &nbsp; Compare unlike assets</strong><br>
Plot up to four assets from a common 0% baseline. Check the timestamps before comparing a closed market with a 24-hour one.
</td>
</tr>
</table>

## Follow the news and calendar

<table>
<tr>
<td width="50%" valign="top">
<a href="https://zjywlive.github.io/asset-bubble/?lang=en&amp;market=stock&amp;panel=news"><img src="docs/readme/news.jpg" alt="Simulated headlines with ticker shortcuts next to the bubble map" width="100%"></a>
<strong>Market news</strong><br>
Search a headline or choose <strong>Linked assets</strong>. Select a highlighted ticker to inspect its chart without losing your place in the feed.
</td>
<td width="50%" valign="top">
<a href="https://zjywlive.github.io/asset-bubble/?lang=en&amp;market=stock&amp;panel=calendar"><img src="docs/readme/calendar.jpg" alt="Example calendar grouped by exchange date next to the stock map" width="100%"></a>
<strong>Market calendar</strong><br>
Filter events by type or follow your watchlist. The connected edition includes source links and individual calendar downloads.
</td>
</tr>
</table>

Both previews use fictional content. [Connected coverage and limitations](docs/guide.md#news-and-calendar) vary by market.

## Run a what-if

<a href="docs/readme/scenario.jpg"><img src="docs/readme/scenario.jpg" width="100%" alt="Scenario controls and projected changes for a sample of instruments"></a>

Open **Scenarios**, type *USD rises, AI demand falls* and choose **Apply**. Inspect the two sliders that changed. Try a different horizon, then compare the projected value of a sample holding with its current value. The model uses explicit coefficients and six factors. Its results are hypothetical.

| More to explore | Where to look |
| --- | --- |
| Replay a move, change bubble size or pause motion | **Chart tools** · [Appearance and controls](docs/readme/preferences.jpg) |
| Track costs, value and threshold crossings | **Holdings** and **Price alerts** · [Storage and limits](docs/guide.md#your-workspace) |
| Inspect breadth and sentiment or export a report | [Fear & Greed](docs/readme/mood.jpg) and **Daily brief** |
| Check derivatives activity | [Options](https://zjywlive.github.io/asset-bubble/?lang=en&market=option) · [Perpetuals](https://zjywlive.github.io/asset-bubble/?lang=en&market=perp) |

## What the data means

<img src="docs/readme/coverage.svg" width="100%" alt="174 instruments including 60 US stocks and ETFs, 44 crypto assets, 32 options, 16 perpetuals, 10 FX and index symbols, 8 metal crosses, 2 oil contracts and 2 Treasury yields">

The catalog contains **174 instruments**. Coverage varies by market, interval and upstream availability. Five windows span 1H, 24H, 7D, 30D and 1Y. The map paginates to fit the screen. Breadth covers the full filtered set.

The connected edition uses Yahoo Finance, Nasdaq, CoinGecko, Binance, Coinbase and SEC data. A subset of crypto pairs can receive Coinbase updates over WebSocket. Public quotes may be delayed. Missing fields stay blank or show a dash. If the dashboard falls back to simulated data, it labels that mode explicitly.

[Data sources and limitations](docs/guide.md#quote-sources) · [Custom feed contract](docs/guide.md#custom-snapshots) · [Detailed methodology in Chinese](server/FEEDS.md)

## Build and verify

Use Node.js 22.23.2, the version used by CI, and npm.

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run build
npm start
```

The Node server listens at [127.0.0.1:8080](http://127.0.0.1:8080/?lang=en). The [checks workflow](.github/workflows/checks.yml) also builds the demo, packages the offline HTML and smoke-tests an isolated Docker deployment. The [Pages workflow](.github/workflows/pages.yml) publishes only the static demo.

<details>
<summary><strong>Project map and build targets</strong></summary>

| Path | Responsibility |
| --- | --- |
| [src/](src/) | React 19, TypeScript, [Meta Astryx](https://github.com/meta/astryx), accessible navigation and chart views |
| [src/physics.ts](src/physics.ts) | Bubble sizing, grouping, collision resolution and cursor forces |
| [src/quotes.ts](src/quotes.ts) | Streaming, snapshot state, currency references and replay |
| [server/](server/) | Node HTTP service, cached adapters, candles, news, events and optional local models |
| [test/](test/) | Model, portfolio, language and visualization regression tests. Server tests live beside their adapters. |
| [scripts/](scripts/) | Offline packaging and HTTP smoke tests |

`npm run build:demo && npm run preview:demo` serves a static preview. `npm run build:portable` creates `dist-demo/asset-bubble-demo.html`. See [the field guide](docs/guide.md) for environment variables and troubleshooting.

</details>

## Credits and scope

Implementation, tests and documentation were developed with OpenAI Codex. The screenshots and recording show the application itself. The banner is an original SVG illustration using sample values. See [third-party notices](public/THIRD-PARTY.txt) and [Figtree’s font license](public/figtree.LICENSE.txt).

For exploration and research. This project does not connect to a brokerage or place trades. Check source terms before redistributing data.
