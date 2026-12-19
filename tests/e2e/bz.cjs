// Batch Y UI polish: descriptions show up to two lines, shelf count has a progress bar, sideways chip
// rows fade at the edge with more, glove-mode photo buttons stay on screen, the Undo bar sits above
// whatever is docked at the bottom (tab bar, bottom search, sheets), empty screens say what to do next.
const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const D = ['BEARING, BALL, DEEP GROOVE, SEALED BOTH SIDES, 6205-2RS, 25MM X 52MM X 15MM', 'BEARING, BALL, DEEP GROOVE, SEALED BOTH SIDES, 6206-2RS, 30MM X 62MM X 16MM', 'BEARING, BALL, DEEP GROOVE, SHIELDED, 6205-ZZ, 25MM X 52MM X 15MM', 'BEARING, BALL, DEEP GROOVE, OPEN, 6305, 25MM X 62MM X 17MM']
;(async () => {
  const b = await chromium.launch(); const errs = []
  const check = (what, ok) => { if (!ok) errs.push('FAILED: ' + what) }
  for (const [tag, ex] of [['normal', {}], ['glove', { glove: true, textScale: 1.3 }]]) {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, isMobile: true, hasTouch: true })
    await ctx.route(/^(?!http:\/\/localhost:4173)/, (r) => r.abort())
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(tag + ': ' + e.message))
    await p.goto(U); await wait(400)
    await p.evaluate((ex) => { const s = JSON.parse(localStorage.getItem('inv.settings') || '{}'); Object.assign(s, { lastExportAt: Date.now(), lastBackupAt: Date.now(), swipeHint: true, searchBottom: true }, ex); localStorage.setItem('inv.settings', JSON.stringify(s)) }, ex)
    await p.evaluate((D) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'runs', 'counts', 'machines'], 'readwrite')
      t.objectStore('machines').put({ id: 'M1', name: 'Mixer 3', area: 'Bldg 2', assetNo: 'A-100', make: '', model: '', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
      D.forEach((d, i) => t.objectStore('parts').put({ id: 'Q' + i, partNumber: ['6205-2RS', '6206-2RS', '6205-ZZ', '6305'][i], description: d, manufacturer: 'SKF', mfrPartNumber: '', cage: '2', location: 'A-02', quantity: 4 + i, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1 }))
      t.objectStore('runs').put({ id: 'R1', cage: '2', startedAt: Date.now() }); t.objectStore('counts').put({ runId: 'R1', partId: 'Q0', location: 'A-02', expected: 4, counted: 4, at: Date.now() })
      t.oncomplete = () => { q.result.close(); res() } } }), D)
    await p.reload(); await wait(500)
    const to = async (r) => { await p.evaluate((r) => { location.hash = r }, r); await wait(600) }

    // 1 two-line descriptions: the size at the end of a long description is no longer the only thing cut.
    await to('#/parts')
    const lines = await p.$$eval('.row-desc', (es) => es.slice(0, 4).map((e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight) / (parseFloat(getComputedStyle(document.body).zoom) || 1))))
    console.log(tag, '1 parts list description lines:', lines.join(','))
    check(tag + ': descriptions wrap to two lines, no more', lines.length > 0 && lines.every((n) => n === 2))
    await to('#/count/R1/loc/A-02')
    const cl = await p.$$eval('.count-row .row-desc', (es) => es.map((e) => getComputedStyle(e).webkitLineClamp))
    check(tag + ': count rows clamp to two lines', cl.length === 4 && cl.every((x) => x === '2'))

    // 2 shelf progress bar: 1 of 4 counted = a quarter full, header says 1/4 without being cut off.
    const pr = await p.$eval('.shelf-progress', (e) => ({ now: e.getAttribute('aria-valuenow'), max: e.getAttribute('aria-valuemax'), frac: e.firstElementChild.getBoundingClientRect().width / e.getBoundingClientRect().width }))
    const hd = await p.$eval('.title-stack span', (e) => ({ t: e.textContent, cut: e.scrollWidth > e.clientWidth + 1 }))
    console.log(tag, '2 progress', JSON.stringify(pr), '| header', JSON.stringify(hd))
    check(tag + ': progress bar', pr.now === '1' && pr.max === '4' && Math.abs(pr.frac - 0.25) < 0.03)
    check(tag + ': header fits', hd.t === 'Cage 2 · 1/4' && !hd.cut)
    await p.screenshot({ path: S + `bz-${tag}-count.png` })

    // 3 empty shelf in a count: says how to add a part sitting there.
    await to('#/count/R1/loc/Z-99')
    const em = await p.textContent('.empty'); check(tag + ': empty count shelf hint', /Found an unlisted part/.test(em))
    check(tag + ': no progress bar on an empty shelf', !(await p.$('.shelf-progress')))
    const fb = await p.$eval('button:has-text("Found an unlisted part")', (e) => { const r = e.getBoundingClientRect(); return { fits: r.right <= innerWidth && r.left >= 0, h: r.height } })
    check(tag + ': unlisted-part button fits on one line', fb.fits && fb.h < 80)

    // 4 photo buttons on the edit page stay inside the screen.
    await to('#/edit/Q0')
    const pb = await p.$$eval('.photo-pick button', (es) => es.map((e) => Math.round(e.getBoundingClientRect().right)))
    console.log(tag, '4 photo button right edges:', pb.join(','))
    check(tag + ': photo buttons on screen', pb.length >= 2 && pb.every((r) => r <= 384))

    // 5 chip-row fade: a row that scrolls fades at the right; after scrolling to the end, at the left only.
    await to('#/sizes')
    const fade = async () => p.$eval('.tabs-chips', (e) => { const c = getComputedStyle(e); return { l: c.getPropertyValue('--fade-l').trim(), r: c.getPropertyValue('--fade-r').trim(), scrolls: e.scrollWidth > e.clientWidth } })
    const f0 = await fade()
    await p.$eval('.tabs-chips', (e) => { e.scrollLeft = e.scrollWidth }); await wait(200)
    const f1 = await fade()
    console.log(tag, '5 chip fade start', JSON.stringify(f0), 'end', JSON.stringify(f1))
    check(tag + ': chip fade follows the scroll', f0.scrolls && f0.l === '0px' && parseFloat(f0.r) > 20 && parseFloat(f1.l) > 20 && f1.r === '0px')

    // 6 Undo bar: above the bottom search and the tab bar on Home, even when shown on the part page first.
    await to('#/part/Q1'); await p.click('button[aria-label="Increase"]'); await wait(200)
    check(tag + ': toast on the part page', !!(await p.$('.toast')))
    await p.evaluate(() => { location.hash = '#/' })
    await wait(400)
    const tb = await p.evaluate(() => { const t = document.querySelector('.toast'), s = document.querySelector('.home-search-wrap'), tab = document.querySelector('.tabbar'); return t && { toast: t.getBoundingClientRect().bottom, search: s ? s.getBoundingClientRect().top : 9999, tab: tab.getBoundingClientRect().top, top: t.getBoundingClientRect().top } })
    console.log(tag, '6 toast', JSON.stringify(tb))
    check(tag + ': toast shown', !!tb)
    if (tb) check(tag + ': toast above bottom search and tab bar, still on screen', tb.toast <= tb.search && tb.toast <= tb.tab && tb.top > 300)
    await p.screenshot({ path: S + `bz-${tag}-toast.png` })

    // 7 empty screens with a next step.
    await to('#/part/NOPE'); check(tag + ': missing part offers Trash', !!(await p.$('.empty button:has-text("Open Trash")')))
    await p.click('.empty button:has-text("Open Trash")'); await wait(300); check(tag + ': Open Trash goes there', /#\/trash/.test(p.url()))
    await to('#/equipment'); await p.fill('input[type="search"]', 'zzqq'); await wait(400)
    check(tag + ': equipment no-match hint', /asset #/.test(await p.textContent('.empty')))
    await to('#/inbox'); check(tag + ': inbox hint', /camera app/.test(await p.textContent('.empty')))
    await to('#/shelf/2/Z-99'); check(tag + ': empty shelf hint', /Tap Move parts here/.test(await p.textContent('.screen')))
    await to('#/shelf/9/Z-99'); check(tag + ': unknown cage has no Move hint', !/Tap Move parts here/.test(await p.textContent('.screen')))
    await ctx.close()
  }
  console.log('errors:', JSON.stringify(errs))
  await b.close()
})()
