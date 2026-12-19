const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const D = 86400000
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, deviceScaleFactor: 2, permissions: ['clipboard-read', 'clipboard-write'] })
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U + '#/parts'); await wait(600)
  await p.evaluate((D) => new Promise((res) => {
    const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'counts', 'runs'], 'readwrite')
      const now = Date.now()
      const mk = (id, pn, cage, loc, qty, crit, extra = {}) => t.objectStore('parts').put({ id, partNumber: pn, description: 'Desc ' + pn, manufacturer: '', mfrPartNumber: '', cage, location: loc, quantity: qty, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: crit, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, ...extra })
      mk('P1', 'FRESH', '1', 'A-01', 5, true); mk('P2', 'OLD40', '1', 'A-01', 6, true); mk('P3', 'OLD100', '1', 'A-02', 7, false); mk('P4', 'NEVER', '2', 'B-01', 8, false)
      mk('P5', 'SPEC', '2', 'B-02', 2, false, { specUrl: 'example.com/ds.pdf', altNumbers: 'NSK 1; SKF 2' })
      t.objectStore('runs').put({ id: 'OLDRUN', cage: '1', startedAt: now - 120 * D, finishedAt: now - 100 * D })
      const c = (pid, ago) => t.objectStore('counts').add({ runId: 'OLDRUN', partId: pid, location: 'x', expected: 1, counted: 1, at: now - ago * D })
      c('P1', 3); c('P2', 40); c('P3', 100); c('P3', 120); c('P5', 10)
      t.oncomplete = () => { q.result.close(); res() } } }), D)
  console.log('seeded parts:', await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('parts'); const a = t.objectStore('parts').count(); t.oncomplete = () => { r(a.result); q.result.close() } } })))
  await p.reload(); await wait(500)
  // Count tab cards
  await p.goto(U + '#/count'); await p.waitForSelector('.due-card')
  console.log('count cards:', await p.$$eval('.due-card', (e) => e.map((x) => x.innerText.replace(/\n/g, ' | '))))
  await p.screenshot({ path: S + 'h1-count.png' })
  // critical card -> due crit
  await p.click('.due-card.crit'); await p.waitForSelector('.count-row')
  console.log('crit due list:', await p.$$eval('.count-row .row-title', (e) => e.map((x) => x.textContent)), '| meta:', await p.$$eval('.count-row .row-meta', (e) => e.map((x) => x.textContent)))
  // count it (confirm expected)
  await p.click('.count-row button.confirm'); await p.waitForSelector('.toast'); await wait(300)
  console.log('toast:', await p.textContent('.toast'), '| list now:', await p.$$eval('.count-row .row-title', (e) => e.map((x) => x.textContent)))
  // undo
  await p.click('.toast button'); await wait(400)
  console.log('after undo list:', await p.$$eval('.count-row .row-title', (e) => e.map((x) => x.textContent)))
  // recount with different value
  await p.fill('.count-row input', '9'); await p.press('.count-row input', 'Enter'); await wait(400)
  console.log('toast2:', await p.textContent('.toast'))
  // 90 days view all cages
  await p.goto(U + '#/due?days=90'); await p.waitForSelector('.count-row')
  console.log('90+ due:', await p.$$eval('.count-row .row-title', (e) => e.map((x) => x.textContent)), 'heads:', await p.$$eval('.shelf-head', (e) => e.map((x) => x.textContent)))
  await p.screenshot({ path: S + 'h2-due.png', fullPage: true })
  await p.click('.chip:has-text("Never")'); await wait(300)
  console.log('never:', await p.$$eval('.count-row .row-title', (e) => e.map((x) => x.textContent)))
  await p.click('.chip:has-text("30+ days")'); await wait(300)
  console.log('30+:', await p.$$eval('.count-row .row-title', (e) => e.map((x) => x.textContent)))
  // count tab shows open run for cage 1 now
  await p.goto(U + '#/count'); await p.waitForSelector('.cage-card')
  console.log('cage cards:', await p.$$eval('.cage-card', (e) => e.map((x) => x.innerText.replace(/\n/g, ' | '))))
  // settings: critical interval
  await p.goto(U + '#/settings'); await p.selectOption('.days-select', '7'); await p.goto(U + '#/count'); await p.waitForSelector('.due-card')
  console.log('crit card at 7d:', await p.$eval('.due-card', (x) => x.innerText.replace(/\n/g, ' | ')))
  // photo walk
  await p.goto(U + '#/cleanup'); await p.waitForSelector('.check-card'); await p.click('text=Start photo walk').catch(async () => { await p.click('.check-card:has-text("No photo")'); await p.click('text=Start photo walk') })
  await p.waitForSelector('.walk-card')
  console.log('walk:', await p.textContent('.title-stack span'), '|', await p.textContent('.walk-pn'), '|', await p.textContent('.walk-loc'))
  await p.screenshot({ path: S + 'h3-walk.png' })
  const fc = p.waitForEvent('filechooser'); await p.click('.walk-shoot'); await (await fc).setFiles(S + 'plate.png').catch(async () => {})
  await p.waitForFunction(() => document.querySelector('.walk-pn')?.textContent === 'OLD40', null, { timeout: 8000 })
  console.log('after photo:', await p.textContent('.title-stack span'), '| now:', await p.textContent('.walk-pn'))
  await p.click('button:has-text("Skip")'); await p.click('button:has-text("Skip")'); await p.click('button:has-text("Skip")'); await p.click('button:has-text("Skip")')
  console.log('end:', await p.textContent('.empty p'))
  await p.click('.empty button'); await wait(400); console.log('rewalk:', await p.textContent('.title-stack span'))
  // share with native share mocked
  await p.goto(U + '#/part/P5'); await p.waitForSelector('.spec-btn')
  console.log('spec href:', await p.getAttribute('.spec-btn', 'href'), 'target', await p.getAttribute('.spec-btn', 'target'))
  await p.evaluate(() => { window.__shared = null; navigator.share = async (d) => { window.__shared = d } })
  await p.click('button[aria-label="Share"]'); await wait(300)
  console.log('shared:', JSON.stringify(await p.evaluate(() => window.__shared)))
  await p.evaluate(() => { delete navigator.share; Object.defineProperty(navigator, 'share', { value: undefined }) })
  await p.click('button[aria-label="Share"]'); await p.waitForSelector('.toast')
  console.log('fallback toast:', await p.textContent('.toast'), '| clipboard first line:', (await p.evaluate(() => navigator.clipboard.readText())).split('\n')[0])
  // shortcuts resolve
  const man = await (await p.request.get(U + 'manifest.webmanifest')).json()
  for (const s of man.shortcuts) { const url = new URL(s.url, U + 'manifest.webmanifest').href; const ic = await p.request.get(new URL(s.icons[0].src, U + 'manifest.webmanifest').href); console.log('shortcut', s.short_name, url, 'icon', ic.status()) }
  await p.goto(new URL(man.shortcuts[2].url, U).href); await p.waitForSelector('.due-card, .count-row, .empty'); console.log('due shortcut title:', await p.textContent('h1'))
  console.log('errors:', errs)
  await b.close()
})()
