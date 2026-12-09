(function () {
  "use strict";

  var Data = window.FlapData;
  var Storage = window.FlapStorage;
  var Audio = window.FlapAudio;
  var Prog = window.FlapProgression;
  var QR = window.FlapQR;
  var EngineMod = window.FlapEngine;

  var $ = function (id) { return document.getElementById(id); };

  var state = Storage.load();
  Storage.rollDates(state);
  Storage.ensureCertificates(state);
  Audio.setSettings(state.settings);

  var currentScreen = "home";
  var lastStartLevel = 1;
  var lastCertTier = null;
  var pendingTutorialRunLevel = null;
  var resetArmed = false;
  var selectedUpiId = Data.UPI_ACCOUNTS[0].id;
  var selectedUpiAmt = 0;
  var toastTimer = null;
  var bannerTimer = null;

  var canvas = $("gameCanvas");
  var engine = EngineMod.createEngine(canvas, {
    onFlap: function () {
      Audio.sfx.flap();
    },
    onPipePass: function () {
      Audio.sfx.pipe();
    },
    onCombo: function (streak) {
      Audio.sfx.combo(streak);
    },
    onNearMiss: function () {
      Audio.sfx.nearMiss();
    },
    onLevelClear: function (clearedLv, snap) {
      Audio.sfx.level();
      var res = Prog.recordLevelClear(state, clearedLv, state.difficulty, new Date());
      var achs = Prog.checkProgressionAchievements(state, snap);
      Storage.save(state);
      showBanner("LEVEL " + clearedLv + " CLEARED · +" + res.coinsEarned + " COINS");
      if (achs.length > 0) {
        Audio.sfx.achievement();
        toast("Unlocked: " + achs[0].title);
      }
      if (res.newCerts.length > 0) {
        toast(res.newCerts[0].name + " certificate earned");
      }
    },
    onHudUpdate: function (snap) {
      updatePlayHud(snap);
    },
    onGameOver: function (snap) {
      Audio.sfx.hit();
      setKeepScreenOn(false);
      var res = Prog.recordRunEnd(state, snap, new Date());
      Storage.save(state);

      setTimeout(function () {
        showGameOverOverlay(snap, res);
      }, 420);
    }
  });

  function setKeepScreenOn(on) {
    try {
      if (window.FlapBridge && typeof window.FlapBridge.setKeepScreenOn === "function") {
        window.FlapBridge.setKeepScreenOn(!!on);
      }
    } catch (e) {}
  }

  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("show");
    }, 2400);
  }

  function showBanner(msg) {
    var el = $("levelBanner");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(function () {
      el.classList.remove("show");
    }, 1700);
  }

  function applyAccessibilityClasses() {
    var sysReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.body.classList.toggle("reduced-motion", !!(state.settings.reducedMotion || sysReduced));
    document.body.classList.toggle("high-contrast", !!state.settings.highContrast);
    engine.setVisualState({
      skinId: state.skin,
      envId: state.environment,
      reducedMotion: !!(state.settings.reducedMotion || sysReduced),
      highContrast: !!state.settings.highContrast,
      crownAura: !!state.achievements.secret_lv50_master
    });
  }

  function syncCanvasSize() {
    var shell = $("appShell");
    if (!shell) return;
    var r = shell.getBoundingClientRect();
    engine.resize(r.width, r.height);
  }

  function showScreen(name) {
    currentScreen = name;
    var screens = ["home", "play", "levels", "challenges", "skins", "achievements", "stats", "friends", "settings", "support"];
    screens.forEach(function (s) {
      var el = $("view-" + s);
      if (el) el.hidden = s !== name;
    });
    if (name === "home") renderHome();
    else if (name === "levels") renderLevels();
    else if (name === "challenges") renderChallenges();
    else if (name === "skins") renderWorkshop();
    else if (name === "achievements") renderAchievements();
    else if (name === "stats") renderStats();
    else if (name === "friends") renderFriends();
    else if (name === "settings") renderSettings();
    else if (name === "support") renderSupport();
  }

  function highestUnlockedLevel() {
    return Math.min(Data.TOTAL_LEVELS, state.maxCleared + 1);
  }

  function renderHome() {
    $("homePilotLabel").textContent = state.name ? state.name : "Pilot";
    $("homeCoins").textContent = state.coins;
    $("homeBest").textContent = state.best;
    $("homeProgress").textContent = state.maxCleared + " / " + Data.TOTAL_LEVELS;
    var diff = Data.getDifficulty(state.difficulty);
    $("homeDiffBtn").textContent = "Mode: " + diff.name;

    var contBtn = $("continueBtn");
    var row = $("primaryActionRow");
    if (state.maxCleared > 0 && state.maxCleared < Data.TOTAL_LEVELS) {
      contBtn.hidden = false;
      contBtn.textContent = "CONTINUE · LV " + highestUnlockedLevel();
      row.classList.add("has-continue");
    } else if (state.maxCleared >= Data.TOTAL_LEVELS) {
      contBtn.hidden = false;
      contBtn.textContent = "REPLAY LV 50";
      row.classList.add("has-continue");
    } else {
      contBtn.hidden = true;
      row.classList.remove("has-continue");
    }

    var chStatus = Prog.getChallengeStatus(state, new Date());
    var hasClaimable = chStatus.dailies.concat(chStatus.weeklies).some(function (c) {
      return c.done && !c.claimed;
    });
    $("challengeBadge").hidden = !hasClaimable;
  }

  function updatePlayHud(snap) {
    $("hudScore").textContent = snap.score;
    $("hudBest").textContent = "Best: " + Math.max(state.best, snap.score);
    $("hudLevel").textContent = "LEVEL " + snap.level;
    var pips = $("hudPips").children;
    for (var i = 0; i < pips.length; i++) {
      pips[i].classList.toggle("on", i < snap.pipesInLevel);
    }
    var stEl = $("hudStreak");
    if (snap.streak >= 2) {
      stEl.hidden = false;
      stEl.textContent = snap.streak + "x STREAK" + (snap.comboMult > 1 ? " · " + snap.comboMult + "x" : "");
    } else {
      stEl.hidden = true;
    }
  }

  function syncSoundIcons() {
    $("hudSoundOn").style.display = state.settings.sound ? "" : "none";
    $("hudSoundOff").style.display = state.settings.sound ? "none" : "";
  }

  function launchRun(startLv) {
    Audio.sfx.unlock();
    var targetLv = Data.clampLevel(startLv || 1);
    if (!state.settings.tutorialSeen) {
      pendingTutorialRunLevel = targetLv;
      showScreen("play");
      $("pauseOverlay").hidden = true;
      $("overOverlay").hidden = true;
      $("tutorialOverlay").hidden = false;
      return;
    }
    actuallyStartRun(targetLv);
  }

  function actuallyStartRun(targetLv) {
    lastStartLevel = Data.clampLevel(targetLv);
    showScreen("play");
    $("tutorialOverlay").hidden = true;
    $("pauseOverlay").hidden = true;
    $("overOverlay").hidden = true;
    syncSoundIcons();
    setKeepScreenOn(true);
    engine.startRun(lastStartLevel, state.difficulty);
  }

  function showGameOverOverlay(snap, res) {
    $("finalScore").textContent = snap.score;
    $("finalBest").textContent = state.best;
    $("finalLevel").textContent = snap.level;
    $("newBestTag").hidden = !(res.isNewBest && snap.score > 0);

    var cmpText = "";
    if (res.isNewBest && snap.score > 0) {
      cmpText = res.prevBest > 0 ? ("Beat previous record by +" + (snap.score - res.prevBest)) : "First record set";
    } else if (state.best > 0) {
      var diff = state.best - snap.score;
      cmpText = diff === 0 ? "Tied your personal best" : (diff + (diff === 1 ? " point" : " points") + " away from your record");
    } else {
      cmpText = "Tap retry to fly again";
    }
    $("overCompare").textContent = cmpText;

    var rewardNotes = [];
    if (res.pipeCoins > 0) rewardNotes.push("+" + res.pipeCoins + " coins");
    if (res.unlockedAchs.length > 0) rewardNotes.push("Unlocked: " + res.unlockedAchs.map(function (a) { return a.title; }).join(", "));
    if (res.newCerts.length > 0) rewardNotes.push("Certificate: " + res.newCerts[0].name);
    $("overRewardNote").textContent = rewardNotes.join(" · ");

    var revBtn = $("reviveBtn");
    if (state.revives > 0) {
      revBtn.hidden = false;
      revBtn.textContent = "Revive (" + state.revives + " left)";
    } else {
      revBtn.hidden = true;
    }

    var certBtn = $("overCertBtn");
    if (res.newCerts.length > 0) {
      lastCertTier = res.newCerts[0];
      certBtn.hidden = false;
    } else {
      certBtn.hidden = true;
    }

    $("overOverlay").hidden = false;
  }

  function pauseGameplay() {
    if (engine.pause()) {
      setKeepScreenOn(false);
      var snap = engine.getRunSnapshot();
      $("pauseInfo").textContent = "Level " + snap.level + " · Score " + snap.score;
      $("pauseOverlay").hidden = false;
    }
  }

  function resumeGameplay() {
    if (engine.resume()) {
      $("pauseOverlay").hidden = true;
      setKeepScreenOn(true);
    }
  }

  function returnHomeFromGame() {
    setKeepScreenOn(false);
    $("pauseOverlay").hidden = true;
    $("overOverlay").hidden = true;
    $("tutorialOverlay").hidden = true;
    engine.resetToMenu();
    showScreen("home");
  }

  /* ---------- Sub-screen Renderers ---------- */
  function renderLevels() {
    $("levelsClearedPill").textContent = state.maxCleared + " / " + Data.TOTAL_LEVELS;
    var diff = Data.getDifficulty(state.difficulty);
    $("diffDesc").textContent = diff.desc;

    var btns = $("diffSelector").querySelectorAll(".seg-btn");
    btns.forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-diff") === state.difficulty);
    });

    var grid = $("levelsGrid");
    grid.innerHTML = "";
    for (var lv = 1; lv <= Data.TOTAL_LEVELS; lv++) {
      (function (levelNum) {
        var cleared = levelNum <= state.maxCleared;
        var unlocked = levelNum <= state.maxCleared + 1;
        var isMile = levelNum === 10 || levelNum === 25 || levelNum === 50;
        var cell = document.createElement("button");
        cell.type = "button";
        cell.className = "lv-cell" +
          (cleared ? " done" : "") +
          (unlocked && !cleared ? " next" : "") +
          (isMile ? " mile" : "") +
          (!unlocked ? " locked" : "");
        cell.innerHTML = "<span>" + levelNum + "</span><span class='sub-tag'>" +
          (cleared ? "★" : unlocked ? "PLAY" : "LOCK") + "</span>";
        cell.addEventListener("click", function () {
          Audio.sfx.click();
          if (!unlocked) {
            toast("Clear Level " + (levelNum - 1) + " first");
            return;
          }
          launchRun(levelNum);
        });
        grid.appendChild(cell);
      })(lv);
    }
  }

  function renderChallenges() {
    document.querySelectorAll(".coin-count").forEach(function (el) { el.textContent = state.coins; });
    var st = Prog.getChallengeStatus(state, new Date());
    $("dailyDateNote").textContent = "Local date: " + state.daily.dateKey + " · Generated on device";
    $("weeklyDateNote").textContent = "Local week: " + state.weekly.weekKey + " · Generated on device";

    function fillList(containerId, items, kind) {
      var box = $(containerId);
      box.innerHTML = "";
      items.forEach(function (item) {
        var pct = Math.min(100, Math.round((item.progress / item.def.target) * 100));
        var card = document.createElement("div");
        card.className = "item-card";
        card.innerHTML =
          '<div class="info">' +
            '<div class="title">' + item.def.title + '</div>' +
            '<div class="desc">' + item.progress + ' / ' + item.def.target + ' · Reward: ' + item.def.coins + ' coins</div>' +
            '<div class="prog-track"><div class="prog-fill" style="width:' + pct + '%"></div></div>' +
          '</div>';
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "mini-btn" + (item.done && !item.claimed ? " claim" : "");
        btn.textContent = item.claimed ? "Claimed" : item.done ? ("Claim +" + item.def.coins) : "Active";
        btn.disabled = !item.done || item.claimed;
        btn.addEventListener("click", function () {
          var r = Prog.claimChallenge(state, kind, item.def.id, new Date());
          if (r.ok) {
            Audio.sfx.level();
            Storage.save(state);
            toast("+" + r.coins + " coins claimed");
            renderChallenges();
          }
        });
        card.appendChild(btn);
        box.appendChild(card);
      });
    }

    fillList("dailyList", st.dailies, "daily");
    fillList("weeklyList", st.weeklies, "weekly");
  }

  function renderWorkshop() {
    document.querySelectorAll(".coin-count").forEach(function (el) { el.textContent = state.coins; });

    var sGrid = $("skinsGrid");
    sGrid.innerHTML = "";
    Data.SKINS.forEach(function (sk) {
      var unlocked = !!state.unlockedSkins[sk.id];
      var equipped = state.skin === sk.id;
      var card = document.createElement("button");
      card.type = "button";
      card.className = "skin-card" + (equipped ? " active" : "") + (!unlocked ? " locked" : "");
      var orbCls = "skin-orb" + (sk.shape === "pixel" ? " pixel" : "");
      card.innerHTML =
        '<span class="' + orbCls + '" style="background:linear-gradient(135deg,' + sk.body + ',' + sk.wing + ');"></span>' +
        '<span class="skin-name">' + sk.name + '</span>' +
        '<span class="skin-status">' + (equipped ? "Equipped" : unlocked ? "Tap to equip" : sk.how) + '</span>';
      card.addEventListener("click", function () {
        var r = Prog.buyOrEquipSkin(state, sk.id);
        if (r.ok) {
          Audio.sfx.click();
          applyAccessibilityClasses();
          Storage.save(state);
          toast(r.action === "unlocked" ? (sk.name + " unlocked") : (sk.name + " equipped"));
          renderWorkshop();
        } else {
          toast(r.reason);
        }
      });
      sGrid.appendChild(card);
    });

    var eGrid = $("envsGrid");
    eGrid.innerHTML = "";
    Data.ENVIRONMENTS.forEach(function (env) {
      var unlocked = !!state.unlockedEnvs[env.id];
      var equipped = state.environment === env.id;
      var card = document.createElement("button");
      card.type = "button";
      card.className = "skin-card" + (equipped ? " active" : "") + (!unlocked ? " locked" : "");
      card.innerHTML =
        '<span class="env-swatch" style="background:linear-gradient(180deg,' + env.skyTop + ',' + env.skyMid + ',' + env.pipeEdge + ');"></span>' +
        '<span class="skin-name">' + env.name + '</span>' +
        '<span class="skin-status">' + (equipped ? "Equipped" : unlocked ? "Tap to equip" : (env.cost + " coins")) + '</span>';
      card.addEventListener("click", function () {
        var r = Prog.buyOrEquipEnvironment(state, env.id);
        if (r.ok) {
          Audio.sfx.click();
          applyAccessibilityClasses();
          Storage.save(state);
          toast(r.action === "unlocked" ? (env.name + " unlocked") : (env.name + " equipped"));
          renderWorkshop();
        } else {
          toast(r.reason);
        }
      });
      eGrid.appendChild(card);
    });
  }

  function renderAchievements() {
    document.querySelectorAll(".coin-count").forEach(function (el) { el.textContent = state.coins; });
    Storage.ensureCertificates(state, new Date());

    var cList = $("certsList");
    cList.innerHTML = "";
    Data.TIERS.forEach(function (t) {
      var cert = state.certificates[t.key];
      var card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML =
        '<div class="info">' +
          '<div class="title">' + t.name + ' (Level ' + t.level + ')</div>' +
          '<div class="desc">' + (cert ? ('Earned ' + cert.date + ' · ID ' + cert.id) : ('Complete Level ' + t.level + ' to earn')) + '</div>' +
        '</div>';
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mini-btn" + (cert ? " claim" : "");
      btn.textContent = cert ? "View" : "Locked";
      btn.disabled = !cert;
      btn.addEventListener("click", function () {
        if (cert) openCertModal(t);
      });
      card.appendChild(btn);
      cList.appendChild(card);
    });

    var aList = $("achList");
    aList.innerHTML = "";
    Data.ACHIEVEMENTS.forEach(function (a) {
      var done = !!state.achievements[a.id];
      var title = (!a.secret || done) ? a.title : "Secret Reward";
      var desc = (!a.secret || done) ? (a.desc + " · " + a.rewardText) : ("Clue: " + a.clue);
      var card = document.createElement("div");
      card.className = "item-card";
      card.innerHTML =
        '<div class="info">' +
          '<div class="title">' + title + '</div>' +
          '<div class="desc">' + desc + '</div>' +
        '</div>' +
        '<span class="mini-btn" style="pointer-events:none;' + (done ? 'background:rgba(182,255,60,0.18);color:var(--lime);border-color:rgba(182,255,60,0.4);' : 'opacity:0.6;') + '">' + (done ? "Done" : "Locked") + '</span>';
      aList.appendChild(card);
    });
  }

  function renderStats() {
    var diff = state.best - state.previousScore;
    var mins = Math.floor(state.stats.totalPlaytimeSec / 60);
    var secs = state.stats.totalPlaytimeSec % 60;
    var timeStr = mins > 0 ? (mins + "m " + secs + "s") : (secs + "s");

    var items = [
      { n: state.best, l: "Personal Best" },
      { n: state.previousScore, l: "Previous Score" },
      { n: diff === 0 ? "0" : ("-" + diff), l: "Gap to Best" },
      { n: state.stats.totalGames, l: "Total Games" },
      { n: state.stats.totalPipes, l: "Pipes Passed" },
      { n: state.stats.totalLevelsCompleted, l: "Levels Completed" },
      { n: state.stats.bestStreak, l: "Best Streak" },
      { n: state.stats.totalNearMisses, l: "Near-Misses" },
      { n: timeStr, l: "Total Playtime" },
      { n: state.stats.totalCoinsEarned, l: "Coins Earned" }
    ];

    var grid = $("statsGrid");
    grid.innerHTML = "";
    items.forEach(function (it) {
      var box = document.createElement("div");
      box.className = "stat-card";
      box.innerHTML = '<div class="n">' + it.n + '</div><div class="l">' + it.l + '</div>';
      grid.appendChild(box);
    });
  }

  function renderFriends() {
    $("myCodeText").textContent = state.myCode;
    $("reviveCountText").textContent = state.revives;
  }

  function renderSettings() {
    $("pilotNameInput").value = state.name || "";
    $("setSoundBtn").setAttribute("aria-checked", String(!!state.settings.sound));
    $("setMusicBtn").setAttribute("aria-checked", String(!!state.settings.music));
    $("setHapticsBtn").setAttribute("aria-checked", String(!!state.settings.haptics));
    $("setMotionBtn").setAttribute("aria-checked", String(!!state.settings.reducedMotion));
    $("setContrastBtn").setAttribute("aria-checked", String(!!state.settings.highContrast));
    $("setSfxVol").value = Math.round((state.settings.sfxVolume || 0.85) * 100);
    $("setMusicVol").value = Math.round((state.settings.musicVolume || 0.45) * 100);
    resetArmed = false;
    $("resetDataBtn").textContent = "Reset Local Progress";
  }

  function renderSupport() {
    $("upiIdSelector").querySelectorAll(".seg-btn").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-upi") === selectedUpiId);
    });
    $("upiAmtPresets").querySelectorAll(".seg-btn").forEach(function (b) {
      var amt = Number(b.getAttribute("data-amt") || 0);
      b.classList.toggle("active", amt === selectedUpiAmt);
    });
    var amtLabel = selectedUpiAmt > 0 ? ("₹" + selectedUpiAmt) : "Any amount";
    $("upiActiveMeta").textContent = "UPI ID: " + selectedUpiId + " · Amount: " + amtLabel;
    var uri = Data.buildUpiUri(selectedUpiId, selectedUpiAmt);
    if (QR) {
      QR.renderToCanvas($("upiQrCanvas"), uri, { sizePx: 210 });
    }
  }

  /* ---------- Certificates & Sharing ---------- */
  function buildCertificateCanvas(tier) {
    var cert = state.certificates[tier.key] || {
      id: Storage.makeCertId(tier.level, state.myCode),
      date: Data.localDateKey(new Date()),
      level: tier.level,
      bestScore: Math.max(state.best, tier.level * 5)
    };
    var W = 1200, H = 820;
    var cv = document.createElement("canvas");
    cv.width = W;
    cv.height = H;
    var c = cv.getContext("2d");

    var bg = c.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#09041d");
    bg.addColorStop(0.55, "#130933");
    bg.addColorStop(1, "#060312");
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);

    c.strokeStyle = tier.main;
    c.lineWidth = 5;
    c.strokeRect(32, 32, W - 64, H - 64);
    c.strokeStyle = "rgba(255,255,255,0.22)";
    c.lineWidth = 1.5;
    c.strokeRect(50, 50, W - 100, H - 100);

    c.textAlign = "center";
    c.fillStyle = "#2ee6ff";
    c.font = "900 32px system-ui, sans-serif";
    c.fillText("FLAP RUSH", W / 2, 124);

    c.fillStyle = "rgba(255,255,255,0.72)";
    c.font = "700 20px system-ui, sans-serif";
    c.fillText("LOCAL ACHIEVEMENT CERTIFICATE", W / 2, 162);

    c.fillStyle = tier.main;
    c.font = "900 68px system-ui, sans-serif";
    c.fillText(tier.name.toUpperCase(), W / 2, 290);

    var pilot = state.name || "Pilot";
    c.fillStyle = "rgba(255,255,255,0.68)";
    c.font = "600 22px system-ui, sans-serif";
    c.fillText("Awarded to", W / 2, 368);

    c.fillStyle = "#ffffff";
    c.font = "900 54px system-ui, sans-serif";
    c.fillText(pilot, W / 2, 434);

    c.strokeStyle = tier.main;
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(W / 2 - 220, 460);
    c.lineTo(W / 2 + 220, 460);
    c.stroke();

    c.fillStyle = "rgba(255,255,255,0.88)";
    c.font = "700 25px system-ui, sans-serif";
    c.fillText("Level " + tier.level + " Completed  ·  Best Score: " + Math.max(state.best, cert.bestScore), W / 2, 530);

    c.fillStyle = "rgba(255,255,255,0.62)";
    c.font = "600 20px system-ui, sans-serif";
    c.fillText("Date: " + cert.date + "  ·  Local ID: " + cert.id, W / 2, 586);

    c.fillStyle = "rgba(255,255,255,0.45)";
    c.font = "600 17px system-ui, sans-serif";
    c.fillText("Generated offline on device · Flap Rush", W / 2, 700);
    return cv;
  }

  function openCertModal(tier) {
    lastCertTier = tier;
    var cv = buildCertificateCanvas(tier);
    var url = cv.toDataURL("image/png");
    $("certModalTitle").textContent = tier.name + " · Level " + tier.level;
    $("certPreviewImg").src = url;
    $("certModal").hidden = false;
  }

  function shareText(title, text) {
    try {
      if (window.FlapBridge && typeof window.FlapBridge.shareText === "function") {
        window.FlapBridge.shareText(title || "Flap Rush", text);
        return;
      }
    } catch (e) {}
    if (navigator.share) {
      navigator.share({ title: title || "Flap Rush", text: text }).catch(function () {
        copyToClipboard(text, "Copied to clipboard");
      });
    } else {
      copyToClipboard(text, "Copied to clipboard");
    }
  }

  function copyToClipboard(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, function () { fallbackCopy(text, okMsg); });
    } else {
      fallbackCopy(text, okMsg);
    }
  }

  function fallbackCopy(text, okMsg) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      toast(okMsg);
    } catch (e) {
      toast(text);
    }
    document.body.removeChild(ta);
  }

  /* ---------- Event Wiring ---------- */
  document.querySelectorAll("[data-nav]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      Audio.sfx.click();
      showScreen(btn.getAttribute("data-nav"));
    });
  });

  document.querySelectorAll(".back-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      Audio.sfx.click();
      showScreen("home");
    });
  });

  $("homeSettingsBtn").addEventListener("click", function () {
    Audio.sfx.click();
    showScreen("settings");
  });

  $("homeSupportBtn").addEventListener("click", function () {
    Audio.sfx.click();
    showScreen("support");
  });

  $("settingsSupportBtn").addEventListener("click", function () {
    Audio.sfx.click();
    showScreen("support");
  });

  $("upiIdSelector").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-upi]");
    if (!btn) return;
    var upi = btn.getAttribute("data-upi");
    if (Data.isAllowedUpi(upi)) {
      Audio.sfx.click();
      selectedUpiId = upi;
      renderSupport();
    }
  });

  $("upiAmtPresets").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-amt]");
    if (!btn) return;
    Audio.sfx.click();
    selectedUpiAmt = Math.max(0, Math.floor(Number(btn.getAttribute("data-amt") || 0)));
    $("upiCustomAmt").value = selectedUpiAmt > 0 ? String(selectedUpiAmt) : "";
    renderSupport();
  });

  $("upiCustomAmt").addEventListener("input", function () {
    var val = Math.floor(Number(this.value));
    if (Number.isFinite(val) && val >= 1 && val <= 100000) {
      selectedUpiAmt = val;
    } else {
      selectedUpiAmt = 0;
    }
    renderSupport();
  });

  $("upiCopyBtn").addEventListener("click", function () {
    Audio.sfx.click();
    copyToClipboard(selectedUpiId, "UPI ID copied: " + selectedUpiId);
  });

  $("upiOpenBtn").addEventListener("click", function () {
    Audio.sfx.click();
    var uri = Data.buildUpiUri(selectedUpiId, selectedUpiAmt);
    try {
      if (window.FlapBridge && typeof window.FlapBridge.openUpiIntent === "function") {
        var ok = window.FlapBridge.openUpiIntent(uri);
        if (!ok) toast("No UPI app found — scan QR or copy UPI ID");
        return;
      }
    } catch (e) {}
    copyToClipboard(selectedUpiId, "Copied UPI ID: " + selectedUpiId);
  });

  $("upiShareQrBtn").addEventListener("click", function () {
    Audio.sfx.click();
    var qrCv = $("upiQrCanvas");
    var url = qrCv.toDataURL("image/png");
    var fname = "flap-rush-upi-qr.png";
    try {
      if (window.FlapBridge && typeof window.FlapBridge.shareCertificateImage === "function") {
        window.FlapBridge.shareCertificateImage(
          url,
          fname,
          "Support Flap Rush (UPI)",
          "UPI ID: " + selectedUpiId
        );
        return;
      }
    } catch (e) {}
    var a = document.createElement("a");
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast("UPI QR downloaded");
  });

  $("homePilotBtn").addEventListener("click", function () {
    Audio.sfx.click();
    showScreen("settings");
  });

  $("homeDiffBtn").addEventListener("click", function () {
    Audio.sfx.click();
    var order = ["easy", "normal", "rush"];
    var idx = (order.indexOf(state.difficulty) + 1) % order.length;
    state.difficulty = order[idx];
    Storage.save(state);
    renderHome();
  });

  $("brandSecretBtn").addEventListener("click", function () {
    var r = Prog.triggerEasterEggTap(state);
    if (r.unlocked) {
      Audio.sfx.achievement();
      Storage.save(state);
      toast("Secret unlocked: Chroma Glitch skin");
    } else if (r.taps >= 4 && r.taps < 7 && !state.achievements.secret_easter_egg) {
      toast((7 - r.taps) + "...");
    }
  });

  $("playBtn").addEventListener("click", function () {
    Audio.sfx.click();
    launchRun(1);
  });

  $("continueBtn").addEventListener("click", function () {
    Audio.sfx.click();
    launchRun(highestUnlockedLevel());
  });

  $("tutorialStartBtn").addEventListener("click", function () {
    Audio.sfx.click();
    state.settings.tutorialSeen = true;
    Storage.save(state);
    actuallyStartRun(pendingTutorialRunLevel || 1);
  });

  $("tutorialSkipBtn").addEventListener("click", function () {
    Audio.sfx.click();
    state.settings.tutorialSeen = true;
    Storage.save(state);
    actuallyStartRun(pendingTutorialRunLevel || 1);
  });

  $("pauseBtn").addEventListener("click", function () {
    Audio.sfx.click();
    pauseGameplay();
  });

  $("hudSoundBtn").addEventListener("click", function () {
    state.settings.sound = !state.settings.sound;
    syncSoundIcons();
    Storage.save(state);
    toast(state.settings.sound ? "Sound on" : "Sound off");
  });

  $("resumeBtn").addEventListener("click", function () {
    Audio.sfx.click();
    resumeGameplay();
  });

  $("pauseRestartBtn").addEventListener("click", function () {
    Audio.sfx.click();
    actuallyStartRun(lastStartLevel);
  });

  $("pauseHomeBtn").addEventListener("click", function () {
    Audio.sfx.click();
    returnHomeFromGame();
  });

  $("retryBtn").addEventListener("click", function () {
    Audio.sfx.click();
    actuallyStartRun(lastStartLevel);
  });

  $("reviveBtn").addEventListener("click", function () {
    if (state.revives <= 0) return;
    state.revives -= 1;
    Storage.save(state);
    $("overOverlay").hidden = true;
    setKeepScreenOn(true);
    engine.revive();
    Audio.sfx.level();
    toast("Shield active");
  });

  $("overCertBtn").addEventListener("click", function () {
    if (lastCertTier) openCertModal(lastCertTier);
  });

  $("shareScoreBtn").addEventListener("click", function () {
    var snap = engine.getRunSnapshot();
    shareText(
      "Flap Rush Score",
      "I scored " + snap.score + " (Level " + snap.level + ") in Flap Rush! Best: " + state.best + ". Invite code: " + state.myCode
    );
  });

  $("overHomeBtn").addEventListener("click", function () {
    Audio.sfx.click();
    returnHomeFromGame();
  });

  $("diffSelector").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-diff]");
    if (!btn) return;
    Audio.sfx.click();
    state.difficulty = btn.getAttribute("data-diff");
    Storage.save(state);
    renderLevels();
  });

  $("workshopTabs").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-tab]");
    if (!btn) return;
    Audio.sfx.click();
    var tab = btn.getAttribute("data-tab");
    $("workshopTabs").querySelectorAll(".seg-btn").forEach(function (b) {
      b.classList.toggle("active", b === btn);
    });
    $("skinsTabPanel").hidden = tab !== "skins";
    $("envsTabPanel").hidden = tab !== "envs";
  });

  $("copyCodeBtn").addEventListener("click", function () {
    Audio.sfx.click();
    copyToClipboard(state.myCode, "Code " + state.myCode + " copied");
  });

  $("shareCodeBtn").addEventListener("click", function () {
    Audio.sfx.click();
    shareText(
      "Flap Rush Invite",
      "Play Flap Rush offline — 50 levels, no ads. Enter my invite code " + state.myCode + " to unlock +2 revives and the Violet Storm skin!"
    );
  });

  $("redeemCodeBtn").addEventListener("click", function () {
    var r = Prog.redeemInviteCode(state, $("friendCodeInput").value);
    var msg = $("redeemMsg");
    msg.textContent = r.msg;
    msg.style.color = r.ok ? "var(--lime)" : "var(--danger)";
    if (r.ok) {
      Audio.sfx.level();
      $("friendCodeInput").value = "";
      Storage.save(state);
      renderFriends();
      toast("Invite reward claimed");
    }
  });

  $("pilotNameInput").addEventListener("input", function () {
    state.name = Storage.sanitizeName(this.value);
    Storage.save(state);
  });

  function bindToggle(btnId, key, onChange) {
    $(btnId).addEventListener("click", function () {
      state.settings[key] = !state.settings[key];
      $(btnId).setAttribute("aria-checked", String(state.settings[key]));
      Storage.save(state);
      if (onChange) onChange(state.settings[key]);
      Audio.sfx.click();
    });
  }

  bindToggle("setSoundBtn", "sound", function () { syncSoundIcons(); });
  bindToggle("setMusicBtn", "music", function (on) {
    if (on) Audio.startMusic();
    else Audio.stopMusic();
  });
  bindToggle("setHapticsBtn", "haptics");
  bindToggle("setMotionBtn", "reducedMotion", applyAccessibilityClasses);
  bindToggle("setContrastBtn", "highContrast", applyAccessibilityClasses);

  $("setSfxVol").addEventListener("input", function () {
    state.settings.sfxVolume = Number(this.value) / 100;
    Storage.save(state);
  });

  $("setMusicVol").addEventListener("input", function () {
    state.settings.musicVolume = Number(this.value) / 100;
    Storage.save(state);
  });

  $("replayTutBtn").addEventListener("click", function () {
    Audio.sfx.click();
    state.settings.tutorialSeen = false;
    Storage.save(state);
    toast("Tutorial will show on next run");
  });

  $("resetDataBtn").addEventListener("click", function () {
    if (!resetArmed) {
      resetArmed = true;
      $("resetDataBtn").textContent = "Tap again to confirm reset";
      return;
    }
    state = Storage.createDefaultState(new Date());
    Storage.save(state);
    Audio.setSettings(state.settings);
    Audio.stopMusic();
    applyAccessibilityClasses();
    renderSettings();
    toast("Local progress reset");
  });

  $("certCloseBtn").addEventListener("click", function () {
    $("certModal").hidden = true;
  });

  $("certModal").addEventListener("click", function (e) {
    if (e.target === this) this.hidden = true;
  });

  $("certShareImgBtn").addEventListener("click", function () {
    if (!lastCertTier) return;
    var url = $("certPreviewImg").src;
    var fname = "flap-rush-" + lastCertTier.key + "-certificate.png";
    try {
      if (window.FlapBridge && typeof window.FlapBridge.shareCertificateImage === "function") {
        window.FlapBridge.shareCertificateImage(
          url,
          fname,
          lastCertTier.name + " Certificate",
          "Earned the " + lastCertTier.name + " certificate in Flap Rush (Level " + lastCertTier.level + ")!"
        );
        return;
      }
    } catch (e) {}
    var a = document.createElement("a");
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast("Certificate downloaded");
  });

  /* ---------- Canvas Tap & Keyboard Input ---------- */
  canvas.addEventListener("pointerdown", function (e) {
    if (currentScreen !== "play") return;
    if (!$("pauseOverlay").hidden || !$("overOverlay").hidden || !$("tutorialOverlay").hidden) return;
    e.preventDefault();
    Audio.sfx.unlock();
    engine.flap();
  });

  document.addEventListener("keydown", function (e) {
    if (e.code === "Space" || e.code === "ArrowUp") {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (currentScreen === "play") {
        e.preventDefault();
        if (engine.getMode() === "playing") engine.flap();
        else if (engine.getMode() === "paused") resumeGameplay();
      }
    } else if (e.key === "Escape") {
      if (!$("certModal").hidden) $("certModal").hidden = true;
      else if (currentScreen === "play" && engine.getMode() === "playing") pauseGameplay();
    }
  });

  window.addEventListener("resize", syncCanvasSize);

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (currentScreen === "play" && engine.getMode() === "playing") pauseGameplay();
      Audio.suspendAll();
    } else {
      Audio.resumeIfAllowed();
    }
  });

  /* ---------- Android Native Lifecycle & Back Hooks ---------- */
  window.__onAndroidPause = function () {
    if (currentScreen === "play" && engine.getMode() === "playing") {
      pauseGameplay();
    }
    Audio.suspendAll();
  };

  window.__onAndroidResume = function () {
    Audio.resumeIfAllowed();
  };

  window.__onAndroidBack = function () {
    if (!$("certModal").hidden) {
      $("certModal").hidden = true;
      return true;
    }
    if (currentScreen === "play") {
      if (!$("overOverlay").hidden || !$("tutorialOverlay").hidden) {
        returnHomeFromGame();
        return true;
      }
      if (engine.getMode() === "playing") {
        pauseGameplay();
        return true;
      }
      if (engine.getMode() === "paused") {
        resumeGameplay();
        return true;
      }
    }
    if (currentScreen !== "home") {
      showScreen("home");
      return true;
    }
    return false;
  };

  /* ---------- Boot ---------- */
  applyAccessibilityClasses();
  syncCanvasSize();
  engine.resetToMenu();
  engine.startLoop();
  showScreen("home");
})();
