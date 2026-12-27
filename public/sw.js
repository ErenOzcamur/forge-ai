// Network first; the last good copy of the app shell opens without a connection.
const CACHE = 'forge-v1'
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) caches.open(CACHE).then((c) => c.put(request, response.clone())).catch(() => {})
        return response
      })
      .catch(() => caches.match(request).then((hit) => hit ?? Response.error())),
  )
})
