/*
  Brain Trainer - main app: screens, navigation, pop-ups and error capture.
  Games live in the /games folder. Shared game pieces live in game-kit.js.
  Saving lives in storage.js.
*/
window.BT = window.BT || {};

(function (BT) {
  "use strict";

  const U = BT.util;
  const C = BT.appInfo;
  const K = BT.kit;
  const I = K.icon;

  const appEl = document.getElementById("app");
  const screen = document.getElementById("screen");
  const tabbar = document.getElementById("tabbar");
  const modalRoot = document.getElementById("modal-root");
  const toastEl = document.getElementById("toast");
  const updateBar = document.getElementById("update-bar");
  const importInput = document.getElementById("import-file");

  let activeGame = null;
  let storageStatus = null;
  let showUpgradeNote = false;
  let showAllHistory = false;
  let progressTab = null;
  let lastRoute = "home";   // where to return after leaving a game

  /* ---------- Game catalogue (theme = colour skin, see components.css) ---------- */
  const CATEGORIES = [
    { id: "memory", name: "Memory" },
    { id: "maths", name: "Maths" },
    { id: "focus", name: "Focus" }
  ];
  const CATALOGUE = [
    { id: "number-recall", name: "Number Recall", cat: "memory", skill: "Memory", theme: "t-nr", icon: "digits", big: "47", desc: "See a number, hold it, type it back." },
    { id: "quick-maths", name: "Quick Maths", cat: "maths", skill: "Mental maths", theme: "t-qm", icon: "plusminus", big: "+", desc: "Quick sums with + \u2212 \u00D7 \u00F7" },
    { id: "times-tables", name: "Times Tables", cat: "maths", skill: "Multiplication", theme: "t-tt", icon: "times", big: "\u00D7", desc: "Practise any tables from \u00D72 to \u00D712." },
    { id: "pattern-recall", name: "Pattern Recall", cat: "memory", skill: "Memory", theme: "t-pr", icon: "grid", desc: "Repeat a pattern of tiles." },
    { id: "memory-maths", name: "Memory + Maths", cat: "memory", skill: "Working memory", theme: "t-mm", icon: "layers", desc: "Hold a number while solving sums." },
    { id: "focus-tap", name: "Focus Tap", cat: "focus", skill: "Focus", theme: "t-ft", icon: "focus", desc: "Tap only the right targets." }
  ];
  function gameInfo(id) { return CATALOGUE.find(function (g) { return g.id === id; }); }
  function playable(id) { return !!BT.games[id]; }

  /* ---------- Theme (Light / Dark / Auto). Saved in settings.theme. Light is the default from v0.4.2. ---------- */
  const THEMES = ["light", "dark", "auto"];
  let showDesignNote = false;
  function themeChoice() {
    const t = BT.storage.getSetting("theme", "light");
    return THEMES.indexOf(t) >= 0 ? t : "light";
  }
  /* v0.4.2 introduces the new Light design. Show it once; the old choice is remembered
     in settings.themeBeforeV042 and the player can switch back in Settings at any time. */
  function introduceNewDesign() {
    if (BT.storage.getSetting("designV042Seen", false)) return;
    const before = BT.storage.getSetting("theme", null);
    if (before !== null) BT.storage.setSetting("themeBeforeV042", before);
    BT.storage.setSetting("theme", "light");
    BT.storage.setSetting("designV042Seen", true);
    showDesignNote = before === "dark" || before === "auto";
  }
  function applyTheme() {
    const choice = themeChoice();
    let actual = choice;
    if (choice === "auto") actual = (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", actual);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", actual === "dark" ? "#1B1A16" : "#F5EFE4");
  }
  function watchSystemTheme() {
    try {
      const m = window.matchMedia("(prefers-color-scheme: light)");
      const onChange = function () { if (themeChoice() === "auto") applyTheme(); };
      if (m.addEventListener) m.addEventListener("change", onChange); else if (m.addListener) m.addListener(onChange);
    } catch (e) { /* ignore */ }
  }

  /* ---------- App icons ---------- */
  function svg(path, size, extra) {
    size = size || 24;
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + '>' + path + '</svg>';
  }
  const ICONS = {
    home: svg('<path d="M4 11l8-6.5 8 6.5v8.5a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>'),
    games: svg('<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>'),
    progress: svg('<path d="M4 20h16"/><path d="M7 16v-4M12 16V8M17 16v-7"/>'),
    settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v2.4M12 18.8v2.4M21.2 12h-2.4M5.2 12H2.8M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7M18.5 18.5l-1.7-1.7M7.2 7.2L5.5 5.5"/>'),
    chevron: svg('<path d="M9 6l6 6-6 6"/>', 20),
    shield: svg('<path d="M12 3l7.5 3v5.5c0 4.5-3.2 8.2-7.5 9.5-4.3-1.3-7.5-5-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>', 22),
    spark: svg('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M18 6l-2.5 2.5M8.5 15.5L6 18"/>', 22),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.5"/>', 20),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>', 18),
    moon: svg('<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', 18),
    auto: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>', 18),
    history: svg('<path d="M4 12a8 8 0 1 0 2.4-5.7L4 8.5"/><path d="M4 4v4.5h4.5M12 8v4.5l3 2"/>', 20),
    okCircle: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16 10"/>', 22),
    warn: svg('<path d="M12 3.5l9 16H3z"/><path d="M12 10v4M12 17v.5"/>', 22),
    calendar: svg('<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>', 16),
    download: svg('<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>', 18),
    upload: svg('<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>', 18),
    checkSm: svg('<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12.3l2.4 2.4 4.6-4.9"/>', 16)
  };

  /* ---------- Game tile content: a bold symbol for playable games, a simple icon for future ones ---------- */
  function gameGlyph(g) {
    if (g.big) return U.escapeHtml(g.big);
    return I[g.icon] || "";
  }

  /* ---------- Toast and pop-ups ---------- */
  let toastTimer = null;
  function toast(message) {
    toastEl.textContent = message;
    toastEl.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 3600);
  }

  /* confirmDialog({ title, body, confirmText, cancelText, danger, requireText }) -> Promise<boolean> */
  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      const previousFocus = document.activeElement;
      const needText = opts.requireText || "";
      modalRoot.innerHTML =
        '<div class="modal-backdrop">' +
          '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">' +
            '<h2 id="modal-title">' + U.escapeHtml(opts.title || "Are you sure?") + '</h2>' +
            '<p class="muted">' + (opts.body || "") + '</p>' +
            (needText
              ? '<label class="field-label" for="modal-input">Type <strong>' + U.escapeHtml(needText) + '</strong> to confirm</label>' +
                '<input id="modal-input" class="text-input" autocomplete="off" autocapitalize="characters" spellcheck="false">'
              : "") +
            '<div class="modal-actions">' +
              '<button class="btn btn-secondary" data-act="cancel">' + U.escapeHtml(opts.cancelText || "Cancel") + '</button>' +
              '<button class="btn ' + (opts.danger ? "btn-danger" : "btn-primary") + '" data-act="ok"' + (needText ? " disabled" : "") + '>' +
                U.escapeHtml(opts.confirmText || "OK") + '</button>' +
            '</div>' +
          '</div>' +
        '</div>';
      const okBtn = modalRoot.querySelector('[data-act="ok"]');
      const cancelBtn = modalRoot.querySelector('[data-act="cancel"]');
      const input = modalRoot.querySelector("#modal-input");
      function close(result) {
        document.removeEventListener("keydown", onKey, true);
        modalRoot.innerHTML = "";
        if (previousFocus && previousFocus.focus) { try { previousFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
        resolve(result);
      }
      function onKey(e) {
        if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(false); return; }
        e.stopPropagation(); // keep game keyboard shortcuts out while the pop-up is open
        if (e.key === "Enter" && input && e.target === input) { e.preventDefault(); if (!okBtn.disabled) close(true); return; }
        if (e.key === "Tab") {
          const items = Array.prototype.slice.call(modalRoot.querySelectorAll("button:not([disabled]), input"));
          if (!items.length) return;
          const first = items[0], last = items[items.length - 1];
          if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
          else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        }
      }
      document.addEventListener("keydown", onKey, true);
      if (input) input.addEventListener("input", function () { okBtn.disabled = input.value.trim().toUpperCase() !== needText.toUpperCase(); });
      okBtn.addEventListener("click", function () { close(true); });
      cancelBtn.addEventListener("click", function () { close(false); });
      modalRoot.querySelector(".modal-backdrop").addEventListener("click", function (e) { if (e.target.classList.contains("modal-backdrop")) close(false); });
      (input || cancelBtn).focus();
    });
  }

  function infoDialog(title, html) {
    modalRoot.innerHTML =
      '<div class="modal-backdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="info-title">' +
        '<h2 id="info-title">' + U.escapeHtml(title) + '</h2>' + html +
        '<div class="modal-actions"><button class="btn btn-primary" data-act="close">Close</button></div>' +
      '</div></div>';
    const btn = modalRoot.querySelector('[data-act="close"]');
    btn.addEventListener("click", function () { modalRoot.innerHTML = ""; });
    btn.focus();
  }

  /* ---------- Navigation ---------- */
  const TABS = [
    { route: "home", label: "Home", icon: "home" },
    { route: "games", label: "Games", icon: "games" },
    { route: "progress", label: "Progress", icon: "progress" },
    { route: "settings", label: "Settings", icon: "settings" }
  ];

  function renderTabbar(current) {
    tabbar.innerHTML = TABS.map(function (t) {
      return '<button class="tab" data-route="' + t.route + '"' + (current === t.route ? ' aria-current="page"' : "") + '>' +
        '<span class="tab-icon">' + ICONS[t.icon] + '</span><span>' + t.label + '</span></button>';
    }).join("");
    tabbar.querySelectorAll(".tab").forEach(function (b) { b.addEventListener("click", function () { go(b.getAttribute("data-route")); }); });
  }

  function go(route) {
    const target = "#/" + route;
    if (location.hash === target) render(); else location.hash = target;
  }
  function currentRoute() { return (location.hash || "").replace(/^#\/?/, "") || "home"; }
  function setPlaying(on) {
    appEl.classList.toggle("is-playing", !!on);
    document.body.classList.toggle("playing", !!on);   /* hides the update bar during a game */
  }

  function stopActiveGame() {
    if (activeGame) {
      try { activeGame.destroy(); } catch (e) { U.logError("game.destroy", e); }
      activeGame = null;
    }
    K.cleanup();
    modalRoot.innerHTML = "";
    setPlaying(false);
  }

  function render() {
    stopActiveGame();
    const player = BT.storage.getPlayer();
    let route = currentRoute();
    if (!player.onboarded) { tabbar.hidden = true; renderWelcome(); return; }
    tabbar.hidden = false;

    if (route.indexOf("play/") === 0) {
      const gameId = route.slice(5);
      renderTabbar("games");
      if (BT.games[gameId]) {
        screen.innerHTML = "";
        activeGame = BT.games[gameId].start(screen, {
          exit: function () { go(lastRoute || "home"); },
          setPlaying: setPlaying, confirm: confirmDialog, toast: toast
        });
        window.scrollTo(0, 0);
        return;
      }
      route = "games";
    }
    const screens = { home: renderHome, games: renderGames, progress: renderProgress, settings: renderSettings };
    if (!screens[route]) route = "home";
    lastRoute = route;
    renderTabbar(route);
    screens[route]();
    window.scrollTo(0, 0);
    try { screen.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  /* ---------- Storage messages ---------- */
  function storageBanner() {
    const s = storageStatus;
    if (!s) return "";
    if (s.mode === "memory") return '<p class="banner banner-warn">This browser is not allowing Brain Trainer to save. You can still play, but results will be lost when you close it.</p>';
    if (s.status === "newer-save") return '<p class="banner banner-warn">Your saved progress was made by a newer version of the app. To protect it, this version will not change it. New results will not be saved.</p>';
    if (s.status === "upgrade-failed") return '<p class="banner banner-warn">Your saved progress could not be upgraded. It has been protected and left unchanged. New results will not be saved. Please report this.</p>';
    return "";
  }

  function designNote() {
    if (!showDesignNote) return "";
    return '<div class="banner banner-info" role="status">' + ICONS.info +
      '<span><strong>New look.</strong> ' + U.escapeHtml(C.DISPLAY_VERSION) + ' opens in the new Light design. Prefer Dark? Settings \u2192 Appearance.</span>' +
      '<button class="banner-close" data-act="dismiss-design" aria-label="Dismiss">\u00D7</button></div>';
  }

  function upgradeNote() {
    if (!showUpgradeNote) return "";
    return '<div class="banner banner-info" role="status">' + ICONS.info +
      '<span><strong>Updated to ' + C.DISPLAY_VERSION + '.</strong> All your results and levels were kept.</span>' +
      '<button class="banner-close" data-act="dismiss-note" aria-label="Dismiss">×</button></div>';
  }

  /* ---------- Facts used by several screens ---------- */
  function modeName(m) { return m === "reverse" ? "Reverse" : "Forward"; }
  function runModeName(m) { return m === "open" ? "Open Run" : "Countdown"; }

  function streakInfo() {
    const days = {};
    BT.storage.getSessions().forEach(function (s) { if (s.endedAt) days[U.dayKey(s.endedAt)] = (days[U.dayKey(s.endedAt)] || 0) + 1; });
    const today = U.dayKey();
    let streak = 0;
    const d = new Date();
    if (!days[today]) d.setDate(d.getDate() - 1);
    while (days[U.dayKey(d.toISOString())]) { streak += 1; d.setDate(d.getDate() - 1); }
    return { streak: streak, today: days[today] || 0 };
  }

  function miniStars(n) {
    let s = '<span class="mini-stars" aria-label="' + n + ' of 3 stars">';
    for (let i = 1; i <= 3; i++) s += '<span class="mini-star' + (i <= n ? " on" : "") + '">' + I.starSm + '</span>';
    return s + '</span>';
  }

  function tableList(tables) {
    if (!Array.isArray(tables) || !tables.length) return "Tables";
    return tables.length > 4 ? tables.length + " tables" : tables.map(function (t) { return "\u00D7" + t; }).join(" ");
  }

  /* One history line for any game, any version. */
  function sessionView(s) {
    const g = gameInfo(s.gameId) || { name: s.gameId, theme: "t-nr", big: "?" };
    let title, res, dot = g.big || "•";
    if (s.gameId === "number-recall") {
      if (s.scheme === "track") {
        title = modeName(s.mode) + " " + s.digits + " digits · Level " + s.level;
        res = s.outcome === "cleared" ? '<span class="res res-ok">Cleared</span>' + miniStars(Number(s.stars) || 0) : '<span class="res res-try">' + s.correctCount + '/5</span>';
        dot = s.digits;
      } else if (s.level) {
        title = "Earlier Level " + s.level + " · " + modeName(s.mode) + " (" + s.digits + " digits)";
        res = (s.outcome === "cleared" ? '<span class="res res-old">Cleared <small>v0.2–0.3</small></span>' : '<span class="res res-old">' + s.correctCount + '/5 <small>v0.2–0.3</small></span>');
        dot = s.digits;
      } else {
        title = modeName(s.mode) + " · " + s.digits + " digits";
        res = '<span class="res res-old">' + s.correctCount + '/' + s.rounds + ' <small>v0.1</small></span>';
        dot = s.digits;
      }
    } else if (s.gameId === "quick-maths") {
      title = "Level " + s.level + " · " + runModeName(s.mode);
      res = '<span class="res res-g">' + s.correctCount + ' right</span>';
      dot = "+";
    } else if (s.gameId === "times-tables") {
      title = tableList(s.tables) + " · " + runModeName(s.mode);
      res = '<span class="res res-g">' + s.correctCount + ' right</span>';
      dot = "\u00D7";
    } else {
      title = g.name;
      res = "";
    }
    return { theme: g.theme, name: g.name, title: title, res: res, dot: dot };
  }

  function historyRow(s, showGame) {
    const v = sessionView(s);
    return '<li class="history-row ' + v.theme + '"><span class="h-dot">' + U.escapeHtml(String(v.dot)) + '</span>' +
      '<span class="h-title">' + (showGame ? '<span class="muted small">' + v.name + '</span><br>' : "") + U.escapeHtml(v.title) + '</span>' +
      '<span class="h-res">' + v.res + '</span>' +
      '<span class="h-when">' + U.formatDateTime(s.endedAt) + (s.restoredFrom ? " · restored" : "") + '</span></li>';
  }

  /* Short line describing where the player is in each game (Home cards, Quick Play). */
  function gameStatus(id) {
    try {
      if (id === "number-recall") { const s = BT.games[id].summary(); return modeName(s.current.mode) + " · " + s.current.digits + " digits · Lv " + s.current.level; }
      if (id === "quick-maths") { const s = BT.games[id].summary(); return "Level " + s.lastLevel; }
      if (id === "times-tables") { const s = BT.games[id].summary(); return tableList(s.selected); }
    } catch (e) { U.logError("gameStatus", e); }
    return "";
  }

  /* ---------- Screens ---------- */
  function renderWelcome() {
    screen.innerHTML =
      '<section class="welcome rise">' +
        '<div class="welcome-tiles" aria-hidden="true"><span class="welcome-tile">7</span><span class="welcome-tile">+</span><span class="welcome-tile">\u00D7</span></div>' +
        '<p class="label">Welcome to ' + U.escapeHtml(C.APP_NAME) + '</p>' +
        '<h1>A few minutes.<br>A sharper mind.</h1>' +
        '<p class="lead">' + U.escapeHtml(C.APP_TAGLINE) + '. Play what you like, when you like.</p>' +
        '<ul class="welcome-points">' +
          '<li>' + ICONS.shield + '<span><strong>Private.</strong> Progress stays in this browser on this device. No account, no tracking.</span></li>' +
          '<li>' + ICONS.spark + '<span><strong>Practice, not a test.</strong> Results describe how you did in the games. Not a medical, intelligence or IQ test.</span></li>' +
        '</ul>' +
        storageBanner() +
        '<button class="btn btn-primary btn-block btn-big" data-act="start">Let\'s play</button>' +
      '</section>';
    screen.querySelector('[data-act="start"]').addEventListener("click", function () { BT.storage.markOnboarded(); go("home"); });
  }

  /* One game card. Same design and size for every game; only the colour tile changes. */
  function gameCard(g, opts) {
    opts = opts || {};
    if (!playable(g.id)) {
      return '<div class="gc off ' + g.theme + '" aria-disabled="true">' +
        '<span class="gc-tile" aria-hidden="true">' + gameGlyph(g) + '</span>' +
        '<span class="gc-body"><span class="gc-name">' + g.name + '</span>' +
        '<span class="gc-skill">' + g.skill + ' \u00B7 Coming soon</span></span></div>';
    }
    const status = gameStatus(g.id);
    return '<button class="gc ' + g.theme + '" data-play="' + g.id + '" aria-label="Play ' + g.name + (status ? ", " + status : "") + '">' +
      (opts.last ? '<span class="gc-last">Last played</span>' : "") +
      '<span class="gc-tile" aria-hidden="true">' + gameGlyph(g) + '</span>' +
      '<span class="gc-body"><span class="gc-name">' + g.name + '</span>' +
        '<span class="gc-skill">' + g.skill + '</span>' +
        (status ? '<span class="gc-meta">' + U.escapeHtml(status) + '</span>' : "") +
      '</span>' +
      '<span class="gc-go" aria-hidden="true">' + I.arrow + '</span>' +
    '</button>';
  }

  function totalStars() {
    try { return BT.games["number-recall"].summary().stars; } catch (e) { return 0; }
  }

  function renderHome() {
    const st = streakInfo();
    const last = BT.storage.getLastSession();
    const lastId = last && playable(last.gameId) ? last.gameId : null;
    const ready = CATALOGUE.filter(function (g) { return playable(g.id); });
    const soon = CATALOGUE.filter(function (g) { return !playable(g.id); });

    screen.innerHTML =
      '<section class="rise">' +
        storageBanner() + designNote() + upgradeNote() +
        '<div class="home-head">' +
          '<p class="label">' + U.greeting() + '</p>' +
          '<h1>What do you want to train?</h1>' +
          '<p class="muted">Pick a game. A few minutes is plenty.</p>' +
        '</div>' +
        '<ul class="meta-line" aria-label="Your activity">' +
          '<li class="m-flame">' + I.flame + '<b>' + st.streak + '</b>' + (st.streak === 1 ? " day in a row" : " days in a row") + '</li>' +
          '<li class="m-done">' + ICONS.checkSm + '<b>' + st.today + '</b> today</li>' +
          '<li class="m-star">' + I.starSm + '<b>' + totalStars() + '</b> stars</li>' +
        '</ul>' +
        '<div class="gclist">' + ready.map(function (g) { return gameCard(g, { last: g.id === lastId }); }).join("") + '</div>' +
        (soon.length
          ? '<p class="soon-line"><b>Coming soon:</b> ' + soon.map(function (g) { return U.escapeHtml(g.name); }).join(" \u00B7 ") + '</p>'
          : "") +
      '</section>';
    bindCommon();
  }

  function renderGames() {
    let html = '<section class="rise"><div class="page-head"><p class="label">Free training</p><h1>All games</h1>' +
      '<p class="muted">Play any game, any time. Every finished game is saved.</p></div>';
    CATEGORIES.forEach(function (c) {
      const games = CATALOGUE.filter(function (g) { return g.cat === c.id; });
      html += '<div class="sec-head"><h2>' + c.name + '</h2><span>' + games.filter(function (g) { return playable(g.id); }).length + ' of ' + games.length + ' ready</span></div>' +
        '<div class="gclist">' + games.map(function (g) { return gameCard(g); }).join("") + '</div>';
    });
    html += '<p class="hint">Recommended training comes later. It will always be optional.</p></section>';
    screen.innerHTML = html;
    bindCommon();
  }

  /* ---------- Progress ---------- */
  const MIN_DATA = 5;  // fewer answered questions than this = "Not enough data"

  function renderProgress() {
    const last = BT.storage.getLastSession();
    if (!progressTab) progressTab = last && playable(last.gameId) ? last.gameId : "number-recall";
    const tabs = [["number-recall", "Number Recall"], ["quick-maths", "Quick Maths"], ["times-tables", "Times Tables"], ["history", "History"]];
    let body = "";
    try {
      if (progressTab === "number-recall") body = progressNR();
      else if (progressTab === "quick-maths") body = progressQM();
      else if (progressTab === "times-tables") body = progressTT();
      else body = progressHistory();
    } catch (e) {
      U.logError("progress", e);
      body = '<p class="banner banner-warn">This section could not be shown. Settings → Copy error details.</p>';
    }
    screen.innerHTML =
      '<section class="rise">' +
        '<div class="page-head"><p class="label">Your results</p><h1>Progress</h1></div>' +
        '<div class="tabs" role="tablist">' + tabs.map(function (t) {
          return '<button role="tab" data-ptab="' + t[0] + '" aria-selected="' + (progressTab === t[0]) + '">' + t[1] + '</button>';
        }).join("") + '</div>' +
        '<div>' + body + '</div>' +
        '<p class="hint">Built only from your saved game results. Not a medical or intelligence assessment.</p>' +
      '</section>';
    screen.querySelectorAll("[data-ptab]").forEach(function (b) {
      b.addEventListener("click", function () { progressTab = b.getAttribute("data-ptab"); renderProgress(); });
    });
    const t = screen.querySelector('[data-act="toggle-history"]');
    if (t) t.addEventListener("click", function () { showAllHistory = !showAllHistory; renderProgress(); });
    bindCommon();
  }

  function pstat(value, label) { return '<div class="pstat"><b>' + value + '</b><span>' + label + '</span></div>'; }

  function recentList(gameId, n) {
    const list = BT.storage.getSessions(gameId).slice().reverse().slice(0, n);
    if (!list.length) return '<p class="muted small">No sessions saved yet.</p>';
    return '<ul class="history">' + list.map(function (s) { return historyRow(s, false); }).join("") + '</ul>';
  }

  function progressNR() {
    const s = BT.games["number-recall"].summary();
    const byKey = {};
    s.tracks.forEach(function (t) { byKey[t.key] = t; });
    const started = s.tracks.filter(function (t) { return t.started; });
    let rows = "";
    for (let d = 3; d <= 12; d++) {
      const f = byKey["forward-" + d], r = byKey["reverse-" + d];
      if (!(f && f.started) && !(r && r.started) && d > 6) continue;
      rows += '<tr><td>' + d + '</td><td>' + trackCell(f) + '</td><td>' + trackCell(r) + '</td></tr>';
    }
    const sessions = BT.storage.getSessions("number-recall");
    const legacyCount = sessions.filter(function (x) { return x.scheme !== "track"; }).length;
    return '<div class="pbanner t-nr"><p class="label">Number Recall</p><h2>' + (started.length ? started.length + (started.length === 1 ? " path" : " paths") + " in training" : "Pick a length to start") + '</h2>' +
        '<div class="pstats">' + pstat(s.cleared, "Levels cleared") + pstat(s.stars, "Stars") + pstat(sessions.length, "Sessions") + '</div></div>' +
      '<div class="card t-nr"><p class="card-title">Level by number length</p>' +
        '<table class="track-table"><thead><tr><th>Digits</th><th>Forward</th><th>Reverse</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<p class="muted small" style="margin:10px 0 0">Lengths 7–12 appear here once you play them.</p></div>' +
      '<div class="card"><p class="card-title">Personal best</p><div class="stat-grid">' +
        '<div class="stat"><p class="stat-label">Longest Forward</p>' + bestVal(s.bestSpan.forward) + '</div>' +
        '<div class="stat"><p class="stat-label">Longest Reverse</p>' + bestVal(s.bestSpan.reverse) + '</div></div>' +
        '<p class="muted small" style="margin:10px 0 0">Longest number you have recalled correctly, in any version.</p></div>' +
      (s.legacy || legacyCount
        ? '<div class="card"><p class="card-title">Earlier results (v0.1–v0.3)</p>' +
            '<p class="muted small">Kept exactly as they were. The old system used "Level 1 = 3 digits", so these levels are not the same as the new ones.</p>' +
            '<div class="stat-grid">' +
              '<div class="stat"><p class="stat-label">Old Forward level</p>' + legacyVal(s.legacy && s.legacy.forward) + '</div>' +
              '<div class="stat"><p class="stat-label">Old Reverse level</p>' + legacyVal(s.legacy && s.legacy.reverse) + '</div>' +
            '</div><p class="muted small" style="margin:10px 0 0">' + legacyCount + ' earlier sessions are in History.</p></div>'
        : "") +
      '<div class="card t-nr"><p class="card-title">Recent</p>' + recentList("number-recall", 5) + '</div>';
  }
  function trackCell(t) {
    if (!t || !t.started) return '<span class="lvpill none">Not yet</span>';
    return '<span class="lvpill">Lv ' + t.level + ' ' + I.starSm + t.stars + '</span>';
  }
  function bestVal(v) { return v ? '<p class="stat-value">' + v + ' digits</p>' : '<p class="stat-value nd">Not enough data</p>'; }
  function legacyVal(v) { return v ? '<p class="stat-value">Level ' + v + '</p><p class="muted small" style="margin:0">= ' + (v + 2) + ' digits</p>' : '<p class="stat-value nd">None</p>'; }

  function statLine(o) {
    o = o || {};
    const answered = (o.correct || 0) + (o.wrong || 0);
    if (answered < MIN_DATA) return { enough: false, answered: answered, attempts: o.attempts || 0 };
    return {
      enough: true, answered: answered, attempts: o.attempts || 0,
      accuracy: Math.round(((o.correct || 0) / answered) * 100),
      avgMs: o.correct ? Math.round((o.correctMsTotal || 0) / o.correct) : 0,
      skipped: o.skipped || 0
    };
  }

  function totals(gameId) {
    const sessions = BT.storage.getSessions(gameId);
    let q = 0, ok = 0, wr = 0;
    sessions.forEach(function (s) { q += s.attempted || 0; ok += s.correctCount || 0; wr += s.wrongCount || 0; });
    return { runs: sessions.length, questions: q, accuracy: (ok + wr) ? Math.round(ok / (ok + wr) * 100) + "%" : "–" };
  }

  function progressQM() {
    const QM = BT.games["quick-maths"];
    const s = QM.summary();
    const tot = totals("quick-maths");
    let ops = "";
    QM.OPS.forEach(function (o) {
      const l = statLine(s.opStats[o]);
      ops += '<div class="op-row"><span class="op-sym">' + QM.SYMBOL[o] + '</span>' +
        '<div><div class="op-name">' + QM.OP_NAME[o] + '</div>' +
          (l.enough ? '<div class="op-meta">' + l.answered + ' answered · avg ' + U.formatSeconds(l.avgMs) + (l.skipped ? ' · ' + l.skipped + ' skipped' : "") + '</div><div class="bar"><i style="width:' + l.accuracy + '%"></i></div>'
                    : '<div class="op-meta">Not enough data' + (l.answered ? ' (' + l.answered + ' answered)' : "") + '</div>') + '</div>' +
        '<div class="op-val">' + (l.enough ? l.accuracy + '%<small>accuracy</small>' : '–') + '</div></div>';
    });
    let lv = "";
    for (let i = 1; i <= QM.MAX_LEVEL; i++) {
      const d = s.levels[String(i)];
      if (i > s.unlocked && !d) continue;
      lv += '<li><span>Level ' + i + (d && d.passed ? ' <span class="res res-ok">Passed</span>' : "") + '</span><strong>' +
        (d && d.bestCountdown ? "Best " + d.bestCountdown : '<span class="muted small">No countdown yet</span>') + '</strong></li>';
    }
    return '<div class="pbanner t-qm"><p class="label">Quick Maths</p><h2>Level ' + s.unlocked + ' unlocked</h2>' +
        '<div class="pstats">' + pstat(tot.runs, "Runs") + pstat(tot.questions, "Questions") + pstat(tot.accuracy, "Accuracy") + '</div></div>' +
      '<div class="card t-qm"><p class="card-title">By operation</p>' + ops +
        '<p class="muted small" style="margin:10px 0 0">Shown after ' + MIN_DATA + ' answered questions. Skips are counted separately.</p></div>' +
      '<div class="card t-qm"><p class="card-title">Countdown best by level</p><ul class="info-list">' + lv + '</ul></div>' +
      '<div class="card t-qm"><p class="card-title">Recent runs</p>' + recentList("quick-maths", 5) + '</div>';
  }

  function progressTT() {
    const TT = BT.games["times-tables"];
    const s = TT.summary();
    const tot = totals("times-tables");
    let cells = "";
    TT.TABLES.forEach(function (t) {
      const l = statLine(s.tables[String(t)]);
      cells += '<div class="tcell' + (l.enough ? " has" : "") + '"><b>\u00D7' + t + '</b>' +
        (l.enough ? '<span>' + l.accuracy + '% right</span><span>avg ' + U.formatSeconds(l.avgMs) + '</span>'
                  : '<span>Not enough data</span>') + '</div>';
    });
    return '<div class="pbanner t-tt"><p class="label">Times Tables</p><h2>' + Object.keys(s.tables).length + ' of 11 tables practised</h2>' +
        '<div class="pstats">' + pstat(tot.runs, "Runs") + pstat(tot.questions, "Questions") + pstat(tot.accuracy, "Accuracy") + '</div></div>' +
      '<div class="card t-tt"><p class="card-title">By table</p><div class="tgrid">' + cells + '</div>' +
        '<p class="muted small" style="margin:10px 0 0">Accuracy and average time for correct answers. Shown after ' + MIN_DATA + ' answered questions per table.</p></div>' +
      '<div class="card t-tt"><p class="card-title">Recent runs</p>' + recentList("times-tables", 5) + '</div>';
  }

  function progressHistory() {
    const sessions = BT.storage.getSessions();
    const check = BT.storage.historyCheck();
    if (!sessions.length) return '<div class="card"><p class="muted small">No sessions saved yet.</p></div>';
    const LIMIT = 12;
    const list = sessions.slice().reverse();
    const shown = showAllHistory ? list : list.slice(0, LIMIT);
    return '<div class="card"><p class="card-title">All sessions</p>' +
      '<div class="history-note">' + ICONS.history + '<span><strong>' + sessions.length + '</strong> sessions saved' +
        (check.v01 ? ' (' + check.v01 + ' from v0.1)' : "") + '. ' +
        (sessions.length > LIMIT ? (showAllHistory ? "Showing all." : "Showing the latest " + LIMIT + ".") : "Showing all.") + '</span></div>' +
      '<ul class="history">' + shown.map(function (s) { return historyRow(s, true); }).join("") + '</ul>' +
      (sessions.length > LIMIT ? '<button class="btn btn-secondary btn-small btn-block" data-act="toggle-history">' + (showAllHistory ? "Show fewer" : "Show all " + sessions.length) + '</button>' : "") +
    '</div>';
  }

  /* ---------- Settings ---------- */
  function renderSettings() {
    const s = BT.storage.getStatus();
    const size = BT.storage.sizeInfo();
    let saveText;
    if (s.mode === "local" && s.lastSaveOk) saveText = '<span class="ok-text">Saving automatically</span>';
    else if (s.mode === "readonly") saveText = '<span class="warn-text">Protected (read-only)</span>';
    else saveText = '<span class="warn-text">Not saving</span>';

    screen.innerHTML =
      '<section class="fade-in">' +
        '<div class="page-head"><p class="label">Preferences</p><h1>Settings</h1></div>' +
        storageBanner() +
        '<div class="card"><p class="card-title">Appearance</p>' +
          '<div class="segmented three" role="radiogroup" aria-label="Theme">' +
            themeButton("light", "Light", ICONS.sun) + themeButton("dark", "Dark", ICONS.moon) + themeButton("auto", "Auto", ICONS.auto) +
          '</div>' +
          '<p class="muted small" style="margin:10px 0 0">Auto follows your device setting.</p>' +
        '</div>' +
        '<div class="card"><p class="card-title">Your progress</p>' +
          '<ul class="info-list">' +
            '<li><span>Status</span>' + saveText + '</li>' +
            '<li><span>Sessions saved</span><strong>' + size.sessions + '</strong></li>' +
            '<li><span>Answers saved</span><strong>' + size.attempts + '</strong></li>' +
            '<li><span>Space used</span><strong>' + size.kilobytes + ' KB</strong></li>' +
          '</ul>' +
          '<button class="btn btn-ghost btn-small" data-act="where">Where is my progress saved?</button>' +
        '</div>' +
        historyCheckCard() +
        '<div class="card" id="backup"><p class="card-title">Data &amp; Backup</p>' +
          '<p class="muted small">Your progress lives only in this browser. Save a backup file now and then, especially before changing phone or clearing your browser.</p>' +
          '<div class="btn-row backup-row">' +
            '<button class="btn btn-primary btn-block" data-act="export"' + (s.mode === "memory" ? " disabled" : "") + '>' + ICONS.download + 'Export progress</button>' +
            '<button class="btn btn-secondary btn-block" data-act="import"' + (s.mode !== "local" ? " disabled" : "") + '>' + ICONS.upload + 'Import progress</button>' +
          '</div>' +
          '<p class="muted small" style="margin:12px 0 0">Export saves a file like <b>' + U.escapeHtml(BT.storage.backupFileName()) + '</b>. Import replaces the progress on this device with a backup file (you will be asked first).</p>' +
        '</div>' +
        '<div class="card"><p class="card-title">Help</p>' +
          '<p class="muted small">If something goes wrong, tap the button below and paste the result into our chat.</p>' +
          '<button class="btn btn-secondary btn-block" data-act="copy-errors">Copy error details</button>' +
        '</div>' +
        '<div class="card"><p class="card-title">Reset</p>' +
          '<p class="muted small">Deletes all saved results and levels on this device. This cannot be undone from inside the app.</p>' +
          '<button class="btn btn-danger-outline btn-block" data-act="reset"' + (s.mode === "readonly" ? " disabled" : "") + '>Reset progress</button>' +
        '</div>' +
        '<div class="card"><p class="card-title">About</p>' +
          '<ul class="info-list">' +
            '<li><span>App</span><strong>' + U.escapeHtml(C.APP_NAME) + '</strong></li>' +
            '<li><span>Version</span><strong>' + C.DISPLAY_VERSION + ' (' + C.APP_VERSION + ')</strong></li>' +
            '<li><span>Save format</span><strong>' + s.schemaVersion + '</strong></li>' +
            '<li><span>Works offline</span><strong>' + (offlineReady ? "Yes" : (swSupported() ? "Not yet" : "Not in this mode")) + '</strong></li>' +
            '<li><span>Opened as app</span><strong>' + (isStandalone() ? "Yes" : "No (browser)") + '</strong></li>' +
          '</ul>' +
          '<p class="muted small">Brain Trainer offers practice games only. Results describe game performance and are not a medical, psychological, intelligence or IQ assessment.</p>' +
          '<p class="muted small">Fonts: Archivo, Inter and IBM Plex Mono (SIL Open Font License).</p>' +
        '</div>' +
      '</section>';

    screen.querySelector('[data-act="where"]').addEventListener("click", function () {
      infoDialog("Where is my progress saved?",
        '<p class="muted">Your results are saved inside this browser on this device. Nothing is sent online.</p>' +
        '<ul class="plain-list">' +
          '<li>Clearing your browser history or site data can delete your progress.</li>' +
          '<li>A different browser or device has separate progress.</li>' +
          '<li>Opening the app in a different way (for example with or without the launcher) also counts as a different place.</li>' +
          '<li>Use Settings \u2192 Data &amp; Backup \u2192 Export progress to keep a copy, or to move your progress to another device.</li>' +
        '</ul>');
    });
    screen.querySelector('[data-act="copy-errors"]').addEventListener("click", copyErrorDetails);
    screen.querySelector('[data-act="export"]').addEventListener("click", exportProgress);
    screen.querySelector('[data-act="import"]').addEventListener("click", function () {
      if (!importInput) return;
      importInput.value = "";
      importInput.click();
    });
    screen.querySelectorAll("[data-theme-choice]").forEach(function (b) {
      b.addEventListener("click", function () {
        const v = b.getAttribute("data-theme-choice");
        BT.storage.setSetting("theme", v);
        applyTheme();
        renderSettings();
        const again = screen.querySelector('[data-theme-choice="' + v + '"]');
        if (again) again.focus();
      });
    });
    bindRestore('[data-act="restore-history"]', {}, "Restore missing history?", "This adds back older sessions found in a safety copy on this device. Nothing you have now will be changed or removed.");
    bindRestore('[data-act="restore-reset"]', { includeReset: true, onlyReset: true }, "Bring back sessions cleared by Reset?",
      "This adds the sessions you cleared with Reset back into your history. Your current levels are not changed. Nothing you have now will be removed.");
    screen.querySelector('[data-act="reset"]').addEventListener("click", function () {
      confirmDialog({
        title: "Reset all progress?",
        body: "This deletes every saved session, level and personal best on this device.",
        confirmText: "Reset progress", cancelText: "Keep progress", danger: true, requireText: "RESET"
      }).then(function (yes) {
        if (!yes) return;
        const ok = BT.storage.resetAll();
        storageStatus = BT.storage.getStatus();
        showUpgradeNote = false;
        toast(ok ? "Progress has been reset." : "Reset could not be completed.");
        go("home");
      });
    });
  }

  function bindRestore(sel, opts, title, body) {
    const btn = screen.querySelector(sel);
    if (!btn) return;
    btn.addEventListener("click", function () {
      confirmDialog({ title: title, body: body, confirmText: "Restore", cancelText: "Not now" }).then(function (yes) {
        if (!yes) return;
        const r = BT.storage.restoreMissingHistory(opts);
        toast(r.ok ? (r.added ? r.added + " session(s) restored." : "Nothing was missing.") : "Restore could not be completed.");
        renderSettings();
      });
    });
  }

  function themeButton(value, label, icon) {
    return '<button class="seg seg-center" role="radio" data-theme-choice="' + value + '" aria-checked="' + (themeChoice() === value) + '">' +
      '<span class="seg-title">' + icon + label + '</span></button>';
  }

  function copyLabel(c) {
    if (c.kind === "upgrade") {
      const v = Number((c.label.match(/v(\d+)/) || [])[1]);
      return v === 1 ? "Backup made before the v0.2 upgrade" : v === 2 ? "Backup made before the v0.4 upgrade" : "Backup made before an upgrade";
    }
    if (c.kind === "reset") return "Backup made before Reset";
    if (c.kind === "restore") return "Backup made before a restore";
    if (c.kind === "unreadable") return "Unreadable save that was set aside";
    if (c.kind === "import") return "Progress before your last import";
    return c.label;
  }

  function historyCheckCard() {
    const h = BT.storage.historyCheck();
    const gameNames = Object.keys(h.byGame).map(function (id) {
      const g = gameInfo(id);
      return '<li><span>' + (g ? g.name : id) + '</span><strong>' + h.byGame[id] + '</strong></li>';
    }).join("");
    const versions = Object.keys(h.byVersion).sort().map(function (v) {
      const parts = v.split(".");
      const name = v === "unknown" ? "Earlier version" : "v" + (parts[2] && parts[2] !== "0" ? v : parts.slice(0, 2).join("."));
      return name + ": " + h.byVersion[v];
    }).join(" · ");
    const copies = h.safetyCopies.map(function (c) {
      let state;
      if (!c.readable) state = "could not be read";
      else if (c.kind === "reset") state = c.missing ? c.missing + " cleared by Reset" : "nothing extra";
      else if (c.kind === "import") state = "kept as a safety copy";
      else state = c.missing ? c.missing + " not in your history" : "all " + c.sessions + " already in your history";
      return '<li><span>' + copyLabel(c) + '</span><strong class="small">' + state + '</strong></li>';
    }).join("");

    const verdict = h.verdict === "missing"
      ? '<div class="verdict warn">' + ICONS.warn + '<div><strong>' + h.restorable + ' session(s) can be restored</strong><span>They are in a backup copy on this device but not in your history.</span></div></div>' +
        '<button class="btn btn-secondary btn-block" data-act="restore-history">Restore missing history</button>'
      : '<div class="verdict good">' + ICONS.okCircle + '<div><strong>Nothing is missing</strong><span>All ' + h.total + ' saved sessions are in your history' +
        (h.safetyCopies.length ? ", and every backup copy has been checked." : ".") + '</span></div></div>';

    return '<div class="card"><p class="card-title">History check</p>' + verdict +
      (h.clearedByReset
        ? '<p class="note" style="margin:12px 0 8px">' + h.clearedByReset + ' older session(s) were cleared when Reset was used. They are kept in a backup copy and are only brought back if you ask.</p>' +
          '<button class="btn btn-ghost btn-small btn-block" data-act="restore-reset">Bring back sessions cleared by Reset</button>'
        : "") +
      (gameNames ? '<p class="field-label">Sessions by game</p><ul class="info-list">' + gameNames + '</ul>' : "") +
      (versions ? '<p class="muted small" style="margin:6px 0 0">By version: ' + versions + '</p>' : "") +
      (copies ? '<p class="field-label">Backup copies on this device</p><ul class="info-list">' + copies + '</ul>' : "") +
    '</div>';
  }

  /* ---------- Error details for troubleshooting ---------- */
  function buildErrorReport() {
    const s = BT.storage.getStatus();
    const lines = [
      C.APP_NAME + " " + C.DISPLAY_VERSION + " (" + C.APP_VERSION + ")",
      "Time: " + U.nowIso(),
      "Opened from: " + location.protocol + "//" + location.host,
      "Browser: " + navigator.userAgent,
      "Screen: " + window.innerWidth + " x " + window.innerHeight,
      "Saving: mode=" + s.mode + ", status=" + s.status + (s.upgradedFrom ? ", upgradedFrom=" + s.upgradedFrom : "") +
        ", lastSaveOk=" + s.lastSaveOk + (s.lastSaveError ? ", error=" + s.lastSaveError : ""),
      "Save format: " + s.schemaVersion + " (app supports " + s.currentSchema + ")",
      "Theme: " + themeChoice() + " (showing " + document.documentElement.getAttribute("data-theme") + ")",
      "App mode: " + (isStandalone() ? "standalone (Home Screen)" : "browser") + ", offline ready: " + offlineReady + ", service worker: " + swState,
      "History: " + JSON.stringify(BT.storage.historyCheck()),
      "",
      "Errors (" + U.errorLog.length + "):"
    ];
    if (!U.errorLog.length) lines.push("None recorded since the app was opened.");
    U.errorLog.forEach(function (e, i) { lines.push((i + 1) + ". [" + e.at + "] " + e.where + ": " + e.message + (e.stack ? " | " + e.stack : "")); });
    return lines.join("\n");
  }

  function copyErrorDetails() {
    const text = buildErrorReport();
    function fallback() {
      infoDialog("Error details",
        '<p class="muted small">Select all the text below, copy it, and paste it into our chat.</p>' +
        '<textarea class="text-area" readonly rows="10">' + U.escapeHtml(text) + '</textarea>');
      const ta = modalRoot.querySelector("textarea");
      if (ta) { ta.focus(); ta.select(); }
    }
    try {
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { toast("Error details copied."); }, fallback);
      else fallback();
    } catch (e) { fallback(); }
  }

  /* ---------- Data & Backup (v0.4.3) ---------- */
  function isIOS() {
    const ua = navigator.userAgent || "";
    return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function exportProgress() {
    let text;
    try { text = JSON.stringify(BT.storage.exportBackup(), null, 2); }
    catch (e) { U.logError("export", e); toast("Export could not be created."); return; }
    const name = BT.storage.backupFileName();
    const blob = new Blob([text], { type: "application/json" });

    // iPhone / iPad: the Share sheet is the reliable way to save a file ("Save to Files").
    try {
      if (isIOS() && typeof File === "function" && navigator.canShare) {
        const file = new File([blob], name, { type: "application/json" });
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: "Brain Trainer backup" }).then(function () {
            toast("Backup ready. Keep the file somewhere safe.");
          }).catch(function (err) {
            if (err && err.name === "AbortError") return;
            downloadBlob(blob, name);
          });
          return;
        }
      }
    } catch (e) { /* fall back to a normal download */ }
    downloadBlob(blob, name);
  }

  function downloadBlob(blob, name) {
    try {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = name; a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
      toast("Backup saved as " + name);
    } catch (e) {
      U.logError("download", e);
      toast("Export could not be saved.");
    }
  }

  function onImportFile() {
    const f = importInput && importInput.files && importInput.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onerror = function () { infoDialog("Backup could not be used", '<p class="muted">The file could not be read. Your current progress has not been changed.</p>'); };
    reader.onload = function () {
      const checked = BT.storage.checkBackupText(String(reader.result || ""));
      if (!checked.ok) {
        infoDialog("Backup could not be used",
          '<p class="muted">' + U.escapeHtml(checked.reason) + '</p><p class="muted small">Your current progress has not been changed.</p>');
        return;
      }
      const i = checked.info;
      const when = i.exportedAt ? U.formatDateTime(i.exportedAt) : "an unknown date";
      confirmDialog({
        title: "Import this backup?",
        body: "Importing this backup will replace your current Brain Trainer progress on this device.<br><br>" +
          "<b>Backup from:</b> " + U.escapeHtml(when) + "<br><b>Contains:</b> " + i.sessions + (i.sessions === 1 ? " session" : " sessions") + ", " + i.answers + " answers" +
          "<br><br>A safety copy of your current progress is kept on this device first.",
        confirmText: "Import", cancelText: "Cancel"
      }).then(function (yes) {
        if (!yes) return;
        const r = BT.storage.importBackup(checked);
        if (!r.ok) {
          infoDialog("Import did not complete", '<p class="muted">' + U.escapeHtml(r.reason) + '</p>');
          return;
        }
        storageStatus = BT.storage.getStatus();
        showUpgradeNote = false;
        applyTheme();
        toast("Backup imported. Welcome back!");
        go("home");
      });
    };
    reader.readAsText(f);
  }
  if (importInput) importInput.addEventListener("change", onImportFile);

  /* ---------- App install + offline support (v0.4.3) ----------
     Registers the service worker (only when opened from a web address, not from a file).
     When a new version is ready, shows "Brain Trainer has been updated" with a Refresh button.
     Updating app files never touches saved progress. */
  let offlineReady = false;
  let swState = "not started";
  let reloading = false;

  function swSupported() { return "serviceWorker" in navigator && (location.protocol === "https:" || location.protocol === "http:"); }
  function isStandalone() {
    return !!((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true);
  }

  function showUpdateBar(worker) {
    if (!updateBar) return;
    updateBar.innerHTML = '<span><b>Brain Trainer has been updated.</b> Refresh to use the new version.</span>' +
      '<button class="btn btn-small btn-primary" data-act="sw-refresh">Refresh</button>';
    updateBar.hidden = false;
    updateBar.querySelector('[data-act="sw-refresh"]').addEventListener("click", function () {
      swState = "updating";
      if (worker) worker.postMessage({ type: "SKIP_WAITING" });
      else location.reload();
    });
  }

  function watchWorker(reg, worker) {
    if (!worker) return;
    worker.addEventListener("statechange", function () {
      if (worker.state === "installed") {
        if (navigator.serviceWorker.controller) { swState = "update waiting"; showUpdateBar(worker); }
        else { offlineReady = true; swState = "active"; }
      }
      if (worker.state === "activated") { offlineReady = true; swState = "active"; }
    });
  }

  function registerServiceWorker() {
    if (!swSupported()) { swState = "not available here"; return; }
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (reloading) return;
      if (swState === "updating") { reloading = true; location.reload(); }
    });
    navigator.serviceWorker.register("sw.js", { scope: "./", updateViaCache: "none" }).then(function (reg) {
      swState = reg.active ? "active" : "installing";
      if (reg.active) offlineReady = true;
      if (reg.waiting && navigator.serviceWorker.controller) { swState = "update waiting"; showUpdateBar(reg.waiting); }
      watchWorker(reg, reg.installing);
      reg.addEventListener("updatefound", function () { watchWorker(reg, reg.installing); });
      // Check for a newer version when the app comes back to the screen, and every 30 minutes.
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState === "visible") reg.update().catch(function () { /* offline */ });
      });
      setInterval(function () { reg.update().catch(function () { /* offline */ }); }, 30 * 60 * 1000);
    }).catch(function (e) {
      swState = "failed: " + (e && e.message ? e.message : e);
      U.logError("sw.register", e);
    });
  }

  /* ---------- Shared click handling ---------- */
  function bindCommon() {
    screen.querySelectorAll("[data-play]").forEach(function (b) { b.addEventListener("click", function () { go("play/" + b.getAttribute("data-play")); }); });
    screen.querySelectorAll("button[data-route]").forEach(function (b) { b.addEventListener("click", function () { go(b.getAttribute("data-route")); }); });
    const dismissD = screen.querySelector('[data-act="dismiss-design"]');
    if (dismissD) dismissD.addEventListener("click", function () {
      showDesignNote = false;
      const n = dismissD.closest(".banner");
      if (n) n.parentNode.removeChild(n);
    });
    const dismiss = screen.querySelector('[data-act="dismiss-note"]');
    if (dismiss) dismiss.addEventListener("click", function () {
      showUpgradeNote = false;
      const n = dismiss.closest(".banner");
      if (n) n.parentNode.removeChild(n);
    });
  }

  /* ---------- Global error capture ---------- */
  window.addEventListener("error", function (e) {
    U.logError("page", e.error || e.message);
    toast("Something went wrong. Settings → Copy error details.");
  });
  window.addEventListener("unhandledrejection", function (e) { U.logError("promise", e.reason); });

  /* ---------- Start the app ---------- */
  function boot() {
    document.title = C.APP_NAME;
    document.getElementById("app-name").textContent = C.APP_NAME;
    document.getElementById("version-pill").textContent = C.DISPLAY_VERSION;
    try {
      storageStatus = BT.storage.init();
    } catch (e) {
      U.logError("storage.init", e);
      screen.innerHTML = '<p class="banner banner-warn">Brain Trainer could not start its save system. Please go to Settings → Copy error details after reloading, or send a screenshot.</p>';
      return;
    }
    if (storageStatus.status === "recovered") toast("Your previous save could not be read. A safety copy was kept and a fresh save was started.");
    if (storageStatus.status === "upgraded") showUpgradeNote = true;
    if (storageStatus.canSave) introduceNewDesign();
    applyTheme();
    watchSystemTheme();
    window.addEventListener("hashchange", render);
    document.addEventListener("touchstart", function () { /* lets :active press effects show on iPhone */ }, { passive: true });
    render();
    registerServiceWorker();
  }

  boot();
})(window.BT);
