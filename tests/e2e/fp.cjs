const { chromium } = require('playwright')
const S = require('path').join(__dirname, '..', '.work') + '/'
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
;(async () => {
  const b = await chromium.launch()
  const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: 384, height: 832 }, deviceScaleFactor: 2 })
  // Simulate Android's barcode reader: returns the AB catalog number only for the AB photo (wide image, tall bars area)
  await ctx.addInitScript(() => {
    window.BarcodeDetector = class { static async getSupportedFormats() { return ['code_128', 'qr_code', 'ean_13'] } async detect(bmp) { return window.__bc ?? [] } }
  })
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message))
  await p.goto(U + '#/parts'); await wait(500)
  const fillWith = async (file, bc) => {
    await p.evaluate((bc) => (window.__bc = bc), bc ?? [])
    const fc = p.waitForEvent('filechooser'); await p.click('button:has-text("Fill from photo")'); await (await fc).setFiles(S + 'labels/' + file)
    const t0 = Date.now(); await p.waitForSelector('.fill-sheet', { timeout: 60000 })
    const rows = await p.$$eval('.fill-row', (rs) => rs.map((r) => `${r.classList.contains('on') ? '[x]' : '[ ]'} ${r.querySelector('label').childNodes[0].textContent}=${r.querySelector('input,textarea').value}`))
    const chips = await p.$$eval('.fill-row:first-child .fill-chips .chip', (c) => c.map((x) => x.textContent))
    console.log(`${file} (${Date.now() - t0} ms):`, rows.join(' | '), '| choices:', chips.join(', '))
  }
  // 1. motor on a new part
  await p.goto(U + '#/new'); await p.waitForSelector('button:has-text("Fill from photo")')
  await fillWith('motor.jpg')
  await p.screenshot({ path: S + 'f1-sheet.png' })
  await p.click('.fill-sheet button.primary'); await wait(300)
  console.log('form after fill:', await p.$$eval('#part-form input', (i) => i.slice(1, 5).map((x) => x.value)), '| photo:', !!(await p.$('.photo-pick img')))
  await p.screenshot({ path: S + 'f2-form.png' })
  await p.click('header button:has-text("Save")'); await p.waitForSelector('.detail, .part-detail, h1'); await wait(400)
  console.log('saved detail title:', await p.textContent('h1'))
  // 2. sideways bearing box
  await p.goto(U + '#/new'); await p.waitForSelector('button:has-text("Fill from photo")')
  await fillWith('bearing.jpg', [{ format: 'ean_13', rawValue: '7316577058361' }])
  await p.click('.fill-sheet button.ghost:has-text("Cancel")')
  // 3. AB with barcode
  await fillWith('ab.jpg', [{ format: 'code_128', rawValue: '100-C23D10' }])
  await p.click('.fill-sheet button.primary'); await wait(200)
  // 4. Edit existing part: filled fields not overwritten by default + already-in-app warning
  await p.click('header button:has-text("Save")'); await wait(600)
  await p.goto(U + '#/new'); await p.waitForSelector('#part-form')
  await p.fill('#part-form label:has-text("Description") input', 'My own words')
  await fillWith('motor.jpg')
  console.log('already warning:', (await p.$eval('.fill-already', (x) => x.innerText.replace(/\n/g, ' ')).catch(() => 'none')))
  await p.screenshot({ path: S + 'f3-existing.png' })
  await p.click('.fill-sheet button.ghost:has-text("Cancel")')
  // 5. Scan screen -> no match -> add as new
  await p.goto(U + '#/scan'); await wait(800)
  const fc = p.waitForEvent('filechooser'); await p.click('.scan button:has-text("Take photo")').catch((e) => console.log('no btn', e.message)); 
  const chooser = await fc.catch(() => null)
  if (chooser) {
    await p.evaluate(() => (window.__bc = []))
    await chooser.setFiles(S + 'labels/bearing.jpg'); await p.waitForSelector('button:has-text("Add as new part")', { timeout: 60000 })
    await p.click('button:has-text("Add as new part")'); await p.waitForSelector('.fill-sheet', { timeout: 60000 })
    console.log('scan handoff sheet PN:', await p.$eval('.fill-row input', (x) => x.value))
  } else console.log('scan: no file button found')
  console.log('errors:', errs)
  await b.close()
})()
