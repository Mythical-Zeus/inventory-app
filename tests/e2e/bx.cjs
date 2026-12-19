// Batch X: box barcodes, seen on shelf, look-alike warning, shelf swipe, search at the bottom,
// label-printer rolls, dictated notes, photo inbox, backup check.
const { chromium } = require('playwright')
const fs = require('fs')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const idb = (p, store) => p.evaluate((store) => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(store).objectStore(store).getAll(); g.onsuccess = () => { q.result.close(); r(g.result.map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v instanceof Blob ? { size: v.size } : v])))) } } }), store)
;(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, permissions: ['camera'], hasTouch: true, acceptDownloads: true })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  await ctx.addInitScript(() => {
    window.BarcodeDetector = class { static async getSupportedFormats() { return ['code_128', 'qr_code', 'ean_13'] } async detect() { return window.__bc ?? [] } }
    window.webkitSpeechRecognition = class { start() { window.__rec = this } abort() { this.onend?.() } stop() { this.onend?.() } }
    window.SpeechRecognition = window.webkitSpeechRecognition
    window.__say = (t) => window.__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] })
  })
  const p = await ctx.newPage(); const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  await p.goto(U); await wait(400)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); s.lastExportAt = Date.now(); s.lastBackupAt = Date.now(); localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'counts'], 'readwrite')
    const mk = (id, pn, desc, loc, extra = {}) => t.objectStore('parts').put({ id, partNumber: pn, description: desc, manufacturer: '', mfrPartNumber: '', cage: '1', location: loc, quantity: 5, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, ...extra })
    mk('P1', '6205-2RS', 'Bearing, ball 6205-2RS', 'A-01')
    mk('P2', 'LF3349', 'Oil filter', 'A-01', { mfrPartNumber: 'FLEET-3349' })
    mk('P3', '100-C23D10', 'Contactor 23A 120V coil', 'A-01')
    mk('P4', 'BELT-A42', 'V-belt A42', 'B-02')
    t.objectStore('counts').put({ id: 1, runId: 1, partId: 'P1', counted: 5, expected: 5, at: Date.now() - 10 * 86400000 })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(800)

  // 1 box barcodes: type one in, search finds the part by it.
  await p.goto(U + '#/part/P4'); await p.waitForSelector('.part-details')
  await p.click('.part-details summary'); await p.fill('[aria-label="Type a box barcode"]', '0 12345 67890 5'); await p.click('.box-code-add button:has-text("Add")'); await wait(300)
  let parts = await idb(p, 'parts'); const p4 = parts.find((x) => x.id === 'P4')
  console.log('1 linked:', p4.barcodes, '| chip:', await p.textContent('.box-code')); check('typed barcode linked', p4.barcodes?.length === 1 && p4.updatedAt === 1)
  await p.goto(U + '#/parts'); await p.fill('.search input', '012345678905'); await wait(400)
  const hits = await p.$$eval('.row-title', (r) => r.map((x) => x.textContent))
  console.log('   search by code:', hits); check('search by box barcode', hits.length === 1 && /A42|V-belt/.test(hits[0]))

  // 1b scan a box to link it: /scan?link=P2 then the camera "sees" a code.
  await p.goto(U + '#/scan?link=P2'); await wait(1200)
  await p.evaluate(() => (window.__bc = [{ format: 'ean_13', rawValue: '7316577058361' }])); await p.waitForFunction(() => location.hash === '#/part/P2', null, { timeout: 8000 }).catch(() => {})
  await p.evaluate(() => (window.__bc = [])); await wait(300)
  parts = await idb(p, 'parts')
  console.log('1b scan link →', await p.evaluate(() => location.hash), parts.find((x) => x.id === 'P2').barcodes); check('scan-to-link', parts.find((x) => x.id === 'P2').barcodes?.includes('7316577058361'))
  // scanning the linked box later opens the part; a new box offers to link it.
  await p.goto(U + '#/scan'); await wait(1200)
  await p.evaluate(() => (window.__bc = [{ format: 'ean_13', rawValue: '7316577058361' }])); await p.waitForFunction(() => location.hash === '#/part/P2', null, { timeout: 8000 }).catch(() => {})
  await p.evaluate(() => (window.__bc = [])); check('linked box opens part', (await p.evaluate(() => location.hash)) === '#/part/P2')
  await p.goto(U + '#/scan'); await wait(1200)
  await p.evaluate(() => (window.__bc = [{ format: 'code_128', rawValue: 'BOX-999' }])); await p.waitForSelector('.link-code', { timeout: 8000 }).catch(() => {})
  await p.evaluate(() => (window.__bc = []))
  check('unknown box offers link', (await p.locator('.link-code').count()) === 1)
  if (await p.locator('.link-code').count()) { await p.fill('[aria-label="Find the part for this barcode"]', 'contactor'); await wait(300); await p.click('.link-code .row'); await wait(500) }
  parts = await idb(p, 'parts'); check('linked from the scan panel', parts.find((x) => x.id === 'P3').barcodes?.includes('BOX-999'))

  // 2 seen on shelf: a scan from the earlier steps marks it; the line shows when newer than the last count.
  const seen = await idb(p, 'seen'); console.log('2 seen rows:', seen.map((x) => x.partId).join())
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('seen', 'readwrite'); t.objectStore('seen').put({ partId: 'P1', at: Date.now() - 86400000 }); t.oncomplete = () => { q.result.close(); res() } } }))
  await p.goto(U + '#/part/P1'); await wait(500)
  const seenLine = await p.locator('.seen-line').textContent().catch(() => '')
  console.log('   line:', seenLine); check('seen line', /Seen on shelf/.test(seenLine) && seen.some((x) => x.partId === 'P2'))

  // 4 shelf swipe: tip shows, swipe goes to the next part, the tip goes away.
  check('swipe tip', (await p.locator('.swipe-tip').count()) === 1)
  const swipe = (dx) => p.evaluate((dx) => {
    const el = document.querySelector('.part-screen h1') || document.querySelector('.part-screen')
    const mk = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 300 })
    el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(250)], changedTouches: [mk(250)] }))
    el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(250 + dx)] }))
  }, dx)
  const before = await p.evaluate(() => location.hash)
  await swipe(-160); await wait(500)
  const after = await p.evaluate(() => location.hash)
  console.log('4 swipe:', before, '→', after, '| slide:', await p.evaluate(() => document.querySelector('.slide-next, .slide-prev')?.className ?? ''))
  check('swipe moves along the shelf', after !== before && /#\/part\/P\d/.test(after))
  check('tip gone after first step', (await p.locator('.swipe-tip').count()) === 0)
  await p.click('[aria-label="Previous part on this shelf"]'); await wait(400); check('arrow back', (await p.evaluate(() => location.hash)) === before)

  // 7 dictated note on the part page.
  await p.click('.part-details summary').catch(() => {}); await p.click('.note-dictate .dictate-btn'); await wait(200)
  await p.evaluate(() => window.__say('left hand thread order two')); await wait(500)
  await p.click('.note-dictate .dictate-btn'); await wait(200)
  parts = await idb(p, 'parts'); console.log('7 note:', JSON.stringify(parts.find((x) => x.id === 'P1').notes)); check('dictated note saved', parts.find((x) => x.id === 'P1').notes === 'Left hand thread order two')

  // 3 look-alike warning when adding a part.
  await p.goto(U + '#/new'); await p.waitForSelector('#part-form')
  await p.locator('#part-form label:has-text("Part number") input').fill('lf-3349')
  await wait(600)
  const la = await p.$$eval('.look-alike', (x) => x.map((y) => y.textContent))
  console.log('3 look-alikes:', la); check('look-alike warning', la.length >= 1 && /LF3349/.test(la[0]))
  await p.screenshot({ path: S + 'x3-lookalike.png' })

  // 5 search at the bottom: setting moves the box below the content.
  await p.goto(U + '#/settings'); await wait(300)
  await p.check('[aria-label="Search at the bottom"]'); await wait(100)
  await p.goto(U + '#/'); await wait(400)
  const pos = await p.evaluate(() => [document.querySelector('.home').classList.contains('search-bottom'), document.querySelector('.home-search').getBoundingClientRect().top])
  console.log('5 bottom search:', pos); check('search at the bottom', pos[0] && pos[1] > 400)
  await p.screenshot({ path: S + 'x5-bottom.png' })
  await p.goto(U + '#/settings'); await wait(300); await p.uncheck('[aria-label="Search at the bottom"]')

  // 6 label printer: one label per page at the roll size.
  await p.goto(U + '#/labels'); await p.waitForSelector('.pick')
  await p.click('button:has-text("Select all")')
  await p.selectOption('[aria-label="Print on"]', '2x1'); await wait(200)
  check('skip grid hidden for rolls', (await p.locator('details.skip').count()) === 0)
  await p.click('.label-dock button.primary'); await p.waitForSelector('.sheet-card')
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('a:has-text("Download PDF")')])
  await dl.saveAs(S + 'x6.pdf'); const t = fs.readFileSync(S + 'x6.pdf', 'latin1')
  const box = t.match(/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/); const pages = (t.match(/\/Type\s*\/Page\b/g) || []).length
  console.log('6 roll pdf:', box && box.slice(1), 'pages', pages)
  const pdfOk = !!box && Math.round(+box[1]) === 144 && Math.round(+box[2]) === 72 && pages === 4
  await p.click('button:has-text("Done")'); await wait(200)
  check('2x1 roll pdf', pdfOk)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); delete s.labelRoll; localStorage.setItem('inv.settings', JSON.stringify(s)) })

  // 8 photo inbox: three photos, two matched (box barcode, catalog #), one picked by hand.
  await p.goto(U + '#/inbox'); await p.waitForSelector('text=Choose photos')
  const choose = async (file, bc) => { await p.evaluate((bc) => (window.__bc = bc), bc); await p.setInputFiles('[aria-label="Choose photos"]', S + 'labels/' + file); await p.waitForFunction(() => !document.querySelector('.inbox-progress'), null, { timeout: 90000 }) }
  await choose('bearing.jpg', [{ format: 'ean_13', rawValue: '7316577058361' }])
  await choose('ab.jpg', [{ format: 'code_128', rawValue: '100-C23D10' }])
  await choose('motor.jpg', [])
  const rows = await p.$$eval('.inbox-item', (r) => r.map((x) => x.querySelector('.row-main').textContent))
  console.log('8 inbox:', rows); check('inbox matched by barcode and number', /LF3349/.test(rows[0]) && /100-C23D10/.test(rows[1]))
  await p.locator('.inbox-item').nth(2).locator('.chip:has-text("part…")').click()
  await p.fill('[aria-label="Find the part for this photo"]', 'belt'); await wait(300); await p.locator('.inbox-pick .chip').first().click(); await wait(200)
  await p.screenshot({ path: S + 'x8-inbox.png', fullPage: true })
  await p.click('.inbox-attach'); await p.waitForFunction(() => !document.querySelector('.inbox-item'), null, { timeout: 20000 }).catch(() => {})
  parts = await idb(p, 'parts'); const photos = await idb(p, 'photos')
  console.log('   attached to:', photos.map((x) => x.partId).sort().join()); check('inbox attached 3', photos.map((x) => x.partId).sort().join() === 'P2,P3,P4' && parts.filter((x) => x.hasPhoto).length === 3)

  // 9 backup check: a good backup passes; a damaged copy is caught.
  await p.goto(U + '#/data'); await wait(300)
  const [bk] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Make backup")')]); await bk.saveAs(S + 'x9.zip')
  await p.setInputFiles('[aria-label="Backup to check"]', S + 'x9.zip'); await p.waitForSelector('.backup-check', { timeout: 20000 })
  const good = await p.textContent('.backup-check'); console.log('9 check:', good.slice(0, 160)); check('good backup passes', /backup is good/.test(good) && /Parts44/.test(good.replace(/\s/g, '')))
  const z = fs.readFileSync(S + 'x9.zip'); const i = z.indexOf(Buffer.from('photos/')); const bad = Buffer.from(z); for (let k = 0; k < 40; k++) bad[i + 200 + k] ^= 0x5a; fs.writeFileSync(S + 'x9-bad.zip', bad)
  await p.setInputFiles('[aria-label="Backup to check"]', S + 'x9-bad.zip'); await p.waitForSelector('.backup-check.bad', { timeout: 20000 }).catch(() => {})
  const badTxt = await p.textContent('.backup-check'); console.log('   damaged:', badTxt.slice(0, 160)); check('damaged backup caught', /problems/.test(badTxt) && /damaged/.test(badTxt))
  check('check changed nothing', (await idb(p, 'parts')).length === 4)
  await p.screenshot({ path: S + 'x9-check.png', fullPage: true })

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
