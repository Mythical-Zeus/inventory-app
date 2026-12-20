// Android "Share" into the app: a PDF or photo shared from email, Files or the gallery arrives here as a POST.
// The files are kept in a cache for the app to pick up (#/share), then the app opens.
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url)
  if (event.request.method !== 'POST' || !url.pathname.endsWith('/share-target')) return
  event.respondWith((async () => {
    const back = new URL('./#/share', self.registration.scope).href
    try {
      const form = await event.request.formData()
      const cache = await caches.open('share-inbox')
      for (const k of await cache.keys()) await cache.delete(k)
      const files = form.getAll('files').filter((f) => f && typeof f !== 'string' && f.size > 0)
      let i = 0
      for (const f of files.slice(0, 10)) {
        await cache.put(new Request(`./share-inbox/${i++}`), new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'file'), 'x-at': String(Date.now()) } }))
      }
      const text = [form.get('title'), form.get('text'), form.get('url')].filter((x) => typeof x === 'string' && x.trim()).join('\n')
      if (text) await cache.put(new Request('./share-inbox/text'), new Response(text, { headers: { 'content-type': 'text/plain' } }))
    } catch { /* the app says nothing arrived */ }
    return Response.redirect(back, 303)
  })())
})
