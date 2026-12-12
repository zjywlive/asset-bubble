<div align="center">
  <a href="https://zjywlive.github.io/asset-bubble/?lang=zh"><img width="100%" src="docs/readme/banner.svg" alt="Asset Bubble 全球资产气泡图"></a>
  <h3>从 174 个标的里找到异动，核对价格曲线，再看你的组合会受多大影响。</h3>
  <a href="https://zjywlive.github.io/asset-bubble/?lang=zh"><strong>中文试玩</strong></a> · <a href="https://github.com/zjywlive/asset-bubble/releases/latest/download/asset-bubble-demo.html">单文件离线版</a> · <a href="README.md">English</a> · <a href="server/FEEDS.md">行情说明</a> · <a href="docs/custom-feed.md">自定义行情</a>
</div>

在线和单文件演示均使用模拟行情，刷新后会清空临时记录。演示默认英文，点顶部「中文」即可切换。自托管版默认简体中文，支持在设置中切换到英语并保存选择。新闻标题和个人输入保留原文。

![从气泡图切换到热力和分屏的实际操作录像，使用模拟行情](docs/readme/walkthrough.gif)

## 边看行情边查资讯

| [财经快讯](https://zjywlive.github.io/asset-bubble/?lang=zh&market=stock&panel=news) | [财经日历](https://zjywlive.github.io/asset-bubble/?lang=zh&market=stock&panel=calendar) |
| --- | --- |
| ![快讯侧栏与模拟行情](docs/readme/news.jpg) | ![按日期分组的模拟日程](docs/readme/calendar.jpg) |
| 按标题、代码或来源筛选。选「关联资产」可查看匹配到标的的新闻，点高亮代码打开详情。 | 按交易所当地日期分组。联网版展示美股预计财报、除息、拆并股及台股股东会，支持下载单条日历文件。 |

桌面端在「分屏」下方打开侧栏，手机从左上角菜单进入。点星标只看自选。图中和网页演示中的新闻、日期与金额均为示例。[查看联网来源与范围](server/FEEDS.md#财经快讯与日历)。

## 本地容器部署

安装 Git、Docker 和 Compose 后执行以下命令。首次构建需要联网拉取基础镜像和 npm 包。

```sh
git clone https://github.com/zjywlive/asset-bubble.git
cd asset-bubble
docker compose up -d --build
docker compose ps
curl -fsS http://127.0.0.1:8787/api/health
```

服务只在宿主机回环地址监听，健康检查返回 `{"ok":true}`。换端口可用 `ASSET_BUBBLE_PORT=8877 docker compose up -d`。查看日志用 `docker compose logs --tail 50 web`，停止并移除本项目容器用 `docker compose down`。

部署完成后打开[中文看板](http://127.0.0.1:8787/?lang=zh)或[英文看板](http://127.0.0.1:8787/?lang=en)。下方本机链接需要容器正在运行。

## 快速入口

- 侧栏按市场视图、个人工作区和分析工具分组。按 ⌘ B 或 Ctrl B 收起侧栏，手机从左上角打开导航。桌面按 1 至 4 切视图，Z 切换沉浸，空格暂停移动，? 查看指南。
- [设置](http://127.0.0.1:8787/?settings=display) 可搜索、仅看已修改、单项或整组复原。可切换深浅主题、涨跌配色和美元参考币种，隐藏不常用的分析工具。[气泡与交互](http://127.0.0.1:8787/?settings=chart) 可配置密度、形状、碰撞弹性和音效。
- [期权](http://127.0.0.1:8787/?market=option) 和 [永续](http://127.0.0.1:8787/?market=perp) 有专属雷达。点击雷达看逐项数据和计算范围。点击气泡可查看分时、K 线、叠加 BTC、行情来源、相关快讯或打开 PK。
- 「我的持仓」按可用美元报价记录数量和成本。价格预警只在页面打开并收到新数据时检查，浏览器休眠会影响提醒。配置备份只含显示偏好、屏蔽、自选和自定义视图，持仓、预警和留言单独保存在本机浏览器，清除站点数据会丢失。
- 在[数据与分享](http://127.0.0.1:8787/?settings=local)复制 iframe 代码可以嵌入本机的 HTTP 页面。也可以直接打开[只读小组件](http://127.0.0.1:8787/widget?market=crypto&period=24H)。它不读取个人工作区。

![设置页](docs/readme/preferences.jpg)

## 看板和数据

- **气泡图**按屏幕容量分页，底部统计覆盖整个筛选范围。左下切换四种布局和大小依据，右下控制动画、形状、弹幕和沉浸视图。窄屏的画布控制在右下角省略号中。默认绿涨红跌，数字有正负号。悬停、键盘聚焦或点击可核对缩写和数值。
- **热力图、排行榜、分屏**共用市场和周期。排行榜按列排序，窄屏横划查看更多字段。自选、显示偏好和最近 80 条本机弹幕保存在当前浏览器同一来源的本地存储中。清除站点数据会移除这些记录。
- **分析工具**可比较最多四个资产、导出 SVG、进行双资产 PK、查看本地情绪评分、推演假设及复制早报或导出 PNG。早报基于打开时可用的全市场行情，非定时发送。
- **行情来源**点右下或进入[行情与刷新](http://127.0.0.1:8787/?settings=feeds)查看状态或切换模拟。默认约每分钟拉取一次快照，部分加密现货另用 Coinbase 实时推送。首次连接和断网无缓存时有独立标注的模拟预览。已有快照且断网时会标为缓存。行情不保证实时或完整，单个缺失字段不以模拟数据补齐。详情显示报价来源和时间。本地模拟模式下，快讯和日历默认展示示例，点「联网读取公开数据」才会连接资讯源。弹幕不发给其他用户。
- **技术实现**采用 React 19、TypeScript、[Meta Astryx](https://github.com/meta/astryx) 0.7.23 的 Neutral 主题、简体中文语言包、侧栏、抽屉、弹窗和表单组件。气泡物理、价格曲线和图表导出由本项目实现。图标和字体随容器本地提供，标的图形来自 [Simple Icons](https://github.com/simple-icons/simple-icons)，见 [第三方说明](public/THIRD-PARTY.txt)。

## 选配本机 Ollama

不配置模型也能通过六个滑杆、预设和中文关键词推演，例如“美元走强，AI 需求下降”。若本机已有正在运行的 Ollama 和支持结构化输出的本地模型，将下方名称替换为实际模型名，在项目目录执行。

```sh
OLLAMA_MODEL='已安装的模型名' OLLAMA_URL='http://host.docker.internal:11434' docker compose up -d
```

容器须能访问宿主机 Ollama，Colima 可尝试 `http://host.lima.internal:11434`。如使用 Docker Engine for Linux，可在个人 Compose 覆盖文件中把 `host.docker.internal` 映射到 `host-gateway`。请限制服务监听范围。仅在「宏观情景推演」开启本机 AI 后才会提交输入文字。程序先查已安装模型，拒绝云模型标识，不自动下载，模型不可用时回到关键词解析。AI 仅负责解释假设和给出六个参数，数值计算仍由可查看的系数表完成。移除环境变量并重建服务即可关闭。情绪和情景输出仅用于探索，不能代替投资判断。

## 本地开发与验证

使用 Node.js 22.23.2 或兼容的新版本。生产和本地用同一 Node 服务处理静态文件与接口，修改前端后重新构建。

```sh
npm ci --ignore-scripts
npm run check
npm test
npm run build
npm start
```

默认直连地址为 [127.0.0.1:8080](http://127.0.0.1:8080/)。`/api/market`、`/api/context`、`/api/candles?id=NVDA&period=24H`、`/api/news` 和 `/api/calendar` 分别返回行情、市场背景、蜡烛、新闻标题和未来两周日程。行情服务不需要 API 密钥，不写数据库，重启时重新拉取。单测使用固定样本与模拟网络响应，不能替代联网核验。行情源、期权到期切换规则和分时限制详见 [FEEDS.md](server/FEEDS.md)。


静态演示可用 `npm run build:demo && npm run preview:demo` 预览。执行 `npm run build:portable` 可生成单文件 `dist-demo/asset-bubble-demo.html`。项目使用 OpenAI Codex 辅助开发和验证。
