/* ==========================================================================
   Áudio procedural — efeitos e trilha sintetizados via Web Audio API
   ========================================================================== */
(function () {
  'use strict';

  var ctx = null;
  var master = null;
  var sfxBus = null;
  var musicBus = null;
  var noiseBuf = null;
  var enabled = true;
  var unlocked = false;

  var timer = null;
  var currentTheme = null;
  var pendingTheme = null;
  var step = 0;
  var nextStepTime = 0;
  var ducked = false;

  /* ---------- Utilidades ---------- */
  function midiToFreq(m) { return 440 * Math.pow(2, (m - 69) / 12); }

  function ensure() {
    if (ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
    } catch (e) { return false; }
    master = ctx.createGain();
    master.gain.value = enabled ? 1 : 0;
    master.connect(ctx.destination);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.85;
    sfxBus.connect(master);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.8;
    musicBus.connect(master);

    // ruído branco de 2s
    var len = ctx.sampleRate * 2;
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    var data = noiseBuf.getChannelData(0);
    for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return true;
  }

  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    if (!unlocked) {
      unlocked = true;
      if (pendingTheme) {
        var t = pendingTheme;
        pendingTheme = null;
        startTheme(t);
      }
    }
  }

  function tone(opt) {
    if (!ctx || !enabled) return;
    var t0 = (opt.time || ctx.currentTime) + (opt.delay || 0);
    var osc = ctx.createOscillator();
    var g = ctx.createGain();
    osc.type = opt.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(20, opt.freq), t0);
    if (opt.to) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opt.to), t0 + (opt.sweep || opt.dur));
    }
    var vol = opt.vol == null ? 0.15 : opt.vol;
    var attack = opt.attack == null ? 0.006 : opt.attack;
    var dur = opt.dur || 0.15;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    var node = osc;
    if (opt.lp) {
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(opt.lp, t0);
      if (opt.lpTo) f.frequency.exponentialRampToValueAtTime(Math.max(60, opt.lpTo), t0 + dur);
      node.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(opt.bus || sfxBus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  function noise(opt) {
    if (!ctx || !enabled) return;
    var t0 = (opt.time || ctx.currentTime) + (opt.delay || 0);
    var src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    var f = ctx.createBiquadFilter();
    f.type = opt.filter || 'bandpass';
    f.frequency.setValueAtTime(Math.max(30, opt.freq || 1000), t0);
    if (opt.to) f.frequency.exponentialRampToValueAtTime(Math.max(30, opt.to), t0 + (opt.dur || 0.1));
    f.Q.value = opt.q == null ? 0.8 : opt.q;
    var g = ctx.createGain();
    var vol = opt.vol == null ? 0.15 : opt.vol;
    var dur = opt.dur || 0.12;
    var attack = opt.attack == null ? 0.004 : opt.attack;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(opt.bus || sfxBus);
    src.start(t0, Math.random());
    src.stop(t0 + dur + 0.03);
  }

  /* ---------- Efeitos sonoros ---------- */
  var SFX = {
    click: function () {
      tone({ freq: 640, to: 880, dur: 0.06, type: 'triangle', vol: 0.1 });
    },
    select: function () {
      tone({ freq: 523, dur: 0.09, type: 'triangle', vol: 0.11 });
      tone({ freq: 784, dur: 0.14, type: 'triangle', vol: 0.1, delay: 0.07 });
    },
    deny: function () {
      tone({ freq: 180, to: 120, dur: 0.16, type: 'square', vol: 0.08 });
    },
    swing: function () {
      noise({ freq: 900, to: 2400, q: 1.3, dur: 0.11, vol: 0.16 });
      tone({ freq: 320, to: 180, dur: 0.1, type: 'sawtooth', vol: 0.045, lp: 1200 });
    },
    swing2: function () {
      noise({ freq: 1400, to: 420, q: 1.1, dur: 0.13, vol: 0.17 });
      tone({ freq: 240, to: 140, dur: 0.12, type: 'triangle', vol: 0.06 });
    },
    hit: function () {
      noise({ freq: 1800, to: 500, dur: 0.09, vol: 0.2, filter: 'bandpass' });
      tone({ freq: 190, to: 70, dur: 0.13, type: 'square', vol: 0.13, lp: 900 });
      tone({ freq: 880, to: 620, dur: 0.06, type: 'triangle', vol: 0.08 });
    },
    hitHeavy: function () {
      noise({ freq: 1400, to: 260, dur: 0.18, vol: 0.25 });
      tone({ freq: 150, to: 45, dur: 0.24, type: 'sawtooth', vol: 0.17, lp: 700 });
      tone({ freq: 440, to: 220, dur: 0.1, type: 'square', vol: 0.07 });
    },
    clank: function () {
      tone({ freq: 1250, to: 900, dur: 0.12, type: 'square', vol: 0.07 });
      tone({ freq: 2100, to: 1500, dur: 0.16, type: 'triangle', vol: 0.06 });
      noise({ freq: 3200, dur: 0.05, vol: 0.1 });
    },
    jump: function () {
      tone({ freq: 260, to: 520, dur: 0.14, type: 'triangle', vol: 0.12, attack: 0.008 });
    },
    doubleJump: function () {
      tone({ freq: 420, to: 820, dur: 0.15, type: 'sine', vol: 0.12, attack: 0.008 });
      noise({ freq: 1500, to: 3000, dur: 0.1, vol: 0.06 });
    },
    land: function () {
      noise({ freq: 180, dur: 0.08, vol: 0.12, filter: 'lowpass' });
      tone({ freq: 110, to: 60, dur: 0.08, type: 'sine', vol: 0.1 });
    },
    dash: function () {
      noise({ freq: 500, to: 2200, dur: 0.17, vol: 0.18, filter: 'bandpass', q: 0.9 });
      tone({ freq: 200, to: 90, dur: 0.14, type: 'triangle', vol: 0.07 });
    },
    hurt: function () {
      tone({ freq: 300, to: 80, dur: 0.24, type: 'sawtooth', vol: 0.16, lp: 1000, lpTo: 300 });
      noise({ freq: 900, to: 250, dur: 0.16, vol: 0.15 });
    },
    enemyDie: function () {
      tone({ freq: 330, to: 60, dur: 0.26, type: 'square', vol: 0.1, lp: 1500, lpTo: 300 });
      noise({ freq: 700, to: 180, dur: 0.2, vol: 0.12 });
    },
    coin: function () {
      tone({ freq: 1318, dur: 0.08, type: 'triangle', vol: 0.1 });
      tone({ freq: 1760, dur: 0.16, type: 'triangle', vol: 0.09, delay: 0.055 });
    },
    potion: function () {
      [523, 659, 784, 1047].forEach(function (f, i) {
        tone({ freq: f, dur: 0.16, type: 'sine', vol: 0.1, delay: i * 0.055 });
      });
    },
    checkpoint: function () {
      [392, 523, 659, 784].forEach(function (f, i) {
        tone({ freq: f, dur: 0.7, type: 'triangle', vol: 0.085, delay: i * 0.07, attack: 0.015 });
      });
      noise({ freq: 2400, dur: 0.5, vol: 0.03 });
    },
    gate: function () {
      noise({ freq: 140, dur: 0.45, vol: 0.2, filter: 'lowpass' });
      tone({ freq: 80, to: 38, dur: 0.5, type: 'sawtooth', vol: 0.18, lp: 300 });
    },
    shoot: function () {
      tone({ freq: 780, to: 300, dur: 0.14, type: 'triangle', vol: 0.1 });
      noise({ freq: 1600, to: 600, dur: 0.08, vol: 0.06 });
    },
    fire: function () {
      noise({ freq: 600, to: 250, dur: 0.28, vol: 0.13, filter: 'lowpass' });
    },
    bossRoar: function () {
      tone({ freq: 130, to: 48, dur: 0.75, type: 'sawtooth', vol: 0.2, lp: 700, lpTo: 220, attack: 0.03 });
      tone({ freq: 96, to: 38, dur: 0.8, type: 'square', vol: 0.09, lp: 450, attack: 0.03 });
      noise({ freq: 420, to: 110, dur: 0.65, vol: 0.16, filter: 'lowpass' });
    },
    bossSlam: function () {
      tone({ freq: 105, to: 34, dur: 0.4, type: 'sine', vol: 0.28 });
      noise({ freq: 260, to: 70, dur: 0.32, vol: 0.24, filter: 'lowpass' });
    },
    bossDie: function () {
      noise({ freq: 800, to: 80, dur: 1.1, vol: 0.26, filter: 'lowpass' });
      [220, 185, 147, 110, 73].forEach(function (f, i) {
        tone({ freq: f, to: f * 0.55, dur: 0.5, type: 'sawtooth', vol: 0.11, lp: 900, delay: i * 0.12 });
      });
      [523, 659, 784, 1047].forEach(function (f, i) {
        tone({ freq: f, dur: 1.3, type: 'triangle', vol: 0.08, delay: 0.65 + i * 0.09, attack: 0.02 });
      });
    },
    fury: function () {
      tone({ freq: 170, to: 980, dur: 0.42, type: 'sawtooth', vol: 0.16, lp: 1600, lpTo: 4200, attack: 0.02 });
      noise({ freq: 500, to: 3600, dur: 0.42, vol: 0.2 });
    },
    furyBurst: function () {
      tone({ freq: 95, to: 30, dur: 0.55, type: 'sine', vol: 0.3 });
      noise({ freq: 1700, to: 160, dur: 0.45, vol: 0.28 });
      tone({ freq: 660, to: 220, dur: 0.35, type: 'triangle', vol: 0.1 });
    },
    lever: function () {
      tone({ freq: 180, to: 260, dur: 0.2, type: 'square', vol: 0.08 });
    }
  };

  function sfx(name) {
    if (!ctx || !enabled) return;
    var fn = SFX[name];
    if (fn) {
      try { fn(); } catch (e) { /* silencioso */ }
    }
  }

  /* ---------- Trilha sonora ---------- */
  var MINOR = [0, 2, 3, 5, 7, 8, 10];
  var DORIAN = [0, 2, 3, 5, 7, 9, 10];
  var MAJOR = [0, 2, 4, 5, 7, 9, 11];

  function degMidi(root, scale, deg, offset) {
    var oct = Math.floor(deg / 7);
    var idx = ((deg % 7) + 7) % 7;
    return root + 12 * oct + scale[idx] + (offset || 0);
  }

  function nz(len) {
    var a = [];
    for (var i = 0; i < len; i++) a.push(-1);
    return a;
  }
  function rep(pattern) {
    // repete um padrão de 16 passos para 32
    return pattern.concat(pattern);
  }
  function drum16(pattern) {
    // padrão de 16 fusos (semicolcheias) -> 32 passos de colcheia
    var out = [];
    for (var i = 0; i < 32; i++) out.push(pattern[i % 16] || 0);
    return out;
  }

  var THEMES = {
    title: {
      bpm: 82, root: 50, scale: MINOR, wave: 'pluck', drums: 'soft',
      chords: [0, 5, 2, 6],
      melody: rep([7, -1, 6, -1, 4, -1, 3, -1, 2, -1, 3, 4, 7, -1, -1, -1]),
      bass: rep([0, -1, -1, -1, 0, -1, -1, -1, 5, -1, -1, -1, 5, -1, -1, -1]),
      kick: drum16('x.......x.......'),
      snare: drum16('................'),
      hat: drum16('....x.......x...')
    },
    street: {
      bpm: 100, root: 50, scale: MINOR, wave: 'pluck', drums: 'light',
      chords: [0, 5, 2, 6],
      melody: rep([7, 9, 10, 9, 7, -1, 4, -1, 7, 9, 10, 12, 11, 10, 9, 7, 5, 7, 9, 7, 5, 4, 3, -1, 4, 5, 7, 5, 4, 3, 2, -1]),
      bass: rep([0, -1, -1, 0, -1, -1, 0, -1, 5, -1, -1, 5, -1, -1, 3, -1]),
      kick: drum16('x.....x.x.......'),
      snare: drum16('....x.......x...'),
      hat: drum16('..x...x...x...x.')
    },
    market: {
      bpm: 112, root: 48, scale: DORIAN, wave: 'lute', drums: 'light',
      chords: [0, 6, 3, 4],
      melody: rep([7, -1, 9, 7, 11, 9, 7, 4, 5, -1, 7, 5, 9, 7, 5, -1, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 4, -1, 0, -1]),
      bass: rep([0, -1, 0, -1, -1, 0, -1, -1, 6, -1, 6, -1, -1, 6, -1, -1]),
      kick: drum16('x...x...x...x...'),
      snare: drum16('....x.......x..x'),
      hat: drum16('..x..xx...x..xx.')
    },
    siege: {
      bpm: 118, root: 47, scale: MINOR, wave: 'brass', drums: 'heavy',
      chords: [0, 5, 3, 4],
      melody: rep([7, 7, 9, 10, 12, -1, 10, 9, 7, 9, 10, 12, 14, 12, 10, 9, 8, 9, 10, 9, 7, -1, 5, 4, 5, 7, 9, 7, 5, 4, 3, -1]),
      bass: rep([0, -1, 0, 0, -1, 0, -1, 0, 5, -1, 5, 5, -1, 5, -1, 3]),
      kick: drum16('x...x.x.x...x.x.'),
      snare: drum16('....x.......x...'),
      hat: drum16('x.x.x.x.x.x.x.x.')
    },
    boss: {
      bpm: 146, root: 45, scale: MINOR, wave: 'brass', drums: 'heavy',
      chords: [0, 5, 3, 4],
      melody: rep([14, 12, 10, 12, 14, 15, 14, 12, 10, 9, 10, 12, 10, 9, 7, 9, 12, 12, 10, 9, 7, 9, 10, 12, 14, -1, 15, 14, 12, 10, 9, -1]),
      bass: rep([0, 0, -1, 0, 0, -1, 0, 0, 5, 5, -1, 5, 5, -1, 3, 3]),
      kick: drum16('x..x..x.x..x..x.'),
      snare: drum16('....x.......x...'),
      hat: drum16('x.x.x.x.x.x.x.x.')
    },
    ending: {
      bpm: 80, root: 48, scale: MAJOR, wave: 'flute', drums: 'soft',
      chords: [0, 4, 5, 3],
      melody: rep([7, -1, 9, 11, 12, -1, 11, 9, 7, -1, 5, 7, 4, -1, 2, -1, 4, 5, 7, 9, 11, -1, 9, 7, 9, -1, 7, 5, 4, -1, 0, -1]),
      bass: rep([0, -1, -1, -1, 4, -1, -1, -1, 5, -1, -1, -1, 3, -1, -1, -1]),
      kick: drum16('x.......x.......'),
      snare: drum16('................'),
      hat: drum16('....x.......x...')
    }
  };

  function melodyNote(midi, t, dur, theme) {
    var freq = midiToFreq(midi);
    var wave = theme.wave;
    if (wave === 'flute') {
      tone({ time: t, freq: freq, dur: dur * 1.7, type: 'sine', vol: 0.085, attack: 0.035, bus: musicBus });
      tone({ time: t, freq: freq * 2, dur: dur * 1.2, type: 'triangle', vol: 0.022, attack: 0.04, bus: musicBus });
    } else if (wave === 'brass') {
      tone({ time: t, freq: freq, dur: dur * 1.2, type: 'sawtooth', vol: 0.055, attack: 0.018, lp: 1700, lpTo: 900, bus: musicBus });
      tone({ time: t, freq: freq * 0.5, dur: dur * 1.1, type: 'triangle', vol: 0.035, attack: 0.02, bus: musicBus });
    } else if (wave === 'lute') {
      tone({ time: t, freq: freq, dur: dur * 1.25, type: 'triangle', vol: 0.1, attack: 0.004, bus: musicBus });
      tone({ time: t, freq: freq * 2, dur: dur * 0.55, type: 'sawtooth', vol: 0.022, attack: 0.003, lp: 2400, bus: musicBus });
    } else {
      tone({ time: t, freq: freq, dur: dur * 1.5, type: 'triangle', vol: 0.1, attack: 0.005, bus: musicBus });
      tone({ time: t, freq: freq * 2, dur: dur * 0.5, type: 'sine', vol: 0.025, attack: 0.003, bus: musicBus });
    }
  }

  function padChord(degRoot, t, dur, theme) {
    var notes = [degRoot, degRoot + 2, degRoot + 4, degRoot + 7];
    notes.forEach(function (d, idx) {
      var f = midiToFreq(degMidi(theme.root, theme.scale, d, 0));
      [0.997, 1.003].forEach(function (detune, j) {
        if (!ctx || !enabled) return;
        var osc = ctx.createOscillator();
        osc.type = idx === 3 ? 'sine' : 'triangle';
        osc.frequency.value = f * detune;
        if (idx === 3) osc.frequency.value = f * 0.5;
        var lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 760;
        var g = ctx.createGain();
        var vol = (idx === 3 ? 0.03 : 0.042);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(vol, t + Math.min(0.45, dur * 0.35));
        g.gain.setValueAtTime(vol, t + dur * 0.7);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur * 1.08);
        osc.connect(lp); lp.connect(g); g.connect(musicBus);
        osc.start(t);
        osc.stop(t + dur * 1.12 + 0.05);
      });
    });
  }

  function scheduleStep(theme, s, t) {
    var stepDur = 60 / theme.bpm / 2;
    // melodia
    var m = theme.melody[s];
    if (m >= 0) {
      var mm = degMidi(theme.root, theme.scale, m, 12);
      if (mm - theme.root > 26) mm -= 12;
      melodyNote(mm, t, stepDur, theme);
    }
    // baixo
    var b = theme.bass[s];
    if (b >= 0) {
      var bf = midiToFreq(degMidi(theme.root, theme.scale, b, -12));
      tone({ time: t, freq: bf, dur: stepDur * 1.8, type: 'triangle', vol: 0.15, attack: 0.01, bus: musicBus });
      tone({ time: t, freq: bf * 2, dur: stepDur * 0.9, type: 'square', vol: 0.018, attack: 0.008, lp: 420, bus: musicBus });
    }
    // acorde no início de cada compasso (8 passos)
    if (s % 8 === 0) {
      padChord(theme.chords[(s / 8) % theme.chords.length], t, stepDur * 8, theme);
    }
    // percussão
    var soft = theme.drums === 'soft';
    if (theme.kick[s]) {
      tone({ time: t, freq: soft ? 85 : 120, to: 42, dur: 0.16, type: 'sine', vol: soft ? 0.08 : 0.17, attack: 0.003, bus: musicBus });
    }
    if (theme.snare[s]) {
      noise({ time: t, freq: 1900, dur: 0.09, vol: soft ? 0.02 : 0.075, filter: 'bandpass', q: 0.9, bus: musicBus });
      tone({ time: t, freq: 190, to: 120, dur: 0.07, type: 'triangle', vol: 0.04, bus: musicBus });
    }
    if (theme.hat[s] && theme.drums !== 'soft') {
      noise({ time: t, freq: 6500, dur: 0.035, vol: 0.028, filter: 'highpass', bus: musicBus });
    }
    // marcação extra de "pé" para temas pesados
    if (theme.drums === 'heavy' && s % 4 === 2) {
      noise({ time: t, freq: 300, dur: 0.05, vol: 0.05, filter: 'lowpass', bus: musicBus });
    }
  }

  function scheduleAhead() {
    if (!ctx || !currentTheme || !enabled) return;
    if (ctx.state !== 'running') return;
    var theme = THEMES[currentTheme];
    if (!theme) return;
    var stepDur = 60 / theme.bpm / 2;
    if (nextStepTime < ctx.currentTime - 0.25) nextStepTime = ctx.currentTime + 0.06;
    var guard = 0;
    while (nextStepTime < ctx.currentTime + 0.28 && guard < 8) {
      try { scheduleStep(theme, step, nextStepTime); } catch (e) { /* ignora */ }
      nextStepTime += stepDur;
      step = (step + 1) % 32;
      guard++;
    }
  }

  function stopTheme() {
    if (timer) { clearInterval(timer); timer = null; }
    currentTheme = null;
  }

  function startTheme(name) {
    stopTheme();
    var theme = THEMES[name];
    if (!theme) return;
    currentTheme = name;
    step = 0;
    if (!unlocked || !ctx) {
      pendingTheme = name;
      return;
    }
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    nextStepTime = ctx.currentTime + 0.1;
    timer = setInterval(scheduleAhead, 70);
  }

  var Sound = {
    unlock: unlock,
    sfx: sfx,
    playMusic: function (name) {
      if (!name) { stopTheme(); pendingTheme = null; return; }
      if (currentTheme === name && (timer || pendingTheme === name)) return;
      startTheme(name);
    },
    stopMusic: function () { stopTheme(); pendingTheme = null; },
    setEnabled: function (v) {
      enabled = !!v;
      if (ctx && master) {
        var t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(enabled ? 1 : 0.0001, t, 0.03);
      }
      if (enabled) {
        if (ctx && ctx.state === 'suspended') ctx.resume();
        if (pendingTheme) { var p = pendingTheme; pendingTheme = null; startTheme(p); }
      }
    },
    isEnabled: function () { return enabled; },
    toggle: function () { Sound.setEnabled(!enabled); return enabled; },
    duck: function (v) {
      ducked = !!v;
      if (ctx && musicBus) {
        musicBus.gain.setTargetAtTime(ducked ? 0.22 : 0.8, ctx.currentTime, 0.12);
      }
    },
    current: function () { return currentTheme; }
  };

  window.RAudio = Sound;
  // primeiro gesto do usuário destrava o áudio
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (evt) {
    window.addEventListener(evt, function once() {
      Sound.unlock();
      window.removeEventListener(evt, once);
    }, { passive: true });
  });
})();
