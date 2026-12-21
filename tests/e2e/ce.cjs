// Batch AD: shelf count cards, where a shelf changed, recovery page, ghost parts walk, voice notes on parts, shared
// links as spec links, short spoken Part #s, stand-in ideas by description, machine parts by photo.
const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')
const S = path.join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const PDFJS = path.join(__dirname, '..', '..', 'node_modules', 'pdfjs-dist', 'build')
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const only = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : undefined
const want = (n) => !only || only.has(String(n))
const shot = async (pg, n) => { if (process.env.SHOTS) await pg.screenshot({ path: S + 'shot-' + n + '.png' }) }
;(async () => {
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
    // A pretend microphone recording: a couple of seconds of "audio".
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
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); Object.assign(s, { lastExportAt: Date.now(), lastBackupAt: Date.now(), swipeHint: true, seenVersion: '9.9.9', drillAt: Date.now() }); localStorage.setItem('inv.settings', JSON.stringify(s)); localStorage.setItem('inv.phoneCopyAt', String(Date.now())) })
  await p.evaluate((OLD) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines', 'counts', 'runs'], 'readwrite')
    const mk = (id, pn, d, x = {}) => ({ id, partNumber: pn, description: d, manufacturer: '', mfrPartNumber: '', cage: '2', location: 'C-01', quantity: 5, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: OLD, updatedAt: OLD, ...x })
    const rows = [
      ['GHOST', 'GH-1', 'BRACKET, MOTOR MOUNT', { location: 'B-07' }],
      ['GHOST2', 'GH-2', 'CLAMP, HOSE, 2IN', { location: 'A-02' }],
      ['FRESH', 'FR-1', 'BRACKET, NEW', { location: 'B-07', createdAt: Date.now(), updatedAt: Date.now() }],
      ['COUNTED', 'CT-1', 'BRACKET, COUNTED', { location: 'B-07' }],
      ['FLT', 'FE-10-20', 'FILTER ELEMENT, 10 MICRON, 20IN', { location: 'D-01', quantity: 0 }],
      ['FLT2', 'HF-2010', 'FILTER ELEMENT 20 IN 10MICRON', { location: 'D-02', quantity: 4 }],
      ['FLT3', 'HF-2025', 'FILTER ELEMENT, 25 MICRON, 20IN', { location: 'D-03', quantity: 6 }],
      ['LONG', '100-C204-2RS-XYZ', 'BEARING, INSERT, 204', { location: 'C-05', quantity: 3 }],
    ]
    for (const [id, pn, d, x] of rows) t.objectStore('parts').put(mk(id, pn, d, x))
    t.objectStore('machines').put({ id: 'M1', name: 'Mixer 7', area: 'Line 1', assetNo: '', make: '', model: '', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    t.objectStore('runs').put({ id: 'OLDRUN', cage: '2', startedAt: Date.now() - 10 * 864e5, finishedAt: Date.now() - 9 * 864e5 })
    t.objectStore('counts').put({ runId: 'OLDRUN', partId: 'COUNTED', location: 'B-07', expected: 5, counted: 5, at: Date.now() - 10 * 864e5 })
    t.oncomplete = () => { q.result.close(); res() } } }), OLD)
  await p.reload(); await wait(500)
  const to = async (r) => { await p.evaluate((r) => { location.hash = r }, r); await wait(600) }
  const part = (id) => p.evaluate((id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get(id); g.onsuccess = () => { q.result.close(); res(g.result) } } }), id)
  const all = (store) => p.evaluate((s) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { q.result.close(); res(g.result) } } }), store)

  // 1 Count card: the shelf label's QR (with "QR starts a voice count") goes straight into counting that shelf, mic on,
  // and the phone reads the first part out, a long Part # by its end.
  if (want(1)) {
    await to('#/labels'); await p.click('.mode-seg button:has-text("Shelves")'); await wait(200)
    await p.click('button:has-text("QR starts a voice count")')
    await shot(p, 'labels')
    check('count-card option', (await p.getAttribute('button:has-text("QR starts a voice count")', 'aria-pressed')) === 'true')
    await p.evaluate(() => { window.__spoken = [] })
    await to('#/shelf/2/C-05?count=voice'); await wait(800)
    // 0.42: a count card waits for one tap (phones only speak after a tap), then reads the part out.
    check('count card waits for Start', !!(await p.$('.card-start')))
    await p.click('.card-start'); await wait(400)
    const url = p.url(); const said = await p.evaluate(() => window.__spoken); console.log('1 card →', url.split('#')[1], JSON.stringify(said))
    check('count card opens counting this shelf', /#\/count\/[^/]+\/loc\/C-05$/.test(url))
    check('mic on', !!(await p.$('.voice-bar')))
    check('long Part # said by its end', said.some((t) => /ending S-XYZ/.test(t)))
    await p.click('[aria-label="Stop voice counting"]').catch(() => {})
    await p.evaluate(() => sessionStorage.removeItem('inv.voice'))
    await to('#/shelf/2/C-05'); check('plain shelf label still shows the list', /#\/shelf\/2\/C-05$/.test(p.url()) && /100-C204/.test(await p.textContent('.screen')))
  }

  // 2 Where a shelf changed: before and now side by side, the changed areas marked.
  if (want(2)) {
    const mkShot = async (name, gone) => { const b64 = await p.evaluate((gone) => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#cfcac0'; g.fillRect(0, 0, 800, 600); const cols = ['#a33', '#36a', '#3a6', '#aa3', '#555', '#a6a']; for (let i = 0; i < 12; i++) { if (gone && (i === 3 || i === 4)) continue; g.fillStyle = cols[i % 6]; g.fillRect(40 + (i % 6) * 125, 60 + Math.floor(i / 6) * 260, 100, 200) } return c.toDataURL('image/jpeg', 0.9).split(',')[1] }, gone); fs.writeFileSync(S + name, Buffer.from(b64, 'base64')) }
    await mkShot('ce-shelf1.jpg', false); await mkShot('ce-shelf2.jpg', true)
    const run = (await all('runs')).find((r) => !r.finishedAt)
    await to(`#/count/${run.id}/loc/C-05`)
    await p.setInputFiles('[aria-label="Shelf photo file"]', S + 'ce-shelf1.jpg'); await wait(900)
    await p.setInputFiles('[aria-label="Shelf photo file"]', S + 'ce-shelf2.jpg'); await wait(1200)
    const msg = await p.textContent('.shelf-check').catch(() => ''); console.log('2 check:', msg.slice(0, 90))
    await p.click('button:has-text("Show where it changed")'); await wait(500)
    const boxes = await p.$$eval('.shelf-where-box', (b) => b.map((x) => [parseFloat(x.style.left), parseFloat(x.style.top)]))
    console.log('   marked:', JSON.stringify(boxes)); await shot(p, 'where')
    // Boxes 3 and 4 (top row, 4th and 5th) went: x 415–640 of 800 (52–80%), y 60–260 of 600 (top half).
    check('changed areas marked where the boxes went', boxes.length > 0 && boxes.every(([x, y]) => x >= 37 && x < 88 && y < 50))
    check('before and now both shown', (await p.$$('.shelf-where img')).length === 2)
  }

  // 3 Recovery page: a PDF saying where the backups are and how to restore, never the password.
  if (want(3)) {
    await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); s.backupPass = 'gasket-2026'; localStorage.setItem('inv.settings', JSON.stringify(s)) })
    await p.reload(); await wait(500)
    await to('#/data')
    const dl = p.waitForEvent('download', { timeout: 15000 }); await p.click('button:has-text("Print a recovery page")'); const d = await dl
    await d.saveAs(S + 'recovery.pdf')
    const text = await p.evaluate(async (pdf) => {
      const pdfjs = await import('/__pdfjs/pdf.min.mjs'); pdfjs.GlobalWorkerOptions.workerSrc = '/__pdfjs/pdf.worker.min.mjs'
      const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(pdf), (c) => c.charCodeAt(0)) }).promise
      const pg = await doc.getPage(1); return (await pg.getTextContent()).items.map((i) => i.str).join(' ')
    }, fs.readFileSync(S + 'recovery.pdf').toString('base64'))
    console.log('3 recovery:', d.suggestedFilename(), '|', text.slice(0, 200))
    check('recovery page says how to restore', /If this phone is lost/.test(text) && /Restore from backup/.test(text) && /8 parts/.test(text))
    check('says a password is needed, never prints it', /locked with a password/.test(text) && !/gasket/.test(text))
  }

  // 4 Ghost parts walk: untouched a year (no count, no quantity change), in shelf order.
  if (want(4)) {
    await to('#/count'); check('ghost walk on the count tab', /Ghost parts walk/.test(await p.textContent('.screen')))
    await p.click('button:has-text("Ghost parts walk")'); await wait(700)
    await shot(p, 'ghosts')
    const rows = await p.$$eval('.due-list .row-title', (r) => r.map((x) => x.textContent)); const head = await p.textContent('.title-stack span'); console.log('4 ghosts:', rows.join(', '), '|', head)
    check('ghosts listed, shelf order', rows.join(',').startsWith('GH-2') && rows.includes('GH-1'))
    check('recently added or counted parts are not ghosts', !rows.includes('FR-1') && !rows.includes('CT-1'))
    check('shelf count shown', /shel/.test(head))
  }

  // 5 Voice note on a part: record, saved with its datasheets, a play strip at the top of the part.
  if (want(5)) {
    await to('#/part/GHOST')
    await p.click('button:has-text("Record a voice note")'); await wait(300)
    check('recording shows', /Recording/.test(await p.textContent('.voice-rec')))
    await p.click('.voice-rec'); await wait(800)
    const docs = (await all('partDocs')).filter((d) => d.partId === 'GHOST'); console.log('5 note:', docs.map((d) => `${d.name} ${d.type}`).join(', '))
    check('voice note saved as audio', docs.length === 1 && docs[0].type === 'audio/webm' && /^Voice note/.test(docs[0].name))
    await shot(p, 'voicenote')
    check('play strip at the top', /Voice note/.test(await p.textContent('.voice-note-strip').catch(() => '')))
    check('listed as a voice note', /Voice note · tap to play/.test(await p.textContent('.part-docs')))
  }

  // 6 A web page shared to the app: saved as a part's spec link.
  if (want(6)) {
    await p.evaluate(async () => { const c = await caches.open('share-inbox'); await c.put(new Request('./share-inbox/text'), new Response('Filter element 10 micron https://example.com/filters/he-2010?ref=x', { headers: { 'content-type': 'text/plain' } })) })
    await to('#/share')
    await shot(p, 'sharelink')
    check('link offered', /A link was shared/.test(await p.textContent('.screen')))
    await p.click('button:has-text("Save as a part’s spec link")'); await p.fill('.sheet-card input[type=search]', 'FE-10-20'); await wait(300); await p.click('.sheet-card .row.pick')
    await p.waitForURL(/#\/part\/FLT$/, { timeout: 10000 }).catch(() => {}); await wait(400)
    const spec = (await part('FLT')).specUrl; console.log('6 spec:', spec)
    check('spec link set from the shared page', spec === 'https://example.com/filters/he-2010?ref=x')
    check('inbox emptied', await p.evaluate(async () => (await (await caches.open('share-inbox')).keys()).length === 0))
  }

  // 7 None left, no size code: ideas by description (same kind, same numbers).
  if (want(7)) {
    await to('#/part/FLT'); const ask = await p.textContent('.standin-ask').catch(() => ''); console.log('7 ask:', ask)
    check('filter with the same numbers suggested', /HF-2010/.test(ask) && /same numbers/.test(ask))
    check('different micron not suggested', !/HF-2025/.test(ask))
  }

  // 8 Machine parts by photo: photograph each part, tap Add on the match.
  if (want(8)) {
    for (const [id, f] of [['GHOST', 'motor_orig.jpg'], ['GHOST2', 'bearing_orig.jpg'], ['FRESH', 'ab_orig.jpg']]) {
      await to('#/part/' + id); const fc = p.waitForEvent('filechooser'); await p.click('.gal-add, .photo-chip'); await (await fc).setFiles(S + 'fp/' + f); await wait(900)
    }
    await to('#/machine/M1'); await p.click('button:has-text("By photo")')
    await p.waitForSelector('button:has-text("Take photo")', { timeout: 120000 })
    check('kit title', /Add to Mixer 7 by photo/.test(await p.textContent('h1')))
    const fc = p.waitForEvent('filechooser'); await p.click('.sticky-foot button.primary'); await (await fc).setFiles(S + 'fp/bearing_query.jpg')
    await p.waitForSelector('.kit-add', { timeout: 60000 }); await wait(200)
    await shot(p, 'kit')
    const first = await p.textContent('.list .row-title'); console.log('8 match:', first)
    check('bearing photo matches the bearing part', first === 'GH-2')
    const fc2 = p.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null)
    await p.click('[aria-label="Add GH-2 to Mixer 7"]'); await wait(500)
    check('camera opens for the next part', !!(await fc2))
    const links = (await all('partMachines')).filter((l) => l.machineId === 'M1').map((l) => l.partId); console.log('   links:', links)
    check('added to the machine', links.includes('GHOST2'))
    check('shown as on it', /On it/.test(await p.textContent('.list')))
    await p.click('.toast button:has-text("Undo")').catch(() => {}); await wait(500)
    check('undo takes it off the machine', !(await all('partMachines')).some((l) => l.machineId === 'M1' && l.partId === 'GHOST2'))
  }
  // 9 Edge cases: a count card for an empty shelf; the same card twice; mic blocked; a ghost counted; a link with files.
  if (want(9)) {
    await to('#/shelf/2/Z-99?count=voice'); await wait(500)
    check('empty shelf: count card stays on the shelf', /#\/shelf\/2\/Z-99\?count=voice$/.test(p.url()))
    await to('#/shelf/2/B-07?count=voice'); await wait(600); const u1 = p.url()
    await to('#/shelf/2/B-07?count=voice'); await wait(600); const u2 = p.url()
    check('same card twice: same count', u1 === u2 && /\/loc\/B-07$/.test(u1))
    await p.evaluate(() => sessionStorage.removeItem('inv.voice'))
    await p.evaluate(() => { navigator.mediaDevices.getUserMedia = async () => { throw new Error('denied') } })
    await to('#/part/COUNTED'); await p.click('button:has-text("Record a voice note")'); await wait(400)
    check('mic blocked: says so, records nothing', /microphone isn’t allowed/.test(await p.textContent('body')) && !(await p.$('.voice-rec.on')))
    await to('#/due?ghost=1'); const before = await p.$$eval('.due-list .row-title', (r) => r.map((x) => x.textContent))
    await p.click('[aria-label="Confirm 5 for GH-2"]')
    await wait(700); const after = await p.$$eval('.due-list .row-title', (r) => r.map((x) => x.textContent))
    console.log('9 ghosts before:', before.join(','), '| after:', after.join(','))
    check('a counted ghost leaves the walk', before.includes('GH-2') && !after.includes('GH-2'))
    const jpg = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 200; c.height = 150; const g = c.getContext('2d'); g.fillStyle = '#3a6'; g.fillRect(0, 0, 200, 150); return c.toDataURL('image/jpeg').split(',')[1] })
    await p.evaluate(async (jpg) => { const c = await caches.open('share-inbox'); const b = new Blob([Uint8Array.from(atob(jpg), (x) => x.charCodeAt(0))], { type: 'image/jpeg' })
      await c.put(new Request('./share-inbox/0'), new Response(b, { headers: { 'content-type': 'image/jpeg', 'x-name': 'clamp.jpg' } }))
      await c.put(new Request('./share-inbox/text'), new Response('see https://example.com/clamp', { headers: { 'content-type': 'text/plain' } })) }, jpg)
    await to('#/share'); await p.click('button:has-text("Save the link as a part’s spec link")'); await p.fill('.sheet-card input[type=search]', 'GH-2'); await wait(300); await p.click('.sheet-card .row.pick'); await wait(600)
    check('link with files: spec set, files still waiting', (await part('GHOST2')).specUrl === 'https://example.com/clamp' && /clamp\.jpg/.test(await p.textContent('.screen')) && /#\/share$/.test(p.url()))
    await p.click('button:has-text("Discard")'); await wait(300)
  }

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
