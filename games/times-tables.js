/*
  Brain Trainer - GAME: Times Tables (new in v0.4)

  - Choose any tables from ×2 to ×12 (one or many).
  - Question types (choose any mix):
      Standard   7 × 8 = ?
      Missing    7 × ? = 56
      Division   56 ÷ 7 = ?
  - Modes: Countdown (60 s) or Open Run (no time limit, Skip allowed).
  - Every table is tracked separately (attempts, right, wrong, skipped, time),
    so later versions can see e.g. that ×8 is slower than ×7.
    No labels like "strong" or "weak" are given yet.
*/
window.BT = window.BT || {};
BT.games = BT.games || {};

(function (BT) {
  "use strict";

  const U = BT.util;
  const K = BT.kit;
  const I = K.icon;

  const GAME_ID = "times-tables";
  const TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const FACTORS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const COUNTDOWN_MS = 60000;
  const TYPES = ["std", "miss", "div"];
  const TYPE_LABEL = { std: "Standard", miss: "Missing number", div: "Division" };
  const TYPE_EXAMPLE = { std: "7 \u00D7 8", miss: "7 \u00D7 ? = 56", div: "56 \u00F7 7" };

  const DEFAULTS = { lastMode: "countdown", selected: [6, 7, 8], types: ["std"], tables: {}, bests: {}, runs: 0, lastPlayedAt: null };

  function load() {
    const s = BT.storage.getGame(GAME_ID, DEFAULTS);
    s.lastMode = s.lastMode === "open" ? "open" : "countdown";
    s.selected = (Array.isArray(s.selected) ? s.selected : []).map(Number).filter(function (t) { return TABLES.indexOf(t) >= 0; });
    if (!s.selected.length) s.selected = [6, 7, 8];
    s.types = (Array.isArray(s.types) ? s.types : []).filter(function (t) { return TYPES.indexOf(t) >= 0; });
    if (!s.types.length) s.types = ["std"];
    return s;
  }

  function selectionKey(tables, types) { return tables.slice().sort(function (a, b) { return a - b; }).join(",") + "|" + TYPES.filter(function (t) { return types.indexOf(t) >= 0; }).join(","); }

  /* ---------- Question maker ---------- */
  function makeQuestion(tables, types, last) {
    let q, guard = 0;
    do {
      const t = U.pick(tables), f = U.pick(FACTORS), type = U.pick(types), p = t * f;
      let text, html, answer;
      if (type === "std") {
        const flip = Math.random() < .5;
        const a = flip ? f : t, b = flip ? t : f;
        text = a + " \u00D7 " + b; answer = p;
        html = '<span>' + a + '</span><span class="op">\u00D7</span><span>' + b + '</span>';
      } else if (type === "miss") {
        text = t + " \u00D7 ? = " + p; answer = f;
        html = '<span>' + t + '</span><span class="op">\u00D7</span><span class="gap">?</span><span class="op">=</span><span>' + p + '</span>';
      } else {
        text = p + " \u00F7 " + t; answer = f;
        html = '<span>' + p + '</span><span class="op">\u00F7</span><span>' + t + '</span>';
      }
      q = { text: text, html: html, answer: answer, meta: { op: type === "div" ? "div" : "mul", qtype: type, table: t, factor: f } };
      guard++;
    } while (last && q.text === last && guard < 8);
    return q;
  }

  /* ------------------------------------------------------------------ */
  function start(root, ctx) {
    K.ensureDefs();
    let saved = load();
    let mode = saved.lastMode;
    let selected = saved.selected.slice();
    let types = saved.types.slice();
    let runner = null;
    let timers = [];
    let destroyed = false;
    let keyHandler = null;

    function later(fn, ms) { const t = setTimeout(function () { if (!destroyed) fn(); }, ms); timers.push(t); return t; }
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function onKeyDown(e) { if (keyHandler && !destroyed) keyHandler(e); }
    document.addEventListener("keydown", onKeyDown);
    function stopRunner() { if (runner) { runner.destroy(); runner = null; } }
    function persistChoice() { BT.storage.updateGame(GAME_ID, { lastMode: mode, selected: selected.slice(), types: types.slice() }); }
    function focusSel(sel) { const el = root.querySelector(sel); if (el && !el.disabled) el.focus(); }

    /* ======================= SETUP ======================= */
    function renderSetup() {
      stopRunner();
      K.cleanup();
      clearTimers();
      ctx.setPlaying(false);
      saved = load();
      const sorted = selected.slice().sort(function (a, b) { return a - b; });
      const best = saved.bests[selectionKey(selected, types)];

      let tChips = "";
      TABLES.forEach(function (t) {
        const on = selected.indexOf(t) >= 0;
        tChips += '<button class="tchip" data-table="' + t + '" aria-pressed="' + on + '" aria-label="Times ' + t + '">\u00D7' + t + '</button>';
      });
      let typeChips = "";
      TYPES.forEach(function (t) {
        const on = types.indexOf(t) >= 0;
        typeChips += '<button class="tchip word" data-type="' + t + '" aria-pressed="' + on + '">' + TYPE_LABEL[t] + ' <span class="num" style="opacity:.75">' + TYPE_EXAMPLE[t] + '</span></button>';
      });

      root.innerHTML =
        '<section class="game t-tt fade-in">' +
          '<div class="game-head">' +
            '<button class="icon-btn" data-act="back" aria-label="Back">' + I.back + '</button>' +
            '<div><p class="label">Maths</p><h1>Times Tables</h1></div>' +
            '<span class="game-badge" aria-hidden="true">' + I.times + '</span>' +
          '</div>' +

          '<div class="segmented" role="radiogroup" aria-label="Mode">' +
            modeButton("countdown", "Countdown", "60 seconds, go fast") +
            modeButton("open", "Open Run", "No time limit · Skip") +
          '</div>' +

          '<p class="field-label">Tables</p>' +
          '<div class="chips" role="group" aria-label="Tables">' + tChips + '</div>' +
          '<div class="chip-actions"><button class="btn btn-secondary" data-act="all">Select all</button><button class="btn btn-ghost" data-act="clear">Clear</button></div>' +

          '<p class="field-label">Question types</p>' +
          '<div class="chips" role="group" aria-label="Question types">' + typeChips + '</div>' +

          '<div class="setup-hero">' +
            '<span class="sh-big" aria-hidden="true">\u00D7</span>' +
            '<div class="sh-row">' +
              '<div><p class="sh-kicker">' + (mode === "countdown" ? "Countdown · 60 s" : "Open Run") + '</p>' +
              '<p class="sh-title">' + (sorted.length ? (sorted.length > 6 ? sorted.length + " tables" : sorted.map(function (t) { return "\u00D7" + t; }).join("  ")) : "Pick at least one table") + '</p></div>' +
            '</div>' +
            '<div class="sh-meta">' +
              '<span>' + types.map(function (t) { return TYPE_LABEL[t]; }).join(" · ") + '</span>' +
              (mode === "countdown" ? '<span>' + I.trophy.replace('width="20" height="20"', 'width="15" height="15"') + (best ? "Best " + best.count : "No best yet") + '</span>' : '<span>' + I.infinity + 'Stop any time</span>') +
            '</div>' +
            '<button class="btn btn-white btn-big btn-block" data-act="play"' + (selected.length ? "" : " disabled") + '>' + I.play + 'Start</button>' +
          '</div>' +
          '<p class="hint">Each table is tracked separately in Progress.</p>' +
        '</section>';

      root.querySelector('[data-act="back"]').addEventListener("click", function () { ctx.exit(); });
      root.querySelector('[data-act="play"]').addEventListener("click", play);
      root.querySelector('[data-act="all"]').addEventListener("click", function () { selected = TABLES.slice(); persistChoice(); renderSetup(); });
      root.querySelector('[data-act="clear"]').addEventListener("click", function () { selected = []; renderSetup(); });
      root.querySelectorAll("[data-mode]").forEach(function (b) {
        b.addEventListener("click", function () { mode = b.getAttribute("data-mode"); persistChoice(); renderSetup(); focusSel('[data-mode="' + mode + '"]'); });
      });
      root.querySelectorAll("[data-table]").forEach(function (b) {
        b.addEventListener("click", function () {
          const t = Number(b.getAttribute("data-table"));
          const i = selected.indexOf(t);
          if (i >= 0) selected.splice(i, 1); else selected.push(t);
          if (selected.length) persistChoice();
          renderSetup(); focusSel('[data-table="' + t + '"]');
        });
      });
      root.querySelectorAll("[data-type]").forEach(function (b) {
        b.addEventListener("click", function () {
          const t = b.getAttribute("data-type");
          const i = types.indexOf(t);
          if (i >= 0) { if (types.length === 1) { ctx.toast("Keep at least one question type."); return; } types.splice(i, 1); }
          else types.push(t);
          persistChoice(); renderSetup(); focusSel('[data-type="' + t + '"]');
        });
      });
      keyHandler = function (e) {
        const tg = e.target;
        if (e.key === "Enter" && !(tg && (tg.tagName === "BUTTON" || tg.tagName === "INPUT"))) { e.preventDefault(); play(); }
      };
    }

    function modeButton(value, label, sub) {
      const on = mode === value;
      return '<button class="seg" role="radio" data-mode="' + value + '" aria-checked="' + on + '">' +
        '<span class="seg-title">' + (value === "countdown" ? I.timer : I.infinity) + label + '</span><span class="seg-sub">' + sub + '</span></button>';
    }

    /* ======================= PLAY ======================= */
    function play() {
      if (!selected.length) { ctx.toast("Pick at least one table."); return; }
      keyHandler = null;
      K.cleanup();
      const runTables = selected.slice().sort(function (a, b) { return a - b; });
      const runTypes = types.slice(), runMode = mode;
      let last = null;
      runner = BT.mathsRun.start(root, ctx, {
        theme: "t-tt", gameId: GAME_ID, title: "Times Tables",
        subtitle: (runTables.length > 4 ? runTables.length + " tables" : runTables.map(function (t) { return "\u00D7" + t; }).join(" ")) + " · " + (runMode === "countdown" ? "Countdown" : "Open Run"),
        mode: runMode, durationMs: COUNTDOWN_MS,
        next: function () { const q = makeQuestion(runTables, runTypes, last); last = q.text; return q; },
        onFinish: function (r) { runner = null; finishRun(r, runTables, runTypes, runMode); },
        onQuit: function () { runner = null; renderSetup(); }
      });
    }

    /* ======================= SAVE + RESULTS ======================= */
    function finishRun(r, runTables, runTypes, runMode) {
      saved = load();
      const tables = JSON.parse(JSON.stringify(saved.tables || {}));
      function bumpStats(o, a) {
        o.attempts = (o.attempts || 0) + 1;
        if (a.result === "correct") { o.correct = (o.correct || 0) + 1; o.correctMsTotal = (o.correctMsTotal || 0) + a.responseMs; }
        else if (a.result === "wrong") o.wrong = (o.wrong || 0) + 1;
        else o.skipped = (o.skipped || 0) + 1;
      }
      r.attempts.forEach(function (a) {
        const key = String(a.table);
        const t = tables[key] || { attempts: 0, correct: 0, wrong: 0, skipped: 0, correctMsTotal: 0, byType: {} };
        bumpStats(t, a);
        t.byType = t.byType || {};
        t.byType[a.qtype] = t.byType[a.qtype] || { attempts: 0, correct: 0, wrong: 0, skipped: 0, correctMsTotal: 0 };
        bumpStats(t.byType[a.qtype], a);
        t.lastAt = a.at;
        tables[key] = t;
      });

      const bests = JSON.parse(JSON.stringify(saved.bests || {}));
      const bkey = selectionKey(runTables, runTypes);
      let newBest = false, firstScore = false;
      if (runMode === "countdown" && r.correct > 0) {
        const prev = bests[bkey] ? Number(bests[bkey].count) || 0 : 0;
        if (r.correct > prev) { newBest = prev > 0; firstScore = prev === 0; bests[bkey] = { count: r.correct, at: U.nowIso() }; }
      }

      // Per-table result for this run (shown on the results screen)
      const perTable = {};
      r.attempts.forEach(function (a) {
        const p = perTable[a.table] || { n: 0, ok: 0 };
        p.n += 1; if (a.result === "correct") p.ok += 1;
        perTable[a.table] = p;
      });

      const sessionSaved = r.attempts.length ? BT.storage.recordSession({
        gameId: GAME_ID, mode: runMode, source: "free", startedAt: r.startedAt, endedAt: r.endedAt, completed: true,
        endedBy: r.endedBy, tables: runTables, types: runTypes, durationMs: r.durationMs, elapsedMs: r.elapsedMs,
        attempted: r.attempted, correctCount: r.correct, wrongCount: r.wrong, skippedCount: r.skipped,
        accuracy: r.accuracy, avgCorrectMs: r.avgCorrectMs, bestStreak: r.bestStreak
      }, r.attempts.map(function (a) { return Object.assign({ mode: runMode }, a); })) : true;

      BT.storage.updateGame(GAME_ID, {
        tables: tables, bests: bests, lastMode: runMode, selected: runTables, types: runTypes,
        runs: (Number(saved.runs) || 0) + 1, lastPlayedAt: U.nowIso()
      });
      ctx.setPlaying(true);

      const kicker = (runTables.length > 4 ? runTables.length + " tables" : runTables.map(function (t) { return "\u00D7" + t; }).join(" ")) + " · " + (runMode === "countdown" ? "Countdown" : "Open Run");
      const tableRows = Object.keys(perTable).sort(function (a, b) { return a - b; }).map(function (t) {
        const p = perTable[t];
        return '<div class="tcell' + (p.n ? " has" : "") + '"><b>\u00D7' + t + '</b><span>' + p.ok + ' / ' + p.n + ' right</span></div>';
      }).join("");
      const tableBlock = tableRows ? '<p class="field-label">By table</p><div class="tgrid">' + tableRows + '</div>' : "";
      const buttons =
        '<button class="btn btn-game btn-big" data-act="again">Play again</button>' +
        '<button class="btn btn-secondary" data-act="finish">Finish for now</button>';

      if (newBest) {
        root.innerHTML = '<div class="t-tt">' + K.celebrationHtml({
          kicker: kicker, medalIcon: I.trophy.replace('width="20" height="20"', ''),
          title: "New best!", stars: null,
          sub: r.correct + " correct in 60 seconds · " + r.accuracy + "% accuracy",
          question: null, buttons: buttons
        }) + '<div class="card" style="margin-top:14px">' + BT.mathsRun.statsGrid(r) + tableBlock + '</div></div>';
        K.playCelebration(root, later);
      } else {
        root.innerHTML =
          '<section class="game results t-tt">' +
            '<div class="res-card">' +
              '<p class="label">' + kicker + '</p>' +
              '<h1>' + (r.endedBy === "time" ? "Time's up!" : "Run finished") + '</h1>' +
              '<p class="res-big">' + r.correct + '<small> correct</small></p>' +
              '<p class="res-cap">' + (runMode === "countdown" ? "in 60 seconds" : "in " + U.formatClock(r.elapsedMs) + " · " + r.attempted + " questions") + '</p>' +
              (firstScore ? '<ul class="highlights"><li class="hl">' + I.trophy + '<span><strong>First score set</strong> for this selection</span></li></ul>' : "") +
              BT.mathsRun.statsGrid(r) + tableBlock +
            '</div>' +
            (sessionSaved ? "" : '<p class="banner banner-warn">This result could not be saved on this device.</p>') +
            '<div class="btn-row">' + buttons + '</div>' +
          '</section>';
      }
      root.querySelector('[data-act="again"]').addEventListener("click", function () { mode = runMode; selected = runTables.slice(); types = runTypes.slice(); play(); });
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

  function summary() {
    const s = load();
    return { tables: s.tables, selected: s.selected, lastMode: s.lastMode, runs: BT.storage.getSessions(GAME_ID).length };
  }

  BT.games[GAME_ID] = { id: GAME_ID, name: "Times Tables", skill: "Multiplication", start: start, summary: summary, TABLES: TABLES, TYPE_LABEL: TYPE_LABEL };
})(window.BT);
