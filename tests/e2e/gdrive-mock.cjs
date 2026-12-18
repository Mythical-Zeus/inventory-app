// A stand-in for Google sign-in and the Drive v3 endpoints the app uses, kept in memory.
module.exports = async function mockGoogle(ctx) {
  const files = new Map() // id -> { id, name, mime, parents, content, modifiedTime, trashed }
  let n = 0, clock = Date.parse('2026-01-01T00:00:00Z')
  const stamp = () => new Date((clock += 1000)).toISOString()
  const calls = []
  await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = { accounts: { oauth2: {
    initTokenClient(c) { return { requestAccessToken() { setTimeout(() => window.__denySignIn ? c.error_callback({ type: 'popup_closed' }) : c.callback({ access_token: 'tok' + Date.now(), expires_in: 3600 }), 20) } } },
    revoke() {} } } }` }))
  await ctx.route('https://www.googleapis.com/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname, m = req.method()
    calls.push(`${m} ${path}${url.searchParams.get('alt') ? '?alt=' + url.searchParams.get('alt') : ''}`)
    if (!req.headers()['authorization']?.startsWith('Bearer tok')) return route.fulfill({ status: 401, body: '{}' })
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) })
    const meta = (f) => ({ id: f.id, modifiedTime: f.modifiedTime, trashed: !!f.trashed })
    if (path === '/drive/v3/about') return json({ user: { emailAddress: 'me@example.com' } })
    if (path === '/drive/v3/files' && m === 'GET') {
      const q = url.searchParams.get('q')
      const name = /name='([^']+)'/.exec(q)?.[1]
      const folder = /mimeType='application\/vnd.google-apps.folder'/.test(q)
      const hit = [...files.values()].filter((f) => !f.trashed && f.name === name && (folder ? f.mime === 'folder' : f.mime !== 'folder')).sort((a, b) => b.modifiedTime.localeCompare(a.modifiedTime))
      return json({ files: hit.slice(0, 1).map(meta) })
    }
    if (path === '/drive/v3/files' && m === 'POST') {
      const body = JSON.parse(req.postData()); const id = 'F' + ++n
      files.set(id, { id, name: body.name, mime: body.mimeType === 'application/vnd.google-apps.folder' ? 'folder' : 'csv', parents: body.parents, content: '', modifiedTime: stamp() })
      return json(meta(files.get(id)))
    }
    if (path === '/upload/drive/v3/files' && m === 'POST') {
      const raw = req.postData(); const parts = raw.split(/--inv[a-z0-9]+/).filter((x) => x.includes('Content-Type'))
      const metaJson = JSON.parse(parts[0].split('\r\n\r\n')[1].trim()); const content = parts[1].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '')
      const id = 'F' + ++n
      files.set(id, { id, name: metaJson.name, mime: 'csv', parents: metaJson.parents, content, modifiedTime: stamp() })
      return json(meta(files.get(id)))
    }
    const fm = /^\/(upload\/)?drive\/v3\/files\/([^/]+)$/.exec(path)
    if (fm) {
      const f = files.get(decodeURIComponent(fm[2]))
      if (!f) return json({ error: 'notFound' }, 404)
      if (m === 'PATCH') { if (api.slowMs) await new Promise((r) => setTimeout(r, api.slowMs)); f.content = req.postData(); f.modifiedTime = stamp(); return json(meta(f)) }
      if (url.searchParams.get('alt') === 'media') return route.fulfill({ status: 200, contentType: 'text/csv', body: f.content })
      return json(meta(f))
    }
    return json({ error: 'unhandled ' + m + ' ' + path }, 500)
  })
  const api = {
    slowMs: 0, files, calls,
    csv: () => [...files.values()].find((f) => f.mime === 'csv' && !f.trashed),
    /** Edit as on the PC: new content, new version stamp. */
    pcSave(content) { const f = this.csv(); f.content = content; f.modifiedTime = stamp() },
  }
  return api
}
