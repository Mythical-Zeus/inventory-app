// Batch AC: camera-friendly count sheet (digit boxes, sheet code, every row placed), stand-in prompt and
// suggestions, scanned datasheets read by OCR, glove tap sizes, measure (height fix, edge snap), More search and
// most used, share to the app, shelf photo compare, backup drill, spoken prompts while counting by voice.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const S = path.join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const PDFJS = path.join(__dirname, '..', '..', 'node_modules', 'pdfjs-dist', 'build')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : undefined
const shot = async (pg, n) => { if (process.env.SHOTS) await pg.screenshot({ path: S + 'shot-' + n + '.png' }) }
const want = (n) => !only || only.has(String(n))
;(async () => {
  const b = await chromium.launch(); const errs = []
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, isMobile: true, hasTouch: true, acceptDownloads: true })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  // pdf.js for drawing a printed sheet in the page (the test's "printer").
  await ctx.route(/\/__pdfjs\//, (r) => r.fulfill({ path: path.join(PDFJS, new URL(r.request().url()).pathname.split('/').pop()), contentType: 'text/javascript' }))
  // Pretend speech: what the phone says is kept in window.__spoken; window.__hear(text) is something heard.
  await ctx.addInitScript(() => {
    window.__spoken = []
    class Utter { constructor(t) { this.text = t } }
    const synth = { speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 30) }, cancel() {} }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utter, configurable: true, writable: true })
    Object.defineProperty(window, 'speechSynthesis', { get: () => synth, configurable: true })
    class Rec { start() { window.__rec = this } stop() { this.onend && this.onend() } abort() { this.onend && this.onend() } }
    window.SpeechRecognition = Rec
    window.__hear = (t) => { const r = [{ transcript: t }]; r.isFinal = true; window.__rec.onresult({ resultIndex: 0, results: [r] }) }
  })
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U); await wait(400)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); Object.assign(s, { lastExportAt: Date.now(), lastBackupAt: Date.now(), swipeHint: true, seenVersion: '9.9.9' }); localStorage.setItem('inv.debugSheet', '1'); localStorage.setItem('inv.settings', JSON.stringify(s)); localStorage.setItem('inv.phoneCopyAt', String(Date.now())) })
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines', 'partMachines'], 'readwrite')
    const mk = (id, pn, d, x = {}) => ({ id, partNumber: pn, description: d, manufacturer: '', mfrPartNumber: '', cage: '2', location: 'C-01', quantity: 5, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, ...x })
    const rows = [
      ['BRG', '6205-2RS', 'BEARING, BALL, 6205-2RS', { quantity: 0, location: 'C-02' }],
      ['ALT', 'SKF-6205-2RSH', 'BEARING, BALL, 6205 SKF', { quantity: 6, location: 'D-11', manufacturer: 'SKF' }],
      ['ALT2', '6205-LLU', 'BEARING, BALL, NTN', { quantity: 3, location: 'D-12', manufacturer: 'NTN' }],
      ['OTHER', '6206-2RS', 'BEARING, BALL, 6206', { quantity: 4, location: 'D-13' }],
      ['SEAL', 'SL-4072', 'SEAL, SHAFT, 40MM', { location: 'C-03' }],
      ['BELT', 'BX-4L460', 'BELT, V, 4L460', { location: 'C-04', quantity: 3 }],
      ['FUSE', 'FRN-R-30', 'FUSE, 30A, RK5', { location: 'C-05', quantity: 10 }],
      ['HOSE', 'H-1/2-PUSH', 'HOSE, PUSH-LOK, 1/2', { location: 'C-05', quantity: 40, uom: 'FT' }],
      ['CPL', 'L-095', 'COUPLING, JAW, L095', { location: 'C-06', quantity: 2 }],
      ['GRS', 'GR-EP2', 'GREASE, EP2, TUBE', { location: 'C-06', quantity: 12 }],
    ]
    for (const [id, pn, d, x] of rows) t.objectStore('parts').put(mk(id, pn, d, x))
    t.objectStore('machines').put({ id: 'M1', name: 'Conveyor CV-9', area: 'Line 2', assetNo: 'A-1009', make: 'Acme', model: 'CV-9', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    t.objectStore('partMachines').put({ partId: 'BRG', machineId: 'M1', qty: '2', note: '' })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(500)
  const to = async (r) => { await p.evaluate((r) => { location.hash = r }, r); await wait(600) }
  const part = (id) => p.evaluate((id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get(id); g.onsuccess = () => { q.result.close(); res(g.result) } } }), id)
  const all = (store) => p.evaluate((s) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { q.result.close(); res(g.result) } } }), store)

  // 1 Count sheet: digit boxes and a sheet code; a photo of it (tilted, one Part # smudged) is read row by row.
  if (want(1)) {
    await to('#/count')
    const dl = p.waitForEvent('download'); await p.click('.count-sheet-link'); const d = await dl
    await d.saveAs(S + 'sheet.pdf')
    const rec = (await all('kv')).find((k) => k.key.startsWith('sheet:')).value
    console.log('1 sheet:', rec.id, 'pages:', rec.pages.length, 'rows:', rec.pages[0].length)
    check('sheet layout kept', rec.pages[0].length === 10 && rec.boxes === 5)
    const counts = { BRG: '4', SEAL: '12', BELT: '', FUSE: '7', HOSE: '135', CPL: '0', ALT: '6', ALT2: '30', OTHER: '', GRS: '9' }
    const png = await p.evaluate(async ({ pdf, rec, counts }) => {
      const pdfjs = await import('/__pdfjs/pdf.min.mjs')
      pdfjs.GlobalWorkerOptions.workerSrc = '/__pdfjs/pdf.worker.min.mjs'
      const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0)) }).promise
      const pg = await doc.getPage(1), K = 2, vp = pg.getViewport({ scale: K })
      const sheet = document.createElement('canvas'); sheet.width = vp.width; sheet.height = vp.height
      const g = sheet.getContext('2d'); await pg.render({ canvasContext: g, viewport: vp }).promise
      const IN = 72 * K
      // "Handwriting": a bold slanted digit in each box, a little off centre.
      g.fillStyle = '#1a1a40'
      let k = 0
      for (const r of rec.pages[0]) {
        const n = counts[r.partId] || ''
        ;[...n].forEach((ch, i) => {
          const x = (rec.boxX + i * rec.boxW + rec.boxW / 2) * IN, y = (r.y - 0.03) * IN
          g.save(); g.translate(x + ((k++ % 3) - 1) * 2, y); g.rotate(-0.06); g.font = 'bold 34px sans-serif'; g.textAlign = 'center'; g.fillText(ch, 0, 0); g.restore()
        })
      }
      // Smudge one Part # so its row has to be placed from the others.
      const fuse = rec.pages[0].find((r) => r.partId === 'FUSE')
      g.fillStyle = '#555'; g.fillRect(0.45 * IN, (fuse.y - 0.16) * IN, 1.2 * IN, 0.22 * IN)
      // The "photo": on a grey bench, a bit smaller, turned 1.5 degrees.
      const c = document.createElement('canvas'); c.width = 1400; c.height = 1800
      const h = c.getContext('2d'); h.fillStyle = '#8a8a86'; h.fillRect(0, 0, c.width, c.height)
      h.translate(700, 900); h.rotate(0.026); h.scale(1.05, 1.05); h.drawImage(sheet, -sheet.width / 2, -sheet.height / 2)
      return c.toDataURL('image/png').split(',')[1]
    }, { pdf: fs.readFileSync(S + 'sheet.pdf').toString('base64'), rec, counts })
    fs.writeFileSync(S + 'sheet-photo.png', Buffer.from(png, 'base64'))
    await p.click('.sheet-read-link')
    await p.setInputFiles('[aria-label="Photo of the filled sheet"]', S + 'sheet-photo.png')
    await p.waitForSelector('.sheet-read-list li, .sheet-read .off-text', { timeout: 120000 })
    await p.waitForFunction(() => !document.querySelector('.sheet-read .fill-busy'), null, { timeout: 120000 })
    await shot(p, 'sheet-read')
    const got = await p.$$eval('.sheet-read-list li', (l) => l.map((x) => x.querySelector('.row-title').textContent + '=' + x.querySelector('.sheet-read-num').value)); console.log('   read:', got.join(' '), '|', await p.textContent('.sheet-read'))
    const want1 = Object.entries(counts).map(([id, n]) => `${{ BRG: '6205-2RS', SEAL: 'SL-4072', BELT: 'BX-4L460', FUSE: 'FRN-R-30', HOSE: 'H-1/2-PUSH', CPL: 'L-095', ALT: 'SKF-6205-2RSH', ALT2: '6205-LLU', OTHER: '6206-2RS', GRS: 'GR-EP2' }[id]}=${n}`)
    if (process.env.DEBUG) { const dbg = await p.evaluate(() => window.__sheet); fs.writeFileSync(S + 'sheet-ink.png', Buffer.from(dbg.ink.split(',')[1], 'base64')); fs.writeFileSync(S + 'sheet-dbg.json', JSON.stringify({ rects: dbg.rects, texts: dbg.texts })) }
    const right = want1.filter((w) => got.includes(w)); console.log('   right:', right.length, 'of', want1.length, '| wrong/missing:', want1.filter((w) => !got.includes(w)).join(' '))
    check('every row on the page listed, smudged one too', got.length === 10 && got.some((g) => g.startsWith('FRN-R-30')))
    check('nearly every count read', right.length >= 9)
    check('each boxed row shows its handwriting', (await p.$$('.sheet-read-crop')).length >= 9)
    const wrong = want1.filter((w) => !got.includes(w)).filter((w) => !got.includes(w.split('=')[0] + '=?'))
    check('no count read wrong (unsure ones marked ?)', wrong.length === 0)
    await p.click('.sheet-read .btn:has-text("Take photo"), .sheet-read .btn:has-text("Add page")').catch(() => {})
    await p.keyboard.press('Escape'); await to('#/count')
  }

  // 2 None left: the part page asks for a stand-in and suggests same-size parts; Link; "Not now" is remembered.
  if (want(2)) {
    await to('#/part/BRG')
    await shot(p, 'standin'); const ask = await p.textContent('.standin-ask').catch(() => ''); console.log('2 ask:', ask)
    check('asks when none left', /None left/.test(ask))
    check('suggests same-size bearings, not the 6206', /SKF-6205-2RSH/.test(ask) && /6205-LLU/.test(ask) && !/6206/.test(ask))
    await p.click('[aria-label="Link SKF-6205-2RSH as can use instead"]'); await wait(500)
    check('linked from the suggestion', (await part('BRG')).standIns?.includes('ALT') && !!(await p.$('.standin-card')))
    await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('parts', 'readwrite'); const s = t.objectStore('parts'); const g = s.get('CPL'); g.onsuccess = () => { s.put({ ...g.result, quantity: 0 }) }; t.oncomplete = () => { q.result.close(); res() } } }))
    await to('#/part/CPL')
    check('asks with no suggestions too', /None left/.test(await p.textContent('.standin-ask').catch(() => '')))
    await p.click('.standin-ask button:has-text("Not now")'); await wait(200); await p.reload(); await wait(700)
    check('not now remembered', !(await p.$('.standin-ask')))
    await to('#/part/OTHER'); await p.click('.part-details > summary'); await p.click('button:has-text("Find parts that might fit")'); await wait(400)
    const idea = await p.textContent('.standin-box').catch(() => ''); console.log('   details ideas:', idea.slice(0, 160))
    check('details: none for a different size', /No other part has the same size/.test(idea))
  }

  // 3 A scanned datasheet (a PDF that is only a picture) is read by OCR and becomes searchable.
  if (want(3)) {
    const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1275; c.height = 1650; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#111'; g.font = 'bold 44px sans-serif'; g.fillText('SHAFT SEAL DATASHEET', 100, 180); g.font = '36px sans-serif'; g.fillText('Lip material: VITONIUM compound', 100, 300); g.fillText('Shaft 40 mm, bore 72 mm, width 8 mm', 100, 380); return c.toDataURL('image/png') })
    const { jsPDF } = require('jspdf'); const doc = new jsPDF({ unit: 'pt', format: 'letter' }); doc.addImage(png, 'PNG', 0, 0, 612, 792)
    fs.writeFileSync(S + 'scan-sheet.pdf', Buffer.from(doc.output('arraybuffer')))
    await to('#/part/SEAL')
    await p.setInputFiles('[aria-label="Datasheet file"]', S + 'scan-sheet.pdf')
    await p.waitForSelector('.doc-row', { timeout: 90000 }); await wait(300)
    const row = await p.textContent('.doc-row'); console.log('3 scan:', row, '| words:', ((await part('SEAL')).docWords || '').slice(0, 120))
    check('scanned PDF read by OCR', /read by OCR/.test(row) && /vitonium/.test((await part('SEAL')).docWords || ''))
    await to('#/parts'); await p.fill('.search input', 'vitonium'); await wait(500)
    check('search finds the scanned words', /SL-4072/.test(await p.textContent('.screen')))
  }

  // 4 Glove mode: the small x and tick boxes are really bigger.
  if (want(4)) {
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); s.glove = true; localStorage.setItem('inv.settings', JSON.stringify(s)) })
    await p.reload(); await wait(600)
    await to('#/edit/BRG')
    await shot(p, 'glove-edit'); const x = await p.$eval('.machine-chip .x', (e) => e.getBoundingClientRect().width).catch(() => 0); console.log('4 glove x:', x)
    check('glove: machine x at least 40 px', x >= 40)
    await to('#/tidy/cat'); const cb = await p.$eval('button.checkbox', (e) => e.getBoundingClientRect().width).catch(() => -1); console.log('   tick:', cb)
    check('glove: tick boxes at least 40 px (if any)', cb === -1 || cb >= 40)
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); s.glove = false; localStorage.setItem('inv.settings', JSON.stringify(s)) })
    await p.reload(); await wait(600)
  }

  // 5 Measure: taps a little off the edges snap onto them; a part standing up off the card is corrected.
  if (want(5)) {
    const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 800; const g = c.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 1200, 800); g.fillStyle = '#246'; g.fillRect(100, 100, 856, 324); g.fillStyle = '#933'; g.fillRect(100, 600, 520, 60); return c.toDataURL('image/png').split(',')[1] })
    fs.writeFileSync(S + 'measure2.png', Buffer.from(png, 'base64'))
    const fc = p.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null)
    await to('#/measure'); const ch = await fc
    if (ch) await ch.setFiles(S + 'measure2.png'); else await p.setInputFiles('[aria-label="Photo to measure"]', S + 'measure2.png')
    await p.waitForSelector('.measure-canvas'); await wait(400)
    const where = () => p.$eval('.measure-canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, k: r.width / c.width } })
    let box = await where()
    const tapAt = async (x, y) => { await p.mouse.move(box.x + x * box.k, box.y + y * box.k); await p.mouse.down(); await p.mouse.up(); await wait(150) }
    // 20 image px (about 6 screen px) off each edge.
    await tapAt(118, 200); await tapAt(938, 200)
    await p.click('[aria-label="What to measure"] .chip:has-text("Width")')
    await wait(200); box = await where()  // the hint above the photo changes once the card is set
    await tapAt(82, 630); await tapAt(638, 630)
    const m = await p.textContent('.measure-list').catch(() => ''); const mm = Number((m.match(/([\d.]+) mm/) || [])[1]); console.log('5 snapped:', m)
    check('snapped reading about 52 mm', Math.abs(mm - 52) <= 0.6)
    await p.click('.measure-height > summary'); await p.fill('[aria-label="Edge height above the card in millimetres"]', '15'); await p.fill('[aria-label="Phone height above the card in centimetres"]', '30'); await wait(200)
    await shot(p, 'measure'); const m2 = await p.textContent('.measure-list'); const mm2 = Number((m2.match(/([\d.]+) mm/) || [])[1]); console.log('   height-corrected:', m2)
    check('height correction 5%', Math.abs(mm2 - 52 * 0.95) <= 0.6)
  }

  // 6 More: find a tool by name; tools used most move to the top.
  if (want(6)) {
    await to('#/more'); await p.fill('[aria-label="Find a tool"]', 'torque'); await wait(200)
    await shot(p, 'more-search'); const found = await p.$$eval('.more-group .row-title', (r) => r.map((x) => x.textContent)); console.log('6 torque:', found.join(', '))
    check('search finds Shop tables by what it holds', found[0] === 'Shop tables' && found.length <= 2)
    await p.fill('[aria-label="Find a tool"]', 'zzzz'); check('no match says so', /No tool matches/.test(await p.textContent('.screen')))
    await p.fill('[aria-label="Find a tool"]', '')
    for (let i = 0; i < 3; i++) { await to('#/more'); await p.click('.row-title:text-is("Lube chart")'); await wait(300) }
    await to('#/more'); await shot(p, 'more-used'); const groups = await p.$$eval('.more-group h2', (h) => h.map((x) => x.textContent)); const first = await p.textContent('.more-group .row-title'); console.log('   groups:', groups.join(', '), '| first:', first)
    check('most used first', groups[0] === 'Most used' && first === 'Lube chart')
  }

  // 7 Shared from another app: files waiting in the share inbox are added to a part (datasheet and photo).
  if (want(7)) {
    const jpg = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 300; const g = c.getContext('2d'); g.fillStyle = '#3a6'; g.fillRect(0, 0, 400, 300); return c.toDataURL('image/jpeg').split(',')[1] })
    await p.evaluate(async ({ pdf, jpg }) => {
      const c = await caches.open('share-inbox')
      const b = (s, t) => new Blob([Uint8Array.from(atob(s), (x) => x.charCodeAt(0))], { type: t })
      await c.put(new Request('./share-inbox/0'), new Response(b(pdf, 'application/pdf'), { headers: { 'content-type': 'application/pdf', 'x-name': 'belt-spec.pdf' } }))
      await c.put(new Request('./share-inbox/1'), new Response(b(jpg, 'image/jpeg'), { headers: { 'content-type': 'image/jpeg', 'x-name': 'belt.jpg' } }))
    }, { pdf: (() => { const { jsPDF } = require('jspdf'); const d = new jsPDF(); d.text('V-BELT BX SPEC', 20, 20); return Buffer.from(d.output('arraybuffer')).toString('base64') })(), jpg })
    await to('#/share')
    await shot(p, 'share'); const items = await p.$$eval('.share-item .row-title', (r) => r.map((x) => x.textContent)); console.log('7 shared:', items.join(', '))
    check('shared files listed', items.length === 2)
    check('pdf as datasheet, photo as photo', await p.getAttribute('[aria-label="Add belt-spec.pdf as"] button:has-text("Datasheet")', 'aria-pressed') === 'true' && await p.getAttribute('[aria-label="Add belt.jpg as"] button:has-text("Photo")', 'aria-pressed') === 'true')
    await p.click('button:has-text("Add to a part")'); await p.fill('.sheet-card input[type=search]', 'BX-4L460'); await wait(300); await p.click('.sheet-card .row.pick')
    await p.waitForURL(/#\/part\/BELT/, { timeout: 60000 }); await wait(500)
    const docs = (await all('partDocs')).filter((d) => d.partId === 'BELT'); const belt = await part('BELT'); console.log('   belt docs:', docs.map((d) => d.name).join(','), 'photo:', belt.hasPhoto)
    check('added to the part', docs.some((d) => d.name === 'belt-spec.pdf') && belt.hasPhoto)
    check('share inbox emptied', await p.evaluate(async () => (await (await caches.open('share-inbox')).keys()).length === 0))
  }

  // 8 Shelf photo check while counting: same shelf says so; a changed shelf says count everything.
  if (want(8)) {
    const shot = async (name, gone) => { const b64 = await p.evaluate((gone) => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#cfcac0'; g.fillRect(0, 0, 800, 600); const cols = ['#a33', '#36a', '#3a6', '#aa3', '#555', '#a6a']; for (let i = 0; i < 12; i++) { if (gone && i % 2) continue; g.fillStyle = cols[i % 6]; g.fillRect(40 + (i % 6) * 125, 60 + Math.floor(i / 6) * 260, 100, 200) } return c.toDataURL('image/jpeg', 0.9).split(',')[1] }, gone); fs.writeFileSync(S + name, Buffer.from(b64, 'base64')) }
    await shot('shelf1.jpg', false); await shot('shelf2.jpg', true)
    await to('#/count'); await p.click('.cage-card .btn:has-text("Start count"), .cage-card .btn:has-text("Continue")'); await wait(500)
    const run = (await all('runs'))[0]; await to(`#/count/${run.id}/loc/C-06`)
    await p.setInputFiles('[aria-label="Shelf photo file"]', S + 'shelf1.jpg'); await wait(1000)
    check('first photo: no comparison', !(await p.$('.shelf-check')))
    await p.setInputFiles('[aria-label="Shelf photo file"]', S + 'shelf1.jpg'); await wait(1000)
    const same = await p.textContent('.shelf-check').catch(() => ''); console.log('8 same:', same)
    check('same shelf says so', /Looks the same/.test(same))
    await p.setInputFiles('[aria-label="Shelf photo file"]', S + 'shelf2.jpg'); await wait(1000)
    await shot(p, 'shelf-diff'); const diff = await p.textContent('.shelf-check').catch(() => ''); console.log('   changed:', diff)
    check('changed shelf says count everything', /Looks different|Some changes/.test(diff))
  }

  // 9 Backup check-up: after six months a banner; password from memory checked; done sets the date.
  if (want(9)) {
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); Object.assign(s, { drillAt: Date.now() - 200 * 864e5, backupPass: 'gasket-2026', lastBackupAt: Date.now() }); localStorage.setItem('inv.settings', JSON.stringify(s)) })
    await to('#/'); await p.reload(); await wait(800)
    await shot(p, 'drill-banner'); check('check-up banner', !!(await p.$('.drill-banner')))
    await p.click('.drill-banner button:has-text("Start")'); await wait(400)
    await p.fill('[aria-label="Backup password from memory"]', 'gasket-2025'); await p.click('.drill-step button:has-text("Check")')
    check('wrong password said', /Not the password/.test(await p.textContent('.screen')))
    await p.fill('[aria-label="Backup password from memory"]', 'gasket-2026'); await p.click('.drill-step button:has-text("Check")')
    await shot(p, 'drill'); check('right password said', /That’s it/.test(await p.textContent('.screen')))
    await p.click('.row-btns button:has-text("Done")'); await wait(500)
    const at = await p.evaluate(() => JSON.parse(localStorage.getItem('inv.settings')).drillAt); console.log('9 drill at:', Date.now() - at, 'ms ago')
    check('done sets the date, banner gone', Date.now() - at < 60000 && !(await p.$('.drill-banner')))
  }

  // 10 Counting by voice: the phone reads each part out; what it says itself is never taken as a count.
  if (want(10)) {
    const run = (await all('runs'))[0] || null
    if (!run) { await to('#/count'); await p.click('.cage-card .btn:has-text("Start count")'); await wait(500) }
    const r = (await all('runs'))[0]
    await to(`#/count/${r.id}/loc/C-05`)
    await p.evaluate(() => { window.__spoken = [] })
    await p.click('[aria-label="Count by voice"]'); await wait(300)
    await shot(p, 'voice'); const said = await p.evaluate(() => window.__spoken); console.log('10 said:', JSON.stringify(said))
    check('reads the first part out', said.some((t) => /FUSE|HOSE/i.test(t)))
    // An echo of the prompt (inside the quiet time) is ignored.
    await p.evaluate(() => { window.speechSynthesis.speak = (u) => { window.__spoken.push(u.text) } })  // speaking never ends
    await p.evaluate(() => { window.__spoken = [] })
    await p.click('[aria-label="Stop reading parts aloud"]'); await p.click('[aria-label="Read parts aloud"]'); await wait(100)
    await p.evaluate(() => window.__hear('7'))
    await wait(300)
    check('heard while speaking: ignored', !(await all('counts')).some((c) => c.partId === 'FUSE' || c.partId === 'HOSE'))
    await p.evaluate(() => { window.speechSynthesis.speak = (u) => { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 10) } })
    await p.click('[aria-label="Stop reading parts aloud"]'); await p.click('[aria-label="Read parts aloud"]'); await wait(3000)
    const cur = await p.evaluate(() => window.__spoken.slice(-1)[0]); const first = /HOSE/i.test(cur) ? 'HOSE' : 'FUSE'
    const exp = first === 'HOSE' ? 40 : 10
    await p.evaluate((n) => window.__hear(String(n)), exp); await wait(600)
    const c = (await all('counts')).find((x) => x.partId === first); console.log('   counted:', first, c && c.counted, '| next said:', await p.evaluate(() => window.__spoken.slice(-1)[0]))
    check('a real count after the prompt is taken', c && c.counted === exp)
    check('next part read out', await p.evaluate((f) => !new RegExp(f, 'i').test(window.__spoken.slice(-1)[0] || ''), first === 'HOSE' ? 'HOSE' : 'FUSE'))
    await p.click('[aria-label="Stop voice counting"]')
  }

  // 11 The real Android path: the service worker takes the shared POST, keeps the file and opens #/share.
  if (want(11)) {
    const c2 = await b.newContext({ serviceWorkers: 'allow', viewport: { width: 384, height: 832 } })
    const q = await c2.newPage(); q.on('pageerror', (e) => errs.push(e.message))
    await q.goto(U); await q.evaluate(() => navigator.serviceWorker.ready); await q.reload(); await wait(800)
    const ok = await q.evaluate(() => !!navigator.serviceWorker.controller)
    await q.evaluate(() => { const f = document.createElement('form'); f.method = 'POST'; f.enctype = 'multipart/form-data'; f.action = './share-target'
      const i = document.createElement('input'); i.type = 'file'; i.name = 'files'; const dt = new DataTransfer(); dt.items.add(new File(['%PDF-1.4 test'], 'pump manual.pdf', { type: 'application/pdf' })); i.files = dt.files
      const t = document.createElement('input'); t.name = 'text'; t.value = 'From the vendor'; f.append(i, t); document.body.append(f); f.submit() })
    await q.waitForURL(/#\/share/, { timeout: 15000 }).catch(() => {}); await wait(800)
    const txt = await q.textContent('.screen').catch(() => ''); console.log('11 sw:', ok, q.url().split('/').pop(), '|', txt.slice(0, 140))
    check('shared POST lands on #/share with the file', ok && /pump manual\.pdf/.test(txt) && /From the vendor/.test(txt))
    await c2.close()
  }

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
