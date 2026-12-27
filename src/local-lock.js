import { open, readFile, unlink } from 'node:fs/promises'
import { join } from 'node:path'

// Exclusive creation also works when two terminals choose different ports.
// Serialize stale-lock recovery to avoid removing another process's new lock.
export async function lockLibrary(dir) {
  const path = join(dir, '.reading-inbox.lock')
  const guard = path + '.recover'
  const busy = new Error('此资料库正在使用。请先关闭已有服务，或用 --data-dir 选择另一空目录。')
  const create = async () => {
    const file = await open(path, 'wx', 0o600)
    try {
      await file.writeFile(String(process.pid))
    } finally {
      await file.close()
    }
  }
  try {
    await create()
  } catch (error) {
    if (error.code !== 'EEXIST') throw error
    const recovery = await open(guard, 'wx', 0o600).catch(() => { throw busy })
    try {
      const pid = Number(await readFile(path, 'utf8'))
      if (!Number.isSafeInteger(pid) || pid <= 0) throw busy
      try {
        process.kill(pid, 0)
        throw busy
      } catch (check) {
        if (check.code !== 'ESRCH') throw busy
      }
      await unlink(path)
      await create()
    } finally {
      await recovery.close()
      await unlink(guard)
    }
  }
  return () => unlink(path)
}
