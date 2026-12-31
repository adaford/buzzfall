// Keeps a copy of the whole game on the phone, so it opens at once and works
// offline. Every time the game is opened, the files are checked in the
// background and replaced together if any have changed. There is no version
// number to remember: just push. test/site.test.mjs checks the list below.

const CACHE = 'buzzfall';
const FILES = [
  './',
  'styles.css',
  'map.css',
  'manifest.webmanifest',
  'js/audio.js',
  'js/cards.js',
  'js/challenges.js',
  'js/drag.js',
  'js/engine.js',
  'js/fx.js',
  'js/goals.js',
  'js/happenings.js',
  'js/hex.js',
  'js/hud.js',
  'js/icons.js',
  'js/letters.js',
  'js/levels.js',
  'js/lexicon.js',
  'js/main.js',
  'js/map.js',
  'js/perks.js',
  'js/pictures.js',
  'js/ranks.js',
  'js/render.js',
  'js/sprites.js',
  'js/store.js',
  'js/topics.js',
  'js/worlds.js',
  'data/words.txt',
  'fonts/fredoka-500.woff2',
  'fonts/fredoka-700.woff2',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
];

/** Fetch everything; store it only if it all arrived. True if any was replaced. */
async function refresh() {
  const cache = await caches.open(CACHE);
  const fresh = await Promise.all(FILES.map(async (file) => {
    const response = await fetch(file, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`${file}: ${response.status}`);
    const { headers } = response;
    return { file, type: headers.get('content-type'), date: headers.get('last-modified'), body: await response.arrayBuffer() };
  }));
  await checkOneVersion(cache, fresh);
  let replaced = false;
  const changed = [];
  for (const { file, type, body } of fresh) {
    const old = await cache.match(file);
    if (old && sameBytes(await old.arrayBuffer(), body)) continue;
    if (old) replaced = true;
    // GitHub Pages says "keep this for ten minutes". Left on, that label would
    // have the browser reuse the old file instead of asking here for the new.
    changed.push([file, new Response(body, { headers: { 'content-type': type, 'cache-control': 'no-cache' } })]);
  }
  await Promise.all(changed.map(([file, response]) => cache.put(file, response)));
  return replaced;
}

/**
 * For about ten minutes after a push, GitHub can hand out a mixture of old and
 * new files. It dates all files of one push within a few seconds, so a mixture
 * shows: keep the copy we have and look again next time. A mixture that lasts
 * for an hour is no such thing, only a server that dates its files differently.
 */
async function checkOneVersion(cache, files) {
  const dates = files.map(({ date }) => Date.parse(date));
  const oldest = Math.min(...dates);
  const newest = Math.max(...dates);
  if (!(newest - oldest > 30 * 1000)) return; // also when there are no dates
  const mixture = `${oldest} + ${newest}`;
  const note = await (await cache.match('mixture'))?.json();
  if (note?.mixture !== mixture) {
    await cache.put('mixture', new Response(JSON.stringify({ mixture, since: Date.now() })));
  } else if (Date.now() - note.since > 60 * 60 * 1000) return;
  throw new Error('two versions at once');
}

function sameBytes(a, b) {
  if (a.byteLength !== b.byteLength) return false;
  const x = new Uint8Array(a);
  const y = new Uint8Array(b);
  return x.every((byte, i) => byte === y[i]);
}

async function refreshAndTell(clientId) {
  if (!(await refresh())) return;
  if (clientId) await self.clients.get(clientId); // waits for a page still opening
  for (const client of await self.clients.matchAll({ includeUncontrolled: true })) client.postMessage('updated');
}

self.addEventListener('install', (event) => {
  event.waitUntil(refreshAndTell().then(() => self.skipWaiting()));
});

self.addEventListener('message', (event) => {
  if (event.data === 'check') event.waitUntil(refreshAndTell(event.source.id).catch(() => {}));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin) return;
  const home = new URL('./', location).pathname;
  const opening = request.mode === 'navigate';
  // Someone looking at data/words.txt, say, wants the real thing.
  if (opening && pathname !== home && pathname !== `${home}index.html`) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const saved = await cache.match(opening ? './' : request, { ignoreSearch: true });
    return saved ?? fetch(request);
  })());
  if (opening) event.waitUntil(refreshAndTell(event.resultingClientId).catch(() => {}));
});
