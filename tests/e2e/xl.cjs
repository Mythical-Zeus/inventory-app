const { chromium } = require('playwright')
const fs = require('fs')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 384, height: 832 }, acceptDownloads: true })
  const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => console.log('PAGEERR', e.message, e.stack)); 0
  await p.goto(U + '#/parts'); await p.waitForTimeout(500)
  await p.evaluate(() => new Promise((res) => {
    const rows = [['X1','0042','Seal kit','A-1',3,'EA'],['X2','1-8','Grease 1/2″ fitting — brass…','A-2',5,'EA'],['X3','HOSE-7','Hose “R2”','A-3',7,'FT']]
    const q = indexedDB.open('inventory')
    q.onsuccess = () => {
      const t = q.result.transaction('parts', 'readwrite')
      rows.forEach((r) => t.objectStore('parts').put({ id: r[0], partNumber: r[1], description: r[2], manufacturer: '', mfrPartNumber: '', cage: '1', location: r[3], quantity: r[4], uom: r[5], notes: '', hasPhoto: false, createdAt: 1, updatedAt: 1 }))
      t.oncomplete = res
    }
  }))
  await p.goto(U + '#/data'); await p.reload(); await p.waitForTimeout(500)
  fs.writeFileSync(S + 'xl.csv', ['ID,Part Number,Description,Cage,Location,Quantity,Unit', 'X1,42,Seal kit,1,A-1,3,EA', 'X2,8-Jan,Grease 1/2″ fitting — brass…,1,A-2,5,EA', 'X3,HOSE-7,Hose R2,1,A-3,,', ',NEW-1,New thing,1,B-1,,'].join('\r\n'))
  await p.setInputFiles('input[accept^=".csv"]', S + 'xl.csv')
  await p.waitForTimeout(1500); console.log('page:', (await p.innerText('main').catch(()=>p.innerText('body'))).slice(0,600)); await p.waitForSelector('.sheet-card')
  console.log('excel warn:', await p.$eval('.excel-warn', (e) => e.innerText).catch(() => 'NONE'))
  await p.screenshot({ path: S + 'xl1.png' })
  await p.click('.sheet-card button:has-text("Import")')
  await p.waitForSelector('.ok-note')
  const after = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('parts').objectStore('parts').getAll(); t.onsuccess = () => res(t.result.map((x) => `${x.partNumber}|${x.quantity} ${x.uom}`)) } }))
  console.log('after:', after)
  await p.goto(U + '#/part/X2'); await p.waitForSelector('.qty-big')
  await p.click('button:has-text("label")'); await p.waitForSelector('.label-dock')
  await p.click('.label-dock .btn.primary'); await p.waitForSelector('a:has-text("Download PDF")')
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('a:has-text("Download PDF")')])
  await dl.saveAs(S + 'xl.pdf')
  console.log('errors:', errs)
  await b.close()
})()
