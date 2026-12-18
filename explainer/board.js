/* Explainer shot list: renders the board from data and, for someone with the edit key, edits it in place.

   Data: the newest version saved by /api/board (see api/board.js). Until a version is saved, default.json.
   Times are worked out from the data: each shot's start is the sum of the durations before it, so moving
   a shot or changing a duration retimes everything after it. A voiceover passage starts where its first
   shot starts plus that shot's offset, and runs for its word count at the passage's speaking rate.

   Editing: open /explainer/?edit=<key> once on a device to unlock it (the key is kept in this browser),
   then press E or tap Edit. Changes save on their own a moment after you stop; every save is a version
   you can bring back from History. Undo and redo cover text, moves, adds and deletes. */
(function () {
  "use strict";
  var DOC = "explainer";
  var API = "/api/board";
  var KEY_STORE = "dm-board-key";
  var FRAMES = ["1a-1", "1a-2", "1a-3", "2a", "2b", "2c", "2d", "2e", "3a", "3b", "4a", "4b", "5a", "5b", "5c", "6a", "6b-1", "6b-2", "6c", "6d", "6e", "6f", "6g", "7a", "7b", "8a", "8b"];
  var DEFAULT_RATE = 2.9;

  var app = document.getElementById("app");
  var model = null, rev = null, defaults = null;
  var editing = false, key = null, unlocked = false;
  var undo = [], redo = [], before = null;
  var saveTimer = 0, saving = false, dirty = false, conflict = false;
  var view = "board";

  /* ---------- helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function tc(t) {
    t = Math.max(0, Math.round(t * 10) / 10);
    var m = Math.floor(t / 60), s = t - 60 * m;
    return m + ":" + (s < 10 ? "0" : "") + s.toFixed(1);
  }
  function clock(t) {
    var r = Math.round(t), m = Math.floor(r / 60), s = r - 60 * m;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }
  function num(n) { return String(Math.round(n * 100) / 100); }
  function words(s) { return String(s || "").split(/\s+/).filter(Boolean).length; }
  function uid(p) { return p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function letters(i) { var s = ""; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(97 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function parseTime(v) {
    v = String(v || "").trim().replace(/s$/i, "");
    if (!v) return NaN;
    var p = v.split(":");
    if (p.length === 1) return parseFloat(p[0]);
    if (p.length === 2) return parseInt(p[0], 10) * 60 + parseFloat(p[1]);
    return NaN;
  }
  function oneLine(s) { return String(s || "").replace(/\u00a0/g, " ").replace(/\s*\n\s*/g, " ").replace(/\s{2,}/g, " ").trim(); }
  function store(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} }
  function stored(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

  /* ---------- timing ---------- */
  function layout() {
    var t = 0, shots = [], secs = [], pass = {};
    model.sections.forEach(function (sec, si) {
      var a = t;
      sec.shots.forEach(function (sh, i) {
        var d = Math.max(0.1, Number(sh.dur) || 0);
        var info = { sh: sh, sec: sec, si: si, i: i, num: (si + 1) + letters(i), "in": t, out: t + d };
        info.cue = t + Math.max(0, Number(sh.voAt) || 0);
        shots.push(info);
        var p = Number(sh.passage) || 0;
        if (p > 0 && words(sh.vo)) {
          var g = pass[p] || (pass[p] = { n: p, start: Infinity, words: 0 });
          g.start = Math.min(g.start, info.cue);
          g.words += words(sh.vo);
        }
        t += d;
      });
      secs.push({ sec: sec, si: si, a: a, b: t, n: sec.shots.length });
    });
    var list = Object.keys(pass).map(function (k) {
      var g = pass[k], r = (model.passages && model.passages[k] && Number(model.passages[k].rate)) || DEFAULT_RATE;
      g.end = g.start + g.words / r;
      return g;
    }).sort(function (x, y) { return x.start - y.start; });
    var total = Math.max(t, 0.1);
    return { shots: shots, secs: secs, pass: list, total: total, words: shots.reduce(function (n, s) { return n + words(s.sh.vo); }, 0) };
  }
  function pct(t, total) { return (t / total * 100).toFixed(3) + "%"; }

  /* ---------- render ---------- */
  function ed(field, text, ph, cls) {
    var attrs = ' data-f="' + field + '"';
    if (editing) attrs += ' contenteditable="' + CE + '" spellcheck="true" data-ph="' + esc(ph || "") + '"';
    return [attrs + (cls ? ' class="' + cls + '"' : ""), esc(text)];
  }
  var CE = (function () { var d = document.createElement("div"); try { d.contentEditable = "plaintext-only"; return d.contentEditable === "plaintext-only" ? "plaintext-only" : "true"; } catch (e) { return "true"; } })();

  function factsHtml(L) {
    var p = L.pass.length;
    return '<span data-fact="shots">' + L.shots.length + " shot" + (L.shots.length === 1 ? "" : "s") + "</span>" +
      '<span data-fact="pass">' + p + " voiceover passage" + (p === 1 ? "" : "s") + "</span>" +
      '<span data-fact="words">' + L.words + " words</span>" +
      '<span data-fact="len">' + clock(L.total) + " at " + (model.fps || 30) + " fps</span>";
  }
  function timelineHtml(L) {
    var T = L.total;
    var sec = L.secs.filter(function (s) { return s.b > s.a; }).map(function (s) {
      return '<a class="sec" href="#sec-' + esc(s.sec.id) + '" style="left:' + pct(s.a, T) + ";width:" + pct(s.b - s.a, T) + '"><i></i></a>';
    }).join("");
    var pic = L.shots.map(function (s, i) {
      return '<a class="seg s' + (i % 2) + '" href="#s-' + esc(s.sh.id) + '" style="left:' + pct(s["in"], T) + ";width:" + pct(s.out - s["in"], T) + '" title="' + s.num + " " + esc(s.sh.name) + '"><span>' + s.num + "</span></a>";
    }).join("");
    var voi = L.pass.map(function (g) {
      var a = Math.min(g.start, T), b = Math.min(g.end, T + 30);
      return '<span class="bar" style="left:' + pct(a, T) + ";width:" + pct(Math.max(0.2, b - a), T) + '" title="Passage ' + g.n + ": " + tc(g.start) + " to " + tc(g.end) + '">' + g.n + "</span>";
    }).join("");
    var step = T > 150 ? 60 : T > 50 ? 20 : 10, ticks = "";
    for (var t = 0; t < T - step * 0.4; t += step) ticks += '<span style="left:' + pct(t, T) + '">' + clock(t) + "</span>";
    ticks += '<span class="end">' + clock(T) + "</span>";
    var chips = L.secs.map(function (s) {
      return '<a href="#sec-' + esc(s.sec.id) + '"><b>' + esc(s.sec.name) + "</b> " + (s.a === Math.round(s.a) ? clock(s.a) : tc(s.a)) + "</a>";
    }).join("");
    return '<h2>Picture against voice</h2><div class="rows"><b>Section</b><div class="track thin">' + sec + '</div><b>Picture</b><div class="track">' + pic +
      '</div><b>Voice</b><div class="track">' + voi + '</div><b></b><div class="track ticks">' + ticks + '</div></div><nav class="chips" aria-label="Sections">' + chips + "</nav>";
  }
  function secMeta(s) {
    return tc(s.a) + " to " + tc(s.b) + " \u00b7 " + num(s.b - s.a) + "s \u00b7 " + s.n + " shot" + (s.n === 1 ? "" : "s");
  }
  function labHtml(s) {
    var p = Number(s.sh.passage) || 0;
    if (editing) {
      return 'Voiceover \u00b7 passage <span class="ed-inl" data-f="passage" contenteditable="' + CE + '" data-ph="0">' + (p || "") + "</span> \u00b7 starts " +
        '<span class="ed-inl" data-f="start" contenteditable="' + CE + '" data-ph="0:00.0">' + tc(s.cue) + "</span>";
    }
    if (!words(s.sh.vo)) return "No voiceover";
    return "Voiceover" + (p ? " \u00b7 passage " + p : "") + " \u00b7 starts " + tc(s.cue);
  }
  function framesHtml(s) {
    var fr = s.sh.frames || [];
    var inner = fr.length ? fr.map(function (f) {
      return '<img src="frames/' + esc(f) + '.jpg" width="960" height="540" loading="lazy" alt="Frame from shot ' + s.num + ": " + esc(s.sh.name) + '">';
    }).join("") : '<div class="noframe"><span>No frame yet</span></div>';
    var pick = editing ? '<button type="button" class="ed-frame" data-act="frames">' + (fr.length ? "Change frame" : "Pick a frame") + "</button>" : "";
    return '<div class="frames n' + fr.length + '">' + inner + pick + "</div>";
  }
  function shotHtml(s) {
    var sh = s.sh, h = [];
    var name = ed("name", sh.name, "Shot name"), vo = ed("vo", sh.vo, "Voiceover line", "line"), ons = ed("onscreen", sh.onscreen, "On-screen text"),
      desc = ed("shot", sh.shot, "What we see"), note = ed("note", sh.note, "Add a note");
    var dur = editing ? '<span class="dur" data-f="dur" contenteditable="' + CE + '" data-ph="3s" title="Duration in seconds">' + num(sh.dur) + "s</span>"
      : '<span class="dur">' + num(sh.dur) + "s</span>";
    h.push('<article class="shot" id="s-' + esc(sh.id) + '" data-shot="' + esc(sh.id) + '">');
    h.push(framesHtml(s));
    h.push('<div class="body"><header><span class="num">' + s.num + "</span><h3" + name[0] + ">" + name[1] + '</h3><span class="tc">' + tc(s["in"]) + " \u2192 " + tc(s.out) + "</span>" + dur + "</header>");
    var hasVo = words(sh.vo) > 0;
    if (hasVo || editing) h.push('<div class="vo"><p class="lab">' + labHtml(s) + "</p><p" + vo[0] + ">" + vo[1] + "</p></div>");
    else h.push('<div class="vo none"><p class="lab">No voiceover</p></div>');
    h.push("<dl><dt>On screen</dt><dd" + ons[0] + ">" + ons[1] + "</dd><dt>Shot</dt><dd" + desc[0] + ">" + desc[1] + "</dd>");
    if (sh.note || editing) h.push("<dt>Note</dt><dd" + note[0] + ">" + note[1] + "</dd>");
    h.push("</dl></div>");
    if (editing) {
      h.push('<div class="ed-tools"><span class="ed-drag" draggable="true" title="Drag to move" aria-label="Drag to move shot ' + s.num + '">' +
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>Drag</span>' +
        '<button type="button" data-act="up" aria-label="Move shot ' + s.num + ' up">\u2191 Up</button>' +
        '<button type="button" data-act="down" aria-label="Move shot ' + s.num + ' down">\u2193 Down</button>' +
        '<button type="button" data-act="dup">Duplicate</button>' +
        '<button type="button" data-act="add">Add shot below</button>' +
        '<button type="button" data-act="del" class="ed-danger">Delete</button></div>');
    }
    h.push("</article>");
    return h.join("");
  }
  function render(keepScroll) {
    var y = window.scrollY;
    var L = layout(), h = [];
    var eb = ed("eyebrow", model.eyebrow, "Eyebrow", "eyebrow"), ti = ed("title", model.title, "Title"), su = ed("summary", model.summary, "Summary", "sum"),
      st = ed("status", model.status, "Status", "draft");
    h.push('<header class="top"><p' + eb[0] + ">" + eb[1] + "</p><h1" + ti[0] + ">" + ti[1] + "</h1><p" + su[0] + ">" + su[1] + "</p>");
    h.push('<div class="facts">' + factsHtml(L) + (model.status || editing ? "<span" + st[0] + ">" + st[1] + "</span>" : "") + "</div>");
    h.push('<div class="switch" role="group" aria-label="View"><button type="button" id="v-board" aria-pressed="' + (view === "board") + '">Board</button><button type="button" id="v-script" aria-pressed="' + (view === "script") + '">Script only</button></div></header>');
    h.push('<section class="tl" aria-label="Timeline">' + timelineHtml(L) + "</section>");
    L.secs.forEach(function (s) {
      var sn = ed("secname", s.sec.name, "Section name", "sn");
      h.push('<section class="group" id="sec-' + esc(s.sec.id) + '" data-sec="' + esc(s.sec.id) + '"><h2><span' + sn[0] + ">" + sn[1] + '</span> <span class="meta">' + secMeta(s) + "</span></h2>");
      if (editing) {
        h.push('<div class="ed-sec"><button type="button" data-act="sec-up">\u2191 Move section up</button><button type="button" data-act="sec-down">\u2193 Move section down</button>' +
          '<button type="button" data-act="sec-add">Add section below</button><button type="button" data-act="sec-del" class="ed-danger">Delete section</button></div>');
      }
      h.push('<div class="shots">');
      L.shots.filter(function (x) { return x.sec === s.sec; }).forEach(function (x) { h.push(shotHtml(x)); });
      if (editing) h.push('<button type="button" class="ed-addshot" data-act="add-end">+ Add a shot to this section</button>');
      h.push("</div></section>");
    });
    if (editing && !model.sections.length) h.push('<button type="button" class="ed-addshot" data-act="sec-first">+ Add a section</button>');
    var fo = ed("footer", model.footer, "Footer note");
    h.push("<footer><p" + fo[0] + ">" + fo[1] + "</p></footer>");
    app.innerHTML = h.join("");
    document.body.classList.toggle("script", view === "script");
    if (keepScroll !== false) window.scrollTo(0, y);
    document.title = (model.eyebrow ? model.eyebrow + " " : "") + "shot list";
  }

  /* Update the worked-out numbers in place, so typing never loses the caret. */
  function refresh() {
    var L = layout(), focus = document.activeElement;
    var facts = app.querySelector(".facts");
    if (facts) {
      var tmp = document.createElement("div");
      tmp.innerHTML = factsHtml(L);
      Array.prototype.forEach.call(tmp.children, function (n) {
        var old = facts.querySelector('[data-fact="' + n.getAttribute("data-fact") + '"]');
        if (old) old.textContent = n.textContent;
      });
    }
    var tl = app.querySelector(".tl");
    if (tl) tl.innerHTML = timelineHtml(L);
    L.secs.forEach(function (s) {
      var m = app.querySelector('[data-sec="' + cssId(s.sec.id) + '"] .meta');
      if (m) m.textContent = secMeta(s);
    });
    L.shots.forEach(function (s) {
      var a = app.querySelector('[data-shot="' + cssId(s.sh.id) + '"]');
      if (!a) return;
      a.querySelector(".num").textContent = s.num;
      a.querySelector(".tc").textContent = tc(s["in"]) + " \u2192 " + tc(s.out);
      var st = a.querySelector('[data-f="start"]');
      if (st && st !== focus) st.textContent = tc(s.cue);
      var d = a.querySelector('[data-f="dur"]');
      if (d && d !== focus) d.textContent = num(s.sh.dur) + "s";
    });
  }
  function cssId(s) { return String(s).replace(/["\\]/g, "\\$&"); }

  /* ---------- model edits ---------- */
  function find(id) {
    for (var i = 0; i < model.sections.length; i++) {
      var j = model.sections[i].shots.findIndex(function (s) { return s.id === id; });
      if (j >= 0) return { sec: model.sections[i], si: i, i: j, sh: model.sections[i].shots[j] };
    }
    return null;
  }
  function secById(id) {
    var i = model.sections.findIndex(function (s) { return s.id === id; });
    return i < 0 ? null : { sec: model.sections[i], si: i };
  }
  function snapshot() { return JSON.stringify(model); }
  function change(fn, opts) {
    var prev = snapshot();
    fn();
    if (snapshot() === prev) return;
    undo.push(prev);
    if (undo.length > 150) undo.shift();
    redo = [];
    render();
    if (opts && opts.focus) reveal(opts.focus);
    queueSave();
    bar();
  }
  function reveal(id) {
    var el = document.getElementById("s-" + id);
    if (!el) return;
    var r = el.getBoundingClientRect();
    if (r.top < 70 || r.bottom > window.innerHeight) el.scrollIntoView({ block: "center" });
    el.classList.add("ed-flash");
    setTimeout(function () { el.classList.remove("ed-flash"); }, 900);
  }
  function newShot(from) {
    return { id: uid("s"), name: "New shot", dur: 3, frames: [], passage: from ? from.passage || 0 : 0, voAt: 0.3, vo: "", onscreen: "", shot: "", note: "" };
  }
  function moveShot(id, toSec, toIndex) {
    var f = find(id);
    if (!f) return;
    f.sec.shots.splice(f.i, 1);
    if (toSec === f.sec && toIndex > f.i) toIndex--;
    toSec.shots.splice(Math.max(0, Math.min(toIndex, toSec.shots.length)), 0, f.sh);
  }
  function step(id, dir) {
    var f = find(id);
    if (!f) return;
    if (dir < 0) {
      if (f.i > 0) moveShot(id, f.sec, f.i - 1);
      else { for (var k = f.si - 1; k >= 0; k--) { moveShot(id, model.sections[k], model.sections[k].shots.length); break; } }
    } else {
      if (f.i < f.sec.shots.length - 1) moveShot(id, f.sec, f.i + 2);
      else if (f.si < model.sections.length - 1) moveShot(id, model.sections[f.si + 1], 0);
    }
  }

  /* ---------- toolbar, toast, history ---------- */
  var ui = document.createElement("div");
  ui.className = "ed-bar";
  ui.setAttribute("role", "toolbar");
  ui.setAttribute("aria-label", "Editing");
  ui.hidden = true;
  ui.innerHTML = '<span class="ed-title">Editing</span><span class="ed-status" role="status"></span>' +
    '<button type="button" data-bar="undo" title="Undo (Ctrl+Z)">Undo</button><button type="button" data-bar="redo" title="Redo (Ctrl+Shift+Z)">Redo</button>' +
    '<button type="button" data-bar="history">History</button><button type="button" data-bar="done" class="ed-primary">Done</button>';
  document.body.appendChild(ui);
  var statusEl = ui.querySelector(".ed-status");

  var pill = document.createElement("button");
  pill.type = "button";
  pill.className = "ed-pill";
  pill.hidden = true;
  pill.setAttribute("aria-keyshortcuts", "E");
  pill.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg><span>Edit</span><kbd>E</kbd>';
  document.body.appendChild(pill);

  var toast = document.createElement("div");
  toast.className = "ed-toast";
  toast.setAttribute("role", "status");
  toast.hidden = true;
  document.body.appendChild(toast);
  function say(msg, withUndo) {
    toast.innerHTML = "";
    toast.appendChild(document.createTextNode(msg));
    if (withUndo) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = "Undo";
      b.addEventListener("click", function () { doUndo(); toast.hidden = true; });
      toast.appendChild(b);
    }
    toast.hidden = false;
    clearTimeout(say.t);
    say.t = setTimeout(function () { toast.hidden = true; }, withUndo ? 6000 : 3000);
  }

  function bar() {
    ui.querySelector('[data-bar="undo"]').disabled = !undo.length;
    ui.querySelector('[data-bar="redo"]').disabled = !redo.length;
  }
  function status(t, cls) {
    statusEl.textContent = t;
    statusEl.className = "ed-status" + (cls ? " " + cls : "");
  }

  var panel = null;
  function closePanel() { if (panel) { panel.remove(); panel = null; } }
  function when(t) {
    var d = new Date(t), now = new Date();
    var time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    if (d.toDateString() === now.toDateString()) return "Today, " + time;
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + ", " + time;
  }
  function showHistory() {
    if (panel) { closePanel(); return; }
    panel = document.createElement("div");
    panel.className = "ed-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Version history");
    panel.innerHTML = '<p class="ed-ph">Version history</p><p class="ed-muted">Loading\u2026</p>';
    document.body.appendChild(panel);
    fetch(API + "?doc=" + DOC + "&history=1", { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
      if (!panel) return;
      var items = (d.versions || []);
      var h = '<p class="ed-ph">Version history</p><p class="ed-muted">Every save is kept. Restoring one saves it as the newest version, and Undo takes it back.</p><ul>';
      items.forEach(function (v, i) {
        h += '<li><span><b>' + esc(when(v.at)) + "</b>" + (i === 0 ? ' <em>Current</em>' : "") + "<small>" + v.shots + " shots \u00b7 " + v.words + " words</small></span>" +
          (i === 0 ? "" : '<button type="button" data-rev="' + esc(v.rev) + '">Restore</button>') + "</li>";
      });
      h += '<li><span><b>Original shot list</b><small>As first put up, Dec 17</small></span><button type="button" data-rev="default">Restore</button></li></ul>';
      panel.innerHTML = h;
    }).catch(function () { if (panel) panel.innerHTML = '<p class="ed-ph">Version history</p><p class="ed-muted">Couldn\u2019t load the history. Try again.</p>'; });
    panel.addEventListener("click", function (e) {
      var b = e.target.closest("button[data-rev]");
      if (!b) return;
      var r = b.getAttribute("data-rev");
      b.disabled = true;
      var got = r === "default" ? Promise.resolve(clone(defaults)) :
        fetch(API + "?doc=" + DOC + "&v=" + encodeURIComponent(r), { cache: "no-store" }).then(function (x) { return x.json(); }).then(function (d) { return d.data; });
      got.then(function (data) {
        if (!data || !data.sections) throw new Error("empty");
        change(function () { model = data; });
        closePanel();
        say("Version restored.", true);
      }).catch(function () { b.disabled = false; say("Couldn\u2019t restore that version."); });
    });
  }

  /* ---------- saving ---------- */
  function queueSave() {
    dirty = true;
    status("Unsaved changes");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 1200);
  }
  function save(force) {
    if (saving) { clearTimeout(saveTimer); saveTimer = setTimeout(save, 600); return; }
    if (!dirty && !force) return;
    saving = true;
    dirty = false;
    status("Saving\u2026");
    var body = { action: "save", doc: DOC, key: key, data: model, base: rev, force: force === true };
    fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { j.status = r.status; return j; }); })
      .then(function (j) {
        saving = false;
        if (j.ok) {
          rev = j.rev;
          conflict = false;
          if (!dirty) status("Saved", "ok");
          return;
        }
        dirty = true;
        if (j.status === 409) { conflict = true; showConflict(); return; }
        if (j.status === 403) { status("Edit key not accepted", "bad"); lock(); return; }
        status("Not saved yet. Retrying\u2026", "bad");
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 5000);
      })
      .catch(function () {
        saving = false;
        dirty = true;
        status("Offline. Retrying\u2026", "bad");
        clearTimeout(saveTimer);
        saveTimer = setTimeout(save, 5000);
      });
  }
  function showConflict() {
    status("Someone saved a newer version", "bad");
    toast.innerHTML = "A newer version was saved from somewhere else. ";
    var keep = document.createElement("button");
    keep.type = "button";
    keep.textContent = "Keep mine";
    keep.addEventListener("click", function () { toast.hidden = true; save(true); });
    var load = document.createElement("button");
    load.type = "button";
    load.textContent = "Load theirs";
    load.addEventListener("click", function () {
      toast.hidden = true;
      fetch(API + "?doc=" + DOC, { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (d) {
        if (d.data) { undo.push(snapshot()); model = d.data; rev = d.rev; dirty = false; conflict = false; render(); bar(); status("Loaded the newest version", "ok"); }
      });
    });
    toast.appendChild(keep);
    toast.appendChild(load);
    toast.hidden = false;
    clearTimeout(say.t);
  }
  window.addEventListener("beforeunload", function (e) {
    if (dirty || saving) { e.preventDefault(); e.returnValue = ""; }
  });

  /* ---------- edit mode ---------- */
  function setEditing(v) {
    if (v && !unlocked) return;
    if (v === editing) return;
    if (v) {
      var cbar = document.querySelector("#cm-bar:not([hidden]) button");
      if (cbar) cbar.click();
    } else {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      if (dirty) save();
      closePanel();
    }
    editing = v;
    document.documentElement.classList.toggle("editing", v);
    ui.hidden = !v;
    pill.hidden = v || !unlocked;
    render();
    bar();
    if (v && !dirty) status(rev ? "Saved" : "Not saved yet", rev ? "ok" : "");
  }
  function lock() {
    unlocked = false;
    store(KEY_STORE, null);
    pill.hidden = true;
  }
  function unlock(k) {
    return fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "check", key: k }) })
      .then(function (r) {
        if (r.ok) { key = k; unlocked = true; store(KEY_STORE, k); pill.hidden = editing; return true; }
        if (r.status === 403) { lock(); say("That edit link isn\u2019t valid."); }
        return false;
      }).catch(function () { return false; });
  }
  pill.addEventListener("click", function () { setEditing(true); });

  function doUndo() {
    if (!undo.length) return;
    redo.push(snapshot());
    model = JSON.parse(undo.pop());
    render();
    queueSave();
    bar();
  }
  function doRedo() {
    if (!redo.length) return;
    undo.push(snapshot());
    model = JSON.parse(redo.pop());
    render();
    queueSave();
    bar();
  }
  ui.addEventListener("click", function (e) {
    var b = e.target.closest("[data-bar]");
    if (!b) return;
    var a = b.getAttribute("data-bar");
    if (a === "undo") doUndo();
    else if (a === "redo") doRedo();
    else if (a === "history") showHistory();
    else if (a === "done") setEditing(false);
  });

  /* Typing: keep the model in step, refresh the numbers around it, save a moment later. */
  function apply(el) {
    var f = el.getAttribute("data-f");
    var raw = el.innerText;
    var v = oneLine(raw);
    if (!v && el.innerHTML) el.innerHTML = "";
    var art = el.closest("[data-shot]"), sec = el.closest("[data-sec]");
    if (art) {
      var s = find(art.getAttribute("data-shot"));
      if (!s) return;
      if (f === "dur") {
        var d = parseFloat(v.replace(/[^\d.]/g, ""));
        if (d > 0 && d < 600) s.sh.dur = Math.round(d * 100) / 100;
      } else if (f === "passage") {
        var p = parseInt(v, 10);
        s.sh.passage = p > 0 && p < 1000 ? p : 0;
      } else if (f === "start") {
        var t = parseTime(v), L = layout(), me = L.shots.filter(function (x) { return x.sh === s.sh; })[0];
        if (!isNaN(t) && me) s.sh.voAt = Math.max(0, Math.round((t - me["in"]) * 100) / 100);
      } else if (f === "vo") {
        s.sh.vo = v;
        keepRate(s.sh);
      } else {
        s.sh[f] = v;
      }
    } else if (sec && f === "secname") {
      var g = secById(sec.getAttribute("data-sec"));
      if (g) g.sec.name = v;
    } else if (f) {
      model[f] = v;
    }
    refresh();
    if (before !== null && snapshot() !== before) { dirty = true; queueSave(); }
  }
  /* A passage keeps its speaking rate, so a longer line runs longer. New passages use the default rate. */
  function keepRate(sh) {
    var p = String(sh.passage || 0);
    if (!model.passages) model.passages = {};
    if (!model.passages[p]) model.passages[p] = { rate: DEFAULT_RATE };
  }

  app.addEventListener("focusin", function (e) {
    if (!editing || !e.target.closest("[data-f]")) return;
    before = snapshot();
  });
  app.addEventListener("input", function (e) {
    var el = e.target.closest("[data-f]");
    if (editing && el) apply(el);
  });
  app.addEventListener("focusout", function (e) {
    var el = e.target.closest("[data-f]");
    if (!editing || !el) return;
    apply(el);
    var f = el.getAttribute("data-f");
    if (f === "dur" || f === "passage" || f === "start") refresh();
    var s = el.closest("[data-shot]");
    if (f === "dur" && s) { var x = find(s.getAttribute("data-shot")); if (x) el.textContent = num(x.sh.dur) + "s"; }
    if (f === "passage" && s) { var y = find(s.getAttribute("data-shot")); if (y) el.textContent = y.sh.passage || ""; }
    if (before !== null && snapshot() !== before) {
      undo.push(before);
      if (undo.length > 150) undo.shift();
      redo = [];
      bar();
    }
    before = null;
  });
  app.addEventListener("keydown", function (e) {
    var el = e.target.closest && e.target.closest("[data-f]");
    if (!editing || !el) return;
    if (e.key === "Enter") { e.preventDefault(); el.blur(); }
    if (e.key === "Escape") { e.preventDefault(); el.blur(); }
  });
  app.addEventListener("paste", function (e) {
    var el = e.target.closest && e.target.closest("[data-f]");
    if (!editing || !el || CE === "plaintext-only") return;
    e.preventDefault();
    var text = (e.clipboardData || window.clipboardData).getData("text");
    document.execCommand("insertText", false, oneLine(text));
  });

  /* Buttons on shots and sections. */
  app.addEventListener("click", function (e) {
    var sw = e.target.closest("#v-board, #v-script");
    if (sw) { view = sw.id === "v-script" ? "script" : "board"; document.body.classList.toggle("script", view === "script"); app.querySelector("#v-board").setAttribute("aria-pressed", view === "board"); app.querySelector("#v-script").setAttribute("aria-pressed", view === "script"); return; }
    if (!editing) return;
    var b = e.target.closest("[data-act]");
    if (!b) return;
    var act = b.getAttribute("data-act");
    var art = b.closest("[data-shot]"), secEl = b.closest("[data-sec]");
    var id = art && art.getAttribute("data-shot");
    var g = secEl && secById(secEl.getAttribute("data-sec"));
    if (act === "up" || act === "down") change(function () { step(id, act === "up" ? -1 : 1); }, { focus: id });
    else if (act === "dup") {
      var copy;
      change(function () { var f = find(id); copy = clone(f.sh); copy.id = uid("s"); f.sec.shots.splice(f.i + 1, 0, copy); });
      reveal(copy.id);
    } else if (act === "add" || act === "add-end") {
      var fresh;
      change(function () {
        if (act === "add") { var f = find(id); fresh = newShot(f.sh); f.sec.shots.splice(f.i + 1, 0, fresh); }
        else { var last = g.sec.shots[g.sec.shots.length - 1]; fresh = newShot(last); g.sec.shots.push(fresh); }
      });
      reveal(fresh.id);
      var n = document.querySelector("#s-" + fresh.id + ' [data-f="name"]');
      if (n) { n.focus(); selectAll(n); }
    } else if (act === "del") {
      var f0 = find(id);
      change(function () { var f = find(id); f.sec.shots.splice(f.i, 1); });
      say("Deleted \u201c" + (f0 ? f0.sh.name : "shot") + ".\u201d", true);
    } else if (act === "frames") {
      pickFrames(id);
    } else if (act === "sec-up" || act === "sec-down") {
      change(function () {
        var i = g.si, j = act === "sec-up" ? i - 1 : i + 1;
        if (j < 0 || j >= model.sections.length) return;
        var t = model.sections[i]; model.sections[i] = model.sections[j]; model.sections[j] = t;
      });
      var el = document.getElementById("sec-" + g.sec.id);
      if (el) el.scrollIntoView({ block: "start" });
    } else if (act === "sec-add" || act === "sec-first") {
      var ns = { id: uid("k"), name: "New section", shots: [] };
      change(function () { model.sections.splice(g ? g.si + 1 : 0, 0, ns); });
      var sn = document.querySelector("#sec-" + ns.id + ' [data-f="secname"]');
      if (sn) { sn.scrollIntoView({ block: "center" }); sn.focus(); selectAll(sn); }
    } else if (act === "sec-del") {
      var count = g.sec.shots.length;
      change(function () { model.sections.splice(g.si, 1); });
      say("Deleted the section \u201c" + g.sec.name + "\u201d" + (count ? " and its " + count + " shot" + (count === 1 ? "" : "s") : "") + ".", true);
    }
  });
  function selectAll(el) {
    var r = document.createRange();
    r.selectNodeContents(el);
    var s = window.getSelection();
    s.removeAllRanges();
    s.addRange(r);
  }

  /* Drag a shot by its handle; drop it before or after another shot, or into an empty section. */
  var dragId = null, mark = null;
  function clearMark() { if (mark) { mark.classList.remove("drop-before", "drop-after", "drop-into"); mark = null; } }
  app.addEventListener("dragstart", function (e) {
    var h = e.target.closest && e.target.closest(".ed-drag");
    if (!editing || !h) { if (editing && !h && e.target.closest && e.target.closest(".shot")) e.preventDefault(); return; }
    var art = h.closest("[data-shot]");
    dragId = art.getAttribute("data-shot");
    e.dataTransfer.effectAllowed = "move";
    try { e.dataTransfer.setData("text/plain", dragId); } catch (x) {}
    var head = art.querySelector("header") || art;
    try { e.dataTransfer.setDragImage(head, 20, 20); } catch (x) {}
    setTimeout(function () { art.classList.add("ed-dragging"); }, 0);
  });
  /* Anywhere over a section counts: the drop goes before the first shot whose middle is below the pointer. */
  function target(e) {
    var grp = e.target.closest && e.target.closest("[data-sec]");
    if (!grp) return null;
    var list = Array.prototype.filter.call(grp.querySelectorAll("[data-shot]"), function (a) { return a.getAttribute("data-shot") !== dragId; });
    if (!list.length) return { el: grp.querySelector(".shots"), where: "into", sec: grp };
    for (var i = 0; i < list.length; i++) {
      var r = list[i].getBoundingClientRect();
      if (e.clientY < r.top + r.height / 2) return { el: list[i], where: "before" };
    }
    return { el: list[list.length - 1], where: "after" };
  }
  app.addEventListener("dragover", function (e) {
    if (!dragId) return;
    var t = target(e);
    if (!t) { clearMark(); return; }
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (mark !== t.el) clearMark();
    mark = t.el;
    mark.classList.remove("drop-before", "drop-after", "drop-into");
    mark.classList.add("drop-" + t.where);
  });
  app.addEventListener("drop", function (e) {
    if (!dragId) return;
    var t = target(e);
    e.preventDefault();
    var id = dragId;
    clearMark();
    dragId = null;
    if (!t) return;
    change(function () {
      if (t.where === "into") {
        var g = secById(t.sec.getAttribute("data-sec"));
        moveShot(id, g.sec, g.sec.shots.length);
      } else {
        var f = find(t.el.getAttribute("data-shot"));
        moveShot(id, f.sec, f.i + (t.where === "after" ? 1 : 0));
      }
    }, { focus: id });
  });
  app.addEventListener("dragend", function () {
    clearMark();
    dragId = null;
    var d = app.querySelector(".ed-dragging");
    if (d) d.classList.remove("ed-dragging");
  });

  /* Frame picker: choose up to three frames, in order. */
  function pickFrames(id) {
    var f = find(id);
    if (!f) return;
    closePanel();
    var chosen = (f.sh.frames || []).slice();
    panel = document.createElement("div");
    panel.className = "ed-panel ed-frames";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Pick frames");
    function draw() {
      var h = '<p class="ed-ph">Frames for \u201c' + esc(f.sh.name) + '\u201d</p><p class="ed-muted">Pick up to three, in the order they should show. Frames come from the current cut.</p><div class="ed-grid">';
      FRAMES.forEach(function (name) {
        var i = chosen.indexOf(name);
        h += '<button type="button" data-frame="' + esc(name) + '" aria-pressed="' + (i >= 0) + '"><img src="frames/' + esc(name) + '.jpg" alt="" loading="lazy"><span>' + esc(name) + "</span>" + (i >= 0 ? "<b>" + (i + 1) + "</b>" : "") + "</button>";
      });
      h += '</div><div class="ed-row"><button type="button" data-fr="none">No frame</button><span></span><button type="button" data-fr="cancel">Cancel</button><button type="button" data-fr="ok" class="ed-primary">Use these</button></div>';
      panel.innerHTML = h;
    }
    draw();
    document.body.appendChild(panel);
    panel.addEventListener("click", function (e) {
      var b = e.target.closest("[data-frame]");
      if (b) {
        var n = b.getAttribute("data-frame"), i = chosen.indexOf(n);
        if (i >= 0) chosen.splice(i, 1); else if (chosen.length < 3) chosen.push(n); else { chosen.shift(); chosen.push(n); }
        var y = panel.querySelector(".ed-grid").scrollTop;
        draw();
        panel.querySelector(".ed-grid").scrollTop = y;
        return;
      }
      var a = e.target.closest("[data-fr]");
      if (!a) return;
      var w = a.getAttribute("data-fr");
      if (w === "none") chosen = [];
      if (w === "ok" || w === "none") change(function () { var x = find(id); if (x) x.sh.frames = chosen.slice(); });
      closePanel();
    });
  }

  /* Keyboard: E toggles editing, Ctrl/Cmd+Z undoes (outside a text field), Esc leaves panels. */
  document.addEventListener("keydown", function (e) {
    var t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (e.key === "Escape" && panel) { closePanel(); return; }
    if (typing) return;
    if ((e.key === "e" || e.key === "E") && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && unlocked && !document.documentElement.classList.contains("cmode")) {
      e.preventDefault();
      setEditing(!editing);
      return;
    }
    if (editing && (e.metaKey || e.ctrlKey) && (e.key === "z" || e.key === "Z")) {
      e.preventDefault();
      if (e.shiftKey) doRedo(); else doUndo();
    }
    if (editing && (e.metaKey || e.ctrlKey) && (e.key === "y" || e.key === "Y")) { e.preventDefault(); doRedo(); }
  });
  document.addEventListener("click", function (e) {
    if (!e.target.isConnected) return;
    if (panel && !panel.contains(e.target) && !e.target.closest("[data-bar='history'], [data-act='frames']")) closePanel();
  });

  /* ---------- start ---------- */
  var params = new URLSearchParams(location.search);
  var fromUrl = params.get("edit");
  if (fromUrl) {
    params.delete("edit");
    var q = params.toString();
    history_replace(location.pathname + (q ? "?" + q : "") + location.hash);
  }
  function history_replace(u) { try { window.history.replaceState(null, "", u); } catch (e) {} }

  var saved = fetch(API + "?doc=" + DOC, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  var base = fetch("default.json", { cache: "no-cache" }).then(function (r) { return r.json(); });
  Promise.all([saved, base]).then(function (res) {
    defaults = res[1];
    var d = res[0];
    if (d && d.data && d.data.sections) { model = d.data; rev = d.rev; }
    else { model = clone(defaults); rev = null; }
    render(false);
    if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
    document.documentElement.classList.add("ready");
    var k = fromUrl || stored(KEY_STORE);
    if (k) unlock(k).then(function (ok) { if (ok && fromUrl) say("Editing is on for this browser. Press E or tap Edit."); });
  }).catch(function () {
    app.innerHTML = '<p class="ed-muted" style="padding:40px 0">The shot list didn\u2019t load. Refresh to try again.</p>';
  });
})();
