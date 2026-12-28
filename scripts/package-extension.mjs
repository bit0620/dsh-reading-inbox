import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'

const root = fileURLToPath(new URL('..', import.meta.url))
const extensionDir = join(root, 'extension')
const distDir = join(root, 'dist')
const manifest = JSON.parse(await readFile(join(extensionDir, 'manifest.json'), 'utf8'))
const files = [
  'manifest.json',
  'background.js',
  'connection.js',
  'options.html',
  'options.js',
  'urls.js',
]

for (const name of await readdir(join(extensionDir, 'icons'))) {
  if (/^icon(?:16|32|48|128)\.png$/.test(name)) files.push(`icons/${name}`)
}

const zip = new JSZip()
for (const file of files) {
  zip.file(file, await readFile(join(extensionDir, file)))
}
zip.file('LICENSE', await readFile(join(root, 'LICENSE')))

const archive = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
  compressionOptions: { level: 9 },
})
await mkdir(distDir, { recursive: true })
const output = join(distDir, `dsh-reading-inbox-extension-${manifest.version}.zip`)
await writeFile(output, archive)
console.log(output)
console.log(`${archive.length} bytes · ${files.length + 1} files`)
