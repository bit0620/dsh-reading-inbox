function failureText(failure) {
  if (failure === undefined || failure === null) return 'unknown'
  if (typeof failure === 'string') return failure
  if (typeof failure.code === 'string') return failure.code
  if (typeof failure.kind === 'string') return failure.kind
  if (typeof failure.message === 'string') return failure.message
  return 'unknown'
}

function optionalService(ctx, name) {
  try {
    if (typeof ctx.get === 'function') return ctx.get(name)
    return ctx[name]
  } catch {
    return undefined
  }
}

/**
 * Build a one-shot completion function from the DSH services. Returns null
 * when the profile has no LLM or default-model service, so the plugin keeps
 * working without AI and the UI can hide the enrichment action.
 *
 * Services are read with ctx.get() so an absent provider leaves the plugin
 * mounted instead of failing injection.
 */
export function createCompletion(ctx) {
  const llm = optionalService(ctx, 'llm')
  const defaultModel = optionalService(ctx, 'agentDefaultModel')
  if (llm === undefined || llm === null || typeof llm.stream !== 'function') return null
  if (defaultModel === undefined || defaultModel === null || typeof defaultModel.currentSelection !== 'function') {
    return null
  }
  try {
    const selection = defaultModel.currentSelection()
    if (selection === null || selection === undefined || !selection.provider || !selection.model) return null
  } catch {
    return null
  }

  return async (prompt, options = {}) => {
    let selection
    try {
      selection = defaultModel.currentSelection()
    } catch (error) {
      throw new Error(`没有可用的默认模型：${error instanceof Error ? error.message : String(error)}`)
    }
    if (selection === null || selection === undefined || !selection.provider || !selection.model) {
      throw new Error('没有可用的默认模型')
    }

    let text = ''
    let failure = null
    let stream
    try {
      stream = llm.stream({
        provider: selection.provider,
        model: selection.model,
        ...(options.system === undefined ? {} : { system: options.system }),
        messages: [{
          role: 'user',
          content: [{ type: 'text', text: String(prompt) }],
        }],
        maxTokens: options.maxTokens ?? 800,
        temperature: options.temperature ?? 0.2,
        ...(options.signal === undefined ? {} : { signal: options.signal }),
      })
      for await (const chunk of stream) {
        if (chunk.type === 'text-delta') text += chunk.text
        if (chunk.type === 'finish') {
          if (chunk.reason?.kind === 'error' || chunk.reason?.kind === 'aborted') {
            failure = chunk.reason.failure ?? chunk.reason
          }
          break
        }
      }
    } catch (error) {
      if (error?.name === 'AbortError') throw new Error('模型调用已取消')
      throw new Error(`模型调用失败：${failureText(error)}`)
    }
    if (failure !== null) throw new Error(`模型调用失败：${failureText(failure)}`)
    if (text.trim() === '') throw new Error('模型没有返回内容')
    return { text: text.trim(), provider: selection.provider, model: selection.model }
  }
}

const MAX_SUMMARY_CHARS = 1_000
const MAX_AI_TAGS = 8

/**
 * Parse the small JSON object requested from the model. Tolerates a fenced
 * block or surrounding prose, and rejects a result with neither a summary nor
 * usable tags instead of storing an empty enrichment.
 */
export function parseAiResult(raw) {
  const cleaned = String(raw ?? '').trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim()
  let parsed
  try {
    parsed = JSON.parse(cleaned)
  } catch {
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start === -1 || end <= start) throw new Error('模型返回不是合法 JSON')
    try {
      parsed = JSON.parse(cleaned.slice(start, end + 1))
    } catch {
      throw new Error('模型返回不是合法 JSON')
    }
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('模型返回不是对象')
  }
  const summary = typeof parsed.summary === 'string'
    ? parsed.summary.replace(/\s+/g, ' ').trim().slice(0, MAX_SUMMARY_CHARS)
    : ''
  const tags = []
  if (Array.isArray(parsed.tags)) {
    for (const value of parsed.tags) {
      if (typeof value !== 'string') continue
      const tag = value.trim()
      if (tag === '') continue
      if (tags.some(existing => existing.toLowerCase() === tag.toLowerCase())) continue
      tags.push(tag)
      if (tags.length >= MAX_AI_TAGS) break
    }
  }
  if (summary === '' && tags.length === 0) throw new Error('模型没有返回摘要或标签')
  return { summary, tags }
}