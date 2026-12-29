/*
  Brain Trainer - shared maths run engine (used by Quick Maths and Times Tables).

  Two ways to play:
  - COUNTDOWN: a fixed time (60 s). Answer as many as you can. Timer keeps running.
  - ENDLESS:   (saved as "open") no time limit. Timer counts up. Skip any question. Stop when you like.

  v0.5: a wrong answer pauses the clock and shows a step-by-step tip.
  Missed and skipped questions come back a few questions later.

  The engine handles the screen, keypad, timer, feedback and recording of each
  answer. The game tells it how to make questions and what to do at the end.
*/
window.BT = window.BT || {};

(function (BT) {
  "use strict";

  const U = BT.util;
  const K = BT.kit;
  const I = K.icon;

  const MAX_TYPED = 6;
  const OK_MS = 330;
  const COMEBACK_AFTER = 3;
  const SKIP_MS = 900;
  const STREAK_MARKS = [3, 5, 10, 15, 20, 30, 40, 50];

  /*
    opts:
      theme: "t-qm" | "t-tt"
      gameId, title, subtitle (pill small text)
      mode: "countdown" | "open"
      durationMs (countdown only)
      next(): returns { html, text, answer, meta }  (html is the question shown, text is plain)
      onFinish(result): called when the run ends normally (time up, or Stop in Open Run)
      onQuit(): called when the player leaves without saving
  */
  function start(root, ctx, opts) {
    K.ensureDefs();
    const isCountdown = opts.mode === "countdown";
    const s = {
      phase: "q", typed: "", q: null, qShownAt: 0,
      attempts: [], correct: 0, wrong: 0, skipped: 0, streak: 0, bestStreak: 0,
      startedAt: U.nowIso(), t0: performance.now(), pausedFor: 0, pauseStart: 0,
      ended: false
    };
    let timers = [];
    let ticker = null;
    let destroyed = false;
    let keyHandler = null;
    const comeback = [];   // missed questions waiting to be asked again

    function later(fn, ms) { const t = setTimeout(function () { if (!destroyed) fn(); }, ms); timers.push(t); return t; }
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function onKeyDown(e) { if (keyHandler && !destroyed) keyHandler(e); }
    document.addEventListener("keydown", onKeyDown);

    function elapsed() {
      const pausedNow = s.pauseStart ? performance.now() - s.pauseStart : 0;
      return performance.now() - s.t0 - s.pausedFor - pausedNow;
    }
    function remaining() { return Math.max(0, opts.durationMs - elapsed()); }

    ctx.setPlaying(true);

    /* ---------- Screen ---------- */
    root.innerHTML =
      '<section class="game play ' + opts.theme + '">' +
        '<div class="play-top">' +
          '<span class="pill">' + U.escapeHtml(opts.title) + '<small>' + U.escapeHtml(opts.subtitle || "") + '</small></span>' +
          (isCountdown
            ? '<button class="btn-end" data-act="end">' + I.close + '<span>End</span></button>'
            : '<button class="btn-end" data-act="stop">' + I.stop + '<span>Stop</span></button>') +
        '</div>' +
        '<div class="hud">' +
          '<div class="run-hud">' +
            '<div class="clock"><div><div class="clock-cap">' + (isCountdown ? "Time left" : "Time") + '</div>' +
              '<div class="clock-num" data-el="clock">' + (isCountdown ? U.formatClock(opts.durationMs) : "0:00") + '</div></div></div>' +
            '<div class="counts">' +
              '<div class="count ok" data-el="c-ok"><b>0</b><span>Right</span></div>' +
              '<div class="count miss" data-el="c-miss"><b>0</b><span>Wrong</span></div>' +
              (isCountdown ? "" : '<div class="count" data-el="c-skip"><b>0</b><span>Skip</span></div>') +
            '</div>' +
          '</div>' +
          (isCountdown ? '<div class="run-bar"><i data-el="bar"></i></div>' : "") +
        '</div>' +
        '<div class="stage" style="min-height:220px">' +
          '<div class="qcard" data-el="card"><p class="q-text" data-el="q"></p><div class="answer-box" data-el="ans"></div></div>' +
        '</div>' +
        (isCountdown ? "" :
          '<div class="run-actions"><button class="btn btn-secondary" data-act="skip">' + I.skip + 'Skip</button></div>') +
        K.keypadHtml({ compact: true }) +
        '<div class="tip" data-el="tip" hidden></div>' +
      '</section>';

    const el = {};
    root.querySelectorAll("[data-el]").forEach(function (n) { el[n.getAttribute("data-el")] = n; });
    K.bindKeypad(root, press);
    const endBtn = root.querySelector('[data-act="end"]');
    if (endBtn) endBtn.addEventListener("click", askToEnd);
    const stopBtn = root.querySelector('[data-act="stop"]');
    if (stopBtn) stopBtn.addEventListener("click", askToStop);
    const skipBtn = root.querySelector('[data-act="skip"]');
    if (skipBtn) skipBtn.addEventListener("click", skip);

    keyHandler = function (e) {
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); press(e.key); }
      else if (e.key === "Backspace" || e.key === "Delete") { e.preventDefault(); press("del"); }
      else if (e.key === "Enter") { e.preventDefault(); press("ok"); }
      else if (!isCountdown && (e.key === "s" || e.key === "S")) { e.preventDefault(); skip(); }
      else if (e.key === "Escape") { if (isCountdown) askToEnd(); else askToStop(); }
    };

    /* ---------- Timer ---------- */
    function tick() {
      if (s.ended || s.pauseStart) return;
      if (isCountdown) {
        const left = remaining();
        el.clock.textContent = U.formatClock(left + 999);
        el.clock.classList.toggle("low", left <= 10000);
        el.bar.style.transform = "scaleX(" + (left / opts.durationMs).toFixed(4) + ")";
        if (left <= 0) finish("time");
      } else {
        el.clock.textContent = U.formatClock(elapsed());
      }
    }
    ticker = setInterval(tick, 100);

    /* ---------- Questions ---------- */
    function newQuestion() {
      if (s.ended) return;
      const due = comeback.findIndex(function (c) { return c.due <= s.attempts.length; });
      s.q = due >= 0 ? comeback.splice(due, 1)[0].q : opts.next();
      s.typed = "";
      s.phase = "q";
      el.card.className = "qcard";
      el.q.innerHTML = s.q.html;
      el.q.classList.remove("in"); void el.q.offsetWidth; el.q.classList.add("in");
      el.card.querySelectorAll(".reveal, .float-plus, .streak-tag").forEach(function (n) { n.parentNode.removeChild(n); });
      fitQuestion();
      drawAnswer();
      s.qShownAt = performance.now();
    }

    function fitQuestion() {
      const len = (s.q.text || "").length;
      el.q.style.fontSize = len > 13 ? "2rem" : len > 10 ? "2.4rem" : "";
    }

    function drawAnswer() {
      el.ans.classList.toggle("typing", s.phase === "q");
      el.ans.innerHTML = s.typed ? U.escapeHtml(s.typed) + (s.phase === "q" ? '<span class="caret"></span>' : "")
                                 : (s.phase === "q" ? '<span class="caret"></span>' : "");
      const ok = root.querySelector('[data-key="ok"]');
      if (ok) ok.disabled = !s.typed || s.phase !== "q";
    }

    function press(k) {
      if (s.phase === "tip") { if (k === "ok") closeTip(); return; }
      if (s.ended || s.phase !== "q") return;
      if (k === "del") s.typed = s.typed.slice(0, -1);
      else if (k === "ok") { if (s.typed) submit(); return; }
      else if (s.typed.length < MAX_TYPED) s.typed = (s.typed === "0" ? "" : s.typed) + k;
      drawAnswer();
    }

    function record(result, given) {
      const a = Object.assign({}, s.q.meta || {}, {
        gameId: opts.gameId,
        runMode: opts.mode,
        question: s.q.text,
        answer: s.q.answer,
        given: given,
        result: result,
        correct: result === "correct",
        responseMs: Math.round(performance.now() - s.qShownAt),
        at: U.nowIso(),
        index: s.attempts.length + 1
      });
      s.attempts.push(a);
      if (result !== "correct") comeback.push({ q: s.q, due: s.attempts.length + COMEBACK_AFTER - 1 });
      if (opts.onAnswer) opts.onAnswer(s.q, result);
      return a;
    }

    function bump(name, value) {
      const box = el[name];
      if (!box) return;
      box.querySelector("b").textContent = value;
      box.classList.remove("pop"); void box.offsetWidth; box.classList.add("pop");
    }

    function submit() {
      const given = Number(s.typed);
      if (given === s.q.answer) {
        s.phase = "fb";
        record("correct", given);
        s.correct += 1; s.streak += 1; s.bestStreak = Math.max(s.bestStreak, s.streak);
        bump("c-ok", s.correct);
        el.card.classList.add("is-ok");
        drawAnswer();
        const plus = document.createElement("span");
        plus.className = "float-plus"; plus.textContent = "+1";
        el.card.appendChild(plus);
        if (STREAK_MARKS.indexOf(s.streak) >= 0) {
          const tag = document.createElement("span");
          tag.className = "streak-tag"; tag.innerHTML = I.flame + " " + s.streak + " in a row";
          el.card.appendChild(tag);
          K.flash("ok");
        }
        U.vibrate(10);
        later(newQuestion, OK_MS);
      } else {
        s.phase = "fb";
        record("wrong", given);
        s.wrong += 1; s.streak = 0;
        bump("c-miss", s.wrong);
        el.card.classList.add("is-miss");
        el.card.classList.remove("shake"); void el.card.offsetWidth; el.card.classList.add("shake");
        drawAnswer();
        U.vibrate([25, 30, 25]);
        pause();
        later(function () { showTip(given); }, 500);
      }
    }

    function skip() {
      if (isCountdown || s.ended || s.phase !== "q") return;
      s.phase = "fb";
      record("skipped", null);
      s.skipped += 1; s.streak = 0;
      bump("c-skip", s.skipped);
      el.card.classList.add("is-skip");
      s.typed = "–";
      drawAnswer();
      showReveal("Skipped · answer", s.q.answer);
      later(newQuestion, SKIP_MS);
    }

    /* ---------- Tip after a wrong answer (the clock is paused) ---------- */
    function showTip(given) {
      if (s.ended) return;
      const t = BT.coach.tipFor(s.q);
      const full = s.q.text.indexOf("?") >= 0 ? s.q.text.replace("?", s.q.answer) : s.q.text + " = " + s.q.answer;
      el.tip.innerHTML =
        '<div class="tip-card"><p class="tip-q">' + U.escapeHtml(full) + '</p><p class="tip-bad">You typed ' + U.escapeHtml(String(given)) + '</p></div>' +
        (t ? '<div class="tip-card"><p class="tip-title">' + U.escapeHtml(t.title) + '</p><p class="muted small">' + U.escapeHtml(t.sub) + '</p>' +
          t.steps.map(function (st) { return '<p class="tip-step"><b>' + U.escapeHtml(st.e) + '</b><small>' + U.escapeHtml(st.n) + '</small></p>'; }).join("") + '</div>' : "") +
        '<button class="btn btn-primary btn-big btn-block" data-act="gotit">Got it</button>';
      pause();
      s.phase = "tip";
      el.tip.hidden = false;
      root.querySelector(".game").classList.add("tipping");
      el.tip.querySelector('[data-act="gotit"]').addEventListener("click", closeTip);
      window.scrollTo(0, 0);
    }

    function closeTip() {
      if (s.ended || s.phase !== "tip") return;
      el.tip.hidden = true;
      root.querySelector(".game").classList.remove("tipping");
      resume();
      newQuestion();
    }

    function showReveal(label, value) {
      const r = document.createElement("span");
      r.className = "reveal";
      r.innerHTML = U.escapeHtml(label) + ' <b>' + U.escapeHtml(String(value)) + '</b>';
      el.card.appendChild(r);
    }

    /* ---------- Ending ---------- */
    function result(endedBy) {
      const answered = s.correct + s.wrong;
      const timed = s.attempts.filter(function (a) { return a.result === "correct"; }).map(function (a) { return a.responseMs; });
      return {
        mode: opts.mode, endedBy: endedBy,
        startedAt: s.startedAt, endedAt: U.nowIso(),
        elapsedMs: isCountdown ? Math.min(opts.durationMs, Math.round(elapsed())) : Math.round(elapsed()),
        durationMs: isCountdown ? opts.durationMs : null,
        attempts: s.attempts,
        attempted: s.attempts.length, correct: s.correct, wrong: s.wrong, skipped: s.skipped,
        accuracy: answered ? Math.round((s.correct / answered) * 100) : 0,
        avgCorrectMs: timed.length ? Math.round(U.average(timed)) : 0,
        bestStreak: s.bestStreak
      };
    }

    function finish(endedBy) {
      if (s.ended) return;
      s.ended = true;
      clearInterval(ticker); ticker = null;
      clearTimers();
      keyHandler = null;
      opts.onFinish(result(endedBy));
    }

    function pause() { if (!s.pauseStart) s.pauseStart = performance.now(); }
    function resume() { if (s.pauseStart) { s.pausedFor += performance.now() - s.pauseStart; s.pauseStart = 0; } }

    function askToEnd() {
      if (s.ended) return;
      pause();
      ctx.confirm({
        title: "End this run?",
        body: "This countdown will not be saved. Your past results are safe.",
        confirmText: "End run", cancelText: "Keep playing", danger: true
      }).then(function (yes) {
        if (destroyed || s.ended) return;
        if (yes) { s.ended = true; clearInterval(ticker); clearTimers(); keyHandler = null; opts.onQuit(); return; }
        if (s.phase !== "tip") resume();   // the clock stays paused while a tip is open
      });
    }

    function askToStop() {
      if (s.ended) return;
      if (!s.attempts.length) { s.ended = true; clearInterval(ticker); clearTimers(); keyHandler = null; opts.onQuit(); return; }
      pause();
      ctx.confirm({
        title: "Finish this run?",
        body: "Your " + s.attempts.length + (s.attempts.length === 1 ? " answer" : " answers") + " will be saved.",
        confirmText: "Finish", cancelText: "Keep going"
      }).then(function (yes) {
        if (destroyed || s.ended) return;
        if (yes) { resume(); finish("stop"); }
        else if (s.phase !== "tip") resume();
      });
    }

    function destroy() {
      destroyed = true;
      s.ended = true;
      if (ticker) clearInterval(ticker);
      clearTimers();
      document.removeEventListener("keydown", onKeyDown);
    }

    newQuestion();
    return { destroy: destroy };
  }

  /* ---------- Shared results screen pieces ---------- */
  function statsGrid(r) {
    function stat(label, value) { return '<div class="stat"><p class="stat-label">' + label + '</p><p class="stat-value">' + value + '</p></div>'; }
    return '<div class="stat-grid">' +
      stat("Accuracy", (r.correct + r.wrong) ? r.accuracy + "%" : "–") +
      stat("Avg. correct answer", r.avgCorrectMs ? U.formatSeconds(r.avgCorrectMs) : "–") +
      stat("Wrong", r.wrong) +
      (r.mode === "open" ? stat("Skipped", r.skipped) : stat("Best streak", r.bestStreak)) +
      (r.mode === "open" ? stat("Total time", U.formatClock(r.elapsedMs)) : "") +
      (r.mode === "open" ? stat("Best streak", r.bestStreak) : "") +
    '</div>';
  }

  BT.mathsRun = { start: start, statsGrid: statsGrid };
})(window.BT);
