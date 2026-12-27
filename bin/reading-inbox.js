#!/usr/bin/env node
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import manifest from '../package.json' with { type: 'json' }
import { startLocal } from '../src/local-server.js'

try {
  const { values } = parseArgs({ options: {
    port: { type: 'string', default: '4173' },
    'data-dir': { type: 'string' },
    'show-codes': { type: 'boolean' },
    version: { type: 'boolean', short: 'v' },
    help: { type: 'boolean', short: 'h' },
  } })
  if (values.version) {
    console.log(manifest.version)
  } else if (values.help) {
    console.log('reading-inbox [--version] [--port 4173] [--data-dir <目录>]\n仅监听 127.0.0.1，默认库 ~/.reading-inbox。端口 0 自动分配。Ctrl+C 退出。')
  } else {
    if (!/^\d{1,5}$/.test(values.port)) throw new Error('请使用数字端口，例如 --port 4173')
    if (!process.stdout.isTTY && !values['show-codes']) {
      throw new Error('为防连接码写入日志，请在交互终端运行。仅受信的管道可显式指定 --show-codes。')
    }
    const service = await startLocal({ port: Number(values.port), dataDir: values['data-dir'] })
    console.log('阅读箱独立预览版 v' + manifest.version + '  ' + service.url)
    console.log('请将 Web code 粘贴到网页。扩展仅使用 Extension code。请勿分享或重定向终端输出。')
    console.log('Web code: ' + service.webCode)
    console.log('Extension code: ' + service.extensionCode)
    console.log('资料库 ' + service.dir + '\n按 Ctrl+C 或输入 q 回车停止服务。重启后需使用新码。')
    const input = createInterface({ input: process.stdin, terminal: false })
    const stop = () => {
      input.close()
      service.close().catch(() => {
        console.error('退出时写入未完成，请保留资料目录并检查可用空间与权限。')
        process.exitCode = 1
      })
    }
    input.on('line', line => { if (line.trim() === 'q') stop() })
    process.once('SIGINT', stop)
    process.once('SIGTERM', stop)
  }
} catch (error) {
  console.error(error.code === 'EADDRINUSE'
    ? '端口已被使用。请检查已有阅读箱，或用 --port 0 自动分配端口。'
    : '启动失败，使用 --help 查看用法。' + error.message)
  process.exitCode = 1
}
