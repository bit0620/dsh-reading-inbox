# 在真实 DSH 里验证 dsh-reading-inbox

这份清单给有 DSH 环境的机器用。目标：确认插件能装、能出现在侧栏、能剪藏、能被 Agent 调用。

## 0. 准备

- DSH **0.2.0 – 0.2.x**，Node.js >= 22.12（DSH 0.2.2 自身要求 >= 24.9）。
- 一个可写的 profile，例如 `web`。建议先用测试 profile，避免影响主环境：

```sh
dsh plugin --profile inbox-test add file:C:/path/to/dsh-reading-inbox
```

> 注意：`inbox-test` 是全新 profile 时只有 base，没有 `webServer`，插件会 pending。测试侧栏请用 web 模板创建 profile，或直接装进 `web`。

从 web 模板创建测试 profile：

```sh
dsh --profile inbox-web --from-default-profile web --dump-config
dsh plugin --profile inbox-web add file:C:/path/to/dsh-reading-inbox
```

## 1. 启动

```sh
dsh --profile inbox-web --no-open --port 4191
```

打开终端打印的 `http://127.0.0.1:4191/?token=...`。

## 2. 侧栏

- 左侧栏应出现 **阅读收件箱**。
- 点开后应看到顶部“粘贴网页链接”输入框、左侧列表、右侧空状态。
- 如果侧栏没有出现：
  - 看启动日志里 `dsh-reading-inbox` 是否 `pending` / `failed`；
  - 确认 profile 有 `webServer`（web 模板）；
  - 确认 `client/client.js` 存在（`npm run build:client`）。

## 3. 手动剪藏

1. 粘贴一个公开文章 URL，例如 `https://example.com/`。
2. 点“保存”。
3. 期望：右侧出现文章标题和正文；左侧列表出现条目；`~/.dsh-reading-inbox/clips/<id>/` 下有 `article.md`、`original.html`、`meta.json`。
4. 点“导出 Markdown”，应下载带 YAML frontmatter 的 `.md`。

如果 `example.com` 正文太短，换一篇真实文章。错误应显示在底部 toast，而不是空白。

### 3.1 高亮与批注

1. 在正文里选中一段文字，应浮出高亮工具栏。
2. 点一个颜色、写一条批注（可选），点“保存高亮”。
3. 期望：正文出现彩色高亮，右侧出现“批注”区块；`clips/<id>/annotations.json` 生成；详情头部显示批注数。
4. 点批注列表里的“定位”，应滚回原文高亮处。
5. 点“导出 Markdown”，下载文件里应出现 `## 批注` 和刚才的引文/笔记。
6. 直接访问 `http://127.0.0.1:4191/dsh-reading-inbox/api/items/<id>/annotations`，应返回 `{ ok: true, annotations: [...] }`。

### 3.2 检索语法与保存视图

1. 搜索框输入 `is:unread`，列表只应剩下未读文章。
2. 输入 `tag:测试` 或 `site:example.com`，应只返回对应文章；搜索结果卡片应显示命中片段（snippet）。
3. 点搜索框下方的“＋ 视图”，输入名称并保存；应出现视图 chip。
4. 清空搜索后点该 chip，搜索框应恢复保存的查询，列表回到同一组结果；点 chip 上的 × 可删除视图。
5. 给文章添加带笔记“独家批注词”的高亮，再搜“独家批注词”应命中该文章且 snippet 显示批注内容；`has:note` 只返回有笔记的文章，删除批注后应搜不到。

### 3.3 离线图片与 provenance

1. 勾选顶部“本地图片”，剪藏一篇带正文图片的文章（或先不勾选剪藏一篇，再对同一 URL 用 `reading_clip` 的 `force: true, assets: 'local'` 重新抓取）。
2. 期望：`clips/<id>/assets/` 下出现以内容哈希命名的图片，`article.md` 里的图片地址变成 `assets/<hash>.<ext>`。
3. 详情页里图片仍应正常显示；直接访问 `http://127.0.0.1:4191/dsh-reading-inbox/asset/<id>/<hash>.png` 应返回图片，非 `127.0.0.1` 来源应被 403 拒绝。
4. 打开 `clips/<id>/meta.json`，`assets` 应列出图片，`provenance` 应包含 `finalUrl`、`status`、`contentType`、`charset`、`bytes`、`extractor`。
5. 图片超过 `DSH_READING_INBOX_ASSET_MAX_BYTES`、或超过 `DSH_READING_INBOX_ASSET_MAX_COUNT` 时，不应整篇失败：图片被跳过并在 `provenance.warnings` 里记录。

