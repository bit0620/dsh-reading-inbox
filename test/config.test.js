import assert from 'node:assert/strict'
import { homedir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { detectDirCollision, loadConfig, resolveDefaultDir } from '../src/config.js'

test('new installs default to the standard .dsh data directory', () => {
  const home = join('C:', 'Users', 'example')
  const standard = join(home, '.dsh', 'reading-inbox')
  const legacy = join(home, '.dsh-reading-inbox')

  assert.equal(resolveDefaultDir({ home, exists: () => false }), standard)
  assert.equal(resolveDefaultDir({ home, exists: path => path === standard }), standard)
  assert.equal(resolveDefaultDir({ home, exists: path => path === legacy }), legacy)
  assert.equal(
    resolveDefaultDir({ home, exists: path => path === join(legacy, 'index.json') }),
    legacy,
  )
  assert.equal(
    resolveDefaultDir({ home, exists: path => path === join(standard, 'index.json') }),
    standard,
  )
  assert.equal(
    resolveDefaultDir({
      home,
      exists: path => path === join(standard, 'index.json') || path === join(legacy, 'index.json'),
    }),
    standard,
  )
})

test('a populated legacy directory beats an empty standard directory', () => {
  const home = join('C:', 'Users', 'example')
  const standard = join(home, '.dsh', 'reading-inbox')
  const legacy = join(home, '.dsh-reading-inbox')
  // The standard directory exists but is empty; the legacy one has clips.
  const exists = path => path === standard || path === join(legacy, 'clips')
  const readdir = path => (path === join(legacy, 'clips') ? ['clip-1'] : [])
  assert.equal(resolveDefaultDir({ home, exists, readdir }), legacy)
  assert.equal(detectDirCollision({ home, exists, readdir }), null)

  // The plugin creates clips/ + trash/ on first start, so an empty clips/
  // directory must not make the standard directory look like a real library.
  const emptyStandardClips = path => path === join(standard, 'clips') || path === join(legacy, 'index.json')
  assert.equal(resolveDefaultDir({ home, exists: emptyStandardClips, readdir: () => [] }), legacy)
  assert.equal(detectDirCollision({ home, exists: emptyStandardClips, readdir: () => [] }), null)
})

test('both populated directories pick standard and report the collision', () => {
  const home = join('C:', 'Users', 'example')
  const standard = join(home, '.dsh', 'reading-inbox')
  const legacy = join(home, '.dsh-reading-inbox')
  const exists = path => path === join(standard, 'index.json') || path === join(legacy, 'clips')
  const readdir = path => (path === join(legacy, 'clips') ? ['clip-1'] : [])
  assert.equal(resolveDefaultDir({ home, exists, readdir }), standard)
  assert.deepEqual(detectDirCollision({ home, exists, readdir }), { standard, legacy })

  const legacyIndexExists = path => path === join(standard, 'clips') || path === join(legacy, 'index.json')
  const readdirStandard = path => (path === join(standard, 'clips') ? ['clip-2'] : [])
  assert.equal(resolveDefaultDir({ home, exists: legacyIndexExists, readdir: readdirStandard }), standard)
  assert.deepEqual(detectDirCollision({ home, exists: legacyIndexExists, readdir: readdirStandard }), { standard, legacy })

  assert.equal(detectDirCollision({ home, exists: () => false }), null)
  assert.equal(detectDirCollision({ home, exists: path => path === standard }), null)
})

test('DSH_READING_INBOX_DIR still overrides the default data directory', () => {
  const config = loadConfig({ DSH_READING_INBOX_DIR: '~/.local/share/dsh-reading-inbox' })
  assert.equal(config.dir, join(homedir(), '.local/share/dsh-reading-inbox'))
  // An explicit directory means any standard/legacy collision is irrelevant.
  assert.equal(config.dirCollision, null)
})

test('backup size limit defaults to 100 MB and is configurable', () => {
  assert.equal(loadConfig({ DSH_READING_INBOX_DIR: '.' }).backupMaxBytes, 100 * 1024 * 1024)
  assert.equal(
    loadConfig({ DSH_READING_INBOX_DIR: '.', DSH_READING_INBOX_BACKUP_MAX_BYTES: '4096' }).backupMaxBytes,
    4096,
  )
})
