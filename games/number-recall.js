/*
  Brain Trainer - GAME: Number Recall (v0.4 progression)

  How it works:
  - A number is shown briefly, then hidden. Type it back (Forward) or backwards (Reverse).
  - The player chooses the NUMBER LENGTH (3 to 12 digits).
  - Every mode + length has its OWN level path, e.g. "Forward 4 digits: Level 7".
  - Levels 1-10 ("Speed"): the number is shown for less time each level.
      Level 1 = 1.0 s + 0.6 s per digit (the v0.1-v0.3 time). Each level is 6% shorter.
  - Levels 11-20 ("Hold"): the time stays at the Level 10 speed, and you must
      hold the number for a short wait before typing (0.5 s more each level).
  - Clear a level: 5 correct before using 3 hearts. Stars: 3 = no misses, 2 = 1, 1 = 2.
  - Clearing a level unlocks the next level of THAT path. Levels never go down.

  Old v0.2-v0.3 levels (Level 1 = 3 digits) are kept untouched in the save
  ("levels" field) and shown in Progress as earlier results.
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
  const MAX_LEVEL = 20;
  const SPEED_LEVELS = 10;
  const TARGET = 5;            // correct answers needed to clear a level
  const CHANCES = 3;           // hearts
  const READY_MS = 900;
  const CORRECT_PAUSE_MS = 1100;

  const CORRECT_WORDS = ["Nice!", "Spot on!", "Great memory!", "Perfect!", "Sharp!", "Nailed it!", "Brilliant!"];
  const MISS_WORDS = ["Close one. Keep going.", "Not this time. You've got this.", "Almost. Try the next one.", "Shake it off. Next one."];

  const DEFAULTS = {
    lastMode: "forward",
    lastDigits: 4,
    tracks: {},
    bestSpan: { forward: 0, reverse: 0 },
    sessionsPlayed: 0,
    lastPlayedAt: null
  };

  /* ---------- Progression rules ---------- */
  function trackKey(mode, digits) { return mode + "-" + digits; }
  function baseTimeMs(digits) { return 1000 + digits * 600; }
  function params(digits, level) {
    const base = baseTimeMs(digits);
    if (level <= SPEED_LEVELS) {
      return { displayMs: Math.round(base * (1 - 0.06 * (level - 1))), holdMs: 0, stage: "Speed" };
    }
    return { displayMs: Math.round(base * (1 - 0.06 * (SPEED_LEVELS - 1))), holdMs: (level - SPEED_LEVELS) * 500, stage: "Hold" };
  }
  function reverseText(t) { return String(t).split("").reverse().join(""); }
  function starsFor(misses) { return Math.max(1, 3 - misses); }
  function modeName(m) { return m === "reverse" ? "Reverse" : "Forward"; }
  function numberFontSize(digits) { return Math.round(U.clamp(300 / (digits * 0.72), 26, 78)); }

  function emptyTrack() { return { unlocked: 1, selected: 1, cleared: {} }; }
  function normaliseTrack(t) {
    t = t && typeof t === "object" ? JSON.parse(JSON.stringify(t)) : emptyTrack();
    t.unlocked = U.clamp(Math.floor(Number(t.unlocked) || 1), 1, MAX_LEVEL);
    t.selected = U.clamp(Math.floor(Number(t.selected) || t.unlocked), 1, t.unlocked);
    if (!t.cleared || typeof t.cleared !== "object") t.cleared = {};
    return t;
  }
  function trackStarted(t) { return !!(t && (t.unlocked > 1 || Object.keys(t.cleared || {}).length)); }

  function loadState() {
    const s = BT.storage.getGame(GAME_ID, DEFAULTS);
    if (!s.tracks || typeof s.tracks !== "object") s.tracks = {};
    s.lastMode = s.lastMode === "reverse" ? "reverse" : "forward";
    s.lastDigits = U.clamp(Math.floor(Number(s.lastDigits) || 4), MIN_DIGITS, MAX_DIGITS);
    s.bestSpan = Object.assign({ forward: 0, reverse: 0 }, s.bestSpan);
    return s;
  }

  /* Which mode + length combinations were played with the old (v0.1-v0.3) system. */
  function legacyPlayed() {
    const set = {};
    BT.storage.getSessions(GAME_ID).forEach(function (s) {
      if (!s.scheme && s.digits) set[trackKey(s.mode === "reverse" ? "reverse" : "forward", s.digits)] = true;
    });
    return set;
  }

  /* ------------------------------------------------------------------ */
  function start(root, ctx) {
    K.ensureDefs();
    let saved = loadState();
    let mode = saved.lastMode;
    let digits = saved.lastDigits;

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

    function getTrack(m, d) { return normaliseTrack(saved.tracks[trackKey(m, d)]); }

    function saveTrack(m, d, t) {
      const tracks = JSON.parse(JSON.stringify(saved.tracks || {}));
      tracks[trackKey(m, d)] = t;
      BT.storage.updateGame(GAME_ID, { tracks: tracks });
      saved = loadState();
    }

    /* ======================= SETUP SCREEN ======================= */
    function renderSetup() {
      K.cleanup();
      ctx.setPlaying(false);
      clearTimers();
      keyHandler = null;
      run = null;
      saved = loadState();
      const t = getTrack(mode, digits);
      const level = t.selected;
      const p = params(digits, level);
      const info = t.cleared[String(level)];
      const bestStars = info ? Number(info.stars) || 0 : 0;
      const legacy = legacyPlayed();
      const hasLegacy = Object.keys(legacy).length > 0;

      let dcards = "";
      for (let d = MIN_DIGITS; d <= MAX_DIGITS; d++) {
        const tr = saved.tracks[trackKey(mode, d)];
        const started = trackStarted(tr);
        const on = d === digits;
        const sub = started ? "Lv " + normaliseTrack(tr).unlocked : (legacy[trackKey(mode, d)] ? "Played" : "New");
        dcards += '<button class="dcard' + (started ? " played" : "") + '" role="radio" aria-checked="' + on + '" data-digits="' + d + '" aria-label="' + d + ' digits, ' + sub + '">' +
          '<b>' + d + '</b><span>' + sub + '</span></button>';
      }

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

          '<p class="field-label">Number length</p>' +
          '<div class="dgrid" role="radiogroup" aria-label="Number length">' + dcards + '</div>' +

          '<div class="setup-hero">' +
            '<span class="sh-big" aria-hidden="true">' + digits + '</span>' +
            '<div class="sh-row">' +
              '<div><p class="sh-kicker">' + modeName(mode) + ' · ' + digits + ' digits</p>' +
              '<p class="sh-title">' + (p.stage === "Speed" ? "Speed stage" : "Hold stage") + '</p></div>' +
              '<div class="sh-level"><span>Level</span><b>' + level + '</b></div>' +
            '</div>' +
            '<div class="sh-meta">' +
              '<span>' + I.clock + 'Shown ' + U.formatSeconds(p.displayMs) + '</span>' +
              (p.holdMs ? '<span>' + I.hourglass + 'Hold ' + U.formatSeconds(p.holdMs) + '</span>' : "") +
              '<span>' + I.starSm + (info ? bestStars + " / 3 best" : "Not cleared yet") + '</span>' +
            '</div>' +
            '<button class="btn btn-white btn-big btn-block" data-act="play">' + I.play + 'Play Level ' + level + '</button>' +
          '</div>' +

          '<div class="rule-row">' +
            '<span class="rule"><span class="rule-ic target">' + I.target + '</span><span><strong>' + TARGET + ' correct</strong>clears the level</span></span>' +
            '<span class="rule"><span class="rule-ic hearts">' + I.heart + '</span><span><strong>' + CHANCES + ' hearts</strong>a miss uses one</span></span>' +
          '</div>' +

          '<p class="field-label">' + modeName(mode) + ' ' + digits + '-digit levels</p>' +
          '<div class="level-path" role="list">' + levelChips(t) + '</div>' +
          '<p class="hint">Levels 1–10: the number is shown for less time.<br>Levels 11–20: you also wait a moment before typing.' +
            (hasLegacy ? '<br>Your earlier v0.1–v0.3 results are kept in Progress.' : "") + '</p>' +
        '</section>';

      root.querySelector('[data-act="back"]').addEventListener("click", function () { ctx.exit(); });
      root.querySelector('[data-act="play"]').addEventListener("click", function () { beginLevel(level); });
      root.querySelectorAll("[data-mode]").forEach(function (b) {
        b.addEventListener("click", function () {
          mode = b.getAttribute("data-mode");
          BT.storage.updateGame(GAME_ID, { lastMode: mode });
          renderSetup();
          focusSel('[data-mode="' + mode + '"]');
        });
      });
      root.querySelectorAll("[data-digits]").forEach(function (b) {
        b.addEventListener("click", function () {
          digits = Number(b.getAttribute("data-digits"));
          BT.storage.updateGame(GAME_ID, { lastDigits: digits });
          renderSetup();
          focusSel('[data-digits="' + digits + '"]');
        });
      });
      root.querySelectorAll("[data-level]").forEach(function (b) {
        b.addEventListener("click", function () {
          const lv = Number(b.getAttribute("data-level"));
          const tr = getTrack(mode, digits);
          tr.selected = U.clamp(lv, 1, tr.unlocked);
          saveTrack(mode, digits, tr);
          renderSetup();
          focusSel('[data-level="' + lv + '"]');
        });
      });

      keyHandler = function (e) {
        if (e.key === "Enter" && !isButtonTarget(e)) { e.preventDefault(); beginLevel(level); }
      };
    }

    function segButton(value, label, sub) {
      const on = mode === value;
      return '<button class="seg" role="radio" data-mode="' + value + '" aria-checked="' + on + '">' +
        '<span class="seg-title">' + (on ? I.check : "") + label + '</span><span class="seg-sub">' + sub + '</span></button>';
    }

    function levelChips(t) {
      const last = Math.min(MAX_LEVEL, t.unlocked + 1);
      let html = "";
      for (let lv = 1; lv <= last; lv++) {
        const info = t.cleared[String(lv)];
        const locked = lv > t.unlocked;
        let cls = "lchip";
        let inner = '<span class="lchip-num">' + lv + '</span>';
        let label = "Level " + lv;
        if (locked) { cls += " locked"; inner = I.lock + '<span class="lchip-num">' + lv + '</span>'; label += ", locked"; }
        else if (info) { cls += " cleared"; inner += '<span class="lchip-stars" aria-hidden="true">' + K.starRow(Number(info.stars) || 0, "lchip-star") + '</span>'; label += ", cleared"; }
        else { cls += " open"; label += ", not cleared yet"; }
        if (lv === t.selected) cls += " sel";
        html += '<span role="listitem"><button class="' + cls + '" ' + (locked ? "disabled " : 'data-level="' + lv + '" ') +
          'aria-label="' + label + '"' + (lv === t.selected ? ' aria-current="true"' : "") + '>' + inner + '</button></span>';
      }
      return html;
    }

    function focusSel(sel) {
      const el = root.querySelector(sel);
      if (el && !el.disabled) el.focus();
    }

    /* ======================= PLAYING ======================= */
    function beginLevel(level) {
      K.cleanup();
      clearTimers();
      level = U.clamp(level, 1, MAX_LEVEL);
      const p = params(digits, level);
      run = {
        mode: mode, digits: digits, level: level,
        track: trackKey(mode, digits),
        displayMs: p.displayMs, holdMs: p.holdMs,
        startedAt: U.nowIso(),
        round: 0, correct: 0, misses: 0, streak: 0,
        attempts: [], phase: "idle", target: "", answer: "",
        inputShownAt: 0, justFilled: false, justLost: false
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
      let segs = "";
      for (let i = 1; i <= TARGET; i++) {
        let cls = "";
        if (i <= run.correct) cls = "on" + (run.justFilled && i === run.correct ? " pop" : "");
        segs += '<i class="' + cls + '"></i>';
      }
      let hearts = "";
      for (let i = 1; i <= CHANCES; i++) {
        const left = i <= CHANCES - run.misses;
        const losing = run.justLost && i === CHANCES - run.misses + 1;
        hearts += '<span class="heart' + (left ? "" : " used") + (losing ? " losing" : "") + '">' + (left ? I.heart : I.heartEmpty) + '</span>';
      }
      run.justFilled = false; run.justLost = false;
      return '<section class="game play t-nr">' +
        '<div class="play-top">' +
          '<span class="pill">Level ' + run.level + '<small>' + modeName(run.mode) + ' · ' + run.digits + ' digits</small></span>' +
          '<button class="btn-end" data-act="end">' + I.close + '<span>End</span></button>' +
        '</div>' +
        '<div class="hud">' +
          '<div class="hud-head"><span class="hud-label"><strong>' + run.correct + '</strong> / ' + TARGET + ' to clear</span>' +
          '<span class="hearts" aria-label="' + (CHANCES - run.misses) + ' of ' + CHANCES + ' hearts left">' + hearts + '</span></div>' +
          '<div class="segbar" aria-hidden="true">' + segs + '</div>' +
        '</div>' + inner + '</section>';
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
          '<div class="timer-track" aria-hidden="true"><div class="timer-fill" style="--dur:' + run.displayMs + 'ms"></div></div>' +
        '</div></div>'
      );
      bindEnd();
      later(run.holdMs ? renderHold : renderInput, run.displayMs);
    }

    /* Hold stage: the number is gone, wait before typing. */
    function renderHold() {
      run.phase = "hold";
      root.innerHTML = playShell(
        '<div class="stage"><div class="stage-card accent">' +
          '<div class="hold-ring" style="--dur:' + run.holdMs + 'ms"><svg viewBox="0 0 110 110" aria-hidden="true"><circle class="trk" cx="55" cy="55" r="46"/>' +
          '<circle class="val" cx="55" cy="55" r="46" stroke-dasharray="289"/></svg><b>' + I.hourglass + '</b></div>' +
          '<p class="ready-text">Hold it…</p><p class="ready-sub">Keep the number in your head. The keypad appears in a moment.</p>' +
        '</div></div>'
      );
      bindEnd();
      later(renderInput, run.holdMs);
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
        gameId: GAME_ID, scheme: "track", track: run.track,
        mode: run.mode, level: run.level, round: run.round, at: U.nowIso(),
        digits: run.digits, displayMs: run.displayMs, holdMs: run.holdMs,
        shown: run.target, expected: expected, answer: run.answer,
        correct: correct, result: correct ? "correct" : "wrong", responseMs: responseMs
      });
      if (correct) {
        run.correct += 1; run.streak += 1; run.justFilled = true;
        renderCorrect(responseMs);
      } else {
        run.misses += 1; run.streak = 0; run.justLost = true;
        renderMiss(expected);
      }
    }

    /* ---------- Correct ---------- */
    function renderCorrect(responseMs) {
      run.phase = "feedback-ok";
      const willClear = run.correct >= TARGET;
      const chips = [
        '<span class="ok-chip">' + (willClear ? I.starSm + " Level complete!" : "+1 <span class=\"muted\">· " + U.formatSeconds(responseMs) + "</span>") + '</span>'
      ];
      if (run.streak >= 2 && !willClear) chips.push('<span class="ok-chip combo">' + I.flame + run.streak + ' in a row</span>');
      root.innerHTML = playShell('<div class="stage"><div class="stage-card stage-ok" role="status">' + K.correctHtml(U.pick(CORRECT_WORDS), chips) + '</div></div>');
      K.flash("ok");
      U.vibrate(15);
      bindEnd();
      root.querySelector(".stage").addEventListener("click", afterCorrect);
      keyHandler = function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); afterCorrect(); }
        else if (e.key === "Escape") askToEnd();
      };
      later(afterCorrect, willClear ? CORRECT_PAUSE_MS + 200 : CORRECT_PAUSE_MS);
    }

    function afterCorrect() {
      if (!run || run.phase !== "feedback-ok") return;
      clearTimers();
      if (run.correct >= TARGET) finishLevel(true); else nextRound();
    }

    /* ---------- Wrong ---------- */
    function renderMiss(expected) {
      run.phase = "feedback-miss";
      const left = CHANCES - run.misses;
      const outOfChances = left <= 0;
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
            '<span class="miss-hearts">' + (outOfChances ? "No hearts left" : left + (left === 1 ? " heart left" : " hearts left")) + '</span></div>' +
          '<div class="compare">' +
            (run.mode === "reverse" ? '<p class="compare-label">Shown</p><p class="compare-row compare-plain">' + U.escapeHtml(U.spacedDigits(run.target)) + '</p>' : "") +
            '<p class="compare-label">Correct answer</p><p class="compare-row">' + exp + '</p>' +
            '<p class="compare-label">You typed</p><p class="compare-row">' + got + '</p>' +
          '</div>' +
        '</div></div>' +
        '<button class="btn btn-primary btn-big btn-block" data-act="next">' + (outOfChances ? "See result" : "Try the next one") + '</button>'
      );
      K.flash("miss");
      U.vibrate([30, 40, 30]);
      bindEnd();
      const next = root.querySelector('[data-act="next"]');
      next.addEventListener("click", function () { if (outOfChances) finishLevel(false); else nextRound(); });
      next.focus({ preventScroll: true });
      keyHandler = function (e) {
        if (e.key === "Enter" && !isButtonTarget(e)) { e.preventDefault(); next.click(); }
        else if (e.key === "Escape") askToEnd();
      };
    }

    /* ======================= LEVEL FINISHED ======================= */
    function finishLevel(cleared) {
      run.phase = "done";
      keyHandler = null;
      clearTimers();
      const atts = run.attempts;
      const accuracy = Math.round((run.correct / atts.length) * 100);
      const avgResponseMs = Math.round(U.average(atts.map(function (a) { return a.responseMs; })));
      const stars = cleared ? starsFor(run.misses) : 0;

      saved = loadState();
      const t = getTrack(run.mode, run.digits);
      const prev = t.cleared[String(run.level)];
      const prevStars = prev ? Number(prev.stars) || 0 : 0;
      const firstClear = cleared && !prev;
      const betterStars = cleared && !firstClear && stars > prevStars;
      let newlyUnlocked = 0;
      if (cleared) {
        t.cleared[String(run.level)] = {
          stars: Math.max(stars, prevStars),
          clearedAt: U.nowIso(),
          timesCleared: (prev && Number(prev.timesCleared)) ? Number(prev.timesCleared) + 1 : 1
        };
        if (run.level < MAX_LEVEL && t.unlocked < run.level + 1) { t.unlocked = run.level + 1; newlyUnlocked = run.level + 1; }
        t.selected = Math.min(MAX_LEVEL, run.level + 1, t.unlocked);
      } else {
        t.selected = run.level;
      }

      // Personal best = longest number recalled correctly (any system), per mode.
      const bestSpan = Object.assign({ forward: 0, reverse: 0 }, saved.bestSpan);
      const previousBest = Number(bestSpan[run.mode]) || 0;
      const isNewBest = run.correct > 0 && run.digits > previousBest;
      if (isNewBest) bestSpan[run.mode] = run.digits;

      const tracks = JSON.parse(JSON.stringify(saved.tracks || {}));
      tracks[run.track] = t;

      const sessionSaved = BT.storage.recordSession({
        gameId: GAME_ID, scheme: "track", track: run.track,
        mode: run.mode, source: "free",
        startedAt: run.startedAt, endedAt: U.nowIso(), completed: true,
        outcome: cleared ? "cleared" : "not-cleared",
        level: run.level, digits: run.digits, displayMs: run.displayMs, holdMs: run.holdMs,
        rounds: atts.length, correctCount: run.correct, missCount: run.misses,
        accuracy: accuracy, avgResponseMs: avgResponseMs,
        longestCorrect: run.correct > 0 ? run.digits : 0, stars: stars
      }, atts);

      BT.storage.updateGame(GAME_ID, {
        tracks: tracks, bestSpan: bestSpan,
        lastMode: run.mode, lastDigits: run.digits,
        sessionsPlayed: (Number(saved.sessionsPlayed) || 0) + 1,
        lastPlayedAt: U.nowIso()
      });
      saved = loadState();

      const r = {
        level: run.level, digits: run.digits, mode: run.mode,
        correct: run.correct, rounds: atts.length, avgResponseMs: avgResponseMs,
        stars: stars, betterStars: betterStars, newlyUnlocked: newlyUnlocked,
        isNewBest: isNewBest && previousBest > 0, sessionSaved: sessionSaved
      };
      if (cleared) renderCleared(r); else renderNotCleared(r);
    }

    function renderCleared(r) {
      ctx.setPlaying(true);
      const isTop = r.level >= MAX_LEVEL;
      const nextLevel = Math.min(MAX_LEVEL, r.level + 1);
      const headline = r.stars === 3 ? "Flawless!" : r.stars === 2 ? "Great job!" : "Level cleared!";
      const highlights = [];
      if (r.isNewBest) highlights.push(I.trophy + '<span><strong>New personal best</strong> · ' + r.digits + ' digits</span>');
      if (r.betterStars) highlights.push(I.star + '<span><strong>New best stars</strong> for this level</span>');
      let unlock = null;
      if (r.newlyUnlocked) {
        const np = params(r.digits, r.newlyUnlocked);
        unlock = { badge: r.newlyUnlocked, label: "New level unlocked", title: "Level " + r.newlyUnlocked,
          sub: "Shown " + U.formatSeconds(np.displayMs) + (np.holdMs ? " · hold " + U.formatSeconds(np.holdMs) : "") };
      }
      root.innerHTML = '<div class="t-nr">' + K.celebrationHtml({
        kicker: modeName(r.mode) + " · " + r.digits + " digits · Level complete",
        medalLabel: "Level", medalValue: r.level,
        title: headline, stars: r.stars,
        sub: r.correct + " of " + r.rounds + " correct · average " + U.formatSeconds(r.avgResponseMs),
        unlock: unlock, highlights: highlights,
        question: isTop ? "You cleared the top level!" : "Ready for a harder challenge?",
        buttons: (isTop
          ? '<button class="btn btn-game btn-big" data-act="replay">Play again</button>'
          : '<button class="btn btn-game btn-big" data-act="continue">Continue to Level ' + nextLevel + I.arrow + '</button>') +
          '<button class="btn btn-secondary" data-act="finish">Finish for now</button>'
      }) + (r.sessionSaved ? "" : '<p class="banner banner-warn">This result could not be saved on this device.</p>') + '</div>';

      const cont = root.querySelector('[data-act="continue"]');
      if (cont) cont.addEventListener("click", function () { mode = r.mode; digits = r.digits; beginLevel(nextLevel); });
      const replay = root.querySelector('[data-act="replay"]');
      if (replay) replay.addEventListener("click", function () { mode = r.mode; digits = r.digits; beginLevel(r.level); });
      root.querySelector('[data-act="finish"]').addEventListener("click", renderSetup);
      (cont || replay).focus({ preventScroll: true });
      K.playCelebration(root, later);
    }

    function renderNotCleared(r) {
      ctx.setPlaying(true);
      const C = 2 * Math.PI * 50;
      root.innerHTML =
        '<section class="game results t-nr">' +
          '<div class="res-card">' +
            '<p class="label">Level ' + r.level + ' · ' + modeName(r.mode) + ' · ' + r.digits + ' digits</p>' +
            '<h1>Good effort!</h1>' +
            '<div class="ring-score" aria-label="' + r.correct + ' of ' + TARGET + ' correct">' +
              '<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" cx="60" cy="60" r="50"/>' +
              '<circle class="val" cx="60" cy="60" r="50" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + C.toFixed(1) + '"/></svg>' +
              '<b>' + r.correct + '<small>/' + TARGET + '</small></b>' +
            '</div>' +
            '<p class="res-cap">correct before your hearts ran out</p>' +
            (r.isNewBest ? '<ul class="highlights"><li class="hl">' + I.trophy + '<span><strong>New personal best</strong> · ' + r.digits + ' digits</span></li></ul>' : "") +
            '<p class="note">Your level is kept. Have another go whenever you\'re ready.</p>' +
          '</div>' +
          (r.sessionSaved ? "" : '<p class="banner banner-warn">This result could not be saved on this device.</p>') +
          '<div class="btn-row">' +
            '<button class="btn btn-game btn-big" data-act="retry">Try Level ' + r.level + ' again</button>' +
            '<button class="btn btn-secondary" data-act="finish">Finish for now</button>' +
          '</div>' +
        '</section>';
      const ring = root.querySelector(".ring-score .val");
      later(function () { if (ring) ring.style.strokeDashoffset = (C * (1 - r.correct / TARGET)).toFixed(1); }, 60);
      const retry = root.querySelector('[data-act="retry"]');
      retry.addEventListener("click", function () { mode = r.mode; digits = r.digits; beginLevel(r.level); });
      root.querySelector('[data-act="finish"]').addEventListener("click", renderSetup);
      retry.focus({ preventScroll: true });
    }

    /* ======================= LEAVING EARLY ======================= */
    function askToEnd() {
      if (!run || run.phase === "done" || run.phase === "asking") return;
      const phaseBefore = run.phase;
      clearTimers();
      run.phase = "asking";
      ctx.confirm({
        title: "End this level?",
        body: "This attempt will not be saved. Your unlocked levels and past results are safe.",
        confirmText: "End level", cancelText: "Keep playing", danger: true
      }).then(function (yes) {
        if (destroyed || !run) return;
        if (yes) { renderSetup(); return; }
        run.phase = phaseBefore;
        if (phaseBefore === "ready" || phaseBefore === "show" || phaseBefore === "hold") {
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
    const tracks = [];
    let stars = 0, cleared = 0;
    Object.keys(s.tracks).forEach(function (k) {
      const parts = k.split("-");
      const t = normaliseTrack(s.tracks[k]);
      const st = Object.keys(t.cleared).reduce(function (n, lv) { return n + (Number(t.cleared[lv].stars) || 0); }, 0);
      stars += st; cleared += Object.keys(t.cleared).length;
      tracks.push({ key: k, mode: parts[0], digits: Number(parts[1]), level: t.unlocked, cleared: Object.keys(t.cleared).length, stars: st, started: trackStarted(t) });
    });
    const cur = normaliseTrack(s.tracks[trackKey(s.lastMode, s.lastDigits)]);
    const legacyLevels = s.levels && typeof s.levels === "object" ? s.levels : null;
    return {
      lastMode: s.lastMode, lastDigits: s.lastDigits,
      current: { mode: s.lastMode, digits: s.lastDigits, level: cur.selected },
      tracks: tracks, stars: stars, cleared: cleared,
      bestSpan: s.bestSpan,
      legacy: legacyLevels ? {
        forward: legacyLevels.forward ? Number(legacyLevels.forward.unlocked) || 1 : null,
        reverse: legacyLevels.reverse ? Number(legacyLevels.reverse.unlocked) || 1 : null
      } : null,
      maxLevel: MAX_LEVEL,
      params: params
    };
  }

  BT.games[GAME_ID] = { id: GAME_ID, name: "Number Recall", skill: "Memory", start: start, summary: summary };
})(window.BT);
