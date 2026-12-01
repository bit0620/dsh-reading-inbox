/**
 * Host admission for the plugin's HTTP routes.
 *
 * DSH 0.2.2 exposes `connection.requestRejection({ headers })` and its
 * `WebRoute` has no auth field. DSH 0.2.3 replaced that method with
 * `connection.admit({ headers })` and made `WebRoute.auth` default to
 * `required`. Supporting both means asking the host gate where it exists and
 * declaring `auth: 'required'` on every registered route for hosts that
 * enforce route policy themselves.
 */

export function admissionFacts(request) {
  return { headers: request.headers ?? {} }
}

/**
 * Create a request gate against the host's Connection service.
 *
 * `admit` on DSH 0.2.3 reads `connection.authentication`, which Cordis only
 * exposes through a context that declares it. The scoped inject below follows
 * the same pattern as dsh-market; older hosts leave the scope cold and the
 * requestRejection path below works from the plugin context directly.
 */
export function createHostGate(ctx) {
  let gateCtx
  let scope

  if (typeof ctx.inject === 'function') {
    try {
      scope = ctx.inject(['connection', 'connection.authentication'], (loginCtx) => {
        gateCtx = loginCtx
        return () => {
          if (gateCtx === loginCtx) gateCtx = undefined
        }
      })
    } catch {
      scope = undefined
    }
  }

  function check(request) {
    let connection
    try {
      const source = gateCtx ?? ctx
      connection = typeof source.get === 'function' ? source.get('connection') : undefined
    } catch {
      return 403
    }

    if (connection === undefined || connection === null) return undefined

    try {
      if (typeof connection.requestRejection === 'function') {
        const status = connection.requestRejection(admissionFacts(request))
        return typeof status === 'number' ? status : undefined
      }

      if (typeof connection.admit === 'function') {
        const answer = connection.admit(admissionFacts(request))
        if (typeof answer?.rejection === 'number') return answer.rejection
        // A gate that answers neither a peer nor a rejection has not admitted
        // the request; fail closed.
        return answer?.peer === undefined ? 403 : undefined
      }
    } catch {
      return 403
    }

    return undefined
  }

  function dispose() {
    if (typeof scope?.dispose === 'function') {
      try {
        const result = scope.dispose()
        if (result && typeof result.catch === 'function') result.catch(() => {})
      } catch {
        // The plugin is unloading; nothing useful to recover here.
      }
    } else if (typeof scope === 'function') {
      try {
        scope()
      } catch {
        // The plugin is unloading; nothing useful to recover here.
      }
    }
    scope = undefined
    gateCtx = undefined
  }

  return { check, dispose }
}

export function writeGateRejection(res, status) {
  const messages = {
    401: 'unauthorized',
    403: 'forbidden',
    503: 'service unavailable',
  }
  res.writeHead(status, {
    'content-type': 'text/plain; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  })
  res.end(messages[status] ?? 'forbidden')
}
