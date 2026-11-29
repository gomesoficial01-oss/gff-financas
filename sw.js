const V = "gff-v6";
const ARQ = ["./", "index.html", "styles.css", "supabase.js", "auth.js", "app.js", "manifest.json", "assets/icon.svg", "assets/icon-192.png", "assets/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => Promise.all(ARQ.map(a => c.add(new Request(a, { cache: "reload" })).catch(() => {}))))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== V).map(n => caches.delete(n)))));
  self.clients.claim();
});
// Sempre busca da rede ignorando o cache do navegador; cache só como reserva offline.
self.addEventListener("fetch", e => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r.mode === "navigate" ? r.url : r, { cache: "no-store" })
    .then(res => { if (res.ok) { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); } return res; })
    .catch(() => caches.match(r)));
});
