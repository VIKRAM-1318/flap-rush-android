(function (root) {
  "use strict";

  var Data = root.FlapData || (typeof require !== "undefined" ? require("./game-data.js") : null);
  var Storage = root.FlapStorage || (typeof require !== "undefined" ? require("./storage.js") : null);

  function addCoins(state, amount) {
    var n = Math.max(0, Math.floor(Number(amount) || 0));
    state.coins += n;
    state.stats.totalCoinsEarned += n;
    return n;
  }

  function unlockAchievement(state, id) {
    if (state.achievements[id]) return null;
    var def = null;
    for (var i = 0; i < Data.ACHIEVEMENTS.length; i++) {
      if (Data.ACHIEVEMENTS[i].id === id) {
        def = Data.ACHIEVEMENTS[i];
        break;
      }
    }
    if (!def) return null;
    state.achievements[id] = true;
    if (def.coins) addCoins(state, def.coins);
    if (def.unlockSkin) state.unlockedSkins[def.unlockSkin] = true;
    if (def.revives) state.revives += def.revives;
    return def;
  }

  function checkProgressionAchievements(state, runCtx) {
    var unlocked = [];
    function check(id, cond) {
      if (cond && !state.achievements[id]) {
        var res = unlockAchievement(state, id);
        if (res) unlocked.push(res);
      }
    }
    var ctx = runCtx || {};
    check("first_flight", state.maxCleared >= 1);
    check("pipe_runner", state.stats.totalPipes >= 50);
    check("streak_10", state.stats.bestStreak >= 10);
    check("near_miss_5", state.stats.totalNearMisses >= 5);
    check("rush_clear", !!ctx.rushLevelCleared);
    check("cert_10", state.maxCleared >= 10);
    check("cert_25", state.maxCleared >= 25);
    check("cert_50", state.maxCleared >= 50);
    check("secret_lv10_no_death", !!ctx.lv10NoDeath);
    check("secret_streak_25", (ctx.noReviveStreak || 0) >= 25);
    check("secret_score_100", (ctx.runScore || 0) >= 100);
    check("secret_lv50_master", state.maxCleared >= 50);
    return unlocked;
  }

  function buyOrEquipSkin(state, skinId) {
    var skin = Data.findSkin(skinId);
    if (!skin || skin.id !== skinId) return { ok: false, reason: "Skin not found" };
    if (state.unlockedSkins[skinId]) {
      state.skin = skinId;
      return { ok: true, action: "equipped", skin: skin };
    }
    if (skin.unlockType === "coins") {
      if (state.coins < skin.cost) {
        return { ok: false, reason: "Need " + (skin.cost - state.coins) + " more coins" };
      }
      state.coins -= skin.cost;
      state.unlockedSkins[skinId] = true;
      state.skin = skinId;
      return { ok: true, action: "unlocked", skin: skin };
    }
    if (skin.unlockType === "invite") {
      return { ok: false, reason: "Redeem a friend's invite code to unlock" };
    }
    return { ok: false, reason: "Complete its secret challenge to unlock" };
  }

  function buyOrEquipEnvironment(state, envId) {
    var env = Data.findEnvironment(envId);
    if (!env || env.id !== envId) return { ok: false, reason: "Environment not found" };
    if (state.unlockedEnvs[envId]) {
      state.environment = envId;
      return { ok: true, action: "equipped", env: env };
    }
    if (state.coins < env.cost) {
      return { ok: false, reason: "Need " + (env.cost - state.coins) + " more coins" };
    }
    state.coins -= env.cost;
    state.unlockedEnvs[envId] = true;
    state.environment = envId;
    return { ok: true, action: "unlocked", env: env };
  }

  function redeemInviteCode(state, rawInput) {
    var input = String(rawInput || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(input)) {
      return { ok: false, msg: "Enter a 6-character code." };
    }
    if (!Data.validCode(input)) {
      return { ok: false, msg: "Invalid invite code." };
    }
    if (input === state.myCode) {
      return { ok: false, msg: "Use a friend's code, not your own." };
    }
    if (state.redeemed[input]) {
      return { ok: false, msg: "Code already claimed." };
    }
    if (Object.keys(state.redeemed).length >= Data.MAX_REDEEM_CODES) {
      return { ok: false, msg: "Maximum of " + Data.MAX_REDEEM_CODES + " friend codes claimed." };
    }
    state.redeemed[input] = true;
    state.revives += 2;
    state.unlockedSkins["violet-storm"] = true;
    addCoins(state, 25);
    return { ok: true, msg: "+2 revives, +25 coins, and Violet Storm unlocked." };
  }

  function recordLevelClear(state, level, difficultyId, now) {
    Storage.rollDates(state, now);
    var cfg = Data.getLevelConfig(level, difficultyId);
    var isFirstClear = level > state.maxCleared;
    if (isFirstClear) {
      state.maxCleared = level;
      state.maxLevel = Math.min(Data.TOTAL_LEVELS, Math.max(state.maxLevel, level + 1));
    }
    state.stats.totalLevelsCompleted += 1;
    state.daily.progress.levels += 1;
    state.weekly.progress.levels += 1;
    var coinBonus = isFirstClear ? cfg.coinReward : Math.max(3, Math.floor(cfg.coinReward * 0.5));
    addCoins(state, coinBonus);
    var newCerts = Storage.ensureCertificates(state, now);
    return {
      coinsEarned: coinBonus,
      firstClear: isFirstClear,
      newCerts: newCerts
    };
  }

  function recordRunEnd(state, runStats, now) {
    Storage.rollDates(state, now);
    var score = Math.max(0, Math.floor(runStats.score || 0));
    var pipes = Math.max(0, Math.floor(runStats.pipes || 0));
    var bestStreak = Math.max(0, Math.floor(runStats.bestStreak || 0));
    var nearMisses = Math.max(0, Math.floor(runStats.nearMisses || 0));
    var durationSec = Math.max(0, Math.floor(runStats.durationSec || 0));

    state.previousScore = score;
    var prevBest = state.best;
    var isNewBest = score > prevBest;
    if (isNewBest) {
      state.best = score;
    }

    state.stats.totalGames += 1;
    state.stats.totalPipes += pipes;
    state.stats.totalNearMisses += nearMisses;
    state.stats.totalPlaytimeSec += durationSec;
    if (bestStreak > state.stats.bestStreak) {
      state.stats.bestStreak = bestStreak;
    }

    state.daily.progress.games += 1;
    state.daily.progress.pipes += pipes;
    state.daily.progress.nearMisses += nearMisses;
    if (score > state.daily.progress.bestRunScore) state.daily.progress.bestRunScore = score;
    if (bestStreak > state.daily.progress.bestStreak) state.daily.progress.bestStreak = bestStreak;

    state.weekly.progress.pipes += pipes;
    state.weekly.progress.score += score;

    // Score milestone coins (1 coin per 5 pipes passed in the run)
    var pipeCoins = Math.floor(pipes / 5) * 2;
    if (pipeCoins > 0) addCoins(state, pipeCoins);

    var unlockedAchs = checkProgressionAchievements(state, {
      runScore: score,
      noReviveStreak: runStats.noReviveStreak || 0,
      lv10NoDeath: !!runStats.lv10NoDeath,
      rushLevelCleared: !!runStats.rushLevelCleared
    });
    var newCerts = Storage.ensureCertificates(state, now);

    return {
      isNewBest: isNewBest,
      prevBest: prevBest,
      scoreDiffToBest: prevBest - score,
      pipeCoins: pipeCoins,
      unlockedAchs: unlockedAchs,
      newCerts: newCerts
    };
  }

  function getChallengeStatus(state, now) {
    Storage.rollDates(state, now);
    var dailies = Data.getDailyChallenges(state.daily.dateKey).map(function (c) {
      var val = state.daily.progress[c.metric] || 0;
      return {
        def: c,
        progress: Math.min(c.target, val),
        done: val >= c.target,
        claimed: !!state.daily.claimed[c.id]
      };
    });
    var weeklies = Data.getWeeklyChallenges(state.weekly.weekKey).map(function (c) {
      var val = state.weekly.progress[c.metric] || 0;
      return {
        def: c,
        progress: Math.min(c.target, val),
        done: val >= c.target,
        claimed: !!state.weekly.claimed[c.id]
      };
    });
    return { dailies: dailies, weeklies: weeklies };
  }

  function claimChallenge(state, kind, challengeId, now) {
    Storage.rollDates(state, now);
    var status = getChallengeStatus(state, now);
    var list = kind === "weekly" ? status.weeklies : status.dailies;
    var bucket = kind === "weekly" ? state.weekly : state.daily;
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (item.def.id === challengeId) {
        if (!item.done) return { ok: false, reason: "Objective not complete yet" };
        if (item.claimed) return { ok: false, reason: "Already claimed" };
        bucket.claimed[challengeId] = true;
        if (kind === "daily") {
          state.claimedDateHistory[state.daily.dateKey] = Object.assign({}, state.daily.claimed);
          state.weekly.progress.dailiesCompleted += 1;
        } else {
          state.claimedWeekHistory[state.weekly.weekKey] = Object.assign({}, state.weekly.claimed);
        }
        addCoins(state, item.def.coins);
        return { ok: true, coins: item.def.coins, challenge: item.def };
      }
    }
    return { ok: false, reason: "Challenge not found" };
  }

  function triggerEasterEggTap(state) {
    if (state.achievements.secret_easter_egg) {
      return { unlocked: false, taps: state.easterEggTaps };
    }
    state.easterEggTaps += 1;
    if (state.easterEggTaps >= 7) {
      var ach = unlockAchievement(state, "secret_easter_egg");
      return { unlocked: true, achievement: ach, taps: state.easterEggTaps };
    }
    return { unlocked: false, taps: state.easterEggTaps };
  }

  var api = {
    addCoins: addCoins,
    unlockAchievement: unlockAchievement,
    checkProgressionAchievements: checkProgressionAchievements,
    buyOrEquipSkin: buyOrEquipSkin,
    buyOrEquipEnvironment: buyOrEquipEnvironment,
    redeemInviteCode: redeemInviteCode,
    recordLevelClear: recordLevelClear,
    recordRunEnd: recordRunEnd,
    getChallengeStatus: getChallengeStatus,
    claimChallenge: claimChallenge,
    triggerEasterEggTap: triggerEasterEggTap
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.FlapProgression = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
