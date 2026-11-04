/*
  Brain Trainer - shared game kit.
  One place for the pieces every game uses, so all games look and feel the same:
  icons, number keypad, correct / wrong feedback, screen flashes, confetti,
  and the big celebration screen.
*/
window.BT = window.BT || {};

(function (BT) {
  "use strict";

  const U = BT.util;
  const kit = {};

  /* ---------- Icons (original, simple line drawings) ---------- */
  function svg(path, size, extra) {
    size = size || 22;
    return '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"' + (extra || "") + '>' + path + '</svg>';
  }
  const STAR = '<path d="M12 3.2l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 17l-5.38 2.85 1.03-6L3.3 9.6l6-.9z"/>';
  const HEART = '<path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/>';
  kit.svg = svg;
  kit.icon = {
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 18),
    del: svg('<path d="M9 5h11v14H9l-6-7z"/><path d="M12.5 9.5l5 5M17.5 9.5l-5 5"/>', 24),
    cross: svg('<path d="M7 7l10 10M17 7L7 17"/>', 26),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 16),
    star: svg(STAR, 18, ' class="star-svg"'),
    starSm: svg(STAR, 14, ' class="star-svg"'),
    heart: svg(HEART, 20, ' class="heart-fill"'),
    heartEmpty: svg(HEART, 20),
    lock: svg('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>', 14),
    unlock: svg('<rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 6.8-1.2"/>', 14),
    trophy: svg('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7"/>', 20),
    play: svg('<path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/>', 18),
    arrow: svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 20),
    target: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>', 18),
    skip: svg('<path d="M6 6l7 6-7 6z" fill="currentColor"/><path d="M17 6v12"/>', 18),
    stop: svg('<rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor" stroke="none"/>', 16),
    clock: svg('<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.6M9.5 3h5"/>', 18),
    hourglass: svg('<path d="M3.5 11c2.3 3 5.2 4.5 8.5 4.5s6.2-1.5 8.5-4.5"/><path d="M6.5 14.2L5 16.5M12 15.5v2.7M17.5 14.2l1.5 2.3"/>', 18),  /* "eyes closed": hold it in your head */
    timer: svg('<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 1.5M9.5 2.5h5M12 2.5V6"/>', 18),
    infinity: svg('<path d="M7.5 15.5a3.5 3.5 0 1 1 0-7c3 0 6 7 9 7a3.5 3.5 0 1 0 0-7c-3 0-6 7-9 7z"/>', 18),
    flame: svg('<path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.3 2.2-5.3 3.6-7.4.3 1.6 1.1 2.7 2.2 3.3.2-2.6 1.4-5.2 3.7-7.2.2 2.8 1.4 4.6 2.6 6.3 1 1.4 1.9 3 1.9 5 0 3.6-3.1 6.2-7.5 6.2z"/>', 16),
    digits: svg('<path d="M5 8l2-1.5V17M11 9a2 2 0 1 1 3.3 1.5L11 17h4M18 7h2.5l-1.8 3a2.2 2.2 0 1 1-1.9 3.4"/>', 24),
    plusminus: svg('<path d="M7 4v8M3 8h8M14 17h7M5 20L19 4"/>', 24),
    times: svg('<path d="M7 7l10 10M17 7L7 17"/>', 24),
    grid: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9.3 4v16M14.7 4v16M4 9.3h16M4 14.7h16"/>', 24),
    layers: svg('<path d="M12 4l8 4-8 4-8-4z"/><path d="M4 12l8 4 8-4M4 16l8 4 8-4"/>', 24),
    focus: svg('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>', 24)
  };

  /* Gradient definitions used by the tick and the hold ring (added once). */
  kit.ensureDefs = function () {
    if (document.getElementById("bt-defs")) return;
    const d = document.createElement("div");
    d.id = "bt-defs";
    d.setAttribute("aria-hidden", "true");
    d.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    d.innerHTML = '<svg width="0" height="0"><defs>' +
      '<linearGradient id="okGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#23A05A"/><stop offset="1" stop-color="#23A05A"/></linearGradient>' +
      '<linearGradient id="holdGrad" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3B5BDB"/><stop offset="1" stop-color="#3B5BDB"/></linearGradient>' +
      '</defs></svg>';
    document.body.appendChild(d);
  };

  kit.starRow = function (n, cls) {
    let s = "";
    for (let i = 1; i <= 3; i++) s += '<span class="' + cls + (i <= n ? " on" : "") + '">' + kit.icon.star + '</span>';
    return s;
  };

  /* ---------- Number keypad ---------- */
  kit.keypadHtml = function (opts) {
    opts = opts || {};
    let keys = "";
    ["1", "2", "3", "4", "5", "6", "7", "8", "9"].forEach(function (k) {
      keys += '<button class="key" data-key="' + k + '">' + k + '</button>';
    });
    keys += '<button class="key key-soft" data-key="del" aria-label="Delete last digit">' + kit.icon.del + '</button>';
    keys += '<button class="key" data-key="0">0</button>';
    keys += '<button class="key key-ok" data-key="ok" aria-label="Submit answer" disabled>OK</button>';
    return '<div class="keypad' + (opts.compact ? " compact" : "") + '">' + keys + '</div>';
  };

  /* Calls onKey("0".."9" | "del" | "ok"). Keypad buttons never steal keyboard focus. */
  kit.bindKeypad = function (root, onKey) {
    root.querySelectorAll(".key").forEach(function (b) {
      b.addEventListener("mousedown", function (e) { e.preventDefault(); });
      b.addEventListener("click", function () { onKey(b.getAttribute("data-key")); });
    });
  };

  /* ---------- Screen flash (edge glow) ---------- */
  kit.flash = function (kind) {
    if (U.prefersReducedMotion()) return;
    const f = document.createElement("div");
    f.className = "flash " + kind;
    f.setAttribute("aria-hidden", "true");
    document.body.appendChild(f);
    setTimeout(function () { if (f.parentNode) f.parentNode.removeChild(f); }, 1300);
  };

  /* ---------- Correct answer (big version, used by Number Recall) ---------- */
  kit.correctHtml = function (word, chips) {
    let burst = "";
    for (let i = 0; i < 16; i++) burst += '<span class="burst-dot" style="--a:' + Math.round(i * 22.5) + 'deg;--d:' + (i % 2 ? 66 : 88) + 'px"></span>';
    return '<div class="ok-mark"><span class="ok-ring"></span><span class="ok-ring r2"></span>' + burst +
        '<svg class="ok-svg" viewBox="0 0 80 80" aria-hidden="true"><circle class="ok-circle" cx="40" cy="40" r="34"/><path class="ok-tick" d="M25 41.5l10 10 20-22"/></svg>' +
      '</div>' +
      '<p class="ok-word">' + U.escapeHtml(word) + '</p>' +
      '<div class="ok-chips">' + (chips || []).join("") + '</div>';
  };

  /* ---------- Wrong answer: broken heart ---------- */
  kit.brokenHeartHtml = function () {
    return '<span class="broken" aria-hidden="true"><i>' + kit.icon.heart + '</i><i>' + kit.icon.heart + '</i></span>';
  };

  /* ---------- Confetti ---------- */
  kit.removeConfetti = function () {
    document.querySelectorAll(".confetti").forEach(function (c) { if (c.parentNode) c.parentNode.removeChild(c); });
  };

  kit.confetti = function (count) {
    if (U.prefersReducedMotion()) return;
    kit.removeConfetti();
    const colours = ["#3B5BDB", "#F0694A", "#F4B731", "#1BA597", "#7B61E0", "#3FA94E", "#FFFCF6"];   /* the flat game colours + paper */
    const layer = document.createElement("div");
    layer.className = "confetti";
    layer.setAttribute("aria-hidden", "true");
    const n = count || 150;
    let html = "";
    for (let i = 0; i < n; i++) {
      const side = i % 3; // 0 left cannon, 1 right cannon, 2 top rain
      let pos, x1, y1;
      if (side === 2) {
        pos = "left:" + U.randomInt(5, 95) + "%;top:-12px";
        x1 = U.randomInt(-40, 40); y1 = U.randomInt(40, 160);
      } else {
        pos = (side === 0 ? "left:2%" : "right:2%") + ";bottom:8%";
        x1 = (side === 0 ? 1 : -1) * U.randomInt(60, 300); y1 = -U.randomInt(300, 640);
      }
      html += '<i style="' + pos + ';background:' + colours[i % colours.length] +
        ';--x1:' + x1 + 'px;--y1:' + y1 + 'px;--x2:' + (x1 + U.randomInt(-60, 60)) + 'px;--r:' + U.randomInt(240, 1000) + 'deg' +
        ';animation-delay:' + (side === 2 ? U.randomInt(150, 700) : U.randomInt(0, 240)) + 'ms;animation-duration:' + U.randomInt(1800, 2900) + 'ms' +
        ';width:' + U.randomInt(8, 13) + 'px;height:' + U.randomInt(8, 16) + 'px' + (i % 5 === 0 ? ";border-radius:50%" : "") + '"></i>';
    }
    layer.innerHTML = html;
    document.body.appendChild(layer);
    setTimeout(function () { if (layer.parentNode) layer.parentNode.removeChild(layer); }, 3800);
  };

  /*
    ---------- Big celebration card ----------
    opts: kicker, medalLabel, medalValue (or medalIcon), title, stars (0-3 or null),
          sub, unlock {badge, label, title, sub}, highlights [html], question, buttons (html)
  */
  kit.celebrationHtml = function (o) {
    const medalInner = o.medalIcon
      ? o.medalIcon
      : '<div><span>' + U.escapeHtml(o.medalLabel || "") + '</span><strong>' + U.escapeHtml(String(o.medalValue)) + '</strong></div>';
    let unlock = "";
    if (o.unlock) {
      unlock = '<div class="unlock">' +
        '<span class="unlock-badge">' + U.escapeHtml(String(o.unlock.badge)) + '<span class="lock-ic">' + kit.icon.unlock + '</span></span>' +
        '<span class="unlock-text"><span class="label">' + U.escapeHtml(o.unlock.label || "Unlocked") + '</span>' +
        '<strong>' + U.escapeHtml(o.unlock.title) + '</strong><span class="muted">' + U.escapeHtml(o.unlock.sub || "") + '</span></span>' +
      '</div>';
    }
    const hl = (o.highlights && o.highlights.length) ? '<ul class="highlights">' + o.highlights.map(function (h) { return '<li class="hl">' + h + '</li>'; }).join("") + '</ul>' : "";
    return '<section class="game celebrate">' +
      '<div class="win">' +
        '<span class="win-rays" aria-hidden="true"></span><span class="win-glow" aria-hidden="true"></span>' +
        '<span class="shock" aria-hidden="true"></span><span class="shock s2" aria-hidden="true"></span>' +
        '<p class="win-kicker">' + U.escapeHtml(o.kicker || "") + '</p>' +
        '<div class="medal" aria-hidden="true">' + medalInner + '</div>' +
        '<h1 class="win-title">' + U.escapeHtml(o.title) + '</h1>' +
        (o.stars === null || o.stars === undefined ? "" : '<div class="win-stars" aria-label="' + o.stars + ' of 3 stars">' + kit.starRow(o.stars, "win-star") + '</div>') +
        (o.sub ? '<p class="win-sub">' + o.sub + '</p>' : "") +
      '</div>' +
      unlock + hl +
      (o.question ? '<p class="next-q">' + U.escapeHtml(o.question) + '</p>' : "") +
      '<div class="btn-row">' + (o.buttons || "") + '</div>' +
    '</section>';
  };

  /* Starts the timed parts of a celebration. `later` is the game's own timer function. */
  kit.playCelebration = function (root, later) {
    root.querySelectorAll(".win-star.on").forEach(function (s, i) { s.style.animationDelay = (560 + i * 200) + "ms"; });
    U.vibrate([20, 60, 40]);
    later(function () { kit.flash("big"); }, 420);
    later(function () { kit.confetti(160); }, 480);
  };

  /* Clean up anything a game may have left on the page. */
  kit.cleanup = function () {
    kit.removeConfetti();
    document.querySelectorAll(".flash").forEach(function (f) { if (f.parentNode) f.parentNode.removeChild(f); });
  };

  BT.kit = kit;
})(window.BT);
