const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !m.text().includes('XNNPACK') && errs.push('console: ' + m.text()))
  await p.goto(U + '#/parts'); await wait(600)
  const items = [['P1', 'MOTOR-1', 'motor_orig.jpg'], ['P2', 'BRG-1', 'bearing_orig.jpg'], ['P3', 'AB-1', 'ab_orig.jpg'], ['P4', 'PLATE-1', 'nameplate_orig.jpg'], ['P5', 'ICON-1', 'd1.png'], ['P6', 'ICON-2', 'd2.png']]
  await p.evaluate((items) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite')
    for (const [id, pn] of items) t.objectStore('parts').put({ id, partNumber: pn, description: 'Desc ' + pn, manufacturer: '', mfrPartNumber: '', cage: '1', location: 'A-01', quantity: 1, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    t.oncomplete = () => { q.result.close(); res() } } }), items)
  for (const [id, , f] of items) {
    await p.goto(U + '#/part/' + id); await p.waitForSelector('.gal-add, .photo-chip')
    const fc = p.waitForEvent('filechooser'); await p.click('.gal-add, .photo-chip'); await (await fc).setFiles(S + 'fp/' + f); await wait(900)
  }
  const t0 = Date.now()
  await p.goto(U + '#/findphoto')
  await p.waitForSelector('button:has-text("Take photo")', { timeout: 90000 })
  console.log('ready in', Date.now() - t0, 'ms; embeddings:', await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('embeddings').objectStore('embeddings').count(); g.onsuccess = () => { q.result.close(); r(g.result) } } })))
  for (const qf of ['motor_query.jpg', 'bearing_query.jpg', 'ab_query.jpg', 'nameplate_query.jpg']) {
    const fc = p.waitForEvent('filechooser'); await p.click('.sticky-foot button.primary'); await (await fc).setFiles(S + 'fp/' + qf)
    await p.waitForSelector('.match-tag', { timeout: 30000 }); await wait(200)
    const rows = await p.$$eval('.list .row', (r) => r.map((x) => x.querySelector('.row-title').textContent + ' ' + x.querySelector('.match-tag').textContent))
    console.log(qf, '→', rows.join(' | '))
  }
  await p.screenshot({ path: S + 'h1-find.png', fullPage: true })
  // scores
  console.log('errors:', errs)
  await b.close()
})()
