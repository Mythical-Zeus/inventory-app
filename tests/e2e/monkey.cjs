const { chromium } = require('playwright')
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const ROUTES = ['', 'count', 'equipment', 'more', 'cleanup', 'dupes', 'labels', 'todo', 'vendors', 'sizes', 'sizes?tab=size', 'sizes?tab=thread', 'shop', 'shop?tab=drive', 'shop?tab=hose', 'shop?tab=motor', 'shop?tab=fuse', 'shop?tab=torque', 'shelflife', 'lube', 'putaway', 'mccheck', 'tidy/loc', 'plan', 'due', 'converter', 'settings', 'data', 'part/P1', 'part/P2', 'edit/P1', 'new', 'machine/M1', 'machine/M1/edit', 'shelf/1/A-01', 'tidy/cat', 'tidy/desc', 'photocheck']
;(async () => {
  const seed = Number(process.argv[2] ?? 1)
  let s = seed; const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648)
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 780 } })
  await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
  const p = await ctx.newPage(); const errs = []
  p.on('pageerror', (e) => errs.push(e.message + ' @ ' + p.url()))
  p.on('console', (m) => m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text()) && errs.push('console ' + m.text() + ' @ ' + p.url()))
  p.on('dialog', (d) => d.accept().catch(() => {}))
  ctx.on('page', (np) => { if (np !== p) np.close().catch(() => {}) })
  await p.goto(U); await wait(500)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines', 'partMachines', 'runs', 'todos', 'vendors', 'lube'], 'readwrite')
    const D = ['BEARING, BALL, 6205-2RS', 'BELT, V, A42', 'O-RING -214 BUNA', 'ELBOW 1/2" NPT', 'SEAL 25X47X7 TC', 'MOTOR 184TC 5HP', 'GREASE EP2', 'HOSE -8 100R2AT', '', 'X'.repeat(80)]
    for (let i = 1; i <= 40; i++) t.objectStore('parts').put({ id: 'P' + i, partNumber: i % 9 === 0 ? '' : 'PN-' + i, description: D[i % D.length], manufacturer: i % 3 ? 'SKF' : '', mfrPartNumber: i % 4 ? '' : 'M' + i, cage: String((i % 3) + 1), location: i % 7 === 0 ? '' : 'A-0' + (i % 5), quantity: i % 6, uom: 'EA', notes: '', whereUsed: '', vendor: i % 2 ? 'Grainger' : '', vendorPn: '', leadTime: '', altNumbers: i % 5 ? '' : 'ALT-' + i, critical: i % 8 === 0, specUrl: '', hasPhoto: false, category: i % 2 ? 'Bearings' : '', useBy: i % 6 === 0 ? '2026-01-01' : undefined, shopStock: i % 10 === 0, obsolete: i === 39, createdAt: 1, updatedAt: 1 })
    t.objectStore('machines').put({ id: 'M1', name: 'Mixer 1', area: 'Bldg 2', assetNo: 'A1', make: '', model: 'Frame 184TC', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    for (let i = 1; i <= 5; i++) t.objectStore('partMachines').put({ partId: 'P' + i, machineId: 'M1', qty: '2', note: '' })
    t.objectStore('runs').put({ id: 'R1', cage: '1', startedAt: Date.now() - 86400000 })
    t.objectStore('todos').put({ text: 'Check P1', done: false, partId: 'P1', createdAt: 1 })
    t.objectStore('lube').put({ machineId: 'M1', point: 'Gearbox', lubricant: 'EP2', amount: '', interval: '', notes: '', createdAt: 1 })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(500)
  const steps = Number(process.argv[3] ?? 300)
  for (let i = 0; i < steps; i++) {
    if (i % 25 === 0 || !p.url().startsWith(U)) { await p.goto(U + '#/' + ROUTES[Math.floor(rnd() * ROUTES.length)]).catch(() => {}); await wait(250) }
    const els = await p.$$('button:not([disabled]):visible, [role=tab]:visible, .chip:visible, input[type=text]:visible, input[type=search]:visible, input:not([type]):visible, select:visible')
    if (!els.length) continue
    const el = els[Math.floor(rnd() * els.length)]
    const tag = await el.evaluate((e) => e.tagName + ':' + (e.getAttribute('type') ?? '')).catch(() => '')
    const label = await el.evaluate((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 30)).catch(() => '')
    if (/install|share|camera|photo|scan|nfc|tag|mic|voice|print|pdf|fingerprint|lock|download|backup|export|send/i.test(label)) continue
    try {
      if (tag.startsWith('INPUT')) await el.fill(['6205', '1/2', '25', '-8', 'abc', '0', '999999', '3/8-16', ''][Math.floor(rnd() * 9)], { timeout: 1000 })
      else if (tag.startsWith('SELECT')) { const n = await el.evaluate((e) => e.options.length); if (n) await el.selectOption({ index: Math.floor(rnd() * n) }, { timeout: 1000 }) }
      else await el.click({ timeout: 1000 })
    } catch {}
    await wait(60)
  }
  console.log(`seed ${seed}: ${steps} steps, errors:`, JSON.stringify([...new Set(errs)].slice(0, 10)))
  await b.close()
})()
