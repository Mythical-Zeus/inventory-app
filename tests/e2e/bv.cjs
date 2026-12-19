// Batch V: one job per colour, normal case, + Photo chip, Undo on − / +, counted-ago line, Needs you without zeros,
// Continue count on Home, empty cages hidden, beep and buzz, Offline tag.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 } })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  // Count buzzes and beeps.
  await ctx.addInitScript(() => {
    window.__buzz = []; navigator.vibrate = (p) => { window.__buzz.push(JSON.stringify(p)); return true }
    window.__beeps = 0; const A = window.AudioContext; window.AudioContext = class extends A { createOscillator() { window.__beeps++; return super.createOscillator() } }
  })
  const p = await ctx.newPage(); const errs = []
  p.on('pageerror', (e) => errs.push(e.message))
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  await p.goto(U); await wait(500)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); s.lastExportAt = Date.now(); localStorage.setItem('inv.settings', JSON.stringify(s)) })
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite')
    const mk = (id, pn, desc, cage, loc, qty, extra = {}) => t.objectStore('parts').put({ id, partNumber: pn, description: desc, manufacturer: '', mfrPartNumber: '', cage, location: loc, quantity: qty, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, ...extra })
    mk('P1', '6205-2RS', 'BEARING, BALL 6205-2RS SEALED', '1', 'A-01', 12, { critical: true })
    mk('P2', 'A42', 'BELT, V A42', '1', 'A-01', 0)
    mk('P3', 'M5', 'MOTOR 5HP 184TC', '2', 'B-01', 1)
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(700)

  // 1 Needs you: critical due shows in amber; no to-do row at 0; empty cage 3 hidden on Count.
  const needs = await p.$$eval('.home-needs .row', (r) => r.map((x) => x.innerText.replace(/\n/g, ' | ')))
  console.log('1 needs:', needs); check('no zero to-do row', !needs.some((n) => n.startsWith('Open to-dos')))
  const amber = await p.$eval('.need-num.crit', (e) => getComputedStyle(e).color)
  console.log('  critical colour:', amber); check('critical is amber', amber === 'rgb(245, 158, 11)')
  await p.goto(U + '#/count'); await wait(400)
  const cages = await p.$$eval('.cage-card .cage-title', (c) => c.map((x) => x.textContent))
  console.log('  cages:', cages); check('empty cage hidden', cages.join() === 'Cage 1,Cage 2')

  // 2 Continue count on Home; counting beeps and buzzes; then all caught up once nothing is due.
  await p.click('.cage-card:has-text("Cage 1") button:has-text("Start count")'); await wait(500)
  await p.goto(U); await wait(500)
  const cont = await p.$eval('.continue-row', (e) => e.innerText.replace(/\n/g, ' | ')).catch(() => 'none')
  console.log('2 continue:', cont); check('continue row', cont.startsWith('Continue count · Cage 1') && cont.includes('0 of 2 counted'))
  await p.click('.continue-row'); await wait(400); check('continue opens the count', (await p.evaluate(() => location.hash)).startsWith('#/count/'))
  await p.goto(U + '#/due?crit=1&days=30'); await wait(500)
  await p.fill('.count-entry input', '12'); await p.press('.count-entry input', 'Enter'); await wait(500)
  const fb = await p.evaluate(() => [window.__buzz, window.__beeps])
  console.log('  feedback:', JSON.stringify(fb)); check('buzz + beep on count', fb[0].length === 1 && fb[1] === 1)
  await p.goto(U); await wait(500)
  console.log('  after count:', await p.$eval('.continue-row .row-sub', (e) => e.textContent))
  // Beep and buzz off: nothing.
  await p.goto(U + '#/settings'); await p.click('[aria-label="Beep and buzz"]'); await wait(200)
  await p.goto(U + '#/due?crit=1&days=0'); await wait(300)
  await p.evaluate(() => { window.__buzz = []; window.__beeps = 0 })
  await p.goto(U + '#/part/P2'); await wait(400)

  // 3 part page: + Photo chip and no gallery box; counted-ago line; Undo after − / + puts the start back.
  check('no photo box', (await p.locator('.gallery').count()) === 0)
  check('photo chip', (await p.locator('.photo-chip').count()) === 1)
  console.log('3 last count P2:', await p.textContent('.last-count')); check('never counted', (await p.textContent('.last-count')) === 'Never counted')
  await p.click('[aria-label="Increase"]'); await wait(250); await p.click('[aria-label="Increase"]'); await wait(250); await p.click('[aria-label="Increase"]'); await wait(300)
  const t = await p.textContent('.toast'); console.log('  toast:', t); check('burst toast', t.includes('Quantity 3 (+3)'))
  await p.click('.toast button'); await wait(500)
  console.log('  after undo:', await p.textContent('.qty-big strong')); check('undo back to start', (await p.textContent('.qty-big strong')) === '0')
  check('no beep with feedback off', (await p.evaluate(() => window.__beeps)) === 0)
  await p.goto(U + '#/part/P1'); await wait(400)
  console.log('  last count P1:', await p.textContent('.last-count')); check('counted today', (await p.textContent('.last-count')) === 'Counted today')
  const badge = await p.$eval('.crit-badge', (e) => [getComputedStyle(e).color, getComputedStyle(e).backgroundColor])
  console.log('  badge:', badge); check('critical badge amber outline', badge[0] === 'rgb(245, 158, 11)' && badge[1] === 'rgba(0, 0, 0, 0)')
  await p.screenshot({ path: S + 'v3-part.png', fullPage: true })

  // 4 normal case: off by default; on, rows and the part page read normally.
  await p.goto(U + '#/parts'); await wait(400)
  check('caps by default', (await p.$$eval('.list.calm .row-title', (r) => r.map((x) => x.textContent))).includes('BELT, V A42'))
  await p.goto(U + '#/settings'); await p.click('[aria-label="Normal case"]'); await wait(200)
  await p.goto(U + '#/parts'); await wait(400)
  const rows = await p.$$eval('.list.calm .row-title', (r) => r.map((x) => x.textContent))
  console.log('4 normal case:', rows); check('normal case rows', rows.includes('Bearing, ball 6205-2RS sealed') && rows.includes('Belt, V A42'))
  await p.goto(U + '#/part/P3'); await wait(300); check('normal case title', (await p.textContent('.hero-desc')) === 'Motor 5HP 184TC')
  const stored = await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get('P3'); g.onsuccess = () => { r(g.result.description); q.result.close() } } }))
  check('data unchanged', stored === 'MOTOR 5HP 184TC')

  // 5 quieter blue: shortcut icons and the shelf link are not blue; the open tab is.
  await p.goto(U); await wait(400)
  const tileIcon = await p.$eval('.home-tile svg', (e) => getComputedStyle(e).color)
  const tab = await p.$eval('.tabbar button.on', (e) => getComputedStyle(e).color)
  console.log('5 tile icon:', tileIcon, '| tab:', tab); check('tile icon grey', tileIcon !== tab)
  await p.goto(U + '#/part/P1'); await wait(300)
  check('shelf link not blue', (await p.$eval('.loc-link', (e) => getComputedStyle(e).color)) !== tab)

  // 6 Offline tag on Home and Parts when the connection drops.
  await p.goto(U); await wait(300); check('no tag online', (await p.locator('.offline-tag').count()) === 0)
  await ctx.setOffline(true); await wait(300)
  check('offline tag', (await p.locator('.offline-tag').count()) === 1)
  await p.click('.tabbar button:has-text("Parts")'); await wait(300); check('offline tag on Parts', (await p.locator('.offline-tag').count()) === 1)
  await ctx.setOffline(false); await wait(300); check('tag gone', (await p.locator('.offline-tag').count()) === 0)

  // 7 caught up: finish the open count, nothing due -> one calm line.
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['runs'], 'readwrite'); const s = t.objectStore('runs'); const g = s.getAll(); g.onsuccess = () => { for (const r of g.result) s.put({ ...r, finishedAt: Date.now() }) }; t.oncomplete = () => { q.result.close(); res() } } }))
  await p.goto(U); await p.reload(); await wait(600)
  const caught = await p.$$eval('.home-needs li', (l) => l.map((x) => x.innerText))
  console.log('7 needs:', caught); check('all caught up', caught.join() === 'All caught up')
  await p.screenshot({ path: S + 'v7-home.png' })

  console.log('errors:', errs); await b.close()
})()
