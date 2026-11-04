/*
  Brain Trainer - shared helpers.
  Small tools used by every screen and game, so they are written once only.
  Also holds the app's name and version (moved here from the old separate
  settings file in v0.4.3, so there is one less file to load).
*/
window.BT = window.BT || {};

/* ---------- App name and version (shown in the header and Settings > About) ----------
   The visible name can be changed here without affecting saved progress:
   saved progress uses its own fixed internal name inside storage.js. */
BT.appInfo = Object.freeze({
  APP_NAME: "Brain Trainer",
  APP_TAGLINE: "Short practice for memory, focus and maths",
  APP_VERSION: "0.4.3",
  DISPLAY_VERSION: "v0.4.3"
});

(function (BT) {
  "use strict";

  const util = {};

  /* ---------- Numbers ---------- */
  util.randomInt = function (min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  };

  util.clamp = function (value, min, max) {
    return Math.min(max, Math.max(min, value));
  };

  util.average = function (list) {
    if (!list.length) return 0;
    return list.reduce(function (a, b) { return a + b; }, 0) / list.length;
  };

  /* A random string of digits. The same digit never appears twice in a row. */
  util.randomDigits = function (count) {
    let out = "";
    let previous = -1;
    for (let i = 0; i < count; i++) {
      let d;
      do { d = util.randomInt(0, 9); } while (d === previous);
      out += String(d);
      previous = d;
    }
    return out;
  };

  /* ---------- Time and dates ---------- */
  util.nowIso = function () { return new Date().toISOString(); };

  util.wait = function (ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  };

  util.formatSeconds = function (ms) {
    if (!ms && ms !== 0) return "–";
    return (ms / 1000).toFixed(1) + " s";
  };

  util.formatDate = function (iso) {
    try {
      return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    } catch (e) { return ""; }
  };

  util.formatDateTime = function (iso) {
    try {
      return new Date(iso).toLocaleString(undefined, {
        day: "numeric", month: "short", hour: "numeric", minute: "2-digit"
      });
    } catch (e) { return ""; }
  };

  util.greeting = function () {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  };

  /* ---------- IDs and text ---------- */
  util.makeId = function (prefix) {
    let core = "";
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") core = window.crypto.randomUUID();
    } catch (e) { core = ""; }
    if (!core) core = Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
    return (prefix ? prefix + "-" : "") + core;
  };

  util.escapeHtml = function (text) {
    return String(text).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };

  util.spacedDigits = function (text) {
    return String(text).split("").join(" ");
  };

  util.prefersReducedMotion = function () {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  };

  util.pick = function (list) {
    return list[Math.floor(Math.random() * list.length)];
  };

  util.shuffle = function (list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  };

  /* 65000 ms -> "1:05" */
  util.formatClock = function (ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(total / 60), sec = total % 60;
    return m + ":" + (sec < 10 ? "0" : "") + sec;
  };

  /* Local calendar day, e.g. "2026-11-03" (used for the training streak). */
  util.dayKey = function (iso) {
    const d = iso ? new Date(iso) : new Date();
    const m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  };

  /* Short vibration on phones that support it (ignored elsewhere). */
  util.vibrate = function (pattern) {
    try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) { /* ignore */ }
  };

  /* ---------- Error log (used by "Copy error details" in Settings) ---------- */
  util.errorLog = [];

  util.logError = function (where, err) {
    const entry = {
      at: util.nowIso(),
      where: String(where || "unknown"),
      message: err && err.message ? err.message : String(err),
      stack: err && err.stack ? String(err.stack).split("\n").slice(0, 4).join(" | ") : ""
    };
    util.errorLog.push(entry);
    if (util.errorLog.length > 20) util.errorLog.shift();
    try { console.error("[Brain Trainer]", entry.where, err); } catch (e) { /* ignore */ }
    return entry;
  };

  BT.util = util;
})(window.BT);
