// Desk Reps: keeps the whole app on the phone. Version and file list are filled in by the build.
const PREFIX = 'desk-reps-';
const CACHE = PREFIX + 'e7c325b71d';
const FILES = {"./": "d7518c92b0c70da07cca90457079e2c42d9908a2ed35c3413a79cca14083bca4", "manifest.webmanifest": "eba5e1fb383d9b14a39a83b9c56c44f79d1a42c6cdba49c7c683e5722721bd2f", "icon-180.png": "4d2471b24a5bf11737c6eadea39fea35f51d189713b5c672b1e0cd4b2fc86775", "icon-192.png": "0de718a5dddfd021d7c11ff3e4799daf28b26b3751b440c60ae63e900ce72d8e", "icon-512.png": "9ac1527bc9ee9c4ef1583bd4082f278865aba9625af5debba704c066851f9a91", "splash.png": "b187d5083373477094a4419adbf0bcfd1e047a2c93763bcd899749393309b155"}; // { './': 'sha256 hex', 'app.js': '...', ... }
const url = f => new URL(f, self.registration.scope).href;

// Fetch one file past the HTTP cache and refuse it unless it is exactly the file of this version.
async function getExact(f) {
  const res = await fetch(new Request(url(f), { cache: 'reload' }));
  if (!res.ok || res.redirected) throw new Error(f + ' ' + res.status);
  const sum = await crypto.subtle.digest('SHA-256', await res.clone().arrayBuffer());
  const hex = [...new Uint8Array(sum)].map(b => b.toString(16).padStart(2, '0')).join('');
  if (hex !== FILES[f]) throw new Error(f + ' is from another version');
  return res;
}

// Download what is missing. Nothing is stored until every missing file is in and correct.
async function fill() {
  const cache = await caches.open(CACHE);
  const missing = [];
  for (const f of Object.keys(FILES)) if (!(await cache.match(url(f)))) missing.push(f);
  const got = await Promise.all(missing.map(async f => [f, await getExact(f)]));
  for (const [f, res] of got) await cache.put(url(f), res);
}

self.addEventListener('install', e => e.waitUntil((async () => {
  try { await fill(); } catch (err) { await caches.delete(CACHE); throw err; }
  // no skipWaiting here: the old version keeps running until the page asks
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys())
    if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k); // only our own
  await self.clients.claim();
})()));

self.addEventListener('message', e => {
  if (e.data === 'activate') e.waitUntil(self.skipWaiting());
  if (e.data === 'check') e.waitUntil(
    fill().then(() => true, () => false).then(ok => e.ports[0]?.postMessage({ ok, version: CACHE })));
});

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return;
  const key = e.request.mode === 'navigate' ? url('./') : u.origin + u.pathname;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(key)) || fetch(e.request);
  })());
});
