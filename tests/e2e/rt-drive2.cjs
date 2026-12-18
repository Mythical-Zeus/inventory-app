// Reliability: Drive sync when the network or sign-in fails part-way, the PC saves mid-sync, and around conflicts. Made-up parts only.
const { chromium } = require('playwright')
const { U, wait, toText, many, getAll, edit, del, status, driveError, fresh } = require('./rt-drive-lib.cjs')

;(async () => {
  const b = await chromium.launch()
  const errs = []
  const scenario = async (name, fn) => { try { await fn() } catch (e) { errs.push(`${name}: threw ${e.message.split('\n')[0]}`) } }
  const blankIdRow = (H, pn, desc) => { const r = H.map(() => ''); r[H.indexOf('Part Number')] = pn; r[H.indexOf('Description')] = desc; r[H.indexOf('Cage')] = 'Cage 1'; r[H.indexOf('Quantity')] = '4'; return r }
  const MEDIA_PATCH = /^\/upload\/drive\/v3\/files\/[^/]+\?uploadType=media/

  // 1 The PC adds a row with a blank ID, and the phone has an edit to send. The upload fails once (Drive 500).
  //   The next sync must not add the PC's row a second time.
  await scenario('blank ID + failed upload', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); r.push(blankIdRow(r[0], 'NEW-PC-1', 'Added on PC, no ID')); g.pcSave(toText(r))
    await edit(p, 'RT0', { description: 'Phone edit' })
    g.failures.push({ method: 'PATCH', path: MEDIA_PATCH, status: 500 })
    await sync()
    const s1 = await status(p), e1 = await driveError(p)
    await sync()
    const copies = (await getAll(p, 'parts')).filter((x) => x.partNumber === 'NEW-PC-1').length
    const onDrive = d.rows().filter((x) => x[1] === 'NEW-PC-1').length
    console.log('1 blank-ID PC row, upload fails once:', s1, '|', e1, '→ then', await status(p), '| copies on phone', copies, '| on Drive', onDrive, '| phone edit on Drive:', d.row('RT0')?.[2])
    // The normal flow: the ID the phone gave the row is written back to Drive.
    const id = (await getAll(p, 'parts')).find((x) => x.partNumber === 'NEW-PC-1')?.id
    if (!id || d.rows().find((x) => x[1] === 'NEW-PC-1')?.[0] !== id) errs.push(`blank-ID PC row: its ID ${id} was not written back to Drive`)
    if (copies !== 1 || onDrive !== 1) errs.push(`blank-ID PC row + one failed upload: the part is now on the phone ${copies}× and on Drive ${onDrive}× (each retry gives the row a new ID and adds it again)`)
    await ctx.close()
  })

  // 2 Same row, but the PC saves again (an unrelated edit) while the sync is running, between reading and writing.
  await scenario('blank ID + PC saves mid-sync', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); r.push(blankIdRow(r[0], 'NEW-PC-2', 'Added on PC, no ID')); g.pcSave(toText(r))
    await edit(p, 'RT0', { description: 'Phone edit' })
    g.afterRead = () => { const x = d.rows(); x.find((y) => y[0] === 'RT1')[2] = 'PC edit while syncing'; g.pcSave(toText(x)) }
    await sync(2500)
    const copies = (await getAll(p, 'parts')).filter((x) => x.partNumber === 'NEW-PC-2').length
    const onDrive = d.rows().filter((x) => x[1] === 'NEW-PC-2').length
    console.log('2 blank-ID PC row, PC saves mid-sync:', await status(p), '| copies on phone', copies, '| on Drive', onDrive, '| RT1 on phone:', (await getAll(p, 'parts')).find((x) => x.id === 'RT1').description)
    if (copies !== 1 || onDrive !== 1) errs.push(`blank-ID PC row + PC saved during the sync: the part is now on the phone ${copies}× and on Drive ${onDrive}×`)
    await ctx.close()
  })

  // 2b Blank-ID rows on purpose: two identical ones and a different one, with one failed upload. Three parts, each once.
  await scenario('several blank-ID rows', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); r.push(blankIdRow(r[0], 'TWIN', 'Same row twice'), blankIdRow(r[0], 'TWIN', 'Same row twice'), blankIdRow(r[0], 'OTHER', 'Different row')); g.pcSave(toText(r))
    await edit(p, 'RT0', { description: 'Phone edit' })
    g.failures.push({ method: 'PATCH', path: MEDIA_PATCH, status: 500 })
    await sync(); await sync(); await sync()
    const parts = await getAll(p, 'parts')
    const twins = parts.filter((x) => x.partNumber === 'TWIN'), other = parts.filter((x) => x.partNumber === 'OTHER')
    const dTwins = d.rows().filter((x) => x[1] === 'TWIN'), dOther = d.rows().filter((x) => x[1] === 'OTHER')
    console.log('2b two identical + one other blank-ID row:', await status(p), '| phone TWIN', twins.length, 'OTHER', other.length, '| Drive TWIN', dTwins.length, 'OTHER', dOther.length, '| IDs', [...twins, ...other].map((x) => x.id).join(','))
    if (twins.length !== 2 || other.length !== 1 || dTwins.length !== 2 || dOther.length !== 1) errs.push(`several blank-ID rows: phone TWIN ${twins.length} OTHER ${other.length}, Drive TWIN ${dTwins.length} OTHER ${dOther.length} (want 2, 1)`)
    if (new Set([...twins, ...other].map((x) => x.id)).size !== 3 || ![...twins, ...other].every((x) => /^[0-9A-Z]{12}$/.test(x.id))) errs.push('several blank-ID rows: IDs not distinct 12-character codes')
    if (!dTwins.every((x) => x[0]) || !dOther.every((x) => x[0])) errs.push('several blank-ID rows: IDs not written back to Drive')
    await ctx.close()
  })

  // 3 The PC deletes a part and the phone has an edit to send; the upload fails (sign-in ran out / 401).
  //   The deletion has already been applied on the phone. Is there still a way to undo it?
  await scenario('PC deletion + sign-in runs out on upload', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    g.pcSave(toText(d.rows().filter((x) => x[0] !== 'RT2')))
    await edit(p, 'RT0', { description: 'Phone edit' })
    g.failures.push({ method: 'PATCH', path: MEDIA_PATCH, status: 401 })
    await sync()
    const s1 = await status(p)
    const gone = !(await getAll(p, 'parts')).some((x) => x.id === 'RT2')
    const undo = await p.locator('.toast button:has-text("Undo")').count()
    await p.goto(U + '#/sync'); await wait(600)
    const logged = (await p.locator('.from-pc').innerText().catch(() => '')).includes('Removed')
    console.log('3 PC deletion, upload gets 401:', s1, '| RT2 deleted on phone already:', gone, '| Undo offered:', undo > 0, '| listed in From the PC:', logged)
    if (gone && !undo) errs.push('PC deletion + upload failed (sign-in ran out): the part was deleted on the phone with no Undo offered (done() never runs, so the undo toast is skipped)')
    await ctx.close()
  })

  // 3b Same, the upload fails with a Drive error (500): Undo is offered, and Undo really keeps the part (the next sync sends it back to Drive).
  await scenario('PC deletion + upload fails, then Undo', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    g.pcSave(toText(d.rows().filter((x) => x[0] !== 'RT2')))
    await edit(p, 'RT0', { description: 'Phone edit' })
    g.failures.push({ method: 'PATCH', path: MEDIA_PATCH, status: 500 })
    await sync()
    const s1 = await status(p)
    const undos = await p.locator('.toast button:has-text("Undo")').count()
    if (undos) await p.locator('.toast button:has-text("Undo")').first().click()
    await wait(2500)
    await sync()
    const back = (await getAll(p, 'parts')).find((x) => x.id === 'RT2')
    console.log('3b PC deletion, upload 500, Undo:', s1, '| Undo buttons', undos, '| RT2 back on phone:', !!back, '| on Drive:', !!d.row('RT2'), '| Drive RT0', d.row('RT0')?.[2], '|', await status(p))
    if (undos !== 1) errs.push(`PC deletion + upload 500: ${undos} Undo buttons (want 1)`)
    if (!back || !d.row('RT2') || d.row('RT0')?.[2] !== 'Phone edit') errs.push(`PC deletion + upload 500 + Undo: RT2 on phone ${!!back}, on Drive ${!!d.row('RT2')}, phone edit on Drive ${d.row('RT0')?.[2]}`)
    await ctx.close()
  })

  // 3c The PC deletes a part, then saves again while the sync runs (the sync starts over): Undo is still offered, once.
  await scenario('PC deletion + PC saves mid-sync', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    g.pcSave(toText(d.rows().filter((x) => x[0] !== 'RT2')))
    await edit(p, 'RT0', { description: 'Phone edit' })
    g.afterRead = () => { const x = d.rows(); x.find((y) => y[0] === 'RT1')[2] = 'PC edit while syncing'; g.pcSave(toText(x)) }
    await sync(2500)
    const undos = await p.locator('.toast button:has-text("Undo")').count()
    const by = Object.fromEntries((await getAll(p, 'parts')).map((x) => [x.id, x]))
    console.log('3c PC deletion, PC saves mid-sync:', await status(p), '| RT2 gone:', !by.RT2, '| Undo buttons', undos, '| RT1', by.RT1?.description, '| Drive RT0', d.row('RT0')?.[2])
    if (!by.RT2 && undos !== 1) errs.push(`PC deletion + PC saved during the sync: ${undos} Undo buttons (want 1)`)
    await ctx.close()
  })

  // 4 Network drops on the upload: error shown, nothing lost, the next sync finishes both ways.
  await scenario('network drop on upload', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); r.find((x) => x[0] === 'RT1')[2] = 'PC edit'; g.pcSave(toText(r))
    await edit(p, 'RT0', { description: 'Phone edit' })
    g.failures.push({ method: 'PATCH', path: MEDIA_PATCH, abort: true })
    await sync()
    const s1 = await status(p), e1 = await driveError(p)
    await sync()
    const by = Object.fromEntries((await getAll(p, 'parts')).map((x) => [x.id, x]))
    console.log('4 network drop on upload:', s1, '|', e1, '→ then', await status(p), '| phone RT1', by.RT1.description, '| Drive RT0', d.row('RT0')[2])
    if (by.RT1.description !== 'PC edit' || d.row('RT0')[2] !== 'Phone edit') errs.push('network drop on upload: later sync did not recover both edits')
    await ctx.close()
  })

  // 5 Network drops while reading the file: nothing applied, recovers.
  await scenario('network drop on read', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); r.find((x) => x[0] === 'RT1')[2] = 'PC edit'; g.pcSave(toText(r))
    g.failures.push({ method: 'GET', path: /alt=media/, abort: true })
    await sync()
    const s1 = await status(p); const mid = (await getAll(p, 'parts')).find((x) => x.id === 'RT1').description
    await sync()
    const end = (await getAll(p, 'parts')).find((x) => x.id === 'RT1').description
    console.log('5 network drop on read:', s1, '| RT1 meanwhile', mid, '| after retry', end, '|', await status(p))
    if (mid !== 'Widget 1' || end !== 'PC edit') errs.push('network drop on read: not clean')
    await ctx.close()
  })

  // 6 Conflicts waiting, then the app is closed and reopened: they come back by themselves.
  await scenario('conflicts across reload', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); r.find((x) => x[0] === 'RT1')[2] = 'PC side'; g.pcSave(toText(r))
    await edit(p, 'RT1', { description: 'Phone side' })
    await sync()
    const s1 = await status(p)
    await p.reload(); await wait(5000)
    const s2 = await status(p)
    console.log('6 conflict then reload:', s1, '→ after reopening', s2)
    if (!/pick/i.test(s2)) errs.push('conflicts lost on reload: ' + s2)
    await ctx.close()
  })

  // 7 The phone deleted a part the PC edited: pick Drive's → it comes back with the PC's edit.
  //   The phone edited a part the PC deleted: pick phone's → it stays and goes back to Drive.
  await scenario('delete vs edit', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(4), errs)
    const r = d.rows().filter((x) => x[0] !== 'RT2'); r.find((x) => x[0] === 'RT1')[2] = 'PC edit of deleted'; g.pcSave(toText(r))
    await del(p, 'RT1'); await edit(p, 'RT2', { description: 'Phone edit of PC-deleted' })
    await sync()
    const s1 = await status(p)
    await p.goto(U + '#/sync'); await wait(600)
    const cards = await p.locator('.conflict').count()
    const pick = async (txt, side) => p.locator('.conflict', { hasText: txt }).locator(`.conflict-pick button:has-text("${side}")`).click()
    await pick('PN-1', 'Keep Drive'); await pick('PN-2', 'Keep phone')
    await p.click('button:has-text("Apply and sync")'); await wait(2000)
    const by = Object.fromEntries((await getAll(p, 'parts')).map((x) => [x.id, x]))
    console.log('7 delete vs edit:', s1, '| cards', cards, '| RT1 back with PC edit:', by.RT1?.description, '| RT2 kept:', by.RT2?.description, '| Drive RT2:', d.row('RT2')?.[2], '|', await status(p))
    if (by.RT1?.description !== 'PC edit of deleted' || by.RT2?.description !== 'Phone edit of PC-deleted' || d.row('RT2')?.[2] !== 'Phone edit of PC-deleted') errs.push('delete vs edit picks not applied')
    await ctx.close()
  })

  // 8 Both delete the same part; both make the identical edit: quiet, no conflict.
  await scenario('same on both sides', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(4), errs)
    const r = d.rows().filter((x) => x[0] !== 'RT3'); r.find((x) => x[0] === 'RT1')[2] = 'Same edit'; g.pcSave(toText(r))
    await del(p, 'RT3'); await edit(p, 'RT1', { description: 'Same edit' })
    await sync()
    console.log('8 same delete + same edit:', await status(p), '| phone parts', (await getAll(p, 'parts')).length, '| drive rows', d.rows().length - 1)
    if (!/in sync/i.test(await status(p))) errs.push('identical changes made a conflict')
    await ctx.close()
  })

  // 9 Stop syncing, change both sides, connect again: three-way still works (no needless conflicts).
  await scenario('stop then reconnect', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(4), errs)
    await p.click('button:has-text("Stop syncing")').catch(() => p.click('button:has-text("Disconnect")')); await wait(600)
    const r = d.rows(); r.find((x) => x[0] === 'RT1')[2] = 'PC while off'; g.pcSave(toText(r))
    await edit(p, 'RT2', { description: 'Phone while off' })
    await p.click('button:has-text("Connect Google Drive")'); await wait(2000)
    const by = Object.fromEntries((await getAll(p, 'parts')).map((x) => [x.id, x]))
    console.log('9 stop + reconnect:', await status(p), '| phone RT1', by.RT1.description, '| Drive RT2', d.row('RT2')[2])
    if (by.RT1.description !== 'PC while off' || d.row('RT2')[2] !== 'Phone while off') errs.push('stop + reconnect: edits not merged')
    await ctx.close()
  })

  // 10 Phone edits field A, PC edits field B of the same part: asked (no field merge) — by design, logged only.
  await scenario('different fields', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); r.find((x) => x[0] === 'RT1')[d.col('Location')] = 'PC-SHELF'; g.pcSave(toText(r))
    await edit(p, 'RT1', { quantity: 77 })
    await sync()
    console.log('10 phone qty + PC location on one part:', await status(p), '(design: changed in both → asked)')
    await ctx.close()
  })

  // 11 3000 parts: first sync, then the PC changes 300 and the phone 300 (different parts) — time it.
  await scenario('3000 parts', async () => {
    const t0 = Date.now()
    const { ctx, p, g, d, sync } = await fresh(b, many(3000), errs)
    const tConnect = Date.now() - t0
    const r = d.rows(); for (let i = 1; i <= 300; i++) r[i][2] = 'PC ' + r[i][2]; g.pcSave(toText(r))
    const pcIds = new Set(r.slice(1, 301).map((x) => x[0]))
    const phoneIds = many(3000).map((x) => x.id).filter((i) => !pcIds.has(i)).slice(0, 300)
    await p.evaluate((ids) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const st = t.objectStore('parts'); for (const id of ids) st.get(id).onsuccess = (e) => st.put({ ...e.target.result, notes: 'phone', updatedAt: Date.now() }); t.oncomplete = () => { q.result.close(); localStorage.setItem('inv.localChangeAt', String(Date.now())); res() } } }), phoneIds)
    const t1 = Date.now()
    await p.click('button:has-text("Sync now")')
    await p.waitForFunction(() => /in sync|pick|didn/i.test(document.querySelector('.drive-status .row-title')?.textContent ?? ''), null, { timeout: 60000 })
    const tSync = Date.now() - t1
    const parts = await getAll(p, 'parts')
    const okPc = parts.filter((x) => x.description.startsWith('PC ')).length, okPh = d.rows().filter((x) => x[d.col('Notes')] === 'phone').length
    console.log(`11 3000 parts: connect ${tConnect} ms, sync of 300+300 changes ${tSync} ms |`, await status(p), '| PC edits on phone', okPc, '| phone edits on Drive', okPh)
    if (okPc !== 300 || okPh !== 300) errs.push('3000 parts: edits missing')
    if (tSync > 15000) errs.push(`3000 parts: sync took ${tSync} ms`)
    // All 3000 in conflict: how long the pick screen takes to show.
    const r2 = d.rows(); for (let i = 1; i < r2.length; i++) r2[i][d.col('Location')] = 'PC-' + i; g.pcSave(toText(r2))
    await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const st = t.objectStore('parts'); st.openCursor().onsuccess = (e) => { const c = e.target.result; if (c) { c.update({ ...c.value, location: 'PH', updatedAt: Date.now() }); c.continue() } }; t.oncomplete = () => { q.result.close(); localStorage.setItem('inv.localChangeAt', String(Date.now())); res() } } }))
    await p.click('button:has-text("Sync now")')
    await p.waitForFunction(() => /pick|didn/i.test(document.querySelector('.drive-status .row-title')?.textContent ?? ''), null, { timeout: 60000 })
    const t2 = Date.now(); await p.goto(U + '#/sync'); await p.waitForSelector('.conflict', { timeout: 30000 }); const tScreen = Date.now() - t2
    const t3 = Date.now(); await p.click('button:has-text("All: this phone")'); await p.waitForSelector('button:has-text("Apply and sync"):not([disabled])', { timeout: 30000 }); const tAll = Date.now() - t3
    console.log(`  3000 conflicts: pick screen ${tScreen} ms, "All: this phone" ${tAll} ms, cards ${await p.locator('.conflict').count()}`)
    if (tScreen > 8000 || tAll > 5000) errs.push(`3000 conflicts: pick screen ${tScreen} ms, All ${tAll} ms`)
    await ctx.close()
  })

  console.log('errors:', errs)
  await b.close()
})()
