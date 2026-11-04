/*
  Brain Trainer - saved progress (the ONLY file that reads or writes saved data).

  Key safety rules:
  1. SAVE_KEY and SAVE_FORMAT must never change. They are deliberately NOT the
     app name, so renaming the app never loses progress.
  2. Every save has a schemaVersion. If the structure changes in a future
     version, a "migration" upgrades the old save instead of deleting it.
  3. Before any upgrade, a safety copy of the old save is kept on the device.
  4. If a save was made by a NEWER version of the app, this version will not
     overwrite it (read-only protection).
  5. Games never write to storage directly. They call the functions below.

  Save format history:
  - 1 (app v0.1): first version.
  - 2 (app v0.2): adds Number Recall levels. Nothing removed or renamed.
  - App v0.3 still uses save format 2. The theme choice is stored in the
    existing "settings" section, so no upgrade step is needed.
  - 3 (app v0.4): Number Recall gets a new progression (one level path per
    mode + digit length, stored in "tracks"). The old v0.2/v0.3 "levels"
    and "bestSpan" fields are KEPT unchanged as legacy results. All
    sessions and answers are kept. Quick Maths and Times Tables add their
    own game sections when first played.
  - App v0.4.3 still uses save format 3. It adds Export / Import of a backup
    file. A backup file wraps the save in a small envelope (see BACKUP_TYPE).
    Importing never changes the save format of the file; older saves are
    upgraded with the same migrations as above.
*/
window.BT = window.BT || {};

