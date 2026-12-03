import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'

const fixture = await readFile(new URL('../test/fixtures/article.html', import.meta.url), 'utf8')

const demos = [
  {
    path: '/designing-a-reading-inbox',
    title: '如何设计一个真正会被使用的阅读箱工具',
    site: '产品笔记',
    tags: ['产品', '阅读'],
    status: 'unread',
  },
  {
    path: '/local-first-software',
    title: 'Local-first software：为什么你的数据应该留在本机',
    site: 'Ink & Switch',
    tags: ['local-first', '架构'],
    status: 'reading',
  },
  {
    path: '/markdown-as-a-database',
    title: '把 Markdown 当作数据库：足够好，还是刚刚好？',
    site: 'Engineering Notes',
    tags: ['markdown', '工具'],
    status: 'read',
  },
  {
    path: '/ssrf-in-node',
    title: 'Node.js 里的 SSRF：从 URL 校验到重定向链',
    site: 'Security Lab',
    tags: ['security', 'node'],
    status: 'archived',
  },
]

function pageFor(demo) {
  return fixture
    .replaceAll('测试文章：阅读收件箱', demo.title)
    .replaceAll('示例站', demo.site)
    .replace('https://example.com/articles/reading-inbox', `https://example.com${demo.path}`)
}

const server = createServer((req, res) => {
  const demo = demos.find(item => req.url === item.path)
  if (demo === undefined) {
    res.writeHead(404)
    res.end('not found')
    return
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(pageFor(demo))
})

const port = await new Promise((resolve, reject) => {
  server.once('error', reject)
  server.listen(0, '127.0.0.1', () => resolve(server.address().port))
})

const config = loadConfig({
  ...process.env,
  DSH_READING_INBOX_DIR: process.env.DSH_READING_INBOX_DIR || fileURLToPath(new URL('../.dev-inbox/', import.meta.url)),
  DSH_READING_INBOX_ALLOW_PRIVATE: '1',
})
const inbox = new ReadingInbox(config)
await inbox.ready()

for (const demo of demos) {
  const clip = await inbox.clip(`http://127.0.0.1:${port}${demo.path}`, { tags: demo.tags })
  await inbox.update(clip.id, { status: demo.status })
  console.log(`${clip.id}  ${demo.title}  (${demo.status})`)
}

await new Promise(resolve => server.close(resolve))
console.log(`seeded ${demos.length} clips into ${inbox.dir}`)
