import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import semver from 'semver'
import { loadConfig } from '../src/config.js'

const json = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'))
const pkg = await json('package.json')
const lock = await json('package-lock.json')

test('DSH range excludes early 0.3 candidates and all 0.4 previews with prereleases enabled', () => {
  const range = pkg.engines.dsh
  assert.equal(lock.packages[''].engines.dsh, range)
  for (const includePrerelease of [true, false]) {
    for (const version of ['0.1.99', '0.2.0-beta.1', '0.3.0-0', '0.3.0-beta.1', '0.3.0-rc.2',
      '0.4.0-0', '0.4.0-alpha.1', '0.4.0-rc.1', '0.4.0', '0.4.1']) {
      assert.equal(semver.satisfies(version, range, { includePrerelease }), false, version)
    }
    for (const version of ['0.2.0', '0.2.9', '0.3.0-rc.3', '0.3.0-rc.5', '0.3.0', '0.3.7']) {
      assert.equal(semver.satisfies(version, range, { includePrerelease }), true, version)
    }
  }
})

test('CLI, extension, npm lock and user agent identify the same release', async () => {
  const version = execFileSync(process.execPath, [pkg.bin['reading-inbox'], '--version'],
    { encoding: 'utf8', timeout: 8000, stdio: 'pipe' }).trim()
  assert.equal(version, pkg.version)
  assert.equal((await json('extension/manifest.json')).version, version)
  assert.equal(lock.version, version)
  assert.equal(lock.packages[''].version, version)
  assert.ok(loadConfig({ DSH_READING_INBOX_DIR: '.' }).userAgent.startsWith(pkg.name + '/' + version + ' '))
})
