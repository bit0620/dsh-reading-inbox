/**
 * Split a block of article text into short, speakable chunks. Speech engines
 * (especially Chrome's) can stop on long utterances, so keep each chunk small
 * and prefer sentence boundaries.
 */
export function chunkSpeechText(text, maxChars = 180) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim()
  if (value === '') return []
  const limit = Math.max(40, Number(maxChars) || 180)
  const sentences = value.match(/[^。！？!?…]+[。！？!?…]?/g) ?? [value]
  const chunks = []
  for (const sentence of sentences) {
    let piece = sentence.trim()
    while (piece.length > limit) {
      let cut = piece.lastIndexOf(' ', limit)
      if (cut < limit * 0.6) cut = limit
      chunks.push(piece.slice(0, cut).trim())
      piece = piece.slice(cut).trim()
    }
    if (piece !== '') chunks.push(piece)
  }
  return chunks
}