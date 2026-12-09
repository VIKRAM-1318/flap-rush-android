"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const ASSETS = path.join(ROOT, "app", "src", "main", "assets");

const Data = require(path.join(ASSETS, "js", "game-data.js"));
const Storage = require(path.join(ASSETS, "js", "storage.js"));
const Prog = require(path.join(ASSETS, "js", "progression.js"));
const QR = require(path.join(ASSETS, "js", "qr.js"));
const EngineMod = require(path.join(ASSETS, "js", "engine.js"));

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log("PASS:", name);
  } catch (err) {
    console.error("FAIL:", name);
    console.error(err);
    process.exitCode = 1;
  }
}

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

function makeMockCanvas() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = {
    setTransform: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    ellipse: noop,
    closePath: noop,
    fill: noop,
    stroke: noop,
    fillText: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad
  };
  return {
    width: 0,
    height: 0,
    getContext: () => ctx
  };
}

test("50 levels and 250 pipes campaign structure", () => {
  assert.strictEqual(Data.TOTAL_LEVELS, 50);
  assert.strictEqual(Data.PIPES_PER_LEVEL, 5);
  assert.strictEqual(Data.TOTAL_PIPES, 250);

  let prevSpeed = 0;
  let prevGap = 999;
  for (let lv = 1; lv <= 50; lv++) {
    const cfg = Data.getLevelConfig(lv, "normal");
    assert.strictEqual(cfg.level, lv);
    assert.strictEqual(cfg.pipesRequired, 5);
    assert(cfg.speed > prevSpeed, `Speed should increase at level ${lv}`);
    assert(cfg.gap <= prevGap, `Gap should not widen at level ${lv}`);
    assert(cfg.gap >= 100, `Gap at level ${lv} must stay completable`);
    prevSpeed = cfg.speed;
    prevGap = cfg.gap;
  }

  const easy = Data.getLevelConfig(10, "easy");
  const normal = Data.getLevelConfig(10, "normal");
  const rush = Data.getLevelConfig(10, "rush");
  assert(easy.gap > normal.gap && normal.gap > rush.gap);
  assert(easy.speed < normal.speed && normal.speed < rush.speed);
});

test("Fair obstacle generation prevents impossible jumps across all 50 levels", () => {
  const playableH = 620;
  for (const diff of ["easy", "normal", "rush"]) {
    for (let lv = 1; lv <= 50; lv++) {
      const cfg = Data.getLevelConfig(lv, diff);
      let prevTop = null;
      for (let i = 0; i < 40; i++) {
        const nextTop = EngineMod.computeNextPipeTop(prevTop, playableH, cfg.gap, cfg.maxStepY);
        assert(nextTop >= 40, "Top margin safe");
        assert(nextTop + cfg.gap <= playableH - 40, "Bottom margin safe");
        if (prevTop !== null) {
          assert(Math.abs(nextTop - prevTop) <= cfg.maxStepY + 0.001, "Step delta bounded");
        }
        prevTop = nextTop;
      }
    }
  }
});

test("Required 10+ skins and 6 environments present", () => {
  const requiredSkins = [
    "Neon Blue", "Cyber Pink", "Toxic Green", "Purple Pulse", "Golden Rush",
    "Pixel Ghost", "Electric Orange", "Midnight", "Ice", "Legendary Prism"
  ];
  const skinNames = Data.SKINS.map((s) => s.name);
  requiredSkins.forEach((name) => {
    assert(skinNames.includes(name), `Missing required skin: ${name}`);
  });
  assert(Data.SKINS.length >= 13);

  const requiredEnvs = [
    "Neon City", "Cyber Space", "Sunset", "Midnight", "Synthwave", "Electric Storm"
  ];
  assert.deepStrictEqual(Data.ENVIRONMENTS.map((e) => e.name), requiredEnvs);
});

test("Invite code generation, checksum validation, and redemption", () => {
  const mem = makeMemoryStorage();
  const st = Storage.load(mem);
  assert(Data.validCode(st.myCode));
  assert.strictEqual(Data.validCode("BAD000"), false);

  // Self-code rejected
  assert.strictEqual(Prog.redeemInviteCode(st, st.myCode).ok, false);

  // Valid friend code succeeds once
  let friendCode = Data.genCode();
  while (friendCode === st.myCode) friendCode = Data.genCode();
  const r1 = Prog.redeemInviteCode(st, friendCode);
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(st.revives, 2);
  assert.strictEqual(st.unlockedSkins["violet-storm"], true);
  assert.strictEqual(st.coins, 25);

  // Duplicate claim rejected
  const r2 = Prog.redeemInviteCode(st, friendCode);
  assert.strictEqual(r2.ok, false);
});

