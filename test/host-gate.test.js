import assert from 'node:assert/strict'
import test from 'node:test'
import { createHostGate, writeGateRejection } from '../src/host-gate.js'

function ctxWith(connection, { inject } = {}) {
  const ctx = {
    get(name) {
      return name === 'connection' ? connection : undefined
    },
  }
  if (inject !== undefined) {
    ctx.inject = inject
  } else {
    ctx.inject = (_deps, callback) => {
      const scoped = { get: ctx.get }
      callback(scoped)
      return { dispose() {} }
    }
  }
  return ctx
}

test('requestRejection refusal is passed through', () => {
  const gate = createHostGate(ctxWith({ requestRejection: () => 403 }))
  assert.equal(gate.check({ headers: {} }), 403)
})

test('requestRejection 401 is passed through', () => {
  const gate = createHostGate(ctxWith({ requestRejection: () => 401 }))
  assert.equal(gate.check({ headers: {} }), 401)
})

test('requestRejection undefined admits the request', () => {
  const gate = createHostGate(ctxWith({ requestRejection: () => undefined }))
  assert.equal(gate.check({ headers: {} }), undefined)
})

test('admit rejection is passed through', () => {
  const gate = createHostGate(ctxWith({ admit: () => ({ rejection: 403 }) }))
  assert.equal(gate.check({ headers: {} }), 403)
})

test('admit with a peer admits the request', () => {
  const gate = createHostGate(ctxWith({ admit: () => ({ peer: {} }) }))
  assert.equal(gate.check({ headers: {} }), undefined)
})

test('a missing connection service leaves the request alone', () => {
  const gate = createHostGate(ctxWith(undefined))
  assert.equal(gate.check({ headers: {} }), undefined)
})

test('a throwing gate fails closed', () => {
  const gate = createHostGate(ctxWith({
    requestRejection() {
      throw new Error('connection unavailable')
    },
  }))
  assert.equal(gate.check({ headers: {} }), 403)
})

test('a gate that answers nothing fails closed on the admit path', () => {
  const gate = createHostGate(ctxWith({ admit: () => undefined }))
  assert.equal(gate.check({ headers: {} }), 403)
})

test('writeGateRejection writes plain text and security headers', () => {
  const writes = []
  const response = {
    writeHead(status, headers) {
      writes.push({ status, headers })
    },
    end(body) {
      writes.push({ body })
    },
  }
  writeGateRejection(response, 403)
  assert.deepEqual(writes[0].status, 403)
  assert.equal(writes[0].headers['content-type'], 'text/plain; charset=utf-8')
  assert.equal(writes[0].headers['cache-control'], 'no-store')
  assert.equal(writes[0].headers['x-content-type-options'], 'nosniff')
  assert.equal(writes[1].body, 'forbidden')
})
