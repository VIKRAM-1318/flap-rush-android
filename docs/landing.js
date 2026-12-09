(function () {
  "use strict";

  var $ = function (id) { return document.getElementById(id); };
  var APK_SHA256 = "D75568D8F3FD218C058EA36557DBE4E8BF39E5D60EC05AB19C3475797A8F84C8";

  var toastTimer = null;
  function toast(msg) {
    var el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2400);
  }

  function copyText(text, okMsg) {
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

  /* ================= LIVE INTERACTIVE PHONE DEMO ================= */
  var DEMO_SKINS = [
    { id: "neon-blue", name: "Neon Blue", body: "#2ee6ff", wing: "#8b5cff" },
    { id: "cyber-pink", name: "Cyber Pink", body: "#ff3ea5", wing: "#2ee6ff" },
    { id: "golden-rush", name: "Golden Rush", body: "#ffd23c", wing: "#ff8c1a" },
    { id: "legendary-prism", name: "Prism", body: "#ff66d9", wing: "#2ee6ff", prism: true }
  ];

  var DEMO_ENVS = [
    { id: "neon-city", name: "Neon City", top: "#0e062c", mid: "#190a42", bot: "#08031c", pipe: "#2ee6ff", fill: "#13476d" },
    { id: "synthwave", name: "Synthwave", top: "#130429", mid: "#360b52", bot: "#120424", pipe: "#ff3ea5", fill: "#4a146e" },
    { id: "electric-storm", name: "Storm", top: "#060b1f", mid: "#13224a", bot: "#070c20", pipe: "#ffd23c", fill: "#183b70" }
  ];

  var curSkin = DEMO_SKINS[0];
  var curEnv = DEMO_ENVS[0];

  var cv = $("demoCanvas");
  var ctx = cv.getContext("2d");
  var W = 320;
  var H = 516;
  var demoMode = "idle"; // idle | play
  var score = 0;
  var best = 0;
  var frame = 0;
  var lastTs = 0;
  var lastPipeTop = null;
  var dlDismissed = false;
  var bird = { x: 96, y: 230, vy: 0, r: 15, rot: 0 };
  var pipes = [];
  var sparks = [];
  var spawnDist = 0;

  function resizeDemo() {
    var r = cv.parentElement.getBoundingClientRect();
    if (!r.width || !r.height) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width;
    H = r.height;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bird.x = W * 0.28;
  }

  function resetDemo() {
    demoMode = "idle";
    score = 0;
    pipes = [];
    sparks = [];
    lastPipeTop = null;
    spawnDist = 20;
    bird = { x: W * 0.28, y: H * 0.44, vy: 0, r: 15, rot: 0 };
    $("demoScore").textContent = "0";
    $("demoLevelPill").textContent = "PREVIEW";
    $("demoPrompt").textContent = "Tap or press Space to play live demo";
    $("demoPrompt").style.display = "";
  }

  function demoFlap() {
    if (demoMode !== "play") {
      demoMode = "play";
      score = 0;
      pipes = [];
      lastPipeTop = null;
      dlDismissed = false;
      $("demoDownloadPop").hidden = true;
      spawnDist = 30;
      bird = { x: W * 0.28, y: H * 0.45, vy: 0, r: 15, rot: 0 };
      $("demoPrompt").style.display = "none";
      $("demoScore").textContent = "0";
    }
    bird.vy = -5.0;
    for (var i = 0; i < 4; i++) {
      sparks.push({ x: bird.x - 10, y: bird.y + 6, vx: -0.9 - Math.random() * 1.2, vy: (Math.random() - 0.5) * 1.6, life: 1, color: curSkin.body });
    }
  }

  function stepDemo(dt) {
    var step = Math.min(32, dt || 16.6667) / 16.6667;
    frame += step;
    var gY = H * 0.93;
    if (demoMode === "play") {
      var lv = Math.min(50, Math.floor(score / 5) + 1);
      $("demoLevelPill").textContent = "LV " + lv;
      var spd = (1.15 + (lv - 1) * 0.025) * step;
      var gap = Math.max(138, 178 - (lv - 1) * 0.8);
      bird.vy = Math.min(6.2, bird.vy + 0.21 * step);
      bird.y += bird.vy * step;
      bird.rot = Math.max(-0.42, Math.min(1.05, bird.vy * 0.11));

      spawnDist -= spd;
      if (spawnDist <= 0) {
        var minTop = 48;
        var maxTop = Math.max(minTop, gY - gap - 48);
        var top;
        if (lastPipeTop == null) {
          top = minTop + (0.25 + Math.random() * 0.5) * (maxTop - minTop);
        } else {
          var low = Math.max(minTop, lastPipeTop - 110);
          var high = Math.min(maxTop, lastPipeTop + 110);
          top = low + Math.random() * (high - low);
        }
        lastPipeTop = top;
        pipes.push({ x: W + 24, top: top, gap: gap, w: 56, passed: false });
        spawnDist = 205;
      }

      for (var i = pipes.length - 1; i >= 0; i--) {
        var p = pipes[i];
        p.x -= spd;
        if (bird.x + bird.r - 3 > p.x && bird.x - bird.r + 3 < p.x + p.w) {
          if (bird.y - bird.r + 3 < p.top || bird.y + bird.r - 3 > p.top + p.gap) {
            resetDemo();
            $("demoPrompt").textContent = "Crashed! Tap to fly again";
            break;
          }
        }
        if (!p.passed && p.x + p.w < bird.x - bird.r) {
          p.passed = true;
          score += 1;
          if (score > best) best = score;
          $("demoScore").textContent = String(score);
          $("demoBestPill").textContent = "BEST " + best;
          if (score >= 10 && !dlDismissed) {
            $("demoDownloadPop").hidden = false;
          }
        }
        if (p.x + p.w < -40) pipes.splice(i, 1);
      }

      if (demoMode === "play" && (bird.y + bird.r > gY || bird.y - bird.r < 0)) {
        resetDemo();
        $("demoPrompt").textContent = "Crashed! Tap to fly again";
      }
    } else {
      bird.y = H * 0.44 + Math.sin(frame * 0.045) * 10;
      bird.rot = Math.sin(frame * 0.045 + 0.5) * 0.08;
    }

    for (var s = sparks.length - 1; s >= 0; s--) {
      sparks[s].x += sparks[s].vx * step;
      sparks[s].y += sparks[s].vy * step;
      sparks[s].life -= 0.032 * step;
      if (sparks[s].life <= 0) sparks.splice(s, 1);
    }
  }

  function drawDemo() {
    var gY = H * 0.93;
    var sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, curEnv.top);
    sky.addColorStop(0.55, curEnv.mid);
    sky.addColorStop(1, curEnv.bot);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Horizon grid
    ctx.fillStyle = curEnv.bot;
    ctx.fillRect(0, gY, W, H - gY);
    ctx.strokeStyle = curEnv.pipe;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gY);
    ctx.lineTo(W, gY);
    ctx.stroke();

    // Pipes
    for (var i = 0; i < pipes.length; i++) {
      var p = pipes[i];
      ctx.fillStyle = curEnv.fill;
      ctx.strokeStyle = curEnv.pipe;
      ctx.lineWidth = 2;
      ctx.fillRect(p.x, 0, p.w, p.top);
      ctx.strokeRect(p.x, -2, p.w, p.top + 2);
      ctx.fillRect(p.x, p.top + p.gap, p.w, gY - (p.top + p.gap));
      ctx.strokeRect(p.x, p.top + p.gap, p.w, gY - (p.top + p.gap));
    }

    // Sparks
    for (var s = 0; s < sparks.length; s++) {
      ctx.globalAlpha = Math.max(0, sparks[s].life);
      ctx.fillStyle = sparks[s].color;
      ctx.beginPath();
      ctx.arc(sparks[s].x, sparks[s].y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Bird
    var bodyCol = curSkin.prism ? ("hsl(" + ((frame * 3) % 360) + ", 95%, 62%)") : curSkin.body;
    var wingCol = curSkin.prism ? ("hsl(" + (((frame * 3) + 140) % 360) + ", 95%, 64%)") : curSkin.wing;

    ctx.save();
    ctx.translate(bird.x, bird.y);
    ctx.rotate(bird.rot);
    ctx.fillStyle = bodyCol;
    ctx.beginPath();
    ctx.arc(0, 0, bird.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = wingCol;
    ctx.beginPath();
    ctx.ellipse(-6, 2, 9, 4.8, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffd23c";
    ctx.beginPath();
    ctx.moveTo(bird.r - 3, -2);
    ctx.lineTo(bird.r + 8, 1.5);
    ctx.lineTo(bird.r - 3, 5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(6, -5, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#12082e";
    ctx.beginPath();
    ctx.arc(7.5, -5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function loopDemo(ts) {
    if (!lastTs) lastTs = ts;
    var dt = ts - lastTs;
    lastTs = ts;
    stepDemo(dt);
    drawDemo();
    requestAnimationFrame(loopDemo);
  }

  $("demoDownloadPop").addEventListener("pointerdown", function (e) {
    e.stopPropagation();
  });

  $("demoDlClose").addEventListener("click", function (e) {
    e.stopPropagation();
    dlDismissed = true;
    $("demoDownloadPop").hidden = true;
  });

  $("phoneStage").addEventListener("pointerdown", function (e) {
    if (e.target.closest("#demoDownloadPop")) return;
    e.preventDefault();
    demoFlap();
  });

  document.addEventListener("keydown", function (e) {
    if (e.code === "Space") {
      var tag = (document.activeElement && document.activeElement.tagName) || "";
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      e.preventDefault();
      demoFlap();
    }
  });

  // Render skin & env pills
  var ctrlBox = $("demoControls");
  DEMO_SKINS.forEach(function (sk, idx) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "mini-pill" + (idx === 0 ? " active" : "");
    b.textContent = sk.name;
    b.addEventListener("click", function () {
      curSkin = sk;
      ctrlBox.querySelectorAll("[data-kind='skin']").forEach(function (el) { el.classList.remove("active"); });
      b.classList.add("active");
    });
    b.setAttribute("data-kind", "skin");
    ctrlBox.appendChild(b);
  });
  DEMO_ENVS.forEach(function (env, idx) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "mini-pill" + (idx === 0 ? " active" : "");
    b.textContent = env.name;
    b.addEventListener("click", function () {
      curEnv = env;
      ctrlBox.querySelectorAll("[data-kind='env']").forEach(function (el) { el.classList.remove("active"); });
      b.classList.add("active");
    });
    b.setAttribute("data-kind", "env");
    ctrlBox.appendChild(b);
  });

  /* ================= APK CHECKSUM ================= */
  $("copyHashBtn").addEventListener("click", function () {
    copyText(APK_SHA256, "SHA-256 checksum copied");
  });

  /* ================= UPI DONATION & QR GENERATOR ================= */
  var UPI_MAP = {
    ibl: { label: "UPI · IBL", vpa: ["918286", "1548", "@ibl"].join("") },
    ybl: { label: "UPI · YBL", vpa: ["918286", "1548-2", "@ybl"].join("") }
  };
  var activeUpiKey = "ibl";
  var activeAmt = 0;

  function buildUpiUri(key, amt) {
    var acc = UPI_MAP[key] || UPI_MAP.ibl;
    var uri = "upi://pay?pa=" + encodeURIComponent(acc.vpa) + "&pn=" + encodeURIComponent("Flap Rush") + "&cu=INR";
    var num = Number(amt);
    if (Number.isFinite(num) && num >= 1 && num <= 100000) {
      uri += "&am=" + (Math.round(num * 100) / 100);
    }
    return uri;
  }

  function renderUpiQr() {
    var acc = UPI_MAP[activeUpiKey] || UPI_MAP.ibl;
    var uri = buildUpiUri(activeUpiKey, activeAmt);
    $("upiMetaText").innerHTML = "Method: <b>" + acc.label + "</b> · Amount: <b>" + (activeAmt > 0 ? ("₹" + activeAmt) : "Any") + "</b>";
    if (window.FlapQR) {
      window.FlapQR.renderToCanvas($("landingQrCanvas"), uri, { sizePx: 220 });
    }
  }

  $("upiOpenLink").addEventListener("click", function (e) {
    e.preventDefault();
    window.location.href = buildUpiUri(activeUpiKey, activeAmt);
  });

  $("upiSelector").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-upi]");
    if (!btn) return;
    var val = btn.getAttribute("data-upi");
    if (Object.prototype.hasOwnProperty.call(UPI_MAP, val)) {
      activeUpiKey = val;
      $("upiSelector").querySelectorAll(".seg-btn").forEach(function (b) { b.classList.toggle("active", b === btn); });
      renderUpiQr();
    }
  });

  $("amtSelector").addEventListener("click", function (e) {
    var btn = e.target.closest("[data-amt]");
    if (!btn) return;
    activeAmt = Math.max(0, Math.floor(Number(btn.getAttribute("data-amt") || 0)));
    $("customAmtInput").value = activeAmt > 0 ? String(activeAmt) : "";
    $("amtSelector").querySelectorAll(".seg-btn").forEach(function (b) { b.classList.toggle("active", b === btn); });
    renderUpiQr();
  });

  $("customAmtInput").addEventListener("input", function () {
    var v = Math.floor(Number(this.value));
    activeAmt = (Number.isFinite(v) && v >= 1 && v <= 100000) ? v : 0;
    $("amtSelector").querySelectorAll(".seg-btn").forEach(function (b) {
      b.classList.toggle("active", Number(b.getAttribute("data-amt")) === activeAmt);
    });
    renderUpiQr();
  });

  $("downloadQrBtn").addEventListener("click", function () {
    var url = $("landingQrCanvas").toDataURL("image/png");
    var a = document.createElement("a");
    a.href = url;
    a.download = "flap-rush-upi-qr.png";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast("QR PNG downloaded");
  });

  window.addEventListener("resize", resizeDemo);
  resizeDemo();
  resetDemo();
  renderUpiQr();
  requestAnimationFrame(loopDemo);
})();
