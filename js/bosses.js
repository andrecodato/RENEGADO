/* ==========================================================================
   Chefes — RENEGADO
   API: RBosses.create(def, level), RBosses.activate(b), RBosses.update(b, dt, g),
        RBosses.hit(b, dmg, dirX, g)
   O contexto "g" (game.js) expõe: player, time, sfx(nome), shake(n), burst(...),
   spawnProjectile(p), damagePlayer(n, fromX), onBossKilled(b), bossPhase(b, fase).
   ========================================================================== */
(function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  function overlapPlayer(g, x, y, w, h) {
    var p = g.player;
    if (!p || p.dead) return false;
    return aabb({ x: x, y: y, w: w, h: h }, { x: p.x + 4, y: p.y + 5, w: p.w - 8, h: p.h - 6 });
  }
  function hitPlayer(b, g, dmg) {
    var p = g.player;
    if (!p || p.dead) return false;
    return g.damagePlayer(dmg || 1, b.x + b.w / 2);
  }
  function px(b) { return b.x + b.w / 2; }
  function py(b) { return b.y + b.h / 2; }
  function pc(g) { return { x: g.player.x + g.player.w / 2, y: g.player.y + g.player.h / 2 }; }

  var CFG = {
    caoNegro: { w: 128, h: 88 },
    lobisomem: { w: 84, h: 118 },
    cavaleiro: { w: 70, h: 138 }
  };

  function create(def, level) {
    var cfg = CFG[def.type];
    if (!cfg) return null;
    var hp = def.hp || 100;
    var b = {
      type: def.type, def: def, isBoss: true, level: level,
      active: false, w: cfg.w, h: cfg.h,
      x: 0, y: 0, vx: 0, vy: 0, facing: -1,
      floorY: def.floorY, arenaX: def.arenaX, arenaRight: def.arenaRight,
      hp: hp, maxHp: hp, phase: 1, enraged: false, finalRage: false,
      state: 'intro', stateT: 0, animT: Math.random() * 2, attackT: 0,
      combo: 0, chain: 0, comboLeft: 0, patternIndex: 0, moveCount: 0, lastMove: '',
      howlT: 0, howlStep: 0, hitDone: false, volleyFired: false, roarOnly: false,
      attackCd: 1.0, invulnT: 0, hurtT: 0, dead: false, deadTimer: 0,
      onGround: true, spawnX: 0, pendingWaves: [], lastSwing: -1,
      staggerDur: 0.7, windupDur: 0.4, comboWind: 0.4, chainWind: 0.24,
      swingA: 0, _seed: Math.floor(Math.random() * 997)
    };
    b.x = def.arenaRight - 200 - b.w / 2;
    b.y = b.floorY - b.h;
    b.spawnX = b.x;
    return b;
  }

  function activate(b) {
    if (!b || b.active) return;
    b.active = true;
    b.state = 'idle'; b.stateT = 0; b.attackT = 0;
    b.attackCd = 0.95; b.lastMove = ''; b.patternIndex = 0; b.moveCount = 0;
    b.invulnT = 0; b.vx = 0; b.vy = 0; b.onGround = true;
    b.y = b.floorY - b.h;
  }

  function hit(b, dmg, dirX, g) {
    if (!b || b.dead || !b.active) return 'immune';
    if (b.invulnT > 0) return 'immune';
    b.hp -= dmg;
    b.hurtT = 0.13;
    if (b.hp <= 0) {
      b.hp = 0; b.dead = true; b.deadTimer = 0; b.state = 'dead';
      b.vx = 0; b.vy = 0; b.invulnT = 0; b.roarOnly = false;
      if (g && g.onBossKilled) g.onBossKilled(b);
      return 'killed';
    }
    return 'hit';
  }

  function updateDead(b, dt) {
    b.deadTimer += dt;
    b.vx *= Math.pow(0.02, dt);
    b.x += b.vx * dt;
    if (b.y + b.h < b.floorY || b.vy !== 0) {
      b.vy += 1900 * dt; b.y += b.vy * dt;
      if (b.y + b.h >= b.floorY) { b.y = b.floorY - b.h; b.vy = 0; b.onGround = true; }
    }
  }

  function clampArena(b) {
    var minX = b.arenaX + 14, maxX = b.arenaRight - 14 - b.w;
    if (b.x < minX) { b.x = minX; return -1; }
    if (b.x > maxX) { b.x = maxX; return 1; }
    return 0;
  }

  function spawnGroundWave(b, g, dir, speed, hot, seed, originX) {
    if (!g.spawnProjectile) return;
    var w = 62, h = 36;
    var x = (originX != null ? originX : b.x + b.w / 2) + (dir > 0 ? 18 : -18 - w);
    g.spawnProjectile({
      kind: 'shockwave', x: x, y: b.floorY - h + 2, w: w, h: h,
      vx: dir * speed, vy: 0, life: 2.4, dmg: 1, cutable: false,
      hot: hot !== false, seed: (seed || 0) + (g.time || 0) * 3.1, owner: b
    });
  }

  function queueWave(b, delay, dir, speed, hot, seed) {
    b.pendingWaves.push({ t: delay, dir: dir, speed: speed, hot: hot !== false, seed: seed || 0 });
  }

  function tickWaves(b, dt, g) {
    if (!b.pendingWaves || !b.pendingWaves.length) return;
    for (var i = b.pendingWaves.length - 1; i >= 0; i--) {
      var w = b.pendingWaves[i];
      w.t -= dt;
      if (w.t <= 0) {
        spawnGroundWave(b, g, w.dir, w.speed, w.hot, w.seed, w.originX);
        b.pendingWaves.splice(i, 1);
      }
    }
  }

  /* ======================================================================
     CÃO NEGRO — mini-chefe da Fase 1
     ====================================================================== */
  function beginHowlCao(b, g) {
    b.state = 'howl'; b.stateT = 0; b.howlT = 0.9; b.howlStep = 0;
    b.vx = 0; b.hitDone = false; b.y = b.floorY - b.h; b.onGround = true;
    if (g.sfx) g.sfx('bossRoar');
    if (g.shake) g.shake(9);
  }

  function updateCaoNegro(b, dt, g) {
    var p = g.player;
    b.animT += dt;
    if (b.hurtT > 0) b.hurtT = Math.max(0, b.hurtT - dt);
    if (b.invulnT > 0) b.invulnT = Math.max(0, b.invulnT - dt);
    if (!b.active) return;
    if (b.dead) { updateDead(b, dt); return; }

    tickWaves(b, dt, g);
    var ph2 = b.phase >= 2;

    // Transição para a fase 2
    if (b.phase < 2 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2; b.enraged = true; b.moveCount = 0;
      b.invulnT = 0.45; b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
      beginHowlCao(b, g);
      if (g.bossPhase) g.bossPhase(b, 2);
      if (g.burst) g.burst(px(b), py(b), '255,90,50', 18, 260);
      return;
    }

    b.stateT += dt;
    var minX = b.arenaX + 16, maxX = b.arenaRight - 16 - b.w;
    var c = px(b), target = pc(g);
    var dist = target.x - c, adist = Math.abs(dist);

    if (b.state === 'idle') {
      if (b.attackCd > 0) b.attackCd -= dt;
      if (p.dead) {
        b.vx = 0; b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
        return;
      }
      b.facing = dist >= 0 ? 1 : -1;
      if (b.attackCd <= 0) {
        b.moveCount++;
        if (ph2 && b.moveCount % 3 === 0) { beginHowlCao(b, g); return; }
        var move;
        if (adist > 230) move = (b.lastMove === 'lunge') ? 'pounce' : 'lunge';
        else if (adist < 125) move = (b.lastMove === 'pounce') ? 'lunge' : 'pounce';
        else if (b.lastMove === 'lunge') move = 'pounce';
        else if (b.lastMove === 'pounce') move = 'lunge';
        else move = Math.random() < 0.55 ? 'lunge' : 'pounce';
        b.lastMove = move;
        b.state = move === 'lunge' ? 'lunge_windup' : 'pounce_windup';
        b.stateT = 0; b.vx = 0; b.hitDone = false;
        return;
      }
      if (adist > 175) b.vx = b.facing * (ph2 ? 142 : 108); else b.vx = 0;
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
      return;
    }

    if (b.state === 'lunge_windup') {
      b.vx = 0; b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
      if (!p.dead) b.facing = dist >= 0 ? 1 : -1;
      if (b.stateT >= (ph2 ? 0.42 : 0.56)) {
        b.facing = dist >= 0 ? 1 : -1;
        b.vx = b.facing * (ph2 ? 675 : 580);
        b.state = 'lunge'; b.stateT = 0; b.hitDone = false;
        if (g.sfx) g.sfx('dash');
        if (g.burst) g.burst(c - b.facing * 36, b.floorY - 4, '190,180,210', 7, 140);
      }
      return;
    }

    if (b.state === 'lunge') {
      b.x += b.vx * dt;
      b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
      if (!b.hitDone && overlapPlayer(g, b.x + 14, b.y + 16, b.w - 28, b.h - 18)) {
        if (hitPlayer(b, g, 1)) b.hitDone = true;
      }
      var wall = 0;
      if (b.x <= minX) wall = -1; else if (b.x >= maxX) wall = 1;
      if (wall || b.stateT >= 0.48) {
        b.x = clamp(b.x, minX, maxX);
        b.vx = 0; b.state = 'tumble'; b.stateT = 0;
        if (g.sfx) g.sfx('bossSlam');
        if (g.shake) g.shake(8);
        if (g.burst) g.burst(wall ? (wall < 0 ? minX - 4 : maxX + b.w + 4) : c, b.floorY - 8, '200,190,220', 10, 160);
      }
      return;
    }

    if (b.state === 'pounce_windup') {
      b.vx = 0; b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
      if (!p.dead) b.facing = dist >= 0 ? 1 : -1;
      if (b.stateT >= (ph2 ? 0.38 : 0.48)) {
        b.facing = dist >= 0 ? 1 : -1;
        var grav = 1850, v0 = ph2 ? 750 : 695;
        var airTime = 2 * v0 / grav;
        b.vx = clamp(dist / airTime, -540, 540);
        b.vy = -v0; b.onGround = false;
        b.state = 'pounce'; b.stateT = 0; b.hitDone = false;
        if (g.sfx) g.sfx('jump');
        if (g.burst) g.burst(c, b.floorY - 4, '200,190,220', 7, 130);
      }
      return;
    }

    if (b.state === 'pounce') {
      b.vy += 1850 * dt;
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.y += b.vy * dt;
      if (!b.hitDone && overlapPlayer(g, b.x + 12, b.y + 14, b.w - 24, b.h - 16)) {
        if (hitPlayer(b, g, 1)) b.hitDone = true;
      }
      if (b.vy > 0 && b.y + b.h >= b.floorY) {
        b.y = b.floorY - b.h; b.vy = 0; b.vx = 0; b.onGround = true;
        b.state = 'tumble'; b.stateT = 0;
        if (g.sfx) g.sfx('bossSlam');
        if (g.shake) g.shake(ph2 ? 11 : 8);
        if (g.burst) g.burst(px(b), b.floorY - 5, '225,205,185', 13, 190);
        if (ph2) {
          spawnGroundWave(b, g, -1, 305, true, 11);
          spawnGroundWave(b, g, 1, 305, true, 17);
        }
      }
      return;
    }

    if (b.state === 'howl') {
      b.vx = 0; b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
      b.howlT = Math.max(0, 0.9 - b.stateT);
      if (b.howlStep === 0 && b.stateT >= 0.28) {
        b.howlStep = 1;
        spawnGroundWave(b, g, -1, ph2 ? 360 : 330, true, 21);
        spawnGroundWave(b, g, 1, ph2 ? 360 : 330, true, 27);
      }
      if (ph2 && b.howlStep === 1 && b.stateT >= 0.52) {
        b.howlStep = 2;
        spawnGroundWave(b, g, -1, 385, true, 31);
        spawnGroundWave(b, g, 1, 385, true, 37);
      }
      if (b.stateT >= 1.15) {
        b.state = 'idle'; b.stateT = 0; b.howlT = 0; b.attackCd = ph2 ? 0.34 : 0.55;
      }
      return;
    }

    if (b.state === 'tumble' || b.state === 'stagger') {
      b.vx *= Math.pow(0.02, dt);
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
      if (b.stateT >= (b.state === 'stagger' ? 0.9 : 0.56)) {
        b.state = 'idle'; b.stateT = 0; b.vx = 0; b.attackCd = ph2 ? 0.32 : 0.52;
      }
      return;
    }

    b.state = 'idle'; b.stateT = 0;
  }

  /* ======================================================================
     LOBISOMEM DA PRAÇA VELHA — mini-chefe da Fase 2
     ====================================================================== */
  function beginHowlLobi(b, g) {
    b.state = 'howl'; b.stateT = 0; b.howlStep = 0; b.vx = 0; b.vy = 0;
    b.y = b.floorY - b.h; b.onGround = true; b.hitDone = false;
    if (g.sfx) g.sfx('bossRoar');
    if (g.shake) g.shake(10);
  }

  function startClawLobi(b, g, windup) {
    b.state = 'claw_windup'; b.stateT = 0; b.attackT = 0;
    b.comboWind = windup; b.vx = 0; b.hitDone = false;
  }

  function updateLobisomem(b, dt, g) {
    var p = g.player;
    b.animT += dt; b.attackT = 0;
    if (b.hurtT > 0) b.hurtT = Math.max(0, b.hurtT - dt);
    if (b.invulnT > 0) b.invulnT = Math.max(0, b.invulnT - dt);
    if (!b.active) return;
    if (b.dead) { updateDead(b, dt); return; }

    tickWaves(b, dt, g);
    var ph2 = b.phase >= 2;

    if (b.phase < 2 && b.hp <= b.maxHp * 0.5) {
      b.phase = 2; b.enraged = true; b.phaseDelay = 0.2;
      b.invulnT = 0.45; b.y = b.floorY - b.h; b.vy = 0; b.onGround = true;
      beginHowlLobi(b, g);
      if (g.bossPhase) g.bossPhase(b, 2);
      if (g.burst) g.burst(px(b), py(b), '255,100,50', 20, 270);
      return;
    }

    b.stateT += dt;
    var minX = b.arenaX + 16, maxX = b.arenaRight - 16 - b.w;
    var c = px(b), target = pc(g);
    var dist = target.x - c, adist = Math.abs(dist);
    var groundY = b.floorY - b.h;

    if (b.state === 'idle') {
      if (b.attackCd > 0) b.attackCd -= dt;
      if (p.dead) { b.vx = 0; b.y = groundY; b.vy = 0; b.onGround = true; return; }
      b.facing = dist >= 0 ? 1 : -1;
      if (b.attackCd <= 0) {
        b.moveCount++;
        if (ph2 && b.moveCount % 5 === 0 && adist > 150) { beginHowlLobi(b, g); return; }
        if (adist > 300 || (adist > 210 && b.lastMove === 'claw')) {
          if (b.lastMove === 'leap' && adist < 360) {
            b.lastMove = 'claw'; b.combo = 0; startClawLobi(b, g, ph2 ? 0.34 : 0.44);
          } else {
            b.lastMove = 'leap'; b.chain = 0; b.leapWaves = 0;
            b.state = 'leap_windup'; b.stateT = 0; b.vx = 0; b.hitDone = false;
          }
        } else if (adist < 235) {
          b.lastMove = 'claw'; b.chain = ph2 ? 3 : 1; b.combo = 0;
          startClawLobi(b, g, ph2 ? 0.34 : 0.44);
        } else {
          if (b.lastMove === 'leap') {
            b.lastMove = 'claw'; b.chain = ph2 ? 3 : 1; b.combo = 0; startClawLobi(b, g, ph2 ? 0.34 : 0.44);
          } else {
            b.lastMove = 'leap'; b.chain = 0; b.leapWaves = 0;
            b.state = 'leap_windup'; b.stateT = 0; b.vx = 0; b.hitDone = false;
          }
        }
        return;
      }
      if (adist > 185) b.vx = b.facing * (ph2 ? 158 : 112); else b.vx = 0;
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.y = groundY; b.vy = 0; b.onGround = true;
      return;
    }

    if (b.state === 'claw_windup') {
      b.vx = 0; b.y = groundY; b.vy = 0; b.onGround = true;
      if (!p.dead) b.facing = dist >= 0 ? 1 : -1;
      if (b.stateT >= b.comboWind) {
        b.facing = dist >= 0 ? 1 : -1;
        b.state = 'claw'; b.stateT = 0; b.attackT = 0; b.hitDone = false;
        b.clawDur = b.chain > 1 ? 0.32 : 0.4;
        b.vx = b.facing * (b.chain > 1 ? 120 : 170);
        if (g.sfx) g.sfx(b.combo % 2 === 0 ? 'swing' : 'swing2');
      }
      return;
    }

    if (b.state === 'claw') {
      b.attackT = clamp(b.stateT / (b.clawDur || 0.4), 0, 1);
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.vx *= Math.pow(0.03, dt);
      b.y = groundY; b.vy = 0; b.onGround = true;
      if (!b.hitDone && b.attackT >= 0.1 && b.attackT <= 0.74) {
        var reach = 108, top = b.y + 16, hh = b.h - 22;
        var hx = b.facing > 0 ? b.x + b.w * 0.44 : b.x + b.w * 0.56 - reach;
        if (overlapPlayer(g, hx, top, reach, hh)) {
          if (hitPlayer(b, g, 1)) b.hitDone = true;
        }
      }
      if (b.stateT >= (b.clawDur || 0.4) + 0.06) {
        b.vx = 0;
        if (b.chain > 1) {
          b.chain--; b.combo = (b.combo + 1) % 2;
          startClawLobi(b, g, ph2 ? 0.2 : 0.26);
        } else {
          b.state = 'idle'; b.stateT = 0; b.attackT = 0;
          b.attackCd = ph2 ? 0.42 : 0.68;
        }
      }
      return;
    }

    if (b.state === 'leap_windup') {
      b.vx = 0; b.y = groundY; b.vy = 0; b.onGround = true;
      if (!p.dead) b.facing = dist >= 0 ? 1 : -1;
      if (b.stateT >= (ph2 ? 0.36 : 0.46)) {
        b.facing = dist >= 0 ? 1 : -1;
        var grav = 1950, v0 = ph2 ? 785 : 745;
        var airTime = 2 * v0 / grav;
        b.vx = clamp(dist / airTime, -440, 440);
        b.vy = -v0; b.onGround = false; b.hitDone = false;
        b.state = 'leap'; b.stateT = 0; b.leapWaves = 0; b.leapWave2 = false;
        if (g.sfx) g.sfx('jump');
        if (g.burst) g.burst(c, b.floorY - 4, '230,205,170', 8, 140);
      }
      return;
    }

    if (b.state === 'leap') {
      b.vy += 1950 * dt;
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.y += b.vy * dt;
      if (!b.hitDone && overlapPlayer(g, b.x + 14, b.y + 16, b.w - 28, b.h - 18)) {
        if (hitPlayer(b, g, 1)) b.hitDone = true;
      }
      if (b.vy > 0 && b.y + b.h >= b.floorY) {
        b.y = groundY; b.vy = 0; b.vx = 0; b.onGround = true;
        b.state = 'recover'; b.stateT = 0;
        if (g.sfx) g.sfx('bossSlam');
        if (g.shake) g.shake(ph2 ? 12 : 9);
        if (g.burst) g.burst(px(b), b.floorY - 5, '220,195,160', 16, 220);
        spawnGroundWave(b, g, -1, ph2 ? 345 : 305, true, 41);
        spawnGroundWave(b, g, 1, ph2 ? 345 : 305, true, 47);
        if (ph2) {
          queueWave(b, 0.18, -1, 390, true, 51);
          queueWave(b, 0.18, 1, 390, true, 57);
        }
      }
      return;
    }

    if (b.state === 'recover') {
      b.vx = 0; b.y = groundY; b.vy = 0; b.onGround = true;
      if (b.stateT >= (ph2 ? 0.44 : 0.58)) {
        b.state = 'idle'; b.stateT = 0; b.attackCd = ph2 ? 0.34 : 0.56;
      }
      return;
    }

    if (b.state === 'howl') {
      b.vx = 0; b.y = groundY; b.vy = 0; b.onGround = true;
      if (b.howlStep === 0 && b.stateT >= 0.3) {
        b.howlStep = 1;
        spawnGroundWave(b, g, -1, 320, true, 61);
        spawnGroundWave(b, g, 1, 320, true, 67);
        if (ph2) { queueWave(b, 0.18, -1, 375, true, 71); queueWave(b, 0.18, 1, 375, true, 77); }
      }
      if (b.stateT >= 1.05) {
        b.state = 'idle'; b.stateT = 0; b.attackCd = ph2 ? 0.36 : 0.55;
      }
      return;
    }

    if (b.state === 'stagger' || b.state === 'hurt') {
      b.vx *= Math.pow(0.02, dt);
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.y = groundY; b.vy = 0; b.onGround = true;
      if (b.stateT >= (b.staggerDur || 0.6)) {
        b.state = 'idle'; b.stateT = 0; b.attackCd = ph2 ? 0.32 : 0.5;
      }
      return;
    }

    b.state = 'idle'; b.stateT = 0;
  }

  /* ======================================================================
     CAVALEIRO DO REI — chefe final (3 fases)
     ====================================================================== */
  function cavGroundY(b) { return b.floorY - b.h; }

  function startCavSwing(b, g, step) {
    b.chain = step;
    b.state = (step % 2 === 0) ? 'windup' : 'combo_windup';
    b.stateT = 0; b.attackT = 0; b.hitDone = false; b.vx = 0; b.vy = 0;
    b.combo = step % 2;
    b.onGround = true; b.y = cavGroundY(b);
    if (step === 0) b.windupDur = b.phase === 1 ? 0.46 : (b.phase === 2 ? 0.38 : 0.32);
    else b.windupDur = (b.phase === 1 ? 0.28 : (b.phase === 2 ? 0.24 : 0.2)) + (step >= 2 ? 0.06 : 0);
  }

  function startCavVolley(b, g, roarOnly) {
    b.state = 'volley'; b.stateT = 0; b.attackT = 0;
    b.volleyFired = !!roarOnly; b.roarOnly = !!roarOnly; b.roarWave = false;
    b.vx = 0; b.vy = 0; b.y = cavGroundY(b); b.onGround = true; b.hitDone = false;
  }

  function startCavTeleport(b, g) {
    b.state = 'teleport'; b.stateT = 0; b.vx = 0; b.vy = 0; b.onGround = true;
    b.y = cavGroundY(b); b.invulnT = 0.66; b.tpMoved = false;
    if (g.sfx) g.sfx('dash');
    if (g.burst) g.burst(px(b), py(b), '150,200,255', 12, 190);
  }

  function chooseCavAction(b, g, dist, adist) {
    var pats;
    if (b.phase === 1) pats = ['combo', 'charge', 'combo', 'leap'];
    else if (b.phase === 2) pats = ['volley', 'combo', 'charge', 'leap', 'volley', 'combo'];
    else pats = ['teleport', 'combo', 'volley', 'charge', 'teleport', 'combo', 'leap', 'volley'];
    var act = pats[b.patternIndex % pats.length];
    b.patternIndex++;

    if (act === 'combo') {
      if (adist > 300) act = b.phase === 1 ? 'charge' : 'volley';
    } else if (act === 'charge') {
      if (adist < 100) act = 'combo';
    } else if (act === 'volley') {
      if (adist < 85) act = 'combo';
    } else if (act === 'leap') {
      if (adist < 70) act = 'combo';
    }

    if (act === 'combo') {
      b.comboLeft = b.phase === 1 ? 2 : (b.phase === 2 ? 2 : 3);
      startCavSwing(b, g, 0);
    } else if (act === 'charge') {
      b.state = 'charge_windup'; b.stateT = 0; b.vx = 0; b.hitDone = false;
      b.y = cavGroundY(b); b.onGround = true;
    } else if (act === 'leap') {
      b.state = 'leap_windup'; b.stateT = 0; b.vx = 0; b.hitDone = false;
      b.y = cavGroundY(b); b.onGround = true;
    } else if (act === 'volley') {
      startCavVolley(b, g, false);
    } else if (act === 'teleport') {
      startCavTeleport(b, g);
    }
  }

  function updateCavaleiro(b, dt, g) {
    var p = g.player;
    b.animT += dt;
    if (b.hurtT > 0) b.hurtT = Math.max(0, b.hurtT - dt);
    if (b.invulnT > 0) b.invulnT = Math.max(0, b.invulnT - dt);
    if (!b.active) return;
    if (b.dead) { updateDead(b, dt); return; }

    tickWaves(b, dt, g);
    var groundY = cavGroundY(b);
    var minX = b.arenaX + 18, maxX = b.arenaRight - 18 - b.w;
    var c = px(b), target = pc(g);
    var dist = target.x - c, adist = Math.abs(dist);

    // ---- mudança de fase ----
    var np = b.hp > b.maxHp * (2 / 3) ? 1 : (b.hp > b.maxHp * (1 / 3) ? 2 : 3);
    if (np > b.phase) {
      b.phase = np; b.enraged = np >= 2; b.finalRage = np >= 3;
      b.patternIndex = 0; b.comboLeft = 0; b.chain = 0; b.combo = 0;
      b.vx = 0; b.vy = 0; b.x = clamp(b.x, minX, maxX); b.y = groundY; b.onGround = true;
      b.invulnT = 1.15;
      startCavVolley(b, g, true);
      b.y = groundY;
      if (g.sfx) g.sfx('bossRoar');
      if (g.shake) g.shake(13);
      if (g.burst) g.burst(c, b.y + 60, np >= 3 ? '255,120,60' : '255,180,90', 24, 300);
      if (g.bossPhase) g.bossPhase(b, np);
      return;
    }

    b.stateT += dt;

    /* -------- parado / escolhendo ataque -------- */
    if (b.state === 'idle') {
      if (b.attackCd > 0) b.attackCd -= dt;
      b.y = groundY; b.vy = 0; b.onGround = true;
      if (p.dead) { b.vx = 0; return; }
      b.facing = dist >= 0 ? 1 : -1;
      if (b.attackCd <= 0) { chooseCavAction(b, g, dist, adist); return; }
      if (adist > 190) b.vx = b.facing * (b.phase === 1 ? 74 : (b.phase === 2 ? 98 : 124)); else b.vx = 0;
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      return;
    }

    /* -------- preparação de golpe -------- */
    if (b.state === 'windup' || b.state === 'combo_windup') {
      b.vx = 0; b.vy = 0; b.y = groundY; b.onGround = true; b.attackT = 0;
      if (!p.dead) b.facing = dist >= 0 ? 1 : -1;
      if (b.stateT >= b.windupDur) {
        b.facing = dist >= 0 ? 1 : -1;
        b.state = (b.state === 'windup') ? 'slash' : 'combo_slash';
        b.stateT = 0; b.attackT = 0; b.hitDone = false;
        b.slashDur = b.state === 'slash' ? (b.chain >= 2 ? 0.48 : 0.42) : 0.4;
        b.vx = b.facing * (b.chain >= 2 ? 190 : (b.state === 'combo_slash' ? 125 : 100));
        if (g.sfx) g.sfx(b.state === 'slash' ? 'swing' : 'swing2');
      }
      return;
    }

    /* -------- golpe de espada -------- */
    if (b.state === 'slash' || b.state === 'combo_slash') {
      var sdur = b.slashDur || 0.42;
      b.attackT = clamp(b.stateT / sdur, 0, 1);
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.vx *= Math.pow(0.015, dt);
      b.y = groundY; b.vy = 0; b.onGround = true;
      if (!b.hitDone && b.attackT >= 0.12 && b.attackT <= 0.66) {
        var reach = b.state === 'slash' ? 128 : 136;
        var hx2 = b.facing > 0 ? c + 0 : c - reach;
        // recarrega c por segurança (o chefe pode ter andado)
        var cc = px(b);
        hx2 = b.facing > 0 ? cc + 4 : cc - 4 - reach;
        var top = b.state === 'slash' ? b.y + 4 : b.y + 22;
        var hh = b.state === 'slash' ? b.h - 2 : b.h - 28;
        if (overlapPlayer(g, hx2, top, reach, hh)) {
          if (hitPlayer(b, g, 1)) b.hitDone = true;
        }
      }
      if (g.burst && b.attackT > 0.1 && b.attackT < 0.7 && Math.random() < dt * 22) {
        g.burst(px(b) + b.facing * (60 + Math.random() * 60), b.y + 50 + Math.random() * 70,
          b.phase >= 3 ? '255,140,80' : '255,225,180', 1, 70);
      }
      if (b.stateT >= sdur + 0.04) {
        b.vx = 0; b.attackT = 0;
        b.comboLeft--;
        if (b.comboLeft > 0) {
          startCavSwing(b, g, b.chain + 1);
        } else {
          b.state = 'idle'; b.stateT = 0;
          b.attackCd = b.phase === 1 ? 0.62 : (b.phase === 2 ? 0.46 : 0.34);
        }
      }
      return;
    }

    /* -------- investida de escudo -------- */
    if (b.state === 'charge_windup') {
      b.vx = 0; b.vy = 0; b.y = groundY; b.onGround = true;
      if (!p.dead) b.facing = dist >= 0 ? 1 : -1;
      var cwDur = b.phase === 1 ? 0.62 : (b.phase === 2 ? 0.54 : 0.46);
      if (b.stateT >= cwDur) {
        b.facing = dist >= 0 ? 1 : -1;
        b.state = 'charge'; b.stateT = 0; b.hitDone = false;
        b.vx = b.facing * (b.phase === 1 ? 550 : (b.phase === 2 ? 615 : 680));
        if (g.sfx) g.sfx('dash');
        if (g.shake) g.shake(4);
        if (g.burst) g.burst(c - b.facing * 30, b.floorY - 4, '220,200,170', 7, 140);
      }
      return;
    }

    if (b.state === 'charge') {
      b.x += b.vx * dt;
      b.y = groundY; b.vy = 0; b.onGround = true;
      if (!b.hitDone && overlapPlayer(g, b.x + 8, b.y + 14, b.w - 16, b.h - 18)) {
        if (hitPlayer(b, g, 1)) b.hitDone = true;
      }
      if (Math.random() < dt * 30 && g.burst) {
        g.burst(c - b.facing * 36, b.floorY - 8, '225,205,175', 1, 90);
      }
      var wallC = 0;
      if (b.x <= minX + 1) wallC = -1; else if (b.x >= maxX - 1) wallC = 1;
      if (wallC) {
        b.x = clamp(b.x, minX, maxX); b.vx = 0;
        b.state = 'stagger'; b.stateT = 0;
        b.staggerDur = b.phase === 1 ? 0.9 : (b.phase === 2 ? 0.76 : 0.6);
        if (g.sfx) g.sfx('bossSlam');
        if (g.shake) g.shake(12);
        if (g.burst) g.burst(wallC < 0 ? minX - 4 : maxX + b.w + 4, b.floorY - 40, '220,205,185', 16, 230);
      } else if (b.stateT >= 0.64) {
        b.vx = 0; b.state = 'idle'; b.stateT = 0; b.attackCd = 0.45;
      }
      return;
    }

    /* -------- salto com espada -------- */
    if (b.state === 'leap_windup') {
      b.vx = 0; b.vy = 0; b.y = groundY; b.onGround = true;
      if (!p.dead) b.facing = dist >= 0 ? 1 : -1;
      var lwDur = b.phase === 1 ? 0.46 : (b.phase === 2 ? 0.4 : 0.34);
      if (b.stateT >= lwDur) {
        b.facing = dist >= 0 ? 1 : -1;
        var grav = 1950, v0 = 770;
        var airTime = 2 * v0 / grav;
        b.vx = clamp(dist / airTime, -520, 520);
        b.vy = -v0; b.onGround = false; b.hitDone = false;
        b.state = 'leap'; b.stateT = 0;
        if (g.sfx) g.sfx('jump');
        if (g.burst) g.burst(c, b.floorY - 4, '230,210,180', 8, 150);
      }
      return;
    }

    if (b.state === 'leap') {
      b.vy += 1950 * dt;
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.y += b.vy * dt;
      if (!b.hitDone && overlapPlayer(g, b.x + 10, b.y + 12, b.w - 20, b.h - 16)) {
        if (hitPlayer(b, g, 1)) b.hitDone = true;
      }
      if (b.vy > 0 && b.y + b.h >= b.floorY) {
        var landX = px(b);
        b.y = groundY; b.vy = 0; b.vx = 0; b.onGround = true;
        b.state = 'slam'; b.stateT = 0; b.attackT = 0;
        if (g.sfx) g.sfx('bossSlam');
        if (g.shake) g.shake(b.phase >= 3 ? 14 : 11);
        if (g.burst) g.burst(landX, b.floorY - 5, b.phase >= 3 ? '255,160,90' : '225,205,175', 20, 260);
        var ws = b.phase === 1 ? 315 : (b.phase === 2 ? 345 : 375);
        spawnGroundWave(b, g, -1, ws, true, 81, landX);
        spawnGroundWave(b, g, 1, ws, true, 87, landX);
        if (b.phase >= 2) {
          queueWave(b, 0.16, -1, ws + 40, true, 91);
          queueWave(b, 0.16, 1, ws + 40, true, 97);
        }
        // garante que as ondas enfileiradas saiam do ponto de queda
        if (b.pendingWaves.length) {
          for (var q = 0; q < b.pendingWaves.length; q++) {
            if (b.pendingWaves[q].seed === 91 || b.pendingWaves[q].seed === 97) {
              b.pendingWaves[q].originX = landX;
            }
          }
        }
      }
      return;
    }

    if (b.state === 'slam') {
      b.vx = 0; b.vy = 0; b.y = groundY; b.onGround = true;
      b.attackT = clamp(b.stateT / 0.52, 0, 1);
      if (b.stateT >= 0.56) {
        b.attackT = 0; b.state = 'idle'; b.stateT = 0;
        b.attackCd = b.phase === 1 ? 0.46 : (b.phase === 2 ? 0.38 : 0.3);
      }
      return;
    }

    /* -------- chuva de lâminas espectrais / rugido de fase -------- */
    if (b.state === 'volley') {
      b.vx = 0; b.vy = 0; b.y = groundY; b.onGround = true;
      var vdur = b.roarOnly ? 1.05 : (b.phase === 2 ? 0.9 : 0.82);
      b.attackT = clamp(b.stateT / vdur, 0, 1);
      if (!p.dead) b.facing = dist >= 0 ? 1 : -1;

      if (b.roarOnly) {
        if (!b.roarWave && b.stateT >= 0.36) {
          b.roarWave = true;
          spawnGroundWave(b, g, -1, b.phase >= 3 ? 365 : 335, true, 101);
          spawnGroundWave(b, g, 1, b.phase >= 3 ? 365 : 335, true, 107);
          if (g.shake) g.shake(11);
          if (g.sfx) g.sfx('bossSlam');
        }
        if (b.stateT >= vdur) {
          b.state = 'idle'; b.stateT = 0; b.roarOnly = false; b.roarWave = false;
          b.attackT = 0; b.attackCd = b.phase >= 3 ? 0.38 : 0.48;
        }
        return;
      }

      if (!b.volleyFired && b.stateT >= vdur * 0.46) {
        b.volleyFired = true;
        var n = b.phase >= 3 ? 7 : 5;
        var ox = px(b), oy = b.y + 22;
        var aim = Math.atan2(target.y - 6 - oy, target.x - ox);
        var spread = b.phase >= 3 ? 0.19 : 0.17;
        for (var i = 0; i < n; i++) {
          var a = aim + (i - (n - 1) / 2) * spread;
          var sp = (i === Math.floor(n / 2) ? 330 : 290) + b.phase * 10;
          var sw = 46, sh = 12;
          if (g.spawnProjectile) g.spawnProjectile({
            kind: 'spectralSword',
            x: ox + Math.cos(a) * 34 - sw / 2, y: oy + Math.sin(a) * 34 - sh / 2,
            w: sw, h: sh, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
            life: 3.4, dmg: 1, cutable: true, hot: b.phase >= 3,
            seed: (i + 1) * 3.3 + (g.time || 0), owner: b
          });
        }
        if (g.sfx) g.sfx('fire');
        if (g.sfx) g.sfx('clank');
        if (g.shake) g.shake(5);
        if (g.burst) g.burst(ox, oy, b.phase >= 3 ? '255,140,80' : '150,205,255', 12, 170);
      }
      if (b.stateT >= vdur + 0.08) {
        b.state = 'idle'; b.stateT = 0; b.attackT = 0;
        b.attackCd = b.phase === 2 ? 0.44 : 0.32;
      }
      return;
    }

    /* -------- teletransporte (fase 3) -------- */
    if (b.state === 'teleport') {
      b.vx = 0; b.vy = 0; b.y = groundY; b.onGround = true;
      if (!b.tpMoved && b.stateT >= 0.2) {
        b.tpMoved = true;
        var pl = target.x < b.arenaX + 480;
        var span = maxX - minX;
        var nx = pl ? minX + span * (0.7 + Math.random() * 0.14) : minX + span * (0.14 + Math.random() * 0.14);
        b.x = clamp(nx, minX, maxX);
        b.facing = target.x >= px(b) ? 1 : -1;
        if (g.burst) g.burst(px(b), py(b), b.phase >= 3 ? '255,130,70' : '150,205,255', 16, 220);
        if (g.sfx) g.sfx('dash');
      }
      if (b.stateT >= 0.56) {
        b.invulnT = 0;
        var nd = Math.abs(target.x - px(b));
        if (nd < 230) {
          b.comboLeft = b.phase >= 3 ? 3 : 2;
          startCavSwing(b, g, 0);
        } else {
          startCavVolley(b, g, false);
        }
      }
      return;
    }

    /* -------- atordoado após bater na parede -------- */
    if (b.state === 'stagger') {
      b.vx *= Math.pow(0.02, dt);
      b.x = clamp(b.x + b.vx * dt, minX, maxX);
      b.y = groundY; b.vy = 0; b.onGround = true; b.attackT = 0;
      if (b.stateT >= (b.staggerDur || 0.7)) {
        b.vx = 0; b.state = 'idle'; b.stateT = 0;
        b.attackCd = b.phase === 1 ? 0.5 : (b.phase === 2 ? 0.4 : 0.3);
      }
      return;
    }

    // fallback
    b.state = 'idle'; b.stateT = 0; b.x = clamp(b.x, minX, maxX); b.y = groundY;
  }

  var UPDATERS = {
    caoNegro: updateCaoNegro,
    lobisomem: updateLobisomem,
    cavaleiro: updateCavaleiro
  };

  function update(b, dt, g) {
    if (!b) return;
    var fn = UPDATERS[b.type];
    if (fn) fn(b, dt, g);
  }

  window.RBosses = {
    create: create,
    activate: activate,
    hit: hit,
    update: update,
    _util: { clamp: clamp, aabb: aabb, overlapPlayer: overlapPlayer, spawnGroundWave: spawnGroundWave, queueWave: queueWave }
  };
})();
