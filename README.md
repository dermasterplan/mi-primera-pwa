# Mis tareas · PWA

Pendientes por voz y timer por tarea, en una sola app instalable.

## Novedades v4 bento

- Menú flotante abajo (Pendientes, Timer, Reporte, Configuración) y botón **+** naranja.
- **+**: un toque abre la carga; mantenerlo apretado arranca el dictado.
- Carga en ventana con categoría, fecha, prioridad, persona, equipo, entregable y nota. En Configuración → "Carga de tareas" se puede cambiar por una barra rápida (con los mismos cinco campos).
- Dictado: entiende "urgente", "importante", "prioridad media", "persona Ana", "para Ana", "equipo Trade", "para el viernes", "mañana", "el 15 de enero", "entrega el 30/12".
- Pantalla principal en bento: en curso / progreso, por hacer, hechas y banda de urgentes (filtra al tocarla).
- Estilo Cálido rehecho según el sistema Warm Organic UI (Plus Jakarta Sans, cards planas, chips ámbar, texto grafito sobre naranja).

## Qué hay en la carpeta

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Estructura y estilos de la app |
| `app.js` | Toda la lógica: tareas, timer, voz, categorías, copias |
| `apps-script/Code.gs` | Script para conectar la app con tu Google Sheet (no se sube a GitHub: va en tu planilla) |
| `GUIA-PLANILLA.md` | Paso a paso para conectar la planilla |
| `scenes.js` | Los paisajes de fondo, dibujados por código (funcionan sin conexión) |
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

- **Configuración (⚙):** la primera vez se abre sola. Tiene nombre, fondo (Bosque, Montaña, Mar, Dunas, Noche o una foto tuya), categorías con su color, prueba de micrófono y copias de seguridad.
- **Timer:** reloj circular con la tarea en curso arriba. Abajo: **meta** (libre, 25 o 50 min, con cuenta regresiva), **modo foco** (solo el reloj, a pantalla completa), **sonido** ambiente y **fondo** (cambia de paisaje con un toque).
- **Tu mes (en Timer):** calendario con las horas de cada día, total del mes, navegación a meses anteriores y detalle del día que toques. "Por categoría" también tiene la opción Mes.

- **Pendientes:** escribís o dictás tareas. Con el micrófono abierto cada frase es una tarea; decí *“siguiente tarea”* para separar, *“categoría Casa”* para clasificar, *“terminar dictado”* para cerrar. El círculo marca la tarea como hecha; el play la cronometra.
- **Timer:** el botón amarillo agrega la tarea y arranca el reloj. Una sola tarea corre a la vez. Meta por tanda de 25 o 50 min con aviso de sonido y vibración. Resumen del día, de la semana y por categoría.
- **Pendientes:** vistas **Lo llevo yo / Delegadas / Todas**, orden **Mi orden** (arrastrá la manija ⋮⋮, o usá las flechas del teclado) o **Prioridad**. Cada tarea muestra prioridad y estado (se cambian tocándolos), vencimiento y entregable. El lápiz abre el detalle completo. Por voz: "…prioridad urgente".
- **Filtros (v6):** buscador, categorías **madre** (Trabajo, Personal…) y sus **hijas**. Las madres se definen en Configuración → Categorías.
- **En cada tarea:** prioridad, estado, **fecha de entrega** (abre un calendario), **persona asignada** y **equipo** se cambian tocándolos, sin abrir el detalle. El ⏱ muestra el tiempo registrado.
- **Timer:** tocá la tarea de la pastilla blanca para elegir otra de tus pendientes.
- **Reporte (botón de gráfico):** imagen ejecutiva por semana o mes, vertical u horizontal, de todo el equipo o solo lo tuyo. Título y valores por defecto en Configuración → Reporte.
- **v7:** filtro por **equipo** y **persona**; las categorías sin tareas activas se ocultan del filtro. **Retrabajo:** reabrir una tarea hecha o tocar ↻ "Ronda de cambios" pide un motivo y lo registra (columna Retrabajos y pestaña Retrabajos de la planilla; sección propia en el reporte). **Avisos** del dispositivo (meta del timer y vencimientos) en Configuración. Madres, categorías, equipos y personas se guardan en la pestaña Listas.
- **Planilla de Google:** ver `GUIA-PLANILLA.md`.
- **Copias:** desde Configuración se exporta o importa un `.json`.

## A tener en cuenta

- **Los datos viven en el navegador de cada dispositivo** (localStorage). No se sincronizan entre el celu y la compu. Para pasar tareas de uno a otro, usá *Exportar* e *Importar*. Si borrás los datos del navegador o desinstalás la app, se pierden: exportá una copia cada tanto.
- **Dictado:** usa el reconocimiento de voz del navegador. Anda bien en Chrome y Edge (Android y compu) y en Safari del iPhone. No anda en Firefox ni en la app instalada en la pantalla de inicio del iPhone (limitación de Apple): ahí conviene el micrófono del teclado. Necesita conexión. En Configuración → Micrófono hay una prueba que dice qué falla.
- **Actualizar la app:** cuando cambies archivos, editá `sw.js` y subí la versión (`mis-tareas-v1` → `mis-tareas-v2`) para que los dispositivos instalados tomen los cambios.

## Personalizar

- **Categorías sugeridas en la portada:** `SUGGESTED` en `app.js` (las primeras `PRESELECTED` vienen marcadas).
- **Colores de categorías:** `PALETTE` en `app.js`.
- **Paisajes:** cada uno es una función en `scenes.js`; se pueden ajustar colores o sumar nuevos a la lista `LIST`.
- **Estética general:** variables al principio de `index.html` (`--glass`, `--fg`, tipografía Jost).
- **Colores de la interfaz:** variables `--pink`, `--teal`, `--mustard`, etc. al principio de `index.html`.

## Próximo paso posible: sincronizar entre dispositivos

Toda la lectura y escritura pasa por las funciones `load()` y `save()` de `app.js`. Para sincronizar alcanza con reemplazarlas por llamadas a un backend (Supabase o Firebase, ambos con plan gratis) y sumar un login.
