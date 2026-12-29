/*
  Brain Trainer - Full Table race (new in v0.6, used by Times Tables).

  One table, x1 to x12, in order, against the clock.
  - The box moves on by itself once you have typed as many digits as the answer has.
  - Nothing is marked until the end. Then right = green, wrong = red, tap red for a tip.
  - Points: 10 per right answer. All 12 right adds 1 point per second under 60.

  This file only handles the screen. times-tables.js saves the result.
*/
window.BT = window.BT || {};

(function (BT) {
  "use strict";

  const U = BT.util;
  const K = BT.kit;
  const I = K.icon;

  const SIZE = 12;
  const BONUS_UNDER_S = 60;
  const LAST_PAUSE_MS = 500;   // short moment to fix a typo in the very last box

  function points(correct, ms) {
    return correct * 10 + (correct === SIZE ? Math.max(0, Math.floor(BONUS_UNDER_S - ms / 1000)) : 0);
  }

  function sheetHtml(table, cell) {
    let out = "";
    for (let n = 1; n <= SIZE; n++) out += cell(n, '<span>' + table + ' \u00D7 ' + n + ' =</span>');
    return '<div class="sheet">' + out + '</div>';
  }

  /* opts: table, onFinish(result), onQuit() */
  function start(root, ctx, opts) {
    const table = opts.table;
    const typed = [];
    const spent = [];                 // time used on each box
    for (let i = 0; i < SIZE; i++) { typed.push(""); spent.push(0); }
    let at = 0;
    let ended = false, asking = false, destroyed = false;
    let lastTimer = null;
    const t0 = performance.now();
    let pausedFor = 0, pauseStart = 0, markedAt = 0;
    const startedAt = U.nowIso();

    function elapsed() { return (pauseStart || performance.now()) - t0 - pausedFor; }
    function answer(i) { return String(table * (i + 1)); }

    ctx.setPlaying(true);
    root.innerHTML =
      '<section class="game play full t-tt">' +
        '<div class="play-top">' +
          '<span class="pill">Table \u00D7' + table + '<small>Full table</small></span>' +
          '<button class="btn-end" data-act="end">' + I.close + '<span>End</span></button>' +
        '</div>' +
        '<p class="sheet-clock" data-el="clock">0.0 s</p>' +
        sheetHtml(table, function (n, q) { return '<div class="scell" data-i="' + (n - 1) + '">' + q + '<b></b></div>'; }) +
        K.keypadHtml({ compact: true }) +
      '</section>';

    const clock = root.querySelector('[data-el="clock"]');
    const cells = Array.prototype.slice.call(root.querySelectorAll(".scell"));
    const ticker = setInterval(function () { if (!pauseStart) clock.textContent = U.formatSeconds(elapsed()); }, 100);

    function draw() {
      cells.forEach(function (c, i) {
        c.querySelector("b").textContent = typed[i];
        c.classList.toggle("now", i === at);
      });
    }

    function mark() { const now = elapsed(); spent[at] += now - markedAt; markedAt = now; }

    function cancelLast() { if (lastTimer) { clearTimeout(lastTimer); lastTimer = null; } }

    function press(k) {
      if (ended || asking || k === "ok") return;
      if (k === "del") {
        cancelLast();
        if (typed[at]) typed[at] = typed[at].slice(0, -1);
        else if (at > 0) { mark(); at -= 1; typed[at] = ""; }
        draw();
        return;
      }
      if (typed[at].length >= answer(at).length) return;
      typed[at] += k;
      if (typed[at].length === answer(at).length) {
        if (at < SIZE - 1) { mark(); at += 1; }
        else { const ms = Math.round(elapsed()); lastTimer = setTimeout(function () { finish(ms); }, LAST_PAUSE_MS); }
      }
      draw();
    }

    function stop() {
      ended = true;
      clearInterval(ticker);
      cancelLast();
      document.removeEventListener("keydown", onKey);
    }

    function finish(ms) {
      if (ended || asking) return;
      spent[at] += Math.max(0, ms - markedAt);
      stop();
      const answers = typed.map(function (v, i) {
        return { factor: i + 1, given: Number(v), answer: table * (i + 1), correct: v === answer(i), responseMs: Math.round(spent[i]) };
      });
      const correct = answers.filter(function (a) { return a.correct; }).length;
      U.vibrate(15);
      opts.onFinish({ table: table, answers: answers, correct: correct, elapsedMs: ms, points: points(correct, ms), startedAt: startedAt, endedAt: U.nowIso() });
    }

    function askToEnd() {
      if (ended || asking) return;
      asking = true;
      cancelLast();
      pauseStart = performance.now();
      ctx.confirm({
        title: "End this race?",
        body: "This table will not be saved. Your past results are safe.",
        confirmText: "End race", cancelText: "Keep going", danger: true
      }).then(function (yes) {
        if (destroyed || ended) return;
        asking = false;
        pausedFor += performance.now() - pauseStart;
        pauseStart = 0;
        if (yes) { stop(); opts.onQuit(); return; }
        // The last box was already filled: finish now.
        if (at === SIZE - 1 && typed[at].length === answer(at).length) finish(Math.round(elapsed()));
      });
    }

    function onKey(e) {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); press("del"); }
      else if (e.key === "Escape") askToEnd();
    }
    document.addEventListener("keydown", onKey);
    K.bindKeypad(root, press);
    root.querySelector('[data-act="end"]').addEventListener("click", askToEnd);
    draw();
    window.scrollTo(0, 0);

    return { destroy: function () { destroyed = true; stop(); } };
  }

  /* The marked sheet on the results screen. Tap a red box to see its tip. */
  function reviewHtml(r) {
    return sheetHtml(r.table, function (n, q) {
      const a = r.answers[n - 1];
      return a.correct
        ? '<div class="scell ok">' + q + '<b>' + a.given + '</b></div>'
        : '<button type="button" class="scell bad" data-tip="' + n + '" aria-label="' + r.table + ' times ' + n + ', you typed ' + a.given + ', answer ' + a.answer + '. Show tip">' +
            q + '<b><s>' + a.given + '</s> ' + a.answer + '</b></button>';
    }) + '<div class="sheet-tip" aria-live="polite"></div>';
  }

  function bindReview(root, r) {
    const box = root.querySelector(".sheet-tip");
    root.querySelectorAll("[data-tip]").forEach(function (b) {
      b.addEventListener("click", function () {
        const n = Number(b.getAttribute("data-tip"));
        const t = BT.coach.tipFor({ meta: { qtype: "std", table: r.table, factor: n }, answer: r.table * n });
        box.innerHTML = '<div class="tip-card"><p class="tip-q">' + r.table + ' \u00D7 ' + n + ' = ' + r.table * n + '</p>' +
          '<p class="tip-title">' + U.escapeHtml(t.title) + '</p><p class="muted small">' + U.escapeHtml(t.sub) + '</p>' +
          t.steps.map(function (st) { return '<p class="tip-step"><b>' + U.escapeHtml(st.e) + '</b><small>' + U.escapeHtml(st.n) + '</small></p>'; }).join("") + '</div>';
        box.scrollIntoView({ block: "nearest", behavior: "smooth" });
      });
    });
  }

  BT.fullTable = { start: start, reviewHtml: reviewHtml, bindReview: bindReview, points: points };
})(window.BT);
