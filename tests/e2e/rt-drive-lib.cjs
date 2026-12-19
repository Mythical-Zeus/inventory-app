// Helpers shared by the rt-drive* suites (reliability tests of Google Drive sync). Not a suite itself.
// Every scenario gets its own browser context, so its phone storage and fake Drive start empty.
const mockGoogle = require('./gdrive-mock.cjs')
const U = 'http://localhost:4173/inventory-app/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

/** RFC 4180 reading, enough for checking what the app wrote (quotes, commas, line breaks). */
function parse(text) {
  text = text.replace(/^\ufeff/, '')
  const rows = []; let row = [], f = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++ } else q = false } else f += c }
    else if (c === '"') q = true
    else if (c === ',') { row.push(f); f = '' }
    else if (c === '\r' || c === '\n') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = '' }
    else f += c
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row) }
  return rows.filter((r) => r.some((c) => c !== ''))
}
const cell = (v) => (/[",\r\n]/.test(String(v)) || /^\s|\s$/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v))
const toText = (rs, { bom = true, eol = '\r\n' } = {}) => (bom ? '\ufeff' : '') + rs.map((r) => r.map(cell).join(',')).join(eol) + eol

const BLANK = { manufacturer: '', mfrPartNumber: '', notes: '', whereUsed: '', vendor: '', vendorPn: '', leadTime: '', altNumbers: '', critical: false, specUrl: '', hasPhoto: false, createdAt: 1, updatedAt: 1, uom: 'EA', cage: '1', category: '', location: 'S1', quantity: 1 }
/** Made-up parts: RT0, RT1… (or the given list of partial parts). */
const seed = (p, list) => p.evaluate(([list, BLANK]) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const st = t.objectStore('parts')
  for (const x of list) st.put({ ...BLANK, ...x })
  t.oncomplete = () => { q.result.close(); res() } } }), [list, BLANK])
const many = (n, extra = {}) => Array.from({ length: n }, (_, i) => ({ id: 'RT' + i, partNumber: 'PN-' + i, description: 'Widget ' + i, location: 'B' + (i % 50), quantity: i % 9, ...extra }))
const getAll = (p, store) => p.evaluate((store) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction(store).objectStore(store).getAll(); g.onsuccess = () => { q.result.close(); res(g.result) } } }), store)
const kv = (p, key) => p.evaluate((key) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const g = q.result.transaction('kv').objectStore('kv').get(key); g.onsuccess = () => { q.result.close(); res(g.result?.value) } } }), key)
/** An edit as the app makes it: the record, the "changed" stamp and the event. */
const edit = (p, id, fields) => p.evaluate(([id, fields]) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); const st = t.objectStore('parts'); st.get(id).onsuccess = (e) => st.put({ ...e.target.result, ...fields, updatedAt: Date.now() }); t.oncomplete = () => { q.result.close(); localStorage.setItem('inv.localChangeAt', String(Date.now())); window.dispatchEvent(new Event('inv-part-changed')); res() } } }), [id, fields])
const del = (p, id) => p.evaluate((id) => new Promise((res) => { const q = indexedDB.open('inventory'); q.onsuccess = () => { const t = q.result.transaction(['parts'], 'readwrite'); t.objectStore('parts').delete(id); t.oncomplete = () => { q.result.close(); localStorage.setItem('inv.localChangeAt', String(Date.now())); window.dispatchEvent(new Event('inv-part-changed')); res() } } }), id)
const status = (p) => p.locator('.drive-status .row-title').innerText().catch(() => '?')
const driveError = async (p) => ((await p.locator('.drive-error').count()) ? (await p.locator('.drive-error').innerText()).replace(/\n/g, ' ') : '')

/** A fresh phone with `parts`, connected to an empty fake Drive (so the first sync writes the master). */
async function fresh(browser, parts, errs) {
  const ctx = await browser.newContext({ viewport: { width: 384, height: 832 }, serviceWorkers: 'block' })
  const g = await mockGoogle(ctx)
  const p = await ctx.newPage(); p.setDefaultTimeout(8000)
  p.on('pageerror', (e) => errs.push('pageerror: ' + e.message)); p.on('dialog', (d) => d.accept())
  await p.goto(U + '#/parts'); await wait(500)
  await seed(p, parts)
  await p.goto(U + '#/data'); await p.reload(); await wait(600)
  await p.click('button:has-text("Connect Google Drive")'); await wait(1500)
  // Let the app's own start-up sync check (3 s after opening) pass, so it doesn't land in the middle of a scenario.
  await wait(2000)
  /** The Drive CSV as rows of cells, plus helpers to change it as the PC would. */
  const d = {
    rows: () => parse(g.csv().content),
    header: () => parse(g.csv().content)[0],
    col: (name) => parse(g.csv().content)[0].indexOf(name),
    row: (id) => parse(g.csv().content).find((r) => r[0] === id),
  }
  const sync = async (ms = 1500) => { if (!(await p.url()).includes('#/data')) { await p.goto(U + '#/data'); await wait(500) } await p.click('button:has-text("Sync now")'); await wait(ms) }
  return { ctx, g, p, d, sync }
}

module.exports = { U, wait, parse, toText, seed, many, getAll, kv, edit, del, status, driveError, fresh }
