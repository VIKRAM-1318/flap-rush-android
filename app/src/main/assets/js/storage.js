(function (root) {
  "use strict";

  var Data = root.FlapData || (typeof require !== "undefined" ? require("./game-data.js") : null);
  var SAVE_KEY = "flap-rush-save-v3";
  var LEGACY_KEY = "flap-rush-save-v2";

  function nonNegInt(val, fallback) {
    var n = Number(val);
    if (!Number.isFinite(n) || n < 0) return fallback || 0;
    return Math.floor(n);
  }

  function createDefaultState(now) {
    var dateKey = Data.localDateKey(now);
    var weekKey = Data.localWeekKey(now);
    return {
      version: 3,
      name: "",
      myCode: Data.genCode(),
      difficulty: "normal",
      skin: "neon-blue",
      environment: "neon-city",
      unlockedSkins: { "neon-blue": true },
      unlockedEnvs: { "neon-city": true },
      coins: 0,
      revives: 0,
      redeemed: {},
      best: 0,
      previousScore: 0,
      maxLevel: 1,
      maxCleared: 0,
      stats: {
        totalGames: 0,
        totalPipes: 0,
        totalLevelsCompleted: 0,
        bestStreak: 0,
        totalPlaytimeSec: 0,
        totalNearMisses: 0,
        totalCoinsEarned: 0
      },
      achievements: {},
      certificates: {},
      daily: {
        dateKey: dateKey,
        progress: { bestRunScore: 0, pipes: 0, levels: 0, bestStreak: 0, nearMisses: 0, games: 0 },
        claimed: {}
      },
      weekly: {
        weekKey: weekKey,
        progress: { levels: 0, score: 0, pipes: 0, dailiesCompleted: 0 },
        claimed: {}
      },
      claimedDateHistory: {},
      claimedWeekHistory: {},
      settings: {
        sound: true,
        music: false,
        sfxVolume: 0.85,
        musicVolume: 0.45,
        haptics: true,
        reducedMotion: false,
        highContrast: false,
        tutorialSeen: false
      },
      easterEggTaps: 0
    };
  }

  function makeCertId(level, code) {
    var cleanCode = (code || "FLAP00").slice(0, 4);
    var suffix = "";
    var chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    if (typeof root.crypto !== "undefined" && typeof root.crypto.getRandomValues === "function") {
      var bytes = new Uint8Array(6);
      root.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i++) {
        suffix += chars[bytes[i] % chars.length];
      }
    } else {
      for (var j = 0; j < 6; j++) {
        suffix += chars[Math.floor(Math.random() * chars.length)];
      }
    }
    return "FR-L" + level + "-" + cleanCode + "-" + suffix;
  }

  var ALLOWED_DAILY_IDS = {};
  Data.DAILY_POOL.forEach(function (c) { ALLOWED_DAILY_IDS[c.id] = true; });
  var ALLOWED_WEEKLY_IDS = {};
  Data.WEEKLY_POOL.forEach(function (c) { ALLOWED_WEEKLY_IDS[c.id] = true; });

  function sanitizeClaimMap(obj, allowedMap) {
    var out = {};
    if (!obj || typeof obj !== "object") return out;
    Object.keys(allowedMap).forEach(function (id) {
      if (Object.prototype.hasOwnProperty.call(obj, id) && obj[id] === true) {
        out[id] = true;
      }
    });
    return out;
  }

  function sanitizeName(str) {
    if (typeof str !== "string") return "";
    return str.replace(/[\u0000-\u001f\u007f<>]/g, "").trim().slice(0, 18);
  }

  function migrateLegacy(rawLegacy, state) {
    if (!rawLegacy || typeof rawLegacy !== "object") return state;
    state.name = sanitizeName(rawLegacy.name);
    if (Data.validCode(rawLegacy.myCode)) state.myCode = rawLegacy.myCode;
    state.best = nonNegInt(rawLegacy.best, 0);
    state.maxLevel = Math.max(1, Math.min(Data.TOTAL_LEVELS, nonNegInt(rawLegacy.maxLevel, 1)));
    state.maxCleared = Math.max(0, Math.min(Data.TOTAL_LEVELS, nonNegInt(rawLegacy.maxCleared, 0)));
    state.revives = nonNegInt(rawLegacy.revives, 0);
    if (rawLegacy.redeemed && typeof rawLegacy.redeemed === "object") {
      Object.keys(rawLegacy.redeemed).forEach(function (k) {
        if (Data.validCode(k) && rawLegacy.redeemed[k]) state.redeemed[k] = true;
      });
    }
    if (rawLegacy.unlockedSkins && rawLegacy.unlockedSkins.violet) {
      state.unlockedSkins["violet-storm"] = true;
    }
    if (state.maxLevel >= 10) state.achievements.cert_10 = true;
    if (state.maxLevel >= 25) state.achievements.cert_25 = true;
    if (state.maxLevel >= 50) state.achievements.cert_50 = true;
    if (typeof rawLegacy.sound === "boolean") state.settings.sound = rawLegacy.sound;
    return state;
  }

  function sanitizeState(raw, now) {
    var base = createDefaultState(now);
    if (!raw || typeof raw !== "object") return base;

    base.name = sanitizeName(raw.name);
    if (Data.validCode(raw.myCode)) base.myCode = raw.myCode;
    if (Data.DIFFICULTIES[raw.difficulty]) base.difficulty = raw.difficulty;

    if (raw.unlockedSkins && typeof raw.unlockedSkins === "object") {
      Data.SKINS.forEach(function (sk) {
        if (raw.unlockedSkins[sk.id] === true) base.unlockedSkins[sk.id] = true;
      });
    }
    base.unlockedSkins["neon-blue"] = true;
    base.skin = (typeof raw.skin === "string" && base.unlockedSkins[raw.skin]) ? raw.skin : "neon-blue";

    if (raw.unlockedEnvs && typeof raw.unlockedEnvs === "object") {
      Data.ENVIRONMENTS.forEach(function (env) {
        if (raw.unlockedEnvs[env.id] === true) base.unlockedEnvs[env.id] = true;
      });
    }
    base.unlockedEnvs["neon-city"] = true;
    base.environment = (typeof raw.environment === "string" && base.unlockedEnvs[raw.environment]) ? raw.environment : "neon-city";

    base.coins = nonNegInt(raw.coins, 0);
    base.revives = nonNegInt(raw.revives, 0);
    base.best = nonNegInt(raw.best, 0);
    base.previousScore = nonNegInt(raw.previousScore, 0);
    base.maxCleared = Math.min(Data.TOTAL_LEVELS, nonNegInt(raw.maxCleared, 0));
    base.maxLevel = Math.max(1, Math.min(Data.TOTAL_LEVELS, Math.max(nonNegInt(raw.maxLevel, 1), Math.min(Data.TOTAL_LEVELS, base.maxCleared + 1))));

    if (raw.redeemed && typeof raw.redeemed === "object") {
      var redeemedKeys = Object.keys(raw.redeemed);
      for (var ri = 0; ri < redeemedKeys.length && Object.keys(base.redeemed).length < Data.MAX_REDEEM_CODES; ri++) {
        var rk = redeemedKeys[ri];
        if (Object.prototype.hasOwnProperty.call(raw.redeemed, rk) && Data.validCode(rk) && raw.redeemed[rk] === true) {
          base.redeemed[rk] = true;
        }
      }
    }

    if (raw.stats && typeof raw.stats === "object") {
      base.stats.totalGames = nonNegInt(raw.stats.totalGames, 0);
      base.stats.totalPipes = nonNegInt(raw.stats.totalPipes, 0);
      base.stats.totalLevelsCompleted = nonNegInt(raw.stats.totalLevelsCompleted, 0);
      base.stats.bestStreak = nonNegInt(raw.stats.bestStreak, 0);
      base.stats.totalPlaytimeSec = nonNegInt(raw.stats.totalPlaytimeSec, 0);
      base.stats.totalNearMisses = nonNegInt(raw.stats.totalNearMisses, 0);
      base.stats.totalCoinsEarned = nonNegInt(raw.stats.totalCoinsEarned, 0);
    }

    if (raw.achievements && typeof raw.achievements === "object") {
      Data.ACHIEVEMENTS.forEach(function (a) {
        if (raw.achievements[a.id] === true) base.achievements[a.id] = true;
      });
    }

    if (raw.certificates && typeof raw.certificates === "object") {
      Data.TIERS.forEach(function (t) {
        var c = raw.certificates[t.key];
        if (c && typeof c === "object" && typeof c.id === "string") {
          base.certificates[t.key] = {
            id: c.id.slice(0, 32),
            date: typeof c.date === "string" ? c.date.slice(0, 24) : Data.localDateKey(now),
            level: t.level,
            bestScore: nonNegInt(c.bestScore, t.level * 5)
          };
        }
      });
    }

    if (raw.claimedDateHistory && typeof raw.claimedDateHistory === "object") {
      Object.keys(raw.claimedDateHistory).slice(-14).forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(raw.claimedDateHistory, k) && /^\d{4}-\d{2}-\d{2}$/.test(k)) {
          base.claimedDateHistory[k] = sanitizeClaimMap(raw.claimedDateHistory[k], ALLOWED_DAILY_IDS);
        }
      });
    }
    if (raw.claimedWeekHistory && typeof raw.claimedWeekHistory === "object") {
      Object.keys(raw.claimedWeekHistory).slice(-8).forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(raw.claimedWeekHistory, k) && /^\d{4}-W\d{2}$/.test(k)) {
          base.claimedWeekHistory[k] = sanitizeClaimMap(raw.claimedWeekHistory[k], ALLOWED_WEEKLY_IDS);
        }
      });
    }

    var todayKey = Data.localDateKey(now);
    if (raw.daily && typeof raw.daily === "object" && raw.daily.dateKey === todayKey) {
      var dp = raw.daily.progress || {};
      base.daily = {
        dateKey: todayKey,
        progress: {
          bestRunScore: nonNegInt(dp.bestRunScore, 0),
          pipes: nonNegInt(dp.pipes, 0),
          levels: nonNegInt(dp.levels, 0),
          bestStreak: nonNegInt(dp.bestStreak, 0),
          nearMisses: nonNegInt(dp.nearMisses, 0),
          games: nonNegInt(dp.games, 0)
        },
        claimed: sanitizeClaimMap(raw.daily.claimed, ALLOWED_DAILY_IDS)
      };
    } else if (base.claimedDateHistory[todayKey]) {
      // Clock rollback guard: restore claimed state if user already claimed for todayKey
      base.daily.claimed = sanitizeClaimMap(base.claimedDateHistory[todayKey], ALLOWED_DAILY_IDS);
    }

    var thisWeekKey = Data.localWeekKey(now);
    if (raw.weekly && typeof raw.weekly === "object" && raw.weekly.weekKey === thisWeekKey) {
      var wp = raw.weekly.progress || {};
      base.weekly = {
        weekKey: thisWeekKey,
        progress: {
          levels: nonNegInt(wp.levels, 0),
          score: nonNegInt(wp.score, 0),
          pipes: nonNegInt(wp.pipes, 0),
          dailiesCompleted: nonNegInt(wp.dailiesCompleted, 0)
        },
        claimed: sanitizeClaimMap(raw.weekly.claimed, ALLOWED_WEEKLY_IDS)
      };
    } else if (base.claimedWeekHistory[thisWeekKey]) {
      base.weekly.claimed = sanitizeClaimMap(base.claimedWeekHistory[thisWeekKey], ALLOWED_WEEKLY_IDS);
    }

    if (raw.settings && typeof raw.settings === "object") {
      var s = raw.settings;
      if (typeof s.sound === "boolean") base.settings.sound = s.sound;
      if (typeof s.music === "boolean") base.settings.music = s.music;
      if (typeof s.sfxVolume === "number" && Number.isFinite(s.sfxVolume)) base.settings.sfxVolume = Math.max(0, Math.min(1, s.sfxVolume));
      if (typeof s.musicVolume === "number" && Number.isFinite(s.musicVolume)) base.settings.musicVolume = Math.max(0, Math.min(1, s.musicVolume));
      if (typeof s.haptics === "boolean") base.settings.haptics = s.haptics;
      if (typeof s.reducedMotion === "boolean") base.settings.reducedMotion = s.reducedMotion;
      if (typeof s.highContrast === "boolean") base.settings.highContrast = s.highContrast;
      if (typeof s.tutorialSeen === "boolean") base.settings.tutorialSeen = s.tutorialSeen;
    }

    base.easterEggTaps = nonNegInt(raw.easterEggTaps, 0);
    return base;
  }

  function rollDates(state, now) {
    var todayKey = Data.localDateKey(now);
    var weekKey = Data.localWeekKey(now);
    var changed = false;

    if (!state.daily || state.daily.dateKey !== todayKey) {
      if (state.daily && state.daily.dateKey && state.daily.claimed) {
        state.claimedDateHistory[state.daily.dateKey] = Object.assign({}, state.daily.claimed);
      }
      state.daily = {
        dateKey: todayKey,
        progress: { bestRunScore: 0, pipes: 0, levels: 0, bestStreak: 0, nearMisses: 0, games: 0 },
        claimed: Object.assign({}, state.claimedDateHistory[todayKey] || {})
      };
      changed = true;
    }

    if (!state.weekly || state.weekly.weekKey !== weekKey) {
      if (state.weekly && state.weekly.weekKey && state.weekly.claimed) {
        state.claimedWeekHistory[state.weekly.weekKey] = Object.assign({}, state.weekly.claimed);
      }
      state.weekly = {
        weekKey: weekKey,
        progress: { levels: 0, score: 0, pipes: 0, dailiesCompleted: 0 },
        claimed: Object.assign({}, state.claimedWeekHistory[weekKey] || {})
      };
      changed = true;
    }

    return changed;
  }

  function load(storageBackend, now) {
    var store = storageBackend || (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return createDefaultState(now);
    try {
      var raw = store.getItem(SAVE_KEY);
      if (raw) {
        return sanitizeState(JSON.parse(raw), now);
      }
      var legacyRaw = store.getItem(LEGACY_KEY);
      if (legacyRaw) {
        return migrateLegacy(JSON.parse(legacyRaw), createDefaultState(now));
      }
    } catch (e) {
      // Corrupted JSON falls back cleanly to defaults without crashing
    }
    return createDefaultState(now);
  }

  function save(state, storageBackend) {
    var store = storageBackend || (typeof window !== "undefined" ? window.localStorage : null);
    if (!store) return false;
    try {
      store.setItem(SAVE_KEY, JSON.stringify(state));
      return true;
    } catch (e) {
      return false;
    }
  }

  function ensureCertificates(state, now) {
    var newlyEarned = [];
    var dStr = Data.localDateKey(now);
    Data.TIERS.forEach(function (t) {
      if (state.maxCleared >= t.level && !state.certificates[t.key]) {
        state.certificates[t.key] = {
          id: makeCertId(t.level, state.myCode),
          date: dStr,
          level: t.level,
          bestScore: Math.max(state.best, t.level * Data.PIPES_PER_LEVEL)
        };
        newlyEarned.push(t);
      }
    });
    return newlyEarned;
  }

  var api = {
    SAVE_KEY: SAVE_KEY,
    createDefaultState: createDefaultState,
    sanitizeState: sanitizeState,
    sanitizeName: sanitizeName,
    rollDates: rollDates,
    load: load,
    save: save,
    ensureCertificates: ensureCertificates,
    makeCertId: makeCertId
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.FlapStorage = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
