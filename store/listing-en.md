# Reading Inbox Clipper · English store copy

**Local draft for review. No store submission or publication has taken place for this build.** Verify the public privacy policy URL before submission.

## Basics

- The extension is named 阅读箱剪藏. Reading Inbox Clipper is the proposed English name.
- Category is Productivity. The primary listing is in Simplified Chinese.
- Short description — Save pages and selected text to your local Reading Inbox. Works with the standalone app or the DSH plugin.
- [Project](https://github.com/bit0620/dsh-reading-inbox) · [Draft privacy policy](privacy-policy.md) · [Support](https://github.com/bit0620/dsh-reading-inbox/issues)

## Detailed description

Save a paper or technical article on your computer. When you need the source again, search Reading Inbox for a phrase you remember. Saving and searching work without a model.

Start Reading Inbox on your computer. Right-click the extension icon to open settings and choose a mode.

- **Standalone** — Enter the URL printed in the terminal, usually `http://127.0.0.1:4173/dsh-reading-inbox/`. Paste the `Extension code` and click 配对并保存 (pair and save). Use the separate `Web code` in the web app. Pair again after restarting the service or browser.
- **DSH plugin** — Start DeepSeek Harness with the plugin enabled and follow the host's sign-in requirements. Enter the local plugin URL, for example `http://127.0.0.1:4191/dsh-reading-inbox/`. Click 保存 (save), then 测试连接 (test connection). Direct saving depends on host authorization.

On a supported page, click the toolbar icon, use the page menu or press `Ctrl+Shift+Y` (`Command+Shift+Y` on macOS). The extension attempts to save the title, URL and browser-rendered HTML directly. Save only content you have permission to keep. Avoid pages containing private data or credentials.

| Action | Standalone | DSH plugin |
| --- | --- | --- |
| Save selected text | Saves the selection, title and source URL directly | Opens a prefilled text panel for confirmation |
| Right-click a link or clip a PDF | Copy the link into Reading Inbox and confirm | Can open a prefilled link. Confirm before fetching it over the network. |

If a page is restricted, paste text into the app instead. DSH prefills can put URLs, titles or selected text in the local page URL, which may appear in history or logs. Standalone failures do not put page content in a fallback URL.

## Permissions and data flow

| Permission | Purpose |
| --- | --- |
| `activeTab`, `scripting` | Access the current tab and read rendered content when you initiate clipping |
| `contextMenus` | Provide page, link, selection and settings actions |
| `storage` | Remember the mode and URL in `chrome.storage.local`. Keep standalone pairing details in `chrome.storage.session`. |
| `host_permissions` | Allow HTTP and HTTPS requests to `127.0.0.1` and `localhost` for connection checks and clipping |

Standalone mode uses HTTP on `127.0.0.1` at the address shown in the terminal. Its extension code allows connection checks and submissions only. The extension has no analytics or ad service. The app may contact external sites when fetching links, refreshing feeds or loading remote resources. DSH model features may send relevant content to the configured provider.

## Reviewer notes

This extension requires the local `dsh-reading-inbox` service. Use an empty test library, pair with the standalone app, save a test page you control and search the app for a phrase from it. Click 断开配对 (disconnect) to forget pairing details for this browser session. Omit connection codes from review materials and support requests.
