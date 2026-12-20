// Batch AB: "Can use instead" links (part page, search, machine page, spares sheet), datasheets on parts (search
// inside, undo, backup), locked backups, measure from a photo, reading a filled paper count sheet, screen kept on.
const { chromium } = require('playwright')
const { jsPDF } = require('jspdf')
const fs = require('fs')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const pdfText = async (file) => {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(file)), verbosity: 0 }).promise
  let t = ''
  for (let i = 1; i <= doc.numPages; i++) t += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ') + '\n'
  return t
}
;(async () => {
  // Made-up datasheet with a word found nowhere else.
  const ds = new jsPDF(); ds.setFontSize(14); ds.text('DEEP GROOVE BALL BEARING DATASHEET', 20, 20); ds.setFontSize(11)
  ds.text('Series 6205 with QUASARLUBE high-temperature grease, 25 x 52 x 15 mm', 20, 32)
  fs.writeFileSync(S + 'datasheet.pdf', Buffer.from(ds.output('arraybuffer')))

  const b = await chromium.launch(); const errs = []
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, isMobile: true, hasTouch: true, acceptDownloads: true })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  // A pretend Screen Wake Lock: counts requests and releases.
  await ctx.addInitScript(() => {
    window.__wl = { req: 0, rel: 0 }
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__wl.req++; const s = new EventTarget(); s.released = false; s.release = async () => { if (!s.released) { s.released = true; window.__wl.rel++ } }; return s } } })
  })
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U); await wait(400)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); Object.assign(s, { lastExportAt: Date.now(), lastBackupAt: Date.now(), swipeHint: true }); localStorage.setItem('inv.settings', JSON.stringify(s)); localStorage.setItem('inv.phoneCopyAt', String(Date.now())) })
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines', 'partMachines'], 'readwrite')
    const mk = (id, pn, d, x = {}) => ({ id, partNumber: pn, description: d, manufacturer: '', mfrPartNumber: '', cage: '2', location: 'C-01', quantity: 5, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, ...x })
    t.objectStore('parts').put(mk('BRG', '6205-2RS', 'BEARING, BALL, 6205-2RS', { quantity: 0, location: 'C-02' }))
    t.objectStore('parts').put(mk('ALT', 'SKF-6205-2RSH', 'BEARING, BALL, 6205 SKF', { quantity: 6, location: 'D-11' }))
    t.objectStore('parts').put(mk('SEAL', 'SL-4072', 'SEAL, SHAFT, 40MM', { location: 'C-03' }))
    t.objectStore('parts').put(mk('BELT', 'BX-4L460', 'BELT, V, 4L460', { location: 'C-04', quantity: 3 }))
    t.objectStore('parts').put(mk('FUSE', 'FRN-R-30', 'FUSE, 30A, RK5', { location: 'C-05', quantity: 10 }))
    t.objectStore('machines').put({ id: 'M1', name: 'Conveyor CV-9', area: 'Line 2', assetNo: 'A-1009', make: 'Acme', model: 'CV-9', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    t.objectStore('partMachines').put({ partId: 'BRG', machineId: 'M1', qty: '2', note: 'Drive end' })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(500)
  const to = async (r) => { await p.evaluate((r) => { location.hash = r }, r); await wait(600) }
  const part = (id) => p.evaluate((id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get(id); g.onsuccess = () => { q.result.close(); res(g.result) } } }), id)
  const all = (store) => p.evaluate((s) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { q.result.close(); res(g.result) } } }), store)
  const toastText = async () => (await p.$$eval('.toast', (t) => t.map((x) => x.textContent).join(' | ')))

  // 1 Can use instead: link from the part page, both ways; banner when out; tag in search; machine page; sheet.
  await to('#/part/BRG')
  await p.click('.part-details > summary')
  await p.click('button:has-text("Add a part that can be used instead")')
  await p.fill('.sheet-card input[type=search]', 'SKF'); await wait(300)
  await p.click('.sheet-card .row.pick'); await p.click('.sheet-card button:has-text("Link 1 part")'); await wait(500)
  const brg = await part('BRG'), alt = await part('ALT'); console.log('1 links:', JSON.stringify(brg.standIns), JSON.stringify(alt.standIns))
  check('linked both ways', brg.standIns?.includes('ALT') && alt.standIns?.includes('BRG'))
  const banner = await p.textContent('.standin-card').catch(() => ''); console.log('   banner:', banner)
  check('out-of-stock banner points to the stand-in', /use instead/i.test(banner) && /SKF-6205-2RSH/.test(banner) && /D-11/.test(banner))
  check('history logged', (await all('history')).some((h) => h.partId === 'BRG' && h.changes.some((c) => c.field === 'Can use instead')))
  await to('#/parts'); await p.fill('.search input', '6205-2RS '); await wait(500)
  const rows = await p.$$eval('.list .row-title', (r) => r.map((x) => x.textContent)); console.log('   search:', rows.join(' | '))
  check('search tags the stand-in', /Use instead/.test(await p.textContent('.screen')))
  await to('#/machine/M1')
  const ml = await p.textContent('.standin-line').catch(() => ''); console.log('   machine:', ml)
  check('machine page shows what to use instead', /SKF-6205-2RSH/.test(ml) && /6 on D-11/.test(ml))
  const dl = p.waitForEvent('download'); await p.click('button:has-text("Spares sheet")'); const d = await dl
  await d.saveAs(S + 'spares-cc.pdf'); const sheet = (await pdfText(S + 'spares-cc.pdf')).replace(/\s+/g, ' '); console.log('   sheet:', sheet.slice(0, 200))
  check('spares sheet says what to use', /Use SKF-6205-2RSH/.test(sheet))
  await to('#/part/ALT'); await p.click('.part-details > summary'); await p.click('[aria-label="Remove 6205-2RS from can use instead"]'); await wait(400)
  check('unlink both ways', !(await part('BRG')).standIns?.length && !(await part('ALT')).standIns?.length)
  await p.click('.toast button:has-text("Undo")'); await wait(400)
  check('undo relinks', (await part('BRG')).standIns?.includes('ALT'))

  // 2 Datasheets: PDF words are searchable; remove and undo.
  await to('#/part/SEAL')
  await p.setInputFiles('[aria-label="Datasheet file"]', S + 'datasheet.pdf')
  await p.waitForSelector('.doc-row', { timeout: 30000 }); await wait(300)
  const dr = await p.textContent('.doc-row'); console.log('2 doc:', dr, '|', await toastText())
  check('datasheet listed as searchable', /datasheet\.pdf/.test(dr) && /searchable/.test(dr))
  check('words stored on the part', /quasarlube/.test((await part('SEAL')).docWords || ''))
  await to('#/parts'); await p.fill('.search input', 'quasarlube'); await wait(500)
  check('search finds words inside the datasheet', /SL-4072/.test(await p.textContent('.screen')))
  await to('#/part/SEAL'); await p.click('[aria-label="Remove datasheet.pdf"]'); await wait(400)
  check('removed', !(await p.$('.doc-row')) && !(await part('SEAL')).docWords)
  await p.click('.toast button:has-text("Undo")'); await wait(500)
  check('undo puts it back', !!(await p.$('.doc-row')) && /quasarlube/.test((await part('SEAL')).docWords || ''))

  // 3 Locked backups: set a password; the backup is .locked; restore asks for it, says when it's wrong.
  await to('#/data')
  await p.click('button:has-text("Set a password")')
  await p.fill('[aria-label="New backup password"]', 'shortpw'); await p.fill('[aria-label="New backup password again"]', 'shortpw')
  check('too short refused', await p.isDisabled('.pass-form button[type=submit]'))
  await p.fill('[aria-label="New backup password"]', 'gasket-2026'); await p.fill('[aria-label="New backup password again"]', 'gasket-2026')
  await p.click('.pass-form button[type=submit]'); await wait(300)
  const dl2 = p.waitForEvent('download'); await p.click('button:has-text("Make backup")'); const bk = await dl2
  await bk.saveAs(S + 'cc-backup.locked'); const head = fs.readFileSync(S + 'cc-backup.locked').subarray(0, 8).toString(); console.log('3 backup:', bk.suggestedFilename(), head)
  check('locked backup file', /\.locked$/.test(bk.suggestedFilename()) && head === 'PARTSLK1')
  check('password not inside the backup settings', !fs.readFileSync(S + 'cc-backup.locked').includes('gasket-2026'))
  await p.click('button:has-text("Turn off")'); await wait(200)
  // Change something, so the restore can be seen to work: take the datasheet off.
  await to('#/part/SEAL'); await p.click('[aria-label="Remove datasheet.pdf"]'); await wait(300)
  await to('#/data')
  await p.setInputFiles('#root input[accept^=".zip"]', S + 'cc-backup.locked'); await wait(800)
  check('asks for the password', !!(await p.$('[aria-label="Backup password"]')))
  await p.fill('[aria-label="Password"]', 'wrong one'); await p.click('[aria-label="Backup password"] button:has-text("Open")'); await wait(2500)
  const wrong = await p.textContent('[aria-label="Backup password"]').catch(() => ''); console.log('   wrong:', wrong)
  check('wrong password said', /doesn.t open/i.test(wrong))
  await p.fill('[aria-label="Password"]', 'gasket-2026'); await p.click('[aria-label="Backup password"] button:has-text("Open")')
  await p.waitForSelector('[aria-label="Restore backup"]', { timeout: 20000 })
  await p.click('button:has-text("Replace and restore")'); await wait(2500)
  const docs = await all('partDocs'); console.log('   docs after restore:', docs.map((x) => x.name + ':' + x.size).join(','))
  check('datasheet back from the backup', docs.length === 1 && docs[0].partId === 'SEAL' && docs[0].size > 500)
  check('stand-in links back', (await part('BRG')).standIns?.includes('ALT'))

  // 4 Measure: a made-up photo: an 856 px "card" (85.6 mm) and a 520 px part -> 52.0 mm.
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 1200, 800); g.fillStyle = '#246'; g.fillRect(100, 100, 856, 540 * 0.6); g.fillStyle = '#933'; g.fillRect(100, 600, 520, 60); return c.toDataURL('image/png').split(',')[1] })
  fs.writeFileSync(S + 'measure.png', Buffer.from(png, 'base64'))
  const fc = p.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null)
  await to('#/measure')
  const chooser = await fc
  if (chooser) await chooser.setFiles(S + 'measure.png'); else await p.setInputFiles('[aria-label="Photo to measure"]', S + 'measure.png')
  await p.waitForSelector('.measure-canvas'); await wait(400)
  const box = await p.$eval('.measure-canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, k: r.width / c.width } })
  const tapAt = async (x, y) => { await p.mouse.move(box.x + x * box.k, box.y + y * box.k); await p.mouse.down(); await p.mouse.up(); await wait(150) }
  await tapAt(100, 200); await tapAt(956, 200)
  check('after the reference, pick what to measure', !!(await p.$('[aria-label="What to measure"]')))
  await p.click('[aria-label="What to measure"] .chip:has-text("Width")')
  await tapAt(100, 630); await tapAt(620, 630)
  const m = await p.textContent('.measure-list').catch(() => ''); console.log('4 measure:', m, '| k:', box.k.toFixed(3))
  const mm = Number((m.match(/([\d.]+) mm/) || [])[1])
  check('reads about 52 mm', Math.abs(mm - 52) <= 1)
  await p.click('.measure-list button:has-text("Look up")'); await wait(500)
  check('look up goes to sizes with the reading', /#\/sizes\?q=width%205[12]/.test(p.url()))

  // 5 Read a filled paper count sheet (printed numbers stand in for handwriting).
  const sheetPng = await p.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 1700; c.height = 1000; const g = c.getContext('2d')
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1700, 1000); g.fillStyle = '#000'
    g.font = 'bold 34px Arial'; g.fillText('Part #', 60, 120); g.fillText('Description', 420, 120); g.fillText('Unit', 1100, 120); g.fillText('Counted', 1350, 120)
    g.fillRect(60, 135, 1580, 3)
    const rows = [['6205-2RS', 'BEARING, BALL', '4'], ['SL-4072', 'SEAL, SHAFT', '12'], ['BX-4L460', 'BELT, V', ''], ['FRN-R-30', 'FUSE, 30A', '7']]
    rows.forEach(([pn, d, n], i) => { const y = 220 + i * 120; g.font = '34px Arial'; g.fillText(pn, 60, y); g.fillText(d, 420, y); g.fillText('EA', 1100, y); g.fillRect(1340, y + 14, 280, 2); if (n) { g.font = '44px Courier New'; g.fillText(n, 1420, y) } })
    return c.toDataURL('image/png').split(',')[1]
  })
  fs.writeFileSync(S + 'filled-sheet.png', Buffer.from(sheetPng, 'base64'))
  await to('#/count')
  check('read-back link beside the paper sheet', !!(await p.$('.sheet-read-link')))
  await p.click('.sheet-read-link')
  await p.setInputFiles('[aria-label="Photo of the filled sheet"]', S + 'filled-sheet.png')
  await p.waitForSelector('.sheet-read-list li, .sheet-read .off-text', { timeout: 60000 }); await wait(300)
  const got = await p.$$eval('.sheet-read-list li', (l) => l.map((x) => x.querySelector('.row-title').textContent + '=' + x.querySelector('.sheet-read-num').value)); console.log('5 read:', got.join(' '), '|', await p.textContent('.sheet-read'))
  check('read the counts', got.includes('6205-2RS=4') && got.includes('SL-4072=12') && got.includes('FRN-R-30=7'))
  check('blank row unticked', got.includes('BX-4L460=') && await p.isDisabled('[aria-label="Save BX-4L460"]'))
  await p.fill('[aria-label="Counted for FRN-R-30"]', '9')
  await p.uncheck('[aria-label="Save SL-4072"]')
  await p.click('.sheet-read button:has-text("Save 2")'); await wait(800)
  const counts = await all('counts'); console.log('   counts:', counts.map((c) => c.partId + '=' + c.counted).join(' '), '| url:', p.url())
  check('saved the ticked counts into the cage count', counts.length === 2 && counts.some((c) => c.partId === 'BRG' && c.counted === 4) && counts.some((c) => c.partId === 'FUSE' && c.counted === 9))
  check('went to the count', /#\/count\/[^/]+$/.test(p.url()))

  // 6 Screen stays on while counting, let go when leaving.
  const before = await p.evaluate(() => ({ ...window.__wl }))
  await to('#/count'); const after = await p.evaluate(() => ({ ...window.__wl })); console.log('6 wake lock:', JSON.stringify(before), JSON.stringify(after))
  check('wake lock asked for on the count screen', before.req >= 1)
  check('released on leaving', after.rel >= 1)

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
