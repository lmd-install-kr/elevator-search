// 인터넷이 없을 때도 열리게 화면과, 한 번 쓴 지역의 정보 파일을 휴대폰에 남긴다.
// 화면은 늘 새것을 먼저 받아 보고, 4초 안에 안 되면 남겨 둔 것을 쓴다. 정보 파일은 주소의 v(버전)가 같으면 남겨 둔 것을 쓴다.
const BOX = 'lift-1';
self.addEventListener('install', e => e.waitUntil(caches.open(BOX).then(c => c.add(new Request('./', { cache: 'reload' }))).then(() => skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(clients.claim()));

async function page(q) {
  const box = await caches.open(BOX), old = await box.match('./');
  const now = fetch(q).then(async r => { if (r.ok) await box.put('./', r.clone()); return r; });
  if (!old) return now;
  now.catch(() => {});
  return Promise.race([now, new Promise(f => setTimeout(f, 4000, old))]).catch(() => old);
}

const saving = new Map();
// 정보 파일을 통째로 받아 두고, 같은 파일의 예전 버전은 지운다.
function save(url) {
  if (!saving.has(url)) saving.set(url, (async () => {
    const r = await fetch(url);
    if (r.status !== 200) return;
    const box = await caches.open(BOX), path = new URL(url).pathname;
    await box.put(url, r);
    for (const k of await box.keys()) if (new URL(k.url).pathname === path && k.url !== url) await box.delete(k);
  })().catch(() => {}).finally(() => saving.delete(url)));
  return saving.get(url);
}
async function pack(e) {
  const url = e.request.url, r = await (await caches.open(BOX)).match(url);
  if (!r) { e.waitUntil(save(url)); return fetch(e.request); }
  const m = /^bytes=(\d+)-(\d+)$/.exec(e.request.headers.get('range') || '');
  if (!m) return r;
  const b = await r.blob(), piece = b.slice(+m[1], +m[2] + 1);
  return new Response(piece, { status: 206, headers: { 'content-type': 'application/octet-stream', 'content-length': piece.size, 'content-range': `bytes ${m[1]}-${m[2]}/${b.size}` } });
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (e.request.mode === 'navigate') e.respondWith(page(e.request));
  else if (/\/s\d+\.bin$/.test(u.pathname)) e.respondWith(pack(e));
});
