const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
;(async () => {
  const b = await chromium.launch()
  const p = await (await b.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: 2 })).newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U + '#/new?cage=2&loc=R-12')
  for (const [pn, d] of [['B56', 'V-belt'], ['B60', 'V-belt longer'], ['B75', 'V-belt longest']]) {
    await p.fill('label:has-text("Part number") input', pn)
    await p.fill('label:has-text("Description") input', d)
    await p.click('button:has-text("Save & add another")')
    await p.waitForSelector('.toast')
    const st = { pn: await p.inputValue('label:has-text("Part number") input'), loc: await p.inputValue('label:has-text("Location") input'), cage: await p.textContent('.seg button.on'), focused: await p.evaluate(() => document.activeElement?.closest('label')?.textContent?.slice(0, 11)) }
    console.log('after save', pn, JSON.stringify(st), '| toast:', await p.textContent('.toast span'))
  }
  await p.screenshot({ path: S + 'b1-addanother.png' })
  // add 8 more quickly via DB for banner (>=10 parts)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('parts', 'readwrite'); for (let i = 0; i < 8; i++) t.objectStore('parts').put({ id: 'Z' + i, partNumber: 'P-' + (i * 7 % 10), description: 'Filler ' + i, manufacturer: '', mfrPartNumber: '', cage: String(1 + (i % 2)), location: ['A-2', 'A-10', ''][i % 3], quantity: i, uom: 'EA', notes: '', hasPhoto: false, createdAt: 1, updatedAt: 1 + i }); t.oncomplete = res } }))
  await p.goto(U + '#/parts'); await p.reload(); await p.waitForSelector('.row')
  console.log('banner:', await p.textContent('.banner strong'))
  await p.click('.filter-btn'); await p.selectOption('[aria-label="Sort"]', 'shelf'); await p.click('.filter-sheet .btn.primary')
  console.log('shelf heads:', await p.$$eval('.shelf-head', (e) => e.map((x) => x.textContent)))
  await p.screenshot({ path: S + 'b2-shelf.png' })
  // recent + undo delete
  await p.click('.row:has-text("B60")'); await p.waitForSelector('.qty-big')
  await p.click('button[aria-label="Edit"]'); await p.click('button:has-text("Delete part")'); await p.click('.danger-zone button:has-text("Delete")')
  await p.waitForSelector('.toast')
  console.log('toast:', await p.textContent('.toast span'), '| B60 present:', await p.$$eval('.row-title', (e) => e.some((x) => x.textContent === 'B60')))
  await p.screenshot({ path: S + 'b3-undo.png' })
  await p.click('.toast button')
  await p.waitForTimeout(300)
  console.log('after undo B60 present:', await p.$$eval('.row-title', (e) => e.some((x) => x.textContent === 'B60')))
  console.log('recent:', await p.$$eval('.recent-chip', (e) => e.map((x) => x.textContent)))
  await p.click('.banner button[aria-label="Remind me tomorrow"]'); console.log('banner hidden:', !(await p.$('.banner')))
  console.log('errors:', errs)
  await b.close()
})()
