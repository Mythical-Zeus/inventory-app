const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
;(async () => {
  const b = await chromium.launch()
  const p = await (await b.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: 2 })).newPage()
  const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U + '#/parts')
  // seed via Dexie-compatible raw IndexedDB after app opened DB
  await p.waitForTimeout(500)
  await p.evaluate(() => new Promise((res) => {
    const rows = [
      ['6205-2RS','Ball bearing, sealed 25x52x15','SKF','A-01',12],
      ['6206-2RS','Ball bearing, sealed 30x62x16','SKF','A-01',8],
      ['B56','V-belt, classic B section','Gates','A-02',4],
      ['B60','V-belt, classic B section','Gates','A-02',3],
      ['PSP-104','Proximity sensor 12mm PNP','Banner','A-10',2],
      ['FLT-200','Hydraulic filter element','Parker','A-10',6],
      ['ORK-45','O-ring kit, Viton','Parker','',1],
    ]
    const q = indexedDB.open('inventory')
    q.onsuccess = () => {
      const t = q.result.transaction('parts', 'readwrite')
      rows.forEach((r, i) => t.objectStore('parts').put({ id: 'T' + i, partNumber: r[0], description: r[1], manufacturer: r[2], mfrPartNumber: '', cage: '1', location: r[3], quantity: r[4], uom: 'EA', notes: '', hasPhoto: false, createdAt: 1, updatedAt: 1 }))
      t.oncomplete = res
    }
  }))
  await p.goto(U + '#/count'); await p.reload()
  await p.waitForSelector('.cage-card')
  await p.screenshot({ path: S + 'c1-home.png' })
  await p.click('.cage-card >> nth=0 >> button:has-text("Start count")')
  await p.waitForSelector('.loc-badge')
  console.log('locations:', await p.$$eval('.row-title', (e) => e.map((x) => x.textContent)))
  await p.click('button:has-text("Start at")')
  await p.waitForSelector('.count-row')
  // confirm first as-is, second with a different count
  await p.click('.count-row >> nth=0 >> .confirm')
  await p.fill('.count-row >> nth=1 >> input', '5')
  await p.press('.count-row >> nth=1 >> input', 'Enter')
  await p.waitForTimeout(300)
  await p.screenshot({ path: S + 'c2-location.png' })
  await p.click('button:has-text("Next: A-02")')
  await p.waitForTimeout(300)
  await p.click('.count-row >> nth=0 >> .confirm')
  await p.waitForTimeout(200)
  await p.screenshot({ path: S + 'c3-partial.png' })
  // undo then redo
  await p.click('.count-row >> nth=0 >> button[aria-label^="Undo count"]')
  await p.waitForTimeout(200)
  console.log('after undo, entry inputs:', await p.$$eval('.count-entry', (e) => e.length))
  await p.fill('.count-row >> nth=0 >> input', '6')
  await p.click('.count-row >> nth=0 >> .confirm')
  await p.waitForTimeout(200)
  await p.goBack()
  await p.waitForSelector('.progress-head')
  await p.screenshot({ path: S + 'c4-run.png' })
  await p.click('button:has-text("Review & finish early")')
  await p.waitForSelector('.stats')
  await p.screenshot({ path: S + 'c5-summary.png' })
  console.log('stats:', await p.$$eval('.stat strong', (e) => e.map((x) => x.textContent)))
  await p.click('button:has-text("Finish count")')
  await p.waitForSelector('.cage-card')
  await p.screenshot({ path: S + 'c6-home-after.png' })
  await p.goto(U + '#/part/T1')
  await p.waitForSelector('.qty-big')
  console.log('T1 qty:', await p.textContent('.qty-big strong'))
  await p.screenshot({ path: S + 'c7-part-history.png', fullPage: true })
  console.log('errors:', errs)
  await b.close()
})()
