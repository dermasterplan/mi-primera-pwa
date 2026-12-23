/**
 * Mis tareas · conexión con Google Sheets · versión 7
 * ---------------------------------------------------
 * Este script vive dentro de tu planilla y hace de puente con la app.
 * 1) Cambiá la CLAVE de abajo por la tuya (la misma que pusiste en la app).
 * 2) Ejecutá una vez la función "configurar" (selector de arriba → configurar → Ejecutar).
 *    Agrega lo que falte sin borrar nada: columnas nuevas en Tareas y Listas,
 *    la pestaña Retrabajos y los desplegables.
 * 3) Implementar → Gestionar implementaciones → lápiz → Versión: Nueva versión → Implementar.
 *    La dirección no cambia.
 */

const CLAVE = 'CAMBIAME-por-una-clave-larga';   // ← tu clave
const HOJA = 'Tareas';
const LISTAS = 'Listas';
const RETRABAJOS = 'Retrabajos';

// Columnas de la pestaña Tareas (1 = A)
const C = {
  tag: 1, name: 2, resp: 3, deliv: 4, prio: 5, owner: 6, status: 7, note: 8,
  reqAt: 9, dueAt: 10, upd: 13, id: 15, hours: 16, order: 17, ts: 18, rework: 19
};
const ANCHO = 19; // A..S

// Columnas de la pestaña Listas
const L = { prio: 1, status: 2, type: 3, parent: 5, cat: 6, catParent: 7, catColor: 8, team: 9, person: 10, reason: 11 };

const POR_DEFECTO = {
  parents: ['Trabajo', 'Personal'],
  teams: ['Medios', 'Digital', 'Comunicaciones', 'Trade', 'Ecommerce', 'Compras', 'Juan', 'Ana'],
  reasons: ['Cambio de brief', 'Error interno', 'Falta de información', 'Feedback de aprobación', 'Cambio de prioridad']
};
const COLORES = ['#8f88e6', '#ec6489', '#3e8e7d', '#f3b53f', '#f39257', '#5aa9e6', '#6dbb6a', '#b07a5a', '#e5484d', '#2f3d7a', '#d6409f', '#7a7a72'];
const PALABRAS_PERSONAL = ['casa', 'personal', 'familia', 'salud', 'gym', 'compras personales', 'estudio', 'bebe', 'bebé', 'hogar'];

/* ---------- puntos de entrada ---------- */

