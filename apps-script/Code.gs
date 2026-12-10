/**
 * Mis tareas · conexión con Google Sheets
 * ---------------------------------------
 * Este script vive dentro de tu planilla y hace de puente con la app.
 * 1) Cambiá la CLAVE de abajo por una tuya (la misma que vas a poner en la app).
 * 2) Ejecutá una vez la función "configurar" (menú de arriba → Ejecutar).
 * 3) Implementar → Nueva implementación → Aplicación web
 *    · Ejecutar como: Yo   · Quién tiene acceso: Cualquier usuario
 * La guía paso a paso está en GUIA-PLANILLA.md.
 */

const CLAVE = 'CAMBIAME-por-una-clave-larga';   // ← cambiala
const HOJA = 'Tareas';
const LISTAS = 'Listas';

// Columnas de la pestaña Tareas (1 = A)
const C = {
  tag: 1, name: 2, resp: 3, deliv: 4, prio: 5, owner: 6, status: 7, note: 8,
  reqAt: 9, dueAt: 10, upd: 13, id: 15, hours: 16, order: 17, ts: 18
};
const ANCHO = 18; // A..R

/* ---------- puntos de entrada ---------- */

function doGet() {
  return salida({ ok: true, app: 'Mis tareas', mensaje: 'El script está publicado. Ahora conectalo desde la app.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.key !== CLAVE) return salida({ ok: false, error: 'clave' });
    if (req.action !== 'sync') return salida({ ok: false, error: 'acción desconocida' });
    const hoja = hojaTareas();
    aplicarBorrados(hoja, req.deleted || []);
    aplicarCambios(hoja, req.changes || []);
    return salida({ ok: true, rows: leerFilas(hoja), lists: leerListas(), now: Date.now() });
  } catch (err) {
    return salida({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// Cuando editás la planilla a mano: marca la fecha de actualización y le pone ID a las filas nuevas.
function onEdit(e) {
  if (!e || !e.range) return;
  const hoja = e.range.getSheet();
  if (hoja.getName() !== HOJA) return;
  const r0 = e.range.getRow(), c0 = e.range.getColumn(), c1 = e.range.getLastColumn();
  if (r0 < 2 || c0 > C.dueAt && c0 !== C.order) return; // solo columnas de datos (A..J) u Orden
  const n = e.range.getNumRows();
  const ahora = new Date();
  for (let i = 0; i < n; i++) {
    const r = r0 + i;
    const nombre = hoja.getRange(r, C.name).getValue();
    if (!nombre) continue;
    hoja.getRange(r, C.upd).setValue(soloFecha(ahora));
    hoja.getRange(r, C.ts).setValue(ahora.getTime());
    if (!hoja.getRange(r, C.id).getValue()) hoja.getRange(r, C.id).setValue(nuevoId());
  }
}

// Ejecutala una vez: arma los encabezados que faltan, pone IDs y oculta las columnas técnicas.
function configurar() {
  const hoja = hojaTareas();
  const heads = { 15: 'ID', 16: 'Tiempo (h)', 17: 'Orden', 18: 'Sync (no tocar)' };
  Object.keys(heads).forEach(function (c) {
    const cel = hoja.getRange(1, +c);
    if (!cel.getValue()) cel.setValue(heads[c]);
  });
  const last = ultimaFila(hoja);
  if (last >= 2) {
    const ids = hoja.getRange(2, C.id, last - 1, 1).getValues();
    const names = hoja.getRange(2, C.name, last - 1, 1).getValues();
    let cambio = false;
    for (let i = 0; i < ids.length; i++) {
      if (names[i][0] && !ids[i][0]) { ids[i][0] = nuevoId(); cambio = true; }
    }
    if (cambio) hoja.getRange(2, C.id, last - 1, 1).setValues(ids);
  }
  hoja.hideColumns(C.ts);
  SpreadsheetApp.getActive().toast('Listo: la planilla quedó preparada para la app.', 'Mis tareas', 6);
}

/* ---------- escritura ---------- */

function aplicarBorrados(hoja, ids) {
  if (!ids.length) return;
  const mapa = indicePorId(hoja);
  const filas = ids.map(function (id) { return mapa[id]; }).filter(Boolean).sort(function (a, b) { return b - a; });
  filas.forEach(function (r) { hoja.deleteRow(r); });
}

function aplicarCambios(hoja, cambios) {
  if (!cambios.length) return;
  let mapa = indicePorId(hoja);
  const ahora = Date.now();
  cambios.forEach(function (ch) {
    if (!ch || !ch.id || !ch.name) return;
    let r = mapa[ch.id];
    if (r) {
      const tsHoja = Number(hoja.getRange(r, C.ts).getValue()) || 0;
      if (tsHoja > Number(ch.upd || 0)) return; // la planilla es más nueva: gana la planilla
    } else {
      r = filaLibre(hoja);
      mapa[ch.id] = r;
    }
    const ts = Math.min(Number(ch.upd) || ahora, ahora);
    const pedidoActual = hoja.getRange(r, C.reqAt).getValue();
    hoja.getRange(r, 1, 1, C.dueAt).setValues([[
      ch.tag || '', ch.name, ch.resp || '', ch.deliv || '', ch.prio || '', ch.owner || '',
      ch.status || '', ch.note || '', pedidoActual || aFecha(ch.reqAt) || soloFecha(new Date()), aFecha(ch.dueAt)
    ]]);
    hoja.getRange(r, C.upd).setValue(soloFecha(new Date(ts)));
    hoja.getRange(r, C.id, 1, 4).setValues([[ch.id, Number(ch.hours) || 0, ch.order === '' || ch.order == null ? '' : Number(ch.order), ts]]);
  });
}

/* ---------- lectura ---------- */

function leerFilas(hoja) {
  const last = ultimaFila(hoja);
  if (last < 2) return [];
  const datos = hoja.getRange(2, 1, last - 1, ANCHO).getValues();
  const out = [];
  const faltan = [];
  datos.forEach(function (f, i) {
    if (!f[C.name - 1]) return;
    let id = f[C.id - 1];
    if (!id) { id = nuevoId(); faltan.push([i + 2, id]); }
    let ts = Number(f[C.ts - 1]) || 0;
    if (!ts && f[C.upd - 1] instanceof Date) ts = f[C.upd - 1].getTime();
    out.push({
      id: String(id), tag: texto(f[C.tag - 1]), name: texto(f[C.name - 1]), resp: texto(f[C.resp - 1]), deliv: texto(f[C.deliv - 1]),
      prio: texto(f[C.prio - 1]), owner: texto(f[C.owner - 1]), status: texto(f[C.status - 1]), note: texto(f[C.note - 1]),
      reqAt: aTexto(f[C.reqAt - 1]), dueAt: aTexto(f[C.dueAt - 1]), upd: ts,
      hours: Number(f[C.hours - 1]) || 0, order: f[C.order - 1] === '' ? '' : Number(f[C.order - 1])
    });
  });
  faltan.forEach(function (x) { hoja.getRange(x[0], C.id).setValue(x[1]); });
  return out;
}

function leerListas() {
  const h = SpreadsheetApp.getActive().getSheetByName(LISTAS);
  if (!h || h.getLastRow() < 2) return null;
  const v = h.getRange(2, 1, h.getLastRow() - 1, 3).getValues();
  return {
    prios: v.map(function (f) { return texto(f[0]); }).filter(String),
    statuses: v.filter(function (f) { return texto(f[1]); }).map(function (f) {
      const t = texto(f[2]).toLowerCase();
      return { name: texto(f[1]), type: ['activa', 'pausada', 'terminada'].indexOf(t) !== -1 ? t : 'activa' };
    })
  };
}

/* ---------- utilidades ---------- */

function hojaTareas() {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA);
  if (!h) throw new Error('No encuentro la pestaña "' + HOJA + '". Revisá el nombre en el script.');
  return h;
}
// Última fila con una tarea (ignora filas que solo tienen fórmulas)
function ultimaFila(hoja) {
  const max = hoja.getLastRow();
  if (max < 2) return 1;
  const v = hoja.getRange(2, C.name, max - 1, 1).getValues();
  for (let i = v.length - 1; i >= 0; i--) if (v[i][0] !== '') return i + 2;
  return 1;
}
function filaLibre(hoja) {
  const max = hoja.getMaxRows();
  const v = hoja.getRange(2, 1, Math.max(max - 1, 1), C.id).getValues();
  for (let i = 0; i < v.length; i++) {
    if (v[i][C.name - 1] === '' && v[i][C.id - 1] === '' && v[i][C.tag - 1] === '') return i + 2;
  }
  hoja.insertRowAfter(max);
  return max + 1;
}
function indicePorId(hoja) {
  const last = ultimaFila(hoja), mapa = {};
  if (last < 2) return mapa;
  const v = hoja.getRange(2, C.id, last - 1, 1).getValues();
  v.forEach(function (f, i) { if (f[0]) mapa[String(f[0])] = i + 2; });
  return mapa;
}
function nuevoId() { return 's' + Utilities.getUuid().replace(/-/g, '').slice(0, 10); }
function texto(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function soloFecha(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function aFecha(s) {
  if (!s) return '';
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : '';
}
function aTexto(v) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActive().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
  const m = String(v || '').match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); }
  return '';
}
function salida(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
