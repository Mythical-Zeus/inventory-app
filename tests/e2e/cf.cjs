// Batch AE: count card Start, naming voice notes and datasheets, one-tap Gone on the ghost walk, lending parts,
// heads-up on the part page, walking order, "Ask the datasheets", year-end count pack, tagging parts on a shelf photo,
// learned handwriting samples. All data made up.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const { jsPDF } = require('jspdf')
const S = path.join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const PDFJS = path.join(__dirname, '..', '..', 'node_modules', 'pdfjs-dist', 'build')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : undefined
const want = (n) => !only || only.has(String(n))
const shot = async (pg, n) => { if (process.env.SHOTS) await pg.screenshot({ path: S + 'shot-' + n + '.png' }) }
;(async () => {
  // Made-up two-page datasheet.
  const ds = new jsPDF()
  ds.setFontSize(14); ds.text('PUMP PX-40 DATA SHEET', 20, 20); ds.setFontSize(11)
  ds.text('Flow rate 40 gpm', 20, 34); ds.text('Seal material Viton', 20, 42)
  ds.addPage(); ds.text('Max working pressure 150 psi', 20, 20); ds.text('Weight 18 lb', 20, 28)
  fs.writeFileSync(S + 'px40.pdf', Buffer.from(ds.output('arraybuffer')))

  const b = await chromium.launch(); const errs = []
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, isMobile: true, hasTouch: true, acceptDownloads: true })
  await ctx.route(/\/__pdfjs\//, (r) => r.fulfill({ path: path.join(PDFJS, new URL(r.request().url()).pathname.split('/').pop()), contentType: 'text/javascript' }))
  await ctx.addInitScript(() => {
    window.__spoken = []
    class Utter { constructor(t) { this.text = t } }
    const synth = { speak(u) { window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 30) }, cancel() {} }
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utter, configurable: true, writable: true })
    Object.defineProperty(window, 'speechSynthesis', { get: () => synth, configurable: true })
    class Rec { start() { window.__rec = this } stop() { this.onend && this.onend() } abort() { this.onend && this.onend() } }
    window.SpeechRecognition = Rec
    class FakeRec {
      constructor(stream, o) { this.mimeType = (o && o.mimeType) || 'audio/webm'; this.state = 'inactive' }
      static isTypeSupported(t) { return t.startsWith('audio/webm') }
      start() { this.state = 'recording' }
      stop() { this.state = 'inactive'; this.ondataavailable({ data: new Blob([new Uint8Array(4000)], { type: 'audio/webm' }) }); setTimeout(() => this.onstop(), 10) }
    }
    window.MediaRecorder = FakeRec
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) }, configurable: true })
  })
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U); await wait(400)
  const OLD = Date.now() - 400 * 864e5
  const Y = new Date().getFullYear()
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); Object.assign(s, { lastExportAt: Date.now(), lastBackupAt: Date.now(), swipeHint: true, seenVersion: '9.9.9', drillAt: Date.now() }); localStorage.setItem('inv.settings', JSON.stringify(s)); localStorage.setItem('inv.phoneCopyAt', String(Date.now())) })
  await p.evaluate(({ OLD, Y }) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'counts', 'runs', 'todos'], 'readwrite')
    const mk = (id, pn, d, x = {}) => ({ id, partNumber: pn, description: d, manufacturer: '', mfrPartNumber: '', cage: '2', location: 'C-01', quantity: 5, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: OLD, updatedAt: OLD, ...x })
    const rows = [
      ['GHOST', 'GH-1', 'BRACKET, MOTOR MOUNT', { location: 'B-07' }],
      ['GHOST2', 'GH-2', 'CLAMP, HOSE, 2IN', { location: 'A-02' }],
      ['PUMP', 'PX-40', 'PUMP, CENTRIFUGAL', { location: 'D-01', quantity: 5, createdAt: Date.now(), updatedAt: Date.now() }],
      ['SEAL', 'SL-9', 'SEAL KIT', { location: 'B-07', quantity: 2, createdAt: Date.now(), updatedAt: Date.now() }],
      ['W1', 'WK-1', 'WALK PART 1', { cage: '3', location: 'A-01' }],
      ['W2', 'WK-2', 'WALK PART 2', { cage: '3', location: 'B-01' }],
      ['W3', 'WK-3', 'WALK PART 3', { cage: '3', location: 'C-01' }],
    ]
    for (const [id, pn, d, x] of rows) t.objectStore('parts').put(mk(id, pn, d, x))
    // Cage 3 is walked C, A, B (twice), long ago, so its parts are all due again.
    const long = Date.now() - 200 * 864e5
    for (const [r, k] of [['WALK1', 0], ['WALK2', 1]]) {
      t.objectStore('runs').put({ id: r, cage: '3', startedAt: long + k * 1000, finishedAt: long + k * 1000 + 500 })
      for (const [i, [pid, loc]] of [['W3', 'C-01'], ['W1', 'A-01'], ['W2', 'B-01']].entries()) t.objectStore('counts').put({ runId: r, partId: pid, location: loc, expected: 5, counted: 5, at: long + k * 1000 + i })
    }
    // A count this year with a difference, for the count pack and the heads-up.
    t.objectStore('runs').put({ id: 'PACK', cage: '2', startedAt: new Date(Y, 0, 15).getTime(), finishedAt: new Date(Y, 0, 15).getTime() + 1000 })
    t.objectStore('counts').put({ runId: 'PACK', partId: 'SEAL', location: 'B-07', expected: 4, counted: 2, at: new Date(Y, 0, 15).getTime() + 5 })
    t.objectStore('todos').put({ text: 'Ask about the leaking seal', done: false, partId: 'SEAL', createdAt: Date.now() })
    t.oncomplete = () => { q.result.close(); res() } } }), { OLD, Y })
  await p.reload(); await wait(500)
  const to = async (r) => { await p.evaluate((r) => { location.hash = r }, r); await wait(600) }
  const part = (id) => p.evaluate((id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get(id); g.onsuccess = () => { q.result.close(); res(g.result) } } }), id)
  const all = (store) => p.evaluate((s) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { q.result.close(); res(g.result) } } }), store)
  // Raw writes skip Dexie's live-query cache: reload after, so the app reads them.
  const put = async (store, v) => { await putRaw(store, v); await p.reload(); await wait(500) }
  const putRaw = (store, v) => p.evaluate(([s, v]) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(s, 'readwrite'); t.objectStore(s).put(v); t.oncomplete = () => { q.result.close(); res() } } }), [store, v])
  const text = () => p.textContent('.screen')

  // 1 Count card: waits for one tap, says nothing before it, then reads the first part out.
  if (want(1)) {
    await p.evaluate(() => { window.__spoken = [] })
    await to('#/shelf/2/B-07?count=voice'); await wait(700)
    const before = await p.evaluate(() => window.__spoken.length)
    check('count card shows Start', /Start counting B-07/.test(await p.textContent('.card-start').catch(() => '')))
    check('nothing said before the tap', before === 0)
    await p.click('.card-start'); await wait(400)
    const said = await p.evaluate(() => window.__spoken); console.log('1 said after Start:', JSON.stringify(said))
    check('reads the first part after Start', said.length > 0 && !(await p.$('.card-start')))
    await p.click('[aria-label="Stop voice counting"]').catch(() => {})
    await p.evaluate(() => { sessionStorage.removeItem('inv.voice'); sessionStorage.removeItem('inv.voiceCard') })
  }

  // 2 Naming a voice note and a datasheet, with Undo.
  if (want(2)) {
    await to('#/part/PUMP'); await p.click('button:has-text("Record a voice note")'); await wait(300); await p.click('button:has-text("Recording")'); await wait(500)
    const note = (await all('partDocs')).find((d) => d.partId === 'PUMP')
    await p.click(`[aria-label="Rename ${note.name}"]`); await p.fill(`[aria-label="New name for ${note.name}"]`, 'Bearing noise'); await p.click('.doc-name-form button:has-text("Save")'); await wait(400)
    const named = (await all('partDocs')).find((d) => d.id === note.id).name
    console.log('2 renamed:', named)
    check('voice note renamed, ending kept', named === 'Bearing noise.webm')
    check('strip shows the name', /Voice note: Bearing noise/.test(await p.textContent('.voice-note-strip').catch(() => '')))
    await p.click('.toast button:has-text("Undo")'); await wait(300)
    check('undo puts the old name back', (await all('partDocs')).find((d) => d.id === note.id).name === note.name)
    await p.click(`[aria-label="Rename ${note.name}"]`); await p.fill(`[aria-label="New name for ${note.name}"]`, 'a/b:c'); await p.click('.doc-name-form button:has-text("Save")'); await wait(300)
    check('unsafe characters swapped', (await all('partDocs')).find((d) => d.id === note.id).name === 'a-b-c.webm')
  }

  // 3 Ghost walk: one tap Gone counts 0 and retires the part; Undo brings it back.
  if (want(3)) {
    await to('#/due?ghost=1')
    check('Gone button on a ghost', !!(await p.$('[aria-label="Gone: GH-1 isn\'t on the shelf"]')))
    await p.click('[aria-label="Gone: GH-1 isn\'t on the shelf"]'); await wait(600)
    const g = await part('GHOST'); const c = (await all('counts')).filter((x) => x.partId === 'GHOST')
    console.log('3 gone:', g.obsolete, g.quantity, c.map((x) => x.counted).join(','))
    check('gone: counted 0 and obsolete', g.obsolete === true && c.some((x) => x.counted === 0))
    check('gone: off the walk', !(await p.$$eval('.due-list .row-title', (r) => r.map((x) => x.textContent))).includes('GH-1'))
    await p.click('.toast button:has-text("Undo")'); await wait(600)
    const u = await part('GHOST')
    check('undo: back, not obsolete, no count', !u.obsolete && u.quantity === 5 && !(await all('counts')).some((x) => x.partId === 'GHOST'))
  }

  // 4 Lending: who has it, the shelf number drops, Home asks after a week, the Lent out list, Back.
  if (want(4)) {
    await to('#/part/PUMP'); await p.click('.part-actions button:has-text("Lend")'); await wait(300)
    await p.fill('.sheet-card input[list]', 'Sam'); await p.fill('.sheet-card input[inputmode=decimal]', '9'); await wait(100)
    check('cannot lend more than on the shelf', await p.isDisabled('.sheet-card button:has-text("Lend")'))
    await p.fill('.sheet-card input[inputmode=decimal]', '2'); await p.click('.sheet-card button:has-text("Lend")'); await wait(500)
    let pm = await part('PUMP')
    console.log('4 lent:', pm.quantity, JSON.stringify(pm.borrowed.map((x) => [x.who, x.qty])))
    check('lent: quantity down, borrower kept', pm.quantity === 3 && pm.borrowed.length === 1 && pm.borrowed[0].who === 'Sam' && pm.borrowed[0].qty === 2)
    check('banner on the part', /2 with Sam/.test(await p.textContent('.borrowed-card').catch(() => '')))
    await shot(p, 'lent')
    await put('parts', { ...pm, borrowed: [{ ...pm.borrowed[0], at: Date.now() - 9 * 864e5 }] })
    await to('#/'); await wait(300)
    check('Home: lent over a week', /Lent out over a week/.test(await text()))
    await to('#/lent'); const lt = await text(); console.log('4 list:', lt.replace(/\s+/g, ' ').slice(0, 120))
    check('Lent out list', /PX-40/.test(lt) && /2 with Sam · 9d/.test(lt) && /Over a week/.test(lt))
    await to('#/more'); check('More row', /Lent out/.test(await text()))
    await to('#/part/PUMP'); await p.click('[aria-label="Sam brought it back"]'); await wait(500)
    pm = await part('PUMP')
    check('Back: quantity restored, loan cleared', pm.quantity === 5 && !pm.borrowed?.length)
    await to('#/lent'); check('Lent out list empty', /Nothing lent out/.test(await text()))
    // Used: stays used up.
    await to('#/part/PUMP'); await p.click('.part-actions button:has-text("Lend")'); await p.fill('.sheet-card input[list]', 'Lee'); await p.click('.sheet-card button:has-text("Lend")'); await wait(400)
    await p.click('[aria-label="Lee used it"]'); await wait(400)
    pm = await part('PUMP'); check('Used: quantity stays down', pm.quantity === 4 && !pm.borrowed?.length)
  }

  // 5 Heads-up: open to-do and a count that was off.
  if (want(5)) {
    await to('#/part/SEAL'); const h = await p.textContent('.heads-up').catch(() => '')
    console.log('5 heads-up:', h)
    check('heads-up: to-do', /To-do: Ask about the leaking seal/.test(h))
    check('heads-up: last count off', /Last count was off by -2/.test(h))
    await p.click('.heads-up button'); await wait(400)
    check('to-do line opens the to-dos', /#\/todo\?part=SEAL/.test(p.url()))
    await to('#/part/PUMP'); check('quiet part: no heads-up', !(await p.$('.heads-up')))
  }

  // 6 Walking order: cage 3 was walked C, A, B, so its due list follows that.
  if (want(6)) {
    await to('#/due'); await p.click('.chips button:has-text("Never")').catch(() => {})
    await to('#/due?days=90')
    const rows = await p.$$eval('.due-list .row-title', (r) => r.map((x) => x.textContent))
    const wk = rows.filter((x) => x.startsWith('WK-'))
    console.log('6 walk:', wk.join(','))
    check('walking order learned', wk.join(',') === 'WK-3,WK-1,WK-2')
    check('says why', /order you usually walk/.test(await text()))
  }

  // 7 Ask the datasheets: answers with the file and page.
  if (want(7)) {
    await to('#/part/PUMP'); await p.setInputFiles('[aria-label="Datasheet file"]', S + 'px40.pdf'); await wait(2500)
    await p.fill('[aria-label="Ask the datasheets"]', 'max pressure'); await p.press('[aria-label="Ask the datasheets"]', 'Enter'); await wait(300)
    const a = await p.textContent('.ask-answers').catch(() => ''); console.log('7 answer:', a)
    check('answer with page', /Max working pressure 150 psi/.test(a) && /px40\.pdf · page 2/.test(a))
    await p.fill('[aria-label="Ask the datasheets"]', 'colour'); await p.press('[aria-label="Ask the datasheets"]', 'Enter'); await wait(300)
    check('no match says so', /No line mentions that/.test(await p.textContent('.ask-docs')))
    // A file added before 0.42 (no page text): offered a read, then answers.
    const d = (await all('partDocs')).find((x) => x.name === 'px40.pdf')
    await p.evaluate((id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('partDocs', 'readwrite'); const s = t.objectStore('partDocs'); const g = s.get(id); g.onsuccess = () => { const v = g.result; delete v.text; s.put(v) }; t.oncomplete = () => { q.result.close(); res() } } }), d.id)
    await p.reload(); await wait(500); await to('#/part/PUMP')
    check('older file offered a read', /not read yet/.test(await p.textContent('.ask-docs')))
    await p.click('.ask-docs button.link'); await wait(2500)
    check('older file read', typeof (await all('partDocs')).find((x) => x.name === 'px40.pdf').text === 'string' && !/not read yet/.test(await p.textContent('.ask-docs')))
    await p.fill('[aria-label="Ask the datasheets"]', 'seal'); await p.press('[aria-label="Ask the datasheets"]', 'Enter'); await wait(300)
    check('answers after the read', /Seal material Viton/.test(await p.textContent('.ask-answers').catch(() => '')))
  }

  // 8 Year-end count pack PDF from the Count tab.
  if (want(8)) {
    await to('#/count'); check('count pack row', /Count pack/.test(await text()))
    const dl = p.waitForEvent('download', { timeout: 15000 })
    await p.click('.count-pack-card button.btn'); const f = await dl
    const file = S + 'pack.pdf'; await f.saveAs(file); const buf = fs.readFileSync(file)
    console.log('8 pack:', f.suggestedFilename(), buf.length)
    check('count pack PDF', f.suggestedFilename() === `Count_pack_${Y}.pdf` && buf.slice(0, 4).toString() === '%PDF' && buf.length > 1500)
    const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise
    let t = ''
    for (let i = 1; i <= doc.numPages; i++) t += (await (await doc.getPage(i)).getTextContent()).items.map((x) => x.str).join(' ') + '\n'
    check('pack lists the difference and sign lines', /SL-9/.test(t) && /-2/.test(t) && /Counted by/.test(t) && /Reviewed by/.test(t))
  }

  // 9 Tag parts on a shelf photo; a later photo that changed there names them.
  if (want(9)) {
    const pic = (gone) => p.evaluate((gone) => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#ddd'; g.fillRect(0, 0, 800, 600)
      for (let x = 0; x < 8; x++) for (let y = 0; y < 6; y++) { g.fillStyle = (x + y) % 2 ? '#334' : '#a63'; g.fillRect(x * 100 + 15, y * 100 + 15, 70, 70) }
      if (gone) { g.fillStyle = '#ddd'; g.fillRect(0, 0, 200, 200) }
      return c.toDataURL('image/jpeg', 0.9).split(',')[1] }, gone)
    fs.writeFileSync(S + 'shelfA.jpg', Buffer.from(await pic(false), 'base64')); fs.writeFileSync(S + 'shelfB.jpg', Buffer.from(await pic(true), 'base64'))
    await to('#/shelf/2/B-07'); await p.setInputFiles('[aria-label="Shelf photo file"]', S + 'shelfA.jpg'); await wait(1200)
    await p.click('[aria-label="View shelf photo"]'); await wait(300)
    await p.click('.shelf-photo-bar button:has-text("Tag parts")'); await wait(200)
    const box = await p.$eval('.shelf-tag-pic img', (i) => { const r = i.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } })
    await p.mouse.click(box.x + box.w * 0.1, box.y + box.h * 0.12); await wait(200)
    await p.click('.shelf-tag-sheet .chips button:has-text("GH-1")'); await wait(300)
    await p.mouse.click(box.x + box.w * 0.85, box.y + box.h * 0.85); await wait(200)
    await p.click('.shelf-tag-sheet .chips button:has-text("SL-9")'); await wait(300)
    await shot(p, 'tags')
    const sp = (await all('shelfPhotos')).find((x) => x.loc === 'B-07')
    console.log('9 tags:', JSON.stringify(sp.tags))
    check('two tags saved', sp.tags?.length === 2 && sp.tags[0].partId === 'GHOST' && sp.tags[0].x < 0.2)
    check('tags shown on the photo', (await p.$$('.shelf-tag-pic .shelf-tag')).length === 2)
    await p.click('.shelf-tag-sheet button:has-text("Done")'); await p.click('[aria-label="Close"]'); await wait(200)
    await p.setInputFiles('[aria-label="Shelf photo file"]', S + 'shelfB.jpg'); await wait(1500)
    const hint = await p.textContent('.shelf-check').catch(() => ''); console.log('9 hint:', hint)
    check('changed area names the tagged part', /Check these: GH-1/.test(hint) && !/SL-9/.test(hint))
    check('tags kept on the new photo', (await all('shelfPhotos')).find((x) => x.loc === 'B-07').tags?.length === 2)
    await p.click('.check-these button:has-text("GH-1")'); await wait(400)
    check('tapping the name opens the part', /#\/part\/GHOST$/.test(p.url()))
  }

  // 10 Handwriting samples: shown on "Read a filled sheet", and can be forgotten.
  if (want(10)) {
    const f = Array.from({ length: 140 }, () => 0)
    await put('kv', { key: 'digitSamples', value: Array.from({ length: 24 }, (_, i) => ({ d: String(i % 10), f, at: i })) })
    await to('#/count'); await p.click('[aria-label^="Read a filled sheet for"]'); await wait(400)
    check('learned digits shown', /Learned from your corrections: 24 handwritten digits/.test(await p.textContent('.sheet-read')))
    await p.click('.sheet-read button:has-text("Forget them")'); await wait(300)
    check('forgotten', !(await all('kv')).some((k) => k.key === 'digitSamples') && !/Learned from/.test(await p.textContent('.sheet-read')))
    await p.keyboard.press('Escape'); await to('#/')
  }

  // 11 Edge cases: a deleted tagged part, lending the last one, the Gone button only on the ghost walk.
  if (want(11)) {
    // Edited in the page: a photo's Blobs can't cross into the test and back.
    await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('shelfPhotos', 'readwrite'); const st = t.objectStore('shelfPhotos')
      st.getAll().onsuccess = (e) => { const sp = e.target.result.find((x) => x.loc === 'B-07'); sp.tags.push({ partId: 'NOPE', x: 0.5, y: 0.5 }); st.put(sp) }
      t.oncomplete = () => { q.result.close(); res() } } }))
    await p.reload(); await wait(500)
    await to('#/shelf/2/B-07'); await p.click('[aria-label="View shelf photo"]'); await wait(300)
    check('tag of a missing part hidden', (await p.$$('.shelf-tag-pic .shelf-tag')).length === 2)
    await p.click('[aria-label="Close"]')
    const pm = await part('SEAL')
    await to('#/part/SEAL'); await p.click('.part-actions button:has-text("Lend")'); await p.fill('.sheet-card input[list]', 'Pat'); await p.fill('.sheet-card input[inputmode=decimal]', String(pm.quantity)); await p.click('.sheet-card button:has-text("Lend")'); await wait(400)
    check('lending the last one: 0 on the shelf, no Lend button', (await part('SEAL')).quantity === 0 && !(await p.$('.part-actions button:has-text("Lend")')))
    check('recent name offered next time', JSON.parse(await p.evaluate(() => localStorage.getItem('inv.lendNames'))).includes('Pat'))
    await to('#/due?days=90'); check('no Gone on the normal due list', !(await p.$('.ghost-gone')))
  }

  // 12 Loans: a double tap lends (or brings back) once, fractions, quick − / + taps all count.
  if (want(12)) {
    const base = (id, x) => ({ id, partNumber: id, description: 'HOSE, AIR', manufacturer: '', mfrPartNumber: '', cage: '1', location: 'Z-01', quantity: 10, uom: 'FT', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: Date.now(), updatedAt: Date.now(), ...x })
    await put('parts', base('LOAN', { quantity: 0.3 }))
    await to('#/part/LOAN'); await p.click('.part-actions button:has-text("Lend")'); await p.fill('.sheet-card input[list]', 'Sam'); await p.fill('.sheet-card input[inputmode=decimal]', '0.1')
    await p.evaluate(() => { const f = document.querySelector('.sheet-card.form'); f.requestSubmit(); f.requestSubmit() }); await wait(500)
    let l = await part('LOAN'); console.log('12 double lend:', l.quantity, JSON.stringify(l.borrowed?.map((b) => b.qty)))
    check('double tap lends once, no rounding dust', l.quantity === 0.2 && l.borrowed?.length === 1)
    const t0 = Date.now()
    await put('parts', { ...l, quantity: 5, borrowed: [{ who: 'Sam', qty: 1, at: t0 }, { who: 'Lee', qty: 2, at: t0 + 1 }] })
    await to('#/part/LOAN')
    await p.evaluate(() => { const b = document.querySelector('[aria-label="Sam brought it back"]'); b.click(); b.click() }); await wait(500)
    l = await part('LOAN'); console.log('12 double back:', l.quantity, JSON.stringify(l.borrowed))
    check('double tap on Back settles one loan', l.quantity === 6 && l.borrowed?.length === 1 && l.borrowed[0].who === 'Lee')
    const plus = await p.$$eval('button', (bs) => bs.map((x) => x.getAttribute('aria-label')).filter((x) => /increase|add one|plus/i.test(x || '')))
    check('found the + button', plus.length > 0)
    if (plus.length) { await p.evaluate((n) => { const b = document.querySelector(`[aria-label="${n}"]`); b.click(); b.click(); b.click() }, plus[0]); await wait(500); check('three quick + taps add three', (await part('LOAN')).quantity === 9) }
  }

  // 13 Leaving before Start: the next voice count is a plain one. The microphone waits for Start.
  if (want(13)) {
    await p.evaluate(() => { window.__rec = undefined; sessionStorage.removeItem('inv.voice'); sessionStorage.removeItem('inv.voiceCard') })
    await to('#/shelf/2/B-07?count=voice'); await wait(700)
    check('microphone off until Start', !!(await p.$('.card-start')) && !(await p.evaluate(() => !!window.__rec)))
    await to('#/'); check('card forgotten on leaving', await p.evaluate(() => sessionStorage.getItem('inv.voiceCard') === null))
    await to('#/shelf/2/B-07?count=voice'); await wait(700); await p.click('.card-start'); await wait(300)
    check('microphone on after Start', await p.evaluate(() => !!window.__rec))
    await p.click('[aria-label="Stop voice counting"]').catch(() => {}); await to('#/')
  }

  // 14 A datasheet that can't be read just now stays "not read", and is searchable once it is.
  if (want(14)) {
    await ctx.route(/pdf\.worker/, (r) => r.abort())
    await to('#/part/SEAL'); await p.reload(); await wait(500)
    await p.setInputFiles('[aria-label="Datasheet file"]', S + 'px40.pdf'); await wait(3000)
    let d = (await all('partDocs')).find((x) => x.partId === 'SEAL')
    console.log('14 offline:', d && d.text, d && d.words)
    check('not read: no text kept', !!d && d.text === undefined)
    check('offers to read it', /1 file not read yet/.test(await p.textContent('.ask-docs')))
    await p.click('.ask-docs button.link'); await wait(1500)
    check('still not read, and says so', (await all('partDocs')).find((x) => x.partId === 'SEAL').text === undefined && /Couldn’t read 1 file/.test(await p.textContent('body')))
    await ctx.unroute(/pdf\.worker/); await p.reload(); await wait(500)
    await p.click('.ask-docs button.link'); await wait(3000)
    d = (await all('partDocs')).find((x) => x.partId === 'SEAL')
    check('read later: text, and words for search', /150 psi/.test(d.text || '') && /viton/i.test(d.words || '') && /viton/i.test((await part('SEAL')).docWords || ''))
  }

  // 15 One voice note at a time: starting another puts the first one's button back.
  if (want(15)) {
    await p.evaluate(() => { window.Audio = class { async play() {} pause() {} } })
    await to('#/part/SEAL'); await p.click('button:has-text("Record a voice note")'); await wait(300); await p.click('button:has-text("Recording")'); await wait(500)
    await p.click('.voice-note-strip'); await wait(200)
    check('strip playing', /Playing/.test(await p.textContent('.voice-note-strip')))
    await p.click('.doc-row:has-text("Voice note") .row.simple'); await wait(200)
    check('strip back to Play when another starts', !/Playing/.test(await p.textContent('.voice-note-strip')))
  }

  // 16 Merging duplicates keeps shelf photo tags; Undo puts them back.
  if (want(16)) {
    await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'shelfPhotos'], 'readwrite')
      const mk = (id) => ({ id, partNumber: 'DUP-1', description: 'O-RING', manufacturer: '', mfrPartNumber: '', cage: '1', location: 'Q-01', quantity: 1, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: Date.now(), updatedAt: Date.now() })
      t.objectStore('parts').put(mk('DUPA')); t.objectStore('parts').put(mk('DUPB'))
      const b = new Blob(['x'], { type: 'image/jpeg' })
      t.objectStore('shelfPhotos').put({ key: '1|Q-01', cage: '1', loc: 'Q-01', full: b, thumb: b, at: Date.now(), tags: [{ partId: 'DUPA', x: 0.2, y: 0.2 }, { partId: 'DUPB', x: 0.7, y: 0.7 }] })
      t.objectStore('shelfPhotos').put({ key: '1|Q-02', cage: '1', loc: 'Q-02', full: b, thumb: b, at: Date.now(), tags: [{ partId: 'DUPA', x: 0.2, y: 0.2 }] })
      t.objectStore('shelfPhotos').put({ key: '1|Q-03', cage: '1', loc: 'Q-03', full: b, thumb: b, at: Date.now(), tags: [{ partId: 'DUPB', x: 0.3, y: 0.3 }] })
      t.oncomplete = () => { q.result.close(); res() } } }))
    await p.reload(); await wait(500); await to('#/dupes'); await wait(500)
    const tags = () => p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('shelfPhotos').objectStore('shelfPhotos').getAll(); g.onsuccess = () => { q.result.close(); res(g.result.filter((x) => /^Q-/.test(x.loc)).map((x) => `${x.loc}:${(x.tags || []).map((t) => t.partId).join('+')}`).join(' ')) } } }))
    await p.click('button:has-text("Merge")'); await wait(700)
    const again = await p.$('.sheet-modal button:has-text("Merge"), .btn.danger:has-text("Merge")'); if (again) { await again.click(); await wait(700) }
    const left = (await all('parts')).filter((x) => x.partNumber === 'DUP-1'); const k = left[0].id
    console.log('16 merged:', left.length, await tags())
    check('tags follow the kept part, once each', left.length === 1 && (await tags()) === `Q-01:${k} Q-02:${k} Q-03:${k}`)
    await p.click('.toast button:has-text("Undo")'); await wait(700)
    check('undo puts the tags back', (await tags()) === 'Q-01:DUPA+DUPB Q-02:DUPA Q-03:DUPB')
  }

  // 17 A screen whose code can't load says so, with a way out, instead of a blank page.
  if (want(17)) {
    await ctx.route(/assets\/Converter-.*\.js/, (r) => r.abort())
    await p.goto(U); await wait(200); await p.reload(); await wait(1500); await to('#/converter'); await wait(500)
    check('says the screen did not open', /This screen didn’t open/.test(await p.textContent('body')))
    await ctx.unroute(/assets\/Converter-.*\.js/); await p.click('button:has-text("Try again")'); await wait(1200)
    check('Try again opens it', !/didn’t open/.test(await p.textContent('body')))
  }

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