### 3.4 粘贴文本、导入与导出

1. 点顶部“粘贴文本”，填标题和正文（不填 URL）后保存；左侧应出现来源为“手动保存”的条目，详情里不显示“打开原文”。
2. 点顶部“导出”，应下载 `dsh-reading-inbox.json`；换一个空数据目录后点“导入”选择该文件，文章、批注和视图应恢复。
3. 直接访问 `http://127.0.0.1:4191/dsh-reading-inbox/api/export?format=markdown`，应下载包含所有文章和批注的 Markdown。

### 3.5 AI 摘要与自动标签

1. 确认当前 DSH profile 已配置默认模型；打开一篇文章，详情页应出现“AI 摘要”按钮。
2. 点“AI 摘要”，按钮变为“生成中…”；完成后详情页出现 AI 摘要卡片，标签区出现自动标签。
3. 打开 `clips/<id>/meta.json`，应有 `ai.summary`、`ai.tags`、`ai.provider`、`ai.model`、`ai.generatedAt`。
4. 用自动标签搜索或 `tag:<自动标签>` 过滤，应能找到该文章；搜索摘要里的词也应命中。
5. 再点“重新摘要”，摘要更新，旧的自动标签被替换，手动标签保留。
6. 换一个没有默认模型的 profile：`/api/health` 的 `ai` 应为 `false`，详情页不显示“AI 摘要”，`reading_enrich` 应返回“AI 摘要不可用”。

### 3.6 阅读进度与续读

1. 打开一篇较长文章，滚动到大约一半，停止约 1 秒。
2. 左侧列表应出现百分比和进度条；`clips/<id>/meta.json` 的 `progress` 应有 `percent`、`offset`、`anchor`、`updatedAt`。
3. 切到别的文章再切回来，应自动回到刚才的位置附近，而不是文章顶部。
4. 刷新页面后重新打开同一篇，仍应回到该位置；直接访问 `/api/items/<id>` 应返回 `progress`。
5. 把同一篇重新剪藏（`reading_clip` + `force: true`）后打开，引文锚点仍能找到时复用位置，找不到时按百分比恢复。

### 3.7 标签来源

1. 手动加一个标签，详情和列表里该标签的悬停提示应为“标签来源：手动添加”。
2. 配置 `DSH_READING_INBOX_DEFAULT_TAGS=默认标签` 后剪藏新文章，默认标签应提示“默认标签”。
3. 不带标签剪藏一篇带 `meta keywords` 的页面，自动提取的标签应提示“自动提取”。
4. 点“AI 摘要”生成自动标签，AI 标签应带“AI”徽标；如果 AI 返回了同名的手动标签，该标签仍显示“手动添加”。
5. 再次“重新摘要”，只有 AI 来源的标签被替换，手动、默认和自动提取的标签保留。
6. 手动编辑一次标签后，所有保留的标签都应变为“手动添加”，之后再生成摘要也不会删除它们。

### 3.8 浏览器书签导入

1. 从 Chrome / Edge / Firefox / Safari 导出一个 HTML 书签文件（包含多个文件夹和链接）。
2. 点顶部“导入”，选择该 `.html` 文件。
3. 期望：toast 显示导入数量和跳过数量；左侧出现标题为书签名的条目，带“书签”标记；文件夹名和 `TAGS` 出现在标签里。
4. 打开一个书签条目，应看到“正文尚未抓取”的提示和“抓取正文”按钮；`meta.json` 应有 `bookmark: true`。
5. 点“抓取正文”，应抓取成功并从占位变为正常文章，提示和按钮消失，列表“书签”标记消失。
6. 再次导入同一个文件，应全部跳过（重复 URL）。
7. 导入一个普通 HTML（不是书签文件），应报“没有找到可导入的书签链接”。

