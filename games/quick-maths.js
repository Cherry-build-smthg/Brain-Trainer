/*
  Brain Trainer - GAME: Quick Maths (new in v0.4)

  - Addition, subtraction, multiplication and division (choose any mix).
  - v0.5: no levels to pick and nothing locked. Each operation has its own hidden
      difficulty (1-8) that goes up after 3 right in a row and down after 2 misses in a row.
      Operations you miss more are asked more often.
  - Play (endless, Skip allowed) is the main button. 60-second challenge is an extra.
  - Every answer is saved: operation, numbers, your answer, right / wrong / skipped, time.
*/
window.BT = window.BT || {};
BT.games = BT.games || {};

(function (BT) {
  "use strict";

  const U = BT.util;
  const K = BT.kit;
  const I = K.icon;

  const GAME_ID = "quick-maths";
  const MAX_LEVEL = 8;
  const COUNTDOWN_MS = 60000;
  const UP_AFTER = 3;
  const DOWN_AFTER = 2;
  const OPS = ["add", "sub", "mul", "div"];
  const SYMBOL = { add: "+", sub: "\u2212", mul: "\u00D7", div: "\u00F7" };
  const OP_NAME = { add: "Addition", sub: "Subtraction", mul: "Multiplication", div: "Division" };

  /* Number ranges per level: [aMin, aMax, bMin, bMax] */
  const ADD = { 1: [1, 9, 1, 9], 2: [2, 20, 2, 9], 3: [10, 50, 2, 20], 4: [10, 99, 10, 50], 5: [20, 99, 20, 99], 6: [100, 300, 10, 99], 7: [100, 999, 10, 200], 8: [100, 999, 100, 999] };
  const MUL = { 1: [2, 5, 2, 5], 2: [2, 9, 2, 5], 3: [2, 10, 2, 10], 4: [2, 12, 2, 12], 5: [11, 20, 2, 9], 6: [12, 30, 3, 9], 7: [20, 99, 3, 9], 8: [11, 25, 11, 19] };
  const DEFAULTS = { lastMode: "countdown", lastLevel: 1, unlocked: 1, ops: OPS.slice(), levels: {}, opStats: {}, tier: {}, best60: 0, runs: 0, lastPlayedAt: null };

  function load() {
    const s = BT.storage.getGame(GAME_ID, DEFAULTS);
    s.unlocked = U.clamp(Math.floor(Number(s.unlocked) || 1), 1, MAX_LEVEL);
    s.lastLevel = U.clamp(Math.floor(Number(s.lastLevel) || 1), 1, s.unlocked);
    s.lastMode = s.lastMode === "open" ? "open" : "countdown";
    if (!Array.isArray(s.ops) || !s.ops.length) s.ops = OPS.slice();
    s.ops = s.ops.filter(function (o) { return OPS.indexOf(o) >= 0; });
    if (!s.ops.length) s.ops = OPS.slice();
    // Start each operation from the level reached before v0.5.
    const tier = {};
    OPS.forEach(function (o) { tier[o] = U.clamp(Math.floor(Number((s.tier || {})[o]) || s.lastLevel), 1, MAX_LEVEL); });
    s.tier = tier;
    return s;
  }

  /* ---------- Question maker ---------- */
  function makeQuestion(level, op, last) {
    let q, guard = 0;
    do {
      const r = (op === "add" || op === "sub") ? ADD[level] : MUL[level];
      let a, b, ans;
      if (op === "add") { a = U.randomInt(r[0], r[1]); b = U.randomInt(r[2], r[3]); if (Math.random() < .5) { const t = a; a = b; b = t; } ans = a + b; }
      else if (op === "sub") { b = U.randomInt(r[2], r[3]); ans = U.randomInt(r[0], r[1]); a = ans + b; }
      else if (op === "mul") { a = U.randomInt(r[0], r[1]); b = U.randomInt(r[2], r[3]); if (Math.random() < .5) { const t = a; a = b; b = t; } ans = a * b; }
      else { b = U.randomInt(r[2], r[3]); ans = U.randomInt(r[0], r[1]); a = ans * b; }
      const text = a + " " + SYMBOL[op] + " " + b;
      q = {
        text: text,
        html: '<span>' + a + '</span><span class="op">' + SYMBOL[op] + '</span><span>' + b + '</span>',
        answer: ans,
        meta: { op: op, a: a, b: b, level: level }
      };
      guard++;
    } while (last && q.text === last && guard < 8);
    return q;
  }

  /* Operations answered wrong more often get a bigger share of the questions. */
  function opWeight(stats) {
    const answered = stats ? (stats.correct || 0) + (stats.wrong || 0) : 0;
    return answered < 5 ? 2 : 1 + 3 * ((stats.wrong || 0) / answered);
  }

  /* ------------------------------------------------------------------ */
  function start(root, ctx) {
    K.ensureDefs();
    let saved = load();
    let mode = saved.lastMode;
    let ops = saved.ops.slice();
    let runner = null;
    let timers = [];
    let destroyed = false;
    let keyHandler = null;

    function later(fn, ms) { const t = setTimeout(function () { if (!destroyed) fn(); }, ms); timers.push(t); return t; }
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function onKeyDown(e) { if (keyHandler && !destroyed) keyHandler(e); }
    document.addEventListener("keydown", onKeyDown);

    function stopRunner() { if (runner) { runner.destroy(); runner = null; } }

    /* ======================= SETUP ======================= */
    function renderSetup() {
      stopRunner();
      K.cleanup();
      clearTimers();
      ctx.setPlaying(false);
      saved = load();
      let opChips = "";
      OPS.forEach(function (o) {
        const on = ops.indexOf(o) >= 0;
        opChips += '<button class="tchip" data-op="' + o + '" aria-pressed="' + on + '" aria-label="' + OP_NAME[o] + '">' + SYMBOL[o] + '</button>';
      });

      root.innerHTML =
        '<section class="game t-qm fade-in">' +
          '<div class="game-head">' +
            '<button class="icon-btn" data-act="back" aria-label="Back">' + I.back + '</button>' +
            '<div><p class="label">Maths</p><h1>Quick Maths</h1></div>' +
            '<span class="game-badge" aria-hidden="true">' + I.plusminus + '</span>' +
          '</div>' +

          '<div class="setup-hero">' +
            '<p class="sh-title">Keep going as long as you like</p>' +
            '<div class="sh-meta"><span>' + I.infinity + 'Gets harder as you improve</span>' +
              '<span>' + (saved.best60 ? "60 s best " + saved.best60 : "No 60 s best yet") + '</span></div>' +
            '<button class="btn btn-white btn-big btn-block" data-act="play">' + I.play + 'Play</button>' +
            '<button class="btn btn-secondary btn-block btn-timed" data-act="play60">' + I.timer + '60-second challenge</button>' +
          '</div>' +

          '<p class="field-label">Operations</p>' +
          '<div class="chips" role="group" aria-label="Operations">' + opChips + '</div>' +
        '</section>';

      root.querySelector('[data-act="back"]').addEventListener("click", function () { ctx.exit(); });
      root.querySelector('[data-act="play"]').addEventListener("click", function () { mode = "open"; play(); });
      root.querySelector('[data-act="play60"]').addEventListener("click", function () { mode = "countdown"; play(); });
      root.querySelectorAll("[data-op]").forEach(function (b) {
        b.addEventListener("click", function () {
          const o = b.getAttribute("data-op");
          const i = ops.indexOf(o);
          if (i >= 0) { if (ops.length === 1) { ctx.toast("Keep at least one operation."); return; } ops.splice(i, 1); }
          else ops = OPS.filter(function (x) { return x === o || ops.indexOf(x) >= 0; });
          persistChoice(); renderSetup(); focusSel('[data-op="' + o + '"]');
        });
      });
      keyHandler = function (e) {
        const t = e.target;
        if (e.key === "Enter" && !(t && (t.tagName === "BUTTON" || t.tagName === "INPUT"))) { e.preventDefault(); mode = "open"; play(); }
      };
    }

    function focusSel(sel) { const el = root.querySelector(sel); if (el && !el.disabled) el.focus(); }

    function persistChoice() { BT.storage.updateGame(GAME_ID, { lastMode: mode, ops: ops.slice() }); }

    /* ======================= PLAY ======================= */
    function play() {
      persistChoice();
      keyHandler = null;
      K.cleanup();
      let last = null;
      const runOps = ops.slice(), runMode = mode;
      const tier = Object.assign({}, saved.tier);
      const up = {}, down = {};
      const weights = runOps.map(function (o) { return opWeight(saved.opStats[o]); });
      runner = BT.mathsRun.start(root, ctx, {
        theme: "t-qm", gameId: GAME_ID, title: "Quick Maths",
        subtitle: runOps.map(function (o) { return SYMBOL[o]; }).join(" ") + " · " + (runMode === "countdown" ? "60 seconds" : "Endless"),
        mode: runMode, durationMs: COUNTDOWN_MS,
        next: function () {
          const op = BT.coach.weightedPick(runOps, weights);
          const q = makeQuestion(tier[op], op, last); last = q.text; return q;
        },
        onAnswer: function (q, result) {
          const o = q.meta.op;
          if (result === "correct") {
            down[o] = 0; up[o] = (up[o] || 0) + 1;
            if (up[o] >= UP_AFTER && tier[o] < MAX_LEVEL) { tier[o] += 1; up[o] = 0; }
          } else {
            up[o] = 0; down[o] = (down[o] || 0) + 1;
            if (down[o] >= DOWN_AFTER && tier[o] > 1) { tier[o] -= 1; down[o] = 0; }
          }
        },
        onFinish: function (r) { runner = null; finishRun(r, runOps, runMode, tier); },
        onQuit: function () { runner = null; renderSetup(); }
      });
    }

    /* ======================= SAVE + RESULTS ======================= */
    function finishRun(r, runOps, runMode, tier) {
      saved = load();
      let newBest = false, best60 = Number(saved.best60) || 0;
      if (runMode === "countdown" && r.correct > best60) { newBest = best60 > 0; best60 = r.correct; }

      // Per-operation totals (kept even if old raw answers are trimmed one day).
      const opStats = JSON.parse(JSON.stringify(saved.opStats || {}));
      r.attempts.forEach(function (a) {
        const o = opStats[a.op] || { attempts: 0, correct: 0, wrong: 0, skipped: 0, correctMsTotal: 0 };
        o.attempts += 1;
        if (a.result === "correct") { o.correct += 1; o.correctMsTotal += a.responseMs; }
        else if (a.result === "wrong") o.wrong += 1; else o.skipped += 1;
        opStats[a.op] = o;
      });

      const sessionSaved = r.attempts.length ? BT.storage.recordSession({
        gameId: GAME_ID, mode: runMode, source: "free", startedAt: r.startedAt, endedAt: r.endedAt, completed: true,
        endedBy: r.endedBy, ops: runOps, durationMs: r.durationMs, elapsedMs: r.elapsedMs,
        attempted: r.attempted, correctCount: r.correct, wrongCount: r.wrong, skippedCount: r.skipped,
        accuracy: r.accuracy, avgCorrectMs: r.avgCorrectMs, bestStreak: r.bestStreak
      }, r.attempts.map(function (a) { return Object.assign({ mode: runMode }, a); })) : true;

      BT.storage.updateGame(GAME_ID, {
        opStats: opStats, tier: tier, best60: best60, lastMode: runMode, ops: runOps,
        runs: (Number(saved.runs) || 0) + 1, lastPlayedAt: U.nowIso()
      });
      saved = load();
      ctx.setPlaying(true);

      root.innerHTML =
        '<section class="game results t-qm">' +
          '<div class="res-card">' +
            '<p class="label">' + (runMode === "countdown" ? "60-second challenge" : "Endless") + '</p>' +
            '<h1>' + (newBest ? "New best!" : r.endedBy === "time" ? "Time's up!" : "Nice work!") + '</h1>' +
            '<p class="res-big">' + r.correct + '<small> correct</small></p>' +
            '<p class="res-cap">' + (runMode === "countdown" ? "in 60 seconds" : "in " + U.formatClock(r.elapsedMs) + " · " + r.attempted + " questions") + '</p>' +
            BT.coach.rankHtml(r.correct) +
            BT.mathsRun.statsGrid(r) +
          '</div>' +
          (sessionSaved ? "" : '<p class="banner banner-warn">This result could not be saved on this device.</p>') +
          '<div class="btn-row"><button class="btn btn-game btn-big" data-act="again">Keep playing</button>' +
            '<button class="btn btn-secondary" data-act="finish">Finish for now</button></div>' +
        '</section>';
      root.querySelector('[data-act="again"]').addEventListener("click", function () { mode = runMode; ops = runOps.slice(); play(); });
      root.querySelector('[data-act="finish"]').addEventListener("click", renderSetup);
      root.querySelector('[data-act="again"]').focus({ preventScroll: true });
    }

    function destroy() {
      destroyed = true;
      stopRunner();
      clearTimers();
      document.removeEventListener("keydown", onKeyDown);
      K.cleanup();
      ctx.setPlaying(false);
    }

    renderSetup();
    return { destroy: destroy };
  }

  /* ---------- Read-only summary for Home and Progress ---------- */
  function summary() {
    const s = load();
    return { lastMode: s.lastMode, opStats: s.opStats, tier: s.tier, best60: Number(s.best60) || 0, runs: BT.storage.getSessions(GAME_ID).length, ops: s.ops };
  }

  BT.games[GAME_ID] = {
    id: GAME_ID, name: "Quick Maths", skill: "Mental Maths", start: start, summary: summary,
    OPS: OPS, SYMBOL: SYMBOL, OP_NAME: OP_NAME, MAX_LEVEL: MAX_LEVEL
  };
})(window.BT);
