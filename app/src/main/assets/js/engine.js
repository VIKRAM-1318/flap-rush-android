(function (root) {
  "use strict";

  var Data = root.FlapData || (typeof require !== "undefined" ? require("./game-data.js") : null);

  function computeNextPipeTop(prevTop, playableH, gap, maxStepY, rng) {
    var rand = rng || Math.random;
    var margin = Math.max(40, Math.min(56, playableH * 0.085));
    var minTop = margin;
    var maxTop = Math.max(minTop, playableH - gap - margin);
    if (prevTop == null) {
      return minTop + (0.2 + rand() * 0.6) * (maxTop - minTop);
    }
    var low = Math.max(minTop, prevTop - maxStepY);
    var high = Math.min(maxTop, prevTop + maxStepY);
    if (high < low) {
      low = minTop;
      high = maxTop;
    }
    return low + rand() * (high - low);
  }

  function createEngine(canvas, callbacks) {
    var ctx = canvas.getContext("2d");
    var cb = callbacks || {};

    var W = 360;
    var H = 600;
    var DPR = 1;
    var GROUND_RATIO = 0.94;
    var MAX_PARTICLES = 68;

    var mode = "menu"; // menu | playing | paused | over
    var frame = 0;
    var scrollX = 0;
    var shake = 0;
    var flash = 0;
    var ghostTimer = 0;
    var spawnTimer = 0;
    var lastPipeTop = null;

    var bird = { x: 108, y: 260, vy: 0, r: 16, rot: 0, wing: 0 };
    var pipes = [];
    var particles = [];
    var popups = [];

    var bgStars = [];
    var cityFar = [];
    var cityNear = [];

    var run = {
      startLevel: 1,
      level: 1,
      difficulty: "normal",
      score: 0,
      pipes: 0,
      streak: 0,
      noReviveStreak: 0,
      bestStreak: 0,
      nearMisses: 0,
      usedRevive: false,
      rushLevelCleared: false,
      startTimeMs: 0,
      elapsedPlayMs: 0
    };

    var visualState = {
      skinId: "neon-blue",
      envId: "neon-city",
      reducedMotion: false,
      highContrast: false,
      crownAura: false
    };

    var rafId = null;
    var lastTs = 0;

    function groundY() {
      return H * GROUND_RATIO;
    }

    function initBackground() {
      bgStars = [];
      for (var i = 0; i < 56; i++) {
        bgStars.push({
          x: Math.random(),
          y: Math.random() * 0.82,
          s: Math.random() * 1.6 + 0.5,
          tw: Math.random() * Math.PI * 2
        });
      }
      cityFar = [];
      cityNear = [];
      var x = 0;
      while (x < 1.6) {
        var w = 0.05 + Math.random() * 0.065;
        cityFar.push({ x: x, w: w, h: 0.09 + Math.random() * 0.15 });
        x += w + 0.008;
      }
      x = 0;
      while (x < 1.6) {
        var w2 = 0.07 + Math.random() * 0.085;
        cityNear.push({ x: x, w: w2, h: 0.05 + Math.random() * 0.095 });
        x += w2 + 0.01;
      }
    }

    function resize(width, height) {
      if (!width || !height) return;
      DPR = Math.min(root.devicePixelRatio || 1, 2);
      W = width;
      H = height;
      canvas.width = Math.round(W * DPR);
      canvas.height = Math.round(H * DPR);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      bird.x = Math.round(W * 0.29);
      if (mode === "menu") {
        bird.y = H * 0.44;
      }
    }

    function setVisualState(next) {
      if (!next) return;
      if (next.skinId) visualState.skinId = next.skinId;
      if (next.envId) visualState.envId = next.envId;
      if (typeof next.reducedMotion === "boolean") visualState.reducedMotion = next.reducedMotion;
      if (typeof next.highContrast === "boolean") visualState.highContrast = next.highContrast;
      if (typeof next.crownAura === "boolean") visualState.crownAura = next.crownAura;
    }

    function spawnParticle(x, y, color, size, vx, vy, decay) {
      if (visualState.reducedMotion && particles.length >= 12) return;
      if (particles.length >= MAX_PARTICLES) particles.shift();
      particles.push({
        x: x,
        y: y,
        vx: vx != null ? vx : (Math.random() - 0.5) * 2.2,
        vy: vy != null ? vy : (Math.random() - 0.5) * 2.2 + 0.4,
        life: 1,
        decay: decay || (0.025 + Math.random() * 0.025),
        color: color,
        size: size || 2.3
      });
    }

    function burst(x, y, color, count) {
      var n = visualState.reducedMotion ? Math.min(6, count) : count;
      for (var i = 0; i < n; i++) {
        spawnParticle(
          x,
          y,
          color,
          2 + Math.random() * 3,
          (Math.random() - 0.5) * 6.5,
          (Math.random() - 0.5) * 6.5,
          0.02 + Math.random() * 0.025
        );
      }
    }

    function addPopup(x, y, text, color) {
      if (popups.length > 6) popups.shift();
      popups.push({
        x: x,
        y: y,
        text: text,
        color: color || "#ffffff",
        life: 1
      });
    }

    function resetToMenu() {
      mode = "menu";
      pipes = [];
      particles = [];
      popups = [];
      shake = 0;
      flash = 0;
      ghostTimer = 0;
      lastPipeTop = null;
      bird = { x: Math.round(W * 0.29), y: H * 0.44, vy: 0, r: 16, rot: 0, wing: 0 };
    }

    function startRun(startLevel, difficultyId) {
      var lv = Data.clampLevel(startLevel);
      mode = "playing";
      pipes = [];
      particles = [];
      popups = [];
      shake = 0;
      flash = 0;
      ghostTimer = 0;
      lastPipeTop = null;
      spawnTimer = 35;

      run = {
        startLevel: lv,
        level: lv,
        difficulty: difficultyId || "normal",
        score: 0,
        pipes: 0,
        streak: 0,
        noReviveStreak: 0,
        bestStreak: 0,
        nearMisses: 0,
        usedRevive: false,
        rushLevelCleared: false,
        startTimeMs: Date.now(),
        elapsedPlayMs: 0
      };

      bird = {
        x: Math.round(W * 0.29),
        y: H * 0.45,
        vy: 0,
        r: 16,
        rot: 0,
        wing: 0
      };

      flap(true);
      if (cb.onHudUpdate) cb.onHudUpdate(getRunSnapshot());
    }

    function flap(silent) {
      if (mode !== "playing") return;
      var cfg = Data.getLevelConfig(run.level, run.difficulty);
      bird.vy = cfg.jumpVelocity;
      bird.wing = 1;
      var skin = Data.findSkin(visualState.skinId);
      if (!silent && cb.onFlap) cb.onFlap();
      for (var i = 0; i < 3; i++) {
        spawnParticle(bird.x - 12, bird.y + 8, skin.trail, 1.8);
      }
    }

    function pause() {
      if (mode !== "playing") return false;
      mode = "paused";
      return true;
    }

    function resume() {
      if (mode !== "paused") return false;
      lastTs = 0;
      mode = "playing";
      return true;
    }

    function revive() {
      if (mode !== "over") return false;
      mode = "playing";
      run.usedRevive = true;
      run.streak = 0;
      bird.y = H * 0.45;
      bird.vy = 0;
      bird.rot = 0;
      ghostTimer = 110;
      pipes = pipes.filter(function (p) {
        return p.x > bird.x + 180 || p.x + p.w < bird.x - 60;
      });
      if (cb.onHudUpdate) cb.onHudUpdate(getRunSnapshot());
      return true;
    }

    function getRunSnapshot() {
      var pipesInLevel = run.pipes % Data.PIPES_PER_LEVEL;
      var comboMult = run.streak >= 15 ? 3 : run.streak >= 8 ? 2 : run.streak >= 4 ? 1.5 : 1;
      return {
        mode: mode,
        level: run.level,
        startLevel: run.startLevel,
        difficulty: run.difficulty,
        score: run.score,
        pipes: run.pipes,
        pipesInLevel: pipesInLevel,
        streak: run.streak,
        noReviveStreak: run.noReviveStreak,
        bestStreak: run.bestStreak,
        nearMisses: run.nearMisses,
        comboMult: comboMult,
        usedRevive: run.usedRevive,
        rushLevelCleared: run.rushLevelCleared,
        lv10NoDeath: !run.usedRevive && run.startLevel === 1 && run.level >= 11,
        durationSec: Math.round(run.elapsedPlayMs / 1000)
      };
    }

    function die() {
      if (ghostTimer > 0 || mode !== "playing") return;
      mode = "over";
      if (!visualState.reducedMotion) {
        shake = 13;
        flash = 0.5;
      }
      var skin = Data.findSkin(visualState.skinId);
      burst(bird.x, bird.y, skin.body, 28);
      burst(bird.x, bird.y, "#ffffff", 10);
      if (cb.onGameOver) cb.onGameOver(getRunSnapshot());
    }

    function stepPhysics(dt) {
      var step = Math.min(32, dt) / 16.6667;
      var gY = groundY();

      if (mode === "playing") {
        run.elapsedPlayMs += Math.min(32, dt);
        frame += step;
        scrollX += 0.0016 * step;

        var cfg = Data.getLevelConfig(run.level, run.difficulty);
        var spd = cfg.speed * step;

        bird.vy += cfg.gravity * step;
        if (bird.vy > 11.2) bird.vy = 11.2;
        bird.y += bird.vy * step;
        bird.rot = Math.max(-0.45, Math.min(1.22, bird.vy * 0.088));
        if (bird.wing > 0) bird.wing = Math.max(0, bird.wing - 0.085 * step);
        if (ghostTimer > 0) ghostTimer = Math.max(0, ghostTimer - step);

        spawnTimer -= spd;
        var pipeW = 68;
        if (spawnTimer <= 0) {
          var nextTop = computeNextPipeTop(lastPipeTop, gY, cfg.gap, cfg.maxStepY);
          lastPipeTop = nextTop;
          pipes.push({
            x: W + 28,
            top: nextTop,
            gap: cfg.gap,
            w: pipeW,
            passed: false,
            minClearance: 999
          });
          spawnTimer = cfg.spacing;
        }

        for (var i = pipes.length - 1; i >= 0; i--) {
          var p = pipes[i];
          p.x -= spd;

          var inPipeX = bird.x + bird.r - 3 > p.x && bird.x - bird.r + 3 < p.x + p.w;
          if (inPipeX) {
            var topClear = (bird.y - bird.r + 3) - p.top;
            var botClear = (p.top + p.gap) - (bird.y + bird.r - 3);
            var clearance = Math.min(topClear, botClear);
            if (clearance < p.minClearance) p.minClearance = clearance;
            if (ghostTimer <= 0 && clearance < 0) {
              die();
              break;
            }
          }

          if (!p.passed && p.x + p.w < bird.x - bird.r) {
            p.passed = true;
            run.pipes += 1;
            run.streak += 1;
            if (!run.usedRevive) run.noReviveStreak += 1;
            if (run.streak > run.bestStreak) run.bestStreak = run.streak;

            var comboMult = run.streak >= 15 ? 3 : run.streak >= 8 ? 2 : run.streak >= 4 ? 1.5 : 1;
            var pts = Math.max(1, Math.round(1 * comboMult * cfg.difficulty.scoreMult));
            var isNearMiss = p.minClearance > 0 && p.minClearance <= 15;
            if (isNearMiss) {
              run.nearMisses += 1;
              pts += 2;
              addPopup(bird.x + 12, bird.y - 26, "NEAR MISS +2", "#ffd23c");
              burst(bird.x, bird.y, "#ffd23c", 8);
              if (cb.onNearMiss) cb.onNearMiss(getRunSnapshot());
            } else if (comboMult > 1 && run.streak % 5 === 0) {
              addPopup(bird.x + 10, bird.y - 28, run.streak + "x STREAK", "#2ee6ff");
              if (cb.onCombo) cb.onCombo(run.streak);
            } else {
              addPopup(bird.x + 8, bird.y - 22, "+" + pts, "#b6ff3c");
            }

            run.score += pts;

            // Every 5 pipes from startLevel clears a level
            var prevLevel = run.level;
            var levelsGained = Math.floor(run.pipes / Data.PIPES_PER_LEVEL);
            var targetLevel = Math.min(Data.TOTAL_LEVELS, run.startLevel + levelsGained);
            var clearedNow = (run.pipes % Data.PIPES_PER_LEVEL === 0) && (run.startLevel + levelsGained - 1 <= Data.TOTAL_LEVELS);

            if (clearedNow) {
              var clearedLv = Math.min(Data.TOTAL_LEVELS, run.startLevel + levelsGained - 1);
              if (run.difficulty === "rush") run.rushLevelCleared = true;
              run.level = targetLevel;
              burst(bird.x + 20, bird.y, "#ffd23c", 14);
              if (cb.onLevelClear) cb.onLevelClear(clearedLv, getRunSnapshot());
            } else {
              if (targetLevel > prevLevel) run.level = targetLevel;
              if (cb.onPipePass) cb.onPipePass(getRunSnapshot());
            }

            if (cb.onHudUpdate) cb.onHudUpdate(getRunSnapshot());
          }

          if (p.x + p.w < -40) pipes.splice(i, 1);
        }

        if (mode === "playing") {
          if (Math.floor(frame) % 3 === 0) {
            var skin = Data.findSkin(visualState.skinId);
            spawnParticle(bird.x - bird.r - 2, bird.y + 3, skin.trail, 1.7);
          }

          if (bird.y + bird.r > gY || bird.y - bird.r < 0) {
            if (ghostTimer <= 0) {
              bird.y = Math.max(bird.r, Math.min(bird.y, gY - bird.r));
              die();
            } else {
              bird.y = Math.max(bird.r, Math.min(bird.y, gY - bird.r));
              bird.vy = 0;
            }
          }
        }
      } else if (mode === "menu") {
        frame += step * 0.6;
        scrollX += 0.001 * step;
        bird.y = H * 0.44 + (visualState.reducedMotion ? 0 : Math.sin(frame * 0.045) * 11);
        bird.rot = visualState.reducedMotion ? 0 : Math.sin(frame * 0.045 + 0.6) * 0.09;
      } else if (mode === "over") {
        frame += step * 0.35;
      }

      for (var k = particles.length - 1; k >= 0; k--) {
        var pt = particles[k];
        pt.x += pt.vx * step;
        pt.y += pt.vy * step;
        pt.vy += 0.05 * step;
        pt.life -= pt.decay * step;
        if (pt.life <= 0) particles.splice(k, 1);
      }

      for (var m = popups.length - 1; m >= 0; m--) {
        var pp = popups[m];
        pp.y -= 0.75 * step;
        pp.life -= 0.025 * step;
        if (pp.life <= 0) popups.splice(m, 1);
      }
    }

    function drawCity(layer, baseY, color, par) {
      ctx.fillStyle = color;
      for (var i = 0; i < layer.length; i++) {
        var b = layer[i];
        var bx = ((b.x - (scrollX * par) % 1.6) + 1.6) % 1.6 - 0.3;
        ctx.fillRect(bx * W, baseY - b.h * H, b.w * W, b.h * H);
      }
    }

    function drawPipe(p, env) {
      var x = p.x;
      var w = p.w;
      var by = p.top + p.gap;
      var gY = groundY();
      var hc = visualState.highContrast;

      if (hc) {
        ctx.fillStyle = "#081426";
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3.2;
      } else {
        var grad = ctx.createLinearGradient(x, 0, x + w, 0);
        grad.addColorStop(0, env.pipeFillA);
        grad.addColorStop(0.5, env.pipeFillB);
        grad.addColorStop(1, env.pipeFillA);
        ctx.fillStyle = grad;
        ctx.strokeStyle = env.pipeEdge;
        ctx.lineWidth = 2;
      }

      // Top pipe
      ctx.fillRect(x, -4, w, p.top + 4);
      ctx.strokeRect(x, -4, w, p.top + 4);
      ctx.fillRect(x - 5, p.top - 24, w + 10, 24);
      ctx.strokeRect(x - 5, p.top - 24, w + 10, 24);

      // Bottom pipe
      ctx.fillRect(x, by, w, gY - by + 2);
      ctx.strokeRect(x, by, w, gY - by + 2);
      ctx.fillRect(x - 5, by, w + 10, 24);
      ctx.strokeRect(x - 5, by, w + 10, 24);

      // Crisp inner highlight line
      ctx.strokeStyle = hc ? "#2ee6ff" : env.pipeAccent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.5, 0);
      ctx.lineTo(x + w * 0.5, Math.max(0, p.top - 28));
      ctx.moveTo(x + w * 0.5, by + 28);
      ctx.lineTo(x + w * 0.5, gY);
      ctx.stroke();
    }

    function drawBird() {
      var skin = Data.findSkin(visualState.skinId);
      var blink = ghostTimer > 0 && Math.floor(frame / 5) % 2 === 0;
      var bodyColor = skin.body;
      var wingColor = skin.wing;

      if (skin.id === "legendary-prism" && !visualState.reducedMotion) {
        var hue = Math.floor(frame * 4) % 360;
        bodyColor = "hsl(" + hue + ", 95%, 62%)";
        wingColor = "hsl(" + ((hue + 140) % 360) + ", 95%, 65%)";
      }

      ctx.save();
      ctx.translate(bird.x, bird.y);
      ctx.rotate(bird.rot);
      ctx.globalAlpha = blink ? 0.35 : 1;

      if (visualState.crownAura || skin.id === "golden-rush") {
        ctx.strokeStyle = "rgba(255,210,60,0.45)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, bird.r + 6, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (skin.shape === "pixel") {
        ctx.fillStyle = bodyColor;
        ctx.fillRect(-bird.r, -bird.r, bird.r * 2, bird.r * 2);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.strokeRect(-bird.r, -bird.r, bird.r * 2, bird.r * 2);
        ctx.fillStyle = wingColor;
        ctx.fillRect(-bird.r - 4, -2, 12, 10);
      } else if (skin.shape === "crystal" || skin.shape === "stealth") {
        ctx.fillStyle = bodyColor;
        ctx.beginPath();
        ctx.moveTo(bird.r + 3, 0);
        ctx.lineTo(-4, -bird.r);
        ctx.lineTo(-bird.r - 2, 0);
        ctx.lineTo(-4, bird.r);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else {
        var grad = ctx.createRadialGradient(-5, -6, 3, 0, 0, bird.r + 3);
        grad.addColorStop(0, "#ffffff");
        grad.addColorStop(0.35, bodyColor);
        grad.addColorStop(1, bodyColor);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, bird.r, 0, Math.PI * 2);
        ctx.fill();

        if (visualState.highContrast) {
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      if (skin.shape === "ring") {
        ctx.strokeStyle = wingColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, bird.r + 5, bird.r - 4, -0.35, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Wing
      var wf = Math.sin(frame * 0.58) * (bird.wing > 0 ? 1 : 0.45);
      ctx.fillStyle = wingColor;
      ctx.save();
      ctx.translate(-5, 2);
      ctx.rotate(-0.5 * wf - 0.15);
      ctx.beginPath();
      ctx.ellipse(-5, 0, 9.5, 5, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Beak
      ctx.fillStyle = "#ffd23c";
      ctx.beginPath();
      ctx.moveTo(bird.r - 3, -2);
      ctx.lineTo(bird.r + 9, 1.5);
      ctx.lineTo(bird.r - 3, 5);
      ctx.closePath();
      ctx.fill();

      // Eye / Visor
      if (skin.shape === "visor") {
        ctx.fillStyle = "#080c1a";
        ctx.fillRect(2, -9, 12, 7);
        ctx.fillStyle = wingColor;
        ctx.fillRect(4, -7, 8, 3);
      } else {
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(6.5, -5, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#12082e";
        ctx.beginPath();
        ctx.arc(8, -5, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (skin.shape === "crown") {
        ctx.fillStyle = "#ffd23c";
        ctx.beginPath();
        ctx.moveTo(-7, -bird.r + 2);
        ctx.lineTo(-4, -bird.r - 7);
        ctx.lineTo(0, -bird.r - 2);
        ctx.lineTo(4, -bird.r - 8);
        ctx.lineTo(7, -bird.r + 2);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    }

    function draw() {
      var env = Data.findEnvironment(visualState.envId);
      var gY = groundY();
      var cfg = Data.getLevelConfig(run.level, run.difficulty);

      ctx.save();
      if (shake > 0 && !visualState.reducedMotion) {
        ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        shake *= 0.86;
        if (shake < 0.4) shake = 0;
      }

      // Sky
      if (visualState.highContrast) {
        ctx.fillStyle = "#040610";
        ctx.fillRect(-20, -20, W + 40, H + 40);
      } else {
        var sky = ctx.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, env.skyTop);
        sky.addColorStop(0.55, env.skyMid);
        sky.addColorStop(1, env.skyBot);
        ctx.fillStyle = sky;
        ctx.fillRect(-20, -20, W + 40, H + 40);

        // Celestial body
        var mg = ctx.createRadialGradient(W * 0.78, H * 0.16, 4, W * 0.78, H * 0.16, 84);
        mg.addColorStop(0, env.moon);
        mg.addColorStop(0.3, env.moonGlow);
        mg.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(W * 0.78, H * 0.16, 84, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = env.moon;
        ctx.beginPath();
        ctx.arc(W * 0.78, H * 0.16, 20, 0, Math.PI * 2);
        ctx.fill();

        // Stars
        for (var i = 0; i < bgStars.length; i++) {
          var s = bgStars[i];
          var a = visualState.reducedMotion ? 0.45 : (0.3 + 0.3 * Math.sin(frame * 0.03 + s.tw));
          ctx.fillStyle = "rgba(255,255,255," + Math.max(0.1, a) + ")";
          ctx.beginPath();
          ctx.arc(s.x * W, s.y * H, s.s, 0, Math.PI * 2);
          ctx.fill();
        }

        drawCity(cityFar, gY - 8, env.cityFar, 0.004);
        drawCity(cityNear, gY, env.cityNear, 0.01);
      }

      // Ground & perspective neon grid
      ctx.fillStyle = visualState.highContrast ? "#090d1e" : env.ground;
      ctx.fillRect(-20, gY, W + 40, H - gY + 20);
      ctx.strokeStyle = visualState.highContrast ? "#ffffff" : env.gridLine;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-20, gY);
      ctx.lineTo(W + 20, gY);
      ctx.stroke();

      ctx.strokeStyle = visualState.highContrast ? "rgba(255,255,255,0.35)" : env.gridSub;
      ctx.lineWidth = 1;
      var gridOff = (frame * cfg.speed * 0.85) % 34;
      for (var gx = -gridOff; gx < W + 34; gx += 34) {
        ctx.beginPath();
        ctx.moveTo(gx, gY);
        ctx.lineTo(gx - 10, H);
        ctx.stroke();
      }

      for (var j = 0; j < pipes.length; j++) {
        drawPipe(pipes[j], env);
      }

      for (var k = 0; k < particles.length; k++) {
        var pt = particles[k];
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (mode !== "over" || shake > 0) {
        drawBird();
      }

      for (var pIdx = 0; pIdx < popups.length; pIdx++) {
        var pp = popups[pIdx];
        ctx.globalAlpha = Math.max(0, pp.life);
        ctx.font = "800 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      if (flash > 0 && !visualState.reducedMotion) {
        ctx.fillStyle = "rgba(255,60,90," + flash + ")";
        ctx.fillRect(0, 0, W, H);
        flash *= 0.84;
        if (flash < 0.02) flash = 0;
      }

      if (ghostTimer > 0 && mode === "playing") {
        ctx.fillStyle = "rgba(255,255,255,0.9)";
        ctx.font = "800 12px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("SHIELD ACTIVE", W / 2, H - 12);
      }
    }

    function tick(ts) {
      rafId = root.requestAnimationFrame(tick);
      if (!lastTs) lastTs = ts;
      var dt = ts - lastTs;
      lastTs = ts;
      stepPhysics(dt);
      draw();
    }

    function startLoop() {
      if (rafId != null) return;
      initBackground();
      lastTs = 0;
      rafId = root.requestAnimationFrame(tick);
    }

    function stopLoop() {
      if (rafId != null) {
        root.cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    return {
      resize: resize,
      setVisualState: setVisualState,
      resetToMenu: resetToMenu,
      startRun: startRun,
      flap: flap,
      pause: pause,
      resume: resume,
      revive: revive,
      getMode: function () { return mode; },
      getRunSnapshot: getRunSnapshot,
      startLoop: startLoop,
      stopLoop: stopLoop,
      stepPhysics: stepPhysics
    };
  }

  var api = {
    computeNextPipeTop: computeNextPipeTop,
    createEngine: createEngine
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  } else {
    root.FlapEngine = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
