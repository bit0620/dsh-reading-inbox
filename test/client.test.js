import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client/client.js', import.meta.url), 'utf8')

function loadBundle() {
  let captured
  const sandbox = {
    window: {
      __ModuleLoader__: {
        load(spec) { captured = spec },
      },
    },
    console,
  }
  vm.createContext(sandbox)
  vm.runInContext(source, sandbox)
  assert.ok(captured, 'client bundle should call __ModuleLoader__.load')
  return captured
}

test('client bundle registers the sidebar row and main panel', () => {
  const captured = loadBundle()
  assert.equal(captured.id, 'dsh-reading-inbox')

  const fakeReact = {
    createElement(type, props, ...children) {
      return { type, props, children }
    },
  }
  const module = captured.factory(name => {
    assert.equal(name, 'react')
    return fakeReact
  })

  assert.equal(module.name, 'dsh-reading-inbox-client')
  assert.equal(module.inject.length, 1)
  assert.equal(module.inject[0], 'slots')
  assert.equal(typeof module.apply, 'function')

  const registrations = []
  const ctx = {
    slots: {
      inject(_slot, callback) { callback() },
      register(meta, component) {
        registrations.push({ meta, component })
        return () => {}
      },
    },
  }
  module.apply(ctx)

  assert.equal(registrations.length, 2)
  const row = registrations.find(item => item.meta.name === 'sidebar.panellist')
  const panel = registrations.find(item => item.meta.name === 'main')
  assert.ok(row, 'sidebar row registration')
  assert.equal(row.meta.id, 'dsh-reading-inbox')
  assert.equal(row.meta.order, 2)
  assert.equal(row.meta.label(), '阅读收件箱')

  assert.ok(panel, 'main panel registration')
  assert.equal(panel.meta.key, 'dsh-reading-inbox')
  const element = panel.component()
  assert.equal(element.type, 'iframe')
  assert.equal(element.props.src, '/dsh-reading-inbox/')
})
