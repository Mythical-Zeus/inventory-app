// Batch S: Drive status dot, "From the PC" list, MC export copy in Drive, count review before MC, backup to Drive.
const { chromium } = require('playwright')
const mockGoogle = require('./gdrive-mock.cjs')
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const rows = (text) => text.replace(/^\ufeff/, '').split('\r\n').filter(Boolean).map((l) => l.split(','))
const toText = (rs) => '\ufeff' + rs.map((r) => r.join(',')).join('\r\n') + '\r\n'
// An edit as the app makes it: the record, the "changed" stamp and the event.
const edit = (p, id, desc) => p.evaluate(([id, desc]) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const st = t.objectStore('parts'); st.get(id).onsuccess = (e) => st.put({ ...e.target.result, description: desc, updatedAt: Date.now() }); t.oncomplete = () => { q.result.close(); localStorage.setItem('inv.localChangeAt', String(Date.now())); window.dispatchEvent(new Event('inv-part-changed')); res() } } }), [id, desc])
const dot = (p) => p.locator('.tabbar .tab-dot').getAttribute('class').catch(() => 'none')
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 384, height: 832 }, serviceWorkers: 'block', acceptDownloads: true })
  const g = await mockGoogle(ctx)
  const p = await ctx.newPage(); p.setDefaultTimeout(8000)
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept())
  await p.goto(U + '#/parts'); await wait(600)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'runs', 'counts'], 'readwrite'); const st = t.objectStore('parts')
    const base = { manufacturer: '', mfrPartNumber: '', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, uom: 'EA', cage: '1', category: '', location: 'S1', quantity: 10 }
    for (const [id, d] of [['AAA', 'Alpha'], ['BBB', 'Bravo'], ['CCC', 'Charlie'], ['DDD', 'Delta']]) st.put({ ...base, id, partNumber: id[0] + '-1', description: d })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') ?? '{}'); localStorage.setItem('inv.settings', JSON.stringify({ ...s, mcStockrooms: { '1': 'MAIN' } })) })

  // 1 no dot before Drive is connected; green after; amber after an edit; back to green after the sync
  await p.goto(U + '#/parts'); await p.reload(); await wait(700)
  console.log('dot before connect:', await dot(p))
  await p.goto(U + '#/data'); await wait(500)
  await p.click('button:has-text("Connect Google Drive")'); await wait(1500)
  await p.goto(U + '#/more'); await wait(400)
  console.log('dot in sync:', await dot(p), '| More row:', await p.locator('button.row:has-text("Import & export") .row-sub').innerText(), '| tab label:', await p.locator('.tabbar button').last().getAttribute('aria-label'))
  await edit(p, 'AAA', 'Alpha phone'); await wait(800)
  console.log('dot after edit:', await dot(p), '|', await p.locator('button.row:has-text("Import & export") .row-sub').innerText())
  await p.goto(U + '#/data'); await p.click('button:has-text("Sync now")'); await wait(1500)
  await p.goto(U + '#/more'); await wait(300)
  console.log('dot after sync:', await dot(p))
  if ((await dot(p)) !== 'tab-dot ok') errs.push('dot not green after sync')

  // 2 the PC changes a description and deletes a row: "From the PC" lists both
  let r = rows(g.csv().content); r.find((x) => x[0] === 'BBB')[2] = 'Bravo PC'; r = r.filter((x) => x[0] !== 'DDD'); g.pcSave(toText(r))
  await p.goto(U + '#/data'); await p.click('button:has-text("Sync now")'); await wait(1500)
  await p.click('button:has-text("What came from the PC")'); await wait(500)
  const items = await p.locator('.from-pc .row').allInnerTexts()
  console.log('from PC:', await p.locator('.from-pc h2').first().innerText(), '|', items.map((t) => t.replace(/\n/g, ' ')).join(' / '))
  if (!items.some((t) => /Bravo PC[\s\S]*Description/.test(t)) || !items.some((t) => /Removed/.test(t))) errs.push('from-PC list wrong')
  await p.click('.from-pc .row:has-text("Bravo PC")'); await wait(400)
  console.log('opens part:', p.url().split('#')[1])

  // 3 a big count difference is shown before the MC file; then the file is also copied to Drive
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['runs', 'counts'], 'readwrite')
    t.objectStore('runs').put({ id: 'RS', cage: '1', startedAt: Date.now() - 5000 })
    t.objectStore('counts').put({ runId: 'RS', partId: 'CCC', location: 'S1', expected: 10, counted: 3, at: Date.now() - 4000 })
    t.objectStore('counts').put({ runId: 'RS', partId: 'CCC', location: 'S1', expected: 3, counted: 2, at: Date.now() - 3000 })
    t.objectStore('counts').put({ runId: 'RS', partId: 'AAA', location: 'S1', expected: 10, counted: 10, at: Date.now() - 2000 })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.goto(U + '#/data'); await wait(500)
  await p.click('button:has-text("Export MC file")'); await wait(600)
  const dlg = p.locator('[aria-label="Check big count differences"]')
  console.log('review shown:', await dlg.count(), '|', (await dlg.locator('.row').allInnerTexts()).map((t) => t.replace(/\n/g, ' ')).join(' / '))
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("They’re right: export")')])
  await wait(1500)
  const mcUp = g.uploads.find((u) => /^MC_Inventory_/.test(u.name))
  console.log('downloaded:', dl.suggestedFilename(), '| in Drive:', mcUp?.name, '| folder files:', g.inFolder('MC exports').length, '| msg:', await p.locator('.ok-note').innerText())
  if (!mcUp || !/Copy in Drive/.test(await p.locator('.ok-note').innerText())) errs.push('MC copy not in Drive')
  // next export: nothing new since, so no review
  await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Export MC file")')]); await wait(1200)
  console.log('second export review:', await dlg.count())

  // 4 backup now, five times: the newest 4 are kept in Backups
  // 4 back up now: with five older backups already in Drive, the newest 4 are kept (older ones binned, not deleted)
  await p.click('button:has-text("Back up to Drive now")'); await p.waitForSelector('.ok-note:has-text("Backup saved to Drive")')
  const folderId = g.inFolder('Backups')[0].parents[0]
  for (let i = 1; i <= 5; i++) g.files.set('OLD' + i, { id: 'OLD' + i, n: -i, name: `parts-backup_old${i}.zip`, mime: 'bin', parents: [folderId], content: '', modifiedTime: '2025-01-0' + i + 'T00:00:00Z' })
  await p.click('button:has-text("Back up to Drive now")'); await p.waitForSelector('.ok-note:has-text("Backup saved to Drive")'); await wait(500)
  const kept = g.inFolder('Backups').map((f) => f.name).sort()
  const binned = [...g.files.values()].filter((f) => f.trashed).map((f) => f.name).sort()
  console.log('backups kept:', kept.join(' '), '| binned:', binned.join(' '), '| msg:', await p.locator('.ok-note').innerText())
  if (kept.length !== 4 || binned.join() !== 'parts-backup_old4.zip,parts-backup_old5.zip') errs.push('expected the newest 4 kept and the 2 oldest binned')

  // 5 weekly: switched on and a week since the last, it backs up by itself after the app opens
  await p.click('[aria-label="Weekly backup to Drive"]')
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); s.driveBackupAt = Date.now() - 8 * 864e5; localStorage.setItem('inv.settings', JSON.stringify(s)) })
  const before = g.uploads.length
  await p.reload(); await wait(6000)
  const auto = g.uploads.slice(before).filter((u) => /^parts-backup_/.test(u.name)).length
  const toastText = await p.locator('.toast').allInnerTexts().catch(() => [])
  console.log('weekly auto backup:', auto, '| toast:', toastText.join(' ').slice(0, 90))
  if (auto !== 1) errs.push('weekly backup did not run once')
  await p.reload(); await wait(5000)
  console.log('not again within the week:', g.uploads.slice(before).filter((u) => /^parts-backup_/.test(u.name)).length)
  console.log('errors:', errs); await b.close()
})()
