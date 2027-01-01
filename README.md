# 阅读箱（dsh-reading-inbox）

> **搜到一句话，点回原段。** 把论文摘录、网页和技术文档保存在本机，按中文正文检索，核对引用，再导出 Markdown。
> 独立版无需账号、DSH、模型或 API key。DSH 插件可选用模型生成带出处的回答，相关证据会发给配置的模型服务。

[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![dsh-plugin](https://img.shields.io/badge/topic-dsh--plugin-6f42c1)](https://github.com/topics/dsh-plugin)
[![node](https://img.shields.io/badge/node-%3E%3D22.12-339933)](package.json)
[![dsh](https://img.shields.io/badge/dsh-0.2.x%20%7C%200.3.0--rc.3%2B-1f6feb)](package.json)

中文 | [English](README.en.md)

[DSH 社区讨论与反馈](https://github.com/deepseek-ai/deepseek-harness/discussions/15157) · [GitHub Issues](https://github.com/bit0620/dsh-reading-inbox/issues)

## Windows 独立预览版 · v0.153.0

从 [GitHub Release](https://github.com/bit0620/dsh-reading-inbox/releases/tag/v0.153.0) 选择 Windows 便携包、离线 npm 包或浏览器扩展。需要 DSH 的用户可直接使用下方插件安装命令。

**Windows**　先确认有 Node.js 22.12+。完整解压 [reading-inbox-windows-0.153.0.zip](https://github.com/bit0620/dsh-reading-inbox/releases/download/v0.153.0/reading-inbox-windows-0.153.0.zip)，双击 `reading-inbox/start-reading-inbox.cmd`。保留终端，打开其中的地址，粘贴 **Web code**。终端输入 `q` 回车即可停止。

**源码**　已安装依赖时运行 `npm start`。首次构建可运行 `npm ci`、`npm run package:local`。默认独立库在 `~/.reading-inbox`，不自动迁移现有插件资料。

**试一篇**　点「加载示例」，搜「文献综述」，打开「查原文 / 问答」并选择「查原文」。点结果核对高亮段落，在详情页导出 Markdown。想换电脑，用「完整备份」和空库的「导入」。

[安装、扩展配对、隐私和卸载](docs/local-guide.md) · [30 秒演示与实测记录](docs/local-verification.md) · [提交脱敏反馈](https://github.com/bit0620/dsh-reading-inbox/issues)

![独立版真实浏览器演示，依次展示首启、保存、搜索、证据、定位、备份](docs/local-demo.gif)

## DSH 插件快速开始

版本约束为 `>=0.2.0 <0.3.0-0 || >=0.3.0-rc.3 <0.4.0-0`。本次采用模拟宿主回归，尚未验证真实 DSH 安装。宿主验收步骤见 [VERIFY.md](VERIFY.md)。

支持 **DSH 0.2.x 和 0.3.x（0.3.0 候选版从 rc.3 起）**，不含 0.4 的预发布版或正式版。需要 **Node.js >= 22.12**。

```sh
dsh plugin --profile web add dsh-reading-inbox@0.153.0
```

重启 `dsh web`，侧栏会出现 **阅读箱**；也可以直接输入：

```text
/inbox https://example.com/article 架构, 阅读
```

> DSH Desktop 的 profile 由桌面应用管理；如果侧栏没有出现，请在桌面应用的 **Plugins → Add plugin** 安装 `dsh-reading-inbox`。

## 三个真实场景

### 1. 让 Agent 用你读过的文章回答

收藏几篇关于 SSRF 的文章后，直接问 Agent：

> 我收藏的文章里，关于 SSRF 是怎么说的？给我原文引用。

Agent 会调用 `reading_evidence` / `reading_answer`，跨文章返回段落、出处、Markdown 引用和可点击深链；不是凭记忆编答案。

### 2. 剪藏、整理、稍后读

粘贴 URL → Readability 提取正文 → 保存 Markdown + 原文 HTML。之后按未读/在读/已读/归档整理，用中文全文搜索找回任何一句话；支持标签、合集、RSS、批量操作、回收站和浏览器书签/扩展。

### 3. 把阅读沉淀成自己的资料

选中文字划线批注，写文章笔记。AI 摘要、自动标签、翻译和阅读简报可在配置模型的 DSH 中主动调用。支持 Markdown、EPUB、CSV、Obsidian 和完整 ZIP 备份。插件库默认为 `~/.dsh/reading-inbox`。

## 它和 web_fetch / 浏览器书签有什么不同

| | `web_fetch` / `read_url` | 浏览器书签 | 阅读箱 |
| --- | --- | --- | --- |
| 保存正文 | 否 | 否 | 是，Markdown + 原文 HTML |
| 链接失效后还能读 | 否 | 否 | 是 |
| 全文检索 / 划线批注 | 否 | 否 | 是 |
| Agent 能跨文章引用 | 否 | 否 | 是，`reading_evidence` / `reading_answer` |
| 数据位置 | 当前请求 | 浏览器 | 本机目录，可备份/迁移 |

## 功能

- **一键剪藏**：粘贴 URL → Readability 提取正文 → Markdown + 原文 HTML + 标题/作者/日期/来源/摘要。
- **浏览器渲染回退**：遇到 SPA、登录壳或反爬页面提取不到正文时，可勾选顶部“浏览器渲染”，用本机 Chrome/Edge 渲染后再提取；设置 `DSH_READING_INBOX_BROWSER_FALLBACK=1` 后普通抓取失败也会自动回退，Agent 可传 `reading_clip({ render: 'browser' | 'auto' })`。使用 `playwright-core` 复用已安装浏览器，不下载 Chromium；渲染期间的 HTTP 请求和每一跳重定向都经过私网/SSRF 校验，Worker、WebSocket、WebRTC 和 WebTransport 会被禁用；原文保存渲染后的 DOM，provenance 记录浏览器与回退原因。登录墙仍建议用浏览器扩展或粘贴文本。
- **剪藏先入箱**：粘贴链接时先把标题和 URL 保存为占位条目，正文在后台抓取；页面慢、超时、反爬或断网都不会丢链接。详情页会轮询结果，失败保留占位并显示原因，可点“抓取正文”重试；插件重启后会自动继续未完成的后台抓取。
- **文本/选区采集**：没有可抓取 URL 时，可以直接粘贴正文、Markdown 或 HTML，保存成同一阅读箱条目。
- **PDF 剪藏**：粘贴 PDF 链接会下载并抽取逐页文字，按“第 N 页”分节保存为 Markdown，可继续检索、批注和阅读；默认最多 200 页（`DSH_READING_INBOX_PDF_MAX_PAGES`），原始 PDF 不落盘，源链接仍保留在条目里。即使勾选“浏览器渲染”，PDF 仍走服务端逐页抽取。
- **导入/导出**：一键导出全部 JSON（可选原始 HTML）、Markdown、CSV、EPUB 或完整 ZIP（本地图片一并打包），详情页也可单独导出当前文章的 Markdown 或 EPUB；导入 JSON 恢复文章、批注和保存视图，也支持一次选择多个 `.md` 文件导入或用“批量 URL”一次粘贴多行网址。
- **Obsidian 导出**：顶栏“Obsidian”下载可直接放进 Obsidian 库的 ZIP：每篇文章一个带 YAML frontmatter 和批注的 Markdown，图片放进 `阅读箱/attachments/` 并自动改写相对路径，另带一篇 `阅读箱索引.md` 双链目录。
- **浏览器书签导入**：支持 Chrome / Edge / Firefox / Safari 导出的 HTML 书签；文件夹名和 `TAGS` 变成标签，先保存为占位条目，详情页点“抓取正文”再抓取。单次最多 500 个链接，重复 URL 自动跳过。
- **离线图片**：可选把正文图片下载到 `clips/<id>/assets/`，详情通过本地资源路由加载；`meta.json` 记录 charset、HTTP 状态、字节数等 provenance。
- **中文站点适配**：公众号、知乎、CSDN、掘金、简书优先使用各自的正文容器，减少导航和评论噪声；自动识别 `data-src`、`data-original`、`data-actualsrc`、`srcset` 等懒加载图片以及 noscript 回退图；下载图片时按浏览器默认策略发送 Referer（同源完整 URL，第三方只发 origin），降低图片 CDN 403。
- **AI 摘要与自动标签**：详情页点“AI 摘要”，用 DSH 默认模型生成 3–5 句摘要和 3–5 个标签；批量模式可对选中文章批量生成（单次最多 20 篇，会先确认）；统计面板可生成“AI 阅读简报”并一键复制；摘要与标签都会进入检索，Agent 可调用 `reading_enrich` 或 `reading_digest`。没有配置默认模型时按钮隐藏/禁用，其余功能不受影响；摘要、翻译和简报都把正文作为 JSON 数据传入，避免文章内容注入指令。
- **AI 翻译**：详情页“AI 翻译”把当前文章译成简体中文并保留 Markdown 结构；译文缓存到 `clips/<id>/translation.md`，可随时切回原文；长文按段落分段翻译，Agent 可调用 `reading_translate`。和摘要一样，只有主动点击才会把正文发给 DSH 配置的模型提供方。
- **阅读进度与续读**：滚动时自动记录百分比、字符偏移和最多 80 字的引文锚点；重新打开文章会回到上次位置，列表显示进度条和百分比。开始阅读会自动从“未读”转为“在读”，滚动到 100% 自动标记“已读”（归档状态不被覆盖）；详情页可“重置进度”。
- **听文章（TTS）**：详情页“听文章”用系统语音朗读正文，按句推进并高亮当前段落；支持暂停/继续、上一句/下一句、0.8–2× 语速和系统中文音色，并按文章记住上次听到的句子；没有系统语音时按钮不显示。
- **今日回顾**：顶栏“今日”从待读（未读/在读）里挑 5 篇，优先收藏较久、短篇和读到一半的文章；可“换一批”或直接打开。占位、已读和归档文章不会出现。
- **中文排版**：阅读设置可切换正文字体（系统/宋体/黑体/楷体）、页宽（窄/标准/宽）、段距（紧凑/标准/宽松）和首行缩进；字号、行距、主题和这些排版设置都保存在当前浏览器。
- **首启引导**支持粘贴、加载示例、检索核对、导出和迁移。可从「引导」重新打开。
- **旧收藏迁移**：导入文件支持 Pocket CSV、Instapaper CSV 和 Wallabag JSON；保留标题、URL、标签、收藏时间和归档状态，先保存为占位条目，之后可按需抓取正文。
- **键盘与无障碍**：按 `?` 查看快捷键；`/` 聚焦搜索，`j`/`k` 切换文章，`m` 已读/未读，`a` 归档，`p` 置顶，`t` 朗读/暂停。打开文章后焦点移到正文，错误提示使用 `role="alert"`，并遵循系统的“减少动态效果”设置。
- **证据检索**：Agent 调用 `reading_evidence` 回答“我收藏的文章里怎么说…”时，会把问题拆成中英文词项，在已保存文章和批注里跨篇挑出最相关的段落，按字符预算返回原文、标题与小节、出处、Markdown 引用和深链；点击深链会打开原文并定位、高亮引文。纯本地检索，不调用模型。
- **标签来源**：标签会记录是手动添加、默认标签、网页自动提取还是 AI 生成；详情和列表里 AI 标签带 AI 徽标，鼠标悬停可看来源。重新生成摘要时只替换 AI 来源的标签，手动标签不会被覆盖。
- **合集**：把文章加入自定义合集/清单/阅读队列；左侧合集栏一键筛选和重命名，详情页可加入或移出，删除合集不会删除文章。Agent 可用 `reading_collections` 管理合集，检索支持 `collection:合集名`。
- **Agent 备份/恢复**：`reading_export` 把全部或按视图/ID 选中的文章导出成 JSON 或 Markdown 文件，返回路径与 sha256，不把整个备份塞进模型上下文；JSON 备份同时包含视图、合集和 RSS 订阅源。`reading_import` 从数据目录的 `imports/` 或 `exports/` 恢复 JSON 备份，重复项跳过并报告错误。
- **本地一键备份**：顶栏“备份”把当前阅读箱写入数据目录 `exports/`，返回备份路径、篇数与 sha256；“恢复备份”列出 `exports/*.json`，可直接恢复、下载或删除；“完整备份”导出含 `bundle.json`、原文、本地图片和历史原文快照的 ZIP，可在另一台机器导入恢复。备份会保留阅读天数、AI 译文、订阅关键词过滤和自动整理规则等本机状态。
- **自动每日备份**：设置 `DSH_READING_INBOX_AUTO_BACKUP_DAYS` 后，启动时每天自动在 `exports/auto-backup-<日期>.json` 生成一次快照，并按 `DSH_READING_INBOX_AUTO_BACKUP_KEEP` 保留最近几份。
- **归档完整性**：首次抓取的 `original.html` 不可变；重新抓取会把旧快照存进 `originals/` 并记入 `meta.originalVersions`。详情页会列出当前和历次归档原文的下载入口，便于核对改动。`reading_repair` 可检查缺失的本地图片，按记录的源地址重新下载，并把剩余远程图片本地化；`dryRun` 只报告不写入。
- **回收站**：删除文章会先移入回收站，可以随时恢复；只有“彻底删除”或“清空回收站”才会移除文件。设置 `DSH_READING_INBOX_TRASH_RETENTION_DAYS` 后，启动时会自动清理超过保留天数的条目。回收站内容不参与检索、合集计数和备份导出。
- **批量操作**：列表进入“批量”模式后可多选文章或一键全选，一次修改状态、置顶状态、加标签或移除标签、加入或移出合集、导出选中文章或移入回收站；Agent 可用 `reading_bulk` 完成同样的批量更新/删除。
- **RSS/Atom 订阅导入**：点“RSS”粘贴订阅地址，即可把最新条目导入阅读箱；条目默认先保存标题、摘要、作者、日期和来源，详情页再按需抓取完整正文；也可开启“自动抓取正文”，让新条目直接保存全文。重复 URL 自动跳过。
- **RSS 订阅管理**：导入时可直接粘贴订阅地址或博客页面（自动发现 RSS/Atom/JSON Feed 链接），支持 RSS 2.0、Atom 和 JSON Feed，订阅保存在 `feeds.json`，左侧显示每个订阅的未读数/总数、「已读」一键清零、「全文」开关、重命名入口，有过滤规则时显示「过滤」标记，并可在过滤对话框设置每订阅自动刷新间隔，列表上方可按订阅源筛选，可一键刷新全部或单个订阅；开启「全文」后，该订阅每次刷新会自动抓取新条目和该订阅下仍是占位的正文（每次最多 10 篇，其余留到下次刷新），失败条目保留占位，也可用“抓取正文”重试；自动抓取会拒绝明显短于订阅摘要的页面，避免付费墙或脚本壳覆盖摘要。“抓取正文”也可把书签/RSS 占位文章批量补全为完整正文；退订只删除订阅，已导入文章保留。支持导入/导出 OPML 订阅列表（OPML category 会保留为订阅标签；OPML 不包含「全文」开关），Markdown 导入会读取 YAML frontmatter 的 title/tags/url，也可设置 `DSH_READING_INBOX_REFRESH_FEEDS_MINUTES` 定时刷新；Agent 可用 `reading_feeds` 查看、刷新、开关自动正文、设置关键词过滤、一键全部标为已读和退订。
- **订阅关键词过滤**：订阅 chip 的“过滤”可按标题/摘要设置包含或排除关键词，刷新时跳过不匹配条目；留空包含表示全部，排除优先。
- **标签管理**：标签筛选中可直接重命名或删除标签，重命名会合并到已有标签并同步所有文章、检索索引和来源记录；标签输入框会根据现有标签自动补全；Agent 可用 `reading_tags` 查看/重命名/删除标签。
- **自动整理规则**：顶栏“规则”面板可新建/编辑/启停/删除关键词规则，按标题/URL/站点/正文匹配（any/all），自动加标签、设置状态、置顶或加入合集；支持预览匹配数量和把当前规则应用到现有文章。规则保存在 `rules.json`，对新剪藏默认生效，Agent 也可用 `reading_rules` 管理。
- **链接健康检查**：Agent 可用 `reading_links` 批量检查已保存文章的 URL 状态，找出 404/410/超时等失效链接，提前发现链接腐烂；统计面板的“检查链接”按钮可一键检查最近 100 篇，并列出异常链接和状态码。
- **证据问答**在「查原文 / 问答」中默认查本机段落。只有选择「AI 回答」或调用 `reading_answer` 才让 DSH 默认模型按证据生成回答。
- **列表排序**：支持按最新收藏、最早收藏、发布时间、标题、字数或阅读进度排序；Agent 的 `reading_list` / `reading_search` 也支持 `sort` 参数。
- **阅读概览**：顶栏统计条显示总字数、批注数和今日阅读目标进度；统计面板有今日目标进度条；`reading_stats` 工具可向 Agent 返回篇数、字数、批注、文章笔记数、合集、标签和主要来源。
- **阅读周报**：统计面板按 7/14/30 天生成新增收藏、字数、读完文章、文章笔记、活跃天数和常用标签/来源，可一键复制 Markdown；纯本地计算，Agent 可用 `reading_report`。
- **浏览器书签工具**可预填链接或选区，确认并点保存才会抓取或写入。
- **浏览器扩展**复用 `extension/` 和现有 Manifest V3 权限。独立版用 Extension code 配对，支持工具栏、快捷键和右键选区，PDF 与链接请手动粘贴。DSH 模式保留宿主认证及链接预填。`npm run package:extension` 仅在 `dist/` 打包。
- **阅读器设置**：详情页可调字号（A−/A/A+）、行距和阅读主题（跟随系统/浅色/护眼/深色），顶栏主题按钮可全局循环切换；设置保存在浏览器 localStorage，下次打开继续生效。
- **文章目录**：长文详情自动生成 H1–H3 目录，点击条目跳到对应小节。
- **文内查找**：详情页输入关键词即可在当前文章中高亮所有命中并显示命中数，自动滚动到第一处。
- **打印文章**：详情页“打印”按阅读版式输出干净正文，自动隐藏导航、标签、批注和侧栏。
- **原文 HTML 下载**：详情页可直接下载该条目的 `original.html` 存档（作为附件，不在页面内渲染），适合长期本地归档。
- **数据完整性审计**：`reading_audit` 检查缺失正文/原文、原文哈希、批注计数、孤儿目录和回收站目录；数据迁移前后可先跑一次。
- **阅读箱界面**：未读 / 在读 / 已读 / 归档，搜索、标签筛选、合集筛选、批量操作、排序、置顶、列表分页加载、回收站、RSS 导入、书签工具、阅读器设置、文章目录、详情阅读、上一篇/下一篇、图片灯箱、相关阅读推荐、复制链接、复制 Markdown、导出 Markdown；列表与详情显示字数和预计阅读时间，详情顶部有随滚动更新的阅读进度条。
- **首页阅读仪表盘**：未选中文章时显示今日阅读目标进度环、收藏/未读/在读/批注统计和“继续阅读”卡片；可直接粘贴文本、查原文/问答或导入书签和备份。[查看 UI 前后对比](docs/ui-before-after.png)。
- **划线与批注**：选中正文文字即可高亮（黄 / 绿 / 蓝 / 红），写笔记；批注按“引文 + 前后文”锚定，文章重新抓取后自动重定位，失败会标为失效而不是错贴。导出 Markdown 时带上有效批注。选区工具条的“复制引用”会生成“引文 + 标题/来源 + 原文 URL + 阅读箱深链”，可直接粘进笔记或文档。
- **文章笔记**：详情页“我的笔记”可写最多 2 万字的整篇笔记，保存后进入全文检索，并随 Markdown/EPUB 导出和备份一起保留；Agent 可用 `reading_note` 保存或清空。
- **编辑手动笔记正文**：由“粘贴文本”或 `reading_save_text` 保存的笔记，可在详情页点“编辑正文”直接修改 Markdown 并原地保存；保留原 ID、标签、合集和“我的笔记”，摘要、字数、原文存档与全文索引同步更新，网页剪藏的原文存档不受影响。
- **全局高亮库**：顶栏“高亮”汇总所有文章的批注，支持搜索引文/笔记、按颜色筛选，点击直接打开对应文章并定位到高亮；可把当前筛选结果导出为 Markdown。
- **每日高亮回顾**：高亮面板里的“今日回顾”每天挑最多 5 条旧高亮重新展示，优先从未回顾或很久没回顾的条目；点“已掌握”记录回顾次数，点“跳过”看下一条，点“打开原文”回到出处。纯本地，不调用模型。
- **阅读统计**：顶栏“统计”展示各状态文章数、总字数、批注/合集/回收站数量、最近 14 天收藏活动（点柱子按日期筛选），以及常用标签和来源站点，点标签或站点可直接筛选列表；同时显示今日已读 X / `DSH_READING_INBOX_DAILY_GOAL` 篇和连续阅读天数。
- **全文检索**：中文按单字 + 二元组切分，英文按词切分；标题、标签和批注权重更高，正文、批注引文/笔记和 AI 译文都能搜到；搜索结果里的命中词会高亮。纯本地，不调用模型。
- **快速启动的检索缓存**：`search-index.json` 持久化 MiniSearch 倒排索引，启动时只重建新增/修改的文章；实测 3,000 篇冷启动从约 9 秒降到约 0.4 秒。缓存损坏会自动重建；`index.json` 损坏时会从 `clips/*/meta.json` 恢复文章列表，而不是显示空库。
- **检索语法与保存视图**：支持 `tag:security`、`is:unread`、`is:pinned`、`is:bookmark`、`collection:阅读清单`、`site:example.com`、`feed:订阅名`、`title:关键词`、`author:作者`、`date:2026-12-01`、`after:2026-01-01`、`before:2026-12-31`、`has:highlight`、`has:note`（批注或文章笔记）、`has:image`；结果带命中 snippet；常用查询可存成视图并重命名，Agent 可先调用 `reading_views` 查看名称，再把 `view` 传给 `reading_search` / `reading_list` 复用。
- **Agent 工具**：`reading_clip`、`reading_save_text`、`reading_search`、`reading_list`、`reading_views`、`reading_tags`、`reading_stats`、`reading_report`、`reading_note`、`reading_audit`、`reading_collections`、`reading_export`、`reading_import`、`reading_import_feed`、`reading_feeds`、`reading_repair`、`reading_read`、`reading_update`、`reading_bulk`、`reading_trash`、`reading_highlight`、`reading_enrich`、`reading_translate`、`reading_digest`、`reading_rules`、`reading_links`、`reading_answer`。
- **斜杠命令**：`/inbox <url> [tag1,tag2]`，不离开对话就能收藏。
- **中文网页友好**：自动识别 GBK / GB2312 / UTF-8 / Big5 编码，避免乱码。
- **安全默认**：只允许 http/https；逐跳校验重定向；DNS 解析结果在连接时再校验一次（防 DNS rebinding）；拒绝本机/内网/云元数据地址；5 MB、20 秒、5 次重定向的硬上限。浏览器渲染默认关闭，只有勾选“浏览器渲染”或设置 `DSH_READING_INBOX_BROWSER_FALLBACK=1` 才启动本机浏览器；渲染请求也经过同一套私网校验。
- **本地优先**。无需账号，无遥测。基础检索不请求模型。联网和模型使用范围见下文。
- **可导出**：带 YAML frontmatter 的 Markdown，直接放进 Obsidian / Logseq / 任何笔记库。

## 安装 DSH 插件

支持 **DSH 0.2.x 和 0.3.x（0.3.0 候选版从 rc.3 起）**，不含 0.4 的预发布版或正式版。需要 **Node.js >= 22.12**。DSH 0.2.2 自身要求 Node.js >= 24.9，DSH 0.3 要求 Node.js >= 24.22.3，实际以 DSH 的运行时为准。

从 npm 安装：

```sh
dsh plugin --profile web add dsh-reading-inbox@0.153.0
```

> pnpm 的 supply-chain 策略会等新版本发布一段时间才默认采用它。刚发布后如果装到上一版，可显式指定版本：`dsh plugin --profile web add dsh-reading-inbox@0.153.0`。

直接从 GitHub 安装：

```sh
dsh plugin --profile web add github:Bit0620/dsh-reading-inbox
```

本地开发：

```sh
dsh plugin --profile web add file:C:/path/to/dsh-reading-inbox
```

安装后重启 `dsh web`。侧栏会出现 **阅读箱**；也可以在对话里用 `/inbox`。

> DSH Desktop 的 profile 由桌面应用管理；如果命令行安装后侧栏没有出现，请用桌面应用的 **Plugins → Add plugin** 安装 `dsh-reading-inbox`，或在应用使用的 profile 里安装。

## 用法

### 在阅读箱里

1. 把网页链接粘贴到顶部的输入框，回车；没有链接的内容用“粘贴文本”保存。
2. 顶部“导出”下载全部 JSON，“EPUB”导出可阅读的电子书，“备份”在数据目录 `exports/` 生成本地备份；“导入”可以恢复之前导出的 JSON，也可以直接选择浏览器导出的 HTML 书签文件或一次选择多个 `.md` 文件。左侧点击文章开始阅读；右侧可以标记已读、归档、复制链接、导出 Markdown、下载原始 HTML、编辑标签。
3. 选中正文文字，会浮出高亮工具栏：选颜色、写批注（可选），点“保存高亮”。
4. 搜索框支持标题、正文、标签、来源、合集、批注引文和笔记；输入即搜。也可以用 `tag:`、`is:`、`collection:`、`site:`、`after:`、`has:highlight`、`has:note` 组合查询；搜索框下方可切换排序方式。
5. 搜索框下方可以把当前查询存成“视图”，下次点一下就能回到同一组筛选，✎ 可重命名视图。
6. 左侧“＋ 合集”新建清单；打开文章后，在详情页底部把文章加入合集，点合集名即可只看该合集，✎ 重命名，× 只会删除合集不会删除文章。
7. 点标签可以按标签筛选；筛选栏右侧可重命名或删除该标签，重命名会合并到已有标签；点正文里的高亮或批注列表里的“定位”可以回到原文。
8. 详情页点“AI 摘要”生成摘要和自动标签；再次点击可重新生成并替换上一轮的自动标签，手动标签会保留。
9. 阅读时不用手动保存进度：滚动停止约 1 秒后会记录位置，下次打开自动回到上次阅读处；列表里的百分比和进度条可以快速找到读了一半的文章。
10. 标签会显示来源：AI 生成的标签带“AI”徽标，手动、默认和自动提取的标签可在悬停提示里区分；再次生成摘要只会替换 AI 标签。
11. 详情页“删除”会把文章移入回收站；顶栏“回收站”里可以恢复文章，或彻底删除、清空回收站。删除不会影响原文快照和批注，恢复后两者都会回来。
12. 顶栏“批量”进入多选模式：勾选多篇文章或一键全选后，可以统一改状态、加标签、加入或移出合集，或一次移入回收站；按 Esc 退出批量模式。
13. 顶栏“RSS”输入 RSS/Atom 订阅地址，会把最新条目导入阅读箱并保存订阅；左侧订阅源 chip 可单独刷新，chip 上的“全文”可开启该订阅自动抓取正文，旁边“刷新订阅”刷新全部，× 退订但保留已导入文章；“导入”也接受 `.opml`，订阅栏的“OPML”可导出订阅列表。
14. 顶栏「书签」可把当前网址或选区预填到阅读箱。检查内容后点保存。
15. 详情页“阅读设置”可调整字号 A−/A/A+、行距、正文字体（系统/宋体/黑体/楷体）、页宽、段距和首行缩进；设置会保存在当前浏览器。
16. 文章包含多个标题时会自动生成“目录”，点击条目跳转到对应小节。
17. 详情页“文内查找”输入关键词会高亮当前文章中的所有命中，并显示命中数量。
18. 详情页“原始 HTML”可下载该条目的原文存档文件；下载内容不会在页面内渲染。
19. 详情页“打印”使用阅读版式打印当前正文，自动隐藏导航、标签、批注和侧栏。
20. 详情页“听文章”用系统语音朗读正文，当前段落会高亮；可暂停/继续、切到上一句或下一句、调语速和音色；停止后再次开始会从上次听到的句子继续。
21. 粘贴链接后，条目会先以“待抓取”占位出现在列表，正文在后台抓取；抓取成功后详情自动刷新，失败则显示原因并保留“抓取正文”重试按钮。
22. 顶栏“今日”会从待读文章里挑 5 篇，优先较早收藏、短篇和读到一半的文章；点“换一批”换一组，点条目直接打开。
23. 第一次打开且阅读箱为空时会显示“欢迎使用阅读箱”引导，可加载示例文章、打开书签工具或导入旧收藏；之后可点顶栏“引导”重新打开。
24. 导入 Pocket CSV、Instapaper CSV 或 Wallabag JSON 时，会保留标题、URL、标签、收藏时间和归档状态，先存为占位条目，再按需抓正文。
25. 浏览器扩展的两种连接方式及断线恢复见[配对说明](docs/local-guide.md)。
26. 不在输入框时按 `?` 打开快捷键帮助；`/` 搜索、`j`/`k` 切换文章、`m` 已读/未读、`a` 归档、`p` 置顶、`t` 朗读/暂停，Esc 关闭面板或返回列表。输入框里的按键不会被当成快捷键。
27. 问 Agent “我收藏的文章里关于 X 是怎么说的”时，Agent 可以调用 `reading_evidence` 得到带出处和 Markdown 引用的原文段落；引用里的深链 `?open=<id>&quote=<引文>` 会打开阅读箱并定位高亮该句，批注命中的深链会直接定位到批注。
28. 顶栏“高亮”→“今日回顾”会每天挑最多 5 条旧高亮；点“已掌握”记一次回顾，点“跳过”换下一条，点“打开原文”回到出处。回顾记录保存在本地批注文件里。
29. 顶栏“Obsidian”会下载一个 `dsh-reading-inbox-obsidian.zip`；解压后把 `阅读箱/` 文件夹放进 Obsidian 库即可，文章带 frontmatter、批注和可用的本地图片相对路径。
30. 顶栏“统计”会显示今日已读篇数（目标由 `DSH_READING_INBOX_DAILY_GOAL` 设置，默认 3）和连续阅读天数；标记已读或读到 100% 会记入当天。
31. 遇到 SPA 或 JS 动态渲染页面提取不到正文时，勾选输入框旁的“浏览器渲染”再保存，会用本机 Chrome/Edge 渲染后再提取；需要自动回退可设置 `DSH_READING_INBOX_BROWSER_FALLBACK=1`。首次使用会启动本机浏览器；未安装时会提示用 `DSH_READING_INBOX_BROWSER_PATH` 指定 Chrome/Edge 路径。
32. 详情页“AI 翻译”会生成中文译文并保存到本机，按钮可在原文/译文之间切换；没有配置 DSH 默认模型时按钮不显示。
33. 顶栏“规则”可新建关键词规则，例如“标题含 AI 的新文章自动加标签 AI 并归档”；可以预览匹配数量或把当前规则应用到现有文章，也可以让 Agent 用 `reading_rules` 管理。
34. 粘贴 PDF 链接会抽取逐页文字并保存为 Markdown；扫描版或加密 PDF 可能抽不出文字，请保留源链接或使用专门的 PDF 工具。
35. 详情页标题下方会列出原文版本下载入口；重新抓取多次后，可下载旧快照核对内容变化。
36. 想检查收藏链接是否失效时，可以让 Agent 调用 `reading_links`；它会返回检查数、异常数和每个链接的状态。
37. 让 Agent 直接回答“我收藏里关于 X 怎么说”时，可用 `reading_answer` 返回基于证据的回答和引用深链；没有证据时会明确说明。
38. 订阅 chip 的“过滤”可以设置包含/排除关键词，刷新时只导入匹配条目；排除词优先于包含词。
39. 统计面板的“检查链接”会检查最近 100 篇的 URL 状态，并列出异常链接和状态码；同面板的“本周报告”生成本地 7 天阅读总结。
40. JSON/完整备份会保留阅读目标记录、AI 译文、订阅过滤条件、自动规则和历史原文快照，换机器恢复后仍可继续使用。

### 让 Agent 帮你

```text
把 https://example.com/article 收藏到阅读箱，标签：架构, 阅读
```

```text
搜索我收藏的关于 SSRF 的文章，读出关键段落
```

```text
我收藏的文章里，关于 SSRF 防护是怎么说的？给我原文引用
```

Agent 会调用 `reading_evidence` 返回带出处、Markdown 引用和深链的原文段落，而不是凭记忆回答。

```text
把刚才那篇标记为已读，再加一个标签：security
```

模型会调用 `reading_clip`、`reading_search`、`reading_read`、`reading_update`、`reading_highlight`、`reading_enrich`、`reading_translate`、`reading_digest`、`reading_rules`、`reading_links`、`reading_answer`。系统提示里已经写了这些工具的使用时机。

### 斜杠命令

```text
/inbox https://example.com/article 架构, 阅读
```

命令只把结果文本显示在界面里，不会把整篇文章塞进模型上下文。

## 工具

| 工具 | 作用 |
| --- | --- |
| `reading_clip` | 抓取 URL，提取正文，保存 Markdown + 原文 HTML，写入索引。重复 URL 默认返回已有条目；`force: true` 重新抓取；`assets: 'local'` 下载正文图片；`render: 'browser'` 用本机 Chrome/Edge 渲染 SPA/反爬页，`render: 'auto'` 普通抓取失败后再回退。 |
| `reading_search` | 全文搜索，支持 `tag:` / `is:` / `collection:` / `site:` / `title:` / `author:` / `after:` / `before:` / `has:highlight` / `has:note` 查询语法、状态/标签/合集过滤、`sort` 排序和分页；也会搜索批注引文和笔记。可传 `view` 复用保存视图，返回元数据 + 命中 snippet，不返回全文。 |
| `reading_list` | 按时间列出，支持状态/标签/合集过滤、`sort` 排序（recent/oldest/title/words/progress/published）和 `view` 保存视图。 |
| `reading_views` | 列出保存的检索视图（名称、查询、id），供 Agent 选择后再传给 `reading_search` / `reading_list`。 |
| `reading_tags` | 管理标签：`list` 查看计数，`rename` 传 `from`/`to` 全局重命名（自动合并已有标签），`delete` 传 `tag` 从所有文章移除。 |
| `reading_stats` | 汇总阅读箱：各状态篇数、总字数、批注数、文章笔记数、合集数、回收站数、热门标签和主要来源。 |
| `reading_report` | 生成本地阅读周报（默认 7 天，可传 `days` 1–90）：新增收藏、字数、读完文章、活跃天数、常用标签/来源，不调用 AI。 |
| `reading_note` | 保存或清空文章级笔记（最多 2 万字；传空字符串清空）；笔记进入全文检索并随导出保留。 |
| `reading_audit` | 检查数据目录完整性：缺失正文/原文、原文哈希不一致、批注计数不一致、孤儿 clip 目录、缺失回收站目录。 |
| `reading_collections` | 管理合集（自定义清单）：`list` / `create` / `update` / `delete` / `add` / `remove`；`add`、`remove` 传合集 id 和 clip id。删除合集只移除归属，不删除文章。 |
| `reading_export` | 备份导出到数据目录 `exports/`：`format` 为 `json` / `markdown`，可用 `ids` 或 `view` 选择子集，JSON 可含原文快照。返回路径、字节数、sha256，不返回全文。 |
| `reading_import` | 从数据目录 `exports/` 或 `imports/` 的 JSON 备份导入；重复 URL/ID 跳过，按条报告错误和导入计数。 |
| `reading_import_feed` | 导入 RSS/Atom 订阅的最新条目，保存为占位文章（标题、摘要、作者、日期和来源）；最多 100 条，重复 URL 跳过；传 `fullText: true` 可在导入时抓取全文，并让该订阅以后自动抓正文（每次刷新最多 10 篇）。 |
| `reading_feeds` | 管理已保存的订阅源：`list` 查看，`refresh` 刷新单个（传 `id`）或全部，`update` 修改标题、开启/关闭订阅级自动抓取正文、设置包含/排除关键词或自动刷新间隔（传 `id`，可带 `title`、`fullText`、`refreshMinutes`、`includeKeywords`、`excludeKeywords`），`markRead` 把该订阅的未读文章全部标为已读（传 `id`），`remove` 退订（已导入文章保留）。 |
| `reading_repair` | 检查并修复离线图片：缺失的本地图片按记录的源 URL 重新下载，剩余远程图片本地化；`dryRun: true` 只报告不写。 |
| `reading_read` | 按 id 读取 Markdown 切片；用 `offset` / `nextOffset` 翻长文，`hasMore` 判断是否读完；同时返回该文章的批注列表（`annotations`）和文章笔记（`note`），避免 Agent 再单独调用 `reading_highlight list`。 |
| `reading_update` | 修改阅读状态、标签或置顶状态。状态：`unread` / `reading` / `read` / `archived`；传入的标签会记为手动来源，`pinned` 控制置顶。 |
| `reading_bulk` | 批量操作：`update` 一次修改多篇的状态、加/减标签或加入/移出合集；`trash` 一次把多篇移入回收站（可恢复）。`ids` 最多 200 个。 |
| `reading_trash` | 管理回收站：`list` 查看，`delete` 把文章移入回收站（可恢复），`restore` 恢复，`purge` 彻底删除单篇，`empty` 清空回收站。 |
| `reading_highlight` | 对文章做划线/批注：`action` 为 `create` / `list` / `update` / `delete`；`create` 传原文里的 `quote`（纯文本或 Markdown，服务端会去掉格式；也可传 `startOffset`/`endOffset`），可选 `note` 和 `color`。 |
| `reading_enrich` | 用 DSH 默认模型为文章生成中文摘要和自动标签，写回 `meta.json` 并重建检索索引；需要 profile 已配置默认模型。 |
| `reading_translate` | 用 DSH 默认模型把文章翻译成中文 Markdown，缓存到 `translation.md`；需要 profile 已配置默认模型。 |
| `reading_rules` | 管理自动整理规则：关键词匹配标题/URL/站点/正文，自动加标签、设置状态、置顶或加入合集；支持预览匹配和应用到现有文章。 |
| `reading_links` | 批量检查已保存文章 URL 的 HTTP 状态，返回异常/失效链接清单。 |
| `reading_answer` | 检索证据后让 DSH 默认模型基于证据回答，返回引用深链。 |
| `reading_digest` | 用 DSH 默认模型为未读文章或指定 `ids` 生成中文阅读简报（Markdown），单次最多 20 篇。 |
| `reading_save_text` | 把粘贴的正文 / Markdown / HTML 保存成 clip；没有可抓取 URL 的登录页、付费墙、选中文字用它。`text` / `markdown` / `html` 至少一个。 |

## 配置 DSH 插件

在启动 DSH 的 shell 或 profile 的 `.env` 里设置，然后重启。

| 变量 | 默认值 | 含义 |
| --- | --- | --- |
| `DSH_READING_INBOX_DIR` | `~/.dsh/reading-inbox` | 数据目录；旧 `~/.dsh-reading-inbox` 在新目录还没有数据时自动兼容 |
| `DSH_READING_INBOX_TIMEOUT_MS` | `20000` | 单次抓取超时 |
| `DSH_READING_INBOX_MAX_BYTES` | `5242880` | 单页最大字节数（5 MB） |
| `DSH_READING_INBOX_MAX_MARKDOWN_CHARS` | `400000` | 单篇 Markdown 最大字符数，超出截断并标记 |
| `DSH_READING_INBOX_BACKUP_MAX_BYTES` | `104857600` | JSON 备份创建/恢复的单文件上限（100 MB）；超过请按视图或选中文章分批导出 |
| `DSH_READING_INBOX_PDF_MAX_PAGES` | `200` | PDF 剪藏最多抽取的页数 |
| `DSH_READING_INBOX_MAX_REDIRECTS` | `5` | 最大重定向次数 |
| `DSH_READING_INBOX_ASSETS` | `remote` | 设为 `local` 时默认下载正文图片到 clip 的 `assets/`；也可以单次用 `reading_clip` 的 `assets` 参数或界面“本地图片”勾选 |
| `DSH_READING_INBOX_ASSET_MAX_BYTES` | `5242880` | 单张图片最大字节数 |
| `DSH_READING_INBOX_ASSET_MAX_COUNT` | `50` | 单篇最多本地化图片数 |
| `DSH_READING_INBOX_IMAGE_REFERER` | `on` | 图片下载的 Referer 策略；设为 `off` 可完全关闭（隐私优先）。默认同源发送完整文章 URL，第三方只发送站点 origin |
| `DSH_READING_INBOX_AI_MAX_CHARS` | `12000` | AI 摘要最多送入模型的正文字符数 |
| `DSH_READING_INBOX_DAILY_GOAL` | `3` | 统计面板的每日阅读目标篇数 |
| `DSH_READING_INBOX_ALLOW_PRIVATE` | `0` | 设为 `1` 才允许抓取本机/内网；只用于本地测试 |
| `DSH_READING_INBOX_USER_AGENT` | `dsh-reading-inbox/0.42 ...` | 抓取时的 User-Agent |
| `DSH_READING_INBOX_PROXY` | 读 `HTTPS_PROXY` / `HTTP_PROXY` | HTTP 代理地址，例如 `http://127.0.0.1:7890`；普通抓取和浏览器渲染都使用它；走代理时目标由代理解析 |
| `DSH_READING_INBOX_BLOCK_FAKE_IP` | `0` | 设为 `1` 时拒绝 Clash/Mihomo TUN 的 `198.18.0.0/15` fake-IP；更严格，但会让 fake-IP 环境无法剪藏 |
| `DSH_READING_INBOX_DEFAULT_TAGS` | 空 | 默认标签，逗号分隔；用户没给标签时生效 |
| `DSH_READING_INBOX_AUTO_BACKUP_DAYS` | `0` | 设为 `1` 时启动时每天自动备份一次到 `exports/auto-backup-<日期>.json`；0 关闭 |
| `DSH_READING_INBOX_AUTO_BACKUP_KEEP` | `7` | 自动备份保留份数 |
| `DSH_READING_INBOX_REFRESH_FEEDS_MINUTES` | `0` | 设为正整数时，按该分钟间隔自动刷新全部 RSS 订阅；0 关闭 |
| `DSH_READING_INBOX_TRASH_RETENTION_DAYS` | `0` | 回收站保留天数；大于 0 时启动自动清理超期条目，0 关闭 |
| `DSH_READING_INBOX_BROWSER_FALLBACK` | `0` | 设为 `1`/`auto` 时，普通抓取遇到 401/403/405/429/503 或无正文时自动用本机 Chrome/Edge 重试；0 关闭 |
| `DSH_READING_INBOX_BROWSER_PATH` | 空 | Chrome/Edge 可执行文件路径；留空时依次尝试 Chrome、Edge |
| `DSH_READING_INBOX_BROWSER_CHANNEL` | 空 | `chrome` 或 `edge`，限定使用哪个已安装浏览器 |
| `DSH_READING_INBOX_BROWSER_TIMEOUT_MS` | `30000` | 浏览器导航超时 |
| `DSH_READING_INBOX_BROWSER_LAUNCH_TIMEOUT_MS` | `15000` | 启动浏览器超时 |
| `DSH_READING_INBOX_BROWSER_SETTLE_MS` | `800` | 页面加载后等待动态渲染的毫秒数 |

## DSH 插件的数据目录

```text
~/.dsh/reading-inbox/
├── index.json                  # 元数据索引；损坏时从 clips/*/meta.json 重建
├── search-index.json           # 可删除的检索缓存；首次启动自动生成
├── views.json                  # 保存的检索视图
├── collections.json            # 合集定义
├── feeds.json                  # RSS/Atom 订阅源
├── trash.json                  # 回收站条目
├── trash/                      # 回收站里的文章目录（可恢复）
├── exports/                    # reading_export 生成的备份
├── imports/                    # 放置要恢复的 JSON 备份
└── clips/
    └── <id>/
        ├── article.md          # 干净正文（Markdown）
        ├── original.html       # 最新原始 HTML 快照（只存档，不渲染）
        ├── originals/          # 重新抓取前的历史原文快照
        ├── assets/             # 可选：本地化后的正文图片
        ├── annotations.json    # 划线/批注（首次批注时生成）
        └── meta.json           # 标题、URL、作者、日期、标签及来源、状态、批注数、AI 摘要、阅读进度、书签占位标记、所属合集、原文哈希与版本
```

`index.json` 是文章元数据索引，`search-index.json` 只是可再生的检索缓存（删除后下次启动会自动重建）。可以直接备份整个目录，或只同步 `clips/` 和 `index.json`；只同步这两项也能恢复。

新安装默认使用 `~/.dsh/reading-inbox`。只要新目录还没有数据（没有 `index.json` 也没有 `clips/`），而旧的 `~/.dsh-reading-inbox` 有数据，插件就会继续使用旧目录。两个目录都有数据时优先使用新目录，并在顶栏提示一次；想明确选择哪一个，设置 `DSH_READING_INBOX_DIR`。主动迁移时，把旧目录的内容合并到 `~/.dsh/reading-inbox` 即可。

## 安全与边界

- **回环限制**。独立版绑定 `127.0.0.1`，私有读写和附件要求有效的专用码。DSH 插件沿用宿主认证与回环校验。
- **DSH 主机准入**：路由声明 `auth: 'required'`，并兼容 DSH 0.2.2 的 `connection.requestRejection` 与 0.2.3 的 `connection.admit`；主机拒绝的请求不会进入插件路由。
- **SSRF 防护**：每一跳重定向都重新解析并校验目标；连接时的 DNS 结果会再校验一次，防止校验与连接之间被 DNS rebinding 换地址；拒绝 loopback、私有网段、CGNAT、link-local、组播、云元数据地址。
- **Clash/Mihomo TUN 例外**：`198.18.0.0/15` fake-IP 在 DSH 插件中默认放行，独立版严格拒绝，否则大量中文网络环境下无法剪藏。fake-IP 模式下，本地预检只能看到假地址，无法得知真实目的地，此时 SSRF 防护依赖代理的路由规则；需要严格拦截时设置 `DSH_READING_INBOX_BLOCK_FAKE_IP=1`。使用 HTTP 代理时同理，目标由代理解析，请使用可信代理。
- **有界抓取**：5 MB、20 秒、5 次重定向的硬上限；超限直接失败，不会无限下载。
- **不渲染原始 HTML**：`original.html` 只作为存档；界面渲染的是 Turndown 生成的 Markdown，再经过 `sanitize-html` 白名单。
- **保护凭据**。只在相应的网页或扩展输入终端连接码。请勿分享终端、配对码、原始 HTML 或带私密选区的链接。
- **可选模型**。DSH 问答发送问题和匹配段落，摘要、翻译、简报会发送相应的文章信息。Agent 工具返回的数据可能进入模型上下文。独立版不调用模型。
- **网络边界**。不收集使用统计。剪藏网址、远程资源、订阅、链接检查等功能会访问对应站点，朗读依赖系统或浏览器语音服务。
- **版权**：只保存你个人阅读所需的副本；不要用插件批量转发或再分发受版权保护的内容。

## 验证（源码仓库）

以下命令需要在源码仓库里运行；npm 包只包含运行时文件，不含测试和开发脚本。

```sh
npm install
npm test
npm run verify
```

`npm run verify` 会启动一个本地测试页，走完“抓取 → 提取 → 索引 → 搜索 → 读取 → 批注 → 导出”整条链路，并输出机器可读的 JSON。

`npm run bench:hasnote` 对比 `has:note` 的两条实现路径：旧版逐篇读取并解析 `annotations.json`，新版直接读索引里的 `annotationNoteCount`。默认 2000 篇、每 10 篇一条批注笔记，可传参改规模：`node bench/hasnote.mjs 5000 10`。

仅对测试资料使用以下开发服务。它没有独立版的连接码校验，正式使用请运行 `npm start`。

```sh
npm run seed     # 写入 4 篇演示文章到 .dev-inbox
npm run dev      # http://127.0.0.1:4173/dsh-reading-inbox/
```

在真实 DSH 里验证的步骤见 [VERIFY.md](VERIFY.md)。

## 开发

```sh
npm run build:client   # 重新构建 client/client.js（esbuild）
npm test               # 离线回归，浏览器与扩展的可选开关见 docs/local-verification.md
npm run package:local  # Windows 便携 ZIP 与离线 npm 包
npm run verify:local -- --browser --demo  # 隔离安装、浏览器验收、生成 30 秒演示
npm run verify         # 端到端自检
npm run demo:gif       # 重新生成 docs/demo.gif
npm run store:assets   # 重新生成扩展图标、商店截图和宣传图
npm run package:extension # 生成 dist/dsh-reading-inbox-extension-<version>.zip
```

代码结构：

- `index.js`：DSH 插件入口，注册工具、路由、命令、系统提示。
- `src/store.js`：剪藏、Markdown 落盘、索引、检索、状态管理。
- `src/markdown.js`：Readability + Turndown + sanitize-html。
- `src/fetch.js`：逐跳重定向、SSRF 校验、编码识别、字节上限。
- `src/routes.js`：回环限定的 HTTP 路由与 JSON API。
- `src/tools.js`：`reading_*` 工具。
- `web/`：阅读箱界面（原生 HTML/CSS/JS，无构建）。
- `src/client.js`：DSH 侧栏入口，用 iframe 装载 `web/`。

## 限制与 Roadmap

当前版本是 0.153.0，刻意不做大而全：

- [x] 检索索引持久化：`search-index.json` 只重建变更文章，启动加载缓存；`index.json` 损坏时从 `clips/*/meta.json` 自动恢复。
- [x] 扩展工具栏一键剪藏与 `Ctrl+Shift+Y` 快捷键；设置仍可从工具栏右键菜单进入。
- [x] 所有检索结果带阅读箱深链，`reading_answer` 引用带原句/小节；选区工具条可复制完整引用。
- [x] SPA / JS 渲染页 / 反爬页可选用本机 Chrome/Edge 渲染回退（`DSH_READING_INBOX_BROWSER_FALLBACK`、界面“浏览器渲染”或 `reading_clip render`）；登录墙仍建议用扩展或粘贴文本。
- [x] 浏览器渲染会校验 URL、重定向和子资源，并禁用 Worker、SharedWorker、WebSocket、WebRTC 和 WebTransport；它仍使用 Chromium 自身 DNS 解析，不提供普通抓取在 socket 层固定 DNS 结果的保证，高安全场景请保持关闭或使用可信代理。
- [x] 图片可下载到 `clips/<id>/assets/`，记录 provenance；仍不做整页 CSS/字体资源的完整离线镜像。
- [x] 中文站点正文适配（公众号/知乎/CSDN/掘金/简书容器）与懒加载图片（`data-*` / `srcset` / noscript / Referer）。
- [x] PDF 全文剪藏（逐页抽取文字并按页分节保存；扫描版/加密 PDF 仍需专用工具）。
- [x] 原文版本历史（详情页下载当前与 `originals/` 归档快照）。
- [x] 链接健康检查（`reading_links` 批量检测 URL 状态与异常链接）。
- [x] AI 证据问答（`reading_answer` 基于证据回答并返回引用深链）。
- [x] 订阅关键词过滤（每个订阅的包含/排除关键词）。
- [x] 统计面板一键检查链接（`/api/links/check`）。
- [x] 浏览器书签 HTML 导入（占位条目 + 详情页一键抓取）。
- [x] 可选浏览器扩展（Manifest V3，工具栏单击/快捷键保存当前页，右键链接或选中文字打开阅读箱；只接受本机地址）。
- [x] 本地备份/恢复已内置；跨设备同步暂不做，数据目录仍可直接复制。
- [x] AI 摘要与自动标签（可选，使用 DSH 默认模型）。
- [x] AI 翻译（可选，保留 Markdown 结构、分段翻译与本地译文缓存）。
- [x] 批量 AI 摘要（批量模式单次最多 20 篇，逐篇报告成功/失败）。
- [x] 列表分页加载（超过 100 篇时可继续加载，显示已加载/总数）。
- [x] 阅读活动图（统计面板显示最近 14 天收藏数量）。
- [x] 相关阅读推荐（按标签/来源/标题词相似度在详情页推荐，纯本地）。
- [x] 更多检索过滤（`is:bookmark` 找待抓取占位，`has:image` 找含图文章）。
- [x] JSON Feed 支持（RSS 2.0 / Atom / JSON Feed 统一导入）。
- [x] `date:` 精确日期检索（统计活动图点击柱子直接筛选当天收藏）。
- [x] 完整备份 ZIP（bundle.json + 原文 HTML + 本地图片，可跨目录导入；支持只导出选中文章）。
- [x] 图片灯箱（点击正文图片放大，Esc/点击背景关闭）。
- [x] CSV 导出（批量选中文章导出标题/URL/标签/状态/字数/进度）。
- [x] 批量 URL 导入（每行一个网址，最多 50 个，汇总成功/重复/失败）。
- [x] OPML 分类保留（category 写入订阅标签并随导出保留）。
- [x] Markdown frontmatter（导入时读取 title/tags/url）。
- [x] 阅读进度与续读（百分比 + 字符偏移 + 引文锚点，列表进度条）。
- [x] 听文章 TTS（系统语音、句子推进、段落高亮、暂停/切句/语速/音色、按文章续听）。
- [x] 剪藏先入箱（占位立即可见、后台抓取、失败原因与重试、重启后自动续抓）。
- [x] 今日回顾（待读池挑 5 篇，优先较早/短篇/在读，可换一批）。
- [x] 中文排版（字体/页宽/段距/首行缩进，随阅读设置保存在浏览器）。
- [x] 首启引导（空库三步引导 + 示例文章，可随时从顶栏重开）。
- [x] 旧收藏迁移（Pocket / Instapaper CSV、Wallabag JSON，保留标签、时间与归档状态）。
- [x] 键盘快捷键与无障碍（`?` 帮助、j/k 切换、m/a/p/t 操作、焦点回到正文、错误 `role="alert"`、减少动态效果）。
- [x] Agent 证据检索（`reading_evidence`：跨文章段落级排序、批注合并、字符预算、Markdown 引用与 `?open=` 深链；纯本地）。
- [x] 标签来源（手动 / 默认 / 自动提取 / AI），AI 标签单独标记并可安全重生成。
- [x] 保存视图可供 Agent 复用（`reading_views` + `view` 参数）。
- [x] 合集/清单（`reading_collections`、`collection:` 检索、左侧合集栏）。
- [x] Agent 文件式备份与恢复（`reading_export` / `reading_import`，JSON/Markdown，路径限定在数据目录）。
- [x] 不可变原文版本（`originals/` + `meta.originalVersions`）与缺失图片修复（`reading_repair`）。
- [x] 搜索结果命中词高亮；检索仍是本地 BM25 风格排序，不做语义检索。
- [x] 回收站（软删除 + 恢复 + 彻底删除/清空，界面与 `reading_trash` 工具）。
- [x] 批量操作（多选后批量改状态/加标签/加入合集/移入回收站，`reading_bulk` 工具）。
- [x] RSS/Atom 订阅导入与订阅管理（最新条目导入为占位文章、刷新全部/单个、退订保留文章）。
- [x] 订阅级自动抓取正文（订阅 chip 的「全文」开关，刷新时抓取新条目和剩余占位全文，每轮最多 10 篇，失败保留占位可重试）。
- [x] 批注和文章笔记进入全文检索（引文/笔记可搜索，支持 `has:note` 过滤）。
- [x] AI 译文进入全文检索（翻译后可搜索中文译文）。
- [x] 标签管理（全局重命名/合并、删除，`reading_tags` 工具与筛选栏入口）。
- [x] 自动整理规则（`reading_rules`：关键词匹配标题/URL/站点/正文，自动加标签、状态、置顶或合集）。
- [x] 标签输入自动补全（剪藏、粘贴文本、批量加/去标签与详情编辑共用现有标签）。
- [x] 列表排序（最新/最早/发布时间/标题/字数/阅读进度，Agent `sort` 参数）。
- [x] 阅读概览（顶栏字数/批注统计，`reading_stats` 工具汇总标签与来源）。
- [x] OPML 订阅导入/导出（配合 RSS 订阅管理迁移订阅列表）。
- [x] 浏览器书签工具预填链接或选区，确认后保存。
- [x] 阅读器设置（字号/行距/主题，localStorage 记忆）。
- [x] AI 阅读简报（统计面板按未读文章生成主题分组简报）。
- [x] 阅读导航（详情页上一篇/下一篇，按当前列表顺序）。
- [x] 重置阅读进度（详情页一键清零，阅读中状态回到未读）。
- [x] 批量置顶/取消置顶（批量栏选择后与应用一起提交）。
- [x] `reading_digest` Agent 工具（未读文章/指定 ID 的 AI 阅读简报）。
- [x] 文章目录（自动从 H1–H3 生成并跳转）。
- [x] 数据完整性审计（缺失文件、原文哈希、批注计数、孤儿目录，`reading_audit` 工具）。
- [x] 阅读进度自动更新状态（未读→在读→已读，归档保持归档）。
- [x] 文内查找（关键字高亮、命中计数与自动跳转）。
- [x] 原文 HTML 下载（附件形式，不在页面内渲染）。
- [x] 合集重命名（左侧合集栏 ✎ 入口）。
- [x] 本地一键备份（`exports/` 快照，返回路径与 sha256）。
- [x] 自动每日备份（启动时每天一次，可配置保留份数）。
- [x] 打印文章（阅读版式，隐藏导航/标签/批注/侧栏）。
- [x] 批量模式一键全选/取消全选。
- [x] 保存视图重命名（视图 chip 的 ✎）。
- [x] 批量移出合集（批量栏的“移出”按钮）。
- [x] Markdown 文件批量导入（多选 `.md`）。
- [x] JSON 备份包含 RSS 订阅源（导出/恢复）。
- [x] EPUB 导出（全部文章，带目录、来源链接和本地图片）。
- [x] 定时刷新 RSS 订阅（`DSH_READING_INBOX_REFRESH_FEEDS_MINUTES`）。
- [x] 批量抓取占位文章正文（书签/RSS 占位条目一键补全，单次最多 50 篇）。
- [x] 回收站自动清理（按保留天数在启动时清理超期条目）。
- [x] 订阅未读数（左侧订阅 chip 显示未读/总数）。
- [x] 阅读时间估算（列表和详情按 350 字/分钟显示预计阅读时间）。
- [x] 复制 Markdown（详情页一键复制标题和正文）。
- [x] 文章置顶（详情页置顶/取消置顶，置顶文章列表优先，随备份导入导出）。
- [x] `is:pinned` 检索语法（只列出置顶文章）。
- [x] 按订阅源筛选列表（列表上方“订阅”下拉，`feed:` 检索语法可保存为视图）。
- [x] RSS 自动发现（粘贴博客页面时从 `<link rel="alternate">` 找到订阅源）。
- [x] 备份管理面板（列出 `exports/*.json`，支持一键恢复、下载和删除）。
- [x] 批量导出选中文章（批量栏“导出”，支持 JSON / Markdown / CSV / EPUB / 完整 ZIP）。
- [x] 批量移除标签（批量栏“去标签”，一次从多篇移除指定标签）。
- [x] 全局高亮库（顶栏“高亮”跨文章浏览批注，支持搜索、按颜色筛选、点击定位和导出 Markdown）。
- [x] 每日高亮回顾（高亮面板每天挑最多 5 条旧高亮，优先未回顾/久未回顾；记录回顾次数，可跳过或打开原文）。
- [x] Obsidian 导出（每篇一个带 frontmatter/批注的 Markdown，图片附件与双链索引一起打包）。
- [x] 阅读统计面板（顶栏“统计”展示状态/字数/批注/合集/回收站、常用标签和来源站点，可点击筛选）。
- [x] 本周报告（统计面板生成最近 7/14/30 天新增/读完/文章笔记/活跃天数和常用标签/来源，可一键复制，纯本地，无需 AI）。
- [x] 阅读目标与连续阅读（统计面板显示今日已读/目标篇数和连续天数，目标由 `DSH_READING_INBOX_DAILY_GOAL` 配置）。

## 许可

MIT © 2026 Bit0620。见 [LICENSE](LICENSE)。
