const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const idb = (p, stores) => p.evaluate((stores) => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const out = {}; let n = stores.length; for (const s of stores) { const g = q.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { out[s] = g.result.map((x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v instanceof Blob ? { size: v.size } : v]))); if (!--n) { q.result.close(); r(out) } } } } }), stores)
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, deviceScaleFactor: 2, acceptDownloads: true })
  await ctx.addInitScript(() => {
    window.NDEFReader = class { async write(m, o) { window.__nfcWritten = m.records[0].data; } async scan() { window.__nfcReader = this } }
    window.webkitSpeechRecognition = class { start() { console.log('START'); window.__rec = this } abort() { console.log('ABORT'); this.onend?.() } stop() { this.onend?.() } }
    window.SpeechRecognition = window.webkitSpeechRecognition
    window.__say = (t) => window.__rec.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: t }], { isFinal: true })] })
  })
  const p = await ctx.newPage(); p.on('console', (m) => m.text().match(/START|ABORT/) && console.log('>', m.text())); const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U + '#/parts'); await wait(600)
  await p.evaluate(() => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts', 'machines'], 'readwrite')
    const mk = (id, pn, loc, qty) => t.objectStore('parts').put({ id, partNumber: pn, description: 'Desc ' + pn, manufacturer: '', mfrPartNumber: '', cage: '1', location: loc, quantity: qty, uom: 'EA', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1 })
    mk('P1', 'BRG-1', 'A-01', 4); mk('P2', 'BELT-1', 'A-01', 2); mk('P3', 'SEAL-1', 'A-01', 10); mk('P4', 'GEAR-1', 'A-02', 1); mk('P5', 'GEAR-2', 'A-02', 1)
    t.objectStore('machines').put({ id: 'M1', name: 'Mixer', area: '', assetNo: '', make: '', model: '', serial: '', notes: '', createdAt: 1, updatedAt: 1 })
    t.oncomplete = () => { q.result.close(); res() } } }))
  await p.reload(); await wait(400)

  // 1 photos
  await p.goto(U + '#/part/P1'); await p.waitForSelector('.gallery, .gal-add, .gal-big, .photo-chip', { timeout: 5000 })
  for (const f of ['labels/motor.jpg', 'labels/bearing.jpg', 'labels/ab.jpg']) {
    const fc = p.waitForEvent('filechooser'); await p.click('.gal-add, .photo-chip'); await (await fc).setFiles(S + f); await wait(1200)
  }
  let d = await idb(p, ['photos', 'extraPhotos', 'parts'])
  console.log('1 photos main/extra:', d.photos.length, d.extraPhotos.length, 'thumbs:', await p.locator('.gal-thumb').count())
  await p.screenshot({ path: S + 'e1-gallery.png', fullPage: true })
  const mainSize = d.photos[0].full.size
  await p.locator('.gal-thumb').nth(2).click(); await p.click('text=Make main'); await wait(500)
  d = await idb(p, ['photos', 'extraPhotos'])
  console.log('   make main swapped:', d.photos[0].full.size !== mainSize, 'extras still', d.extraPhotos.length, 'old main now extra:', d.extraPhotos.some((x) => x.full.size === mainSize))
  await p.locator('.gal-thumb').first().click(); await p.click('.gallery .link.danger-text, button.link.danger-text'); await wait(500)
  d = await idb(p, ['photos', 'extraPhotos', 'parts'])
  console.log('   delete main → promoted:', d.photos.length, d.extraPhotos.length, 'hasPhoto', d.parts.find((x) => x.id === 'P1').hasPhoto)
  const tb = await p.$('.toast button'); if (tb) { await tb.click(); await wait(500) }
  d = await idb(p, ['photos', 'extraPhotos']); console.log('   undo:', d.photos.length, d.extraPhotos.length)
  await p.click('.gal-big'); await p.waitForSelector('.gal-full'); await p.screenshot({ path: S + 'e1-full.png' }); await p.click('.gal-close')

  // 2 backup round trip keeps extras
  await p.goto(U + '#/data'); const [bk] = await Promise.all([p.waitForEvent('download'), p.click('button:has-text("Make backup")')]); await bk.saveAs(S + 'eb.zip')
  await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['extraPhotos'], 'readwrite'); t.objectStore('extraPhotos').clear(); t.oncomplete = () => { q.result.close(); r() } } }))
  await p.setInputFiles('input[accept^=".zip"]', S + 'eb.zip'); await p.click('button:has-text("Replace and restore")'); await p.waitForSelector('.ok-note')
  d = await idb(p, ['photos', 'extraPhotos']); console.log('2 backup restore extras:', d.extraPhotos.length, 'blob ok:', d.extraPhotos.every((x) => x.full.size > 1000 && x.thumb.size > 100))

  // 3 NFC write + read
  await p.goto(U + '#/part/P1'); await p.click('.part-details summary'); await p.click('button:has-text("NFC")'); await wait(400)
  await p.screenshot({ path: S + 'e3-nfc.png' })
  console.log('3 nfc written:', await p.evaluate(() => window.__nfcWritten), '|', await p.textContent('.toast').catch(() => '-'))
  await p.goto(U + '#/shelf/1/A-01'); console.log('   shelf btn:', await p.locator('button:has-text("NFC")').count())
  await p.goto(U + '#/machine/M1'); await wait(300); console.log('   machine btn:', await p.locator('button:has-text("NFC")').count())
  await p.screenshot({ path: S + 'e3-machine.png', fullPage: true })
  await p.goto(U + '#/scan'); await wait(800)
  await p.evaluate(() => window.__nfcReader.onreading({ message: { records: [{ recordType: 'url', data: new DataView(new TextEncoder().encode('https://mythical-zeus.github.io/inventory-app/#/shelf/1/A-02').buffer) }] } }))
  await wait(300); console.log('   nfc tap opened:', await p.evaluate(() => location.hash))

  // 4 voice counting
  await p.goto(U + '#/count'); await p.click('button:has-text("Start")').catch(() => {}); await wait(300)
  const runId = await p.evaluate(() => new Promise((r) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('runs').objectStore('runs').getAll(); g.onsuccess = () => { q.result.close(); r(g.result.find((x) => !x.finishedAt)?.id) } } }))
  console.log('4 run:', !!runId)
  await p.goto(U + `#/count/${runId}/loc/A-01`); await p.click('button[aria-label="Count by voice"]'); await wait(300)
  await p.screenshot({ path: S + 'e4-voice.png' })
  const active = () => p.$eval('.voice-active .row-title', (e) => e.textContent).catch(() => 'none')
  console.log('   first active:', await active())
  await p.evaluate(() => window.__say('same')); await wait(300); console.log('   after same →', await active())
  await p.evaluate(() => window.__say('skip')); await wait(300); console.log('   after skip →', await active())
  await p.evaluate(() => window.__say('I have twelve')); await wait(300); console.log('   after 12 →', await active())
  await p.evaluate(() => window.__say('undo')); await wait(300); console.log('   after undo →', await active())
  await p.evaluate(() => window.__say('seven')); await wait(300); console.log('   after 7 →', await active(), '|', await p.textContent('.voice-bar strong'))
  await p.evaluate(() => window.__say('3')); await wait(300)
  let c = await idb(p, ['counts']); console.log('   counts:', JSON.stringify(c.counts.map((x) => [x.partId, x.counted]).sort()))
  await p.screenshot({ path: S + 'e4-voice2.png' })
  await p.evaluate(() => window.__say('next')); await wait(500); console.log('   next →', await p.evaluate(() => location.hash), 'voice kept:', await p.locator('.voice-bar').count())
  await p.evaluate(() => window.__say('stop')); await wait(300); console.log('   stop → bar:', await p.locator('.voice-bar').count())

  // 5 scanner
  await p.goto(U + '#/parts'); await wait(300); await p.evaluate(() => document.activeElement?.blur())
  await p.keyboard.type('SEAL-1', { delay: 8 }); await p.keyboard.press('Enter'); await wait(600)
  console.log('5 scan search opened:', await p.evaluate(() => location.hash))
  await p.goto(U + '#/more'); await wait(200)
  await p.keyboard.type('https://mythical-zeus.github.io/inventory-app/#/machine/M1', { delay: 3 }); await p.keyboard.press('Enter'); await wait(500)
  console.log('   scan label url:', await p.evaluate(() => location.hash))
  await p.goto(U + '#/parts'); await wait(300); await p.evaluate(() => document.activeElement?.blur())
  await p.keyboard.type('GEAR', { delay: 8 }); await p.keyboard.press('Enter'); await wait(600)
  console.log('   2 hits stays on list:', await p.evaluate(() => location.hash), await p.inputValue('.search input'))
  await p.fill('.search input', 'BELT'); await p.press('.search input', 'Enter'); await wait(400)
  console.log('   enter in search, 1 hit:', await p.evaluate(() => location.hash))
  await p.goto(U + '#/parts'); await wait(300); await p.evaluate(() => document.activeElement?.blur())
  await p.keyboard.type('abc', { delay: 200 }); await p.keyboard.press('Enter'); await wait(300)
  console.log('   slow typing ignored:', await p.evaluate(() => location.hash), JSON.stringify(await p.inputValue('.search input')))

  // 6 lock (virtual authenticator)
  const cdp = await ctx.newCDPSession(p); await cdp.send('WebAuthn.enable')
  await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true } })
  await p.goto(U + '#/settings'); await p.waitForSelector('[aria-label="Fingerprint lock"]')
  await p.click('[aria-label="Fingerprint lock"]'); await wait(800)
  console.log('6 lock on:', await p.getAttribute('[aria-label="Fingerprint lock"]', 'aria-checked'), await p.textContent('.toast').catch(() => '-'))
  await p.screenshot({ path: S + 'e6-settings.png', fullPage: true })
  await p.reload(); await wait(200); const lockedShown = await p.locator('.lock-screen').count()
  await p.screenshot({ path: S + 'e6-lock.png' })
  await p.waitForSelector('.lock-screen', { state: 'detached', timeout: 5000 }).catch(() => {})
  console.log('   reload locked:', lockedShown, 'auto-unlocked:', (await p.locator('.lock-screen').count()) === 0)
  await cdp.send('WebAuthn.setAutomaticPresenceSimulation', { authenticatorId: (await cdp.send('WebAuthn.addVirtualAuthenticator', { options: { protocol: 'ctap2', transport: 'usb', hasUserVerification: true, isUserVerified: true } })).authenticatorId, enabled: false }).catch(() => {})
  await p.click('[aria-label="Fingerprint lock"]'); await wait(300)
  await p.reload(); await wait(400); console.log('   off → no lock:', (await p.locator('.lock-screen').count()) === 0)
  console.log('errors:', errs)
  await b.close()
})()
