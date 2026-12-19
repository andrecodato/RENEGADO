/* ==========================================================================
   Inimigos comuns — RENEGADO
   API: REntities.create(def, level) -> objeto; REntities.update(e, dt, g);
        REntities.hit(e, dmg, dirX, g)
   O contexto "g" (game.js) expõe: player, sfx(nome), spawnProjectile(p),
   damagePlayer(n, fromX), onEnemyKilled(e), burst(x,y,cor,n,forca), time.
   ========================================================================== */
(function () {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function rnd(a, b) { return a + Math.random() * (b - a); }
  function aabb(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }
  function cxOf(e) { return e.x + e.w / 2; }
  function cyOf(e) { return e.y + e.h / 2; }
  function playerCenter(g) {
    var p = g.player;
    return { x: p.x + p.w / 2, y: p.y + p.h / 2 };
  }
  function faceX(e, tx) {
    var dx = tx - cxOf(e);
    if (Math.abs(dx) > 4) e.facing = dx >= 0 ? 1 : -1;
  }
  function overlapPlayer(g, x, y, w, h) {
    var p = g.player;
    if (!p || p.dead) return false;
    return aabb({ x: x, y: y, w: w, h: h }, { x: p.x + 3, y: p.y + 4, w: p.w - 6, h: p.h - 4 });
  }
  function hurtPlayer(e, g, dmg) {
    var p = g.player;
    if (!p || p.dead) return false;
    return g.damagePlayer(dmg || 1, cxOf(e));
  }

  var CFG = {
    rat:         { w: 40, h: 24, hp: 18, fly: false },
    crow:        { w: 40, h: 30, hp: 16, fly: true },
    capanga:     { w: 54, h: 74, hp: 42, fly: false },
    duende:      { w: 40, h: 54, hp: 28, fly: false },
    bruxa:       { w: 52, h: 76, hp: 34, fly: false },
    gargula:     { w: 56, h: 52, hp: 40, fly: true },
    alabardeiro: { w: 58, h: 92, hp: 60, fly: false },
    besteiro:    { w: 50, h: 78, hp: 34, fly: false },
    espectro:    { w: 44, h: 60, hp: 38, fly: true }
  };

  function create(def, level) {
    var cfg = CFG[def.type];
    if (!cfg) return null;
    var e = {
      type: def.type, def: def,
      w: cfg.w, h: cfg.h, hp: cfg.hp, maxHp: cfg.hp,
      x: 0, y: 0, vx: 0, vy: 0, facing: 1,
      animT: rnd(0, 3), spawnX: 0, floorY: 0, onGround: true, airT: 0,
      state: 'idle', stateT: 0,
      windupT: 0, attackT: 0, hurtT: 0, cooldown: rnd(0.35, 1.0),
      dead: false, deadTimer: 0, hitDone: false,
      active: false, remove: false, fly: !!cfg.fly,
      flashT: 0, phase: 0
    };

    if (cfg.fly) {
      e.cx = def.cx; e.cy = def.cy;
      e.rangeX = def.rangeX || 100; e.rangeY = def.rangeY || 44;
      e.homeX = e.cx - e.w / 2; e.homeY = e.cy - e.h / 2;
      e.x = e.homeX; e.y = e.homeY;
      e.floorY = def.type === 'espectro' ? 470 : 0;
      e.orbitT = rnd(0, 6.28);
      e.ph = rnd(0, 6.28);
      e.boundsMin = e.cx - e.rangeX - (def.type === 'espectro' ? 150 : 24);
      e.boundsMax = e.cx + e.rangeX + (def.type === 'espectro' ? 150 : 24);
    } else {
      e.floorY = def.floorY;
      e.x = def.x - e.w / 2;
      e.y = e.floorY - e.h;
      e.patrolMin = (def.patrolMin != null ? def.patrolMin : def.x - 70);
      e.patrolMax = (def.patrolMax != null ? def.patrolMax : def.x + 70);
      e.patrolDir = Math.random() < 0.5 ? -1 : 1;
      e.facing = e.patrolDir;
      e.leapDir = e.patrolDir;
    }
    e.spawnX = e.x;
    return e;
  }

  function hit(e, dmg, dirX, g) {
    if (!e || e.dead) return false;
    e.hp -= dmg;
    e.hurtT = 0.16;
    e.flashT = 0.12;
    if (!e.fly && e.onGround) {
      e.vx = (dirX >= 0 ? 1 : -1) * 120;
    } else if (e.fly) {
      e.x += (dirX >= 0 ? 1 : -1) * 6;
      e.y -= 3;
    }
    if (e.hp <= 0) {
      e.hp = 0;
      e.dead = true;
      e.deadTimer = 0;
      if (g && g.onEnemyKilled) g.onEnemyKilled(e);
      return true;
    }
    return false;
  }

  /* Aplica gravidade e pousa no piso do inimigo. Retorna true se pousou neste passo. */
  function groundPhysics(e, dt, gravity) {
    var wasAir = !e.onGround;
    e.vy += gravity * dt;
    e.y += e.vy * dt;
    if (e.y + e.h >= e.floorY) {
      e.y = e.floorY - e.h;
      e.vy = 0;
      e.onGround = true;
      e.airT = 0;
      return wasAir;
    }
    e.onGround = false;
    e.airT = (e.airT || 0) + dt;
    return false;
  }

  function clampToPatrol(e) {
    var c = cxOf(e), half = e.w / 2;
    if (c < e.patrolMin + half) { e.x = e.patrolMin; if (e.patrolDir < 0) e.patrolDir = 1; }
    if (c > e.patrolMax - half) { e.x = e.patrolMax - e.w; if (e.patrolDir > 0) e.patrolDir = -1; }
  }

  /* ------------------------------------------------------------------ RATO */
  function updateRat(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    e.vy += 1900 * dt; e.x += e.vx * dt; e.y += e.vy * dt;
    if (e.y + e.h >= e.floorY) {
      e.y = e.floorY - e.h; e.vy = 0; e.onGround = true; e.airT = 0;
    } else {
      e.onGround = false; e.airT += dt;
      e.vx *= Math.pow(0.2, dt);
    }
    if (e.cooldown > 0) e.cooldown -= dt;
    var dx = pc.x - cxOf(e);
    var near = Math.abs(dx) < 200 && Math.abs(e.floorY - (p.y + p.h)) < 90 && !p.dead;
    if (e.onGround) {
      if (near) {
        e.facing = dx >= 0 ? 1 : -1;
        e.vx = e.facing * 112;
        if (e.cooldown <= 0) {
          e.vy = -335; e.vx = e.facing * 168; e.onGround = false;
          e.cooldown = 1.45; e.windupT = 0.18;
        }
      } else {
        if (Math.abs(e.vx) < 30) e.vx = e.patrolDir * 56;
        e.facing = e.vx >= 0 ? 1 : -1;
        e.vx = e.patrolDir * 56;
      }
      // limites de patrulha suavizados (o rato pode avançar um pouco no cerco)
      var c = cxOf(e);
      if (!near) {
        if (c < e.patrolMin + e.w / 2) e.patrolDir = 1;
        if (c > e.patrolMax - e.w / 2) e.patrolDir = -1;
        e.x = clamp(e.x, e.patrolMin - e.w / 2, e.patrolMax - e.w / 2);
      }
    }
    if (overlapPlayer(g, e.x + 4, e.y + 4, e.w - 8, e.h - 6)) hurtPlayer(e, g, 1);
  }

  /* --------------------------------------------------------------- CORVO */
  function updateCrow(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    if (e.cooldown > 0) e.cooldown -= dt;
    e.orbitT += dt;
    if (e.state === 'idle') {
      var nx = e.cx + Math.sin(e.orbitT * 0.95 + e.ph) * e.rangeX - e.w / 2;
      var ny = e.cy + Math.sin(e.orbitT * 1.75 + e.ph * 1.4) * e.rangeY - e.h / 2;
      e.vx = (nx - e.x) / Math.max(dt, 0.001); e.vy = (ny - e.y) / Math.max(dt, 0.001);
      e.x = nx; e.y = ny;
      e.facing = Math.cos(e.orbitT * 0.95 + e.ph) >= 0 ? 1 : -1;
      var ddx = pc.x - cxOf(e), ddy = pc.y - cyOf(e);
      if (!p.dead && e.cooldown <= 0 && ddx * ddx + ddy * ddy < 270 * 270) {
        e.state = 'windup'; e.windupT = 0.52; e.stateT = 0; e.hitDone = false;
        faceX(e, pc.x);
      }
    } else if (e.state === 'windup') {
      e.windupT -= dt; e.animT += dt * 2.2;
      faceX(e, pc.x);
      if (e.windupT <= 0) {
        var vx = pc.x - cxOf(e), vy = pc.y - cyOf(e);
        var len = Math.sqrt(vx * vx + vy * vy) || 1;
        var sp = 365;
        e.vx = vx / len * sp; e.vy = vy / len * sp;
        e.facing = e.vx >= 0 ? 1 : -1;
        e.state = 'dive'; e.stateT = 0;
        if (g.sfx) g.sfx('swing');
      }
    } else if (e.state === 'dive') {
      e.x += e.vx * dt; e.y += e.vy * dt; e.stateT += dt;
      if (!e.hitDone && overlapPlayer(g, e.x + 3, e.y + 3, e.w - 6, e.h - 6)) {
        if (hurtPlayer(e, g, 1)) e.hitDone = true;
      }
      if (e.stateT > 0.62 || e.y > e.cy + 190 || e.x < e.boundsMin - 90 || e.x > e.boundsMax + 90) {
        e.state = 'return'; e.cooldown = 1.45;
      }
    } else if (e.state === 'return') {
      var hx = e.cx + Math.sin(e.orbitT * 0.95 + e.ph) * e.rangeX - e.w / 2;
      var hy = e.cy + Math.sin(e.orbitT * 1.75 + e.ph * 1.4) * e.rangeY - e.h / 2;
      var rx = hx - e.x, ry = hy - e.y;
      var rl = Math.sqrt(rx * rx + ry * ry) || 1;
      var rs = 210 * dt;
      if (rl <= rs + 4) { e.x = hx; e.y = hy; e.state = 'idle'; }
      else { e.x += rx / rl * rs; e.y += ry / rl * rs; e.facing = rx >= 0 ? 1 : -1; }
    }
  }

  /* ------------------------------------------------------------- CAPANGA */
  function updateCapanga(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    if (e.cooldown > 0) e.cooldown -= dt;
    var dx = pc.x - cxOf(e), dy = pc.y - cyOf(e);
    var aggro = !p.dead && Math.abs(dx) < 185 && Math.abs(e.floorY - (p.y + p.h)) < 75;
    if (e.attackT > 0) {
      e.attackT -= dt;
      e.vx = 0;
      if (e.attackT > 0.02 && !e.hitDone) {
        var ax = e.facing > 0 ? cxOf(e) - 6 : cxOf(e) - 66;
        if (overlapPlayer(g, ax, e.floorY - 64, 72, 62)) {
          if (hurtPlayer(e, g, 1)) e.hitDone = true;
        }
      }
      if (e.attackT <= 0) e.state = 'idle';
    } else if (e.windupT > 0) {
      e.windupT -= dt; e.vx = 0;
      if (aggro) faceX(e, pc.x);
      if (e.windupT <= 0) {
        e.attackT = 0.24; e.hitDone = false; e.state = 'attack';
        if (g.sfx) g.sfx('swing2');
      }
    } else if (aggro) {
      faceX(e, pc.x);
      if (Math.abs(dx) < 92 && Math.abs(dy) < 68 && e.cooldown <= 0) {
        e.windupT = 0.5; e.cooldown = 1.25; e.state = 'windup'; e.vx = 0;
      } else if (Math.abs(dx) > 52) {
        e.vx = e.facing * 66;
      } else e.vx = 0;
    } else {
      e.vx = e.patrolDir * 42;
      e.facing = e.patrolDir;
    }
    e.x += e.vx * dt;
    clampToPatrol(e);
  }

  /* -------------------------------------------------------------- DUENDE */
  function updateDuende(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    if (e.cooldown > 0) e.cooldown -= dt;
    var dx = pc.x - cxOf(e);
    var near = !p.dead && Math.abs(dx) < 230 && Math.abs(e.floorY - (p.y + p.h)) < 80;
    if (!e.onGround) {
      e.x += e.vx * dt;
      // limites amplos para não sair do continente
      var landed = groundPhysics(e, dt, 1950);
      e.attackT = Math.max(e.attackT, 0);
      if (!e.hitDone && overlapPlayer(g, e.x + 4, e.y + 8, e.w - 8, e.h - 10)) {
        if (hurtPlayer(e, g, 1)) e.hitDone = true;
      }
      if (landed) {
        e.vx = 0; e.attackT = 0.18; e.cooldown = 1.05; e.state = 'land';
        if (g.burst) g.burst(cxOf(e), e.floorY - 2, '190,180,210', 5, 90);
      }
      return;
    }
    if (e.attackT > 0) {
      e.attackT -= dt; e.vx = 0;
      // golpe de adaga ao pousar
      var ax = e.facing > 0 ? cxOf(e) : cxOf(e) - 50;
      if (!e.hitDone && overlapPlayer(g, ax, e.y + 6, 54, e.h - 4)) {
        if (hurtPlayer(e, g, 1)) e.hitDone = true;
      }
      if (e.attackT <= 0) e.state = 'idle';
      return;
    }
    if (e.windupT > 0) {
      e.windupT -= dt; e.vx = 0;
      if (!p.dead) faceX(e, pc.x);
      if (e.windupT <= 0) {
        e.vx = e.facing * 238; e.vy = -555; e.onGround = false; e.airT = 0.01;
        e.hitDone = false; e.attackT = 0.001; e.state = 'leap';
        if (g.sfx) g.sfx('jump');
      }
      return;
    }
    if (near && e.cooldown <= 0 && Math.abs(dx) > 34) {
      faceX(e, pc.x);
      e.windupT = 0.34; e.cooldown = 1.15; e.state = 'windup'; e.vx = 0;
      return;
    }
    // patrulha
    if (Math.abs(e.vx) > 0 && Math.abs(e.vx) < 40) e.vx = e.patrolDir * 82;
    else e.vx = e.patrolDir * 82;
    e.facing = e.patrolDir;
    var c = cxOf(e);
    if (c < e.patrolMin + e.w / 2) { e.x = e.patrolMin; e.patrolDir = 1; }
    if (c > e.patrolMax - e.w / 2) { e.x = e.patrolMax - e.w; e.patrolDir = -1; }
    e.x += e.vx * dt;
    e.x = clamp(e.x, e.patrolMin, e.patrolMax - e.w);
    e.y = e.floorY - e.h;
  }

  /* --------------------------------------------------------------- BRUXA */
  function updateBruxa(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    if (e.cooldown > 0) e.cooldown -= dt;
    var dx = pc.x - cxOf(e), dy = pc.y - cyOf(e);
    var inRange = !p.dead && Math.abs(dx) < 440 && Math.abs(dy) < 230;
    if (e.windupT > 0) {
      e.windupT -= dt; e.vx = 0;
      if (!p.dead) faceX(e, pc.x);
      if (e.windupT <= 0) {
        e.attackT = 0.26; e.state = 'cast';
        var sx = cxOf(e) + e.facing * 20, sy = e.y + 22;
        var tx = pc.x - sx, ty = pc.y - 4 - sy;
        var l = Math.sqrt(tx * tx + ty * ty) || 1;
        var sp = 238;
        var vx = tx / l * sp, vy = ty / l * sp;
        if (g.spawnProjectile) g.spawnProjectile({
          kind: 'greenFire', x: sx - 12, y: sy - 12, w: 24, h: 24,
          vx: vx, vy: vy, life: 3.6, dmg: 1, cutable: true, gravity: 0,
          seed: e.spawnX + (g.time || 0) * 3, owner: e
        });
        if (g.sfx) g.sfx('fire');
      }
      return;
    }
    if (e.attackT > 0) {
      e.attackT -= dt;
      if (e.attackT <= 0) e.state = 'idle';
      e.vx = 0;
      return;
    }
    if (inRange) {
      faceX(e, pc.x);
      e.vx = 0;
      if (e.cooldown <= 0) {
        e.windupT = 0.68; e.cooldown = 1.8; e.state = 'windup';
      }
    } else {
      e.vx = e.patrolDir * 38; e.facing = e.patrolDir;
      var c = cxOf(e);
      if (c <= e.patrolMin + e.w / 2) e.patrolDir = 1;
      if (c >= e.patrolMax - e.w / 2) e.patrolDir = -1;
    }
    e.x += e.vx * dt;
    e.x = clamp(e.x, e.patrolMin - e.w / 2, e.patrolMax - e.w / 2);
  }

  /* -------------------------------------------------------------- GÁRGULA */
  function updateGargula(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    if (e.cooldown > 0) e.cooldown -= dt;
    e.orbitT += dt;
    if (e.state === 'idle') {
      var nx = e.cx + Math.sin(e.orbitT * 0.8 + e.ph) * e.rangeX - e.w / 2;
      var ny = e.cy + Math.sin(e.orbitT * 1.5 + e.ph * 1.2) * e.rangeY - e.h / 2;
      e.x = nx; e.y = ny;
      e.facing = Math.cos(e.orbitT * 0.8 + e.ph) >= 0 ? 1 : -1;
      var ddx = pc.x - cxOf(e), ddy = pc.y - cyOf(e);
      if (!p.dead && e.cooldown <= 0 && ddx * ddx + ddy * ddy < 330 * 330) {
        e.state = 'windup'; e.windupT = 0.56; e.stateT = 0; e.hitDone = false;
        faceX(e, pc.x);
      }
    } else if (e.state === 'windup') {
      e.windupT -= dt;
      faceX(e, pc.x);
      e.y += Math.sin((g.time || 0) * 30) * 0.15;
      if (e.windupT <= 0) {
        var vx = pc.x - cxOf(e), vy = pc.y - cyOf(e);
        var l = Math.sqrt(vx * vx + vy * vy) || 1;
        var sp = 405;
        e.vx = vx / l * sp; e.vy = vy / l * sp;
        e.facing = e.vx >= 0 ? 1 : -1;
        e.state = 'dive'; e.stateT = 0;
        if (g.sfx) g.sfx('swing2');
      }
    } else if (e.state === 'dive') {
      e.x += e.vx * dt; e.y += e.vy * dt; e.stateT += dt;
      if (!e.hitDone && overlapPlayer(g, e.x + 5, e.y + 5, e.w - 10, e.h - 10)) {
        if (hurtPlayer(e, g, 1)) e.hitDone = true;
      }
      if (e.stateT > 0.62 || e.y > e.cy + 240 || e.x < e.boundsMin - 60 || e.x > e.boundsMax + 60) {
        e.state = 'return'; e.cooldown = 1.5;
      }
    } else if (e.state === 'return') {
      var hx = e.cx + Math.sin(e.orbitT * 0.8 + e.ph) * e.rangeX - e.w / 2;
      var hy = e.cy + Math.sin(e.orbitT * 1.5 + e.ph * 1.2) * e.rangeY - e.h / 2;
      var rx = hx - e.x, ry = hy - e.y;
      var rl = Math.sqrt(rx * rx + ry * ry) || 1;
      var rs = 230 * dt;
      if (rl <= rs + 4) { e.x = hx; e.y = hy; e.state = 'idle'; }
      else { e.x += rx / rl * rs; e.y += ry / rl * rs; e.facing = rx >= 0 ? 1 : -1; }
    }
  }

  /* ---------------------------------------------------------- ALABARDEIRO */
  function updateAlabardeiro(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    if (e.cooldown > 0) e.cooldown -= dt;
    var dx = pc.x - cxOf(e), dy = pc.y - cyOf(e);
    var aggro = !p.dead && Math.abs(dx) < 235 && Math.abs(e.floorY - (p.y + p.h)) < 85;
    if (e.attackT > 0) {
      e.attackT -= dt; e.vx = 0;
      if (e.attackT > 0.02 && !e.hitDone) {
        var ax = e.facing > 0 ? cxOf(e) + 4 : cxOf(e) - 112;
        if (overlapPlayer(g, ax, e.floorY - 84, 108, 80)) {
          if (hurtPlayer(e, g, 1)) e.hitDone = true;
        }
      }
      if (e.attackT <= 0) e.state = 'idle';
    } else if (e.windupT > 0) {
      e.windupT -= dt; e.vx = 0;
      if (aggro) faceX(e, pc.x);
      if (e.windupT <= 0) {
        e.attackT = 0.27; e.hitDone = false; e.state = 'attack';
        if (g.sfx) g.sfx('swing');
      }
    } else if (aggro) {
      faceX(e, pc.x);
      if (Math.abs(dx) < 128 && Math.abs(dy) < 78 && e.cooldown <= 0) {
        e.windupT = 0.62; e.cooldown = 1.35; e.state = 'windup'; e.vx = 0;
      } else if (Math.abs(dx) > 86) {
        e.vx = e.facing * 44;
      } else e.vx = 0;
    } else {
      e.vx = e.patrolDir * 35;
      e.facing = e.patrolDir;
    }
    e.x += e.vx * dt;
    clampToPatrol(e);
  }

  /* ------------------------------------------------------------- BESTEIRO */
  function updateBesteiro(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    if (e.cooldown > 0) e.cooldown -= dt;
    var dx = pc.x - cxOf(e), dy = pc.y - cyOf(e);
    var aggro = !p.dead && Math.abs(dx) < 560 && Math.abs(dy) < 260;
    if (e.attackT > 0) {
      e.attackT -= dt; e.vx = 0;
      if (e.attackT <= 0) e.state = 'idle';
      return;
    }
    if (e.windupT > 0) {
      e.windupT -= dt; e.vx = 0;
      faceX(e, pc.x);
      if (e.windupT <= 0) {
        e.attackT = 0.26; e.state = 'shoot';
        // mantém o ângulo telegrafado durante o windup (leve correção)
        var sx = cxOf(e) + e.facing * 28, sy = e.y + 39;
        var tx = pc.x - sx, ty = pc.y - 2 - sy;
        var l = Math.sqrt(tx * tx + ty * ty) || 1;
        var sp = 435;
        if (g.spawnProjectile) g.spawnProjectile({
          kind: 'bolt', x: sx - 17, y: sy - 5, w: 34, h: 10,
          vx: tx / l * sp, vy: ty / l * sp, life: 3.2, dmg: 1, cutable: true,
          gravity: 0, seed: e.spawnX
        });
        if (g.sfx) g.sfx('shoot');
      }
      return;
    }
    if (aggro) {
      faceX(e, pc.x);
      if (e.cooldown <= 0) {
        e.windupT = 0.86; e.cooldown = 1.95; e.state = 'windup'; e.vx = 0;
      } else if (Math.abs(dx) < 108) {
        // recua um pouco mantendo distância
        e.vx = -e.facing * 46;
      } else e.vx = 0;
    } else {
      e.vx = e.patrolDir * 34; e.facing = e.patrolDir;
    }
    e.x += e.vx * dt;
    clampToPatrol(e);
  }

  /* ------------------------------------------------------------- ESPECTRO */
  function updateEspectro(e, dt, g) {
    var p = g.player, pc = playerCenter(g);
    if (e.cooldown > 0) e.cooldown -= dt;
    var ddx = pc.x - cxOf(e), ddy = (pc.y - 6) - cyOf(e);
    var dist = Math.sqrt(ddx * ddx + ddy * ddy) || 1;

    if (e.attackT > 0) {
      e.attackT -= dt;
      e.x += e.vx * dt; e.y += e.vy * dt;
      e.vx *= Math.pow(0.08, dt); e.vy *= Math.pow(0.08, dt);
      if (!e.hitDone && overlapPlayer(g, e.x + 4, e.y + 8, e.w - 8, e.h - 10)) {
        if (hurtPlayer(e, g, 1)) e.hitDone = true;
      }
      if (e.attackT <= 0) e.state = 'idle';
    } else if (e.windupT > 0) {
      e.windupT -= dt; e.vx = 0; e.vy = 0;
      faceX(e, pc.x);
      if (e.windupT <= 0 && !p.dead) {
        var l = dist || 1;
        var sp = 305;
        e.vx = ddx / l * sp; e.vy = ddy / l * sp;
        e.facing = ddx >= 0 ? 1 : -1;
        e.attackT = 0.34; e.state = 'lunge'; e.hitDone = false;
        if (g.sfx) g.sfx('swing2');
      }
    } else if (!p.dead) {
      // persegue lentamente, sem respeitar paredes
      var spx = 54, spy = 38;
      e.vx = Math.abs(ddx) > 10 ? (ddx > 0 ? spx : -spx) : 0;
      e.vy = Math.abs(ddy) > 10 ? (ddy > 0 ? spy : -spy) : 0;
      e.x += e.vx * dt; e.y += e.vy * dt;
      faceX(e, pc.x);
      if (dist < 168 && e.cooldown <= 0) {
        e.windupT = 0.52; e.cooldown = 1.35; e.state = 'windup';
      }
    }
    // confina a uma região ao redor do ponto de origem
    var minX = e.cx - e.rangeX - 170, maxX = e.cx + e.rangeX + 170;
    var minY = Math.min(e.cy - 90, e.cy - e.rangeY - 80);
    var maxY = e.floorY - e.h - 12;
    if (e.x < minX) { e.x = minX; if (e.vx < 0) e.vx = 0; }
    if (e.x + e.w > maxX + 60) { e.x = maxX + 60 - e.w; if (e.vx > 0) e.vx = 0; }
    if (e.y < minY) { e.y = minY; if (e.vy < 0) e.vy = 0; }
    if (e.y > maxY) { e.y = maxY; if (e.vy > 0) e.vy = 0; }
  }

  var UPDATERS = {
    rat: updateRat, crow: updateCrow, capanga: updateCapanga, duende: updateDuende,
    bruxa: updateBruxa, gargula: updateGargula, alabardeiro: updateAlabardeiro,
    besteiro: updateBesteiro, espectro: updateEspectro
  };

  function update(e, dt, g) {
    if (!e) return;
    if (e.dead) { e.deadTimer += dt; return; }
    e.animT += dt;
    if (e.hurtT > 0) e.hurtT = Math.max(0, e.hurtT - dt);
    if (e.flashT > 0) e.flashT = Math.max(0, e.flashT - dt);
    var fn = UPDATERS[e.type];
    if (fn) fn(e, dt, g);
  }

  window.REntities = {
    create: create,
    update: update,
    hit: hit,
    _cfg: CFG,
    _util: { aabb: aabb, overlapPlayer: overlapPlayer }
  };
})();
