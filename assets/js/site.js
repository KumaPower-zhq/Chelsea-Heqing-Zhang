(function () {
  var doc = document.documentElement;
  var LANG_KEY = "kp-lang";
  var store = {
    get: function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { sessionStorage.setItem(k, v); } catch (e) {} }
  };

  /* ---------------- Language: 简 / 繁 / 粵 / EN ---------------- */
  // 繁 converts the page with OpenCC. 粵 shows the Cantonese versions, and converts
  // whatever has none yet, with Hong Kong character forms.
  var scriptEl = document.querySelector('script[src*="site.js"]');
  var jsBase = scriptEl ? scriptEl.src.replace(/site\.js.*$/, "") : "";
  var converters = null;
  var converterLoading = null;
  var converted = null; // [[textNode, originalText], ...] while showing 繁 or 粵
  var titleEl = document.querySelector("title");
  var titleZh = titleEl ? titleEl.textContent : document.title;
  var titleYue = titleEl ? titleEl.getAttribute("data-yue-title") : "";
  var titleEn = titleEl ? titleEl.getAttribute("data-en") : "";

  function currentLang() { return doc.getAttribute("data-lang") || "zh-Hans"; }
  function reveal() { doc.classList.remove("t-pending"); }

  function loadConverter() {
    if (converters) return Promise.resolve(converters);
    if (converterLoading) return converterLoading;
    converterLoading = new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = jsBase + "opencc-cn2t.js";
      s.onload = function () {
        try {
          var hk = window.OpenCC.Converter({ from: "cn", to: "hk" });
          var usual = { "説": "說", "羣": "群", "牀": "床", "温": "溫", "啓": "啟", "衞": "衛", "嫺": "嫻" };
          converters = {
            "zh-Hant": window.OpenCC.Converter({ from: "cn", to: "tw" }),
            "yue": function (text) { return hk(text).replace(/[説羣牀温啓衞嫺]/g, function (c) { return usual[c]; }); }
          };
          resolve(converters);
        } catch (e) { reject(e); }
      };
      s.onerror = reject;
      document.head.appendChild(s);
    });
    return converterLoading;
  }

  function skip(el) {
    return el.closest('script, style, textarea, [data-show="en"], [data-show="yue"], [data-no-convert]');
  }

  function toTraditional(lang) {
    return loadConverter().then(function (all) {
      if (currentLang() !== lang || converted) return;
      var conv = all[lang];
      converted = [];
      var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var node;
      while ((node = walker.nextNode())) {
        var text = node.nodeValue;
        if (!text || !/[\u3400-\u9fff]/.test(text)) continue;
        if (!node.parentElement || skip(node.parentElement)) continue;
        var out = conv(text);
        if (out !== text) {
          converted.push([node, text]);
          node.nodeValue = out;
        }
      }
    });
  }

  function toSimplified() {
    if (!converted) return;
    for (var i = 0; i < converted.length; i++) converted[i][0].nodeValue = converted[i][1];
    converted = null;
  }

  function setTitle(lang) {
    if (lang === "en" && titleEn) document.title = titleEn;
    else if (lang === "yue" && titleYue) document.title = titleYue;
    else if (converters && converters[lang]) document.title = converters[lang](titleZh);
    else document.title = titleZh;
  }

  function applyLang(lang, remember) {
    doc.setAttribute("data-lang", lang);
    doc.setAttribute("lang", lang === "yue" ? "zh-HK" : lang);
    if (remember) { try { localStorage.setItem(LANG_KEY, lang); } catch (e) {} }
    var buttons = document.querySelectorAll("[data-set-lang]");
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].setAttribute("aria-pressed", buttons[i].getAttribute("data-set-lang") === lang ? "true" : "false");
    }
    toSimplified();
    if (lang === "zh-Hant" || lang === "yue") {
      toTraditional(lang).then(function () { setTitle(lang); }, function () {}).then(reveal, reveal);
    } else {
      setTitle(lang);
      reveal();
    }
  }

  setTimeout(reveal, 3000);
  applyLang(currentLang(), false);

  var langButtons = document.querySelectorAll("[data-set-lang]");
  for (var b = 0; b < langButtons.length; b++) {
    langButtons[b].addEventListener("click", function () {
      var lang = this.getAttribute("data-set-lang");
      if (lang !== currentLang()) applyLang(lang, true);
    });
  }

  /* ---------------- Click to copy (WeChat etc.) ---------------- */
  function copyText(text, done) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "absolute";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try { if (document.execCommand("copy")) done(); } catch (e) {}
    document.body.removeChild(ta);
  }
  var copyButtons = document.querySelectorAll("button.copy");
  for (var c = 0; c < copyButtons.length; c++) {
    copyButtons[c].addEventListener("click", function () {
      var btn = this;
      copyText(btn.getAttribute("data-copy"), function () {
        btn.classList.add("copied");
        setTimeout(function () { btn.classList.remove("copied"); }, 1800);
      });
    });
  }

  /* ---------------- "Back" returns to where you were ---------------- */
  var siteLink = document.querySelector(".site-name");
  var homePath = siteLink ? new URL(siteLink.href, location.href).pathname : "/";
  var backLinks = document.querySelectorAll("[data-back]");
  for (var k = 0; k < backLinks.length; k++) {
    backLinks[k].addEventListener("click", function (e) {
      try {
        if (!document.referrer || history.length < 2) return;
        var ref = new URL(document.referrer);
        var listPath = new URL(this.href, location.href).pathname;
        if (ref.origin === location.origin && (ref.pathname === listPath || ref.pathname === homePath)) {
          e.preventDefault();
          history.back();
        }
      } catch (err) {}
    });
  }

  /* ---------------- Home: open and close the language note ---------------- */
  var noteToggle = document.querySelector(".lang-note-toggle");
  if (noteToggle) {
    noteToggle.addEventListener("click", function () {
      var open = noteToggle.getAttribute("aria-expanded") !== "true";
      noteToggle.setAttribute("aria-expanded", String(open));
      document.getElementById("lang-note-full").hidden = !open;
    });
  }

  /* ---------------- Notes: full-screen photo viewer ---------------- */
  // Swipe on a phone, arrows or arrow keys on a computer. Pinch, double-tap, click or
  // the magnifier zooms in, then drag to look around. While it is open there is
  // one extra history entry, so the phone's Back gesture closes it.
  function setUpViewer(links) {
    var en = currentLang() === "en";
    var total = links.length;
    var cur = 0;
    var goal = null; // the photo an arrow is currently scrolling to
    var slides = [];
    var dialog = document.createElement("dialog");
    var track = document.createElement("div");
    var count = document.createElement("div");
    dialog.className = "viewer";
    dialog.setAttribute("aria-label", en ? "Photos" : "照片");
    track.className = "viewer-track";
    count.className = "viewer-count";
    count.setAttribute("aria-live", "polite");

    for (var i = 0; i < total; i++) {
      var slide = document.createElement("div");
      slide.className = "viewer-slide";
      var picture = slide.appendChild(document.createElement("img"));
      picture.alt = "";
      picture.draggable = false;
      track.appendChild(slide);
      slides.push(slide);
    }
    function button(cls, label, path, onClick) {
      var el = document.createElement("button");
      el.type = "button";
      el.className = cls;
      el.setAttribute("aria-label", label);
      el.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
      el.addEventListener("click", onClick);
      return el;
    }
    var closeBtn = button("viewer-close", en ? "Close" : "关闭", "M6 6l12 12M18 6L6 18", leave);
    var prevBtn = button("viewer-prev", en ? "Previous photo" : "上一张", "M15 5l-7 7 7 7", function () { go(cur - 1, true); });
    var nextBtn = button("viewer-next", en ? "Next photo" : "下一张", "M9 5l7 7-7 7", function () { go(cur + 1, true); });
    var zoomBtn = button("viewer-zoom", en ? "Zoom" : "放大 / 缩小", "M16 16l5 5M7.5 10.5h6", function () {
      toggleZoom(track.clientWidth / 2, track.clientHeight / 2);
    });
    zoomBtn.firstChild.insertAdjacentHTML("beforeend", '<circle cx="10.5" cy="10.5" r="7"/><path class="plus" d="M10.5 7.5v6"/>');
    dialog.appendChild(track);
    dialog.appendChild(count);
    dialog.appendChild(zoomBtn);
    dialog.appendChild(closeBtn);
    if (total > 1) { dialog.appendChild(prevBtn); dialog.appendChild(nextBtn); }
    document.body.appendChild(dialog);

    function inHistory() { return !!(history.state && history.state.kpPhoto); }
    function load(n) {
      var img = slides[n] && slides[n].firstChild;
      if (img && !img.src) img.src = links[n].href;
    }
    function mark(n) {
      unzoom();
      cur = n;
      load(n); load(n + 1); load(n - 1);
      count.textContent = total > 1 ? n + 1 + " / " + total : "";
      prevBtn.disabled = n === 0;
      nextBtn.disabled = n === total - 1;
    }
    function go(n, smooth) {
      if (n < 0 || n >= total) return;
      mark(n);
      if (smooth && window.matchMedia("(prefers-reduced-motion: reduce)").matches) smooth = false;
      goal = smooth ? n : null;
      track.scrollTo({ left: n * track.clientWidth, behavior: smooth ? "smooth" : "auto" });
    }
    function show(n) {
      if (!dialog.open) dialog.showModal();
      doc.classList.add("viewer-open");
      go(n, false);
    }
    function hide() {
      unzoom();
      if (dialog.open) dialog.close();
      doc.classList.remove("viewer-open");
    }
    function leave() {
      if (inHistory()) history.back(); // popstate then hides it
      else hide();
    }

    /* Zoom. z is how far the current photo is enlarged and moved from its normal place. */
    var MAX_ZOOM = 5;
    var TAP_ZOOM = 2.5;
    var TOP_BAR = 60; // the top of a tall photo can be pulled down clear of the buttons
    var z = { s: 1, x: 0, y: 0 };

    function paint(animate) {
      var img = slides[cur].firstChild;
      var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      img.style.transition = animate && !still ? "transform 0.2s ease-out" : "none";
      img.style.transform = z.s > 1 ? "translate(" + z.x + "px," + z.y + "px) scale(" + z.s + ")" : "";
      dialog.classList.toggle("is-zoomed", z.s > 1);
    }
    function unzoom(animate) {
      if (z.s === 1) return;
      z = { s: 1, x: 0, y: 0 };
      paint(animate);
    }
    function centre() { // of the photo at normal size, measured from the screen's top left
      var img = slides[cur].firstChild;
      return {
        x: img.offsetLeft - slides[cur].offsetLeft + img.offsetWidth / 2,
        y: img.offsetTop - slides[cur].offsetTop + img.offsetHeight / 2
      };
    }
    function keepIn(offset, size, view, mid, before) {
      if (size <= view - before) return 0;
      return Math.max(view - size / 2 - mid, Math.min(size / 2 - mid + before, offset));
    }
    function moveTo(x, y) {
      var img = slides[cur].firstChild;
      var c = centre();
      z.x = keepIn(x, img.offsetWidth * z.s, track.clientWidth, c.x, 0);
      z.y = keepIn(y, img.offsetHeight * z.s, track.clientHeight, c.y, TOP_BAR);
    }
    // Enlarge to s, keeping whatever is under the point (px, py) where it is.
    function zoomTo(s, px, py, animate, from) {
      from = from || z;
      s = Math.min(MAX_ZOOM, s);
      if (s <= 1) { unzoom(animate); return; }
      if (z.s === 1) { goal = null; track.scrollLeft = cur * track.clientWidth; }
      var c = centre();
      var x = px - c.x - (px - c.x - from.x) * (s / from.s);
      var y = py - c.y - (py - c.y - from.y) * (s / from.s);
      z = { s: s, x: x, y: y };
      moveTo(x, y);
      paint(animate);
    }
    function toggleZoom(px, py) {
      if (z.s > 1) unzoom(true);
      else zoomTo(TAP_ZOOM, px, py, true);
    }

    // Fingers
    var pinch = null;
    var drag = null;
    var tap = null;
    var lastTap = null;
    var lastTouch = 0;
    function spread(t) { return Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1; }
    function startDrag(x, y) { drag = z.s > 1 ? { px: x, py: y, x: z.x, y: z.y, over: 0, moved: false } : null; }
    function dragTo(x, y) {
      var wanted = drag.x + x - drag.px;
      if (Math.abs(x - drag.px) + Math.abs(y - drag.py) > 6) drag.moved = true;
      moveTo(wanted, drag.y + y - drag.py);
      drag.over = wanted - z.x; // pulled past the photo's edge by this much
      paint(false);
    }
    function endDrag() {
      var over = drag ? drag.over : 0;
      drag = null;
      if (Math.abs(over) > 80) go(cur + (over < 0 ? 1 : -1), true);
    }
    track.addEventListener("touchstart", function (e) {
      var t = e.touches;
      lastTouch = Date.now();
      if (t.length === 2) {
        e.preventDefault();
        tap = drag = null;
        pinch = {
          d: spread(t), s: z.s, x: z.x, y: z.y,
          px: (t[0].clientX + t[1].clientX) / 2, py: (t[0].clientY + t[1].clientY) / 2
        };
      } else if (t.length === 1) {
        tap = { x: t[0].clientX, y: t[0].clientY, at: Date.now(), img: e.target.tagName === "IMG" };
        startDrag(t[0].clientX, t[0].clientY);
      }
    }, { passive: false });
    track.addEventListener("touchmove", function (e) {
      var t = e.touches;
      if (tap && Math.hypot(t[0].clientX - tap.x, t[0].clientY - tap.y) > 10) tap = null;
      if (pinch && t.length === 2) {
        if (e.cancelable) e.preventDefault();
        zoomTo(pinch.s * spread(t) / pinch.d, pinch.px, pinch.py, false, pinch);
        if (z.s > 1) {
          moveTo(z.x + (t[0].clientX + t[1].clientX) / 2 - pinch.px, z.y + (t[0].clientY + t[1].clientY) / 2 - pinch.py);
          paint(false);
        }
      } else if (drag) {
        if (e.cancelable) e.preventDefault();
        dragTo(t[0].clientX, t[0].clientY);
      }
    }, { passive: false });
    function touchDone(e) {
      lastTouch = Date.now();
      if (pinch) {
        if (e.touches.length < 2) pinch = null;
        if (z.s < 1.1) unzoom(true);
        if (e.touches.length === 1) startDrag(e.touches[0].clientX, e.touches[0].clientY);
        return;
      }
      endDrag();
      if (e.type === "touchend" && tap && tap.img && Date.now() - tap.at < 300) {
        if (lastTap && tap.at - lastTap.at < 350 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40) {
          e.preventDefault();
          toggleZoom(tap.x, tap.y);
          lastTap = null;
        } else lastTap = tap;
      } else lastTap = null;
      tap = null;
    }
    track.addEventListener("touchend", touchDone);
    track.addEventListener("touchcancel", touchDone);

    // Mouse and trackpad
    var wasDragged = false;
    track.addEventListener("mousedown", function (e) {
      wasDragged = false;
      if (e.button === 0 && e.target.tagName === "IMG" && Date.now() - lastTouch > 800) startDrag(e.clientX, e.clientY);
    });
    window.addEventListener("mousemove", function (e) { if (drag && !pinch && Date.now() - lastTouch > 800) dragTo(e.clientX, e.clientY); });
    window.addEventListener("mouseup", function () {
      if (!drag || Date.now() - lastTouch < 800) return;
      wasDragged = drag.moved;
      endDrag();
    });
    track.addEventListener("wheel", function (e) {
      goal = null;
      if (e.ctrlKey) { // pinching on a trackpad
        e.preventDefault();
        zoomTo(z.s * Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY, false);
      } else if (z.s > 1) {
        e.preventDefault();
        moveTo(z.x - e.deltaX, z.y - e.deltaY);
        paint(false);
      }
    }, { passive: false });
    var gestureFrom = null; // Safari reports trackpad pinches this way
    dialog.addEventListener("gesturestart", function (e) { e.preventDefault(); gestureFrom = { s: z.s, x: z.x, y: z.y }; });
    dialog.addEventListener("gesturechange", function (e) {
      e.preventDefault();
      if (gestureFrom && Date.now() - lastTouch > 800) zoomTo(gestureFrom.s * e.scale, e.clientX, e.clientY, false, gestureFrom);
    });

    Array.prototype.forEach.call(links, function (link, n) {
      link.addEventListener("click", function (e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        history.pushState({ kpPhoto: true }, "");
        show(n);
      });
    });
    track.addEventListener("scroll", function () {
      var w = track.clientWidth;
      if (!w || !dialog.open) return;
      if (goal !== null) {
        if (Math.abs(track.scrollLeft - goal * w) < 2) goal = null;
        return;
      }
      var n = Math.max(0, Math.min(total - 1, Math.round(track.scrollLeft / w)));
      if (n !== cur) mark(n);
    }, { passive: true });
    ["pointerdown", "touchstart"].forEach(function (type) {
      track.addEventListener(type, function () { goal = null; }, { passive: true });
    });
    track.addEventListener("click", function (e) {
      if (wasDragged) { wasDragged = false; return; }
      if (e.target.tagName !== "IMG") leave();
      else if (Date.now() - lastTouch > 800) toggleZoom(e.clientX, e.clientY);
    });
    document.addEventListener("keydown", function (e) {
      if (dialog.open && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
        e.preventDefault();
        go(cur + (e.key === "ArrowRight" ? 1 : -1), true);
      } else if (dialog.open && !e.ctrlKey && !e.metaKey && (e.key === "+" || e.key === "=" || e.key === "-")) {
        zoomTo(z.s * (e.key === "-" ? 1 / 1.5 : 1.5), track.clientWidth / 2, track.clientHeight / 2, true);
      }
    });
    dialog.addEventListener("cancel", function (e) { e.preventDefault(); leave(); });
    dialog.addEventListener("close", function () {
      doc.classList.remove("viewer-open");
      if (inHistory()) history.back();
    });
    window.addEventListener("resize", function () { if (dialog.open) go(cur, false); });
    window.addEventListener("popstate", function () { if (inHistory()) show(cur); else hide(); });
    if (inHistory()) show(0); // the page was reloaded with a photo open
  }
  var photoLinks = document.querySelectorAll(".note-photos a");
  if (photoLinks.length && window.HTMLDialogElement && HTMLDialogElement.prototype.showModal) setUpViewer(photoLinks);

  /* ---------------- Picture sizing (for the site's owner) ---------------- */
  // Opening any page with ?edit switches it on in this browser, ?edit=off switches it off.
  var EDIT_KEY = "kp-edit";
  var editParam = new URLSearchParams(location.search).get("edit");
  var editOn = false;
  try {
    if (editParam !== null) {
      if (editParam === "off") localStorage.removeItem(EDIT_KEY);
      else localStorage.setItem(EDIT_KEY, "1");
    }
    editOn = localStorage.getItem(EDIT_KEY) === "1";
  } catch (e) {}
  if (editParam !== null || (editOn && document.querySelector(".prose img"))) {
    var sizer = document.createElement("script");
    sizer.src = jsBase + "image-size.js";
    document.head.appendChild(sizer);
  }

  /* ---------------- Notes: show more ---------------- */
  var paged = document.querySelector("[data-paginate]");
  var moreBtn = document.querySelector("[data-show-more]");
  var shownKey = "kp-shown:" + location.pathname;
  function hiddenItems() { return paged ? paged.querySelectorAll(".is-extra") : []; }
  function showNext(count) {
    var items = hiddenItems();
    for (var i = 0; i < items.length && i < count; i++) items[i].classList.remove("is-extra");
    if (moreBtn && !hiddenItems().length) moreBtn.hidden = true;
    if (paged) store.set(shownKey, String(paged.querySelectorAll(".note-card:not(.is-extra)").length));
  }
  if (paged) {
    var step = parseInt(paged.getAttribute("data-paginate"), 10) || 20;
    var wasShown = parseInt(store.get(shownKey), 10) || 0;
    if (wasShown > step) showNext(wasShown - step);
    if (moreBtn) moreBtn.addEventListener("click", function () { showNext(step); });
  }

  /* ---------------- Lists remember their scroll position ---------------- */
  if (document.body.hasAttribute("data-list")) {
    var scrollKey = "kp-scroll:" + location.pathname;
    var nav = (performance.getEntriesByType && performance.getEntriesByType("navigation")[0]) || {};
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.addEventListener("pagehide", function () { store.set(scrollKey, String(window.scrollY)); });

    var restore = function () {};
    if (location.hash.length > 1) {
      var target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
      if (target) {
        if (target.classList.contains("is-extra") && paged) {
          var all = paged.querySelectorAll(".note-card");
          var idx = Array.prototype.indexOf.call(all, target);
          showNext(idx + 1);
        }
        restore = function () { target.scrollIntoView({ block: "center" }); };
        target.classList.add("is-flash");
      }
    } else if (nav.type === "back_forward") {
      var y = parseFloat(store.get(scrollKey));
      if (y > 0) restore = function () { window.scrollTo(0, y); };
    }
    var userMoved = false;
    var markMoved = function () { userMoved = true; };
    window.addEventListener("wheel", markMoved, { passive: true });
    window.addEventListener("touchstart", markMoved, { passive: true });
    window.addEventListener("keydown", markMoved);
    restore();
    window.addEventListener("load", function () { if (!userMoved) restore(); });
  }
})();
