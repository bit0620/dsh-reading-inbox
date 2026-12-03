const WINDOWS_RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i

/**
 * Build a safe filename for an Obsidian vault. Windows and Obsidian both
 * reject path separators and a handful of control characters; reserved device
 * names are prefixed instead of dropped so the note stays identifiable.
 */
export function obsidianFileName(title, fallback = '未命名') {
  const cleaned = String(title ?? '')
    .normalize('NFKC')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .trim()
    .slice(0, 80)
    .trim()
  const base = cleaned === '' ? fallback : cleaned
  return WINDOWS_RESERVED.test(base) ? `_${base}` : base
}

export function uniqueObsidianName(base, used) {
  const taken = used instanceof Set ? used : new Set()
  let name = base
  let counter = 2
  while (taken.has(name.toLowerCase())) {
    name = `${base} ${counter}`
    counter += 1
  }
  taken.add(name.toLowerCase())
  return name
}

/**
 * Keep local image links valid inside the vault. Assets are stored next to
 * the notes under `attachments/` and prefixed with the clip id to avoid file
 * name collisions between clips.
 */
export function rewriteObsidianAssetPaths(markdown, clipId) {
  return String(markdown ?? '').replace(
    /(\]\(|src=["'])assets\/([^)"'\s>]+)/g,
    (match, prefix, file) => `${prefix}attachments/${clipId}-${file}`,
  )
}
