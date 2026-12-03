# Mis tareas · PWA

Pendientes por voz y timer por tarea, en una sola app instalable.

## Qué hay en la carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Estructura y estilos de la app |
| `app.js` | Toda la lógica: tareas, timer, voz, categorías, copias |
| `manifest.webmanifest` | Nombre, colores e íconos para instalarla |
| `sw.js` | Service worker: la deja funcionando sin conexión |
| `icons/` | Íconos de la app (Android, iPhone, escritorio) |

No necesita compilar nada: se sube la carpeta tal cual.

## Publicarla (elegí una)

La app **tiene que servirse por HTTPS** para instalarse y para usar el micrófono. Las tres opciones de abajo lo dan solas.

**Netlify Drop (la más rápida, 1 minuto)**
1. Entrá a https://app.netlify.com/drop
2. Arrastrá la carpeta `mis-tareas` entera.
3. Te da una URL tipo `https://algo.netlify.app`. Desde la configuración del sitio podés cambiarle el nombre o conectar tu dominio.

**Tu dominio (DerMasterPlan)**
1. Subí la carpeta por FTP o el panel del hosting a una subcarpeta, por ejemplo `/tareas/`.
2. Verificá que el sitio tenga HTTPS activo.
3. Queda en `https://tudominio.com/tareas/`.

**GitHub Pages**
1. Creá un repo y subí los archivos a la raíz.
2. Settings → Pages → Branch `main` / root → Save.

## Instalarla

- **Android (Chrome):** abrí la URL → aparece el botón **Instalar** arriba a la derecha, o menú ⋮ → *Instalar app*.
- **iPhone (Safari):** botón Compartir → *Agregar a pantalla de inicio*.
- **Compu (Chrome o Edge):** ícono de instalar en la barra de direcciones.

## Cómo se usa

- **Pendientes:** escribís o dictás tareas. Con el micrófono abierto cada frase es una tarea; decí *“siguiente tarea”* para separar, *“categoría Casa”* para clasificar, *“terminar dictado”* para cerrar. El círculo marca la tarea como hecha; el play la cronometra.
- **Timer:** el botón amarillo agrega la tarea y arranca el reloj. Una sola tarea corre a la vez. Meta por tanda de 25 o 50 min con aviso de sonido y vibración. Resumen del día, de la semana y por categoría.
- **Opciones (⋯):** exportar e importar una copia `.json`, y borrar todo.

## A tener en cuenta

- **Los datos viven en el navegador de cada dispositivo** (localStorage). No se sincronizan entre el celu y la compu. Para pasar tareas de uno a otro, usá *Exportar* e *Importar*. Si borrás los datos del navegador o desinstalás la app, se pierden: exportá una copia cada tanto.
- **Dictado:** usa el reconocimiento de voz del navegador. Anda bien en Chrome (Android y compu); en Safari/iPhone es más irregular. Necesita conexión.
- **Actualizar la app:** cuando cambies archivos, editá `sw.js` y subí la versión (`mis-tareas-v1` → `mis-tareas-v2`) para que los dispositivos instalados tomen los cambios.

## Personalizar

- **Saludo:** en `app.js`, `USER_NAME = "Dani"`.
- **Categorías iniciales y colores:** `DEFAULT_CATS` y `PALETTE` en `app.js`.
- **Colores de la interfaz:** variables `--pink`, `--teal`, `--mustard`, etc. al principio de `index.html`.

## Próximo paso posible: sincronizar entre dispositivos

Toda la lectura y escritura pasa por las funciones `load()` y `save()` de `app.js`. Para sincronizar alcanza con reemplazarlas por llamadas a un backend (Supabase o Firebase, ambos con plan gratis) y sumar un login.
