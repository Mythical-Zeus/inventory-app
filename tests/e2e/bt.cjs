// Batch T: the calmer Parts list (filter menu, shelf headings, swipe actions) and its QoL items.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const idb = (p, store) => p.evaluate((st) => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(st).objectStore(st).getAll(); g.onsuccess = () => { r(g.result); q.result.close() } } }), store)
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 } })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  const p = await ctx.newPage(); const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  await p.goto(U + '#/parts'); await wait(500)
  // An existing phone: sorted by Part #, before the calmer list.
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); s.listSort = 'pn'; delete s.listV; localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines', 'partMachines', 'runs'], 'readwrite')
    const mk = (id, pn, desc, cage, loc, qty) => t.objectStore('parts').put({ id, partNumber: pn, description: desc, manufacturer: '', mfrPartNumber: '', cage, location: loc, quantity: qty, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    mk('P1', '6205-2RS', 'BALL BEARING 6205-2RS SEALED, VERY LONG DESCRIPTION THAT GOES ON AND ON', '1', 'A-01', 12)
    mk('P2', 'A42', 'V-BELT A42', '1', 'A-01', 0)
    mk('P3', '2-214', 'O-RING -214 BUNA', '1', 'B-02', 4)
    mk('P4', 'MTR-5', 'MOTOR 5HP', '2', 'C-01', 1)
    mk('P5', '6205-ZZ', 'BALL BEARING 6205-ZZ', '1', 'B-02', 7)
    t.objectStore('machines').put({ id: 'M1', name: 'Mixer 3', area: '', assetNo: '', make: '', model: '', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    t.objectStore('machines').put({ id: 'M2', name: 'Boiler', area: '', assetNo: '', make: '', model: '', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    t.objectStore('partMachines').add({ partId: 'P1', machineId: 'M1', qty: '', note: '' }); t.objectStore('partMachines').add({ partId: 'P1', machineId: 'M2', qty: '', note: '' })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(600)

  // 1 the list switched to shelf groups once; rows are calm.
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('inv.settings')))
  console.log('1 sort:', st.listSort, 'v', st.listV); check('switched to shelf', st.listSort === 'shelf' && st.listV === 2)
  const heads = await p.$$eval('.calm-head', (h) => h.map((x) => x.textContent))
  console.log('  heads:', heads); check('shelf heads with cage', heads[0] === 'Cage 1 · A-01' && heads.length === 3)
  const rows = await p.$$eval('.list.calm .row', (r) => r.map((x) => [x.querySelector('.row-title').textContent, x.querySelector('.row-sub').textContent, x.querySelector('.row-qty').textContent, !!x.querySelector('.thumb')]))
  console.log('  rows:', JSON.stringify(rows))
  check('no thumb without photo', rows.every((r) => !r[3]))
  check('out word', rows.find((r) => r[0] === 'V-BELT A42')[2] === '0Out')
  check('grouped sub is just Part #', rows.find((r) => r[0] === 'V-BELT A42')[1] === 'A42')
  const clamp = await p.$eval('.list.calm .row-title', (e) => getComputedStyle(e).webkitLineClamp)
  check('description up to two lines', clamp === '2')
  console.log('  count shown unfiltered?', await p.locator('.part-count').count(), '| filter:', await p.textContent('.filter-btn'))
  check('no count unfiltered', (await p.locator('.part-count').count()) === 0)
  check('no sync dot when Drive is off', (await p.locator('.head-dot').count()) === 0)
  await p.screenshot({ path: S + 't1-list.png' })

  // 2 filter menu: one cage hides the cage from headings, shows the count.
  await p.click('.filter-btn'); await p.waitForSelector('.filter-sheet')
  await p.click('.filter-sheet [role=tab]:has-text("Cage 1")'); await p.screenshot({ path: S + 't2-filter.png' }); await p.click('.filter-sheet .btn.primary'); await wait(200)
  const heads2 = await p.$$eval('.calm-head', (h) => h.map((x) => x.textContent))
  console.log('2 heads:', heads2, '| filter:', await p.textContent('.filter-btn'), '| count:', await p.textContent('.part-count'))
  check('cage hidden in heads', heads2[0] === 'A-01'); check('count when filtered', (await p.textContent('.part-count')) === '4 parts')
  // Sorted by Part #: the grey line has the shelf but not the cage (one cage).
  await p.click('.filter-btn'); await p.selectOption('[aria-label="Sort"]', 'pn'); await p.click('.filter-sheet .btn.primary'); await wait(200)
  const sub = await p.$eval('.list.calm .row-sub', (e) => e.textContent)
  console.log('  pn sort first sub:', sub); check('shelf on grey line, no cage', sub === '2-214 · B-02')
  await p.click('.filter-btn'); await p.click('.filter-sheet [role=tab]:has-text("All cages")'); await p.click('.filter-sheet .btn.primary'); await wait(200)
  const sub2 = await p.$eval('.list.calm .row-sub', (e) => e.textContent)
  console.log('  all cages sub:', sub2); check('cage on grey line for all cages', sub2 === '2-214 · Cage 1 · B-02')
  await p.click('.filter-btn'); await p.selectOption('[aria-label="Sort"]', 'shelf'); await p.click('.filter-sheet .btn.primary'); await wait(200)

  // 3 swipe a row: Count, then Move, then Label.
  const swipe = async (title) => {
    const row = p.locator('.swipe', { hasText: title }).first(); const bx = await row.boundingBox()
    await p.mouse.move(bx.x + bx.width - 30, bx.y + bx.height / 2); await p.mouse.down()
    for (let i = 1; i <= 8; i++) await p.mouse.move(bx.x + bx.width - 30 - i * 30, bx.y + bx.height / 2 + 2)
    await p.mouse.up(); await wait(300)
    return row
  }
  let row = await swipe('O-RING')
  console.log('3 open:', await row.getAttribute('class'), 'url', p.url().split('#')[1]); check('swipe opens, no navigation', (await row.getAttribute('class')).includes('open') && !p.url().includes('#/part/'))
  await p.screenshot({ path: S + 't3-swipe.png' })
  await row.locator('.swipe-actions button:has-text("Count")').click(); await p.waitForSelector('[aria-label="Count part"]')
  await p.fill('[aria-label="Counted quantity"]', '6'); await p.click('[aria-label="Count part"] button[type=submit]'); await wait(300)
  const q3 = (await idb(p, 'parts')).find((x) => x.id === 'P3').quantity
  const h3 = (await idb(p, 'history')).filter((h) => h.partId === 'P3').map((h) => h.reason)
  console.log('  counted:', q3, h3); check('quick count saved', q3 === 6 && h3.includes('Counted'))
  row = await swipe('O-RING'); await row.locator('.swipe-actions button:has-text("Move")').click(); await p.waitForSelector('[aria-label="Move part"]')
  console.log('  move sheet open'); await p.click('[aria-label="Move part"] button:has-text("Cancel")')
  row = await swipe('MOTOR'); await row.locator('.swipe-actions button:has-text("Label")').click(); await wait(300)
  console.log('  label →', p.url().split('#')[1]); check('label from swipe', p.url().includes('labels?ids=P4'))
  await p.goto(U + '#/parts'); await wait(400)
  // Tapping a row still opens it.
  await p.click('.list.calm .row:has-text("V-BELT")'); await wait(300); check('tap opens part', p.url().includes('#/part/P2'))

  // 4 recent first in search: open P5, then search "6205".
  await p.goto(U + '#/part/P5'); await wait(300); await p.goto(U + '#/parts'); await wait(300)
  await p.fill('.search input', '6205'); await wait(400)
  const hits = await p.$$eval('.list.calm .row-title', (e) => e.map((x) => x.textContent))
  console.log('4 search 6205:', hits); check('recent first', hits[0] === 'BALL BEARING 6205-ZZ')
  await p.fill('.search input', '6205-2RS'); await wait(400)
  const hits2 = await p.$$eval('.list.calm .row-title', (e) => e.map((x) => x.textContent))
  console.log('  exact first:', hits2[0]); check('exact Part # beats recent', hits2[0].startsWith('BALL BEARING 6205-2RS'))
  await p.fill('.search input', '')

  // 5 shelf view: machines and a shelf photo walk.
  await p.click('.calm-head button:has-text("A-01")'); await wait(400)
  console.log('5 shelf:', p.url().split('#')[1], '| used on:', await p.$$eval('.used-on', (e) => e.map((x) => x.textContent)), '| walk:', await p.textContent('.shelf-walk'))
  check('machines on shelf', (await p.textContent('.used-on')) === 'Boiler, Mixer 3')
  await p.click('.shelf-walk'); await wait(500)
  console.log('  walk:', await p.textContent('.topbar h1'), '|', await p.textContent('.title-stack span'), '| chips', await p.locator('.chips').count())
  check('walk on one shelf', (await p.textContent('.title-stack span')).startsWith('1 of 2'))

  // 6 counting a shelf: Rest looks right.
  await p.goto(U + '#/shelf/1/B-02'); await wait(400); await p.click('.shelf-count'); await wait(600)
  await p.locator('.count-row').first().locator('input').fill('9'); await p.locator('.count-row').first().locator('button.confirm').click(); await wait(400)
  // A count far off asks for a recount first; confirm the same number again.
  if (await p.locator('.count-row').first().locator('input').count()) { await p.locator('.count-row').first().locator('input').fill('9'); await p.locator('.count-row').first().locator('button.confirm').click(); await wait(400) }
  console.log('6 button:', await p.textContent('.looks-right'))
  await p.click('.looks-right'); await wait(500)
  const counts = await idb(p, 'counts')
  console.log('  counts:', counts.map((c) => `${c.partId}:${c.counted}/${c.expected}`)); check('rest counted as on record', counts.length === 2 && counts.some((c) => c.partId === 'P5' && c.counted === 7))
  check('button gone', (await p.locator('.looks-right').count()) === 0)

  // 7 auto theme by time of day.
  await p.goto(U + '#/settings'); await wait(300); await p.click('.seg button:has-text("Auto")'); await wait(200)
  const th = await p.evaluate(() => [document.documentElement.dataset.theme, new Date().getHours()])
  console.log('7 auto theme:', th, '|', await p.textContent('.theme-hint')); check('auto theme by hour', th[0] === (th[1] >= 7 && th[1] < 19 ? 'light' : 'dark'))

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
