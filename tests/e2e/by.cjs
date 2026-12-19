// Fixes from the phone-checklist walkthrough: the label reader works offline after the browser cache
// is gone (it is stored by the service worker), count rows stay readable in glove mode with big text,
// TS motor frames show the key for their own shaft, hose pressures say which hose they are for.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch(); const errs = []
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }

  // 1 offline label reading: first open warms the reader under the service worker; clear Chrome's
  // ordinary cache (as Android does after a while), go offline, read a label.
  {
    const ctx = await b.newContext({ viewport: { width: 384, height: 832 } })
    await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message))
    await p.goto(U); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 30000 })
    await p.waitForFunction(() => localStorage.getItem('inv.ocrReady2'), null, { timeout: 60000 }).catch(() => {})
    const cached = await p.evaluate(async () => (await caches.has('ocr')) ? (await (await caches.open('ocr')).keys()).map((r) => r.url.replace(/.*\//, '')) : [])
    console.log('1 warmed:', await p.evaluate(() => localStorage.getItem('inv.ocrReady2')), '| ocr cache:', cached.join(', '))
    check('reader files stored by the service worker', cached.some((u) => /worker\.min\.js/.test(u)) && cached.some((u) => /tesseract-core/.test(u)))
    const cdp = await ctx.newCDPSession(p); await cdp.send('Network.enable'); await cdp.send('Network.clearBrowserCache')
    await ctx.setOffline(true)
    const q = await ctx.newPage(); q.on('pageerror', (e) => errs.push('offline: ' + e.message))
    await q.goto(U + '#/new'); await q.waitForSelector('button:has-text("Fill from photo")')
    const fc = q.waitForEvent('filechooser'); await q.click('button:has-text("Fill from photo")'); await (await fc).setFiles(S + 'labels/motor.jpg')
    const ok = await q.waitForSelector('.fill-sheet', { timeout: 90000 }).then(() => true).catch(() => false)
    console.log('   offline read after cache cleared:', ok); check('offline label reading', ok)
    await ctx.close()
  }

  // 2 count rows in glove mode + larger text: the part # and name keep their room.
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 } })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U); await wait(400)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'runs'], 'readwrite')
    for (let i = 1; i <= 3; i++) t.objectStore('parts').put({ id: 'Q' + i, partNumber: '6205-2RS-' + i, description: 'BEARING, BALL, DEEP GROOVE ' + i, manufacturer: '', mfrPartNumber: '', cage: '2', location: 'A-02', quantity: 4 * i, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    t.objectStore('runs').put({ id: 'R1', cage: '2', startedAt: Date.now() }); t.oncomplete = () => { q.result.close(); res() } } }))
  const widths = async (route) => { await p.evaluate((r) => { location.hash = r }, route); await p.waitForSelector('.count-row'); await wait(300); return p.$$eval('.count-row .count-info .row-main, .count-row .count-info > div:last-child', (e) => e.map((x) => Math.round(x.getBoundingClientRect().width))) }
  const normal = await widths('#/count/R1/loc/A-02')
  const oneRow = await p.$eval('.count-row', (r) => { const a = r.querySelector('.count-info').getBoundingClientRect(), c = r.querySelector('.count-entry').getBoundingClientRect(); return Math.abs(a.top - c.top) < 30 })
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); s.glove = true; s.textScale = 1.3; localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.reload(); await wait(400)
  const glove = await widths('#/count/R1/loc/A-02'); const due = await widths('#/due')
  console.log('2 name width normal:', normal[0], '| glove+larger count:', glove[0], '| due:', due[0], '| normal on one line:', oneRow)
  await p.goto(U + '#/count/R1/loc/A-02'); await wait(400); await p.screenshot({ path: S + 'y2-glove-count.png' })
  check('normal size keeps one line', oneRow)
  check('glove + larger text: names readable', glove[0] >= 150 && due[0] >= 150)

  // 3 TS frame key, hose labels.
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); s.glove = false; s.textScale = 1; localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.goto(U + '#/sizes?q=286TS'); await p.reload(); await wait(600)
  const ts = await p.textContent('.screen'); console.log('3 286TS key 3/8:', /Keyway\s*3\/8″ key/.test(ts)); check('286TS key', /Keyway\s*3\/8″ key/.test(ts) && !/Keyway\s*1\/2″/.test(ts))
  await p.goto(U + '#/shop?tab=hose'); await wait(500)
  const hose = await p.textContent('.screen'); console.log('   hose table says 1SN/2SN:', /1SN psi/.test(hose) && /2SN psi/.test(hose) && !/R1AT psi/.test(hose))
  check('hose columns', /1SN psi/.test(hose) && /2SN psi/.test(hose) && /Older 100R1AT/.test(hose))

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