function doGet() {
  return salida({ ok: true, app: 'Mis tareas', version: 7, mensaje: 'El script está publicado. Ahora conectalo desde la app.' });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (req.key !== CLAVE) return salida({ ok: false, error: 'clave' });
    if (req.action !== 'sync') return salida({ ok: false, error: 'acción desconocida' });
    const hoja = hojaTareas();
    if (req.lists) escribirListas(req.lists);
    aplicarBorrados(hoja, req.deleted || []);
    aplicarCambios(hoja, req.changes || []);
    const enviados = guardarEventos(req.events || []);
    return salida({ ok: true, version: 7, rows: leerFilas(hoja), lists: leerListas(), events: leerEventos(), sentEvents: enviados, now: Date.now() });
  } catch (err) {
    return salida({ ok: false, error: String(err && err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// Cuando editás la pestaña Tareas a mano: marca la fecha de actualización y le pone ID a las filas nuevas.
function onEdit(e) {
  if (!e || !e.range) return;
  const hoja = e.range.getSheet();
  if (hoja.getName() !== HOJA) return;
  const r0 = e.range.getRow(), c0 = e.range.getColumn();
  if (r0 < 2 || (c0 > C.dueAt && c0 !== C.order)) return;
  const n = e.range.getNumRows();
  const ahora = new Date();
  for (let i = 0; i < n; i++) {
    const r = r0 + i;
    if (!hoja.getRange(r, C.name).getValue()) continue;
    hoja.getRange(r, C.upd).setValue(soloFecha(ahora));
    hoja.getRange(r, C.ts).setValue(ahora.getTime());
    if (!hoja.getRange(r, C.id).getValue()) hoja.getRange(r, C.id).setValue(nuevoId());
  }
}

/* ---------- configurar: ejecutala una vez (y otra vez si querés repararla) ---------- */

function configurar() {
  const ss = SpreadsheetApp.getActive();
  const hoja = hojaTareas();

  // Tareas: encabezados técnicos
  const heads = { 15: 'ID', 16: 'Tiempo (h)', 17: 'Orden', 18: 'Sync (no tocar)', 19: 'Retrabajos' };
  if (hoja.getMaxColumns() < ANCHO) hoja.insertColumnsAfter(hoja.getMaxColumns(), ANCHO - hoja.getMaxColumns());
  Object.keys(heads).forEach(function (c) { const cel = hoja.getRange(1, +c); if (!cel.getValue()) cel.setValue(heads[c]); });
  const last = ultimaFila(hoja);
  if (last >= 2) {
    const ids = hoja.getRange(2, C.id, last - 1, 1).getValues();
    const names = hoja.getRange(2, C.name, last - 1, 1).getValues();
    let cambio = false;
    for (let i = 0; i < ids.length; i++) if (names[i][0] && !ids[i][0]) { ids[i][0] = nuevoId(); cambio = true; }
    if (cambio) hoja.getRange(2, C.id, last - 1, 1).setValues(ids);
  }
  hoja.hideColumns(C.ts);

  // Listas: columnas nuevas con sus valores iniciales (solo si están vacías)
  let ls = ss.getSheetByName(LISTAS);
  if (!ls) ls = ss.insertSheet(LISTAS);
  if (ls.getMaxColumns() < L.reason) ls.insertColumnsAfter(ls.getMaxColumns(), L.reason - ls.getMaxColumns());
  const cab = [[L.parent, 'Categoría madre'], [L.cat, 'Categoría'], [L.catParent, 'Madre'], [L.catColor, 'Color'], [L.team, 'Equipos'], [L.person, 'Personas'], [L.reason, 'Motivos de retrabajo']];
  cab.forEach(function (x) { const c = ls.getRange(1, x[0]); if (!c.getValue()) c.setValue(x[1]).setFontWeight('bold'); });

  if (!columna(ls, L.parent).length) escribirColumna(ls, L.parent, POR_DEFECTO.parents);
  if (!columna(ls, L.team).length) escribirColumna(ls, L.team, POR_DEFECTO.teams);
  if (!columna(ls, L.reason).length) escribirColumna(ls, L.reason, POR_DEFECTO.reasons);
  if (!columna(ls, L.person).length && last >= 2) {
    const quien = hoja.getRange(2, C.owner, last - 1, 1).getValues().map(function (f) { return texto(f[0]); });
    escribirColumna(ls, L.person, unicos(quien));
  }
  if (!columna(ls, L.cat).length && last >= 2) {
    const madres = columna(ls, L.parent);
    const tags = unicos(hoja.getRange(2, C.tag, last - 1, 1).getValues().map(function (f) { return texto(f[0]); }));
    const filas = tags.map(function (t, i) {
      const personal = PALABRAS_PERSONAL.some(function (w) { return t.toLowerCase().indexOf(w) !== -1; });
      const madre = personal && madres.indexOf('Personal') !== -1 ? 'Personal' : (madres[0] || '');
      return [t, madre, COLORES[i % COLORES.length]];
    });
    if (filas.length) ls.getRange(2, L.cat, filas.length, 3).setValues(filas);
  }

  // Desplegables
  const dv = function (rango) { return SpreadsheetApp.newDataValidation().requireValueInRange(rango, true).setAllowInvalid(true).build(); };
  hoja.getRange(2, C.resp, hoja.getMaxRows() - 1, 1).setDataValidation(dv(ls.getRange(2, L.team, 200, 1)));
  hoja.getRange(2, C.owner, hoja.getMaxRows() - 1, 1).setDataValidation(dv(ls.getRange(2, L.person, 200, 1)));
  hoja.getRange(2, C.tag, hoja.getMaxRows() - 1, 1).setDataValidation(dv(ls.getRange(2, L.cat, 300, 1)));
  ls.getRange(2, L.catParent, 300, 1).setDataValidation(dv(ls.getRange(2, L.parent, 50, 1)));

  // Pestaña Retrabajos
  hojaRetrabajos();

  ss.toast('Listo: la planilla quedó preparada para la versión 7 de la app.', 'Mis tareas', 8);
}

/* ---------- escritura ---------- */

function aplicarBorrados(hoja, ids) {
  if (!ids.length) return;
  const mapa = indicePorId(hoja);
  ids.map(function (id) { return mapa[id]; }).filter(Boolean).sort(function (a, b) { return b - a; })
    .forEach(function (r) { hoja.deleteRow(r); });
}

function aplicarCambios(hoja, cambios) {
  if (!cambios.length) return;
  const mapa = indicePorId(hoja);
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
    hoja.getRange(r, C.id, 1, 5).setValues([[ch.id, Number(ch.hours) || 0, ch.order === '' || ch.order == null ? '' : Number(ch.order), ts, Number(ch.rework) || 0]]);
  });
}

// La app manda las listas completas cuando las cambiaste ahí
function escribirListas(l) {
  const ls = SpreadsheetApp.getActive().getSheetByName(LISTAS);
  if (!ls) return;
  if (Array.isArray(l.parents) && l.parents.length) escribirColumna(ls, L.parent, l.parents.map(texto).filter(String));
  if (Array.isArray(l.teams)) escribirColumna(ls, L.team, l.teams.map(texto).filter(String));
  if (Array.isArray(l.people)) escribirColumna(ls, L.person, l.people.map(texto).filter(String));
  if (Array.isArray(l.cats)) {
    const filas = l.cats.filter(function (c) { return c && texto(c.name); }).map(function (c) { return [texto(c.name), texto(c.parent), texto(c.color)]; });
    const max = Math.max(ls.getLastRow() - 1, 1);
    ls.getRange(2, L.cat, max, 3).clearContent();
    if (filas.length) ls.getRange(2, L.cat, filas.length, 3).setValues(filas);
  }
}

function guardarEventos(evs) {
  if (!evs.length) return [];
  const h = hojaRetrabajos();
  const existentes = {};
  if (h.getLastRow() >= 2) h.getRange(2, 8, h.getLastRow() - 1, 1).getValues().forEach(function (f) { if (f[0]) existentes[String(f[0])] = 1; });
  const filas = [], ok = [];
  evs.forEach(function (ev) {
    if (!ev || !ev.id) return;
    ok.push(ev.id);
    if (existentes[ev.id]) return;
    filas.push([new Date(Number(ev.at) || Date.now()), texto(ev.task), ev.type === 'reapertura' ? 'Reapertura' : 'Ronda de cambios',
      texto(ev.reason), texto(ev.team), texto(ev.owner), texto(ev.taskId), ev.id]);
  });
  if (filas.length) h.getRange(h.getLastRow() + 1, 1, filas.length, 8).setValues(filas);
  return ok;
}

/* ---------- lectura ---------- */

function leerFilas(hoja) {
  const last = ultimaFila(hoja);
  if (last < 2) return [];
  const datos = hoja.getRange(2, 1, last - 1, ANCHO).getValues();
  const out = [], faltan = [];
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
      hours: Number(f[C.hours - 1]) || 0, order: f[C.order - 1] === '' ? '' : Number(f[C.order - 1]), rework: Number(f[C.rework - 1]) || 0
    });
  });
  faltan.forEach(function (x) { hoja.getRange(x[0], C.id).setValue(x[1]); });
  return out;
}

