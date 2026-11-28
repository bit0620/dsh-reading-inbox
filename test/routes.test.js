import assert from 'node:assert/strict'
import test from 'node:test'
import { createRoutes } from '../src/routes.js'

function call(handler, req) {
  return new Promise((resolve, reject) => {
    const res = {
      status: 0,
      headers: {},
      body: '',
      writeHead(status, headers) {
        this.status = status
        this.headers = headers
      },
      end(body = '') {
        this.body = body
        resolve(this)
      },
    }
    Promise.resolve(handler(req, res)).catch(reject)
  })
}

function request(pathname, overrides = {}) {
  return {
    url: pathname,
    method: 'GET',
    headers: { host: '127.0.0.1:4191' },
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  }
}

test('redirects the bare prefix to the trailing-slash URL', async () => {
  const [route] = createRoutes({ inbox: {}, webDir: 'unused' })
  const res = await call(route.handler, request('/dsh-reading-inbox?x=1'))
  assert.equal(res.status, 302)
  assert.equal(res.headers.location, '/dsh-reading-inbox/?x=1')
})

test('rejects non-loopback requests before routing', async () => {
  const [route] = createRoutes({ inbox: {}, webDir: 'unused' })
  const res = await call(route.handler, request('/dsh-reading-inbox/', {
    socket: { remoteAddress: '192.168.1.20' },
  }))
  assert.equal(res.status, 403)
  assert.match(res.body, /loopback-only/)
})
