const CACHE = "gwa-cliente-v12";
const BASE = self.location.pathname.replace(/\/sw\.js$/, "");
// Solo lo necesario para abrir la app de clientes sin red. asesor.html y pago-exitoso.html
// no se precargan: funcionan con red y, si se visitan, quedan en caché como cualquier navegación.
const ASSETS = [BASE + "/", BASE + "/index.html", BASE + "/educacion.js", BASE + "/educacion.css", BASE + "/origen-gwa.js", BASE + "/logo-color.png", BASE + "/manifest.json"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ));
  self.clients.claim();
});

function guardar(req, resp) {
  if (resp && resp.ok && resp.type === "basic") {
    const copia = resp.clone();
    caches.open(CACHE).then(c => c.put(req, copia)).catch(() => {});
  }
  return resp;
}

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Solo el mismo origen: webhooks (app.rioagencymarketing.com), fuentes, Bold, etc. van directo a la red
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    // Navegación: red primero (sin caché HTTP) y se actualiza la caché; sin red, caché y luego index.html
    e.respondWith(
      fetch(req, { cache: "no-cache" })
        .then(resp => guardar(req, resp))
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then(r => r || (/\/asesor\.html$/.test(url.pathname) ? Response.error() : caches.match(BASE + "/index.html"))))
    );
    return;
  }

  // Scripts y estilos: red primero (sin caché HTTP) para no quedar con versiones viejas; sin red, caché
  if (/\.(js|css)$/.test(url.pathname)) {
    e.respondWith(
      fetch(req, { cache: "no-cache" })
        .then(resp => guardar(req, resp))
        .catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || Response.error()))
    );
    return;
  }

  // Resto de recursos estáticos (imágenes, manifest): stale-while-revalidate
  e.respondWith(
    caches.match(req).then(enCache => {
      const red = fetch(req).then(resp => guardar(req, resp)).catch(() => enCache || Response.error());
      return enCache || red;
    })
  );
});
