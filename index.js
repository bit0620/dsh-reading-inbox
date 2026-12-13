import { fileURLToPath } from 'node:url'
import { createCompletion } from './src/ai.js'
import { loadConfig } from './src/config.js'
import { createHostGate, writeGateRejection } from './src/host-gate.js'
import { createRoutes } from './src/routes.js'
import { ReadingInbox } from './src/store.js'
import { registerTools } from './src/tools.js'

export const name = 'dsh-reading-inbox'
export const inject = ['webServer', 'tools', 'commands', 'systemPrompt']

const webDir = fileURLToPath(new URL('./web/', import.meta.url))

/**
 * Mount the read-later library: storage under ~/.dsh/reading-inbox, a web panel on
 * the host webserver, the reading_* tools, a /inbox command, and one system
 * prompt section so the model knows when to clip, save text, search, retrieve
 * evidence, annotate, bulk-edit, import/refresh feeds, manage tags, summarize
 * stats, audit data and enrich.
 */
export function apply(ctx) {
  const config = loadConfig()
  const inbox = new ReadingInbox(config, { complete: createCompletion(ctx) })

  void inbox.ready()
    .then(() => inbox.autoBackupIfDue())
    .catch(error => {
      console.error(`[dsh-reading-inbox] 初始化失败：${error instanceof Error ? error.message : String(error)}`)
    })

  void inbox.ready()
    .then(() => inbox.purgeExpiredTrash())
    .catch(error => {
      console.error(`[dsh-reading-inbox] 回收站清理失败：${error instanceof Error ? error.message : String(error)}`)
    })

  void inbox.ready()
    .then(() => inbox.resumeDeferredFetches())
    .catch(error => {
      console.error(`[dsh-reading-inbox] 后台抓取恢复失败：${error instanceof Error ? error.message : String(error)}`)
    })

  registerTools(ctx, { inbox })

  try {
    ctx.effect(() => {
      const minutes = Number(config.refreshFeedsMinutes) || 0
      if (minutes <= 0) return
      let refreshing = false
      const timer = setInterval(() => {
        if (refreshing) return
        refreshing = true
        void inbox.refreshFeeds()
          .catch(() => {})
          .finally(() => { refreshing = false })
      }, minutes * 60_000)
      timer.unref?.()
      return () => clearInterval(timer)
    }, 'dsh-reading-inbox: feed refresh timer')
  } catch (error) {
    console.warn(`[dsh-reading-inbox] feed refresh timer unavailable: ${error instanceof Error ? error.message : String(error)}`)
  }

  try {
    ctx.effect(() => {
      let timer = null
      let stopped = false
      let refreshing = false
      void inbox.ready().then(() => {
        if (stopped) return
        timer = setInterval(() => {
          if (refreshing) return
          refreshing = true
          void inbox.refreshDueFeeds()
            .catch(() => {})
            .finally(() => { refreshing = false })
        }, 60_000)
        timer.unref?.()
      }).catch(() => {})
      return () => {
        stopped = true
        if (timer !== null) clearInterval(timer)
      }
    }, 'dsh-reading-inbox: per-feed refresh timer')
  } catch (error) {
    console.warn(`[dsh-reading-inbox] per-feed refresh timer unavailable: ${error instanceof Error ? error.message : String(error)}`)
  }

  const gate = createHostGate(ctx)

  ctx.effect(() => {
    const routes = createRoutes({ inbox, webDir })
    const disposers = routes.map(route => ctx.webServer.register({
      ...route,
      // DSH 0.2.3 applies this route policy itself; older hosts ignore it and
      // the host gate check below still asks their Connection service.
      auth: 'required',
      handler: (req, res, peer) => {
        const status = gate.check(req)
        if (status !== undefined) {
          writeGateRejection(res, status)
          return
        }
        return route.handler(req, res, peer)
      },
    }))
    return () => {
      gate.dispose()
      for (const dispose of disposers) dispose()
    }
  }, 'dsh-reading-inbox: web routes')

  try {
    ctx.effect(() => ctx.commands.register({
      name: 'inbox',
      description: '保存网页到阅读箱（也可从侧栏打开）',
      input: { hint: '<url> [tag1,tag2]' },
      async handler({ rawInput }) {
        const input = String(rawInput ?? '').trim()
        if (input === '') {
          return { kind: 'error', text: '用法：/inbox <url> [tag1,tag2]；也可以从侧栏打开“阅读箱”。' }
        }
        const [url, ...rest] = input.split(/\s+/)
        const tags = rest.join(' ').split(/[,，]/).map(value => value.trim()).filter(Boolean)
        try {
          const result = await inbox.clip(url, { tags })
          if (result.duplicate) {
            return { kind: 'success', text: `《${result.title}》已经在阅读箱里（${result.id}）。` }
          }
          return {
            kind: 'success',
            text: `已保存《${result.title}》到阅读箱（${result.id}，${result.wordCount} 字）。从侧栏打开“阅读箱”即可阅读。`,
          }
        } catch (error) {
          return { kind: 'error', text: `剪藏失败：${error instanceof Error ? error.message : String(error)}` }
        }
      },
    }), 'dsh-reading-inbox: /inbox command')
  } catch (error) {
    console.warn(`[dsh-reading-inbox] /inbox command unavailable: ${error instanceof Error ? error.message : String(error)}`)
  }

  try {
    ctx.effect(() => ctx.systemPrompt.section({
      name: 'plugin:reading-inbox',
      order: 150,
      text: [
        '本机已安装阅读箱（dsh-reading-inbox）。',
        '当用户说“收藏 / 剪藏 / 阅读箱 / 保存这个链接”时，调用 reading_clip。若普通抓取只得到 SPA 壳、登录壳或反爬页，可传 render: "browser" 用本机 Chrome/Edge 重新渲染，传 render: "auto" 先普通抓取失败再回退；登录墙仍可能需要扩展或粘贴文本。',
        '当用户粘贴正文、选中文字，或内容没有可抓取的 URL 时，调用 reading_save_text（text/markdown/html 至少一个）。',
        '回答“我收藏的文章里怎么说/有没有提到…”这类问题时，优先调用 reading_evidence：它跨文章返回段落级证据，带标题、出处、Markdown 引用和可点击的阅读箱深链；引用时使用返回的 markdownCitation，不要改写引文。reading_search / reading_list / reading_read 的结果也带 inbox 深链，回答时保留给用户。需要列出文章、分页浏览或阅读单篇全文时，使用这些工具。',
        '需要复用保存的检索视图时，先用 reading_views 查看名称，再把 view 传给 reading_search 或 reading_list。',
        '当用户要求把文章分组、加入清单/合集/阅读队列时，调用 reading_collections：list 查看合集，create 建合集，add/remove 传合集 id 和 clip id，delete 删除合集（会自动移出文章）。检索合集也可以直接写 collection:合集名。',
        '当用户要求备份、导出全部/部分阅读箱时，调用 reading_export（文件写到数据目录 exports/，返回路径和 sha256，不把全文塞进上下文）；默认导出全部文章但不含原文 HTML 快照，凡是备份、迁移或完整备份的请求都必须传 includeOriginal:true；恢复或迁移时，先让用户把 JSON 放到数据目录 imports/，再调用 reading_import。',
        '当用户说离线文章图片坏了、缺图，或迁移数据目录后要检查归档时，调用 reading_repair；dryRun 只报告不写。',
        '当用户要求删除文章、恢复误删或清空回收站时，调用 reading_trash：delete 把文章移到回收站（可恢复），restore 还原，purge 彻底删除单篇，empty 清空回收站。',
        '当用户要求查看、重命名、合并或删除标签时，调用 reading_tags：list 查看标签计数，rename 传 from/to，delete 传 tag。',
        '当用户询问阅读箱总量、阅读进度或阅读统计时，调用 reading_stats 汇总篇数、字数、批注、合集、标签和来源。当用户询问本周读了什么、要阅读周报或阶段总结时，调用 reading_report；它纯本地计算，不调用模型。',
        '当用户要求给某篇文章写笔记、修改笔记或清空笔记时，调用 reading_note：传 clip id 和 note，空字符串表示清空；默认整段替换原笔记，仅在用户重写整篇时使用默认 replace，用户说“补充/追加/加一句”时传 mode:"append" 在新行追加。',
        '当用户怀疑数据丢失、迁移数据目录前后，或要求检查归档完整性时，调用 reading_audit 检查缺失文件、原文哈希、批注计数和孤儿目录。',
        '当用户给出 RSS/Atom 订阅地址，或要求订阅博客/新闻源时，调用 reading_import_feed 导入最新条目；条目先保存为占位文章，详情页可再抓取完整正文；传 fullText: true 可让新条目和该订阅的占位文章自动抓取正文并在以后刷新时保持。已保存的订阅可以用 reading_feeds 查看、刷新、开启/关闭自动抓取正文（update）、设置关键词过滤、重命名或一键全部已读（markRead）或退订。',
        '当用户一次要处理多篇文章（批量标记已读/未读、加标签、移入合集或删除）时，调用 reading_bulk：update 传 ids 和 status/addTags/removeTags/collectionId，trash 传 ids 批量移入回收站。', '当用户要求划线、高亮、批注、标记重点时，调用 reading_highlight：create 传 clip id 和原文中的 quote，可选 note/color；list 查看已有批注；update/delete 需要 annotationId。',
        '当用户要求总结、写摘要或自动打标签时，调用 reading_enrich；它使用 DSH 的默认模型，结果写回阅读箱。',
        '当用户要求翻译文章或做双语阅读时，调用 reading_translate；它使用 DSH 的默认模型，译文缓存到文章目录。',
        '当用户要求自动整理新文章时，调用 reading_rules 创建或管理关键词规则；规则只对之后的新剪藏生效。',
        '当用户要求直接回答收藏里关于某主题说了什么时，调用 reading_answer；它基于证据回答并返回引用深链。',
        '当用户要求生成阅读简报、每日摘要或未读文章总结时，调用 reading_digest；它使用 DSH 的默认模型输出 Markdown 简报。',
        '不要编造阅读箱里没有的内容；如果搜索没有结果，明确说没有保存过。',
      ].join(''),
    }), 'dsh-reading-inbox: system prompt')
  } catch (error) {
    console.warn(`[dsh-reading-inbox] system prompt section unavailable: ${error instanceof Error ? error.message : String(error)}`)
  }
}
