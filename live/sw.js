// Offline-Start der Web-App. tools/webapp-bauen.js setzt KANAL und STAND ein.
// Alle Seiten unter derselben Adresse teilen sich die Zwischenspeicher, deshalb nur eigene (PRE) anfassen.
// Der Zeiger merkt sich den benutzten Stand. Er wechselt erst, wenn der Nutzer eine neue Version übernimmt.
const KANAL = 'live', STAND = '1.8.5-c85fed9b';
const PRE = 'notenlabor-' + KANAL + '-', ZEIGER = PRE + 'zeiger';
const TEILE = ['./', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];

async function aktiv() { const r = await (await caches.open(ZEIGER)).match('aktiv'); return r ? r.text() : null; }
async function setze(v) { await (await caches.open(ZEIGER)).put('aktiv', new Response(v)); }
async function laden() {
  const c = await caches.open(PRE + STAND);
  try { await c.addAll(TEILE.map(u => new Request(u, { cache: 'reload' }))); }
  catch (e) { await caches.delete(PRE + STAND); throw e; }
}
async function liefere(req) {
  const was = req.mode === 'navigate' ? './' : req;
  for (const v of [await aktiv(), STAND]) {
    if (!v || !(await caches.has(PRE + v))) continue;
    const r = await (await caches.open(PRE + v)).match(was, { ignoreSearch: true });
    if (r) return r;
  }
  return fetch(req);
}

self.addEventListener('install', e => e.waitUntil(laden()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  let a = await aktiv();
  if (!a || !(await caches.has(PRE + a))) { a = STAND; await setze(a); }
  for (const k of await caches.keys()) if (k.startsWith(PRE) && ![ZEIGER, PRE + a, PRE + STAND].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(liefere(e.request));
  // Zwischenspeicher verloren gegangen: für den nächsten Start ohne Internet neu füllen
  if (e.request.mode === 'navigate') e.waitUntil(caches.has(PRE + STAND).then(da => da ? null : laden()).catch(() => {}));
});
self.addEventListener('message', e => {
  const port = e.ports[0]; if (!port) return;
  e.waitUntil((async () => {
    try {
      if (e.data === 'stand') port.postMessage({ neu: STAND, aktiv: await aktiv() });
      if (e.data === 'uebernehmen') {
        if (!(await caches.has(PRE + STAND))) await laden();
        await setze(STAND); await self.skipWaiting(); port.postMessage({ ok: true });
      }
    } catch (x) { port.postMessage({ ok: false }); }
  })());
});
