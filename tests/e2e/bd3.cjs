const { chromium } = require('playwright')
const mockGoogle = require('./gdrive-mock.cjs')
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const rows = (text) => text.replace(/^\ufeff/, '').split('\r\n').filter(Boolean).map((l) => l.split(','))
const toText = (rs) => '\ufeff' + rs.map((r) => r.join(',')).join('\r\n') + '\r\n'
// An edit as the app makes it: the record, the "changed" stamp and the event.
const edit = (p, id, desc) => p.evaluate(([id, desc]) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const st = t.objectStore('parts'); st.get(id).onsuccess = (e) => st.put({ ...e.target.result, description: desc, updatedAt: Date.now() }); t.oncomplete = () => { q.result.close(); localStorage.setItem('inv.localChangeAt', String(Date.now())); window.dispatchEvent(new Event('inv-part-changed')); res() } } }), [id, desc])
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 384, height: 832 }, serviceWorkers: 'block' })
  const g = await mockGoogle(ctx)
  const p = await ctx.newPage(); p.setDefaultTimeout(8000)
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept())
  await p.goto(U + '#/parts'); await wait(600)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const st = t.objectStore('parts')
    const base = { manufacturer: '', mfrPartNumber: '', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, uom: 'EA', cage: '1', category: '', location: 'S1', quantity: 1 }
    for (const [id, d] of [['AAA', 'Alpha'], ['BBB', 'Bravo'], ['CCC', 'Charlie']]) st.put({ ...base, id, partNumber: id[0] + '-1', description: d })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.goto(U + '#/data'); await p.reload(); await wait(700)
  await p.click('button:has-text("Connect Google Drive")'); await wait(1500)
  const desc = (id) => rows(g.csv().content).find((r) => r[0] === id)[2]
  // 0 nothing changed: no upload
  const n0 = g.calls.filter((c) => c.startsWith('PATCH')).length
  await p.click('button:has-text("Sync now")'); await wait(1200)
  console.log('idle sync uploads:', g.calls.filter((c) => c.startsWith('PATCH')).length - n0)
  // 1 an edit made while an upload is on its way still goes up
  g.slowMs = 2500
  await edit(p, 'AAA', 'Alpha edited'); await p.click('button:has-text("Sync now")'); await wait(900)
  await edit(p, 'BBB', 'Bravo during sync'); await wait(2500); g.slowMs = 0
  console.log('right after:', await p.locator('.drive-status .row-title').innerText(), '|', desc('AAA'), '|', desc('BBB'))
  await wait(5000)
  console.log('in-flight edit:', desc('BBB'), '| status', await p.locator('.drive-status .row-title').innerText())
  // 2 a conflict that appears while picking is asked about, not guessed
  let r = rows(g.csv().content); r.find((x) => x[0] === 'AAA')[2] = 'Alpha PC'; r.find((x) => x[0] === 'CCC')[2] = 'Charlie PC'; g.pcSave(toText(r))
  await edit(p, 'AAA', 'Alpha phone'); await p.click('button:has-text("Sync now")'); await wait(1500)
  await p.goto(U + '#/sync'); await wait(600)
  console.log('cards before:', await p.locator('.conflict').count())
  await edit(p, 'CCC', 'Charlie phone')
  await p.click('.conflict-pick button:has-text("Keep Drive")'); await p.click('button:has-text("Apply and sync")'); await wait(1500)
  console.log('cards after:', await p.locator('.conflict').count(), '| drive CCC still', desc('CCC'), '| drive AAA', desc('AAA'))
  await p.click('button:has-text("All: Drive (PC)")'); await p.click('button:has-text("Apply and sync")'); await wait(1500)
  console.log('resolved:', desc('AAA'), desc('CCC'))
  // 3 renaming a cage twice: the Drive file with the old name still reads
  for (const name of ['Main', 'Main cage']) {
    await p.evaluate((name) => { const k = 'inv.settings'; const v = JSON.parse(localStorage.getItem(k)); v.cageNames['1'] = name; localStorage.setItem(k, JSON.stringify(v)) }, name)
    await p.goto(U + '#/data'); await p.reload(); await wait(900)
    await p.click('button:has-text("Sync now")'); await wait(1500)
    console.log('renamed to', name + ':', await p.locator('.drive-status .row-title').innerText(), '| drive cage', rows(g.csv().content)[1][5], (await p.locator('.drive-error').count()) ? await p.locator('.drive-error').innerText() : '')
  }
  // and a PC file still using the first name
  r = rows(g.csv().content); r.forEach((x, i) => { if (i) x[5] = 'Main' }); r[1][2] = 'Old cage name edit'; g.pcSave(toText(r))
  await p.click('button:has-text("Sync now")'); await wait(1500)
  console.log('old-name file:', await p.locator('.drive-status .row-title').innerText(), '| drive cage', rows(g.csv().content)[1][5], '|', rows(g.csv().content)[1][2])
  // 4 a formula-looking description goes to Drive guarded and comes back unchanged, with no conflict
  await edit(p, 'BBB', '=2+2 bracket'); await p.click('button:has-text("Sync now")'); await wait(1500)
  const raw = g.csv().content.split('\r\n').find((l) => l.startsWith('BBB,'))
  await p.click('button:has-text("Sync now")'); await wait(1500)
  const bb = (await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const r = q.result.transaction('parts').objectStore('parts').get('BBB'); r.onsuccess = () => { q.result.close(); res(r.result) } } })))
  console.log('guarded on Drive:', raw.includes(",'=2+2 bracket,"), '| phone still:', bb.description, '|', await p.locator('.drive-status .row-title').innerText())
  if (!raw.includes(",'=2+2 bracket,") || bb.description !== '=2+2 bracket') errs.push('formula guard round trip failed')
  console.log('errors:', errs); await b.close()
})()
