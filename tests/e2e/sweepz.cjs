const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  for (const theme of ['dark']) {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 360, height: 780 }, deviceScaleFactor: 1 })
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(p.url() + ' ' + e.message)); p.on('console', (m) => m.type() === 'error' && !/XNNPACK/.test(m.text()) && errs.push(p.url() + ' console ' + m.text()))
    await p.goto(U + '#/parts'); await wait(500)
    await p.evaluate((theme) => { const s = JSON.parse(localStorage.getItem('inv.settings') ?? '{}'); s.theme = theme; s.glove = true; s.textScale = 1.25; s.countPlan = { startAt: Date.now() - 86400000 * 3, endDate: Date.now() + 86400000 * 20, cages: ['1', '2'], weekdays: [0, 1, 2, 3, 4, 5, 6] }; localStorage.setItem('inv.settings', JSON.stringify(s)) }, theme)
    await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines', 'partMachines', 'runs', 'counts', 'todos', 'vendors', 'history'], 'readwrite')
      const long = 'BEARING, BALL, DEEP GROOVE, 25MM ID X 52MM OD X 15MM W, RUBBER SEALS BOTH SIDES, C3 CLEARANCE, POLYAMIDE CAGE, HIGH TEMP GREASE'
      const descs = [long, 'OIL SEAL 25X47X7 TC', 'ROLLER CHAIN #40 10FT', 'MOTOR 5HP 184TC', 'HCS 1/2-13 X 2 GR5', 'ADAPTER -8 JIC X -8 ORB', 'V-BELT A42', 'SPROCKET 40B18 1"', 'SolenoidValveWithAVeryLongUnbrokenNameThatShouldWrapSomewhere24VDC']
      for (let i = 0; i < 60; i++) t.objectStore('parts').put({ id: 'P' + i, partNumber: i === 5 ? 'VERYLONGPARTNUMBER-1234567890-ABCDEFG' : 'PN-' + (1000 + i), description: descs[i % descs.length], manufacturer: i % 2 ? 'SKF' : 'Allen-Bradley / Rockwell Automation', mfrPartNumber: i % 3 ? '6205-2RSH/C3' : '', cage: String(1 + (i % 3)), location: i % 7 ? 'A-' + String(i % 9).padStart(2, '0') : '', quantity: i * 3, uom: 'EA', notes: i % 4 ? '' : 'Note line one\nNote line two that is long enough to wrap around the screen', whereUsed: i % 5 ? '' : 'Mixer 3', vendor: i % 2 ? 'Motion Industries' : '', vendorPn: '', leadTime: '', altNumbers: i % 6 ? '' : 'ALT-1; ALT-2', critical: i % 10 === 0, specUrl: '', hasPhoto: false, labelAt: i % 4 ? Date.now() - 1e8 : undefined, labelSig: i % 8 ? undefined : 'x', category: i % 3 ? 'Bearings' : '', pinned: i < 3, createdAt: Date.now() - i * 1e7, updatedAt: Date.now() - i * 1e6 })
      t.objectStore('machines').put({ id: 'M1', name: 'Mixer 3 — main agitator drive with a long name', area: 'Line 1, Building 2', assetNo: 'A-1234', make: 'Baldor', model: 'EM3615T', serial: 'F1234567', notes: 'Frame 184TC', createdAt: 1, updatedAt: 1 })
      t.objectStore('partMachines').put({ partId: 'P0', machineId: 'M1', qty: '2', note: 'drive end' })
      t.objectStore('runs').put({ id: 'R1', cage: '1', startedAt: Date.now() - 3600e3 }); t.objectStore('runs').put({ id: 'R0', cage: '2', startedAt: Date.now() - 86400e3 * 2, finishedAt: Date.now() - 86400e3 })
      t.objectStore('counts').put({ runId: 'R1', partId: 'P3', location: 'A-03', expected: 9, counted: 7, at: Date.now() }); t.objectStore('counts').put({ runId: 'R0', partId: 'P1', location: 'A-01', expected: 3, counted: 3, at: Date.now() - 86400e3 })
      t.objectStore('todos').put({ text: 'Put back PN-1002: found in Cage 1 · A-01, belongs in Cage 2 · B-02', done: false, partId: 'P2', createdAt: Date.now() })
      t.objectStore('vendors').put({ name: 'Motion Industries', contact: 'Sam', phone: '555-0100', email: 'x@example.com', website: 'example.com', notes: '' })
      t.objectStore('history').put({ partId: 'P0', at: Date.now(), reason: 'Moved', changes: [{ field: 'Location', from: 'A-01', to: 'A-09' }] })
      t.oncomplete = () => { q.result.close(); res() } } }))
    await p.reload(); await wait(500)
    const routes = ['', 'part/P0', 'part/P5', 'part/P8', 'part/P3', 'edit/P0', 'new', 'equipment', 'machine/M1', 'machine/M1/edit', 'machine/new', 'converter', 'findphoto', 'tidy/cat', 'tidy/desc',
      'sizes', 'sizes?q=6205-2RS', 'sizes?q=184TC', 'sizes?q=-8%20JIC', 'sizes?tab=size', 'sizes?tab=thread', 'sizes?tab=fit', 'sizes?tab=grade', 'settings', 'count', 'count/R1', 'count/R1/loc/A-03', 'count/R0/done', 'plan', 'shop', 'shop?tab=drive', 'shop?tab=hose', 'shop?tab=motor', 'shop?tab=fuse', 'shop?tab=torque', 'shelflife', 'lube', 'putaway', 'mccheck', 'tidy/loc', 'machine/M1', 'shelf/1/A-03',
      'labels', 'labels?reprint=1', 'data', 'scan', 'more', 'cleanup', 'dupes', 'photowalk', 'photocheck', 'due?days=90', 'due?crit=1', 'todo', 'vendors', 'vendor/Motion%20Industries', 'shelf/1/A-03']
    const bad = []
    for (const r of routes) {
      await p.goto(U + '#/' + r); await wait(450)
      const over = await p.evaluate(() => {
        const W = window.innerWidth
        const scrolls = (el) => { for (let e = el.parentElement; e; e = e.parentElement) { const s = getComputedStyle(e); if (/(auto|scroll|hidden)/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1) return true } return false }
        const out = []
        for (const el of document.querySelectorAll('body *')) {
          const r = el.getBoundingClientRect()
          if (r.width && r.right > W + 1 && !scrolls(el) && getComputedStyle(el).position !== 'fixed') out.push(el.tagName.toLowerCase() + '.' + [...el.classList].join('.') + ' ' + Math.round(r.right))
        }
        return { doc: document.documentElement.scrollWidth > W + 1, els: out.slice(0, 4) }
      })
      if (over.doc || over.els.length) bad.push(r + ' → ' + (over.doc ? 'PAGE SCROLLS SIDEWAYS ' : '') + over.els.join(' | '))
      if (theme === 'light' && ['part/P0', 'sizes?tab=fit', 'plan', 'count/R1/loc/A-03'].includes(r)) await p.screenshot({ path: S + 'sw-' + r.replace(/[^a-z0-9]/gi, '_') + '.png' })
    }
    console.log(theme, 'overflow:', bad.length ? '\n  ' + bad.join('\n  ') : 'none')
    console.log(theme, 'errors:', errs)
    await ctx.close()
  }
  await b.close()
})()
