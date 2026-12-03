/**
 * Split Markdown into model-sized chunks on line boundaries. Fenced code is
 * kept in one piece when possible so translation prompts do not see half a
 * block; a pathological single line is hard-sliced as a last resort.
 */
export function splitTranslationChunks(markdown, maxChars = 12_000) {
  const text = String(markdown ?? '').replace(/\r\n?/g, '\n').trim()
  if (text === '') return []
  const limit = Math.max(1_000, Number(maxChars) || 12_000)
  const chunks = []
  let current = ''
  let inFence = false
  for (const line of text.split('\n')) {
    const fence = /^\s*(`{3,}|~{3,})/.test(line)
    const addition = current === '' ? line : `\n${line}`
    if (current !== '' && !inFence && current.length + addition.length > limit) {
      chunks.push(current.trim())
      current = line
    } else {
      current += addition
    }
    if (fence) inFence = !inFence
  }
  if (current.trim() !== '') chunks.push(current.trim())
  const result = []
  for (const chunk of chunks) {
    if (chunk.length <= limit) {
      result.push(chunk)
      continue
    }
    for (let index = 0; index < chunk.length; index += limit) {
      result.push(chunk.slice(index, index + limit))
    }
  }
  return result
}