### 3.9 合集

1. 点左侧“＋ 合集”，输入“本周必读”并新建；应出现带文章数的合集 chip。
2. 打开一篇文章，在详情页底部的合集下拉里选择“本周必读”，点“加入”；chip 计数加 1，详情出现合集标签。
3. 点左侧“本周必读”chip，列表应只显示该合集文章，并出现“合集：本周必读 清除”提示；点“清除”恢复全部。
4. 在详情里点合集标签上的 ×，应移出合集，计数减 1。
5. 搜索 `collection:本周必读`，应只返回该合集文章；`/api/items?collection=<id>` 同样只返回该合集。
6. 删除合集（chip 上的 ×）应提示确认；确认后合集消失，但文章仍在收件箱里。
7. 打开 `collections.json`，应能看到合集定义；`meta.json` 的 `collectionIds` 应记录文章归属。

### 3.10 Agent 备份与恢复

1. 对 Agent 说“把阅读收件箱备份成 JSON”；期望调用 `reading_export`，在数据目录 `exports/` 生成 `dsh-reading-inbox-<时间>.json`，返回路径、字节数和 sha256，并确认文件存在。
2. 传入 `view` 或 `ids` 再导出一次，备份里应只包含对应文章；`format: markdown` 应生成可读的 Markdown 文件。
3. 换一个数据目录启动，把备份复制到 `imports/`，对 Agent 说“从 imports/xxx.json 恢复”；期望 `reading_import` 返回导入/跳过计数，文章、批注、视图和合集都恢复。
4. 再导入同一个文件，应全部跳过（重复 URL/ID）。
5. 让 Agent 导入数据目录之外的文件，应被拒绝并提示必须放在 `exports/` 或 `imports/`。

### 3.11 归档版本与图片修复

1. 剪藏一篇文章后记录 `clips/<id>/original.html` 的大小和 sha256（`meta.original` 中也有）。
2. 对同一 URL 用 `reading_clip` 的 `force: true` 重新抓取。
3. 期望：`clips/<id>/originals/` 出现旧快照，`meta.originalVersions` 记录其路径、字节数和 sha256；新的 `original.html` 仍是最新抓取结果。
4. 对同一篇用 `reading_repair`（`dryRun: true`）检查，应报告缺失图片数量但不写入。
5. 删除 `clips/<id>/assets/` 下任意一张本地图片，再调用 `reading_repair`；期望 `repaired` 加 1，图片文件重新出现，详情页图片恢复显示。
6. 打开 `meta.json`，`provenance` 应包含 `originalBytes`、`httpStatus`、`contentType`、`charset`、`finalUrl`、`extractor`；`meta.original` 应包含最新原文的 `bytes` 和 `sha256`。

### 3.12 回收站

1. 打开任意文章，点详情页“删除”，确认后文章从列表消失，顶栏状态出现“回收站 1”。
2. 点顶栏“回收站”，应看到刚删除的文章和“恢复 / 彻底删除”按钮；列表里搜不到它，合集计数也不包含它。
3. 点“恢复”，文章回到原状态、原标签、原合集和原批注，详情页内容完整。
4. 再删除一次，进入回收站点“彻底删除”，确认后条目消失，`trash/<id>/` 目录应被删除。
5. 删除两篇后点“清空回收站”，确认后回收站计数归零，对应目录全部删除。
6. 把同一 URL 在删除后重新剪藏，应生成新的 clip；恢复旧条目时若 URL 已被新条目占用，应提示冲突但保留两条。
7. 对 Agent 说“把刚才那篇删掉”，应调用 `reading_trash`（`delete`）；说“恢复刚才误删的文章”，应调用 `restore`。

### 3.13 批量操作

