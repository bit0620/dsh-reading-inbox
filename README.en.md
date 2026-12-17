# dsh-reading-inbox

> **A local read-later library for DeepSeek Harness.** Clip a web page into clean Markdown, keep the original HTML, tag it, search it, annotate it, and let the agent use it.

[![license](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![dsh-plugin](https://img.shields.io/badge/topic-dsh--plugin-6f42c1)](https://github.com/topics/dsh-plugin)
[![node](https://img.shields.io/badge/node-%3E%3D22.12-339933)](package.json)
[![dsh](https://img.shields.io/badge/dsh-0.2.x%20%7C%200.3.0--rc.3%2B-1f6feb)](package.json)

[中文](README.md) | English

[DSH community discussion](https://github.com/deepseek-ai/deepseek-harness/discussions/15157) · [GitHub Issues](https://github.com/bit0620/dsh-reading-inbox/issues)

![Reading inbox demo](docs/demo.gif)

## Why a read-later library

Pages disappear. Links rot. Bookmarks turn into a pile nobody opens again.

DSH already has `web_fetch` and `read_url` for reading a page once. They do not solve three things:

1. **Keep it** — turn the article into Markdown, keep the original HTML as an archive, so a dead link is still readable.
2. **Find it later** — full-text search over title, body, tags and source; unread / reading / read / archived states.
3. **Let the agent use it** — the model can clip, search, read and update clips instead of only seeing the current page.

This plugin is the local implementation of those three things. Everything stays on your machine.

## Features

- **One-step clipping** — paste a URL; Readability extracts the article; Markdown + original HTML + title/author/date/source/excerpt are saved.
- **Browser-rendered fallback** — for SPA, login-shell or anti-bot pages where extraction finds no article, tick “Browser render” in the top bar to render with installed Chrome/Edge before extraction, or set `DSH_READING_INBOX_BROWSER_FALLBACK=1` for an automatic retry; the agent can pass `reading_clip({ render: 'browser' | 'auto' })`. It reuses an installed browser through `playwright-core` (no Chromium download); HTTP requests and every redirect hop pass the same private-network/SSRF checks, while Worker, WebSocket, WebRTC and WebTransport are disabled; the rendered DOM is archived, and provenance records the browser and fallback reason. Authenticated walls still work best with the optional extension or pasted text.
- **Save the link first** — pasting a URL stores the title and URL as a placeholder immediately and fetches the article in the background, so slow pages, timeouts, anti-bot responses or network drops never lose the link. The detail view polls for the result; failures keep the placeholder and show the reason, with a “Fetch article” retry. Unfinished background fetches resume after a plugin restart.
- **Text/selection capture** — when there is no fetchable URL, paste text, Markdown or HTML into the same read-later library.
- **PDF clipping** — paste a PDF URL to download it, extract page text and save it as Markdown split by “Page N”, ready for search, notes and reading. Up to 200 pages by default (`DSH_READING_INBOX_PDF_MAX_PAGES`); the original PDF is not stored, but the source URL remains in the clip. PDF URLs always use server-side page extraction, even when “Browser render” is ticked.
- **Import/export** — download all clips as JSON (optionally with original HTML), one Markdown, CSV, EPUB or full ZIP file (local images bundled), and export the open article alone as Markdown or EPUB from its detail view; import JSON to restore clips, annotations and saved views, select multiple `.md` files, or paste multiple URLs into “Bulk URLs”.
- **Obsidian export** — “Obsidian” in the top bar downloads a vault-ready ZIP: one Markdown note per article with YAML frontmatter and annotations, images under `阅读箱/attachments/` with rewritten relative links, plus a `阅读箱索引.md` backlink index.
- **Browser bookmark import** — import the HTML bookmark export from Chrome, Edge, Firefox or Safari. Folder names and `TAGS` become tags; links are saved as placeholders and a detail-view button fetches the article on demand. Up to 500 links per import, with duplicate URLs skipped.
- **Offline images** — optionally download article images into `clips/<id>/assets/` and serve them through a local asset route; `meta.json` records charset, HTTP status, byte count and other provenance.
- **Chinese-site adaptation** — WeChat, Zhihu, CSDN, Juejin and Jianshu articles use their dedicated content containers to cut navigation/comment noise; lazy images from `data-src`, `data-original`, `data-actualsrc`, `srcset` and noscript fallbacks are recovered; image downloads send a browser-style Referer (full URL same-origin, origin only cross-origin) to avoid common CDN 403s.
- **AI summary and auto tags** — press “AI 摘要” in the detail view to ask the DSH default model for a 3–5 sentence summary and 3–5 tags; bulk mode can summarize selected clips (up to 20 at once, with confirmation); the stats panel can generate and copy an “AI reading digest”; both feed full-text search, and the agent can call `reading_enrich`. Without a configured default model the button is hidden/disabled and everything else still works; summaries, translations and digests pass article content as JSON data so article text cannot inject instructions.
- **AI translation** — “AI 翻译” in the detail view translates the article into Simplified Chinese while preserving Markdown structure; the translation is cached in `clips/<id>/translation.md` and can be toggled back to the original. Long articles are split into paragraphs; the agent can call `reading_translate`. Like summaries, article text is only sent to the model provider configured in the DSH profile when you explicitly click.
- **Reading progress and resume** — scrolling records a percentage, character offset and up to 80 characters of anchor text; reopening returns to the last position, and the list shows a progress bar and percentage. Starting to read moves a clip from unread to reading; reaching 100% marks it read (archived stays archived); the detail view can reset progress.
- **Listen (TTS)** — the “Listen” button in the detail view reads the article with the system voice, sentence by sentence, highlighting the current block; play/pause, previous/next sentence, 0.8–2× rate and system Chinese voices are supported, and the last heard sentence is remembered per article. The button is hidden when the browser has no speech synthesis.
- **Daily review** — “Today” in the top bar picks five clips from the unread/reading pool, favouring older saves, short reads and articles already in progress; refresh for another batch or open one directly. Placeholders, read and archived clips are excluded.
- **Chinese typography** — reader settings switch the body font (system/宋体/黑体/楷体), page width (narrow/normal/wide), paragraph spacing (compact/normal/relaxed) and first-line indent; font size, line height, theme and these typography choices are stored in the browser.
- **First-run guide** — when the library is empty on first open, a three-step guide offers a sample article, the bookmarklet and an import path; “Guide” in the top bar reopens it at any time, and skipping or finishing is remembered.
- **Read-later migration** — import Pocket CSV, Instapaper CSV and Wallabag JSON, keeping title, URL, tags, saved time and archived state; entries start as placeholders and can be fetched on demand.
- **Keyboard and accessibility** — press `?` for shortcuts; `/` focuses search, `j`/`k` move between articles, `m` toggles read/unread, `a` archives, `p` pins and `t` toggles listening. Opening an article moves focus to the reader, errors use `role="alert"`, and the system “reduce motion” preference is honoured.
- **Evidence retrieval** — when the user asks what their saved articles say about a topic, the agent calls `reading_evidence`; it splits the question into Chinese/Latin terms, ranks paragraphs and annotations across clips, and returns passages with heading context, source, Markdown citation and a deep link. The link opens the reader and highlights the quote (or jumps to the matching annotation). Retrieval is fully local and never calls a model.
- **Tag sources** — every tag records whether it came from you, the default-tag setting, page extraction or AI. AI tags carry an “AI” badge in the list and detail view, hover shows the source, and regenerating a summary replaces only AI-sourced tags.
- **Collections** — group clips into custom lists or reading queues; filter and rename from the left-panel collection bar, add or remove a clip in the detail view, and deleting a collection never deletes its clips. The agent manages collections with `reading_collections`; search accepts `collection:<name>`.
- **Agent backup/restore** — `reading_export` writes all clips, or a view/id subset, as a JSON or Markdown file under the data directory and returns the path and sha256 instead of flooding model context; JSON backups include saved views, collections and RSS subscriptions. `reading_import` restores a JSON backup placed in `imports/` or `exports/`, skips duplicates and reports per-clip errors.
- **One-click local backup** — the “Backup” button writes a snapshot into the data directory’s `exports/` and reports path, clip count and sha256; “Restore backup” lists `exports/*.json` for one-click restore, download or delete; “Full backup” exports a ZIP with `bundle.json`, original HTML, local images and archived original snapshots for another machine. Backups preserve read days, AI translations, feed keyword filters and automation rules.
- **Automatic daily backup** — set `DSH_READING_INBOX_AUTO_BACKUP_DAYS` to create one `exports/auto-backup-<date>.json` snapshot per day at startup, keeping the latest `DSH_READING_INBOX_AUTO_BACKUP_KEEP` files.
- **Archive integrity** — the first `original.html` is immutable; a re-clip stores the previous snapshot under `originals/` and records it in `meta.originalVersions`. The detail view lists download links for the current and archived originals so changes can be checked. `reading_repair` checks missing local images, downloads them again from their recorded source URLs and localizes any remaining remote images; `dryRun` reports without writing.
- **Trash** — deleting a clip moves it to the trash, where it can be restored at any time; only “delete permanently” or “empty trash” removes files. Set `DSH_READING_INBOX_TRASH_RETENTION_DAYS` to purge entries older than the retention window at startup. Trashed clips are excluded from search, collection counts and backup exports.
- **Bulk actions** — switch the list into “Bulk” mode to select multiple clips (or select all) and change status, pin/unpin, add or remove tags, add to or remove from a collection, export the selected clips, or move them to the trash at once; the agent can do the same with `reading_bulk`.
- **RSS/Atom import** — click “RSS” and paste a feed URL to import its latest entries as placeholders with title, summary, author, date and source; full text can be fetched from the detail view, or auto-fetch can be enabled so new entries arrive as full articles. Duplicate URLs are skipped.
- **RSS subscription management** — paste a feed URL or a blog page (RSS/Atom/JSON Feed autodiscovery), with RSS 2.0, Atom and JSON Feed support, imported subscriptions are saved in `feeds.json`; the left panel shows each feed’s unread/total count, a one-click “Read” action to clear its unread items, a rename action, a “Filtered” marker when keyword filters are active, a “Full text” toggle, and a per-feed refresh interval in the filter dialog, the list can be filtered by feed, with one-click refresh for one feed or all feeds, a “Fetch articles” action that fills bookmark/RSS placeholder bodies in bulk, unsubscribe without deleting already imported clips, OPML import/export (OPML categories become feed tags; the “Full text” flag is not part of OPML), Markdown import reads YAML frontmatter title/tags/url, and optional periodic refresh via `DSH_READING_INBOX_REFRESH_FEEDS_MINUTES`. With “Full text” on, each refresh fetches new entries plus any placeholders still left in that subscription, up to 10 per refresh; the rest wait for the next refresh. Failed fetches stay as placeholders and are retried automatically later; auto fetch rejects pages clearly shorter than the feed summary, so a paywall or script shell cannot overwrite it. The agent can use `reading_feeds` to list, refresh, toggle auto full text, set keyword filters, mark all unread items as read, or unsubscribe.
- **RSS keyword filters** — each feed chip has a “Filter” action for include/exclude keywords matched against entry titles and summaries; non-matching entries are skipped on refresh, with exclude taking priority.
- **Tag management** — rename or delete a tag from the tag filter; renames merge into an existing tag and update every clip, search document and tag source. Tag inputs autocomplete from existing tags. The agent can manage tags with `reading_tags`.
- **Automation rules** — the “Rules” panel lets you create, edit, enable/disable and delete keyword rules matching title/URL/site/body (any/all) and automatically add tags, set status, pin or add new clips to a collection; preview matches and apply the current rules to existing clips. Rules live in `rules.json` and apply to new clips by default. The agent can manage them with `reading_rules`.
- **Link health check** — the agent can call `reading_links` to check saved URLs for 404/410/timeouts and surface link rot before it becomes a problem; the Stats panel also has a “Check links” button for the latest 100 clips and lists broken URLs with their status codes.
- **AI evidence answer** — the top-bar “Ask” panel or the agent’s `reading_answer` retrieves evidence and asks the DSH default model for an answer grounded only in those passages, returning citation deep links; it says so when evidence is missing.
- **List sorting** — sort by newest, oldest, publication time, title, word count or reading progress; `reading_list` / `reading_search` also accept a `sort` argument.
- **Reading overview** — the top bar shows total words, annotation count and today’s reading-goal progress, and the stats panel has a goal progress bar; the `reading_stats` tool returns counts, words, annotations, article notes, collections, tags and top sources.
- **Reading weekly report** — the stats panel generates a local 7/14/30-day summary of new/read clips, article notes, active days, top tags and sites, with one-click Markdown copy; the agent can call `reading_report`.
- **Fast-start search cache** — `search-index.json` persists the MiniSearch inverted index and only reindexes added/changed clips on startup; a 3,000-clip cold start drops from about 9 s to about 0.4 s in the local benchmark. A corrupt cache rebuilds automatically; a corrupt `index.json` is recovered from `clips/*/meta.json` instead of showing an empty library. All search results carry an inbox deep link.
- **Browser bookmarklet** — the “Bookmark” panel provides two drag-to-bookmarks-bar buttons: clip the current page automatically, or fill the paste-text panel with the current selection, without a browser extension.
- **Browser extension (optional)** — `extension/` is a Manifest V3 extension: click the toolbar icon or press `Ctrl+Shift+Y` (`Command+Shift+Y` on macOS) to save the current page directly, reading the browser-rendered DOM first so SPA/login/anti-bot pages work better than a server-side fetch; right-click a page, link or selection to open the inbox with the content prefilled, and restricted/PDF pages fall back to URL fetching. Right-click the toolbar icon to reopen settings; the options page accepts only `127.0.0.1` / `localhost` and has a “Test connection” button. Load it via `chrome://extensions` → developer mode → “Load unpacked” → select the `extension/` directory. `store/` contains Chrome Web Store / Edge Add-ons copy, a privacy policy, screenshots and promo images; `npm run package:extension` builds the uploadable zip.
- **Reader settings** — adjust font size (A−/A/A+), line height and theme (system/light/sepia/dark) in the detail view; preferences persist in localStorage.
- **Article outline** — long articles get an automatic H1–H3 table of contents; click an entry to jump to that section.
- **In-article find** — type a keyword in the detail view to highlight every match, show the match count and jump to the first hit.
- **Print article** — the “Print” action uses a clean reading layout and hides navigation, tags, annotations and the sidebar.
- **Original HTML download** — download the `original.html` archive from the detail view as an attachment; it is never rendered in the page.
- **Data audit** — `reading_audit` checks missing article/original files, original hash mismatches, annotation-count mismatches, orphan clip directories and missing trash directories.
- **Inbox UI** — unread / reading / read / archived, search, tag filters, collection filters, bulk actions, sorting, pinning, paged list loading, trash, RSS import, bookmarklet, reader settings, article outline, reading view, previous/next navigation, image lightbox, related-article suggestions, copy link, copy Markdown, export Markdown; list and detail show word count and estimated reading time.
- **Highlights and notes** — select text to highlight it (yellow / green / blue / red) and add a note. Anchors use quote + surrounding context, so a re-clip re-locates them automatically; missing text becomes stale instead of landing on the wrong sentence. Markdown export includes active annotations. The selection toolbar’s “Copy citation” action produces the quote, title/source, original URL and inbox deep link for pasting into notes or documents.
- **Article notes** — the detail view has a “My note” editor for up to 20k characters; notes are full-text indexed and travel with Markdown/EPUB exports and backups; the agent can save or clear them with `reading_note`.
- **Global highlight library** — “Highlights” in the top bar collects annotations from every clip, supports quote/note search and color filters, opens the matching article at the highlighted passage, and exports the current result as Markdown.
- **Daily highlight review** — “Today’s review” in the highlights panel resurfaces up to five older highlights each day, preferring ones never reviewed or reviewed longest ago. “Got it” records a review count, “Skip” moves on, and “Open article” returns to the source passage. Fully local; no model call.
- **Reading stats** — “Stats” shows article counts by status, total words, annotations, collections and trash, a 14-day clipping activity chart (click a bar to filter by date), plus top tags and source sites that filter the list when clicked. It also shows today’s read count against `DSH_READING_INBOX_DAILY_GOAL` and the consecutive-day reading streak.
- **Local full-text search** — CJK is indexed as unigrams + bigrams, Latin as words; title, tags and annotations are boosted, annotation quotes and notes plus AI translations are searchable, and matched terms are highlighted in results. No model call.
- **Search grammar and saved views** — `tag:security`, `is:unread`, `is:pinned`, `is:bookmark`, `collection:reading-list`, `site:example.com`, `feed:feed-name`, `title:keyword`, `author:name`, `date:2026-12-01`, `after:2026-01-01`, `before:2026-12-31`, `has:highlight`, `has:note` (annotation or article note), `has:image`; results include a matched snippet; save frequent queries as views and rename them. The agent can call `reading_views` and pass a `view` name to `reading_search` / `reading_list`.
- **Agent tools** — `reading_clip`, `reading_save_text`, `reading_search`, `reading_list`, `reading_views`, `reading_tags`, `reading_stats`, `reading_report`, `reading_note`, `reading_audit`, `reading_collections`, `reading_export`, `reading_import`, `reading_import_feed`, `reading_feeds`, `reading_repair`, `reading_read`, `reading_update`, `reading_bulk`, `reading_trash`, `reading_highlight`, `reading_enrich`, `reading_translate`, `reading_digest`, `reading_rules`, `reading_links`, `reading_answer`.
- **Slash command** — `/inbox <url> [tag1,tag2]` without leaving the conversation.
- **Chinese-web friendly** — detects GBK / GB2312 / UTF-8 / Big5 so pages do not turn into mojibake.
- **Safe defaults** — http/https only; every redirect hop is re-validated; DNS answers are checked again at connect time (DNS rebinding defense); loopback, private networks, CGNAT, link-local and cloud metadata addresses are rejected; hard caps of 5 MB, 20 seconds and 5 redirects. Browser rendering is off by default and only starts when you tick “Browser render” or set `DSH_READING_INBOX_BROWSER_FALLBACK=1`; browser requests pass the same private-network checks.
- **Local-first** — no telemetry, no account, no third-party service.
- **Exportable** — Markdown with YAML frontmatter, ready for Obsidian / Logseq / any notes folder.

## Install

Requires **DSH 0.2.x or 0.3.0-rc.3+ (< 0.4.0)** and **Node.js >= 22.12**. DSH 0.2.2 itself requires Node.js >= 24.9 and DSH 0.3 requires Node.js >= 24.22.3, so the DSH runtime is the effective floor.

From npm:

```sh
dsh plugin --profile web add dsh-reading-inbox
```

> pnpm's supply-chain policy waits before adopting a freshly published version. If an install right after a release picks the previous version, pin it: `dsh plugin --profile web add dsh-reading-inbox@0.150.0`.

From GitHub:

```sh
dsh plugin --profile web add github:Bit0620/dsh-reading-inbox
```

Local development:

```sh
dsh plugin --profile web add file:/absolute/path/to/dsh-reading-inbox
```

Restart `dsh web`. A **Read-later library** row appears in the sidebar, and `/inbox` is available in chat.

> DSH Desktop manages its own profile. If the row does not appear after a CLI install, install `dsh-reading-inbox` through **Plugins → Add plugin** in the desktop app, or install it into the profile the app uses.

## Usage

### In the inbox

1. Paste a URL into the top bar and press Enter; use “Paste text” for content without a URL.
2. “Export” downloads all clips as JSON; “EPUB” exports a readable e-book; “Backup” writes a local snapshot under the data directory’s `exports/`; “Import” restores a previous JSON export, accepts a browser bookmark HTML file, or imports multiple `.md` files. Click an item to read it; mark read, archive, copy the link, export Markdown, download the original HTML, or edit tags on the right.
3. Select text in the article: a highlight toolbar appears. Pick a color, add an optional note, and save.
4. The search box searches title, body, tags, source, collections, annotation quotes and notes as you type. Combine `tag:`, `is:`, `collection:`, `site:`, `after:`, `has:highlight` and `has:note` filters when needed; use the sort control below the search box.
5. Save the current query as a view below the search box; one click restores the same filters, and ✎ renames the view.
6. Use “＋ 合集” on the left to create a collection; add the open article to a collection at the bottom of its detail view. Click a collection name to see only its clips; ✎ renames it; × deletes the collection without deleting any clip.
7. Click any tag to filter by it; the filter bar can rename or delete that tag (renames merge into an existing tag); click a highlight or “Locate” in the annotation list to jump back to the source sentence.
8. Press “AI 摘要” in the detail view to generate a summary and auto tags; press again to regenerate. Your own tags are kept, while the previous AI tags are replaced.
9. Reading progress saves itself: about a second after scrolling stops the plugin records the position, and reopening the article returns there. The list shows a percentage and progress bar.
10. Tags show their source: AI tags carry an “AI” badge, and hovering distinguishes manual, default and automatically extracted tags. Regenerating a summary only replaces AI tags.
11. “Delete” in the detail view moves a clip to the trash; the “Trash” button in the top bar lets you restore it, delete it permanently, or empty the trash. Original snapshots and annotations come back after restore.
12. “Bulk” in the top bar switches the list to multi-select: check several clips or select all to change status, add tags, add them to or remove them from a collection, or move them to the trash together. Press Esc to leave bulk mode.
13. “RSS” in the top bar accepts an RSS/Atom feed URL, imports its latest entries and saves the subscription; the left panel shows feed chips, each can be refreshed individually, its “Full text” toggle enables automatic full-text fetching for that feed, “Refresh feeds” refreshes all, × unsubscribes while keeping imported clips, “Import” also accepts `.opml`, and “OPML” exports the subscription list.
14. “Bookmark” opens the bookmarklet tool; drag its button to your bookmarks bar and click it on any page to open the inbox and clip the current URL.
15. Use the reader settings in the detail view to change font size, line height, body font (system/宋体/黑体/楷体), page width, paragraph spacing and first-line indent; the choices are stored in the browser.
16. Articles with multiple headings get an automatic “Contents” outline; click an entry to jump to that section.
17. Use “Find in article” in the detail view to highlight every match and show the match count.
18. “Original HTML” in the detail view downloads the saved archive as an attachment; it is never rendered in the page.
19. “Print” in the detail view uses a clean reading layout and hides navigation, tags, annotations and the sidebar.
20. “Listen” in the detail view reads the article with the system voice and highlights the current block; pause/resume, previous/next sentence, rate and voice can be changed, and starting again resumes from the last heard sentence.
21. Pasting a URL creates a “to fetch” placeholder immediately and fetches the article in the background; the detail view refreshes on success, while failures keep the placeholder, show the reason and leave the “Fetch article” retry button.
22. “Today” in the top bar picks five clips from the unread/reading pool, favouring older saves, short reads and articles already in progress; “Another batch” reshuffles and clicking an entry opens it.
23. An empty library on first open shows the “Welcome” guide with a sample article, the bookmarklet and an import path; “Guide” in the top bar reopens it later.
24. Importing Pocket CSV, Instapaper CSV or Wallabag JSON keeps title, URL, tags, saved time and archived state, creating placeholders that can be fetched on demand.
25. (Optional) Load the `extension/` directory via `chrome://extensions` and open the options page to set the inbox address. Click the toolbar icon (or press `Ctrl+Shift+Y`) to save the current page immediately, reading the browser-rendered DOM first; right-clicking a link or selection still opens the inbox with the content prefilled, and right-clicking the toolbar icon returns to settings.
26. Outside input fields, press `?` for the shortcut panel; `/` searches, `j`/`k` move between articles, `m` toggles read/unread, `a` archives, `p` pins and `t` starts or pauses listening. Esc closes panels or returns to the list, and shortcuts are ignored while typing.
27. Ask the agent “what do my saved articles say about X?” and it can call `reading_evidence` for cited passages. Deep links (`?open=<id>&quote=<text>` or `?annotation=<id>`) open the reader, highlight the quote or jump to the annotation.
28. In “Highlights”, click “Today’s review” to see up to five older highlights. “Got it” records a review, “Skip” moves to the next one, and “Open article” returns to the source passage. Review counts are stored in the local annotation file.
29. Click “Obsidian” in the top bar to download `dsh-reading-inbox-obsidian.zip`; unzip it and put the `阅读箱/` folder into your vault. Notes carry frontmatter, annotations and working relative paths to local images.
30. “Stats” shows today’s read count against `DSH_READING_INBOX_DAILY_GOAL` (default 3) and the consecutive-day streak. Marking an article read or reaching 100% records the day.
31. When an SPA or JavaScript-rendered page yields no article, tick “Browser render” next to the URL before saving to render it with installed Chrome/Edge; set `DSH_READING_INBOX_BROWSER_FALLBACK=1` for automatic retries. The first use starts the local browser; if none is installed, the error points to `DSH_READING_INBOX_BROWSER_PATH`.
32. “AI 翻译” in the detail view generates a Chinese translation and stores it locally; the button toggles between original and translation. It is hidden when no DSH default model is configured.
33. Use “Rules” in the top bar (or ask the agent to call `reading_rules`) to create an automation rule such as “add tag AI and archive clips whose title contains AI”; preview matches or apply the current rules to existing clips.
34. Paste a PDF URL to extract page text into Markdown; scanned or encrypted PDFs may yield no text, so keep the source link or use a dedicated PDF tool.
35. The detail view lists original-version downloads; after several refreshes you can download old snapshots to compare changes.
36. To check link rot, ask the agent to call `reading_links`; it returns checked/broken counts and per-link status.
37. For a direct “what do my saved articles say about X?” answer, `reading_answer` returns a grounded answer plus citation deep links; it explicitly says when no evidence is found.
38. A feed chip's “Filter” action sets include/exclude keywords; refresh only imports matching entries, with exclude taking priority.
39. The Stats panel's “Check links” button checks the latest 100 URLs and lists broken links with status codes; “Weekly report” in the same panel produces a local 7-day reading summary.
40. JSON/full backups preserve reading-goal days, AI translations, feed filters, automation rules and archived original snapshots across machines.

### Ask the agent

```text
Clip https://example.com/article into my read-later library, tags: architecture, reading
```

```text
Search my saved articles about SSRF and read the key paragraphs
```

```text
What do my saved articles say about SSRF defence? Quote the source text.
```

The agent calls `reading_evidence` and answers with cited passages, sources and deep links instead of relying on memory.

```text
Mark that article as read and add the tag security
```

The model calls `reading_clip`, `reading_search`, `reading_read`, `reading_update`, `reading_highlight`, `reading_enrich` and `reading_translate`. The plugin adds a system-prompt section explaining when to use them.

### Slash command

```text
/inbox https://example.com/article architecture, reading
```

Command output is shown in the UI only; the full article is not pushed into model context.

## Tools

| Tool | What it does |
| --- | --- |
| `reading_clip` | Fetch a URL, extract the article, save Markdown + original HTML, update the index. Duplicate URLs return the existing clip; `force: true` re-fetches; `assets: 'local'` downloads article images; `render: 'browser'` renders SPA/anti-bot pages with installed Chrome/Edge, while `render: 'auto'` retries after a normal fetch fails. |
| `reading_search` | Full-text search with `tag:` / `is:` / `collection:` / `site:` / `title:` / `author:` / `after:` / `before:` / `has:highlight` / `has:note` grammar, status/tag/collection filters, `sort` and pagination; annotation quotes and notes are searchable; pass `view` to reuse a saved view; returns metadata plus a matched snippet, not the body. |
| `reading_list` | List by date, filtered by status/tag/collection or a saved `view`, with `sort` (recent/oldest/title/words/progress). |
| `reading_views` | List saved views (name, query, id) so the agent can choose one for `reading_search` / `reading_list`. |
| `reading_tags` | Manage tags: `list` with counts, `rename` with `from`/`to` (merges into an existing tag), `delete` with `tag` to remove it everywhere. |
| `reading_stats` | Summarize the inbox: status counts, total words, annotations, article notes, collections, trash, top tags and top sources. |
| `reading_report` | Generate a local reading report for the last N days (default 7, 1–90): new clips, words, read articles, active days, top tags/sites, no AI call. |
| `reading_note` | Save or clear a per-article note (up to 20k characters; empty string clears); notes are full-text indexed and kept in exports. |
| `reading_audit` | Audit the data directory: missing article/original files, original hash mismatches, annotation-count mismatches, orphan clip directories and missing trash directories. |
| `reading_collections` | Manage collections (custom lists): `list` / `create` / `update` / `delete` / `add` / `remove`; `add` and `remove` take a collection id and a clip id. Deleting a collection removes membership only, never the clips. |
| `reading_export` | Export a backup under the data directory’s `exports/`: `format` is `json` / `markdown`, with optional `ids` / `view` selection and original HTML in JSON. Returns path, bytes and sha256, not the archive body. |
| `reading_import` | Restore a JSON backup from `exports/` or `imports/`; duplicate URLs/ids are skipped and per-clip errors are reported. |
| `reading_import_feed` | Import the latest RSS/Atom entries as placeholder clips with title, summary, author, date and source; up to 100 entries, duplicates skipped. Pass `fullText: true` to fetch full bodies now and enable auto full text for the subscription (up to 10 per refresh). |
| `reading_feeds` | Manage saved subscriptions: `list`, `refresh` one feed (with `id`) or all feeds, `update` title, auto full text, include/exclude keyword filters or a per-feed refresh interval (with `id`, plus `title`, `fullText`, `refreshMinutes`, `includeKeywords` or `excludeKeywords`), `markRead` marks all unread clips in one subscription as read (with `id`), `remove` a subscription while keeping imported clips. |
| `reading_repair` | Check and repair offline images: missing local assets are re-downloaded from their recorded source URL, remaining remote images are localized; `dryRun: true` reports without writing. |
| `reading_read` | Read a Markdown slice by id; use `offset` / `nextOffset` for long articles and `hasMore` to know whether it is complete. It also returns the article’s annotations and note, so the agent need not call `reading_highlight list` separately. |
| `reading_update` | Change status, tags or pinned state. Status: `unread` / `reading` / `read` / `archived`; supplied tags are recorded as user tags; `pinned` controls pinning. |
| `reading_bulk` | Bulk operations: `update` changes status, adds/removes tags, or adds/removes a collection for many clips; `trash` moves many clips to the trash (recoverable). `ids` accepts up to 200 clips. |
| `reading_trash` | Manage the trash: `list`, `delete` (move to trash, reversible), `restore`, `purge` (delete one permanently), `empty` (delete everything in the trash permanently). |
| `reading_highlight` | Create/list/update/delete highlights and notes. `action` is `create` / `list` / `update` / `delete`; `create` takes a `quote` from the article (plain text or Markdown; formatting is stripped, or pass `startOffset`/`endOffset`), plus optional `note` and `color`. |
| `reading_save_text` | Save pasted text / Markdown / HTML as a clip; use it for login walls, paywalled snippets, selections, or notes with no fetchable URL. Provide at least one of `text` / `markdown` / `html`. |
| `reading_enrich` | Generate a Chinese summary and auto tags with the DSH default model, store them in `meta.json` and re-index the clip; requires a configured default model. |
| `reading_translate` | Translate a clip into Chinese Markdown with the DSH default model and cache it in `translation.md`; requires a configured default model. |
| `reading_rules` | Manage automation rules: keyword matching on title/URL/site/body with auto tags, status, pin or collection; preview matches and apply to existing clips. |
| `reading_links` | Batch-check saved clip URLs and report broken or unreachable links. |
| `reading_answer` | Retrieve evidence and ask the DSH default model for a grounded answer with citation deep links. |
| `reading_digest` | Generate a Chinese Markdown reading digest for unread clips or explicit `ids` with the DSH default model, up to 20 per call. |

## Configuration

Set these in the shell that starts DSH, or in the profile's `.env`, then restart.

| Variable | Default | Meaning |
| --- | --- | --- |
| `DSH_READING_INBOX_DIR` | `~/.dsh/reading-inbox` | Data directory; the legacy `~/.dsh-reading-inbox` is used while the new directory has no data |
| `DSH_READING_INBOX_TIMEOUT_MS` | `20000` | Per-fetch timeout |
| `DSH_READING_INBOX_MAX_BYTES` | `5242880` | Max page size (5 MB) |
| `DSH_READING_INBOX_MAX_MARKDOWN_CHARS` | `400000` | Max Markdown chars per article; longer content is truncated and flagged |
| `DSH_READING_INBOX_BACKUP_MAX_BYTES` | `104857600` | Per-file limit for creating and restoring JSON backups (100 MB); use views or selected clips to export larger libraries in batches |
| `DSH_READING_INBOX_PDF_MAX_PAGES` | `200` | Max PDF pages extracted during clipping |
| `DSH_READING_INBOX_MAX_REDIRECTS` | `5` | Max redirects |
| `DSH_READING_INBOX_ASSETS` | `remote` | Set to `local` to download article images into the clip `assets/`; can also be set per clip with the `assets` tool argument or the UI checkbox |
| `DSH_READING_INBOX_ASSET_MAX_BYTES` | `5242880` | Max bytes per image |
| `DSH_READING_INBOX_ASSET_MAX_COUNT` | `50` | Max images localized per clip |
| `DSH_READING_INBOX_IMAGE_REFERER` | `on` | Referer policy for image downloads; set `off` to disable it entirely (privacy-first). Default sends the full article URL same-origin and only the origin cross-origin |
| `DSH_READING_INBOX_AI_MAX_CHARS` | `12000` | Max article characters sent to the model for a summary |
| `DSH_READING_INBOX_DAILY_GOAL` | `3` | Daily reading goal in articles for the stats panel |
| `DSH_READING_INBOX_ALLOW_PRIVATE` | `0` | Set to `1` to allow localhost/private targets; for local tests only |
| `DSH_READING_INBOX_USER_AGENT` | `dsh-reading-inbox/0.42 ...` | User-Agent for fetches |
| `DSH_READING_INBOX_PROXY` | falls back to `HTTPS_PROXY` / `HTTP_PROXY` | HTTP proxy URL, e.g. `http://127.0.0.1:7890`; used by normal fetches and browser rendering; the proxy resolves the destination |
| `DSH_READING_INBOX_BLOCK_FAKE_IP` | `0` | Set to `1` to reject Clash/Mihomo TUN fake-IPs in `198.18.0.0/15`; stricter, but fake-IP networks can no longer clip |
| `DSH_READING_INBOX_DEFAULT_TAGS` | empty | Default tags, comma-separated; used only when the user supplies none |
| `DSH_READING_INBOX_AUTO_BACKUP_DAYS` | `0` | Set to `1` to create one automatic backup per day under `exports/auto-backup-<date>.json` at startup; 0 disables |
| `DSH_READING_INBOX_AUTO_BACKUP_KEEP` | `7` | Number of automatic backups to retain |
| `DSH_READING_INBOX_REFRESH_FEEDS_MINUTES` | `0` | Refresh all RSS feeds every N minutes; 0 disables |
| `DSH_READING_INBOX_TRASH_RETENTION_DAYS` | `0` | Trash retention in days; when > 0, expired entries are purged at startup; 0 disables |
| `DSH_READING_INBOX_BROWSER_FALLBACK` | `0` | Set to `1`/`auto` to retry 401/403/405/429/503 or no-article results with installed Chrome/Edge; 0 disables |
| `DSH_READING_INBOX_BROWSER_PATH` | empty | Chrome/Edge executable path; when empty, Chrome then Edge are tried |
| `DSH_READING_INBOX_BROWSER_CHANNEL` | empty | `chrome` or `edge`, to restrict which installed browser is used |
| `DSH_READING_INBOX_BROWSER_TIMEOUT_MS` | `30000` | Browser navigation timeout |
| `DSH_READING_INBOX_BROWSER_LAUNCH_TIMEOUT_MS` | `15000` | Browser launch timeout |
| `DSH_READING_INBOX_BROWSER_SETTLE_MS` | `800` | Wait after page load for dynamic rendering, in milliseconds |

## Data layout

```text
~/.dsh/reading-inbox/
├── index.json                  # metadata index; rebuilt from clips/*/meta.json if corrupt
├── search-index.json           # regenerable MiniSearch cache; created on first start
├── views.json                  # saved search views
├── collections.json            # collection definitions
├── feeds.json                  # RSS/Atom subscriptions
├── trash.json                  # trash entries
├── trash/                      # trashed clip directories (recoverable)
├── exports/                    # reading_export backups
├── imports/                    # JSON backups to restore
└── clips/
    └── <id>/
        ├── article.md          # clean Markdown body
        ├── original.html       # latest original HTML snapshot (archive only, never rendered)
        ├── originals/          # previous original snapshots from re-clips
        ├── assets/             # optional localized article images
        ├── annotations.json    # highlights/notes (created on the first annotation)
        └── meta.json           # title, URL, author, date, tags and sources, status, annotation count, AI summary, reading progress, bookmark placeholder flag, original hash and versions
```

`index.json` is the article metadata index; `search-index.json` is a regenerable search cache (delete it and the next start rebuilds it). Back up the whole directory, or sync `clips/` and `index.json`; those two are enough to restore.

New installs use `~/.dsh/reading-inbox`. As long as the new directory has no data (no `index.json` and no `clips/`) and the legacy `~/.dsh-reading-inbox` has data, the plugin keeps using the legacy directory. When both directories contain data it prefers the new one and shows a one-time notice in the top bar; set `DSH_READING_INBOX_DIR` to choose explicitly. To migrate deliberately, merge the old directory's contents into `~/.dsh/reading-inbox`.

## Security and boundaries

- **Loopback only** — every route accepts `127.0.0.1` / `::1` only, and checks Host, Origin and `Sec-Fetch-Site`; cross-site requests get 403.
- **DSH host admission** — routes declare `auth: 'required'` and support both DSH 0.2.2 `connection.requestRejection` and 0.2.3 `connection.admit`; requests rejected by the host never reach plugin routes.
- **SSRF fence** — each redirect hop is re-resolved and re-validated; the DNS answer is checked again when the socket connects, closing the DNS rebinding window; loopback, private networks, CGNAT, link-local, multicast and cloud metadata addresses are rejected.
- **Clash/Mihomo TUN exception** — fake-IPs in `198.18.0.0/15` are allowed by default, because blocking them would break clipping for many Chinese networks. In fake-IP mode the local pre-check only sees the fake address and cannot learn the real destination, so SSRF protection then depends on the proxy's routing rules. Set `DSH_READING_INBOX_BLOCK_FAKE_IP=1` to reject the range. With an HTTP proxy the destination is resolved by the proxy; use a trusted proxy.
- **Bounded fetches** — hard limits of 5 MB, 20 seconds and 5 redirects.
- **Raw HTML is never rendered** — `original.html` is an archive; the UI renders Turndown Markdown through a `sanitize-html` allowlist.
- **No credentials** — the plugin does not read, store or print account passwords, and does not reuse page login sessions.
- **AI is opt-in egress** — only when you press “AI 摘要” (including bulk), “AI 翻译”, or call `reading_enrich` / `reading_translate` / `reading_digest` is article text sent to the model provider configured in your DSH profile. Without AI there are no model requests; clipping, search and annotations stay local.
- **No telemetry** — the only network requests are the URLs you explicitly clip.
- **Copyright** — keep a personal reading copy only; do not use this to redistribute copyrighted content.

## Verify (source checkout)

These commands run from a source checkout; the npm package ships runtime files only, without tests or development scripts.

```sh
npm install
npm test
npm run verify
```

`npm run verify` starts a local test page and walks the whole path: fetch → extract → index → search → read → annotate → export. It prints machine-readable JSON.

`npm run bench:hasnote` compares the two `has:note` paths: the old one reads and parses every clip's `annotations.json`, the new one reads `annotationNoteCount` from the index. It defaults to 2,000 clips with an annotation note on every tenth; pass a size to change it, e.g. `node bench/hasnote.mjs 5000 10`.

Local UI:

```sh
npm run seed     # write four demo articles into .dev-inbox
npm run dev      # http://127.0.0.1:4173/dsh-reading-inbox/
```

See [VERIFY.md](VERIFY.md) for the end-to-end check inside a real DSH.

## Development

```sh
npm run build:client   # rebuild client/client.js with esbuild
npm test               # 297 tests (5 real-browser tests are skipped unless DSH_READING_INBOX_TEST_BROWSER=1): extraction, rendering, SSRF/DNS checks, browser fallback with redirect/worker guards, annotation anchoring, store races, search (including annotations), search-cache/corrupt-index recovery, data-directory compatibility and collision notices, evidence splitting/ranking/budget, deep links and citation rendering, routes, DSH host admission, assets, AI parsing/enrichment, reading progress and sorting, tag sources and tag management, bookmark import with truncation notices, RSS/Atom import, subscription management, auto full text (cap and backfill), OPML, Chinese-site containers, lazy images and Referer, stats, audit, agent views, collections, backup import/export with skipped-body reports and size limits, auto-backup completion, archive versions and repair, corrupt-trash recovery, bulk actions, selected export, note append and replacement messages, TTS survival across same-article renders, reading annotations in read tool, extension manifest/one-click clip/icons/health/unreachable and restricted-page notices, client bundle, copy-citation UI, panel retry and Escape-in-input protection
npm run verify         # end-to-end self-check
npm run demo:gif       # regenerate docs/demo.gif
npm run store:assets   # regenerate extension icons, store screenshots and promo tiles
npm run package:extension # build dist/dsh-reading-inbox-extension-<version>.zip
```

Layout:

- `index.js` — DSH plugin entry: tools, routes, command, system prompt.
- `src/store.js` — clipping, Markdown files, index, search, status.
- `src/markdown.js` — Readability + Turndown + sanitize-html.
- `src/fetch.js` — redirect loop, SSRF checks, charset detection, byte caps.
- `src/routes.js` — loopback-only HTTP routes and JSON API.
- `src/tools.js` — `reading_*` tools.
- `web/` — the inbox UI (plain HTML/CSS/JS, no build).
- `src/client.js` — DSH sidebar entry that frames `web/`.

## Limits and roadmap

0.150.0 is deliberately small:

- [x] Persisted search index: `search-index.json` loads on startup and only changed clips are reindexed; a corrupt `index.json` is rebuilt from `clips/*/meta.json`.
- [x] Extension toolbar one-click clipping and `Ctrl+Shift+Y` shortcut; settings remain reachable from the toolbar context menu.
- [x] Every search result carries an inbox deep link, `reading_answer` citations include the quote/heading, and the selection toolbar can copy a full citation.
- [x] SPA / JavaScript-rendered / anti-bot pages can optionally render through installed Chrome/Edge (`DSH_READING_INBOX_BROWSER_FALLBACK`, the “Browser render” checkbox, or `reading_clip render`); authenticated walls still work best with the extension or pasted text.
- [x] Browser rendering validates URLs, redirects and subresources, and blocks Worker, SharedWorker, WebSocket, WebRTC and WebTransport; it still uses Chromium's own DNS resolution and does not provide the socket-level DNS pinning of normal fetches, so keep it off or use a trusted proxy for high-security use.
- [x] Images can be downloaded into `clips/<id>/assets/` with provenance; full CSS/font page mirroring is still out of scope.
- [x] Chinese-site content roots (WeChat/Zhihu/CSDN/Juejin/Jianshu) and lazy images (`data-*` / `srcset` / noscript / Referer).
- [x] PDF full-text clipping (page-by-page text extraction with page headings; scanned/encrypted PDFs still need a dedicated tool).
- [x] Original version history (download current and archived `originals/` snapshots from the detail view).
- [x] Link health check (`reading_links` batch URL status and broken-link report).
- [x] AI evidence answer (`reading_answer` grounded answers with citation deep links).
- [x] RSS keyword filters (include/exclude keywords per feed).
- [x] One-click link check from the Stats panel (`/api/links/check`).
- [x] Browser bookmark HTML import (placeholders with fetch-on-demand).
- [x] Optional Manifest V3 browser extension (toolbar click or shortcut saves the current page, while link/selection right-clicks open the inbox; loopback addresses only).
- [x] Local backup/restore is built in; cross-device sync is still out of scope and the directory remains portable.
- [x] AI summary and auto tags (optional, uses the DSH default model).
- [x] AI translation (optional, preserves Markdown structure, paragraph chunking and local translation cache).
- [x] Bulk AI summaries (up to 20 clips per batch with per-clip results).
- [x] Paged list loading (load more beyond 100 clips with loaded/total count).
- [x] Clipping activity chart (last 14 days in the stats panel).
- [x] Related-article suggestions (offline similarity by tags, site and title terms).
- [x] More search filters (`is:bookmark` for placeholders, `has:image` for image clips).
- [x] JSON Feed support (RSS 2.0 / Atom / JSON Feed all import through one path).
- [x] Exact `date:` search filter (click an activity bar to filter that day).
- [x] Full backup ZIP (bundle.json + original HTML + local images, importable elsewhere; can export selected clips only).
- [x] Image lightbox (click an article image to enlarge; Esc/background closes).
- [x] CSV export (title/URL/tags/status/words/progress for selected clips).
- [x] Bulk URL import (one URL per line, up to 50, with success/duplicate/failure counts).
- [x] OPML categories preserved as feed tags and exported back.
- [x] Markdown frontmatter (title/tags/url on import).
- [x] Reading progress and resume (percentage, character offset, anchor text, list progress bar).
- [x] Listen (TTS): system voices, sentence stepping, block highlight, pause/next/previous/rate/voice, per-article resume.
- [x] Save the link first: instant placeholder, background fetch, failure reason and retry, resume after restart.
- [x] Daily review: five picks from the unread/reading pool, favouring older, short and in-progress clips, with reshuffle.
- [x] Chinese typography: font, page width, paragraph spacing and first-line indent stored in the browser.
- [x] First-run guide: three-step empty-library onboarding with a sample article, reopenable any time.
- [x] Read-later migration: Pocket / Instapaper CSV and Wallabag JSON, keeping tags, time and archive state.
- [x] Keyboard shortcuts and accessibility (`?` help, j/k navigation, m/a/p/t actions, focus returns to the reader, `role="alert"` errors, reduced motion).
- [x] Agent evidence retrieval (`reading_evidence`: cross-clip paragraph ranking, annotation merge, character budget, Markdown citations and `?open=` deep links; fully local).
- [x] Tag sources (user / default / page extraction / AI), with AI tags marked and safely regenerated.
- [x] Saved views for the agent (`reading_views` plus a `view` parameter).
- [x] Collections/lists (`reading_collections`, `collection:` search, left-panel collection bar).
- [x] File-based agent backup/restore (`reading_export` / `reading_import`, JSON/Markdown, paths confined to the data directory).
- [x] Immutable original versions (`originals/` + `meta.originalVersions`) and missing-image repair (`reading_repair`).
- [x] Matched terms are highlighted in search results; ranking is still local BM25-style, not semantic search.
- [x] Trash (soft delete + restore + permanent delete/empty, UI and `reading_trash` tool).
- [x] Bulk actions (multi-select status/tags/collection/trash with `reading_bulk` tool).
- [x] RSS/Atom import and subscription management (placeholders, refresh one/all, unsubscribe keeps clips).
- [x] Per-subscription auto full text (feed chip “Full text” toggle; new and pending entries fetched on refresh, up to 10 per run, failures stay as placeholders).
- [x] List sorting (newest/oldest/published/title/words/progress, `sort` argument for agents).
- [x] Reading overview (top-bar word/annotation stats and the `reading_stats` tool).
- [x] OPML subscription import/export (migrate RSS subscription lists).
- [x] Browser bookmarklet (clip a link or capture the current selection from the bookmarks bar).
- [x] Reader settings (font size/line height/theme, persisted in localStorage).
- [x] AI reading digest (topic-grouped digest of unread clips from the stats panel).
- [x] Reading navigation (previous/next in the current list order).
- [x] Reset reading progress (clear from the detail view; reading returns to unread).
- [x] Bulk pin/unpin (applied from the bulk bar).
- [x] `reading_digest` agent tool (AI digest of unread clips or explicit ids).
- [x] Article outline (automatic H1–H3 table of contents with jump links).
- [x] Data audit (missing files, original hashes, annotation counts, orphan directories, `reading_audit`).
- [x] Reading progress updates status automatically (unread → reading → read; archived stays archived).
- [x] In-article find (keyword highlighting, match count and first-hit jump).
- [x] Original HTML download (attachment only, never rendered in the page).
- [x] Collection rename (✎ in the left collection bar).
- [x] One-click local backup (`exports/` snapshot with path and sha256).
- [x] Automatic daily backup (once per day at startup, configurable retention).
- [x] Print article (clean reading layout, no navigation/tags/annotations/sidebar).
- [x] Bulk mode select all / clear selection.
- [x] Rename saved views (✎ on the view chip).
- [x] Bulk remove from a collection (“Remove” in the bulk bar).
- [x] Markdown file batch import (multiple `.md` files).
- [x] JSON backups include RSS subscriptions (export/restore).
- [x] EPUB export (all clips, with table of contents, source links and local images).
- [x] Periodic RSS refresh (`DSH_READING_INBOX_REFRESH_FEEDS_MINUTES`).
- [x] Bulk placeholder fetch (fills bookmark/RSS placeholder bodies, up to 50 at a time).
- [x] Automatic trash retention (purges entries past the configured retention window at startup).
- [x] Feed unread counts (each feed chip shows unread/total).
- [x] Reading-time estimate (word count at 350 per minute in list and detail).
- [x] Copy Markdown (title and body from the detail view).
- [x] Pin clips (pin/unpin in detail; pinned clips sort first and survive backup import/export).
- [x] `is:pinned` search filter (list pinned clips only).
- [x] Feed filter in the list toolbar, with a `feed:` search filter that saved views can capture.
- [x] RSS autodiscovery (find a feed from `<link rel="alternate">` on a blog page).
- [x] Backup management panel (list `exports/*.json`, restore, download or delete).
- [x] Bulk export selected clips (“Export” in the bulk bar, in JSON, Markdown, CSV, EPUB or full ZIP).
- [x] Bulk tag removal (“Remove tags” in the bulk bar removes tags from many clips at once).
- [x] Global highlight library (“Highlights” in the top bar lists annotations across clips, with search, color filters, click-to-locate and Markdown export).
- [x] Daily highlight review (up to five older highlights per day, preferring never/long-unreviewed; review counts, skip and open-article actions).
- [x] Obsidian export (one Markdown note per article with frontmatter/annotations, image attachments and a backlink index in one ZIP).
- [x] Reading stats panel (“Stats” shows status/word/annotation/collection/trash counts, top tags and source sites; click to filter).
- [x] Weekly report (the stats panel produces a local 7/14/30-day summary of new/read clips, article notes, active days, top tags and sites, with one-click copy; no AI needed).
- [x] Reading goal and streak (today’s read count vs. `DSH_READING_INBOX_DAILY_GOAL`, plus consecutive-day streak).
- [x] Annotation quotes and article notes in full-text search (`has:note` filter).
- [x] AI translation text in full-text search (translated clips are searchable in Chinese).
- [x] Tag management (global rename/merge and delete, `reading_tags` tool and filter-bar actions).
- [x] Automation rules (`reading_rules`: keyword matching on title/URL/site/body with auto tags, status, pin or collection).
- [x] Tag input autocomplete shared by clip, paste, bulk add/remove and detail editing.

## License

MIT © 2026 Bit0620. See [LICENSE](LICENSE).
