/*
  Brain Trainer - GAME: Number Recall (v0.5: endless, no levels)

  How it works:
  - A number is shown briefly, then hidden. Type it back (Forward) or backwards (Reverse).
  - Play never ends until you tap Stop.
  - 2 correct in a row = the number gets 1 digit longer. 1 miss = 1 digit shorter. (3 to 12 digits.)
  - Each mode remembers the length you reached.

  Older level results ("tracks" from v0.4 and "levels" from v0.2-v0.3) are kept
  untouched in the save and stay in History.
*/
window.BT = window.BT || {};
BT.games = BT.games || {};

(function (BT) {
  "use strict";

  const U = BT.util;
  const K = BT.kit;
  const I = K.icon;

  const GAME_ID = "number-recall";
  const MIN_DIGITS = 3;
  const MAX_DIGITS = 12;
  const UP_AFTER = 2;          // correct in a row before the number gets longer
  const READY_MS = 900;
  const CORRECT_PAUSE_MS = 1100;

  const CORRECT_WORDS = ["Nice!", "Spot on!", "Great memory!", "Perfect!", "Sharp!", "Nailed it!", "Brilliant!"];
  const MISS_WORDS = ["Close one. Keep going.", "Not this time. You've got this.", "Almost. Try the next one.", "Shake it off. Next one."];

  const DEFAULTS = {
    lastMode: "forward",
    lastDigits: 4,
    span: {},
    bestSpan: { forward: 0, reverse: 0 },
    sessionsPlayed: 0,
    lastPlayedAt: null
  };

  /* ---------- Progression rules ---------- */
  function displayTime(digits) { return 1000 + digits * 600; }
  function reverseText(t) { return String(t).split("").reverse().join(""); }
  function modeName(m) { return m === "reverse" ? "Reverse" : "Forward"; }
  function numberFontSize(digits) { return Math.round(U.clamp(300 / (digits * 0.72), 26, 78)); }

  function loadState() {
    const s = BT.storage.getGame(GAME_ID, DEFAULTS);
    s.lastMode = s.lastMode === "reverse" ? "reverse" : "forward";
    s.bestSpan = Object.assign({ forward: 0, reverse: 0 }, s.bestSpan);
    // Start where the player already is: saved length, else their longest number, else 4.
    const span = {};
    ["forward", "reverse"].forEach(function (m) {
      span[m] = U.clamp(Math.floor(Number((s.span || {})[m]) || Number(s.bestSpan[m]) || 4), MIN_DIGITS, MAX_DIGITS);
    });
    s.span = span;
    return s;
  }

  /* ------------------------------------------------------------------ */
  function start(root, ctx) {
    K.ensureDefs();
    let saved = loadState();
    let mode = saved.lastMode;

    let run = null;
    let timers = [];
    let keyHandler = null;
    let destroyed = false;

    function later(fn, ms) { const t = setTimeout(function () { if (!destroyed) fn(); }, ms); timers.push(t); return t; }
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function onKeyDown(e) { if (keyHandler && !destroyed) keyHandler(e); }
    document.addEventListener("keydown", onKeyDown);

    function isButtonTarget(e) {
      const t = e.target;
      return t && (t.tagName === "BUTTON" || t.tagName === "INPUT" || t.tagName === "A");
    }

    /* ======================= SETUP SCREEN ======================= */
    function renderSetup() {
      K.cleanup();
      ctx.setPlaying(false);
      clearTimers();
      keyHandler = null;
      run = null;
      saved = loadState();
      const digits = saved.span[mode];

      root.innerHTML =
        '<section class="game t-nr fade-in">' +
          '<div class="game-head">' +
            '<button class="icon-btn" data-act="back" aria-label="Back">' + I.back + '</button>' +
            '<div><p class="label">Memory</p><h1>Number Recall</h1></div>' +
            '<span class="game-badge" aria-hidden="true">' + I.digits + '</span>' +
          '</div>' +

          '<div class="segmented" role="radiogroup" aria-label="Mode">' +
            segButton("forward", "Forward", "Type it in the same order") +
            segButton("reverse", "Reverse", "Type it backwards") +
          '</div>' +

          '<div class="setup-hero">' +
            '<p class="sh-title">You are on ' + digits + ' digits</p>' +
            '<div class="sh-meta">' +
              '<span>' + I.clock + 'Shown ' + U.formatSeconds(displayTime(digits)) + '</span>' +
              '<span>' + (saved.bestSpan[mode] ? "Longest " + saved.bestSpan[mode] : "No best yet") + '</span>' +
            '</div>' +
            '<button class="btn btn-white btn-big btn-block" data-act="play">' + I.play + 'Play</button>' +
          '</div>' +

          '<p class="hint">Get 2 right in a row and the number grows.<br>Miss one and it gets shorter.</p>' +
        '</section>';

      root.querySelector('[data-act="back"]').addEventListener("click", function () { ctx.exit(); });
      root.querySelector('[data-act="play"]').addEventListener("click", beginRun);
      root.querySelectorAll("[data-mode]").forEach(function (b) {
        b.addEventListener("click", function () {
          mode = b.getAttribute("data-mode");
          BT.storage.updateGame(GAME_ID, { lastMode: mode });
          renderSetup();
          focusSel('[data-mode="' + mode + '"]');
        });
      });
      keyHandler = function (e) {
        if (e.key === "Enter" && !isButtonTarget(e)) { e.preventDefault(); beginRun(); }
      };
    }

    function segButton(value, label, sub) {
      const on = mode === value;
      return '<button class="seg" role="radio" data-mode="' + value + '" aria-checked="' + on + '">' +
        '<span class="seg-title">' + (on ? I.check : "") + label + '</span><span class="seg-sub">' + sub + '</span></button>';
    }

    function focusSel(sel) {
      const el = root.querySelector(sel);
      if (el && !el.disabled) el.focus();
    }

    /* ======================= PLAYING ======================= */
    function beginRun() {
      K.cleanup();
      clearTimers();
      saved = loadState();
      run = {
        mode: mode, digits: saved.span[mode], startedAt: U.nowIso(),
        round: 0, correct: 0, misses: 0, streak: 0, longest: 0, up: 0,
        attempts: [], phase: "idle", target: "", answer: "", inputShownAt: 0
      };
      ctx.setPlaying(true);
      nextRound();
    }

    function nextRound() {
      run.round += 1;
      run.target = U.randomDigits(run.digits);
      run.answer = "";
      renderReady();
    }

    function playShell(inner) {
      return '<section class="game play t-nr">' +
        '<div class="play-top">' +
          '<span class="pill">' + run.digits + ' digits<small>' + modeName(run.mode) + ' · Endless</small></span>' +
          '<button class="btn-end" data-act="end">' + I.stop + '<span>Stop</span></button>' +
        '</div>' +
        '<div class="hud"><div class="hud-head"><span class="hud-label"><strong>' + run.correct + '</strong> right</span>' +
          '<span class="hud-label"><strong>' + run.misses + '</strong> wrong</span></div></div>' + inner + '</section>';
    }

    function bindEnd() {
      const b = root.querySelector('[data-act="end"]');
      if (b) b.addEventListener("click", askToEnd);
    }

    function renderReady() {
      run.phase = "ready";
      root.innerHTML = playShell(
        '<div class="stage"><div class="stage-card accent">' +
          '<p class="ready-text">Get ready</p>' +
          '<p class="ready-sub">' + (run.mode === "reverse" ? "Remember it, then type it <strong>backwards</strong>." : "Remember the number.") + '</p>' +
          '<div class="ready-dots" aria-hidden="true"><span></span><span></span><span></span></div>' +
        '</div></div>'
      );
      bindEnd();
      keyHandler = function (e) { if (e.key === "Escape") askToEnd(); };
      later(renderShow, READY_MS);
    }

    function renderShow() {
      run.phase = "show";
      root.innerHTML = playShell(
        '<div class="stage"><div class="stage-card accent">' +
          '<p class="big-number' + (run.digits > 12 ? " long" : "") + '" style="font-size:' + numberFontSize(run.digits) + 'px" aria-label="Number to remember: ' + U.spacedDigits(run.target) + '">' +
            U.escapeHtml(run.target) + '</p>' +
          '<div class="timer-track" aria-hidden="true"><div class="timer-fill" style="--dur:' + displayTime(run.digits) + 'ms"></div></div>' +
        '</div></div>'
      );
      bindEnd();
      later(renderInput, displayTime(run.digits));
    }

    function renderInput() {
      run.phase = "input";
      const n = run.digits;
      const cols = n <= 8 ? n : Math.ceil(n / 2);
      let slots = "";
      for (let i = 0; i < n; i++) slots += '<span class="slot"></span>';
      root.innerHTML = playShell(
        '<div class="stage stage-input">' +
          '<p class="prompt">' + (run.mode === "reverse" ? 'Type it <strong>backwards</strong>' : "Type the number") + '</p>' +
          '<div class="slots' + (n > 10 ? " slots-small" : "") + '" style="--cols:' + cols + '" aria-live="polite" aria-label="Your answer">' + slots + '</div>' +
        '</div>' + K.keypadHtml()
      );
      bindEnd();
      K.bindKeypad(root, pressKey);
      keyHandler = function (e) {
        if (run.phase !== "input") return;
        if (/^[0-9]$/.test(e.key)) { e.preventDefault(); pressKey(e.key); }
        else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); pressKey("del"); }
        else if (e.key === "Enter") { e.preventDefault(); pressKey("ok"); }
        else if (e.key === "Escape") { askToEnd(); }
      };
      run.inputShownAt = performance.now();
      updateSlots();
    }

    function pressKey(k) {
      if (!run || run.phase !== "input") return;
      if (k === "del") run.answer = run.answer.slice(0, -1);
      else if (k === "ok") { if (run.answer.length === run.digits) submitAnswer(); return; }
      else if (run.answer.length < run.digits) run.answer += k;
      updateSlots();
    }

    function updateSlots() {
      root.querySelectorAll(".slot").forEach(function (s, i) {
        const ch = run.answer[i];
        s.textContent = ch !== undefined ? ch : "";
        s.classList.toggle("slot-filled", ch !== undefined);
        s.classList.toggle("slot-next", i === run.answer.length);
      });
      const ok = root.querySelector('[data-key="ok"]');
      if (ok) ok.disabled = run.answer.length !== run.digits;
    }

    function submitAnswer() {
      const responseMs = Math.round(performance.now() - run.inputShownAt);
      const expected = run.mode === "reverse" ? reverseText(run.target) : run.target;
      const correct = run.answer === expected;
      run.attempts.push({
        gameId: GAME_ID, scheme: "endless",
        mode: run.mode, round: run.round, at: U.nowIso(),
        digits: run.digits, displayMs: displayTime(run.digits),
        shown: run.target, expected: expected, answer: run.answer,
        correct: correct, result: correct ? "correct" : "wrong", responseMs: responseMs
      });
      const was = run.digits;
      if (correct) {
        run.correct += 1; run.streak += 1; run.up += 1;
        run.longest = Math.max(run.longest, was);
        if (run.up >= UP_AFTER && run.digits < MAX_DIGITS) { run.digits += 1; run.up = 0; }
        renderCorrect(responseMs, run.digits > was);
      } else {
        run.misses += 1; run.streak = 0; run.up = 0;
        if (run.digits > MIN_DIGITS) run.digits -= 1;
        renderMiss(expected);
      }
    }

    /* ---------- Correct ---------- */
    function renderCorrect(responseMs, longer) {
      run.phase = "feedback-ok";
      const chips = ['<span class="ok-chip">+1 <span class="muted">· ' + U.formatSeconds(responseMs) + '</span></span>'];
      if (longer) chips.push('<span class="ok-chip combo">' + I.arrow + 'Next: ' + run.digits + ' digits</span>');
      else if (run.streak >= 2) chips.push('<span class="ok-chip combo">' + I.flame + run.streak + ' in a row</span>');
      root.innerHTML = playShell('<div class="stage"><div class="stage-card stage-ok" role="status">' + K.correctHtml(U.pick(CORRECT_WORDS), chips) + '</div></div>');
      K.flash("ok");
      U.vibrate(15);
      bindEnd();
      root.querySelector(".stage").addEventListener("click", afterCorrect);
      keyHandler = function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); afterCorrect(); }
        else if (e.key === "Escape") askToEnd();
      };
      later(afterCorrect, CORRECT_PAUSE_MS);
    }

    function afterCorrect() {
      if (!run || run.phase !== "feedback-ok") return;
      clearTimers();
      nextRound();
    }

    /* ---------- Wrong ---------- */
    function renderMiss(expected) {
      run.phase = "feedback-miss";
      let exp = "", got = "";
      for (let i = 0; i < expected.length; i++) {
        const match = run.answer[i] === expected[i];
        exp += '<span class="cd">' + expected[i] + '</span>';
        got += '<span class="cd ' + (match ? "cd-ok" : "cd-miss") + '">' + (run.answer[i] || "·") +
          '<span class="visually-hidden">' + (match ? " correct" : " incorrect") + '</span></span>';
      }
      root.innerHTML = playShell(
        '<div class="stage"><div class="stage-card stage-miss shake" role="status">' +
          '<div class="miss-head">' + K.brokenHeartHtml() +
            '<div><p class="miss-title">Not quite</p><p class="muted small">' + U.pick(MISS_WORDS) + '</p></div>' +
          '</div>' +
          '<div class="compare">' +
            (run.mode === "reverse" ? '<p class="compare-label">Shown</p><p class="compare-row compare-plain">' + U.escapeHtml(U.spacedDigits(run.target)) + '</p>' : "") +
            '<p class="compare-label">Correct answer</p><p class="compare-row">' + exp + '</p>' +
            '<p class="compare-label">You typed</p><p class="compare-row">' + got + '</p>' +
          '</div>' +
        '</div></div>' +
        '<button class="btn btn-primary btn-big btn-block" data-act="next">' + "Try the next one" + '</button>'
      );
      K.flash("miss");
      U.vibrate([30, 40, 30]);
      bindEnd();
      const next = root.querySelector('[data-act="next"]');
      next.addEventListener("click", nextRound);
      next.focus({ preventScroll: true });
      keyHandler = function (e) {
        if (e.key === "Enter" && !isButtonTarget(e)) { e.preventDefault(); next.click(); }
        else if (e.key === "Escape") askToEnd();
      };
    }

    /* ======================= RUN FINISHED ======================= */
    function finishRun() {
      run.phase = "done";
      keyHandler = null;
      clearTimers();
      const atts = run.attempts;
      const accuracy = Math.round((run.correct / atts.length) * 100);
      const avgResponseMs = Math.round(U.average(atts.map(function (a) { return a.responseMs; })));

      saved = loadState();
      const bestSpan = Object.assign({}, saved.bestSpan);
      const previousBest = Number(bestSpan[run.mode]) || 0;
      const isNewBest = previousBest > 0 && run.longest > previousBest;
      if (run.longest > previousBest) bestSpan[run.mode] = run.longest;
      const span = Object.assign({}, saved.span);
      span[run.mode] = run.digits;

      const sessionSaved = BT.storage.recordSession({
        gameId: GAME_ID, scheme: "endless", mode: run.mode, source: "free",
        startedAt: run.startedAt, endedAt: U.nowIso(), completed: true,
        digits: run.longest || run.digits, rounds: atts.length, correctCount: run.correct, missCount: run.misses,
        accuracy: accuracy, avgResponseMs: avgResponseMs, longestCorrect: run.longest
      }, atts);

      BT.storage.updateGame(GAME_ID, {
        span: span, bestSpan: bestSpan, lastMode: run.mode,
        sessionsPlayed: (Number(saved.sessionsPlayed) || 0) + 1, lastPlayedAt: U.nowIso()
      });
      saved = loadState();

      root.innerHTML =
        '<section class="game results t-nr">' +
          '<div class="res-card">' +
            '<p class="label">' + modeName(run.mode) + ' · Endless</p>' +
            '<h1>' + (isNewBest ? "New best!" : "Nice work!") + '</h1>' +
            '<p class="res-big">' + run.correct + '<small> correct</small></p>' +
            '<p class="res-cap">' + (run.longest ? "longest " + run.longest + " digits · " : "") + accuracy + '% accuracy</p>' +
            BT.coach.rankHtml(run.correct) +
          '</div>' +
          (sessionSaved ? "" : '<p class="banner banner-warn">This result could not be saved on this device.</p>') +
          '<div class="btn-row">' +
            '<button class="btn btn-game btn-big" data-act="retry">Keep playing</button>' +
            '<button class="btn btn-secondary" data-act="finish">Finish for now</button>' +
          '</div>' +
        '</section>';
      const m = run.mode;
      const retry = root.querySelector('[data-act="retry"]');
      retry.addEventListener("click", function () { mode = m; beginRun(); });
      root.querySelector('[data-act="finish"]').addEventListener("click", renderSetup);
      retry.focus({ preventScroll: true });
    }

    /* ======================= STOPPING ======================= */
    function askToEnd() {
      if (!run || run.phase === "done" || run.phase === "asking") return;
      if (!run.attempts.length) { renderSetup(); return; }
      const phaseBefore = run.phase;
      clearTimers();
      run.phase = "asking";
      ctx.confirm({
        title: "Finish this run?",
        body: "Your " + run.attempts.length + (run.attempts.length === 1 ? " answer" : " answers") + " will be saved.",
        confirmText: "Finish", cancelText: "Keep going"
      }).then(function (yes) {
        if (destroyed || !run) return;
        if (yes) { finishRun(); return; }
        run.phase = phaseBefore;
        if (phaseBefore === "ready" || phaseBefore === "show") {
          run.round -= 1;      // interrupted: show a fresh number for this round
          nextRound();
        } else if (phaseBefore === "feedback-ok") {
          afterCorrect();
        }
      });
    }

    function destroy() {
      destroyed = true;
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
    const s = loadState();
    return { lastMode: s.lastMode, span: s.span, bestSpan: s.bestSpan };
  }

  BT.games[GAME_ID] = { id: GAME_ID, name: "Number Recall", skill: "Memory", start: start, summary: summary };
})(window.BT);
