import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { loadConfig } from '../src/config.js'
import { PREFIX, createRoutes } from '../src/routes.js'
import { ReadingInbox } from '../src/store.js'

const config = loadConfig({
  ...process.env,
  DSH_READING_INBOX_DIR: process.env.DSH_READING_INBOX_DIR || fileURLToPath(new URL('../.dev-inbox/', import.meta.url)),
})
const inbox = new ReadingInbox(config)
await inbox.ready()

const [route] = createRoutes({
  inbox,
  webDir: fileURLToPath(new URL('../web/', import.meta.url)),
})

const port = Number(process.argv[2]) || Number(process.env.PORT) || 4173
const server = createServer((req, res) => {
  Promise.resolve(route.handler(req, res)).catch(error => {
    if (!res.headersSent) {
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' })
      res.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }))
    } else {
      res.destroy()
    }
  })
})

server.listen(port, '127.0.0.1', () => {
  console.log(`dsh-reading-inbox dev UI: http://127.0.0.1:${port}${PREFIX}/`)
  console.log(`data dir: ${inbox.dir}`)
})