1. 点顶栏“批量”，列表每一项出现复选框；勾选 2–3 篇，底部/顶部批量栏显示“N 篇已选”。
2. 选择“已读”、填写标签“批量测试”、选择合集“测试清单”，点“应用”；期望提示“已更新 N 篇”，这些文章的状态、标签和合集同时变化。
3. 在“移除标签”输入“批量测试”，点“去标签”；期望这些文章的该标签消失。
4. 再勾选几篇点“删除”，确认后应全部进入回收站，列表减少，顶栏回收站计数增加；逐一恢复后文章完整回来。
5. 勾选 2 篇、格式选 JSON 点“导出”，应下载 `dsh-reading-inbox-selection.json`；在另一个数据目录导入该文件，应只恢复这 2 篇。
6. 格式切换为 Markdown / EPUB 再导出，文件应只包含选中文章。
7. 不选任何文章时，“应用/去标签/导出/删除”按钮应禁用；按 Esc 或“取消”退出批量模式并清空选择。
8. 对 Agent 说“把这几篇都标记为已读，并加上标签 批量”，期望模型调用 `reading_bulk`（`action: update`，`ids` + `status` + `addTags`）；说“把这几篇都删掉”，期望调用 `reading_bulk`（`action: trash`）并返回移入回收站的数量。

### 3.14 RSS/Atom 订阅导入

1. 点顶栏“RSS”，输入一个可访问的 RSS/Atom 订阅地址（例如博客的 `feed.xml`）；期望提示已导入 N 条、跳过 M 条。
2. 返回列表应出现对应占位文章，标题、来源、作者和日期来自订阅条目；打开详情能看到摘要和“抓取正文”按钮。
3. 点“抓取正文”，占位条目应替换为完整文章，标签、批注和阅读状态保持不变。
4. 再次导入同一订阅，应提示跳过重复条目，不会新增文章。
5. 左侧“订阅源”出现该订阅 chip，并显示未读数/总数；点 chip 应刷新单个订阅，“刷新订阅”应刷新全部，成功/失败结果都应有提示。
6. 点订阅 chip 上的 × 退订；已导入的文章应保留，只删除 `feeds.json` 里的订阅记录。
7. 从一个 RSS 阅读器导出 `.opml`，在收件箱点“导入”选择该文件；应提示导入的订阅数量，订阅 chip 出现。点“OPML”应下载包含当前订阅的 OPML 文件。
8. 对 Agent 说“导入这个 RSS：<订阅地址>”，期望调用 `reading_import_feed`，返回订阅标题、导入/跳过数量和错误列表；说“刷新我的订阅”，期望调用 `reading_feeds`（`action: refresh`）。

### 3.15 标签管理

1. 点任意标签进入筛选，筛选栏右侧出现“重命名/删除”。
2. 点“重命名”，输入一个已存在的标签名，确认后应合并：两边的文章都出现在新标签下，标签计数正确，详情页标签同步更新。
3. 再进入该标签筛选点“删除”，确认后该标签从所有文章移除，搜索结果和标签列表同步，文章本身保留。
4. 对 Agent 说“把所有‘旧标签’重命名为‘新标签’”，期望调用 `reading_tags`（`rename`）；说“删除标签 X”，期望调用 `delete` 并返回影响篇数。

### 3.16 列表排序

1. 搜索框下方的排序下拉切换“最早收藏/标题/字数最多/阅读进度”，列表顺序应立即变化。
2. 搜索关键词后再切换排序，结果仍应只包含匹配文章，并按所选方式排序。
3. 对 Agent 说“按字数从多到少列出我的文章”，期望模型调用 `reading_list` 并传 `sort: words`。

### 3.17 阅读概览

1. 顶栏统计条应显示总篇数、各状态数量、总字数和批注数；新增文章或批注后数字会更新。
2. 对 Agent 说“帮我看看阅读收件箱的统计”，期望调用 `reading_stats`，返回篇数、字数、批注、合集、热门标签和主要来源。

### 3.18 浏览器书签工具

1. 点顶栏“书签”，面板应出现一个可拖拽的“剪藏到阅读收件箱”按钮。
2. 把按钮拖到浏览器书签栏；在任意网页点击它，应打开收件箱并自动提交当前页面 URL 的剪藏。
3. 也可以直接访问 `http://127.0.0.1:4191/dsh-reading-inbox/?clip=https%3A%2F%2Fexample.com%2Farticle`，页面应自动填表并开始剪藏。

