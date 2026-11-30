const V = "gff-v8";
const CDN = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js";
const ARQ = ["./", "index.html", "styles.css", "supabase.js", "auth.js", "app.js", "manifest.json", "icon-192.png", "icon-512.png", CDN];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => Promise.all(ARQ.map(a => c.add(new Request(a, { cache: "reload" })).catch(() => {}))))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== V).map(n => caches.delete(n)))));
  self.clients.claim();
});
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET") return;
  if (r.url === CDN) { e.respondWith(caches.match(r).then(c => c || fetch(r).then(res => { const x = res.clone(); caches.open(V).then(k => k.put(r, x)); return res; }))); return; }
  if (new URL(r.url).origin !== location.origin) return;
  // Rede primeiro, sem cache do navegador; cache só como reserva offline.
  e.respondWith(fetch(r.mode === "navigate" ? r.url : r, { cache: "no-store" })
    .then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; })
    .catch(() => caches.match(r).then(x => x || caches.match("index.html"))));
});
