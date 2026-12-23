/* Mis tareas — Pendientes por voz + Timer por tarea
   Una sola lista de tareas, dos vistas. Todo se guarda en localStorage. */
(function () {
  "use strict";

  /* =========================================================
     Config
     ========================================================= */
  var STORE_KEY = "mis-tareas-v1";
  var PROFILE_KEY = "mis-tareas-perfil";
  var PREF_KEY = "mis-tareas-prefs";
  var BASE_TITLE = "Mis tareas";
  // Colores para categorías (12)
  var PALETTE = ["#8f88e6", "#ec6489", "#3e8e7d", "#f3b53f", "#f39257", "#5aa9e6", "#6dbb6a", "#b07a5a", "#e5484d", "#2f3d7a", "#d6409f", "#7a7a72"];
  // Fondos: los paisajes de scenes.js más "foto" (una imagen propia)
  var BGS = (window.Scenes ? window.Scenes.list : [{ id: "bosque", name: "Bosque", base: "#1b2a26" }]);
  var PHOTO_KEY = "mis-tareas-foto";
  var DEFAULT_CATS = [
    { id: "trabajo", name: "Trabajo", color: PALETTE[0] },
    { id: "personal", name: "Personal", color: PALETTE[1] },
    { id: "casa", name: "Casa", color: PALETTE[2] },
    { id: "freelance", name: "Freelance", color: PALETTE[3] },
    { id: "estudio", name: "Estudio", color: PALETTE[5] }
  ];
  // Sugerencias de la pantalla de bienvenida (las primeras vienen marcadas)
  var SUGGESTED = ["Trabajo", "Personal", "Casa", "Freelance", "Estudio", "Compras", "Familia", "Salud", "Gym", "Proyectos"];
  var PRESELECTED = 3;

  /* =========================================================
     State & storage
     ========================================================= */
  var DEFAULT_LISTS = {
    prios: ["01 Urgente", "02 Importante", "03 Media", "04 Baja"],
    statuses: [{ name: "Pendiente", type: "activa" }, { name: "En curso", type: "activa" }, { name: "Esperando respuesta", type: "activa" },
      { name: "Reactivar", type: "activa" }, { name: "Pausado", type: "pausada" }, { name: "Hecho", type: "terminada" }, { name: "Cancelado", type: "terminada" }],
    reasons: ["Cambio de brief", "Error interno", "Falta de información", "Feedback de aprobación", "Cambio de prioridad"]
  };
  var DEFAULT_TEAMS = ["Medios", "Digital", "Comunicaciones", "Trade", "Ecommerce", "Compras", "Juan", "Ana"];
  var DEFAULT_PARENTS = ["Trabajo", "Personal"];
  var state = { tasks: [], cats: DEFAULT_CATS.slice(), profile: null, lists: JSON.parse(JSON.stringify(DEFAULT_LISTS)), deleted: [], parents: DEFAULT_PARENTS.slice(),
    teams: DEFAULT_TEAMS.slice(), people: [], listsDirty: false, listsVer: 0, rw: [] };
  var ui = {
    tab: "pendientes", filter: "all", monthOffset: 0, selDay: null,
    editingId: null, adjusting: null, adjVal: "",
    goal: 0, range: "day", pickedCat: false, catInit: false, fresh: {},
    who: "mine", sort: "manual", dragging: false, parent: "all", q: "", focusId: null, team: "all", person: "all"
  };

  function cleanTask(v) {
    v = v || {};
    return {
      id: String(v.id || uid()), name: String(v.name || v.text || "").slice(0, 200), cat: String(v.cat || ""),
      done: !!v.done, doneAt: Number(v.doneAt) || 0, createdAt: Number(v.createdAt) || Date.now(),
      sessions: Array.isArray(v.sessions) ? v.sessions.filter(function (s) { return s && isFinite(s.s) && isFinite(s.e); }).map(function (s) { return { s: +s.s, e: +s.e }; }) : [],
      runningSince: Number(v.runningSince) || 0, adj: Number(v.adj) || 0,
      adjLog: Array.isArray(v.adjLog) ? v.adjLog.filter(function (a) { return a && isFinite(a.at) && isFinite(a.ms); }).map(function (a) { return { at: +a.at, ms: +a.ms }; }) : [],
      // datos de la planilla
      prio: String(v.prio || ""), status: String(v.status || (v.done ? "Hecho" : "Pendiente")), owner: String(v.owner || ""), resp: String(v.resp || ""),
      deliv: String(v.deliv || ""), note: String(v.note || ""), reqAt: String(v.reqAt || ""), dueAt: String(v.dueAt || ""),
      order: isFinite(v.order) && v.order !== null && v.order !== "" ? +v.order : NaN,
      upd: Number(v.upd) || 0, dirty: !!v.dirty, sAt: Number(v.sAt) || 0,
      rework: Number(v.rework) || 0, rwSince: Number(v.rwSince) || 0
    };
  }
  function cleanProfile(pf) {
    var bg = pf.bg === "foto" || BGS.some(function (x) { return x.id === pf.bg; }) ? pf.bg : BGS[0].id;
    var r = pf.report || {};
    return { name: String(pf.name || "").slice(0, 30), bg: bg, setupAt: Number(pf.setupAt) || Date.now(),
      theme: pf.theme === "nature" ? "nature" : "warm", addMode: pf.addMode === "quick" ? "quick" : "pop", cardColor: pf.cardColor === "cat" ? "cat" : pf.cardColor === "none" ? "none" : "prio",
      report: { title: String(r.title || "").slice(0, 80), subtitle: String(r.subtitle || "").slice(0, 80), format: r.format === "h" ? "h" : "v", scope: r.scope === "mine" ? "mine" : "team", personal: !!r.personal } };
  }
  function cleanCats(list) {
    if (!Array.isArray(list) || !list.length) return DEFAULT_CATS.slice();
    return list.filter(function (c) { return c && c.id && c.name; }).map(function (c) {
      return { id: String(c.id), name: String(c.name).slice(0, 24), color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : PALETTE[0], parent: String(c.parent || "") };
    });
  }
  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (raw) {
        state.tasks = (raw.tasks || []).map(cleanTask).filter(function (t) { return t.name; }); state.cats = cleanCats(raw.cats);
        if (raw.lists && Array.isArray(raw.lists.prios) && Array.isArray(raw.lists.statuses) && raw.lists.statuses.length) state.lists = raw.lists;
        state.deleted = Array.isArray(raw.deleted) ? raw.deleted.map(String) : [];
        if (Array.isArray(raw.parents) && raw.parents.length) state.parents = raw.parents.map(String);
        if (Array.isArray(raw.teams) && raw.teams.length) state.teams = raw.teams.map(String);
        if (Array.isArray(raw.people)) state.people = raw.people.map(String);
        if (Array.isArray(raw.rw)) state.rw = raw.rw.filter(function (e) { return e && e.id; });
        state.listsDirty = !!raw.listsDirty;
        if (!state.lists.reasons) state.lists.reasons = DEFAULT_LISTS.reasons.slice();
      }
    } catch (e) { notice("No se pudieron leer las tareas guardadas."); }
    try {
      var pf = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
      state.profile = pf && pf.setupAt ? cleanProfile(pf) : null;
    } catch (e) { state.profile = null; }
    try {
      var p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
      if ([0, 25, 50].indexOf(p.goal) !== -1) ui.goal = p.goal;
      if (p.range === "week" || p.range === "month") ui.range = p.range;
      if (["mine", "deleg", "all"].indexOf(p.who) !== -1) ui.who = p.who;
      if (p.sort === "prio") ui.sort = "prio";
    } catch (e) {}
  }
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, tasks: state.tasks, cats: state.cats, lists: state.lists, deleted: state.deleted, parents: state.parents, teams: state.teams, people: state.people, listsDirty: state.listsDirty, rw: state.rw.slice(-3000) })); }
      catch (e) { notice("No hay lugar para guardar. Borrá tareas viejas o exportá una copia y limpiá."); }
    }, 120);
  }
  function saveProfile() { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(state.profile)); } catch (e) {} }
  function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify({ goal: ui.goal, range: ui.range, who: ui.who, sort: ui.sort })); } catch (e) {} }
  window.addEventListener("storage", function (e) { if (e.key === STORE_KEY) { load(); render(); } });
  window.addEventListener("pagehide", function () { clearTimeout(saveTimer); try { localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, tasks: state.tasks, cats: state.cats, lists: state.lists, deleted: state.deleted, parents: state.parents, teams: state.teams, people: state.people, listsDirty: state.listsDirty, rw: state.rw.slice(-3000) })); } catch (e) {} });

  /* =========================================================
     Helpers
     ========================================================= */
  var $ = function (id) { return document.getElementById(id); };
  var I = {
    tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12.2V4.5a1 1 0 0 1 1-1h7.7l8.3 8.3a1.4 1.4 0 0 1 0 2l-6.2 6.2a1.4 1.4 0 0 1-2 0z"></path><circle cx="8" cy="8" r="1.3"></circle></svg>',
    flag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"></path><path d="M5 4.5c5-2.5 8 2.5 14 0v9c-6 2.5-9-2.5-14 0"></path></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17L17 7"></path><path d="M8 7h9v9"></path></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.8l10-6.8c.6-.4.6-1.2 0-1.6l-10-6.8C8.9 3.9 8 4.4 8 5.2z"></path></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1.5"></rect><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.5"></rect></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"></path></svg>',
    list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6h11M9 12h11M9 18h11"></path><circle cx="4.5" cy="6" r="1.2" fill="currentColor"></circle><circle cx="4.5" cy="12" r="1.2" fill="currentColor"></circle><circle cx="4.5" cy="18" r="1.2" fill="currentColor"></circle></svg>',
    undo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"></path><path d="M4 9h10a6 6 0 0 1 0 12h-3"></path></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"></circle><path d="M12 7.5V12l3 2"></path></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"></path></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"></path></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"></path></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>',
    mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"></rect><path d="M5 11a7 7 0 0 0 14 0"></path><path d="M12 18v3"></path></svg>',
    gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"></path></svg>',
    redo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"></path><path d="M20 4v7h-7"></path></svg>',
    bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"></path><path d="M10 20a2 2 0 0 0 4 0"></path></svg>',
    user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="3.6"></circle><path d="M4.5 20c1.4-3.6 4.2-5.2 7.5-5.2s6.1 1.6 7.5 5.2"></path></svg>',
    users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8.5" r="3.2"></circle><path d="M3 19.5c1.1-3.1 3.4-4.6 6-4.6s4.9 1.5 6 4.6"></path><path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.5 14.6c1.6.6 2.8 2.1 3.5 4.4"></path></svg>',
    calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"></rect><path d="M3.5 10h17M8 3v4M16 3v4"></path></svg>',
    timer: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13.5" r="7.5"></circle><path d="M12 13.5V9.5M9.5 2.5h5M19 6.5l-1.6 1.6"></path></svg>',
    chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"></path></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"></circle><path d="M15.5 15.5L21 21"></path></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>',
    grip: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.5"></circle><circle cx="15" cy="6" r="1.5"></circle><circle cx="9" cy="12" r="1.5"></circle><circle cx="15" cy="12" r="1.5"></circle><circle cx="9" cy="18" r="1.5"></circle><circle cx="15" cy="18" r="1.5"></circle></svg>',
    cloud: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18h10.5a4 4 0 0 0 .6-7.96A6 6 0 0 0 6.3 9.2 4.5 4.5 0 0 0 7 18z"></path><path class="sync-arrows" d="M10 13.5l2-2 2 2M12 11.5V16"></path></svg>',
    hourglass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9"></path></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"></path></svg>',
    note: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"></path><circle cx="6.5" cy="18" r="2.5"></circle><circle cx="17.5" cy="16" r="2.5"></circle></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"></rect><path d="M3 16l5-5 4 4 3-3 6 6"></path><circle cx="16" cy="9" r="1.6"></circle></svg>',
    left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"></path></svg>',
    right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"></path></svg>',
    dots: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.8"></circle><circle cx="12" cy="12" r="1.8"></circle><circle cx="18" cy="12" r="1.8"></circle></svg>',
    chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"></path></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6"></path><path d="M20 4l-9 9"></path><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"></path></svg>'
  };
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "html") el.innerHTML = v;   // solo para los íconos fijos de arriba
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(c); });
    return el;
  }
  function uid() { return "t" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function norm(s) { return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim(); }
  function catById(id) { for (var i = 0; i < state.cats.length; i++) if (state.cats[i].id === id) return state.cats[i]; return null; }
  function taskById(id) { for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].id === id) return state.tasks[i]; return null; }
  function running() { for (var i = 0; i < state.tasks.length; i++) if (state.tasks[i].runningSince) return state.tasks[i]; return null; }
  function notice(msg) { var n = $("notice"); n.textContent = msg || ""; n.hidden = !msg; }
  function onColor(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || ""); if (!m) return "#fff";
    var n = parseInt(m[1], 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.62 ? "#1e1c1b" : "#ffffff";
  }
  function fill(el, nodes) { el.replaceChildren.apply(el, nodes); }

  /* ---------- time ---------- */
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hms(ms) { var s = Math.max(0, Math.floor(ms / 1000)), hh = Math.floor(s / 3600); return (hh ? pad(hh) + ":" : "") + pad(Math.floor(s % 3600 / 60)) + ":" + pad(s % 60); }
  function hm(ms) { var m = Math.max(0, Math.round(ms / 60000)); return Math.floor(m / 60) + ":" + pad(m % 60); }
  function human(ms) { var m = Math.max(0, Math.round(ms / 60000)); if (m < 60) return m + " min"; return Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) + " min" : ""); }
  function startOfDay(d) { var x = new Date(d); x.setHours(0, 0, 0, 0); return x.getTime(); }
  function startOfWeek(d) { var x = new Date(startOfDay(d)); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x.getTime(); }
  function spans(t, now) { var out = t.sessions.map(function (s) { return [s.s, s.e]; }); if (t.runningSince) out.push([t.runningSince, now]); return out; }
  function totalMs(t, now) { var sum = t.adj || 0; spans(t, now).forEach(function (p) { sum += Math.max(0, p[1] - p[0]); }); return Math.max(0, sum); }
  function rangeMs(t, from, to) {
    var sum = 0;
    spans(t, to).forEach(function (p) { sum += Math.max(0, Math.min(p[1], to) - Math.max(p[0], from)); });
    t.adjLog.forEach(function (a) { if (a.at >= from && a.at < to) sum += a.ms; });
    return Math.max(0, sum);
  }
  function lastTouch(t) { var s = t.sessions; return t.runningSince || (s.length ? s[s.length - 1].e : t.createdAt); }
  function hasTime(t) { return t.runningSince || t.sessions.length || t.adj; }

  /* =========================================================
     Prioridades, estados y "quién lo lleva"
     ========================================================= */
  var PRIO_COLORS = ["#FF3525", "#F58220", "#E9AA56", "#B9B2A8", "#9C8F86", "#C9C3BD"];
  function prioIndex(t) { var i = state.lists.prios.indexOf(t.prio); return i === -1 ? 99 : i; }
  function prioColor(name) { var i = state.lists.prios.indexOf(name); return i === -1 ? "" : PRIO_COLORS[Math.min(i, PRIO_COLORS.length - 1)]; }
  function prioShort(name) { return String(name || "").replace(/^\d+\s*[-.]?\s*/, ""); }
  function statusType(name) {
    var s = state.lists.statuses.filter(function (x) { return norm(x.name) === norm(name); })[0];
    return s ? s.type : "activa";
  }
  function firstStatus(type, prefer) {
    var list = state.lists.statuses.filter(function (x) { return x.type === type; });
    var p = prefer && list.filter(function (x) { return norm(x.name) === norm(prefer); })[0];
    return (p || list[0] || { name: "" }).name;
  }
  function isPaused(t) { return !t.done && statusType(t.status) === "pausada"; }
  function myName() { var c = syncCfg(); return (c.name || (state.profile && state.profile.name) || "").trim(); }
  function isMine(t) { return !t.owner || !myName() || norm(t.owner) === norm(myName()); }
  // Cambia el estado y mantiene "hecha" en sintonía
  function applyStatus(t, name) {
    t.status = name;
    var type = statusType(name);
    if (type === "terminada") { if (!t.done) { stopTask(t, Date.now()); t.done = true; t.doneAt = Date.now(); } }
    else { t.done = false; t.doneAt = 0; if (type === "pausada") stopTask(t, Date.now()); }
  }
  function dueInfo(t) {
    if (!t.dueAt || t.done) return null;
    var p = t.dueAt.split("-"), due = new Date(+p[0], +p[1] - 1, +p[2]).getTime();
    var days = Math.round((due - startOfDay(Date.now())) / 86400000);
    var txt = days < 0 ? "Vencida hace " + (-days) + (days === -1 ? " día" : " días") : days === 0 ? "Vence hoy" : days === 1 ? "Vence mañana" : "Vence el " + p[2] + "/" + p[1];
    return { days: days, txt: txt, cls: days < 0 ? "late" : days <= 2 ? "soon" : "" };
  }
  function ymd(ms) { var d = new Date(ms); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }

  // Orden manual
  function normalizeOrder() {
    var seen = {}, bad = state.tasks.some(function (t) { if (!isFinite(t.order) || seen[t.order]) return true; seen[t.order] = 1; return false; });
    if (!bad) return;
    state.tasks.slice().sort(function (a, b) { return (isFinite(a.order) ? a.order : 1e12) - (isFinite(b.order) ? b.order : 1e12) || b.createdAt - a.createdAt; })
      .forEach(function (t, i) { if (t.order !== i * 10) { t.order = i * 10; touch(t); } });
  }
  function reorder(ids) {
    normalizeOrder();
    var tasks = ids.map(taskById).filter(Boolean);
    var vals = tasks.map(function (t) { return t.order; }).sort(function (a, b) { return a - b; });
    tasks.forEach(function (t, i) { if (t.order !== vals[i]) { t.order = vals[i]; touch(t); } });
    save();
  }
  function sortOpen(list) {
    return list.sort(function (a, b) {
      if (ui.sort === "prio") { var d = prioIndex(a) - prioIndex(b); if (d) return d; }
      return (a.order - b.order) || (b.createdAt - a.createdAt);
    });
  }

  /* ---------- arrastrar para ordenar ---------- */
  function startDrag(e, li, list) {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    var startY = e.clientY, GAP = 8, pid = e.pointerId;
    ui.dragging = true;
    li.classList.add("dragging");
    function move(ev) {
      if (ev.pointerId !== pid) return;
      var y = ev.clientY;
      var prev = li.previousElementSibling, next = li.nextElementSibling;
      while (prev && !prev.classList.contains("task")) prev = prev.previousElementSibling;
      while (next && !next.classList.contains("task")) next = next.nextElementSibling;
      if (prev) { var pr = prev.getBoundingClientRect(); if (y < pr.top + pr.height / 2) { list.insertBefore(li, prev); startY -= pr.height + GAP; } }
      if (next) { var nr = next.getBoundingClientRect(); if (y > nr.top + nr.height / 2) { list.insertBefore(next, li); startY += nr.height + GAP; } }
      li.style.transform = "translateY(" + (y - startY) + "px)";
      if (y < 70) window.scrollBy(0, -12); else if (y > window.innerHeight - 140) window.scrollBy(0, 12);
    }
    function up() {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      document.removeEventListener("pointercancel", up);
      li.classList.remove("dragging"); li.style.transform = "";
      ui.dragging = false;
      var ids = Array.prototype.map.call(list.querySelectorAll("li.task"), function (x) { return x.dataset.id; });
      reorder(ids);
      render();
    }
    // escuchamos en el documento: al mover la tarjeta en la lista, el navegador suelta la captura del puntero
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
    document.addEventListener("pointercancel", up);
  }
  function moveBy(t, list, delta) {
    var ids = Array.prototype.map.call(list.querySelectorAll("li.task"), function (x) { return x.dataset.id; });
    var i = ids.indexOf(t.id), j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    ids.splice(j, 0, ids.splice(i, 1)[0]);
    reorder(ids); render();
    var btn = document.querySelector('li.task[data-id="' + t.id + '"] .drag'); if (btn) btn.focus();
  }

  /* ---------- detalle de la tarea ---------- */
  function openTaskSheet(t) {
    function field(label, input) { return h("label", { class: "field" }, [h("span", { text: label }), input]); }
    function sel(opts, val, extra) {
      var s = h("select", {}, opts.map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
      if (extra && val && !opts.some(function (o) { return o[0] === val; })) s.appendChild(h("option", { value: val, text: val }));
      s.value = val || ""; return s;
    }
    var fName = h("input", { type: "text", value: t.name, maxlength: "200" });
    var fCat = sel(state.cats.map(function (c) { return [c.id, c.name]; }).concat([["", "Sin categoría"]]), catById(t.cat) ? t.cat : "");
    var fPrio = sel([["", "Sin prioridad"]].concat(state.lists.prios.map(function (p) { return [p, p]; })), t.prio, true);
    var fStatus = sel(state.lists.statuses.map(function (s) { return [s.name, s.name]; }), t.status || firstStatus("activa"), true);
    var fOwner = h("input", { type: "text", value: t.owner || "", maxlength: "60", placeholder: myName() || "Vos" });
    var fResp = h("input", { type: "text", value: t.resp || "", maxlength: "60" });
    var fDeliv = h("input", { type: "text", value: t.deliv || "", maxlength: "200" });
    var fNote = h("textarea", { rows: "3", maxlength: "1000" }); fNote.value = t.note || "";
    var dueVal = t.dueAt || "";
    var fDue = h("button", { type: "button", class: "date-btn" });
    function paintDue() { fDue.textContent = dueVal ? new Date(dueVal + "T12:00:00").toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "Elegir fecha"; fDue.classList.toggle("empty", !dueVal); }
    paintDue();
    function pickDue() { openCalendar(dueVal, function (v) { dueVal = v; paintDue(); }); }
    fDue.addEventListener("click", pickDue); fDue.addEventListener("dblclick", pickDue);
    var form = h("form", { class: "task-form", onsubmit: function (e) {
      e.preventDefault();
      var name = fName.value.trim(); if (!name) { fName.focus(); return; }
      t.name = name.slice(0, 200); t.cat = fCat.value; t.prio = fPrio.value;
      var reopen = fStatus.value !== t.status && t.done && statusType(fStatus.value) !== "terminada" && !/cancel/i.test(t.status || "");
      if (fStatus.value !== t.status && !reopen) applyStatus(t, fStatus.value);
      t.owner = fOwner.value.trim(); t.resp = fResp.value.trim(); t.deliv = fDeliv.value.trim(); t.note = fNote.value.trim(); t.dueAt = dueVal;
      touch(t); save(); closeSheet();
      if (reopen) { reopenWithReason(t, fStatus.value); return; }
      render();
    } }, [
      field("Tarea / Iniciativa", fName),
      h("div", { class: "field-row" }, [field("Prioridad", fPrio), field("Estado", fStatus)]),
      h("div", { class: "field-row" }, [field("Categoría (TAG)", fCat), field("Fecha objetivo", fDue)]),
      h("div", { class: "field-row" }, [field("Quién lo lleva", fOwner), field("Responsable", fResp)]),
      field("Entregable", fDeliv),
      field("Status / notas", fNote),
      h("p", { class: "field-meta", text: "Pedida el " + (t.reqAt ? t.reqAt.split("-").reverse().join("/") : new Date(t.createdAt).toLocaleDateString("es-AR")) + (hasTime(t) ? " · " + human(totalMs(t, Date.now())) + " registradas" : "") }),
      h("div", { class: "row" }, [
        h("button", { type: "submit", class: "pill-btn solid", text: "Guardar" }),
        h("button", { type: "button", class: "pill-btn", text: "Cancelar", onclick: closeSheet }),
        h("span", { class: "foot-spacer" }),
        h("button", { type: "button", class: "pill-btn danger", text: "Borrar", onclick: function () {
          var b = this;
          if (!b.dataset.armed) { b.dataset.armed = "1"; b.textContent = "¿Seguro? Tocá de nuevo"; return; }
          closeSheet(); removeTask(t);
        } })
      ])
    ]);
    openSheet("Detalle de la tarea", [form]);
  }

  /* =========================================================
     Sincronización con Google Sheets (vía Apps Script)
     ========================================================= */
  var SYNC_KEY = "mis-tareas-sync";
  var sync = { busy: false, timer: null, again: false };
  function syncCfg() { try { return JSON.parse(localStorage.getItem(SYNC_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function saveSyncCfg(c) { try { localStorage.setItem(SYNC_KEY, JSON.stringify(c)); } catch (e) {} }
  function syncOn() { var c = syncCfg(); return !!(c.url && c.key); }
  function touch(t) { t.upd = Date.now(); t.dirty = true; syncSoon(); }
  function syncSoon() { if (!syncOn()) return; clearTimeout(sync.timer); sync.timer = setTimeout(syncNow, 2500); }

  function rowOf(t) {
    var c = catById(t.cat);
    return { id: t.id, upd: t.upd || Date.now(), tag: c ? c.name : "", name: t.name, resp: t.resp || "", deliv: t.deliv || "",
      prio: t.prio || "", owner: t.owner || "", status: t.status || "", note: t.note || "",
      reqAt: t.reqAt || ymd(t.createdAt), dueAt: t.dueAt || "", hours: Math.round(totalMs(t, Date.now()) / 36000) / 100, order: isFinite(t.order) ? t.order : "", rework: t.rework || 0 };
  }
  function catFromTag(tag) {
    tag = String(tag || "").trim();
    if (!tag) return "";
    var c = state.cats.filter(function (x) { return norm(x.name) === norm(tag); })[0];
    if (!c) {
      c = { id: slugFor(tag, state.cats.map(function (k) { return k.id; })), name: tag.slice(0, 24), color: nextFreeColor(state.cats.map(function (k) { return k.color; })) };
      c.parent = guessParent(c.name);
      state.cats.push(c);
      state.listsDirty = true;
    }
    return c.id;
  }
  function applyRow(t, r) {
    t.name = String(r.name || "").slice(0, 200) || t.name;
    t.cat = catFromTag(r.tag);
    t.prio = String(r.prio || ""); t.owner = String(r.owner || ""); t.resp = String(r.resp || "");
    t.deliv = String(r.deliv || ""); t.note = String(r.note || ""); t.reqAt = String(r.reqAt || ""); t.dueAt = String(r.dueAt || "");
    if (r.order !== "" && r.order != null && isFinite(r.order)) t.order = +r.order;
    var st = String(r.status || ""), reopened = false;
    var sheetRw = Number(r.rework) || 0;
    if (st !== t.status || (statusType(st) === "terminada") !== t.done) {
      var wasDone = t.done;
      applyStatus(t, st);
      if (t.done && !wasDone && +r.upd) t.doneAt = Math.min(+r.upd, Date.now());   // fecha real del cambio en la planilla
      reopened = wasDone && !t.done && sheetRw <= (t.rework || 0);
    }
    if (sheetRw > (t.rework || 0)) { t.rework = sheetRw; if (!t.rwSince) t.rwSince = +r.upd || Date.now(); }
    t.sAt = +r.upd || Date.now(); t.dirty = false;
    if (reopened) registerRework(t, "reapertura", "Reabierta en la planilla", { id: "rw-" + t.id + "-" + (+r.upd || 0) });
  }

  function setSyncUi(stateName, msg) {
    var b = $("syncBtn");
    b.hidden = !syncOn();
    b.dataset.state = stateName;
    b.title = msg; b.setAttribute("aria-label", msg);
    if ($("obSheetStatus")) $("obSheetStatus").textContent = msg;
  }
  function agoText(ms) {
    var s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return "recién"; if (s < 3600) return "hace " + Math.round(s / 60) + " min";
    return "a las " + new Date(ms).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  }

  function syncNow(opts) {
    opts = opts || {};
    var cfg = syncCfg();
    if (!cfg.url || !cfg.key) return Promise.resolve(false);
    if (sync.busy) { sync.again = true; return Promise.resolve(false); }
    if (!navigator.onLine) { setSyncUi("off", "Sin conexión: se sincroniza cuando vuelva internet"); return Promise.resolve(false); }
    sync.busy = true; clearTimeout(sync.timer);
    setSyncUi("busy", "Sincronizando con la planilla…");
    normalizeOrder();
    var sent = {};
    var changes = state.tasks.filter(function (t) { return t.dirty || !t.sAt; }).map(function (t) { sent[t.id] = t.upd; return rowOf(t); });
    var deleted = (state.deleted || []).slice();
    var listsVer = state.listsVer || 0, sendLists = state.listsDirty;
    var events = state.rw.filter(function (e) { return !e.sent; }).map(function (e) { return { id: e.id, at: e.at, taskId: e.taskId, task: e.task, type: e.type, reason: e.reason, team: e.team, owner: e.owner }; });
    var payload = { key: cfg.key, action: "sync", changes: changes, deleted: deleted, events: events };
    if (sendLists) payload.lists = { parents: state.parents, cats: catsForSheet(), teams: state.teams, people: state.people };
    var body = JSON.stringify(payload);
    return fetch(cfg.url, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: body, redirect: "follow" })
      .then(function (res) { if (!res.ok) throw new Error("http " + res.status); return res.json(); })
      .then(function (data) {
        if (!data || !data.ok) throw new Error(data && data.error === "clave" ? "clave" : (data && data.error) || "respuesta");
        state.deleted = (state.deleted || []).filter(function (id) { return deleted.indexOf(id) === -1; });
        if (data.lists && data.lists.prios && data.lists.prios.length) state.lists.prios = data.lists.prios.map(String);
        if (data.lists && data.lists.statuses && data.lists.statuses.length) state.lists.statuses = data.lists.statuses.map(function (s) { return { name: String(s.name), type: ["activa", "pausada", "terminada"].indexOf(s.type) !== -1 ? s.type : "activa" }; });
        if (data.version >= 7) {
          if (sendLists && (state.listsVer || 0) === listsVer) state.listsDirty = false;
          adoptLists(data.lists);
          var sentIds = data.sentEvents || [];
          state.rw.forEach(function (e) { if (sentIds.indexOf(e.id) !== -1) e.sent = true; });
          if (Array.isArray(data.events)) {
            var pending = state.rw.filter(function (e) { return !e.sent; });
            state.rw = data.events.map(function (e) { e.sent = true; return e; }).concat(pending.filter(function (p) { return !data.events.some(function (e) { return e.id === p.id; }); }));
          }
          cfg.v7 = true;
        } else cfg.v7 = false;
        var byId = {};
        (data.rows || []).forEach(function (r) { if (r && r.id) byId[r.id] = r; });
        // lo que mandamos y no volvió a cambiar acá queda limpio
        Object.keys(sent).forEach(function (id) { var t = taskById(id); if (t && t.upd === sent[id]) t.dirty = false; });
        // filas de la planilla: nuevas o modificadas
        Object.keys(byId).forEach(function (id) {
          var r = byId[id], t = taskById(id);
          if (!t) {
            t = cleanTask({ id: id, name: r.name, createdAt: r.reqAt ? new Date(r.reqAt + "T12:00:00").getTime() : Date.now() });
            if (r.hours > 0) t.adj = Math.round(r.hours * 3600000);
            if (!isFinite(r.order) || r.order === "" || r.order == null) t.order = 1e9 + state.tasks.length;
            state.tasks.push(t); applyRow(t, r);
          } else if (!t.dirty && ((+r.upd || 0) !== t.sAt || sent[id])) {
            applyRow(t, r);
          }
        });
        // tareas que estaban en la planilla y ya no: se borraron allá
        state.tasks = state.tasks.filter(function (t) {
          if (byId[t.id] || !t.sAt || t.dirty) return true;
          if (t.runningSince) stopTask(t, Date.now());
          return false;
        });
        cfg.last = Date.now(); cfg.err = ""; saveSyncCfg(cfg);
        save(); if (!ui.dragging && $("scrim").hidden) render();
        setSyncUi("ok", "Sincronizado " + agoText(cfg.last) + " · tocá para sincronizar");
        return true;
      })
      .catch(function (err) {
        var m = String(err && err.message || err);
        var msg = m === "clave" ? "La clave no coincide con la del script" : /http 40[134]|Failed to fetch|NetworkError|TypeError/i.test(m) ? "No se pudo llegar al script: revisá la dirección y que esté publicado para “Cualquier usuario”" : "Error al sincronizar: " + m;
        cfg.err = msg; saveSyncCfg(cfg);
        setSyncUi("err", msg);
        if (opts.loud) notice(msg);
        return false;
      })
      .then(function (ok) {
        sync.busy = false;
        if (sync.again) { sync.again = false; syncSoon(); }
        return ok;
      });
  }
  setInterval(function () { if (syncOn() && !document.hidden) syncNow(); }, 60000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && syncOn()) syncNow(); });
  window.addEventListener("online", function () { if (syncOn()) syncNow(); });

  /* =========================================================
     Actions
     ========================================================= */
  function addTask(name, cat, start, prio, extra) {
    name = String(name || "").trim();
    if (!name) return null;
    extra = extra || {};
    var minOrder = state.tasks.reduce(function (m, x) { return isFinite(x.order) ? Math.min(m, x.order) : m; }, 0);
    var t = cleanTask({ id: uid(), name: name, cat: cat || "", createdAt: Date.now(), prio: prio || "", status: firstStatus("activa", "Pendiente"),
      owner: extra.owner || myName(), resp: extra.resp || "", dueAt: extra.dueAt || "", deliv: extra.deliv || "", note: extra.note || "",
      reqAt: ymd(Date.now()), order: minOrder - 10 });
    if (extra.owner) addToList("person", extra.owner);
    if (extra.resp) addToList("team", extra.resp);
    touch(t);
    state.tasks.push(t);
    ui.fresh[t.id] = true;
    if (start) startTask(t); else { save(); render(); }
    return t;
  }
  function stopTask(t, now) {
    if (!t || !t.runningSince) return;
    t.sessions.push({ s: t.runningSince, e: now });
    t.runningSince = 0;
    touch(t);
  }
  function startTask(t) {
    unlockAudio();
    var now = Date.now(), r = running();
    if (r && r.id !== t.id) stopTask(r, now);
    if (!t.runningSince) {
      if (t.done || isPaused(t)) applyStatus(t, firstStatus("activa", "En curso"));
      else if (statusType(t.status) === "activa" && firstStatus("activa", "En curso") === "En curso") t.status = "En curso";
      t.runningSince = now; goalFired = false; touch(t);
    }
    save(); render();
  }
  function pauseTask(t) { stopTask(t, Date.now()); save(); render(); }
  function toggleRun(t) { if (t.runningSince) pauseTask(t); else startTask(t); }
  function setDone(t, done) {
    if (!done && t.done && !/cancel/i.test(t.status || "")) { reopenWithReason(t); return; }
    applyStatus(t, done ? firstStatus("terminada", "Hecho") : firstStatus("activa", "Pendiente"));
    touch(t); save(); render();
  }
  function removeTask(t) {
    state.tasks = state.tasks.filter(function (x) { return x.id !== t.id; });
    if (ui.adjusting === t.id) ui.adjusting = null;
    if (t.sAt) { state.deleted.push(t.id); syncSoon(); }
    save(); render();
  }
  function adjust(t, minutes) {
    var ms = Math.round(minutes * 60000), now = Date.now();
    if (ms < 0) ms = -Math.min(-ms, totalMs(t, now));
    if (!ms) return;
    t.adj += ms; t.adjLog.push({ at: now, ms: ms });
    touch(t); save();
  }

  /* =========================================================
     v6 · Categorías madre, búsqueda y filtros
     ========================================================= */
  var PERSONAL_WORDS = ["casa", "personal", "familia", "salud", "gym", "compras", "estudio", "bebe", "hogar", "auto", "viajes"];
  function guessParent(name) {
    var n = norm(name), personal = state.parents.filter(function (p) { return norm(p) === "personal"; })[0];
    if (personal && PERSONAL_WORDS.some(function (w) { return n.indexOf(w) !== -1; })) return personal;
    return state.parents[0] || "";
  }
  function catParent(c) {
    if (!c) return "";
    if (c.parent && state.parents.some(function (p) { return norm(p) === norm(c.parent); })) return c.parent;
    return guessParent(c.name);
  }
  function taskParent(t) { var c = catById(t.cat); return c ? catParent(c) : ""; }
  function searchText(t) {
    var c = catById(t.cat);
    return norm([t.name, t.deliv, t.note, t.owner, t.resp, t.status, t.prio, c ? c.name : ""].join(" "));
  }
  function matches(t) {
    if (ui.parent !== "all" && norm(taskParent(t)) !== norm(ui.parent)) return false;
    if (ui.filter !== "all" && (ui.filter === "none" ? !!catById(t.cat) : t.cat !== ui.filter)) return false;
    if (ui.team !== "all" && (ui.team === "none" ? !!t.resp : norm(t.resp) !== norm(ui.team))) return false;
    if (ui.person !== "all" && (ui.person === "none" ? !!t.owner : norm(t.owner) !== norm(ui.person))) return false;
    if (ui.prioF && t.prio !== ui.prioF) return false;
    if (ui.q) {
      var txt = searchText(t), words = norm(ui.q).split(" ").filter(Boolean);
      for (var i = 0; i < words.length; i++) if (txt.indexOf(words[i]) === -1) return false;
    }
    return true;
  }
  function renderChips(el) {
    var wrap = el.closest(".filter-wrap");
    var openBy = {}, openByParent = {};
    state.tasks.forEach(function (t) {
      if (t.done) return;
      var k = catById(t.cat) ? t.cat : "", p = taskParent(t);
      openBy[k] = (openBy[k] || 0) + 1; openByParent[p] = (openByParent[p] || 0) + 1;
    });
    // madres
    var pRow = wrap.querySelector("[data-parents]");
    var pNodes = [h("button", { type: "button", class: "chip parent", "aria-pressed": String(ui.parent === "all"), text: "Todo",
      onclick: function () { ui.parent = "all"; ui.filter = "all"; ui.pickedCat = false; render(); } })];
    state.parents.filter(function (p) { return (openByParent[p] || 0) > 0 || norm(ui.parent) === norm(p); }).forEach(function (p) {
      pNodes.push(h("button", { type: "button", class: "chip parent", "aria-pressed": String(norm(ui.parent) === norm(p)),
        onclick: function () { ui.parent = p; ui.filter = "all"; ui.pickedCat = false; render(); } },
        [h("span", { text: p }), h("span", { class: "n", text: String(openByParent[p] || 0) })]));
    });
    fill(pRow, pNodes);
    // hijas de la madre elegida
    function chip(key, label, color, n) {
      return h("button", { type: "button", class: "chip" + (color ? "" : " plain"), "aria-pressed": String(ui.filter === key),
        onclick: function () { ui.filter = ui.filter === key && key !== "all" ? "all" : key; ui.pickedCat = false; render(); } },
        [color ? h("span", { class: "sq", style: "background:" + color }) : null, h("span", { text: label }), n != null ? h("span", { class: "n", text: String(n) }) : null]);
    }
    var nodes = [chip("all", ui.parent === "all" ? "Todas" : "Todo " + ui.parent, null, null)];
    state.cats.filter(function (c) { return ui.parent === "all" || norm(catParent(c)) === norm(ui.parent); })
      .filter(function (c) { return (openBy[c.id] || 0) > 0 || ui.filter === c.id; })
      .forEach(function (c) { nodes.push(chip(c.id, c.name, c.color, openBy[c.id] || 0)); });
    if (ui.parent === "all" && (openBy[""] || ui.filter === "none")) nodes.push(chip("none", "Sin categoría", null, openBy[""] || 0));
    nodes.push(h("button", { type: "button", class: "chip plain", text: "+ Nueva", onclick: openCatSheet }));
    nodes.push(h("button", { type: "button", class: "chip plain", text: "Editar", onclick: function () { openSetup(true, "cats"); } }));
    fill(el, nodes);
    // equipos (Responsable) y persona (Quién lo lleva)
    var tRow = wrap.querySelector("[data-teams]");
    if (tRow) {
      var byTeam = {}, byPerson = {}, noTeam = 0;
      state.tasks.forEach(function (t) {
        if (t.done) return;
        if (t.resp) byTeam[norm(t.resp)] = (byTeam[norm(t.resp)] || 0) + 1; else noTeam++;
        if (t.owner) byPerson[norm(t.owner)] = (byPerson[norm(t.owner)] || 0) + 1;
      });
      var teams = state.teams.slice();
      state.tasks.forEach(function (t) { if (t.resp && !teams.some(function (x) { return norm(x) === norm(t.resp); })) teams.push(t.resp); });
      var tNodes = [h("span", { class: "row-label", text: "Equipo" }),
        h("button", { type: "button", class: "chip small", "aria-pressed": String(ui.team === "all"), text: "Todos", onclick: function () { ui.team = "all"; render(); } })];
      teams.filter(function (x) { return byTeam[norm(x)] || norm(ui.team) === norm(x); }).forEach(function (x) {
        tNodes.push(h("button", { type: "button", class: "chip small", "aria-pressed": String(norm(ui.team) === norm(x)),
          onclick: function () { ui.team = norm(ui.team) === norm(x) ? "all" : x; render(); } }, [h("span", { text: x }), h("span", { class: "n", text: String(byTeam[norm(x)] || 0) })]));
      });
      if (noTeam || ui.team === "none") tNodes.push(h("button", { type: "button", class: "chip small plain", "aria-pressed": String(ui.team === "none"), onclick: function () { ui.team = ui.team === "none" ? "all" : "none"; render(); } }, [h("span", { text: "Sin equipo" }), h("span", { class: "n", text: String(noTeam) })]));
      fill(tRow, tNodes);
      var pRow2 = wrap.querySelector("[data-people]");
      if (pRow2) {
        var noOwner = state.tasks.filter(function (t) { return !t.done && !t.owner; }).length;
        var people = knownValues("owner").filter(function (x) { return byPerson[norm(x)] || norm(ui.person) === norm(x); });
        var pn = [h("span", { class: "row-label", text: "Persona" }),
          h("button", { type: "button", class: "chip small", "aria-pressed": String(ui.person === "all"), text: "Todas", onclick: function () { ui.person = "all"; render(); } })];
        people.forEach(function (x) {
          pn.push(h("button", { type: "button", class: "chip small", "aria-pressed": String(norm(ui.person) === norm(x)),
            onclick: function () { ui.person = norm(ui.person) === norm(x) ? "all" : x; render(); } }, [h("span", { class: "ti", html: I.user }), h("span", { text: x }), h("span", { class: "n", text: String(byPerson[norm(x)] || 0) })]));
        });
        if (noOwner || ui.person === "none") pn.push(h("button", { type: "button", class: "chip small plain", "aria-pressed": String(ui.person === "none"), onclick: function () { ui.person = ui.person === "none" ? "all" : "none"; render(); } }, [h("span", { text: "Sin asignar" }), h("span", { class: "n", text: String(noOwner) })]));
        fill(pRow2, pn);
      }
    }
    // búsqueda (el input es fijo en el HTML: no se redibuja, así no pierde el foco)
    var q = wrap.querySelector("[data-q]");
    if (q && q.value !== ui.q && document.activeElement !== q) q.value = ui.q;
    var clr = wrap.querySelector("[data-qclear]"); if (clr) clr.hidden = !ui.q;
  }
  document.querySelectorAll("[data-q]").forEach(function (q) {
    q.addEventListener("input", function () { ui.q = q.value; render(); });
    q.addEventListener("keydown", function (e) { if (e.key === "Escape") { ui.q = ""; q.value = ""; render(); } });
  });
  document.querySelectorAll("[data-qclear]").forEach(function (b) {
    b.addEventListener("click", function () { ui.q = ""; document.querySelectorAll("[data-q]").forEach(function (q) { q.value = ""; }); render(); });
  });

  /* =========================================================
     v6 · Persona, equipo y fecha desde la card
     ========================================================= */
  function knownValues(field) {
    var seen = {}, out = [];
    function add(v) { v = String(v || "").trim(); if (v && !seen[norm(v)]) { seen[norm(v)] = 1; out.push(v); } }
    if (field === "owner") { add(myName()); state.people.forEach(add); }
    else state.teams.forEach(add);
    state.tasks.forEach(function (t) { add(t[field]); });
    return out.sort(function (a, b) { return a.localeCompare(b, "es"); });
  }
  function openValuePicker(t, field, after) {
    var title = field === "owner" ? "Persona asignada" : "Equipo responsable";
    var input = h("input", { type: "text", placeholder: field === "owner" ? "Buscar o escribir un nombre" : "Buscar o escribir un equipo", maxlength: "60", "aria-label": title });
    var list = h("div", { class: "pick-list" });
    function pick(v) {
      t[field] = v;
      if (after) { closeSheet(); after(v); return; }
      addToList(field === "owner" ? "person" : "team", v); touch(t); save(); closeSheet(); render();
    }
    function paint() {
      var q = norm(input.value), vals = knownValues(field).filter(function (v) { return !q || norm(v).indexOf(q) !== -1; });
      var nodes = vals.map(function (v) {
        return h("button", { type: "button", class: "pick-item" + (norm(v) === norm(t[field]) ? " on" : ""), onclick: function () { pick(v); } },
          [h("span", { text: v }), norm(v) === norm(t[field]) ? h("span", { class: "pick-check", html: I.check }) : null]);
      });
      if (input.value.trim() && !vals.some(function (v) { return norm(v) === q; }))
        nodes.unshift(h("button", { type: "button", class: "pick-item new", onclick: function () { pick(input.value.trim()); } }, [h("span", { text: "Usar “" + input.value.trim() + "”" })]));
      nodes.push(h("button", { type: "button", class: "pick-item muted", onclick: function () { pick(""); } }, [h("span", { text: field === "owner" ? "Sin asignar" : "Sin equipo" })]));
      fill(list, nodes);
    }
    input.addEventListener("input", paint);
    input.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return; e.preventDefault();
      var first = list.querySelector(".pick-item"); if (first) first.click();
    });
    paint();
    openSheet(title, [t.name ? h("p", { text: t.name }) : null, input, list]);
  }
  function fmtDue(s) { if (!s) return ""; var p = s.split("-"); return p[2] + "/" + p[1]; }

  /* ---------- calendario ---------- */
  var cal = { el: null, month: null, value: "", onPick: null, lastFocus: null };
  function openCalendar(value, onPick) {
    cal.value = value || ""; cal.onPick = onPick; cal.lastFocus = document.activeElement;
    var base = value ? new Date(value + "T12:00:00") : new Date();
    cal.month = new Date(base.getFullYear(), base.getMonth(), 1);
    if (!cal.el) {
      cal.el = h("div", { class: "cal-scrim", onclick: function (e) { if (e.target === cal.el) closeCalendar(); } });
      cal.el.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); closeCalendar(); } });
      document.body.appendChild(cal.el);
    }
    paintCalendar();
    cal.el.hidden = false;
    var f = cal.el.querySelector(".cp-day.sel") || cal.el.querySelector(".cp-day.today") || cal.el.querySelector("button");
    if (f) f.focus();
  }
  function closeCalendar() { if (cal.el) cal.el.hidden = true; if (cal.lastFocus && cal.lastFocus.focus) cal.lastFocus.focus(); }
  function pickDate(v) { closeCalendar(); if (cal.onPick) cal.onPick(v); }
  function paintCalendar() {
    var m = cal.month, y = m.getFullYear(), mo = m.getMonth(), days = new Date(y, mo + 1, 0).getDate();
    var today = ymd(Date.now()), lead = (m.getDay() + 6) % 7;
    var tm = new Date(); tm.setDate(tm.getDate() + 1);
    var nm = new Date(); nm.setDate(nm.getDate() + ((8 - nm.getDay()) % 7 || 7));
    var cells = ["L", "M", "M", "J", "V", "S", "D"].map(function (d) { return h("span", { class: "cp-dow", text: d }); });
    for (var b = 0; b < lead; b++) cells.push(h("span"));
    for (var d = 1; d <= days; d++) {
      (function (d) {
        var v = y + "-" + pad(mo + 1) + "-" + pad(d);
        cells.push(h("button", { type: "button", class: "cp-day" + (v === today ? " today" : "") + (v === cal.value ? " sel" : ""),
          "aria-label": new Date(y, mo, d).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }),
          text: String(d), onclick: function () { pickDate(v); } }));
      })(d);
    }
    var label = m.toLocaleDateString("es-AR", { month: "long", year: "numeric" }).replace(" de ", " ");
    fill(cal.el, [h("div", { class: "cal-pop", role: "dialog", "aria-modal": "true", "aria-label": "Elegí una fecha" }, [
      h("div", { class: "cp-head" }, [
        h("button", { type: "button", class: "cp-nav", "aria-label": "Mes anterior", html: I.left, onclick: function () { cal.month = new Date(y, mo - 1, 1); paintCalendar(); } }),
        h("b", { text: label.charAt(0).toUpperCase() + label.slice(1) }),
        h("button", { type: "button", class: "cp-nav", "aria-label": "Mes siguiente", html: I.right, onclick: function () { cal.month = new Date(y, mo + 1, 1); paintCalendar(); } })
      ]),
      h("div", { class: "cp-quick" }, [
        h("button", { type: "button", text: "Hoy", onclick: function () { pickDate(today); } }),
        h("button", { type: "button", text: "Mañana", onclick: function () { pickDate(ymd(tm.getTime())); } }),
        h("button", { type: "button", text: "Próximo lunes", onclick: function () { pickDate(ymd(nm.getTime())); } })
      ]),
      h("div", { class: "cp-grid" }, cells),
      h("div", { class: "cp-foot" }, [
        cal.value ? h("button", { type: "button", class: "cp-clear", text: "Quitar fecha", onclick: function () { pickDate(""); } }) : h("span"),
        h("button", { type: "button", class: "cp-close", text: "Cerrar", onclick: closeCalendar })
      ])
    ])]);
  }

  /* =========================================================
     v6 · Elegir la tarea del Timer
     ========================================================= */
  function focusTask() {
    var r = running(); if (r) return r;
    var f = ui.focusId && taskById(ui.focusId);
    if (f && !f.done && !isPaused(f)) return f;
    return lastOpen();
  }
  function openTaskChooser() {
    var input = h("input", { type: "text", placeholder: "Buscar tarea", "aria-label": "Buscar tarea" });
    var list = h("div", { class: "pick-list tall" });
    var cur = focusTask();
    function choose(t) {
      closeSheet();
      var r = running();
      if (r && r.id !== t.id) startTask(t);       // si había otra corriendo, cambia a esta
      else { ui.focusId = t.id; render(); }
    }
    function paint() {
      var q = norm(input.value).split(" ").filter(Boolean);
      var items = state.tasks.filter(function (t) { return !t.done && !isPaused(t) && isMine(t); })
        .filter(function (t) { var s = searchText(t); return q.every(function (w) { return s.indexOf(w) !== -1; }); });
      var groups = {};
      items.forEach(function (t) { var p = taskParent(t) || "Sin categoría"; (groups[p] = groups[p] || []).push(t); });
      var order = state.parents.concat(["Sin categoría"]).filter(function (p) { return groups[p]; });
      var nodes = [];
      order.forEach(function (p) {
        nodes.push(h("div", { class: "pick-group", text: p + " · " + groups[p].length }));
        groups[p].sort(function (a, b) { return prioIndex(a) - prioIndex(b) || a.order - b.order; }).forEach(function (t) {
          var c = catById(t.cat), due = dueInfo(t);
          nodes.push(h("button", { type: "button", class: "pick-item task-pick" + (cur && cur.id === t.id ? " on" : ""), onclick: function () { choose(t); } }, [
            h("span", { class: "dot", style: "background:" + (c ? c.color : "#b9b2a8") }),
            h("span", { class: "tp-txt" }, [h("span", { text: t.name }), h("small", { text: [c ? c.name : "", t.prio ? prioShort(t.prio) : "", due ? due.txt : ""].filter(Boolean).join(" · ") })]),
            t.runningSince ? h("span", { class: "pick-run", text: "Corriendo" }) : null
          ]));
        });
      });
      if (!items.length) nodes.push(h("p", { class: "field-meta", text: input.value ? "No hay tareas que coincidan." : "No tenés tareas pendientes." }));
      nodes.push(h("button", { type: "button", class: "pick-item new", onclick: function () { closeSheet(); openAdd(); } }, [h("span", { text: "+ Nueva tarea…" })]));
      fill(list, nodes);
    }
    input.addEventListener("input", paint);
    paint();
    openSheet("Elegí la tarea", [input, list]);
  }

  /* =========================================================
     v6 · Reporte ejecutivo (imagen)
     ========================================================= */
  function reportCfg() {
    var r = (state.profile && state.profile.report) || {};
    return { title: r.title || "Reporte de gestión", subtitle: r.subtitle || (state.profile && state.profile.name) || "",
      format: r.format === "h" ? "h" : "v", scope: r.scope === "mine" ? "mine" : "team", personal: !!r.personal };
  }
  var rep = null;
  function reportPeriod(kind, offset, now) {
    if (kind === "month") {
      var mb = monthBounds(offset, now);
      return { from: mb.from, to: mb.to, label: monthLabel(mb.date), short: "mes-" + ymd(mb.from).slice(0, 7) };
    }
    var from = startOfWeek(now) + offset * 7 * 86400000, to = from + 7 * 86400000;
    var a = new Date(from), b = new Date(to - 86400000);
    var wk = isoWeek(a);
    var same = a.getMonth() === b.getMonth();
    var lbl = "Semana " + wk + " · " + a.getDate() + (same ? "" : " de " + a.toLocaleDateString("es-AR", { month: "long" })) + " al " + b.getDate() + " de " + b.toLocaleDateString("es-AR", { month: "long" }) + " " + b.getFullYear();
    return { from: from, to: to, label: lbl, short: "semana-" + wk };
  }
  function isoWeek(d) {
    var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    var day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
    return Math.ceil(((t - new Date(Date.UTC(t.getUTCFullYear(), 0, 1))) / 86400000 + 1) / 7);
  }
  function computeReport(o) {
    var now = Date.now(), per = reportPeriod(o.kind, o.offset, now), cap = Math.min(per.to, now), today = startOfDay(now);
    var pool = state.tasks.filter(function (t) {
      if (o.scope === "mine" && !isMine(t)) return false;
      if (!o.personal && norm(taskParent(t)) === "personal") return false;
      if (o.team && o.team !== "all" && norm(t.resp) !== norm(o.team)) return false;
      return true;
    });
    var isCancel = function (t) { return /cancel/i.test(t.status || ""); };
    var closed = pool.filter(function (t) { return t.done && !isCancel(t) && t.doneAt >= per.from && t.doneAt < per.to; });
    var created = pool.filter(function (t) { var c = t.reqAt ? new Date(t.reqAt + "T12:00:00").getTime() : t.createdAt; return c >= per.from && c < per.to; });
    var open = pool.filter(function (t) { return !t.done && !isPaused(t); });
    var paused = pool.filter(isPaused);
    var dueMs = function (t) { var p = t.dueAt.split("-"); return new Date(+p[0], +p[1] - 1, +p[2]).getTime(); };
    var overdue = open.filter(function (t) { return t.dueAt && dueMs(t) < today; });
    var withDue = closed.filter(function (t) { return t.dueAt; });
    var onTime = withDue.filter(function (t) { return t.doneAt < dueMs(t) + 86400000; });
    var hours = pool.reduce(function (a, t) { return a + rangeMs(t, per.from, cap); }, 0);
    var stale = open.filter(function (t) { return Math.max(t.upd || 0, t.sAt || 0, t.createdAt) < now - 14 * 86400000; });
    function group(keyFn, names) {
      var g = {};
      pool.forEach(function (t) {
        var k = keyFn(t) || "";
        var e = g[k] = g[k] || { name: k, closed: 0, open: 0, ms: 0 };
        if (closed.indexOf(t) !== -1) e.closed++;
        if (open.indexOf(t) !== -1) e.open++;
        e.ms += rangeMs(t, per.from, cap);
      });
      var arr = Object.keys(g).map(function (k) { return g[k]; }).filter(function (e) { return e.closed || e.open || e.ms >= 60000; });
      return arr.sort(function (a, b) { return (b.closed + b.open) - (a.closed + a.open) || b.ms - a.ms; });
    }
    var byParent = group(function (t) { return taskParent(t) || "Sin categoría"; });
    var byCat = group(function (t) { var c = catById(t.cat); return c ? c.name : "Sin categoría"; });
    var byTeam = group(function (t) { return teamOf(t) || "Sin equipo"; });
    // retrabajo del período
    var poolIds = {}; pool.forEach(function (t) { poolIds[t.id] = 1; });
    var evs = state.rw.filter(function (e) { return poolIds[e.taskId] && e.at >= per.from && e.at < per.to; });
    var rwTasks = {}; evs.forEach(function (e) { rwTasks[e.taskId] = 1; });
    var active = pool.filter(function (t) { return closed.indexOf(t) !== -1 || open.indexOf(t) !== -1; });
    var reasons = {}; evs.forEach(function (e) { var k = e.reason || "Sin especificar"; reasons[k] = (reasons[k] || 0) + 1; });
    var rwTeams = {}; evs.forEach(function (e) { var k = e.team || "Sin equipo"; rwTeams[k] = (rwTeams[k] || 0) + 1; });
    var toList = function (o) { return Object.keys(o).map(function (k) { return { name: k, n: o[k] }; }).sort(function (a, b) { return b.n - a.n; }); };
    var rwHours = pool.reduce(function (a, t) { return a + reworkMs(t, per.from, cap); }, 0);
    var rework = { events: evs.length, reopen: evs.filter(function (e) { return e.type === "reapertura"; }).length, rounds: evs.filter(function (e) { return e.type !== "reapertura"; }).length,
      tasks: Object.keys(rwTasks).length, pct: active.length ? Math.round(Object.keys(rwTasks).length / active.length * 100) : 0,
      avg: Object.keys(rwTasks).length ? Math.round(evs.length / Object.keys(rwTasks).length * 10) / 10 : 0, hours: rwHours,
      reasons: toList(reasons), teams: toList(rwTeams) };
    return {
      per: per, closed: closed.sort(function (a, b) { return b.doneAt - a.doneAt; }), created: created, open: open, paused: paused,
      overdue: overdue.sort(function (a, b) { return dueMs(a) - dueMs(b); }), onTimePct: withDue.length ? Math.round(onTime.length / withDue.length * 100) : null,
      withDue: withDue.length, hours: hours, rework: rework, stale: stale, byParent: byParent, byCat: byCat, byTeam: byTeam, cancelled: pool.filter(function (t) { return t.done && isCancel(t) && t.doneAt >= per.from && t.doneAt < per.to; }).length,
      dueMs: dueMs, today: today
    };
  }

  var RC = { bg: "#EFEAE6", card: "#FFFFFF", ink: "#383838", muted: "#666666", line: "#D9D4CF", accent: "#F58220", accent2: "#FF3525", light: "#F3D7B4", bad: "#D62619", good: "#367B59" };
  var RF = '"Plus Jakarta Sans", Jost, "Avenir Next", "Segoe UI", system-ui, sans-serif';
  function drawReport(o) {
    var d = computeReport(o), cfg = reportCfg(), H = o.format === "h";
    var W = H ? 1920 : 1080, P = H ? 72 : 64;
    var c = document.createElement("canvas"), x = c.getContext("2d");
    // primero medimos la altura (vertical) y después dibujamos
    function run(draw) {
      var y = P;
      function font(sz, wt) { x.font = (wt || 400) + " " + sz + "px " + RF; }
      function txt(s, X, Y, sz, wt, col, align, maxW) {
        font(sz, wt); x.fillStyle = col || RC.ink; x.textAlign = align || "left"; x.textBaseline = "alphabetic";
        s = String(s);
        if (maxW && x.measureText(s).width > maxW) { while (s.length > 1 && x.measureText(s + "…").width > maxW) s = s.slice(0, -1); s += "…"; }
        if (draw) x.fillText(s, X, Y);
        return x.measureText(s).width;
      }
      function rr(X, Y, w, hh, r, col) { if (!draw) return; x.fillStyle = col; x.beginPath(); x.roundRect ? x.roundRect(X, Y, w, hh, r) : x.rect(X, Y, w, hh); x.fill(); }
      function section(title, X, Y, w) { Y += 26; txt(title.toUpperCase(), X, Y, H ? 20 : 19, 600, RC.muted); if (draw) { x.fillStyle = RC.line; x.fillRect(X, Y + 14, w, 2); } return Y + 50; }
      function bars(list, X, Y, w, max) {
        var top = Math.max.apply(null, list.map(function (e) { return e.closed + e.open; }).concat([1]));
        list.slice(0, max).forEach(function (e) {
          txt(e.name, X, Y + 22, 24, 500, RC.ink, "left", w * 0.36);
          var bx = X + w * 0.38, bw = w * 0.32, total = e.closed + e.open;
          rr(bx, Y + 4, bw, 22, 11, "#EDEAE3");
          if (total) { rr(bx, Y + 4, Math.max(22, bw * total / top), 22, 11, RC.light); }
          if (e.closed) rr(bx, Y + 4, Math.max(22, bw * e.closed / top), 22, 11, RC.accent);
          txt(e.closed + (e.closed === 1 ? " cerrada · " : " cerradas · ") + e.open + (e.open === 1 ? " abierta" : " abiertas"), X + w, Y + 22, 19, 400, RC.muted, "right");
          Y += H ? 42 : 46;
        });
        if (!list.length) { txt("Sin movimiento en el período.", X, Y + 20, 22, 400, RC.muted); Y += 40; }
        return Y + 10;
      }
      function rwBlock(X, Y, w, compact) {
        var r = d.rework;
        if (!r.events) { txt("Sin retrabajos en el período.", X, Y + 20, 22, 400, RC.muted); return Y + 46; }
        var stats = [[String(r.events), r.events === 1 ? "retrabajo" : "retrabajos"], [r.pct + "%", "tareas afectadas"], [String(r.avg).replace(".", ","), "rondas por tarea"], [hm(r.hours), "horas de retrabajo"]];
        var sw = (w - 3 * 14) / 4;
        stats.forEach(function (st, i) {
          var sx = X + i * (sw + 14);
          var bh = compact ? 86 : 104;
          rr(sx, Y, sw, bh, 18, RC.card);
          txt(st[0], sx + 18, Y + (compact ? 46 : 56), compact ? 36 : 42, 300, i === 0 ? RC.accent2 : RC.ink, "left", sw - 26);
          txt(st[1], sx + 18, Y + (compact ? 72 : 86), 17, 400, RC.muted, "left", sw - 26);
        });
        Y += compact ? 108 : 128;
        txt((r.reopen ? r.reopen + (r.reopen === 1 ? " reapertura" : " reaperturas") : "") + (r.reopen && r.rounds ? " · " : "") + (r.rounds ? r.rounds + (r.rounds === 1 ? " ronda de cambios" : " rondas de cambios") : ""), X, Y, 19, 500, RC.muted, "left", w);
        Y += 22;
        var top = r.reasons[0] ? r.reasons[0].n : 1;
        r.reasons.slice(0, compact ? 2 : 4).forEach(function (m) {
          txt(m.name, X, Y + 22, 22, 500, RC.ink, "left", w * 0.5);
          rr(X + w * 0.52, Y + 6, w * 0.34, 18, 9, "#EDEAE3");
          rr(X + w * 0.52, Y + 6, Math.max(18, w * 0.34 * m.n / top), 18, 9, RC.accent2);
          txt(String(m.n), X + w, Y + 22, 20, 500, RC.muted, "right");
          Y += compact ? 36 : 40;
        });
        return Y + 10;
      }
      function items(list, X, Y, w, max, kind) {
        list.slice(0, max).forEach(function (t) {
          var c2 = catById(t.cat);
          rr(X, Y + 6, 10, 10, 5, kind === "bad" ? RC.bad : (c2 ? c2.color : RC.accent));
          txt(t.name, X + 26, Y + 20, 24, 500, RC.ink, "left", w - 30);
          var sub = kind === "bad"
            ? ["Venció el " + fmtDue(t.dueAt), t.owner ? "lleva " + t.owner : "", t.resp].filter(Boolean).join(" · ")
            : [t.deliv, t.resp, t.owner].filter(Boolean).join(" · ") || (c2 ? c2.name : "");
          if (sub) txt(sub, X + 26, Y + 48, 19, 400, RC.muted, "left", w - 30);
          Y += sub ? 70 : 44;
        });
        if (list.length > max) { txt("+ " + (list.length - max) + " más", X + 26, Y + 16, 19, 500, RC.muted); Y += 34; }
        if (!list.length) { txt(kind === "bad" ? "Nada vencido." : "Sin cierres en el período.", X, Y + 20, 22, 400, RC.muted); Y += 40; }
        return Y + 10;
      }

      if (draw) { x.fillStyle = RC.bg; x.fillRect(0, 0, W, c.height); }
      // encabezado
      txt(d.per.label.toUpperCase() + (o.team && o.team !== "all" ? " · EQUIPO " + o.team.toUpperCase() : ""), P, y + 22, H ? 22 : 20, 600, RC.accent);
      y += 76;
      txt(cfg.title, P, y, H ? 60 : 52, 600, RC.ink, "left", W - 2 * P);
      y += 44;
      if (cfg.subtitle) { txt(cfg.subtitle, P, y, H ? 26 : 24, 400, RC.muted, "left", W - 2 * P); y += 20; }
      y += 34;

      // KPIs
      var kpis = [
        [String(d.closed.length), "Cerradas", d.cancelled ? d.cancelled + " canceladas" : ""],
        [String(d.created.length), "Nuevas", "pedidas en el período"],
        [String(d.open.length), "Abiertas", d.paused.length ? d.paused.length + " pausadas" : "en curso hoy"],
        [String(d.overdue.length), "Vencidas", "al día de hoy"],
        [d.onTimePct == null ? "—" : d.onTimePct + "%", "A tiempo", d.withDue ? "de " + d.withDue + " con fecha" : "sin fechas para medir"],
        [hm(d.hours), "Horas", "registradas con el timer"]
      ];
      var cols = H ? 6 : 3, gap = 18, kw = ((H ? W - 2 * P : W - 2 * P) - gap * (cols - 1)) / cols, kh = H ? 158 : 188;
      kpis.forEach(function (k, i) {
        var cx = P + (i % cols) * (kw + gap), cy = y + Math.floor(i / cols) * (kh + gap);
        rr(cx, cy, kw, kh, 22, RC.card);
        var bad = k[1] === "Vencidas" && k[0] !== "0";
        txt(k[0], cx + 26, cy + (H ? 82 : 92), H ? 64 : 68, 300, bad ? RC.bad : RC.ink, "left", kw - 40);
        txt(k[1], cx + 26, cy + (H ? 118 : 132), 24, 600, RC.ink);
        if (k[2]) txt(k[2], cx + 26, cy + (H ? 146 : 164), 18, 400, RC.muted, "left", kw - 40);
      });
      y += Math.ceil(kpis.length / cols) * (kh + gap) + 34;

      if (H) {
        // dos columnas
        var cw = (W - 2 * P - 60) / 2, lx = P, rx = P + cw + 60, ly = y, ry = y;
        ly = section("Por área", lx, ly - 26, cw); ly = bars(d.byParent, lx, ly, cw, 3);
        ly = section("Por categoría", lx, ly, cw); ly = bars(d.byCat, lx, ly, cw, 2);
        ly = section("Por equipo", lx, ly, cw); ly = bars(d.byTeam, lx, ly, cw, 3);
        ry = section("Principales entregas", rx, ry - 26, cw); ry = items(d.closed, rx, ry, cw, 3, "good");
        ry = section("Retrabajo", rx, ry, cw); ry = rwBlock(rx, ry, cw, true);
        ry = section("Alertas", rx, ry, cw); ry = items(d.overdue, rx, ry, cw, 2, "bad");
        if (d.stale.length) { txt(d.stale.length + (d.stale.length === 1 ? " tarea abierta sin actualizar" : " tareas abiertas sin actualizar") + " hace más de 14 días", rx, ry + 16, 20, 500, RC.accent2, "left", cw); ry += 40; }
        y = Math.max(ly, ry);
      } else {
        var w = W - 2 * P;
        y = section("Por área", P, y - 26, w); y = bars(d.byParent, P, y, w, 4);
        y = section("Por categoría", P, y, w); y = bars(d.byCat, P, y, w, 6);
        y = section("Por equipo", P, y, w); y = bars(d.byTeam, P, y, w, 6);
        y = section("Principales entregas", P, y, w); y = items(d.closed, P, y, w, 6, "good");
        y = section("Retrabajo", P, y, w); y = rwBlock(P, y, w, false);
        y = section("Alertas", P, y, w); y = items(d.overdue, P, y, w, 4, "bad");
        if (d.stale.length) { txt(d.stale.length + (d.stale.length === 1 ? " tarea abierta sin actualizar" : " tareas abiertas sin actualizar") + " hace más de 14 días", P, y + 16, 21, 500, RC.accent2, "left", w); y += 44; }
      }
      y += 30;
      txt("Generado el " + new Date().toLocaleDateString("es-AR") + (o.team && o.team !== "all" ? " · equipo " + o.team : o.scope === "mine" ? " · tareas propias" : " · todo el equipo") + (o.personal ? "" : " · sin Personal"), P, y, 18, 400, RC.muted);
      return y + P - 20;
    }
    c.width = W; c.height = 4000;
    var need = run(false);
    c.height = H ? Math.max(1080, need) : Math.max(1350, need);
    run(true);
    return { canvas: c, data: d };
  }
  function openReport() {
    var cfg = reportCfg();
    rep = rep || { kind: "week", offset: 0, scope: cfg.scope, format: cfg.format, personal: cfg.personal };
    var img = h("img", { class: "rep-img", alt: "Vista previa del reporte" });
    var info = h("p", { class: "field-meta" });
    var lbl = h("b", { class: "rep-period" });
    function seg(name, opts, key) {
      return h("div", { class: "seg light", role: "group", "aria-label": name }, opts.map(function (o) {
        return h("button", { type: "button", "aria-pressed": String(rep[key] === o[0]), text: o[1], onclick: function () { rep[key] = o[0]; if (key === "kind") rep.offset = 0; paint(); } });
      }));
    }
    var ctrls = h("div", { class: "rep-ctrls" });
    var lastBlob = null, fileName = "";
    function paint() {
      fill(ctrls, [
        seg("Período", [["week", "Semana"], ["month", "Mes"]], "kind"),
        h("div", { class: "rep-nav" }, [
          h("button", { type: "button", class: "cp-nav", "aria-label": "Período anterior", html: I.left, onclick: function () { rep.offset--; paint(); } }),
          lbl,
          h("button", { type: "button", class: "cp-nav", "aria-label": "Período siguiente", html: I.right, disabled: rep.offset >= 0, onclick: function () { if (rep.offset < 0) { rep.offset++; paint(); } } })
        ]),
        seg("Alcance", [["team", "Todo el equipo"], ["mine", "Solo lo mío"]], "scope"),
        seg("Formato", [["v", "Vertical"], ["h", "Horizontal"]], "format"),
        (function () {
          var teams = state.teams.slice();
          state.tasks.forEach(function (t) { if (t.resp && !teams.some(function (x) { return norm(x) === norm(t.resp); })) teams.push(teamOf(t)); });
          var sel = h("select", { class: "rep-team", "aria-label": "Equipo", onchange: function (e) { rep.team = e.target.value; paint(); } },
            [h("option", { value: "all", text: "Todos los equipos" })].concat(teams.map(function (x) { return h("option", { value: x, text: "Equipo " + x }); })));
          sel.value = rep.team || "all";
          return sel;
        })(),
        h("label", { class: "rep-check" }, [h("input", { type: "checkbox", checked: rep.personal, onchange: function (e) { rep.personal = e.target.checked; paint(); } }), h("span", { text: "Incluir Personal" })])
      ]);
      var out = drawReport(rep);
      lbl.textContent = out.data.per.label;
      fileName = "reporte-" + out.data.per.short + (rep.format === "h" ? "-horizontal" : "") + ".png";
      img.src = out.canvas.toDataURL("image/png");
      lastBlob = null;
      out.canvas.toBlob(function (b) { lastBlob = b; }, "image/png");
      var nc = out.data.closed.length, no = out.data.open.length;
      info.textContent = nc + (nc === 1 ? " cerrada · " : " cerradas · ") + no + (no === 1 ? " abierta · " : " abiertas · ") + hm(out.data.hours) + " h" + (out.data.rework.events ? " · " + out.data.rework.events + (out.data.rework.events === 1 ? " retrabajo" : " retrabajos") : "");
    }
    function withBlob(fn) { if (lastBlob) fn(lastBlob); else setTimeout(function () { withBlob(fn); }, 120); }
    var actions = h("div", { class: "row" }, [
      h("button", { type: "button", class: "pill-btn solid", text: "Descargar PNG", onclick: function () {
        withBlob(function (b) { var a = h("a", { href: URL.createObjectURL(b), download: fileName }); document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000); });
      } }),
      navigator.canShare ? h("button", { type: "button", class: "pill-btn", text: "Compartir", onclick: function () {
        withBlob(function (b) {
          var f = new File([b], fileName, { type: "image/png" });
          if (navigator.canShare({ files: [f] })) navigator.share({ files: [f], title: reportCfg().title }).catch(function () {});
          else notice("Este navegador no deja compartir imágenes: usá Descargar.");
        });
      } }) : null,
      window.ClipboardItem && navigator.clipboard && navigator.clipboard.write ? h("button", { type: "button", class: "pill-btn", text: "Copiar imagen", onclick: function () {
        var btn = this;
        withBlob(function (b) {
          navigator.clipboard.write([new ClipboardItem({ "image/png": b })]).then(function () { btn.textContent = "Copiada"; }, function () { btn.textContent = "No se pudo copiar"; });
          setTimeout(function () { btn.textContent = "Copiar imagen"; }, 1800);
        });
      } }) : null,
      h("button", { type: "button", class: "pill-btn", text: "Cerrar", onclick: closeSheet })
    ]);
    openSheet("Reporte", [ctrls, h("div", { class: "rep-preview" }, [img]), info, actions]);
    $("sheet").classList.add("wide");
    var ready = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('400 40px "Plus Jakarta Sans"'), document.fonts.load('600 40px "Plus Jakarta Sans"'), document.fonts.load('500 20px "Plus Jakarta Sans"'), document.fonts.load('400 20px Jost')]).catch(function () {}) : Promise.resolve();
    paint();
    ready.then(function () { if (!$("scrim").hidden) paint(); });
  }

  /* =========================================================
     v7 · Equipos, personas y listas compartidas con la planilla
     ========================================================= */
  function addToList(kind, v) {
    v = String(v || "").trim();
    if (!v) return;
    var list = kind === "team" ? state.teams : state.people;
    if (!list.some(function (x) { return norm(x) === norm(v); })) { list.push(v); listsChanged(); }
  }
  function listsChanged() { state.listsDirty = true; state.listsVer = (state.listsVer || 0) + 1; syncSoon(); }
  function teamOf(t) {
    var v = String(t.resp || "").trim();
    var hit = state.teams.filter(function (x) { return norm(x) === norm(v); })[0];
    return hit || (v ? v.charAt(0).toUpperCase() + v.slice(1) : "");
  }
  function catsForSheet() { return state.cats.map(function (c) { return { name: c.name, parent: catParent(c), color: c.color }; }); }
  // Toma las listas de la planilla (si no hay cambios locales pendientes)
  function adoptLists(l) {
    if (!l) return;
    if (Array.isArray(l.reasons) && l.reasons.length) state.lists.reasons = l.reasons.map(String);
    if (state.listsDirty) return;
    if (Array.isArray(l.parents) && l.parents.length) state.parents = l.parents.map(String);
    if (Array.isArray(l.teams) && l.teams.length) state.teams = l.teams.map(String);
    if (Array.isArray(l.people)) state.people = l.people.map(String);
    if (Array.isArray(l.cats) && l.cats.length) {
      var keep = [], extra = false;
      l.cats.forEach(function (sc) {
        var name = String(sc.name || "").trim(); if (!name) return;
        var c = state.cats.filter(function (x) { return norm(x.name) === norm(name); })[0];
        if (!c) c = { id: slugFor(name, state.cats.concat(keep).map(function (k) { return k.id; })), name: name.slice(0, 24), color: "" };
        if (sc.parent) c.parent = String(sc.parent);
        if (/^#[0-9a-f]{6}$/i.test(sc.color || "")) c.color = sc.color;
        if (!c.color) c.color = nextFreeColor(keep.map(function (k) { return k.color; }));
        keep.push(c);
      });
      // categorías que la planilla no tiene: se quedan solo si alguna tarea las usa (y se suben)
      state.cats.forEach(function (c) {
        if (keep.indexOf(c) !== -1) return;
        if (state.tasks.some(function (t) { return t.cat === c.id; })) { keep.push(c); extra = true; }
      });
      state.cats = keep;
      if (extra) state.listsDirty = true;
    }
  }

  /* =========================================================
     v7 · Retrabajo
     ========================================================= */
  function registerRework(t, type, reason, opts) {
    opts = opts || {};
    var now = Date.now();
    var ev = { id: opts.id || ("rw" + now.toString(36) + Math.random().toString(36).slice(2, 6)), at: now, taskId: t.id, task: t.name,
      type: type, reason: reason || "Sin especificar", team: teamOf(t), owner: t.owner || "", sent: false };
    if (!state.rw.some(function (e) { return e.id === ev.id; })) state.rw.push(ev);
    t.rework = (t.rework || 0) + 1;
    if (!t.rwSince) t.rwSince = now;
    touch(t); save();
  }
  // Pide el motivo. onPick(reason) o onCancel()
  function askReason(t, type, onPick, onCancel) {
    var picked = false;
    var title = type === "reapertura" ? "¿Por qué se reabre?" : "Ronda de cambios";
    var reasons = (state.lists.reasons && state.lists.reasons.length) ? state.lists.reasons : DEFAULT_LISTS.reasons;
    var other = h("input", { type: "text", maxlength: "80", placeholder: "Otro motivo…", "aria-label": "Otro motivo" });
    function go(r) { picked = true; closeSheet(); onPick(r); }
    var list = h("div", { class: "pick-list" }, reasons.map(function (r) {
      return h("button", { type: "button", class: "pick-item", onclick: function () { go(r); } }, [h("span", { text: r })]);
    }).concat([h("button", { type: "button", class: "pick-item muted", onclick: function () { go("Sin especificar"); } }, [h("span", { text: "Sin especificar" })])]));
    other.addEventListener("keydown", function (e) { if (e.key === "Enter" && other.value.trim()) { e.preventDefault(); go(other.value.trim()); } });
    openSheet(title, [h("p", { text: t.name + (t.rework ? " · ya tuvo " + t.rework + (t.rework === 1 ? " retrabajo" : " retrabajos") : "") }), list,
      h("div", { class: "row" }, [other, h("button", { type: "button", class: "pill-btn solid", text: "Usar", onclick: function () { if (other.value.trim()) go(other.value.trim()); else other.focus(); } })]),
      h("div", { class: "row" }, [h("button", { type: "button", class: "pill-btn", text: "Cancelar", onclick: function () { closeSheet(); } })])]);
    sheetOnClose = function () { if (!picked && onCancel) onCancel(); };
  }
  function reopenWithReason(t, toStatus) {
    askReason(t, "reapertura", function (reason) {
      applyStatus(t, toStatus || firstStatus("activa", "Pendiente"));
      registerRework(t, "reapertura", reason);
      render();
    }, function () { render(); });
  }
  function reworkMs(t, from, to) { return t.rwSince ? rangeMs(t, Math.max(from, t.rwSince), to) : 0; }

  /* =========================================================
     v7 · Avisos (notificaciones)
     ========================================================= */
  var NOTIF_KEY = "mis-tareas-avisos";
  function notifCfg() { try { return JSON.parse(localStorage.getItem(NOTIF_KEY) || "{}") || {}; } catch (e) { return {}; } }
  function saveNotifCfg(c) { try { localStorage.setItem(NOTIF_KEY, JSON.stringify(c)); } catch (e) {} }
  function notifOn() { return "Notification" in window && Notification.permission === "granted" && notifCfg().on !== false; }
  function notify(title, body, tag) {
    if (!notifOn()) return;
    var opts = { body: body, tag: tag || "mis-tareas", icon: "icons/icon-192.png", badge: "icons/icon-192.png" };
    if (navigator.serviceWorker && navigator.serviceWorker.ready && location.protocol !== "file:") {
      navigator.serviceWorker.ready.then(function (reg) { reg.showNotification(title, opts); }).catch(function () { try { new Notification(title, opts); } catch (e) {} });
    } else { try { new Notification(title, opts); } catch (e) {} }
  }
  // Una vez por día: lo que vence hoy, mañana y lo vencido (tareas propias)
  function checkDueNotifs() {
    var c = notifCfg();
    if (!notifOn() || c.due === false) return;
    var today = ymd(Date.now());
    if (c.lastDue === today) return;
    var mine = state.tasks.filter(function (t) { return !t.done && !isPaused(t) && isMine(t) && t.dueAt; });
    var info = mine.map(function (t) { return { t: t, d: dueInfo(t) }; }).filter(function (x) { return x.d && x.d.days <= 1; });
    var late = info.filter(function (x) { return x.d.days < 0; }), hoy = info.filter(function (x) { return x.d.days === 0; }), man = info.filter(function (x) { return x.d.days === 1; });
    var parts = [];
    if (hoy.length) parts.push("Vencen hoy: " + hoy.map(function (x) { return x.t.name; }).slice(0, 3).join(", ") + (hoy.length > 3 ? "…" : ""));
    if (man.length) parts.push("Mañana: " + man.map(function (x) { return x.t.name; }).slice(0, 3).join(", ") + (man.length > 3 ? "…" : ""));
    if (late.length) parts.push(late.length + (late.length === 1 ? " tarea vencida" : " tareas vencidas"));
    c.lastDue = today; saveNotifCfg(c);
    if (parts.length) notify("Tus vencimientos", parts.join(" · "), "vencimientos");
  }
  function requestNotifs() {
    if (!("Notification" in window)) { notice(IS_IOS ? "En iPhone los avisos funcionan solo con la app instalada en la pantalla de inicio (Compartir → Agregar a inicio)." : "Este navegador no permite avisos."); return Promise.resolve(false); }
    return Notification.requestPermission().then(function (p) {
      var c = notifCfg(); c.on = p === "granted"; saveNotifCfg(c);
      if (p === "granted") { notify("Avisos activados", "Te voy a avisar cuando se cumpla la meta del timer y cuando algo esté por vencer.", "prueba"); }
      return p === "granted";
    });
  }
  setInterval(function () { if (!document.hidden) checkDueNotifs(); }, 30 * 60000);

  /* =========================================================
     Render
     ========================================================= */

  function render(force) {
    if ((ui.editingId || ui.dragging) && !force) return;
    var now = Date.now();
    if (ui.filter !== "all" && ui.filter !== "none" && !catById(ui.filter)) ui.filter = "all";
    if (ui.parent !== "all" && !state.parents.some(function (p) { return norm(p) === norm(ui.parent); })) ui.parent = "all";

    var isTodo = ui.tab === "pendientes";
    $("viewTodo").hidden = !isTodo; $("viewTimer").hidden = isTodo;
    $("tabTodo").setAttribute("aria-selected", String(isTodo));
    $("tabTimer").setAttribute("aria-selected", String(!isTodo));
    $("startBtn").hidden = isTodo;
    $("nameInput").placeholder = isTodo ? "Escribí una tarea…" : "¿En qué vas a trabajar?";
    $("addOnlyBtn").setAttribute("aria-label", isTodo ? "Agregar" : "Agregar sin arrancar");
    $("addOnlyBtn").title = isTodo ? "Agregar" : "Agregar sin arrancar";
    $("cntTodo").textContent = String(state.tasks.filter(function (t) { return !t.done && !isPaused(t) && isMine(t); }).length);
    setSyncUi.apply(null, syncOn() ? (sync.busy ? ["busy", "Sincronizando…"] : syncCfg().err ? ["err", syncCfg().err] : ["ok", syncCfg().last ? "Sincronizado " + agoText(syncCfg().last) : "Planilla conectada"]) : ["off", ""]);

    renderCatSelect();
    renderDraft();
    document.querySelectorAll("[data-chips]").forEach(renderChips);
    if (isTodo) renderTodo(now); else renderTimer(now);
    ui.fresh = {};
    tick(true);
  }

  function renderCatSelect() {
    var sel = $("catSelect"), cur = sel.value;
    var opts = state.cats.map(function (c) { return h("option", { value: c.id, text: c.name }); });
    opts.push(h("option", { value: "", text: "Sin categoría" }));
    fill(sel, opts);
    if (!ui.pickedCat && ui.filter !== "all" && ui.filter !== "none") cur = ui.filter;
    if (!ui.pickedCat && !ui.catInit && state.cats[0]) cur = state.cats[0].id;
    ui.catInit = true;
    sel.value = (cur === "" || catById(cur)) ? cur : (state.cats[0] ? state.cats[0].id : "");
  }

  function whoMatch(t) { return ui.who === "all" || (ui.who === "mine" ? isMine(t) : !isMine(t)); }
  function renderTodo(now) {
    var scope = state.tasks.filter(whoMatch);
    var total = scope.length, done = scope.filter(function (t) { return t.done; }).length;
    var paused = scope.filter(isPaused).length;
    $("tdTotal").textContent = String(total);
    $("tdDone").textContent = String(done);
    $("tdOpen").textContent = String(total - done - paused);
    var pct = total ? Math.round(done / total * 100) : 0;
    $("tdPct").textContent = String(pct);
    $("tdBar").style.width = pct + "%";
    renderBento(now);
    $("whoSeg").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.who === ui.who)); });
    $("sortSeg").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.sort === ui.sort)); });

    var open = sortOpen(scope.filter(function (t) { return !t.done && !isPaused(t) && matches(t); }));
    var pz = sortOpen(scope.filter(function (t) { return isPaused(t) && matches(t); }));
    var fin = scope.filter(function (t) { return t.done && matches(t); }).sort(function (a, b) { return b.doneAt - a.doneAt; });
    $("todoTitle").textContent = (ui.who === "deleg" ? "Delegadas · " : "Por hacer · ") + open.length;
    fill($("todoList"), open.map(function (t) { return row(t, "todo", now); }));
    $("todoEmpty").hidden = open.length > 0;
    $("todoEmpty").textContent = state.tasks.length === 0
      ? (SR ? "Todavía no hay tareas. Tocá el micrófono de abajo y dictá varias seguidas, o escribila y apretá Enter." : "Todavía no hay tareas. Escribí la primera abajo y apretá Enter.")
      : ui.who === "deleg" && !scope.length ? "No hay tareas delegadas. Son las que en la planilla lleva otra persona en “Quién lo lleva”."
      : fin.length ? "Nada pendiente acá. Todo hecho." : "No hay tareas en esta categoría.";
    $("todoPausedCard").hidden = pz.length === 0;
    $("todoPausedTitle").textContent = "Pausadas · " + pz.length;
    fill($("todoPausedList"), pz.map(function (t) { return row(t, "todo", now); }));
    $("todoDoneCard").hidden = fin.length === 0;
    $("todoDoneTitle").textContent = "Hechas · " + fin.length;
    var doneNodes = [], lastKey = "";
    fin.forEach(function (t) {
      var d = new Date(t.doneAt || t.createdAt), key = d.getFullYear() + "-" + d.getMonth();
      if (key !== lastKey) {
        lastKey = key;
        var n = fin.filter(function (x) { var dx = new Date(x.doneAt || x.createdAt); return dx.getFullYear() + "-" + dx.getMonth() === key; }).length;
        doneNodes.push(h("li", { class: "month-sep", text: monthLabel(d) + " · " + n }));
      }
      doneNodes.push(row(t, "todo", now));
    });
    fill($("todoDoneList"), doneNodes);
  }

  /* ---------- Timer ---------- */
  function renderTimer(now) {
    renderSegs();
    renderHero();
    renderStats(now);
    renderMonth(now);
    var open = state.tasks.filter(function (t) { return !t.done && !isPaused(t) && isMine(t) && matches(t); }).sort(function (a, b) {
      if (!!b.runningSince !== !!a.runningSince) return b.runningSince ? 1 : -1;
      return lastTouch(b) - lastTouch(a);
    });
    $("timerTitle").textContent = "Tareas · " + open.length;
    fill($("timerList"), open.map(function (t) { return row(t, "timer", now); }));
    $("timerEmpty").hidden = open.length > 0;
    $("timerEmpty").textContent = state.tasks.length === 0
      ? "Todavía no hay tareas. Escribí una en la barra de abajo y tocá el botón amarillo: el reloj arranca al toque."
      : "No hay tareas abiertas en esta categoría.";
  }
  function renderSegs() {
    $("rangeSeg").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.range === ui.range)); });
  }
  function lastOpen() { return state.tasks.filter(function (t) { return !t.done && !isPaused(t) && isMine(t); }).sort(function (a, b) { return lastTouch(b) - lastTouch(a); })[0] || null; }
  function renderHero() {
    var r = running(), focus = focusTask(), last = r ? null : focus;
    $("hero").classList.toggle("running", !!r);
    $("statusTxt").textContent = r ? "Corriendo" : "Detenido";
    $("heroLabel").textContent = r ? "Trabajando en" : last ? "Para retomar" : "Nada corriendo";
    $("heroTask").textContent = focus ? focus.name : "Cargá tu primera tarea abajo";
    var c = focus ? catById(focus.cat) : null;
    $("heroBadge").hidden = !c;
    if (c) $("heroBadge").style.background = c.color;
    $("heroCat").textContent = focus ? (c ? c.name : "Sin categoría") : "";
    var played = focus ? totalMs(focus, Date.now()) > 0 : false;
    $("bigPlay").textContent = r ? "Pausar" : focus ? (played ? "Retomar" : "Empezar") : "Empezar";
    $("bigPlay").setAttribute("aria-label", r ? "Pausar " + r.name : focus ? (played ? "Retomar " : "Empezar ") + focus.name : "Escribí una tarea abajo para empezar");
    $("finishBtn").disabled = !focus;
    $("finishBtn").setAttribute("aria-label", focus ? "Terminar " + focus.name : "Terminar tarea");
    $("goalTxt").textContent = ui.goal ? ui.goal + " min" : "Libre";
    $("goalBtn").setAttribute("aria-label", "Meta por tanda: " + (ui.goal ? ui.goal + " minutos" : "libre") + ". Tocá para cambiar");
  }
  function renderStats(now) {
    var d0 = startOfDay(now), w0 = startOfWeek(now), today = 0, week = 0, byCat = {}, rangeTotal = 0;
    var mb = monthBounds(ui.monthOffset, now);
    var from = ui.range === "day" ? d0 : ui.range === "week" ? w0 : mb.from, to = ui.range === "month" ? Math.min(mb.to, now) : now;
    state.tasks.forEach(function (t) {
      today += rangeMs(t, d0, now); week += rangeMs(t, w0, now);
      var ms = rangeMs(t, from, to), k = catById(t.cat) ? t.cat : "";
      byCat[k] = (byCat[k] || 0) + ms; rangeTotal += ms;
    });
    $("bigToday").textContent = hm(today);
    $("cntTimer").textContent = hm(today);
    $("tWeek").textContent = hm(week);
    $("tOpen").textContent = String(state.tasks.filter(function (t) { return !t.done; }).length);
    $("tDoneToday").textContent = String(state.tasks.filter(function (t) { return t.done && t.doneAt >= d0; }).length);
    var touched = state.tasks.filter(function (t) { return rangeMs(t, d0, now) >= 60000 || t.runningSince; }).length;
    $("bigTodayLbl").textContent = touched ? "Registradas hoy en " + touched + (touched === 1 ? " tarea" : " tareas") : "Registradas hoy";

    var rows = state.cats.map(function (c) { return { name: c.name, color: c.color, ms: byCat[c.id] || 0 }; });
    if (byCat[""]) rows.push({ name: "Sin categoría", color: "#b9b2a8", ms: byCat[""] });
    rows = rows.filter(function (r) { return r.ms >= 60000; }).sort(function (a, b) { return b.ms - a.ms; });
    fill($("board"), rows.length ? rows.map(function (r) {
      var pct = rangeTotal ? Math.round(r.ms / rangeTotal * 100) : 0;
      return h("div", { class: "bar-row" }, [
        h("div", { class: "bar-top" }, [h("span", { class: "dot", style: "background:" + r.color }), h("span", { class: "nm", text: r.name }), h("span", { class: "tm", text: human(r.ms) }), h("span", { class: "pc", text: pct + "%" })]),
        h("div", { class: "bar-track" }, [h("span", { style: "background:" + r.color + ";width:" + Math.max(pct, 2) + "%" })])
      ]);
    }) : [h("p", { class: "hint", text: ui.range === "day" ? "Hoy todavía no registraste tiempo." : ui.range === "week" ? "Esta semana todavía no registraste tiempo." : "En " + monthLabel(new Date(mb.from)).toLowerCase() + " no hay tiempo registrado." })]);
  }

  /* ---------- Vista por mes ---------- */
  function monthBounds(offset, now) {
    var d = new Date(now); d = new Date(d.getFullYear(), d.getMonth() + offset, 1);
    return { from: d.getTime(), to: new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime(), date: d };
  }
  function monthLabel(d) { var s = d.toLocaleDateString("es-AR", { month: "long", year: "numeric" }).replace(" de ", " "); return s.charAt(0).toUpperCase() + s.slice(1); }
  function renderMonth(now) {
    var mb = monthBounds(ui.monthOffset, now), first = mb.date, y = first.getFullYear(), m = first.getMonth();
    var days = new Date(y, m + 1, 0).getDate(), todayStart = startOfDay(now);
    $("monthLabel").textContent = monthLabel(first);
    $("monthNext").disabled = ui.monthOffset >= 0;

    var perDay = [], max = 0, total = 0;
    for (var d = 1; d <= days; d++) {
      var s0 = new Date(y, m, d).getTime(), s1 = new Date(y, m, d + 1).getTime(), ms = 0;
      if (s0 <= now) state.tasks.forEach(function (t) { ms += rangeMs(t, s0, Math.min(s1, now)); });
      perDay.push({ d: d, from: s0, to: s1, ms: ms });
      if (ms > max) max = ms; total += ms;
    }
    var touched = state.tasks.filter(function (t) { return rangeMs(t, mb.from, Math.min(mb.to, now)) >= 60000; }).length;
    var doneN = state.tasks.filter(function (t) { return t.done && t.doneAt >= mb.from && t.doneAt < mb.to; }).length;
    var activeDays = perDay.filter(function (x) { return x.ms >= 60000; }).length;
    $("monthTotal").textContent = hm(total);
    $("monthLbl").textContent = touched
      ? touched + (touched === 1 ? " tarea" : " tareas") + " con tiempo · " + doneN + (doneN === 1 ? " terminada" : " terminadas") + " · " + activeDays + (activeDays === 1 ? " día activo" : " días activos")
      : doneN ? doneN + (doneN === 1 ? " tarea terminada" : " tareas terminadas") + " · sin tiempo registrado" : "Sin actividad este mes";

    if (ui.selDay == null || ui.selDay < mb.from || ui.selDay >= mb.to) ui.selDay = ui.monthOffset === 0 ? todayStart : null;

    var cells = ["L", "M", "M", "J", "V", "S", "D"].map(function (x) { return h("span", { class: "cal-dow", "aria-hidden": "true", text: x }); });
    var lead = (first.getDay() + 6) % 7;
    for (var b = 0; b < lead; b++) cells.push(h("span", { class: "cal-blank", "aria-hidden": "true" }));
    perDay.forEach(function (x) {
      var ratio = max ? x.ms / max : 0, has = x.ms >= 60000, pct = has ? Math.round(22 + 78 * ratio) : 0;
      var future = x.from > now;
      var label = new Date(x.from).toLocaleDateString("es-AR", { weekday: "long", day: "numeric" }) + ": " + (has ? human(x.ms) : "sin tiempo");
      cells.push(h("button", { type: "button", class: "cal-day" + (x.from === todayStart ? " today" : "") + (future ? " future" : ""),
        "aria-pressed": String(ui.selDay === x.from), "aria-label": label, disabled: future,
        style: has ? (isWarm() ? "background:rgba(245,130,32," + (0.14 + 0.8 * ratio).toFixed(2) + ")" + (ratio > 0.55 ? ";color:#fff" : "")
          : "background:rgba(255,255,255," + (0.1 + 0.55 * ratio).toFixed(2) + ")" + (ratio > 0.6 ? ";color:var(--ink)" : "")) : "",
        onclick: function () { ui.selDay = x.from; renderMonth(Date.now()); } }, [
        h("span", { text: String(x.d) }), has ? h("small", { text: hm(x.ms) }) : null
      ]));
    });
    fill($("calendar"), cells);

    var box = $("dayDetail");
    if (ui.selDay == null) { box.hidden = true; return; }
    box.hidden = false;
    var s1 = new Date(ui.selDay); s1 = new Date(s1.getFullYear(), s1.getMonth(), s1.getDate() + 1).getTime();
    var items = state.tasks.map(function (t) { return { t: t, ms: rangeMs(t, ui.selDay, Math.min(s1, now)) }; })
      .filter(function (x) { return x.ms >= 60000; }).sort(function (a, b) { return b.ms - a.ms; });
    var dayTotal = items.reduce(function (a, x) { return a + x.ms; }, 0);
    var doneThatDay = state.tasks.filter(function (t) { return t.done && t.doneAt >= ui.selDay && t.doneAt < s1; });
    var title = new Date(ui.selDay).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
    var kids = [h("div", { class: "dd-head" }, [h("b", { text: title.charAt(0).toUpperCase() + title.slice(1) }), h("span", { text: dayTotal ? human(dayTotal) : "" })])];
    if (!items.length && !doneThatDay.length) kids.push(h("p", { class: "hint", text: "Sin tiempo registrado ese día." }));
    items.forEach(function (x) {
      var c = catById(x.t.cat);
      kids.push(h("div", { class: "dd-row" }, [h("span", { class: "dot", style: "background:" + (c ? c.color : "#b9b2a8") }), h("span", { class: "dd-name", text: x.t.name }), h("span", { class: "dd-time", text: human(x.ms) })]));
    });
    if (doneThatDay.length) kids.push(h("p", { class: "hint", text: "Terminadas ese día: " + doneThatDay.map(function (t) { return t.name; }).join(", ") }));
    fill(box, kids);
  }

  /* ---------- Task card (shared) ---------- */
  function row(t, mode, now) {
    var c = catById(t.cat), color = c ? c.color : "#b9b2a8", paused = isPaused(t), mine = isMine(t);
    var lead;
    if (mode === "todo") {
      lead = h("button", { type: "button", class: "lead check", role: "checkbox", "aria-checked": String(t.done),
        "aria-label": (t.done ? "Volver a pendiente: " : "Marcar como hecha: ") + t.name, title: t.done ? "Volver a pendiente" : "Marcar como hecha",
        html: I.check, onclick: function () { setDone(t, !t.done); } });
    } else {
      lead = h("button", { type: "button", class: "lead", "aria-label": (t.runningSince ? "Pausar " : "Arrancar ") + t.name, title: t.runningSince ? "Pausar" : "Arrancar",
        html: t.runningSince ? I.pause : I.play, onclick: function () { toggleRun(t); } });
    }

    var sessionsToday = t.sessions.filter(function (s) { return s.e >= startOfDay(now); }).length + (t.runningSince ? 1 : 0);
    var kicker = t.runningSince ? "Corriendo ahora" : t.done ? (t.status || "Hecha") : mode === "timer"
      ? (sessionsToday ? sessionsToday + (sessionsToday === 1 ? " tanda hoy" : " tandas hoy") : "Sin arrancar hoy")
      : (c ? (taskParent(t) ? taskParent(t) + " · " : "") + c.name : "Sin categoría");

    // línea de datos: prioridad, estado, vencimiento, entregable/nota
    var meta = [];
    if (mode === "todo") {
      meta.push(chipSelect(t, "prio", "tag-prio" + (t.prio ? "" : " empty"), t.prio ? prioShort(t.prio) : "+ Prioridad", prioColor(t.prio) || "#c9c9c9"));
      meta.push(chipSelect(t, "status", "tag-st", t.status || "Estado"));
    } else {
      if (t.prio) meta.push(h("span", { class: "tag-prio", style: "--p:" + (prioColor(t.prio) || "#c9c9c9"), text: prioShort(t.prio) }));
    }
    var due = dueInfo(t);
    if (mode === "todo") {
      meta.push(h("button", { type: "button", class: "tag-due tag-btn " + (due ? due.cls : t.dueAt ? "" : "empty"), title: "Fecha de entrega",
        "aria-label": "Fecha de entrega de " + t.name + ": " + (t.dueAt ? fmtDue(t.dueAt) : "sin fecha"),
        onclick: function () { openCalendar(t.dueAt, function (v) { t.dueAt = v; touch(t); save(); render(); }); } },
        [h("span", { class: "ti", html: I.calendar }), h("span", { text: t.dueAt ? (due ? due.txt : fmtDue(t.dueAt)) : "Fecha" })]));
      meta.push(h("button", { type: "button", class: "tag-who tag-btn" + (t.owner ? "" : " empty"), title: "Persona asignada", "aria-label": "Persona asignada: " + (t.owner || "sin asignar"),
        onclick: function () { openValuePicker(t, "owner"); } }, [h("span", { class: "ti", html: I.user }), h("span", { text: t.owner || "Persona" })]));
      meta.push(h("button", { type: "button", class: "tag-who tag-btn" + (t.resp ? "" : " empty"), title: "Equipo responsable", "aria-label": "Equipo responsable: " + (t.resp || "sin equipo"),
        onclick: function () { openValuePicker(t, "resp"); } }, [h("span", { class: "ti", html: I.users }), h("span", { text: t.resp || "Equipo" })]));
    } else if (due) meta.push(h("span", { class: "tag-due " + due.cls, text: due.txt }));
    if (t.rework) meta.push(h("span", { class: "tag-rw", title: "Retrabajos: " + t.rework, "aria-label": t.rework + (t.rework === 1 ? " retrabajo" : " retrabajos") }, [h("span", { class: "ti", html: I.redo }), h("span", { text: String(t.rework) })]));
    var extra = [t.deliv, t.note].filter(Boolean).join(" · ");

    var main = h("span", { class: "task-name", text: t.name, ondblclick: function () { openTaskSheet(t); } });
    var showTotal = mode === "timer" || hasTime(t);
    var canDrag = mode === "todo" && ui.sort === "manual" && !t.done;
    var li = h("li", { class: "task" + (t.runningSince ? " running" : "") + (t.done ? " done" : "") + (paused ? " paused" : "") + (ui.fresh[t.id] ? " fresh" : ""),
      "data-id": t.id, style: "--c:" + color + ";--on:" + onColor(color) + ";--pc:" + cardTint(t) }, [
      h("div", { class: "task-row" }, [
        canDrag ? h("button", { type: "button", class: "drag", "aria-label": "Mover " + t.name + " (flechas arriba y abajo)", title: "Arrastrá para ordenar", html: I.grip,
          onpointerdown: function (e) { startDrag(e, li, li.parentNode); },
          onkeydown: function (e) { if (e.key === "ArrowUp" || e.key === "ArrowDown") { e.preventDefault(); moveBy(t, li.parentNode, e.key === "ArrowUp" ? -1 : 1); } } }) : null,
        lead,
        h("div", { class: "task-main" }, [
          h("span", { class: "task-kicker", text: kicker }), main,
          meta.length ? h("div", { class: "task-meta" }, meta) : null,
          extra && mode === "todo" ? h("span", { class: "task-extra", text: extra }) : null
        ]),
        showTotal && mode === "timer" ? totalEl(t) : null
      ]),
      h("div", { class: "task-foot" }, [
        mode === "timer" ? quickSelect(t, "cat") : null,
        showTotal && mode === "todo" ? totalEl(t, true) : null,
        h("span", { class: "foot-spacer" }),
        mode === "todo" && !t.done && !paused && mine ? h("button", { type: "button", class: "mini" + (t.runningSince ? " on" : ""), "aria-label": (t.runningSince ? "Pausar el timer de " : "Cronometrar ") + t.name,
          title: t.runningSince ? "Pausar timer" : "Cronometrar", html: t.runningSince ? I.pause : I.play, onclick: function () { toggleRun(t); } }) : null,
        mode === "timer" && !t.done ? h("button", { type: "button", class: "mini", "aria-label": "Terminar " + t.name, title: "Terminar", html: I.check, onclick: function () { setDone(t, true); } }) : null,
        mode === "todo" && !t.done ? h("button", { type: "button", class: "mini", "aria-label": "Registrar una ronda de cambios en " + t.name, title: "Ronda de cambios", html: I.redo,
          onclick: function () { askReason(t, "ronda", function (r) { registerRework(t, "ronda", r); render(); }); } }) : null,
        h("button", { type: "button", class: "mini", "aria-label": "Detalle de " + t.name, title: "Detalle", html: I.edit, onclick: function () { openTaskSheet(t); } }),
        mode === "timer" ? h("button", { type: "button", class: "mini", "aria-label": "Corregir el tiempo de " + t.name, title: "Corregir tiempo", html: I.clock,
          onclick: function () { ui.adjusting = ui.adjusting === t.id ? null : t.id; ui.adjVal = ""; render(); } }) : null,
        mode === "timer" ? null : h("button", { type: "button", class: "mini", "aria-label": "Borrar " + t.name, title: "Borrar", html: I.trash, onclick: function () { removeTask(t); } })
      ])
    ]);
    if (mode === "timer" && ui.adjusting === t.id) li.appendChild(adjustForm(t));
    return li;
  }
  function totalEl(t, inline) {
    return h("div", { class: "task-total" + (inline ? " inline" : ""), title: "Tiempo registrado con el timer" },
      [h("span", { class: "tt" }, [h("span", { class: "ti", html: I.timer }), h("span", { "data-total": t.id })]), h("small", { "data-today": t.id })]);
  }
  // etiqueta del tamaño de su texto con un desplegable nativo invisible encima
  function chipSelect(t, kind, cls, label, color) {
    var sel = quickSelect(t, kind); sel.className = "chip-native";
    var w = h("span", { class: "chipsel " + cls }, [h("span", { text: label }), sel]);
    if (color) { w.style.setProperty("--p", color); w.style.setProperty("--pt", onColor(color)); }
    return w;
  }
  function cardTint(t) {
    var mode = (state.profile && state.profile.cardColor) || "prio";
    if (mode === "none") return "transparent";
    if (mode === "cat") { var c = catById(t.cat); return c ? c.color : "transparent"; }
    return prioColor(t.prio) || "transparent";
  }
  function quickSelect(t, kind) {
    var opts, val, label;
    if (kind === "prio") { opts = [["", "+ Prioridad"]].concat(state.lists.prios.map(function (p) { return [p, prioShort(p)]; })); val = t.prio; label = "Prioridad de " + t.name; }
    else if (kind === "status") { opts = state.lists.statuses.map(function (x) { return [x.name, x.name]; }); val = t.status; label = "Estado de " + t.name; }
    else { opts = state.cats.map(function (x) { return [x.id, x.name]; }).concat([["", "Sin categoría"]]); val = catById(t.cat) ? t.cat : ""; label = "Categoría de " + t.name; }
    var s = h("select", { class: "task-cat", "aria-label": label, onchange: function (e) {
      if (kind === "status" && t.done && statusType(e.target.value) !== "terminada" && !/cancel/i.test(t.status || "")) { reopenWithReason(t, e.target.value); return; }
      if (kind === "prio") t.prio = e.target.value; else if (kind === "status") applyStatus(t, e.target.value); else t.cat = e.target.value;
      touch(t); save(); render();
    } }, opts.map(function (o) { return h("option", { value: o[0], text: o[1] }); }));
    if (val && !opts.some(function (o) { return o[0] === val; })) s.appendChild(h("option", { value: val, text: kind === "prio" ? prioShort(val) : val }));
    s.value = val || "";
    return s;
  }

  function adjustForm(t) {
    var input = h("input", { id: "adj-" + t.id, type: "number", min: "1", step: "1", inputmode: "numeric", placeholder: "min", "aria-label": "Minutos a sumar o restar", value: ui.adjVal,
      oninput: function (e) { ui.adjVal = e.target.value; } });
    function apply(sign) {
      var m = parseFloat(input.value);
      if (!isFinite(m) || m <= 0) { input.focus(); return; }
      adjust(t, sign * m); ui.adjusting = null; ui.adjVal = ""; render();
    }
    setTimeout(function () { input.focus(); }, 0);
    return h("form", { class: "adjust", onsubmit: function (e) { e.preventDefault(); apply(1); } }, [
      h("span", { text: "Corregir" }), input,
      h("button", { type: "submit", class: "pill-btn small", text: "Sumar" }),
      h("button", { type: "button", class: "pill-btn light small", text: "Restar", onclick: function () { apply(-1); } }),
      h("button", { type: "button", class: "pill-btn light small", text: "Cancelar", onclick: function () { ui.adjusting = null; ui.adjVal = ""; render(); } })
    ]);
  }

  function startEdit(id) { var t = taskById(id); if (t) openTaskSheet(t); }

  /* =========================================================
     Clock tick
     ========================================================= */
  var lastMinute = -1, goalFired = false;
  function setRing(p) {
    p = Math.max(0, Math.min(1, p));
    $("ringFill").setAttribute("stroke-dasharray", (p * 100).toFixed(2) + " 100");
  }
  function tick(force) {
    var now = Date.now(), d0 = startOfDay(now), r = running(), hero = $("hero");

    if (ui.tab === "pendientes" && r) $("bFeatKicker").textContent = "En curso · " + hms(now - r.runningSince);
    var pill = $("runningPill");
    pill.hidden = !r || ui.tab === "timer";
    if (r && ui.tab !== "timer") {
      fill(pill, [h("span", { class: "rp-ico", html: I.pause }), h("span", { class: "rp-name", text: r.name }), h("span", { class: "rp-time", text: hms(now - r.runningSince) })]);
      pill.setAttribute("aria-label", "Timer corriendo en " + r.name + ". Ir al timer");
    }

    if (r) {
      var ms = now - r.runningSince, goal = ui.goal * 60000, over = goal && ms > goal;
      if (over && !goalFired) { goalFired = true; chime(); if (notifCfg().goal !== false) notify("Meta cumplida", ui.goal + " min en “" + r.name + "”. ¿Pausa?", "meta"); }
      if (ui.tab === "timer") {
        hero.classList.toggle("over", !!over);
        if (goal) {
          setRing(ms / goal);
          fill($("dialTime"), [document.createTextNode(over ? "+" + hms(ms - goal) : hms(goal - ms)), h("span", { class: "of", text: over ? "de más" : "restan de " + ui.goal + " min" })]);
          $("dialSub").textContent = over ? "Cumpliste la meta. ¿Pausa?" : "";
        } else {
          setRing((ms % 3600000) / 3600000);
          $("dialTime").textContent = hms(ms);
          $("dialSub").textContent = "Total " + hms(totalMs(r, now));
        }
        var st = r.sessions.filter(function (s) { return s.e >= d0; }).length + 1;
        $("heroSessions").textContent = "· tanda " + st + " de hoy";
      }
      document.title = (over ? "✓ " : "▶ ") + hms(ms) + " · " + r.name;
    } else {
      document.title = BASE_TITLE;
      if (force && ui.tab === "timer") {
        hero.classList.remove("over");
        setRing(0);
        $("dialTime").textContent = ui.goal ? pad(ui.goal) + ":00" : "00:00";
        $("dialSub").textContent = ui.goal ? "Meta de " + ui.goal + " min" : "";
        $("heroSessions").textContent = "";
      }
    }
    document.querySelectorAll("[data-total]").forEach(function (el) { var t = taskById(el.getAttribute("data-total")); if (t) el.textContent = hms(totalMs(t, now)); });
    document.querySelectorAll("[data-today]").forEach(function (el) {
      var t = taskById(el.getAttribute("data-today")); if (!t) return;
      var m = rangeMs(t, d0, now); el.textContent = m >= 60000 ? "hoy " + human(m) : "";
    });
    var minute = Math.floor(now / 60000);
    if (minute !== lastMinute) {
      lastMinute = minute;
      if (!force && ui.tab === "timer") renderStats(now);
      if (ui.tab !== "timer") {
        var today = 0; state.tasks.forEach(function (t) { today += rangeMs(t, d0, now); });
        $("cntTimer").textContent = hm(today);
      }
    }
  }
  setInterval(function () { if (running()) tick(false); }, 1000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { render(); checkDueNotifs(); } });

  /* ---------- chime when a goal is reached ---------- */
  var audio = null;
  function unlockAudio() {
    try { if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === "suspended") audio.resume(); } catch (e) {}
  }
  function chime() {
    try { if (navigator.vibrate) navigator.vibrate([200, 100, 200]); } catch (e) {}
    if (!audio) return;
    try {
      [0, 0.22].forEach(function (d, i) {
        var o = audio.createOscillator(), g = audio.createGain(), t0 = audio.currentTime + d;
        o.type = "sine"; o.frequency.value = i ? 1046.5 : 784;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
        o.connect(g); g.connect(audio.destination); o.start(t0); o.stop(t0 + 0.55);
      });
    } catch (e) {}
  }

  /* =========================================================
     Voice (Web Speech API)
     ========================================================= */
  var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  var speech = null, listening = false, wantListen = false, dictMode = "multi", nameBase = "", restarts = [];
  var STOP_WORDS = ["terminar dictado", "fin del dictado", "cortar dictado", "cerrar microfono"];
  var IS_IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var IS_ANDROID = /Android/i.test(navigator.userAgent);
  var IS_STANDALONE = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;

  function parseSpeech(text) {
    var out = [];
    String(text || "").split(/\b(?:siguiente tarea|otra tarea|nueva tarea|pr[oó]xima tarea)\b|[.;]+(?:\s+|$)/i).forEach(function (part) {
      if (!part) return;
      part = part.replace(/^[\s,:\-–]+/, "").replace(/[\s,.:]+$/, "");
      if (!part) return;
      if (STOP_WORDS.indexOf(norm(part)) !== -1) { out.push({ stop: true }); return; }
      var catId = null, prio = "", due = "", owner = "", team = "";
      var dr = extractDate(part); if (dr) { due = dr.v; part = dr.rest; }
      var tm = extractNamed(part, /\bequipo\s+/, knownValues("resp"), true); if (tm) { team = tm.v; part = tm.rest; }
      var om = extractNamed(part, /\b(?:persona|asignad[ao] a|asignar(?:le)? a|responsable)\s+/, knownValues("owner"), true)
        || extractNamed(part, /\bpara\s+/, knownValues("owner"), false);
      if (om) { owner = om.v; part = om.rest; }
      var pm = part.match(/^(.*?)[\s,]*(?:con\s+)?prioridad\s+([a-záéíóúñ]+)(.*)$/i);
      if (pm) {
        var w = norm(pm[2]), alias = { alta: "importante", normal: "media", critica: "urgente" };
        var hitP = state.lists.prios.filter(function (x) { var n = norm(x); return n.indexOf(w) !== -1 || (alias[w] && n.indexOf(alias[w]) !== -1); })[0];
        if (hitP) { prio = hitP; part = (pm[1] + " " + pm[3]).replace(/\s+/g, " ").trim(); }
      }
      var m = part.match(/^(.*?)[\s,]*(?:\b(?:en|para|a)\s+)?(?:la\s+)?categor[ií]a\s+(.+)$/i);
      if (m) {
        var said = norm(m[2]);
        var hit = state.cats.slice().sort(function (a, b) { return b.name.length - a.name.length; })
          .filter(function (c) { var n = norm(c.name); return said === n || said.indexOf(n + " ") === 0; })[0];
        if (hit) {
          var rest = m[2].trim().slice(hit.name.length).replace(/^[\s,:]+/, "");
          var joined = (m[1] + " " + rest).trim();
          if (joined) { part = joined; catId = hit.id; }
        }
      }
      if (!catId) {
        var p = part.match(/^([^:,]{1,30})[:,]\s*(.+)$/);
        if (p) { var pre = state.cats.filter(function (c) { return norm(c.name) === norm(p[1]); })[0]; if (pre) { part = p[2]; catId = pre.id; } }
      }
      part = part.replace(/[\s,.:]+$/, "");
      if (!prio) {
        var bare = deacc(part).match(/(^|[\s,])(urgente|importante)(?=$|[\s,.])/);
        if (bare) {
          var hitB = state.lists.prios.filter(function (x) { return norm(x).indexOf(bare[2]) !== -1; })[0];
          if (hitB) { prio = hitB; part = cutOut(part, bare.index + bare[1].length, bare.index + bare[0].length); }
        }
      }
      part = part.replace(/[\s,.:]+$/, "").replace(/\s+(?:y|con|para|el|la)$/i, "");
      if (part) out.push({ text: part.charAt(0).toUpperCase() + part.slice(1), cat: catId, prio: prio, due: due, owner: owner, team: team });
    });
    return out;
  }

  /* ---------- dictado: fechas, personas y equipos ---------- */
  function deacc(x) { return String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }
  function cutOut(str, a, b) { return (str.slice(0, a) + " " + str.slice(b)).replace(/\s+/g, " ").replace(/\s+([,.])/g, "$1").trim(); }
  var MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  var WDAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
  function extractDate(part) {
    var low = deacc(part);
    if (low.length !== part.length) return null;
    var D = "(hoy|pasado manana|manana|(?:el\\s+)?(?:" + WDAYS.join("|") + ")(?:\\s+(?:que viene|proximo))?|(?:el\\s+)?\\d{1,2}(?:\\s+de\\s+(?:" + MONTHS.join("|") + "|setiembre))?|\\d{1,2}[\\/-]\\d{1,2})";
    var re = new RegExp("(^|[\\s,])(?:para|vence|vencimiento|fecha|entrega|entregar|antes del?)\\s+(?:el\\s+|la\\s+|del\\s+)?" + D + "(?=$|[\\s,.])");
    var m = low.match(re), start, end, said;
    if (m) { start = m.index + m[1].length; end = m.index + m[0].length; said = m[2]; }
    else {
      m = low.match(/(^|[\s,])(hoy|pasado manana|manana)\s*$/);
      if (!m) return null;
      start = m.index + m[1].length; end = low.length; said = m[2];
    }
    var v = resolveDate(said.replace(/^el\s+/, ""));
    return v ? { v: v, rest: cutOut(part, start, end) } : null;
  }
  function resolveDate(w) {
    var d = new Date(); d.setHours(12, 0, 0, 0);
    if (w === "hoy") return ymd(d.getTime());
    if (w === "manana") { d.setDate(d.getDate() + 1); return ymd(d.getTime()); }
    if (w === "pasado manana") { d.setDate(d.getDate() + 2); return ymd(d.getTime()); }
    var wd = WDAYS.indexOf(w.split(" ")[0]);
    if (wd !== -1) { var diff = (wd - d.getDay() + 7) % 7 || 7; d.setDate(d.getDate() + diff); return ymd(d.getTime()); }
    var m = w.match(/^(\d{1,2})[\/-](\d{1,2})$/) || w.match(/^(\d{1,2})(?:\s+de\s+(\w+))?$/);
    if (!m) return "";
    var day = +m[1], mon = m[2] == null ? -1 : /^\d+$/.test(m[2]) ? +m[2] - 1 : (m[2] === "setiembre" ? 8 : MONTHS.indexOf(m[2]));
    if (day < 1 || day > 31) return "";
    var today = new Date(); today.setHours(12, 0, 0, 0);
    var t;
    if (mon < 0) { t = new Date(today.getFullYear(), today.getMonth(), day, 12); if (t < today) t = new Date(today.getFullYear(), today.getMonth() + 1, day, 12); }
    else { if (mon > 11) return ""; t = new Date(today.getFullYear(), mon, day, 12); if (t < today) t = new Date(today.getFullYear() + 1, mon, day, 12); }
    return ymd(t.getTime());
  }
  // "equipo Trade", "persona Ana": busca un valor conocido (el más largo que encaje); si allowNew, toma la palabra siguiente
  function extractNamed(part, trigger, known, allowNew) {
    var low = deacc(part);
    if (low.length !== part.length) return null;
    var re = new RegExp(trigger.source, "g"), m;
    var sorted = known.slice().sort(function (a, b) { return b.length - a.length; });
    while ((m = re.exec(low))) {
      if (m.index > 0 && !/[\s,]/.test(low.charAt(m.index - 1))) continue;
      var after = low.slice(m.index + m[0].length);
      var hit = sorted.filter(function (k) { var n = deacc(k); return after === n || after.indexOf(n + " ") === 0 || after.indexOf(n + ",") === 0; })[0];
      if (hit) return { v: hit, rest: cutOut(part, m.index, m.index + m[0].length + hit.length) };
      if (allowNew) {
        var w = part.slice(m.index + m[0].length).match(/^([^\s,.]+)/);
        if (w) return { v: w[1].charAt(0).toUpperCase() + w[1].slice(1), rest: cutOut(part, m.index, m.index + m[0].length + w[1].length) };
      }
    }
    return null;
  }

  function setListening(on) {
    listening = on;
    var mic = $("micBtn");
    mic.setAttribute("aria-pressed", String(on));
    mic.setAttribute("aria-label", on ? "Cerrar el micrófono" : (ui.tab === "pendientes" ? "Dictar tareas" : "Dictar el nombre"));
    $("popMic").setAttribute("aria-pressed", String(on && dictMode === "pop"));
    $("addFab").setAttribute("aria-pressed", String(on && dictMode === "multi"));
    $("liveBox").hidden = !(on && dictMode === "multi");
    $("voiceHint").hidden = !(on && dictMode === "multi");
    if (on && dictMode === "multi") { $("liveText").textContent = "Decí tu primera tarea…"; $("liveText").className = "live-text dim"; }
  }
  function onFinalText(text) {
    if (dictMode === "name" || dictMode === "pop") {
      var bits = [];
      parseSpeech(text).forEach(function (it) {
        if (it.stop) { stopListening(); return; }
        applyParsed(it); bits.push(it.text);
      });
      if (bits.length) nameBase = (nameBase ? nameBase + " " : "") + bits.join(". ");
      $(dictTarget()).value = nameBase;
      renderDraft();
      return;
    }
    var items = parseSpeech(text), added = 0, stop = false;
    items.forEach(function (it) {
      if (it.stop) { stop = true; return; }
      addTask(it.text, it.cat != null ? it.cat : $("catSelect").value, false, it.prio, { dueAt: it.due, owner: it.owner, resp: it.team }); added++;
    });
    $("liveText").textContent = added ? (added === 1 ? "Anotada. Seguí con la próxima…" : added + " anotadas. Seguí con la próxima…") : "Te escucho…";
    $("liveText").className = "live-text dim";
    if (stop) stopListening();
  }
  function setupSpeech() {
    $("micBtn").hidden = false;           // siempre visible: si no anda, explica por qué
    if (!SR) return;
    speech = new SR();
    speech.lang = "es-AR";
    speech.continuous = !IS_IOS;          // en iPhone el modo continuo falla seguido
    speech.interimResults = true;
    speech.onstart = function () { setListening(true); };
    speech.onresult = function (e) {
      var interim = "";
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var res = e.results[i], txt = res[0] ? res[0].transcript : "";
        if (res.isFinal) onFinalText(txt); else interim += txt;
      }
      if (interim) {
        if (dictMode === "name" || dictMode === "pop") $(dictTarget()).value = (nameBase ? nameBase + " " : "") + interim.trim();
        else { $("liveText").textContent = interim; $("liveText").className = "live-text"; }
      }
    };
    speech.onerror = function (e) {
      var err = e && e.error;
      if (err === "no-speech" || err === "aborted") return;   // silencio: se reabre solo
      wantListen = false;
      if (err === "not-allowed" || err === "service-not-allowed") openMicHelp(IS_IOS && IS_STANDALONE ? "ios-app" : "denied");
      else if (err === "audio-capture") openMicHelp("nomic");
      else if (err === "network") openMicHelp("network");
      else openMicHelp("other", err);
    };
    speech.onend = function () {
      // Chrome corta solo tras un silencio: si no lo cerraste, lo reabrimos (con freno por si falla en bucle)
      var now = Date.now();
      restarts = restarts.filter(function (t) { return now - t < 4000; });
      if (wantListen && restarts.length < 4) { restarts.push(now); try { speech.start(); return; } catch (e) {} }
      wantListen = false;
      setListening(false);
      if (dictMode === "name" || dictMode === "pop") $(dictTarget()).focus();
    };
  }
  function dictTarget() { return dictMode === "pop" ? "popName" : "nameInput"; }
  function startListening(mode) {
    if (!SR) { openMicHelp(IS_IOS ? "ios-nosr" : "unsupported"); return; }
    if (!window.isSecureContext) { openMicHelp("insecure"); return; }
    notice("");
    dictMode = mode || (ui.tab === "pendientes" ? "multi" : "name");
    nameBase = dictMode === "multi" ? "" : $(dictTarget()).value.trim();
    wantListen = true; restarts = [];
    try { speech.start(); } catch (e) { /* ya estaba escuchando */ }
  }
  function stopListening() { wantListen = false; try { speech && speech.stop(); } catch (e) {} }

  /* ---------- ayuda del micrófono ---------- */
  var KEYBOARD_TIP = "Plan B que siempre anda: tocá la barra de abajo y usá el micrófono del teclado del celu. Cada frase que dictes y mandes con Enter entra como tarea.";
  function micHelpText(kind, detail) {
    if (kind === "unsupported") return ["Este navegador no tiene dictado por voz.", "Usá Chrome o Edge (en Android o en la compu). Firefox no lo soporta.", KEYBOARD_TIP];
    if (kind === "ios-nosr") return ["Este navegador del iPhone no ofrece dictado a la página.", "Probá abriendo la app en Safari (no en Chrome de iPhone).", KEYBOARD_TIP];
    if (kind === "ios-app") return ["En iPhone, la app instalada en la pantalla de inicio no puede usar el dictado del navegador: es una limitación de Apple.", "Abrí la misma dirección en Safari para dictar desde ahí, o usá el micrófono del teclado.", KEYBOARD_TIP];
    if (kind === "insecure") return ["El micrófono solo funciona si la app se abre desde una dirección segura (https).", "Abrila desde tu link de GitHub Pages, no desde el archivo index.html de la compu."];
    if (kind === "network") return ["El dictado del navegador necesita internet.", "Revisá la conexión y probá de nuevo. Sin conexión, la app sigue funcionando por teclado."];
    if (kind === "nomic") return ["No se encontró un micrófono.", "Revisá que esté conectado o que otra app (Meet, Zoom, WhatsApp) no lo esté usando."];
    if (kind === "denied") {
      if (IS_IOS) return ["El micrófono está bloqueado para Safari.", "Andá a Ajustes → Safari → Micrófono → Permitir.", "Y también a Ajustes → Privacidad y seguridad → Reconocimiento de voz → activá Safari. Después recargá la app."];
      if (IS_ANDROID) return ["El micrófono está bloqueado para esta app.",
        IS_STANDALONE ? "Mantené apretado el ícono de la app → Información de la app → Permisos → Micrófono → Permitir." : "En Chrome, tocá el ícono a la izquierda de la dirección → Permisos → Micrófono → Permitir.",
        "Después cerrá y volvé a abrir la app."];
      return ["El micrófono está bloqueado para esta página.", "Tocá el ícono a la izquierda de la dirección (el candado o los controles) → Micrófono → Permitir, y recargá la página.", "En Windows o Mac, revisá también que el sistema le dé permiso de micrófono al navegador."];
    }
    return ["El dictado se cortó por un error" + (detail ? " (" + detail + ")" : "") + ".", "Probá de nuevo. Si se repite, usá la prueba de micrófono en Configuración.", KEYBOARD_TIP];
  }
  function openMicHelp(kind, detail) {
    setListening(false);
    var lines = micHelpText(kind, detail);
    openSheet("Micrófono", lines.map(function (l, i) { return h("p", { class: i === 0 ? "lead-p" : "", text: l }); }).concat([
      h("div", { class: "row" }, [
        h("button", { type: "button", class: "pill-btn", text: "Probar micrófono", onclick: function () { closeSheet(); openSetup(true, "mic"); } }),
        h("button", { type: "button", class: "pill-btn light", text: "Cerrar", onclick: closeSheet })
      ])
    ]));
  }

  /* =========================================================
     Nueva tarea: borrador compartido, barra rápida y ventana
     ========================================================= */
  var draft = { dueAt: "", prio: "", owner: "", resp: "" };
  function resetDraft() { draft.dueAt = ""; draft.prio = ""; draft.owner = ""; draft.resp = ""; }
  function applyParsed(it) {
    if (it.cat) { $("catSelect").value = it.cat; ui.pickedCat = true; }
    if (it.prio) draft.prio = it.prio;
    if (it.due) draft.dueAt = it.due;
    if (it.owner) draft.owner = it.owner;
    if (it.team) draft.resp = it.team;
  }
  function addMode() { return (state.profile && state.profile.addMode) || "pop"; }
  function commitDraft(name, start, more) {
    var t = addTask(name, $("catSelect").value, start, draft.prio, { dueAt: draft.dueAt, owner: draft.owner, resp: draft.resp,
      deliv: more ? $("popDeliv").value.trim() : "", note: more ? $("popNote").value.trim() : "" });
    if (t) { resetDraft(); nameBase = ""; renderDraft(); }
    return t;
  }
  function prioOptions(sel) {
    fill(sel, [h("option", { value: "", text: "Sin prioridad" })].concat(state.lists.prios.map(function (p) { return h("option", { value: p, text: prioShort(p) }); })));
    sel.value = draft.prio || "";
  }
  function fieldVal(kind) {
    if (kind === "cat") { var c = catById($("catSelect").value); return c ? c.name : ""; }
    if (kind === "due") return draft.dueAt ? fmtDueLong(draft.dueAt) : "";
    if (kind === "prio") return draft.prio ? prioShort(draft.prio) : "";
    if (kind === "owner") return draft.owner;
    return draft.resp;
  }
  function fmtDueLong(v) {
    var today = ymd(Date.now()), tm = new Date(); tm.setDate(tm.getDate() + 1);
    if (v === today) return "Hoy"; if (v === ymd(tm.getTime())) return "Mañana";
    try { var s2 = new Date(v + "T12:00:00").toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "numeric" }); return s2.charAt(0).toUpperCase() + s2.slice(1); } catch (e) { return fmtDue(v); }
  }
  var FIELD_LABEL = { cat: "Categoría", due: "Fecha", prio: "Prioridad", owner: "Persona", team: "Equipo" };
  function setQf(el, kind) {
    var v = fieldVal(kind === "team" ? "team" : kind);
    el.querySelector(".qf-txt").textContent = v || FIELD_LABEL[kind];
    el.classList.toggle("set", !!v);
    if (kind === "prio") { var pc = prioColor(draft.prio); el.style.setProperty("--p", pc || "transparent"); }
    if (kind === "cat") { var c = catById($("catSelect").value); el.style.setProperty("--p", c ? c.color : "transparent"); }
  }
  function renderDraft() {
    prioOptions($("qPrioSel"));
    setQf($("qCat"), "cat"); setQf($("qDue"), "due"); setQf($("qPrio"), "prio"); setQf($("qOwner"), "owner"); setQf($("qTeam"), "team");
    if (!$("addPop").hidden) renderPopFields();
  }
  function popField(kind, icon, control) {
    var v = fieldVal(kind);
    var color = kind === "prio" ? prioColor(draft.prio) : kind === "cat" ? (catById($("catSelect").value) || {}).color : "";
    var inner = [h("span", { class: "pf-ico", html: I[icon], style: v && color ? "background:" + color : null }), h("span", { class: "pf-body" }, [h("span", { class: "pf-lbl", text: FIELD_LABEL[kind] }), h("span", { class: "pf-val", text: v || "Elegir" })])];
    if (v && kind !== "cat") inner.push(h("button", { type: "button", class: "pf-clear", "aria-label": "Quitar " + FIELD_LABEL[kind].toLowerCase(), html: I.x, onclick: function (e) {
      e.preventDefault(); e.stopPropagation();
      if (kind === "due") draft.dueAt = ""; else if (kind === "prio") draft.prio = ""; else if (kind === "owner") draft.owner = ""; else draft.resp = "";
      renderDraft();
    } }));
    if (control) { inner.push(control); return h("span", { class: "pf chipsel" + (v ? " set" : "") }, inner); }
    return h("button", { type: "button", class: "pf" + (v ? " set" : ""), onclick: function () { pickField(kind); } }, inner);
  }
  function renderPopFields() {
    var cs = h("select", { class: "chip-native", "aria-label": "Categoría", onchange: function (e) { $("catSelect").value = e.target.value; ui.pickedCat = true; renderDraft(); } },
      Array.prototype.map.call($("catSelect").options, function (o) { return h("option", { value: o.value, text: o.text }); }));
    cs.value = $("catSelect").value;
    var ps = h("select", { class: "chip-native", "aria-label": "Prioridad", onchange: function (e) { draft.prio = e.target.value; renderDraft(); } });
    prioOptions(ps);
    fill($("popFields"), [popField("cat", "tag", cs), popField("due", "calendar"), popField("prio", "flag", ps), popField("owner", "user"), popField("team", "users")]);
  }
  function pickField(kind) {
    if (kind === "due") { openCalendar(draft.dueAt, function (v) { draft.dueAt = v || ""; renderDraft(); }); return; }
    var field = kind === "owner" ? "owner" : "resp";
    openValuePicker(draft, field, function () { renderDraft(); });
  }
  function openAdd(prefill) {
    if (addMode() === "quick") { showDock(true); if (prefill) $("nameInput").value = prefill; return; }
    openPop(prefill);
  }
  function showDock(on) {
    $("dock").hidden = !on;
    document.body.classList.toggle("dock-open", !!on);
    if (on) { renderDraft(); setTimeout(function () { $("nameInput").focus(); }, 30); }
    else { if (listening && dictMode !== "multi") stopListening(); }
  }
  var popLastFocus = null;
  function openPop(prefill) {
    popLastFocus = document.activeElement;
    $("popName").value = prefill || ""; $("popDeliv").value = ""; $("popNote").value = ""; $("popMore").open = false;
    $("popStart").hidden = ui.tab !== "timer";
    $("addPop").hidden = false;
    document.body.classList.add("pop-open");
    renderDraft();
    setTimeout(function () { $("popName").focus(); }, 60);
  }
  function closePop() {
    if (listening && dictMode === "pop") stopListening();
    $("addPop").hidden = true;
    document.body.classList.remove("pop-open");
    if (popLastFocus && popLastFocus.focus) popLastFocus.focus();
  }
  function popCommit(start, again) {
    var v = $("popName").value.trim();
    if (!v) { $("popName").focus(); return; }
    if (listening && dictMode === "pop") stopListening();
    commitDraft(v, start, true);
    if (again) { $("popName").value = ""; $("popDeliv").value = ""; $("popNote").value = ""; $("popName").focus(); notice("Anotada: " + v); setTimeout(function () { notice(""); }, 1800); }
    else closePop();
  }
  $("popForm").addEventListener("submit", function (e) { e.preventDefault(); popCommit(false, false); });
  $("popAddMore").addEventListener("click", function () { popCommit(false, true); });
  $("popStart").addEventListener("click", function () { popCommit(true, false); });
  $("popClose").addEventListener("click", closePop);
  $("addPop").addEventListener("click", function (e) { if (e.target === $("addPop")) closePop(); });
  $("popName").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); popCommit(false, false); } });
  $("popMic").addEventListener("click", function () { unlockAudio(); if (listening || wantListen) stopListening(); else startListening("pop"); });
  $("qClose").addEventListener("click", function () { showDock(false); });
  $("qDue").addEventListener("click", function () { pickField("due"); });
  $("qOwner").addEventListener("click", function () { pickField("owner"); });
  $("qTeam").addEventListener("click", function () { pickField("team"); });
  $("qPrioSel").addEventListener("change", function (e) { draft.prio = e.target.value; renderDraft(); });

  // botón + : toque = nueva tarea; mantener apretado = dictado
  (function () {
    var fab = $("addFab"), timer = null, long = false;
    fab.addEventListener("pointerdown", function () {
      long = false; clearTimeout(timer);
      timer = setTimeout(function () {
        long = true; unlockAudio();
        if (navigator.vibrate) try { navigator.vibrate(20); } catch (e) {}
        if (ui.tab !== "pendientes") setTab("pendientes");
        if (!listening) startListening("multi");
      }, 550);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (ev) { fab.addEventListener(ev, function () { clearTimeout(timer); }); });
    fab.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    fab.addEventListener("click", function () {
      if (long) { long = false; return; }
      if (listening || wantListen) { stopListening(); return; }
      if (!$("dock").hidden) { $("nameInput").focus(); return; }
      openAdd();
    });
  })();

  /* ---------- bento de Pendientes ---------- */
  function urgentPrio() { return state.lists.prios.filter(function (p) { return /urgent/i.test(p); })[0] || state.lists.prios[0] || ""; }
  function renderBento(now) {
    var r = running(), up = urgentPrio();
    var urg = state.tasks.filter(function (t) { return !t.done && !isPaused(t) && whoMatch(t) && up && t.prio === up; }).length;
    $("bUrgentTxt").textContent = ui.prioF ? prioShort(ui.prioF) + " · " + urg + " · ver todas" : (urg === 1 ? "1 urgente" : urg + " urgentes");
    $("bUrgent").setAttribute("aria-pressed", String(!!ui.prioF));
    $("bUrgent").hidden = !urg && !ui.prioF;
    var feat = $("bFeat");
    feat.classList.toggle("on", !!r);
    if (r) {
      $("bFeatKicker").textContent = "En curso · " + hms(now - r.runningSince);
      $("bFeatTitle").textContent = r.name;
    } else {
      $("bFeatKicker").textContent = "Progreso";
      $("bFeatTitle").textContent = $("tdPct").textContent + "% completado";
    }
  }
  $("bFeat").addEventListener("click", function () { setTab("timer"); });
  $("bUrgent").addEventListener("click", function () { ui.prioF = ui.prioF ? "" : urgentPrio(); render(); });

  /* =========================================================
     Sheets
     ========================================================= */
  var lastFocus = null;
  function openSheet(title, nodes) {
    lastFocus = document.activeElement;
    $("sheet").classList.remove("wide");
    sheetOnClose = null;
    fill($("sheet"), [h("h3", { id: "sheetTitle", text: title })].concat(nodes));
    $("scrim").hidden = false;
    var first = $("sheet").querySelector("input, button");
    if (first) first.focus();
  }
  var sheetOnClose = null;
  function closeSheet() {
    $("scrim").hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus();
    var f = sheetOnClose; sheetOnClose = null; if (f) f();
  }
  $("scrim").addEventListener("click", function (e) { if (e.target === $("scrim")) closeSheet(); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!$("scrim").hidden) closeSheet();
    else if (!$("addPop").hidden) closePop();
    else if (!$("dock").hidden) showDock(false);
    else if (!$("onboard").hidden && setup.editing) closeSetup();
  });

  function nextFreeColor(used) {
    return PALETTE.filter(function (p) { return used.indexOf(p) === -1; })[0] || PALETTE[used.length % PALETTE.length];
  }
  function swatches(current, onPick) {
    var wrap = h("div", { class: "swatches", role: "group", "aria-label": "Color" });
    function paint() {
      fill(wrap, PALETTE.map(function (p) {
        return h("button", { type: "button", class: "swatch", style: "background:" + p, "aria-label": "Elegir este color", "aria-pressed": String(p === current),
          onclick: function () { current = p; paint(); onPick(p); } });
      }));
    }
    paint();
    return wrap;
  }
  function slugFor(name, taken) {
    var base = norm(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cat";
    var id = base, i = 2;
    while (taken.indexOf(id) !== -1) id = base + "-" + i++;
    return id;
  }

  // Alta rápida desde los chips ("+ Nueva")
  function openCatSheet() {
    var color = nextFreeColor(state.cats.map(function (c) { return c.color; }));
    var input = h("input", { type: "text", maxlength: "24", placeholder: "Ej.: Revistas, Bebé, Gym", "aria-label": "Nombre de la categoría" });
    var form = h("form", { class: "row", onsubmit: function (e) {
      e.preventDefault();
      var name = input.value.trim().slice(0, 24);
      if (!name) { input.focus(); return; }
      var existing = state.cats.filter(function (c) { return norm(c.name) === norm(name); })[0];
      var c = existing || { id: slugFor(name, state.cats.map(function (k) { return k.id; })), name: name.charAt(0).toUpperCase() + name.slice(1), color: color };
      if (!existing) state.cats.push(c);
      ui.pickedCat = true;
      save(); closeSheet(); render();
      $("catSelect").value = c.id;
    } }, [input, h("button", { type: "submit", class: "pill-btn", text: "Crear" })]);
    openSheet("Nueva categoría", [form, h("p", { text: "Color" }), swatches(color, function (p) { color = p; }),
      h("div", { class: "row" }, [h("button", { type: "button", class: "pill-btn light", text: "Cancelar", onclick: closeSheet })])]);
  }

  /* ---------- copias ---------- */
  function exportJSON() {
    var data = JSON.stringify({ app: "mis-tareas", v: 1, exportedAt: new Date().toISOString(), profile: state.profile, tasks: state.tasks, cats: state.cats, lists: state.lists, parents: state.parents }, null, 2);
    var blob = new Blob([data], { type: "application/json" });
    var a = h("a", { href: URL.createObjectURL(blob), download: "mis-tareas-" + new Date().toISOString().slice(0, 10) + ".json" });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  }
  $("importFile").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      try {
        var raw = JSON.parse(rd.result);
        if (!raw || !Array.isArray(raw.tasks)) throw new Error("formato");
        state.tasks = raw.tasks.map(cleanTask).filter(function (t) { return t.name; });
        state.cats = cleanCats(raw.cats);
        if (raw.lists && Array.isArray(raw.lists.statuses) && raw.lists.statuses.length) state.lists = raw.lists;
        if (Array.isArray(raw.parents) && raw.parents.length) state.parents = raw.parents.map(String);
        if (raw.profile && raw.profile.setupAt) { state.profile = cleanProfile(raw.profile); saveProfile(); applyBg(state.profile.bg); }
        save(); closeSetup(); renderHello(); render(); notice("Copia importada: " + state.tasks.length + " tareas.");
      } catch (err) { notice("Ese archivo no es una copia de Mis tareas."); }
    };
    rd.readAsText(f);
    e.target.value = "";
  });

  /* =========================================================
     Configuración (también es la bienvenida de la primera vez)
     ========================================================= */
  var setup = { editing: false, palette: "chicle", cats: [], open: -1 };

  function renderHello() {
    var n = state.profile && state.profile.name;
    $("hello").textContent = n ? "Hola, " + n : "Hola";
  }
  /* ---------- Fondo ---------- */
  var bgCurrent = null, bgSize = { w: 0, h: 0 };
  function getPhoto() { try { return localStorage.getItem(PHOTO_KEY) || ""; } catch (e) { return ""; } }
  function isWarm() { return !state.profile || state.profile.theme !== "nature"; }
  function applyTheme(theme) {
    var warm = theme !== "nature";
    document.documentElement.classList.toggle("theme-warm", warm);
    document.documentElement.classList.toggle("theme-nature", !warm);
    try { localStorage.setItem("mis-tareas-tema", warm ? "warm" : "nature"); } catch (e) {}
    $("bgBtn").hidden = warm;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (warm) { document.body.style.background = ""; if (meta) meta.setAttribute("content", "#EFEAE6"); }
    else applyBg(currentBgId(), true);
  }
  function applyBg(id, force) {
    if (isWarm() && !(setup && setup.previewNature)) return;
    var photo = id === "foto" ? getPhoto() : "";
    if (id === "foto" && !photo) id = BGS[0].id;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (photo) {
      $("bgPhoto").style.backgroundImage = "url(" + JSON.stringify(photo) + ")";
      $("bgPhoto").hidden = false; $("bgCanvas").hidden = true;
      bgCurrent = "foto";
      if (meta) meta.setAttribute("content", "#111");
      return;
    }
    $("bgPhoto").hidden = true; $("bgCanvas").hidden = false; $("bgPhoto").style.backgroundImage = "";
    var w = window.innerWidth, h = Math.max(window.innerHeight, (window.screen && window.screen.height) || 0);
    // en el celu la barra del navegador cambia el alto: solo redibujamos si cambia el ancho o crece mucho
    if (!force && bgCurrent === id && bgSize.w === w && h <= bgSize.h * 1.15) return;
    bgCurrent = id; bgSize = { w: w, h: h };
    if (window.Scenes) window.Scenes.draw($("bgCanvas"), id, w, h, Math.min(window.devicePixelRatio || 1, 2));
    var b = BGS.filter(function (x) { return x.id === id; })[0];
    document.body.style.background = b ? b.base : "";
    if (meta && b) meta.setAttribute("content", b.base);
  }
  var bgResizeT = null;
  window.addEventListener("resize", function () { clearTimeout(bgResizeT); bgResizeT = setTimeout(function () { applyBg(bgCurrent || currentBgId()); }, 250); });
  function currentBgId() { return (state.profile && state.profile.bg) || BGS[0].id; }
  function setBg(id) {
    if (!state.profile) state.profile = { name: "", bg: id, setupAt: Date.now() };
    state.profile.bg = id; saveProfile(); applyBg(id);
  }
  function cycleBg() {
    var ids = BGS.map(function (b) { return b.id; }); if (getPhoto()) ids.push("foto");
    var i = ids.indexOf(currentBgId());
    setBg(ids[(i + 1) % ids.length]);
  }
  // Foto propia: se achica a 1600 px y se guarda como JPG en este dispositivo
  function loadPhoto(file, done) {
    var rd = new FileReader();
    rd.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 1600, sc = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement("canvas"); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        var url = c.toDataURL("image/jpeg", 0.82);
        try { localStorage.setItem(PHOTO_KEY, url); done(true); }
        catch (e) { done(false); }
      };
      img.onerror = function () { done(false); };
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  }

  function openSetup(editing, focusSection) {
    setup.editing = !!editing;
    setup.palette = currentBgId();
    setup.open = -1;
    setup.parents = state.parents.slice();
    setup.teams = state.teams.slice(); setup.people = state.people.slice();
    setup.listsSnap = JSON.stringify([state.parents, catsForSheet(), state.teams, state.people]);
    renderPeopleLists();
    renderNotifCard();
    if (editing || state.tasks.length) {
      setup.cats = state.cats.map(function (c) { return { id: c.id, name: c.name, color: c.color, parent: catParent(c) }; });
    } else {
      setup.cats = [];
      SUGGESTED.slice(0, PRESELECTED).forEach(function (n) { setup.cats.push({ id: null, name: n, color: nextFreeColor(setup.cats.map(function (c) { return c.color; })), parent: guessParent(n) }); });
    }
    var rc = reportCfg();
    $("obRepTitle").value = (state.profile && state.profile.report && state.profile.report.title) || "";
    $("obRepSub").value = (state.profile && state.profile.report && state.profile.report.subtitle) || "";
    $("obRepFormat").value = rc.format; $("obRepScope").value = rc.scope; $("obRepPersonal").checked = rc.personal;
    $("obKicker").textContent = editing ? "Configuración" : "Primera vez";
    $("obTitle").textContent = editing ? "Tu app, a tu manera" : "Armemos tu espacio";
    $("obSub").textContent = editing
      ? "Nombre, fondo, categorías y micrófono. Si sacás una categoría, sus tareas quedan como “Sin categoría”."
      : "Tu nombre, un paisaje de fondo y las categorías para ordenar tus tareas. Todo se puede cambiar después.";
    $("obGoTxt").textContent = editing ? "Guardar" : "Empezar";
    $("obCancel").hidden = !editing;
    $("obBackup").hidden = !editing;
    $("obName").value = (state.profile && state.profile.name) || "";
    $("obNewCat").value = "";
    setup.theme = isWarm() ? "warm" : "nature";
    setup.cardColor = (state.profile && state.profile.cardColor) || "prio";
    setup.addMode = (state.profile && state.profile.addMode) || "pop";
    renderThemeOpts();
    renderPaletteOpts();
    renderSetupCats();
    renderMicDiag(null);
    var sc = syncCfg();
    $("obSheetUrl").value = sc.url || ""; $("obSheetKey").value = sc.key || ""; $("obSheetName").value = sc.name || (state.profile && state.profile.name) || "";
    $("obSheetOff").hidden = !syncOn();
    $("obSheetStatus").textContent = syncOn() ? (sc.err || (sc.last ? "Conectada · sincronizada " + agoText(sc.last) : "Conectada")) : "Sin conectar.";
    $("onboard").hidden = false;
    document.body.style.overflow = "hidden"; document.body.classList.add("setup-open");
    var target = focusSection === "cats" ? $("obCatsCard") : focusSection === "mic" ? $("obMicCard") : focusSection === "sheet" ? $("obSheetCard") : focusSection === "report" ? $("obReportCard") : null;
    setTimeout(function () {
      if (target) target.scrollIntoView({ block: "start" });
      else { $("onboard").scrollTop = 0; if (!editing) $("obName").focus(); }
    }, 30);
  }
  function closeSetup() {
    if ($("onboard").hidden) return;
    $("onboard").hidden = true;
    document.body.style.overflow = ""; document.body.classList.remove("setup-open");
    setup.previewNature = false;
    applyTheme(isWarm() ? "warm" : "nature");   // deshace la vista previa si cancelaste
  }

  function renderThemeOpts() {
    fill($("obThemes"), [["warm", "Cálido", "Claro, naranja y ámbar"], ["nature", "Naturaleza", "Paisajes y vidrio"]].map(function (o) {
      return h("button", { type: "button", class: "theme-opt " + o[0], role: "radio", "aria-checked": String(setup.theme === o[0]),
        onclick: function () { setup.theme = o[0]; setup.previewNature = o[0] === "nature"; applyTheme(o[0]); if (o[0] === "nature") applyBg(setup.palette, true); renderThemeOpts(); } },
        [h("span", { class: "theme-prev" }), h("b", { text: o[1] }), h("small", { text: o[2] })]);
    }));
    $("obBgCard").hidden = setup.theme !== "nature";
    $("obCardColor").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.cc === setup.cardColor)); });
    $("obAddMode").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.am === setup.addMode)); });
    var num = 0;   // numera solo las tarjetas visibles
    $("obForm").querySelectorAll(".card").forEach(function (c) { var n = c.querySelector(".ob-num"); if (n && !c.hidden) n.textContent = (++num < 10 ? "0" : "") + num; });
  }
  $("obAddMode").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; setup.addMode = b.dataset.am; renderThemeOpts(); });
  $("obCardColor").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; setup.cardColor = b.dataset.cc; renderThemeOpts(); });
  var thumbs = {};
  function renderPaletteOpts() {
    var nodes = BGS.map(function (b) {
      if (!thumbs[b.id] && window.Scenes) thumbs[b.id] = window.Scenes.thumb(b.id, 180, 240);
      return h("button", { type: "button", class: "bg-opt", role: "radio", "aria-checked": String(setup.palette === b.id),
        style: thumbs[b.id] ? "background-image:url(" + thumbs[b.id] + ")" : "",
        onclick: function () { setup.palette = b.id; applyBg(b.id); renderPaletteOpts(); } }, [h("span", { text: b.name })]);
    });
    var photo = getPhoto();
    if (photo) {
      nodes.push(h("button", { type: "button", class: "bg-opt", role: "radio", "aria-checked": String(setup.palette === "foto"),
        style: "background-image:url(" + JSON.stringify(photo) + ")",
        onclick: function () { setup.palette = "foto"; applyBg("foto"); renderPaletteOpts(); } }, [h("span", { text: "Tu foto" })]));
    }
    nodes.push(h("button", { type: "button", class: "bg-opt upload", "aria-label": photo ? "Cambiar tu foto" : "Usar una foto tuya",
      onclick: function () { $("photoFile").click(); } }, [h("span", { html: I.image }), h("span", { text: photo ? "Cambiar foto" : "Tu foto" })]));
    fill($("obPalettes"), nodes);
  }
  $("photoFile").addEventListener("change", function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    loadPhoto(f, function (ok) {
      if (!ok) { notice("No se pudo usar esa foto. Probá con otra más liviana."); return; }
      setup.palette = "foto"; applyBg("foto", true); renderPaletteOpts();
    });
  });

  function renderSetupCats() {
    // madres
    fill($("obParents"), setup.parents.map(function (p, i) {
      return h("span", { class: "chip parent-edit" }, [h("span", { text: p }),
        setup.parents.length > 1 ? h("button", { type: "button", class: "chip-x", "aria-label": "Sacar la categoría madre " + p, html: I.x, onclick: function () {
          setup.parents.splice(i, 1);
          setup.cats.forEach(function (c) { if (norm(c.parent) === norm(p)) c.parent = setup.parents[0]; });
          renderSetupCats();
        } }) : null]);
    }));
    var rows = [];
    setup.cats.forEach(function (c, i) {
      var input = h("input", { type: "text", value: c.name, maxlength: "24", "aria-label": "Nombre de la categoría",
        oninput: function (e) { c.name = e.target.value; } });
      rows.push(h("div", { class: "cat-row" }, [
        h("button", { type: "button", class: "swatch-btn", style: "background:" + c.color, "aria-label": "Cambiar el color de " + (c.name || "la categoría"), "aria-expanded": String(setup.open === i),
          onclick: function () { setup.open = setup.open === i ? -1 : i; renderSetupCats(); } }),
        input,
        (function () {
          var sel = h("select", { class: "parent-sel", "aria-label": "Categoría madre de " + (c.name || "la categoría"), onchange: function (e) { c.parent = e.target.value; } },
            setup.parents.map(function (p) { return h("option", { value: p, text: p }); }));
          sel.value = setup.parents.some(function (p) { return norm(p) === norm(c.parent); }) ? setup.parents.filter(function (p) { return norm(p) === norm(c.parent); })[0] : setup.parents[0];
          c.parent = sel.value;
          return sel;
        })(),
        h("button", { type: "button", class: "mini", "aria-label": "Sacar " + (c.name || "la categoría"), title: "Sacar", html: I.x,
          onclick: function () { setup.cats.splice(i, 1); setup.open = -1; renderSetupCats(); } })
      ]));
      if (setup.open === i) rows.push(h("div", { class: "cat-pal" }, [swatches(c.color, function (p) { c.color = p; setup.open = -1; renderSetupCats(); })]));
    });
    if (!rows.length) rows.push(h("p", { class: "hint", text: "Sin categorías: las tareas van a quedar como “Sin categoría”. Podés sumar alguna de las sugeridas." }));
    fill($("obCatRows"), rows);

    var taken = setup.cats.map(function (c) { return norm(c.name); });
    var sugg = SUGGESTED.filter(function (n) { return taken.indexOf(norm(n)) === -1; });
    $("obSuggWrap").hidden = sugg.length === 0;
    fill($("obSugg"), sugg.map(function (n) {
      return h("button", { type: "button", class: "chip plain", text: "+ " + n, onclick: function () { addSetupCat(n); } });
    }));
    $("obCount").textContent = setup.cats.length === 1 ? "1 categoría." : setup.cats.length + " categorías.";
  }
  function addSetupCat(name) {
    name = String(name || "").trim().slice(0, 24);
    if (!name) { $("obNewCat").focus(); return; }
    if (setup.cats.some(function (c) { return norm(c.name) === norm(name); })) { $("obNewCat").value = ""; return; }
    setup.cats.push({ id: null, name: name.charAt(0).toUpperCase() + name.slice(1), color: nextFreeColor(setup.cats.map(function (c) { return c.color; })), parent: guessParent(name) });
    setup.open = setup.cats.length - 1;          // abre los colores de la recién creada
    $("obNewCat").value = "";
    renderSetupCats();
  }

  /* ---------- prueba de micrófono ---------- */
  function diagRow(state_, label, detail) {
    var ico = state_ === "ok" ? I.check : state_ === "bad" ? I.x : I.dots;
    return h("div", { class: "diag-row diag-" + state_ }, [h("span", { class: "diag-ico", html: ico }), h("span", {}, [h("b", { text: label }), detail ? h("span", { class: "diag-detail", text: " · " + detail }) : null])]);
  }
  function renderMicDiag(perm) {
    var rows = [];
    rows.push(SR ? diagRow("ok", "El navegador tiene dictado") : diagRow("bad", "Este navegador no tiene dictado", IS_IOS ? "usá Safari" : "usá Chrome o Edge"));
    rows.push(window.isSecureContext ? diagRow("ok", "Conexión segura (https)") : diagRow("bad", "Falta https", "abrila desde tu link de GitHub Pages"));
    if (IS_IOS && IS_STANDALONE) rows.push(diagRow("bad", "App instalada en iPhone", "ahí Apple no deja dictar; usá Safari o el teclado"));
    if (perm === "granted") rows.push(diagRow("ok", "Permiso de micrófono concedido"));
    else if (perm === "denied") rows.push(diagRow("bad", "Micrófono bloqueado", "mirá los pasos de abajo"));
    else if (perm === "nomic") rows.push(diagRow("bad", "No se encontró micrófono"));
    else if (perm === "testing") rows.push(diagRow("wait", "Pidiendo permiso…"));
    else rows.push(diagRow("wait", "Permiso sin probar", "tocá Probar micrófono"));
    fill($("obDiag"), rows);

    var help = [];
    if (!SR) help = micHelpText(IS_IOS ? "ios-nosr" : "unsupported");
    else if (!window.isSecureContext) help = micHelpText("insecure");
    else if (IS_IOS && IS_STANDALONE) help = micHelpText("ios-app");
    else if (perm === "denied") help = micHelpText("denied");
    else if (perm === "nomic") help = micHelpText("nomic");
    else if (perm === "granted") help = ["Listo: el micrófono de la barra de abajo ya puede dictar."];
    fill($("obMicHelp"), help.map(function (l) { return h("p", { text: l }); }));
  }
  function testMic() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { renderMicDiag(SR ? "denied" : null); return; }
    renderMicDiag("testing");
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      stream.getTracks().forEach(function (t) { t.stop(); });
      renderMicDiag("granted");
    }, function (err) {
      var n = err && err.name;
      renderMicDiag(n === "NotFoundError" || n === "OverconstrainedError" ? "nomic" : "denied");
    });
  }

  function storeSheetCfg() {
    var c = syncCfg(), url = $("obSheetUrl").value.trim(), key = $("obSheetKey").value.trim();
    var changed = url !== (c.url || "") || key !== (c.key || "");
    c.url = url; c.key = key; c.name = $("obSheetName").value.trim();
    if (changed) { c.err = ""; c.last = 0; }
    saveSyncCfg(c);
    return changed;
  }
  $("obSheetTest").addEventListener("click", function () {
    var url = $("obSheetUrl").value.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(url)) { $("obSheetStatus").textContent = "Pegá la dirección de la aplicación web: empieza con https://script.google.com/macros/s/…"; $("obSheetUrl").focus(); return; }
    if (!$("obSheetKey").value.trim()) { $("obSheetStatus").textContent = "Falta la clave: es la que pusiste en el script."; $("obSheetKey").focus(); return; }
    storeSheetCfg();
    $("obSheetStatus").textContent = "Conectando…";
    syncNow({ loud: false }).then(function (ok) {
      $("obSheetOff").hidden = !syncOn();
      if (ok) {
        state.cats.forEach(function (c) { if (!setup.cats.some(function (x) { return x.id === c.id || norm(x.name) === norm(c.name); })) setup.cats.push({ id: c.id, name: c.name, color: c.color }); });
        renderSetupCats();
      }
      $("obSheetStatus").textContent = ok ? "¡Conectada! La planilla y la app ya están sincronizadas (" + state.tasks.length + " tareas)." : (syncCfg().err || "No se pudo conectar.");
    });
  });
  $("obSheetOff").addEventListener("click", function () {
    var c = syncCfg(); c.url = ""; c.key = ""; c.err = ""; c.last = 0; saveSyncCfg(c);
    state.tasks.forEach(function (t) { t.sAt = 0; t.dirty = false; }); state.deleted = []; save();
    $("obSheetUrl").value = ""; $("obSheetKey").value = ""; $("obSheetOff").hidden = true;
    $("obSheetStatus").textContent = "Desconectada. Las tareas quedan en este dispositivo; la planilla no se tocó.";
    setSyncUi("off", "");
  });

  $("obAddCat").addEventListener("click", function () { addSetupCat($("obNewCat").value); });
  /* ---------- equipos y personas ---------- */
  function renderPeopleLists() {
    [["team", "obTeams"], ["person", "obPeople"]].forEach(function (k) {
      var list = k[0] === "team" ? setup.teams : setup.people;
      fill($(k[1]), list.map(function (v, i) {
        return h("span", { class: "chip parent-edit" }, [h("span", { text: v }),
          h("button", { type: "button", class: "chip-x", "aria-label": "Sacar " + v, html: I.x, onclick: function () { list.splice(i, 1); renderPeopleLists(); } })]);
      }));
    });
  }
  function addPeople(kind) {
    var inp = $(kind === "team" ? "obNewTeam" : "obNewPerson"), v = inp.value.trim().slice(0, 40);
    if (!v) { inp.focus(); return; }
    var list = kind === "team" ? setup.teams : setup.people;
    if (!list.some(function (x) { return norm(x) === norm(v); })) list.push(v);
    inp.value = ""; renderPeopleLists(); inp.focus();
  }
  $("obAddTeam").addEventListener("click", function () { addPeople("team"); });
  $("obAddPerson").addEventListener("click", function () { addPeople("person"); });
  $("obNewTeam").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addPeople("team"); } });
  $("obNewPerson").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addPeople("person"); } });

  /* ---------- avisos ---------- */
  function renderNotifCard() {
    var c = notifCfg(), sup = "Notification" in window, perm = sup ? Notification.permission : "unsupported";
    $("obNotifGoal").checked = c.goal !== false; $("obNotifDue").checked = c.due !== false;
    $("obNotifBtn").hidden = perm === "granted" || perm === "unsupported";
    $("obNotifTest").hidden = perm !== "granted";
    $("obNotifStatus").textContent = perm === "granted" ? "Avisos activados en este dispositivo."
      : perm === "denied" ? "El navegador tiene los avisos bloqueados para esta app: habilitalos desde el candado de la barra de direcciones (o en Ajustes del celu) y volvé a abrirla."
      : perm === "unsupported" ? (IS_IOS ? "En iPhone, los avisos funcionan solo con la app instalada en la pantalla de inicio (Compartir → Agregar a inicio) y abierta desde ahí." : "Este navegador no permite avisos.")
      : "Todavía no activaste los avisos en este dispositivo.";
  }
  $("obNotifBtn").addEventListener("click", function () { requestNotifs().then(renderNotifCard); });
  $("obNotifTest").addEventListener("click", function () { notify("Prueba de aviso", "Así te van a llegar los avisos de Mis tareas.", "prueba"); });
  $("obNotifGoal").addEventListener("change", function (e) { var c = notifCfg(); c.goal = e.target.checked; saveNotifCfg(c); });
  $("obNotifDue").addEventListener("change", function (e) { var c = notifCfg(); c.due = e.target.checked; saveNotifCfg(c); });

  function addParent() {
    var v = $("obNewParent").value.trim().slice(0, 24);
    if (!v) { $("obNewParent").focus(); return; }
    if (!setup.parents.some(function (p) { return norm(p) === norm(v); })) setup.parents.push(v.charAt(0).toUpperCase() + v.slice(1));
    $("obNewParent").value = ""; renderSetupCats();
  }
  $("obAddParent").addEventListener("click", addParent);
  $("obNewParent").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addParent(); } });
  $("keyEye").addEventListener("click", function () {
    var k = $("obSheetKey"), show = k.type === "password";
    k.type = show ? "text" : "password";
    $("keyEye").setAttribute("aria-pressed", String(show));
    $("keyEye").setAttribute("aria-label", show ? "Ocultar la clave" : "Mostrar la clave");
  });
  $("obNewCat").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); addSetupCat($("obNewCat").value); } });
  $("obName").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); $("obName").blur(); } });
  $("obCancel").addEventListener("click", closeSetup);
  $("obMicTest").addEventListener("click", testMic);
  $("obExport").addEventListener("click", exportJSON);
  $("obImport").addEventListener("click", function () { $("importFile").click(); });
  $("obWipe").addEventListener("click", function () {
    var b = $("obWipe");
    if (b.dataset.armed) { state.tasks = []; save(); render(); b.dataset.armed = ""; b.textContent = "Tareas borradas"; return; }
    b.dataset.armed = "1"; b.textContent = "Tocá de nuevo para borrar " + state.tasks.length + " tareas";
  });
  $("obForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var seen = [], next = [], keepIds = [];
    setup.cats.forEach(function (c) {
      var name = String(c.name || "").trim().slice(0, 24);
      if (!name || seen.indexOf(norm(name)) !== -1) return;
      seen.push(norm(name));
      // conserva el id si ya existía (por id o por nombre), así las tareas no pierden su categoría
      var prev = c.id ? catById(c.id) : state.cats.filter(function (k) { return norm(k.name) === norm(name); })[0];
      var id = prev ? prev.id : null;
      if (id) keepIds.push(id);
      next.push({ id: id, name: name, color: c.color, parent: c.parent || setup.parents[0] || "" });
    });
    next.forEach(function (c) { if (!c.id) { c.id = slugFor(c.name, keepIds); keepIds.push(c.id); } });
    state.cats = next;
    state.parents = setup.parents.length ? setup.parents.slice() : DEFAULT_PARENTS.slice();
    state.teams = setup.teams.slice(); state.people = setup.people.slice();
    if (JSON.stringify([state.parents, catsForSheet(), state.teams, state.people]) !== setup.listsSnap) listsChanged();
    state.profile = cleanProfile({ name: $("obName").value.trim().slice(0, 30), bg: setup.palette, setupAt: (state.profile && state.profile.setupAt) || Date.now(),
      theme: setup.theme, cardColor: setup.cardColor, addMode: setup.addMode,
      report: { title: $("obRepTitle").value.trim(), subtitle: $("obRepSub").value.trim(), format: $("obRepFormat").value, scope: $("obRepScope").value, personal: $("obRepPersonal").checked } });
    rep = null;
    ui.catInit = false; ui.pickedCat = false;
    if (ui.filter !== "all" && ui.filter !== "none" && !catById(ui.filter)) ui.filter = "all";
    saveProfile(); save();
    storeSheetCfg();
    $("onboard").hidden = true; document.body.style.overflow = ""; document.body.classList.remove("setup-open");
    setup.previewNature = false;
    applyTheme(setup.theme);
    renderHello();
    render();
  });

  /* =========================================================
     Events
     ========================================================= */
  function setTab(tab, push) {
    ui.tab = tab === "timer" ? "timer" : "pendientes";
    ui.adjusting = null;
    if (listening) stopListening();
    if (push !== false && location.hash !== "#" + ui.tab) history.replaceState(null, "", "#" + ui.tab);
    render();
    window.scrollTo(0, 0);
  }
  $("tabTodo").addEventListener("click", function () { setTab("pendientes"); });
  $("tabTimer").addEventListener("click", function () { setTab("timer"); });
  window.addEventListener("hashchange", function () { setTab(location.hash.slice(1), false); });
  $("runningPill").addEventListener("click", function () { setTab("timer"); });

  $("addForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var v = $("nameInput").value.trim();
    if (!v) { $("nameInput").focus(); return; }
    commitDraft(v, ui.tab === "timer");
    $("nameInput").value = "";
    $("nameInput").focus();
  });
  $("addOnlyBtn").addEventListener("click", function () {
    var v = $("nameInput").value.trim();
    if (!v) { $("nameInput").focus(); return; }
    commitDraft(v, false);
    $("nameInput").value = "";
  });
  $("catSelect").addEventListener("change", function () { ui.pickedCat = true; renderDraft(); });
  $("micBtn").addEventListener("click", function () { unlockAudio(); if (listening || wantListen) stopListening(); else startListening(); });
  $("menuBtn").addEventListener("click", function () { openSetup(true); });
  $("syncBtn").addEventListener("click", function () { syncNow({ loud: true }); });
  $("whoSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; ui.who = b.dataset.who; savePrefs(); render(); });
  $("sortSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; ui.sort = b.dataset.sort; savePrefs(); render(); });
  $("monthPrev").addEventListener("click", function () { ui.monthOffset--; ui.selDay = null; render(); });
  $("monthNext").addEventListener("click", function () { if (ui.monthOffset < 0) { ui.monthOffset++; ui.selDay = null; render(); } });
  $("clearDone").addEventListener("click", function () {
    state.tasks = state.tasks.filter(function (t) { return !(t.done && matches(t)); });
    save(); render();
  });

  $("bigPlay").addEventListener("click", function () {
    var r = running();
    if (r) { pauseTask(r); return; }
    var f = focusTask();
    if (f) startTask(f); else openAdd();
  });
  $("finishBtn").addEventListener("click", function () { var f = focusTask(); if (f) { setDone(f, true); ui.focusId = null; render(); } });
  $("heroPick").addEventListener("click", openTaskChooser);
  $("reportBtn").addEventListener("click", openReport);
  $("toListBtn").addEventListener("click", function () { var el = $("viewTimer").children[1]; if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); });
  $("goalBtn").addEventListener("click", function () { ui.goal = ui.goal === 0 ? 25 : ui.goal === 25 ? 50 : 0; goalFired = false; savePrefs(); render(); });
  $("bgBtn").addEventListener("click", cycleBg);
  $("focusBtn").addEventListener("click", function () { setFocus(true); });
  $("focusExit").addEventListener("click", function () { setFocus(false); });
  $("noiseBtn").addEventListener("click", toggleNoise);

  /* ---------- modo foco ---------- */
  function setFocus(on) {
    document.body.classList.toggle("focus", on);
    $("focusExit").hidden = !on;
    var de = document.documentElement;
    try {
      if (on && de.requestFullscreen && !document.fullscreenElement) de.requestFullscreen().catch(function () {});
      if (!on && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    } catch (e) {}
    window.scrollTo(0, 0);
  }
  document.addEventListener("fullscreenchange", function () { if (!document.fullscreenElement && document.body.classList.contains("focus")) setFocus(false); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && document.body.classList.contains("focus")) setFocus(false); });

  /* ---------- sonido ambiente (ruido marrón, tipo lluvia suave) ---------- */
  var noise = null;
  function toggleNoise() {
    unlockAudio();
    if (!audio) { notice("Este navegador no puede reproducir el sonido ambiente."); return; }
    if (noise) {
      var n = noise; noise = null;
      try { n.gain.gain.setTargetAtTime(0, audio.currentTime, 0.25); setTimeout(function () { try { n.src.stop(); } catch (e) {} }, 900); } catch (e) {}
    } else {
      var len = audio.sampleRate * 6, buf = audio.createBuffer(1, len, audio.sampleRate), d = buf.getChannelData(0), last = 0;
      for (var i = 0; i < len; i++) { var wv = Math.random() * 2 - 1; last = (last + 0.02 * wv) / 1.02; d[i] = last * 3.2; }
      var src = audio.createBufferSource(); src.buffer = buf; src.loop = true;
      var g = audio.createGain(); g.gain.value = 0; src.connect(g); g.connect(audio.destination); src.start();
      g.gain.setTargetAtTime(0.5, audio.currentTime, 0.4);
      noise = { src: src, gain: g };
    }
    $("noiseBtn").setAttribute("aria-pressed", String(!!noise));
    $("noiseTxt").textContent = noise ? "Sonando" : "Sonido";
  }
  $("rangeSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; ui.range = b.dataset.range; savePrefs(); render(); });

  $("copyBtn").addEventListener("click", function () {
    var now = Date.now(), d0 = startOfDay(now), lines = [], total = 0;
    var dateTxt = new Date(now).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
    state.tasks.map(function (t) { return { t: t, ms: rangeMs(t, d0, now) }; })
      .filter(function (x) { return x.ms >= 60000; }).sort(function (a, b) { return b.ms - a.ms; })
      .forEach(function (x) { total += x.ms; var c = catById(x.t.cat); lines.push("- " + x.t.name + (c ? " [" + c.name + "]" : "") + ": " + human(x.ms)); });
    var text = "Tiempo del " + dateTxt + " · " + human(total) + "\n" + (lines.join("\n") || "Sin tiempo registrado.");
    var lbl = $("copyTxt");
    function done(ok) { lbl.textContent = ok ? "Copiado" : "No se pudo copiar"; setTimeout(function () { lbl.textContent = "Copiar resumen"; }, 1800); }
    if (navigator.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      navigator.share({ text: text }).then(function () { done(true); }, function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(false); });
    } else done(false);
  });

  /* ---------- install prompt ---------- */
  var deferredInstall = null;
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; $("installBtn").hidden = false; });
  $("installBtn").addEventListener("click", function () {
    if (!deferredInstall) return;
    deferredInstall.prompt();
    deferredInstall.userChoice.finally(function () { deferredInstall = null; $("installBtn").hidden = true; });
  });
  window.addEventListener("appinstalled", function () { $("installBtn").hidden = true; });

  /* =========================================================
     Boot
     ========================================================= */
  document.querySelectorAll("[data-icon]").forEach(function (el) { el.innerHTML = I[el.getAttribute("data-icon")] || ""; });
  $("finishBtn").innerHTML = I.check;
  $("focusExit").innerHTML = I.chev;
  $("addOnlyBtn").innerHTML = I.plus;
  $("addFab").innerHTML = I.plus;
  $("qClose").innerHTML = I.x;
  $("popClose").innerHTML = I.x;
  $("popMic").innerHTML = I.mic;
  $("startBtn").innerHTML = I.play;
  $("micBtn").innerHTML = I.mic;
  $("menuBtn").innerHTML = I.gear;
  $("syncBtn").innerHTML = I.cloud;
  $("reportBtn").innerHTML = I.chart;
  $("keyEye").innerHTML = I.eye;
  $("monthPrev").innerHTML = I.left;
  $("monthNext").innerHTML = I.right;
  try { var dt = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }); $("today").textContent = dt.charAt(0).toUpperCase() + dt.slice(1); } catch (e) {}

  load();
  setupSpeech();
  ui.tab = location.hash === "#timer" ? "timer" : "pendientes";
  applyTheme(isWarm() ? "warm" : "nature");
  renderHello();
  render();
  if (!state.profile) openSetup(false);
  else if (syncOn()) setTimeout(syncNow, 400);
  setTimeout(checkDueNotifs, 3000);

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
