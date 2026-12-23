# Conectar Mis tareas con tu Google Sheet

## ¿Ya la tenías conectada? Actualizar a la versión 7 (5 minutos)

1. Copiá tu clave actual: en Apps Script, línea `const CLAVE = '…';`. La vas a necesitar.
2. Borrá todo el código y pegá el nuevo `apps-script/Code.gs`.
3. Volvé a poner tu clave en la línea `const CLAVE`, exactamente igual que antes, y guardá.
4. Arriba elegí la función **configurar** y tocá **Ejecutar**. Si pide permisos, aceptalos como la primera vez.
   - En **Listas** aparecen las columnas nuevas: Categoría madre, Categoría, Madre, Color, Equipos, Personas y Motivos de retrabajo, con valores iniciales.
   - En **Tareas** aparece la columna **Retrabajos** (S) y desplegables en TAG, Responsable y Quién lo lleva.
   - Se crea la pestaña **Retrabajos**, con el historial.
   - No se borra nada de lo que ya tenías.
5. **Implementar → Gestionar implementaciones →** lápiz **→ Versión: Nueva versión → Implementar.** La dirección es la misma: no hay que tocar nada en la app.
6. Abrí la app y tocá la nube para sincronizar.

---


Tiempo estimado: 10 minutos, una sola vez.

Al terminar, lo que cambies en la app se ve en la planilla y lo que cargues en la planilla aparece en la app, en el celu y en la compu.

## Antes de empezar

- Tu planilla tiene que estar como **Hojas de cálculo de Google** (no como .xlsx dentro de Drive).
- La pestaña con las tareas se tiene que llamar **Tareas**, y la de los desplegables, **Listas**. Si usan otros nombres, cambialos en las líneas `HOJA` y `LISTAS` del script.

## Paso 1 · Pegar el script

1. Abrí la planilla y andá a **Extensiones → Apps Script**.
2. Se abre un editor con un archivo `Código.gs` que trae unas líneas de ejemplo. Borrá todo.
3. Pegá el contenido completo de `apps-script/Code.gs`.
4. Buscá la línea `const CLAVE = 'CAMBIAME-por-una-clave-larga';` y reemplazá el texto entre comillas por una clave tuya, larga y sin espacios (por ejemplo `dani-tareas-7Kq92xL`). Anotala: la vas a usar en la app.
5. Guardá con el ícono del disquete (o Ctrl + S).

## Paso 2 · Preparar la planilla

1. Arriba del editor, en el selector de funciones, elegí **configurar** y tocá **Ejecutar**.
2. Google te va a pedir permiso: **Revisar permisos** → elegí tu cuenta.
3. Si aparece "Google no verificó esta app", tocá **Configuración avanzada → Ir a (nombre del proyecto) (no seguro)**. Es tu propio script y solo toca esta planilla.
4. Tocá **Permitir**.
5. En la planilla aparece el aviso "Listo: la planilla quedó preparada para la app". El script completó los ID y sumó la columna R, "Sync (no tocar)", que queda oculta.

## Paso 3 · Publicarlo como aplicación web

1. En el editor: **Implementar → Nueva implementación**.
2. En el engranaje de *Seleccionar tipo*, elegí **Aplicación web**.
3. Completá:
   - **Descripción:** Mis tareas
   - **Ejecutar como:** Yo
   - **Quién tiene acceso:** Cualquier usuario (en inglés figura como *Anyone*)
4. Tocá **Implementar** y copiá la **URL de la aplicación web**. Empieza con `https://script.google.com/macros/s/` y termina en `/exec`.

Para probarla, pegá esa dirección en el navegador: tiene que mostrar un texto que dice "El script está publicado".

## Paso 4 · Conectar la app

1. En la app, tocá el engranaje y andá a **Configuración → 07 Planilla de Google**.
2. Pegá la **dirección** y la **clave**.
3. En "Tu nombre en Quién lo lleva" poné **Dani**, exactamente como figura en la planilla.
4. Tocá **Conectar y sincronizar** y después **Guardar**.

Listo. Arriba a la derecha aparece una nube: tocala cuando quieras sincronizar a mano.

## Cómo funciona el día a día

- **Cuándo sincroniza:** al abrir la app, cada minuto mientras está abierta y un par de segundos después de cada cambio.
- **Si editás la planilla a mano:** el script actualiza solo "Última actualización", y la app toma el cambio en la próxima sincronización.
- **Si una tarea se editó en los dos lados:** gana el cambio más reciente.
- **Borrar en la app borra la fila en la planilla.** Si preferís conservar el historial, en vez de borrar cambiale el estado a **Cancelado**.
- **"Lo llevo yo"** muestra las tareas donde "Quién lo lleva" es Dani o está vacío. **"Delegadas"**, las que lleva otra persona.
- **Estados:** salen de la pestaña Listas. Las **pausadas** van a su propia sección y las **terminadas** pasan a Hechas.
- **Tiempo (h):** lo escribe la app con las horas registradas en el timer.

## Si algo falla

| Mensaje en la app | Qué hacer |
|---|---|
| La clave no coincide | Revisá que la clave de la app sea idéntica a la del script, mayúsculas incluidas. |
| No se pudo llegar al script | Revisá la dirección y que en Implementar esté elegido **Cualquier usuario**. |
| No encuentro la pestaña "Tareas" | Renombrá la pestaña o cambiá `HOJA` en el script. |

**Si cambiás el script más adelante:** andá a **Implementar → Gestionar implementaciones**, tocá el lápiz y en *Versión* elegí **Nueva versión** → Implementar. Así la dirección sigue siendo la misma y no hay que tocar la app.

**Seguridad:** quien tenga la dirección y la clave puede leer y editar la planilla. No las publiques ni las subas a GitHub; la app las guarda solo en tu dispositivo.
