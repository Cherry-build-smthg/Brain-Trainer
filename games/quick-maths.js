/*
  Brain Trainer - GAME: Quick Maths (new in v0.4)

  - Addition, subtraction, multiplication and division (choose any mix).
  - 8 difficulty levels. A level makes the NUMBERS bigger for every operation.
      Subtraction answers are never negative. Division answers are always whole numbers.
  - Unlock the next level: in one run, get at least 15 right with 85% accuracy or better.
  - Modes: Countdown (60 s) or Open Run (no time limit, Skip allowed).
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
  const UNLOCK_CORRECT = 15;
  const UNLOCK_ACCURACY = 85;
  const OPS = ["add", "sub", "mul", "div"];
  const SYMBOL = { add: "+", sub: "\u2212", mul: "\u00D7", div: "\u00F7" };
  const OP_NAME = { add: "Addition", sub: "Subtraction", mul: "Multiplication", div: "Division" };

  /* Number ranges per level: [aMin, aMax, bMin, bMax] */
  const ADD = { 1: [1, 9, 1, 9], 2: [2, 20, 2, 9], 3: [10, 50, 2, 20], 4: [10, 99, 10, 50], 5: [20, 99, 20, 99], 6: [100, 300, 10, 99], 7: [100, 999, 10, 200], 8: [100, 999, 100, 999] };
  const MUL = { 1: [2, 5, 2, 5], 2: [2, 9, 2, 5], 3: [2, 10, 2, 10], 4: [2, 12, 2, 12], 5: [11, 20, 2, 9], 6: [12, 30, 3, 9], 7: [20, 99, 3, 9], 8: [11, 25, 11, 19] };
  const LEVEL_HINT = {
    1: "Small numbers up to 10", 2: "Numbers up to 20", 3: "Two-digit + small numbers", 4: "Two-digit numbers, tables to 12",
    5: "Bigger two-digit numbers", 6: "Hundreds, teens × units", 7: "Three-digit numbers, 2-digit × 1-digit", 8: "Three-digit numbers, teens × teens"
  };

  const DEFAULTS = { lastMode: "countdown", lastLevel: 1, unlocked: 1, ops: OPS.slice(), levels: {}, opStats: {}, runs: 0, lastPlayedAt: null };

  function load() {
    const s = BT.storage.getGame(GAME_ID, DEFAULTS);
    s.unlocked = U.clamp(Math.floor(Number(s.unlocked) || 1), 1, MAX_LEVEL);
    s.lastLevel = U.clamp(Math.floor(Number(s.lastLevel) || 1), 1, s.unlocked);
    s.lastMode = s.lastMode === "open" ? "open" : "countdown";
    if (!Array.isArray(s.ops) || !s.ops.length) s.ops = OPS.slice();
    s.ops = s.ops.filter(function (o) { return OPS.indexOf(o) >= 0; });
    if (!s.ops.length) s.ops = OPS.slice();
    return s;
  }

  /* ---------- Question maker ---------- */
  function makeQuestion(level, ops, last) {
    let q, guard = 0;
    do {
      const op = U.pick(ops);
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

  function example(level, ops) { return makeQuestion(level, ops).text; }

  /* ------------------------------------------------------------------ */
  function start(root, ctx) {
    K.ensureDefs();
    let saved = load();
    let mode = saved.lastMode;
    let level = saved.lastLevel;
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
      level = U.clamp(level, 1, saved.unlocked);
      const lv = saved.levels[String(level)] || {};
      const best = Number(lv.bestCountdown) || 0;

      let chips = "";
      for (let l = 1; l <= MAX_LEVEL; l++) {
        const locked = l > saved.unlocked;
        const done = !!(saved.levels[String(l)] && saved.levels[String(l)].passed);
        let cls = "lchip" + (locked ? " locked" : done ? " cleared" : " open") + (l === level ? " sel" : "");
        chips += '<span role="listitem"><button class="' + cls + '" ' + (locked ? "disabled " : 'data-level="' + l + '" ') +
          'aria-label="Level ' + l + (locked ? ", locked" : done ? ", passed" : "") + '"' + (l === level ? ' aria-current="true"' : "") + '>' +
          (locked ? I.lock : "") + '<span class="lchip-num">' + l + '</span>' + (done && !locked ? '<span class="lchip-stars">' + I.check + '</span>' : "") + '</button></span>';
      }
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

          '<div class="segmented" role="radiogroup" aria-label="Mode">' +
            modeButton("countdown", "Countdown", "60 seconds, go fast") +
            modeButton("open", "Open Run", "No time limit · Skip") +
          '</div>' +

          '<div class="setup-hero">' +
            '<span class="sh-big" aria-hidden="true">' + SYMBOL[ops[0]] + '</span>' +
            '<div class="sh-row">' +
              '<div><p class="sh-kicker">' + ops.map(function (o) { return SYMBOL[o]; }).join(" ") + ' · ' + (mode === "countdown" ? "Countdown" : "Open Run") + '</p>' +
              '<p class="sh-title">' + U.escapeHtml(LEVEL_HINT[level]) + '</p></div>' +
              '<div class="sh-level"><span>Level</span><b>' + level + '</b></div>' +
            '</div>' +
            '<div class="sh-meta">' +
              '<span>e.g. ' + U.escapeHtml(example(level, ops)) + '</span>' +
              (mode === "countdown" ? '<span>' + I.trophy.replace('width="20" height="20"', 'width="15" height="15"') + (best ? "Best " + best : "No best yet") + '</span>' : '<span>' + I.infinity + 'Stop any time</span>') +
            '</div>' +
            '<button class="btn btn-white btn-big btn-block" data-act="play">' + I.play + 'Start</button>' +
          '</div>' +

          '<p class="field-label">Operations</p>' +
          '<div class="chips" role="group" aria-label="Operations">' + opChips + '</div>' +

          '<p class="field-label">Difficulty level</p>' +
          '<div class="level-path" role="list">' + chips + '</div>' +
          '<p class="hint">' + (saved.unlocked < MAX_LEVEL
            ? "Unlock the next level: get " + UNLOCK_CORRECT + " right with " + UNLOCK_ACCURACY + "% accuracy in one run."
            : "All levels unlocked.") + '</p>' +
        '</section>';

      root.querySelector('[data-act="back"]').addEventListener("click", function () { ctx.exit(); });
      root.querySelector('[data-act="play"]').addEventListener("click", play);
      root.querySelectorAll("[data-mode]").forEach(function (b) {
        b.addEventListener("click", function () { mode = b.getAttribute("data-mode"); persistChoice(); renderSetup(); focusSel('[data-mode="' + mode + '"]'); });
      });
      root.querySelectorAll("[data-level]").forEach(function (b) {
        b.addEventListener("click", function () { level = Number(b.getAttribute("data-level")); persistChoice(); renderSetup(); focusSel('[data-level="' + level + '"]'); });
      });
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
        if (e.key === "Enter" && !(t && (t.tagName === "BUTTON" || t.tagName === "INPUT"))) { e.preventDefault(); play(); }
      };
    }

    function modeButton(value, label, sub) {
      const on = mode === value;
      return '<button class="seg" role="radio" data-mode="' + value + '" aria-checked="' + on + '">' +
        '<span class="seg-title">' + (value === "countdown" ? I.timer : I.infinity) + label + '</span><span class="seg-sub">' + sub + '</span></button>';
    }

    function focusSel(sel) { const el = root.querySelector(sel); if (el && !el.disabled) el.focus(); }

    function persistChoice() { BT.storage.updateGame(GAME_ID, { lastMode: mode, lastLevel: level, ops: ops.slice() }); }

    /* ======================= PLAY ======================= */
    function play() {
      keyHandler = null;
      K.cleanup();
      let last = null;
      const runLevel = level, runOps = ops.slice(), runMode = mode;
      runner = BT.mathsRun.start(root, ctx, {
        theme: "t-qm", gameId: GAME_ID, title: "Level " + runLevel,
        subtitle: runOps.map(function (o) { return SYMBOL[o]; }).join(" ") + " · " + (runMode === "countdown" ? "Countdown" : "Open Run"),
        mode: runMode, durationMs: COUNTDOWN_MS,
        next: function () { const q = makeQuestion(runLevel, runOps, last); last = q.text; return q; },
        onFinish: function (r) { runner = null; finishRun(r, runLevel, runOps, runMode); },
        onQuit: function () { runner = null; renderSetup(); }
      });
    }

    /* ======================= SAVE + RESULTS ======================= */
    function finishRun(r, runLevel, runOps, runMode) {
      saved = load();
      const levels = JSON.parse(JSON.stringify(saved.levels || {}));
      const key = String(runLevel);
      const lv = levels[key] || { runs: 0, bestCountdown: 0 };
      lv.runs = (Number(lv.runs) || 0) + 1;
      let newBest = false, firstScore = false;
      if (runMode === "countdown") {
        const prev = Number(lv.bestCountdown) || 0;
        if (r.correct > prev) { newBest = prev > 0; firstScore = prev === 0 && r.correct > 0; lv.bestCountdown = r.correct; lv.bestCountdownAt = U.nowIso(); }
      } else {
        lv.bestOpenCorrect = Math.max(Number(lv.bestOpenCorrect) || 0, r.correct);
      }
      const passed = r.correct >= UNLOCK_CORRECT && r.accuracy >= UNLOCK_ACCURACY;
      let unlocked = saved.unlocked, newlyUnlocked = 0;
      if (passed) {
        lv.passed = true; lv.passedAt = lv.passedAt || U.nowIso();
        if (runLevel === unlocked && unlocked < MAX_LEVEL) { unlocked += 1; newlyUnlocked = unlocked; }
      }
      levels[key] = lv;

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
        endedBy: r.endedBy, level: runLevel, ops: runOps, durationMs: r.durationMs, elapsedMs: r.elapsedMs,
        attempted: r.attempted, correctCount: r.correct, wrongCount: r.wrong, skippedCount: r.skipped,
        accuracy: r.accuracy, avgCorrectMs: r.avgCorrectMs, bestStreak: r.bestStreak, passed: passed
      }, r.attempts.map(function (a) { return Object.assign({ mode: runMode }, a); })) : true;

      BT.storage.updateGame(GAME_ID, {
        levels: levels, opStats: opStats, unlocked: unlocked,
        lastLevel: newlyUnlocked || runLevel, lastMode: runMode, ops: runOps,
        runs: (Number(saved.runs) || 0) + 1, lastPlayedAt: U.nowIso()
      });
      if (newlyUnlocked) level = newlyUnlocked;
      ctx.setPlaying(true);

      const kicker = "Level " + runLevel + " · " + (runMode === "countdown" ? "Countdown" : "Open Run");
      const buttons =
        '<button class="btn btn-game btn-big" data-act="again">' + (newlyUnlocked ? "Play Level " + newlyUnlocked + I.arrow : "Play again") + '</button>' +
        '<button class="btn btn-secondary" data-act="finish">Finish for now</button>';

      if (newlyUnlocked || newBest) {
        const hl = [];
        if (newBest && newlyUnlocked) hl.push(I.trophy + '<span><strong>New best</strong> · ' + r.correct + ' correct in 60 s</span>');
        root.innerHTML = '<div class="t-qm">' + K.celebrationHtml({
          kicker: kicker,
          medalIcon: newlyUnlocked ? '<div><span>Level</span><strong>' + runLevel + '</strong></div>' : I.trophy.replace('width="20" height="20"', ''),
          title: newlyUnlocked ? "Level passed!" : "New best!",
          stars: null,
          sub: r.correct + " correct · " + r.accuracy + "% accuracy" + (runMode === "open" ? " · " + U.formatClock(r.elapsedMs) : ""),
          unlock: newlyUnlocked ? { badge: newlyUnlocked, label: "New level unlocked", title: "Level " + newlyUnlocked, sub: LEVEL_HINT[newlyUnlocked] } : null,
          highlights: hl,
          question: newlyUnlocked ? "Ready for bigger numbers?" : null,
          buttons: buttons
        }) + '<div class="card" style="margin-top:14px">' + BT.mathsRun.statsGrid(r) + '</div></div>';
        K.playCelebration(root, later);
      } else {
        const hint = passed ? "Level passed. Great consistency!"
          : (runLevel === saved.unlocked && saved.unlocked < MAX_LEVEL
            ? "To unlock Level " + (runLevel + 1) + ": " + UNLOCK_CORRECT + " right with " + UNLOCK_ACCURACY + "% accuracy."
            : "");
        root.innerHTML =
          '<section class="game results t-qm">' +
            '<div class="res-card">' +
              '<p class="label">' + kicker + '</p>' +
              '<h1>' + (r.endedBy === "time" ? "Time's up!" : "Run finished") + '</h1>' +
              '<p class="res-big">' + r.correct + '<small> correct</small></p>' +
              '<p class="res-cap">' + (runMode === "countdown" ? "in 60 seconds" : "in " + U.formatClock(r.elapsedMs) + " · " + r.attempted + " questions") + '</p>' +
              (firstScore ? '<ul class="highlights"><li class="hl">' + I.trophy + '<span><strong>First score set</strong> for Level ' + runLevel + '</span></li></ul>' : "") +
              BT.mathsRun.statsGrid(r) +
              (hint ? '<p class="note" style="margin-top:12px">' + hint + '</p>' : "") +
            '</div>' +
            (sessionSaved ? "" : '<p class="banner banner-warn">This result could not be saved on this device.</p>') +
            '<div class="btn-row">' + buttons + '</div>' +
          '</section>';
      }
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
    const sessions = BT.storage.getSessions(GAME_ID);
    return { unlocked: s.unlocked, lastLevel: s.lastLevel, lastMode: s.lastMode, levels: s.levels, opStats: s.opStats, runs: sessions.length, ops: s.ops };
  }

  BT.games[GAME_ID] = {
    id: GAME_ID, name: "Quick Maths", skill: "Mental Maths", start: start, summary: summary,
    OPS: OPS, SYMBOL: SYMBOL, OP_NAME: OP_NAME, MAX_LEVEL: MAX_LEVEL
  };
})(window.BT);
