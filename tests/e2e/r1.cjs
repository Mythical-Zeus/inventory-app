const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const idb = (p, fn) => p.evaluate(fn)
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 384, height: 832 }, acceptDownloads: true })
  const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => d.accept())
  await p.goto(U + '#/parts'); await p.waitForTimeout(500)
  await idb(p, () => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'runs', 'counts'], 'readwrite')
    t.objectStore('parts').put({ id: 'R1', partNumber: 'R-1', description: 'Old desc', manufacturer: '', mfrPartNumber: '', cage: '1', location: 'A-1', quantity: 5, uom: 'EA', notes: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    t.objectStore('parts').put({ id: 'R2', partNumber: 'R-2', description: 'Undo me', manufacturer: '', mfrPartNumber: '', cage: '1', location: 'A-1', quantity: 12, uom: 'EA', notes: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    t.objectStore('runs').put({ id: 'RUN', cage: '1', startedAt: Date.now() })
    t.objectStore('counts').put({ runId: 'RUN', partId: 'R2', location: 'A-1', expected: 5, counted: 9, at: Date.now() })
    t.oncomplete = () => { q.result.close(); res() } } }))
  // 1. edit open while a count lands
  await p.goto(U + '#/edit/R1'); await p.reload(); await p.waitForSelector('#part-form')
  await p.fill('label:has-text("Description") >> input >> nth=0', 'New desc')
  await idb(p, () => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('parts', 'readwrite'); const s = t.objectStore('parts'); const g = s.get('R1'); g.onsuccess = () => s.put({ ...g.result, quantity: 9 }); t.oncomplete = () => { q.result.close(); res() } } }))
  await p.click('button:has-text("Save")'); await p.waitForTimeout(800)
  const get = (id) => idb(p, (id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get(id); g.onsuccess = () => res(g.result) } }), id)
  const r1 = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get('R1'); g.onsuccess = () => res(g.result) } }))
  console.log('1 merge:', r1.description, r1.quantity, r1.quantity === 9 && r1.description === 'New desc' ? 'OK' : 'FAIL')
  // 2. undo count after the quantity was edited since
  await p.goto(U + '#/count/RUN/loc/A-1'); await p.waitForSelector('button[aria-label^="Undo count"]')
  await p.click('button[aria-label^="Undo count"]'); await p.waitForTimeout(400)
  const r2 = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('parts').objectStore('parts').get('R2'); g.onsuccess = () => res(g.result) } }))
  console.log('2 undo kept edit:', r2.quantity, r2.quantity === 12 ? 'OK' : 'FAIL')
  // 3. edit a deleted part
  await p.goto(U + '#/edit/NOPE'); await p.waitForTimeout(600)
  console.log('3 deleted:', await p.textContent('.empty').catch(() => 'BLANK'))
  // 4. backup carries settings, not the lock
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') ?? '{}'); localStorage.setItem('inv.settings', JSON.stringify({ ...s, labelDx: 0.1, blindCount: true, recountOver: 5 })) })
  await p.goto(U + '#/data'); await p.reload(); await p.waitForSelector('text=Make backup')
  const [bk] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Make backup")')])
  await bk.saveAs(S + 'r1.zip')
  require('child_process').execSync(`python3 -c "
import zipfile,json
z=zipfile.ZipFile('${S}r1.zip'); items=[(i,z.read(i.filename)) for i in z.infolist()]; z.close()
o=zipfile.ZipFile('${S}r1.zip','w')
for i,d in items:
  if i.filename=='data.json':
    m=json.loads(d); m['settings']['lockCred']='abc'; d=json.dumps(m).encode()
  o.writestr(i.filename,d)
o.close()"`)
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings')); localStorage.setItem('inv.settings', JSON.stringify({ ...s, labelDx: 0, blindCount: false, recountOver: -1, lockCred: undefined })) })
  await p.reload(); await p.waitForSelector('text=Make backup')
  await p.setInputFiles('input[accept^=".zip"]', S + 'r1.zip')
  await p.waitForSelector('text=Restore backup?'); await p.click('button:has-text("Replace and restore")'); await p.waitForSelector('.ok-note')
  const st = await p.evaluate(() => JSON.parse(localStorage.getItem('inv.settings')))
  console.log('4 settings:', st.labelDx, st.blindCount, st.recountOver, st.lockCred, st.labelDx === 0.1 && st.blindCount && st.recountOver === 5 && !st.lockCred ? 'OK' : 'FAIL')
  console.log('errors:', errs)
  await b.close()
})()
