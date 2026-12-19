const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const mark = (p) => p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') ?? '{}'); localStorage.setItem('inv.settings', JSON.stringify({ ...s, lastMcExportAt: Date.now() })) })
const changes = async (p) => { await p.goto(U + '#/data'); await p.reload(); await wait(800); return p.locator('button:has-text("changes")').innerText() }
;(async () => {
  const b = await chromium.launch()
  const p = await (await b.newContext({ viewport: { width: 384, height: 832 } })).newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept())
  await p.goto(U + '#/parts'); await wait(500)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const st = t.objectStore('parts')
    const base = { manufacturer: '', mfrPartNumber: '', notes: '', whereUsed: '', vendor: 'V', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, uom: 'EA', quantity: 1, cage: '1', location: 'A', description: 'd' }
    st.put({ ...base, id: 'P1', partNumber: 'GAL-1' }); st.put({ ...base, id: 'P2', partNumber: 'DEL-1' })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await mark(p); console.log('start:', await changes(p))
  await p.goto(U + '#/part/P1'); await wait(800)
  await p.setInputFiles('input[type=file][accept="image/*"] >> nth=0', S + 'bp1-putaway.png'); await wait(1500)
  console.log('after gallery photo:', await changes(p))
  await mark(p); await p.goto(U + '#/edit/P2'); await p.waitForSelector('#part-form')
  await p.click('button:has-text("Delete part")'); await wait(300)
  if (await p.locator('button.btn.danger:has-text("Delete")').count()) await p.click('button.btn.danger:has-text("Delete")')
  await p.waitForSelector('.toast button:has-text("Undo")'); await p.click('.toast button:has-text("Undo")'); await wait(600)
  console.log('after delete + undo:', await changes(p))
  console.log('errors:', errs); await b.close()
})()