### 3.19 阅读器设置

1. 打开一篇文章，详情页“阅读设置”点 A+ / A−，正文字号应立即变化；点 A 恢复默认。
2. 点“行距”在 1.6 / 1.8 / 2.0 之间切换，正文行距立即变化。
3. 刷新页面并重新打开文章，字号和行距应保持上次选择（localStorage）。

### 3.20 文章目录

1. 打开一篇有多个 H2/H3 的文章，详情顶部应出现“目录”。
2. 点目录中的任一条目，正文应滚动到对应小节。
3. 只有单标题或没有标题的文章不应显示空目录。

### 3.21 数据完整性审计

1. 对 Agent 说“检查阅读收件箱的数据完整性”，期望调用 `reading_audit`，返回检查篇数和 `issues` 列表。
2. 手动删除某篇 `clips/<id>/article.md`，再跑一次，应报告 `missing-article`。
3. 在 `clips/` 下新建一个空目录，再跑一次，应报告 `orphan-clip`。
4. 正常数据目录应返回 `ok: true`；迁移目录前后可各跑一次确认。

### 3.22 阅读状态自动更新

1. 打开一篇未读文章并向下滚动，状态应从“未读”变为“在读”。
2. 滚动到文章末尾（进度 100%），状态应变为“已读”。
3. 把一篇已读文章归档后再滚动到 100%，状态应保持“归档”，不会被改回已读。

### 3.23 文内查找

1. 打开一篇文章，在详情页“文内查找”输入一个正文中存在的词，所有命中应高亮并显示数量，页面应跳到第一处。
2. 输入不存在的词应显示“无结果”；清空输入应清除高亮。
3. 切换到另一篇文章时，查找框应重置。

### 3.24 原文 HTML 下载

1. 详情页点“原始 HTML”，应下载 `<id>.html`，内容与 `clips/<id>/original.html` 一致。
2. 响应头应为附件下载且 `Content-Security-Policy: default-src 'none'; sandbox`，不应在页面内渲染原始 HTML。
3. 任意文章不存在或文件缺失时，应返回错误而不是空白文件。

### 3.25 合集重命名

1. 左侧合集 chip 上点 ✎，输入新名称，chip 名称应立即更新。
2. 重命名后搜索 `collection:新名称` 仍返回原合集文章，旧名称不再匹配。
3. 重命名不会影响文章本身和合集内文章数量。

### 3.26 本地一键备份

1. 点顶栏“备份”，应提示备份篇数和 `exports/dsh-reading-inbox-<时间>.json` 路径。
2. 打开该文件，应包含 clips、views、collections，JSON 可被 `reading_import` 恢复。
3. 备份不包含原文 HTML（默认 `includeOriginal: false`）；需要原文时用 `reading_export` 的 `includeOriginal`。

### 3.27 自动每日备份

1. 设置 `DSH_READING_INBOX_AUTO_BACKUP_DAYS=1` 后重启 DSH，首次启动应在 `exports/` 生成 `auto-backup-<日期>.json`。
2. 同一天再次重启不应重复生成；次日启动应生成新日期文件。
3. 设置 `DSH_READING_INBOX_AUTO_BACKUP_KEEP=3` 后保留最近 3 份自动备份，旧文件应被清理。

### 3.28 打印文章

1. 详情页点“打印”，浏览器打印预览应只显示正文和标题。
2. 打印样式应隐藏顶栏、侧栏、标签、合集、阅读设置、批注列表和文章目录。
3. 打印内容中的链接不应带下划线或蓝色，正文按 12pt 阅读字号输出。

### 3.29 批量全选

1. 进入“批量”模式，点“全选”，当前列表所有文章应被勾选，计数等于列表数量。
2. 再点“取消全选”，所有选择应清空。
3. 列表有筛选时，全选只覆盖当前列表可见文章。

### 3.30 保存视图重命名

1. 保存一个视图，点 chip 上的 ✎，输入新名称；chip 名称应立即更新。
2. 点重命名后的 chip，仍应恢复原查询和列表。
3. 重命名不影响视图数量和查询内容。

### 3.31 批量移出合集

