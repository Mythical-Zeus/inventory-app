const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const idb = (p, s) => p.evaluate((s) => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { q.result.close(); r(g.result) } } }), s)
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && !m.text().includes('XNNPACK') && errs.push('console ' + m.text()))
  await p.goto(U + '#/parts'); await wait(600)
  const LOW = process.env.LOW
  if (LOW) await p.evaluate((v) => localStorage.setItem('inv.lookAlike', v), LOW)
  const shelves = [['A-01', 4, '1'], ['A-02', 3, '1'], ['A-03', 5, '1'], ['B-01', 2, '2']]
  await p.evaluate((shelves) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite')
    const mk = (id, pn, cage, loc) => t.objectStore('parts').put({ id, partNumber: pn, description: 'Desc ' + pn, manufacturer: '', mfrPartNumber: '', cage, location: loc, quantity: 3, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    for (const [loc, n, cage] of shelves) for (let i = 1; i <= n; i++) mk(`${loc}-${i}`, `${loc}-P${i}`, cage, loc)
    t.oncomplete = () => { q.result.close(); res() } } }), shelves)

  // 1 count plan
  await p.goto(U + '#/count'); await wait(400)
  console.log('1 card:', (await p.locator('.plan-link').innerText()).replace(/\n/g, ' | '))
  await p.click('.plan-link'); await wait(300)
  const end = new Date(); end.setDate(end.getDate() + 2)
  await p.fill('[aria-label="Finish by"]', iso(end))
  for (const d of ['Sun', 'Sat']) if (!(await p.locator(`.plan-form .chip.on:text-is("${d}")`).count())) await p.click(`.plan-form .chip:text-is("${d}")`)
  console.log('   preview:', await p.locator('.plan-preview').innerText())
  await p.screenshot({ path: S + 'k1-planform.png' })
  await p.click('button:has-text("Start plan")'); await wait(400)
  console.log('   card:', (await p.locator('.plan-card').innerText()).replace(/\n/g, ' | '))
  console.log('   today:', await p.locator('.list >> nth=0').locator('.row-title').allInnerTexts(), 'later:', await p.locator('.list >> nth=1').locator('.row-title').allInnerTexts())
  await p.screenshot({ path: S + 'k2-plan.png', fullPage: true })
  await p.click('.list >> nth=0 >> .row >> nth=0'); await p.waitForSelector('.count-row')
  console.log('   opened:', await p.evaluate(() => location.hash))
  for (let i = 0; i < 4; i++) { await p.locator('.count-row button.confirm').first().click(); await wait(250) }
  await p.goto(U + '#/plan'); await wait(400)
  console.log('   after A-01:', (await p.locator('.plan-card').innerText()).replace(/\n/g, ' | '))
  console.log('   today:', await p.locator('.list >> nth=0').locator('.row-title').allInnerTexts())
  await p.goto(U + '#/count'); await wait(400); console.log('   count card:', (await p.locator('.plan-link').innerText()).replace(/\n/g, ' | '))
  await p.screenshot({ path: S + 'k3-count.png' })
  // edit + end
  await p.goto(U + '#/plan'); await wait(300); await p.click('[aria-label="Change plan"]'); await wait(200)
  console.log('   edit has start-over:', await p.locator('.check-line').count())
  await p.click('button:has-text("Save")'); await wait(300); console.log('   kept progress:', (await p.locator('.plan-big').innerText()))

  // 2 photos
  const photos = [['A-01-1', 'motor_orig.jpg'], ['A-01-2', 'motor_query.jpg'], ['A-01-3', 'bearing_orig.jpg'], ['A-01-4', 'bearing_query.jpg'], ['A-02-1', 'ab_orig.jpg'], ['A-02-2', 'nameplate_orig.jpg'], ['A-02-3', 'bearing_blur.jpg'], ['A-03-1', 'bearing_dark.jpg'], ['A-03-2', 'motor_softblur.jpg'], ['A-03-3', 'ab_query.jpg'], ['A-03-4', 'nameplate_query.jpg']]
  for (const [id, f] of photos) {
    await p.goto(U + '#/part/' + id); await p.waitForSelector('.gal-add, .photo-chip')
    const fc = p.waitForEvent('filechooser'); await p.click('.gal-add, .photo-chip'); await (await fc).setFiles(S + 'fp/' + f); await wait(800)
  }
  await p.goto(U + '#/dupes'); await wait(400)
  const t0 = Date.now(); await p.click('button:has-text("Compare photos")')
  await p.waitForSelector('text=Look alike in photos >> xpath=following::*[contains(@class,"dupe-group") or contains(@class,"empty")][1]', { timeout: 120000 }).catch(() => {})
  await p.waitForFunction(() => !document.querySelector('[role=status]'), null, { timeout: 120000 }); await wait(300)
  console.log('2 compared in', Date.now() - t0, 'ms')
  const groups = await p.$$eval('.dupe-group', (gs) => gs.map((g) => g.querySelector('.dupe-head strong').textContent + ' :: ' + [...g.querySelectorAll('.row-title')].map((x) => x.textContent).join(', ')))
  console.log('   groups:', JSON.stringify(groups, null, 1))
  await p.click('button:has-text("Show weaker matches")'); await wait(500); await p.waitForFunction(() => !document.querySelector('[role=status]'), null, { timeout: 120000 }); await wait(300)
  console.log('   weaker:', JSON.stringify(await p.$$eval('.dupe-group', (gs) => gs.map((g) => g.querySelector('.dupe-head strong').textContent + ' :: ' + [...g.querySelectorAll('.row-title')].map((x) => x.textContent).join(', ')))))
  await p.screenshot({ path: S + 'k4-dupes.png', fullPage: true })

  // 3 photo check
  await p.goto(U + '#/cleanup'); await wait(300); await p.click('.row:has-text("Photo check")'); await wait(300)
  await p.click('button:has-text("Check photos")'); await p.waitForSelector('.section-title:has-text("Worth retaking")', { timeout: 60000 })
  console.log('3 flagged:', await p.$$eval('.list .row', (r) => r.map((x) => x.querySelector('.row-title').textContent + ' ' + [...x.querySelectorAll('.tag')].map((t) => t.textContent).join('/'))))
  console.log('   quality cache:', await p.evaluate(() => localStorage.getItem('inv.photoQuality')))
  await p.screenshot({ path: S + 'k5-photocheck.png', fullPage: true })
  const nFlag = await p.locator('.list .row').count()
  if (nFlag) {
    await p.locator('.list .row button:has-text("Looks fine")').first().click(); await wait(200)
    console.log('   after looks fine:', await p.locator('.list .row').count())
    await p.click('button:has-text("Retake these")'); await wait(500)
    console.log('   retake:', await p.locator('.title-stack').innerText(), await p.locator('.walk-pn').innerText(), await p.locator('.walk-old').count())
    const fc = p.waitForEvent('filechooser'); await p.click('button:has-text("Take photo")'); await (await fc).setFiles(S + 'fp/bearing_orig.jpg'); await wait(1000)
    console.log('   after retake:', (await p.locator('.title-stack').innerText()).replace(/\n/g, ' | '))
  }
  console.log('errors:', errs)
  await b.close()
})()
