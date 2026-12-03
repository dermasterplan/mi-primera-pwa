// Service worker: guarda los archivos de la app para que funcione sin conexión.
//
// IMPORTANTE: cada vez que cambies algún archivo de la app, subí el número
// de versión (v1 -> v2). Así los usuarios reciben la versión nueva.
const CACHE = 'mi-pwa-v1';

// Archivos que se guardan al instalar. Si agregás archivos nuevos, sumalos acá.
const ARCHIVOS = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

// Instalación: descarga y guarda todos los archivos
self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ARCHIVOS))
  );
  self.skipWaiting();
});

// Activación: borra cachés de versiones anteriores
self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((claves) =>
      Promise.all(
        claves.filter((clave) => clave !== CACHE).map((clave) => caches.delete(clave))
      )
    )
  );
  self.clients.claim();
});

// Pedidos: primero intenta la red (contenido fresco) y, si no hay conexión,
// responde con lo guardado.
self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;

  // Solo se cachean pedidos GET del mismo sitio; el resto pasa directo a la red
  if (pedido.method !== 'GET' || new URL(pedido.url).origin !== self.location.origin) {
    return;
  }

  evento.respondWith(
    fetch(pedido)
      .then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone();
          caches.open(CACHE).then((cache) => cache.put(pedido, copia));
        }
        return respuesta;
      })
      .catch(async () => {
        const guardado = await caches.match(pedido, { ignoreSearch: true });
        if (guardado) return guardado;
        // Navegación a una página no guardada: se muestra la principal
        if (pedido.mode === 'navigate') return caches.match('./index.html');
        return Response.error();
      })
  );
});