1. 进入批量模式，勾选合集内的几篇文章，选择该合集并点“移出”。
2. 选中的文章应从合集移除，合集计数减少，文章本身和标签不受影响。
3. 未选择合集或未选择文章时，应给出提示而不发送请求。

### 3.32 Markdown 文件批量导入

1. 准备多个 `.md` 文件，点“导入”一次选中它们。
2. 期望提示导入篇数，列表出现对应文章，标题取文件名（去掉扩展名），正文保留 Markdown。
3. 空文件应跳过；解析失败的文件数应在提示中报告，不影响其他文件导入。

### 3.33 备份包含 RSS 订阅

1. 导入一个 RSS 订阅后执行 `reading_export` 或本地备份。
2. 在空数据目录执行 `reading_import` 恢复该 JSON，`feeds.json` 应包含原订阅源。
3. 恢复后的订阅可继续用 `reading_feeds` 刷新。

### 3.34 EPUB 导出

1. 顶栏点“EPUB”，应下载 `dsh-reading-inbox.epub`。
2. 用 Calibre / Apple Books / 微信读书等打开，目录应列出所有文章，正文和来源链接可读。
3. 导出文件应包含 `mimetype`（`application/epub+zip`）和 `OEBPS/content.opf`；`mimetype` 必须是未压缩存储。
4. 无文章时导出应提示没有可导出的正文，而不是生成空文件。

### 3.35 定时刷新 RSS

1. 设置 `DSH_READING_INBOX_REFRESH_FEEDS_MINUTES=1` 后重启 DSH。
2. 等待一个间隔，订阅应自动刷新；观察日志无未处理异常。
3. 设为 0 后重启，不应再自动刷新（手动“刷新订阅”仍可用）。

### 3.36 全局高亮库

1. 给两篇文章各加一条不同颜色的高亮/批注。
2. 点顶栏“高亮”，应列出所有文章的批注，显示引文、笔记、文章标题和日期。
3. 在搜索框输入笔记关键词，应只显示匹配的高亮；清空后恢复全部。
4. 点颜色筛选（黄/绿/蓝/红），只显示对应颜色的高亮。
5. 点击一条高亮，应关闭高亮库并打开对应文章，定位到正文中的高亮或批注区。
6. 点“导出”应下载当前筛选结果的 `dsh-reading-inbox-highlights.md`，包含引文、笔记和原文链接。
7. 按 Esc 或“关闭”收起高亮库。

### 3.37 阅读统计面板

1. 点顶栏“统计”，应显示全部/未读/在读/已读/归档/批注/合集/回收站数量，以及总字数。
2. “常用标签”应列出标签及文章数；点击标签应关闭面板并按该标签筛选列表。
3. “来源站点”应列出站点及文章数；点击站点应按 `site:` 过滤列表。
4. 按 Esc 或“关闭”收起统计面板。

### 3.38 批量抓取占位文章正文

1. 通过 RSS 或浏览器书签导入若干占位文章（列表带“书签”标记）。
2. 点订阅栏的“抓取正文”，应提示成功/失败篇数；成功的文章正文被补全，“书签”标记消失。
3. 超过 20 篇占位文章时，可再次点击继续抓取；单次最多 50 篇。

### 3.39 标签输入自动补全

1. 先给几篇文章加不同标签。
2. 在顶部剪藏标签框、粘贴文本标签框、批量加/去标签框或详情“编辑标签”中开始输入，应出现已有标签候选。
3. 选择候选后应正确写入对应输入框。

### 3.40 回收站自动清理

1. 设置 `DSH_READING_INBOX_TRASH_RETENTION_DAYS=30` 后重启 DSH。
2. 把一篇文章移入回收站，关闭 DSH；编辑 `trash.json` 里该条目的 `deletedAt` 为 2020 年日期。
3. 再启动 DSH，该条目和 `trash/<id>/` 目录应被自动删除。
4. 不设置该变量（或设为 0）时，重启不应自动删除回收站内容。

## 4. Agent 工具

在对话里说：

```text
把 https://example.com/article 收藏到阅读收件箱，标签：测试
```

