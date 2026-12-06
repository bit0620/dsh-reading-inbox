// Compares the pre-0.144.0 `has:note` implementation (read+parse every clip's
// annotations.json) with the cached annotationNoteCount path, on one library.
// Usage: node bench/hasnote.mjs [clips=2000] [annotatedEvery=10]
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadConfig } from '../src/config.js'
import { ReadingInbox } from '../src/store.js'

const N = Number(process.argv[2] ?? 2000)
const notedEvery = Number(process.argv[3] ?? 10)

const dir = await mkdtemp(join(tmpdir(), 'inbox-hasnote-'))
const inbox = new ReadingInbox(loadConfig({ DSH_READING_INBOX_DIR: dir }))

const body = i => Array.from({ length: 20 }, (_, p) =>
  `第${p + 1}段：文章 ${i} 讨论索引、缓存与检索在并发场景下的取舍。`).join('\n\n')

const ids = []
for (let i = 0; i < N; i++) {
  const clip = await inbox.saveText({
    title: `文章 ${i}`,
    url: `https://example.com/hn/${i}`,
    text: body(i),
    tags: ['压测'],
  })
  ids.push(clip.id)
}
await inbox.list({ limit: 5 })

let annotated = 0
for (let i = 0; i < N; i += notedEvery) {
  await inbox.addAnnotation(ids[i], {
    quote: '讨论索引',
    note: `第 ${i} 篇的批注笔记`,
  })
  annotated += 1
}
// One clip with an article-level note but no annotation note.
await inbox.saveNote(ids[1], '文章级笔记')

const median = times => times.slice().sort((a, b) => a - b)[Math.floor(times.length / 2)]

async function timeIt(fn, rounds = 5) {
  const times = []
  let total = 0
  for (let k = 0; k < rounds; k++) {
    const start = performance.now()
    const result = await fn()
    times.push(performance.now() - start)
    total = result.total
  }
  return { median: median(times), total }
}

// Old algorithm, reproduced verbatim: build the id set by reading every clip.
async function oldHasNote() {
  const noteIds = new Set()
  for (const item of inbox._clips) {
    const raw = await readFile(join(inbox.clipsDir, item.id, 'annotations.json'), 'utf8').catch(() => '')
    let annotations = []
    try {
      const parsed = JSON.parse(raw)
      annotations = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.annotations) ? parsed.annotations : [])
    } catch { /* no annotations */ }
    if (annotations.some(a => String(a?.note ?? '').trim() !== '')) noteIds.add(item.id)
  }
  const items = inbox._clips.filter(item => noteIds.has(item.id) || String(item.note ?? '').trim() !== '')
  return { total: items.length }
}

const before = await timeIt(oldHasNote)
const after = await timeIt(() => inbox.list({ q: 'has:note', limit: 50 }))
const highlight = await timeIt(() => inbox.list({ q: 'has:highlight', limit: 50 }))
const unread = await timeIt(() => inbox.list({ q: 'is:unread', limit: 50 }))

console.log(`clips=${N}  annotated=${annotated}  (every ${notedEvery}th clip has an annotation note)`)
console.log(`has:note  old (read+parse every annotations.json)  median=${before.median.toFixed(1)}ms  hits=${before.total}`)
console.log(`has:note  new (cached annotationNoteCount)         median=${after.median.toFixed(1)}ms  hits=${after.total}`)
console.log(`speedup ${(before.median / after.median).toFixed(1)}x`)
console.log(`has:highlight (in-memory, for reference)           median=${highlight.median.toFixed(1)}ms  hits=${highlight.total}`)
console.log(`is:unread (no annotation work at all)              median=${unread.median.toFixed(1)}ms  hits=${unread.total}`)

await rm(dir, { recursive: true, force: true })
