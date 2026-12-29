/*
  Brain Trainer - GAME: Times Tables (new in v0.4)

  - Choose any tables from ×2 to ×12 (one or many).
  - Question types (choose any mix):
      Standard   7 × 8 = ?
      Missing    7 × ? = 56
      Division   56 ÷ 7 = ?
  - Play (endless, Skip allowed) is the main button. 60-second challenge is an extra.
  - v0.5: tables you miss or answer slowly are asked more often.
  - v0.6: "Full table" type races one table x1 to x12 (screen lives in full-table.js).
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

  const DEFAULTS = { lastMode: "countdown", selected: [6, 7, 8], types: ["std"], tables: {}, bests: {}, full: false, fullTable: 2, fullBest: {}, runs: 0, lastPlayedAt: null };

  function load() {
    const s = BT.storage.getGame(GAME_ID, DEFAULTS);
    s.lastMode = s.lastMode === "open" ? "open" : "countdown";
    s.selected = (Array.isArray(s.selected) ? s.selected : []).map(Number).filter(function (t) { return TABLES.indexOf(t) >= 0; });
    if (!s.selected.length) s.selected = [6, 7, 8];
    s.types = (Array.isArray(s.types) ? s.types : []).filter(function (t) { return TYPES.indexOf(t) >= 0; });
    if (!s.types.length) s.types = ["std"];
    s.full = s.full === true;
    s.fullTable = TABLES.indexOf(Number(s.fullTable)) >= 0 ? Number(s.fullTable) : 2;
    return s;
  }

  function selectionKey(tables, types) { return tables.slice().sort(function (a, b) { return a - b; }).join(",") + "|" + TYPES.filter(function (t) { return types.indexOf(t) >= 0; }).join(","); }

  /* ---------- Question maker ---------- */
  function makeQuestion(tables, types, last, weights) {
    let q, guard = 0;
    do {
      const t = BT.coach.weightedPick(tables, weights), f = U.pick(FACTORS), type = U.pick(types), p = t * f;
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
    let full = saved.full;
    let fullTable = saved.fullTable;
    let runner = null;
    let timers = [];
    let destroyed = false;
    let keyHandler = null;

    function later(fn, ms) { const t = setTimeout(function () { if (!destroyed) fn(); }, ms); timers.push(t); return t; }
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function onKeyDown(e) { if (keyHandler && !destroyed) keyHandler(e); }
    document.addEventListener("keydown", onKeyDown);
    function stopRunner() { if (runner) { runner.destroy(); runner = null; } }
    function persistChoice() { BT.storage.updateGame(GAME_ID, { lastMode: mode, selected: selected.slice(), types: types.slice(), full: full, fullTable: fullTable }); }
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
        const on = full ? t === fullTable : selected.indexOf(t) >= 0;
        tChips += '<button class="tchip" data-table="' + t + '" aria-pressed="' + on + '" aria-label="Times ' + t + '">\u00D7' + t + '</button>';
      });
      let typeChips = "";
      TYPES.forEach(function (t) {
        const on = !full && types.indexOf(t) >= 0;
        typeChips += '<button class="tchip word" data-type="' + t + '" aria-pressed="' + on + '">' + TYPE_LABEL[t] + ' <span class="num" style="opacity:.75">' + TYPE_EXAMPLE[t] + '</span></button>';
      });
      typeChips += '<button class="tchip word" data-full aria-pressed="' + full + '">Full table <span class="num" style="opacity:.75">\u00D71 to \u00D712</span></button>';
      const fb = saved.fullBest[String(fullTable)];

      root.innerHTML =
        '<section class="game t-tt fade-in">' +
          '<div class="game-head">' +
            '<button class="icon-btn" data-act="back" aria-label="Back">' + I.back + '</button>' +
            '<div><p class="label">Maths</p><h1>Times Tables</h1></div>' +
            '<span class="game-badge" aria-hidden="true">' + I.times + '</span>' +
          '</div>' +

          '<p class="field-label">' + (full ? "Pick one table" : "Tables") + '</p>' +
          '<div class="chips" role="group" aria-label="Tables">' + tChips + '</div>' +
          (full ? "" : '<div class="chip-actions"><button class="btn btn-secondary" data-act="all">Select all</button><button class="btn btn-ghost" data-act="clear">Clear</button></div>') +

          '<p class="field-label">Question types</p>' +
          '<div class="chips" role="group" aria-label="Question types">' + typeChips + '</div>' +

          (full
            ? '<div class="setup-hero">' +
                '<p class="sh-kicker">Race the clock</p><p class="sh-title">\u00D7' + fullTable + ' full table</p>' +
                '<div class="sh-meta"><span>' + (fb ? "Best " + U.formatSeconds(fb.ms) : "No best time yet") + '</span></div>' +
                '<button class="btn btn-white btn-big btn-block" data-act="race">' + I.play + 'Start</button>' +
              '</div>' +
              '<p class="hint">Answers are marked after number 12.<br>Get all 12 right to set a best time.</p>'
            : '<div class="setup-hero">' +
            '<span class="sh-big" aria-hidden="true">\u00D7</span>' +
            '<div class="sh-row">' +
              '<div><p class="sh-kicker">' + "Keep going as long as you like" + '</p>' +
              '<p class="sh-title">' + (sorted.length ? (sorted.length > 6 ? sorted.length + " tables" : sorted.map(function (t) { return "\u00D7" + t; }).join("  ")) : "Pick at least one table") + '</p></div>' +
            '</div>' +
            '<div class="sh-meta">' +
              '<span>' + types.map(function (t) { return TYPE_LABEL[t]; }).join(" · ") + '</span>' +
              '<span>' + (best ? "60 s best " + best.count : "No 60 s best yet") + '</span>' +
            '</div>' +
            '<button class="btn btn-white btn-big btn-block" data-act="play"' + (selected.length ? "" : " disabled") + '>' + I.play + 'Play</button>' +
            '<button class="btn btn-secondary btn-block btn-timed" data-act="play60"' + (selected.length ? "" : " disabled") + '>' + I.timer + '60-second challenge</button>' +
          '</div>' +
          '<p class="hint">Weak tables are asked more often.</p>') +
        '</section>';

      root.querySelector('[data-act="back"]').addEventListener("click", function () { ctx.exit(); });
      function on(sel, fn) { const b = root.querySelector(sel); if (b) b.addEventListener("click", fn); }
      on('[data-act="play"]', function () { mode = "open"; play(); });
      on('[data-act="play60"]', function () { mode = "countdown"; play(); });
      on('[data-act="race"]', race);
      on('[data-act="all"]', function () { selected = TABLES.slice(); persistChoice(); renderSetup(); });
      on('[data-act="clear"]', function () { selected = []; renderSetup(); });
      on('[data-full]', function () { full = true; persistChoice(); renderSetup(); focusSel('[data-full]'); });
      root.querySelectorAll("[data-table]").forEach(function (b) {
        b.addEventListener("click", function () {
          const t = Number(b.getAttribute("data-table"));
          if (full) { fullTable = t; persistChoice(); renderSetup(); focusSel('[data-table="' + t + '"]'); return; }
          const i = selected.indexOf(t);
          if (i >= 0) selected.splice(i, 1); else selected.push(t);
          if (selected.length) persistChoice();
          renderSetup(); focusSel('[data-table="' + t + '"]');
        });
      });
      root.querySelectorAll("[data-type]").forEach(function (b) {
        b.addEventListener("click", function () {
          const t = b.getAttribute("data-type");
          if (full) {   // leaving Full table: switch to the type that was tapped
            full = false; types = [t]; persistChoice(); renderSetup(); focusSel('[data-type="' + t + '"]'); return;
          }
          const i = types.indexOf(t);
          if (i >= 0) { if (types.length === 1) { ctx.toast("Keep at least one question type."); return; } types.splice(i, 1); }
          else types.push(t);
          persistChoice(); renderSetup(); focusSel('[data-type="' + t + '"]');
        });
      });
      keyHandler = function (e) {
        const tg = e.target;
        if (e.key === "Enter" && !(tg && (tg.tagName === "BUTTON" || tg.tagName === "INPUT"))) { e.preventDefault(); if (full) race(); else { mode = "open"; play(); } }
      };
    }

    /* ======================= FULL TABLE RACE ======================= */
    function race() {
      persistChoice();
      keyHandler = null;
      K.cleanup();
      stopRunner();
      runner = BT.fullTable.start(root, ctx, {
        table: fullTable,
        onFinish: function (r) { runner = null; finishRace(r); },
        onQuit: function () { runner = null; renderSetup(); }
      });
    }

    function finishRace(r) {
      saved = load();
      const key = String(r.table);
      const tables = JSON.parse(JSON.stringify(saved.tables || {}));
      const t = tables[key] || { attempts: 0, correct: 0, wrong: 0, skipped: 0, correctMsTotal: 0, byType: {} };
      t.byType = t.byType || {};
      t.byType.full = t.byType.full || { attempts: 0, correct: 0, wrong: 0, skipped: 0, correctMsTotal: 0 };
      const attempts = r.answers.map(function (a) {
        [t, t.byType.full].forEach(function (o) {
          o.attempts = (o.attempts || 0) + 1;
          if (a.correct) { o.correct = (o.correct || 0) + 1; o.correctMsTotal = (o.correctMsTotal || 0) + a.responseMs; }
          else o.wrong = (o.wrong || 0) + 1;
        });
        return { gameId: GAME_ID, mode: "full", op: "mul", qtype: "full", table: r.table, factor: a.factor,
          question: r.table + " \u00D7 " + a.factor, answer: a.answer, given: a.given,
          result: a.correct ? "correct" : "wrong", correct: a.correct, responseMs: a.responseMs, at: r.endedAt, index: a.factor };
      });
      t.lastAt = r.endedAt;
      tables[key] = t;

      // A best time only counts when all 12 are right.
      const fullBest = JSON.parse(JSON.stringify(saved.fullBest || {}));
      const prev = fullBest[key] ? fullBest[key].ms : 0;
      const clean = r.correct === r.answers.length;
      const newBest = clean && (!prev || r.elapsedMs < prev);
      if (newBest) fullBest[key] = { ms: r.elapsedMs, at: r.endedAt };

      const sessionSaved = BT.storage.recordSession({
        gameId: GAME_ID, mode: "full", source: "free", startedAt: r.startedAt, endedAt: r.endedAt, completed: true,
        tables: [r.table], types: ["full"], elapsedMs: r.elapsedMs, points: r.points,
        attempted: r.answers.length, correctCount: r.correct, wrongCount: r.answers.length - r.correct, skippedCount: 0,
        accuracy: Math.round(r.correct / r.answers.length * 100)
      }, attempts);
      BT.storage.updateGame(GAME_ID, { tables: tables, fullBest: fullBest, runs: (Number(saved.runs) || 0) + 1, lastPlayedAt: r.endedAt });
      ctx.setPlaying(true);

      let note;
      if (!clean) note = "Get all 12 right to set a best time. Tap a red box for a tip.";
      else if (!prev) note = "First best time set!";
      else if (newBest) note = U.formatSeconds(prev - r.elapsedMs) + " faster than your best!";
      else note = "Your best is " + U.formatSeconds(prev) + ".";

      root.innerHTML =
        '<section class="game results t-tt">' +
          '<div class="res-card">' +
            '<p class="label">\u00D7' + r.table + ' full table</p>' +
            '<h1>' + (newBest && prev ? "New best!" : clean ? "All correct!" : r.correct + " of 12 right") + '</h1>' +
            '<p class="res-big">' + U.formatSeconds(r.elapsedMs) + '</p>' +
            '<p class="res-cap">' + r.points + ' points</p>' +
            '<p class="note">' + note + '</p>' +
            BT.fullTable.reviewHtml(r) +
          '</div>' +
          (sessionSaved ? "" : '<p class="banner banner-warn">This result could not be saved on this device.</p>') +
          '<div class="btn-row"><button class="btn btn-game btn-big" data-act="again">Try again</button>' +
            '<button class="btn btn-secondary" data-act="finish">Finish for now</button></div>' +
          BT.coach.rankHtml(r.correct) +
        '</section>';
      BT.fullTable.bindReview(root, r);
      root.querySelector('[data-act="again"]').addEventListener("click", function () { fullTable = r.table; race(); });
      root.querySelector('[data-act="finish"]').addEventListener("click", renderSetup);
      window.scrollTo(0, 0);
    }

    /* ======================= PLAY ======================= */
    function play() {
      if (!selected.length) { ctx.toast("Pick at least one table."); return; }
      persistChoice();
      keyHandler = null;
      K.cleanup();
      const runTables = selected.slice().sort(function (a, b) { return a - b; });
      const runTypes = types.slice(), runMode = mode;
      let last = null;
      const history = BT.coach.byTable();
      const weights = runTables.map(function (t) { return BT.coach.tableWeight(history[t]); });
      runner = BT.mathsRun.start(root, ctx, {
        theme: "t-tt", gameId: GAME_ID, title: "Times Tables",
        subtitle: (runTables.length > 4 ? runTables.length + " tables" : runTables.map(function (t) { return "\u00D7" + t; }).join(" ")) + " · " + (runMode === "countdown" ? "60 seconds" : "Endless"),
        mode: runMode, durationMs: COUNTDOWN_MS,
        onAnswer: function (q, result) {
          (history[q.meta.table] = history[q.meta.table] || []).push({ result: result, responseMs: 0 });
          const i = runTables.indexOf(q.meta.table);
          weights[i] = BT.coach.tableWeight(history[q.meta.table]);
        },
        next: function () { const q = makeQuestion(runTables, runTypes, last, weights); last = q.text; return q; },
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

      const kicker = (runTables.length > 4 ? runTables.length + " tables" : runTables.map(function (t) { return "\u00D7" + t; }).join(" ")) + " · " + (runMode === "countdown" ? "60 seconds" : "Endless");
      const tableRows = Object.keys(perTable).sort(function (a, b) { return a - b; }).map(function (t) {
        const p = perTable[t];
        return '<div class="tcell' + (p.n ? " has" : "") + '"><b>\u00D7' + t + '</b><span>' + p.ok + ' / ' + p.n + ' right</span></div>';
      }).join("");
      const tableBlock = tableRows ? '<p class="field-label">By table</p><div class="tgrid">' + tableRows + '</div>' : "";
      const buttons =
        '<button class="btn btn-game btn-big" data-act="again">Keep playing</button>' +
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
              BT.coach.rankHtml(r.correct) + BT.mathsRun.statsGrid(r) + tableBlock +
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
