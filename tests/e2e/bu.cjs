// Batch U: the Home tab (search, shortcuts, Needs you, pinned, recent), the calmer part page, grouped More, calm rows, swipe hint.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 } })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  const p = await ctx.newPage(); const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  await p.goto(U); await wait(500)

  // 0 a fresh phone: Home with the empty state and the four shortcuts.
  check('opens on Home', (await p.textContent('h1')) === 'Home')
  check('four tiles', (await p.locator('.home-tile').count()) === 4)
  check('empty state', (await p.locator('.empty:has-text("No parts yet")').count()) === 1)
  check('five tabs', (await p.locator('.tabbar button').count()) === 5)

  await p.evaluate(() => { localStorage.setItem('inv.recent', JSON.stringify(['P2', 'P1'])); const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); s.lastExportAt = Date.now(); localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'todos'], 'readwrite')
    const mk = (id, pn, desc, loc, qty, extra = {}) => t.objectStore('parts').put({ id, partNumber: pn, description: desc, manufacturer: 'SKF', mfrPartNumber: '', cage: '1', location: loc, quantity: qty, uom: 'EA', notes: '', whereUsed: '', vendor: 'Acme Supply', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 0, ...extra })
    mk('P1', '6205-2RS', 'BEARING 6205-2RS', 'A-01', 12, { critical: true })
    mk('P2', 'A42', 'V-BELT A42', 'A-01', 0)
    mk('P3', 'SEAL-9', 'SEAL 1.25 SHAFT', 'B-02', 5, { pinned: true })
    mk('P4', 'OLD-1', 'OLD PART', 'B-02', 1, { obsolete: true })
    t.objectStore('todos').put({ id: 'T1', text: 'Order belts', done: false, createdAt: 1 })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(700)

  // 1 Home: needs you, pinned, recent, browse.
  const needs = await p.$$eval('.home-needs .row', (r) => r.map((x) => x.innerText.replace(/\n/g, ' | ')))
  console.log('1 needs:', needs)
  check('critical due row', needs[0] === 'Critical parts due for count | 1'); check('todo row', needs.some((n) => n === 'Open to-dos | 1'))
  check('no drive row when off', !needs.some((n) => n.startsWith('Drive')))
  const pinned = await p.$$eval('.home-pinned .row-title', (r) => r.map((x) => x.textContent))
  const recent = await p.$$eval('.home-recent .row', (r) => r.map((x) => x.innerText.replace(/\n/g, ' | ')))
  console.log('  pinned:', pinned, '| recent:', recent)
  check('pinned', pinned.join() === 'SEAL 1.25 SHAFT'); check('recent order + out', recent[0] === 'V-BELT A42 | A42 · A-01 | 0 | Out' && recent.length === 2)
  console.log('  browse:', await p.textContent('.home-more')); check('browse counts active', (await p.textContent('.home-more')) === 'Browse all 3 parts ›')
  await p.screenshot({ path: S + 'u1-home.png' })

  // 2 search on Home: results inline, Enter on one hit opens it, "Open in Parts" carries the query.
  await p.fill('.home-search input', 'belt'); await wait(300)
  check('tiles hidden while searching', (await p.locator('.home-tile').count()) === 0)
  const hits = await p.$$eval('.home-hits .row-title', (r) => r.map((x) => x.textContent))
  console.log('2 hits:', hits); check('hit', hits[0] === 'V-BELT A42')
  await p.press('.home-search input', 'Enter'); await wait(400)
  console.log('  enter ->', await p.evaluate(() => location.hash)); check('enter opens the one hit', (await p.evaluate(() => location.hash)) === '#/part/P2')
  await p.goBack(); await wait(300); await p.fill('.home-search input', 'bearing'); await wait(300)
  await p.click('.home-more'); await wait(400)
  console.log('  open in parts ->', await p.evaluate(() => location.hash), await p.inputValue('.search input'))
  check('parts with query', (await p.evaluate(() => location.hash)) === '#/parts' && (await p.inputValue('.search input')) === 'bearing')
  await p.fill('.search input', ''); await wait(200)
  await p.goto(U); await wait(400); await p.fill('.home-search input', 'zzzz'); await wait(300)
  check('no match', (await p.locator('.no-hits').count()) === 1)
  await p.fill('.home-search input', '')

  // 3 tiles and tabs go where they say.
  for (const [t, h] of [['Scan a label', '#/scan'], ['Count a shelf', '#/count'], ['Put away', '#/putaway'], ['Print labels', '#/labels']]) {
    await p.goto(U); await wait(300); await p.click(`.home-tile:has-text("${t}")`); await wait(300)
    const got = await p.evaluate(() => location.hash); if (got !== h) errs.push(`FAILED: tile ${t} went to ${got}`)
  }
  await p.goto(U + '#/count'); await wait(300); await p.click('.tabbar button:has-text("Home")'); await wait(300)
  check('home tab', (await p.textContent('h1')) === 'Home')
  await p.click('.tabbar button:has-text("Parts")'); await wait(300); check('parts tab', (await p.evaluate(() => location.hash)) === '#/parts')

  // 4 swipe hint once on Parts; Got it hides it for good.
  check('swipe hint shows', (await p.locator('.swipe-hint').count()) === 1)
  await p.click('.swipe-hint button'); await wait(200); await p.reload(); await wait(500)
  check('swipe hint gone', (await p.locator('.swipe-hint').count()) === 0)
  check('no pinned or recent strip on Parts', (await p.locator('.recent-chip').count()) === 0)

  // 5 calm part page: description, big qty, folded details and history, no 1970 date, look-up menu.
  await p.goto(U + '#/part/P1'); await wait(500)
  console.log('5 title:', await p.textContent('.hero-desc'), '| qty:', await p.textContent('.qty-big'), '| loc:', await p.textContent('.loc-link'))
  check('qty', (await p.textContent('.qty-big strong')) === '12')
  check('details folded', !(await p.$eval('.part-details', (d) => d.open)))
  check('history folded', !(await p.$eval('.part-history', (d) => d.open)))
  const det = await p.$eval('.part-details', (d) => d.textContent)
  check('no 1970 date', !det.includes('1970') && !det.includes('Updated'))
  check('vendor row', (await p.locator('.part-links .row:has-text("Acme Supply")').count()) === 1)
  check('lookup hidden', (await p.locator('.lookup').count()) === 0)
  await p.click('.part-actions button:has-text("Look up")'); await wait(200)
  check('lookup open', (await p.locator('.lookup a').count()) > 0)
  await p.click('.loc-link'); await wait(300); console.log('  shelf link ->', await p.evaluate(() => location.hash)); check('shelf link', (await p.evaluate(() => location.hash)) === '#/shelf/1/A-01')
  await p.goto(U + '#/part/P2'); await wait(400)
  check('out of stock', (await p.textContent('.qty-big span')) === 'Out of stock')
  await p.click('.part-details summary'); await p.screenshot({ path: S + 'u5-part.png', fullPage: true })
  await p.click('[aria-label="Pin to Home"]'); await wait(300); await p.goto(U); await wait(400)
  check('pinned from part page', (await p.$$eval('.home-pinned .row-title', (r) => r.map((x) => x.textContent))).includes('V-BELT A42'))

  // 6 More is grouped; Count, Equipment, Shelf, Due use calm lists.
  await p.goto(U + '#/more'); await wait(300)
  const groups = await p.$$eval('.more-group', (g) => g.map((x) => x.querySelector('h2').textContent + ':' + x.querySelectorAll('.row').length))
  console.log('6 more:', groups); check('three groups, 15 rows', groups.join() === 'Everyday:6,Reference:6,App:3')
  for (const r of ['count', 'equipment', 'shelf/1/A-01', 'due?days=90']) {
    await p.goto(U + '#/' + r); await wait(400)
    if (!(await p.locator('.list.calm').count())) errs.push('FAILED: calm list on ' + r)
  }
  await p.goto(U + '#/count'); await wait(300)
  console.log('  count rows:', await p.$$eval('.count-top .row', (r) => r.map((x) => x.innerText.replace(/\n/g, ' | '))))

  // 7 the + button steps aside while scrolling down a long list.
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite')
    for (let i = 0; i < 40; i++) t.objectStore('parts').put({ id: 'F' + i, partNumber: 'F-' + i, description: 'FILLER ' + i, manufacturer: '', mfrPartNumber: '', cage: '1', location: 'C-' + i, quantity: i, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.goto(U + '#/parts'); await p.reload(); await wait(800)
  check('fab shown at top', !(await p.$eval('.fab', (f) => f.classList.contains('hide'))))
  await p.mouse.wheel(0, 1500); await wait(400)
  check('fab hides scrolling down', await p.$eval('.fab', (f) => f.classList.contains('hide')))
  await p.mouse.wheel(0, -300); await wait(400)
  check('fab back scrolling up', !(await p.$eval('.fab', (f) => f.classList.contains('hide'))))

  // 8 a scanner burst on Home searches Parts.
  await p.goto(U); await wait(400); await p.click('h1')
  await p.keyboard.type('A42', { delay: 5 }); await p.keyboard.press('Enter'); await wait(600)
  console.log('8 scan ->', await p.evaluate(() => location.hash)); check('scan opens the part', (await p.evaluate(() => location.hash)) === '#/part/P2')

  console.log('errors:', errs); await b.close()
})()