期望：模型调用 `reading_clip`，返回 `id`、标题、字数、标签。

再问：

```text
搜索我收藏的“测试”，读出来
```

期望：模型调用 `reading_search`，再调用 `reading_read`，回答里引用收藏内容。

如果保存过视图（见 3.2）：

```text
用我保存的视图“测试”列出文章
```

期望：模型先调用 `reading_views` 找到视图，再调用 `reading_list` / `reading_search` 并传 `view`，返回该视图的查询结果。

再问：

```text
把刚才那篇加入合集“测试清单”，然后再列出这个合集里的文章
```

期望：模型调用 `reading_collections`（`create` 或 `add`），再调用 `reading_list` / `reading_search` 并传 `collection`，返回该合集内的文章。

再问：

```text
检查刚才那篇的离线图片，缺了就重新下载
```

期望：模型调用 `reading_repair`，返回本地图片数、缺失数、修复数和警告。

再问：

```text
把刚才那篇标记为已读
```

期望：`reading_update` 成功，收件箱里状态变为“已读”。

再问：

```text
把刚才那篇删掉
```

期望：模型调用 `reading_trash`（`action: delete`），文章移入回收站；再说“恢复刚才误删的文章”，模型应调用 `restore`，文章回到收件箱。

再问：

```text
把刚才搜索出来的这几篇都标记为已读，并加上标签“批量”
```

期望：模型调用 `reading_bulk`（`action: update`），传入多个 `ids`、`status: read` 和 `addTags`，返回更新数量。

再问：

```text
导入这个 RSS 订阅：https://example.com/feed.xml
```

期望：模型调用 `reading_import_feed`（`url`，可带 `limit`/`tags`），返回订阅标题、导入和跳过数量。

再问：

```text
刷新我的所有订阅
```

期望：模型调用 `reading_feeds`（`action: refresh`），返回每个订阅的导入/跳过数量和错误列表。

再问：

```text
把所有“旧标签”重命名为“新标签”
```

期望：模型调用 `reading_tags`（`action: rename`），返回受影响的文章数。

再问：

```text
把刚才那篇里的“阅读不是收藏”划线，批注：这是全文的核心
```

期望：模型调用 `reading_highlight`（`action: create`），收件箱里出现对应高亮和批注。

再问：

```text
给刚才那篇写个摘要，并自动打几个标签
```

期望：模型调用 `reading_enrich`，收件箱详情出现 AI 摘要和自动标签；如果 profile 没有默认模型，应明确报“AI 摘要不可用”。

## 5. 斜杠命令

```text
/inbox https://example.com/article 测试
```

期望：界面显示“已保存《…》到阅读收件箱”，不把全文塞进模型上下文。

## 6. 安全检查

- 在浏览器地址栏直接访问 `http://127.0.0.1:4191/dsh-reading-inbox/api/health`，应返回 JSON。
- 从另一个源（例如 `http://localhost:3000` 的页面）fetch 这个地址，应被 403 / CORS 拦截。
- 让 Agent 剪藏 `http://127.0.0.1:4191/`、`http://169.254.169.254/` 或 `http://[::ffff:127.0.0.1]/`，应被 SSRF 检查拒绝（除非显式设置 `DSH_READING_INBOX_ALLOW_PRIVATE=1`）。
- 如果机器使用 Clash/Mihomo TUN fake-IP，再设置 `DSH_READING_INBOX_BLOCK_FAKE_IP=1` 重启，剪藏公网页面应报解析到 `198.18.x.x` 并拒绝；确认严格模式生效后再按需关闭。
- 剪藏一个超过 `DSH_READING_INBOX_MAX_BYTES` 的页面，应报“页面超过大小上限”。

## 7. 清理

测试 profile 可以保留，也可以删除：

```sh
rm -rf ~/.dsh/profiles/inbox-web
```

数据在 `~/.dsh-reading-inbox/`；确认不需要后再删除。

## 结果记录

在 issue / PR 里请附：

- DSH 版本（`dsh --version`）
- 操作系统
- 侧栏是否出现
- 手动剪藏、Agent 工具、斜杠命令各自的结果
- 失败时的启动日志片段（不要贴 token）
