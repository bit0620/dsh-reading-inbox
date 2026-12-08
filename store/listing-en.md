# Chrome Web Store listing (English)

## Basics

- Name: Reading Inbox Clipper
- Short description: Save the current page, a link, or selected text to your local DSH reading inbox. Nothing is uploaded to the cloud.
- Category: Productivity
- Language: Chinese (Simplified) is the primary listing; this English copy is optional.
- Homepage: https://github.com/bit0620/dsh-reading-inbox
- Privacy policy: https://github.com/bit0620/dsh-reading-inbox/blob/main/store/privacy-policy.md

## Detailed description

Reading Inbox Clipper is the browser entry point for the DeepSeek Harness reading-inbox plugin.

Click the toolbar icon (or press `Ctrl+Shift+Y`; `Command+Shift+Y` on macOS) to read the browser-rendered DOM and save the current page directly to the local inbox. This works better than a second server-side fetch on SPA, lazy-loaded and logged-in pages. Right-click a page for the same flow, right-click a link to open the inbox with the URL prefilled, or right-click selected text to send it to the save panel. Right-click the toolbar icon to reopen settings.

Everything goes only to the `127.0.0.1` / `localhost` inbox address you configure. The extension has no cloud backend, no analytics, and no ads. The reading library, search index, and backups stay on your machine.

### Requirements

1. Install and start the `dsh-reading-inbox` DeepSeek Harness plugin.
2. Open the extension options and enter the inbox URL, for example `http://127.0.0.1:4191/dsh-reading-inbox/`.
3. Click the toolbar icon, use the shortcut, or right-click a page, link, or selection.

## Permissions

- `activeTab`: access the current tab only after an explicit right-click or extension click.
- `scripting`: read the current page's rendered DOM when saving it.
- `contextMenus`: provide the right-click actions.
- `storage`: store the inbox URL locally in the browser.
- `host_permissions` (`127.0.0.1` / `localhost`): send content to the local inbox.

## Reviewer notes

This extension is a browser front end for a local application. To review it, install the `dsh-reading-inbox` DSH plugin, start the local inbox, and configure `http://127.0.0.1:4191/dsh-reading-inbox/` in the extension options. Page content is never sent to the public internet.
