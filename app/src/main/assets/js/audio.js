(function (root) {
  "use strict";

  var ctx = null;
  var musicTimer = null;
  var musicStep = 0;
  var settingsRef = {
    sound: true,
    music: false,
    sfxVolume: 0.85,
    musicVolume: 0.45,
    haptics: true
  };

  function setSettings(s) {
    if (s) settingsRef = s;
  }

  function getContext() {
    if (!ctx) {
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
      } catch (e) {
        ctx = null;
      }
    }
    if (ctx && ctx.state === "suspended") {
      try {
        ctx.resume();
      } catch (e) {}
    }
    return ctx;
  }

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!settingsRef.sound) return;
    var a = getContext();
    if (!a) return;
    var start = a.currentTime + (delay || 0);
    var v = Math.max(0.001, (vol || 0.05) * (settingsRef.sfxVolume != null ? settingsRef.sfxVolume : 0.85));
    try {
      var osc = a.createOscillator();
      var gain = a.createGain();
      osc.type = type || "triangle";
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), start + dur);
      }
      gain.gain.setValueAtTime(v, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    } catch (e) {}
  }

  function musicNote(freq, dur, type, vol) {
    if (!settingsRef.music) return;
    var a = getContext();
    if (!a || a.state !== "running") return;
    var start = a.currentTime + 0.02;
    var v = Math.max(0.001, vol * (settingsRef.musicVolume != null ? settingsRef.musicVolume : 0.45));
    try {
      var osc = a.createOscillator();
      var gain = a.createGain();
      osc.type = type || "triangle";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(v, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(a.destination);
      osc.start(start);
      osc.stop(start + dur + 0.01);
    } catch (e) {}
  }

  // Synthwave pulse sequence (A minor pentatonic)
  var BASS_SEQ = [110, 110, 130.81, 146.83, 164.81, 146.83, 130.81, 98];
  var LEAD_SEQ = [440, 0, 523.25, 659.25, 587.33, 0, 523.25, 783.99];

  function startMusic() {
    if (!settingsRef.music || musicTimer) return;
    getContext();
    musicTimer = setInterval(function () {
      if (!settingsRef.music) {
        stopMusic();
        return;
      }
      var idx = musicStep % BASS_SEQ.length;
      musicNote(BASS_SEQ[idx], 0.19, "sawtooth", 0.045);
      if (LEAD_SEQ[idx] > 0 && musicStep % 2 === 0) {
        musicNote(LEAD_SEQ[idx], 0.16, "triangle", 0.04);
      }
      musicStep++;
    }, 220);
  }

  function stopMusic() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function suspendAll() {
    stopMusic();
    if (ctx && ctx.state === "running") {
      try {
        ctx.suspend();
      } catch (e) {}
    }
  }

  function resumeIfAllowed() {
    if (ctx && ctx.state === "suspended" && (settingsRef.sound || settingsRef.music)) {
      try {
        ctx.resume();
      } catch (e) {}
    }
    if (settingsRef.music) startMusic();
  }

  function haptic(style) {
    if (!settingsRef.haptics) return;
    try {
      if (root.FlapBridge && typeof root.FlapBridge.haptic === "function") {
        root.FlapBridge.haptic(style || 0);
      } else if (root.navigator && typeof root.navigator.vibrate === "function") {
        root.navigator.vibrate(style === 2 ? 32 : style === 1 ? 18 : 10);
      }
    } catch (e) {}
  }

  var sfx = {
    unlock: function () {
      getContext();
      if (settingsRef.music) startMusic();
    },
    click: function () {
      tone(680, 0.045, "sine", 0.035, 860);
      haptic(0);
    },
    flap: function () {
      tone(460, 0.085, "triangle", 0.055, 820);
      haptic(0);
    },
    pipe: function () {
      tone(880, 0.07, "sine", 0.055);
      tone(1175, 0.09, "sine", 0.05, null, 0.045);
    },
    combo: function (streak) {
      var pitch = Math.min(1560, 740 + streak * 32);
      tone(pitch, 0.08, "triangle", 0.06, pitch * 1.25);
      tone(pitch * 1.25, 0.1, "sine", 0.05, null, 0.05);
      haptic(1);
    },
    nearMiss: function () {
      tone(1046, 0.06, "sawtooth", 0.045, 1568);
      tone(1568, 0.09, "sine", 0.055, null, 0.045);
      haptic(1);
    },
    hit: function () {
      tone(210, 0.28, "sawtooth", 0.09, 52);
      tone(110, 0.22, "square", 0.06, 40, 0.03);
      haptic(2);
    },
    level: function () {
      [587, 740, 880, 1175].forEach(function (f, i) {
        tone(f, 0.11, "triangle", 0.065, null, i * 0.065);
      });
      haptic(1);
    },
    achievement: function () {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach(function (f, i) {
        tone(f, 0.15, "triangle", 0.075, null, i * 0.08);
      });
      haptic(1);
    }
  };

  root.FlapAudio = {
    setSettings: setSettings,
    sfx: sfx,
    haptic: haptic,
    startMusic: startMusic,
    stopMusic: stopMusic,
    suspendAll: suspendAll,
    resumeIfAllowed: resumeIfAllowed
  };
})(typeof window !== "undefined" ? window : globalThis);
