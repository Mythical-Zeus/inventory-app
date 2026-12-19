const { chromium } = require('playwright')
const fs = require('fs')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const idb = (p, fn, arg) => p.evaluate(fn, arg)
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ viewport: { width: 384, height: 832 }, deviceScaleFactor: 2, acceptDownloads: true })
  const p = await ctx.newPage()
  const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  p.on('dialog', async (d) => { errs.push('DIALOG: ' + d.message()); await d.dismiss() })
  await p.goto(U + '#/parts'); await p.waitForTimeout(500)
  await p.evaluate(() => new Promise(async (res) => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 200
    const g = c.getContext('2d'); g.fillStyle = '#c33'; g.fillRect(0, 0, 300, 200)
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg'))
    const rows = [
      ['AAA1','6205-2RS','Ball bearing, sealed','SKF','1','A-01',12, true],
      ['AAA2','B56','V-belt, "B" section, 56in','Gates','2','R-12',4, false],
      ['AAA3','PSP-104','Prox sensor','Banner','1','A-10',2, false],
    ]
    const q = indexedDB.open('inventory')
    q.onsuccess = () => {
      const t = q.result.transaction(['parts','photos'], 'readwrite')
      rows.forEach((r) => {
        t.objectStore('parts').put({ id: r[0], partNumber: r[1], description: r[2], manufacturer: r[3], mfrPartNumber: '', cage: r[4], location: r[5], quantity: r[6], uom: 'EA', notes: '', hasPhoto: r[7], createdAt: 1, updatedAt: 1 })
        if (r[7]) t.objectStore('photos').put({ partId: r[0], full: blob, thumb: blob })
      })
      t.oncomplete = res
    }
  }))
  await p.goto(U + '#/settings'); await p.reload()
  await p.click('button:has-text("Import & export")')
  await p.waitForSelector('text=Spreadsheet (CSV)')
  // EXPORT
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Export CSV")')])
  await dl.saveAs(S + 'export.csv')
  const csv = fs.readFileSync(S + 'export.csv', 'utf8')
  console.log('EXPORT:\n' + csv)
  // EDIT like a PC would: change qty of B56, add a new row (blank ID), a bad row, a row with comma+newline in notes; drop PSP-104
  const lines = csv.replace(/^\ufeff/, '').trim().split('\r\n')
  const edited = [
    lines[0],
    lines.find((l) => l.startsWith('AAA1')),
    lines.find((l) => l.startsWith('AAA2')).replace(',4,EA,', ',7,EA,'),
    ',NEW-9,"Grease, NLGI #2",Mobil,,Cage 3,Z-1,10,TUBE,"line one\nline two"',
    ',BAD-1,Bad row,,,Cage 9,X,1,EA,',
    ',BAD-2,Bad qty,,,1,X,lots,EA,',
  ].join('\n')
  fs.writeFileSync(S + 'edited.csv', edited)
  await p.setInputFiles('input[accept^=".csv"]', S + 'edited.csv')
  await p.waitForSelector('.sheet-card')
  await p.waitForTimeout(400)
  console.log('preview stats:', await p.$$eval('.stats.four .stat', (e) => e.map((x) => x.innerText.replace('\n', ' '))))
  await p.click('summary:has-text("What changes")')
  console.log('change:', await p.$$eval('.detail-list li', (e) => e.map((x) => x.innerText.replace(/\n/g, ' | '))))
  await p.screenshot({ path: S + 'd1-preview.png' })
  await p.click('.sheet-card button:has-text("Import")')
  await p.waitForSelector('.ok-note')
  console.log('msg:', await p.textContent('.ok-note'))
  const after = await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction('parts').objectStore('parts').getAll(); t.onsuccess = () => res(t.result.map((x) => `${x.partNumber}|cage ${x.cage}|${x.location}|${x.quantity} ${x.uom}|notes=${JSON.stringify(x.notes)}|photo=${x.hasPhoto}`)) } }))
  console.log('after import:', after)
  // BACKUP
  const [bk] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Make backup")')])
  await bk.saveAs(S + 'backup.zip')
  console.log('backup size:', fs.statSync(S + 'backup.zip').size)
  // wipe parts + photos
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts','photos'], 'readwrite'); t.objectStore('parts').clear(); t.objectStore('photos').clear(); t.oncomplete = res } }))
  await p.reload(); await p.waitForSelector('text=Spreadsheet (CSV)')
  await p.setInputFiles('input[accept^=".zip"]', S + 'backup.zip')
  await p.waitForSelector('text=Restore backup?')
  await p.screenshot({ path: S + 'd2-restore.png' })
  await p.click('button:has-text("Replace and restore")')
  await p.waitForSelector('.ok-note')
  console.log('restore msg:', await p.textContent('.ok-note'))
  await p.goto(U + '#/part/AAA1'); await p.waitForSelector('.gal-big img')
  console.log('photo restored and displays:', await p.$eval('.gal-big img', (i) => i.naturalWidth))
  await p.goto(U + '#/data'); await p.waitForTimeout(300)
  await p.screenshot({ path: S + 'd3-data.png' })
  console.log('errors:', errs)
  await b.close()
})()
