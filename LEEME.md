# Mi primera PWA

Proyecto base de una Progressive Web App: instalable desde Chrome y con funcionamiento sin conexión.

## Qué hay en la carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html` | La página. Acá va tu contenido. |
| `styles.css` | El diseño (modo claro y oscuro automáticos). |
| `app.js` | Registra el service worker y maneja el botón "Instalar". |
| `manifest.json` | La "ficha" de la app: nombre, ícono, colores. |
| `sw.js` | Service worker: guarda los archivos para que funcione offline. |
| `icons/` | Íconos de la app (provisorios, reemplazalos por los tuyos). |

## Cómo publicarla

Una PWA necesita HTTPS, así que no alcanza con abrir `index.html` con doble clic.

**Opción rápida (sin cuenta de GitHub):** subí la carpeta completa a un hosting estático
como Netlify, Vercel o Cloudflare Pages. Todos tienen plan gratuito y dan HTTPS automático.

**Con GitHub Pages:**
1. Creá un repositorio y subí todos los archivos de esta carpeta.
2. En el repositorio: Settings → Pages → Source: rama `main`, carpeta `/ (root)`.
3. En un par de minutos queda publicada en `https://TU-USUARIO.github.io/NOMBRE-REPO/`.

## Cómo probar que funciona

1. Abrí la URL en Chrome: tiene que aparecer el botón **Instalar app**
   (o el ícono de instalar en la barra de direcciones).
2. Instalala: se abre en su propia ventana, sin barra del navegador.
3. Cortá el wifi y volvé a abrirla: tiene que cargar igual.
4. Para revisar el detalle: F12 → pestaña **Application** → **Manifest** y **Service workers**.

## Cómo personalizarla

- **Nombre:** cambialo en `manifest.json` (`name`, `short_name`) y en `index.html`
  (`<title>` y `apple-mobile-web-app-title`).
- **Colores:** `theme_color` y `background_color` en `manifest.json`, `theme-color`
  en `index.html` y las variables al principio de `styles.css`.
- **Íconos:** reemplazá los PNG de `icons/` manteniendo nombres y tamaños
  (192, 512, 512 maskable y 180 para Apple).
- **Contenido:** el bloque marcado como "ACÁ VA TU CONTENIDO" en `index.html`.

## Regla importante al actualizar

Cada vez que cambies archivos, subí la versión en `sw.js`
(`mi-pwa-v1` → `mi-pwa-v2`). Si agregás archivos nuevos, sumalos a la lista `ARCHIVOS`.
