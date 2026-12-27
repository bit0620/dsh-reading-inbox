import assert from 'node:assert/strict'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { PNG } from 'pngjs'
import gifenc from 'gifenc'
import manifest from '../package.json' with { type: 'json' }

export async function exerciseBrowser({ url, code, title, text, keyword, root, demo }) {
  let browser
  for (const channel of ['chrome', 'msedge']) {
    try {
      browser = await chromium.launch({ channel, headless: true, chromiumSandbox: true })
      console.log(channel + ' ' + browser.version())
      break
    } catch (error) {
      if (channel === 'msedge') throw error
    }
  }
  const frames = []
  const errors = []
  try {
    const page = await browser.newPage({ viewport: { width: 1360, height: 900 }, colorScheme: 'light' })
    page.setDefaultTimeout(7000)
    page.on('pageerror', error => errors.push(error.name))
    await page.route('**/*', route => {
      const request = route.request()
      if (!request.url().startsWith(url) || request.url().includes(code) ||
          /\/api\/(answer|digest|clip|.*enrich|.*translate)(?:\?|$)/.test(request.url())) {
        errors.push('Unexpected request')
        return route.abort()
      }
      return route.continue()
    })
    const capture = async () => {
      if (!demo) return
      frames.push(await page.screenshot({ animations: 'disabled' }))
    }
    await page.goto(url)
    await page.locator('#local-code').fill('invalid')
    await page.click('.local-login button')
    await page.locator('.local-login [role=status]').filter({ hasText: '连接码' }).waitFor()
    await page.evaluate(value => { document.querySelector('#local-code').value = value }, code)
    await page.click('.local-login button')
    await page.waitForSelector('#onboarding-text')
    assert.ok(!page.url().includes(code))
    assert.equal(await page.evaluate(() => localStorage.getItem('reading-inbox.web')), null)
    await capture()
    await page.click('#onboarding-text')
    await page.fill('#text-title', title)
    await page.fill('#text-body', text)
    await capture()
    await page.click('#text-form button[type=submit]')
    await page.locator('#detail').getByText(keyword, { exact: false }).first().waitFor()
    await page.fill('#search', '无对应的合成词')
    await page.waitForSelector('#list .list-empty')
    await page.fill('#search', keyword)
    await page.locator('#list .item').filter({ hasText: title }).waitFor()
    await capture()
    await page.click('#answer-toggle')
    assert.ok(await page.locator('#answer-ai').isDisabled())
    assert.equal(await page.inputValue('#answer-question'), keyword)
    const submit = page.locator('#answer-submit')
    const background = () => submit.evaluate(element => getComputedStyle(element).backgroundColor)
    const normal = await background()
    await submit.hover()
    assert.equal(await background(), normal, 'primary action must retain its accent on hover')
    await submit.click()
    const citation = page.locator('.answer-citation').first()
    await citation.waitFor()
    assert.match(await citation.innerText(), /校准仪器/)
    await capture()
    await citation.click()
    await page.waitForSelector('#detail .quote-flash')
    assert.match(await page.locator('#detail .quote-flash').first().textContent(), /蓝铜矿/)
    await capture()
    const download = page.waitForEvent('download')
    await page.click('#detail a[download$=".md"]')
    const markdown = await readFile(await (await download).path(), 'utf8')
    assert.match(markdown, /蓝铜矿/)
    assert.ok(!markdown.includes(code))
    await page.click('#backup-now')
    await page.locator('#toast').filter({ hasText: '已备份 1 篇' }).waitFor()
    await capture()
    await page.reload()
    await page.locator('#list .item').filter({ hasText: title }).waitFor()
    await page.goto(url + '?clip=https%3A%2F%2Fexample.invalid%2Fnew')
    await page.waitForFunction(() => document.querySelector('#clip-url').value.includes('example.invalid'))
    await page.waitForSelector('#list .item')
    assert.equal(await page.locator('#list .item').count(), 1)
    page.once('dialog', dialog => dialog.accept())
    await Promise.all([page.waitForEvent('load'), page.click('#local-lock')])
    await page.waitForSelector('.local-login[open]')
    assert.ok(!await page.evaluate(() => sessionStorage.getItem('reading-inbox.web')))
    assert.equal(await page.locator('#list .item').count(), 0)
    assert.deepEqual(errors, [])
    console.log('PASS browser login · save · empty search · full text · evidence · quote · Markdown · backup · reload · URL prefill · lock')
  } finally {
    await browser.close()
  }
  if (demo) {
    const gif = gifenc.GIFEncoder()
    for (const buffer of frames) {
      const { data, width, height } = PNG.sync.read(buffer)
      const palette = gifenc.quantize(data, 128)
      gif.writeFrame(gifenc.applyPalette(data, palette), width, height, { palette, delay: 5000, repeat: 0 })
    }
    gif.finish()
    const filename = 'local-demo-' + manifest.version + '.gif'
    await writeFile(join(root, 'dist', filename), gif.bytes())
    console.log('PASS dist/' + filename + ' · ' + frames.length + ' browser frames × 5 seconds')
  }
}