function leerListas() {
  const h = SpreadsheetApp.getActive().getSheetByName(LISTAS);
  if (!h || h.getLastRow() < 2) return null;
  const v = h.getRange(2, 1, h.getLastRow() - 1, Math.max(h.getLastColumn(), L.reason)).getValues();
  const col = function (c) { return v.map(function (f) { return texto(f[c - 1]); }).filter(String); };
  return {
    prios: col(L.prio),
    statuses: v.filter(function (f) { return texto(f[L.status - 1]); }).map(function (f) {
      const t = texto(f[L.type - 1]).toLowerCase();
      return { name: texto(f[L.status - 1]), type: ['activa', 'pausada', 'terminada'].indexOf(t) !== -1 ? t : 'activa' };
    }),
    parents: col(L.parent),
    cats: v.filter(function (f) { return texto(f[L.cat - 1]); }).map(function (f) {
      return { name: texto(f[L.cat - 1]), parent: texto(f[L.catParent - 1]), color: texto(f[L.catColor - 1]) };
    }),
    teams: col(L.team),
    people: col(L.person),
    reasons: col(L.reason)
  };
}

function leerEventos() {
  const h = SpreadsheetApp.getActive().getSheetByName(RETRABAJOS);
  if (!h || h.getLastRow() < 2) return [];
  const n = h.getLastRow() - 1, desde = Math.max(2, h.getLastRow() - 1999);
  return h.getRange(desde, 1, h.getLastRow() - desde + 1, 8).getValues().filter(function (f) { return f[7]; }).map(function (f) {
    return { at: f[0] instanceof Date ? f[0].getTime() : Number(f[0]) || 0, task: texto(f[1]), type: /reap/i.test(f[2]) ? 'reapertura' : 'ronda',
      reason: texto(f[3]), team: texto(f[4]), owner: texto(f[5]), taskId: texto(f[6]), id: texto(f[7]) };
  });
}

