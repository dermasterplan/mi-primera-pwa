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
  // Paletas de la app: [principal, banda, domo]. Las variables CSS de cada una están en index.html
  var PALETTES = [
    { id: "chicle", name: "Chicle", colors: ["#ec6489", "#f3b53f", "#3e8e7d"], bg: "#fbe9f0" },
    { id: "lavanda", name: "Lavanda", colors: ["#7b6fe0", "#f39257", "#2f3d7a"], bg: "#eceaf9" },
    { id: "bosque", name: "Bosque", colors: ["#e8784f", "#f2c94c", "#2e5e4e"], bg: "#f3eee2" }
  ];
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
  var state = { tasks: [], cats: DEFAULT_CATS.slice(), profile: null };
  var ui = {
    tab: "pendientes", filter: "all", monthOffset: 0, selDay: null,
    editingId: null, adjusting: null, adjVal: "",
    goal: 0, range: "day", pickedCat: false, catInit: false, fresh: {}
  };

  function cleanTask(v) {
    v = v || {};
    return {
      id: String(v.id || uid()), name: String(v.name || v.text || "").slice(0, 200), cat: String(v.cat || ""),
      done: !!v.done, doneAt: Number(v.doneAt) || 0, createdAt: Number(v.createdAt) || Date.now(),
      sessions: Array.isArray(v.sessions) ? v.sessions.filter(function (s) { return s && isFinite(s.s) && isFinite(s.e); }).map(function (s) { return { s: +s.s, e: +s.e }; }) : [],
      runningSince: Number(v.runningSince) || 0, adj: Number(v.adj) || 0,
      adjLog: Array.isArray(v.adjLog) ? v.adjLog.filter(function (a) { return a && isFinite(a.at) && isFinite(a.ms); }).map(function (a) { return { at: +a.at, ms: +a.ms }; }) : []
    };
  }
  function cleanProfile(pf) {
    var pal = PALETTES.some(function (x) { return x.id === pf.palette; }) ? pf.palette : PALETTES[0].id;
    return { name: String(pf.name || "").slice(0, 30), palette: pal, setupAt: Number(pf.setupAt) || Date.now() };
  }
  function cleanCats(list) {
    if (!Array.isArray(list) || !list.length) return DEFAULT_CATS.slice();
    return list.filter(function (c) { return c && c.id && c.name; }).map(function (c) {
      return { id: String(c.id), name: String(c.name).slice(0, 24), color: /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : PALETTE[0] };
    });
  }
  function load() {
    try {
      var raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
      if (raw) { state.tasks = (raw.tasks || []).map(cleanTask).filter(function (t) { return t.name; }); state.cats = cleanCats(raw.cats); }
    } catch (e) { notice("No se pudieron leer las tareas guardadas."); }
    try {
      var pf = JSON.parse(localStorage.getItem(PROFILE_KEY) || "null");
      state.profile = pf && pf.setupAt ? cleanProfile(pf) : null;
    } catch (e) { state.profile = null; }
    try {
      var p = JSON.parse(localStorage.getItem(PREF_KEY) || "{}");
      if ([0, 25, 50].indexOf(p.goal) !== -1) ui.goal = p.goal;
      if (p.range === "week" || p.range === "month") ui.range = p.range;
    } catch (e) {}
  }
  var saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, tasks: state.tasks, cats: state.cats })); }
      catch (e) { notice("No hay lugar para guardar. Borrá tareas viejas o exportá una copia y limpiá."); }
    }, 120);
  }
  function saveProfile() { try { localStorage.setItem(PROFILE_KEY, JSON.stringify(state.profile)); } catch (e) {} }
  function savePrefs() { try { localStorage.setItem(PREF_KEY, JSON.stringify({ goal: ui.goal, range: ui.range })); } catch (e) {} }
  window.addEventListener("storage", function (e) { if (e.key === STORE_KEY) { load(); render(); } });
  window.addEventListener("pagehide", function () { clearTimeout(saveTimer); try { localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, tasks: state.tasks, cats: state.cats })); } catch (e) {} });

  /* =========================================================
     Helpers
     ========================================================= */
  var $ = function (id) { return document.getElementById(id); };
  var I = {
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
     Actions
     ========================================================= */
  function addTask(name, cat, start) {
    name = String(name || "").trim();
    if (!name) return null;
    var t = cleanTask({ id: uid(), name: name, cat: cat || "", createdAt: Date.now() });
    state.tasks.push(t);
    ui.fresh[t.id] = true;
    if (start) startTask(t); else { save(); render(); }
    return t;
  }
  function stopTask(t, now) {
    if (!t || !t.runningSince) return;
    t.sessions.push({ s: t.runningSince, e: now });
    t.runningSince = 0;
  }
  function startTask(t) {
    unlockAudio();
    var now = Date.now(), r = running();
    if (r && r.id !== t.id) stopTask(r, now);
    if (!t.runningSince) { t.done = false; t.doneAt = 0; t.runningSince = now; goalFired = false; }
    save(); render();
  }
  function pauseTask(t) { stopTask(t, Date.now()); save(); render(); }
  function toggleRun(t) { if (t.runningSince) pauseTask(t); else startTask(t); }
  function setDone(t, done) {
    if (done) { stopTask(t, Date.now()); t.done = true; t.doneAt = Date.now(); }
    else { t.done = false; t.doneAt = 0; }
    save(); render();
  }
  function removeTask(t) {
    state.tasks = state.tasks.filter(function (x) { return x.id !== t.id; });
    if (ui.adjusting === t.id) ui.adjusting = null;
    save(); render();
  }
  function adjust(t, minutes) {
    var ms = Math.round(minutes * 60000), now = Date.now();
    if (ms < 0) ms = -Math.min(-ms, totalMs(t, now));
    if (!ms) return;
    t.adj += ms; t.adjLog.push({ at: now, ms: ms });
    save();
  }

  /* =========================================================
     Render
     ========================================================= */
  function matches(t) { return ui.filter === "all" || (ui.filter === "none" ? !catById(t.cat) : t.cat === ui.filter); }

  function render(force) {
    if (ui.editingId && !force) return;
    var now = Date.now();
    if (ui.filter !== "all" && ui.filter !== "none" && !catById(ui.filter)) ui.filter = "all";

    var isTodo = ui.tab === "pendientes";
    $("viewTodo").hidden = !isTodo; $("viewTimer").hidden = isTodo;
    $("tabTodo").setAttribute("aria-selected", String(isTodo));
    $("tabTimer").setAttribute("aria-selected", String(!isTodo));
    $("startBtn").hidden = isTodo;
    $("nameInput").placeholder = isTodo ? "Escribí una tarea…" : "¿En qué vas a trabajar?";
    $("addOnlyBtn").setAttribute("aria-label", isTodo ? "Agregar" : "Agregar sin arrancar");
    $("addOnlyBtn").title = isTodo ? "Agregar" : "Agregar sin arrancar";
    $("cntTodo").textContent = String(state.tasks.filter(function (t) { return !t.done; }).length);

    renderCatSelect();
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

  function renderChips(el) {
    var open = {};
    state.tasks.forEach(function (t) { if (!t.done) open[catById(t.cat) ? t.cat : ""] = (open[catById(t.cat) ? t.cat : ""] || 0) + 1; });
    function chip(key, label, color, n) {
      return h("button", { type: "button", class: "chip" + (color ? "" : " plain"), "aria-pressed": String(ui.filter === key),
        onclick: function () { ui.filter = key; ui.pickedCat = false; render(); } },
        [color ? h("span", { class: "sq", style: "background:" + color }) : null, h("span", { text: label }), n != null ? h("span", { class: "n", text: String(n) }) : null]);
    }
    var nodes = [chip("all", "Todas", null, null)];
    state.cats.forEach(function (c) {
      nodes.push(chip(c.id, c.name, c.color, open[c.id] || 0));
    });
    if (open[""] || ui.filter === "none") nodes.push(chip("none", "Sin categoría", null, open[""] || 0));
    nodes.push(h("button", { type: "button", class: "chip plain", text: "+ Nueva", onclick: openCatSheet }));
    nodes.push(h("button", { type: "button", class: "chip plain", text: "Editar", onclick: function () { openSetup(true, "cats"); } }));
    fill(el, nodes);
  }

  /* ---------- Pendientes ---------- */
  function renderTodo(now) {
    var total = state.tasks.length, done = state.tasks.filter(function (t) { return t.done; }).length;
    $("tdTotal").textContent = String(total);
    $("tdDone").textContent = String(done);
    $("tdOpen").textContent = String(total - done);
    var pct = total ? Math.round(done / total * 100) : 0;
    $("tdPct").textContent = String(pct);
    $("tdBar").style.width = pct + "%";

    var open = state.tasks.filter(function (t) { return !t.done && matches(t); }).sort(function (a, b) { return b.createdAt - a.createdAt; });
    var fin = state.tasks.filter(function (t) { return t.done && matches(t); }).sort(function (a, b) { return b.doneAt - a.doneAt; });
    $("todoTitle").textContent = "Por hacer · " + open.length;
    fill($("todoList"), open.map(function (t) { return row(t, "todo", now); }));
    $("todoEmpty").hidden = open.length > 0;
    $("todoEmpty").textContent = total === 0
      ? (SR ? "Todavía no hay tareas. Tocá el micrófono de abajo y dictá varias seguidas, o escribila y apretá Enter." : "Todavía no hay tareas. Escribí la primera abajo y apretá Enter.")
      : fin.length ? "Nada pendiente acá. Todo hecho." : "No hay tareas en esta categoría.";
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
    var open = state.tasks.filter(function (t) { return !t.done && matches(t); }).sort(function (a, b) {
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
    $("goalSeg").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(+b.dataset.goal === ui.goal)); });
    $("rangeSeg").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.range === ui.range)); });
  }
  function lastOpen() { return state.tasks.filter(function (t) { return !t.done; }).sort(function (a, b) { return lastTouch(b) - lastTouch(a); })[0] || null; }
  function renderHero() {
    var r = running(), last = r ? null : lastOpen(), focus = r || last;
    $("hero").classList.toggle("running", !!r);
    $("statusTxt").textContent = r ? "Corriendo" : "Detenido";
    $("heroLabel").textContent = r ? "Trabajando en" : last ? "Para retomar" : "Nada corriendo";
    $("heroTask").textContent = focus ? focus.name : "Cargá tu primera tarea abajo";
    var c = focus ? catById(focus.cat) : null;
    $("heroChip").hidden = !c;
    if (c) {
      $("heroBadge").style.background = c.color; $("heroBadge").style.color = onColor(c.color);
      $("heroBadge").textContent = c.name.charAt(0).toUpperCase(); $("heroCat").textContent = c.name;
    }
    $("bigPlay").innerHTML = r ? I.pause : I.play;
    $("bigPlay").setAttribute("aria-label", r ? "Pausar" : last ? "Retomar " + last.name : "Arrancar");
    $("finishBtn").disabled = !r;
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
    fill($("board"), rows.length ? rows.map(function (r, i) {
      var pct = rangeTotal ? Math.round(r.ms / rangeTotal * 100) : 0;
      return h("div", { class: "lb-row" }, [
        h("span", { class: "lb-fill", style: "background:" + r.color + ";width:" + Math.max(pct, 8) + "%" }),
        h("span", { class: "lb-label", style: "color:" + onColor(r.color) }, [
          h("span", { class: "lb-rank", text: "#" + (i + 1) }),
          h("span", { style: "min-width:0" }, [h("span", { class: "lb-name", text: r.name }), h("span", { class: "lb-time", text: human(r.ms) })])
        ]),
        h("span", { class: "lb-pct" }, [document.createTextNode(String(pct)), h("small", { text: "%" })])
      ]);
    }) : [h("p", { class: "board-empty", text: ui.range === "day" ? "Hoy todavía no registraste tiempo." : ui.range === "week" ? "Esta semana todavía no registraste tiempo." : "En " + monthLabel(new Date(mb.from)).toLowerCase() + " no hay tiempo registrado." })]);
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
        style: has ? "background:color-mix(in srgb, var(--teal) " + pct + "%, var(--white));color:" + (ratio > 0.45 ? "#fff" : "var(--ink)") : "",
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
    var c = catById(t.cat), color = c ? c.color : "#b9b2a8";
    var sel = h("select", { class: "task-cat", "aria-label": "Categoría de " + t.name,
      onchange: function (e) { t.cat = e.target.value; save(); render(); } },
      state.cats.map(function (x) { return h("option", { value: x.id, text: x.name }); }).concat([h("option", { value: "", text: "Sin categoría" })]));
    sel.value = c ? c.id : "";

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
    var kicker = t.runningSince ? "Corriendo ahora" : t.done ? "Hecha" : mode === "timer"
      ? (sessionsToday ? sessionsToday + (sessionsToday === 1 ? " tanda hoy" : " tandas hoy") : "Sin arrancar hoy")
      : (c ? c.name : "Sin categoría");

    var main;
    if (ui.editingId === t.id) {
      main = h("input", { class: "task-edit", id: "edit-" + t.id, type: "text", value: t.name, maxlength: "200", "aria-label": "Editar tarea" });
    } else {
      main = h("span", { class: "task-name", text: t.name, ondblclick: function () { startEdit(t.id); } });
    }

    var showTotal = mode === "timer" || hasTime(t);
    var li = h("li", { class: "task" + (t.runningSince ? " running" : "") + (t.done ? " done" : "") + (ui.fresh[t.id] ? " fresh" : ""),
      style: "--c:" + color + ";--on:" + onColor(color) }, [
      h("div", { class: "task-row" }, [
        lead,
        h("div", { class: "task-main" }, [h("span", { class: "task-kicker", text: kicker }), main]),
        showTotal ? h("div", { class: "task-total" }, [h("span", { "data-total": t.id }), h("small", { "data-today": t.id })]) : null
      ]),
      h("div", { class: "task-foot" }, [
        sel, h("span", { class: "foot-spacer" }),
        mode === "todo" && !t.done ? h("button", { type: "button", class: "mini" + (t.runningSince ? " on" : ""), "aria-label": (t.runningSince ? "Pausar el timer de " : "Cronometrar ") + t.name,
          title: t.runningSince ? "Pausar timer" : "Cronometrar", html: t.runningSince ? I.pause : I.play, onclick: function () { toggleRun(t); } }) : null,
        mode === "timer" && !t.done ? h("button", { type: "button", class: "mini", "aria-label": "Terminar " + t.name, title: "Terminar", html: I.check, onclick: function () { setDone(t, true); } }) : null,
        mode === "todo" && !t.done ? h("button", { type: "button", class: "mini", "aria-label": "Editar " + t.name, title: "Editar", html: I.edit, onclick: function () { startEdit(t.id); } }) : null,
        mode === "timer" ? h("button", { type: "button", class: "mini", "aria-label": "Corregir el tiempo de " + t.name, title: "Corregir tiempo", html: I.clock,
          onclick: function () { ui.adjusting = ui.adjusting === t.id ? null : t.id; ui.adjVal = ""; render(); } }) : null,
        h("button", { type: "button", class: "mini", "aria-label": "Borrar " + t.name, title: "Borrar", html: I.trash, onclick: function () { removeTask(t); } })
      ])
    ]);
    if (mode === "timer" && ui.adjusting === t.id) li.appendChild(adjustForm(t));
    return li;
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

  function startEdit(id) {
    ui.editingId = id;
    render(true);
    var input = $("edit-" + id);
    if (!input) { ui.editingId = null; return; }
    input.focus(); input.select();
    var finished = false;
    function finish(saveIt) {
      if (finished) return; finished = true;
      var t = taskById(id), val = input.value.trim();
      ui.editingId = null;
      if (saveIt && t && val) { t.name = val.slice(0, 200); save(); }
      render();
    }
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") { e.preventDefault(); finish(true); }
      else if (e.key === "Escape") finish(false);
    });
    input.addEventListener("blur", function () { finish(true); });
  }

  /* =========================================================
     Clock tick
     ========================================================= */
  var lastMinute = -1, goalFired = false;
  function setArc(p) {
    p = Math.max(0, Math.min(1, p));
    $("arcFill").setAttribute("stroke-dasharray", (p * 100).toFixed(2) + " 100");
    var a = Math.PI * p;
    $("arcDot").setAttribute("cx", (150 - 126 * Math.cos(a)).toFixed(1));
    $("arcDot").setAttribute("cy", (150 - 126 * Math.sin(a)).toFixed(1));
  }
  function tick(force) {
    var now = Date.now(), d0 = startOfDay(now), r = running(), hero = $("hero");

    var pill = $("runningPill");
    pill.hidden = !r || ui.tab === "timer";
    if (r && ui.tab !== "timer") {
      fill(pill, [h("span", { class: "rp-ico", html: I.pause }), h("span", { class: "rp-name", text: r.name }), h("span", { class: "rp-time", text: hms(now - r.runningSince) })]);
      pill.setAttribute("aria-label", "Timer corriendo en " + r.name + ". Ir al timer");
    }

    if (r) {
      var ms = now - r.runningSince, goal = ui.goal * 60000, over = goal && ms > goal;
      if (over && !goalFired) { goalFired = true; chime(); }
      if (ui.tab === "timer") {
        hero.classList.toggle("over", !!over);
        if (goal) {
          setArc(ms / goal);
          fill($("dialTime"), [document.createTextNode(over ? "+" + hms(ms - goal) : hms(ms)), h("span", { class: "of", text: over ? " extra" : " / " + hms(goal) })]);
          $("dialSub").textContent = over ? "Cumpliste la meta de " + ui.goal + " min. ¿Pausa?" : "Faltan " + hms(goal - ms) + " para la meta";
        } else {
          setArc((ms % 3600000) / 3600000);
          $("dialTime").textContent = hms(ms);
          $("dialSub").textContent = "Total de la tarea: " + hms(totalMs(r, now));
        }
        var st = r.sessions.filter(function (s) { return s.e >= d0; }).length + 1;
        $("heroSessions").hidden = false;
        fill($("heroSessions"), [h("span", {}, [document.createTextNode(String(st)), h("small", { text: st === 1 ? "tanda" : "tandas" })])]);
      }
      document.title = (over ? "✓ " : "▶ ") + hms(ms) + " · " + r.name;
    } else {
      document.title = BASE_TITLE;
      if (force && ui.tab === "timer") {
        hero.classList.remove("over");
        setArc(0);
        $("dialTime").textContent = "00:00";
        $("dialSub").textContent = ui.goal ? "Meta de " + ui.goal + " min por tanda" : "Si arrancás otra tarea, la anterior se pausa sola";
        $("heroSessions").hidden = true;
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
  document.addEventListener("visibilitychange", function () { if (!document.hidden) render(); });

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
      var catId = null;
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
      if (part) out.push({ text: part.charAt(0).toUpperCase() + part.slice(1), cat: catId });
    });
    return out;
  }

  function setListening(on) {
    listening = on;
    var mic = $("micBtn");
    mic.setAttribute("aria-pressed", String(on));
    mic.setAttribute("aria-label", on ? "Cerrar el micrófono" : (ui.tab === "pendientes" ? "Dictar tareas" : "Dictar el nombre"));
    $("liveBox").hidden = !(on && dictMode === "multi");
    if (on && dictMode === "multi") { $("liveText").textContent = "Decí tu primera tarea…"; $("liveText").className = "live-text dim"; }
  }
  function onFinalText(text) {
    if (dictMode === "name") {
      nameBase = (nameBase ? nameBase + " " : "") + text.trim();
      $("nameInput").value = nameBase;
      return;
    }
    var items = parseSpeech(text), added = 0, stop = false;
    items.forEach(function (it) {
      if (it.stop) { stop = true; return; }
      addTask(it.text, it.cat != null ? it.cat : $("catSelect").value, false); added++;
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
        if (dictMode === "name") $("nameInput").value = (nameBase ? nameBase + " " : "") + interim.trim();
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
      if (dictMode === "name") $("nameInput").focus();
    };
    $("voiceHint").hidden = false;
  }
  function startListening() {
    if (!SR) { openMicHelp(IS_IOS ? "ios-nosr" : "unsupported"); return; }
    if (!window.isSecureContext) { openMicHelp("insecure"); return; }
    notice("");
    dictMode = ui.tab === "pendientes" ? "multi" : "name";
    nameBase = $("nameInput").value.trim();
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
     Sheets
     ========================================================= */
  var lastFocus = null;
  function openSheet(title, nodes) {
    lastFocus = document.activeElement;
    fill($("sheet"), [h("h3", { id: "sheetTitle", text: title })].concat(nodes));
    $("scrim").hidden = false;
    var first = $("sheet").querySelector("input, button");
    if (first) first.focus();
  }
  function closeSheet() { $("scrim").hidden = true; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  $("scrim").addEventListener("click", function (e) { if (e.target === $("scrim")) closeSheet(); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (!$("scrim").hidden) closeSheet();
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
    var data = JSON.stringify({ app: "mis-tareas", v: 1, exportedAt: new Date().toISOString(), profile: state.profile, tasks: state.tasks, cats: state.cats }, null, 2);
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
        if (raw.profile && raw.profile.setupAt) { state.profile = cleanProfile(raw.profile); saveProfile(); applyPalette(state.profile.palette); }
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
  function applyPalette(id) {
    var p = PALETTES.filter(function (x) { return x.id === id; })[0] || PALETTES[0];
    if (p.id === PALETTES[0].id) document.documentElement.removeAttribute("data-palette");
    else document.documentElement.setAttribute("data-palette", p.id);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", p.bg);
    try { localStorage.setItem("mis-tareas-paleta", p.id); } catch (e) {}
  }

  function openSetup(editing, focusSection) {
    setup.editing = !!editing;
    setup.palette = (state.profile && state.profile.palette) || PALETTES[0].id;
    setup.open = -1;
    if (editing || state.tasks.length) {
      setup.cats = state.cats.map(function (c) { return { id: c.id, name: c.name, color: c.color }; });
    } else {
      setup.cats = [];
      SUGGESTED.slice(0, PRESELECTED).forEach(function (n) { setup.cats.push({ id: null, name: n, color: nextFreeColor(setup.cats.map(function (c) { return c.color; })) }); });
    }
    $("obKicker").textContent = editing ? "Configuración" : "Primera vez";
    $("obTitle").textContent = editing ? "Tu app, a tu manera" : "Armemos tu espacio";
    $("obSub").textContent = editing
      ? "Nombre, colores, categorías y micrófono. Si sacás una categoría, sus tareas quedan como “Sin categoría”."
      : "Tu nombre, los colores que te gusten y las categorías para ordenar tus tareas. Todo se puede cambiar después.";
    $("obGoTxt").textContent = editing ? "Guardar" : "Empezar";
    $("obCancel").hidden = !editing;
    $("obBackup").hidden = !editing;
    $("obName").value = (state.profile && state.profile.name) || "";
    $("obNewCat").value = "";
    renderPaletteOpts();
    renderSetupCats();
    renderMicDiag(null);
    $("onboard").hidden = false;
    document.body.style.overflow = "hidden";
    var target = focusSection === "cats" ? $("obCatsCard") : focusSection === "mic" ? $("obMicCard") : null;
    setTimeout(function () {
      if (target) target.scrollIntoView({ block: "start" });
      else { $("onboard").scrollTop = 0; if (!editing) $("obName").focus(); }
    }, 30);
  }
  function closeSetup() {
    if ($("onboard").hidden) return;
    $("onboard").hidden = true;
    document.body.style.overflow = "";
    applyPalette((state.profile && state.profile.palette) || PALETTES[0].id);   // deshace la vista previa si cancelaste
  }

  function renderPaletteOpts() {
    fill($("obPalettes"), PALETTES.map(function (p) {
      return h("button", { type: "button", class: "pal-opt", role: "radio", "aria-checked": String(setup.palette === p.id),
        onclick: function () { setup.palette = p.id; applyPalette(p.id); renderPaletteOpts(); } }, [
        h("span", { class: "pal-prev", style: "background:" + p.colors[0] }, [
          h("span", { class: "pal-band", style: "background:" + p.colors[1] }),
          h("span", { class: "pal-dome", style: "background:" + p.colors[2] })
        ]),
        h("span", { class: "pal-name", text: p.name })
      ]);
    }));
  }

  function renderSetupCats() {
    var rows = [];
    setup.cats.forEach(function (c, i) {
      var input = h("input", { type: "text", value: c.name, maxlength: "24", "aria-label": "Nombre de la categoría",
        oninput: function (e) { c.name = e.target.value; } });
      rows.push(h("div", { class: "cat-row" }, [
        h("button", { type: "button", class: "swatch-btn", style: "background:" + c.color, "aria-label": "Cambiar el color de " + (c.name || "la categoría"), "aria-expanded": String(setup.open === i),
          onclick: function () { setup.open = setup.open === i ? -1 : i; renderSetupCats(); } }),
        input,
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
    setup.cats.push({ id: null, name: name.charAt(0).toUpperCase() + name.slice(1), color: nextFreeColor(setup.cats.map(function (c) { return c.color; })) });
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

  $("obAddCat").addEventListener("click", function () { addSetupCat($("obNewCat").value); });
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
      next.push({ id: id, name: name, color: c.color });
    });
    next.forEach(function (c) { if (!c.id) { c.id = slugFor(c.name, keepIds); keepIds.push(c.id); } });
    state.cats = next;
    state.profile = { name: $("obName").value.trim().slice(0, 30), palette: setup.palette, setupAt: (state.profile && state.profile.setupAt) || Date.now() };
    ui.catInit = false; ui.pickedCat = false;
    if (ui.filter !== "all" && ui.filter !== "none" && !catById(ui.filter)) ui.filter = "all";
    saveProfile(); save();
    $("onboard").hidden = true; document.body.style.overflow = "";
    applyPalette(setup.palette);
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
    addTask(v, $("catSelect").value, ui.tab === "timer");
    $("nameInput").value = ""; nameBase = "";
    $("nameInput").focus();
  });
  $("addOnlyBtn").addEventListener("click", function () {
    var v = $("nameInput").value.trim();
    if (!v) { $("nameInput").focus(); return; }
    addTask(v, $("catSelect").value, false);
    $("nameInput").value = ""; nameBase = "";
  });
  $("catSelect").addEventListener("change", function () { ui.pickedCat = true; });
  $("micBtn").addEventListener("click", function () { unlockAudio(); if (listening || wantListen) stopListening(); else startListening(); });
  $("menuBtn").addEventListener("click", function () { openSetup(true); });
  $("monthPrev").addEventListener("click", function () { ui.monthOffset--; ui.selDay = null; render(); });
  $("monthNext").addEventListener("click", function () { if (ui.monthOffset < 0) { ui.monthOffset++; ui.selDay = null; render(); } });
  $("clearDone").addEventListener("click", function () {
    state.tasks = state.tasks.filter(function (t) { return !(t.done && matches(t)); });
    save(); render();
  });

  $("bigPlay").addEventListener("click", function () {
    var r = running();
    if (r) { pauseTask(r); return; }
    var last = lastOpen();
    if (last) startTask(last); else $("nameInput").focus();
  });
  $("finishBtn").addEventListener("click", function () { var r = running(); if (r) setDone(r, true); });
  $("toListBtn").addEventListener("click", function () { $("timerTasksCard").scrollIntoView({ behavior: "smooth", block: "start" }); });
  $("goalSeg").addEventListener("click", function (e) { var b = e.target.closest("button"); if (!b) return; ui.goal = +b.dataset.goal; goalFired = false; savePrefs(); render(); });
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
  $("toListBtn").innerHTML = I.list;
  $("addOnlyBtn").innerHTML = I.plus;
  $("startBtn").innerHTML = I.play;
  $("micBtn").innerHTML = I.mic;
  $("menuBtn").innerHTML = I.gear;
  $("monthPrev").innerHTML = I.left;
  $("monthNext").innerHTML = I.right;
  try { var dt = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }); $("today").textContent = dt.charAt(0).toUpperCase() + dt.slice(1); } catch (e) {}

  load();
  setupSpeech();
  ui.tab = location.hash === "#timer" ? "timer" : "pendientes";
  applyPalette((state.profile && state.profile.palette) || PALETTES[0].id);
  renderHello();
  render();
  if (!state.profile) openSetup(false);

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    window.addEventListener("load", function () { navigator.serviceWorker.register("sw.js").catch(function () {}); });
  }
})();
