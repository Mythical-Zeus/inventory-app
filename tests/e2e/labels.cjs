const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: 2, acceptDownloads: true })
  const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U + '#/parts'); await p.waitForTimeout(500)
  await p.evaluate(() => new Promise((res) => {
    const rows = [
      ['6205-2RS','Ball bearing, sealed 25x52x15','SKF','A-01',12,'1'],
      ['6206-2RS','Ball bearing, sealed 30x62x16 deep groove, high temperature grease, C3 clearance','SKF','A-01',8,'1'],
      ['B56','V-belt, classic B section','Gates','A-02',4,'1'],
      ['VERYLONGPARTNUMBER-1234567-XYZ','Hydraulic hose assembly','Parker','B-07-SHELF-3',3,'2'],
      ['PSP-104','Proximity sensor 12mm PNP','Banner','A-10',2,'1'],
      ['','Unnumbered gasket','','C-1',2,'3'],
    ]
    const q = indexedDB.open('inventory')
    q.onsuccess = () => {
      const t = q.result.transaction('parts', 'readwrite')
      rows.forEach((r, i) => t.objectStore('parts').put({ id: 'L' + i, partNumber: r[0], description: r[1], manufacturer: r[2], mfrPartNumber: '', cage: r[5], location: r[3], quantity: r[4], uom: 'EA', notes: '', hasPhoto: false, createdAt: 1, updatedAt: 1 }))
      t.oncomplete = res
    }
  }))
  await p.goto(U + '#/labels'); await p.reload()
  await p.waitForSelector('.pick')
  await p.click('button:has-text("Select all")')
  await p.click('.skip summary')
  await p.click('.sheet-grid button:has-text("5")')
  await p.screenshot({ path: S + 'l1-select.png' })
  await p.click('button:has-text("Make 6 labels")')
  await p.waitForSelector('.sheet-card')
  await p.screenshot({ path: S + 'l2-ready.png' })
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('a:has-text("Download PDF")')])
  await dl.saveAs(S + 'labels.pdf')
  await p.click('button:has-text("Done")')
  await p.click('.chip:has-text("No label yet")')
  console.log('unlabelled after done:', await p.$$eval('.pick', (e) => e.length))
  // single part from detail page
  await p.goto(U + '#/part/L0'); await p.waitForSelector('.qty-big')
  console.log('detail button:', await p.textContent('button:has-text("label")'))
  await p.click('button:has-text("label")')
  await p.waitForSelector('.label-dock')
  console.log('preselected:', await p.textContent('.label-dock .btn.primary'))
  // QR content check
  console.log('errors:', errs)
  await b.close()
})()
