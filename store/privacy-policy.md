# 阅读箱剪藏隐私说明 / Reading Inbox Clipper Privacy Policy

**本地审阅草案，未发布。Local draft for review, unpublished.**

## 中文

本说明覆盖当前版本的阅读箱剪藏扩展，以及它和本机阅读箱交换的数据。独立版与 DeepSeek Harness（DSH）插件的处理方式有所不同。

### 什么时候读取数据

- 点击工具栏图标、使用快捷键或选择右键保存网页时，扩展会尝试读取当前标签页的标题、网址和渲染后的 HTML。HTML 可能包含正文以外的信息，包括登录后可见的内容。请避免剪藏敏感页面。
- 选择右键保存选区时，扩展使用所选文字、标题和来源地址。操作链接时会用到链接地址。扩展没有读取浏览历史或剪贴板的功能。
- 测试连接、配对及独立版剪藏前的连接检查会向本机服务发送请求。连接检查不附带文章正文。

### 两种模式如何传输

**独立版**使用你填写的 `http://127.0.0.1` 地址和端口。扩展将 `Extension code` 放在请求的授权头中，仅用于检查连接和提交剪藏，拒绝跟随重定向。扩展码不能用于列出、读取或导出资料库。剪藏前会核对已配对的地址及服务实例。网页的 `Web code` 请只填在网页中。

保存整页时，独立版会移除部分 HTML 元素，例如脚本、输入框和带有 `hidden` 属性的元素。来源网址会移除片段和部分常见敏感参数。这些处理无法识别所有私密内容。保存选区时只提交选区片段、标题与来源地址。链接和 PDF 请复制到阅读箱后确认保存。

**DSH 插件**使用配置的本机 HTTP 或 HTTPS 地址（`127.0.0.1` 或 `localhost`），由宿主控制访问。直接剪藏会发送渲染后的 HTML、标题和网址。链接、选区或部分无法直接保存的页面会打开预填界面，确认后才保存或抓取链接。预填时，来源网址、标题或选区会作为本机网页的查询参数，可能出现在浏览器历史或本机请求日志中。处理敏感摘录时，请直接在阅读箱内粘贴经检查的文本。

扩展本身没有分析、广告或模型服务。阅读箱抓取网页、刷新订阅、请求远程图片等操作可能访问外部网站。DSH 中使用问答、摘要或翻译等模型功能时，问题、文章片段或正文可能发送给配置的模型服务。请先检查所选服务和数据处理条件。

### 存储、权限与删除

- `activeTab` 和 `scripting` 用于剪藏当前页，`contextMenus` 提供右键操作，`host_permissions` 允许对上述两个回环主机发起 HTTP 和 HTTPS 请求。
- `storage` 用于在 `chrome.storage.local` 中记住地址和运行模式。独立版配对另将扩展码、地址及服务实例标识保存在 `chrome.storage.session`。扩展不会将正文写入这两个存储区。
- 在设置中点击「断开配对」可清除本次扩展会话的配对信息。浏览器重启后需重新配对。服务重启会更换连接码，如果担心连接码泄露，请停止旧服务后重新启动。卸载扩展可移除扩展配置。
- 本机阅读箱管理文章、原文、索引及备份。断开配对或卸载扩展会保留资料库。可在阅读箱中删除条目并按需清空回收站。另存的导出文件、备份及浏览历史需分别处理。

[项目反馈](https://github.com/bit0620/dsh-reading-inbox/issues)是公开渠道。请勿提交连接码、含敏感参数的网址、原文或未脱敏截图。

## English

This draft covers the current Reading Inbox Clipper extension and the data it exchanges with the local application. The standalone app and the DeepSeek Harness (DSH) plugin handle clips differently.

### When the extension accesses data

- A toolbar click, shortcut or page-saving menu action lets the extension read the current tab's title, URL and rendered HTML. HTML may include content outside the article, including information visible after sign-in. Avoid clipping sensitive pages.
- Saving a selection uses the selected text, title and source URL. A link action can use the link URL. The extension has no feature for reading browsing history or clipboard contents.
- Testing a connection, pairing and checking the standalone service before clipping send requests to the local service. Connection checks carry no article body.

### Data flow by mode

**Standalone mode** uses the configured `http://127.0.0.1` address and port. The extension sends the `Extension code` in the authorization header for connection checks and clip submissions only. It rejects redirects. This code cannot list, read or export the library. The extension checks the paired address and service instance before clipping. Enter the separate `Web code` only in the web app.

When saving a full page, standalone mode removes some elements, including scripts, input fields and elements marked `hidden`. It removes the fragment and some common sensitive parameters from the source URL. Private data can remain. Saving a selection sends only the selected passage, title and source URL. Copy links and PDF URLs into the app and confirm before saving.

**DSH mode** uses a configured local HTTP or HTTPS address (`127.0.0.1` or `localhost`). The host controls access. Direct clipping sends rendered HTML, the title and URL. Links, selections and some fallback actions open a prefilled form for confirmation before saving or fetching a link. The source URL, title or selected text may appear as query parameters in the local page URL and may be recorded in browser history or local request logs. For sensitive excerpts, review the text and paste it directly into the app.

The extension has no analytics, ad or model service. The local application may contact external websites to fetch pages, refresh feeds or load remote images. DSH features such as answering questions, summarizing and translating may send questions, passages or article text to the configured model provider. Review the provider's data practices before using these features.

### Storage, permissions and removal

- `activeTab` and `scripting` support clipping the current page. `contextMenus` enables right-click actions. `host_permissions` allows HTTP and HTTPS requests to the two loopback hosts listed above.
- The `storage` permission lets the extension remember the URL and mode in `chrome.storage.local`. Standalone pairing keeps the extension code, URL and service instance identifier in `chrome.storage.session`. The extension writes no article body to either area.
- Click 断开配对 (disconnect) in settings to clear the extension's current pairing. Pair again after restarting the browser. Restarting the service changes the codes. If a code may have leaked, stop the old service and restart it. Uninstalling the extension removes its configuration.
- The local application manages articles, original files, indexes and backups. Disconnecting or uninstalling the extension leaves the library intact. Delete entries and empty the trash in the app as needed. Manage separate exports, backups and browsing history individually.

[Project issues](https://github.com/bit0620/dsh-reading-inbox/issues) are public. Omit codes, sensitive URLs, article content and unredacted screenshots.