test("Storage persistence, corruption resilience, and clock rollback safety", () => {
  const mem = makeMemoryStorage();
  mem.setItem(Storage.SAVE_KEY, "{broken-json");
  const recovered = Storage.load(mem, new Date(2026, 11, 9));
  assert.strictEqual(recovered.best, 0);
  assert.strictEqual(recovered.maxLevel, 1);

  const day1 = new Date(2026, 11, 9, 10, 0, 0);
  const st = Storage.load(mem, day1);
  st.daily.progress.pipes = 999;
  st.daily.progress.bestRunScore = 999;
  st.daily.progress.levels = 99;
  st.daily.progress.bestStreak = 99;
  st.daily.progress.nearMisses = 99;
  st.daily.progress.games = 99;

  const dailyList = Prog.getChallengeStatus(st, day1).dailies;
  const firstId = dailyList[0].def.id;
  const c1 = Prog.claimChallenge(st, "daily", firstId, day1);
  assert.strictEqual(c1.ok, true);
  const coinsAfterClaim = st.coins;

  // Move to next day then roll clock back to day1 -> cannot re-claim same daily!
  const day2 = new Date(2026, 11, 10, 10, 0, 0);
  Storage.rollDates(st, day2);
  Storage.rollDates(st, day1);
  const cDup = Prog.claimChallenge(st, "daily", firstId, day1);
  assert.strictEqual(cDup.ok, false);
  assert.strictEqual(st.coins, coinsAfterClaim);

  Storage.save(st, mem);
  const reloaded = Storage.load(mem, day1);
  assert.strictEqual(reloaded.coins, coinsAfterClaim);
});

test("Coin economy, skin unlocking, certificates, and secret achievements", () => {
  const mem = makeMemoryStorage();
  const now = new Date(2026, 11, 9);
  const st = Storage.load(mem, now);

  Prog.addCoins(st, 100);
  const buyFail = Prog.buyOrEquipSkin(st, "ice"); // costs 165
  assert.strictEqual(buyFail.ok, false);

  const buyOk = Prog.buyOrEquipSkin(st, "cyber-pink"); // costs 40
  assert.strictEqual(buyOk.ok, true);
  assert.strictEqual(st.coins, 60);
  assert.strictEqual(st.skin, "cyber-pink");

  // Complete level 10 & 25 & 50 progression
  for (let lv = 1; lv <= 50; lv++) {
    Prog.recordLevelClear(st, lv, "normal", now);
  }
  assert.strictEqual(st.maxCleared, 50);
  assert(st.certificates.bronze && st.certificates.bronze.id.startsWith("FR-L10-"));
  assert(st.certificates.silver && st.certificates.silver.id.startsWith("FR-L25-"));
  assert(st.certificates.gold && st.certificates.gold.id.startsWith("FR-L50-"));

  // Secret achievements
  const runRes = Prog.recordRunEnd(st, {
    score: 105,
    pipes: 50,
    bestStreak: 28,
    noReviveStreak: 28,
    nearMisses: 6,
    lv10NoDeath: true,
    rushLevelCleared: true,
    durationSec: 90
  }, now);
  assert(st.achievements.secret_lv10_no_death);
  assert(st.achievements.secret_streak_25);
  assert(st.achievements.secret_score_100);
  assert(st.achievements.secret_lv50_master);
  assert(st.unlockedSkins["solar-flare"]);
  assert(st.unlockedSkins["phantom-void"]);
  assert(runRes.isNewBest);

  // Easter egg 7 taps
  for (let i = 0; i < 6; i++) {
    assert.strictEqual(Prog.triggerEasterEggTap(st).unlocked, false);
  }
  assert.strictEqual(Prog.triggerEasterEggTap(st).unlocked, true);
  assert(st.unlockedSkins["chroma-glitch"]);
});

test("Gameplay engine physics, pause/resume, restart, and collision", () => {
  const origRaf = globalThis.requestAnimationFrame;
  const origCancel = globalThis.cancelAnimationFrame;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};

  let gameOvers = 0;
  const engine = EngineMod.createEngine(makeMockCanvas(), {
    onGameOver: () => { gameOvers++; }
  });
  engine.resize(360, 640);
  engine.startRun(1, "normal");
  assert.strictEqual(engine.getMode(), "playing");

  assert.strictEqual(engine.pause(), true);
  assert.strictEqual(engine.getMode(), "paused");
  assert.strictEqual(engine.resume(), true);
  assert.strictEqual(engine.getMode(), "playing");

  // Simulate falling with no taps until floor collision occurs
  for (let i = 0; i < 200 && engine.getMode() === "playing"; i++) {
    engine.stepPhysics(16.7);
  }
  assert.strictEqual(engine.getMode(), "over");
  assert.strictEqual(gameOvers, 1);

  // Revive resumes gameplay
  assert.strictEqual(engine.revive(), true);
  assert.strictEqual(engine.getMode(), "playing");

  // Restart resets cleanly
  engine.startRun(3, "rush");
  const snap = engine.getRunSnapshot();
  assert.strictEqual(snap.level, 3);
  assert.strictEqual(snap.score, 0);
  assert.strictEqual(snap.pipes, 0);

  globalThis.requestAnimationFrame = origRaf;
  globalThis.cancelAnimationFrame = origCancel;
});

