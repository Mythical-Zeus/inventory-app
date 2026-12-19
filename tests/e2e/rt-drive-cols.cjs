// Drive sync: the user's own CSV columns are kept (the PC owns their values), and an emptied file always asks first.
// Made-up parts only.
const { chromium } = require('playwright')
const { U, wait, toText, many, getAll, edit, status, fresh } = require('./rt-drive-lib.cjs')

;(async () => {
  const b = await chromium.launch()
  const errs = []
  const scenario = async (name, fn) => { try { await fn() } catch (e) { errs.push(`${name}: threw ${e.message.split('\n')[0]}`) } }

  // 1 The PC adds its own column ("Bin Notes") between two of the app's and fills it.
  await scenario('extra column', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); r.forEach((x, i) => x.splice(3, 0, i ? 'pc note ' + (i - 1) : 'Bin Notes')); g.pcSave(toText(r))
    await sync()
    const parts = await getAll(p, 'parts')
    const got = parts.find((x) => x.id === 'RT1')?.extra?.['Bin Notes']
    console.log('1 after PC adds column:', await status(p), '| phone RT1 Bin Notes =', got, '| Drive header ends', d.header().slice(-2).join(','))
    if (got !== 'pc note 1') errs.push('extra column: values not kept on the phone')
    // shown on the part page
    await p.goto(U + '#/part/RT1'); await wait(500); await p.click('.part-details summary').catch(() => {})
    const shown = (await p.locator('body').innerText()).includes('pc note 1')
    console.log('  shown on part page:', shown)
    if (!shown) errs.push('extra column: not shown on the part page')
    // a phone edit forces an upload: the column and its values survive
    await edit(p, 'RT1', { description: 'Widget 1 phone' }); await sync()
    const col = d.col('Bin Notes')
    console.log('  after phone edit:', await status(p), '| column in Drive:', col >= 0, '| RT1 value:', d.row('RT1')?.[col], '| RT1 desc:', d.row('RT1')?.[2])
    if (col < 0 || d.row('RT1')[col] !== 'pc note 1' || d.row('RT1')[2] !== 'Widget 1 phone') errs.push('extra column: lost on upload')
    // the PC changes a value while the phone edits the same part: no conflict, both land
    const r2 = d.rows(); r2.find((x) => x[0] === 'RT1')[col] = 'moved to top shelf'; g.pcSave(toText(r2))
    await edit(p, 'RT1', { description: 'Widget 1 phone again' })
    await sync()
    const after = (await getAll(p, 'parts')).find((x) => x.id === 'RT1')
    console.log('  PC changes value:', await status(p), '| phone:', after.extra?.['Bin Notes'], '| Drive:', d.row('RT1')[d.col('Bin Notes')], '| desc', d.row('RT1')[2])
    if (after.extra?.['Bin Notes'] !== 'moved to top shelf' || d.row('RT1')[2] !== 'Widget 1 phone again') errs.push('extra column: PC value change not applied, or phone edit lost')
    // nothing changed: the next sync uploads nothing
    const n = g.calls.filter((c) => c.startsWith('PATCH')).length; await sync()
    console.log('  idle sync uploads:', g.calls.filter((c) => c.startsWith('PATCH')).length - n)
    if (g.calls.filter((c) => c.startsWith('PATCH')).length !== n) errs.push('extra column: re-uploads every sync')
    // a part added on the phone gets a blank cell
    await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); t.objectStore('parts').get('RT0').onsuccess = (e) => t.objectStore('parts').put({ ...e.target.result, id: 'NEWPH', partNumber: 'PH-9', extra: undefined, updatedAt: Date.now() }); t.oncomplete = () => { q.result.close(); localStorage.setItem('inv.localChangeAt', String(Date.now())); res() } } }))
    await sync()
    console.log('  phone-added part cell:', JSON.stringify(d.row('NEWPH')?.[d.col('Bin Notes')]))
    if (d.row('NEWPH')?.[d.col('Bin Notes')] !== '') errs.push('extra column: phone-added part row wrong')
    // the PC deletes the column: gone from Drive and from the phone
    const r3 = d.rows(); const c3 = r3[0].indexOf('Bin Notes'); r3.forEach((x) => x.splice(c3, 1)); g.pcSave(toText(r3))
    await sync()
    const left = (await getAll(p, 'parts')).find((x) => x.id === 'RT1').extra
    console.log('  PC removes column:', await status(p), '| in Drive:', d.col('Bin Notes') >= 0, '| phone extra:', JSON.stringify(left ?? null))
    if (d.col('Bin Notes') >= 0 || (left && Object.keys(left).length)) errs.push('extra column: removed column came back')
    await ctx.close()
  })

  // 2 The PC empties the file (header only) with only 3 parts: the app asks before removing anything.
  await scenario('emptied file', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    g.pcSave(toText([d.header()]))
    await sync()
    const n = (await getAll(p, 'parts')).length
    console.log('2 emptied file:', await status(p), '| phone parts:', n)
    if (n !== 3 || !/pick/.test(await status(p))) errs.push('emptied file: removed parts without asking')
    await p.goto(U + '#/sync'); await wait(400)
    await p.click('button:has-text("All: this phone")'); await p.click('button:has-text("Apply and sync")'); await wait(1500)
    console.log('  keep phone: parts', (await getAll(p, 'parts')).length, '| Drive rows', d.rows().length - 1)
    if (d.rows().length - 1 !== 3) errs.push('emptied file: keeping the phone did not refill Drive')
    await ctx.close()
  })

  // 3 The PC clears the IDs of 3 of 8 parts (Excel): same Part # and cage come back as "new". The app asks;
  //   keeping the phone's keeps the original IDs (photos, counts, history) and no copies.
  await scenario('cleared IDs, few parts', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(8), errs)
    const r = d.rows(); for (const id of ['RT1', 'RT2', 'RT3']) r.find((x) => x[0] === id)[0] = ''; g.pcSave(toText(r))
    await sync()
    console.log('3 cleared IDs:', await status(p), '| phone parts:', (await getAll(p, 'parts')).length)
    if (!/pick/.test(await status(p)) || (await getAll(p, 'parts')).length !== 8) errs.push('cleared IDs: applied without asking')
    await p.goto(U + '#/sync'); await wait(400)
    const cards = await p.locator('.conflict').count()
    await p.click('button:has-text("All: this phone")'); await p.click('button:has-text("Apply and sync")'); await wait(1500)
    const ids = (await getAll(p, 'parts')).map((x) => x.id).sort().join(',')
    console.log('  cards', cards, '| keep phone → phone', ids, '| Drive rows', d.rows().length - 1, '| RT1 back in Drive:', !!d.row('RT1'))
    if (cards !== 6 || ids !== 'RT0,RT1,RT2,RT3,RT4,RT5,RT6,RT7' || d.rows().length - 1 !== 8 || !d.row('RT1')) errs.push('cleared IDs: wrong result after keeping the phone')
    // an ordinary PC edit, one row deleted and a different part added, still applies without asking
    const r2 = d.rows().filter((x) => x[0] !== 'RT7'); const nr = r2[1].slice(); nr[0] = ''; nr[1] = 'BRAND-NEW'; nr[2] = 'New on PC'; r2.push(nr); g.pcSave(toText(r2))
    await sync()
    const pns = (await getAll(p, 'parts')).map((x) => x.partNumber)
    console.log('  delete one + add another:', await status(p), '| phone has BRAND-NEW:', pns.includes('BRAND-NEW'), '| PN-7 gone:', !pns.includes('PN-7'))
    if (!pns.includes('BRAND-NEW') || pns.includes('PN-7')) errs.push('ordinary PC delete + add was held up')
    await ctx.close()
  })

  console.log('errors:', errs)
  await b.close()
})()
