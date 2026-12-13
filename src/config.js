import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

export const DEFAULT_DIR = join(homedir(), '.dsh', 'reading-inbox')
export const LEGACY_DEFAULT_DIR = join(homedir(), '.dsh-reading-inbox')

/**
 * New installs live under ~/.dsh/reading-inbox. Existing users keep their
 * ~/.dsh-reading-inbox data automatically; an explicitly configured
 * DSH_READING_INBOX_DIR always wins.
 */
export function resolveDefaultDir({ home = homedir(), exists = existsSync } = {}) {
  const standard = join(home, '.dsh', 'reading-inbox')
  const legacy = join(home, '.dsh-reading-inbox')
  const has = path => {
    try {
      return exists(path)
    } catch {
      return false
    }
  }
  if (has(join(standard, 'index.json'))) return standard
  if (has(join(legacy, 'index.json'))) return legacy
  if (has(standard)) return standard
  if (has(legacy)) return legacy
  return standard
}

function positiveInt(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback
}

function nonNegativeInt(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : fallback
}

function expandHome(path) {
  if (path === '~') return homedir()
  if (path.startsWith('~/') || path.startsWith('~\\')) return join(homedir(), path.slice(2))
  return path
}

export function loadConfig(env = process.env) {
  const dir = resolve(expandHome(env.DSH_READING_INBOX_DIR || resolveDefaultDir()))
  return {
    dir,
    timeoutMs: positiveInt(env.DSH_READING_INBOX_TIMEOUT_MS, 20_000),
    maxBytes: positiveInt(env.DSH_READING_INBOX_MAX_BYTES, 5 * 1024 * 1024),
    maxMarkdownChars: positiveInt(env.DSH_READING_INBOX_MAX_MARKDOWN_CHARS, 400_000),
    pdfMaxPages: positiveInt(env.DSH_READING_INBOX_PDF_MAX_PAGES, 200),
    maxRedirects: positiveInt(env.DSH_READING_INBOX_MAX_REDIRECTS, 5),
    assets: env.DSH_READING_INBOX_ASSETS === 'local' ? 'local' : 'remote',
    assetMaxBytes: positiveInt(env.DSH_READING_INBOX_ASSET_MAX_BYTES, 5 * 1024 * 1024),
    assetMaxCount: positiveInt(env.DSH_READING_INBOX_ASSET_MAX_COUNT, 50),
    imageReferer: env.DSH_READING_INBOX_IMAGE_REFERER !== 'off',
    aiMaxChars: positiveInt(env.DSH_READING_INBOX_AI_MAX_CHARS, 12_000),
    autoBackupDays: positiveInt(env.DSH_READING_INBOX_AUTO_BACKUP_DAYS, 0),
    autoBackupKeep: positiveInt(env.DSH_READING_INBOX_AUTO_BACKUP_KEEP, 7),
    refreshFeedsMinutes: positiveInt(env.DSH_READING_INBOX_REFRESH_FEEDS_MINUTES, 0),
    dailyGoal: positiveInt(env.DSH_READING_INBOX_DAILY_GOAL, 3),
    trashRetentionDays: positiveInt(env.DSH_READING_INBOX_TRASH_RETENTION_DAYS, 0),
    browserFallback:
      env.DSH_READING_INBOX_BROWSER_FALLBACK === '1'
      || env.DSH_READING_INBOX_BROWSER_FALLBACK === 'true'
      || env.DSH_READING_INBOX_BROWSER_FALLBACK === 'auto',
    browserPath: env.DSH_READING_INBOX_BROWSER_PATH || '',
    browserChannel: env.DSH_READING_INBOX_BROWSER_CHANNEL || '',
    browserTimeoutMs: positiveInt(env.DSH_READING_INBOX_BROWSER_TIMEOUT_MS, 30_000),
    browserLaunchTimeoutMs: positiveInt(env.DSH_READING_INBOX_BROWSER_LAUNCH_TIMEOUT_MS, 15_000),
    browserSettleMs: nonNegativeInt(env.DSH_READING_INBOX_BROWSER_SETTLE_MS, 800),
    allowPrivate: env.DSH_READING_INBOX_ALLOW_PRIVATE === '1' || env.DSH_READING_INBOX_ALLOW_PRIVATE === 'true',
    blockFakeIp:
      env.DSH_READING_INBOX_BLOCK_FAKE_IP === '1' || env.DSH_READING_INBOX_BLOCK_FAKE_IP === 'true',
    userAgent:
      env.DSH_READING_INBOX_USER_AGENT ||
      'dsh-reading-inbox/0.148.0 (+https://github.com/Bit0620/dsh-reading-inbox)',
    proxy:
      env.DSH_READING_INBOX_PROXY ||
      env.HTTPS_PROXY ||
      env.https_proxy ||
      env.HTTP_PROXY ||
      env.http_proxy ||
      '',
    defaultTags: (env.DSH_READING_INBOX_DEFAULT_TAGS || '')
      .split(',')
      .map(tag => tag.trim())
      .filter(Boolean),
  }
}
