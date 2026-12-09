(function (root) {
  "use strict";

  var TOTAL_LEVELS = 50;
  var PIPES_PER_LEVEL = 5;
  var TOTAL_PIPES = TOTAL_LEVELS * PIPES_PER_LEVEL;
  var MAX_REDEEM_CODES = 5;

  var UPI_ACCOUNTS = [
    { key: "ibl", id: "9182861548@ibl", label: "UPI · IBL" },
    { key: "ybl", id: "9182861548-2@ybl", label: "UPI · YBL" }
  ];

  function resolveUpiAccount(keyOrId) {
    for (var i = 0; i < UPI_ACCOUNTS.length; i++) {
      if (UPI_ACCOUNTS[i].key === keyOrId || UPI_ACCOUNTS[i].id === keyOrId) {
        return UPI_ACCOUNTS[i];
      }
    }
    return null;
  }

  function isAllowedUpi(keyOrId) {
    return !!resolveUpiAccount(keyOrId);
  }

  function buildUpiUri(keyOrId, amount) {
    var acc = resolveUpiAccount(keyOrId) || UPI_ACCOUNTS[0];
    var uri = "upi://pay?pa=" + encodeURIComponent(acc.id) + "&pn=" + encodeURIComponent("Flap Rush") + "&cu=INR";
    var num = Number(amount);
    if (Number.isFinite(num) && num >= 1 && num <= 100000) {
      uri += "&am=" + (Math.round(num * 100) / 100);
    }
    return uri;
  }

  var DIFFICULTIES = {
    easy: {
      id: "easy",
      name: "Easy",
      desc: "Wider gaps, calmer speed",
      speedMult: 0.86,
      gapMult: 1.18,
      gravityMult: 0.88,
      jumpMult: 0.94,
      coinMult: 1.0,
      scoreMult: 1.0
    },
    normal: {
      id: "normal",
      name: "Normal",
      desc: "Balanced arcade curve",
      speedMult: 1.0,
      gapMult: 1.0,
      gravityMult: 1.0,
      jumpMult: 1.0,
      coinMult: 1.0,
      scoreMult: 1.0
    },
    rush: {
      id: "rush",
      name: "Rush",
      desc: "Tighter gaps, fast pace, +50% coins",
      speedMult: 1.2,
      gapMult: 0.88,
      gravityMult: 1.12,
      jumpMult: 1.04,
      coinMult: 1.5,
      scoreMult: 1.5
    }
  };

  var SECTORS = [
    { from: 1, to: 10, name: "Neon Skyline" },
    { from: 11, to: 20, name: "Grid Runner" },
    { from: 21, to: 30, name: "Hyperlane" },
    { from: 31, to: 40, name: "Apex Pulse" },
    { from: 41, to: 50, name: "Crown Circuit" }
  ];

  var LEVEL_TITLES = [
    "First Ignition", "Warm-Up Gate", "Neon Drift", "Skyline Hop", "Pulse Check",
    "Steady Rhythm", "Crosswind", "Fast Lane", "Threshold", "Bronze Gate",
    "Grid Entry", "Double Digit", "Laser Alley", "Switchback", "Quarter Mark",
    "Syncopation", "Cloudline", "Velocity", "Silver Approach", "Sector Two Boss",
    "Hyperlane", "Afterburner", "Tight Squeeze", "Silver Edge", "Silver Gate",
    "Pro Circuit", "Overdrive", "Razor Gap", "Gravity Check", "Thirty Mark",
    "Apex Entry", "Light Speed", "Precision Run", "High Voltage", "Full Throttle",
    "Sky Reactor", "Zero Margin", "Turbo Drift", "Gold Approach", "Forty Mark",
    "Crown Ascent", "Phantom Line", "Reactor Core", "Final Stretch", "Five To Go",
    "Golden Hour", "Crown Sight", "Edge Of Glory", "Final Gate", "Flap Legend"
  ];

  var TIERS = [
    {
      level: 10,
      key: "bronze",
      name: "Certified Flapper",
      cls: "bronze",
      main: "#ff9a5c",
      dark: "#7a3c10"
    },
    {
      level: 25,
      key: "silver",
      name: "Flap Pro",
      cls: "silver",
      main: "#dfe8ff",
      dark: "#3c4a75"
    },
    {
      level: 50,
      key: "gold",
      name: "Flap Legend",
      cls: "gold",
      main: "#ffd23c",
      dark: "#7a5200"
    }
  ];

  var SKINS = [
    {
      id: "neon-blue",
      name: "Neon Blue",
      body: "#2ee6ff",
      wing: "#8b5cff",
      trail: "rgba(46,230,255,0.55)",
      shape: "classic",
      cost: 0,
      unlockType: "free",
      how: "Starter skin"
    },
    {
      id: "cyber-pink",
      name: "Cyber Pink",
      body: "#ff3ea5",
      wing: "#2ee6ff",
      trail: "rgba(255,62,165,0.55)",
      shape: "visor",
      cost: 40,
      unlockType: "coins",
      how: "40 coins"
    },
    {
      id: "toxic-green",
      name: "Toxic Green",
      body: "#b6ff3c",
      wing: "#10b981",
      trail: "rgba(182,255,60,0.55)",
      shape: "hazard",
      cost: 55,
      unlockType: "coins",
      how: "55 coins"
    },
    {
      id: "purple-pulse",
      name: "Purple Pulse",
      body: "#9d6bff",
      wing: "#ff3ea5",
      trail: "rgba(157,107,255,0.58)",
      shape: "ring",
      cost: 70,
      unlockType: "coins",
      how: "70 coins"
    },
    {
      id: "golden-rush",
      name: "Golden Rush",
      body: "#ffd23c",
      wing: "#ff8c1a",
      trail: "rgba(255,210,60,0.58)",
      shape: "crown",
      cost: 90,
      unlockType: "coins",
      how: "90 coins"
    },
    {
      id: "pixel-ghost",
      name: "Pixel Ghost",
      body: "#e2f8ff",
      wing: "#6be6ff",
      trail: "rgba(226,248,255,0.48)",
      shape: "pixel",
      cost: 110,
      unlockType: "coins",
      how: "110 coins"
    },
    {
      id: "electric-orange",
      name: "Electric Orange",
      body: "#ff7b29",
      wing: "#ffd23c",
      trail: "rgba(255,123,41,0.58)",
      shape: "bolt",
      cost: 125,
      unlockType: "coins",
      how: "125 coins"
    },
    {
      id: "midnight",
      name: "Midnight",
      body: "#3b4cca",
      wing: "#1e1b4b",
      trail: "rgba(99,102,241,0.55)",
      shape: "stealth",
      cost: 145,
      unlockType: "coins",
      how: "145 coins"
    },
    {
      id: "ice",
      name: "Ice",
      body: "#9ef6ff",
      wing: "#e0f7ff",
      trail: "rgba(158,246,255,0.62)",
      shape: "crystal",
      cost: 165,
      unlockType: "coins",
      how: "165 coins"
    },
    {
      id: "legendary-prism",
      name: "Legendary Prism",
      body: "#ff66d9",
      wing: "#2ee6ff",
      trail: "rgba(255,255,255,0.6)",
      shape: "prism",
      cost: 240,
      unlockType: "coins",
      how: "240 coins"
    },
    {
      id: "violet-storm",
      name: "Violet Storm",
      body: "#b26bff",
      wing: "#ff3ea5",
      trail: "rgba(178,107,255,0.6)",
      shape: "ring",
      cost: 0,
      unlockType: "invite",
      how: "Redeem friend invite"
    },
    {
      id: "solar-flare",
      name: "Solar Flare",
      body: "#ff4d2e",
      wing: "#ffd23c",
      trail: "rgba(255,110,48,0.65)",
      shape: "flare",
      cost: 0,
      unlockType: "secret",
      how: "Secret reward"
    },
    {
      id: "phantom-void",
      name: "Phantom Void",
      body: "#16f2b3",
      wing: "#0f172a",
      trail: "rgba(22,242,179,0.58)",
      shape: "visor",
      cost: 0,
      unlockType: "secret",
      how: "Secret reward"
    },
    {
      id: "chroma-glitch",
      name: "Chroma Glitch",
      body: "#00f5d4",
      wing: "#f72585",
      trail: "rgba(0,245,212,0.6)",
      shape: "pixel",
      cost: 0,
      unlockType: "secret",
      how: "Secret reward"
    }
  ];

  var ENVIRONMENTS = [
    {
      id: "neon-city",
      name: "Neon City",
      desc: "Electric skyline & cyan grid",
      cost: 0,
      unlockType: "free",
      skyTop: "#0e062c",
      skyMid: "#190a42",
      skyBot: "#08031c",
      moon: "#fff3bd",
      moonGlow: "rgba(255,230,150,0.34)",
      cityFar: "rgba(64,38,130,0.55)",
      cityNear: "rgba(26,14,66,0.92)",
      ground: "#0c052b",
      gridLine: "rgba(46,230,255,0.6)",
      gridSub: "rgba(139,92,255,0.35)",
      pipeFillA: "#0e2a4a",
      pipeFillB: "#15507c",
      pipeEdge: "#2ee6ff",
      pipeAccent: "rgba(182,255,60,0.4)"
    },
    {
      id: "cyber-space",
      name: "Cyber Space",
      desc: "Orbital data grid & emerald beams",
      cost: 60,
      unlockType: "coins",
      skyTop: "#02131d",
      skyMid: "#062536",
      skyBot: "#020b12",
      moon: "#9ef6ff",
      moonGlow: "rgba(46,230,255,0.28)",
      cityFar: "rgba(14,76,94,0.48)",
      cityNear: "rgba(7,39,54,0.92)",
      ground: "#031621",
      gridLine: "rgba(22,242,179,0.68)",
      gridSub: "rgba(46,230,255,0.3)",
      pipeFillA: "#082d2d",
      pipeFillB: "#0f5252",
      pipeEdge: "#16f2b3",
      pipeAccent: "rgba(46,230,255,0.42)"
    },
    {
      id: "sunset",
      name: "Sunset",
      desc: "Amber horizon & dusk silhouettes",
      cost: 80,
      unlockType: "coins",
      skyTop: "#1f0933",
      skyMid: "#5b1742",
      skyBot: "#2a0c2e",
      moon: "#ff9a5c",
      moonGlow: "rgba(255,130,72,0.42)",
      cityFar: "rgba(116,33,77,0.55)",
      cityNear: "rgba(45,12,42,0.94)",
      ground: "#1d0720",
      gridLine: "rgba(255,154,92,0.7)",
      gridSub: "rgba(255,62,165,0.35)",
      pipeFillA: "#3a1230",
      pipeFillB: "#631e46",
      pipeEdge: "#ffd23c",
      pipeAccent: "rgba(255,154,92,0.5)"
    },
    {
      id: "midnight",
      name: "Midnight",
      desc: "Deep stealth indigo & silver stars",
      cost: 100,
      unlockType: "coins",
      skyTop: "#02040e",
      skyMid: "#090f29",
      skyBot: "#030511",
      moon: "#e2e8ff",
      moonGlow: "rgba(180,200,255,0.28)",
      cityFar: "rgba(30,41,82,0.55)",
      cityNear: "rgba(12,17,38,0.95)",
      ground: "#040714",
      gridLine: "rgba(165,180,252,0.6)",
      gridSub: "rgba(99,102,241,0.3)",
      pipeFillA: "#111834",
      pipeFillB: "#1e2a54",
      pipeEdge: "#a5b4fc",
      pipeAccent: "rgba(226,232,255,0.35)"
    },
    {
      id: "synthwave",
      name: "Synthwave",
      desc: "Retro sun & laser magenta horizon",
      cost: 130,
      unlockType: "coins",
      skyTop: "#130429",
      skyMid: "#360b52",
      skyBot: "#120424",
      moon: "#ff3ea5",
      moonGlow: "rgba(255,62,165,0.38)",
      cityFar: "rgba(105,22,122,0.52)",
      cityNear: "rgba(33,7,54,0.94)",
      ground: "#18052e",
      gridLine: "rgba(255,62,165,0.75)",
      gridSub: "rgba(46,230,255,0.38)",
      pipeFillA: "#2b0b44",
      pipeFillB: "#4e1573",
      pipeEdge: "#ff3ea5",
      pipeAccent: "rgba(46,230,255,0.5)"
    },
    {
      id: "electric-storm",
      name: "Electric Storm",
      desc: "Charged cobalt clouds & gold arcs",
      cost: 170,
      unlockType: "coins",
      skyTop: "#060b1f",
      skyMid: "#13224a",
      skyBot: "#070c20",
      moon: "#ffd23c",
      moonGlow: "rgba(255,210,60,0.34)",
      cityFar: "rgba(36,64,120,0.52)",
      cityNear: "rgba(14,26,56,0.95)",
      ground: "#070f26",
      gridLine: "rgba(255,210,60,0.72)",
      gridSub: "rgba(56,189,248,0.35)",
      pipeFillA: "#0d2142",
      pipeFillB: "#183b70",
      pipeEdge: "#ffd23c",
      pipeAccent: "rgba(56,189,248,0.5)"
    }
  ];

  var ACHIEVEMENTS = [
    {
      id: "first_flight",
      title: "First Flight",
      desc: "Clear Level 1",
      secret: false,
      coins: 15,
      rewardText: "+15 coins"
    },
    {
      id: "pipe_runner",
      title: "Pipe Runner",
      desc: "Pass 50 total pipes",
      secret: false,
      coins: 25,
      rewardText: "+25 coins"
    },
    {
      id: "streak_10",
      title: "In The Zone",
      desc: "Reach a 10-pipe streak",
      secret: false,
      coins: 30,
      rewardText: "+30 coins"
    },
    {
      id: "near_miss_5",
      title: "Close Call",
      desc: "Land 5 near-misses",
      secret: false,
      coins: 30,
      rewardText: "+30 coins"
    },
    {
      id: "rush_clear",
      title: "Rush Hour",
      desc: "Clear a level on Rush mode",
      secret: false,
      coins: 45,
      rewardText: "+45 coins"
    },
    {
      id: "cert_10",
      title: "Certified Flapper",
      desc: "Complete Level 10",
      secret: false,
      coins: 50,
      rewardText: "+50 coins · Bronze Cert"
    },
    {
      id: "cert_25",
      title: "Flap Pro",
      desc: "Complete Level 25",
      secret: false,
      coins: 100,
      rewardText: "+100 coins · Silver Cert"
    },
    {
      id: "cert_50",
      title: "Flap Legend",
      desc: "Complete Level 50",
      secret: false,
      coins: 250,
      rewardText: "+250 coins · Gold Cert"
    },
    {
      id: "secret_lv10_no_death",
      title: "Untouchable",
      desc: "Complete Level 10 from Level 1 without dying",
      clue: "Ten sectors without a scratch.",
      secret: true,
      coins: 100,
      unlockSkin: "solar-flare",
      rewardText: "+100 coins · Solar Flare skin"
    },
    {
      id: "secret_streak_25",
      title: "Laser Focus",
      desc: "Pass 25 pipes consecutively without reviving",
      clue: "Twenty-five gates, zero mistakes.",
      secret: true,
      coins: 90,
      revives: 1,
      rewardText: "+90 coins · +1 Revive"
    },
    {
      id: "secret_score_100",
      title: "Century Club",
      desc: "Achieve a score of 100 in a single run",
      clue: "Triple digits in a single flight.",
      secret: true,
      coins: 120,
      unlockSkin: "phantom-void",
      rewardText: "+120 coins · Phantom Void skin"
    },
    {
      id: "secret_lv50_master",
      title: "Crown Bearer",
      desc: "Complete Level 50",
      clue: "Conquer the final gate.",
      secret: true,
      coins: 200,
      rewardText: "+200 coins · Crown Aura effect"
    },
    {
      id: "secret_easter_egg",
      title: "Signal Found",
      desc: "Discovered the hidden menu frequency",
      clue: "The Flap Rush emblem hides a pulse.",
      secret: true,
      coins: 75,
      unlockSkin: "chroma-glitch",
      rewardText: "+75 coins · Chroma Glitch skin"
    }
  ];

  var DAILY_POOL = [
    { id: "d_score_30", title: "Score 30 in one run", metric: "bestRunScore", target: 30, coins: 30 },
    { id: "d_pipes_15", title: "Pass 15 pipes", metric: "pipes", target: 15, coins: 25 },
    { id: "d_level_1", title: "Complete 1 level", metric: "levels", target: 1, coins: 25 },
    { id: "d_streak_10", title: "Hit a 10-pipe streak", metric: "bestStreak", target: 10, coins: 35 },
    { id: "d_nearmiss_3", title: "Land 3 near-misses", metric: "nearMisses", target: 3, coins: 30 },
    { id: "d_games_3", title: "Play 3 runs", metric: "games", target: 3, coins: 20 }
  ];

  var WEEKLY_POOL = [
    { id: "w_levels_10", title: "Complete 10 levels", metric: "levels", target: 10, coins: 90 },
    { id: "w_score_250", title: "Earn 250 total score", metric: "score", target: 250, coins: 100 },
    { id: "w_pipes_100", title: "Pass 100 pipes", metric: "pipes", target: 100, coins: 85 },
    { id: "w_dailies_5", title: "Complete 5 daily objectives", metric: "dailiesCompleted", target: 5, coins: 120 }
  ];

  var CODE_SET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

  function codeCheckChar(payload) {
    var sum = 7;
    for (var i = 0; i < payload.length; i++) {
      var idx = CODE_SET.indexOf(payload[i]);
      if (idx < 0) idx = 0;
      sum += idx * (i + 3);
    }
    return CODE_SET[sum % CODE_SET.length];
  }

  function validCode(code) {
    if (!code || typeof code !== "string" || code.length !== 6) return false;
    for (var i = 0; i < 6; i++) {
      if (CODE_SET.indexOf(code[i]) < 0) return false;
    }
    return codeCheckChar(code.slice(0, 5)) === code[5];
  }

  function genCode() {
    var letters = "ABCDEFGHJKMNPQRSTUVWXYZ";
    var digits = "23456789";
    var all = letters + digits;
    var chars = [
      letters[Math.floor(Math.random() * letters.length)],
      digits[Math.floor(Math.random() * digits.length)],
      all[Math.floor(Math.random() * all.length)],
      all[Math.floor(Math.random() * all.length)],
      all[Math.floor(Math.random() * all.length)]
    ];
    for (var i = chars.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = chars[i];
      chars[i] = chars[j];
      chars[j] = t;
    }
    var payload = chars.join("");
    return payload + codeCheckChar(payload);
  }

  function clampLevel(lv) {
    var n = Math.floor(Number(lv) || 1);
    return Math.max(1, Math.min(TOTAL_LEVELS, n));
  }

  function getDifficulty(id) {
    return DIFFICULTIES[id] || DIFFICULTIES.normal;
  }

  function getSector(level) {
    var lv = clampLevel(level);
    for (var i = 0; i < SECTORS.length; i++) {
      if (lv >= SECTORS[i].from && lv <= SECTORS[i].to) return SECTORS[i];
    }
    return SECTORS[0];
  }

  function getLevelConfig(level, difficultyId) {
    var lv = clampLevel(level);
    var diff = getDifficulty(difficultyId);
    var baseSpeed = 2.45 + (lv - 1) * 0.056;
    var baseGap = Math.max(114, 174 - (lv - 1) * 1.18);
    var spacing = Math.max(186, 232 - (lv - 1) * 0.78);
    var speed = baseSpeed * diff.speedMult;
    var gap = Math.max(102, Math.min(220, baseGap * diff.gapMult));
    // Max vertical delta between consecutive pipe openings stays safely reachable
    // given horizontal transit frames (spacing / speed) and flap climb rate.
    var transitFrames = spacing / speed;
    var maxStep = Math.max(88, Math.min(168, transitFrames * 2.15));
    return {
      level: lv,
      title: LEVEL_TITLES[lv - 1] || ("Level " + lv),
      sector: getSector(lv).name,
      pipesRequired: PIPES_PER_LEVEL,
      speed: speed,
      gap: gap,
      spacing: spacing,
      maxStepY: maxStep,
      gravity: 0.45 * diff.gravityMult,
      jumpVelocity: -8.35 * diff.jumpMult,
      coinReward: Math.round((6 + Math.floor(lv / 5) * 2) * diff.coinMult),
      difficulty: diff
    };
  }

  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function localDateKey(date) {
    var d = date || new Date();
    var y = d.getFullYear();
    var m = String(d.getMonth() + 1).padStart(2, "0");
    var day = String(d.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + day;
  }

  function localWeekKey(date) {
    var d = date ? new Date(date.getTime()) : new Date();
    d.setHours(0, 0, 0, 0);
    // Thursday in current week decides the year (ISO 8601 week numbering)
    d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
    var week1 = new Date(d.getFullYear(), 0, 4);
    var weekNo = 1 + Math.round(((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7);
    return d.getFullYear() + "-W" + String(weekNo).padStart(2, "0");
  }

  function pickChallenges(pool, seedKey, count) {
    var items = pool.slice();
    var seed = hashString(seedKey);
    var out = [];
    while (out.length < count && items.length > 0) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      var idx = seed % items.length;
      out.push(items.splice(idx, 1)[0]);
    }
    return out;
  }

  function getDailyChallenges(dateKey) {
    return pickChallenges(DAILY_POOL, "daily:" + dateKey, 3);
  }

  function getWeeklyChallenges(weekKey) {
    return pickChallenges(WEEKLY_POOL, "weekly:" + weekKey, 3);
  }

  function findSkin(id) {
    for (var i = 0; i < SKINS.length; i++) {
      if (SKINS[i].id === id) return SKINS[i];
    }
    return SKINS[0];
  }

  function findEnvironment(id) {
    for (var i = 0; i < ENVIRONMENTS.length; i++) {
      if (ENVIRONMENTS[i].id === id) return ENVIRONMENTS[i];
    }
    return ENVIRONMENTS[0];
  }

  var api = {
    TOTAL_LEVELS: TOTAL_LEVELS,
    PIPES_PER_LEVEL: PIPES_PER_LEVEL,
    TOTAL_PIPES: TOTAL_PIPES,
    MAX_REDEEM_CODES: MAX_REDEEM_CODES,
    UPI_ACCOUNTS: UPI_ACCOUNTS,
    resolveUpiAccount: resolveUpiAccount,
    isAllowedUpi: isAllowedUpi,
    buildUpiUri: buildUpiUri,
    DIFFICULTIES: DIFFICULTIES,
    SECTORS: SECTORS,
    LEVEL_TITLES: LEVEL_TITLES,
    TIERS: TIERS,
    SKINS: SKINS,
    ENVIRONMENTS: ENVIRONMENTS,
    ACHIEVEMENTS: ACHIEVEMENTS,
    DAILY_POOL: DAILY_POOL,
    WEEKLY_POOL: WEEKLY_POOL,
    CODE_SET: CODE_SET,
    codeCheckChar: codeCheckChar,
    validCode: validCode,
    genCode: genCode,
    clampLevel: clampLevel,
    getDifficulty: getDifficulty,
    getSector: getSector,
    getLevelConfig: getLevelConfig,
    localDateKey: localDateKey,
    localWeekKey: localWeekKey,
    getDailyChallenges: getDailyChallenges,
    getWeeklyChallenges: getWeeklyChallenges,
    findSkin: findSkin,
    findEnvironment: findEnvironment
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.FlapData = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
