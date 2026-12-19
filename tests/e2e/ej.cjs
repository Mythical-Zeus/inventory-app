const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const titles = (p, sel = '.list .row-title') => p.locator(sel).allInnerTexts()
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 })
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => m.type() === 'error' && errs.push('console ' + m.text()))
  await p.goto(U + '#/parts'); await wait(600)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines'], 'readwrite')
    const mk = (id, pn, desc, mfr = '', mpn = '') => t.objectStore('parts').put({ id, partNumber: pn, description: desc, manufacturer: mfr, mfrPartNumber: mpn, cage: '1', location: 'A-01', quantity: 2, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    mk('B1', 'BRG-A', 'BEARING BALL', 'SKF', '6205-2RSH'); mk('B2', 'BRG-B', 'BEARING', 'NTN', '6205LLU'); mk('B3', 'BRG-C', 'BEARING SHIELDED', 'NSK', '6205ZZ'); mk('B4', 'BRG-D', 'BEARING', '', '6205-2RS C3')
    mk('S1', 'SEAL-1', 'OIL SEAL 25X47X7 TC'); mk('S2', 'SEAL-2', 'SEAL 1.125 X 1.750 X .250 CRW1'); mk('U1', 'INS-1', 'BEARING INSERT', 'SEALMASTER', 'UC206-18')
    mk('C1', 'CH-40', 'ROLLER CHAIN #40 10FT'); mk('C2', 'SP-1', 'SPROCKET 40B18 1"'); mk('M1', 'MTR-1', 'MOTOR 5HP 184TC 1800RPM', 'BALDOR')
    mk('F1', 'HCS-1', 'HCS 1/2-13 X 2 GR5'); mk('F2', 'ADP-1', 'ADAPTER -8 JIC X -8 ORB'); mk('O1', 'OR-1', 'O-RING 25 X 2 VITON'); mk('BT', 'BELT-1', 'V-BELT A42', 'GATES')
    t.objectStore('machines').put({ id: 'MC1', name: 'Mixer 3', area: 'Line 1', assetNo: '', make: 'Baldor', model: 'EM3615T', serial: '', notes: 'Frame 184TC, 5 HP', createdAt: 1, updatedAt: 1 })
    t.oncomplete = () => { q.result.close(); res() } } }))

  // 1 lookup: exact vs near
  await p.goto(U + '#/sizes?q=6205-2RS'); await wait(500)
  console.log('1 headings:', await p.locator('.section-title').allInnerTexts())
  console.log('   lists:', JSON.stringify(await p.$$eval('.list', (ls) => ls.map((l) => [...l.querySelectorAll('.row-title')].map((x) => x.textContent)))))
  console.log('   also sold as:', (await p.locator('.field-row:has-text("Also sold as")').innerText()).replace(/\n/g, ' '))
  await p.screenshot({ path: S + 'j1-lookup.png', fullPage: true })
  // 2 typed dimension
  await p.fill('[aria-label="Size or part number"]', 'bore 25'); await wait(300)
  console.log('2 bore 25:', await p.locator('.section-title').allInnerTexts(), await titles(p), '| key', await p.locator('.card .field-row').allInnerTexts())
  // 3 By size: shaft 1-1/8 in
  await p.click('[role=tab]:has-text("By size")'); await p.fill('[aria-label="Shaft / bore"]', '1-1/8'); await wait(300)
  console.log('3 shaft 1-1/8:', await titles(p), '| key', (await p.locator('.card .field-row').allInnerTexts()).join(' / '))
  await p.screenshot({ path: S + 'j2-bysize.png', fullPage: true })
  await p.click('.chip:has-text("Belt length")'); await p.fill('[aria-label="Belt length"]', '42'); await p.click('.dim-entry .seg button:has-text("in")'); await wait(300)
  console.log('   belt 42in:', await titles(p))
  await p.click('.chip:has-text("O-ring ID")'); await p.fill('[aria-label="O-ring ID"]', '25'); await p.click('.dim-entry .seg button:has-text("mm")'); await wait(300)
  console.log('   oring 25mm:', await titles(p), await p.locator('.section-title').allInnerTexts())
  // 4 thread ID
  await p.click('[role=tab]:has-text("Thread ID")'); await p.fill('[aria-label="Thread outside diameter"]', '14.2'); await p.fill('[aria-label="Threads per inch"]', '18'); await wait(300)
  console.log('4 thread 14.2/18:', await titles(p))
  await p.screenshot({ path: S + 'j3-thread.png', fullPage: true })
  await p.click('.list .row:has-text("9/16-18 UNF")'); await wait(300)
  console.log('   picked →', await p.locator('.size-title').innerText(), '| tab', await p.locator('[role=tab][aria-selected=true]').innerText())
  await p.click('[role=tab]:has-text("Thread ID")'); await p.fill('[aria-label="Thread outside diameter"]', '0.83'); await p.click('.dim-entry .seg button:has-text("in") >> nth=0'); await p.fill('[aria-label="Threads per inch"]', '14'); await wait(300)
  console.log('   0.83in/14:', await titles(p), await p.locator('.pad:has-text("NPT and BSP")').count())
  // 5 fittings
  await p.click('[role=tab]:has-text("Fittings")'); await wait(200)
  console.log('5 fitting rows:', await p.locator('.fit-table >> nth=0').locator('tbody tr').count())
  await p.screenshot({ path: S + 'j4-fittings.png', fullPage: true })
  await p.click('.fit-table button:has-text("3/4-16") >> nth=0'); await wait(200)
  console.log('   -8 →', await p.locator('.size-title').innerText(), '|', await titles(p))
  await p.click('[role=tab]:has-text("Bolt grades")'); console.log('6 grades:', await p.locator('.grade-card').count())
  await p.screenshot({ path: S + 'j5-grades.png' })
  // 7 part pages
  for (const id of ['C1', 'C2', 'S2', 'M1', 'F1', 'F2', 'O1']) {
    await p.goto(U + '#/part/' + id); await wait(250)
    const t = await p.locator('.size-line').count() ? (await p.locator('.size-line').innerText()).replace(/\n/g, ' | ') : '—'
    console.log('7', id, t)
  }
  await p.goto(U + '#/part/M1'); await wait(250); await p.screenshot({ path: S + 'j6-motorpart.png' })
  // 8 machine frame
  await p.goto(U + '#/machine/MC1'); await wait(300)
  console.log('8 frame line:', (await p.locator('.frame-line').innerText()).replace(/\n/g, ' | '))
  await p.screenshot({ path: S + 'j7-machine.png' })
  await p.click('.frame-line'); await wait(400)
  console.log('   →', await p.evaluate(() => location.hash), await p.locator('.section-title').allInnerTexts(), await titles(p))
  // 9 tidy categories guesses
  await p.goto(U + '#/tidy/cat'); await wait(600)
  console.log('9 tidy:', (await p.locator('.list').first().innerText()).replace(/\n/g, ' | ').slice(0, 900))
  console.log('errors:', errs)
  await b.close()
})()