test("Security and offline audit checks", () => {
  const manifest = fs.readFileSync(path.join(ROOT, "app", "src", "main", "AndroidManifest.xml"), "utf8");
  assert(!manifest.includes("android.permission.INTERNET"), "Manifest must not declare INTERNET permission");
  assert(manifest.includes('android:allowBackup="false"'), "Manifest must disable backup");

  const mainAct = fs.readFileSync(path.join(ROOT, "app", "src", "main", "java", "com", "vikram", "flaprush", "MainActivity.java"), "utf8");
  assert(mainAct.includes("WebViewAssetLoader"), "MainActivity should use WebViewAssetLoader");
  assert(mainAct.includes("setAllowFileAccess(false)"), "Direct file access should be disabled");
  assert(mainAct.includes("isValidPng"), "MainActivity should validate PNG magic bytes");
  assert(mainAct.includes("ALLOWED_UPI_IDS"), "MainActivity should allowlist UPI IDs");
  assert(mainAct.includes("403"), "shouldInterceptRequest should reject non-asset origins");

  const indexHtml = fs.readFileSync(path.join(ASSETS, "index.html"), "utf8");
  assert(indexHtml.includes("Content-Security-Policy"), "index.html must include strict CSP");

  const assetFiles = [
    path.join(ASSETS, "index.html"),
    path.join(ASSETS, "styles.css"),
    path.join(ASSETS, "js", "game-data.js"),
    path.join(ASSETS, "js", "storage.js"),
    path.join(ASSETS, "js", "audio.js"),
    path.join(ASSETS, "js", "progression.js"),
    path.join(ASSETS, "js", "qr.js"),
    path.join(ASSETS, "js", "engine.js"),
    path.join(ASSETS, "js", "app.js")
  ];
  assetFiles.forEach((f) => {
    const txt = fs.readFileSync(f, "utf8");
    assert(!/https?:\/\//i.test(txt), `External URL found in ${path.basename(f)}`);
  });
});

test("Redeem code cap and claim-map key filtering", () => {
  const mem = makeMemoryStorage();
  const now = new Date(2026, 11, 9);
  const st = Storage.load(mem, now);
  for (let i = 0; i < Data.MAX_REDEEM_CODES; i++) {
    let c = Data.genCode();
    while (c === st.myCode || st.redeemed[c]) c = Data.genCode();
    assert.strictEqual(Prog.redeemInviteCode(st, c).ok, true);
  }
  let extra = Data.genCode();
  while (extra === st.myCode || st.redeemed[extra]) extra = Data.genCode();
  assert.strictEqual(Prog.redeemInviteCode(st, extra).ok, false);

  // Unknown claim keys stripped
  const crafted = JSON.parse(JSON.stringify(st));
  crafted.daily.claimed = { d_score_30: true, evil_key: true };
  crafted.claimedDateHistory["2026-12-09"] = { d_pipes_15: true, bad_key: true };
  const sanitized = Storage.sanitizeState(crafted, now);
  assert.strictEqual(sanitized.daily.claimed.d_score_30, true);
  assert.strictEqual(sanitized.daily.claimed.evil_key, undefined);
  assert.strictEqual(sanitized.claimedDateHistory["2026-12-09"].bad_key, undefined);
});

test("Offline UPI URI builder and ISO QR code encoder", () => {
  const u1 = Data.buildUpiUri("ibl", 0);
  const u2 = Data.buildUpiUri("ybl", 49);
  const uBad = Data.buildUpiUri("attacker@upi", 50);
  assert.strictEqual(u1, "upi://pay?pa=9182861548%40ibl&pn=Flap%20Rush&cu=INR");
  assert.strictEqual(u2, "upi://pay?pa=9182861548-2%40ybl&pn=Flap%20Rush&cu=INR&am=49");
  assert(uBad.startsWith("upi://pay?pa=9182861548%40ibl"), "Disallowed UPI ID must fall back to allowlisted ID");

  const appHtml = fs.readFileSync(path.join(ASSETS, "index.html"), "utf8");
  const docsHtml = fs.readFileSync(path.join(ROOT, "docs", "index.html"), "utf8");
  assert(!appHtml.includes("9182861548"), "Phone number must be hidden from app index.html");
  assert(!docsHtml.includes("9182861548"), "Phone number must be hidden from docs/index.html");

  [u1, u2].forEach((uri) => {
    const qr = QR.encode(uri);
    assert(qr.version >= 1 && qr.version <= 8);
    assert.strictEqual(qr.size, 21 + (qr.version - 1) * 4);
    assert.strictEqual(qr.matrix.length, qr.size);
    // Top-left, top-right, bottom-left finder centers & borders
    assert.strictEqual(qr.matrix[0][0], 1);
    assert.strictEqual(qr.matrix[3][3], 1);
    assert.strictEqual(qr.matrix[1][1], 0);
    assert.strictEqual(qr.matrix[0][qr.size - 1], 1);
    assert.strictEqual(qr.matrix[qr.size - 1][0], 1);
    // Dark module
    assert.strictEqual(qr.matrix[qr.size - 8][8], 1);
    // Timing pattern
    assert.strictEqual(qr.matrix[6][8], 1);
    assert.strictEqual(qr.matrix[6][9], 0);
  });
});

if (process.exitCode) {
  process.exit(process.exitCode);
} else {
  console.log(`\nALL ${passed} TESTS PASSED`);
}
