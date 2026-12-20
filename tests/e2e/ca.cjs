// Batch Z: replaced-by links, count by the box (and loose parts from a photo), not-moved filter,
// wire amps and flange tables, copies kept on the phone (restore keeps photos), screen-reader names.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const YEAR = 365 * 864e5
;(async () => {
  const b = await chromium.launch(); const errs = []
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, isMobile: true, hasTouch: true })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U); await wait(400)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); Object.assign(s, { lastExportAt: Date.now(), lastBackupAt: Date.now(), swipeHint: true }); localStorage.setItem('inv.settings', JSON.stringify(s)); localStorage.setItem('inv.phoneCopyAt', String(Date.now())) })
  await p.evaluate((YEAR) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'runs', 'history', 'counts', 'photos'], 'readwrite')
    const mk = (id, pn, d, x = {}) => ({ id, partNumber: pn, description: d, manufacturer: 'SKF', mfrPartNumber: '', cage: '2', location: 'A-02', quantity: 5, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: Date.now() - 2 * YEAR, updatedAt: 1, ...x })
    t.objectStore('parts').put(mk('OLD', '6205-OLD', 'BEARING, BALL, OLD NUMBER'))
    t.objectStore('parts').put(mk('NEW', '100-C204', 'BEARING, BALL, NEW NUMBER', { quantity: 9, location: 'B-01' }))
    t.objectStore('parts').put(mk('ORING', 'OR-214', 'O-RING, NITRILE, 214', { quantity: 40, hasPhoto: true }))
    t.objectStore('parts').put(mk('FRESH', 'FR-1', 'FUSE, 10A', { createdAt: Date.now() - 30 * 864e5 }))
    t.objectStore('parts').put(mk('MOVED', 'MV-1', 'BELT, V, A42'))
    t.objectStore('history').put({ partId: 'MOVED', at: Date.now() - 60 * 864e5, reason: 'Adjusted', changes: [{ field: 'Quantity', from: '4', to: '5' }] })
    t.objectStore('history').put({ partId: 'OLD', at: Date.now() - 60 * 864e5, reason: 'Edited', changes: [{ field: 'Notes', from: '', to: 'changed' }] })
    t.objectStore('photos').put({ partId: 'ORING', full: new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }), thumb: new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' }) })
    t.objectStore('runs').put({ id: 'R1', cage: '2', startedAt: Date.now() })
    t.oncomplete = () => { q.result.close(); res() } } }), YEAR)
  await p.reload(); await wait(500)
  const to = async (r) => { await p.evaluate((r) => { location.hash = r }, r); await wait(600) }
  const part = (id) => p.evaluate((id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get(id); g.onsuccess = () => { q.result.close(); res(g.result) } } }), id)

  // 1 Replaced by: from the old part, pick the new one; old marked obsolete, old # added to the new part.
  await to('#/part/OLD')
  await p.click('summary:has-text("Details")'); await p.click('.replace-box button:has-text("Replaced by")')
  await p.fill('.picker input', '100-C204'); await wait(300); await p.click('.picker .row.pick')
  await p.click('[aria-label="Replaced by"] button:has-text("Save")'); await wait(400)
  const old = await part('OLD'), nw = await part('NEW')
  console.log('1 old:', old.replacedBy, old.obsolete, '| new alts:', nw.altNumbers)
  check('old points to new', old.replacedBy === 'NEW' && old.obsolete === true)
  check('old # added to new part', nw.altNumbers.includes('6205-OLD'))
  const card = await p.textContent('.replaced-card'); check('banner on old part', /Replaced by\s*100-C204/.test(card) && /9 EA on hand/.test(card))
  await p.click('.replaced-card'); await wait(400); check('banner opens new part', /#\/part\/NEW/.test(p.url()))
  check('new part lists what it replaces', /Replaces\s*6205-OLD/.test(await p.textContent('.replaces-line')))
  // Search for the old number: the old part (tagged Replaced) with the new one right under it.
  await to('#/parts'); await p.fill('.search input', '6205-OLD'); await wait(500)
  const rows = await p.$$eval('.list.calm .row', (rs) => rs.map((r) => r.textContent))
  console.log('   search old #:', rows.map((r) => r.slice(0, 40)).join(' | '))
  check('search shows both', rows.length === 2 && rows.some((r) => /OLD NUMBER.*Replaced/.test(r)) && rows.some((r) => /NEW NUMBER/.test(r)))
  // Can't replace the new part by the old one (a loop).
  await to('#/part/NEW'); await p.click('summary:has-text("Details")'); await p.click('.replace-box button:has-text("Replaced by")')
  await p.fill('.picker input', '6205-OLD'); await wait(300)
  check('loop blocked in picker', await p.$eval('.picker .row.pick', (e) => e.disabled))
  await p.click('.picker-foot button:has-text("Cancel")')
  // Remove the link again.
  await to('#/part/OLD'); await p.click('summary:has-text("Details")'); await p.click('.replace-row button:has-text("Remove")'); await wait(300)
  check('link removed', !(await part('OLD')).replacedBy && !(await p.$('.replaced-card')))

  // 2 Count by the box on a shelf count: 3 boxes × 12 + 4 loose = 40; box size remembered.
  await to('#/count/R1/loc/A-02')
  const fits = await p.$$eval('.count-row', (rs) => rs.map((r) => { const a = r.querySelector('.count-info').getBoundingClientRect(), e = r.querySelector('.count-entry')?.getBoundingClientRect(); return e ? Math.abs(a.top - e.top) < 30 && e.right <= innerWidth : true }))
  check('count row still one line', fits.every(Boolean))
  check('no box button on parts without a box size', !(await p.$('#cr-ORING .box-btn')))
  await p.click('[aria-label="Count by the box or reel"]')
  await p.click('#cr-ORING .weigh-wide')
  await p.fill('[aria-label="Full boxes"]', '3'); await p.fill('[aria-label="How many in each box"]', '12'); await p.fill('[aria-label="Loose pieces"]', '4')
  const tot = await p.textContent('.box-total'); console.log('2 box total:', tot); check('box total', tot === '40')
  await p.click('.box-sheet button[type=submit]'); await wait(400)
  check('count saved from boxes', /Matches 40/.test(await p.textContent('#cr-ORING')) && (await part('ORING')).packSize === 12)
  // Pile from a photo: 14 dark discs on white paper.
  await p.click('#cr-FRESH .weigh-wide')
  check('box size prefilled for another part is empty', (await p.inputValue('[aria-label="How many in each box"]')) === '')
  const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); const grd = g.createLinearGradient(0, 0, 800, 0); grd.addColorStop(0, '#f2f2f2'); grd.addColorStop(1, '#bdbdbd'); g.fillStyle = grd; g.fillRect(0, 0, 800, 600); g.fillStyle = '#333'
    for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(90 + (i % 4) * 190, 110 + Math.floor(i / 4) * 180, 34, 0, 7); g.fill() }
    g.beginPath(); g.arc(700, 540, 30, 0, 7); g.fill(); g.beginPath(); g.arc(640, 540, 30, 0, 7); g.fill()
    return c.toDataURL('image/png').split(',')[1] })
  const fc = p.waitForEvent('filechooser'); await p.click('.pile-btn'); await (await fc).setFiles({ name: 'pile.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })
  await p.waitForSelector('.pile-canvas'); await wait(300)
  const found = Number(await p.textContent('.pile-count strong')); console.log('   pile found:', found)
  check('pile counts 14', found === 14)
  // Tap empty paper to add one, then tap that dot to remove it again.
  const box = await p.$eval('.pile-canvas', (c) => { const r = c.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } })
  await p.mouse.click(box.x + box.w * 0.5, box.y + box.h * 0.9); await wait(100)
  const plus = Number(await p.textContent('.pile-count strong'))
  await p.mouse.click(box.x + box.w * 0.5, box.y + box.h * 0.9); await wait(100)
  const back = Number(await p.textContent('.pile-count strong'))
  console.log('   tap add/remove:', plus, back); check('tap adds and removes a dot', plus === 15 && back === 14)
  await p.click('.pile-sheet button:has-text("Use")'); await wait(200)
  check('pile fills loose', (await p.inputValue('[aria-label="Loose pieces"]')) === '14' && (await p.textContent('.box-total')) === '14')
  await p.click('.box-sheet button:has-text("Cancel")')
  await p.screenshot({ path: S + 'ca-count.png' })

  // 3 Quick count (swipe on Parts list) has the box option too: it fills the count box.
  await to('#/parts'); await p.fill('.search input', 'MV-1'); await wait(400)
  await p.dispatchEvent('.swipe-actions button:has-text("Count")', 'click'); await wait(200)
  await p.click('[aria-label="Count part"] button:has-text("By the box")')
  await p.fill('[aria-label="Full boxes"]', '2'); await p.fill('[aria-label="How many in each box"]', '6'); await p.click('.box-sheet button[type=submit]'); await wait(200)
  check('quick count filled from boxes', (await p.inputValue('.quick-count-input')) === '12')
  await p.click('[aria-label="Count part"] button:has-text("Cancel")'); await p.fill('.search input', ''); await wait(200)

  // 4 Not moved, 1 year: NEW (only its alt numbers changed) and ORING (counted, but the count matched). OLD is obsolete now,
  // MOVED changed quantity 60 days ago, FRESH was added 30 days ago.
  await p.click('.filter-btn'); await p.selectOption('[aria-label="Not moved in"]', '12'); await wait(300)
  const label = await p.textContent('.filter-sheet .btn.primary'); await p.click('.filter-sheet .btn.primary'); await wait(400)
  const stale = await p.$$eval('.list.calm .row', (rs) => rs.map((r) => r.textContent))
  console.log('4 not moved 1 year:', stale.map((r) => r.slice(0, 30)).join(' | '), '|', label)
  check('not-moved list', stale.length === 2 && stale.every((r) => /No change in 2 years/.test(r)) && stale.some((r) => /O-RING/.test(r)) && stale.some((r) => /NEW NUMBER/.test(r)))
  check('filter label', /Not moved 1 year/.test(await p.textContent('.filter-btn')))
  await p.click('.filter-btn'); await p.click('.filter-sheet button:has-text("Show all parts")'); await wait(200); await p.keyboard.press('Escape')
  await p.evaluate(() => document.querySelector('.sheet-modal')?.click()); await wait(200)

  // 5 Wire amps and flanges.
  await to('#/shop?tab=wire'); await p.fill('[aria-label="Load amps"]', '21'); await wait(200)
  const wire = await p.textContent('.wire-pick'); console.log('5 wire 21 A:', wire.replace(/\s+/g, ' ').slice(0, 120))
  check('wire pick', /10 AWG/.test(wire) && /12 AWG/.test(wire) && /27 A/.test(wire))
  await to('#/shop?tab=flange'); await p.fill('[aria-label="Bolt circle"]', '7.5'); await p.click('.chips button:has-text("8 bolts")'); await wait(200)
  const fl = await p.$$eval('.shop-result', (e) => e.map((x) => x.textContent))
  console.log('   flange 7.5 / 8 bolts:', fl.join(' | ').slice(0, 140)); check('flange id', fl.length === 1 && /4″ Class 150/.test(fl[0]) && /8 × 5\/8″ bolts/.test(fl[0]))
  await p.click('[aria-label="Bolt circle in millimetres"]'); await wait(200)
  check('flange table in mm', /191/.test(await p.textContent('.flange-table')))
  await p.click('[aria-label="Bolt circle in inches"]')

  // 6 Phone copies: save one, change things, restore: quantities back, photos kept.
  await to('#/data'); await p.click('button:has-text("Show copies")'); await wait(300)
  await p.click('button:has-text("Save a copy now")'); await wait(800)
  check('copy listed', (await p.$$('.copy-row')).length === 1)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const s = t.objectStore('parts'); const g = s.get('NEW'); g.onsuccess = () => { s.put({ ...g.result, quantity: 999 }); s.delete('FRESH') }; t.oncomplete = () => { q.result.close(); res() } } }))
  await p.click('.copy-row button:has-text("Restore")'); await wait(400)
  check('restore says photos kept', /Photos on the phone are kept/.test(await p.textContent('[aria-label="Restore backup"]')))
  await p.click('button:has-text("Replace and restore")'); await wait(1200)
  const after = { nw: await part('NEW'), fresh: await part('FRESH'), oring: await part('ORING') }
  const photo = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('photos').objectStore('photos').get('ORING'); g.onsuccess = () => { q.result.close(); res(!!g.result) } } }))
  console.log('6 after restore: NEW qty', after.nw?.quantity, '| FRESH back', !!after.fresh, '| ORING photo', photo, after.oring?.hasPhoto)
  check('restore from phone copy', after.nw?.quantity === 9 && !!after.fresh && photo && after.oring?.hasPhoto === true && after.oring?.packSize === 12)
  check('a before-restore copy was kept', (await p.$$eval('.copy-row', (r) => r.map((x) => x.textContent))).some((t) => /Before restore/.test(t)))

  // 7 Screen-reader names: count controls name their part; unit buttons say what they measure.
  await p.evaluate(() => sessionStorage.removeItem('inv.boxes'))
  await to('#/count/R1/loc/A-02')
  check('recount names the part', !!(await p.$('[aria-label="Recount OR-214"]')) && !!(await p.$('[aria-label="Undo count of OR-214"]')))
  check('confirm names the part', !!(await p.$('[aria-label="Confirm 5 for MV-1"]')))
  check('dialogs are modal', await p.evaluate(() => { document.querySelector('[aria-label="Count by the box or reel"]').click(); return new Promise((r) => setTimeout(r, 200)).then(() => document.querySelector('#cr-FRESH .weigh-wide').click()).then(() =>  new Promise((r) => setTimeout(() => r(document.querySelector('[role=dialog]')?.getAttribute('aria-modal') === 'true'), 200))) }))

  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
