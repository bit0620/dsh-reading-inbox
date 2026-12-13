import assert from 'node:assert/strict'
import { homedir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { loadConfig, resolveDefaultDir } from '../src/config.js'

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

test('DSH_READING_INBOX_DIR still overrides the default data directory', () => {
  const config = loadConfig({ DSH_READING_INBOX_DIR: '~/.local/share/dsh-reading-inbox' })
  assert.equal(config.dir, join(homedir(), '.local/share/dsh-reading-inbox'))
})
