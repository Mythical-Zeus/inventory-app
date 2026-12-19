// Batch W: button colour, sunlight mode, nameplate ratings, photo mark-up, compare, recent searches,
// scan streak, search tolerance, trash, screens loaded on demand.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] })
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, permissions: ['camera'] })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  const p = await ctx.newPage(); const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  const scripts = []
  p.on('request', (r) => { if (r.resourceType() === 'script') scripts.push(r.url().replace(/.*\//, '')) })
  await p.goto(U); await wait(300)
  // 10 fast start: the first load fetches only the main script; other screens come once the app is idle.
  const first = scripts.filter((s) => /^index-/.test(s)).length
  console.log('10 scripts at start:', scripts.length, 'main:', first)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); s.lastExportAt = Date.now(); localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.evaluate(() => new Promise((res) => {
    const c = document.createElement('canvas'); c.width = 400; c.height = 300
    const g = c.getContext('2d'); g.fillStyle = '#8899aa'; g.fillRect(0, 0, 400, 300)
    c.toBlob((blob) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'photos'], 'readwrite')
      const mk = (id, pn, desc, cage, loc, qty, extra = {}) => t.objectStore('parts').put({ id, partNumber: pn, description: desc, manufacturer: '', mfrPartNumber: '', cage, location: loc, quantity: qty, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, ...extra })
      mk('P1', '6205-2RS', 'Bearing, ball 6205-2RS', '1', 'A-01', 12, { hasPhoto: true, manufacturer: 'SKF' })
      mk('P2', '6205-ZZ', 'Bearing, ball 6205 shielded', '1', 'A-01', 4, { altNumbers: '6205-2Z' })
      mk('P3', 'NIP-375', 'Pipe nipple 0.375 brass', '1', 'A-02', 3)
      mk('P4', 'SPR-1', 'Sprocket 40B15', '1', 'A-01', 2)
      t.objectStore('photos').put({ partId: 'P1', full: blob, thumb: blob })
      t.oncomplete = () => { q.result.close(); res() } } }, 'image/jpeg')
  }))
  await p.reload(); await wait(1500)
  const later = scripts.length
  const fs = require('fs'), dir = require('path').join(__dirname, '..', '..', 'dist', 'assets')
  const main = fs.readdirSync(dir).find((f) => /^index-.*\.js$/.test(f))
  const mainJs = fs.readFileSync(require('path').join(dir, main), 'utf8')
  console.log('   scripts after idle:', later, '| main', Math.round(mainJs.length / 1024), 'KB')
  check('screens split out of the main file', first === 1 && later > 3 && !mainJs.includes('Trash is empty') && !mainJs.includes('Bolt torque') && mainJs.length < 600 * 1024)

  // 1 button colour: Teal changes the tap colour; red / amber / green stay.
  await p.goto(U + '#/settings'); await wait(400)
  await p.click('.accent-swatch[aria-label="Teal"]'); await wait(200)
  const acc = await p.evaluate(() => [getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), getComputedStyle(document.documentElement).getPropertyValue('--warn').trim(), document.documentElement.dataset.accent])
  console.log('1 accent:', acc); check('teal accent', acc[0] === '#0d9488' && acc[1] === '#f59e0b' && acc[2] === 'teal')
  check('teal radio checked', (await p.getAttribute('.accent-swatch[aria-label="Teal"]', 'aria-checked')) === 'true')

  // 2 sunlight mode from Home: light theme, white page, black text, a little bigger.
  await p.goto(U); await wait(400)
  await p.click('.sun-btn'); await wait(200)
  const sun = await p.evaluate(() => { const d = document.documentElement, cs = getComputedStyle(d); return [d.dataset.theme, d.dataset.sun, getComputedStyle(document.body).backgroundColor, cs.getPropertyValue('--text').trim(), cs.getPropertyValue('--zoom').trim(), cs.getPropertyValue('--accent').trim()] })
  console.log('2 sunlight:', sun); check('sunlight on', sun[0] === 'light' && sun[1] === '1' && sun[2] === 'rgb(255, 255, 255)' && /^#000(000)?$/.test(sun[3]) && sun[4] === '1.1' && sun[5] === '#0f766e')
  await p.screenshot({ path: S + 'w2-sun.png' })
  await p.click('.sun-btn'); await wait(200)
  check('sunlight off', (await p.evaluate(() => document.documentElement.dataset.sun)) === '')

  // 6 recent searches: a search that opens a part is remembered; the chip searches again.
  await p.fill('.home-search input', '6205-2rs'); await p.press('.home-search input', 'Enter'); await wait(500)
  check('opened the one hit', (await p.evaluate(() => location.hash)) === '#/part/P1')
  await p.goto(U + '#/parts'); await wait(300); await p.fill('.search input', 'sprocket'); await wait(300)
  await p.evaluate(() => { location.hash = '#/' }); await wait(400) // leaving Parts the way a tab tap does
  await p.click('.home-search input'); await wait(200)
  const chips = await p.$$eval('.recent-q', (c) => c.map((x) => x.textContent.trim()))
  console.log('6 recent:', chips); check('recent searches', chips.join() === 'sprocket,6205-2rs')
  await p.click('.recent-q >> text=6205-2rs'); await wait(300)
  check('chip searches', (await p.inputValue('.home-search input')) === '6205-2rs' && (await p.locator('.home-hits .row').count()) === 1)
  await p.fill('.home-search input', ''); await wait(100)
  check('clearing the text keeps it shut', (await p.locator('.recent-pop').count()) === 0)
  await p.click('h1'); await p.click('.home-search input'); await wait(100)
  await p.click('.recent-head .link'); await wait(100); check('cleared', (await p.locator('.recent-q').count()) === 0)

  // 8 search tolerance: look-alike letters, fraction for decimal, inch mark.
  for (const [q, want] of [['62O5-2RS', 'P1'], ['3/8"', 'P3'], ['3/8 inch', 'P3'], ['62052rs', 'P1']]) {
    await p.goto(U + '#/parts'); await wait(200); await p.fill('.search input', q); await wait(400)
    const n = await p.$$eval('.list .row-sub', (r) => r.map((x) => x.textContent))
    console.log('8 search', q, '->', n.length); check('tolerant search ' + q, n.length === 1 && n[0].includes(want === 'P1' ? '6205-2RS' : 'NIP-375'))
  }
  await p.fill('.search input', ''); await wait(100)

  // 5 compare: pick the other part, see the differences and the verdict.
  await p.goto(U + '#/part/P1'); await wait(400)
  await p.click('.part-actions button:has-text("Compare")'); await wait(300)
  await p.fill('input[aria-label="Find the other part"]', '6205'); await wait(300)
  await p.click('.list .row:has-text("6205-ZZ")'); await wait(400)
  const rows = await p.$$eval('.cmp-table tr', (r) => r.map((x) => (x.className ? '≠ ' : '= ') + x.innerText.replace(/\s+/g, ' ')))
  const verdict = await p.textContent('.cmp-verdict').catch(() => '')
  console.log('5 compare:', verdict, rows.slice(0, 8))
  check('compare verdict', /Same size, different seal/.test(verdict))
  check('compare marks differences', rows.some((r) => r.startsWith('≠ Part #')) && rows.some((r) => r.startsWith('= Where')))
  await p.click('.cmp-bar input'); await wait(100)
  check('only differences', (await p.$$eval('.cmp-table tr', (r) => r.every((x) => x.className === 'diff'))))
  await p.screenshot({ path: S + 'w5-compare.png', fullPage: true })
  await p.click('.topbar .link:has-text("Swap")'); await wait(300)
  check('swap', (await p.evaluate(() => location.hash)) === '#/compare?a=P2&b=P1')

  // 4 photo mark-up: draw an arrow, save; the photo changes and the original goes to the trash.
  await p.goto(U + '#/part/P1'); await wait(500)
  const before = await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('photos').objectStore('photos').get('P1'); g.onsuccess = () => { r(g.result.full.size); q.result.close() } } }))
  await p.click('.gal-actions .link:has-text("Mark up")'); await wait(500)
  const box = await p.locator('.markup-canvas').boundingBox()
  await p.mouse.move(box.x + 40, box.y + 40); await p.mouse.down(); await p.mouse.move(box.x + 150, box.y + 120, { steps: 6 }); await p.mouse.up()
  await p.click('.markup-colors [aria-label="Yellow"]'); await p.click('.markup-seg button:has-text("Circle")')
  await p.mouse.move(box.x + 200, box.y + 60); await p.mouse.down(); await p.mouse.move(box.x + 280, box.y + 140, { steps: 6 }); await p.mouse.up()
  await p.screenshot({ path: S + 'w4-markup.png' })
  await p.click('.markup-top button:has-text("Save")'); await wait(800)
  const after = await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['photos', 'trash']); const g = t.objectStore('photos').get('P1'); const n = t.objectStore('trash').getAll(); t.oncomplete = () => { r([g.result.full.size, n.result.map((x) => x.label)]); q.result.close() } } }))
  console.log('4 markup:', before, '->', after); check('photo marked', after[0] !== before && after[1].join() === 'Photo of 6205-2RS (before mark-up)')
  check('markup closed', (await p.locator('.markup').count()) === 0)

  // 3 nameplate ratings: read from a photo of a plate, saved and shown on the machine.
  const plate = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 1200; c.height = 420; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1200, 420); g.fillStyle = '#000'; g.font = 'bold 54px sans-serif'
    g.fillText('MODEL CM3546   SER 1234', 40, 90); g.fillText('HP 5   RPM 1755', 40, 190); g.fillText('VOLTS 230/460   AMPS 13.2/6.6', 40, 290); g.fillText('HZ 60   PH 3   SF 1.15', 40, 390); return c.toDataURL('image/png').split(',')[1] })
  await p.goto(U + '#/machine/new'); await wait(500)
  await p.fill('input[placeholder^="e.g. Mixer"]', 'Mixer 9')
  await p.setInputFiles('.plate-btn + input[type=file]', { name: 'plate.png', mimeType: 'image/png', buffer: Buffer.from(plate, 'base64') })
  await p.waitForSelector('.plate-btn:not([disabled])', { timeout: 60000 }); await wait(300)
  const got = await p.$$eval('.plate-grid input', (i) => i.map((x) => `${x.getAttribute('aria-label')}=${x.value}`))
  console.log('3 plate:', got, '|', await p.textContent('.toast').catch(() => ''))
  // (The reader gives "SF 1.15" on this test image a confidence of 0, so it's dropped before parsing.)
  check('ratings read', ['HP=5', 'RPM=1755', 'Volts=230/460', 'Amps=13.2/6.6', 'Hz=60', 'Phase=3'].every((x) => got.includes(x)))
  await p.click('button[form="machine-form"]'); await p.waitForSelector('.field-row'); await wait(200)
  const facts = await p.$$eval('.field-row', (r) => r.map((x) => x.innerText.replace(/\s+/g, ' ')))
  console.log('   facts:', facts); check('ratings on machine page', facts.includes('HP 5') && facts.includes('Volts 230/460'))
  const mid = (await p.evaluate(() => location.hash)).split('/')[2]

  // 9 trash: a deleted part and a deleted machine wait there; Restore brings them back.
  await p.goto(U + '#/edit/P4'); await wait(400)
  await p.click('button:has-text("Delete part")'); await p.click('.danger-zone .btn.danger'); await wait(500)
  console.log('9 toast:', await p.textContent('.toast')); check('delete toast mentions trash', (await p.textContent('.toast')).includes('Trash'))
  await p.goto(U + `#/machine/${mid}/edit`); await wait(400)
  await p.click('button:has-text("Delete machine")'); await p.click('.danger-zone .btn.danger'); await wait(500)
  await p.goto(U + '#/more'); await wait(400)
  console.log('   more row:', await p.textContent('.more-group button:has-text("Trash")'))
  await p.goto(U + '#/trash'); await wait(400)
  const items = await p.$$eval('.trash-row .row-title', (r) => r.map((x) => x.textContent))
  console.log('   trash:', items); check('trash lists', items.join() === 'Mixer 9,SPR-1,Photo of 6205-2RS (before mark-up)')
  await p.click('.trash-row:has-text("SPR-1") button:has-text("Restore")'); await wait(500)
  check('part back', await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get('P4'); g.onsuccess = () => { r(!!g.result); q.result.close() } } })))
  await p.click('.trash-row:has-text("Mixer 9") button:has-text("Restore")'); await wait(500)
  await p.goto(U + `#/machine/${mid}`); await wait(400); check('machine back', (await p.textContent('h1')) === 'Mixer 9')
  // Old items go when the app starts.
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('trash', 'readwrite'); t.objectStore('trash').openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { c.update({ ...c.value, at: Date.now() - 31 * 86400000 }); c.continue() } }; t.oncomplete = () => { q.result.close(); r() } } }))
  await p.goto(U + '#/trash'); await p.reload(); await wait(800)
  check('old trash purged', (await p.locator('.trash-row').count()) === 0)

  // 7 scan streak: the list survives a visit to a part; Done checks the shelf.
  await p.goto(U + '#/scan'); await wait(800)
  check('streak button', (await p.locator('.streak-btn').count()) === 1)
  await p.click('.streak-btn'); await wait(500)
  check('streak route', (await p.evaluate(() => location.hash)) === '#/scan?streak=1')
  await p.evaluate(() => sessionStorage.setItem('inv.streak', JSON.stringify({ hits: [{ id: 'P1', at: 2 }, { id: 'P2', at: 1 }] })))
  await p.reload(); await wait(1200)
  console.log('7 status:', await p.textContent('.scan-status'), '| tray:', await p.$$eval('.streak-last', (r) => r.map((x) => x.textContent)))
  check('streak count', (await p.textContent('.scan-status')).includes('Scan streak · 2'))
  await p.click('.streak-tray button:has-text("Done")'); await wait(300)
  const sum = await p.$eval('.streak-summary', (e) => e.innerText.replace(/\n+/g, ' | '))
  console.log('   summary:', sum)
  check('streak shelf check', sum.includes('Cage 1 · A-01') && sum.includes('On this shelf, not scanned: 1') && sum.includes('SPR-1'))
  check('streak lists scanned', (await p.locator('.streak-scanned .row').count()) === 2)
  await p.click('.streak-summary button:has-text("Clear list")'); await wait(300)
  check('cleared streak', (await p.textContent('.scan-status')).includes('Scan streak · 0'))

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