(function (BT) {
  "use strict";

  const U = BT.util;

  /* ---- Fixed internal identifiers. NEVER CHANGE THESE. ---- */
  const SAVE_KEY = "trainerCore.save";
  const SAFETY_PREFIX = "trainerCore.safety.";
  const SAVE_FORMAT = "trainer-core-save";
  const BACKUP_TYPE = "brain-trainer-backup";   /* envelope used by Export / Import */
  const BACKUP_VERSION = 1;
  const MAX_IMPORT_BYTES = 15 * 1024 * 1024;

  /* ---- Current structure version. Increase only together with a migration. ---- */
  const CURRENT_SCHEMA = 3;

  /* ---- Size limits so storage never fills up. Oldest raw answers are trimmed first. ---- */
  const MAX_ATTEMPTS = 8000;   // raised in v0.4: maths games record many short answers
  const MAX_SESSIONS = 1500;

  /*
    Number Recall level rule used by the upgrade step below:
    Level 1 = 3 digits, Level 2 = 4 digits ... (digits = level + 2).
    Kept here as a fixed copy so old saves always upgrade the same way,
    even if the game's level design changes later.
  */
  const NR_LEVEL_OFFSET = 2;
  const NR_MAX_LEVEL = 18;

  function levelsFromBestSpan(bestDigits) {
    const best = Number(bestDigits) || 0;
    // Credit v0.1 results: levels BELOW your best span are marked as cleared,
    // and the level matching your best span is unlocked as the one to play.
    let unlocked = best >= 3 ? best - NR_LEVEL_OFFSET : 1;
    unlocked = Math.max(1, Math.min(NR_MAX_LEVEL, unlocked));
    const cleared = {};
    for (let lv = 1; lv < unlocked; lv++) {
      cleared[String(lv)] = { stars: 0, fromV01: true, clearedAt: null };
    }
    return { unlocked: unlocked, selected: unlocked, cleared: cleared };
  }

  /*
    Migrations: each entry upgrades a save from version N to N+1.
    Rules: only ADD fields. Never delete or rename existing ones.
  */
  const MIGRATIONS = {
    1: function (save) {
      save.games = save.games || {};
      const nr = save.games["number-recall"];
      if (nr && typeof nr === "object" && !nr.levels) {
        const best = nr.bestSpan || {};
        nr.levels = {
          forward: levelsFromBestSpan(best.forward),
          reverse: levelsFromBestSpan(best.reverse)
        };
        nr.upgradedFromV01At = U.nowIso();
      }
      save.schemaVersion = 2;
      return save;
    },
    2: function (save) {
      // v0.4: add the new Number Recall progression next to the old one.
      // Nothing is converted, renamed or removed. Old levels stay as legacy.
      save.games = save.games || {};
      const nr = save.games["number-recall"];
      if (nr && typeof nr === "object") {
        if (!nr.tracks || typeof nr.tracks !== "object") nr.tracks = {};
        nr.legacyNote = "levels and bestSpan come from the v0.2-v0.3 level system (Level 1 = 3 digits). Kept as history.";
        nr.progressionVersion = 2;
        nr.upgradedToV04At = U.nowIso();
      }
      save.schemaVersion = 3;
      return save;
    }
  };

  let data = null;
  let mode = "local";        // "local" = saving normally, "memory" = cannot save, "readonly" = protected
  let status = "new";        // "new", "loaded", "upgraded", "recovered", "newer-save", "upgrade-failed", "no-storage"
  let upgradedFrom = null;   // previous save format number, if an upgrade happened this time
  let lastSaveOk = true;
  let lastSaveError = "";

  /* ---------- Default (empty) save ---------- */
  function createDefault() {
    const now = U.nowIso();
    return {
      format: SAVE_FORMAT,
      schemaVersion: CURRENT_SCHEMA,
      createdAt: now,
      updatedAt: now,
      lastAppVersion: BT.appInfo.APP_VERSION,
      player: {
        localId: U.makeId("player"),   // random, anonymous, this device only
        firstUsedAt: now,
        lastActiveAt: now,
        onboarded: false
      },
      settings: {},
      games: {},        // per-game saved state, e.g. games["number-recall"]
      sessions: [],     // one summary per completed game session
      attempts: []      // individual answers (oldest trimmed when very large)
    };
  }

  /* ---------- Checks ---------- */
  function browserStorageWorks() {
    try {
      const k = "trainerCore.__test__";
      window.localStorage.setItem(k, "1");
      window.localStorage.removeItem(k);
      return true;
    } catch (e) {
      return false;
    }
  }

  /* Used now on load, and later by "Import Progress" to check a backup file. */
  function validateSave(obj) {
    if (!obj || typeof obj !== "object") return { ok: false, reason: "This is not a Brain Trainer save." };
    if (obj.format !== SAVE_FORMAT) return { ok: false, reason: "This is not a Brain Trainer save." };
    if (typeof obj.schemaVersion !== "number" || obj.schemaVersion < 1) return { ok: false, reason: "The save version is missing." };
    if (obj.schemaVersion > CURRENT_SCHEMA) return { ok: false, reason: "This save was made by a newer version of the app.", newer: true };
    if (!obj.player || typeof obj.player !== "object") return { ok: false, reason: "Player details are missing." };
    if (!obj.games || typeof obj.games !== "object") return { ok: false, reason: "Game data is missing." };
    if (!Array.isArray(obj.sessions) || !Array.isArray(obj.attempts)) return { ok: false, reason: "Session history is missing." };
    return { ok: true, reason: "" };
  }

  function keepSafetyCopy(label, raw) {
    try { window.localStorage.setItem(SAFETY_PREFIX + label, raw); } catch (e) { /* not critical */ }
  }

  function migrate(save) {
    let version = save.schemaVersion;
    while (version < CURRENT_SCHEMA) {
      const step = MIGRATIONS[version];
      if (typeof step !== "function") throw new Error("No upgrade step from save version " + version);
      save = step(save);
      if (save.schemaVersion <= version) throw new Error("Upgrade step did not advance the version");
      version = save.schemaVersion;
    }
    return save;
  }

  /* Adds any missing fields without removing or renaming existing ones. */
  function fillMissing(save) {
    const d = createDefault();
    Object.keys(d).forEach(function (k) { if (save[k] === undefined) save[k] = d[k]; });
    Object.keys(d.player).forEach(function (k) { if (save.player[k] === undefined) save.player[k] = d.player[k]; });
    if (!save.settings || typeof save.settings !== "object") save.settings = {};
    return save;
  }

  function trimIfLarge(aggressive) {
    const maxA = aggressive ? Math.floor(MAX_ATTEMPTS / 2) : MAX_ATTEMPTS;
    const maxS = aggressive ? Math.floor(MAX_SESSIONS / 2) : MAX_SESSIONS;
    if (data.attempts.length > maxA) data.attempts = data.attempts.slice(-maxA);
    if (data.sessions.length > maxS) data.sessions = data.sessions.slice(-maxS);
  }

  /* ---------- Write ---------- */
  function persist() {
    if (mode !== "local") { lastSaveOk = false; return false; }
    data.updatedAt = U.nowIso();
    data.lastAppVersion = BT.appInfo.APP_VERSION;
    trimIfLarge(false);
    try {
      window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      lastSaveOk = true; lastSaveError = "";
      return true;
    } catch (e) {
      // Probably storage is full: trim old raw answers and try once more.
      try {
        trimIfLarge(true);
        window.localStorage.setItem(SAVE_KEY, JSON.stringify(data));
        lastSaveOk = true; lastSaveError = "";
        return true;
      } catch (e2) {
        lastSaveOk = false;
        lastSaveError = e2 && e2.message ? e2.message : String(e2);
        U.logError("storage.persist", e2);
        return false;
      }
    }
  }

  /* ---------- Load (called once when the app opens) ---------- */
  function init() {
    if (!browserStorageWorks()) {
      mode = "memory"; status = "no-storage";
      data = createDefault();
      return getStatus();
    }

    let raw = null;
    try { raw = window.localStorage.getItem(SAVE_KEY); } catch (e) { raw = null; }

    if (raw === null) {
      data = createDefault();
      status = "new";
      persist();
      askBrowserToKeepData();
      return getStatus();
    }

    let parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }

    if (!parsed || parsed.format !== SAVE_FORMAT) {
      // Unreadable save: keep a safety copy, then start fresh.
      keepSafetyCopy("unreadable", raw);
      data = createDefault();
      status = "recovered";
      persist();
      return getStatus();
    }

    if (typeof parsed.schemaVersion === "number" && parsed.schemaVersion > CURRENT_SCHEMA) {
      // Made by a newer app version. Do not touch it.
      data = parsed;
      fillMissingInMemoryOnly();
      mode = "readonly"; status = "newer-save";
      return getStatus();
    }

    if (parsed.schemaVersion < CURRENT_SCHEMA) {
      keepSafetyCopy("before-upgrade-v" + parsed.schemaVersion, raw);
      const fromVersion = parsed.schemaVersion;
      try {
        parsed = migrate(parsed);
        status = "upgraded";
        upgradedFrom = fromVersion;
      } catch (e) {
        U.logError("storage.migrate", e);
        try { data = JSON.parse(raw); } catch (e2) { data = parsed; }
        fillMissingInMemoryOnly();
        mode = "readonly"; status = "upgrade-failed";
        return getStatus();
      }
    } else {
      status = "loaded";
    }

    data = fillMissing(parsed);
    persist();
    askBrowserToKeepData();
    return getStatus();
  }

  function fillMissingInMemoryOnly() {
    try { data = fillMissing(JSON.parse(JSON.stringify(data))); } catch (e) { data = createDefault(); }
  }

  /* Asks the browser not to clear this site's data automatically. Harmless if refused. */
  function askBrowserToKeepData() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === "function") {
        navigator.storage.persist().catch(function () { /* ignore */ });
      }
    } catch (e) { /* ignore */ }
  }

  /* ---------- Public functions ---------- */
  function getStatus() {
    return {
      mode: mode,
      status: status,
      upgradedFrom: upgradedFrom,
      canSave: mode === "local",
      lastSaveOk: lastSaveOk,
      lastSaveError: lastSaveError,
      schemaVersion: data ? data.schemaVersion : null,
      currentSchema: CURRENT_SCHEMA
    };
  }

  function getPlayer() { return Object.assign({}, data.player); }

  function markOnboarded() {
    data.player.onboarded = true;
    data.player.lastActiveAt = U.nowIso();
    return persist();
  }

  /* Returns a game's saved state, filling in defaults for anything missing. */
  function getGame(gameId, defaults) {
    const saved = data.games[gameId] || {};
    const merged = JSON.parse(JSON.stringify(defaults || {}));
    Object.keys(saved).forEach(function (k) {
      const v = JSON.parse(JSON.stringify(saved[k] === undefined ? null : saved[k]));
      if (v && typeof v === "object" && !Array.isArray(v) && merged[k] && typeof merged[k] === "object") {
        merged[k] = Object.assign({}, merged[k], v);
      } else {
        merged[k] = v;
      }
    });
    return merged;
  }

  /* Saves a game's state. Only the fields given are changed. */
  function updateGame(gameId, changes) {
    const current = data.games[gameId] || {};
    data.games[gameId] = Object.assign({}, current, JSON.parse(JSON.stringify(changes)));
    return persist();
  }

  /* Saves one completed session and its individual answers together. */
  function recordSession(session, attempts) {
    const s = Object.assign({ id: U.makeId("s"), appVersion: BT.appInfo.APP_VERSION }, session);
    data.sessions.push(s);
    (attempts || []).forEach(function (a) {
      data.attempts.push(Object.assign({ id: U.makeId("a"), sessionId: s.id }, a));
    });
    data.player.lastActiveAt = U.nowIso();
    return persist();
  }

  function getSessions(gameId) {
    return data.sessions.filter(function (s) { return !gameId || s.gameId === gameId; });
  }

  function getLastSession() {
    return data.sessions.length ? data.sessions[data.sessions.length - 1] : null;
  }

  /* ---------- Settings (e.g. theme). Stored inside the existing "settings" section. ---------- */
  function getSetting(key, fallback) {
    const v = data && data.settings ? data.settings[key] : undefined;
    return v === undefined ? fallback : v;
  }

  function setSetting(key, value) {
    if (!data.settings || typeof data.settings !== "object") data.settings = {};
    data.settings[key] = value;
    return persist();
  }

  /* ---------- History check (read-only) ----------
     Counts saved sessions by app version and looks inside any safety copies
     for sessions that are no longer in the main save. Changes nothing. */
  function readSafetyCopies() {
    const out = [];
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (!k || k.indexOf(SAFETY_PREFIX) !== 0) continue;
        let parsed = null;
        try { parsed = JSON.parse(window.localStorage.getItem(k)); } catch (e) { parsed = null; }
        out.push({ key: k, label: k.slice(SAFETY_PREFIX.length), save: parsed });
      }
    } catch (e) { /* ignore */ }
    return out;
  }

  function sessionVersionLabel(s) {
    if (s && s.appVersion) return String(s.appVersion);
    return "unknown";
  }

  function copyKind(label) {
    if (label.indexOf("before-reset") === 0) return "reset";
    if (label.indexOf("before-upgrade") === 0) return "upgrade";
    if (label.indexOf("before-history-restore") === 0) return "restore";
    if (label.indexOf("unreadable") === 0) return "unreadable";
    if (label.indexOf("before-import") === 0) return "import";   /* v0.4.3: replaced by an imported backup on purpose */
    return "other";
  }

  function historyCheck() {
    const byVersion = {};
    const byGame = {};
    data.sessions.forEach(function (s) {
      const v = sessionVersionLabel(s);
      byVersion[v] = (byVersion[v] || 0) + 1;
      const g = (s && s.gameId) || "unknown";
      byGame[g] = (byGame[g] || 0) + 1;
    });
    const currentIds = {};
    data.sessions.forEach(function (s) { if (s && s.id) currentIds[s.id] = true; });

    const copies = readSafetyCopies().map(function (c) {
      const sessions = c.save && Array.isArray(c.save.sessions) ? c.save.sessions : [];
      const missing = sessions.filter(function (s) { return s && s.id && !currentIds[s.id]; });
      return {
        label: c.label,
        kind: copyKind(c.label),
        readable: !!(c.save && c.save.format === SAVE_FORMAT),
        sessions: sessions.length,
        missing: missing.length
      };
    });
    // Sessions missing from history that exist in an upgrade/other safety copy.
    const restorable = copies.filter(function (c) { return c.readable && c.kind !== "reset" && c.kind !== "import"; })
      .reduce(function (n, c) { return n + c.missing; }, 0);
    // Sessions that were deliberately cleared by "Reset progress".
    const clearedByReset = copies.filter(function (c) { return c.readable && c.kind === "reset"; })
      .reduce(function (n, c) { return n + c.missing; }, 0);

    return {
      total: data.sessions.length,
      byVersion: byVersion,
      byGame: byGame,
      v01: byVersion["0.1.0"] || 0,
      safetyCopies: copies,
      restorable: restorable,
      clearedByReset: clearedByReset,
      verdict: restorable > 0 ? "missing" : "complete"
    };
  }

  /*
    Adds back sessions (and their answers) that exist in a safety copy but are
    missing from the main save. Add-only: nothing in the current save is
    changed or removed. A safety copy is kept first.
    opts.includeReset = true also brings back sessions cleared by "Reset progress"
    (only when the player explicitly asks for it).
  */
  function restoreMissingHistory(opts) {
    opts = opts || {};
    if (mode !== "local") return { ok: false, added: 0 };
    const currentIds = {};
    data.sessions.forEach(function (s) { if (s && s.id) currentIds[s.id] = true; });
    const attemptIds = {};
    data.attempts.forEach(function (a) { if (a && a.id) attemptIds[a.id] = true; });

    const addS = [], addA = [];
    readSafetyCopies().forEach(function (c) {
      if (!c.save || c.save.format !== SAVE_FORMAT) return;
      const kind = copyKind(c.label);
      if (kind === "import") return;   /* progress replaced by an import on purpose: never merged back */
      if (kind === "reset" && !opts.includeReset) return;
      if (kind !== "reset" && opts.onlyReset) return;
      (c.save.sessions || []).forEach(function (s) {
        if (s && s.id && !currentIds[s.id]) {
          currentIds[s.id] = true;
          const copy = JSON.parse(JSON.stringify(s));
          copy.restoredFrom = c.label;
          addS.push(copy);
          (c.save.attempts || []).forEach(function (a) {
            if (a && a.sessionId === s.id && a.id && !attemptIds[a.id]) {
              attemptIds[a.id] = true;
              addA.push(JSON.parse(JSON.stringify(a)));
            }
          });
        }
      });
    });
    if (!addS.length) return { ok: true, added: 0 };

    try { keepSafetyCopy("before-history-restore", window.localStorage.getItem(SAVE_KEY) || ""); } catch (e) { /* ignore */ }
    function when(x) { return String(x.endedAt || x.at || x.startedAt || ""); }
    data.sessions = data.sessions.concat(addS).sort(function (a, b) { return when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0; });
    data.attempts = data.attempts.concat(addA).sort(function (a, b) { return when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0; });
    const ok = persist();
    return { ok: ok, added: ok ? addS.length : 0 };
  }

  /* Read-only list of answers for one game (used by Progress screens). */
  function getAttempts(gameId) {
    return data.attempts.filter(function (a) { return !gameId || a.gameId === gameId; });
  }

  /* Foundation for the future "Export Progress" button. */
  function exportText() {
    return JSON.stringify(data, null, 2);
  }

  /* ---------- Backup: Export / Import (v0.4.3) ---------- */

  /* A complete backup of the player's progress. No device or browser details are included. */
  function exportBackup() {
    return {
      type: BACKUP_TYPE,
      backupVersion: BACKUP_VERSION,
      exportedAt: U.nowIso(),
      appVersion: BT.appInfo.APP_VERSION,
      summary: {
        sessions: data.sessions.length,
        answers: data.attempts.length,
        games: Object.keys(data.games || {})
      },
      save: JSON.parse(JSON.stringify(data))
    };
  }

  function backupFileName() {
    return "BrainTrainer_Backup_" + U.dayKey() + ".json";
  }

  function isPlainObject(o) { return !!o && typeof o === "object" && !Array.isArray(o); }

  /*
    Reads a backup file's text and checks it carefully. Changes nothing.
    Returns { ok, reason, save, info } where info is a short description for the player.
  */
  function checkBackupText(text) {
    if (typeof text !== "string" || !text.trim()) return { ok: false, reason: "The file is empty." };
    if (text.length > MAX_IMPORT_BYTES) return { ok: false, reason: "The file is too large to be a Brain Trainer backup." };
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, reason: "This file is not a Brain Trainer backup (it could not be read)." }; }

    let save = obj;
    let exportedAt = null;
    if (isPlainObject(obj) && obj.type === BACKUP_TYPE) {
      if (typeof obj.backupVersion !== "number" || obj.backupVersion > BACKUP_VERSION) {
        return { ok: false, reason: "This backup was made by a newer version of Brain Trainer. Please update the app first." };
      }
      save = obj.save;
      exportedAt = obj.exportedAt || null;
    }

    const v = validateSave(save);
    if (!v.ok) {
      return { ok: false, reason: v.newer
        ? "This backup was made by a newer version of Brain Trainer. Please update the app first."
        : "This file is not a usable Brain Trainer backup. " + v.reason };
    }
    if (!isPlainObject(save.games)) return { ok: false, reason: "This backup is damaged (game data)." };
    if (save.settings !== undefined && !isPlainObject(save.settings)) return { ok: false, reason: "This backup is damaged (settings)." };
    for (let i = 0; i < save.sessions.length; i++) {
      if (!isPlainObject(save.sessions[i])) return { ok: false, reason: "This backup is damaged (session history)." };
    }
    for (let j = 0; j < save.attempts.length; j++) {
      if (!isPlainObject(save.attempts[j])) return { ok: false, reason: "This backup is damaged (answer history)." };
    }
    // Make sure it can be upgraded to this version's format (on a copy).
    let prepared;
    try { prepared = fillMissing(migrate(JSON.parse(JSON.stringify(save)))); }
    catch (e) { return { ok: false, reason: "This backup could not be upgraded for this version." }; }

    return {
      ok: true, reason: "", save: prepared,
      info: {
        exportedAt: exportedAt,
        sessions: prepared.sessions.length,
        answers: prepared.attempts.length,
        games: Object.keys(prepared.games || {}),
        fromFormat: save.schemaVersion
      }
    };
  }

  /*
    Replaces current progress with a checked backup.
    A safety copy of the current progress is kept first ("before-import").
    Only call with the result of checkBackupText(...) when ok === true.
  */
  function importBackup(checked) {
    if (!checked || !checked.ok || !checked.save) return { ok: false, reason: "Nothing to import." };
    if (mode !== "local") return { ok: false, reason: "This browser is not allowing Brain Trainer to save right now." };
    const before = data;
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (raw) keepSafetyCopy("before-import", raw);
    } catch (e) { /* not critical */ }
    data = JSON.parse(JSON.stringify(checked.save));
    data.importedAt = U.nowIso();
    if (!persist()) {
      data = before;           // could not save: keep the current progress exactly as it was
      persist();
      return { ok: false, reason: "The backup could not be saved on this device. Your current progress was kept." };
    }
    status = "loaded";
    return { ok: true, reason: "" };
  }

  /* Reset requires confirmation in the app. A single safety copy of the old save is kept. */
  function resetAll() {
    if (mode === "readonly") return false;
    try {
      const raw = window.localStorage.getItem(SAVE_KEY);
      if (raw) keepSafetyCopy("before-reset", raw);
    } catch (e) { /* ignore */ }
    data = createDefault();
    status = "new";
    upgradedFrom = null;
    return mode === "local" ? persist() : true;
  }

  function sizeInfo() {
    let bytes = 0;
    try { bytes = (window.localStorage.getItem(SAVE_KEY) || "").length * 2; } catch (e) { bytes = 0; }
    return {
      kilobytes: Math.round(bytes / 1024),
      sessions: data.sessions.length,
      attempts: data.attempts.length
    };
  }

  BT.storage = {
    init: init,
    getStatus: getStatus,
    getPlayer: getPlayer,
    markOnboarded: markOnboarded,
    getGame: getGame,
    updateGame: updateGame,
    recordSession: recordSession,
    getSessions: getSessions,
    getAttempts: getAttempts,
    getLastSession: getLastSession,
    exportText: exportText,
    exportBackup: exportBackup,
    backupFileName: backupFileName,
    checkBackupText: checkBackupText,
    importBackup: importBackup,
    getSetting: getSetting,
    setSetting: setSetting,
    historyCheck: historyCheck,
    restoreMissingHistory: restoreMissingHistory,
    validateSave: validateSave,
    resetAll: resetAll,
    sizeInfo: sizeInfo
  };
})(window.BT);