/* ---------- utilidades ---------- */

function hojaTareas() {
  const h = SpreadsheetApp.getActive().getSheetByName(HOJA);
  if (!h) throw new Error('No encuentro la pestaña "' + HOJA + '". Revisá el nombre en el script.');
  return h;
}
function hojaRetrabajos() {
  const ss = SpreadsheetApp.getActive();
  let h = ss.getSheetByName(RETRABAJOS);
  if (!h) {
    h = ss.insertSheet(RETRABAJOS);
    h.getRange(1, 1, 1, 8).setValues([['Fecha', 'Tarea', 'Tipo', 'Motivo', 'Equipo', 'Persona', 'ID tarea', 'ID evento']]).setFontWeight('bold');
    h.setFrozenRows(1);
    h.getRange('A:A').setNumberFormat('dd/mm/yyyy hh:mm');
    h.hideColumns(7, 2);
  }
  return h;
}
function columna(h, c) {
  if (h.getLastRow() < 2) return [];
  return h.getRange(2, c, h.getLastRow() - 1, 1).getValues().map(function (f) { return texto(f[0]); }).filter(String);
}
function escribirColumna(h, c, valores) {
  const max = Math.max(h.getLastRow() - 1, 1);
  h.getRange(2, c, max, 1).clearContent();
  if (valores.length) h.getRange(2, c, valores.length, 1).setValues(valores.map(function (v) { return [v]; }));
}
function unicos(arr) {
  const vistos = {}, out = [];
  arr.forEach(function (v) { const k = String(v).toLowerCase(); if (v && !vistos[k]) { vistos[k] = 1; out.push(v); } });
  return out.sort(function (a, b) { return a.localeCompare(b, 'es'); });
}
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
  hoja.getRange(2, C.id, last - 1, 1).getValues().forEach(function (f, i) { if (f[0]) mapa[String(f[0])] = i + 2; });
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
