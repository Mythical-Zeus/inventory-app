// Reliability: Drive sync around restoring a backup and a new (empty) phone. Made-up parts only.
const { chromium } = require('playwright')
const path = require('path')
const mockGoogle = require('./gdrive-mock.cjs')
const { U, wait, toText, many, seed, getAll, edit, status, fresh } = require('./rt-drive-lib.cjs')

;(async () => {
  const b = await chromium.launch()
  const errs = []
  const scenario = async (name, fn) => { try { await fn() } catch (e) { errs.push(`${name}: threw ${e.message.split('\n')[0]}`) } }

  // 1 Backup, then a new part and an edit (synced), then "Restore from backup" while Drive is connected, then sync.
  //   The restore screen says it "replaces everything". What does the next sync do with the newer part and the edit?
  await scenario('restore while connected', async () => {
    const { ctx, p, d, sync } = await fresh(b, many(4), errs)
    await wait(2500)
    const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Make backup")')])
    const zip = path.join(__dirname, '..', '.work', 'rt-drive3-backup.zip'); await dl.saveAs(zip); await wait(500)
    await seed(p, [{ id: 'NEWAFTER', partNumber: 'PN-NEW', description: 'Added after the backup' }])
    await edit(p, 'RT1', { description: 'Edited after the backup' })
    await sync()
    console.log('1 before restore:', await status(p), '| Drive has PN-NEW:', !!d.row('NEWAFTER'), '| Drive RT1', d.row('RT1')[2])
    await p.setInputFiles('input[type=file][accept^=".zip"]', zip); await wait(800)
    await p.click('button:has-text("Replace and restore")'); await wait(2000)
    const right = await getAll(p, 'parts')
    console.log('  right after restore: phone parts', right.length, '| has PN-NEW:', right.some((x) => x.id === 'NEWAFTER'))
    await p.goto(U + '#/data'); await wait(500)
    await sync()
    const after = await getAll(p, 'parts')
    const st = await status(p)
    console.log('  next sync:', st, '| phone parts', after.length, '| PN-NEW back on phone:', after.some((x) => x.id === 'NEWAFTER'), '| RT1 on phone', after.find((x) => x.id === 'RT1')?.description, '| Drive RT1', d.row('RT1')?.[2])
    if (/pick/i.test(st)) {
      await p.goto(U + '#/sync'); await wait(600)
      const cards = (await p.locator('.conflict .conflict-head strong').allInnerTexts()).join(',')
      await p.click('button:has-text("All: this phone")'); await p.click('button:has-text("Apply and sync")'); await wait(2000)
      const fin = await getAll(p, 'parts')
      console.log('  asked about:', cards, '| after "All: this phone": phone parts', fin.length, '| PN-NEW on phone:', fin.some((x) => x.id === 'NEWAFTER'), '| on Drive:', !!d.row('NEWAFTER'), '| Drive RT1', d.row('RT1')?.[2])
      // Design question, not counted as a failure: the restore "replaces everything", yet a part added after the backup returns from Drive without being asked about.
    }
    await ctx.close()
  })

  // 2 A new phone (empty) connects to a Drive that already has the CSV: everything comes down, nothing is lost on Drive.
  await scenario('new phone', async () => {
    const { ctx: c1, d } = await fresh(b, many(25), errs)
    const content = toText(d.rows()); await c1.close()
    const ctx = await b.newContext({ viewport: { width: 384, height: 832 }, serviceWorkers: 'block' })
    const g = await mockGoogle(ctx)
    g.files.set('FD', { id: 'FD', n: 0, name: 'Inventory App', mime: 'folder', modifiedTime: '2025-12-01T00:00:00.000Z' })
    g.files.set('FC', { id: 'FC', n: 0, name: 'parts_master.csv', mime: 'csv', parents: ['FD'], content, modifiedTime: '2025-12-01T00:00:01.000Z' })
    const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('dialog', (x) => x.accept())
    await p.goto(U + '#/data'); await wait(700)
    await p.click('button:has-text("Connect Google Drive")'); await wait(2000)
    const parts = await getAll(p, 'parts')
    console.log('2 empty phone connects to existing CSV:', await status(p), '| phone parts', parts.length, '| Drive rows', g.csv().content.split('\r\n').filter(Boolean).length - 1, '| IDs kept', parts.every((x) => /^RT\d+$/.test(x.id)))
    if (parts.length !== 25) errs.push('new phone: got ' + parts.length + ' parts')
    await ctx.close()
  })

  console.log('errors:', errs)
  await b.close()
})()
