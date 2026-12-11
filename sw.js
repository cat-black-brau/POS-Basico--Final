const CACHE_NAME = "pos-joyeria-v7";
const ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icon.svg",
  "./icon-192.png",
  "./icon-512.png",
  "./modelo/config.js",
  "./modelo/ConexionSupabase.js",
  "./controlador/ClassAuth.js",
  "./controlador/ClassSuperAdmin.js",
  "./controlador/ClassInventario.js",
  "./controlador/ClassVenta.js",
  "./controlador/ClassUsuario.js",
  "./vista/InterfazUI.js",
  "./vista/superadmin.html",
  "./vista/admin.html",
  "./vista/gerente.html",
  "./vista/cajero.html",
  "./vista/bloqueado.html",
  "./vista/js/login.js",
  "./vista/js/superadmin.js",
  "./vista/js/panel-joyeria.js",
  "./vista/js/bloqueado.js"
];

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(e.request, clone)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});