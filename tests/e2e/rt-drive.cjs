// Reliability: Drive sync against CSV files the PC (or Excel) shapes in odd ways. Made-up parts only.
const { chromium } = require('playwright')
const { wait, toText, many, getAll, status, driveError, fresh } = require('./rt-drive-lib.cjs')

;(async () => {
  const b = await chromium.launch()
  const errs = []
  const scenario = async (name, fn) => { try { await fn() } catch (e) { errs.push(`${name}: threw ${e.message.split('\n')[0]}`) } }

  // 1 The PC renames the ID header to something not recognised ("Item ID"). Every row then has no ID.
  await scenario('renamed ID header', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(5), errs)
    const r = d.rows(); r[0][0] = 'Item ID'; r[1][d.col('Description')] = 'Widget edited on PC'; g.pcSave(toText(r))
    await sync()
    const parts = await getAll(p, 'parts')
    const ids = parts.map((x) => x.id).sort()
    console.log('1 renamed ID header:', await status(p), '|', await driveError(p), '| phone parts', parts.length, '| original IDs kept', ['RT0', 'RT1', 'RT2', 'RT3', 'RT4'].every((i) => ids.includes(i)))
    // Refused with a clear message, nothing changed on Drive either.
    if (!/no ID column/i.test(await driveError(p))) errs.push('renamed ID header: no "no ID column" message: ' + (await driveError(p)))
    if (d.header()[0] !== 'Item ID') errs.push('renamed ID header: the Drive file was overwritten')
    if (parts.length !== 5 || !['RT0', 'RT1', 'RT2', 'RT3', 'RT4'].every((i) => ids.includes(i))) errs.push(`renamed ID header: phone went from 5 parts RT0-RT4 to ${parts.length} parts [${ids.join(',')}] (every part deleted and re-added under a new ID; photos/counts/history detach)`)
    await ctx.close()
  })

  // 1b Same, with 30 parts: the mass-delete guard asks; "All: this phone" should leave exactly the 30 parts.
  await scenario('renamed ID header, 30 parts', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(30), errs)
    const r = d.rows(); r[0][0] = 'Item ID'; g.pcSave(toText(r))
    await sync()
    const st = await status(p)
    let after = (await getAll(p, 'parts')).length
    if (/pick/i.test(st)) {
      await p.goto(p.url().replace(/#.*/, '#/sync')); await wait(600)
      await p.click('button:has-text("All: this phone")'); await p.click('button:has-text("Apply and sync")'); await wait(2000)
      after = (await getAll(p, 'parts')).length
    }
    console.log('1b renamed ID header, 30 parts:', st, '| after keeping all phone versions: phone parts', after, '| drive rows', d.rows().length - 1)
    if (after !== 30) errs.push(`renamed ID header with 30 parts: after "All: this phone" the phone has ${after} parts, not 30 (PC rows came in again as new parts)`)
    await ctx.close()
  })

  // 1c The PC keeps the ID header but clears every ID cell, 30 parts: every row is new and every part "deleted".
  //    The mass-delete guard asks; the new rows are asked about too, so "All: this phone" leaves exactly the 30 parts.
  await scenario('cleared ID cells, 30 parts', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(30), errs)
    const r = d.rows(); r.slice(1).forEach((x) => { x[0] = '' }); g.pcSave(toText(r))
    await sync()
    const st = await status(p)
    const mid = (await getAll(p, 'parts')).length
    let after = mid, cards = 0
    if (/pick/i.test(st)) {
      await p.goto(p.url().replace(/#.*/, '#/sync')); await wait(600)
      cards = await p.locator('.conflict').count()
      await p.click('button:has-text("All: this phone")'); await p.click('button:has-text("Apply and sync")'); await wait(2000)
      after = (await getAll(p, 'parts')).length
    }
    const ids = (await getAll(p, 'parts')).map((x) => x.id)
    console.log('1c cleared ID cells, 30 parts:', st, '| phone parts while asking', mid, '| cards', cards, '| after "All: this phone": phone parts', after, '| drive rows', d.rows().length - 1, '| original IDs kept', ids.every((i) => /^RT\d+$/.test(i)))
    if (!/pick/i.test(st) || mid !== 30) errs.push(`cleared ID cells: expected to be asked with 30 parts untouched, got "${st}" and ${mid} parts`)
    if (after !== 30 || d.rows().length - 1 !== 30 || !ids.every((i) => /^RT\d+$/.test(i))) errs.push(`cleared ID cells: after "All: this phone" the phone has ${after} parts and Drive ${d.rows().length - 1} rows, not 30`)
    await ctx.close()
  })

  // 3 Header only (PC deleted every row), 5 parts. Below the mass-delete guard (>20), so they go, with Undo.
  await scenario('header only', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(5), errs)
    g.pcSave(toText([d.header()]))
    await sync()
    const left = (await getAll(p, 'parts')).length
    const toast = await p.locator('.toast').innerText().catch(() => 'none')
    console.log('3 header-only file, 5 parts:', await status(p), '| phone parts left', left, '| toast:', toast.replace(/\n/g, ' '))
    await ctx.close()
  })

  // 4 Totally empty file (0 bytes): must stop, change nothing.
  await scenario('empty file', async () => {
    const { ctx, p, g, sync } = await fresh(b, many(5), errs)
    g.pcSave('')
    await sync()
    const left = (await getAll(p, 'parts')).length
    console.log('4 empty file:', await status(p), '|', await driveError(p), '| phone parts', left)
    if (left !== 5) errs.push(`empty Drive file: phone lost parts (${left} left)`)
    await ctx.close()
  })

  // 5 Semicolon-separated (European Excel): must stop, change nothing.
  await scenario('semicolons', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(5), errs)
    const r = d.rows(); r[1][2] = 'Semi edit'
    g.pcSave('\ufeff' + r.map((x) => x.join(';')).join('\r\n') + '\r\n')
    await sync()
    const left = await getAll(p, 'parts')
    console.log('5 semicolon CSV:', await status(p), '|', await driveError(p), '| phone parts', left.length)
    if (left.length !== 5 || left.some((x) => x.description === 'Semi edit')) errs.push('semicolon CSV was applied')
    await ctx.close()
  })

  // 6 No BOM, LF line endings, columns reordered, "Qty" alias, Category column removed, lower-case ID, padded ID.
  await scenario('reshaped file', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(4, { category: 'BEARING' }), errs)
    const r = d.rows(); const H = r[0]
    const order = H.map((h, i) => i).filter((i) => H[i] !== 'Category').reverse() // reversed, Category gone (ID now last)
    const out = r.map((x) => order.map((i) => x[i]))
    out[0] = out[0].map((h) => (h === 'Quantity' ? 'Qty' : h))
    const qi = out[0].indexOf('Qty'), ii = out[0].indexOf('ID'), di = out[0].indexOf('Description')
    const row = (id) => out.find((x) => x[ii] === id)
    row('RT1')[qi] = '42'
    const r2 = row('RT2'), r3 = row('RT3')
    r2[ii] = 'rt2'; r2[di] = 'Lower-case ID row'
    r3[ii] = ' RT3 '; r3[di] = 'Padded ID row'
    g.pcSave(toText(out, { bom: false, eol: '\n' }))
    await sync()
    const parts = await getAll(p, 'parts'); const by = Object.fromEntries(parts.map((x) => [x.id, x]))
    const ok = parts.length === 4 && by.RT1?.quantity === 42 && by.RT2?.description === 'Lower-case ID row' && by.RT3?.description === 'Padded ID row' && parts.every((x) => x.category === 'BEARING')
    console.log('6 reshaped file:', await status(p), '| parts', parts.length, '| RT1 qty', by.RT1?.quantity, '| RT2', by.RT2?.description, '| RT3', by.RT3?.description, '| categories kept', parts.every((x) => x.category === 'BEARING'), '| Drive header back to normal:', d.header()[0] === 'ID' && d.header().includes('Category'))
    if (!ok) errs.push('reshaped file (no BOM, LF, reordered, alias, missing Category, lower/padded ID) not applied as expected')
    await ctx.close()
  })

  // 7 Quantity and yes/no variants from the PC; a blank quantity leaves the phone's alone.
  await scenario('value variants', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(8, { quantity: 5 }), errs)
    const r = d.rows(); const c = (n) => r[0].indexOf(n); const row = (id) => r.find((x) => x[0] === id)
    row('RT0')[c('Quantity')] = '1,000'; row('RT1')[c('Quantity')] = '2.5'; row('RT2')[c('Quantity')] = ' 7 '; row('RT3')[c('Quantity')] = ''
    row('RT4')[c('Critical')] = 'TRUE'; row('RT5')[c('Critical')] = '1'; row('RT6')[c('Obsolete')] = 'yes'; row('RT7')[c('Critical')] = 'x'
    row('RT3')[c('Description')] = 'Blank qty row'
    g.pcSave(toText(r))
    await sync()
    const by = Object.fromEntries((await getAll(p, 'parts')).map((x) => [x.id, x]))
    const got = [by.RT0.quantity, by.RT1.quantity, by.RT2.quantity, by.RT3.quantity, by.RT4.critical, by.RT5.critical, by.RT6.obsolete, by.RT7.critical]
    console.log('7 value variants:', await status(p), '|', JSON.stringify(got), '| Drive RT4 Critical now', d.row('RT4')[d.col('Critical')])
    if (JSON.stringify(got) !== JSON.stringify([1000, 2.5, 7, 5, true, true, true, true])) errs.push('value variants: ' + JSON.stringify(got))
    // Negative and text quantities stop the sync, nothing applied.
    const r2 = d.rows(); r2[1][d.col('Quantity')] = '-3'; r2[2][d.col('Quantity')] = 'lots'; r2[3][d.col('Description')] = 'should not land'; g.pcSave(toText(r2))
    await sync()
    const any = (await getAll(p, 'parts')).some((x) => x.description === 'should not land')
    console.log('  negative / text quantity:', await status(p), '|', await driveError(p), '| applied anyway:', any)
    if (any) errs.push('bad quantity rows: rest of the file was applied')
    await ctx.close()
  })

  // 8 Awkward text both ways: commas, quotes, line breaks, unicode, formula-looking text; a second sync is quiet.
  await scenario('awkward text', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const pcText = 'Seal, "lip" type\nsecond line — Ø25 µm 日本'
    const r = d.rows(); r[1][d.col('Description')] = pcText; r[2][d.col('Notes')] = '@shelf top'; g.pcSave(toText(r))
    await sync()
    const id1 = r[1][0], id2 = r[2][0]
    const { edit } = require('./rt-drive-lib.cjs')
    await edit(p, 'RT0', { notes: 'phone: a,b "c"\r\nnext' })
    await sync()
    const n = g.calls.filter((x) => x.startsWith('PATCH')).length
    await sync()
    const by = Object.fromEntries((await getAll(p, 'parts')).map((x) => [x.id, x]))
    const quiet = g.calls.filter((x) => x.startsWith('PATCH')).length === n
    console.log('8 awkward text:', await status(p), '| PC text exact on phone:', by[id1].description === pcText, '| @ note:', JSON.stringify(by[id2].notes), '| phone notes exact on Drive:', d.row('RT0')[d.col('Notes')] === 'phone: a,b "c"\r\nnext', '| next sync quiet:', quiet)
    if (by[id1].description !== pcText || by[id2].notes !== '@shelf top' || !quiet) errs.push('awkward text did not round-trip')
    await ctx.close()
  })

  // 9 "Where used" from the PC links machines; clearing it unlinks.
  await scenario('where used', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(2), errs)
    let r = d.rows(); r[1][d.col('Where Used')] = 'Press 7; Mixer 2'; g.pcSave(toText(r))
    await sync()
    const id = r[1][0]
    const links1 = (await getAll(p, 'partMachines')).filter((x) => x.partId === id).length
    r = d.rows(); r.find((x) => x[0] === id)[d.col('Where Used')] = ''; g.pcSave(toText(r))
    await sync()
    const links2 = (await getAll(p, 'partMachines')).filter((x) => x.partId === id).length
    console.log('9 where used:', await status(p), '| links after PC set 2 machines:', links1, '| after PC cleared:', links2, '| machines', (await getAll(p, 'machines')).map((m) => m.name).sort().join(', '))
    if (links1 !== 2 || links2 !== 0) errs.push(`where used: links ${links1} then ${links2}`)
    await ctx.close()
  })

  // 10 The PC duplicates an ID in two rows: stop and say so.
  await scenario('duplicate id', async () => {
    const { ctx, p, g, d, sync } = await fresh(b, many(3), errs)
    const r = d.rows(); const dup = [...r[1]]; dup[2] = 'Copy of row'; dup[0] = dup[0].toLowerCase(); r.push(dup); g.pcSave(toText(r))
    await sync()
    const any = (await getAll(p, 'parts')).some((x) => x.description === 'Copy of row')
    console.log('10 duplicate ID (other case):', await status(p), '|', await driveError(p), '| applied:', any)
    if (any) errs.push('duplicate ID row applied')
    await ctx.close()
  })

  console.log('errors:', errs)
  await b.close()
})()
