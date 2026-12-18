/* Review comments for the explainer shot list. Copied from the landing page (src/index.template.html):
   press C or tap the Comment pill, then click anything to leave a note. Threads are saved by
   /api/comments with this page's path, and only this page's threads show here. Stays hidden unless
   /api/comments says commenting is on. */
(function () {
  if (window.claude && typeof window.claude.use === "function") return;
  if (!/^https?:$/.test(location.protocol) || !window.fetch) return;
  var API = "/api/comments";
  function norm(p) { p = String(p || "/").replace(/index\.html$/, ""); return p.charAt(p.length - 1) === "/" ? p : p + "/"; }
  var PAGE = norm(location.pathname);
  var hint = document.getElementById("cm-hint");
  var bar = document.getElementById("cm-bar");
  var outline = document.getElementById("cm-outline");
  var toast = document.getElementById("cm-toast");
  var done = bar.querySelector("button");
  var PICK = "h1,h2,h3,p,dt,dd,li,img,button,a,.num,.tc,.dur,.seg,.bar,.chips > *,.facts > *";
  var OWN = "#cm-hint,#cm-bar,#cm-outline,#cm-toast,.wc-layer,.wc-pop,.wc-list";
  var threads = [], on = false, last = null, pop = null, list = null, ready = false, raf = 0;

  var layer = document.createElement("div");
  layer.className = "wc-layer";
  layer.hidden = true;
  document.body.appendChild(layer);
  var badge = document.createElement("b");
  badge.className = "wc-badge";
  badge.hidden = true;
  hint.appendChild(badge);
  var count = document.createElement("button");
  count.type = "button";
  count.className = "wc-count";
  bar.insertBefore(count, done);

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function say(msg) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(say.t);
    say.t = setTimeout(function () { toast.hidden = true; }, 3600);
  }
  function getName() { try { return localStorage.getItem("dm-review-name") || ""; } catch (e) { return ""; } }
  function setName(v) { try { localStorage.setItem("dm-review-name", v); } catch (e) {} }
  function ago(t) {
    var s = (Date.now() - t) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + "m ago";
    if (s < 86400) return Math.floor(s / 3600) + "h ago";
    return new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }
  function typing(e) {
    var t = e.target;
    return t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  }
  function pick(node) {
    if (!(node instanceof Element) || node.closest(OWN)) return null;
    return node.closest(PICK) || node;
  }
  function pathFor(node) {
    var parts = [];
    while (node && node.nodeType === 1 && node !== document.body && node !== document.documentElement) {
      if (node.id && /^[A-Za-z][\w-]*$/.test(node.id)) { parts.unshift("#" + node.id); return parts.join(" > "); }
      var i = 1, s = node;
      while ((s = s.previousElementSibling)) if (s.tagName === node.tagName) i++;
      parts.unshift(node.tagName.toLowerCase() + ":nth-of-type(" + i + ")");
      node = node.parentElement;
    }
    parts.unshift("body");
    return parts.join(" > ");
  }
  function labelFor(node) {
    var t = node.getAttribute("aria-label") || node.getAttribute("alt") || node.textContent || "";
    t = t.replace(/\s+/g, " ").trim();
    t = (t.length > 80 ? t.slice(0, 79) + "…" : t) || node.tagName.toLowerCase();
    var shot = node.closest(".shot"), num = shot && shot.querySelector(".num");
    return num && node !== num ? "Shot " + num.textContent.trim() + ": " + t : t;
  }
  function find(t) {
    try { return document.querySelector(t.anchor.path); } catch (e) { return null; }
  }
  function api(body) {
    return fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) throw j; return j; }); });
  }

  function counts() {
    var n = threads.length;
    badge.textContent = n;
    badge.hidden = !n;
    count.textContent = n === 1 ? "1 comment" : n + " comments";
  }
  function place() {
    raf = 0;
    if (!on) return;
    var vw = window.innerWidth, vh = window.innerHeight;
    layer.querySelectorAll(".wc-pin").forEach(function (pin) {
      var t = threads[+pin.dataset.i];
      var node = t && find(t);
      var r = node && node.getBoundingClientRect();
      if (!r || (!r.width && !r.height)) { pin.hidden = true; return; }
      var x = r.left + r.width * t.anchor.fx, y = r.top + r.height * t.anchor.fy;
      pin.hidden = y < -40 || y > vh + 40 || x < -40 || x > vw + 40;
      pin.style.left = Math.round(x) + "px";
      pin.style.top = Math.round(y) + "px";
    });
  }
  function schedule() { if (on && !raf) raf = requestAnimationFrame(place); }
  function drawPins() {
    layer.textContent = "";
    threads.forEach(function (t, i) {
      var pin = el("button", "wc-pin", String(i + 1));
      pin.type = "button";
      pin.dataset.i = i;
      pin.setAttribute("aria-label", "Comment " + (i + 1) + " by " + t.comments[0].name);
      pin.setAttribute("aria-expanded", "false");
      pin.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();
        openThread(i, pin.getBoundingClientRect());
      });
      layer.appendChild(pin);
    });
    counts();
    place();
  }
  function load() {
    return fetch(API, { headers: { Accept: "application/json" }, cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || d.mode !== "on") return false;
        threads = (d.threads || []).filter(function (t) {
          return t && t.anchor && t.comments && t.comments.length && norm(t.anchor.page) === PAGE;
        });
        drawPins();
        return true;
      })
      .catch(function () { return false; });
  }

  function closePop() {
    if (!pop) return;
    pop.remove();
    pop = null;
    layer.querySelectorAll('.wc-pin[aria-expanded="true"]').forEach(function (p) { p.setAttribute("aria-expanded", "false"); });
  }
  function closeList() {
    if (!list) return;
    list.remove();
    list = null;
  }
  function position(box, x, y) {
    var w = box.offsetWidth, h = box.offsetHeight;
    var left = Math.min(Math.max(12, x + 12), window.innerWidth - w - 12);
    var top = y + 12 + h > window.innerHeight - 12 ? Math.max(12, y - h - 12) : y + 12;
    box.style.left = left + "px";
    box.style.top = top + "px";
  }
  function nameField(box) {
    var saved = getName();
    var input = el("input");
    input.type = "text";
    input.maxLength = 60;
    input.placeholder = "Your name";
    input.autocomplete = "name";
    input.setAttribute("aria-label", "Your name");
    if (saved) {
      input.value = saved;
      input.hidden = true;
      var as = el("p", "wc-as", "Commenting as " + saved + " · ");
      var change = el("button", null, "Change");
      change.type = "button";
      change.addEventListener("click", function () { as.remove(); input.hidden = false; input.focus(); });
      as.appendChild(change);
      box.appendChild(as);
    }
    return input;
  }
  function form(box, label, onSend) {
    var text = el("textarea");
    text.rows = 3;
    text.maxLength = 1000;
    text.placeholder = label === "Reply" ? "Reply" : "Add a comment";
    text.setAttribute("aria-label", text.placeholder);
    var name = nameField(box);
    var hp = el("input", "hp");
    hp.tabIndex = -1;
    hp.setAttribute("aria-hidden", "true");
    hp.autocomplete = "off";
    box.appendChild(text);
    box.appendChild(name);
    box.appendChild(hp);
    var row = el("div", "wc-actions");
    var send = el("button", "wc-btn wc-primary", label);
    send.type = "button";
    function go() {
      var v = text.value.trim();
      var who = name.value.trim();
      if (!v) { text.focus(); return; }
      if (!who) { name.hidden = false; name.focus(); say("Add your name so people know who commented."); return; }
      setName(who);
      send.disabled = true;
      onSend({ text: v, name: who, website: hp.value }).then(function () { send.disabled = false; }, function (err) {
        send.disabled = false;
        say(err && err.error === "rate_limited" ? "That's a lot of comments at once. Try again in a few minutes." : "That comment didn't save. Try again.");
      });
    }
    send.addEventListener("click", go);
    text.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); go(); } });
    return { row: row, send: send, text: text };
  }

  function openComposer(node, x, y) {
    closePop();
    closeList();
    var r = node.getBoundingClientRect();
    var anchor = {
      path: pathFor(node),
      fx: r.width ? (x - r.left) / r.width : 0.5,
      fy: r.height ? (y - r.top) / r.height : 0.5,
      label: labelFor(node),
      page: PAGE
    };
    pop = el("div", "wc-pop");
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "New comment");
    var head = el("div", "wc-head");
    head.appendChild(el("span", null, "On: " + anchor.label));
    var x1 = el("button", "wc-x", "×");
    x1.type = "button";
    x1.setAttribute("aria-label", "Close");
    x1.addEventListener("click", closePop);
    head.appendChild(x1);
    pop.appendChild(head);
    var f = form(pop, "Post", function (v) {
      return api({ action: "create", anchor: anchor, name: v.name, text: v.text, website: v.website }).then(function (res) {
        if (res.thread && res.comment) threads.push({ id: res.thread, anchor: res.anchor || anchor, comments: [res.comment] });
        closePop();
        drawPins();
        say("Comment posted.");
      });
    });
    var cancel = el("button", "wc-btn", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", closePop);
    f.row.appendChild(cancel);
    f.row.appendChild(f.send);
    pop.appendChild(f.row);
    document.body.appendChild(pop);
    position(pop, x, y);
    f.text.focus({ preventScroll: true });
  }

  function openThread(i, rect) {
    closePop();
    closeList();
    var t = threads[i];
    if (!t) return;
    var pin = layer.querySelector('.wc-pin[data-i="' + i + '"]');
    if (pin) pin.setAttribute("aria-expanded", "true");
    pop = el("div", "wc-pop");
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Comment " + (i + 1));
    var head = el("div", "wc-head");
    head.appendChild(el("span", null, "#" + (i + 1) + " · " + (t.anchor.label || "Comment")));
    var x1 = el("button", "wc-x", "×");
    x1.type = "button";
    x1.setAttribute("aria-label", "Close");
    x1.addEventListener("click", closePop);
    head.appendChild(x1);
    pop.appendChild(head);
    var msgs = el("div", "wc-msgs");
    function msg(c) {
      var m = el("div", "wc-msg");
      var top = el("div");
      top.appendChild(el("span", "wc-who", c.name));
      top.appendChild(el("span", "wc-when", ago(c.at)));
      m.appendChild(top);
      m.appendChild(el("div", "wc-body", c.text));
      msgs.appendChild(m);
    }
    t.comments.forEach(msg);
    pop.appendChild(msgs);
    var f = form(pop, "Reply", function (v) {
      return api({ action: "reply", thread: t.id, name: v.name, text: v.text, website: v.website }).then(function (res) {
        if (res.comment) { t.comments.push(res.comment); msg(res.comment); msgs.scrollTop = msgs.scrollHeight; }
        f.text.value = "";
      });
    });
    var resolve = el("button", "wc-btn wc-left", "Resolve");
    resolve.type = "button";
    resolve.addEventListener("click", function () {
      resolve.disabled = true;
      api({ action: "resolve", thread: t.id, name: getName() }).then(function () {
        threads.splice(threads.indexOf(t), 1);
        closePop();
        drawPins();
        say("Resolved.");
      }, function () { resolve.disabled = false; say("That didn't save. Try again."); });
    });
    f.row.appendChild(resolve);
    f.row.appendChild(f.send);
    pop.appendChild(f.row);
    document.body.appendChild(pop);
    position(pop, rect.right - 6, rect.top + 6);
    msgs.scrollTop = msgs.scrollHeight;
  }

  function openList() {
    closePop();
    if (list) { closeList(); return; }
    list = el("div", "wc-list");
    list.setAttribute("role", "dialog");
    list.setAttribute("aria-label", "All comments");
    if (!threads.length) list.appendChild(el("p", "wc-empty", "No open comments yet. Click anything on the page to leave one."));
    threads.forEach(function (t, i) {
      var b = el("button", "wc-item");
      b.type = "button";
      b.appendChild(el("b", null, String(i + 1)));
      var txt = el("div");
      var first = t.comments[0];
      txt.appendChild(el("strong", null, first.name + (t.comments.length > 1 ? " · " + (t.comments.length - 1) + (t.comments.length === 2 ? " reply" : " replies") : "")));
      txt.appendChild(el("span", null, first.text));
      if (!find(t)) txt.appendChild(el("span", null, "That part of the page has changed since."));
      b.appendChild(txt);
      b.addEventListener("click", function () {
        closeList();
        var node = find(t);
        if (node) node.scrollIntoView({ block: "center", behavior: "smooth" });
        setTimeout(function () {
          place();
          var pin = layer.querySelector('.wc-pin[data-i="' + i + '"]');
          var r = pin && !pin.hidden ? pin.getBoundingClientRect() : { right: window.innerWidth / 2, top: window.innerHeight / 3 };
          openThread(i, r);
        }, node ? 500 : 0);
      });
      list.appendChild(b);
    });
    document.body.appendChild(list);
  }

  function set(v) {
    on = v;
    document.documentElement.classList.toggle("cmode", v);
    bar.hidden = !v;
    layer.hidden = !v;
    hint.setAttribute("aria-pressed", v ? "true" : "false");
    if (v) { load().then(schedule); place(); }
    else { outline.hidden = true; last = null; closePop(); closeList(); }
  }

  load().then(function (ok) {
    if (!ok) return;
    ready = true;
    hint.hidden = false;
  });

  function editingNow() { return document.documentElement.classList.contains("editing"); }
  document.addEventListener("keydown", function (e) {
    if (!ready || editingNow()) return;
    if (e.key === "Escape") {
      if (pop) { closePop(); return; }
      if (list) { closeList(); return; }
      if (on) { set(false); return; }
    }
    if ((e.key === "c" || e.key === "C") && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !typing(e)) {
      e.preventDefault();
      set(!on);
    }
  });
  hint.addEventListener("click", function () { if (ready && !editingNow()) set(!on); });
  done.addEventListener("click", function () { set(false); });
  count.addEventListener("click", openList);

  document.addEventListener("mousemove", function (e) {
    if (!on || pop) return;
    var node = pick(e.target);
    if (node === last) return;
    last = node;
    if (!node) { outline.hidden = true; return; }
    var r = node.getBoundingClientRect();
    outline.style.top = r.top - 4 + "px";
    outline.style.left = r.left - 4 + "px";
    outline.style.width = r.width + 8 + "px";
    outline.style.height = r.height + 8 + "px";
    outline.hidden = false;
  }, { passive: true });
  window.addEventListener("scroll", function () { if (on) { last = null; outline.hidden = true; schedule(); } }, { passive: true });
  window.addEventListener("resize", schedule);
  document.addEventListener("toggle", schedule, true);

  // In comment mode a click comments; it doesn't follow links, open toggles or press buttons.
  function swallow(e) { if (on && pick(e.target)) { e.preventDefault(); e.stopPropagation(); } }
  ["pointerdown", "mousedown", "mouseup", "touchstart"].forEach(function (type) {
    document.addEventListener(type, swallow, { capture: true, passive: false });
  });
  document.addEventListener("click", function (e) {
    if (!on) return;
    var node = pick(e.target);
    if (!node) return;
    e.preventDefault();
    e.stopPropagation();
    if (pop) { closePop(); return; }
    closeList();
    outline.hidden = true;
    openComposer(node, e.clientX, e.clientY);
  }, true);
})();
