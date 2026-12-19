const { chromium } = require('playwright')
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 384, height: 832 } })).newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U + '#/parts'); await wait(500)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'vendors'], 'readwrite')
    const base = { manufacturer: '', mfrPartNumber: '', notes: '', whereUsed: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, description: 'x', uom: 'EA', cage: '1', location: 'A', quantity: 1 }
    t.objectStore('parts').put({ ...base, id: 'V1', partNumber: 'A', vendor: 'Grainger' }); t.objectStore('parts').put({ ...base, id: 'V2', partNumber: 'B', vendor: 'GRAINGER' }); t.objectStore('parts').put({ ...base, id: 'V3', partNumber: 'C', vendor: 'GRAINGER ' })
    t.objectStore('parts').put({ ...base, id: 'V4', partNumber: 'D', vendor: 'McMaster' })
    t.objectStore('vendors').put({ name: 'Grainger', contact: '', phone: '555', email: '', website: '', notes: '' })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.goto(U + '#/vendors'); await p.reload(); await wait(600)
  console.log('list:', (await p.locator('.row-title').allInnerTexts()), (await p.locator('.row-sub').allInnerTexts()))
  await p.goto(U + '#/vendor/GRAINGER'); await wait(600)
  console.log('detail:', await p.locator('a:has-text("Call")').getAttribute('href'), await p.locator('.row-title').count())
  console.log('errors:', errs); await b.close()
})()
