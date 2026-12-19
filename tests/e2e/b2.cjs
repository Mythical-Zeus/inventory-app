const { chromium } = require('playwright')
const fs = require('fs')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: 2, acceptDownloads: true })
  const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U + '#/parts'); await p.waitForTimeout(400)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('parts', 'readwrite'); [['6205-2RS','A-01',12],['6206-2RS','A-01',8],['B56','A-02',4],['PSP-104','A-10',2],['ORK','',1]].forEach((r, i) => t.objectStore('parts').put({ id: 'S' + i, partNumber: r[0], description: 'Desc ' + r[0], manufacturer: '', mfrPartNumber: '', cage: '1', location: r[1], quantity: r[2], uom: 'EA', notes: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })); t.oncomplete = res } }))
  // shelf labels
  await p.goto(U + '#/labels'); await p.reload(); await p.waitForSelector('.mode-seg')
  await p.click('.mode-seg button:has-text("Shelves")')
  console.log('shelves:', await p.$$eval('.pick .row-title', (e) => e.map((x) => x.textContent)))
  await p.click('button:has-text("Select all")')
  await p.screenshot({ path: S + 'e1-shelves.png' })
  await p.click('button:has-text("Make 3 labels")'); await p.waitForSelector('.sheet-card')
  const [d1] = await Promise.all([p.waitForEvent('download'), p.click('a:has-text("Download PDF")')]); await d1.saveAs(S + 'shelves.pdf')
  await p.click('.sheet-card button:has-text("Done")')
  // shelf screen + count shelf
  await p.goto(U + '#/shelf/1/A-01'); await p.waitForSelector('.row')
  console.log('shelf A-01:', await p.$$eval('.row-title', (e) => e.map((x) => x.textContent)), '|', await p.textContent('.title-stack span'))
  await p.screenshot({ path: S + 'e2-shelf.png' })
  await p.click('button:has-text("Count shelf")'); await p.waitForSelector('.count-row')
  console.log('count shelf opened:', await p.textContent('.title-stack h1'))
  for (let k = 0; k < 2; k++) { await p.fill('.count-row >> nth=1 >> input', '6'); await p.click('.count-row >> nth=1 >> .confirm'); await p.waitForTimeout(200) }
  // variance export
  await p.goto(U + '#/count'); await p.waitForSelector('.cage-card'); await p.click('button:has-text("Continue")'); await p.click('button:has-text("Review & finish early")'); await p.waitForSelector('.stats')
  const [d2] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Export changes")')]); await d2.saveAs(S + 'changes.csv')
  console.log('changes.csv:\n' + fs.readFileSync(S + 'changes.csv', 'utf8'))
  // nudge + alignment
  await p.goto(U + '#/settings'); await p.waitForSelector('.nudge')
  for (let i = 0; i < 3; i++) await p.click('button[aria-label="Move right"]')
  await p.click('button[aria-label="Move up"]')
  console.log('nudge:', await p.$$eval('.nudge-val', (e) => e.map((x) => x.textContent)))
  const [d3] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("alignment test")')]); await d3.saveAs(S + 'align.pdf')
  // glove
  await p.click('button[aria-label="Glove mode"]')
  await p.goto(U + '#/parts'); await p.waitForSelector('.row'); await p.screenshot({ path: S + 'e3-glove.png' })
  console.log('errors:', errs)
  await b.close()
})()
