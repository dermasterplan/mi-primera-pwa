// ------------------------------------------------------------
// 1. Registrar el service worker (lo que la hace funcionar offline)
// ------------------------------------------------------------
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('sw.js')
      .catch((error) => console.error('No se pudo registrar el service worker:', error));
  });
}

// ------------------------------------------------------------
// 2. Botón "Instalar app" (Chrome, Edge, Android)
// ------------------------------------------------------------
const btnInstalar = document.getElementById('btn-instalar');
let eventoInstalacion = null;

// Chrome avisa con este evento cuando la app cumple los requisitos para instalarse
window.addEventListener('beforeinstallprompt', (evento) => {
  evento.preventDefault();
  eventoInstalacion = evento;
  btnInstalar.hidden = false;
});

btnInstalar.addEventListener('click', async () => {
  if (!eventoInstalacion) return;
  eventoInstalacion.prompt();
  await eventoInstalacion.userChoice;
  eventoInstalacion = null;
  btnInstalar.hidden = true;
});

window.addEventListener('appinstalled', () => {
  btnInstalar.hidden = true;
});

// ------------------------------------------------------------
// 3. Ayuda para iPhone / iPad (Safari no dispara beforeinstallprompt)
// ------------------------------------------------------------
const esIOS =
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const yaInstalada =
  window.matchMedia('(display-mode: standalone)').matches ||
  window.navigator.standalone === true;

if (esIOS && !yaInstalada) {
  document.getElementById('ayuda-ios').hidden = false;
}

// ------------------------------------------------------------
// 4. Indicador de conexión
// ------------------------------------------------------------
const estado = document.getElementById('estado');

function actualizarEstado() {
  const online = navigator.onLine;
  estado.textContent = online ? 'En línea' : 'Sin conexión';
  estado.className = 'estado ' + (online ? 'online' : 'offline');
}

window.addEventListener('online', actualizarEstado);
window.addEventListener('offline', actualizarEstado);
actualizarEstado();
