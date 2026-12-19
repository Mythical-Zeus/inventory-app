const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 })
  // Fake speech recognizer: the test sets window.__say = [alternatives...]
  await ctx.addInitScript(() => {
    window.SpeechRecognition = window.webkitSpeechRecognition = class { constructor() { window.__rec = this } start() { setTimeout(() => {
      const say = window.__say || []
      if (window.__deny) { this.onerror?.({ error: 'not-allowed' }); this.onend?.(); return }
      if (say.length) { const r = say.map((t) => ({ transcript: t })); r.isFinal = false; this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: say[0].split(' ')[0] }], { isFinal: false })] }); setTimeout(() => { const f = Object.assign(say.map((t) => ({ transcript: t })), { isFinal: true }); this.onresult?.({ resultIndex: 0, results: [f] }); this.onend?.() }, 300) }
      else this.onend?.()
    }, 200) } abort() { this.onend?.() } stop() {} }
  })
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('console ' + m.text()))
  await p.goto(U + '#/parts'); await wait(600)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines'], 'readwrite')
    const mk = (id, pn, desc, cat) => t.objectStore('parts').put({ id, partNumber: pn, description: desc, manufacturer: '', mfrPartNumber: '', cage: '1', location: 'D-01', quantity: 4, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, category: cat, createdAt: 1, updatedAt: 1 })
    mk('P1', 'BRG-6205', 'BEARING, BALL, 6205-2RS', 'Bearings'); mk('P2', 'ELB-050', 'ELBOW, 90, 1/2" NPT, BRASS', 'Fittings'); mk('P3', 'WSH-516', 'WASHER, FLAT, 5/16', 'Fasteners')
    mk('L1', 'LUB-630', 'OIL, GEAR, MOBIL SHC 630', 'Lubricants'); mk('L2', 'LUB-EP2', 'GREASE, EP2, LITHIUM', 'Lubricants')
    for (const [id, name] of [['M1', 'Mixer 1'], ['M2', 'Pump 7'], ['M3', 'Conveyor 2']]) t.objectStore('machines').put({ id, name, area: 'Bldg 2', assetNo: '', make: '', model: '', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    t.oncomplete = () => { q.result.close(); res() } } }))
  // 1 lube on machine
  await p.goto(U + '#/machine/M1'); await wait(400)
  console.log('1 empty text:', await p.locator('.lube-section .pad').innerText())
  const addPoint = async (point, lube, amount, every) => {
    await p.click('.lube-section button:has-text("Add point")'); await wait(150)
    await p.fill('.sheet-card input >> nth=0', point); await p.fill('.sheet-card input[list=lube-list]', lube); await p.fill('.sheet-card input >> nth=2', amount); await p.fill('.sheet-card input >> nth=3', every)
    await p.click('.sheet-card button:has-text("Save")'); await wait(300)
  }
  console.log('  suggestions:', await p.evaluate(() => { document.querySelector('.lube-section .link').click(); return new Promise((r) => setTimeout(() => { r([...document.querySelectorAll('#lube-list option')].map((o) => o.value)); document.querySelector('.sheet-modal').click() }, 300)) }))
  await wait(200)
  await addPoint('Gearbox', 'LUB-630 — OIL, GEAR, MOBIL SHC 630', 'To level', 'Check weekly')
  await addPoint('Drive-end bearing', 'EP2 grease', '2 pumps', 'Monthly')
  console.log('  cards:', (await p.locator('.lube-card').allInnerTexts()).map((x) => x.replace(/\n+/g, ' | ')))
  await p.screenshot({ path: S + 'o1-machine.png', fullPage: true })
  await p.goto(U + '#/machine/M2'); await wait(300); await addPoint('Gearbox', 'lub-630', '1 qt', 'Yearly')
  await p.goto(U + '#/machine/M3'); await wait(300); await addPoint('Chain', 'Chain oil', '', '')
  // edit + delete + undo
  await p.click('.lube-card .lube-main'); await wait(150); await p.click('.sheet-card button:has-text("Delete")'); await wait(300)
  console.log('  after delete:', await p.locator('.lube-card').count()); await p.click('.toast button:has-text("Undo")'); await wait(300); console.log('  undo:', await p.locator('.lube-card').count())
  // 2 chart
  await p.goto(U + '#/more'); await wait(300); console.log('2 more row:', await p.locator('.row', { hasText: 'Lube chart' }).locator('.row-sub').innerText())
  await p.goto(U + '#/lube'); await wait(400)
  console.log('  sub:', await p.locator('.title-stack span').innerText())
  console.log('  groups:', (await p.locator('.lube-group').allInnerTexts()).map((x) => x.replace(/\n+/g, ' | ')))
  await p.fill('[aria-label="Search lube chart"]', 'pump'); console.log('  search pump:', await p.locator('.lube-group-head strong').allInnerTexts())
  await p.fill('[aria-label="Search lube chart"]', '')
  await p.screenshot({ path: S + 'o2-chart.png', fullPage: true })
  // delete machine removes points; undo restores
  await p.goto(U + '#/machine/M3/edit'); await wait(300)
  await p.click('button:has-text("Delete machine")'); await wait(200); const c = p.locator('.sheet-card button:has-text("Delete"), .btn.danger:has-text("Delete")'); if (await c.count()) await c.first().click(); await wait(400)
  console.log('  lube after machine delete:', await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('lube').objectStore('lube').count(); g.onsuccess = () => r(g.result) } })))
  // backup round trip
  await p.goto(U + '#/data'); await wait(300); const dl = p.waitForEvent('download'); await p.click('button:has-text("Make backup")'); await (await dl).saveAs(S + 'ob.zip')
  await p.setInputFiles('input[accept^=".zip"]', S + 'ob.zip'); await p.click('button:has-text("Replace and restore")'); await p.waitForSelector('.ok-note')
  console.log('  lube after restore:', await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('lube').objectStore('lube').getAll(); g.onsuccess = () => r(g.result.map((l) => l.point + ':' + l.lubricant + ':' + (l.partId ?? ''))) } })))
  // 3 voice search
  await p.goto(U + '#/parts'); await wait(500)
  const say = async (alts) => { await p.evaluate((a) => { window.__say = a }, alts); await p.click('[aria-label="Search by voice"]'); await wait(250); const mid = await p.inputValue('.search input'); await wait(500); return [mid, await p.inputValue('.search input'), await p.locator('.list .row-title').allInnerTexts()] }
  console.log('3 elbow:', JSON.stringify(await say(['half inch NPT elbow'])))
  console.log('  digits:', JSON.stringify(await say(['six two oh five'])))
  console.log('  best alt:', JSON.stringify(await say(['five sixteen washers', 'five sixteenths washers'])))
  await p.evaluate(() => { window.__say = ['bearing']; }); await p.click('[aria-label="Search by voice"]'); await wait(100)
  await p.screenshot({ path: S + 'o3-listening.png' })
  await wait(600)
  await p.evaluate(() => { window.__say = []; }); const before = await p.inputValue('.search input'); await p.click('[aria-label="Search by voice"]'); await wait(500); console.log('  silence keeps query:', before === await p.inputValue('.search input'), 'button reset:', await p.locator('[aria-label="Search by voice"]').count())
  await p.evaluate(() => { window.__deny = true }); await p.click('[aria-label="Search by voice"]'); await wait(400); console.log('  denied toast:', await p.locator('.toast').innerText().catch(() => '-'))
  console.log('errors:', errs)
  await b.close()
})()
