/*
  Brain Trainer - coach (new in v0.5).
  Three jobs, no internet and no AI:
  1. Tips: fixed step-by-step "recipes" filled in with the numbers of the question.
  2. Weak spots: which times table needs more practice.
  3. Brain Rank: one power bar across all games, and tables mastered.
  Nothing here writes to saved data. It only reads saved results.
*/
window.BT = window.BT || {};

(function (BT) {
  "use strict";

  const U = BT.util;

  const PER_RANK = 50;       // correct answers per Brain Rank
  const MASTER_LAST = 10;    // look at the last 10 answers of a table
  const MASTER_OK = 9;       // at least 9 right
  const MASTER_MS = 4000;    // and right answers average under 4 seconds
  const RECENT = 20;         // answers per table used to find weak spots

  function step(e, n) { return { e: e, n: n || "" }; }

  /* ---------- Times recipes, easiest first ---------- */
  const EASY_ORDER = [10, 2, 5, 9, 11, 4, 3, 12, 6, 8, 7];
  const RECIPES = {
    2: function (n) { return { sub: "Double it", steps: [step(n + " + " + n + " = " + 2 * n, "double")] }; },
    3: function (n) { return { sub: "Double, then add one more", steps: [step(n + " + " + n + " = " + 2 * n, "double"), step(2 * n + " + " + n + " = " + 3 * n, "one more " + n)] }; },
    4: function (n) { return { sub: "Double, then double again", steps: [step(n + " + " + n + " = " + 2 * n, "double"), step(2 * n + " + " + 2 * n + " = " + 4 * n, "double again")] }; },
    5: function (n) { return { sub: "Do \u00D710, then cut it in half", steps: [step("10 \u00D7 " + n + " = " + 10 * n, "easy one"), step(10 * n + " \u00F7 2 = " + 5 * n, "half")] }; },
    6: function (n) { return { sub: "Do \u00D75, then add one more", steps: [step("5 \u00D7 " + n + " = " + 5 * n, "easy one"), step(5 * n + " + " + n + " = " + 6 * n, "one more " + n)] }; },
    7: function (n) { return { sub: "\u00D75 and \u00D72, then add them", steps: [step("5 \u00D7 " + n + " = " + 5 * n), step("2 \u00D7 " + n + " = " + 2 * n), step(5 * n + " + " + 2 * n + " = " + 7 * n, "together")] }; },
    8: function (n) { return { sub: "Double three times", steps: [step(n + " + " + n + " = " + 2 * n, "double"), step(2 * n + " + " + 2 * n + " = " + 4 * n, "double"), step(4 * n + " + " + 4 * n + " = " + 8 * n, "double")] }; },
    9: function (n) { return { sub: "Do \u00D710, then take one away", steps: [step("10 \u00D7 " + n + " = " + 10 * n, "easy one"), step(10 * n + " \u2212 " + n + " = " + 9 * n, "take one " + n)] }; },
    10: function (n) { return { sub: "Put a 0 on the end", steps: [step("10 \u00D7 " + n + " = " + 10 * n, n + " and a 0")] }; },
    11: function (n) { return { sub: "Do \u00D710, then add one more", steps: [step("10 \u00D7 " + n + " = " + 10 * n, "easy one"), step(10 * n + " + " + n + " = " + 11 * n, "one more " + n)] }; },
    12: function (n) { return { sub: "\u00D710 and \u00D72, then add them", steps: [step("10 \u00D7 " + n + " = " + 10 * n), step("2 \u00D7 " + n + " = " + 2 * n), step(10 * n + " + " + 2 * n + " = " + 12 * n, "together")] }; }
  };

  function timesTip(a, b) {
    if (a === 1 || b === 1) {
      const n = a === 1 ? b : a;
      return { title: "The \u00D71 trick", sub: "The number stays the same", steps: [step("1 \u00D7 " + n + " = " + n)] };
    }
    if (a >= 2 && a <= 12 && b >= 2 && b <= 12) {
      const t = EASY_ORDER.find(function (x) { return x === a || x === b; });
      const r = RECIPES[t](t === a ? b : a);
      return { title: "The \u00D7" + t + " trick", sub: r.sub, steps: r.steps };
    }
    // Bigger sums: split one number into tens and ones.
    const big = Math.max(a, b), small = Math.min(a, b);
    let split = big, other = small;
    if (small > 10 && small % 10) { split = small; other = big; }
    const tens = Math.floor(split / 10) * 10, ones = split - tens;
    if (!ones) {
      return { title: "Split it up", sub: "Multiply without the 0, then put it back", steps: [
        step(split / 10 + " \u00D7 " + other + " = " + split / 10 * other), step(split / 10 * other + " \u00D7 10 = " + split * other, "add the 0")] };
    }
    return { title: "Split it up", sub: split + " is " + tens + " and " + ones, steps: [
      step(tens + " \u00D7 " + other + " = " + tens * other), step(ones + " \u00D7 " + other + " = " + ones * other),
      step(tens * other + " + " + ones * other + " = " + a * b, "together")] };
  }

  /* 245 -> [200, 40, 5] */
  function parts(n) {
    return [Math.floor(n / 100) * 100, Math.floor(n % 100 / 10) * 10, n % 10].filter(function (x) { return x; });
  }

  function addTip(a, b) {
    let big = Math.max(a, b);
    const small = Math.min(a, b);
    if (small < 10) {
      const gap = 10 - big % 10;
      if (gap < small) {
        return { title: "Make a ten", sub: "Fill up to a round number first", steps: [
          step(big + " + " + gap + " = " + (big + gap), "round number"), step((big + gap) + " + " + (small - gap) + " = " + (big + small), "the rest")] };
      }
      return { title: "Count up", sub: "Start from the bigger number", steps: [step(big + " + " + small + " = " + (big + small))] };
    }
    const steps = parts(small).map(function (p) {
      const s = step(big + " + " + p + " = " + (big + p));
      big += p;
      return s;
    });
    return { title: "Add in pieces", sub: "Break " + small + " into " + parts(small).join(" + "), steps: steps };
  }

  function subTip(a, b) {
    let left = a;
    if (b < 10) {
      const down = a % 10;
      if (down && down < b) {
        return { title: "Go down to ten", sub: "Land on a round number first", steps: [
          step(a + " \u2212 " + down + " = " + (a - down), "round number"), step((a - down) + " \u2212 " + (b - down) + " = " + (a - b), "the rest")] };
      }
      return { title: "Count back", sub: "Or ask: what do I add to " + b + " to get " + a + "?", steps: [step(a + " \u2212 " + b + " = " + (a - b))] };
    }
    const steps = parts(b).map(function (p) {
      const s = step(left + " \u2212 " + p + " = " + (left - p));
      left -= p;
      return s;
    });
    return { title: "Take away in pieces", sub: "Break " + b + " into " + parts(b).join(" + "), steps: steps };
  }

  /* Division and "missing number": turn it into a times question. */
  function flipTip(total, by, answer) {
    return { title: "Flip it into times", sub: "Ask: " + by + " \u00D7 what = " + total + "?",
      steps: timesTip(by, answer).steps.concat([step(by + " \u00D7 " + answer + " = " + total, "so it is " + answer)]) };
  }

  /* One tip for any question made by Quick Maths or Times Tables. */
  function tipFor(q) {
    const m = q.meta || {};
    if (m.qtype === "std") return timesTip(m.table, m.factor);
    if (m.qtype === "miss" || m.qtype === "div") return flipTip(m.table * m.factor, m.table, m.factor);
    if (m.op === "add") return addTip(m.a, m.b);
    if (m.op === "sub") return subTip(m.a, m.b);
    if (m.op === "mul") return timesTip(m.a, m.b);
    if (m.op === "div") return flipTip(m.a, m.b, q.answer);
    return null;
  }

  /* ---------- Weak spots ---------- */
  function byTable() {
    const map = {};
    BT.storage.getAttempts("times-tables").forEach(function (a) {
      (map[a.table] = map[a.table] || []).push(a);
    });
    return map;
  }

  /* Higher number = asked more often. 1 = fine, up to about 5 = weak. */
  function tableWeight(list) {
    const recent = (list || []).slice(-RECENT);
    if (!recent.length) return 2;
    const ok = recent.filter(function (a) { return a.result === "correct"; });
    let w = 1 + 3 * (1 - ok.length / recent.length);
    if (ok.length && U.average(ok.map(function (a) { return a.responseMs; })) > MASTER_MS) w += 1;
    return w;
  }

  function weightedPick(items, weights) {
    let total = weights.reduce(function (n, w) { return n + w; }, 0);
    let r = Math.random() * total;
    for (let i = 0; i < items.length; i++) { r -= weights[i]; if (r < 0) return items[i]; }
    return items[items.length - 1];
  }

  /* ---------- Brain Rank and mastered tables ---------- */
  function isMastered(list) {
    const recent = (list || []).slice(-MASTER_LAST);
    if (recent.length < MASTER_LAST) return false;
    const ok = recent.filter(function (a) { return a.result === "correct"; });
    return ok.length >= MASTER_OK && U.average(ok.map(function (a) { return a.responseMs; })) < MASTER_MS;
  }
  function mastered() {
    const map = byTable();
    return Object.keys(map).filter(function (t) { return isMastered(map[t]); }).map(Number);
  }

  function totalCorrect() {
    return BT.storage.getSessions().reduce(function (n, s) { return n + (Number(s.correctCount) || 0); }, 0);
  }

  function rankFor(total) {
    return { total: total, rank: Math.floor(total / PER_RANK) + 1, toNext: PER_RANK - total % PER_RANK, percent: (total % PER_RANK) / PER_RANK * 100 };
  }

  function rankHtml(gained) {
    const r = rankFor(totalCorrect());
    const up = gained ? r.rank - rankFor(r.total - gained).rank : 0;
    return '<div class="power">' +
      '<div class="power-head"><span class="label">' + (up > 0 ? "Rank up!" : "Brain Rank") + '</span><b>' + r.rank + '</b></div>' +
      '<div class="power-bar" role="img" aria-label="' + r.toNext + ' more correct to rank ' + (r.rank + 1) + '"><i style="width:' + r.percent + '%"></i></div>' +
      '<p class="muted small">' + r.toNext + ' more correct to Rank ' + (r.rank + 1) + '</p>' +
      '<div class="power-stats"><span><b>' + r.total.toLocaleString("en-MY") + '</b>Total correct</span>' +
      '<span><b>' + mastered().length + ' / 11</b>Tables mastered</span></div></div>';
  }

  BT.coach = {
    tipFor: tipFor, byTable: byTable, tableWeight: tableWeight, weightedPick: weightedPick,
    mastered: mastered, totalCorrect: totalCorrect, rankFor: rankFor, rankHtml: rankHtml
  };
})(window.BT);
