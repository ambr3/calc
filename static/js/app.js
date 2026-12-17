/*
 * Seclusa Calc — UI wiring.
 *
 * Math lives in calc.js. Preferences go through Store. Nothing here makes a
 * network request; connect-src 'none' would refuse one anyway.
 */

(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };

  var openSheetId = null;
  var manualApi = null;
  var manualMounted = false;
  var session = null;
  var calcMode = "simple";
  var lastPadMode = "simple";
  var convMode = false;
  var convState = null;
  var calcDirtyForConv = false;
  var convOpened = false;

  var CONV_DEFAULTS = {
    category: "length",
    from: "m",
    to: "ft",
    value: "1"
  };

  function normalizeMode(mode) {
    if (mode === "simple" || mode === "sci" || mode === "convert") return mode;
    return "simple";
  }

  var SHEET_TRIGGERS = {
    "sheet-theme": "btn-theme",
    "sheet-guide": "btn-guide"
  };

  function toast(message) {
    var node = $("toast");
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
    window.clearTimeout(toast.timer);
    toast.timer = window.setTimeout(function () { node.hidden = true; }, 2400);
  }

  function saveSession() {
    window.Store.setData({
      expression: session.expression,
      display: session.display,
      ans: session.ans,
      memory: session.memory,
      angleMode: session.angleMode,
      second: session.second,
      justEvaluated: session.justEvaluated,
      error: session.error
    });
  }

  function loadSession() {
    return window.Calc.normalizeSession(window.Store.getData());
  }

  function loadConvState() {
    var raw = window.Store && window.Store.getConvert ? window.Store.getConvert() : {};
    var norm = window.Convert
      ? window.Convert.normalizeState(raw, CONV_DEFAULTS)
      : { category: CONV_DEFAULTS.category, from: CONV_DEFAULTS.from, to: CONV_DEFAULTS.to, value: CONV_DEFAULTS.value };
    return {
      category: norm.category,
      from: norm.from,
      to: norm.to,
      value: norm.value,
      fresh: true
    };
  }

  function saveConvState() {
    if (!convState || !window.Store || !window.Store.setConvert) return;
    window.Store.setConvert({
      category: convState.category,
      from: convState.from,
      to: convState.to,
      value: convState.value
    });
  }

  function formatSeedForConv(num) {
    if (window.Calc && window.Calc.format) {
      var s = window.Calc.format(num);
      if (s && s !== "Error") return s;
    }
    return window.Convert.format(num);
  }

  function readCalcSeed() {
    if (!session || session.error) return null;
    if (session.justEvaluated && typeof session.ans === "number" && isFinite(session.ans)) {
      return session.ans;
    }
    var src = String(session.expression || "").replace(/=\s*$/, "").trim();
    if (!src || /\brand\b/i.test(src)) return null;
    var res = window.Calc.evaluate(src, { angleMode: session.angleMode, ans: session.ans });
    return res.ok && isFinite(res.value) ? res.value : null;
  }

  function currentConvResult() {
    var cat = window.Convert.categoryById(convState.category);
    var fromUnit = window.Convert.unitById(cat, convState.from);
    var toUnit = window.Convert.unitById(cat, convState.to);
    var parsed = window.Convert.parseInput(convState.value);
    var value = isFinite(parsed)
      ? window.Convert.convert(convState.category, parsed, convState.from, convState.to)
      : NaN;
    var formatted = isFinite(value) ? window.Convert.format(value) : "—";
    return {
      cat: cat,
      fromUnit: fromUnit,
      toUnit: toUnit,
      parsed: parsed,
      value: value,
      formatted: formatted
    };
  }

  function fillConvSelect(select, cat, selectedId) {
    if (!select || !cat) return;
    if (select.replaceChildren) select.replaceChildren();
    else while (select.firstChild) select.removeChild(select.firstChild);
    for (var i = 0; i < cat.units.length; i++) {
      var unit = cat.units[i];
      var opt = document.createElement("option");
      opt.value = unit.id;
      opt.textContent = unit.label;
      if (unit.id === selectedId) opt.selected = true;
      select.appendChild(opt);
    }
  }

  function paintConvControls() {
    if (!window.Convert || !convState) return;
    var catsRow = $("conv-cats");
    if (catsRow) {
      if (!catsRow.childNodes.length) {
        for (var i = 0; i < window.Convert.CATEGORIES.length; i++) {
          var c = window.Convert.CATEGORIES[i];
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "conv-cat";
          btn.setAttribute("role", "tab");
          btn.setAttribute("data-conv-cat", c.id);
          btn.textContent = c.label;
          catsRow.appendChild(btn);
        }
      }
      var btns = catsRow.querySelectorAll("[data-conv-cat]");
      for (var j = 0; j < btns.length; j++) {
        var active = btns[j].getAttribute("data-conv-cat") === convState.category;
        btns[j].setAttribute("aria-selected", String(active));
      }
    }
    var cat = window.Convert.categoryById(convState.category);
    fillConvSelect($("conv-from"), cat, convState.from);
    fillConvSelect($("conv-to"), cat, convState.to);
  }

  function paintConv() {
    if (!window.Convert || !convState) return;
    var expr = $("expr");
    var display = $("display");
    var angle = $("angle-mode");
    var mem = $("mem-indicator");
    var second = $("second-indicator");
    var convInd = $("conv-indicator");
    var convCat = $("conv-cat-chip");
    var r = currentConvResult();
    var fromSym = window.Convert.shortUnit(r.fromUnit);
    var toSym = window.Convert.shortUnit(r.toUnit);

    if (angle) angle.hidden = true;
    if (mem) mem.hidden = true;
    if (second) second.hidden = true;
    if (convInd) convInd.hidden = false;
    if (convCat) {
      convCat.hidden = !r.cat;
      convCat.textContent = r.cat ? r.cat.label.toUpperCase() : "";
    }
    var copyBtn = $("btn-copy");
    if (copyBtn) copyBtn.title = "Copy result";
    document.body.classList.remove("is-second");

    if (expr) {
      expr.hidden = false;
      expr.textContent = (convState.value || "0") + (fromSym ? " " + fromSym : "") + " =";
    }
    if (display) {
      display.classList.remove("is-error");
      display.textContent = r.formatted + (r.formatted !== "—" && toSym ? " " + toSym : "");
    }
    var line = $("readout-line");
    if (line) line.classList.add("is-conv");
    fitLcdType();
    if (line && line.scrollHeight > line.clientHeight + 1) {
      line.scrollTop = line.scrollHeight;
    } else if (line) {
      line.scrollTop = 0;
    }
  }

  function focusConvPane() {
    var pane = $("conv-pane");
    if (pane && pane.focus) pane.focus({ preventScroll: true });
  }

  function paintModeStrip() {
    var chips = document.querySelectorAll("#mode-strip [data-mode]");
    for (var i = 0; i < chips.length; i++) {
      var active = chips[i].getAttribute("data-mode") === calcMode;
      chips[i].setAttribute("aria-selected", String(active));
    }
    var shell = document.querySelector(".calc");
    if (shell) {
      shell.setAttribute("data-mode", calcMode);
      shell.setAttribute(
        "aria-label",
        calcMode === "simple" ? "Simple calculator"
          : calcMode === "convert" ? "Unit converter"
            : "Scientific calculator"
      );
    }
  }

  function setMode(mode, opts) {
    opts = opts || {};
    mode = normalizeMode(mode);
    if (mode === "convert" && !window.Convert) return;

    if (mode === "convert") {
      if (calcMode === "simple" || calcMode === "sci") lastPadMode = calcMode;
      if (session && session.second) {
        session.second = false;
        saveSession();
      }
      /* First open this visit also seeds, so a reloaded answer is not stuck
         behind the saved converter value. Later opens seed only after Calc changes. */
      if (calcDirtyForConv || !convOpened) {
        var seed = readCalcSeed();
        if (seed !== null) {
          convState.value = formatSeedForConv(seed);
          convState.fresh = true;
          saveConvState();
        }
        calcDirtyForConv = false;
      }
      convOpened = true;
      calcMode = "convert";
      convMode = true;
    } else {
      if (session && mode === "simple" && (session.second || session.hyp)) {
        session.second = false;
        session.hyp = false;
        saveSession();
      }
      calcMode = mode;
      lastPadMode = mode;
      convMode = false;
    }

    if (window.Store && window.Store.setCalcMode) window.Store.setCalcMode(calcMode);

    var pad = $("keypad");
    var pane = $("conv-pane");
    if (pad) pad.hidden = convMode;
    if (pane) pane.hidden = !convMode;
    paintModeStrip();

    if (convMode) {
      paintConvControls();
      paintConv();
      if (opts.focus !== false) focusConvPane();
    } else {
      paint();
      if (opts.focus !== false) {
        var chip = document.querySelector('#mode-strip [data-mode="' + calcMode + '"]');
        if (chip) chip.focus();
      }
    }
  }

  function enterConv() {
    setMode("convert");
  }

  function exitConv(restoreFocus) {
    if (!convMode && calcMode !== "convert") return;
    setMode(lastPadMode === "simple" ? "simple" : "sci", { focus: restoreFocus !== false });
  }

  function pullAnsToConv() {
    if (!window.Convert || !convState) return;
    var val = session && typeof session.ans === "number" && isFinite(session.ans)
      ? session.ans
      : readCalcSeed();
    if (val === null || !isFinite(val)) {
      toast("No Calc answer");
      return;
    }
    convState.value = formatSeedForConv(val);
    convState.fresh = true;
    saveConvState();
    paintConv();
    toast("Loaded Ans");
  }

  function sendConvToCalc() {
    if (!window.Convert || !convState) return;
    var r = currentConvResult();
    if (!isFinite(r.value)) {
      toast("Nothing to send");
      return;
    }
    var formatted = window.Calc.format(r.value);
    if (formatted === "Error") {
      toast("Value out of range");
      return;
    }
    session.expression = window.Calc.exactLiteral(r.value);
    session.display = formatted;
    session.ans = r.value;
    session.justEvaluated = false;
    session.error = false;
    session.second = false;
    calcDirtyForConv = false;
    saveSession();
    exitConv();
    toast("Sent to Calc");
  }

  /** Size LCD type so exactly two rows fit the current glass, any device. */
  function fitLcdType() {
    var line = $("readout-line");
    if (!line) return;
    var h = line.clientHeight;
    if (!(h > 0)) return;
    var row = Math.max(16, Math.floor(h / 2));
    line.style.setProperty("--lcd-row", row + "px");
  }

  /** If expr+answer wraps mid-answer, put the whole answer on its own line. */
  function layoutLcdAnswer() {
    var line = $("readout-line");
    var expr = $("expr");
    var display = $("display");
    if (!line || !display) return;
    line.classList.remove("is-stacked");
    if (line.classList.contains("is-conv")) return;
    if (!expr || expr.hidden || !String(expr.textContent || "").length) return;
    void line.offsetHeight;
    var range = document.createRange();
    range.selectNodeContents(display);
    if (range.getClientRects().length > 1) line.classList.add("is-stacked");
  }

  function paint() {
    if (convMode) {
      paintConv();
      return;
    }
    var expr = $("expr");
    var display = $("display");
    var angle = $("angle-mode");
    var mem = $("mem-indicator");
    var second = $("second-indicator");
    var convInd = $("conv-indicator");
    var convCat = $("conv-cat-chip");
    var shiftBtn = document.querySelector('[data-key="2nd"]');
    if (convInd) convInd.hidden = true;
    if (convCat) convCat.hidden = true;
    var copyBtn = $("btn-copy");
    if (copyBtn) copyBtn.title = "Copy answer";
    if (expr) {
      var showExpr = !!session.justEvaluated && !session.error && !!session.expression;
      expr.hidden = !showExpr;
      /* Flush against the answer — colour, not a gap, separates the two. */
      expr.textContent = showExpr ? session.expression : "";
    }
    if (display) {
      display.textContent = session.display || "0";
      display.classList.toggle("is-error", !!session.error);
    }
    var line = $("readout-line");
    if (line) line.classList.remove("is-conv");
    fitLcdType();
    layoutLcdAnswer();
    if (line && line.scrollHeight > line.clientHeight + 1) {
      line.scrollTop = line.scrollHeight;
    } else if (line) {
      line.scrollTop = 0;
    }
    if (angle) {
      angle.hidden = false;
      var modeLabel = session.angleMode === "rad" ? "RAD"
        : session.angleMode === "grad" ? "GRAD" : "DEG";
      angle.textContent = modeLabel;
      angle.setAttribute("aria-pressed", String(session.angleMode !== "deg"));
    }
    if (mem) {
      var hasMem = session.memory !== 0;
      mem.hidden = !hasMem;
      mem.textContent = hasMem ? "M" : "";
    }
    if (second) {
      second.hidden = !session.second;
      second.classList.toggle("is-second", !!session.second);
    }
    if (shiftBtn) shiftBtn.setAttribute("aria-pressed", String(!!session.second));
    var hypBtn = document.querySelector('[data-key="hyp"]');
    if (hypBtn) hypBtn.setAttribute("aria-pressed", String(!!session.hyp));
    document.body.classList.toggle("is-second", !!session.second);
    document.body.classList.toggle("is-hyp", !!session.hyp);
  }

  function press(key) {
    var prevExpr = session.expression;
    var prevDisp = session.display;
    var prevAns = session.ans;
    session = window.Calc.applyKey(session, key);
    if (session.expression !== prevExpr || session.display !== prevDisp || session.ans !== prevAns) {
      calcDirtyForConv = true;
    }
    saveSession();
    paint();
  }

  function syncThemeChrome() {
    if (window.Theme && window.Theme.paintModeChrome) window.Theme.paintModeChrome();
    if (window.Theme && window.Theme.paintBackground) window.Theme.paintBackground();
  }

  function runExample(ex) {
    if (!ex || !ex.tryKeys || !ex.tryKeys.length) return;
    if (convMode) exitConv(false);
    /* Examples are checked against an empty session. Keep the user's memory
       and angle mode, and put both back once the example is on the LCD. */
    var savedMode = session.angleMode;
    var savedMemory = session.memory;
    var mode = ex.angleMode || savedMode;
    session = window.Calc.createSession({ angleMode: mode });
    for (var i = 0; i < ex.tryKeys.length; i++) {
      session = window.Calc.applyKey(session, ex.tryKeys[i]);
    }
    session.memory = savedMemory;
    if (session.angleMode !== savedMode) {
      session = window.Calc.applyKey(session, savedMode.toUpperCase());
    }
    calcDirtyForConv = true;
    saveSession();
    paint();
    closeSheet();
    toast("Example loaded");
  }

  function ensureManualMounted() {
    if (manualMounted || !window.Manual) return;
    manualMounted = true;
    manualApi = window.Manual.mount({
      tabsEl: $("guide-tabs"),
      bodyEl: $("guide-body"),
      searchEl: $("guide-search"),
      clearSearchEl: $("guide-search-clear"),
      statusEl: $("guide-status"),
      onTry: runExample
    });
  }

  function showSheet(id) {
    var sheet = $(id);
    var scrim = $("scrim");
    if (!sheet) return;
    if (id === "sheet-guide") ensureManualMounted();
    if (openSheetId && openSheetId !== id) closeSheet(false);
    openSheetId = id;
    sheet.classList.add("open");
    sheet.setAttribute("aria-hidden", "false");
    sheet.removeAttribute("inert");
    if (scrim) scrim.classList.add("open");
    var triggerId = SHEET_TRIGGERS[id];
    var btn = triggerId ? $(triggerId) : null;
    if (btn) btn.setAttribute("aria-expanded", "true");
    if (id === "sheet-guide") {
      var closeBtn = $("btn-guide-close");
      if (closeBtn) closeBtn.focus();
    }
  }

  function closeSheet(restoreFocus) {
    if (!openSheetId) return;
    var closingId = openSheetId;
    var sheet = $(closingId);
    var scrim = $("scrim");
    if (sheet) {
      sheet.classList.remove("open");
      sheet.setAttribute("aria-hidden", "true");
      sheet.setAttribute("inert", "");
    }
    if (scrim) scrim.classList.remove("open");
    var triggerId = SHEET_TRIGGERS[closingId];
    var btn = triggerId ? $(triggerId) : null;
    if (btn) btn.setAttribute("aria-expanded", "false");
    openSheetId = null;
    if (restoreFocus !== false && btn) btn.focus();
  }

  function wireTheme() {
    window.Theme.apply(window.Theme.current());
    syncThemeChrome();

    var button = $("btn-theme");
    if (button) {
      button.addEventListener("click", function () {
        if (openSheetId === "sheet-theme") closeSheet();
        else showSheet("sheet-theme");
      });
    }

    var guideBtn = $("btn-guide");
    if (guideBtn) {
      guideBtn.addEventListener("click", function () {
        if (openSheetId === "sheet-guide") closeSheet();
        else showSheet("sheet-guide");
      });
    }

    var guideClose = $("btn-guide-close");
    if (guideClose) {
      guideClose.addEventListener("click", function () {
        closeSheet();
      });
    }

    var scrim = $("scrim");
    if (scrim) scrim.addEventListener("click", function () { closeSheet(); });

    document.querySelectorAll("[data-theme-opt]").forEach(function (chip) {
      chip.addEventListener("click", function () {
        var mode = chip.getAttribute("data-theme-opt");
        if (mode !== "system" && mode !== "light" && mode !== "dark") return;
        window.Theme.set(mode);
        syncThemeChrome();
      });
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && openSheetId) {
        event.preventDefault();
        event.stopImmediatePropagation();
        var search = $("guide-search");
        if (openSheetId === "sheet-guide" && search && document.activeElement === search && manualApi && manualApi.hasQuery()) {
          manualApi.clearSearch();
          return;
        }
        closeSheet();
        return;
      }
      if (event.key !== "Tab" || !openSheetId) return;
      var sheet = $(openSheetId);
      if (!sheet) return;
      var nodes = sheet.querySelectorAll("button, input, select, textarea, a[href]");
      var list = [];
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i].disabled || nodes[i].offsetParent === null) continue;
        list.push(nodes[i]);
      }
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      var active = document.activeElement;
      if (event.shiftKey && (active === first || !sheet.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !sheet.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  function wireModes() {
    var strip = $("mode-strip");
    if (!strip) return;
    strip.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-mode]");
      if (!btn || !strip.contains(btn)) return;
      setMode(btn.getAttribute("data-mode"));
    });
  }

  function wireConv() {
    if (!window.Convert) return;

    var catsRow = $("conv-cats");
    if (catsRow) {
      catsRow.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-conv-cat]");
        if (!btn) return;
        var next = btn.getAttribute("data-conv-cat");
        var cat = window.Convert.categoryById(next);
        if (!cat) return;
        convState.category = next;
        convState.from = cat.units[0].id;
        convState.to = cat.units[1] ? cat.units[1].id : cat.units[0].id;
        saveConvState();
        paintConvControls();
        paintConv();
      });
    }

    var fromSel = $("conv-from");
    if (fromSel) {
      fromSel.addEventListener("change", function () {
        convState.from = fromSel.value;
        saveConvState();
        paintConv();
      });
    }

    var toSel = $("conv-to");
    if (toSel) {
      toSel.addEventListener("change", function () {
        convState.to = toSel.value;
        saveConvState();
        paintConv();
      });
    }

    var swapBtn = $("conv-swap");
    if (swapBtn) {
      swapBtn.addEventListener("click", function () {
        convState = window.Convert.applyConvKey(convState, "swap");
        saveConvState();
        paintConvControls();
        paintConv();
      });
    }

    var convPad = $("conv-pad");
    if (convPad) {
      convPad.addEventListener("click", function (event) {
        var btn = event.target.closest("[data-conv-key]");
        if (!btn || !convPad.contains(btn)) return;
        var k = btn.getAttribute("data-conv-key");
        if (k === "SEND") { sendConvToCalc(); return; }
        if (k === "ANS") { pullAnsToConv(); return; }
        convState = window.Convert.applyConvKey(convState, k);
        saveConvState();
        paintConv();
      });
    }
  }

  function wireKeys() {
    var pad = $("keypad");
    if (!pad) return;
    pad.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-key]");
      if (!btn || !pad.contains(btn)) return;
      press(btn.getAttribute("data-key"));
    });

    document.addEventListener("keydown", function (event) {
      if (openSheetId) return;
      var target = event.target;
      var key = event.key;

      if (convMode) {
        if (key === "Escape") {
          event.preventDefault();
          exitConv();
          return;
        }
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
          return;
        }
        if (key === "Enter" || key === "=") {
          if (key === "Enter" && target && target.tagName === "BUTTON") {
            return;
          }
          event.preventDefault();
          sendConvToCalc();
          return;
        }
        var convKey = null;
        if (key === "Backspace") convKey = "C";
        else if (key === "Delete") convKey = "AC";
        else if ((key === "e" || key === "E") && !event.ctrlKey && !event.metaKey && !event.altKey) convKey = "EE";
        else if (key === "-" && !event.ctrlKey && !event.metaKey && !event.altKey) convKey = "-";
        else if (/^[0-9.]$/.test(key) && !event.ctrlKey && !event.metaKey && !event.altKey) convKey = key;

        if (convKey !== null) {
          event.preventDefault();
          if (target && target.tagName === "BUTTON") focusConvPane();
          convState = window.Convert.applyConvKey(convState, convKey);
          saveConvState();
          paintConv();
        }
        return;
      }

      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }
      var map = {
        "0": "0", "1": "1", "2": "2", "3": "3", "4": "4",
        "5": "5", "6": "6", "7": "7", "8": "8", "9": "9",
        ".": ".", "+": "+", "-": "-", "*": "×", "/": "÷",
        "%": "%", "^": "x^y", "(": "(", ")": ")", "!": "!",
        Enter: "=", "=": "=", Backspace: "C", Escape: "AC",
        p: "π", e: "e"
      };
      if (event.shiftKey && key === "Enter") {
        /* keep = */
      }
      if (key === "Delete") {
        event.preventDefault();
        press("AC");
        return;
      }
      var mapped = map[key];
      if (!mapped) return;
      if (key === "e" && (event.ctrlKey || event.metaKey || event.altKey)) return;
      if (key === "p" && (event.ctrlKey || event.metaKey || event.altKey)) return;
      event.preventDefault();
      press(mapped);
    });
  }

  /* Start-up screen stays at least this long (from page start) so the logo
     animation can play even when the app is ready sooner. */
  var MIN_STARTUP_MS = 1800;

  function hideStartup() {
    var el = $("startup");
    if (!el) return;
    var reduced = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      el.hidden = true;
      return;
    }
    var now = window.performance && performance.now ? Math.round(performance.now()) : MIN_STARTUP_MS;
    window.setTimeout(function () {
      el.classList.add("is-leaving");
      window.setTimeout(function () { el.hidden = true; }, 450);
    }, Math.max(0, MIN_STARTUP_MS - now));
  }

  function boot() {
    session = loadSession();
    convState = loadConvState();
    var savedMode = window.Store && window.Store.getCalcMode
      ? window.Store.getCalcMode()
      : "simple";
    if (savedMode === "simple" || savedMode === "sci") lastPadMode = savedMode;
    else lastPadMode = "simple";
    wireTheme();
    wireModes();
    wireKeys();
    wireConv();
    setMode(savedMode, { focus: false });
    window.addEventListener("resize", function () {
      fitLcdType();
      layoutLcdAnswer();
    });

    var verMeta = document.querySelector('meta[name="version"]');
    var verSlot = $("app-version");
    if (verMeta && verSlot) {
      var ver = verMeta.getAttribute("content");
      if (ver) verSlot.textContent = "v" + ver;
    }

    var angleBtn = $("angle-mode");
    if (angleBtn) {
      angleBtn.addEventListener("click", function () {
        press("DRG");
      });
    }

    var copyBtn = $("btn-copy");
    if (copyBtn) {
      copyBtn.addEventListener("click", function () {
        var text = "";
        var okMsg = "Copied answer";
        if (convMode && window.Convert && convState) {
          var r = currentConvResult();
          text = isFinite(r.value) ? r.formatted : "";
          okMsg = "Copied result";
        } else {
          text = session && session.error
            ? ""
            : (session && session.display ? String(session.display) : "");
        }
        if (!text || text === "Error" || text === "—") {
          toast("Nothing to copy");
          return;
        }
        var done = function () { toast(okMsg); };
        var fail = function () { toast("Copy failed"); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(fail);
          return;
        }
        try {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.left = "-9999px";
          document.body.appendChild(ta);
          ta.select();
          var ok = document.execCommand("copy");
          document.body.removeChild(ta);
          if (ok) done();
          else fail();
        } catch (err) {
          fail();
        }
      });
    }

    var clearBtn = $("btn-clear");
    if (clearBtn) {
      clearBtn.addEventListener("click", function () {
        window.Store.clearAll();
        session = window.Calc.createSession();
        convState = loadConvState();
        calcDirtyForConv = false;
        convOpened = false;
        lastPadMode = "simple";
        window.Theme.set("dark");
        syncThemeChrome();
        setMode("simple", { focus: false });
        closeSheet();
        toast("Cleared data on this device");
      });
    }

    if ("serviceWorker" in navigator && location.protocol !== "file:") {
      navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).catch(function () {
        try {
          console.warn("Seclusa Calc: service worker registration failed");
        } catch (e) { /* ignore */ }
      });
    }

    hideStartup();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
