// A stand-in for Google sign-in and the Drive v3 endpoints the app uses, kept in memory.
module.exports = async function mockGoogle(ctx) {
  const files = new Map() // id -> { id, name, mime, parents, content, modifiedTime, trashed }
  let n = 0, clock = Date.parse('2026-01-01T00:00:00Z')
  const stamp = () => new Date((clock += 1000)).toISOString()
  const calls = []
  const sessions = new Map()
  await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: `window.google = { accounts: { oauth2: {
    initTokenClient(c) { return { requestAccessToken() { setTimeout(() => window.__denySignIn ? c.error_callback({ type: 'popup_closed' }) : c.callback({ access_token: 'tok' + Date.now(), expires_in: 3600 }), 20) } } },
    revoke() {} } } }` }))
  await ctx.route('https://www.googleapis.com/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname, m = req.method()
    calls.push(`${m} ${path}${url.searchParams.get('alt') ? '?alt=' + url.searchParams.get('alt') : ''}`)
    // (An upload session link carries its own permission, as on Google: no token needed.)
    if (!path.startsWith('/upload/session/') && !req.headers()['authorization']?.startsWith('Bearer tok')) return route.fulfill({ status: 401, body: '{}' })
    const json = (o, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) })
    // Planned failures (tests add them): the first one whose method and path match is used once. { method, path: RegExp, status } or { …, abort: true }
    const fi = api.failures.findIndex((x) => x.method === m && x.path.test(path + url.search))
    if (fi >= 0) { const x = api.failures.splice(fi, 1)[0]; return x.abort ? route.abort('connectionreset') : route.fulfill({ status: x.status, contentType: 'application/json', body: '{}' }) }
    const meta = (f) => ({ id: f.id, modifiedTime: f.modifiedTime, trashed: !!f.trashed })
    if (path === '/drive/v3/about') return json({ user: { emailAddress: 'me@example.com' } })
    if (path === '/drive/v3/files' && m === 'GET') {
      const q = url.searchParams.get('q')
      const name = /name='([^']+)'/.exec(q)?.[1]
      const parent = /'([^']+)' in parents/.exec(q)?.[1]
      const folder = /mimeType='application\/vnd.google-apps.folder'/.test(q)
      const notFolder = /mimeType!='application\/vnd.google-apps.folder'/.test(q)
      const byCreated = /orderBy=createdTime/.test(url.search) || url.searchParams.get('orderBy')?.startsWith('createdTime')
      const hit = [...files.values()].filter((f) => !f.trashed && (name === undefined || f.name === name) && (!parent || f.parents?.includes(parent)) && (folder ? f.mime === 'folder' : notFolder ? f.mime !== 'folder' : true))
        .sort((a, b) => byCreated ? b.n - a.n : b.modifiedTime.localeCompare(a.modifiedTime))
      return json({ files: hit.slice(0, Number(url.searchParams.get('pageSize') ?? 100)).map(meta) })
    }
    // Resumable uploads: open a session (new file or new version), then PUT the bytes to it.
    if (url.searchParams.get('uploadType') === 'resumable') {
      const sid = 'S' + ++n
      const target = /files\/([^/]+)$/.exec(path)?.[1]
      sessions.set(sid, target ? { target } : { meta: JSON.parse(req.postData() || '{}') })
      return route.fulfill({ status: 200, headers: { Location: 'https://www.googleapis.com/upload/session/' + sid, 'Access-Control-Expose-Headers': 'Location', 'Access-Control-Allow-Origin': '*' }, body: '' })
    }
    const sm = /^\/upload\/session\/(S\d+)$/.exec(path)
    if (sm && m === 'PUT') {
      const sess = sessions.get(sm[1]); if (!sess) return json({ error: 'no session' }, 404)
      const body = req.postDataBuffer() ?? Buffer.alloc(0)
      let f
      if (sess.target) { f = files.get(sess.target); f.content = body; f.size = body.length; f.modifiedTime = stamp() }
      else { const id = 'F' + ++n; f = { id, n, name: sess.meta.name, mime: 'bin', parents: sess.meta.parents, content: body, size: body.length, modifiedTime: stamp() }; files.set(id, f) }
      api.uploads.push({ name: f.name, size: f.size, parents: f.parents })
      return json(meta(f))
    }
    if (path === '/drive/v3/files' && m === 'POST') {
      const body = JSON.parse(req.postData()); const id = 'F' + ++n
      files.set(id, { id, n, name: body.name, mime: body.mimeType === 'application/vnd.google-apps.folder' ? 'folder' : 'csv', parents: body.parents, content: '', modifiedTime: stamp() })
      return json(meta(files.get(id)))
    }
    if (path === '/upload/drive/v3/files' && m === 'POST') {
      const raw = req.postData(); const parts = raw.split(/--inv[a-z0-9]+/).filter((x) => x.includes('Content-Type'))
      const metaJson = JSON.parse(parts[0].split('\r\n\r\n')[1].trim()); const content = parts[1].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '')
      const id = 'F' + ++n
      files.set(id, { id, n, name: metaJson.name, mime: 'csv', parents: metaJson.parents, content, modifiedTime: stamp() })
      return json(meta(files.get(id)))
    }
    const fm = /^\/(upload\/)?drive\/v3\/files\/([^/]+)$/.exec(path)
    if (fm) {
      const f = files.get(decodeURIComponent(fm[2]))
      if (!f) return json({ error: 'notFound' }, 404)
      if (m === 'PATCH' && !fm[1]) { Object.assign(f, JSON.parse(req.postData() || '{}')); return json(meta(f)) } // metadata, e.g. { trashed: true }
      if (m === 'PATCH') { if (api.slowMs) await new Promise((r) => setTimeout(r, api.slowMs)); f.content = req.postData(); f.modifiedTime = stamp(); return json(meta(f)) }
      if (url.searchParams.get('alt') === 'media') { if (api.beforeRead) { const cb = api.beforeRead; api.beforeRead = undefined; await cb() } await route.fulfill({ status: 200, contentType: 'text/csv', body: f.content }); if (api.afterRead) { const cb = api.afterRead; api.afterRead = undefined; cb() } return }
      return json(meta(f))
    }
    return json({ error: 'unhandled ' + m + ' ' + path }, 500)
  })
  const api = {
    slowMs: 0, files, calls, uploads: [],
    /** Planned one-off failures, see above. */
    failures: [],
    /** Called once, right after the next time the CSV's content is read (e.g. to save a new version "on the PC" mid-sync). */
    afterRead: undefined,
    /** Awaited once before the CSV's content is sent (e.g. an edit on the phone, or a slow connection, mid-download). */
    beforeRead: undefined,
    /** Live (not binned) files in the folder named `name`. */
    inFolder(name) { const d = [...files.values()].find((f) => f.mime === 'folder' && f.name === name && !f.trashed); return d ? [...files.values()].filter((f) => !f.trashed && f.parents?.includes(d.id)) : [] },
    csv: () => [...files.values()].find((f) => f.mime === 'csv' && !f.trashed),
    /** Edit as on the PC: new content, new version stamp. */
    pcSave(content) { const f = this.csv(); f.content = content; f.modifiedTime = stamp() },
  }
  return api
}
