/* ==========================================================================
   RENEGADO — A Lenda da Rua Medieval
   Núcleo do jogo: loop, jogador, física, combate, UI, save e fluxo de telas.
   Depende de: input.js, audio.js, levels.js, art.js, entities.js, bosses.js
   ========================================================================== */
(function () {
  'use strict';

  var VIEW_W = 960, VIEW_H = 540;
  var GRAV = 1900;
  var MOVE_SPEED = 278, ACCEL = 3000, AIR_ACCEL = 2150, FRICTION = 3000;
  var JUMP_V = -655, DOUBLE_JUMP_V = -595, JUMP_CUT = 270, MAX_FALL = 980;
  var MAX_HP = 5, FURY_MAX = 100;
  var FIXED_DT = 1 / 60;
  var SAVE_KEY = 'renegado_rua_medieval_save_v1';
  var SOUND_KEY = 'renegado_rua_medieval_sound_v1';
  var TAU = Math.PI * 2;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec));
    return pad2(Math.floor(sec / 60)) + ':' + pad2(sec % 60);
  }
  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  /* ------------------------------------------------------------------ DOM */
  var dom = {
    shell: $('gameShell'), canvas: $('game'),
    hud: $('hud'), hearts: $('hearts'), furyFill: $('furyFill'), furyHint: $('furyHint'),
    furyRow: document.querySelector('.fury-row'),
    stageIndex: $('stageIndex'), stageName: $('stageName'),
    hudCoins: $('hudCoins'), hudTime: $('hudTime'), btnPause: $('btnPause'),
    comboTag: $('comboTag'), hintBox: $('hintBox'), toast: $('toast'),
    bossBar: $('bossBar'), bossName: $('bossName'), bossPhase: $('bossPhase'),
    bossFill: $('bossFill'), bossGhost: $('bossGhost'),
    titleScreen: $('titleScreen'), btnStart: $('btnStart'), btnContinue: $('btnContinue'),
    btnStages: $('btnStages'), btnHowTo: $('btnHowTo'), btnBestiary: $('btnBestiary'),
    btnTitleSound: $('btnTitleSound'),
    pauseScreen: $('pauseScreen'), btnResume: $('btnResume'), btnRestart: $('btnRestart'),
    btnPauseSound: $('btnPauseSound'), btnPauseMenu: $('btnPauseMenu'),
    deadScreen: $('deadScreen'), deadMsg: $('deadMsg'), btnRetry: $('btnRetry'), btnDeadMenu: $('btnDeadMenu'),
    clearScreen: $('clearScreen'), clearEyebrow: $('clearEyebrow'), clearTitle: $('clearTitle'),
    clearRank: $('clearRank'), clearTime: $('clearTime'), clearCoins: $('clearCoins'),
    clearHits: $('clearHits'), clearDamage: $('clearDamage'), clearLore: $('clearLore'),
    btnNextStage: $('btnNextStage'), btnClearMenu: $('btnClearMenu'),
    endingScreen: $('endingScreen'), endingTitle: $('endingTitle'), endingText: $('endingText'),
    endingStats: $('endingStats'), btnEndingMenu: $('btnEndingMenu'),
    modal: $('modal'), btnModalClose: $('btnModalClose'), modalKicker: $('modalKicker'),
    modalTitle: $('modalTitle'), modalBody: $('modalBody'),
    bossIntro: $('bossIntro'), bossIntroKicker: $('bossIntroKicker'), bossIntroName: $('bossIntroName'),
    bossIntroSub: $('bossIntroSub'),
    touchControls: $('touchControls'), fade: $('fade')
  };
  var ctx = dom.canvas.getContext('2d');
  var SCALE = dom.canvas.width / VIEW_W;
  var isTouch = !!Input.isTouchDevice;
  var SCREEN_IDS = ['titleScreen', 'pauseScreen', 'deadScreen', 'clearScreen', 'endingScreen'];

  /* ------------------------------------------------------------------ SAVE */
  function defaultSave() { return { unlocked: 1, cleared: 0, ranks: {}, bestTimes: {} }; }
  function loadSave() {
    var out = defaultSave();
    try {
      var raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return out;
      var s = JSON.parse(raw);
      out.unlocked = clamp(parseInt(s.unlocked, 10) || 1, 1, RLevels.length);
      out.cleared = clamp(parseInt(s.cleared, 10) || 0, 0, RLevels.length);
      if (s.ranks && typeof s.ranks === 'object') out.ranks = s.ranks;
      if (s.bestTimes && typeof s.bestTimes === 'object') out.bestTimes = s.bestTimes;
    } catch (e) { /* ignora save corrompido */ }
    return out;
  }
  function persistSave() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* modo privado */ }
  }
  var save = loadSave();

  try {
    if (localStorage.getItem(SOUND_KEY) === '0') RAudio.setEnabled(false);
  } catch (e) { /* ignora */ }
  function setSoundUI() {
    var label = 'Som: ' + (RAudio.isEnabled() ? 'ligado' : 'desligado');
    if (dom.btnTitleSound) dom.btnTitleSound.textContent = label;
    if (dom.btnPauseSound) dom.btnPauseSound.textContent = label;
  }
  function toggleSound() {
    var on = RAudio.toggle();
    try { localStorage.setItem(SOUND_KEY, on ? '1' : '0'); } catch (e) { /* ignora */ }
    setSoundUI();
    if (on) RAudio.sfx('click');
  }

  /* ------------------------------------------------------------- PARTÍCULAS */
  function ringFx(x, y, rgb, size, size2, life) {
    game.particles.push({ kind: 'ring', x: x, y: y, vx: 0, vy: 0, life: life || 0.4, maxLife: life || 0.4, size: size, size2: size2, rgb: rgb, grav: 0, drag: 0 });
  }
  function burst(x, y, rgb, n, force, opts) {
    opts = opts || {};
    n = n || 8; force = force || 150;
    var baseA = opts.angle != null ? opts.angle : 0;
    var spread = opts.spread != null ? opts.spread : Math.PI;
    for (var i = 0; i < n; i++) {
      var a = opts.angle != null ? baseA + rnd(-spread, spread) : rnd(0, TAU);
      var sp = rnd(0.3, 1) * force;
      var life = (opts.life || rnd(0.28, 0.6));
      game.particles.push({
        kind: 'dot', x: x + rnd(-3, 3), y: y + rnd(-3, 3),
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (opts.up || 0),
        life: life, maxLife: life, size: rnd(1.8, 4) * (opts.size || 1),
        rgb: rgb, grav: opts.grav != null ? opts.grav : 520, drag: opts.drag != null ? opts.drag : 1.6
      });
    }
    if (game.particles.length > 280) game.particles.splice(0, game.particles.length - 280);
  }
  function updateParticles(dt) {
    var ps = game.particles;
    for (var i = ps.length - 1; i >= 0; i--) {
      var p = ps[i];
      p.life -= dt;
      if (p.life <= 0) { ps.splice(i, 1); continue; }
      if (p.kind === 'ring') continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.vy += (p.grav || 0) * dt;
      var dr = Math.exp(-(p.drag || 0) * dt);
      p.vx *= dr; p.vy *= dr;
    }
  }
  function drawParticles(c) {
    var ps = game.particles;
    if (!ps.length) return;
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i];
      var a = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'ring') {
        var k = 1 - a;
        c.globalAlpha = a * 0.9;
        c.strokeStyle = 'rgb(' + p.rgb + ')';
        c.lineWidth = Math.max(1, 4.5 * a);
        c.beginPath();
        c.arc(p.x, p.y, lerp(p.size, p.size2, 1 - (1 - k) * (1 - k)), 0, TAU);
        c.stroke();
      } else {
        c.globalAlpha = a;
        c.fillStyle = 'rgb(' + p.rgb + ')';
        var s = p.size * (0.35 + 0.65 * a);
        c.fillRect(p.x - s / 2, p.y - s / 2, s, s);
      }
    }
    c.restore();
  }

  /* --------------------------------------------------------------- JOGADOR */
  function createPlayer() {
    return {
      x: 0, y: 0, w: 30, h: 52, vx: 0, vy: 0, facing: 1,
      onGround: true, onOneWay: false, floorY: 470, groundT: 0,
      hp: MAX_HP, maxHp: MAX_HP, fury: 0,
      invuln: 0, hurtTimer: 0, dashTimer: 0, dashCd: 0, dashDir: 1,
      runPhase: 0, dead: false, deadTimer: 0,
      attacking: false, attackTimer: 0, attackDur: 0.22, attackProgress: 0, attackBox: null,
      comboIndex: 0, comboResetT: 0, attackCd: 0, attackBuf: 0, attackHit: null,
      specialTimer: 0, specialApplied: true,
      jumps: 0, coyoteT: 0, jumpBufT: 0, dashBuf: 0, furyBuf: 0, dropT: 0
    };
  }
  var player = createPlayer();

  function newRun() { return { times: {}, coins: 0, damage: 0, deaths: 0, ranks: {}, stageStats: {} }; }

  /* ------------------------------------------------------------------ JOGO */
  var game = {
    state: 'boot', time: 0, artT: 0, stageIndex: 0, level: null,
    camX: 0, shakeAmt: 0, hitstop: 0, deadT: 0, titleT: 0,
    boss: null, enemies: [], projectiles: [], particles: [], uidSeq: 0,
    collected: {}, hintsShown: {}, hintIndex: -1,
    bossTriggered: false, bossDefeated: false, bossIntroT: 0, bossDefeatT: 0, gateClosed: false,
    checkpointIdx: -1, respawn: { x: 90, floorY: 470 }, safe: { x: 0, y: 0, floorY: 470 },
    stats: { coins: 0, damage: 0, hits: 0, time: 0 }, totalCoins: 0,
    combo: 0, comboT: 0, run: newRun(), modalOpen: false, clearRank: null,
    transitionToken: 0, transitionTimer: null, pendingFury: 0
  };
  game.player = player;
  game.sfx = function (name) { if (name) RAudio.sfx(name); };
  game.spawnProjectile = spawnProjectile;
  game.damagePlayer = damagePlayer;
  game.burst = burst;
  game.shake = function (n) { addShake(n); };
  game.onEnemyKilled = onEnemyKilled;
  game.onBossKilled = onBossKilled;
  game.bossPhase = onBossPhase;

  function addShake(n) { game.shakeAmt = Math.max(game.shakeAmt, n); }

  function resetPlayer(centerX, floorY, keepFury) {
    var p = player;
    p.x = centerX - p.w / 2; p.y = floorY - p.h; p.vx = 0; p.vy = 0; p.facing = 1;
    p.onGround = true; p.onOneWay = false; p.floorY = floorY; p.groundT = 0;
    p.hp = MAX_HP; if (!keepFury) p.fury = 0;
    p.invuln = 1.2; p.hurtTimer = 0; p.dashTimer = 0; p.dashCd = 0; p.dashDir = 1;
    p.runPhase = 0; p.dead = false; p.deadTimer = 0;
    p.attacking = false; p.attackTimer = 0; p.attackDur = 0.22; p.attackProgress = 0; p.attackBox = null;
    p.comboIndex = 0; p.comboResetT = 0; p.attackCd = 0; p.attackBuf = 0; p.attackHit = null;
    p.specialTimer = 0; p.specialApplied = true;
    p.jumps = 0; p.coyoteT = 0; p.jumpBufT = 0; p.dashBuf = 0; p.furyBuf = 0; p.dropT = 0;
  }

  function playerHurtRect() {
    var p = player;
    return { x: p.x + 5, y: p.y + 5, w: p.w - 10, h: p.h - 7 };
  }
  function bossRect(b) {
    return { x: b.x + b.w * 0.08, y: b.y + 4, w: b.w * 0.84, h: b.h - 6 };
  }

  /* ---------------------------------------------------------------- CÂMERA */
  function calcCamTarget() {
    var L = game.level;
    if (!L) return 0;
    if (L.boss && game.bossTriggered && !game.bossDefeated) {
      return clamp(L.boss.arenaX, 0, Math.max(0, L.width - VIEW_W));
    }
    var pcx = player.x + player.w / 2;
    var t = pcx + player.facing * 44 - VIEW_W * 0.44;
    return clamp(t, 0, Math.max(0, L.width - VIEW_W));
  }
  function snapCamera() {
    game.camX = calcCamTarget();
  }
  function updateCamera(dt) {
    if (!game.level) return;
    var target = calcCamTarget();
    var locked = !!(game.level.boss && game.bossTriggered && !game.bossDefeated);
    var k = 1 - Math.exp(-(locked ? 9 : 6.5) * dt);
    game.camX += (target - game.camX) * k;
    if (Math.abs(target - game.camX) < 0.15) game.camX = target;
    game.camX = clamp(game.camX, 0, Math.max(0, game.level.width - VIEW_W));
    if (game.shakeAmt > 0.05) game.shakeAmt *= Math.exp(-8.5 * dt); else game.shakeAmt = 0;
  }

  /* -------------------------------------------------------------------- HUD */
  var hudCache = { hp: -1, fury: -1, coins: -1, time: -1, combo: -1, comboOn: null };
  var bossCache = { hp: -1, enr: null, phase: null };
  var toastTimer = null, toastHideTimer = null;

  function buildHearts() {
    if (!dom.hearts) return;
    dom.hearts.innerHTML = '';
    for (var i = 0; i < MAX_HP; i++) {
      var s = document.createElement('span');
      s.className = 'heart';
      dom.hearts.appendChild(s);
    }
  }
  function syncHearts(force) {
    var p = player;
    if (!force && hudCache.hp === p.hp) return;
    var prev = hudCache.hp;
    var kids = dom.hearts.children;
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      el.classList.remove('is-lost', 'is-gain');
      el.classList.toggle('is-empty', i >= p.hp);
      if (!force && prev >= 0) {
        if (p.hp < prev && i === p.hp) { void el.offsetWidth; el.classList.add('is-lost'); }
        if (p.hp > prev && i === p.hp - 1) { void el.offsetWidth; el.classList.add('is-gain'); }
      }
    }
    hudCache.hp = p.hp;
  }
  function updateHUD(force) {
    if (!game.level) return;
    var p = player;
    syncHearts(force);
    var f = Math.round(clamp(p.fury, 0, FURY_MAX));
    if (force || hudCache.fury !== f) {
      dom.furyFill.style.width = f + '%';
      dom.furyRow.classList.toggle('is-full', p.fury >= FURY_MAX);
      dom.furyHint.textContent = isTouch ? 'FÚRIA' : 'L';
      hudCache.fury = f;
    }
    if (force || hudCache.coins !== game.stats.coins) {
      dom.hudCoins.textContent = String(game.stats.coins);
      hudCache.coins = game.stats.coins;
    }
    var t = Math.floor(game.stats.time);
    if (force || hudCache.time !== t) {
      dom.hudTime.textContent = fmtTime(t);
      hudCache.time = t;
    }
    var showCombo = game.combo >= 2 && game.comboT > 0 && game.state === 'playing';
    if (force || hudCache.combo !== game.combo || hudCache.comboOn !== showCombo) {
      dom.comboTag.classList.toggle('is-on', showCombo);
      if (showCombo) dom.comboTag.textContent = 'COMBO \u00d7' + game.combo;
      hudCache.combo = game.combo;
      hudCache.comboOn = showCombo;
    }
  }
  function resetBossCache() { bossCache.hp = -1; bossCache.enr = null; bossCache.phase = null; }
  function syncBossBar(force) {
    var b = game.boss;
    if (!b) return;
    if (force || bossCache.hp !== b.hp) {
      var pct = clamp(b.hp / b.maxHp * 100, 0, 100).toFixed(2) + '%';
      dom.bossFill.style.width = pct;
      dom.bossGhost.style.width = pct;
      bossCache.hp = b.hp;
    }
    if (force || bossCache.enr !== (b.phase >= 2)) {
      dom.bossBar.classList.toggle('is-enraged', b.phase >= 2);
      bossCache.enr = b.phase >= 2;
    }
    var lbl = phaseLabel(b, b.phase);
    if (force || bossCache.phase !== lbl) {
      dom.bossPhase.textContent = lbl;
      bossCache.phase = lbl;
    }
  }
  function phaseLabel(boss, phase) {
    if (!boss) return '';
    if (boss.type === 'cavaleiro') {
      return phase >= 3 ? 'Fase III \u00b7 F\u00faria do Rei' : (phase === 2 ? 'Fase II \u00b7 L\u00e2minas Espectrais' : 'Fase I \u00b7 A\u00e7o da Coroa');
    }
    return phase >= 2 ? 'Enfurecido' : 'Fase I';
  }

  /* --------------------------------------------------------- AVISOS E MODAIS */
  function showToast(html, dur) {
    if (!dom.toast) return;
    dom.toast.innerHTML = html;
    dom.toast.classList.remove('is-hidden');
    void dom.toast.offsetWidth;
    dom.toast.classList.add('is-on');
    clearTimeout(toastTimer); clearTimeout(toastHideTimer);
    toastTimer = setTimeout(function () {
      dom.toast.classList.remove('is-on');
      toastHideTimer = setTimeout(function () { dom.toast.classList.add('is-hidden'); }, 300);
    }, (dur || 2.0) * 1000);
  }
  function hideToast() {
    clearTimeout(toastTimer); clearTimeout(toastHideTimer);
    if (dom.toast) { dom.toast.classList.remove('is-on'); dom.toast.classList.add('is-hidden'); }
  }
  function hideAllScreens() {
    for (var i = 0; i < SCREEN_IDS.length; i++) dom[SCREEN_IDS[i]].classList.add('is-hidden');
  }
  function showOnlyScreen(el) {
    hideAllScreens();
    el.classList.remove('is-hidden');
    void el.offsetWidth;
  }
  function openModal(kicker, title, html) {
    dom.modalKicker.textContent = kicker;
    dom.modalTitle.textContent = title;
    dom.modalBody.innerHTML = html;
    dom.modalBody.scrollTop = 0;
    dom.modal.classList.remove('is-hidden');
    game.modalOpen = true;
    RAudio.duck(true);
    RAudio.sfx('select');
  }
  function closeModal(silent) {
    if (!game.modalOpen && dom.modal.classList.contains('is-hidden')) return;
    dom.modal.classList.add('is-hidden');
    dom.modalBody.innerHTML = '';
    game.modalOpen = false;
    RAudio.duck(false);
    if (!silent) RAudio.sfx('click');
  }

  /* ------------------------------------------------------- JOGADOR: AÇÕES */
  function addFury(n) {
    var p = player;
    if (p.dead || !n) return;
    var was = p.fury;
    p.fury = clamp(p.fury + n, 0, FURY_MAX);
    if (p.fury >= FURY_MAX && was < FURY_MAX) {
      RAudio.sfx('lever');
      showToast('<b>F\u00daRIA CHEIA!</b> ' + (isTouch ? 'Toque em F\u00daRIA' : 'Pressione L') + ' para o Golpe do Renegado', 2.0);
      var cx = p.x + p.w / 2, cy = p.y + p.h / 2;
      ringFx(cx, cy, '255,200,90', 10, 62, 0.4);
    }
  }

  function tryDash(dir) {
    var p = player;
    if (p.dashCd > 0 || p.dashTimer > 0 || p.specialTimer > 0) return false;
    p.dashDir = dir !== 0 ? dir : p.facing;
    if (dir !== 0) p.facing = dir;
    p.dashTimer = 0.2; p.dashCd = 0.5;
    p.attacking = false; p.attackProgress = 0; p.attackBox = null; p.attackHit = null;
    p.invuln = Math.max(p.invuln, 0.28); p.dropT = 0;
    RAudio.sfx('dash');
    var cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    burst(cx, cy, '170,190,255', 7, 120, { angle: p.dashDir > 0 ? Math.PI : 0, spread: 0.7, size: 0.9 });
    ringFx(cx, cy, '160,190,255', 8, 30, 0.24);
    return true;
  }

  function tryFury() {
    var p = player;
    if (p.fury < FURY_MAX || p.specialTimer > 0 || p.dead) return false;
    p.fury = 0; p.specialTimer = 0.5; p.specialApplied = false;
    p.attacking = false; p.attackProgress = 0; p.attackBox = null; p.attackBuf = 0;
    p.invuln = Math.max(p.invuln, 1.0);
    p.vx *= 0.3;
    RAudio.sfx('fury');
    addShake(10);
    var cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    ringFx(cx, cy, '255,190,90', 14, 140, 0.45);
    ringFx(cx, cy, '255,110,60', 6, 90, 0.35);
    burst(cx, cy, '255,200,90', 18, 240, { size: 1.2 });
    showToast('GOLPE DO RENEGADO!', 1.1);
    return true;
  }

  function startAttack() {
    var p = player;
    p.comboIndex = p.comboResetT > 0 ? (1 - p.comboIndex) : 0;
    var fin = p.comboIndex === 1;
    p.attacking = true; p.attackTimer = 0; p.attackProgress = 0;
    p.attackDur = fin ? 0.3 : 0.22;
    p.attackCd = p.attackDur * 0.55;
    p.attackHit = {}; p.attackBuf = 0;
    if (p.onGround) p.vx *= 0.35;
    RAudio.sfx(fin ? 'swing2' : 'swing');
  }

  function updatePlayer(dt) {
    var p = player, L = game.level;
    if (p.dead) { p.deadTimer += dt; return; }
    if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);
    if (p.hurtTimer > 0) p.hurtTimer = Math.max(0, p.hurtTimer - dt);
    if (p.dashCd > 0) p.dashCd = Math.max(0, p.dashCd - dt);
    if (p.attackCd > 0) p.attackCd = Math.max(0, p.attackCd - dt);
    if (p.attackBuf > 0) p.attackBuf = Math.max(0, p.attackBuf - dt);
    if (p.dashBuf > 0) p.dashBuf = Math.max(0, p.dashBuf - dt);
    if (p.furyBuf > 0) p.furyBuf = Math.max(0, p.furyBuf - dt);
    if (p.jumpBufT > 0) p.jumpBufT = Math.max(0, p.jumpBufT - dt);
    if (p.dropT > 0) p.dropT = Math.max(0, p.dropT - dt);
    if (p.comboResetT > 0) {
      p.comboResetT = Math.max(0, p.comboResetT - dt);
      if (p.comboResetT === 0 && !p.attacking) p.comboIndex = 0;
    }
    if (p.specialTimer > 0) {
      p.specialTimer = Math.max(0, p.specialTimer - dt);
      if (!p.specialApplied && p.specialTimer <= 0.36) { p.specialApplied = true; applyFuryBlast(); }
    }

    var left = Input.held('left'), right = Input.held('right'), down = Input.held('down');
    var dir = (right ? 1 : 0) - (left ? 1 : 0);
    if (p.dashBuf > 0 && tryDash(dir)) p.dashBuf = 0;
    if (p.furyBuf > 0 && tryFury()) p.furyBuf = 0;

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDir * 590; p.vy = 0;
      if (p.dashTimer <= 0) { p.dashTimer = 0; p.vx = p.dashDir * MOVE_SPEED * 0.55; }
      if (Math.random() < dt * 42) {
        burst(p.x + p.w / 2 - p.dashDir * 10, rnd(p.y + 8, p.y + p.h - 6), '180,200,255', 1, 20, { life: 0.22, grav: 0, size: 0.8 });
      }
    } else if (dir !== 0) {
      if (!p.attacking) p.facing = dir;
      var maxSp = MOVE_SPEED * (p.attacking && p.onGround ? 0.5 : 1) * (p.specialTimer > 0 ? 0.5 : 1);
      var targetVx = dir * maxSp;
      var acc = (p.onGround ? ACCEL : AIR_ACCEL) * dt;
      if (p.vx < targetVx) p.vx = Math.min(targetVx, p.vx + acc);
      else if (p.vx > targetVx) p.vx = Math.max(targetVx, p.vx - acc);
    } else {
      var fr = (p.onGround ? FRICTION : FRICTION * 0.22) * dt;
      if (p.vx > 0) p.vx = Math.max(0, p.vx - fr);
      else if (p.vx < 0) p.vx = Math.min(0, p.vx + fr);
    }

    // pulo, coyote time e salto duplo
    if (p.onGround) p.coyoteT = 0.1;
    else if (p.coyoteT > 0) {
      p.coyoteT = Math.max(0, p.coyoteT - dt);
      if (p.coyoteT === 0 && p.jumps === 0) p.jumps = 1;
    }
    if (p.jumpBufT > 0 && p.dashTimer <= 0) {
      if (p.onGround && down && p.onOneWay) {
        p.dropT = 0.24; p.onGround = false; p.onOneWay = false; p.groundT = 0;
        p.y += 4; p.vy = 80; p.jumpBufT = 0; p.coyoteT = 0; p.jumps = 1;
      } else if (p.onGround || p.coyoteT > 0) {
        p.vy = JUMP_V; p.onGround = false; p.onOneWay = false; p.groundT = 0;
        p.coyoteT = 0; p.jumpBufT = 0; p.jumps = 1;
        RAudio.sfx('jump');
        burst(p.x + p.w / 2, p.y + p.h, '200,190,215', 6, 80, { angle: -Math.PI / 2, spread: 1.15, grav: 160, up: 26 });
      } else if (p.jumps < 2) {
        p.vy = DOUBLE_JUMP_V; p.jumps = 2; p.jumpBufT = 0;
        RAudio.sfx('doubleJump');
        var jx = p.x + p.w / 2, jy = p.y + p.h - 6;
        ringFx(jx, jy, '255,210,140', 9, 34, 0.3);
        burst(jx, jy, '255,220,160', 6, 90, { angle: Math.PI / 2, spread: 1.2, grav: 200 });
      }
    }
    if (!Input.held('jump') && p.vy < -JUMP_CUT && p.dashTimer <= 0) p.vy = -JUMP_CUT;

    if (p.dashTimer > 0) p.vy = 0;
    else p.vy = Math.min(MAX_FALL, p.vy + GRAV * dt);

    // movimento horizontal + limites + sólidos
    var wasGround = p.onGround, prevBottom = p.y + p.h;
    p.x += p.vx * dt;
    var minX = 0, maxX = L.width - p.w;
    if (L.boss && game.bossTriggered) {
      minX = Math.max(minX, L.boss.arenaX + 12);
      maxX = Math.min(maxX, L.boss.arenaRight - 12 - p.w);
    }
    if (p.x < minX) { p.x = minX; if (p.vx < 0) p.vx = 0; }
    if (p.x > maxX) { p.x = maxX; if (p.vx > 0) p.vx = 0; }
    for (var i = 0; i < L.platforms.length; i++) {
      var sp = L.platforms[i];
      if (sp.type === 'street' || sp.oneWay || sp.type === 'wood' || sp.type === 'awning' || sp.type === 'stone') continue;
      if (p.x + p.w > sp.x && p.x < sp.x + sp.w && p.y + p.h > sp.y + 6 && p.y < sp.y + sp.h) {
        if (p.x + p.w / 2 < sp.x + sp.w / 2) p.x = sp.x - p.w;
        else p.x = sp.x + sp.w;
        p.vx = 0;
      }
    }

    // movimento vertical + pouso
    p.y += p.vy * dt;
    var landed = null;
    if (p.vy >= 0) {
      var newBottom = p.y + p.h;
      for (i = 0; i < L.platforms.length; i++) {
        var pl = L.platforms[i];
        var isGround = pl.type === 'street';
        var oneWay = !isGround && (pl.oneWay || pl.type === 'wood' || pl.type === 'awning' || pl.type === 'stone');
        if (oneWay && p.dropT > 0) continue;
        if (isGround) {
          if (p.x + p.w - 8 <= pl.x || p.x + 8 >= pl.x + pl.w) continue;
        } else {
          if (p.x + p.w - 3 <= pl.x || p.x + 3 >= pl.x + pl.w) continue;
        }
        if (prevBottom <= pl.y + 1.6 && newBottom >= pl.y) {
          if (!landed || pl.y < landed.y) landed = pl;
        }
      }
    }
    if (landed) {
      var impact = p.vy;
      p.y = landed.y - p.h; p.vy = 0;
      if (!wasGround) {
        if (impact > 500) RAudio.sfx('land');
        burst(p.x + p.w / 2, landed.y - 2, '195,185,210', 5, 65, { angle: -Math.PI / 2, spread: 1.25, grav: 150, up: 18, size: 0.85 });
      }
      p.onGround = true; p.floorY = landed.y;
      p.onOneWay = landed.type !== 'street' && landed.type !== 'crate' && landed.type !== 'barrel';
      p.jumps = 0; p.dropT = 0;
      p.groundT += dt;
      if (p.groundT > 0.08 && p.floorY >= 460) {
        var overHazard = false;
        var hzs = L.hazards || [];
        for (var hi = 0; hi < hzs.length; hi++) {
          if (p.x + p.w > hzs[hi].x - 18 && p.x < hzs[hi].x + hzs[hi].w + 18) { overHazard = true; break; }
        }
        if (!overHazard) game.safe = { x: p.x, y: p.y, floorY: p.floorY };
      }
    } else {
      p.onGround = false; p.groundT = 0;
    }
    if (p.onGround && Math.abs(p.vx) > 26) p.runPhase += Math.abs(p.vx) * dt * 0.085;

    // ataque corpo a corpo
    if (!p.attacking && p.attackBuf > 0 && p.attackCd <= 0 && p.dashTimer <= 0 && p.specialTimer <= 0) startAttack();
    if (p.attacking && p.dashTimer <= 0) {
      p.attackTimer += dt;
      p.attackProgress = clamp(p.attackTimer / p.attackDur, 0, 1);
      if (p.attackProgress >= 0.1 && p.attackProgress <= 0.8) swordHits();
      if (p.attackTimer >= p.attackDur) {
        p.attacking = false; p.attackTimer = 0; p.attackProgress = 0; p.attackBox = null; p.attackHit = null;
        p.comboResetT = 0.42;
      }
    } else if (!p.attacking) {
      p.attackBox = null;
    }

    // queda em bueiro
    if (p.y > 560) pitFall();
  }

  /* --------------------------------------------------------------- COMBATE */
  function swordBox() {
    var p = player, fin = p.comboIndex === 1;
    var reach = fin ? 92 : 78, hh = fin ? 68 : 56;
    var cy = p.y + p.h * 0.48;
    return {
      x: p.facing > 0 ? p.x + p.w * 0.5 : p.x + p.w * 0.5 - reach,
      y: cy - hh / 2, w: reach, h: hh
    };
  }
  function registerHit() {
    game.combo = game.comboT > 0 ? game.combo + 1 : 1;
    game.comboT = 3.2;
  }
  function hitSparks(x, y, rgb, big) {
    burst(x, y, rgb, big ? 13 : 8, big ? 270 : 195, { size: big ? 1.15 : 0.9, life: rnd(0.2, 0.4), grav: 260, drag: 2.2 });
    ringFx(x, y, rgb, big ? 10 : 7, big ? 46 : 34, 0.26);
  }

  function swordHits() {
    var p = player;
    if (!p.attacking || p.dashTimer > 0) return;
    if (!p.attackBox) p.attackBox = swordBox();
    var box = p.attackBox, fin = p.comboIndex === 1;
    var dmg = fin ? 22 : 14, dirX = p.facing;
    if (!p.attackHit) p.attackHit = {};
    var hit = p.attackHit, landedAny = false;

    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (e.dead) continue;
      var key = 'e' + e.uid;
      if (hit[key]) continue;
      if (aabb(box, { x: e.x + 3, y: e.y + 3, w: e.w - 6, h: e.h - 5 })) {
        hit[key] = true;
        var ecx = e.x + e.w / 2, ecy = e.y + e.h * 0.45;
        var killed = REntities.hit(e, dmg, dirX, game);
        game.stats.hits++; registerHit(); addFury(fin ? 9 : 6);
        hitSparks(ecx, ecy, killed ? '255,205,130' : '255,235,180', fin || killed);
        if (!killed) RAudio.sfx(fin ? 'hitHeavy' : 'hit');
        landedAny = true;
        game.hitstop = Math.max(game.hitstop, fin ? 0.05 : 0.032);
      }
    }

    var b = game.boss;
    if (b && b.active && !b.dead && !hit.b && aabb(box, bossRect(b))) {
      hit.b = true;
      var bcx = b.x + b.w / 2, bcy = b.y + b.h * 0.45;
      var res = RBosses.hit(b, dmg, dirX, game);
      if (res === 'immune') {
        RAudio.sfx('clank');
        burst(bcx + dirX * b.w * 0.28, bcy, '190,215,255', 9, 190, { size: 0.9 });
        ringFx(bcx + dirX * b.w * 0.28, bcy, '170,210,255', 8, 40, 0.25);
      } else {
        game.stats.hits++; registerHit(); addFury(fin ? 9 : 6);
        hitSparks(bcx + dirX * b.w * 0.24, bcy, '255,228,165', fin || res === 'killed');
        if (res !== 'killed') RAudio.sfx(fin ? 'hitHeavy' : 'hit');
        game.hitstop = Math.max(game.hitstop, fin ? 0.05 : 0.032);
        landedAny = true;
      }
    }

    // corta projéteis inimigos que podem ser aparados
    for (var j = game.projectiles.length - 1; j >= 0; j--) {
      var pr = game.projectiles[j];
      if (!pr.cutable) continue;
      var pk = 'p' + pr._uid;
      if (hit[pk]) continue;
      var pb = { x: pr.x - 6, y: pr.y - 6, w: pr.w + 12, h: pr.h + 12 };
      if (aabb(box, pb)) {
        hit[pk] = true;
        var pcx = pr.x + pr.w / 2, pcy = pr.y + pr.h / 2;
        var col = pr.kind === 'greenFire' ? '140,250,160' : '185,220,255';
        game.projectiles.splice(j, 1);
        addFury(4);
        hitSparks(pcx, pcy, col, false);
        ringFx(pcx, pcy, col, 6, 36, 0.28);
        RAudio.sfx('clank');
        landedAny = true;
        game.hitstop = Math.max(game.hitstop, 0.028);
      }
    }
    if (landedAny && fin) addShake(3);
  }

  function applyFuryBlast() {
    var p = player, cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    var radius = 188;
    RAudio.sfx('furyBurst');
    addShake(15);
    game.hitstop = Math.max(game.hitstop, 0.07);
    ringFx(cx, cy, '255,200,100', 18, 195, 0.5);
    ringFx(cx, cy, '255,100,60', 10, 132, 0.38);
    burst(cx, cy, '255,210,120', 28, 330, { size: 1.25, life: 0.55 });

    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (e.dead) continue;
      var ex = e.x + e.w / 2, ey = e.y + e.h / 2;
      var rad = radius + Math.max(e.w, e.h) * 0.35;
      if (Math.hypot(ex - cx, ey - cy) <= rad) {
        var killed = REntities.hit(e, 48, ex >= cx ? 1 : -1, game);
        game.stats.hits++; registerHit();
        hitSparks(ex, ey, killed ? '255,205,130' : '255,235,180', true);
      }
    }
    var b = game.boss;
    if (b && b.active && !b.dead) {
      var bx = b.x + b.w / 2, by = b.y + b.h / 2;
      if (Math.hypot(bx - cx, by - cy) <= radius + b.w * 0.45) {
        var res = RBosses.hit(b, 52, bx >= cx ? 1 : -1, game);
        if (res === 'immune') {
          RAudio.sfx('clank');
          burst(bx, by, '190,215,255', 10, 200);
        } else {
          game.stats.hits++; registerHit();
          hitSparks(bx, by, '255,228,165', true);
        }
      }
    }
    for (var j = game.projectiles.length - 1; j >= 0; j--) {
      var pr = game.projectiles[j];
      var px = pr.x + pr.w / 2, py = pr.y + pr.h / 2;
      if (Math.hypot(px - cx, py - cy) <= radius + 34) {
        burst(px, py, pr.hot ? '255,170,100' : '190,225,255', 8, 190);
        game.projectiles.splice(j, 1);
      }
    }
  }

  function damagePlayer(n, fromX) {
    var p = player;
    if (game.state !== 'playing' || p.dead) return false;
    if (p.invuln > 0 || p.dashTimer > 0) return false;
    if (game.bossDefeated) return false;
    n = Math.max(1, n || 1);
    p.hp = Math.max(0, p.hp - n);
    game.stats.damage += n;
    game.combo = 0; game.comboT = 0;
    var cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    p.hurtTimer = 0.4; p.invuln = 1.25;
    p.attacking = false; p.attackTimer = 0; p.attackProgress = 0; p.attackBox = null; p.attackHit = null;
    p.comboIndex = 0; p.comboResetT = 0;
    p.dashTimer = 0; p.dashCd = Math.max(p.dashCd, 0.25);
    p.specialTimer = 0; p.specialApplied = true;
    var dir = (fromX == null) ? -p.facing : (cx >= fromX ? 1 : -1);
    p.dashDir = dir;
    p.vx = dir * 320;
    if (p.y + p.h >= p.floorY - 2) { p.vy = -235; p.onGround = false; p.jumps = 1; }
    RAudio.sfx('hurt');
    addShake(n >= 2 ? 12 : 9);
    game.hitstop = Math.max(game.hitstop, 0.055);
    burst(cx, cy, '255,75,85', 12, 220, { size: 1.05 });
    ringFx(cx, cy, '255,80,80', 10, 56, 0.3);
    updateHUD(true);
    if (p.hp <= 0) killPlayer();
    return true;
  }

  function killPlayer() {
    var p = player;
    if (p.dead) return;
    p.hp = 0; p.dead = true; p.deadTimer = 0;
    p.attacking = false; p.attackTimer = 0; p.attackProgress = 0; p.attackBox = null; p.attackHit = null;
    p.specialTimer = 0; p.specialApplied = true; p.dashTimer = 0;
    game.deadT = 0; game.deadShown = false;
    game.combo = 0; game.comboT = 0;
    RAudio.stopMusic();
    RAudio.sfx('hurt');
    addShake(14);
    var cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    burst(cx, cy, '220,40,55', 18, 240, { size: 1.15 });
    ringFx(cx, cy, '255,80,80', 12, 82, 0.42);
    updateHUD(true);
  }

  function pitFall() {
    var p = player;
    if (p.dead) return;
    p.hp = Math.max(0, p.hp - 1);
    game.stats.damage += 1;
    game.combo = 0; game.comboT = 0;
    RAudio.sfx('hurt'); addShake(8);
    p.x = game.safe.x; p.y = game.safe.y;
    p.vx = 0; p.vy = 0; p.onGround = true; p.onOneWay = false; p.floorY = game.safe.floorY;
    p.jumps = 0; p.coyoteT = 0; p.jumpBufT = 0; p.dropT = 0;
    p.attacking = false; p.attackTimer = 0; p.attackProgress = 0; p.attackBox = null; p.attackHit = null;
    p.comboIndex = 0; p.comboResetT = 0; p.dashTimer = 0; p.specialTimer = 0; p.specialApplied = true;
    p.hurtTimer = 0.35; p.invuln = Math.max(p.invuln, 1.4);
    var cx = p.x + p.w / 2, cy = p.y + p.h / 2;
    ringFx(cx, cy, '255,120,110', 10, 54, 0.32);
    burst(cx, p.y + p.h, '190,180,210', 8, 120, { angle: -Math.PI / 2, spread: 1.2, grav: 140 });
    updateHUD(true);
    if (p.hp <= 0) killPlayer();
    else showToast('Cuidado com o bueiro!', 1.2);
  }

  function onEnemyKilled(e) {
    RAudio.sfx('enemyDie');
    addFury(8);
    var cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    burst(cx, cy, '255,150,90', 14, 230, { size: 1.1 });
    burst(cx, cy, '80,66,96', 10, 150, { size: 1.2, grav: 80, drag: 2.4 });
    ringFx(cx, cy, '255,180,110', 12, 58, 0.35);
  }

  function onBossKilled(b) {
    if (game.bossDefeated) return;
    game.bossDefeated = true; game.bossDefeatT = 0;
    game.combo = 0; game.comboT = 0;
    player.invuln = Math.max(player.invuln, 3.6);
    RAudio.stopMusic();
    RAudio.sfx('bossDie');
    addShake(18);
    game.hitstop = Math.max(game.hitstop, 0.1);
    var cx = b.x + b.w / 2, cy = b.y + b.h * 0.45;
    ringFx(cx, cy, '255,210,130', 24, 250, 0.7);
    ringFx(cx, cy, '255,110,60', 12, 170, 0.55);
    burst(cx, cy, '255,190,100', 30, 340, { size: 1.3, life: 0.65 });
    burst(cx, cy, '255,90,50', 20, 240, { size: 1.1, life: 0.55 });
    for (var i = 0; i < game.projectiles.length; i++) {
      var pr = game.projectiles[i];
      burst(pr.x + pr.w / 2, pr.y + pr.h / 2, pr.hot ? '255,160,90' : '180,220,255', 5, 150);
    }
    game.projectiles.length = 0;
    hideHint();
    dom.bossIntro.classList.add('is-hidden');
    showToast('<b>' + game.level.boss.name + '</b> foi derrotado!', 1.8);
  }

  function onBossPhase(b, phase) {
    resetBossCache(); syncBossBar(true);
    RAudio.sfx('bossRoar');
    addShake(12);
    var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
    ringFx(cx, cy, phase >= 3 ? '255,120,60' : '255,180,90', 26, 205, 0.6);
    burst(cx, cy, phase >= 3 ? '255,120,60' : '255,200,110', 22, 300, { size: 1.2 });
    var nm = (b.def && b.def.name) ? b.def.name : 'O chefe';
    var txt;
    if (b.type === 'cavaleiro') txt = phase >= 3 ? '<b>' + nm + '</b> — Fúria do Rei!' : '<b>' + nm + '</b> — lâminas espectrais!';
    else txt = '<b>' + nm + '</b> se enfureceu!';
    showToast(txt, 2.0);
  }

  /* ----------------------------------------------------- MUNDO / SISTEMAS */
  function spawnEnemies() {
    game.enemies = [];
    var defs = game.level.enemies || [];
    for (var i = 0; i < defs.length; i++) {
      var e = REntities.create(defs[i], game.level);
      if (e) { e.uid = ++game.uidSeq; game.enemies.push(e); }
    }
  }
  function spawnProjectile(p) {
    if (!p) return;
    p._uid = ++game.uidSeq;
    if (!p.w) p.w = 24; if (!p.h) p.h = 24;
    game.projectiles.push(p);
    if (game.projectiles.length > 90) game.projectiles.shift();
  }
  function projHitbox(p) {
    switch (p.kind) {
      case 'shockwave': return { x: p.x + 6, y: p.y + 6, w: p.w - 12, h: p.h - 6 };
      case 'spectralSword': return { x: p.x + 4, y: p.y - 2, w: p.w - 8, h: p.h + 4 };
      case 'bolt': return { x: p.x + 3, y: p.y - 3, w: p.w - 6, h: p.h + 6 };
      case 'greenFire': return { x: p.x + 3, y: p.y + 3, w: p.w - 6, h: p.h - 6 };
      default: return { x: p.x + 2, y: p.y + 2, w: p.w - 4, h: p.h - 4 };
    }
  }
  function updateProjectiles(dt) {
    var ps = game.projectiles, p = player;
    var hurtRect = playerHurtRect();
    for (var i = ps.length - 1; i >= 0; i--) {
      var o = ps[i];
      o.life -= dt;
      if (o.gravity) o.vy += o.gravity * dt;
      o.x += o.vx * dt; o.y += o.vy * dt;
      var cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      if (o.kind === 'greenFire' && Math.random() < dt * 24) burst(cx, cy, '110,245,140', 1, 26, { life: 0.26, grav: 0, size: 0.7, drag: 0.5 });
      else if (o.kind === 'spectralSword' && Math.random() < dt * 20) burst(cx, cy, o.hot ? '255,150,80' : '160,210,255', 1, 22, { life: 0.22, grav: 0, size: 0.65, drag: 0.5 });
      if (o.life <= 0 || cx < game.camX - 340 || cx > game.camX + VIEW_W + 340 || o.y > 620 || o.y < -140) {
        ps.splice(i, 1); continue;
      }
      if (p.dead || o._hitPlayer) continue;
      if (aabb(projHitbox(o), hurtRect)) {
        var fromX = o.vx ? cx - (o.vx > 0 ? 34 : -34) : cx;
        var hurt = damagePlayer(o.dmg || 1, fromX);
        if (hurt) {
          if (o.kind === 'shockwave') {
            o._hitPlayer = true;
          } else {
            burst(cx, cy, o.hot ? '255,150,80' : '190,225,255', 7, 160);
            ps.splice(i, 1);
          }
        }
      }
    }
  }

  function updateHazards(dt) {
    var hzs = game.level.hazards;
    if (!hzs || !hzs.length) return;
    var pr = playerHurtRect();
    for (var i = 0; i < hzs.length; i++) {
      var h = hzs[i];
      var box = { x: h.x + 5, y: h.y - 20, w: h.w - 10, h: h.h + 20 };
      if (aabb(pr, box)) damagePlayer(h.dmg || 1, h.x + h.w / 2);
      if (Math.random() < dt * 5) {
        burst(h.x + h.w / 2 + rnd(-10, 10), h.y - 12, '255,170,80', 1, 45, { angle: -Math.PI / 2, spread: 0.45, up: 30, grav: 40, size: 0.7, life: 0.5, drag: 0.6 });
      }
    }
  }

  function collectCoin(c) {
    game.collected[c.id] = true;
    game.stats.coins++;
    addFury(2);
    RAudio.sfx('coin');
    burst(c.x, c.y, '255,205,110', 7, 150, { grav: 180, size: 0.8, life: 0.36, drag: 1.8 });
    ringFx(c.x, c.y, '255,200,100', 5, 25, 0.22);
  }
  function collectPotion(pot) {
    game.collected[pot.id] = true;
    player.hp = Math.min(MAX_HP, player.hp + 1);
    RAudio.sfx('potion');
    burst(pot.x, pot.y, '255,110,130', 12, 170, { size: 0.95 });
    ringFx(pot.x, pot.y, '255,120,130', 8, 48, 0.35);
    updateHUD(true);
  }
  function updatePickups(dt) {
    var L = game.level, p = player;
    if (p.dead) return;
    var pcx = p.x + p.w / 2, pcy = p.y + p.h / 2;
    var i, c;
    for (i = 0; i < L.coins.length; i++) {
      c = L.coins[i];
      if (game.collected[c.id]) continue;
      if (Math.abs(c.x - pcx) < 26 && Math.abs(c.y - pcy) < 32) collectCoin(c);
    }
    for (i = 0; i < L.potions.length; i++) {
      c = L.potions[i];
      if (game.collected[c.id]) continue;
      if (p.hp >= MAX_HP) continue;
      if (Math.abs(c.x - pcx) < 28 && Math.abs(c.y - pcy) < 34) collectPotion(c);
    }
  }

  function activateCheckpoint(i, cp) {
    game.checkpointIdx = i;
    game.respawn = { x: cp.x, floorY: cp.floorY };
    game.safe = { x: cp.x - player.w / 2, y: cp.floorY - player.h, floorY: cp.floorY };
    RAudio.sfx('checkpoint');
    var lx = cp.x + 26, ly = cp.floorY - 96;
    ringFx(lx, ly, '255,200,110', 10, 92, 0.5);
    burst(lx, ly, '255,205,120', 14, 180, { angle: -Math.PI / 2, spread: 1.1, up: 30, grav: 120 });
    showToast('Lampião aceso — <b>checkpoint</b>', 1.6);
  }
  function updateCheckpoints(dt) {
    var L = game.level;
    if (!L.checkpoints || !L.checkpoints.length || game.bossTriggered) return;
    var pcx = player.x + player.w / 2;
    for (var i = 0; i < L.checkpoints.length; i++) {
      if (i <= game.checkpointIdx) continue;
      var cp = L.checkpoints[i];
      if (pcx >= cp.x - 2) activateCheckpoint(i, cp);
    }
  }

  function showHint(html) {
    if (!dom.hintBox) return;
    dom.hintBox.innerHTML = html;
    dom.hintBox.classList.remove('is-hidden');
    game.hintT = 7.5;
  }
  function hideHint() {
    if (!dom.hintBox) return;
    dom.hintBox.classList.add('is-hidden');
    game.hintT = 0; game.hintIndex = -1;
  }
  function updateSigns(dt) {
    if (game.hintT > 0) {
      game.hintT -= dt;
      if (game.hintT <= 0) hideHint();
    }
    var L = game.level;
    if (!L.signs || !L.signs.length || game.bossTriggered) return;
    var pcx = player.x + player.w / 2;
    for (var i = 0; i < L.signs.length; i++) {
      if (game.hintsShown[i]) continue;
      var s = L.signs[i];
      if (pcx >= s.x && pcx <= s.x + s.range) {
        game.hintsShown[i] = true; game.hintIndex = i;
        showHint(s.html);
      }
    }
  }

  /* ---------------------------------------------------------------- CHEFES */
  function showBossIntro(def) {
    var banner = dom.bossIntro.querySelector('.boss-intro-banner');
    if (banner) {
      var fresh = banner.cloneNode(true);
      banner.parentNode.replaceChild(fresh, banner);
    }
    dom.bossIntroKicker = $('bossIntroKicker');
    dom.bossIntroName = $('bossIntroName');
    dom.bossIntroSub = $('bossIntroSub');
    if (dom.bossIntroKicker) dom.bossIntroKicker.textContent = def.kicker || 'Lenda urbana';
    if (dom.bossIntroName) dom.bossIntroName.textContent = def.name || '';
    if (dom.bossIntroSub) dom.bossIntroSub.textContent = def.title || '';
    dom.bossIntro.classList.remove('is-hidden');
    void dom.bossIntro.offsetWidth;
  }
  function triggerBoss(def) {
    game.bossTriggered = true;
    game.gateClosed = true;
    game.bossIntroT = 2.6;
    game.boss = RBosses.create(def, game.level);
    if (game.boss) { game.boss.uid = ++game.uidSeq; game.boss.active = false; }
    for (var i = 0; i < game.projectiles.length; i++) {
      var pr = game.projectiles[i];
      burst(pr.x + pr.w / 2, pr.y + pr.h / 2, '180,200,230', 4, 110);
    }
    game.projectiles.length = 0;
    hideHint(); hideToast();
    if (player.x < def.arenaX + 16) player.x = def.arenaX + 16;
    if (player.x > def.arenaRight - 16 - player.w) player.x = def.arenaRight - 16 - player.w;
    showBossIntro(def);
    dom.bossName.textContent = def.barName || def.name || '';
    resetBossCache(); syncBossBar(true);
    dom.bossBar.classList.remove('is-hidden');
    RAudio.sfx('gate');
    RAudio.playMusic('boss');
  }
  function updateBossFlow(dt) {
    var def = game.level && game.level.boss;
    if (!def) return;
    if (!game.bossTriggered) {
      if (!player.dead && player.x + player.w / 2 >= def.triggerX) triggerBoss(def);
      return;
    }
    if (game.bossIntroT > 0) {
      game.bossIntroT -= dt;
      if (game.bossIntroT <= 0) {
        game.bossIntroT = 0;
        dom.bossIntro.classList.add('is-hidden');
        if (game.boss && !game.boss.active) {
          RBosses.activate(game.boss);
          RAudio.sfx('bossRoar');
          addShake(9);
          var b = game.boss;
          ringFx(b.x + b.w / 2, b.y + b.h / 2, '255,130,80', 20, 175, 0.55);
          burst(b.x + b.w / 2, b.y + b.h / 2, '255,150,90', 16, 240);
        }
      }
      return;
    }
    if (game.boss) RBosses.update(game.boss, dt, game);
    if (!game.bossDefeated) syncBossBar(false);
  }

  function updateWorld(dt) {
    var L = game.level;
    if (!L) return;
    if (game.hitstop > 0) { game.hitstop = Math.max(0, game.hitstop - dt); updateParticles(dt); return; }
    if (!game.bossDefeated) game.stats.time += dt;
    game.time += dt;

    updatePlayer(dt);
    updateHazards(dt);
    updatePickups(dt);
    updateCheckpoints(dt);
    updateSigns(dt);
    updateBossFlow(dt);

    for (var i = 0; i < game.enemies.length; i++) REntities.update(game.enemies[i], dt, game);
    updateProjectiles(dt);
    updateParticles(dt);

    if (game.comboT > 0) { game.comboT -= dt; if (game.comboT <= 0) game.combo = 0; }
    updateCamera(dt);

    if (player.dead) {
      game.deadT += dt;
      if (game.deadT >= 1.2 && game.state === 'playing') showDeadScreen();
    }
    if (game.bossDefeated && game.state === 'playing') {
      game.bossDefeatT += dt;
      if (game.bossDefeatT >= 2.35) { completeStage(); return; }
    }
  }

  /* ------------------------------------------------------ FLUXO DE JOGO */
  var RANK_ORDER = { S: 4, A: 3, B: 2, C: 1 };
  var fadeTimer = null, fadeTimer2 = null;

  function blurActive() {
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* ignora */ }
  }
  function transitionTo(fn) {
    clearTimeout(fadeTimer); clearTimeout(fadeTimer2);
    var token = ++game.transitionToken;
    dom.fade.classList.add('is-active');
    fadeTimer = setTimeout(function () {
      if (token !== game.transitionToken) return;
      fn();
      fadeTimer2 = setTimeout(function () {
        if (token !== game.transitionToken) return;
        dom.fade.classList.remove('is-active');
      }, 90);
    }, 300);
  }
  function hideTouch() { if (dom.touchControls) dom.touchControls.classList.add('is-hidden'); }
  function showTouchIfNeeded() {
    if (dom.touchControls) dom.touchControls.classList.toggle('is-hidden', !isTouch);
  }

  function computeRank(L, st) {
    var par = L.parTime || 180;
    var timePen = Math.min(38, Math.max(0, (st.time - par) / par) * 38);
    var coinScore = L.coins.length ? (st.coins / L.coins.length) * 20 : 20;
    var score = clamp(100 - timePen - 6 * st.damage + coinScore, 0, 100);
    if (score >= 92) return { letter: 'S', cls: 'rank-s', score: score };
    if (score >= 78) return { letter: 'A', cls: '', score: score };
    if (score >= 60) return { letter: 'B', cls: 'rank-b', score: score };
    return { letter: 'C', cls: 'rank-c', score: score };
  }

  function startStage(index) {
    clearTimeout(fadeTimer); clearTimeout(fadeTimer2);
    dom.fade.classList.remove('is-active');
    index = clamp(index | 0, 0, RLevels.length - 1);
    var L = RLevels[index];
    game.stageIndex = index; game.level = L;
    game.state = 'playing';
    game.time = 0; game.hitstop = 0; game.shakeAmt = 0;
    game.deadT = 0; game.deadShown = false;
    game.collected = {}; game.hintsShown = {}; game.hintIndex = -1; game.hintT = 0;
    game.enemies = []; game.projectiles = []; game.particles = [];
    game.boss = null; game.bossTriggered = false; game.bossDefeated = false;
    game.bossIntroT = 0; game.bossDefeatT = 0; game.gateClosed = false;
    game.checkpointIdx = -1;
    game.totalCoins = L.coins.length;
    game.stats = { coins: 0, damage: 0, hits: 0, time: 0 };
    game.combo = 0; game.comboT = 0; game.clearRank = null;

    resetPlayer(L.spawn.x, L.spawn.floorY, false);
    player.invuln = 0.9;
    game.respawn = { x: L.spawn.x, floorY: L.spawn.floorY };
    game.safe = { x: player.x, y: player.y, floorY: L.spawn.floorY };
    spawnEnemies();
    snapCamera();

    closeModalSilent();
    hideAllScreens();
    RAudio.duck(false);
    dom.hud.classList.remove('is-hidden');
    dom.bossBar.classList.add('is-hidden');
    dom.bossIntro.classList.add('is-hidden');
    hideHint(); hideToast();
    dom.stageIndex.textContent = 'FASE ' + L.roman;
    dom.stageName.textContent = L.name;
    resetBossCache();
    hudCache.hp = -1; hudCache.fury = -1; hudCache.coins = -1; hudCache.time = -1; hudCache.combo = -1; hudCache.comboOn = null;
    updateHUD(true);
    showTouchIfNeeded();
    Input.setEnabled(true); Input.releaseAll();
    blurActive();
    RAudio.playMusic(L.music);
    showToast('<b>FASE ' + L.roman + '</b> · ' + L.name + ' — ' + L.subtitle, 2.4);
  }

  function showDeadScreen() {
    if (game.state !== 'playing') return;
    game.state = 'dead'; game.deadShown = true;
    game.run.deaths = (game.run.deaths || 0) + 1;
    var msg;
    if (game.boss && game.boss.active) {
      msg = game.level.boss.type === 'cavaleiro'
        ? 'O Campeão da Coroa ainda respira. Você também — por enquanto. Volte ao lampião e tente outra vez.'
        : 'A fera ainda ronda a arena. O último lampião guarda sua próxima tentativa.';
    } else if (game.stageIndex === 0) {
      msg = 'O Beco do Enforcado cobrou seu preço. O lampião ainda queima — levante-se.';
    } else if (game.stageIndex === 1) {
      msg = 'A Feira das Almas riu de você. As bruxas não tiveram piedade.';
    } else {
      msg = 'A Muralha do Rei é alta demais para um só manto vermelho. Ainda não.';
    }
    dom.deadMsg.textContent = msg;
    dom.bossBar.classList.add('is-hidden');
    dom.bossIntro.classList.add('is-hidden');
    hideHint(); hideTouch();
    RAudio.duck(false);
    Input.setEnabled(false);
    showOnlyScreen(dom.deadScreen);
    blurActive();
  }

  function retryFromCheckpoint() {
    if (game.state !== 'dead' || !game.level) return;
    var L = game.level;
    hideAllScreens();
    dom.hud.classList.remove('is-hidden');
    dom.bossBar.classList.add('is-hidden');
    dom.bossIntro.classList.add('is-hidden');
    dom.deadScreen.classList.add('is-hidden');

    resetPlayer(game.respawn.x, game.respawn.floorY, false);
    player.invuln = 1.5;
    game.safe = { x: player.x, y: player.y, floorY: game.respawn.floorY };
    game.projectiles = []; game.particles = [];
    spawnEnemies();
    game.boss = null; game.bossTriggered = false; game.bossDefeated = false;
    game.bossIntroT = 0; game.bossDefeatT = 0; game.gateClosed = false;
    resetBossCache();
    game.hintsShown = {}; game.hintIndex = -1; hideHint();
    game.combo = 0; game.comboT = 0; game.hitstop = 0; game.shakeAmt = 0;
    game.deadT = 0; game.deadShown = false;
    hudCache.hp = -1; hudCache.fury = -1; hudCache.combo = -1; hudCache.comboOn = null;
    game.state = 'playing';
    snapCamera();
    updateHUD(true);
    showTouchIfNeeded();
    Input.setEnabled(true); Input.releaseAll();
    blurActive();
    RAudio.playMusic(L.music);
    showToast('De volta ao último lampião', 1.5);
  }

  function completeStage() {
    if (game.state !== 'playing' || !game.level) return;
    var L = game.level, idx = game.stageIndex, id = L.id, st = game.stats;
    var rank = computeRank(L, st);
    game.clearRank = rank;

    save.cleared = Math.max(save.cleared, id);
    save.unlocked = Math.max(save.unlocked, Math.min(RLevels.length, id + 1));
    if (!save.ranks[id] || RANK_ORDER[rank.letter] > RANK_ORDER[save.ranks[id]]) save.ranks[id] = rank.letter;
    if (!save.bestTimes[id] || st.time < save.bestTimes[id]) save.bestTimes[id] = Math.round(st.time * 10) / 10;
    save.lastStage = Math.min(save.unlocked, RLevels.length);
    persistSave();

    game.run.times[id] = st.time;
    game.run.ranks[id] = rank.letter;
    if (!game.run.stageStats) game.run.stageStats = {};
    game.run.stageStats[id] = { coins: st.coins, damage: st.damage, hits: st.hits, time: st.time };

    game.state = 'clear';
    Input.setEnabled(false);
    hideTouch(); hideHint(); hideToast();
    RAudio.duck(false); RAudio.stopMusic();
    dom.bossBar.classList.add('is-hidden');
    dom.bossIntro.classList.add('is-hidden');
    dom.hud.classList.add('is-hidden');

    dom.clearEyebrow.textContent = 'Fase ' + L.roman + ' concluída';
    dom.clearTitle.textContent = L.clearTitle;
    dom.clearRank.textContent = rank.letter;
    dom.clearRank.className = 'rank-letter' + (rank.cls ? ' ' + rank.cls : '');
    dom.clearTime.textContent = fmtTime(st.time) + (st.time <= L.parTime ? ' · dentro da meta' : '');
    dom.clearCoins.textContent = st.coins + ' / ' + game.totalCoins;
    dom.clearHits.textContent = String(st.hits);
    dom.clearDamage.textContent = st.damage === 0 ? 'Nenhum' : (st.damage + (st.damage === 1 ? ' coração' : ' corações'));
    dom.clearLore.textContent = L.clearLore;
    dom.btnNextStage.textContent = idx < RLevels.length - 1 ? ('Avançar para a Fase ' + RLevels[idx + 1].roman) : 'Ver o Final';

    showOnlyScreen(dom.clearScreen);
    RAudio.sfx('checkpoint');
    blurActive();
  }

  function nextFromClear() {
    if (game.state !== 'clear' || !game.level) return;
    var idx = game.stageIndex;
    RAudio.sfx('select');
    if (idx < RLevels.length - 1) {
      transitionTo(function () { startStage(idx + 1); });
    } else {
      transitionTo(function () { showEnding(); });
    }
  }

  function showEnding() {
    game.state = 'ending';
    Input.setEnabled(false); hideTouch(); hideHint(); hideToast();
    hideAllScreens();
    dom.hud.classList.add('is-hidden');
    dom.bossBar.classList.add('is-hidden');
    dom.endingTitle.textContent = RStory.endingTitle;
    dom.endingText.innerHTML = RStory.ending.map(function (p) {
      return '<span style="display:block;margin-bottom:0.6em">' + p + '</span>';
    }).join('');
    var ss = game.run.stageStats || {};
    var coins = 0, dmg = 0, ids = {}, key;
    for (key in ss) {
      if (Object.prototype.hasOwnProperty.call(ss, key)) { coins += ss[key].coins; dmg += ss[key].damage; ids[key] = true; }
    }
    var totalTime = 0;
    for (key in game.run.times) {
      if (Object.prototype.hasOwnProperty.call(game.run.times, key)) { totalTime += game.run.times[key]; ids[key] = true; }
    }
    var stagesDone = 0;
    for (var q = 1; q <= RLevels.length; q++) if (ids[q]) stagesDone++;
    dom.endingStats.innerHTML =
      '<div><span>Tempo total</span><b>' + fmtTime(totalTime) + '</b></div>' +
      '<div><span>Tostões</span><b>' + coins + '</b></div>' +
      '<div><span>Dano sofrido</span><b>' + dmg + '</b></div>' +
      '<div><span>Fases</span><b>' + stagesDone + ' / ' + RLevels.length + '</b></div>';
    showOnlyScreen(dom.endingScreen);
    RAudio.duck(false);
    RAudio.playMusic('ending');
    blurActive();
  }

  function pauseGame() {
    if (game.state !== 'playing' || game.modalOpen || game.bossDefeated) return;
    game.state = 'paused';
    Input.setEnabled(false);
    RAudio.duck(true);
    hideHint(); hideTouch();
    setSoundUI();
    showOnlyScreen(dom.pauseScreen);
    blurActive();
  }
  function resumeGame() {
    if (game.state !== 'paused') return;
    hideAllScreens();
    game.state = 'playing';
    Input.setEnabled(true); Input.releaseAll();
    RAudio.duck(false);
    showTouchIfNeeded();
    blurActive();
  }
  function restartFromPause() {
    if (game.state !== 'paused') return;
    RAudio.duck(false);
    RAudio.sfx('select');
    transitionTo(function () {
      hideAllScreens();
      startStage(game.stageIndex);
    });
  }

  function refreshTitleUI() {
    var hasProgress = save.unlocked > 1 || save.cleared > 0;
    dom.btnContinue.classList.toggle('is-hidden', !hasProgress);
    if (hasProgress) {
      var idx = Math.min(save.unlocked, RLevels.length) - 1;
      dom.btnContinue.title = 'Fase ' + RLevels[idx].roman + ' — ' + RLevels[idx].name;
    }
    setSoundUI();
  }
  function goTitle() {
    game.state = 'title';
    game.level = null; game.boss = null; game.enemies = []; game.projectiles = []; game.particles = [];
    game.run = newRun();
    game.modalOpen = false;
    closeModalSilent();
    dom.bossIntro.classList.add('is-hidden');
    dom.bossBar.classList.add('is-hidden');
    dom.hud.classList.add('is-hidden');
    dom.fade.classList.remove('is-active');
    hideTouch(); hideHint(); hideToast();
    RAudio.duck(false);
    Input.setEnabled(true); Input.releaseAll();
    refreshTitleUI();
    showOnlyScreen(dom.titleScreen);
    RAudio.playMusic('title');
    blurActive();
  }

  /* ------------------------------------------------------- MENUS E MODAIS */
  function closeModalSilent() { closeModal(true); }

  function openPrologue() {
    var html = RStory.prologue.map(function (p) {
      return '<p class="lore-text" style="text-align:left;margin:0 0 0.8em">' + p + '</p>';
    }).join('');
    html += '<p class="controls-mini" style="margin:0.9em 0 0">' + RStory.controls + '</p>';
    html += '<div class="btn-row" style="margin-top:1.2em;justify-content:flex-end">' +
      '<button id="prologueGo" class="btn btn-primary" type="button">Entrar na rua</button></div>';
    openModal('Prólogo', RStory.prologueTitle, html);
  }

  function openStagesModal() {
    var cards = RLevels.map(function (L, idx) {
      var locked = idx >= save.unlocked;
      var rank = save.ranks[L.id];
      var best = save.bestTimes[L.id];
      var foot = locked ? 'Conclua a fase anterior' : (best ? 'Recorde ' + fmtTime(best) : 'Sem recorde');
      var rankHtml = rank ? '<span class="sc-rank">' + rank + '</span>' : '<span class="sc-rank none">—</span>';
      return '<button class="stage-card" type="button" data-stage="' + idx + '"' + (locked ? ' disabled' : '') + '>' +
        '<span class="sc-num">FASE ' + L.roman + ' · ' + L.subtitle + '</span>' +
        (locked ? '<span class="sc-lock">Bloqueada</span>' : '') +
        '<span class="sc-name">' + L.name + '</span>' +
        '<span class="sc-boss">Chefe: ' + L.boss.name + '</span>' +
        '<span class="sc-lore">' + L.tagline + '</span>' +
        '<span class="sc-foot"><span>' + foot + '</span>' + rankHtml + '</span>' +
        '</button>';
    }).join('');
    openModal('Arquivos da Coroa', 'Fases da Jornada', '<div class="stage-cards">' + cards + '</div>');
  }

  function openHowTo() {
    var html =
      '<div class="howto-grid">' +
        '<div class="howto-section">' +
          '<h3>Controles</h3>' +
          '<div class="key-list">' +
            '<div class="key-row"><span>Andar</span><span class="keys"><kbd>A</kbd><kbd>D</kbd> ou <kbd>←</kbd><kbd>→</kbd></span></div>' +
            '<div class="key-row"><span>Pular / salto duplo</span><span class="keys"><kbd>Espaço</kbd><kbd>↑</kbd><kbd>W</kbd></span></div>' +
            '<div class="key-row"><span>Golpear (combo de 2)</span><span class="keys"><kbd>J</kbd><kbd>X</kbd></span></div>' +
            '<div class="key-row"><span>Esquivar (invencível)</span><span class="keys"><kbd>K</kbd><kbd>C</kbd><kbd>Shift</kbd></span></div>' +
            '<div class="key-row"><span>Golpe do Renegado</span><span class="keys"><kbd>L</kbd><kbd>F</kbd></span></div>' +
            '<div class="key-row"><span>Pausar</span><span class="keys"><kbd>Esc</kbd><kbd>P</kbd></span></div>' +
          '</div>' +
          '<p style="margin-top:0.8cqw">No celular ou tablet, use os botões na tela. Em plataformas de madeira, segure <kbd>↓</kbd> e pule para descer.</p>' +
        '</div>' +
        '<div class="howto-section">' +
          '<h3>Leis da rua</h3>' +
          '<ul class="tip-list">' +
            '<li>Golpes certeiros enchem a barra de <b>FÚRIA</b>. Cheia, pressione <b>L</b> para um golpe em área devastador.</li>' +
            '<li><b>Labaredas verdes, virotes e lâminas espectrais</b> podem ser cortados no ar com o seu golpe.</li>' +
            '<li><b>Bueiros abertos</b> custam um coração e devolvem você ao último chão seguro. Fogueiras queimam quem encosta.</li>' +
            '<li>Lampiões acesos são <b>checkpoints</b>: você renasce no último que tocou.</li>' +
            '<li>Poções curam um coração e só são apanhadas quando você está ferido.</li>' +
            '<li>Chefes mudam de padrão ao perder vida. Espere o golpe, esquive e responda.</li>' +
          '</ul>' +
          '<div class="enemy-strip"><b>Lendas urbanas:</b> Cão Negro, Duende, Bruxa, Gárgula, Espectro... e no fim da muralha, o <b>Cavaleiro do Rei</b>.</div>' +
        '</div>' +
      '</div>';
    openModal('Manual do Renegado', 'Como Jogar', html);
  }

  function openBestiary() {
    var cards = RBestiary.map(function (b) {
      return '<div class="beast-card">' +
        '<canvas width="300" height="300" data-beast="' + b.id + '" aria-label="' + b.name + '"></canvas>' +
        '<div class="beast-info"><h4>' + b.name + ' <span class="beast-tag ' + (b.cls || '') + '">' + b.tag + '</span></h4>' +
        '<p>' + b.text + '</p></div></div>';
    }).join('');
    openModal('Arquivos da Coroa', 'Bestiário da Rua', '<div class="bestiary-grid">' + cards + '</div>');
    var list = dom.modalBody.querySelectorAll('canvas[data-beast]');
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      try { RArt.drawBestiary(c.getContext('2d'), c, c.getAttribute('data-beast')); } catch (e) { /* ignora */ }
    }
  }

  function wireUI() {
    // ---- título
    dom.btnStart.addEventListener('click', function () {
      RAudio.unlock(); RAudio.sfx('click'); openPrologue();
    });
    dom.btnContinue.addEventListener('click', function () {
      if (!(save.unlocked > 1 || save.cleared > 0)) { RAudio.sfx('deny'); return; }
      RAudio.unlock(); RAudio.sfx('select');
      game.run = newRun();
      var idx = clamp((save.unlocked || 1) - 1, 0, RLevels.length - 1);
      transitionTo(function () { startStage(idx); });
    });
    dom.btnStages.addEventListener('click', function () { RAudio.unlock(); RAudio.sfx('click'); openStagesModal(); });
    dom.btnHowTo.addEventListener('click', function () { RAudio.unlock(); RAudio.sfx('click'); openHowTo(); });
    dom.btnBestiary.addEventListener('click', function () { RAudio.unlock(); RAudio.sfx('click'); openBestiary(); });
    dom.btnTitleSound.addEventListener('click', function () { RAudio.unlock(); toggleSound(); });

    // ---- modal
    dom.btnModalClose.addEventListener('click', function () { closeModal(); });
    dom.modal.addEventListener('click', function (e) { if (e.target === dom.modal) closeModal(); });
    dom.modalBody.addEventListener('click', function (e) {
      var go = e.target.closest ? e.target.closest('#prologueGo') : null;
      if (go) {
        RAudio.sfx('select');
        closeModal(true);
        game.run = newRun();
        transitionTo(function () { startStage(0); });
        return;
      }
      var card = e.target.closest ? e.target.closest('[data-stage]') : null;
      if (card && !card.disabled) {
        var idx = parseInt(card.getAttribute('data-stage'), 10);
        if (isNaN(idx)) return;
        RAudio.unlock(); RAudio.sfx('select');
        closeModal(true);
        game.run = newRun();
        transitionTo(function () { startStage(idx); });
      }
    });

    // ---- pausa
    dom.btnPause.addEventListener('click', function () { pauseGame(); });
    dom.btnResume.addEventListener('click', function () { RAudio.sfx('click'); resumeGame(); });
    dom.btnRestart.addEventListener('click', restartFromPause);
    dom.btnPauseMenu.addEventListener('click', function () {
      RAudio.sfx('click');
      transitionTo(function () { goTitle(); });
    });
    dom.btnPauseSound.addEventListener('click', function () { RAudio.unlock(); toggleSound(); });

    // ---- derrota
    dom.btnRetry.addEventListener('click', function () { RAudio.sfx('click'); retryFromCheckpoint(); });
    dom.btnDeadMenu.addEventListener('click', function () {
      RAudio.sfx('click');
      transitionTo(function () { goTitle(); });
    });

    // ---- fase concluída / final
    dom.btnNextStage.addEventListener('click', nextFromClear);
    dom.btnClearMenu.addEventListener('click', function () {
      RAudio.sfx('click');
      transitionTo(function () { goTitle(); });
    });
    dom.btnEndingMenu.addEventListener('click', function () {
      RAudio.sfx('click');
      transitionTo(function () { goTitle(); });
    });

    // ---- teclado global: destrava áudio, fecha modal e retoma pausa
    window.addEventListener('keydown', function (e) {
      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (game.modalOpen) { e.preventDefault(); closeModal(); }
        else if (game.state === 'paused') { e.preventDefault(); resumeGame(); }
      }
    });
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) {
      window.addEventListener(ev, function () { RAudio.unlock(); }, { passive: true });
    });
    document.addEventListener('visibilitychange', function () {
      if (document.hidden && game.state === 'playing' && !game.modalOpen) pauseGame();
    });
    if (dom.shell) dom.shell.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    if (dom.touchControls) Input.bindTouchControls(dom.touchControls);
  }

  /* --------------------------------------------------------------- RENDER */
  function drawTitleScene(c, time) {
    var drift = Math.sin(time * 0.22) * 12;
    RArt.drawBackground(c, 'title', time * 10, time);
    c.save();
    c.translate(-drift, 0);
    RArt.drawPlatform(c, { type: 'street', x: -40, y: 470, w: 1140, h: 70 }, time, 'street');
    RArt.drawProp(c, { type: 'lantern', x: 150, y: 470 }, time);
    RArt.drawProp(c, { type: 'deadTree', x: 292, y: 470, scale: 1 }, time);
    RArt.drawProp(c, { type: 'gallows', x: 432, y: 470 }, time);
    RArt.drawProp(c, { type: 'lantern', x: 548, y: 470 }, time);
    RArt.drawPlatform(c, { type: 'crate', x: 590, y: 426, w: 44, h: 44 }, time, 'street');
    RArt.drawPlatform(c, { type: 'crate', x: 634, y: 426, w: 44, h: 44 }, time, 'street');
    RArt.drawPlatform(c, { type: 'crate', x: 612, y: 382, w: 44, h: 44 }, time, 'street');
    RArt.drawProp(c, { type: 'stall', x: 782, y: 470, w: 170, variant: 'red' }, time);
    // cão de olhos vermelhos espreitando na penumbra
    var U = RArt._util;
    var hx = 904, hy = 470;
    var pant = Math.sin(time * 2.1) * 1.4;
    U.ell(c, hx - 4, hy - 18, 30, 17, '#0a0810');
    U.circ(c, hx - 24, hy - 34 + pant, 14, '#0c0912');
    U.poly(c, [[hx - 34, hy - 44 + pant], [hx - 36, hy - 64 + pant], [hx - 23, hy - 48 + pant]], '#0c0912');
    U.poly(c, [[hx - 22, hy - 47 + pant], [hx - 15, hy - 63 + pant], [hx - 12, hy - 44 + pant]], '#0c0912');
    U.glow(c, hx - 30, hy - 35 + pant, 20 + Math.sin(time * 3.2) * 3, '255,70,45', 0.4);
    U.circ(c, hx - 30, hy - 35 + pant, 2.4, '#ff6a4a');
    U.circ(c, hx - 21, hy - 35 + pant, 2.2, '#ff5a3e');
    // herói
    var hero = {
      x: 706, y: 418, w: 30, h: 52, facing: -1, onGround: true, vx: 0, vy: 0,
      runPhase: 0, floorY: 470, invuln: 0, dashTimer: 0, hurtTimer: 0,
      attacking: false, attackProgress: 0, comboIndex: 0, specialTimer: 0,
      dead: false, deadTimer: 0
    };
    RArt.drawPlayer(c, hero, time);
    c.restore();
    RArt.drawForeground(c, 'title', time * 10, time);
  }

  function drawWorld(c, theme, time) {
    var L = game.level, camX = game.camX, i, p;
    var left = camX - 180, right = camX + VIEW_W + 180;
    var plats = L.platforms || [];

    // chão
    for (i = 0; i < plats.length; i++) {
      p = plats[i];
      if (p.type === 'street' && p.x + p.w > left && p.x < right) RArt.drawPlatform(c, p, time, theme);
    }
    // cenário
    var props = L.props || [];
    for (i = 0; i < props.length; i++) {
      var pr = props[i];
      if (pr.w === 0 || pr.variant === 'hidden') continue;
      var pad = pr.type === 'stall' ? (pr.w || 120) + 80 : 220;
      if (pr.x < camX - pad || pr.x > camX + VIEW_W + pad) continue;
      RArt.drawProp(c, pr, time);
    }
    // checkpoints
    var cps = L.checkpoints || [];
    for (i = 0; i < cps.length; i++) {
      if (cps[i].x > left && cps[i].x < right) RArt.drawCheckpoint(c, cps[i], time, i <= game.checkpointIdx);
    }
    // perigos
    var hzs = L.hazards || [];
    for (i = 0; i < hzs.length; i++) {
      if (hzs[i].x + hzs[i].w > camX - 120 && hzs[i].x < camX + VIEW_W + 120) RArt.drawHazard(c, hzs[i], time);
    }
    // demais plataformas
    for (i = 0; i < plats.length; i++) {
      p = plats[i];
      if (p.type === 'street') continue;
      if (p.x + p.w > left && p.x < right) RArt.drawPlatform(c, p, time, theme);
    }
    // portão da arena
    if (L.boss) {
      var gx = L.boss.arenaX - 84;
      if (gx > camX - 240 && gx < camX + VIEW_W + 240) RArt.drawGate(c, gx, L.boss.floorY, time, game.gateClosed);
    }
    // moedas e poções
    var coins = L.coins || [];
    for (i = 0; i < coins.length; i++) {
      var cn = coins[i];
      if (game.collected[cn.id]) continue;
      if (cn.x < camX - 40 || cn.x > camX + VIEW_W + 40) continue;
      RArt.drawCoin(c, cn, time);
    }
    var pots = L.potions || [];
    for (i = 0; i < pots.length; i++) {
      var po = pots[i];
      if (game.collected[po.id]) continue;
      if (po.x < camX - 50 || po.x > camX + VIEW_W + 50) continue;
      RArt.drawPotion(c, po, time);
    }
    // inimigos
    for (i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (e.dead && e.deadTimer > 1.8) continue;
      if (e.x + e.w < camX - 200 || e.x > camX + VIEW_W + 200) continue;
      RArt.drawEnemy(c, e, time);
    }
    // chefe
    if (game.boss) RArt.drawBoss(c, game.boss, time);
    // jogador
    RArt.drawPlayer(c, player, time);
    // projéteis
    for (i = 0; i < game.projectiles.length; i++) RArt.drawProjectile(c, game.projectiles[i], time);
    // partículas
    drawParticles(c);
  }

  function drawDamageVignette(c, a) {
    var g = c.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 140, VIEW_W / 2, VIEW_H / 2, 600);
    g.addColorStop(0, 'rgba(170,20,30,0)');
    g.addColorStop(0.65, 'rgba(170,20,30,' + (a * 0.35).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(170,20,30,' + a.toFixed(3) + ')');
    c.fillStyle = g;
    c.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  function render() {
    var c = ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, dom.canvas.width, dom.canvas.height);
    c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    var time = game.artT;

    if (game.state === 'title' || game.state === 'ending' || !game.level) {
      drawTitleScene(c, time);
      return;
    }
    var L = game.level, camX = game.camX;
    var shakeX = 0, shakeY = 0;
    if (game.shakeAmt > 0.12) {
      shakeX = (Math.random() * 2 - 1) * game.shakeAmt;
      shakeY = (Math.random() * 2 - 1) * game.shakeAmt * 0.8;
    }
    RArt.drawBackground(c, L.theme, camX, time);
    c.save();
    c.translate(-camX + shakeX, shakeY);
    drawWorld(c, L.theme, time);
    c.restore();
    RArt.drawForeground(c, L.theme, camX, time);

    if (game.state === 'playing' || game.state === 'dead') {
      var danger = 0;
      if (player.hurtTimer > 0) danger = Math.min(0.5, player.hurtTimer * 1.1);
      else if (player.hp === 1 && !player.dead) danger = 0.13 + 0.06 * Math.sin(time * 5);
      if (danger > 0.01) drawDamageVignette(c, danger);
    }
    if (player.dead && game.state === 'playing') {
      c.fillStyle = 'rgba(5,2,6,' + clamp(game.deadT / 1.2 * 0.5, 0, 0.5).toFixed(3) + ')';
      c.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  /* ------------------------------------------------------------ LOOP / BOOT */
  function step(dt) {
    if (game.modalOpen) return;
    if (game.state === 'playing') {
      if (Input.pressed('pause')) { pauseGame(); return; }
      var p = player;
      if (!p.dead) {
        if (Input.pressed('attack')) p.attackBuf = 0.24;
        if (Input.pressed('dash')) p.dashBuf = 0.12;
        if (Input.pressed('fury')) p.furyBuf = 0.12;
        if (Input.pressed('jump')) p.jumpBufT = 0.12;
      }
      updateWorld(dt);
      updateHUD(false);
    }
  }

  var lastTs = 0, acc = 0;
  function frame(ts) {
    requestAnimationFrame(frame);
    if (!lastTs) lastTs = ts;
    var elapsed = (ts - lastTs) / 1000;
    lastTs = ts;
    if (elapsed < 0) elapsed = 0;
    if (elapsed > 0.1) elapsed = 0.1;
    if (game.state !== 'paused' && game.state !== 'dead' && game.state !== 'clear') game.artT += elapsed;
    acc += elapsed;
    var steps = 0;
    while (acc >= FIXED_DT && steps < 5) {
      step(FIXED_DT);
      acc -= FIXED_DT;
      steps++;
    }
    if (steps >= 5) acc = 0;
    render();
    Input.endFrame();
  }

  function boot() {
    buildHearts();
    wireUI();
    refreshTitleUI();
    dom.hud.classList.add('is-hidden');
    dom.bossBar.classList.add('is-hidden');
    dom.bossIntro.classList.add('is-hidden');
    hideTouch(); hideHint(); hideToast();
    hideAllScreens();
    showOnlyScreen(dom.titleScreen);
    game.state = 'title';
    game.run = newRun();
    Input.setEnabled(true);
    RAudio.playMusic('title');
    requestAnimationFrame(frame);
  }

  // Gancho de diagnóstico (não aparece para o jogador)
  window.__renegado = {
    game: game, player: player,
    startStage: startStage, completeStage: completeStage, showEnding: showEnding,
    retry: retryFromCheckpoint, goTitle: goTitle,
    resetSave: function () { save = defaultSave(); persistSave(); refreshTitleUI(); },
    getSave: function () { return save; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
