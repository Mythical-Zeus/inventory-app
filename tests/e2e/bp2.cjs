const { chromium } = require('playwright')
const { execSync } = require('child_process')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const py = (code) => execSync(`python3 -I -c "${code}"`).toString().trim()
;(async () => {
  const b = await chromium.launch()
  const p = await (await b.newContext({ viewport: { width: 384, height: 832 }, acceptDownloads: true })).newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('dialog', (d) => { errs.push('dialog: ' + d.message()); d.accept() })
  await p.goto(U + '#/parts'); await wait(500)
  await p.evaluate(() => new Promise((res) => {
    const c = document.createElement('canvas'); c.width = 10; c.height = 10
    c.toBlob((blob) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'photos'], 'readwrite')
      const base = { manufacturer: '', mfrPartNumber: '', notes: '', whereUsed: '', vendor: 'V', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: true, createdAt: 1, updatedAt: 1, uom: 'EA', quantity: 2, description: 'd', location: 'A' }
      t.objectStore('parts').put({ ...base, id: 'X1', partNumber: 'A/B', cage: '1' }); t.objectStore('parts').put({ ...base, id: 'X2', partNumber: 'A_B', cage: '2', quantity: 3 })
      t.objectStore('photos').put({ partId: 'X1', full: blob, thumb: blob }); t.objectStore('photos').put({ partId: 'X2', full: blob, thumb: blob })
      t.oncomplete = () => { q.result.close(); res() } } }, 'image/jpeg')
  }))
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('inv.settings') ?? '{}'); localStorage.setItem('inv.settings', JSON.stringify({ ...s, lastMcExportAt: 100 })) })
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('parts', 'readwrite'); const st = t.objectStore('parts'); const g = st.get('X2'); g.onsuccess = () => st.put({ ...g.result, updatedAt: 500 }); t.oncomplete = () => { q.result.close(); res() } } }))
  await p.goto(U + '#/data'); await p.reload(); await p.waitForSelector('text=Only changes')
  let [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Only changes")')]); await dl.saveAs(S + 'bp2-chg.xlsx'); await wait(300);
  [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Photos for MC")')]); await dl.saveAs(S + 'bp2.zip'); await wait(300)
  console.log('changes Photo col:', py(`import openpyxl;ws=openpyxl.load_workbook('${S}bp2-chg.xlsx')['Inventory'];print([(r[0],r[14]) for r in ws.iter_rows(min_row=2,values_only=True)])`))
  console.log('full zip:', py(`import zipfile;print(zipfile.ZipFile('${S}bp2.zip').namelist())`))
  py(`import openpyxl;wb=openpyxl.Workbook();ws=wb.active;ws.title='InventoryStockrooms';ws.append(['ItemID','OnHand']);ws.append(['A/B',2]);ws.append(['A_B',4]);wb.save('${S}bp2-oh.xlsx')`)
  await p.setInputFiles('input[aria-label="MC on-hand file"]', S + 'bp2-oh.xlsx'); await wait(800)
  console.log('on-hand no rooms:', (await p.locator('[aria-label="MC on-hand check"] .stats').innerText()).replace(/\n/g, ' '), '|', (await p.locator('.oh-list').first().innerText().catch(() => '')).replace(/\n/g, ' '))
  console.log('errors:', errs); await b.close()
})()
