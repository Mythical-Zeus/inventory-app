// Batch AA: count a reel by its size, machine spares sheet (PDF), parts from a manual (PDF), this week's changes
// with undo, Bluetooth scale (mocked), WebP photos, and the count screen's box mode.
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
  // Made-up manual: a parts list with one number split by a space, one under its alternate number, one not stocked.
  const m = new jsPDF()
  m.setFontSize(16); m.text('CONVEYOR CV-9 OPERATING MANUAL', 20, 20); m.setFontSize(11)
  m.text('Page 3 of 10     Revised 04/12/2021', 20, 30)
  m.text('Item  Description        Part no.       Qty', 20, 45)
  m.text('1     Bearing, ball      6205 2RS       2', 20, 53)
  m.text('2     Seal, shaft        CR-12345       1', 20, 61)
  m.text('3     Coupling insert    ZZ-99881       1', 20, 69)
  m.text('4     Motor 5 HP 230V 60Hz', 20, 77)
  fs.writeFileSync(S + 'manual.pdf', Buffer.from(m.output('arraybuffer')))
  const scan = new jsPDF(); scan.rect(20, 20, 100, 60, 'F'); fs.writeFileSync(S + 'scan.pdf', Buffer.from(scan.output('arraybuffer')))

  const b = await chromium.launch(); const errs = []
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, isMobile: true, hasTouch: true, acceptDownloads: true })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  // A pretend Bluetooth scale: window.__weigh(flags, raw) sends one Weight Measurement.
  await ctx.addInitScript(() => {
    const ch = new EventTarget(); ch.startNotifications = async () => ch
    const dev = new EventTarget(); dev.name = 'Test scale'
    dev.gatt = { connected: false, connect: async () => { dev.gatt.connected = true; return { getPrimaryService: async (s) => { if (s !== 0x181d) throw new Error('no service'); return { getCharacteristic: async () => ch } } } }, disconnect() { dev.gatt.connected = false; dev.dispatchEvent(new Event('gattserverdisconnected')) } }
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async (o) => { window.__btFilter = JSON.stringify(o); return dev } } })
    window.__weigh = (flags, raw) => { const dv = new DataView(new ArrayBuffer(3)); dv.setUint8(0, flags); dv.setUint16(1, raw, true); ch.value = dv; ch.dispatchEvent(new Event('characteristicvaluechanged')) }
  })
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U); await wait(400)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); Object.assign(s, { lastExportAt: Date.now(), lastBackupAt: Date.now(), swipeHint: true }); localStorage.setItem('inv.settings', JSON.stringify(s)); localStorage.setItem('inv.phoneCopyAt', String(Date.now())) })
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'runs', 'history', 'machines', 'partMachines'], 'readwrite')
    const mk = (id, pn, d, x = {}) => ({ id, partNumber: pn, description: d, manufacturer: '', mfrPartNumber: '', cage: '2', location: 'C-01', quantity: 5, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: Date.now() - 864e5 * 400, updatedAt: 1, ...x })
    t.objectStore('parts').put(mk('WIRE', 'THHN-12-BLK', 'WIRE, THHN, 12 AWG, BLACK', { uom: 'FT', quantity: 2700 }))
    t.objectStore('parts').put(mk('BRG', '6205-2RS', 'BEARING, BALL, 6205-2RS', { location: 'C-02', quantity: 0 }))
    t.objectStore('parts').put(mk('SEAL', 'SL-40', 'SEAL, SHAFT, 40MM', { altNumbers: 'CR-12345', location: 'C-02' }))
    t.objectStore('parts').put(mk('BOLT', 'HHCS-38', 'BOLT, HEX, 3/8-16 X 1', { packSize: 50 }))
    t.objectStore('parts').put(mk('OBS', 'OB-1', 'OLD BELT', { obsolete: true }))
    t.objectStore('machines').put({ id: 'M1', name: 'Conveyor CV-9', area: 'Line 2', assetNo: 'A-1009', make: 'Acme', model: 'CV-9', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    t.objectStore('partMachines').put({ partId: 'BOLT', machineId: 'M1', qty: '8', note: 'Guard' })
    t.objectStore('partMachines').put({ partId: 'OBS', machineId: 'M1', qty: '1', note: '' })
    t.objectStore('runs').put({ id: 'R1', cage: '2', startedAt: Date.now() })
    // Changes this week: one still undoable, one changed again since, one from last month (not shown).
    t.objectStore('history').put({ partId: 'SEAL', at: Date.now() - 3600e3, reason: 'Edited', changes: [{ field: 'Location', from: 'B-07', to: 'C-02' }, { field: 'Notes', from: '', to: 'changed' }] })
    t.objectStore('history').put({ partId: 'BOLT', at: Date.now() - 2 * 864e5, reason: 'Edited', changes: [{ field: 'Description', from: 'BOLT 3/8', to: 'BOLT, HEX, 3/8' }] })
    t.objectStore('history').put({ partId: 'BOLT', at: Date.now() - 30 * 864e5, reason: 'Edited', changes: [{ field: 'Unit', from: 'BX', to: 'EA' }] })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(500)
  const to = async (r) => { await p.evaluate((r) => { location.hash = r }, r); await wait(600) }
  const part = (id) => p.evaluate((id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get(id); g.onsuccess = () => { q.result.close(); res(g.result) } } }), id)
  const all = (store) => p.evaluate((s) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { q.result.close(); res(g.result) } } }), store)

  // 1 Count screen: no box button on plain rows; on a part with a box size; box mode gives wide buttons.
  await to('#/count/R1/loc/C-01')
  check('plain row has no box button', !(await p.$('#cr-WIRE .box-btn')))
  check('part with a box size keeps the box button', !!(await p.$('#cr-BOLT .box-btn')))
  const iw = await p.$eval('#cr-WIRE .count-entry input', (e) => e.getBoundingClientRect().width); console.log('1 input width:', iw)
  check('plain rows get the wide input back', iw > 64)
  await p.click('[aria-label="Count by the box or reel"]'); await wait(200)
  check('box mode: wide Boxes buttons', (await p.$$('.count-row .weigh-wide')).length >= 2 && /Box mode/.test(await p.textContent('.hint-bar')))

  // 2 Reel: 12 AWG THHN, 12" across the wire, 5" core, 6" wide -> about 2765 ft.
  await p.click('#cr-WIRE .weigh-wide'); await wait(200)
  check('reel mode first for a part stocked in feet', !!(await p.$('[aria-label="Count a reel"]')))
  await p.fill('[aria-label="Outside of the wound wire"]', '12'); await p.fill('[aria-label="Core diameter"]', '5'); await p.fill('[aria-label="Inside width between the flanges"]', '6')
  await p.click('.box-sheet .chip:has-text("12 AWG")')
  const reel = await p.textContent('.box-total'); console.log('2 reel ft:', reel)
  check('reel length', reel === '2765')
  await p.click('[aria-label="Reel sizes in millimetres"]')
  check('sizes converted to mm', (await p.inputValue('[aria-label="Core diameter"]')) === '127' && (await p.inputValue('[aria-label="Wire outside diameter"]')) === '3.3')
  await p.click('[aria-label="Reel sizes in inches"]')
  await p.click('.box-sheet button[type=submit]'); await wait(400)
  const w = await part('WIRE'); console.log('   saved:', w.quantity, JSON.stringify(w.reel))
  check('count saved from the reel', w.quantity >= 2700 && w.quantity <= 2830 && w.reel && w.reel.core === 5 && w.reel.width === 6)
  check('box mode survives', !!(await p.$('.count-row .weigh-wide')))
  await p.click('[aria-label="Stop counting by the box"]'); await wait(200)
  check('reel part now has the small button', !!(await p.$('#cr-WIRE .box-btn')) || /Matches|Counted|2\d{3}/.test(await p.textContent('#cr-WIRE')))

  // 3 Glove mode: every row gets the box button.
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); s.glove = true; localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.reload(); await wait(700)
  check('glove mode: box button on plain rows', (await p.$$('.count-row .box-btn')).length >= 1 && !!(await p.$('#cr-BOLT .box-btn')))
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); s.glove = false; localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.reload(); await wait(500)

  // 4 Bluetooth scale: readings go into the box last tapped, converted to the sheet's unit.
  await p.click('[aria-label="Count by weight"]'); await p.click('#cr-BOLT .weigh-wide'); await wait(200)
  await p.click('.bt-btn'); await wait(300)
  check('asked for the weight-scale service', /6173/.test(await p.evaluate(() => window.__btFilter)))
  await p.evaluate(() => window.__weigh(0, 20)) // 20 x 0.005 kg = 0.1 kg
  await wait(100); const sw = await p.inputValue('[aria-label="Sample weight"]'); console.log('4 sample g:', sw)
  check('kg reading into the sample, in grams', sw === '100')
  await p.focus('[aria-label="Total weight"]'); await p.evaluate(() => window.__weigh(1, 110)) // 1.10 lb
  await wait(100); const tw = await p.inputValue('[aria-label="Total weight"]'); console.log('   total g:', tw, '| status:', await p.textContent('.bt-scale'))
  check('lb reading into the total, in grams', tw === '498.952')
  check('count from the scale', /\b50\b/.test(await p.textContent('.weigh-result')))
  await p.click('.weigh .btn:has-text("Cancel")'); await p.click('[aria-label="Stop counting by weight"]')

  // 5 Machine: spares sheet PDF lists the parts with where they are; obsolete left off.
  await to('#/machine/M1')
  const dl = p.waitForEvent('download'); await p.click('button:has-text("Spares sheet")'); const d = await dl
  await d.saveAs(S + 'spares.pdf'); const txt = await pdfText(S + 'spares.pdf'); console.log('5 sheet:', d.suggestedFilename(), txt.replace(/\s+/g, ' ').slice(0, 160))
  check('sheet named for the machine', /^Spares_Conveyor_CV-9_/.test(d.suggestedFilename()))
  check('sheet lists the part, use and shelf', /HHCS-38/.test(txt) && /Guard/.test(txt) && /C-01/.test(txt) && !/OB-1/.test(txt))

  // 6 Parts from a manual: 6205 2RS and CR-12345 found; ZZ-99881 listed as not stocked; page numbers and sizes ignored.
  let fc = p.waitForEvent('filechooser'); await p.click('button:has-text("From a manual")'); await (await fc).setFiles(S + 'manual.pdf')
  await p.waitForSelector('.manual-hit, .off-text', { timeout: 30000 }); await wait(200)
  const hits = await p.$$eval('.manual-hit', (r) => r.map((x) => x.textContent)); console.log('6 hits:', hits.map((h) => h.slice(0, 50)).join(' | '))
  check('manual finds both stocked parts', hits.length === 2 && hits.some((h) => /6205-2RS/.test(h)) && hits.some((h) => /SL-40/.test(h)))
  await p.click('button:has-text("number")'); const others = await p.$$eval('.manual-others li strong', (r) => r.map((x) => x.textContent)); console.log('   not stocked:', others.join(', '))
  check('unstocked number listed, noise left out', others.includes('ZZ-99881') && !others.some((o) => /04\/12|230V|60Hz|^10$/.test(o)))
  await p.click('.manual-sheet button:has-text("Add 2")'); await wait(400)
  const links = (await all('partMachines')).filter((l) => l.machineId === 'M1').map((l) => l.partId).sort(); console.log('   links:', links.join(','))
  check('manual parts linked', links.includes('BRG') && links.includes('SEAL'))
  fc = p.waitForEvent('filechooser'); await p.click('button:has-text("From a manual")'); await (await fc).setFiles(S + 'manual.pdf')
  await p.waitForSelector('.manual-sheet .muted.small:has-text("found")', { timeout: 30000 })
  check('second time: already on the machine', /2 already on this machine/.test(await p.textContent('.manual-sheet')) && !(await p.$('.manual-hit')))
  await p.click('.manual-sheet button:has-text("Pick another PDF")').catch(() => {})
  fc = p.waitForEvent('filechooser'); await p.click('.manual-sheet button:has-text("Pick another PDF")'); await (await fc).setFiles(S + 'scan.pdf')
  await p.waitForSelector('.manual-sheet .off-text', { timeout: 30000 })
  check('scanned PDF explained', /scan/.test(await p.textContent('.manual-sheet .off-text')))
  await p.click('.manual-sheet .btn:has-text("Cancel"), .manual-sheet .btn:has-text("Close")')
  fc = p.waitForEvent('filechooser'); await p.click('button:has-text("From a manual")'); await (await fc).setFiles(S + 'manual.pdf')
  await p.waitForSelector('.manual-sheet .muted.small:has-text("found")', { timeout: 30000 })
  await p.click('button:has-text("number")'); await p.click('[aria-label="New part ZZ-99881"]'); await wait(600)
  check('new part from the manual prefilled', /#\/new/.test(p.url()) && (await p.locator('input[autocapitalize="characters"]').first().inputValue().catch(() => '')) === 'ZZ-99881')

  // 7 This week's changes: grouped by day, undo puts a field back, "changed again since" when it can't.
  await to('#/more'); await p.click('text=This week’s changes'); await wait(500)
  const heads = await p.$$eval('.section-title', (h) => h.map((x) => x.textContent)); console.log('7 days:', heads.join(' | '))
  check('grouped by day, last month left out', heads.some((h) => /^Today/.test(h)) && !(await p.textContent('.screen')).includes('BX'))
  check('reel count listed with undo', !!(await p.$('[aria-label^="Undo counted of THHN-12-BLK"]')))
  await p.click('[aria-label^="Undo edited of SL-40"]'); await wait(400)
  const seal = await part('SEAL'); console.log('   seal location:', seal.location)
  check('undo puts the location back', seal.location === 'B-07')
  check('undo logged', (await all('history')).some((h) => h.partId === 'SEAL' && h.reason === 'Undo'))
  check('undone entry now changed since', /Location changed again since/.test(await p.textContent('.screen'))) // all days: just after midnight the entry sits under Yesterday
  await p.click('[aria-label^="Undo counted of THHN-12-BLK"]'); await wait(400)
  check('count undone', (await part('WIRE')).quantity === 2700)

  // 8 Photos are stored as WebP (smaller); the part still shows its photo.
  await to('#/edit/BRG')
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#fff'; g.font = '80px sans-serif'; g.fillText('6205', 160, 260); return c.toDataURL('image/png').split(',')[1] })
  await p.locator('input[type=file]').nth(1).setInputFiles({ name: 'brg.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }); await wait(800)
  await p.click('button[form=part-form][type=submit]'); await wait(800)
  const ph = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('photos').objectStore('photos').get('BRG'); g.onsuccess = () => { q.result.close(); res(g.result && [g.result.full.type, g.result.thumb.type]) } } }))
  console.log('8 photo types:', ph)
  check('photo saved as WebP', ph && ph[0] === 'image/webp' && ph[1] === 'image/webp')
  await to('#/part/BRG'); check('photo shows', await p.$eval('img', (i) => i.complete && i.naturalWidth > 0).catch(() => false))

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
