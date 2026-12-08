# 阅读箱剪藏隐私政策 / Privacy Policy

最后更新：2026-12-08

## 中文

阅读箱剪藏（Reading Inbox Clipper）是 DeepSeek Harness 阅读箱插件的浏览器扩展。

### 收集什么

- 扩展只在你主动点击工具栏图标、按快捷键，或右键网页/链接/选中文字时读取相关内容。
- 保存网页时，扩展读取当前标签页的页面 DOM、标题和 URL。
- 扩展不读取其他标签页，不读取浏览历史，不读取剪贴板，不注入广告。

### 数据发送到哪里

- 页面内容只发送到你填写的本机阅读箱地址（`127.0.0.1` 或 `localhost`）。
- 扩展不向任何云端、分析服务、广告服务或第三方服务器发送数据。
- 扩展没有遥测、账号系统或远程配置。

### 本地保存什么

- 扩展使用 `chrome.storage.local` 保存阅读箱地址。
- 保存的网页由本机阅读箱写入其数据目录；扩展本身不另外保存正文。

### 权限用途

- `activeTab`：只在你主动操作时访问当前标签页。
- `scripting`：读取当前页面渲染后的 DOM，以便保存正文。
- `contextMenus`：提供右键菜单。
- `storage`：保存阅读箱地址。
- `host_permissions`：只允许与本机 `127.0.0.1` / `localhost` 阅读箱通信。

### 删除数据

清除扩展存储或卸载扩展即可删除地址配置；阅读箱中的文章请在阅读箱界面或数据目录中删除。

### 联系方式

请通过项目仓库提交 issue：https://github.com/bit0620/dsh-reading-inbox/issues

## English

Reading Inbox Clipper is the browser extension for the DeepSeek Harness `dsh-reading-inbox` plugin.

### What it accesses

- It reads the current tab's rendered DOM, title, and URL only after you explicitly click the toolbar icon, use its shortcut, or use a right-click action.
- It does not read other tabs, browsing history, or clipboard contents, and it does not inject ads.

### Where data goes

- Page content is sent only to the local inbox address you configure (`127.0.0.1` or `localhost`).
- The extension has no cloud backend, analytics, advertising, telemetry, account system, or remote configuration.

### Local storage

- `chrome.storage.local` stores only the inbox URL.
- Saved pages are written by the local inbox into its data directory; the extension does not keep a second copy of the article body.

### Permissions

- `activeTab`: access the current tab only after an explicit action.
- `scripting`: read the rendered DOM when saving a page.
- `contextMenus`: show the right-click actions.
- `storage`: remember the inbox URL locally.
- `host_permissions`: communicate only with the local `127.0.0.1` / `localhost` inbox.

### Removal

Clear the extension's storage or uninstall it to remove the URL configuration. Delete saved articles from the inbox UI or its data directory.

### Contact

Open an issue at https://github.com/bit0620/dsh-reading-inbox/issues
