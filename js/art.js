/* ==========================================================================
   Arte procedural — RENEGADO
   Tudo é desenhado em Canvas 2D, sem imagens externas.
   ========================================================================== */
(function () {
  'use strict';

  var VIEW_W = 960, VIEW_H = 540, TAU = Math.PI * 2;

  /* ---------- Utilidades ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function ell(ctx, x, y, rx, ry, fill, stroke, lw) {
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }
  function circ(ctx, x, y, r, fill, stroke, lw) { ell(ctx, x, y, r, r, fill, stroke, lw); }
  function line(ctx, x1, y1, x2, y2, color, lw, cap) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = color; ctx.lineWidth = lw || 2; ctx.lineCap = cap || 'round'; ctx.stroke();
  }
  function poly(ctx, pts, fill, stroke, lw) {
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.lineJoin = 'round'; ctx.stroke(); }
  }
  function glow(ctx, x, y, r, rgb, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
    g.addColorStop(0.45, 'rgba(' + rgb + ',' + (alpha * 0.38) + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  function withAlpha(hex, a) {
    // hex no formato #rrggbb
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function hash(n) {
    var s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }
  function drawTile(ctx, tileW, offset, fn) {
    var start = -(((offset % tileW) + tileW) % tileW) - tileW;
    for (var x = start; x < VIEW_W + 4; x += tileW) {
      ctx.save(); ctx.translate(x, 0); fn(ctx); ctx.restore();
    }
  }

  /* ======================================================================
     CÉU
     ====================================================================== */
  var SKY = {
    street: {
      stops: [[0, '#040713'], [0.35, '#0c1730'], [0.68, '#24254a'], [0.88, '#52324a'], [1, '#74464a']],
      moon: { x: 748, y: 116, r: 52, color: '#f6e7c2', shade: '#d8c49a', glow: '242,214,158', gr: 190 },
      stars: 110, cloud: 'rgba(28, 34, 66, 0.55)', cloudHl: 'rgba(160, 150, 190, 0.12)'
    },
    market: {
      stops: [[0, '#0e0820'], [0.32, '#28143e'], [0.62, '#552451'], [0.84, '#8a3f4e'], [1, '#b35f45']],
      moon: { x: 212, y: 122, r: 46, color: '#ffe0a8', shade: '#e5b77c', glow: '255,188,132', gr: 175 },
      stars: 85, cloud: 'rgba(58, 26, 70, 0.58)', cloudHl: 'rgba(255, 170, 150, 0.12)'
    },
    castle: {
      stops: [[0, '#0d050b'], [0.3, '#2a0b15'], [0.6, '#571720'], [0.82, '#95351f'], [1, '#c25c2c']],
      moon: { x: 752, y: 112, r: 62, color: '#ff9a62', shade: '#d15e3e', glow: '255,104,58', gr: 210 },
      stars: 30, cloud: 'rgba(26, 8, 14, 0.7)', cloudHl: 'rgba(255, 120, 70, 0.14)'
    }
  };

  var skyCache = {};
  function getSky(theme) {
    if (skyCache[theme]) return skyCache[theme];
    var cfg = SKY[theme] || SKY.street;
    var rng = mulberry32(theme === 'street' ? 1337 : theme === 'market' ? 4242 : 9001);
    var stars = [];
    for (var i = 0; i < cfg.stars; i++) {
      stars.push({ x: rng() * VIEW_W, y: rng() * 300, r: 0.5 + rng() * 1.5, p: rng() * TAU, s: 0.5 + rng() * 2.2, warm: rng() < 0.25 });
    }
    var clouds = [];
    for (var c = 0; c < 7; c++) {
      clouds.push({ x: rng() * (VIEW_W + 300), y: 60 + rng() * 160, w: 140 + rng() * 170, h: 16 + rng() * 16, sp: 2 + rng() * 5, a: 0.45 + rng() * 0.4, layer: rng() < 0.5 ? 0 : 1 });
    }
    var craters = [];
    for (var k = 0; k < 7; k++) {
      craters.push({ x: (rng() - 0.5) * 1.25, y: (rng() - 0.5) * 1.25, r: 0.08 + rng() * 0.16, a: 0.25 + rng() * 0.25 });
    }
    skyCache[theme] = { cfg: cfg, stars: stars, clouds: clouds, craters: craters };
    return skyCache[theme];
  }

  function drawSky(ctx, theme, time) {
    var sky = getSky(theme), cfg = sky.cfg;
    var g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    cfg.stops.forEach(function (s) { g.addColorStop(s[0], s[1]); });
    ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // estrelas
    for (var i = 0; i < sky.stars.length; i++) {
      var s = sky.stars[i];
      var tw = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * s.s + s.p));
      ctx.fillStyle = s.warm ? 'rgba(255,214,160,' + (tw * 0.8) + ')' : 'rgba(216,226,255,' + (tw * 0.8) + ')';
      ctx.fillRect(s.x, s.y, s.r, s.r);
    }

    // luar
    var m = cfg.moon;
    glow(ctx, m.x, m.y, m.gr, m.glow, theme === 'castle' ? 0.3 : 0.22);
    circ(ctx, m.x, m.y, m.r + 5, 'rgba(' + m.glow + ',0.14)');
    circ(ctx, m.x, m.y, m.r, m.color);
    // sombreamento da lua
    ctx.save();
    ctx.beginPath(); ctx.arc(m.x, m.y, m.r - 0.5, 0, TAU); ctx.clip();
    circ(ctx, m.x + m.r * 0.42, m.y + m.r * 0.25, m.r * 0.92, m.shade);
    for (var k = 0; k < sky.craters.length; k++) {
      var cr = sky.craters[k];
      circ(ctx, m.x + cr.x * m.r, m.y + cr.y * m.r, cr.r * m.r, 'rgba(60,40,50,' + cr.a * 0.55 + ')');
    }
    ctx.restore();

    // nuvens
    for (var c = 0; c < sky.clouds.length; c++) {
      var cl = sky.clouds[c];
      var cx = ((cl.x - time * cl.sp) % (VIEW_W + 320) + (VIEW_W + 320)) % (VIEW_W + 320) - 160;
      ctx.save();
      ctx.fillStyle = theme === 'castle' ? cfg.cloudHl : cfg.cloud;
      ctx.globalAlpha = cl.a;
      ell(ctx, cx, cl.y, cl.w * 0.5, cl.h * 0.6, ctx.fillStyle);
      ell(ctx, cx - cl.w * 0.22, cl.y + cl.h * 0.25, cl.w * 0.32, cl.h * 0.5, ctx.fillStyle);
      ell(ctx, cx + cl.w * 0.24, cl.y - cl.h * 0.15, cl.w * 0.35, cl.h * 0.62, ctx.fillStyle);
      if (theme === 'castle') {
        ctx.globalAlpha = cl.a * 0.5;
        ell(ctx, cx - cl.w * 0.05, cl.y - cl.h * 0.3, cl.w * 0.3, cl.h * 0.35, cfg.cloud);
      }
      ctx.restore();
    }
  }

  /* ======================================================================
     CONSTRUÇÕES DE FUNDO — RUA E FEIRA
     ====================================================================== */
  var PAL_STREET_MID = [
    { wall: '#3a3147', roof: '#291c2c', base: '#1d2235', timber: '#17121a', trim: '#62536c', hi: '#554763' },
    { wall: '#46343d', roof: '#33212a', base: '#1f2232', timber: '#1a1217', trim: '#765c5d', hi: '#5c434b' },
    { wall: '#30374f', roof: '#1f283d', base: '#1b2134', timber: '#13141f', trim: '#566181', hi: '#454f70' },
    { wall: '#433a39', roof: '#3a2527', base: '#222333', timber: '#1a1414', trim: '#715f55', hi: '#5a4e49' },
    { wall: '#3c3048', roof: '#2c1d33', base: '#1e2036', timber: '#18121d', trim: '#6c5883', hi: '#514165' }
  ];
  var PAL_STREET_NEAR = [
    { wall: '#0a0e1c', roof: '#070a14', base: '#090c17', timber: '#05070d', trim: '#141a2c', hi: '#101627' },
    { wall: '#0c101f', roof: '#080b16', base: '#080b14', timber: '#05060c', trim: '#161c30', hi: '#11182a' }
  ];
  var PAL_MARKET_MID = [
    { wall: '#4b2b56', roof: '#2c2a55', base: '#27203b', timber: '#1c1122', trim: '#8a5f93', hi: '#61386d' },
    { wall: '#5b344b', roof: '#3d2449', base: '#2b2038', timber: '#20131f', trim: '#9c627d', hi: '#703f59' },
    { wall: '#3b365e', roof: '#27515c', base: '#232342', timber: '#17152b', trim: '#6876ad', hi: '#4b4778' },
    { wall: '#523652', roof: '#4a263f', base: '#2a203a', timber: '#1d1122', trim: '#94648b', hi: '#6a4168' },
    { wall: '#41315c', roof: '#2c2b58', base: '#241f3e', timber: '#17132b', trim: '#7465a6', hi: '#53407a' }
  ];
  var PAL_MARKET_NEAR = [
    { wall: '#130e24', roof: '#0d0a1b', base: '#0c0a18', timber: '#080612', trim: '#1c1533', hi: '#181029' },
    { wall: '#171026', roof: '#100b1c', base: '#0d0a17', timber: '#090711', trim: '#211736', hi: '#1c132c' }
  ];
  var WIN_COLORS = [
    ['#ffe29a', '#ffb347', '#c46a22'],
    ['#ffd2a1', '#ff8c5a', '#a34a35']
  ];

  function makeBuildings(seed, tileW, o) {
    var rng = mulberry32(seed), list = [], x = 0, guard = 0;
    while (x < tileW - 20 && guard++ < 80) {
      var w = Math.round(o.minW + rng() * (o.maxW - o.minW));
      if (tileW - (x + w) < o.minW * 0.8) w = tileW - x;
      var wallH = Math.round(o.minH + rng() * (o.maxH - o.minH));
      var roofH = Math.round(o.roofMin + rng() * (o.roofMax - o.roofMin));
      var cols = Math.max(2, Math.floor((w - 22) / o.winGap));
      var rows = Math.max(o.rowsMin, Math.floor((wallH - 44) / o.rowH));
      var marginX = (w - cols * o.winGap) / 2;
      var rowStep = (wallH - 44) / rows;
      var windows = [];
      for (var r = 0; r < rows; r++) {
        for (var c = 0; c < cols; c++) {
          windows.push({
            x: Math.round(marginX + c * o.winGap + (o.winGap - o.winW) / 2),
            y: Math.round(-wallH + 34 + r * rowStep + (rowStep - o.winH) * 0.22),
            w: o.winW, h: o.winH,
            lit: rng() < o.lit, color: rng() < 0.72 ? 0 : 1, phase: rng() * 6.28, flick: 0.6 + rng() * 0.8
          });
        }
      }
      var b = {
        x: x, w: w, wallH: wallH, roofH: roofH,
        roof: o.gable ? (rng() < o.gableChance ? 'gable' : 'flat') : 'flat',
        palette: o.palettes[Math.floor(rng() * o.palettes.length)],
        windows: windows, rows: rows, rowStep: rowStep,
        lean: (rng() - 0.5) * (o.leanMax || 0),
        chimney: rng() < (o.chimneyChance || 0) ? { x: 18 + rng() * (w - 44), w: 16 + rng() * 6, h: 26 + rng() * 18, phase: rng() * 6.28, lit: rng() < 0.4 } : null,
        sign: (o.signs && rng() < o.signChance) ? { x: 16 + rng() * (w - 54), y: -wallH * (0.45 + rng() * 0.2), icon: Math.floor(rng() * 4) } : null,
        attic: roofH > 46 && rng() < 0.7 ? { lit: rng() < 0.45, phase: rng() * 6.28 } : null,
        braces: rng() < 0.62
      };
      if (o.gable) { b.roofH += 8; }
      list.push(b);
      var gap = 0;
      if (o.gapChance && rng() < o.gapChance) gap = Math.round(o.gapMin + rng() * (o.gapMax - o.gapMin));
      x += w + gap;
      if (x >= tileW - 10) break;
    }
    return list;
  }

  function drawWindow(ctx, win, time, pal, detail, colorSet) {
    var cols = colorSet || WIN_COLORS[win.color || 0];
    if (win.lit) {
      var fl = 0.8 + 0.2 * Math.sin(time * 2.8 * win.flick + win.phase);
      ctx.fillStyle = 'rgba(255,180,80,' + (0.13 * fl) + ')';
      ctx.fillRect(win.x - 5, win.y - 5, win.w + 10, win.h + 10);
      if (detail && win.w > 11) glow(ctx, win.x + win.w / 2, win.y + win.h * 0.55, win.w * 2.6, '255,170,80', 0.12 * fl);
      var g = ctx.createLinearGradient(0, win.y, 0, win.y + win.h);
      g.addColorStop(0, cols[0]); g.addColorStop(0.55, cols[1]); g.addColorStop(1, cols[2]);
      ctx.fillStyle = g; ctx.fillRect(win.x, win.y, win.w, win.h);
      // silhueta de um morador / vaso
      if (win.lit && win.w > 12 && ((win.x * 7 + win.y * 3) % 5 < 1.6)) {
        ctx.fillStyle = 'rgba(35, 16, 24, 0.55)';
        ctx.fillRect(win.x + win.w * 0.55, win.y + win.h * 0.38, win.w * 0.22, win.h * 0.62);
        ctx.beginPath(); ctx.arc(win.x + win.w * 0.66, win.y + win.h * 0.38, win.w * 0.17, 0, TAU); ctx.fill();
      }
    } else {
      var gd = ctx.createLinearGradient(0, win.y, 0, win.y + win.h);
      gd.addColorStop(0, '#0b1020'); gd.addColorStop(1, '#060913');
      ctx.fillStyle = gd; ctx.fillRect(win.x, win.y, win.w, win.h);
      ctx.fillStyle = 'rgba(150,180,230,0.10)';
      ctx.beginPath(); ctx.moveTo(win.x + 2, win.y + 2); ctx.lineTo(win.x + win.w * 0.6, win.y + 2); ctx.lineTo(win.x + 2, win.y + win.h * 0.65); ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = pal.timber; ctx.lineWidth = 3; ctx.strokeRect(win.x - 1, win.y - 1, win.w + 2, win.h + 2);
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(win.x + win.w / 2, win.y); ctx.lineTo(win.x + win.w / 2, win.y + win.h);
    ctx.moveTo(win.x, win.y + win.h * 0.46); ctx.lineTo(win.x + win.w, win.y + win.h * 0.46); ctx.stroke();
  }

  function drawSign(ctx, b, time) {
    var s = b.sign, pal = b.palette;
    var ax = s.x, ay = s.y;
    line(ctx, ax, ay - 22, ax + 34, ay - 22, '#171019', 4);
    line(ctx, ax + 4, ay - 22, ax + 4, ay - 4, '#2a1d20', 2);
    line(ctx, ax + 26, ay - 22, ax + 26, ay - 4, '#2a1d20', 2);
    var sw = 28, sh = 24;
    rr(ctx, ax + 2, ay - 4, sw, sh, 3);
    ctx.fillStyle = '#2c1e1d'; ctx.fill();
    ctx.strokeStyle = '#c08a4a'; ctx.lineWidth = 2; ctx.stroke();
    // ícone do letreiro
    ctx.save(); ctx.translate(ax + 16, ay + 8); ctx.strokeStyle = '#e6b765'; ctx.fillStyle = '#e6b765'; ctx.lineWidth = 2;
    if (s.icon === 0) { // caneca
      ctx.strokeRect(-5, -5, 8, 10); ctx.beginPath(); ctx.arc(4, 0, 3.2, -1.2, 1.2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-5, -5); ctx.quadraticCurveTo(-2, -8, 3, -6); ctx.stroke();
    } else if (s.icon === 1) { // chave
      ctx.beginPath(); ctx.arc(-4, 0, 3.5, 0, TAU); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(8, 0); ctx.moveTo(5, 0); ctx.lineTo(5, 4); ctx.moveTo(8, 0); ctx.lineTo(8, 3); ctx.stroke();
    } else if (s.icon === 2) { // espada
      ctx.beginPath(); ctx.moveTo(-7, 6); ctx.lineTo(6, -7); ctx.moveTo(3, -7); ctx.lineTo(7, -7); ctx.lineTo(7, -3); ctx.moveTo(-7, 2); ctx.lineTo(-3, 6); ctx.stroke();
    } else { // ferradura
      ctx.beginPath(); ctx.arc(0, 1, 5.5, Math.PI * 0.85, Math.PI * 2.15); ctx.stroke();
    }
    ctx.restore();
    if (s.icon !== 2) line(ctx, ax + 16, ay - 22, ax + 16, ay - 4, '#2a1d20', 2);
  }

  function drawBuilding(ctx, b, baseY, time, palettes, detail) {
    var pal = b.palette;
    ctx.save();
    ctx.translate(b.x, baseY);
    if (b.lean) ctx.rotate(b.lean);

    // parede
    var g = ctx.createLinearGradient(0, -b.wallH, 0, 0);
    g.addColorStop(0, pal.hi || pal.wall); g.addColorStop(0.35, pal.wall); g.addColorStop(1, pal.wall);
    ctx.fillStyle = g; ctx.fillRect(0, -b.wallH, b.w, b.wallH);

    // base de pedra
    ctx.fillStyle = pal.base; ctx.fillRect(0, -30, b.w, 30);
    if (detail) {
      ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = 1.5;
      for (var sy = -22; sy < 0; sy += 9) { ctx.beginPath(); ctx.moveTo(0, sy); ctx.lineTo(b.w, sy); ctx.stroke(); }
      for (var sx = 10; sx < b.w; sx += 26) { ctx.beginPath(); ctx.moveTo(sx, -30); ctx.lineTo(sx, 0); ctx.stroke(); }
    }

    // madeiramento (enxaimel)
    ctx.fillStyle = pal.timber;
    ctx.fillRect(0, -b.wallH, 5, b.wallH - 30);
    ctx.fillRect(b.w - 5, -b.wallH, 5, b.wallH - 30);
    ctx.fillRect(0, -b.wallH, b.w, 6);
    ctx.fillRect(0, -30, b.w, 5);
    var r, by;
    for (r = 1; r < b.rows; r++) {
      by = -b.wallH + 28 + r * b.rowStep;
      if (by < -30) ctx.fillRect(0, by, b.w, 4);
    }
    if (b.braces) {
      var midX = b.w / 2;
      ctx.strokeStyle = pal.timber; ctx.lineWidth = 4; ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(4, -30); ctx.lineTo(midX, -30 - Math.min(b.rowStep, 58) * 0.85);
      ctx.moveTo(b.w - 4, -30); ctx.lineTo(midX, -30 - Math.min(b.rowStep, 58) * 0.85);
      ctx.stroke();
    }
    ctx.fillStyle = pal.timber; ctx.fillRect(b.w / 2 - 2, -b.wallH + 6, 4, 24);

    // janelas
    for (var i = 0; i < b.windows.length; i++) drawWindow(ctx, b.windows[i], time, pal, detail);

    // telhado
    if (b.roof === 'gable') {
      var topY = -b.wallH, peakY = -b.wallH - b.roofH;
      ctx.beginPath();
      ctx.moveTo(-10, topY + 2); ctx.lineTo(b.w * 0.5, peakY); ctx.lineTo(b.w + 10, topY + 2); ctx.closePath();
      ctx.fillStyle = pal.roof; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 3; ctx.stroke();
      // telhas
      if (detail) {
        ctx.strokeStyle = 'rgba(0,0,0,0.24)'; ctx.lineWidth = 1.5;
        for (var t = 1; t <= 3; t++) {
          var f = t / 4;
          var yy = peakY + (topY - peakY) * f;
          var xl = b.w * 0.5 - (b.w * 0.5 + 10) * f, xr = b.w * 0.5 + (b.w * 0.5 + 10) * f;
          ctx.beginPath(); ctx.moveTo(xl, yy); ctx.lineTo(xr, yy); ctx.stroke();
        }
        // cumeeira
        ctx.strokeStyle = pal.trim; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(-10, topY + 1); ctx.lineTo(b.w * 0.5, peakY + 1); ctx.stroke();
      }
      // janela do sótão
      if (b.attic) {
        var ax = b.w * 0.5, ay = peakY + b.roofH * 0.56;
        ctx.fillStyle = b.attic.lit ? '#ffc46a' : '#0a0e1a';
        ctx.fillRect(ax - 6, ay - 8, 12, 14);
        ctx.strokeStyle = pal.timber; ctx.lineWidth = 2.5; ctx.strokeRect(ax - 6, ay - 8, 12, 14);
        if (detail) {
          ctx.strokeStyle = '#1a1118'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(ax, ay - 8); ctx.lineTo(ax, ay + 6); ctx.moveTo(ax - 6, ay - 1); ctx.lineTo(ax + 6, ay - 1); ctx.stroke();
          if (b.attic.lit) glow(ctx, ax, ay, 24, '255,170,80', 0.15);
        }
      }
    } else {
      var ty = -b.wallH - 12;
      ctx.fillStyle = pal.roof; ctx.fillRect(-6, ty, b.w + 12, 14);
      ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 2.5; ctx.strokeRect(-6, ty, b.w + 12, 14);
      if (detail) {
        ctx.fillStyle = pal.roof;
        for (var cx = -2; cx < b.w - 6; cx += 26) ctx.fillRect(cx + 2, ty - 8, 14, 9);
      }
    }

    // chaminé
    if (b.chimney) {
      var ch = b.chimney;
      var roofRef = b.roof === 'gable' ? -b.wallH - b.roofH * 0.2 : -b.wallH - 14;
      ctx.fillStyle = pal.base; ctx.fillRect(ch.x, roofRef - ch.h, ch.w, ch.h + 6);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(ch.x - 2, roofRef - ch.h - 4, ch.w + 4, 5);
      if (detail) {
        for (var k = 0; k < 4; k++) {
          var ph = (time * 0.32 + ch.phase + k * 0.25) % 1;
          ctx.fillStyle = 'rgba(170,160,190,' + ((1 - ph) * 0.2) + ')';
          circ(ctx, ch.x + ch.w / 2 + Math.sin(ph * 4 + k) * 5, roofRef - ch.h - 6 - ph * 30, 3 + ph * 7, ctx.fillStyle);
        }
      }
    }

    // placa
    if (b.sign) drawSign(ctx, b, time);
    ctx.restore();
  }

  /* ---------- Camada distante: silhueta de telhados e torres ---------- */
  function drawRoofline(ctx, baseY, color, seed, o) {
    var rng = mulberry32(seed), x = -20;
    ctx.fillStyle = color;
    while (x < 2460) {
      var w = 50 + rng() * 110, h = (o ? o.hMin : 22) + rng() * (o ? (o.hMax - o.hMin) : 46);
      if (rng() < 0.2) { // torre
        var tw = 26 + rng() * 26, th = 70 + rng() * 80;
        ctx.fillRect(x, baseY - th, tw, th + 80);
        ctx.beginPath(); ctx.moveTo(x - 5, baseY - th); ctx.lineTo(x + tw / 2, baseY - th - 36 - rng() * 30); ctx.lineTo(x + tw + 5, baseY - th); ctx.closePath(); ctx.fill();
        x += tw + 8;
      } else {
        ctx.fillRect(x, baseY - h, w, h + 80);
        if (rng() < 0.7) {
          ctx.beginPath(); ctx.moveTo(x - 5, baseY - h); ctx.lineTo(x + w / 2, baseY - h - 18 - rng() * 26); ctx.lineTo(x + w + 5, baseY - h); ctx.closePath(); ctx.fill();
        }
        if (rng() < 0.35) ctx.fillRect(x + w * 0.3, baseY - h - 22, 10, 24);
        x += w + (rng() < 0.3 ? 4 + rng() * 20 : -6);
      }
    }
  }

  function drawStreetFar(ctx, time) {
    drawRoofline(ctx, 438, '#111c34', 71, { hMin: 24, hMax: 64 });
    // catedral ao longe
    ctx.fillStyle = '#0e1830';
    ctx.fillRect(320, 330, 130, 130);
    ctx.beginPath(); ctx.moveTo(300, 330); ctx.lineTo(385, 236); ctx.lineTo(470, 330); ctx.closePath(); ctx.fill();
    ctx.fillRect(360, 270, 50, 80); ctx.beginPath(); ctx.moveTo(360, 270); ctx.lineTo(385, 180); ctx.lineTo(410, 270); ctx.closePath(); ctx.fill();
    // janela rosácea
    circ(ctx, 385, 366, 15, 'rgba(255,176,86,0.35)');
    circ(ctx, 385, 366, 7, 'rgba(255,208,130,0.65)');
    glow(ctx, 385, 366, 46, '255,170,80', 0.1);
    // segundo campanário
    ctx.fillStyle = '#0c1529';
    ctx.fillRect(1260, 300, 70, 170); ctx.beginPath(); ctx.moveTo(1252, 300); ctx.lineTo(1295, 214); ctx.lineTo(1338, 300); ctx.closePath(); ctx.fill();
    glow(ctx, 1295, 340, 30, '255,170,80', 0.08);
  }

  function drawStreetLayer(ctx, list, baseY, time, palettes, detail, count) {
    for (var c = 0; c < count; c++) {
      // desenha os mais altos primeiro
    }
    for (var i = 0; i < list.length; i++) drawBuilding(ctx, list[i], baseY, time, palettes, detail);
  }

  /* ---------- Bunting (bandeirinhas) da feira ---------- */
  var BUNTING_COLORS = ['#e6685e', '#f2c15b', '#59b7ad', '#b276c9', '#e9964e'];
  function drawBunting(ctx, tileW, time, baseY, sag, span, y0) {
    for (var x0 = -span * 0.4; x0 < tileW + span; x0 += span) {
      var x1 = x0 + span;
      var cxp = (x0 + x1) / 2, cyp = y0 + sag * 2;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cxp, cyp, x1, y0);
      ctx.strokeStyle = 'rgba(20, 12, 24, 0.85)'; ctx.lineWidth = 2; ctx.stroke();
      var n = 9;
      for (var i = 1; i < n; i++) {
        var t = i / n;
        var px = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cxp + t * t * x1;
        var py = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cyp + t * t * y0;
        var sway = Math.sin(time * 1.8 + i * 0.7 + x0 * 0.01) * 2.2;
        ctx.save(); ctx.translate(px, py + 1); ctx.rotate(sway * 0.03);
        ctx.fillStyle = BUNTING_COLORS[(i + Math.floor(x0 / span)) % BUNTING_COLORS.length];
        ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(7, 0); ctx.lineTo(0, 15 + (i % 2) * 3); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(20,10,24,0.45)'; ctx.lineWidth = 1; ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawMarketsFar(ctx, time) {
    drawRoofline(ctx, 440, '#241638', 144, { hMin: 26, hMax: 70 });
    // torre do relógio torta
    ctx.save(); ctx.translate(760, 438); ctx.rotate(-0.035);
    ctx.fillStyle = '#1d1332'; ctx.fillRect(-34, -180, 68, 190);
    ctx.beginPath(); ctx.moveTo(-42, -180); ctx.lineTo(0, -250); ctx.lineTo(42, -180); ctx.closePath(); ctx.fill();
    circ(ctx, 0, -150, 16, '#3a2647'); circ(ctx, 0, -150, 12, 'rgba(255,208,130,0.75)');
    line(ctx, 0, -150, 0, -158, '#3a2040', 2.5); line(ctx, 0, -150, 7, -146, '#3a2040', 2.5);
    glow(ctx, 0, -150, 46, '255,180,100', 0.14);
    ctx.restore();
  }

  function drawMarketNear(ctx, time) {
    // barracas escuras em silhueta
    var spots = [140, 560, 980, 1460, 1880];
    for (var i = 0; i < spots.length; i++) {
      var x = spots[i], h = 74 + (i % 2) * 18;
      ctx.fillStyle = '#0c0918';
      ctx.fillRect(x, 478 - h, 6, h); ctx.fillRect(x + 118, 478 - h, 6, h);
      ctx.beginPath(); ctx.moveTo(x - 14, 478 - h + 8); ctx.lineTo(x + 42, 478 - h - 16); ctx.lineTo(x + 82, 478 - h - 16); ctx.lineTo(x + 138, 478 - h + 8); ctx.closePath(); ctx.fill();
      ctx.fillRect(x - 4, 478 - 36, 132, 8); ctx.fillRect(x + 10, 478 - 28, 5, 28); ctx.fillRect(x + 108, 478 - 28, 5, 28);
      // lamparina
      var lx = x + 62, ly = 478 - h + 12;
      glow(ctx, lx, ly, 48, '255,170,110', 0.16 + 0.04 * Math.sin(time * 4 + i));
      circ(ctx, lx, ly, 4.5, '#ffd08a');
    }
  }

  function drawLanternsInSky(ctx, time) {
    for (var i = 0; i < 6; i++) {
      var bx = 60 + hash(i * 7.3) * 840;
      var by = 120 + hash(i * 3.1 + 2) * 160 - ((time * (5 + i) + i * 37) % 60) * 0.25;
      var sx = (bx + Math.sin(time * 0.5 + i) * 10) % 960;
      var r = 5 + hash(i + 9) * 4;
      glow(ctx, sx, by, r * 6, '255,180,100', 0.18);
      rr(ctx, sx - r * 0.72, by - r * 0.9, r * 1.44, r * 1.8, 2);
      ctx.fillStyle = '#ffbe74'; ctx.fill();
      ctx.fillStyle = 'rgba(180,70,50,0.65)'; ctx.fillRect(sx - r * 0.72, by - r * 1.1, r * 1.44, r * 0.32);
    }
  }

  /* ======================================================================
     CASTELO — FUNDO DA FASE 3
     ====================================================================== */
  function crenels(ctx, x, y, w, step, mh, fill) {
    ctx.fillStyle = fill;
    for (var cx = x; cx < x + w - 8; cx += step) ctx.fillRect(cx, y - mh, step * 0.56, mh + 2);
  }
  function farTower(ctx, x, w, topY, baseY, roofH, body, roof, opts) {
    opts = opts || {};
    ctx.fillStyle = body; ctx.fillRect(x, topY, w, baseY - topY);
    crenels(ctx, x, topY, w, Math.max(12, w / 5), 10, body);
    if (roofH > 0) {
      ctx.fillStyle = roof;
      ctx.beginPath(); ctx.moveTo(x - 8, topY); ctx.lineTo(x + w / 2, topY - roofH); ctx.lineTo(x + w + 8, topY); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(255,130,80,0.15)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 8, topY); ctx.lineTo(x + w / 2, topY - roofH); ctx.stroke();
      if (opts.flag) {
        line(ctx, x + w / 2, topY - roofH, x + w / 2, topY - roofH - 24, '#1b0b12', 2);
        var fw = 22, fh = 11, fy = topY - roofH - 22, sw = Math.sin(opts.time * 3 + x) * 2.5;
        ctx.beginPath(); ctx.moveTo(x + w / 2, fy); ctx.quadraticCurveTo(x + w / 2 + fw * 0.5, fy + sw, x + w / 2 + fw, fy + 2); ctx.lineTo(x + w / 2 + fw * 0.86, fy + fh); ctx.quadraticCurveTo(x + w / 2 + fw * 0.4, fy + fh + sw, x + w / 2, fy + fh); ctx.closePath();
        ctx.fillStyle = '#8f1d27'; ctx.fill();
      }
    }
    // frestas iluminadas
    var n = opts.slits || 2;
    for (var i = 0; i < n; i++) {
      var sy = topY + 26 + i * 48;
      if (sy > baseY - 30) break;
      ctx.fillStyle = 'rgba(255,152,72,' + (0.55 + 0.2 * Math.sin(opts.time * 2 + i + x)) + ')';
      rr(ctx, x + w / 2 - 3, sy, 6, 16, 3); ctx.fill();
      if (i === 0) glow(ctx, x + w / 2, sy + 8, 24, '255,130,60', 0.1);
    }
    // ameias superiores
    ctx.fillStyle = 'rgba(255,150,90,0.08)';
    ctx.fillRect(x, topY, w, 3);
  }

  function drawCastleFar(ctx, time) {
    var body = '#1b0b13', roof = '#12070e', wall = '#180a12';
    // colina
    ctx.fillStyle = '#150810';
    ctx.beginPath(); ctx.moveTo(-40, 480); ctx.lineTo(120, 420); ctx.lineTo(380, 440); ctx.lineTo(620, 392); ctx.lineTo(900, 424); ctx.lineTo(1260, 396); ctx.lineTo(1600, 438); ctx.lineTo(2100, 410); ctx.lineTo(2440, 470); ctx.lineTo(2440, 540); ctx.lineTo(-40, 540); ctx.closePath(); ctx.fill();
    // muralha principal
    ctx.fillStyle = wall; ctx.fillRect(250, 338, 1950, 150);
    crenels(ctx, 250, 338, 1950, 36, 15, wall);
    // torres
    farTower(ctx, 400, 92, 250, 482, 62, body, roof, { time: time, slits: 2 });
    farTower(ctx, 600, 118, 190, 486, 86, body, roof, { time: time, slits: 3, flag: true });
    farTower(ctx, 790, 100, 232, 480, 64, body, roof, { time: time, slits: 2 });
    // torre principal
    ctx.fillStyle = body; ctx.fillRect(900, 122, 210, 360);
    crenels(ctx, 900, 122, 210, 22, 16, body);
    ctx.fillStyle = roof; ctx.fillRect(972, 38, 66, 74);
    ctx.beginPath(); ctx.moveTo(962, 42); ctx.lineTo(1005, -42); ctx.lineTo(1048, 42); ctx.closePath(); ctx.fill();
    // pináculos laterais
    farTower(ctx, 872, 52, 158, 482, 44, body, roof, { time: time, slits: 1, flag: true });
    farTower(ctx, 1088, 52, 158, 482, 44, body, roof, { time: time, slits: 1, flag: true });
    // grande janela em arco
    ctx.save();
    ctx.fillStyle = '#ff9a4e';
    ctx.beginPath(); ctx.moveTo(978, 228); ctx.lineTo(978, 184); ctx.quadraticCurveTo(1005, 146, 1032, 184); ctx.lineTo(1032, 228); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd58e';
    ctx.beginPath(); ctx.moveTo(990, 224); ctx.lineTo(990, 188); ctx.quadraticCurveTo(1005, 166, 1020, 188); ctx.lineTo(1020, 224); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2a0d13'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(1005, 160); ctx.lineTo(1005, 230); ctx.moveTo(978, 202); ctx.lineTo(1032, 202); ctx.stroke();
    ctx.restore();
    glow(ctx, 1005, 200, 120, '255,120,60', 0.22);
    // torres à direita
    farTower(ctx, 1170, 100, 244, 484, 60, body, roof, { time: time, slits: 2 });
    farTower(ctx, 1340, 128, 214, 486, 76, body, roof, { time: time, slits: 3, flag: true });
    farTower(ctx, 1550, 86, 268, 482, 52, body, roof, { time: time, slits: 2 });
    farTower(ctx, 1720, 120, 230, 486, 70, body, roof, { time: time, slits: 2, flag: true });
    farTower(ctx, 1940, 96, 276, 482, 54, body, roof, { time: time, slits: 2 });
    // janelas da muralha
    for (var i = 0; i < 20; i++) {
      var wx = 300 + i * 94;
      if ((wx > 380 && wx < 740) || (wx > 850 && wx < 1420) || (wx > 1680 && wx < 1840)) continue;
      ctx.fillStyle = 'rgba(255,140,64,' + (0.35 + 0.15 * Math.sin(time * 1.7 + i)) + ')';
      rr(ctx, wx, 368, 5, 13, 2); ctx.fill();
    }
    // estandartes pendurados
    for (var b = 0; b < 5; b++) {
      var bx = 310 + b * 420;
      ctx.fillStyle = '#75141f'; ctx.beginPath(); ctx.moveTo(bx, 352); ctx.lineTo(bx + 26, 352); ctx.lineTo(bx + 26, 424); ctx.lineTo(bx + 13, 412); ctx.lineTo(bx, 424); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#d9a44b'; ctx.fillRect(bx + 9, 372, 8, 8); ctx.fillRect(bx + 6, 380, 14, 4);
    }
    // arco da porta levadiça
    ctx.fillStyle = '#0a0408'; ctx.beginPath(); ctx.moveTo(960, 482); ctx.lineTo(960, 380); ctx.quadraticCurveTo(1005, 330, 1050, 380); ctx.lineTo(1050, 482); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,130,70,0.25)'; ctx.lineWidth = 4; ctx.stroke();
  }

  function drawCastleMid(ctx, time) {
    var wall = '#27111b', dark = '#1b0b13', hi = '#3d1a22', roof = '#160910';
    // muralha com ameias
    ctx.fillStyle = wall; ctx.fillRect(0, 352, 2400, 130);
    crenels(ctx, 0, 352, 2400, 42, 17, wall);
    // blocos de pedra
    ctx.strokeStyle = 'rgba(8,3,6,0.35)'; ctx.lineWidth = 2;
    for (var row = 0; row < 3; row++) {
      var yy = 384 + row * 34;
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(2400, yy); ctx.stroke();
      for (var bx = (row % 2) * 40; bx < 2400; bx += 82) {
        ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx, yy + 34); ctx.stroke();
      }
    }
    // torres
    var tx = [110, 710, 1310, 1910];
    for (var i = 0; i < tx.length; i++) {
      var x = tx[i], w = 128, topY = 262;
      ctx.fillStyle = dark; ctx.fillRect(x, topY, w, 480 - topY);
      ctx.fillStyle = wall; ctx.fillRect(x + 6, topY + 6, w - 12, 480 - topY - 6);
      crenels(ctx, x - 8, topY, w + 16, 25, 15, dark);
      // pedras
      ctx.strokeStyle = 'rgba(8,3,6,0.32)'; ctx.lineWidth = 2;
      for (var r = 0; r < 5; r++) {
        ctx.beginPath(); ctx.moveTo(x + 6, topY + 34 + r * 34); ctx.lineTo(x + w - 6, topY + 34 + r * 34); ctx.stroke();
      }
      // seteiras
      for (var s = 0; s < 3; s++) {
        var sy = topY + 50 + s * 50;
        ctx.fillStyle = 'rgba(255,150,70,' + (0.5 + 0.22 * Math.sin(time * 2.2 + i + s)) + ')';
        rr(ctx, x + w / 2 - 4, sy, 8, 21, 4); ctx.fill();
        glow(ctx, x + w / 2, sy + 10, 24, '255,130,60', 0.1);
      }
      // estandarte
      var bx = x + w / 2 - 15, by = topY + 22;
      ctx.fillStyle = '#8c1924';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 30, by); ctx.lineTo(bx + 30, by + 62); ctx.lineTo(bx + 15, by + 50); ctx.lineTo(bx, by + 62); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#edbd5d';
      ctx.fillRect(bx + 8, by + 20, 14, 3); ctx.fillRect(bx + 12, by + 14, 6, 15); ctx.fillRect(bx + 9, by + 30, 12, 3);
      // tocha ao lado da torre
      drawWallTorch(ctx, x - 26, topY + 166, time, i * 1.7);
      drawWallTorch(ctx, x + w + 26, topY + 166, time, i * 1.7 + 2.1);
    }
  }

  function drawWallTorch(ctx, x, y, time, ph) {
    var fl = 0.85 + 0.15 * Math.sin(time * 11 + ph);
    glow(ctx, x, y - 8, 74 * fl, '255,130,50', 0.24);
    line(ctx, x, y, x, y + 16, '#14090c', 5);
    poly(ctx, [[x - 6, y], [x + 6, y], [x + 3, y + 6], [x - 3, y + 6]], '#1b0d10', '#3b1f1c', 2);
    // chama
    ctx.beginPath(); ctx.moveTo(x - 6, y - 2);
    ctx.quadraticCurveTo(x - 9 + Math.sin(time * 9 + ph) * 2, y - 14, x + Math.sin(time * 7 + ph) * 3, y - 26 * fl);
    ctx.quadraticCurveTo(x + 9 + Math.sin(time * 8 + ph) * 2, y - 12, x + 6, y - 2);
    ctx.closePath(); ctx.fillStyle = '#ff8a33'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(x - 3, y - 2);
    ctx.quadraticCurveTo(x - 3, y - 10, x + Math.sin(time * 9 + ph) * 2, y - 17 * fl);
    ctx.quadraticCurveTo(x + 4, y - 8, x + 3, y - 2); ctx.closePath();
    ctx.fillStyle = '#ffd777'; ctx.fill();
  }

  function drawCastleNear(ctx, time) {
    var spots = [160, 540, 930, 1320, 1720, 2090];
    for (var i = 0; i < spots.length; i++) {
      var x = spots[i], h = 220 + (i % 3) * 22;
      // mastro e estandarte
      ctx.fillStyle = '#080407'; ctx.fillRect(x - 4, 480 - h, 8, h);
      ctx.beginPath(); ctx.arc(x, 480 - h - 6, 7, 0, TAU); ctx.fill();
      var sw = Math.sin(time * 2.2 + i) * 6;
      ctx.fillStyle = '#3d0c15';
      ctx.beginPath(); ctx.moveTo(x + 4, 480 - h + 14);
      ctx.quadraticCurveTo(x + 44 + sw, 480 - h + 22, x + 88, 480 - h + 12 + sw * 0.4);
      ctx.lineTo(x + 74, 480 - h + 46 + sw * 0.4);
      ctx.quadraticCurveTo(x + 38 + sw, 480 - h + 54, x + 4, 480 - h + 96);
      ctx.closePath(); ctx.fill();
      // coroa no estandarte
      ctx.fillStyle = 'rgba(170, 90, 50, 0.65)';
      ctx.fillRect(x + 26, 480 - h + 38, 26, 5); ctx.fillRect(x + 28, 480 - h + 30, 5, 10); ctx.fillRect(x + 37, 480 - h + 27, 5, 13); ctx.fillRect(x + 46, 480 - h + 30, 5, 10);
    }
  }

  /* ======================================================================
     DADOS DE FUNDO PRÉ-GERADOS
     ====================================================================== */
  var bgCache = {};
  function getBG(theme) {
    if (bgCache[theme]) return bgCache[theme];
    var data;
    if (theme === 'market') {
      data = {
        far: null,
        mid: makeBuildings(202, 2340, { minW: 140, maxW: 215, minH: 170, maxH: 238, roofMin: 42, roofMax: 74, winGap: 45, winW: 15, winH: 23, rowH: 55, rowsMin: 2, lit: 0.46, gable: true, gableChance: 0.8, palettes: PAL_MARKET_MID, leanMax: 0.034, chimneyChance: 0.55, signs: false, gapChance: 0.25, gapMin: 4, gapMax: 16 }),
        near: makeBuildings(203, 2060, { minW: 150, maxW: 230, minH: 170, maxH: 236, roofMin: 44, roofMax: 74, winGap: 49, winW: 12, winH: 17, rowH: 60, rowsMin: 2, lit: 0.24, gable: true, gableChance: 0.85, palettes: PAL_MARKET_NEAR, leanMax: 0.04, chimneyChance: 0.4, signs: false, gapChance: 0.3, gapMin: 20, gapMax: 60 })
      };
    } else if (theme === 'castle') {
      data = {};
    } else {
      data = {
        far: null,
        mid: makeBuildings(101, 2360, { minW: 138, maxW: 208, minH: 174, maxH: 244, roofMin: 40, roofMax: 68, winGap: 45, winW: 15, winH: 24, rowH: 57, rowsMin: 2, lit: 0.42, gable: true, gableChance: 0.74, palettes: PAL_STREET_MID, leanMax: 0.012, chimneyChance: 0.7, signs: true, signChance: 0.5, gapChance: 0.12, gapMin: 2, gapMax: 10 }),
        near: makeBuildings(102, 2020, { minW: 132, maxW: 206, minH: 176, maxH: 252, roofMin: 42, roofMax: 72, winGap: 48, winW: 11, winH: 16, rowH: 60, rowsMin: 2, lit: 0.22, gable: true, gableChance: 0.85, palettes: PAL_STREET_NEAR, leanMax: 0.01, chimneyChance: 0.55, signs: false, gapChance: 0.38, gapMin: 26, gapMax: 74 })
      };
    }
    bgCache[theme] = data;
    return data;
  }

  function drawBackground(ctx, theme, camX, time) {
    var key = theme === 'title' ? 'street' : theme;
    drawSky(ctx, key, time);
    if (key === 'street') {
      // brilho quente da cidade
      var g = ctx.createLinearGradient(0, 330, 0, 540);
      g.addColorStop(0, 'rgba(255,140,70,0)'); g.addColorStop(1, 'rgba(255,130,64,0.1)');
      ctx.fillStyle = g; ctx.fillRect(0, 330, VIEW_W, 210);
      drawTile(ctx, 2400, -camX * 0.1, function (c) { drawStreetFar(c, time); });
      var bg = getBG('street');
      drawTile(ctx, 2360, -camX * 0.36, function (c) { drawStreetLayer(c, bg.mid, 476, time, PAL_STREET_MID, true); });
      // névoa entre camadas
      var hz = ctx.createLinearGradient(0, 360, 0, 500);
      hz.addColorStop(0, 'rgba(38, 34, 74, 0)'); hz.addColorStop(1, 'rgba(40, 36, 76, 0.38)');
      ctx.fillStyle = hz; ctx.fillRect(0, 360, VIEW_W, 140);
      drawTile(ctx, 2020, -camX * 0.62, function (c) { drawStreetLayer(c, bg.near, 482, time, PAL_STREET_NEAR, false); });
      // silhueta extra de primeiro plano
      ctx.fillStyle = 'rgba(7, 9, 18, 0.55)'; ctx.fillRect(0, 452, VIEW_W, 30);
      // corvos empoleirados
      drawPerchedCrows(ctx, camX, time);
    } else if (key === 'market') {
      drawMarketsFar(ctx, time);
      drawTile(ctx, 2340, -camX * 0.34, function (c) {
        var bgm = getBG('market');
        drawStreetLayer(c, bgm.mid, 476, time, PAL_MARKET_MID, true);
        drawBunting(c, 2340, time, 0, 0, 300, 58);
        drawBunting(c, 2340, time, 0, 0, 390, 118);
      });
      drawLanternsInSky(ctx, time);
      var hz2 = ctx.createLinearGradient(0, 350, 0, 500);
      hz2.addColorStop(0, 'rgba(84, 36, 84, 0)'); hz2.addColorStop(1, 'rgba(92, 40, 82, 0.36)');
      ctx.fillStyle = hz2; ctx.fillRect(0, 350, VIEW_W, 150);
      drawTile(ctx, 2060, -camX * 0.6, function (c) {
        drawMarketNear(c, time);
        var bgn = getBG('market');
        drawStreetLayer(c, bgn.near, 482, time, PAL_MARKET_NEAR, false);
      });
      ctx.fillStyle = 'rgba(16, 8, 24, 0.5)'; ctx.fillRect(0, 452, VIEW_W, 30);
    } else if (key === 'castle') {
      // fumaça e brasas no horizonte
      var hg = ctx.createLinearGradient(0, 360, 0, 540);
      hg.addColorStop(0, 'rgba(255,110,50,0)'); hg.addColorStop(1, 'rgba(255,110,50,0.16)');
      ctx.fillStyle = hg; ctx.fillRect(0, 360, VIEW_W, 180);
      drawTile(ctx, 2400, -camX * 0.11, function (c) { drawCastleFar(c, time); });
      var hz3 = ctx.createLinearGradient(0, 360, 0, 500);
      hz3.addColorStop(0, 'rgba(70, 20, 24, 0)'); hz3.addColorStop(1, 'rgba(76, 24, 24, 0.42)');
      ctx.fillStyle = hz3; ctx.fillRect(0, 360, VIEW_W, 140);
      drawTile(ctx, 2400, -camX * 0.36, function (c) { drawCastleMid(c, time); });
      ctx.fillStyle = 'rgba(14, 5, 9, 0.45)'; ctx.fillRect(0, 410, VIEW_W, 80);
      drawTile(ctx, 2400, -camX * 0.66, function (c) { drawCastleNear(c, time); });
      ctx.fillStyle = 'rgba(10, 4, 7, 0.62)'; ctx.fillRect(0, 450, VIEW_W, 34);
    }
  }

  var crowCache = null;
  function drawPerchedCrows(ctx, camX, time) {
    if (!crowCache) {
      var rng = mulberry32(555);
      crowCache = [];
      for (var i = 0; i < 6; i++) crowCache.push({ x: 120 + rng() * 1600, y: 300 + rng() * 42, f: rng() < 0.5 ? 1 : -1, p: rng() * 6 });
    }
    for (var c = 0; c < crowCache.length; c++) {
      var cr = crowCache[c];
      var sx = ((cr.x - camX * 0.45) % 2100 + 2100) % 2100 - 300;
      if (sx < -40 || sx > 1000) continue;
      ctx.save(); ctx.translate(sx, cr.y); ctx.scale(cr.f, 1);
      ctx.fillStyle = '#080a12';
      ell(ctx, 0, 0, 9, 5.5, '#080a12');
      circ(ctx, 8, -5, 4.2, '#080a12');
      poly(ctx, [[11, -5], [18, -3], [11, -2]], '#1a1c26');
      poly(ctx, [[-8, 0], [-18, 4], [-7, 4]], '#080a12');
      ctx.fillStyle = '#0a0c15';
      circ(ctx, 9, -6, 1, '#c23a2a');
      var bob = Math.max(0, Math.sin(time * 0.7 + cr.p)) > 0.92 ? 2 : 0;
      ell(ctx, 0, -2 - bob, 8, 3, '#080a12');
      ctx.restore();
    }
  }

  /* ======================================================================
     ATMOSFERA EM PRIMEIRO PLANO
     ====================================================================== */
  var atmCache = {};
  function getAtm(theme) {
    if (atmCache[theme]) return atmCache[theme];
    var rng = mulberry32(theme === 'market' ? 808 : theme === 'castle' ? 909 : 707);
    var motes = [], fogs = [];
    var count = theme === 'castle' ? 46 : 34;
    for (var i = 0; i < count; i++) {
      motes.push({
        x: rng() * VIEW_W, y: 180 + rng() * 360, r: 0.8 + rng() * 1.8,
        sp: (theme === 'castle' ? 18 : 6) + rng() * 22, drift: 6 + rng() * 18,
        ph: rng() * TAU, a: 0.25 + rng() * 0.55
      });
    }
    for (var f = 0; f < 4; f++) fogs.push({ x: rng() * VIEW_W, y: 400 + rng() * 80, w: 260 + rng() * 240, h: 26 + rng() * 26, sp: 4 + rng() * 8, a: 0.05 + rng() * 0.05 });
    atmCache[theme] = { motes: motes, fogs: fogs };
    return atmCache[theme];
  }

  function drawForeground(ctx, theme, camX, time) {
    var key = theme === 'title' ? 'street' : theme;
    var atm = getAtm(key);
    // névoa baixa
    for (var f = 0; f < atm.fogs.length; f++) {
      var fg = atm.fogs[f];
      var fx = ((fg.x - camX * 0.3 - time * fg.sp) % (VIEW_W + fg.w) + (VIEW_W + fg.w)) % (VIEW_W + fg.w) - fg.w;
      var col = key === 'market' ? '112,54,104' : key === 'castle' ? '96,30,24' : '56,66,110';
      ctx.save();
      ctx.translate(fx + fg.w / 2, fg.y);
      ctx.scale(1, fg.h / fg.w);
      var gr = ctx.createRadialGradient(0, 0, 0, 0, 0, fg.w / 2);
      gr.addColorStop(0, 'rgba(' + col + ',' + fg.a + ')'); gr.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(0, 0, fg.w / 2, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // partículas
    for (var i = 0; i < atm.motes.length; i++) {
      var m = atm.motes[i];
      var px, py;
      if (key === 'castle') {
        px = ((m.x - camX * 0.45 + Math.sin(time * 0.8 + m.ph) * m.drift) % VIEW_W + VIEW_W) % VIEW_W;
        py = 520 - (((m.y + time * m.sp) % 380) + 140) + 30;
        if (py < 60) py += 380;
        var tw = 0.55 + 0.45 * Math.sin(time * 5 + m.ph);
        ctx.fillStyle = 'rgba(255,' + Math.round(120 + m.a * 90) + ',60,' + (m.a * tw) + ')';
        ctx.fillRect(px, py, m.r * 1.5, m.r * 1.5);
      } else {
        px = ((m.x - camX * 0.5 + time * m.drift) % (VIEW_W + 40) + (VIEW_W + 40)) % (VIEW_W + 40) - 20;
        py = m.y + Math.sin(time * 0.6 + m.ph) * 16;
        var a = m.a * (0.5 + 0.5 * Math.sin(time * 2.2 + m.ph));
        var col2 = key === 'market' ? '255,210,150' : '210,220,255';
        ctx.fillStyle = 'rgba(' + col2 + ',' + a * 0.5 + ')';
        ctx.beginPath(); ctx.arc(px, py, m.r, 0, TAU); ctx.fill();
      }
    }
    // leve grade de calor/vinheta inferior
    var g = ctx.createLinearGradient(0, 470, 0, 540);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = g; ctx.fillRect(0, 470, VIEW_W, 70);
  }

  /* ======================================================================
     AMBIENTE — PLATAFORMAS, PERIGOS, CHECKPOINTS, PORTAIS, ITENS
     ====================================================================== */
  var ENV = {
    street: { top: '#4c5774', topHi: '#7a86a8', mid: '#2a314a', dark: '#151b2d', line: '#0c111f', moss: '#3d5a4b', wood: '#5d3b25', woodHi: '#95653e', woodDark: '#24140d', woodMid: '#3d2517' },
    market: { top: '#6d587b', topHi: '#a58bb8', mid: '#40314f', dark: '#21172e', line: '#130d1c', moss: '#516b52', wood: '#5a3347', woodHi: '#8f5a70', woodDark: '#27141f', woodMid: '#3e2132' },
    castle: { top: '#6b5059', topHi: '#a17f83', mid: '#412c36', dark: '#21141b', line: '#10080d', moss: '#5e4a38', wood: '#4f2e24', woodHi: '#84523c', woodDark: '#1f100c', woodMid: '#361e17' }
  };
  var AWNING_STYLES = {
    amber: ['#dfa043', '#fff0cf', '#8a5322', '#b97a2e'],
    red: ['#b83b3f', '#f0d6a6', '#7c232a', '#942c31'],
    teal: ['#2f8d88', '#a8ddd3', '#1c5358', '#256f6c'],
    purple: ['#82499f', '#e2c0ef', '#4d2a65', '#68388a'],
    green: ['#4f8f53', '#d4dfa4', '#2d5b35', '#3b7442']
  };

  function flameShape(ctx, x, y, w, h, time, seed) {
    var f1 = Math.sin(time * 10 + seed) * 0.12;
    var f2 = Math.sin(time * 13 + seed * 2.1) * 0.1;
    ctx.beginPath();
    ctx.moveTo(x - w * 0.5, y);
    ctx.bezierCurveTo(x - w * 0.72, y - h * 0.42, x - w * (0.18 + f1), y - h * 0.55, x - w * 0.06, y - h * (0.95 + f2));
    ctx.bezierCurveTo(x + w * 0.1, y - h * 0.62, x + w * (0.26 - f2), y - h * 0.56, x + w * 0.42, y - h * 0.34);
    ctx.bezierCurveTo(x + w * 0.66, y - h * 0.28, x + w * 0.58, y - h * 0.08, x + w * 0.5, y);
    ctx.closePath(); ctx.fillStyle = '#e85d26'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - w * 0.28, y);
    ctx.quadraticCurveTo(x - w * 0.44, y - h * 0.36, x + f1 * w, y - h * (0.62 + f2));
    ctx.quadraticCurveTo(x + w * 0.38, y - h * 0.32, x + w * 0.28, y);
    ctx.closePath(); ctx.fillStyle = '#ff9f3a'; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - w * 0.14, y);
    ctx.quadraticCurveTo(x - w * 0.2, y - h * 0.2, x + f2 * w * 0.5, y - h * 0.36);
    ctx.quadraticCurveTo(x + w * 0.2, y - h * 0.16, x + w * 0.14, y);
    ctx.closePath(); ctx.fillStyle = '#ffe28a'; ctx.fill();
  }

  function drawIronBowl(ctx, cx, floorY, time, big) {
    var w = big ? 48 : 38, top = floorY - (big ? 54 : 46);
    ctx.strokeStyle = '#17121e'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(cx - w * 0.32, top + 8); ctx.lineTo(cx - w * 0.42, floorY); ctx.moveTo(cx + w * 0.32, top + 8); ctx.lineTo(cx + w * 0.42, floorY); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx, top + 10); ctx.lineTo(cx, floorY); ctx.stroke();
    poly(ctx, [[cx - w * 0.5, top], [cx + w * 0.5, top], [cx + w * 0.34, top + 20], [cx - w * 0.34, top + 20]], '#2a2432', '#0f0b13', 2.5);
    rr(ctx, cx - w * 0.56, top - 5, w * 1.12, 8, 4); ctx.fillStyle = '#403744'; ctx.fill(); ctx.strokeStyle = '#0f0b13'; ctx.lineWidth = 2; ctx.stroke();
    rr(ctx, cx - w * 0.44, top - 7, w * 0.88, 5, 3); ctx.fillStyle = '#b4431d'; ctx.fill();
    return { top: top - 4, w: w * 0.82 };
  }

  function drawHazard(ctx, h, time) {
    var cx = h.x + h.w / 2, bottom = h.y + h.h;
    var b = drawIronBowl(ctx, cx, bottom, time, false);
    glow(ctx, cx, b.top - 18, 78 + Math.sin(time * 9 + h.x) * 6, '255,110,40', 0.3);
    flameShape(ctx, cx, b.top + 3, b.w, 42 + Math.sin(time * 8 + h.x) * 4, time, h.x * 0.13);
    // fagulhas
    for (var i = 0; i < 3; i++) {
      var ph = (time * 1.4 + i * 0.33 + h.x * 0.01) % 1;
      ctx.fillStyle = 'rgba(255,190,90,' + (1 - ph) * 0.8 + ')';
      ctx.fillRect(cx + Math.sin(ph * 8 + i) * 12, b.top - 28 - ph * 38, 2.5, 2.5);
    }
  }

  function drawCobbleRow(ctx, x, y, w, cw, ch, env, baseIdx, highlight) {
    var i = 0;
    for (var cx = x; cx < x + w; cx += cw) {
      var cw2 = Math.min(cw - 3, x + w - cx);
      if (cw2 < 4) break;
      var v = hash(baseIdx + i * 3.17);
      var col = v < 0.33 ? env.top : v < 0.66 ? env.mid : env.topHi;
      if (!highlight) col = v < 0.5 ? env.mid : env.dark;
      rr(ctx, cx + 1.5, y, cw2, ch, 3);
      ctx.fillStyle = col; ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (highlight ? 0.12 : 0.05) + ')';
      rr(ctx, cx + 3.5, y + 1.5, Math.max(2, cw2 - 6), 2, 1); ctx.fill();
      i++;
    }
  }

  function drawStreetPlatform(ctx, p, time, theme) {
    var env = ENV[theme] || ENV.street;
    var x = p.x, y = p.y, w = p.w, h = p.h;
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, env.mid); g.addColorStop(0.4, env.dark); g.addColorStop(1, '#080b13');
    ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
    // fileira de paralelepípedos do topo
    ctx.fillStyle = env.line; ctx.fillRect(x, y, w, 17);
    drawCobbleRow(ctx, x, y + 1.5, w, 33, 12, env, Math.round(x * 0.37), true);
    ctx.fillStyle = env.line; ctx.fillRect(x, y + 16, w, 3);
    drawCobbleRow(ctx, x, y + 20, w, 38, 11, env, Math.round(x * 0.37) + 5.5, false);
    // luz na borda superior
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x, y, w, 2);
    // alvenaria inferior
    ctx.strokeStyle = withAlpha(env.line, 0.75); ctx.lineWidth = 1.5;
    for (var row = 0; row < Math.ceil((h - 34) / 16); row++) {
      var yy = y + 34 + row * 16;
      if (yy > y + h) break;
      ctx.beginPath(); ctx.moveTo(x, yy); ctx.lineTo(x + w, yy); ctx.stroke();
      var off = (row % 2) * 23;
      for (var bx = x + 10 + off; bx < x + w; bx += 46) {
        ctx.beginPath(); ctx.moveTo(bx, yy); ctx.lineTo(bx, Math.min(yy + 16, y + h)); ctx.stroke();
      }
    }
    // bordas
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(x, y, 3, h); ctx.fillRect(x + w - 3, y, 3, h);
    // musgo / umidade
    for (var i = 0; i < Math.floor(w / 90); i++) {
      var mx = x + hash(Math.floor(x + i * 91.3)) * (w - 40) + 10;
      if (hash(x + i * 7.7) < 0.55) {
        ctx.fillStyle = withAlpha(env.moss, 0.45);
        ell(ctx, mx, y + 18 + hash(i + x) * 8, 9 + hash(i) * 8, 2.2, ctx.fillStyle);
      }
    }
    // poças
    if (w > 300) {
      for (var k = 0; k < Math.floor(w / 430); k++) {
        var px = x + 80 + hash(x * 0.11 + k * 13.7) * (w - 160);
        ctx.fillStyle = 'rgba(140,180,230,0.07)';
        ell(ctx, px, y + 42 + hash(k + x) * 12, 26 + hash(k) * 20, 3.5, ctx.fillStyle);
      }
    }
  }

  function drawWoodPlatform(ctx, p, theme) {
    var env = ENV[theme] || ENV.street;
    var x = p.x, y = p.y, w = p.w, h = p.h;
    // suportes
    ctx.fillStyle = env.woodDark;
    ctx.beginPath(); ctx.moveTo(x + 10, y + h); ctx.lineTo(x + 30, y + h); ctx.lineTo(x + 10, y + h + 15); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + w - 10, y + h); ctx.lineTo(x + w - 30, y + h); ctx.lineTo(x + w - 10, y + h + 15); ctx.closePath(); ctx.fill();
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, env.woodHi); g.addColorStop(0.28, env.wood); g.addColorStop(1, env.woodMid);
    rr(ctx, x, y, w, h, 3); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = env.woodDark; ctx.lineWidth = 2.5; ctx.stroke();
    // tábuas
    ctx.strokeStyle = 'rgba(15, 7, 5, 0.45)'; ctx.lineWidth = 1.5;
    for (var px = x + 28; px < x + w - 6; px += 28) {
      ctx.beginPath(); ctx.moveTo(px + (hash(px) - 0.5) * 4, y + 2); ctx.lineTo(px + (hash(px + 1) - 0.5) * 4, y + h - 2); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,225,180,0.22)'; ctx.fillRect(x + 3, y + 2, w - 6, 1.8);
    // pregos
    ctx.fillStyle = 'rgba(20,12,10,0.8)';
    for (var nx = x + 14; nx < x + w - 6; nx += 28) { ctx.fillRect(nx - 2, y + 4, 2.5, 2.5); ctx.fillRect(nx - 2, y + h - 6, 2.5, 2.5); }
    // cordas nas pontas
    ctx.strokeStyle = '#b39162'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x + 5, y + h + 2); ctx.quadraticCurveTo(x + 2, y + h + 9, x + 6, y + h + 13); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + w - 5, y + h + 2); ctx.quadraticCurveTo(x + w - 2, y + h + 9, x + w - 6, y + h + 13); ctx.stroke();
  }

  function drawAwningPlatform(ctx, p, theme, time) {
    var st = AWNING_STYLES[p.style] || AWNING_STYLES.amber;
    var x = p.x, y = p.y, w = p.w;
    var sw = 22, n = Math.ceil(w / sw);
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.fillRect(x + 4, y + 17, w - 8, 5);
    ctx.save();
    rr(ctx, x, y, w, 13, 3); ctx.clip();
    for (var i = 0; i < n; i++) {
      ctx.fillStyle = i % 2 === 0 ? st[0] : st[1];
      ctx.fillRect(x + i * sw, y, sw + 1, 14);
      // sombreado da tira
      ctx.fillStyle = 'rgba(0,0,0,0.14)';
      ctx.fillRect(x + i * sw + sw - 4, y, 4, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.fillRect(x + i * sw + 2, y + 2, 3, 10);
    }
    ctx.restore();
    // aba festonada
    for (var j = 0; j < n; j++) {
      var sx0 = x + j * sw, sx1 = Math.min(x + w, sx0 + sw);
      if (sx1 <= sx0) break;
      var cx = (sx0 + sx1) / 2, rx = (sx1 - sx0) / 2;
      ctx.beginPath(); ctx.moveTo(sx0, y + 11); ctx.quadraticCurveTo(cx, y + 27, sx1, y + 11); ctx.closePath();
      ctx.fillStyle = j % 2 === 0 ? st[3] : st[2]; ctx.fill();
      ctx.strokeStyle = 'rgba(20, 10, 14, 0.7)'; ctx.lineWidth = 2; ctx.stroke();
    }
    rr(ctx, x, y, w, 13, 3); ctx.strokeStyle = '#1c1014'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + 3, y + 1.5, w - 6, 2);
  }

  function drawStonePlatform(ctx, p, theme) {
    var env = ENV[theme] || ENV.castle;
    var x = p.x, y = p.y, w = p.w, h = p.h;
    // mísulas
    for (var cx = x + 34; cx < x + w - 10; cx += 64) {
      ctx.fillStyle = env.dark;
      ctx.beginPath(); ctx.moveTo(cx - 9, y + h); ctx.lineTo(cx + 9, y + h); ctx.lineTo(cx, y + h + 11); ctx.closePath(); ctx.fill();
    }
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, env.top); g.addColorStop(0.35, env.mid); g.addColorStop(1, env.dark);
    rr(ctx, x, y, w, h, 3); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = env.line; ctx.lineWidth = 2.5; ctx.stroke();
    // blocos
    ctx.strokeStyle = withAlpha(env.line, 0.7); ctx.lineWidth = 1.6;
    for (var bx = x + 34; bx < x + w - 10; bx += 42) {
      ctx.beginPath(); ctx.moveTo(bx, y + 3); ctx.lineTo(bx, y + h - 2); ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(x + 2, y + 12); ctx.lineTo(x + w - 2, y + 12); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillRect(x + 3, y + 1.5, w - 6, 2);
    for (var i = 0; i < Math.floor(w / 70); i++) {
      ctx.fillStyle = withAlpha(env.moss, 0.55);
      ell(ctx, x + 14 + hash(x + i * 5.3) * (w - 28), y + 5 + hash(i + x * 0.3) * 10, 7 + hash(i) * 7, 2.2, ctx.fillStyle);
    }
  }

  function drawCrate(ctx, p, theme) {
    var env = ENV[theme] || ENV.street;
    var x = p.x, y = p.y, s = p.w;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x + 3, y + s - 2, s, 5);
    var g = ctx.createLinearGradient(0, y, 0, y + s);
    g.addColorStop(0, env.woodHi); g.addColorStop(0.4, env.wood); g.addColorStop(1, env.woodMid);
    rr(ctx, x, y, s, s, 3); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = env.woodDark; ctx.lineWidth = 3; ctx.stroke();
    // ripas internas
    ctx.strokeStyle = withAlpha(env.woodDark, 0.55); ctx.lineWidth = 1.5;
    for (var i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(x + 4, y + i * s / 3); ctx.lineTo(x + s - 4, y + i * s / 3); ctx.stroke(); }
    // moldura
    ctx.strokeStyle = env.woodHi; ctx.lineWidth = 4;
    ctx.strokeRect(x + 6, y + 6, s - 12, s - 12);
    ctx.strokeStyle = env.woodDark; ctx.lineWidth = 2;
    ctx.strokeRect(x + 4.5, y + 4.5, s - 9, s - 9);
    // travessas
    ctx.strokeStyle = env.woodHi; ctx.lineWidth = 4.5; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(x + 8, y + 8); ctx.lineTo(x + s - 8, y + s - 8); ctx.moveTo(x + s - 8, y + 8); ctx.lineTo(x + 8, y + s - 8); ctx.stroke();
    ctx.strokeStyle = env.woodDark; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 7, y + 8.5); ctx.lineTo(x + s - 8.5, y + s - 7); ctx.moveTo(x + s - 8.5, y + 8.5); ctx.lineTo(x + 7, y + s - 7); ctx.stroke();
    // pregos
    ctx.fillStyle = '#d9b27a';
    [[7, 7], [s - 8, 7], [7, s - 8], [s - 8, s - 8]].forEach(function (n) { ctx.fillRect(x + n[0] - 1.5, y + n[1] - 1.5, 3, 3); });
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x + 5, y + 3, s - 10, 2);
  }

  function drawBarrel(ctx, p, theme) {
    var env = ENV[theme] || ENV.street;
    var x = p.x, y = p.y, w = p.w, h = p.h;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ell(ctx, x + w / 2 + 2, y + h - 1, w * 0.55, 4, ctx.fillStyle);
    var g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, env.woodDark); g.addColorStop(0.28, env.wood); g.addColorStop(0.55, env.woodHi); g.addColorStop(0.8, env.wood); g.addColorStop(1, env.woodDark);
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 3); ctx.quadraticCurveTo(x - 2, y + h / 2, x + 4, y + h - 2);
    ctx.lineTo(x + w - 4, y + h - 2); ctx.quadraticCurveTo(x + w + 2, y + h / 2, x + w - 4, y + 3); ctx.closePath();
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = env.woodDark; ctx.lineWidth = 2.5; ctx.stroke();
    // aduelas
    ctx.strokeStyle = 'rgba(20, 10, 8, 0.4)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x + w * 0.36, y + 5); ctx.quadraticCurveTo(x + w * 0.32, y + h / 2, x + w * 0.36, y + h - 3);
    ctx.moveTo(x + w * 0.64, y + 5); ctx.quadraticCurveTo(x + w * 0.68, y + h / 2, x + w * 0.64, y + h - 3); ctx.stroke();
    // aros de ferro
    ['#2a2633', '#4b4658'].forEach(function (c, k) {
      ctx.fillStyle = c; ctx.fillRect(x + 1.5 + (k ? 1 : 0), y + (k ? h - 13 : 8), w - 3 - (k ? 2 : 0), 5);
    });
    ell(ctx, x + w / 2, y + 3, w * 0.4, 4, env.woodMid, env.woodDark, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ell(ctx, x + w / 2 - 3, y + 2.5, w * 0.2, 1.6, ctx.fillStyle);
  }

  function drawPlatform(ctx, p, time, theme) {
    theme = theme || 'street';
    if (p.type === 'street') drawStreetPlatform(ctx, p, time, theme);
    else if (p.type === 'wood') drawWoodPlatform(ctx, p, theme);
    else if (p.type === 'awning') drawAwningPlatform(ctx, p, theme, time);
    else if (p.type === 'stone') drawStonePlatform(ctx, p, theme);
    else if (p.type === 'crate') drawCrate(ctx, p, theme);
    else if (p.type === 'barrel') drawBarrel(ctx, p, theme);
    else drawWoodPlatform(ctx, p, theme);
  }

  /* ---------- Checkpoint ---------- */
  function drawCheckpoint(ctx, cp, time, active) {
    var x = cp.x, y = cp.floorY;
    // luz no chão
    if (active) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var gg = ctx.createRadialGradient(x + 6, y - 2, 0, x + 6, y - 2, 110);
      gg.addColorStop(0, 'rgba(255,176,84,0.32)'); gg.addColorStop(1, 'rgba(255,176,84,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.ellipse(x + 6, y - 2, 110, 22, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    // pedestal
    rr(ctx, x - 20, y - 12, 40, 12, 3); ctx.fillStyle = '#2a2638'; ctx.fill(); ctx.strokeStyle = '#0f0c17'; ctx.lineWidth = 2.5; ctx.stroke();
    rr(ctx, x - 14, y - 20, 28, 9, 2); ctx.fillStyle = '#3c3850'; ctx.fill(); ctx.strokeStyle = '#0f0c17'; ctx.lineWidth = 2; ctx.stroke();
    // poste
    ctx.fillStyle = '#15121e'; ctx.fillRect(x - 3, y - 112, 6, 94);
    ctx.fillStyle = '#3a3450'; ctx.fillRect(x - 3, y - 112, 2, 94);
    // ornatos
    for (var i = 0; i < 3; i++) {
      ctx.fillStyle = i === 1 ? '#d9a44b' : '#2a2538';
      ctx.beginPath(); ctx.arc(x, y - 84 + i * 22, 5, 0, TAU); ctx.fill();
    }
    // braço curvo
    ctx.strokeStyle = '#15121e'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y - 112); ctx.quadraticCurveTo(x + 6, y - 128, x + 26, y - 120); ctx.stroke();
    ctx.strokeStyle = '#3a3450'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y - 114); ctx.quadraticCurveTo(x + 6, y - 130, x + 26, y - 122); ctx.stroke();
    // argola + lanterna
    line(ctx, x + 26, y - 120, x + 26, y - 112, '#15121e', 3);
    var lx = x + 26, ly = y - 96;
    if (active) {
      var pul = 0.86 + 0.14 * Math.sin(time * 5.2 + x);
      glow(ctx, lx, ly, 128 * pul, '255,168,76', 0.36);
      glow(ctx, lx, ly, 44 * pul, '255,225,150', 0.35);
    }
    // lanterna
    poly(ctx, [[lx - 11, ly - 12], [lx, ly - 21], [lx + 11, ly - 12]], '#2b2536', '#0f0c17', 2.2);
    rr(ctx, lx - 9, ly - 12, 18, 24, 3);
    ctx.fillStyle = active ? '#ffcc6a' : '#1a2238'; ctx.fill();
    ctx.strokeStyle = '#0f0c17'; ctx.lineWidth = 2.2; ctx.stroke();
    if (active) {
      ctx.fillStyle = '#fff2b8'; ctx.beginPath(); ctx.ellipse(lx, ly + 2, 4.5, 8, 0, 0, TAU); ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(140,170,230,0.18)'; ctx.beginPath(); ctx.ellipse(lx - 2, ly - 2, 3, 6, -0.3, 0, TAU); ctx.fill();
    }
    line(ctx, lx, ly - 12, lx, ly + 12, '#0f0c17', 2);
    line(ctx, lx - 9, ly, lx + 9, ly, '#0f0c17', 1.8);
    rr(ctx, lx - 11, ly + 12, 22, 5, 2); ctx.fillStyle = '#2b2536'; ctx.fill(); ctx.strokeStyle = '#0f0c17'; ctx.lineWidth = 2; ctx.stroke();
    if (active) {
      // pequenas brasas subindo
      for (var k = 0; k < 3; k++) {
        var ph = (time * 0.6 + k * 0.33 + x * 0.01) % 1;
        ctx.fillStyle = 'rgba(255,205,120,' + (1 - ph) * 0.8 + ')';
        ctx.fillRect(lx + Math.sin(ph * 7 + k * 2) * 8, ly - 16 - ph * 40, 2.4, 2.4);
      }
    }
  }

  /* ---------- Portão da arena ---------- */
  function drawGate(ctx, x, floorY, time, closed) {
    // pilar de pedra à esquerda
    var top = floorY - 188;
    ctx.fillStyle = '#241826'; ctx.fillRect(x - 28, top, 30, 188);
    ctx.fillStyle = '#3a2a3a'; ctx.fillRect(x - 28, top, 5, 188);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    for (var ry = top + 26; ry < floorY; ry += 30) ctx.fillRect(x - 28, ry, 30, 2);
    rr(ctx, x - 34, top - 10, 42, 14, 3); ctx.fillStyle = '#312233'; ctx.fill(); ctx.strokeStyle = '#0d0812'; ctx.lineWidth = 2.5; ctx.stroke();
    // arco superior
    ctx.beginPath(); ctx.moveTo(x, top + 20); ctx.quadraticCurveTo(x + 44, top - 18, x + 84, top + 20);
    ctx.lineTo(x + 84, top + 32); ctx.lineTo(x, top + 32); ctx.closePath();
    ctx.fillStyle = '#241826'; ctx.fill(); ctx.strokeStyle = '#0d0812'; ctx.lineWidth = 2.5; ctx.stroke();
    if (closed) {
      // grade levadiça fechada
      glow(ctx, x + 28, floorY - 84, 90, '255,90,50', 0.12);
      for (var i = 0; i < 4; i++) {
        var bx = x + 4 + i * 22;
        ctx.fillStyle = '#3f3a4a'; ctx.fillRect(bx, top + 34, 7, floorY - top - 34);
        ctx.fillStyle = '#6d6880'; ctx.fillRect(bx, top + 34, 2, floorY - top - 34);
        poly(ctx, [[bx - 2, floorY], [bx + 3.5, floorY + 12], [bx + 9, floorY]], '#4b4658', '#14101c', 1.5);
      }
      [floorY - 118, floorY - 66].forEach(function (by) {
        ctx.fillStyle = '#393445'; ctx.fillRect(x, by, 76, 8);
        ctx.fillStyle = '#615c76'; ctx.fillRect(x, by, 76, 2);
      });
    } else {
      // grade recolhida
      for (var j = 0; j < 4; j++) {
        var bxx = x + 4 + j * 22;
        ctx.fillStyle = '#3f3a4a'; ctx.fillRect(bxx, top + 28, 7, 20);
        ctx.fillStyle = '#6d6880'; ctx.fillRect(bxx, top + 28, 2, 20);
      }
    }
  }

  /* ---------- Moedas e poções ---------- */
  function drawCoin(ctx, c, time) {
    var bob = Math.sin(time * 3 + c.x * 0.03) * 3;
    var y = c.y + bob;
    var spin = Math.cos(time * 4.2 + c.x * 0.05);
    var w = Math.max(3, Math.abs(spin) * 9.5);
    glow(ctx, c.x, y, 22, '255,190,80', 0.16);
    ctx.save();
    ctx.beginPath(); ctx.ellipse(c.x, y, w, 10, 0, 0, TAU);
    var g = ctx.createLinearGradient(c.x - w, y - 10, c.x + w, y + 10);
    g.addColorStop(0, '#fff1a8'); g.addColorStop(0.45, '#e8ac3e'); g.addColorStop(1, '#9a5c1e');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = '#5e3813'; ctx.lineWidth = 2; ctx.stroke();
    if (w > 4.5) {
      ctx.beginPath(); ctx.ellipse(c.x, y, w * 0.58, 6, 0, 0, TAU);
      ctx.strokeStyle = 'rgba(110, 62, 18, 0.75)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = 'rgba(255,250,210,0.7)';
      ctx.fillRect(c.x - w * 0.28, y - 5, 1.8, 4);
    }
    ctx.restore();
  }

  function drawPotion(ctx, p, time) {
    var bob = Math.sin(time * 2.6 + p.x * 0.04) * 3.5;
    var x = p.x, y = p.y + bob;
    glow(ctx, x, y, 34, '255,70,80', 0.24);
    // frasco
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(time * 1.7 + p.x) * 0.06);
    // corpo
    ctx.beginPath();
    ctx.moveTo(-6, -12); ctx.lineTo(6, -12); ctx.lineTo(6, -5);
    ctx.quadraticCurveTo(14, 0, 12, 10); ctx.quadraticCurveTo(10, 17, 0, 17);
    ctx.quadraticCurveTo(-10, 17, -12, 10); ctx.quadraticCurveTo(-14, 0, -6, -5); ctx.closePath();
    ctx.fillStyle = 'rgba(190, 225, 240, 0.3)'; ctx.fill();
    ctx.strokeStyle = '#10121c'; ctx.lineWidth = 2.5; ctx.stroke();
    // líquido
    ctx.save();
    ctx.beginPath(); ctx.moveTo(-10.5, 6); ctx.quadraticCurveTo(0, 2, 10.5, 6); ctx.quadraticCurveTo(9, 16, 0, 15.5); ctx.quadraticCurveTo(-9, 16, -10.5, 6); ctx.closePath();
    var g = ctx.createLinearGradient(0, 0, 0, 16); g.addColorStop(0, '#ff6b6b'); g.addColorStop(1, '#a51e35');
    ctx.fillStyle = g; ctx.fill();
    ctx.restore();
    // rolha e gargalo
    rr(ctx, -6, -16, 12, 5, 2); ctx.fillStyle = '#b88a54'; ctx.fill(); ctx.strokeStyle = '#2a1a10'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)'; rr(ctx, -8, 2, 3, 8, 1.5); ctx.fill();
    // brilho
    var sp = 0.5 + 0.5 * Math.sin(time * 5 + p.x);
    ctx.fillStyle = 'rgba(255,240,210,' + sp + ')';
    ctx.beginPath(); ctx.moveTo(-14, -18); ctx.lineTo(-12, -14); ctx.lineTo(-14, -10); ctx.lineTo(-16, -14); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  /* ======================================================================
     PROPS DE CENÁRIO
     ====================================================================== */
  function propLantern(ctx, x, y, time) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ell(ctx, x + 2, y - 1, 16, 4, ctx.fillStyle);
    ctx.fillStyle = '#191622'; ctx.fillRect(x - 12, y - 7, 24, 7);
    ctx.fillStyle = '#2c283b'; ctx.fillRect(x - 12, y - 7, 24, 2);
    ctx.fillStyle = '#14111c'; ctx.fillRect(x - 3, y - 98, 6, 92);
    ctx.fillStyle = '#35304a'; ctx.fillRect(x - 3, y - 98, 2, 92);
    ctx.strokeStyle = '#14111c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y - 98); ctx.quadraticCurveTo(x + 4, y - 112, x + 22, y - 104); ctx.stroke();
    line(ctx, x + 22, y - 104, x + 22, y - 96, '#14111c', 2.5);
    var lx = x + 22, ly = y - 82;
    var fl = 0.9 + 0.1 * Math.sin(time * 6 + x);
    glow(ctx, lx, ly + 2, 86 * fl, '255,170,78', 0.24);
    poly(ctx, [[lx - 9, ly - 10], [lx, ly - 18], [lx + 9, ly - 10]], '#2a2538', '#0f0c17', 2);
    rr(ctx, lx - 8, ly - 10, 16, 21, 3); ctx.fillStyle = '#ffc462'; ctx.fill(); ctx.strokeStyle = '#0f0c17'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff0b5'; ell(ctx, lx, ly + 1, 4, 7, ctx.fillStyle);
    line(ctx, lx, ly - 10, lx, ly + 11, '#0f0c17', 1.8); line(ctx, lx - 8, ly + 1, lx + 8, ly + 1, '#0f0c17', 1.6);
    rr(ctx, lx - 9, ly + 11, 18, 4, 2); ctx.fillStyle = '#2a2538'; ctx.fill(); ctx.strokeStyle = '#0f0c17'; ctx.lineWidth = 1.8; ctx.stroke();
  }

  function propStall(ctx, pr, time) {
    var x = pr.x, y = pr.y, w = pr.w || 150;
    if (w < 40) return;
    var st = AWNING_STYLES[pr.variant] || AWNING_STYLES.amber;
    var env = ENV.street;
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ell(ctx, x + w / 2, y - 2, w * 0.46, 7, ctx.fillStyle);
    // postes
    ctx.fillStyle = env.woodDark; ctx.fillRect(x + 8, y - 94, 7, 92); ctx.fillRect(x + w - 15, y - 94, 7, 92);
    ctx.fillStyle = env.woodHi; ctx.fillRect(x + 8, y - 94, 2, 92); ctx.fillRect(x + w - 15, y - 94, 2, 92);
    // prateleira de fundo
    ctx.fillStyle = 'rgba(10, 7, 12, 0.55)'; ctx.fillRect(x + 14, y - 80, w - 28, 26);
    // mercadorias na prateleira
    for (var k = 0; k < Math.floor((w - 30) / 24); k++) {
      var gx = x + 22 + k * 24, kind = Math.floor(hash(pr.x * 0.17 + k * 3.3) * 4);
      if (kind === 0) { rr(ctx, gx, y - 74, 8, 16, 3); ctx.fillStyle = k % 2 ? '#4b8a58' : '#b4563a'; ctx.fill(); }
      else if (kind === 1) { ell(ctx, gx + 5, y - 63, 8, 5, '#9b6b3c'); }
      else if (kind === 2) { ell(ctx, gx + 5, y - 62, 6, 6, '#d0762d'); }
      else { rr(ctx, gx, y - 68, 11, 10, 2); ctx.fillStyle = '#d6b25c'; ctx.fill(); }
    }
    // tampo
    rr(ctx, x + 2, y - 52, w - 4, 9, 3); ctx.fillStyle = env.woodHi; ctx.fill();
    ctx.fillStyle = env.wood; ctx.fillRect(x + 2, y - 46, w - 4, 5);
    ctx.strokeStyle = env.woodDark; ctx.lineWidth = 2.2; rr(ctx, x + 2, y - 52, w - 4, 10, 3); ctx.stroke();
    // toalha
    var tw = w - 18;
    for (var t = 0; t < Math.ceil(tw / 16); t++) {
      var tx = x + 9 + t * 16, tw2 = Math.min(16, x + 9 + tw - tx);
      ctx.fillStyle = t % 2 === 0 ? st[0] : st[1];
      ctx.beginPath(); ctx.moveTo(tx, y - 43); ctx.lineTo(tx + tw2, y - 43); ctx.lineTo(tx + tw2, y - 24);
      ctx.quadraticCurveTo(tx + tw2 / 2, y - 17, tx, y - 24); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(15, 8, 12, 0.45)'; ctx.lineWidth = 1.4; ctx.stroke();
    }
    // mercadorias no tampo
    var n = Math.max(2, Math.floor(w / 42));
    for (var i = 0; i < n; i++) {
      var ix = x + 22 + i * ((w - 40) / Math.max(1, n - 1));
      var kind2 = Math.floor(hash(pr.x * 0.23 + i * 4.1) * 4);
      if (kind2 === 0) { ell(ctx, ix, y - 58, 11, 7, '#a9773e'); line(ctx, ix - 6, y - 60, ix + 5, y - 56, 'rgba(70,40,20,0.6)', 1.5); }
      else if (kind2 === 1) { circ(ctx, ix, y - 60, 8, '#d37c2e'); ctx.fillStyle = '#4c7a3e'; ctx.fillRect(ix - 1.5, y - 70, 3, 5); }
      else if (kind2 === 2) { rr(ctx, ix - 7, y - 65, 14, 12, 2); ctx.fillStyle = '#d6b45a'; ctx.fill(); ctx.fillStyle = '#7a4a20'; circ(ctx, ix - 3, y - 59, 1.5, '#7a4a20'); circ(ctx, ix + 3, y - 62, 1.5, '#7a4a20'); }
      else { rr(ctx, ix - 5, y - 66, 10, 15, 3); ctx.fillStyle = '#6d8f6a'; ctx.fill(); ctx.fillStyle = '#8a5a2c'; ctx.fillRect(ix - 2.5, y - 71, 5, 6); }
    }
  }

  function propCart(ctx, pr, time) {
    var x = pr.x, y = pr.y;
    var env = ENV.street;
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ell(ctx, x + 62, y - 3, 74, 8, ctx.fillStyle);
    // alças
    line(ctx, x + 14, y - 36, x - 19, y - 48, env.woodDark, 6);
    line(ctx, x + 14, y - 36, x - 19, y - 48, env.woodHi, 2);
    // corpo
    rr(ctx, x + 8, y - 55, 108, 28, 4); ctx.fillStyle = env.wood; ctx.fill(); ctx.strokeStyle = env.woodDark; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = 'rgba(15,8,6,0.45)'; ctx.lineWidth = 1.5;
    for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(x + 14 + i * 25, y - 53); ctx.lineTo(x + 14 + i * 25, y - 29); ctx.stroke(); }
    ctx.fillStyle = env.woodHi; ctx.fillRect(x + 10, y - 53, 104, 3);
    // carga
    if (pr.variant === 'hay') {
      for (var h = 0; h < 5; h++) {
        ell(ctx, x + 26 + h * 18, y - 60 - (h % 2) * 5, 18, 11, h % 2 ? '#c39a4a' : '#b2873c');
      }
      ctx.strokeStyle = 'rgba(90, 60, 20, 0.5)'; ctx.lineWidth = 1.4;
      for (var s = 0; s < 8; s++) { ctx.beginPath(); ctx.moveTo(x + 18 + s * 12, y - 68); ctx.lineTo(x + 24 + s * 12, y - 52); ctx.stroke(); }
    } else if (pr.variant === 'pumpkin') {
      [24, 50, 76, 100].forEach(function (dx, k) {
        var r = k % 2 ? 13 : 16;
        ell(ctx, x + dx, y - 56 - r * 0.25, r, r * 0.82, k % 2 ? '#c96a27' : '#dd8230');
        ctx.fillStyle = '#4d6b38'; ctx.fillRect(x + dx - 2, y - 56 - r * 0.82 - 6, 4, 8);
        ctx.strokeStyle = 'rgba(110,50,15,0.5)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(x + dx, y - 56 - r * 0.25, r * 0.45, r * 0.78, 0, 0, TAU); ctx.stroke();
      });
    } else {
      rr(ctx, x + 30, y - 72, 30, 20, 4); ctx.fillStyle = '#79552e'; ctx.fill(); ctx.strokeStyle = env.woodDark; ctx.lineWidth = 2; ctx.stroke();
      rr(ctx, x + 68, y - 68, 26, 16, 4); ctx.fillStyle = '#8a6238'; ctx.fill(); ctx.strokeStyle = env.woodDark; ctx.lineWidth = 2; ctx.stroke();
    }
    // rodas
    [x + 32, x + 92].forEach(function (wx) {
      circ(ctx, wx, y - 17, 17, '#1b131a'); circ(ctx, wx, y - 17, 12, env.wood, '#2a1810', 2.5); circ(ctx, wx, y - 17, 4, '#2a1b1f');
      ctx.strokeStyle = env.woodDark; ctx.lineWidth = 2;
      for (var k = 0; k < 4; k++) { var a = k * Math.PI / 4; ctx.beginPath(); ctx.moveTo(wx - Math.cos(a) * 12, y - 17 - Math.sin(a) * 12); ctx.lineTo(wx + Math.cos(a) * 12, y - 17 + Math.sin(a) * 12); ctx.stroke(); }
      circ(ctx, wx, y - 17, 17, null, '#0f0a0e', 3);
    });
  }

  function propGallows(ctx, pr, time) {
    var x = pr.x, y = pr.y;
    var wood = '#2a1b1e', hi = '#4b3330', dark = '#120b0f';
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ell(ctx, x + 52, y - 2, 60, 6, ctx.fillStyle);
    // postes
    ctx.fillStyle = wood; ctx.fillRect(x + 4, y - 158, 12, 158); ctx.fillRect(x + 88, y - 142, 12, 142);
    ctx.fillStyle = hi; ctx.fillRect(x + 4, y - 158, 3, 158); ctx.fillRect(x + 88, y - 142, 3, 142);
    // travessa e mãos-francesas
    ctx.fillStyle = wood; ctx.fillRect(x - 12, y - 163, 126, 12);
    ctx.fillStyle = hi; ctx.fillRect(x - 12, y - 163, 126, 3);
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(x + 16, y - 151); ctx.lineTo(x + 16, y - 130); ctx.lineTo(x + 40, y - 151); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(x + 88, y - 151); ctx.lineTo(x + 88, y - 130); ctx.lineTo(x + 64, y - 151); ctx.closePath(); ctx.fill();
    // corda
    var sway = Math.sin(time * 1.3 + x) * 3;
    ctx.strokeStyle = '#b39266'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(x + 52, y - 151); ctx.quadraticCurveTo(x + 52 + sway * 0.5, y - 130, x + 52 + sway, y - 112); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(x + 52 + sway, y - 99, 8, 12, sway * 0.02, 0, TAU);
    ctx.strokeStyle = '#b39266'; ctx.lineWidth = 3.2; ctx.stroke();
    // nó
    ctx.fillStyle = '#8a6d49'; ctx.fillRect(x + 49 + sway, y - 113, 6, 9);
    // corvo empoleirado
    ctx.save(); ctx.translate(x + 22, y - 168); ctx.fillStyle = '#0a0b12'; ctx.scale(-1, 1);
    ell(ctx, 0, 0, 10, 6, '#0a0b12'); circ(ctx, 8, -6, 4.6, '#0a0b12'); poly(ctx, [[11, -6], [19, -4], [11, -2]], '#22222c');
    var bob = Math.max(0, Math.sin(time * 0.9 + x)) > 0.95 ? 1.5 : 0;
    ell(ctx, 0, -3 - bob, 8, 4, '#0b0d15'); circ(ctx, 9, -7, 1.1, '#d24a34');
    ctx.restore();
  }

  function propFountain(ctx, pr, time) {
    var x = pr.x, y = pr.y;
    // sombra
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ell(ctx, x + 60, y - 2, 66, 8, ctx.fillStyle);
    // haste e taça superior
    ctx.fillStyle = '#3a3348'; ctx.fillRect(x + 53, y - 112, 14, 78);
    ctx.fillStyle = '#5a526f'; ctx.fillRect(x + 53, y - 112, 4, 78);
    rr(ctx, x + 34, y - 120, 52, 12, 4); ctx.fillStyle = '#4c4560'; ctx.fill(); ctx.strokeStyle = '#15111f'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = 'rgba(150, 205, 255, 0.7)'; ell(ctx, x + 60, y - 121, 22, 4, ctx.fillStyle);
    // taça
    ctx.beginPath(); ctx.moveTo(x + 60, y - 146); ctx.lineTo(x + 66, y - 134); ctx.lineTo(x + 72, y - 132); ctx.lineTo(x + 66, y - 120); ctx.lineTo(x + 54, y - 120); ctx.lineTo(x + 48, y - 132); ctx.lineTo(x + 54, y - 134); ctx.closePath();
    ctx.fillStyle = '#5a526f'; ctx.fill(); ctx.strokeStyle = '#15111f'; ctx.lineWidth = 2.2; ctx.stroke();
    // água caindo
    var wcol = 'rgba(150, 210, 255, 0.6)';
    ctx.strokeStyle = wcol; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (var s = 0; s < 2; s++) {
      var dir = s === 0 ? -1 : 1;
      var ph = Math.sin(time * 4 + s) * 2;
      ctx.beginPath(); ctx.moveTo(x + 60 + dir * 22, y - 122);
      ctx.quadraticCurveTo(x + 60 + dir * 36, y - 112 + ph, x + 60 + dir * 38, y - 82); ctx.stroke();
      for (var k = 0; k < 3; k++) {
        var dp = (time * 1.6 + k * 0.33 + s * 0.17) % 1;
        ctx.fillStyle = 'rgba(190, 230, 255, ' + (0.7 - dp * 0.5) + ')';
        circ(ctx, x + 60 + dir * (34 + dp * 8), y - 114 + dp * 34, 2.2, ctx.fillStyle);
      }
    }
    // tanque
    rr(ctx, x, y - 36, 120, 36, 9); ctx.fillStyle = '#433c58'; ctx.fill(); ctx.strokeStyle = '#15111f'; ctx.lineWidth = 3; ctx.stroke();
    ell(ctx, x + 60, y - 36, 58, 10, '#5876a0', '#15111f', 2.5);
    ell(ctx, x + 60, y - 36, 46, 6.5, 'rgba(140, 205, 255, 0.55)');
    // ondulações
    ctx.strokeStyle = 'rgba(220, 240, 255, 0.45)'; ctx.lineWidth = 1.6;
    for (var r = 0; r < 2; r++) {
      var rp = (time * 0.7 + r * 0.5) % 1;
      ctx.beginPath(); ctx.ellipse(x + 60, y - 36, 10 + rp * 28, 2 + rp * 4, 0, 0, TAU); ctx.stroke();
    }
    // pedras e musgo
    ctx.strokeStyle = 'rgba(15, 10, 22, 0.5)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 6, y - 18); ctx.lineTo(x + 114, y - 18); ctx.moveTo(x + 30, y - 34); ctx.lineTo(x + 30, y - 2); ctx.moveTo(x + 60, y - 34); ctx.lineTo(x + 60, y - 2); ctx.moveTo(x + 90, y - 34); ctx.lineTo(x + 90, y - 2); ctx.stroke();
    ell(ctx, x + 16, y - 8, 14, 4, 'rgba(76, 104, 78, 0.6)'); ell(ctx, x + 102, y - 10, 10, 3.5, 'rgba(76, 104, 78, 0.5)');
  }

  function propDeadTree(ctx, pr, time) {
    var x = pr.x, y = pr.y, s = pr.scale || 1;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    var bark = '#1e151c', hi = '#3b2b2d';
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ell(ctx, 2, -2, 42, 6, ctx.fillStyle);
    // tronco
    ctx.beginPath(); ctx.moveTo(-18, 0); ctx.quadraticCurveTo(-12, -50, -9, -92); ctx.quadraticCurveTo(-6, -120, -14, -142);
    ctx.lineTo(-5, -146); ctx.quadraticCurveTo(6, -118, 4, -92); ctx.quadraticCurveTo(6, -46, 19, 0); ctx.closePath();
    ctx.fillStyle = bark; ctx.fill(); ctx.strokeStyle = '#0d090e'; ctx.lineWidth = 2.5; ctx.stroke();
    // galhos
    ctx.strokeStyle = bark; ctx.lineCap = 'round';
    ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(-4, -110); ctx.quadraticCurveTo(-28, -136, -48, -140); ctx.quadraticCurveTo(-58, -150, -62, -164); ctx.stroke();
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-30, -124); ctx.quadraticCurveTo(-36, -150, -26, -162); ctx.stroke();
    ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(2, -116); ctx.quadraticCurveTo(22, -132, 34, -152); ctx.quadraticCurveTo(40, -166, 38, -174); ctx.stroke();
    ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(24, -142); ctx.quadraticCurveTo(42, -142, 52, -152); ctx.stroke();
    ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-46, -142); ctx.lineTo(-54, -128); ctx.moveTo(30, -152); ctx.lineTo(18, -158); ctx.stroke();
    // realce
    ctx.strokeStyle = hi; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(-8, -8); ctx.quadraticCurveTo(-5, -60, -4, -112); ctx.stroke();
    ctx.restore();
  }

  function propStatue(ctx, pr, time) {
    var x = pr.x, y = pr.y;
    var stone = '#403c52', hi = '#6d6885', dark = '#1c1828', shadow = '#2c283c';
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ell(ctx, x + 4, y - 2, 48, 8, ctx.fillStyle);
    // pedestal
    rr(ctx, x - 34, y - 34, 68, 34, 4); ctx.fillStyle = shadow; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.stroke();
    rr(ctx, x - 28, y - 72, 56, 40, 3); ctx.fillStyle = stone; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.stroke();
    rr(ctx, x - 38, y - 82, 76, 12, 4); ctx.fillStyle = stone; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = hi; ctx.fillRect(x - 34, y - 81, 68, 3); ctx.fillRect(x - 24, y - 70, 3, 34);
    // inscrição
    ctx.fillStyle = 'rgba(15, 12, 22, 0.55)'; ctx.fillRect(x - 14, y - 54, 28, 4); ctx.fillRect(x - 10, y - 46, 20, 3);
    // Figura: manto
    ctx.beginPath();
    ctx.moveTo(x - 24, y - 82); ctx.quadraticCurveTo(x - 28, y - 122, x - 20, y - 142);
    ctx.lineTo(x + 20, y - 142); ctx.quadraticCurveTo(x + 28, y - 122, x + 24, y - 82); ctx.closePath();
    ctx.fillStyle = stone; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.stroke();
    // dobras do manto
    ctx.strokeStyle = dark; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 10, y - 138); ctx.quadraticCurveTo(x - 14, y - 110, x - 8, y - 84);
    ctx.moveTo(x + 6, y - 138); ctx.quadraticCurveTo(x + 12, y - 112, x + 8, y - 84); ctx.stroke();
    ctx.strokeStyle = hi; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x - 18, y - 136); ctx.quadraticCurveTo(x - 22, y - 114, x - 18, y - 90); ctx.stroke();
    // ombros / braços
    rr(ctx, x - 34, y - 138, 15, 30, 6); ctx.fillStyle = shadow; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.stroke();
    rr(ctx, x + 19, y - 138, 15, 30, 6); ctx.fillStyle = shadow; ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 2.5; ctx.stroke();
    // cabeça
    circ(ctx, x, y - 157, 15, stone, dark, 3);
    // barba e rosto
    ctx.fillStyle = shadow; ctx.beginPath(); ctx.moveTo(x - 10, y - 150); ctx.quadraticCurveTo(x, y - 132, x + 10, y - 150); ctx.quadraticCurveTo(x, y - 144, x - 10, y - 150); ctx.fill();
    ctx.fillStyle = 'rgba(255, 170, 90, 0.75)'; ctx.fillRect(x - 7, y - 159, 4, 2.5); ctx.fillRect(x + 3, y - 159, 4, 2.5);
    // coroa
    poly(ctx, [[x - 15, y - 168], [x - 17, y - 188], [x - 7, y - 178], [x, y - 192], [x + 7, y - 178], [x + 17, y - 188], [x + 15, y - 168]], '#8a6a36', dark, 2.5);
    ctx.fillStyle = 'rgba(255, 210, 120, 0.65)'; circ(ctx, x, y - 178, 2.5, ctx.fillStyle);
    // espada apontada para baixo
    ctx.save(); ctx.translate(x, y - 108); ctx.rotate(0.1);
    ctx.fillStyle = '#59546f'; ctx.fillRect(-3.5, -22, 7, 68); ctx.strokeStyle = dark; ctx.lineWidth = 2; ctx.strokeRect(-3.5, -22, 7, 68);
    ctx.fillStyle = '#7d7896'; ctx.fillRect(-1.5, -20, 2, 62);
    ctx.fillStyle = '#6c5a46'; ctx.fillRect(-11, -26, 22, 5); ctx.fillStyle = '#8a6a36'; circ(ctx, 0, -30, 4, '#8a6a36', dark, 2);
    ctx.restore();
    // limo
    ell(ctx, x - 26, y - 84, 14, 3.2, 'rgba(86, 112, 76, 0.55)'); ell(ctx, x + 20, y - 12, 18, 4, 'rgba(86, 112, 76, 0.45)');
  }

  function propBrazier(ctx, pr, time) {
    var cx = pr.x, y = pr.y;
    var b = drawIronBowl(ctx, cx, y, time, false);
    glow(ctx, cx, b.top - 16, 84 + Math.sin(time * 7 + cx) * 5, '255,140,60', 0.26);
    flameShape(ctx, cx, b.top + 3, b.w, 36 + Math.sin(time * 8 + cx * 0.1) * 4, time, cx * 0.19);
  }

  function drawProp(ctx, pr, time) {
    time = time || 0;
    switch (pr.type) {
      case 'lantern': propLantern(ctx, pr.x, pr.y, time); break;
      case 'stall': propStall(ctx, pr, time); break;
      case 'cart': propCart(ctx, pr, time); break;
      case 'gallows': propGallows(ctx, pr, time); break;
      case 'fountain': propFountain(ctx, pr, time); break;
      case 'deadTree': propDeadTree(ctx, pr, time); break;
      case 'statue': propStatue(ctx, pr, time); break;
      case 'brazier': propBrazier(ctx, pr, time); break;
    }
  }

  /* ======================================================================
     PERSONAGENS — JOGADOR E INIMIGOS COMUNS (PARTE 1)
     ====================================================================== */
  var INK = '#0b0912';
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutQuad(t) { return 1 - (1 - t) * (1 - t); }

  /* ---------- Jogador: o Renegado ---------- */
  function drawPlayerLeg(ctx, hx, hy, ang, lift, front, pants, boot) {
    ctx.save();
    ctx.translate(hx, hy - lift);
    ctx.rotate(ang);
    rr(ctx, -3.6, 0, 7.2, 15, 3); ctx.fillStyle = pants; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    rr(ctx, -4.2, 12, 11.5, 8, 2.6); ctx.fillStyle = boot; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,225,180,0.16)'; ctx.fillRect(-2, 13.5, 6, 2);
    ctx.restore();
  }

  function drawPlayerCloak(ctx, p, time, wind) {
    var w1 = Math.sin(time * 6.2) * 3.2 + wind * 0.55;
    var w2 = Math.sin(time * 8.6 + 1.3) * 2.2;
    ctx.beginPath();
    ctx.moveTo(-4, -42);
    ctx.quadraticCurveTo(-15 - wind * 0.42, -40 + w1 * 0.35, -24 - wind * 0.95, -21 + w1);
    ctx.lineTo(-18 - wind * 0.6, -18 + w2 * 0.4);
    ctx.lineTo(-22 - wind * 0.85, -9 + w1 * 0.6);
    ctx.lineTo(-13 - wind * 0.35, -13 + w2 * 0.35);
    ctx.lineTo(-8, -19);
    ctx.lineTo(-2, -27);
    ctx.closePath();
    var g = ctx.createLinearGradient(-24, -42, -2, -12);
    g.addColorStop(0, '#b52c38'); g.addColorStop(0.55, '#831a27'); g.addColorStop(1, '#5a101c');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#320911'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, -40); ctx.quadraticCurveTo(-14, -32, -17 - wind * 0.6, -21 + w1 * 0.5);
    ctx.strokeStyle = 'rgba(255,130,120,0.32)'; ctx.lineWidth = 2; ctx.stroke();
    rr(ctx, -14 - wind * 0.25, -31 + w1 * 0.3, 5, 5, 1); ctx.fillStyle = '#66131f'; ctx.fill();
    // ponta rasgada
    ctx.beginPath(); ctx.moveTo(-15 - wind * 0.5, -14 + w2 * 0.2); ctx.lineTo(-12 - wind * 0.5, -6 + w1 * 0.5); ctx.lineTo(-9 - wind * 0.3, -12);
    ctx.fillStyle = '#6d1521'; ctx.fill();
  }

  function drawSlashArc(ctx, sx, sy, rOut, rIn, a0, a1, colIn, colOut) {
    if (Math.abs(a1 - a0) < 0.04) return;
    var ccw = a1 < a0;
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, rOut, a0, a1, ccw);
    ctx.arc(sx, sy, rIn, a1, a0, !ccw);
    ctx.closePath();
    var g = ctx.createRadialGradient(sx, sy, rIn, sx, sy, rOut);
    g.addColorStop(0, colIn); g.addColorStop(0.62, colOut); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, rOut - 1.5, a0, a1, ccw);
    ctx.strokeStyle = 'rgba(255,246,220,0.85)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(sx, sy, rOut - 9, a0 + (ccw ? 0.12 : -0.12), a1, ccw);
    ctx.strokeStyle = 'rgba(255,210,140,0.35)'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.restore();
  }

  function drawSpecialAura(ctx, time, sp) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var k = clamp(sp * 1.5, 0, 1);
    var r = 26 + 24 * Math.sin(k * Math.PI);
    var g = ctx.createRadialGradient(0, -26, 3, 0, -26, r + 14);
    g.addColorStop(0, 'rgba(255,236,170,' + (0.62 * k) + ')');
    g.addColorStop(0.5, 'rgba(255,128,54,' + (0.34 * k) + ')');
    g.addColorStop(1, 'rgba(255,90,30,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, -26, r + 14, r + 6, 0, 0, TAU); ctx.fill();
    for (var i = 0; i < 3; i++) {
      var a = time * 12 + i * 2.09;
      ctx.beginPath(); ctx.arc(0, -27, 38 + i * 5, a, a + 1.5);
      ctx.strokeStyle = 'rgba(255,' + (180 + i * 25) + ',100,0.78)'; ctx.lineWidth = 4 - i * 0.7; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.restore();
  }

  function drawSwordArm(ctx, sx, sy, angle, glowOn) {
    var hx = sx + Math.cos(angle) * 11, hy = sy + Math.sin(angle) * 11;
    ctx.lineCap = 'round';
    line(ctx, sx, sy, hx, hy, INK, 8.5);
    line(ctx, sx, sy, hx, hy, '#3a3348', 6);
    line(ctx, sx - 1, sy - 1, hx, hy, '#655e80', 2.4);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(angle);
    // luva / punho
    rr(ctx, -3.5, -3.6, 8, 7.2, 2.5); ctx.fillStyle = '#3b2d2c'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    // cabo
    rr(ctx, 3, -2.1, 9, 4.2, 1.6); ctx.fillStyle = '#6e4526'; ctx.fill(); ctx.strokeStyle = '#24130a'; ctx.lineWidth = 1.4; ctx.stroke();
    // guarda
    rr(ctx, 11, -6.5, 4.2, 13, 2); ctx.fillStyle = '#e2b659'; ctx.fill(); ctx.strokeStyle = '#3a250f'; ctx.lineWidth = 1.6; ctx.stroke();
    // lâmina
    ctx.beginPath();
    ctx.moveTo(15.2, -4.1); ctx.lineTo(43, -3.4); ctx.lineTo(49.5, 0); ctx.lineTo(43, 3.4); ctx.lineTo(15.2, 4.1); ctx.closePath();
    if (glowOn) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = 'rgba(255,190,90,0.22)'; ctx.fill(); ctx.restore(); }
    var g = ctx.createLinearGradient(0, -4, 0, 4);
    g.addColorStop(0, '#f4f7ff'); g.addColorStop(0.45, '#c3ccdf'); g.addColorStop(0.55, '#9ba6bf'); g.addColorStop(1, '#65708d');
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#151827'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    line(ctx, 18, -1.2, 41, -0.9, 'rgba(255,255,255,0.62)', 1.3);
    // ponta brilhante
    circ(ctx, 44, 0, 1.4, 'rgba(255,255,255,0.8)');
    ctx.restore();
  }

  function drawPlayer(ctx, p, time) {
    var facing = p.facing < 0 ? -1 : 1;
    var cx = p.x + p.w / 2, foot = p.y + p.h;
    var moving = p.onGround && Math.abs(p.vx) > 22;
    var run = p.runPhase || 0;
    var deadP = p.dead ? clamp((p.deadTimer || 0) / 0.75, 0, 1) : 0;
    if (!p.dead) {
      var sw = clamp(1 - Math.abs((p.floorY || foot) - foot) / 90, 0.25, 1);
      ell(ctx, cx, (p.floorY || foot) - 1, 17 * sw, 4.2 * sw, 'rgba(0,0,0,0.34)');
    }
    ctx.save();
    if (p.invuln > 0 && !p.dead) ctx.globalAlpha = 0.56 + 0.44 * Math.abs(Math.sin(time * 30));
    if (p.dead) ctx.globalAlpha = clamp(1 - Math.max(0, (deadP - 0.55) / 0.45), 0, 1);
    ctx.translate(cx, foot);
    if (p.dead) { ctx.rotate(-facing * 1.06 * deadP); ctx.translate(0, -5 * deadP); }
    ctx.scale(facing, 1);
    var lean = 0;
    if (p.dashTimer > 0) lean = 0.22;
    else if (p.hurtTimer > 0) lean = -0.17;

    // pernas
    var legA, legB, liftA = 0, liftB = 0;
    if (!p.onGround) { legA = 0.64; legB = -0.5; liftA = -2; }
    else if (moving) { legA = Math.sin(run) * 0.72; legB = -Math.sin(run) * 0.72; liftA = Math.max(0, Math.cos(run)) * 2.6; liftB = Math.max(0, -Math.cos(run)) * 2.6; }
    else { legA = 0.13; legB = -0.13; }
    drawPlayerLeg(ctx, -3, -21, legB, liftB, false, '#1f1d31', '#35251f');
    drawPlayerLeg(ctx, 3, -21, legA, liftA, true, '#2a2840', '#49332a');

    ctx.save();
    ctx.rotate(lean);
    var bob = (p.onGround && !p.dead) ? (moving ? -Math.abs(Math.sin(run)) * 2 : Math.sin(time * 2.4) * 1.1) : 0;
    var wind = clamp(Math.abs(p.vx) / 280, 0, 1) * 12;
    ctx.translate(0, bob);

    // capa
    drawPlayerCloak(ctx, p, time, wind);

    // braço de trás (não espada)
    ctx.lineCap = 'round';
    line(ctx, -6, -36, -10, -27, INK, 7); line(ctx, -6, -36, -10, -27, '#2b273a', 4.8);
    line(ctx, -10, -27, -6, -21, INK, 6.5); line(ctx, -10, -27, -6, -21, '#4a3d38', 4.2);
    rr(ctx, -9.5, -26.5, 7, 7, 2.4); ctx.fillStyle = '#6f7b96'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();

    // tronco
    rr(ctx, -9, -40.5, 18, 23, 5); ctx.fillStyle = '#2e293f'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
    // peitoral de placas
    rr(ctx, -6, -37, 12.5, 10, 3); ctx.fillStyle = '#44405e'; ctx.fill(); ctx.strokeStyle = '#151222'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(-4.5, -35.6, 8.5, 2);
    // correia
    line(ctx, -7.5, -39, 6.5, -24.5, '#7c5330', 2.8);
    ctx.fillStyle = '#d9ad5a'; circ(ctx, 0.5, -32, 1.6, '#d9ad5a', '#3b2811', 1);
    // cinto e fivela
    rr(ctx, -9.5, -23.2, 19, 4.8, 1.8); ctx.fillStyle = '#a87a3e'; ctx.fill(); ctx.strokeStyle = '#3a2412'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#ffdd9a'; ctx.fillRect(1.5, -23.4, 4.4, 5.2); ctx.fillStyle = '#6b4a21'; ctx.fillRect(3.1, -22.2, 1.2, 2.8);
    // aba do tabardo
    poly(ctx, [[-5.5, -18.8], [4.5, -18.8], [6.5, -8.5], [1.5, -10.8], [-3, -8], [-6.5, -10.2]], '#8d1f2c', '#330911', 1.8);
    // fivela do tabardo
    ctx.fillStyle = '#e3b659'; ctx.fillRect(-1.6, -15, 3.2, 3.2);

    // ombreira
    ell(ctx, 7.6, -38.4, 6.4, 5.4, '#7d87a3', '#141220', 2.2);
    ell(ctx, 6.5, -40, 2.8, 1.5, 'rgba(255,255,255,0.28)');
    ctx.fillStyle = '#e0b357'; circ(ctx, 8.2, -37.4, 1.2, '#e0b357', '#3b2811', 0.8);

    // cabeça / capuz
    ctx.beginPath();
    ctx.moveTo(-4.5, -52); ctx.quadraticCurveTo(-14, -57.5, -17.5, -66); ctx.quadraticCurveTo(-6, -63.5, 3, -55); ctx.closePath();
    ctx.fillStyle = '#8a1d2a'; ctx.fill(); ctx.strokeStyle = '#330911'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    ell(ctx, 0.5, -48, 10.6, 10.9, '#aa2a35', '#360912', 2.4);
    ctx.strokeStyle = 'rgba(255,145,130,0.36)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0.5, -48, 8.4, Math.PI * 1.02, Math.PI * 1.64); ctx.stroke();
    // abertura do rosto
    ell(ctx, 4.2, -46, 6.5, 6.8, '#0b0913');
    ell(ctx, 4.4, -45.4, 5.2, 5.4, '#151120');
    // olhos
    glow(ctx, 5.5, -46.6, 13, '255,170,70', 0.26);
    ctx.fillStyle = '#ffc35c'; ctx.fillRect(2.7, -48, 3.4, 2.3); ctx.fillRect(7.2, -47.8, 2.6, 2.1);
    // detalhe
    line(ctx, 7.5, -42, 6.2, -44.5, 'rgba(200,90,90,0.6)', 1.2);
    // lenço
    rr(ctx, -8.6, -40, 18, 5.6, 2.6); ctx.fillStyle = '#c23a3f'; ctx.fill(); ctx.strokeStyle = '#3b0c14'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-8, -38.8); ctx.quadraticCurveTo(-15 - wind * 0.35, -36 + Math.sin(time * 7) * 2.4, -22 - wind * 0.55, -30 + Math.cos(time * 6) * 2.2);
    ctx.lineTo(-15.5, -31.5); ctx.quadraticCurveTo(-11, -34.5, -8, -35.2); ctx.closePath(); ctx.fillStyle = '#a62a34'; ctx.fill(); ctx.strokeStyle = '#3b0c14'; ctx.lineWidth = 1.6; ctx.stroke();

    // braço da espada + golpes
    var sx = 6, sy = -35.8, curA, startA, drawing = false;
    var attacking = p.attacking && typeof p.attackProgress === 'number';
    var isSpecial = (p.specialTimer || 0) > 0;
    if (attacking) {
      var prog = clamp(p.attackProgress, 0, 1);
      var t = easeOutCubic(clamp(prog / 0.62, 0, 1));
      var finisher = p.comboIndex % 2 === 1;
      if (!finisher) { startA = -1.95; curA = lerp(startA, 0.64, t); }
      else { startA = 0.98; curA = lerp(startA, -1.72, t); }
      if (prog > 0.02 && prog < 0.8) {
        drawSlashArc(ctx, sx, sy, finisher ? 46 : 49, 21, startA, curA,
          'rgba(255,120,70,0)', finisher ? 'rgba(255,130,104,0.72)' : 'rgba(255,202,104,0.74)');
      }
      if (prog > 0.62) curA = lerp(curA, 0.95, easeOutQuad(clamp((prog - 0.62) / 0.38, 0, 1)));
      drawing = true;
    } else if (isSpecial) {
      var sp = 1 - clamp(p.specialTimer / 0.5, 0, 1);
      curA = -0.85 + Math.sin(time * 44) * 0.2;
      drawSpecialAura(ctx, time, sp);
      drawing = true;
    } else if (p.dashTimer > 0) {
      curA = 1.35; drawing = true;
    } else {
      curA = p.onGround ? (moving ? 1.02 + Math.sin(run) * 0.08 : 0.92 + Math.sin(time * 2.2) * 0.05) : 0.5;
      drawing = true;
    }
    if (drawing) drawSwordArm(ctx, sx, sy, curA, attacking || isSpecial);

    // aura de dano
    if (p.hurtTimer > 0) glow(ctx, 0, -28, 38, '255,70,60', 0.45);
    ctx.restore();
    ctx.restore();
  }

  /* ---------- Rato de Esgoto ---------- */
  function drawRato(ctx, e, time) {
    var cx = e.x + e.w / 2, floorY = e.floorY || (e.y + e.h);
    var airborne = (e.airT || 0) > 0;
    var sh = airborne ? clamp(1 - (floorY - (e.y + e.h)) / 80, 0.3, 1) : 1;
    ell(ctx, cx, floorY - 1, 15 * sh, 3.5 * sh, 'rgba(0,0,0,' + 0.32 * sh + ')');
    ctx.save();
    ctx.translate(cx, e.y + e.h - 1);
    ctx.scale(e.facing < 0 ? -1 : 1, 1);
    var tilt = clamp((e.vy || 0) / 1000, -0.36, 0.3);
    ctx.translate(0, -9); ctx.rotate(tilt); ctx.translate(0, 9);
    var ph = e.animT * 15;
    // cauda
    var tw = Math.sin(e.animT * 9) * 5;
    ctx.strokeStyle = '#c77d86'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, -10); ctx.quadraticCurveTo(-23, -6 + tw * 0.4, -28, -14 + tw); ctx.stroke();
    // patas de trás
    ell(ctx, -8 + Math.sin(ph) * 2.6, -2, 5.2, 3.2, '#2b2a3c');
    ell(ctx, 3 + Math.sin(ph + Math.PI) * 2.6, -2, 5.2, 3.2, '#2b2a3c');
    // corpo
    ell(ctx, -1, -11, 14.8, 9.2, '#666b82', INK, 2.4);
    ell(ctx, 2, -8.2, 9.5, 4.8, '#969cb2');
    poly(ctx, [[-11, -14], [-7.5, -19], [-4, -14.4], [-1, -19.5], [2, -14.8]], '#4e526a', INK, 1.8);
    // cabeça
    ell(ctx, 11.6, -11, 8.6, 7.6, '#72788f', INK, 2.3);
    circ(ctx, 7, -19, 4.4, '#595d75', INK, 2); circ(ctx, 13.4, -18, 3.8, '#595d75', INK, 2);
    circ(ctx, 7, -19, 2, '#d18e9a'); circ(ctx, 13.4, -18, 1.7, '#d18e9a');
    // focinho
    ell(ctx, 18.4, -9, 4.8, 3.3, '#a6a2b6', INK, 1.8);
    circ(ctx, 22.2, -8.7, 1.7, '#e58a9a', '#3a1b22', 1);
    ctx.fillStyle = '#fff6da'; ctx.fillRect(17.2, -6.8, 2, 2.8); ctx.fillRect(19.8, -6.8, 1.8, 2.3);
    // olho vermelho
    glow(ctx, 13.8, -12.8, 10, '255,70,60', e.windupT > 0 ? 0.7 : 0.42);
    circ(ctx, 13.8, -12.8, 2.1, '#ff5642', '#3a0a0a', 1); circ(ctx, 14.3, -13.2, 0.7, '#ffd6c0');
    // bigodes
    line(ctx, 20, -9, 27.5, -11, 'rgba(230,225,240,0.55)', 1.2);
    line(ctx, 20, -8, 27.5, -6.5, 'rgba(230,225,240,0.55)', 1.2);
    // patas da frente
    ell(ctx, 10 + Math.sin(ph) * 2.6, -2, 5, 3, '#7a7f95');
    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, e.y + e.h / 2, 30, '255,240,220', 0.4);
  }

  /* ---------- Corvo da Forca ---------- */
  function drawCrowWing(ctx, ox, oy, rot, base, hi, fold) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(rot);
    if (fold) ctx.scale(0.78, 1);
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.quadraticCurveTo(-4, -22, -18, -31); ctx.quadraticCurveTo(-27, -29, -32, -20);
    ctx.lineTo(-23, -18); ctx.lineTo(-29, -11); ctx.lineTo(-18, -12); ctx.lineTo(-20, -5); ctx.lineTo(-10, -8); ctx.closePath();
    ctx.fillStyle = base; ctx.fill(); ctx.strokeStyle = '#06070d'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = hi; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-2, -2); ctx.quadraticCurveTo(-8, -18, -24, -26); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-12, -9); ctx.quadraticCurveTo(-15, -16, -23, -22); ctx.stroke();
    ctx.restore();
  }

  function drawCorvo(ctx, e, time) {
    var cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    var dive = e.state === 'dive';
    var windup = e.state === 'windup';
    var flap = Math.sin(e.animT * 15);
    if (e.floorY) ell(ctx, cx, e.floorY - 1, 10, 2.6, 'rgba(0,0,0,0.2)');
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(e.facing < 0 ? -1 : 1, 1);
    ctx.rotate(dive ? 0.45 : -0.06 + flap * 0.05);
    // asa de trás
    var backRot = dive ? -0.82 : (windup ? 0.95 + flap * 0.12 : -0.12 + flap * 0.82);
    drawCrowWing(ctx, -1, -3, backRot, '#0d0e18', '#292b46', dive);
    // cauda
    poly(ctx, [[-11, 0], [-25, -5.5], [-21, 0], [-26, 5.5], [-11, 2]], '#11121e', '#06070d', 1.8);
    // corpo
    ell(ctx, 0, 1, 12.2, 8.2, '#171927', '#06070d', 2.2);
    ell(ctx, 1, 3.4, 8, 4.2, '#2d3050');
    // cabeça
    circ(ctx, 9, -4, 6.6, '#1b1d2f', '#06070d', 2.2);
    // bico
    poly(ctx, [[14, -5.5], [26, -2.5], [14, -1]], '#d99536', '#4d2c10', 1.8);
    line(ctx, 15, -3.4, 23, -3, 'rgba(255,232,164,0.55)', 1);
    // olho
    glow(ctx, 11.2, -5.2, windup ? 15 : 10, '255,70,50', windup ? 0.85 : 0.45);
    circ(ctx, 11.2, -5.2, 1.9, '#ff5c45', '#3b0b0b', 0.8);
    circ(ctx, 11.6, -5.6, 0.6, '#ffe0d0');
    // asa da frente
    drawCrowWing(ctx, 2, -2, backRot - 0.18, '#1b1d30', '#3b4068', dive);
    // garras
    if (dive) {
      line(ctx, 6, 8, 14, 12, '#dc9f46', 2.4); line(ctx, 2, 8, 8, 13, '#dc9f46', 2.4);
    } else {
      line(ctx, 3, 7, 4.5, 12.5, '#d39b48', 2); line(ctx, 6, 7, 8.5, 11.5, '#d39b48', 2);
    }
    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, cy, 34, '255,240,220', 0.42);
  }

  /* ---------- Capanga do Rei ---------- */
  function drawCapanga(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    ell(ctx, cx, (e.floorY || foot) - 1, 18, 4.4, 'rgba(0,0,0,0.34)');
    ctx.save();
    ctx.translate(cx, foot);
    ctx.scale(e.facing < 0 ? -1 : 1, 1);
    var moving = Math.abs(e.vx || 0) > 10;
    var ph = e.animT * 10;
    var legA = moving ? Math.sin(ph) * 0.55 : 0.12, legB = moving ? -Math.sin(ph) * 0.55 : -0.12;
    drawPlayerLeg(ctx, -4, -22, legB, 0, false, '#292638', '#36271f');
    drawPlayerLeg(ctx, 4, -22, legA, 0, true, '#312d42', '#453126');
    var bob = moving ? -Math.abs(Math.sin(ph)) * 1.6 : Math.sin(time * 2 + (e.spawnX || 0)) * 0.8;
    ctx.translate(0, bob);

    // tronco largo
    ctx.beginPath();
    ctx.moveTo(-12, -22); ctx.quadraticCurveTo(-15, -40, -10, -43); ctx.lineTo(10, -43);
    ctx.quadraticCurveTo(15, -40, 12, -22); ctx.closePath();
    ctx.fillStyle = '#4b3b2d'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
    // colete / tabardo real
    poly(ctx, [[-5, -42], [8, -42], [9, -23], [-3, -23]], '#8f1f2a', '#340a10', 1.8);
    ctx.fillStyle = '#e0b050'; ctx.fillRect(-1, -35, 3, 9); ctx.fillRect(-3.5, -33, 8, 2.4); ctx.fillRect(-3.5, -27, 8, 2.4);
    // alça de couro
    line(ctx, -10, -41, 8, -25, '#7a5634', 3.2);
    // cinto
    rr(ctx, -12.5, -25, 25, 5, 2); ctx.fillStyle = '#3a2b20'; ctx.fill(); ctx.strokeStyle = '#120c0a'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#c9a24a'; ctx.fillRect(2, -24.6, 5, 4.2);

    // braço de trás
    line(ctx, -10, -39, -16, -30, INK, 8); line(ctx, -10, -39, -16, -30, '#5a4736', 5.4);
    line(ctx, -16, -30, -13, -23, INK, 7); line(ctx, -16, -30, -13, -23, '#c69778', 4.6);
    circ(ctx, -13, -21.5, 4.2, '#c69778', INK, 2);

    // cabeça
    circ(ctx, 3, -48.5, 8.6, '#c69778', INK, 2.3);
    ell(ctx, 4, -44.5, 6.6, 4.6, '#8f6650');
    // barba
    ctx.beginPath(); ctx.moveTo(-3, -45); ctx.quadraticCurveTo(4, -36, 11, -45); ctx.quadraticCurveTo(4, -42, -3, -45); ctx.fillStyle = '#3f2e25'; ctx.fill();
    // bandana vermelha
    ctx.beginPath(); ctx.moveTo(-6, -52); ctx.quadraticCurveTo(3, -60, 12, -52); ctx.lineTo(12, -49.5); ctx.quadraticCurveTo(3, -54, -6, -49.5); ctx.closePath();
    ctx.fillStyle = '#a52830'; ctx.fill(); ctx.strokeStyle = '#3b0b10'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, -51); ctx.quadraticCurveTo(-13, -50 + Math.sin(time * 6) * 2, -17, -44); ctx.lineTo(-11, -46); ctx.closePath(); ctx.fillStyle = '#8a1f28'; ctx.fill();
    // olhos e sobrancelhas
    ctx.fillStyle = '#1b1218'; ctx.fillRect(2.5, -49.5, 3.4, 2.2); ctx.fillRect(8, -49.5, 2.6, 2);
    line(ctx, 1.4, -52, 6.2, -50.4, '#2a1a14', 2.2); line(ctx, 8, -50.2, 11.6, -52, '#2a1a14', 2.2);
    // nariz e cicatriz
    line(ctx, 7, -46.5, 9.5, -44.5, '#7c5442', 2);
    line(ctx, 10.8, -47.8, 11.2, -43.2, 'rgba(110,50,45,0.8)', 1.4);

    // braço direito + clava
    var windup = (e.windupT || 0) > 0, hit = (e.attackT || 0) > 0;
    var shx = 9, shy = -39, ang, handX, handY, clubAng;
    if (windup) {
      ang = -2.15; handX = shx + Math.cos(ang) * 13; handY = shy + Math.sin(ang) * 13; clubAng = -1.95 + Math.sin(time * 35) * 0.04;
    } else if (hit) {
      handX = 17; handY = -26; clubAng = 0.55;
      drawSlashArc(ctx, 8, -36, 45, 20, -2.1, 0.62, 'rgba(255,110,60,0)', 'rgba(255,170,90,0.6)');
    } else {
      handX = 15; handY = -29; clubAng = -0.75 + Math.sin(time * 2) * 0.04;
    }
    ctx.lineCap = 'round';
    line(ctx, shx, shy, handX, handY, INK, 9); line(ctx, shx, shy, handX, handY, '#5a4736', 6.2);
    circ(ctx, handX, handY, 4.6, '#c69778', INK, 2.2);
    // clava
    ctx.save(); ctx.translate(handX, handY); ctx.rotate(clubAng);
    rr(ctx, -5, -3.2, 26, 6.4, 3); ctx.fillStyle = '#7a5634'; ctx.fill(); ctx.strokeStyle = '#24140a'; ctx.lineWidth = 2; ctx.stroke();
    rr(ctx, 20, -8.5, 19, 17, 6); ctx.fillStyle = '#8c673f'; ctx.fill(); ctx.strokeStyle = '#24140a'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = '#5d4025';
    [[25, -7], [32, -5], [36, 2], [28, 7], [23, 1]].forEach(function (p) { circ(ctx, p[0], p[1], 2.2, '#c5c0d2', '#3b3448', 1.2); });
    if (windup) glow(ctx, 30, 0, 28, '255,150,60', 0.5);
    ctx.restore();
    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, e.y + e.h / 2, 36, '255,240,220', 0.42);
  }

  /* ---------- Duende do Beco ---------- */
  function drawDuende(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    var floorY = e.floorY || foot;
    var airborne = (e.airT || 0) > 0;
    var sh = airborne ? clamp(1 - (floorY - foot) / 110, 0.35, 1) : 1;
    ell(ctx, cx, floorY - 1, 14 * sh, 3.6 * sh, 'rgba(0,0,0,' + 0.33 * sh + ')');
    ctx.save();
    ctx.translate(cx, foot);
    ctx.scale(e.facing < 0 ? -1 : 1, 1);
    var windup = (e.windupT || 0) > 0, hit = (e.attackT || 0) > 0;
    if (airborne) ctx.rotate(clamp((e.vy || 0) / 1400, -0.28, 0.3));
    if (windup && !airborne) { ctx.translate(0, 3); ctx.scale(1.08, 0.9); }
    var bob = airborne ? 0 : Math.sin(time * 4 + (e.spawnX || 0)) * 1.2;

    // pernas curtas
    var legSwing = airborne ? 0.5 : (Math.abs(e.vx || 0) > 12 ? Math.sin(e.animT * 14) * 0.6 : 0.15);
    drawPlayerLeg(ctx, -4, -14, -legSwing, airborne ? 2 : 0, false, '#3f5a34', '#5a3a25');
    drawPlayerLeg(ctx, 4, -14, legSwing, airborne ? 2 : 0, true, '#4a6b3b', '#6b472c');

    ctx.translate(0, bob - 6);

    // sacola nas costas
    ell(ctx, -12, -11, 8.5, 9.5, '#8b6a45', INK, 2.2);
    line(ctx, -16, -19, -9, -15, '#3f2a18', 2.4);
    ctx.fillStyle = '#c9a25c'; ctx.fillRect(-15, -13, 4, 3);
    // corcunda / colete
    ell(ctx, -1, -6, 11.5, 11, '#5a4633', INK, 2.3);
    ell(ctx, 2, -4.5, 6.8, 6.8, '#8d6c4b');
    // remendo
    rr(ctx, -4, -9, 6, 6, 1.5); ctx.fillStyle = '#775a3f'; ctx.fill(); ctx.strokeStyle = '#33231a'; ctx.lineWidth = 1.2; ctx.stroke();
    line(ctx, -2, -8, -2, -4, '#d6c09b', 1); line(ctx, -3.5, -6, -0.5, -6, '#d9c8a8', 1);
    // cinto
    rr(ctx, -12, -1, 22, 3.8, 1.5); ctx.fillStyle = '#3d2a1d'; ctx.fill(); ctx.fillStyle = '#d2a94e'; ctx.fillRect(2, -1, 3.5, 3.8);

    // cabeça grande
    circ(ctx, 3, -24, 11.5, '#72aa4d', INK, 2.4);
    ell(ctx, 2, -21, 9, 7, '#8fc367');
    // orelhas enormes
    poly(ctx, [[-7, -28], [-25, -34], [-19, -21], [-7, -21]], '#6da248', INK, 2.2);
    poly(ctx, [[11, -29], [25, -38], [21, -24], [12, -21]], '#7db453', INK, 2.2);
    poly(ctx, [[-9, -26.5], [-20, -31], [-16, -23.5]], '#c2848d');
    poly(ctx, [[14, -28], [21.5, -34], [18.5, -26]], '#c2848d');
    // olhos amarelos
    glow(ctx, 6.5, -26, 11, '255,210,70', windup ? 0.6 : 0.32);
    ell(ctx, 1.2, -26, 3.6, 4.2, '#ffe06a', INK, 1.8); ell(ctx, 9, -26, 3.6, 4.2, '#ffe06a', INK, 1.8);
    ctx.fillStyle = '#1b120c'; ctx.fillRect(2, -27.2, 1.9, 4.2); ctx.fillRect(9.8, -27.2, 1.9, 4.2);
    // sobrancelhas
    line(ctx, -2, -31, 4.5, -29.2, '#2f4a22', 2.4); line(ctx, 8, -29.4, 13.5, -31.4, '#2f4a22', 2.4);
    // nariz comprido
    ctx.beginPath(); ctx.moveTo(7, -25); ctx.quadraticCurveTo(15, -21, 11, -18); ctx.quadraticCurveTo(7, -19, 5, -21); ctx.closePath();
    ctx.fillStyle = '#659a43'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.8; ctx.stroke();
    // bocarra
    if (windup || hit || airborne) {
      ell(ctx, 6, -15.5, 6.5, 4.2, '#2c1618', INK, 1.8);
      ctx.fillStyle = '#fff4d4'; ctx.fillRect(2.5, -18.2, 2.4, 3.2); ctx.fillRect(6.4, -18.4, 2.4, 3.2); ctx.fillRect(9.8, -17.8, 2, 2.8);
      poly(ctx, [[4, -12.4], [5.6, -14.4], [7, -12.4], [8.6, -14.4], [10, -12.6]], '#fff4d4');
    } else {
      ctx.beginPath(); ctx.moveTo(0, -17); ctx.quadraticCurveTo(7, -11.5, 13, -17.5); ctx.strokeStyle = '#2c1618'; ctx.lineWidth = 2.2; ctx.stroke();
      ctx.fillStyle = '#fff4d4'; ctx.fillRect(5, -15.2, 2, 2.5);
    }
    // gorro vermelho com aba
    ctx.beginPath(); ctx.moveTo(-9, -31); ctx.quadraticCurveTo(0, -44, 14, -35); ctx.quadraticCurveTo(5, -35, -8, -30); ctx.closePath();
    ctx.fillStyle = '#8f2e2c'; ctx.fill(); ctx.strokeStyle = '#351012'; ctx.lineWidth = 2.2; ctx.stroke();
    // ponta do gorro caindo
    ctx.beginPath(); ctx.moveTo(8, -37); ctx.quadraticCurveTo(20, -44 + Math.sin(time * 5) * 2, 25, -34 + Math.sin(time * 5 + 1) * 2);
    ctx.quadraticCurveTo(18, -36, 13, -34); ctx.closePath(); ctx.fillStyle = '#7a2323'; ctx.fill(); ctx.strokeStyle = '#351012'; ctx.lineWidth = 2; ctx.stroke();
    circ(ctx, 26, -33 + Math.sin(time * 5 + 1) * 2, 2.8, '#e3b45a', '#3f2910', 1.2);

    // braços
    var armAng = hit ? 0.55 : (windup ? -1.55 : (airborne ? -0.8 : 0.75));
    var ashx = 8, ashy = -10, ahx = ashx + Math.cos(armAng) * 13, ahy = ashy + Math.sin(armAng) * 13;
    ctx.lineCap = 'round'; line(ctx, ashx, ashy, ahx, ahy, INK, 7); line(ctx, ashx, ashy, ahx, ahy, '#72aa4d', 4.3);
    circ(ctx, ahx, ahy, 3.6, '#86bd5b', INK, 2);
    // adaga
    ctx.save(); ctx.translate(ahx, ahy); ctx.rotate(hit ? 0.5 : (windup ? -1.3 : 1.0));
    rr(ctx, -3, -1.8, 7, 3.6, 1.4); ctx.fillStyle = '#5a3a22'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(4, -2.6); ctx.lineTo(20, -1.2); ctx.lineTo(24, 0); ctx.lineTo(20, 1.4); ctx.lineTo(4, 2.6); ctx.closePath();
    ctx.fillStyle = '#c5cfdf'; ctx.fill(); ctx.strokeStyle = '#181b28'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.restore();
    // braço de trás
    line(ctx, -7, -9, -13, -4, INK, 6); line(ctx, -7, -9, -13, -4, '#5f9240', 3.8);

    if (hit && (e.attackT || 0) > 0) {
      drawSlashArc(ctx, 8, -14, 32, 14, -1.5, 0.7, 'rgba(200,255,150,0)', 'rgba(190,255,140,0.5)');
    }
    if (windup) glow(ctx, 2, -16, 24, '255,200,80', 0.32);
    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, e.y + e.h / 2, 34, '255,240,220', 0.42);
  }

  /* ---------- Bruxa da Praça ---------- */
  function drawBruxa(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    var floorY = e.floorY || foot;
    var float = Math.sin(time * 2.6 + (e.spawnX || 0) * 0.05) * 3.5;
    var cast = (e.windupT || 0) > 0, shot = (e.attackT || 0) > 0;
    ell(ctx, cx, floorY - 1, 13, 3.4, 'rgba(0,0,0,0.28)');
    ctx.save();
    ctx.translate(cx, foot + float - 6);
    ctx.scale(e.facing < 0 ? -1 : 1, 1);

    // fumaça verde sob a barra da saia
    var sg = 0.5 + 0.5 * Math.sin(time * 3 + (e.spawnX || 0));
    ell(ctx, 0, 1, 15 + sg * 3, 4.5, 'rgba(110,220,120,' + (0.15 + sg * 0.12) + ')');
    ell(ctx, -6, 3, 7, 3, 'rgba(140,255,150,0.16)');
    ell(ctx, 7, 4, 6, 2.6, 'rgba(90,190,110,0.18)');

    // saia / vestido esfarrapado
    var sway = Math.sin(time * 3.4 + (e.spawnX || 0)) * 2.6;
    ctx.beginPath();
    ctx.moveTo(-7, -34);
    ctx.quadraticCurveTo(-13, -22, -17 + sway * 0.4, -8);
    ctx.lineTo(-12 + sway * 0.5, -4);
    ctx.lineTo(-8 + sway * 0.3, -9);
    ctx.lineTo(-3 + sway * 0.2, -3);
    ctx.lineTo(2 + sway * 0.3, -8);
    ctx.lineTo(8 + sway * 0.4, -3);
    ctx.lineTo(13 + sway * 0.5, -8);
    ctx.lineTo(16 + sway * 0.4, -16);
    ctx.quadraticCurveTo(11, -26, 7, -34);
    ctx.closePath();
    var rg = ctx.createLinearGradient(0, -36, 0, 0);
    rg.addColorStop(0, '#3a2350'); rg.addColorStop(0.6, '#261838'); rg.addColorStop(1, '#150e22');
    ctx.fillStyle = rg; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
    // remendos e barra
    ctx.strokeStyle = 'rgba(130, 90, 170, 0.45)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-10, -18); ctx.quadraticCurveTo(-12, -12, -13 + sway * 0.3, -8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(7, -18); ctx.quadraticCurveTo(10, -13, 11 + sway * 0.3, -9); ctx.stroke();
    rr(ctx, -4, -14, 7, 6, 1.5); ctx.fillStyle = '#4b2f5c'; ctx.fill(); ctx.strokeStyle = '#1a0f26'; ctx.lineWidth = 1; ctx.stroke();

    // xale / ombros
    ctx.beginPath(); ctx.moveTo(-10, -36); ctx.quadraticCurveTo(0, -41, 10, -36); ctx.quadraticCurveTo(15, -30, 12, -24); ctx.quadraticCurveTo(3, -29, -6, -26); ctx.quadraticCurveTo(-14, -28, -10, -36); ctx.closePath();
    ctx.fillStyle = '#57306b'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    // cordão com frasco
    ctx.strokeStyle = '#caa25a'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-7, -35); ctx.quadraticCurveTo(0, -28, 8, -35); ctx.stroke();
    circ(ctx, 0, -27.5, 2.6, '#79e08a', '#173a20', 1.1);

    // cabeça (verde pálida)
    ell(ctx, 2, -45, 8, 8.4, '#8dc08a', INK, 2.3);
    // queixo comprido
    ctx.beginPath(); ctx.moveTo(-1, -40); ctx.quadraticCurveTo(4, -33, 9, -40); ctx.quadraticCurveTo(4, -38.5, -1, -40); ctx.fillStyle = '#79ad76'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.stroke();
    // nariz grande e verruga
    ctx.beginPath(); ctx.moveTo(6, -46); ctx.quadraticCurveTo(15, -43, 11, -39.5); ctx.quadraticCurveTo(7, -40, 5, -42); ctx.closePath();
    ctx.fillStyle = '#7bb078'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.7; ctx.stroke();
    circ(ctx, 12.4, -41.4, 1.7, '#6fa06c', INK, 1);
    // olhos
    glow(ctx, 5.5, -47, cast ? 16 : 10, '150,255,120', cast ? 0.75 : 0.4);
    ctx.fillStyle = cast ? '#eaffb8' : '#b8ff8a';
    ctx.beginPath(); ctx.ellipse(2.4, -47, 2.7, 2.1, 0.2, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(8.8, -47.2, 2.3, 2, 0.2, 0, TAU); ctx.fill();
    ctx.fillStyle = '#14220e'; circ(ctx, 3, -47, 1.1, '#14220e'); circ(ctx, 9.2, -47.2, 1, '#14220e');
    // sobrancelhas / verrugas
    line(ctx, -1, -50.4, 4.6, -49, '#3f5c3d', 2); line(ctx, 7.6, -49.2, 11.4, -51, '#3f5c3d', 1.8);
    circ(ctx, -3, -42, 1.5, '#6fa06c', '#26401f', 0.9);
    // boca torta
    ctx.beginPath(); ctx.moveTo(0, -38.6); ctx.quadraticCurveTo(5, -35.8, 10, -39.4); ctx.strokeStyle = '#1c2a18'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#e9e0b8'; ctx.fillRect(6, -37.4, 1.7, 1.8);
    // cabelo grisalho saindo do chapéu
    ctx.strokeStyle = '#b9b6c8'; ctx.lineWidth = 2.2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-5, -49); ctx.quadraticCurveTo(-11, -44 + Math.sin(time * 4) * 1.4, -10, -36); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-3, -48); ctx.quadraticCurveTo(-7, -43, -5, -37); ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(9, -48); ctx.quadraticCurveTo(13, -44, 11, -38); ctx.stroke();

    // chapéu pontudo com fita
    ctx.beginPath();
    ctx.moveTo(-14, -51);
    ctx.quadraticCurveTo(-2, -56, 16, -51);
    ctx.quadraticCurveTo(8, -58, 15, -64);
    ctx.quadraticCurveTo(-3, -64, -17, -72 + Math.sin(time * 2.4) * 1.6);
    ctx.quadraticCurveTo(-10, -60, -14, -51);
    ctx.closePath();
    var hg = ctx.createLinearGradient(-16, -70, 12, -50);
    hg.addColorStop(0, '#3f2354'); hg.addColorStop(1, '#1e102e');
    ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.3; ctx.lineJoin = 'round'; ctx.stroke();
    // fita e fivela
    ctx.beginPath(); ctx.moveTo(-14, -52); ctx.quadraticCurveTo(0, -57, 15, -52); ctx.lineTo(14, -48.5); ctx.quadraticCurveTo(0, -53.5, -13, -48.5); ctx.closePath();
    ctx.fillStyle = '#c9a24a'; ctx.fill(); ctx.strokeStyle = '#3a2810'; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = '#ffdf9a'; ctx.fillRect(1.5, -53.6, 4.4, 4.4); ctx.fillStyle = '#5a3f1a'; ctx.fillRect(3, -52.4, 1.4, 2);
    // ponta curvada

    // braço esquerdo (livre)
    var armS = Math.sin(time * 2 + 1) * 0.2;
    ctx.lineCap = 'round';
    line(ctx, -7, -33, -15, -24 + armS * 4, INK, 7); line(ctx, -7, -33, -15, -24 + armS * 4, '#40255a', 4.6);
    circ(ctx, -16, -22 + armS * 4, 3.6, '#8dc08a', INK, 1.8);

    // braço direito com cajado (levantado ao conjurar)
    var staffA = cast ? -1.28 : (shot ? -0.55 : -0.95 + Math.sin(time * 2.4) * 0.06);
    var sx = 7, sy = -33;
    var hx = sx + Math.cos(staffA) * 11, hy = sy + Math.sin(staffA) * 11;
    line(ctx, sx, sy, hx, hy, INK, 7.5); line(ctx, sx, sy, hx, hy, '#482a62', 4.8);
    circ(ctx, hx, hy, 3.6, '#8dc08a', INK, 1.8);
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(staffA + 0.22);
    // cajado retorcido
    ctx.strokeStyle = '#2c1a12'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-22, 0); ctx.lineTo(18, 0); ctx.quadraticCurveTo(27, 0, 29, -8); ctx.quadraticCurveTo(30, -16, 22, -16); ctx.quadraticCurveTo(15, -15, 18, -9); ctx.stroke();
    ctx.strokeStyle = '#6b4426'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-22, -1); ctx.lineTo(16, -1); ctx.stroke();
    // orbe / chama verde na ponta
    var orb = cast ? 0.85 + 0.15 * Math.sin(time * 28) : 0.6 + 0.15 * Math.sin(time * 6);
    glow(ctx, 22, -12, (cast ? 46 : 28) * orb + 8, '120,255,130', cast ? 0.55 : 0.3);
    circ(ctx, 22, -11, cast ? 7.5 : 5, '#b9ff9a');
    circ(ctx, 22, -11, cast ? 4.4 : 3, '#f2ffd9');
    // faíscas ao redor do orbe
    for (var i = 0; i < 3; i++) {
      var a = time * 3 + i * 2.1;
      circ(ctx, 22 + Math.cos(a) * (12 + i * 3), -11 + Math.sin(a) * (9 + i * 2), 1.5, 'rgba(180,255,150,0.8)');
    }
    // corvos / morcegos minúsculos (detalhe)
    ctx.restore();

    // gargalhada / conjuração
    if (cast) glow(ctx, 0, -42, 40, '130,255,130', 0.28);
    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, e.y + e.h / 2, 38, '255,240,220', 0.45);
  }

  /* ---------- Gárgula ---------- */
  function drawGargulaWing(ctx, ox, oy, rot, fold, col, hi) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.rotate(rot);
    if (fold) ctx.scale(1, 0.72);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(4, -22, 20, -30);
    ctx.lineTo(14, -20); ctx.lineTo(27, -22); ctx.lineTo(16, -13); ctx.lineTo(28, -8); ctx.lineTo(13, -4); ctx.lineTo(3, 4);
    ctx.closePath();
    ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#110d18'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = hi; ctx.lineWidth = 1.8; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(2, -2); ctx.quadraticCurveTo(7, -19, 19, -27); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -12); ctx.lineTo(23, -20); ctx.moveTo(9, -6); ctx.lineTo(23, -8); ctx.stroke();
    ctx.restore();
  }

  function drawGargula(ctx, e, time) {
    var cx = e.x + e.w / 2, cy = e.y + e.h / 2;
    var dive = e.state === 'dive', windup = e.state === 'windup';
    var flap = Math.sin(e.animT * 9);
    var hover = Math.sin(time * 2.2 + (e.spawnX || 0) * 0.05) * 2.5;
    if (e.floorY) ell(ctx, cx, e.floorY - 1, 14, 3.4, 'rgba(0,0,0,' + clamp(1 - (e.floorY - (e.y + e.h)) / 260, 0.08, 0.26) + ')');
    ctx.save();
    ctx.translate(cx, cy + (dive ? 0 : hover));
    ctx.scale(e.facing < 0 ? -1 : 1, 1);
    if (dive) ctx.rotate(0.5);
    else if (windup) ctx.rotate(-0.12);

    // asa de trás
    drawGargulaWing(ctx, -4, -6, dive ? 0.55 : (windup ? -0.35 : -0.15 + flap * 0.75), dive, '#463f5e', '#6c6489');

    // cauda
    var tw = Math.sin(time * 4 + (e.spawnX || 0)) * 4;
    ctx.strokeStyle = '#3a344c'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-12, 4); ctx.quadraticCurveTo(-24, 8, -28, 2 + tw); ctx.stroke();
    ctx.strokeStyle = '#5a5274'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-13, 2.4); ctx.quadraticCurveTo(-23, 6, -27, 1 + tw); ctx.stroke();
    poly(ctx, [[-28, 2 + tw], [-35, -2 + tw], [-30, 5 + tw], [-34, 9 + tw], [-26, 5 + tw]], '#3a344c', '#110d18', 1.6);

    // pernas / garras
    var legKick = dive ? -0.7 : 0.25 + flap * 0.15;
    [-5, 5].forEach(function (lx) {
      ctx.save(); ctx.translate(lx, 8); ctx.rotate(legKick);
      rr(ctx, -3.2, 0, 6.4, 11, 2.5); ctx.fillStyle = '#4a4363'; ctx.fill(); ctx.strokeStyle = '#110d18'; ctx.lineWidth = 2; ctx.stroke();
      poly(ctx, [[-4, 10], [4, 10], [6, 15], [2, 12.5], [0, 16], [-2, 12.5], [-6, 15]], '#6d6489', '#110d18', 1.6);
      ctx.restore();
    });

    // corpo de pedra
    ctx.beginPath();
    ctx.moveTo(-13, -6); ctx.quadraticCurveTo(-16, 8, -8, 12); ctx.lineTo(8, 12); ctx.quadraticCurveTo(16, 6, 13, -6);
    ctx.quadraticCurveTo(6, -14, -6, -14); ctx.closePath();
    var bg = ctx.createLinearGradient(0, -14, 0, 12);
    bg.addColorStop(0, '#665e84'); bg.addColorStop(0.55, '#4a4363'); bg.addColorStop(1, '#332e47');
    ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = '#110d18'; ctx.lineWidth = 2.4; ctx.stroke();
    // rachaduras com brilho
    var crackA = windup ? 0.95 : (dive ? 0.6 : 0.32 + 0.15 * Math.sin(time * 3 + (e.spawnX || 0)));
    glow(ctx, 0, -1, windup ? 34 : 22, '255,130,60', crackA * 0.6);
    ctx.strokeStyle = 'rgba(255,' + Math.round(120 + crackA * 80) + ',60,' + (0.35 + crackA * 0.6) + ')'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(-1, -3); ctx.lineTo(-5, 2); ctx.lineTo(-2, 8); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(5, -5); ctx.lineTo(3, 1); ctx.lineTo(7, 5); ctx.stroke();
    // placas do peito
    ctx.beginPath(); ctx.moveTo(-8, -6); ctx.quadraticCurveTo(0, -2, 8, -6); ctx.strokeStyle = 'rgba(20,14,30,0.55)'; ctx.lineWidth = 2; ctx.stroke();

    // cabeça
    ell(ctx, 6, -16, 11.6, 9.4, '#59517a', '#110d18', 2.4);
    ell(ctx, 9, -14.5, 6.5, 5.4, '#6b638c');
    // chifres
    ctx.beginPath(); ctx.moveTo(-1, -23); ctx.quadraticCurveTo(-5, -34, -12, -32); ctx.quadraticCurveTo(-7, -29, -6, -22); ctx.closePath();
    ctx.fillStyle = '#3d3654'; ctx.fill(); ctx.strokeStyle = '#110d18'; ctx.lineWidth = 2; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -24); ctx.quadraticCurveTo(10, -35, 18, -34); ctx.quadraticCurveTo(13, -30, 12, -22); ctx.closePath();
    ctx.fillStyle = '#453d5e'; ctx.fill(); ctx.strokeStyle = '#110d18'; ctx.lineWidth = 2; ctx.stroke();
    // orelha pontuda
    poly(ctx, [[-4, -17], [-13, -21], [-5, -13]], '#4a4363', '#110d18', 1.8);
    // sobrancelha de pedra
    poly(ctx, [[5, -22], [15, -20], [14, -16.6], [5, -18]], '#433c5b', '#110d18', 1.8);
    // olhos
    glow(ctx, 10, -16, windup ? 22 : 13, '255,120,50', windup ? 0.9 : 0.55);
    ell(ctx, 8.4, -16, 2.6, 2.1, windup ? '#ffd98a' : '#ff9a48', '#3a1608', 1);
    ell(ctx, 13.6, -15.6, 2.2, 1.9, windup ? '#ffd98a' : '#ff9a48', '#3a1608', 1);
    ctx.fillStyle = '#2a0e05'; ctx.fillRect(8.8, -17, 1.2, 2.4); ctx.fillRect(13.8, -16.6, 1.1, 2.2);
    // focinho e presas
    rr(ctx, 11, -12.6, 8.6, 6, 2.6); ctx.fillStyle = '#4d4569'; ctx.fill(); ctx.strokeStyle = '#110d18'; ctx.lineWidth = 1.8; ctx.stroke();
    if (dive || windup) {
      ell(ctx, 15, -8.5, 4.6, 2.8, '#230d16', '#110d18', 1.4);
      ctx.fillStyle = '#efe6cf'; poly(ctx, [[12.4, -10], [13.8, -7], [14.8, -9.8]], '#efe6cf'); poly(ctx, [[17.6, -9.8], [18.6, -7], [19.6, -10]], '#efe6cf');
    } else {
      line(ctx, 12, -9, 19, -9.6, '#1c1122', 1.8);
      poly(ctx, [[14.6, -9.6], [15.4, -6.6], [16.2, -9.6]], '#efe6cf');
    }
    // asa da frente
    drawGargulaWing(ctx, 1, -7, dive ? 0.3 : (windup ? -0.55 : -0.3 + flap * 0.85), dive, '#575074', '#8078a3');

    // linhas de velocidade ao investir
    if (dive) {
      ctx.strokeStyle = 'rgba(200,190,230,0.45)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      for (var i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-22 - i * 8, -8 + i * 8); ctx.lineTo(-40 - i * 10, -8 + i * 8); ctx.stroke(); }
    }
    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, cy, 42, '255,240,220', 0.45);
  }

  /* ---------- Alabardeiro Real ---------- */
  function drawAlabardeiro(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    ell(ctx, cx, (e.floorY || foot) - 1, 21, 5, 'rgba(0,0,0,0.36)');
    ctx.save();
    ctx.translate(cx, foot);
    ctx.scale(e.facing < 0 ? -1 : 1, 1);
    var windup = (e.windupT || 0) > 0, thrust = (e.attackT || 0) > 0;
    var moving = Math.abs(e.vx || 0) > 8 && !windup && !thrust;
    var ph = e.animT * 8;
    var legA = moving ? Math.sin(ph) * 0.5 : (windup ? -0.34 : (thrust ? 0.46 : 0.14));
    var legB = moving ? -Math.sin(ph) * 0.5 : (windup ? 0.34 : (thrust ? -0.42 : -0.14));
    var bob = moving ? -Math.abs(Math.sin(ph)) * 1.6 : 0;

    // pernas com grevas
    drawPlayerLeg(ctx, -6, -27, legB, 0, false, '#2b2e42', '#3c3f58');
    drawPlayerLeg(ctx, 6, -27, legA, 0, true, '#343850', '#4b5070');

    ctx.translate(0, bob + (windup ? 2 : 0));

    // faulda / saia de placas
    poly(ctx, [[-13, -31], [13, -31], [16, -17], [-16, -17]], '#3b3f58', '#0d0e17', 2.4);
    ctx.strokeStyle = '#5c6283'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-8, -30); ctx.lineTo(-10, -18); ctx.moveTo(0, -30); ctx.lineTo(0, -18); ctx.moveTo(8, -30); ctx.lineTo(10, -18); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(-13, -30.5, 26, 2.4);

    // tronco couraça
    ctx.beginPath();
    ctx.moveTo(-14, -54); ctx.quadraticCurveTo(0, -60, 14, -54); ctx.lineTo(12, -29); ctx.lineTo(-12, -29); ctx.closePath();
    var tg = ctx.createLinearGradient(-14, -56, 14, -30);
    tg.addColorStop(0, '#5f668a'); tg.addColorStop(0.5, '#3d4260'); tg.addColorStop(1, '#282b42');
    ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = '#0c0d16'; ctx.lineWidth = 2.5; ctx.stroke();
    // tabardo real vermelho
    poly(ctx, [[-6, -53], [7, -53], [8, -30], [-7, -30]], '#8c1c28', '#310910', 1.8);
    ctx.fillStyle = '#e2b556';
    ctx.fillRect(-2, -46, 5, 12); ctx.fillRect(-4.5, -43, 10, 2.4); ctx.fillRect(-4.5, -38.5, 10, 2.4);
    // cinto
    rr(ctx, -14, -32.5, 28, 5.4, 2); ctx.fillStyle = '#3a2b20'; ctx.fill(); ctx.strokeStyle = '#120c0a'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.fillStyle = '#dcb35c'; ctx.fillRect(1, -32, 5.4, 4.4);
    // brilho do peitoral
    ctx.strokeStyle = 'rgba(210,220,255,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(-9, -51); ctx.quadraticCurveTo(0, -55, 8, -51); ctx.stroke();

    // ombreiras
    ell(ctx, -14, -52, 6.6, 5.4, '#565d80', '#0c0d16', 2.2);
    ell(ctx, 14, -52, 6.6, 5.4, '#646c92', '#0c0d16', 2.2);
    ctx.fillStyle = '#dcb35c'; circ(ctx, -14, -52, 1.6, '#dcb35c'); circ(ctx, 14, -52, 1.6, '#dcb35c');

    // cabeça com elmo fechado (bacinet)
    circ(ctx, 2, -63, 10.6, '#555b7d', '#0b0c15', 2.4);
    ctx.beginPath(); ctx.moveTo(-8, -65); ctx.quadraticCurveTo(2, -76, 12, -65); ctx.closePath(); ctx.fillStyle = '#6a7197'; ctx.fill(); ctx.strokeStyle = '#0b0c15'; ctx.lineWidth = 2; ctx.stroke();
    // viseira com fresta
    rr(ctx, 2, -66.5, 11, 7, 2.4); ctx.fillStyle = '#2b2f47'; ctx.fill(); ctx.strokeStyle = '#0b0c15'; ctx.lineWidth = 1.8; ctx.stroke();
    glow(ctx, 8.6, -63, windup ? 18 : 11, '255,90,60', windup ? 0.75 : 0.38);
    ctx.fillStyle = windup ? '#ffb07a' : '#ff6e4e'; ctx.fillRect(5.4, -64, 3, 1.9); ctx.fillRect(9.4, -64, 2.6, 1.9);
    // respiradouro
    ctx.fillStyle = '#141626'; ctx.fillRect(8.6, -59.4, 4, 2); ctx.fillRect(7.2, -56.6, 5.4, 1.8);
    // crista vermelha
    ctx.beginPath(); ctx.moveTo(-1, -74); ctx.quadraticCurveTo(-4, -84, -12, -84 + Math.sin(time * 6) * 2); ctx.quadraticCurveTo(-7, -78, -6, -72); ctx.closePath();
    ctx.fillStyle = '#b02a33'; ctx.fill(); ctx.strokeStyle = '#3a0a10'; ctx.lineWidth = 1.8; ctx.stroke();

    // braços + alabarda
    var shx = 10, shy = -50, ang, gx, gy;
    var hx, hy, halAng;
    if (windup) {
      ang = -2.35; hx = shx + Math.cos(ang) * 15; hy = shy + Math.sin(ang) * 15; halAng = -2.62 + Math.sin(time * 40) * 0.03;
    } else if (thrust) {
      hx = 30; hy = -37; halAng = 0.04;
      drawSlashArc(ctx, 4, -40, 62, 24, -1.25, 0.38, 'rgba(255,120,70,0)', 'rgba(255,170,100,0.55)');
    } else {
      hx = 17; hy = -34; halAng = -1.5 + Math.sin(time * 2) * 0.03;
    }
    // braço de trás apoiando a haste
    var backAng = Math.atan2(hy - 14 + 40, hx - 14);
    line(ctx, -9, -50, -7, -36, '#0b0c15', 9); line(ctx, -9, -50, -7, -36, '#4a5072', 6);
    line(ctx, -7, -36, hx - 12, hy + 6, '#0b0c15', 8); line(ctx, -7, -36, hx - 12, hy + 6, '#5c6388', 5.2);
    // braço da frente
    ctx.lineCap = 'round';
    line(ctx, shx, shy, hx, hy, '#0b0c15', 10); line(ctx, shx, shy, hx, hy, '#5b6287', 6.6);
    line(ctx, shx - 1, shy - 1, hx, hy, '#8b94bd', 2.2);
    circ(ctx, hx, hy, 5, '#3a3f5a', '#0b0c15', 2.2);

    // alabarda
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(halAng);
    // haste
    rr(ctx, -66, -3, 142, 6, 3); ctx.fillStyle = '#6b4a2c'; ctx.fill(); ctx.strokeStyle = '#20130a'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,225,180,0.2)'; ctx.fillRect(-62, -2, 130, 1.6);
    // lâmina de machado
    ctx.beginPath();
    ctx.moveTo(46, -4); ctx.quadraticCurveTo(58, -24, 80, -26); ctx.quadraticCurveTo(76, -10, 78, 0); ctx.quadraticCurveTo(74, 12, 78, 24); ctx.quadraticCurveTo(56, 22, 46, 4); ctx.closePath();
    var bg2 = ctx.createLinearGradient(48, -24, 80, 22);
    bg2.addColorStop(0, '#f2f5ff'); bg2.addColorStop(0.5, '#a9b3cc'); bg2.addColorStop(1, '#66708d');
    ctx.fillStyle = bg2; ctx.fill(); ctx.strokeStyle = '#121521'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(66, -20); ctx.quadraticCurveTo(72, -10, 70, 0); ctx.quadraticCurveTo(72, 10, 66, 20); ctx.stroke();
    // gancho traseiro
    ctx.beginPath(); ctx.moveTo(46, -4); ctx.quadraticCurveTo(34, -16, 26, -10); ctx.quadraticCurveTo(34, -8, 38, -1); ctx.closePath();
    ctx.fillStyle = '#8a94b0'; ctx.fill(); ctx.strokeStyle = '#121521'; ctx.lineWidth = 2; ctx.stroke();
    // ponta de lança
    poly(ctx, [[66, -5], [104, 0], [66, 5]], '#d7dfef', '#121521', 2.2);
    line(ctx, 70, -1.4, 96, -0.6, 'rgba(255,255,255,0.75)', 1.4);
    // argolas
    [38, 44].forEach(function (ax) { rr(ctx, ax, -4.6, 4, 9.2, 1.5); ctx.fillStyle = '#d9b25a'; ctx.fill(); ctx.strokeStyle = '#3b2810'; ctx.lineWidth = 1.2; ctx.stroke(); });
    if (windup) {
      glow(ctx, 82, 0, 44, '255,110,60', 0.55);
      glow(ctx, 104, 0, 26, '255,200,130', 0.6);
    }
    ctx.restore();

    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, e.y + e.h / 2, 44, '255,240,220', 0.45);
  }

  /* ---------- Besteiro da Muralha ---------- */
  function drawBesteiro(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    ell(ctx, cx, (e.floorY || foot) - 1, 18, 4.4, 'rgba(0,0,0,0.34)');
    ctx.save();
    ctx.translate(cx, foot);
    ctx.scale(e.facing < 0 ? -1 : 1, 1);
    var windup = (e.windupT || 0) > 0, shot = (e.attackT || 0) > 0;
    var moving = Math.abs(e.vx || 0) > 8 && !windup;
    var ph = e.animT * 9;
    var legA = moving ? Math.sin(ph) * 0.5 : 0.14, legB = moving ? -Math.sin(ph) * 0.5 : -0.14;

    // capa curta verde-escura atrás
    var wind = Math.sin(time * 5 + (e.spawnX || 0)) * 2.5;
    ctx.beginPath(); ctx.moveTo(-8, -46); ctx.quadraticCurveTo(-22, -38 + wind, -25 - wind * 0.4, -20); ctx.quadraticCurveTo(-15, -24, -8, -28); ctx.closePath();
    ctx.fillStyle = '#243a35'; ctx.fill(); ctx.strokeStyle = '#0a1210'; ctx.lineWidth = 2; ctx.stroke();

    drawPlayerLeg(ctx, -5, -22, legB, 0, false, '#3b3327', '#2a2019');
    drawPlayerLeg(ctx, 5, -22, legA, 0, true, '#493f30', '#362a1f');
    var bob = moving ? -Math.abs(Math.sin(ph)) * 1.5 : 0;
    ctx.translate(0, bob);

    // tronco couro
    rr(ctx, -10, -44, 20, 24, 5); ctx.fillStyle = '#4b4636'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.3; ctx.stroke();
    // peitoral de escamas / couro
    rr(ctx, -7.5, -41, 14, 12, 3); ctx.fillStyle = '#5e5a45'; ctx.fill(); ctx.strokeStyle = '#1e1c14'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(30,26,18,0.6)'; ctx.lineWidth = 1.2;
    for (var s = 0; s < 3; s++) { ctx.beginPath(); ctx.moveTo(-7, -38 + s * 3.4); ctx.lineTo(6.5, -38 + s * 3.4); ctx.stroke(); }
    // tabardo real
    poly(ctx, [[1, -42], [8, -42], [8, -22], [1, -22]], '#8c1c28', '#310910', 1.6);
    ctx.fillStyle = '#e2b556'; ctx.fillRect(3.2, -35, 2.6, 8); ctx.fillRect(2, -33, 5, 1.8);
    // cinto e bolsa de virotes
    rr(ctx, -10.5, -25, 21, 4.6, 1.8); ctx.fillStyle = '#2e2319'; ctx.fill(); ctx.strokeStyle = '#100b07'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.fillStyle = '#dbc27a'; ctx.fillRect(2, -24.6, 4, 3.8);
    rr(ctx, -12, -23, 8, 11, 2.5); ctx.fillStyle = '#5d4328'; ctx.fill(); ctx.strokeStyle = '#1d1209'; ctx.lineWidth = 1.8; ctx.stroke();
    for (var b = 0; b < 3; b++) { line(ctx, -10 + b * 2.4, -24, -10 + b * 2.4, -28.5, '#c9a15e', 1.6); poly(ctx, [[-11.4 + b * 2.4, -28.5], [-8.6 + b * 2.4, -28.5], [-10 + b * 2.4, -31.5]], '#dfe6f2'); }

    // cabeça com capuz / chapéu de aba
    circ(ctx, 2, -50, 8.6, '#c9977a', INK, 2.2);
    // barba
    ctx.beginPath(); ctx.moveTo(-4, -47); ctx.quadraticCurveTo(2, -38, 9, -46); ctx.quadraticCurveTo(2, -43.5, -4, -47); ctx.fillStyle = '#4a382b'; ctx.fill();
    // olhos atentos
    glow(ctx, 6, -51, windup ? 14 : 8, '255,180,90', windup ? 0.5 : 0.2);
    ctx.fillStyle = windup ? '#ffd98a' : '#2b1e17'; ctx.fillRect(2.6, -52, 2.8, 1.9); ctx.fillRect(7, -52, 2.4, 1.9);
    line(ctx, 1.4, -54.2, 5.6, -53.2, '#33241a', 1.8); line(ctx, 7, -53.2, 10.4, -54.2, '#33241a', 1.8);
    // nariz
    line(ctx, 6.4, -49.6, 9, -47.4, '#8a5c44', 1.8);
    // capuz verde
    ctx.beginPath(); ctx.moveTo(-9, -52); ctx.quadraticCurveTo(-8, -63, 2, -63.5); ctx.quadraticCurveTo(12, -62, 12, -53); ctx.quadraticCurveTo(5, -58.5, -9, -52); ctx.closePath();
    ctx.fillStyle = '#2f4a40'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
    // pena / aba
    ctx.beginPath(); ctx.moveTo(-4, -61); ctx.quadraticCurveTo(-12, -67, -20, -62 + Math.sin(time * 4) * 1.5); ctx.quadraticCurveTo(-12, -61, -7, -58); ctx.closePath();
    ctx.fillStyle = '#a63a35'; ctx.fill(); ctx.strokeStyle = '#310c0b'; ctx.lineWidth = 1.6; ctx.stroke();
    rr(ctx, -10, -55.6, 22, 3.8, 1.6); ctx.fillStyle = '#3c5a4e'; ctx.fill(); ctx.strokeStyle = '#0c1612'; ctx.lineWidth = 1.4; ctx.stroke();

    // braços + besta
    var aim = windup ? 1 : (shot ? 0.9 : 0.55);
    var bx = 13 + (shot ? -5 : 0), by = -35 - (windup ? 3.6 : 0) + Math.sin(time * 2.2) * 0.8;
    ctx.lineCap = 'round';
    // braço de trás (gatilho)
    line(ctx, -8, -40, bx - 10, by + 2, INK, 7.5); line(ctx, -8, -40, bx - 10, by + 2, '#55503d', 5);
    // braço da frente
    line(ctx, 8, -41, bx + 10, by + 3, INK, 8); line(ctx, 8, -41, bx + 10, by + 3, '#66604a', 5.4);
    // besta
    ctx.save();
    ctx.translate(bx, by);
    var recoil = shot ? -3 : 0;
    ctx.translate(recoil, 0);
    ctx.rotate(-0.08);
    // coronha
    rr(ctx, -17, -3, 36, 6.4, 2.6); ctx.fillStyle = '#6a482c'; ctx.fill(); ctx.strokeStyle = '#21130a'; ctx.lineWidth = 2; ctx.stroke();
    rr(ctx, -22, -2, 10, 9, 3); ctx.fillStyle = '#55391f'; ctx.fill(); ctx.strokeStyle = '#21130a'; ctx.lineWidth = 1.8; ctx.stroke();
    // arco de aço
    ctx.beginPath(); ctx.moveTo(16, -21); ctx.quadraticCurveTo(26, -17, 24, -3); ctx.quadraticCurveTo(26, 11, 16, 15); ctx.lineTo(15, 11); ctx.quadraticCurveTo(21, 8, 20, -3); ctx.quadraticCurveTo(21, -14, 15, -17); ctx.closePath();
    ctx.fillStyle = '#9aa4bf'; ctx.fill(); ctx.strokeStyle = '#141a29'; ctx.lineWidth = 2; ctx.stroke();
    // corda
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.4;
    if (windup) { ctx.beginPath(); ctx.moveTo(16, -20); ctx.lineTo(-6, 0); ctx.lineTo(16, 14); ctx.stroke(); }
    else if (!shot) { ctx.beginPath(); ctx.moveTo(16, -20); ctx.lineTo(4, 0); ctx.lineTo(16, 14); ctx.stroke(); }
    else { ctx.beginPath(); ctx.moveTo(16, -20); ctx.quadraticCurveTo(22, 1, 16, 14); ctx.stroke(); }
    // virote
    if (!shot) {
      var vx0 = windup ? -8 : 0;
      rr(ctx, vx0, -1.4, windup ? 34 : 26, 2.8, 1.2); ctx.fillStyle = '#cfd8ea'; ctx.fill();
      poly(ctx, [[vx0 + (windup ? 34 : 26), -3.2], [vx0 + (windup ? 42 : 34), 0], [vx0 + (windup ? 34 : 26), 3.2]], '#eef2fb', '#2a3145', 1.2);
      // penas
      poly(ctx, [[vx0, -1.6], [vx0 - 5, -4.4], [vx0 + 2, -1.6]], '#b23a3a');
      poly(ctx, [[vx0, 1.6], [vx0 - 5, 4.4], [vx0 + 2, 1.6]], '#b23a3a');
    }
    // mira vermelha
    if (windup || shot) {
      var tg = windup ? 1 : 0.4;
      glow(ctx, 30, -2, windup ? 26 : 14, '255,60,50', 0.65 * tg);
      // linha de mira
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var lg = ctx.createLinearGradient(34, 0, 250, 0); lg.addColorStop(0, 'rgba(255,70,60,' + (0.55 * tg) + ')'); lg.addColorStop(1, 'rgba(255,70,60,0)');
      ctx.fillStyle = lg; ctx.fillRect(34, -1.1, 216, 2.2);
      ctx.restore();
      circ(ctx, 34, -0.5, 2.4, 'rgba(255,110,90,' + (0.85 * tg) + ')');
    }
    ctx.restore();

    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, e.y + e.h / 2, 38, '255,240,220', 0.45);
  }

  /* ---------- Espectro da Forca ---------- */
  function drawEspectro(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    var bob = Math.sin(time * 2.4 + (e.spawnX || 0) * 0.04) * 5;
    var windup = (e.windupT || 0) > 0, lunge = (e.attackT || 0) > 0;
    var fade = 0.8 + 0.12 * Math.sin(time * 3.1 + (e.spawnX || 0));
    ctx.save();
    ctx.translate(cx, foot - 8 + bob);
    ctx.scale(e.facing < 0 ? -1 : 1, 1);
    ctx.globalAlpha = fade;

    // aura espectral
    glow(ctx, 0, -38, lunge ? 62 : 48, '130,220,255', lunge ? 0.4 : 0.25);
    // cauda esfumaçada
    var sway = Math.sin(time * 3 + (e.spawnX || 0)) * 6;
    ctx.beginPath();
    ctx.moveTo(-14, -26);
    ctx.quadraticCurveTo(-20, -10, -13 + sway * 0.4, 8);
    ctx.quadraticCurveTo(-7 + sway * 0.5, 18, -2 + sway * 0.3, 6);
    ctx.quadraticCurveTo(3 + sway * 0.3, 20, 9 + sway * 0.4, 7);
    ctx.quadraticCurveTo(18, -8, 13, -28);
    ctx.closePath();
    var tg = ctx.createLinearGradient(0, -40, 0, 16);
    tg.addColorStop(0, 'rgba(190,235,255,0.9)'); tg.addColorStop(0.5, 'rgba(95,170,225,0.62)'); tg.addColorStop(1, 'rgba(50,110,190,0)');
    ctx.fillStyle = tg; ctx.fill();
    ctx.strokeStyle = 'rgba(18, 40, 86, 0.75)'; ctx.lineWidth = 2; ctx.stroke();

    // farrapos do manto / sudário
    ctx.strokeStyle = 'rgba(200, 240, 255, 0.5)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-9, -22); ctx.quadraticCurveTo(-12, -6, -8 + sway * 0.3, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, -22); ctx.quadraticCurveTo(10, -8, 7 + sway * 0.3, 4); ctx.stroke();
    // marcas de forca / corda
    ctx.strokeStyle = 'rgba(40, 30, 32, 0.85)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-7, -47); ctx.lineTo(8, -47); ctx.stroke();
    line(ctx, -2, -47, -3, -58, 'rgba(120,96,70,0.9)', 2.6);
    if (lunge) {
      // braços esticados
      ctx.lineCap = 'round';
      line(ctx, 8, -36, 30, -32, 'rgba(180,230,255,0.85)', 6.5); line(ctx, 4, -30, 26, -22, 'rgba(120,190,240,0.65)', 5);
      line(ctx, 30, -32, 38, -33, 'rgba(230,250,255,0.95)', 4);
      line(ctx, 26, -22, 35, -21, 'rgba(230,250,255,0.9)', 3.6);
    } else {
      // braços caídos/espectralizados
      line(ctx, 9, -36, 19, -24 + Math.sin(time * 3) * 2, 'rgba(170,225,255,0.75)', 5.6);
      line(ctx, 19, -24 + Math.sin(time * 3) * 2, 21, -14, 'rgba(130,200,250,0.55)', 4);
      line(ctx, -9, -36, -16, -23 + Math.cos(time * 3) * 2, 'rgba(140,205,250,0.6)', 5.2);
    }

    // cabeça de fantasma com capuz
    ctx.beginPath();
    ctx.moveTo(-12, -52); ctx.quadraticCurveTo(-11, -68, 0, -68); ctx.quadraticCurveTo(13, -67, 14, -52);
    ctx.quadraticCurveTo(10, -40, 1, -38); ctx.quadraticCurveTo(-9, -40, -12, -52); ctx.closePath();
    ctx.fillStyle = 'rgba(52, 78, 118, 0.92)'; ctx.fill(); ctx.strokeStyle = 'rgba(12, 26, 58, 0.9)'; ctx.lineWidth = 2.2; ctx.stroke();
    // rosto vazio
    ell(ctx, 2, -52, 8, 9, 'rgba(10, 16, 34, 0.92)');
    // olhos brilhantes
    var eyeC = lunge ? '#ffb27a' : '#8fe6ff';
    glow(ctx, 0, -53, lunge ? 24 : 16, lunge ? '255,120,70' : '120,220,255', 0.8);
    ell(ctx, -1.6, -53, 2.5, 3.2, eyeC); ell(ctx, 5.4, -53, 2.5, 3.2, eyeC);
    // boca
    ctx.beginPath(); ctx.ellipse(2, -44.5, 2.6, lunge ? 3.6 : 2, 0, 0, TAU); ctx.fillStyle = lunge ? '#2a0808' : 'rgba(6,10,24,0.9)'; ctx.fill();
    // marcas de capuz
    ctx.strokeStyle = 'rgba(150, 210, 250, 0.35)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-8, -61); ctx.quadraticCurveTo(0, -66, 8, -62); ctx.stroke();

    // correntes / elos flutuando
    for (var i = 0; i < 3; i++) {
      var a = time * 1.6 + i * 2.1;
      var px = -18 + Math.cos(a) * 12, py = -40 + i * 16 + Math.sin(a * 1.3) * 6;
      ctx.strokeStyle = 'rgba(170,200,230,0.5)'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.ellipse(px, py, 3.6, 5.4, a * 0.4, 0, TAU); ctx.stroke();
    }
    ctx.restore();
    if ((e.hurtT || 0) > 0) glow(ctx, cx, e.y + e.h / 2, 46, '255,245,225', 0.5);
  }

  /* ---------- Despachante de inimigos ---------- */
  function drawEnemy(ctx, e, time) {
    if (!e) return;
    switch (e.type) {
      case 'rat': drawRato(ctx, e, time); break;
      case 'crow': drawCorvo(ctx, e, time); break;
      case 'capanga': drawCapanga(ctx, e, time); break;
      case 'duende': drawDuende(ctx, e, time); break;
      case 'bruxa': drawBruxa(ctx, e, time); break;
      case 'gargula': drawGargula(ctx, e, time); break;
      case 'alabardeiro': drawAlabardeiro(ctx, e, time); break;
      case 'besteiro': drawBesteiro(ctx, e, time); break;
      case 'espectro': drawEspectro(ctx, e, time); break;
    }
  }

  /* ======================================================================
     CHEFES
     ====================================================================== */
  function bossShadow(ctx, cx, floorY, foot, rx, ry) {
    var airH = Math.max(0, floorY - foot);
    var k = clamp(1 - airH / 240, 0.25, 1);
    ell(ctx, cx, floorY - 2, rx * k, ry * k, 'rgba(0,0,0,' + (0.42 * k) + ')');
  }
  function drawEmbers(ctx, time, n, spread, rise, col, seed, strength) {
    for (var i = 0; i < n; i++) {
      var ph = (time * (0.35 + hash(i + seed) * 0.5) + hash(i * 3.7 + seed)) % 1;
      var px = (hash(i * 7.1 + seed) - 0.5) * spread + Math.sin(time * 2 + i) * 6;
      var py = 10 - ph * rise;
      var a = (1 - ph) * (0.65 + 0.35 * Math.sin(time * 9 + i * 2));
      ctx.fillStyle = 'rgba(' + col + ',' + a * (strength || 0.8) + ')';
      var sz = 1.6 + hash(i + 2.2 + seed) * 2.4;
      ctx.fillRect(px, py, sz, sz);
    }
  }

  /* ---------- CÃO NEGRO (mini-chefe da Fase 1) ---------- */
  function drawCaoNegro(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    var floorY = e.floorY || foot;
    var facing = e.facing < 0 ? -1 : 1;
    var st = e.state || 'idle';
    var air = !e.onGround && st !== 'dead';
    var deadP = e.dead ? clamp((e.deadTimer || 0) / 1.5, 0, 1) : 0;
    var enr = e.phase >= 2 || e.enraged;
    bossShadow(ctx, cx, floorY, foot, 62, 12);

    ctx.save();
    if (e.dead) ctx.globalAlpha = clamp(1 - deadP * 1.05, 0, 1);
    ctx.translate(cx, foot);
    ctx.scale(facing, 1);

    // fumaça negra saindo do corpo
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    for (var sm = 0; sm < 5; sm++) {
      var sph = (time * 0.5 + sm * 0.2 + (e.spawnX || 0)) % 1;
      var sx = -52 - sph * 46 + Math.sin(time * 2 + sm) * 8;
      var sy = -36 - sm * 7 - sph * 26;
      circ(ctx, sx, sy, 10 + sph * 16, 'rgba(12, 10, 22,' + (0.34 * (1 - sph)) + ')');
    }
    ctx.restore();

    var windup = st === 'lunge_windup' || st === 'pounce_windup';
    var lunge = st === 'lunge';
    var pounce = st === 'pounce';
    var howl = st === 'howl';
    var tumble = st === 'tumble' || st === 'stagger';

    // transformações de postura
    if (lunge) { ctx.scale(1.22, 0.82); ctx.translate(6, 4); }
    else if (windup) { ctx.scale(1.08, 0.9); ctx.translate(0, 8); }
    else if (tumble) { ctx.translate(0, 8); ctx.rotate(-0.12); }
    if (pounce || (air && !e.dead)) ctx.rotate(clamp((e.vy || 0) / 1600, -0.42, 0.34));
    if (e.dead) { ctx.rotate(0.22 * deadP); ctx.translate(0, 10 * deadP); }

    var breathe = Math.sin(time * 3.2) * 1.4;
    var run = (Math.abs(e.vx || 0) > 30) ? e.animT * 16 : 0;
    var legSwingF = lunge ? 0.95 : (pounce ? 0.75 : Math.sin(run) * 0.62);
    var legSwingB = lunge ? -0.85 : (pounce ? -0.8 : -Math.sin(run) * 0.62);

    // cauda esfumaçada
    var tailSw = Math.sin(time * 5 + (e.spawnX || 0)) * 10;
    ctx.strokeStyle = '#14121f'; ctx.lineWidth = 13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-56, -44); ctx.quadraticCurveTo(-82, -58 + tailSw * 0.5, -92, -36 + tailSw); ctx.stroke();
    ctx.strokeStyle = '#2a2740'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-58, -46); ctx.quadraticCurveTo(-82, -60 + tailSw * 0.5, -92, -38 + tailSw); ctx.stroke();

    // patas de trás
    function dogLeg(ox, oy, ang, front) {
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(ang);
      var col = front ? '#1b192b' : '#141221';
      rr(ctx, -7, 0, 14, 24, 6); ctx.fillStyle = col; ctx.fill(); ctx.strokeStyle = '#07060d'; ctx.lineWidth = 2.5; ctx.stroke();
      rr(ctx, -7, 20, 12, 18, 5); ctx.fillStyle = front ? '#232138' : '#191728'; ctx.fill(); ctx.strokeStyle = '#07060d'; ctx.lineWidth = 2.4; ctx.stroke();
      // pata
      rr(ctx, -8, 34, 20, 9, 4); ctx.fillStyle = '#2b2942'; ctx.fill(); ctx.strokeStyle = '#07060d'; ctx.lineWidth = 2.2; ctx.stroke();
      // garras
      ctx.fillStyle = '#d5d2e6';
      for (var c = 0; c < 3; c++) poly(ctx, [[6 + c * 4, 40], [9 + c * 4, 46], [11 + c * 4, 40]], '#d5d2e6');
      ctx.restore();
    }
    dogLeg(-42, -38 - breathe * 0.4, legSwingB * 0.8 + (pounce ? 0.6 : 0), false);
    dogLeg(26, -38 - breathe * 0.4, legSwingF * 0.7 + (lunge ? 0.1 : 0), false);

    // corpo principal
    ctx.beginPath();
    ctx.moveTo(-58, -40);
    ctx.quadraticCurveTo(-60, -72, -22, -76);
    ctx.quadraticCurveTo(12, -80, 34, -70);
    ctx.quadraticCurveTo(52, -64, 50, -40);
    ctx.quadraticCurveTo(46, -22, 20, -22);
    ctx.quadraticCurveTo(-10, -18, -36, -24);
    ctx.quadraticCurveTo(-56, -26, -58, -40);
    ctx.closePath();
    var bg = ctx.createLinearGradient(0, -80, 0, -20);
    bg.addColorStop(0, '#26243c'); bg.addColorStop(0.45, '#161424'); bg.addColorStop(1, '#0b0a13');
    ctx.fillStyle = bg; ctx.fill();
    ctx.strokeStyle = '#05040a'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    // pelos das costas
    ctx.fillStyle = '#12101e';
    for (var sp = 0; sp < 8; sp++) {
      var sxp = -50 + sp * 11, syp = -72 - Math.sin(sp * 0.7) * 6;
      poly(ctx, [[sxp - 6, syp + 6], [sxp + 1, syp - 9 + (sp % 2) * 3], [sxp + 6, syp + 5]], '#14121f', '#05040a', 1.6);
    }
    // crina / pelo do peito
    ctx.beginPath(); ctx.moveTo(28, -66); ctx.quadraticCurveTo(44, -48, 36, -24); ctx.quadraticCurveTo(24, -36, 22, -58); ctx.closePath();
    ctx.fillStyle = '#1c1a2e'; ctx.fill();
    // costelas / brilho
    ctx.strokeStyle = 'rgba(110, 105, 160, 0.22)'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-32, -62); ctx.quadraticCurveTo(-12, -70, 8, -66); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-40, -46); ctx.quadraticCurveTo(-16, -38, 12, -44); ctx.stroke();
    // marca de ferida / cicatriz luminosa
    if (enr) {
      glow(ctx, -4, -48, 52, '255,60,40', 0.22 + 0.08 * Math.sin(time * 7));
      ctx.strokeStyle = 'rgba(255,90,50,' + (0.45 + 0.25 * Math.sin(time * 6)) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-24, -58); ctx.lineTo(-10, -48); ctx.lineTo(-16, -38); ctx.moveTo(2, -62); ctx.lineTo(12, -50); ctx.stroke();
    }

    // patas da frente
    dogLeg(-30, -40 - breathe * 0.4, legSwingB, true);
    dogLeg(34, -42 - breathe * 0.4, (lunge ? 0.35 : (pounce ? 0.55 : legSwingF)) + (windup ? -0.2 : 0), true);

    // coleira com elo partido
    ctx.save();
    ctx.translate(30, -62);
    ctx.rotate(0.36);
    rr(ctx, -14, -5, 28, 10, 4); ctx.fillStyle = '#7c1f25'; ctx.fill(); ctx.strokeStyle = '#2b090d'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = '#e0b357'; ctx.fillRect(-3, -5, 6, 10);
    // elo de corrente pendurado
    var chainSw = Math.sin(time * 4 + 1) * 0.25 + (run ? Math.sin(run) * 0.2 : 0);
    ctx.save(); ctx.translate(-12, 2); ctx.rotate(0.55 + chainSw);
    ctx.strokeStyle = '#9aa0b8'; ctx.lineWidth = 3;
    for (var lk = 0; lk < 3; lk++) { ctx.beginPath(); ctx.ellipse(-lk * 8, lk * 2, 5.5, 3.6, 0.3, 0, TAU); ctx.stroke(); }
    ctx.restore();
    ctx.restore();

    // cabeça (grupo rotacionável para uivo)
    ctx.save();
    ctx.translate(42, -58);
    var headRot = 0;
    if (howl) headRot = -0.55 + Math.sin(time * 14) * 0.03;
    else if (lunge) headRot = 0.12;
    else if (windup) headRot = 0.18;
    else if (e.dead) headRot = 0.5;
    ctx.rotate(headRot);

    // orelhas
    poly(ctx, [[-14, -16], [-20, -40], [-2, -24]], '#1a182b', '#05040a', 2.6);
    poly(ctx, [[2, -20], [6, -42], [18, -20]], '#232139', '#05040a', 2.6);
    poly(ctx, [[-12, -19], [-17, -33], [-6, -23]], '#4a2740');
    poly(ctx, [[6, -21], [7, -34], [14, -21]], '#4a2740');

    // crânio / focinho
    ctx.beginPath();
    ctx.moveTo(-18, -14);
    ctx.quadraticCurveTo(-16, -34, 4, -34);
    ctx.quadraticCurveTo(24, -32, 34, -20);
    ctx.quadraticCurveTo(50, -16, 54, -6);
    ctx.quadraticCurveTo(52, 6, 36, 8);
    ctx.lineTo(10, 10);
    ctx.quadraticCurveTo(-12, 8, -18, -14);
    ctx.closePath();
    var hg = ctx.createLinearGradient(-10, -34, 30, 10);
    hg.addColorStop(0, '#312f4c'); hg.addColorStop(0.5, '#1b192c'); hg.addColorStop(1, '#0e0c17');
    ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = '#05040a'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
    // topo do focinho
    ctx.beginPath(); ctx.moveTo(18, -26); ctx.quadraticCurveTo(36, -20, 52, -7); ctx.quadraticCurveTo(36, -12, 16, -16); ctx.closePath();
    ctx.fillStyle = 'rgba(120, 118, 170, 0.22)'; ctx.fill();
    // nariz
    ell(ctx, 52, -7, 6.2, 5, '#08070d', '#020204', 2);
    ctx.fillStyle = 'rgba(255,255,255,0.28)'; ell(ctx, 50.6, -9, 2.2, 1.2, 'rgba(255,255,255,0.28)');

    // boca: aberta no uivo, ataque ou investida
    var open = howl ? 0.95 : (windup || lunge || pounce ? 0.75 : (enr ? 0.35 + 0.15 * Math.sin(time * 5) : 0.12));
    ctx.save();
    ctx.translate(14, 4);
    ctx.rotate(open * 0.32);
    // mandíbula
    ctx.beginPath();
    ctx.moveTo(-6, -2); ctx.lineTo(34, 2); ctx.quadraticCurveTo(32, 15, 16, 16); ctx.quadraticCurveTo(-2, 12, -6, -2); ctx.closePath();
    ctx.fillStyle = '#151326'; ctx.fill(); ctx.strokeStyle = '#05040a'; ctx.lineWidth = 2.5; ctx.stroke();
    // dentes inferiores
    for (var t = 0; t < 4; t++) {
      poly(ctx, [[6 + t * 7, 2], [9 + t * 7, -5 + (t === 0 ? 2 : 0)], [12 + t * 7, 2]], '#f3ecd8', '#4a4030', 1);
    }
    // hálito / brilho vermelho
    if (open > 0.3) {
      ell(ctx, 12, -2, 22, 8 + open * 5, 'rgba(24, 6, 10, 0.85)');
      glow(ctx, 10, -1, 34 + open * 14, '255,70,40', 0.35 + open * 0.25);
    }
    ctx.restore();
    // dentes superiores
    for (var u = 0; u < 5; u++) {
      var ux = 22 + u * 6.4, uy = 7 - u * 1.5;
      poly(ctx, [[ux, uy], [ux + 3, uy + 8 + (u === 1 ? 4 : 0)], [ux + 6, uy - 0.6]], '#fbf4e2', '#4a4030', 1);
    }
    // presa grande
    poly(ctx, [[18, 7], [21, 18], [25, 6]], '#fff8e8', '#4a4030', 1.2);

    // olhos vermelhos
    var eyeGlow = howl ? 0.95 : (windup || lunge ? 0.9 : (enr ? 0.8 : 0.6));
    glow(ctx, 10, -17, 30, '255,50,36', eyeGlow);
    ctx.fillStyle = '#ff4a33';
    ctx.beginPath(); ctx.moveTo(0, -19); ctx.lineTo(13, -15.5); ctx.lineTo(7, -12.5); ctx.lineTo(-1, -15); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd0b8'; circ(ctx, 7.5, -16.5, 1.6, '#ffd0b8');
    // sobrancelha raivosa
    ctx.strokeStyle = '#07060d'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-3, -23); ctx.lineTo(15, -18.5); ctx.stroke();
    // cicatriz no focinho
    ctx.strokeStyle = 'rgba(200, 180, 200, 0.35)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(24, -22); ctx.lineTo(30, -10); ctx.stroke();
    ctx.restore();

    // uivo: ondas sonoras
    if (howl) {
      var k = 1 - clamp((e.howlT || 0) / 0.9, 0, 1);
      for (var w = 0; w < 3; w++) {
        var rr0 = 34 + w * 20 + (time * 60 + w * 18) % 38;
        var a0 = 0.5 * (1 - ((time * 1.8 + w * 0.33) % 1));
        ctx.strokeStyle = 'rgba(255, 150, 100,' + a0 + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(62, -86, rr0, -1.15, 0.15); ctx.stroke();
      }
      glow(ctx, 60, -88, 70, '255,110,70', 0.35);
    }
    // linhas de velocidade na investida
    if (lunge) {
      ctx.strokeStyle = 'rgba(210, 200, 255, 0.4)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
      for (var sl = 0; sl < 4; sl++) { ctx.beginPath(); ctx.moveTo(-70 - sl * 8, -62 + sl * 15); ctx.lineTo(-112 - sl * 12, -62 + sl * 15); ctx.stroke(); }
    }
    // brasas / fumaça
    if (enr || howl) {
      ctx.save(); drawEmbers(ctx, time, enr ? 10 : 5, 140, 90, '255,' + (howl ? '140,90' : '90,50'), (e.spawnX || 0) + 3, 0.85); ctx.restore();
    }
    ctx.restore();

    // flash de dano
    if ((e.hurtT || 0) > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      glow(ctx, cx, foot - 46, 86, '255,235,210', 0.42); ctx.restore();
    }
  }

  /* ---------- LOBISOMEM (mini-chefe da Fase 2) ---------- */
  function drawLobisomemClaw(ctx, sx, sy, ang, len, glowOn, back) {
    ctx.save();
    ctx.translate(sx, sy); ctx.rotate(ang);
    // braço peludo
    var g = ctx.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, back ? '#3c2a2a' : '#57403a'); g.addColorStop(1, back ? '#2c1e20' : '#3a2a2b');
    ctx.lineCap = 'round';
    line(ctx, 0, 0, len * 0.52, 2, '#150c0d', 19); line(ctx, 0, 0, len * 0.52, 2, g, 14);
    // antebraço
    ctx.save(); ctx.translate(len * 0.5, 2); ctx.rotate(0.3);
    line(ctx, 0, 0, len * 0.42, 0, '#150c0d', 16); line(ctx, 0, 0, len * 0.42, 0, back ? '#463230' : '#64504a', 11.5);
    // pelo
    ctx.strokeStyle = '#2a1c1c'; ctx.lineWidth = 2;
    for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(6 + i * 7, -5); ctx.lineTo(3 + i * 7, -10); ctx.stroke(); }
    // mão / garras
    var hx = len * 0.44, hy = 0;
    ell(ctx, hx + 4, hy, 10.5, 9, '#6b554c', '#150c0d', 2.4);
    ctx.translate(hx + 6, hy);
    for (var c = 0; c < 4; c++) {
      var ca = -0.62 + c * 0.36;
      ctx.save(); ctx.rotate(ca);
      ctx.beginPath(); ctx.moveTo(6, -3); ctx.quadraticCurveTo(22, -5, 31, 2); ctx.quadraticCurveTo(20, 3, 6, 3.4); ctx.closePath();
      ctx.fillStyle = glowOn ? '#fff3d4' : '#e9dfc8'; ctx.fill(); ctx.strokeStyle = '#2c1d16'; ctx.lineWidth = 1.8; ctx.stroke();
      if (glowOn) glow(ctx, 18, 0, 14, '255,220,140', 0.5);
      ctx.restore();
    }
    ell(ctx, 2, -8, 7, 5, '#6b554c', '#150c0d', 2);
    ctx.restore();
    ctx.restore();
  }

  function drawLobisomem(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    var floorY = e.floorY || foot;
    var facing = e.facing < 0 ? -1 : 1;
    var st = e.state || 'idle';
    var deadP = e.dead ? clamp((e.deadTimer || 0) / 1.6, 0, 1) : 0;
    var enr = e.phase >= 2 || e.enraged;
    var air = !e.onGround && st !== 'dead';
    bossShadow(ctx, cx, floorY, foot, 48, 11);

    ctx.save();
    if (e.dead) ctx.globalAlpha = clamp(1 - deadP * 1.02, 0, 1);
    ctx.translate(cx, foot);
    ctx.scale(facing, 1);

    var windup = st === 'claw_windup' || st === 'leap_windup';
    var claw = st === 'claw';
    var leap = st === 'leap';
    var howl = st === 'howl';
    var hurt = st === 'hurt' || st === 'stagger';
    var combo = e.combo || 0;

    if (enr) glow(ctx, 0, -62, 96, '255,90,40', 0.16 + 0.05 * Math.sin(time * 6));
    if (windup) { ctx.translate(0, 6); ctx.scale(1.05, 0.94); }
    else if (leap && air) ctx.rotate(clamp((e.vy || 0) / 1700, -0.34, 0.42));
    else if (hurt) { ctx.translate(-4, 2); ctx.rotate(-0.12); }
    if (e.dead) { ctx.rotate(-0.24 * deadP); ctx.translate(0, 10 * deadP); }

    var moving = Math.abs(e.vx || 0) > 20 && !windup && !claw && !leap;
    var step = e.animT * 9;
    var stride = moving ? Math.sin(step) : 0;
    var crouch = windup || leap ? 0.86 : 1;
    var bob = moving ? -Math.abs(Math.sin(step)) * 4 : Math.sin(time * 2.4 + (e.spawnX || 0)) * 1.6;
    ctx.translate(0, bob);
    ctx.scale(1, crouch);

    // cauda peluda
    var tw = Math.sin(time * 4 + (e.spawnX || 0)) * 8;
    ctx.strokeStyle = '#1a1113'; ctx.lineWidth = 15 - (enr ? 0 : 2); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-26, -34); ctx.quadraticCurveTo(-56, -48 + tw * 0.5, -70, -20 + tw); ctx.stroke();
    ctx.strokeStyle = '#4a3632'; ctx.lineWidth = enr ? 10 : 8;
    ctx.beginPath(); ctx.moveTo(-27, -35); ctx.quadraticCurveTo(-56, -49 + tw * 0.5, -70, -22 + tw); ctx.stroke();
    ctx.strokeStyle = '#2b1c1c'; ctx.lineWidth = 3;
    for (var tf = 0; tf < 4; tf++) { var tfx = -40 - tf * 8, tfy = -42 + tf * 4 + tw * tf * 0.18; ctx.beginPath(); ctx.moveTo(tfx, tfy - 6); ctx.lineTo(tfx - 5, tfy - 12); ctx.stroke(); }

    // perna de trás (distante)
    ctx.save();
    ctx.translate(-14, -34); ctx.rotate((leap ? -0.55 : 0.44) + stride * 0.34);
    rr(ctx, -8, 0, 17, 26, 8); ctx.fillStyle = '#2e2123'; ctx.fill(); ctx.strokeStyle = '#120b0c'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.save(); ctx.translate(0, 24); ctx.rotate(leap ? 0.95 : -0.4 - stride * 0.25);
    rr(ctx, -5, 0, 12, 18, 5); ctx.fillStyle = '#3a2a2b'; ctx.fill(); ctx.strokeStyle = '#120b0c'; ctx.lineWidth = 2.4; ctx.stroke();
    // calça rasgada
    rr(ctx, -8, -2, 17, 12, 3); ctx.fillStyle = '#3d3a4c'; ctx.fill();
    poly(ctx, [[-8, 10], [-2, 6], [2, 12], [6, 7], [9, 11]], '#3d3a4c', '#141220', 1.4);
    // pé com garras
    ell(ctx, 5, 20, 15, 6.5, '#3f2d2c', '#120b0c', 2.4);
    for (var c0 = 0; c0 < 3; c0++) poly(ctx, [[12 + c0 * 4, 19], [20 + c0 * 3, 22], [12 + c0 * 4, 25]], '#ede3cc', '#35261d', 1.2);
    ctx.restore();
    ctx.restore();

    // perna da frente
    ctx.save();
    ctx.translate(12, -34); ctx.rotate((leap ? 0.5 : -0.36) - stride * 0.34);
    rr(ctx, -8, 0, 18, 26, 8); ctx.fillStyle = '#3c2c2c'; ctx.fill(); ctx.strokeStyle = '#120b0c'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.strokeStyle = '#231718'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-4, 6); ctx.lineTo(4, 4); ctx.moveTo(-3, 12); ctx.lineTo(5, 10); ctx.stroke();
    ctx.save(); ctx.translate(1, 24); ctx.rotate(leap ? -0.7 : 0.34 + stride * 0.25);
    rr(ctx, -5, 0, 12.5, 18, 5); ctx.fillStyle = '#4b3734'; ctx.fill(); ctx.strokeStyle = '#120b0c'; ctx.lineWidth = 2.4; ctx.stroke();
    rr(ctx, -8, -1, 18, 11, 3); ctx.fillStyle = '#434052'; ctx.fill();
    poly(ctx, [[-8, 9], [-2, 5], [2, 11], [6, 6], [10, 10]], '#434052', '#161424', 1.4);
    ell(ctx, 5, 20, 16, 6.6, '#4f3934', '#120b0c', 2.4);
    for (var c1 = 0; c1 < 3; c1++) poly(ctx, [[12 + c1 * 4, 19], [21 + c1 * 3, 22], [12 + c1 * 4, 25]], '#f1e7d0', '#35261d', 1.2);
    ctx.restore();
    ctx.restore();

    // tronco peludo
    ctx.beginPath();
    ctx.moveTo(-28, -40);
    ctx.quadraticCurveTo(-36, -76, -14, -90);
    ctx.quadraticCurveTo(8, -100, 28, -88);
    ctx.quadraticCurveTo(42, -72, 32, -42);
    ctx.quadraticCurveTo(22, -28, 0, -28);
    ctx.quadraticCurveTo(-20, -28, -28, -40);
    ctx.closePath();
    var tg = ctx.createLinearGradient(-30, -96, 34, -30);
    tg.addColorStop(0, '#5d4640'); tg.addColorStop(0.45, '#3c2b2c'); tg.addColorStop(1, '#241819');
    ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = '#100a0b'; ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
    // pelos do peito
    ctx.beginPath(); ctx.moveTo(4, -86); ctx.quadraticCurveTo(30, -78, 30, -48); ctx.quadraticCurveTo(20, -60, 14, -76); ctx.closePath();
    ctx.fillStyle = '#6b544c'; ctx.fill();
    ctx.strokeStyle = '#2b1d1d'; ctx.lineWidth = 2; ctx.lineCap = 'round';
    for (var f = 0; f < 6; f++) { ctx.beginPath(); ctx.moveTo(-18 + f * 8, -84 + (f % 2) * 4); ctx.lineTo(-21 + f * 8, -74 + (f % 2) * 4); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(-26, -58); ctx.lineTo(-20, -46); ctx.moveTo(-14, -42); ctx.lineTo(-8, -32); ctx.moveTo(24, -60); ctx.lineTo(20, -48); ctx.stroke();
    // cinto / farrapos de calça
    rr(ctx, -27, -42, 58, 9, 3); ctx.fillStyle = '#2c1d18'; ctx.fill(); ctx.strokeStyle = '#0e0806'; ctx.lineWidth = 2; ctx.stroke();
    rr(ctx, 2, -43, 9, 11, 2); ctx.fillStyle = '#b9964e'; ctx.fill(); ctx.strokeStyle = '#3a2a10'; ctx.lineWidth = 1.6; ctx.stroke();
    poly(ctx, [[-24, -34], [-10, -36], [-4, -22], [-16, -20]], '#3a3648', '#13111d', 2);
    poly(ctx, [[10, -36], [24, -34], [18, -20], [6, -23]], '#3a3648', '#13111d', 2);
    // pelos das costas
    ctx.fillStyle = '#332426';
    for (var bk = 0; bk < 4; bk++) poly(ctx, [[-32 + bk * 7, -58 - bk * 6], [-42 + bk * 7, -66 - bk * 6], [-26 + bk * 7, -68 - bk * 6]], '#332426', '#100a0b', 1.8);

    // braço de trás
    var backAng, frontAng;
    if (howl) { backAng = -2.3; frontAng = -1.35; }
    else if (windup) { backAng = -2.15; frontAng = -2.35; }
    else if (claw) {
      if (combo % 2 === 0) { backAng = -0.9; frontAng = 0.42; }
      else { backAng = 0.55; frontAng = -0.34; }
    } else if (leap) { backAng = -1.5; frontAng = -1.05; }
    else { backAng = 1.45 + stride * 0.3; frontAng = 1.18 - stride * 0.3; }

    drawLobisomemClaw(ctx, -10, -80, backAng, 56, false, true);

    // cabeça
    ctx.save();
    ctx.translate(14, -96);
    var headRot = howl ? -0.62 : (windup ? 0.15 : (claw ? 0.18 : (leap ? -0.2 : 0.05)));
    ctx.rotate(headRot + Math.sin(time * 2 + (e.spawnX || 0)) * 0.025);

    // orelhas
    poly(ctx, [[-16, -12], [-24, -38], [-4, -22]], '#3a2a2a', '#100a0b', 2.6);
    poly(ctx, [[2, -20], [10, -42], [20, -18]], '#4a3634', '#100a0b', 2.6);
    poly(ctx, [[-14, -16], [-19, -31], [-8, -21]], '#6b3d3d');
    poly(ctx, [[7, -20], [11, -34], [16, -20]], '#7c4744');

    // crânio de lobo
    ctx.beginPath();
    ctx.moveTo(-20, -6);
    ctx.quadraticCurveTo(-24, -28, -2, -32);
    ctx.quadraticCurveTo(20, -32, 26, -16);
    ctx.quadraticCurveTo(40, -12, 56, -6);
    ctx.quadraticCurveTo(58, 4, 44, 8);
    ctx.lineTo(20, 16);
    ctx.quadraticCurveTo(-8, 16, -20, -6);
    ctx.closePath();
    var hg = ctx.createLinearGradient(-10, -32, 40, 14);
    hg.addColorStop(0, '#6a534b'); hg.addColorStop(0.5, '#493532'); hg.addColorStop(1, '#2b1d1f');
    ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = '#100a0b'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
    // testa e focinho mais claros
    ctx.beginPath(); ctx.moveTo(-8, -26); ctx.quadraticCurveTo(10, -30, 22, -18); ctx.quadraticCurveTo(38, -12, 54, -7); ctx.quadraticCurveTo(34, -8, 16, -12); ctx.closePath();
    ctx.fillStyle = 'rgba(190, 160, 140, 0.28)'; ctx.fill();
    // nariz
    ell(ctx, 55, -2, 6, 4.8, '#120c0e', '#020203', 2);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ell(ctx, 53.6, -4, 2.2, 1.1, 'rgba(255,255,255,0.25)');
    // olhos âmbar / vermelhos
    var eyeCol = enr ? '#ff5a3a' : '#ffcf5a';
    var eg = enr ? '255,80,50' : '255,200,80';
    glow(ctx, 4, -16, enr ? 28 : 18, eg, windup || howl ? 0.95 : 0.65);
    ctx.fillStyle = eyeCol;
    ctx.beginPath(); ctx.moveTo(-6, -18); ctx.lineTo(8, -14.5); ctx.lineTo(4, -10.5); ctx.lineTo(-6, -13.5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#1a0e08'; ctx.beginPath(); ctx.ellipse(1.5, -14.4, 1.1, 2.8, 0.3, 0, TAU); ctx.fill();
    // sobrancelha
    ctx.strokeStyle = '#170e0f'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-9, -22.5); ctx.lineTo(11, -17); ctx.stroke();

    // mandíbula aberta
    var jaw = claw ? 0.9 : (howl ? 1 : (windup ? 0.7 : (enr ? 0.38 + 0.14 * Math.sin(time * 5) : 0.18)));
    ctx.save();
    ctx.translate(10, 10);
    ctx.rotate(jaw * 0.36);
    ctx.beginPath(); ctx.moveTo(-8, -2); ctx.lineTo(36, -2); ctx.quadraticCurveTo(34, 12, 16, 13); ctx.quadraticCurveTo(-4, 11, -8, -2); ctx.closePath();
    ctx.fillStyle = '#3c2b2a'; ctx.fill(); ctx.strokeStyle = '#100a0b'; ctx.lineWidth = 2.5; ctx.stroke();
    for (var tj = 0; tj < 4; tj++) poly(ctx, [[8 + tj * 7, 0], [11 + tj * 7, -7 - (tj === 0 ? 2 : 0)], [14 + tj * 7, 0]], '#f6efdc', '#4a3c2a', 1);
    if (jaw > 0.35) { ell(ctx, 14, -3, 22, 6 + jaw * 5, 'rgba(40, 8, 12, 0.85)'); glow(ctx, 16, -2, 28, enr ? '255,80,40' : '255,170,70', 0.4); }
    ctx.restore();
    // dentes superiores
    poly(ctx, [[28, 7], [32, 21], [37, 5]], '#fffaf0', '#4a3c2a', 1.3);
    poly(ctx, [[19, 10], [22, 18], [25, 9]], '#f6efdc', '#4a3c2a', 1.1);
    poly(ctx, [[40, 5], [42, 13], [46, 4]], '#f6efdc', '#4a3c2a', 1.1);
    ctx.restore();

    // braço da frente (com garras) em destaque
    var maxGlow = claw || windup;
    drawLobisomemClaw(ctx, 22, -78, frontAng, 62, maxGlow, false);
    // arcos de garra
    if (claw) {
      var prog = clamp((e.attackT || 99), 0, 1);
      drawSlashArc(ctx, 26, -74, 86, 38, combo % 2 === 0 ? -1.6 : -0.9, combo % 2 === 0 ? 0.5 : 1.0,
        'rgba(255,150,80,0)', enr ? 'rgba(255,110,70,0.66)' : 'rgba(255,210,120,0.62)');
    }
    if (windup) glow(ctx, 42, -86, 42, enr ? '255,90,50' : '255,200,90', 0.45 + 0.15 * Math.sin(time * 26));

    // uivo: ondas
    if (howl) {
      for (var wv = 0; wv < 3; wv++) {
        var rad = 44 + wv * 22 + (time * 66 + wv * 20) % 42;
        var aa = 0.5 * (1 - ((time * 1.7 + wv * 0.33) % 1));
        ctx.strokeStyle = (enr ? 'rgba(255,120,80,' : 'rgba(255,220,150,') + aa + ')'; ctx.lineWidth = 3.4;
        ctx.beginPath(); ctx.arc(20, -122, rad, -1.3, 0.25); ctx.stroke();
      }
      glow(ctx, 14, -128, 86, enr ? '255,100,60' : '255,210,130', 0.4);
    }
    // brasas na fase 2
    if (enr) drawEmbers(ctx, time, 12, 130, 100, '255,110,60', (e.spawnX || 0) + 9, 0.85);
    ctx.restore();

    if ((e.hurtT || 0) > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, foot - 66, 96, '255,235,210', 0.42); ctx.restore();
    }
  }

  /* ---------- CAVALEIRO DO REI (chefe final, 3 fases) ---------- */
  function drawKnightShield(ctx, x, y, rot, enr, finalRage, time) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(rot);
    // aura quando erguido
    if (enr) glow(ctx, 0, 0, 56, finalRage ? '255,110,60' : '255,160,80', finalRage ? 0.4 : 0.24);
    // escudo torre
    ctx.beginPath();
    ctx.moveTo(-19, -34); ctx.lineTo(19, -34);
    ctx.quadraticCurveTo(23, -10, 20, 16);
    ctx.quadraticCurveTo(12, 36, 0, 44);
    ctx.quadraticCurveTo(-12, 36, -20, 16);
    ctx.quadraticCurveTo(-23, -10, -19, -34);
    ctx.closePath();
    var g = ctx.createLinearGradient(-20, -34, 20, 44);
    if (finalRage) { g.addColorStop(0, '#6b2f2c'); g.addColorStop(0.5, '#3d1f26'); g.addColorStop(1, '#22131c'); }
    else { g.addColorStop(0, '#4f5878'); g.addColorStop(0.5, '#30364f'); g.addColorStop(1, '#1b1f31'); }
    ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = '#0a0c15'; ctx.lineWidth = 3; ctx.stroke();
    // borda dourada
    ctx.strokeStyle = enr ? '#f0c069' : '#caa050'; ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-14, -29); ctx.lineTo(14, -29);
    ctx.quadraticCurveTo(17, -8, 15, 14);
    ctx.quadraticCurveTo(9, 29, 0, 36);
    ctx.quadraticCurveTo(-9, 29, -15, 14);
    ctx.quadraticCurveTo(-17, -8, -14, -29);
    ctx.closePath(); ctx.stroke();
    // faixa central e brasão (coroa sobre espada)
    ctx.fillStyle = 'rgba(140, 24, 34, 0.85)';
    ctx.beginPath(); ctx.moveTo(-6, -28); ctx.lineTo(6, -28); ctx.lineTo(6, 30); ctx.lineTo(0, 36); ctx.lineTo(-6, 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#e8bd5e';
    // coroa
    poly(ctx, [[-9, -6], [-11, -18], [-4, -11], [0, -20], [4, -11], [11, -18], [9, -6]], '#e8bd5e', '#4a3312', 1.4);
    ctx.fillRect(-9, -6, 18, 3.6);
    // espada pequena
    ctx.fillStyle = '#f3e9c8'; ctx.fillRect(-1.4, -1, 2.8, 20);
    ctx.fillStyle = '#e8bd5e'; ctx.fillRect(-6, 1, 12, 3);
    circ(ctx, -12, -22, 2, '#d9e2f5', '#1a2033', 1); circ(ctx, 12, -22, 2, '#d9e2f5', '#1a2033', 1);
    circ(ctx, -15, 10, 2, '#d9e2f5', '#1a2033', 1); circ(ctx, 15, 10, 2, '#d9e2f5', '#1a2033', 1);
    // runas brilhantes
    if (enr) {
      ctx.strokeStyle = 'rgba(255,' + (finalRage ? '110,60' : '190,110') + ',' + (0.55 + 0.3 * Math.sin(time * 8)) + ')';
      ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-10, -20); ctx.lineTo(-10, 12); ctx.moveTo(10, -20); ctx.lineTo(10, 12); ctx.stroke();
    }
    // luz refletida
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath(); ctx.moveTo(-16, -31); ctx.lineTo(-8, -31); ctx.lineTo(-12, 18); ctx.lineTo(-17, 10); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  function drawKnightSword(ctx, x, y, ang, len, phase, time, hand) {
    ctx.save();
    ctx.translate(x, y); ctx.rotate(ang);
    var enr = phase >= 2, finalRage = phase >= 3;
    // brilho da lâmina
    if (enr) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var sg = ctx.createLinearGradient(0, 0, len + 22, 0);
      sg.addColorStop(0, finalRage ? 'rgba(255,120,60,0.32)' : 'rgba(140,190,255,0.24)');
      sg.addColorStop(1, 'rgba(255,220,160,0)');
      ctx.fillStyle = sg;
      ctx.beginPath(); ctx.moveTo(-4, -16); ctx.lineTo(len + 18, -10); ctx.lineTo(len + 28, 0); ctx.lineTo(len + 18, 10); ctx.lineTo(-4, 16); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // cabo
    rr(ctx, -22, -4.4, 22, 8.8, 3); ctx.fillStyle = '#3c1e22'; ctx.fill(); ctx.strokeStyle = '#12080b'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = 'rgba(220,180,110,0.45)'; ctx.lineWidth = 1.6;
    for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(-19 + i * 5, -4); ctx.lineTo(-17 + i * 5, 4); ctx.stroke(); }
    // pomo
    circ(ctx, -26, 0, 6, '#caa050', '#2c1c08', 2.2); circ(ctx, -27.4, -1.6, 1.8, 'rgba(255,240,190,0.7)');
    // guarda larga com pontas
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(5, -22); ctx.lineTo(10, -6); ctx.lineTo(14, -5);
    ctx.lineTo(14, 5); ctx.lineTo(10, 6); ctx.lineTo(5, 22); ctx.lineTo(0, 5); ctx.closePath();
    ctx.fillStyle = '#d9b057'; ctx.fill(); ctx.strokeStyle = '#3a260c'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    circ(ctx, 7, 0, 2.4, finalRage ? '#ff8a4a' : '#7fd0ff', '#1a1208', 1);
    // lâmina grande
    ctx.beginPath();
    ctx.moveTo(14, -8.5); ctx.lineTo(len - 18, -7.2); ctx.lineTo(len, 0); ctx.lineTo(len - 18, 7.2); ctx.lineTo(14, 8.5); ctx.closePath();
    var bg = ctx.createLinearGradient(0, -9, 0, 9);
    if (finalRage) { bg.addColorStop(0, '#fff0d8'); bg.addColorStop(0.4, '#ffb070'); bg.addColorStop(0.6, '#d85a34'); bg.addColorStop(1, '#7c2a20'); }
    else if (enr) { bg.addColorStop(0, '#f2f6ff'); bg.addColorStop(0.45, '#b6c9ea'); bg.addColorStop(0.6, '#8099c8'); bg.addColorStop(1, '#4c5f8c'); }
    else { bg.addColorStop(0, '#eef1f8'); bg.addColorStop(0.45, '#aeb8cd'); bg.addColorStop(0.6, '#818ca6'); bg.addColorStop(1, '#525d78'); }
    ctx.fillStyle = bg; ctx.fill(); ctx.strokeStyle = '#141826'; ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.stroke();
    // fuller (sulco central)
    line(ctx, 20, 0, len - 22, 0, 'rgba(30, 36, 58, 0.55)', 2.2);
    line(ctx, 22, -2.8, len - 24, -2.2, 'rgba(255,255,255,0.55)', 1.4);
    // runas na lâmina
    if (enr) {
      var rc = finalRage ? 'rgba(255,220,150,' : 'rgba(150,210,255,';
      ctx.fillStyle = rc + (0.55 + 0.35 * Math.sin(time * 8)) + ')';
      for (var r = 0; r < 4; r++) { var rx = 28 + r * 14; ctx.fillRect(rx, -2.4, 2, 4.8); ctx.fillRect(rx + 4, -1, 6, 2); }
    }
    // ponta
    circ(ctx, len - 12, 0, 1.8, 'rgba(255,255,255,0.85)');
    ctx.restore();
  }

  function drawCavaleiro(ctx, e, time) {
    var cx = e.x + e.w / 2, foot = e.y + e.h;
    var floorY = e.floorY || foot;
    var facing = e.facing < 0 ? -1 : 1;
    var st = e.state || 'idle';
    var phase = e.phase || 1;
    var enr = phase >= 2, finalRage = phase >= 3;
    var deadP = e.dead ? clamp((e.deadTimer || 0) / 2.2, 0, 1) : 0;
    var tele = st === 'teleport' || st === 'teleport_out';
    bossShadow(ctx, cx, floorY, foot, 44, 10);

    ctx.save();
    if (tele) ctx.globalAlpha = 0.35 + 0.2 * Math.sin(time * 30);
    if (e.invulnT > 0 && !e.dead) ctx.globalAlpha = 0.72 + 0.28 * Math.abs(Math.sin(time * 26));
    if (e.dead) ctx.globalAlpha = clamp(1 - Math.max(0, (deadP - 0.72) / 0.28), 0, 1);
    ctx.translate(cx, foot);
    ctx.scale(facing, 1);

    var windup = st === 'windup' || st === 'combo_windup';
    var slash = st === 'slash' || st === 'combo_slash';
    var chargeWind = st === 'charge_windup';
    var charge = st === 'charge';
    var leapWind = st === 'leap_windup';
    var leap = st === 'leap';
    var slam = st === 'slam';
    var volley = st === 'volley';
    var hurt = st === 'hurt';
    var moving = (Math.abs(e.vx || 0) > 20) && !windup && !chargeWind && !leapWind && !volley && !slam;

    // aura de fase
    if (enr && !e.dead) {
      glow(ctx, 0, -92, finalRage ? 130 : 96, finalRage ? '255,90,40' : '255,150,70', (finalRage ? 0.26 : 0.16) + 0.05 * Math.sin(time * 5));
    }
    if (e.dead) { ctx.rotate(0.3 * deadP); ctx.translate(0, 18 * deadP); }
    else if (chargeWind || leapWind) { ctx.translate(0, 10); ctx.scale(1.04, 0.93); }
    else if (leap) ctx.rotate(clamp((e.vy || 0) / 1900, -0.3, 0.32));
    else if (charge) { ctx.rotate(0.2); ctx.translate(8, 4); }
    else if (hurt) { ctx.translate(-5, 3); ctx.rotate(-0.1); }

    var step = e.animT * 8;
    var stride = moving ? Math.sin(step) : 0;
    var bob = moving ? -Math.abs(Math.sin(step)) * 2.6 : Math.sin(time * 2 + (e.spawnX || 0) * 0.05) * 1.2;
    ctx.translate(0, bob);

    // ---- capa ----
    var windBack = (charge ? 1 : 0) * 26 + clamp(Math.abs(e.vx || 0) / 420, 0, 1) * 14;
    var w1 = Math.sin(time * 4.6 + (e.spawnX || 0)) * 5;
    var w2 = Math.sin(time * 6.2 + 1.2) * 4;
    ctx.beginPath();
    ctx.moveTo(-14, -118);
    ctx.quadraticCurveTo(-40 - windBack * 0.5, -108 + w1 * 0.4, -58 - windBack, -66 + w1);
    ctx.lineTo(-48 - windBack * 0.8, -54 + w2 * 0.5);
    ctx.lineTo(-64 - windBack * 1.1, -30 + w1 * 0.8);
    ctx.lineTo(-46 - windBack * 0.8, -30 + w2 * 0.5);
    ctx.lineTo(-52 - windBack * 0.9, -6 + w1 * 0.6);
    ctx.lineTo(-30 - windBack * 0.4, -18 + w2 * 0.4);
    ctx.lineTo(-20, -54);
    ctx.lineTo(-8, -92);
    ctx.closePath();
    var cg = ctx.createLinearGradient(-60, -110, -10, -10);
    if (finalRage) { cg.addColorStop(0, '#c0302a'); cg.addColorStop(0.55, '#74161e'); cg.addColorStop(1, '#360a12'); }
    else { cg.addColorStop(0, '#9c2430'); cg.addColorStop(0.55, '#6a131f'); cg.addColorStop(1, '#3a0a14'); }
    ctx.fillStyle = cg; ctx.fill(); ctx.strokeStyle = '#180509'; ctx.lineWidth = 2.6; ctx.lineJoin = 'round'; ctx.stroke();
    // forro / dobras
    ctx.strokeStyle = 'rgba(255,130,110,0.3)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-16, -112); ctx.quadraticCurveTo(-36, -84, -46 - windBack * 0.6, -44 + w1 * 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-24, -96); ctx.quadraticCurveTo(-42, -74, -52 - windBack * 0.7, -36 + w2 * 0.6); ctx.stroke();
    // borda dourada
    ctx.strokeStyle = enr ? 'rgba(255,190,90,0.65)' : 'rgba(205,160,80,0.5)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-58 - windBack, -66 + w1); ctx.lineTo(-48 - windBack * 0.8, -54 + w2 * 0.5); ctx.lineTo(-64 - windBack * 1.1, -30 + w1 * 0.8); ctx.lineTo(-46 - windBack * 0.8, -30 + w2 * 0.5); ctx.lineTo(-52 - windBack * 0.9, -6 + w1 * 0.6); ctx.stroke();
    if (finalRage) drawEmbers(ctx, time, 8, 90, 90, '255,110,60', 21, 0.8);

    // ---- perna de trás ----
    function knightLeg(ox, oy, ang, front) {
      ctx.save(); ctx.translate(ox, oy); ctx.rotate(ang);
      // coxa
      rr(ctx, -9, 0, 18, 30, 7); ctx.fillStyle = front ? '#3b415c' : '#2c3147'; ctx.fill(); ctx.strokeStyle = '#090b13'; ctx.lineWidth = 2.5; ctx.stroke();
      // joelho
      circ(ctx, 1, 30, 7.6, front ? '#565d80' : '#40465f', '#090b13', 2.4);
      if (enr) circ(ctx, 1, 30, 2.6, finalRage ? '#ff9a50' : '#ffc47a');
      // canela (greva)
      rr(ctx, -7, 34, 15, 30, 5); ctx.fillStyle = front ? '#474e6c' : '#363b54'; ctx.fill(); ctx.strokeStyle = '#090b13'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(-4, 37, 3, 22);
      // sabatão
      ctx.beginPath(); ctx.moveTo(-9, 62); ctx.lineTo(6, 62); ctx.quadraticCurveTo(23, 64, 25, 74); ctx.lineTo(-9, 74); ctx.closePath();
      ctx.fillStyle = front ? '#3d435e' : '#2e3349'; ctx.fill(); ctx.strokeStyle = '#090b13'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(-6, 64, 16, 2.4);
      ctx.restore();
    }
    knightLeg(-12, -74, (leap ? 0.5 : -0.1) - stride * 0.36, false);
    knightLeg(12, -74, (leap ? -0.45 : 0.08) + stride * 0.36, true);

    // ---- escudo (braço de trás) ----
    var shieldX = -6, shieldY = -88, shieldRot = -0.1;
    if (chargeWind) { shieldX = 10; shieldY = -86; shieldRot = 0.08; }
    else if (charge) { shieldX = 38; shieldY = -84; shieldRot = 0.02; }
    else if (volley) { shieldX = -18; shieldY = -92; shieldRot = -0.2; }
    else if (leap || slam) { shieldX = -20; shieldY = -96; shieldRot = -0.3; }
    else if (windup || slash) { shieldX = -14; shieldY = -88; shieldRot = -0.18; }
    if (chargeWind) glow(ctx, 10, -86, 56, '255,170,80', 0.35 + 0.15 * Math.sin(time * 24));
    drawKnightShield(ctx, shieldX, shieldY, shieldRot, enr || chargeWind, finalRage, time);

    // ---- tronco ----
    ctx.beginPath();
    ctx.moveTo(-22, -80);
    ctx.quadraticCurveTo(-28, -108, -20, -122);
    ctx.quadraticCurveTo(2, -130, 22, -122);
    ctx.quadraticCurveTo(30, -106, 24, -80);
    ctx.lineTo(12, -68);
    ctx.lineTo(-12, -70);
    ctx.closePath();
    var tg = ctx.createLinearGradient(-22, -128, 24, -72);
    if (finalRage) { tg.addColorStop(0, '#7c3c3a'); tg.addColorStop(0.45, '#4c2830'); tg.addColorStop(1, '#2a1620'); }
    else { tg.addColorStop(0, '#6a7398'); tg.addColorStop(0.42, '#414866'); tg.addColorStop(1, '#252a40'); }
    ctx.fillStyle = tg; ctx.fill(); ctx.strokeStyle = '#070910'; ctx.lineWidth = 3; ctx.stroke();
    // peitoral em duas metades + sulco
    ctx.strokeStyle = 'rgba(8,10,20,0.65)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(2, -124); ctx.lineTo(4, -76); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-16, -118); ctx.quadraticCurveTo(-20, -100, -14, -84); ctx.stroke();
    // filigrana dourada e brasão
    ctx.strokeStyle = enr ? '#f0c069' : '#c39a4a'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(-18, -116); ctx.quadraticCurveTo(2, -123, 20, -116); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-17, -86); ctx.lineTo(20, -86); ctx.stroke();
    // coroa no peito
    poly(ctx, [[-3, -98], [-5, -108], [0, -103], [4, -111], [8, -103], [13, -108], [11, -98]], enr ? '#ffd47a' : '#d9b05a', '#3b270c', 1.4);
    ctx.fillStyle = enr ? '#ffd47a' : '#d9b05a'; ctx.fillRect(-3, -98, 14, 3.4);
    circ(ctx, 4, -102, 1.4, finalRage ? '#ff6a3a' : '#63c8ff');
    // cintura / tassets
    rr(ctx, -22, -82, 46, 9, 3); ctx.fillStyle = '#2a201c'; ctx.fill(); ctx.strokeStyle = '#0b0706'; ctx.lineWidth = 2; ctx.stroke();
    rr(ctx, 4, -83, 10, 11, 2.4); ctx.fillStyle = enr ? '#f0c069' : '#c9a050'; ctx.fill(); ctx.strokeStyle = '#33230b'; ctx.lineWidth = 1.6; ctx.stroke();
    // saiote de placas
    poly(ctx, [[-20, -74], [-6, -74], [-10, -52], [-24, -56]], '#3a4059', '#080a12', 2.2);
    poly(ctx, [[2, -74], [18, -74], [23, -56], [8, -52]], '#454c69', '#080a12', 2.2);
    ctx.strokeStyle = 'rgba(230,190,110,0.5)'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-21, -60); ctx.lineTo(-10, -57); ctx.moveTo(10, -57); ctx.lineTo(21, -60); ctx.stroke();

    // ---- ombreiras com espinhos ----
    function pauldron(ox, oy, big) {
      ctx.save(); ctx.translate(ox, oy);
      ctx.beginPath();
      ctx.moveTo(-16, 6); ctx.quadraticCurveTo(-20, -14, -2, -18); ctx.quadraticCurveTo(16, -18, 19, 2); ctx.quadraticCurveTo(10, 12, -4, 10); ctx.closePath();
      var pg = ctx.createLinearGradient(-18, -18, 18, 10);
      pg.addColorStop(0, finalRage ? '#9a5048' : '#7e88ad'); pg.addColorStop(0.5, finalRage ? '#5a2f36' : '#4c5475'); pg.addColorStop(1, '#252a3f');
      ctx.fillStyle = pg; ctx.fill(); ctx.strokeStyle = '#070910'; ctx.lineWidth = 2.6; ctx.stroke();
      // espinhos
      poly(ctx, [[-10, -12], [-18, -26], [-2, -16]], '#4a5273', '#070910', 2.2);
      poly(ctx, [[4, -16], [10, -30], [14, -12]], '#586187', '#070910', 2.2);
      ctx.strokeStyle = enr ? '#f0c069' : '#c39a4a'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(-13, 4); ctx.quadraticCurveTo(-10, -8, 2, -12); ctx.stroke();
      if (enr) glow(ctx, 2, -4, 28, finalRage ? '255,110,60' : '255,170,90', 0.3 + 0.1 * Math.sin(time * 7));
      ctx.restore();
    }
    if (windup || leap || volley || slam) {
      // braço do escudo erguido um pouco
    }
    pauldron(-22, -116, false);

    // ---- cabeça / elmo ----
    ctx.save();
    ctx.translate(3, -138);
    var headTilt = volley ? -0.16 : (windup ? -0.08 : (slam ? 0.18 : (hurt ? -0.2 : 0)));
    ctx.rotate(headTilt);
    // elmo grande
    ctx.beginPath();
    ctx.moveTo(-15, -8);
    ctx.quadraticCurveTo(-17, -22, -2, -25);
    ctx.quadraticCurveTo(15, -26, 19, -10);
    ctx.quadraticCurveTo(21, 4, 16, 14);
    ctx.lineTo(8, 24);
    ctx.lineTo(-6, 20);
    ctx.quadraticCurveTo(-16, 10, -15, -8);
    ctx.closePath();
    var hg = ctx.createLinearGradient(-16, -24, 18, 18);
    if (finalRage) { hg.addColorStop(0, '#8d4741'); hg.addColorStop(0.5, '#522b33'); hg.addColorStop(1, '#2a151d'); }
    else { hg.addColorStop(0, '#7b85ab'); hg.addColorStop(0.5, '#485071'); hg.addColorStop(1, '#232840'); }
    ctx.fillStyle = hg; ctx.fill(); ctx.strokeStyle = '#070910'; ctx.lineWidth = 2.8; ctx.lineJoin = 'round'; ctx.stroke();
    // crista central
    ctx.strokeStyle = enr ? '#f0c069' : '#c8a052'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(2, -25); ctx.lineTo(6, 22); ctx.stroke();
    // viseira em T
    ctx.fillStyle = '#07080f';
    ctx.beginPath(); ctx.moveTo(-12, -10); ctx.quadraticCurveTo(4, -14, 17, -9); ctx.lineTo(16, -3); ctx.quadraticCurveTo(4, -7, -12, -4); ctx.closePath(); ctx.fill();
    ctx.fillRect(3, -8, 5.4, 20);
    for (var v = 0; v < 3; v++) { ctx.fillStyle = 'rgba(180,195,230,0.35)'; ctx.fillRect(-10 + v * 3.4, -9, 1.4, 4); }
    // olhos na fresta
    var eyeCol = finalRage ? '#ff6a3a' : (enr ? '#ffb266' : '#ff8a5a');
    var eyeG = finalRage ? '255,90,50' : '255,140,80';
    glow(ctx, 8, -6, enr ? 26 : 16, eyeG, windup || volley || chargeWind ? 0.95 : 0.7);
    ctx.fillStyle = eyeCol;
    ctx.beginPath(); ctx.moveTo(2, -8); ctx.lineTo(12, -7.4); ctx.lineTo(11, -3.6); ctx.lineTo(3, -4.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff0d0'; ctx.fillRect(8, -7.4, 2.6, 1.6);
    // respiradouros
    ctx.fillStyle = 'rgba(8,10,18,0.85)';
    ctx.fillRect(10, 8, 5, 2); ctx.fillRect(10, 13, 5, 2); ctx.fillRect(10, 18, 4, 2);
    // coroa / aro dourado na testa
    poly(ctx, [[-16, -17], [-20, -31], [-10, -23], [-3, -35], [4, -24], [12, -34], [15, -20]], enr ? '#f2c46a' : '#cfa552', '#3a260c', 2);
    circ(ctx, -3, -29, 2, finalRage ? '#ff7040' : '#5fc4ff', '#22180a', 0.8);
    circ(ctx, 11, -28, 1.8, finalRage ? '#ffb060' : '#ffd47a', '#22180a', 0.8);
    // pluma / topete de crina vermelha
    ctx.beginPath(); ctx.moveTo(-4, -32); ctx.quadraticCurveTo(-26 - windBack * 0.3, -46 + w1, -44 - windBack * 0.5, -30 + w2);
    ctx.quadraticCurveTo(-28, -32 + w1 * 0.5, -10, -24); ctx.closePath();
    ctx.fillStyle = finalRage ? '#e04a2c' : '#a8222d'; ctx.fill(); ctx.strokeStyle = '#2a060b'; ctx.lineWidth = 2.2; ctx.stroke();
    if (finalRage) {
      // coroa de chamas
      for (var fl = 0; fl < 4; fl++) {
        var fx = -14 + fl * 8.4, fh = 16 + Math.sin(time * 9 + fl * 1.3) * 5;
        ctx.beginPath(); ctx.moveTo(fx - 5, -26); ctx.quadraticCurveTo(fx - 2, -34 - fh * 0.4, fx + Math.sin(time * 11 + fl) * 3, -32 - fh);
        ctx.quadraticCurveTo(fx + 5, -36 - fh * 0.3, fx + 6, -26); ctx.closePath();
        ctx.fillStyle = fl % 2 ? '#ff8a3a' : '#ffbe58'; ctx.fill();
      }
      glow(ctx, 0, -40, 54, '255,120,50', 0.42);
    }
    ctx.restore();

    // ---- braço da espada ----
    var shx = 22, shy = -114, hx, hy, sAng, swordLen = 104;
    var prog = clamp(e.attackT || 0, 0, 1);
    if (windup || leapWind) {
      hx = 14; hy = -138; sAng = -2.3 - (windup ? 0.12 * Math.sin(time * 20) : 0);
    } else if (st === 'combo_windup') {
      hx = 20; hy = -120; sAng = 1.05;
    } else if (st === 'slash') {
      var sw = easeOutCubic(clamp(prog / 0.5, 0, 1));
      hx = lerp(16, 36, sw); hy = lerp(-134, -92, sw); sAng = lerp(-2.2, 0.82, sw);
      if (prog < 0.72) drawSlashArc(ctx, 14, -92, 132, 46, -2.2, sAng, 'rgba(255,120,60,0)', finalRage ? 'rgba(255,110,60,0.72)' : (enr ? 'rgba(150,200,255,0.7)' : 'rgba(255,225,170,0.66)'));
    } else if (st === 'combo_slash') {
      var sw2 = easeOutCubic(clamp(prog / 0.5, 0, 1));
      hx = lerp(34, 28, sw2); hy = lerp(-104, -74, sw2); sAng = lerp(1.12, -1.9, sw2);
      if (prog < 0.72) drawSlashArc(ctx, 12, -88, 126, 44, 1.12, sAng, 'rgba(255,120,60,0)', finalRage ? 'rgba(255,90,50,0.75)' : (enr ? 'rgba(130,190,255,0.72)' : 'rgba(255,210,150,0.7)'));
    } else if (chargeWind || charge) {
      hx = -16; hy = -78; sAng = 2.72;
    } else if (leap) {
      hx = 20; hy = -144; sAng = -2.05;
    } else if (slam) {
      hx = 34; hy = -72; sAng = 1.42;
    } else if (volley) {
      hx = 20; hy = -150; sAng = -1.52 + Math.sin(time * 3) * 0.04;
    } else if (hurt) {
      hx = 24; hy = -96; sAng = 0.6;
    } else if (e.dead) {
      hx = 28; hy = -70; sAng = 1.35;
    } else {
      hx = 30; hy = -88 + Math.sin(time * 2 + (e.spawnX || 0) * 0.05) * 2; sAng = -1.02 + Math.sin(time * 1.8) * 0.04;
    }
    // braço (ombro -> mão)
    var armAng = Math.atan2(hy - shy, hx - shx);
    ctx.lineCap = 'round';
    line(ctx, shx, shy, hx, hy, '#070910', 17);
    line(ctx, shx, shy, hx, hy, enr && finalRage ? '#5a2e36' : '#3f4664', 12);
    line(ctx, shx - 1, shy - 2, hx, hy - 1, 'rgba(255,255,255,0.14)', 3);
    // cotovelo
    var ex = (shx + hx) / 2 + Math.cos(armAng + 1.57) * 5, ey = (shy + hy) / 2 + Math.sin(armAng + 1.57) * 5;
    circ(ctx, ex, ey, 8.6, '#4d5575', '#070910', 2.6);
    if (enr) circ(ctx, ex, ey, 2.6, finalRage ? '#ff9046' : '#ffc074');
    // manopla
    circ(ctx, hx, hy, 9.6, '#3c435e', '#070910', 2.6);
    ctx.fillStyle = enr ? '#f0c069' : '#c39a4a'; ctx.fillRect(hx - 7, hy - 1.4, 14, 2.8);

    // espada (atrás da manopla em parte, desenhada depois para brilhar)
    drawKnightSword(ctx, hx, hy, sAng, swordLen, phase, time, true);

    // ombreira da frente (por cima do braço)
    pauldron(24, -116, true);

    // ---- efeitos de ataques especiais ----
    if (chargeWind) {
      var cw = 1 - clamp((e.stateT || 0) / 0.55, 0, 1);
      for (var ci = 0; ci < 3; ci++) {
        ctx.strokeStyle = 'rgba(255,190,110,' + (0.3 + 0.4 * cw) + ')'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(10, -86, 46 + ci * 9, -1.1, 1.1); ctx.stroke();
      }
    }
    if (charge) {
      ctx.strokeStyle = 'rgba(255, 210, 140, 0.5)'; ctx.lineWidth = 3; ctx.lineCap = 'round';
      for (var cs = 0; cs < 4; cs++) { ctx.beginPath(); ctx.moveTo(-44 - cs * 9, -104 + cs * 14); ctx.lineTo(-88 - cs * 14, -104 + cs * 14); ctx.stroke(); }
    }
    if (leap) {
      // rastro de queda
      ctx.strokeStyle = 'rgba(255, 140, 80, 0.35)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(0, -150); ctx.lineTo(0, -206); ctx.stroke();
    }
    if (slam) {
      var sk = clamp((e.attackT || 0), 0, 1);
      glow(ctx, 40, -8, 90 + sk * 30, finalRage ? '255,100,50' : '255,170,80', 0.42 * (1 - sk * 0.5));
    }
    if (volley) {
      var vt = clamp(e.attackT || 0, 0, 1);
      // lâminas espectrais pairando acima
      for (var vi = 0; vi < 5; vi++) {
        var va = -2.3 + vi * 0.42, vr = 54 + vi * 7;
        var vx2 = 20 + Math.cos(va) * vr, vy2 = -150 + Math.sin(va) * vr * 0.62 - vt * 8;
        ctx.save(); ctx.translate(vx2, vy2); ctx.rotate(va + 1.57);
        glow(ctx, 0, 0, 26, finalRage ? '255,110,60' : '150,200,255', 0.5);
        ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(5, -6); ctx.lineTo(3.4, 14); ctx.lineTo(-3.4, 14); ctx.lineTo(-5, -6); ctx.closePath();
        ctx.fillStyle = finalRage ? 'rgba(255,190,140,0.92)' : 'rgba(200,230,255,0.92)'; ctx.fill();
        ctx.strokeStyle = finalRage ? 'rgba(255,110,60,0.9)' : 'rgba(120,180,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
        ctx.restore();
      }
    }
    if (e.dead) {
      // desmanche em brasas
      drawEmbers(ctx, time, 14, 110, 120, '255,150,80', 31, 0.9);
    }
    ctx.restore();

    if ((e.hurtT || 0) > 0) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; glow(ctx, cx, foot - 90, 110, '255,240,220', 0.42); ctx.restore();
    }
  }

  /* ---------- Despachante de chefes ---------- */
  function drawBoss(ctx, b, time) {
    if (!b) return;
    if (b.type === 'caoNegro') drawCaoNegro(ctx, b, time);
    else if (b.type === 'lobisomem') drawLobisomem(ctx, b, time);
    else if (b.type === 'cavaleiro') drawCavaleiro(ctx, b, time);
  }

  /* ======================================================================
     PROJÉTEIS
     ====================================================================== */
  function drawProjectile(ctx, p, time) {
    var kind = p.kind || p.type || 'ember';
    var w = p.w || 24, h = p.h || 24;
    var cx = p.x + w / 2, cy = p.y + h / 2;
    var vx = p.vx || 0, vy = p.vy || 0;
    var ang = (vx || vy) ? Math.atan2(vy, vx) : 0;
    var t = time + (p.seed || p.x * 0.01);

    if (kind === 'greenFire') {
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(ang);
      var r = Math.max(w, h) * 0.5;
      glow(ctx, 0, 0, r * 2.6 + Math.sin(t * 22) * 3, '110,255,120', 0.45);
      // cauda de fogo
      for (var i = 0; i < 3; i++) {
        var tl = r * (1.6 + i * 0.6) + Math.sin(t * 28 + i) * 4;
        ctx.beginPath();
        ctx.moveTo(0, -r * (0.8 - i * 0.2));
        ctx.quadraticCurveTo(-tl * 0.5, -r * 0.5 + Math.sin(t * 24 + i * 2) * 4, -tl, 0);
        ctx.quadraticCurveTo(-tl * 0.5, r * 0.5 - Math.sin(t * 26 + i * 1.6) * 4, 0, (r * 0.8 - i * 0.2) * 1);
        ctx.closePath();
        ctx.fillStyle = i === 0 ? 'rgba(70,220,110,0.55)' : (i === 1 ? 'rgba(150,255,140,0.35)' : 'rgba(220,255,180,0.22)');
        ctx.fill();
      }
      // orbe
      circ(ctx, 0, 0, r, '#3fd06a', '#0f4a24', 2.2);
      circ(ctx, 1, -1, r * 0.62, '#c2ff9e');
      circ(ctx, 2, -2, r * 0.3, '#ffffff');
      // faíscas
      for (var s = 0; s < 3; s++) {
        var sa = t * 9 + s * 2.1;
        circ(ctx, Math.cos(sa) * r * 1.5 - r * 0.6, Math.sin(sa) * r * 1.2, 1.8, 'rgba(200,255,170,0.8)');
      }
      ctx.restore();
      return;
    }

    if (kind === 'spectralSword' || kind === 'ghostBlade') {
      var hot = !!p.hot;
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(ang);
      var L = Math.max(w, 56);
      var c1 = hot ? '255,120,60' : '140,200,255';
      var c2 = hot ? '255,200,140' : '205,235,255';
      glow(ctx, 4, 0, L * 0.85, c1, 0.45 + 0.1 * Math.sin(t * 20));
      // rastro
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      var tg = ctx.createLinearGradient(-L * 1.0, 0, 8, 0);
      tg.addColorStop(0, 'rgba(' + c1 + ',0)'); tg.addColorStop(1, 'rgba(' + c1 + ',0.5)');
      ctx.fillStyle = tg;
      ctx.beginPath(); ctx.moveTo(-L * 1.05, -3); ctx.lineTo(8, -9); ctx.lineTo(8, 9); ctx.lineTo(-L * 1.05, 3); ctx.closePath(); ctx.fill();
      ctx.restore();
      // lâmina
      ctx.beginPath();
      ctx.moveTo(-L * 0.42, -2); ctx.lineTo(L * 0.42, -5.4); ctx.lineTo(L * 0.56, 0); ctx.lineTo(L * 0.42, 5.4); ctx.lineTo(-L * 0.42, 2); ctx.closePath();
      ctx.fillStyle = 'rgba(' + c2 + ',0.92)'; ctx.fill();
      ctx.strokeStyle = 'rgba(' + c1 + ',0.95)'; ctx.lineWidth = 2; ctx.stroke();
      // guarda
      ctx.fillStyle = hot ? '#ffd08a' : '#bfe4ff';
      ctx.fillRect(-L * 0.42 - 5, -11, 4.4, 22);
      ctx.fillStyle = 'rgba(' + c2 + ',0.85)';
      ctx.fillRect(-L * 0.42 - 16, -2.4, 13, 4.8);
      // runas
      for (var r = 0; r < 3; r++) {
        ctx.fillStyle = 'rgba(' + c1 + ',' + (0.5 + 0.4 * Math.sin(t * 14 + r)) + ')';
        ctx.fillRect(-L * 0.2 + r * 12, -1.4, 2.2, 2.8);
      }
      ctx.restore();
      return;
    }

    if (kind === 'shockwave') {
      // onda de choque rasteira: base em p.y + p.h
      var baseY = p.y + h;
      var x0 = p.x, x1 = p.x + w;
      var dir = vx >= 0 ? 1 : -1;
      var hotS = p.hot !== false;
      var col1 = hotS ? '255,110,50' : '150,205,255';
      var col2 = hotS ? '255,210,130' : '220,240,255';
      glow(ctx, cx, baseY - 12, w * 1.15, col1, 0.42);
      // base de poeira
      ell(ctx, cx, baseY - 3, w * 0.56, 6, 'rgba(20, 12, 16, 0.5)');
      ell(ctx, cx, baseY - 5, w * 0.48, 7, 'rgba(' + col1 + ',0.35)');
      // crista de pedra / fogo
      ctx.beginPath();
      ctx.moveTo(x0 + 2, baseY);
      ctx.lineTo(x0 + w * 0.14, baseY - h * 0.5);
      ctx.lineTo(x0 + w * 0.3, baseY - h * 0.86 - Math.sin(t * 16) * 3);
      ctx.lineTo(x0 + w * 0.44, baseY - h * 0.58);
      ctx.lineTo(x0 + w * 0.58, baseY - h - Math.sin(t * 19 + 1) * 4);
      ctx.lineTo(x0 + w * 0.72, baseY - h * 0.55);
      ctx.lineTo(x0 + w * 0.86, baseY - h * 0.76);
      ctx.lineTo(x1 - 2, baseY - h * 0.2);
      ctx.lineTo(x1, baseY);
      ctx.closePath();
      var sg = ctx.createLinearGradient(0, baseY - h, 0, baseY);
      sg.addColorStop(0, 'rgba(' + col2 + ',0.92)'); sg.addColorStop(0.55, 'rgba(' + col1 + ',0.88)'); sg.addColorStop(1, 'rgba(90,30,18,0.75)');
      ctx.fillStyle = sg; ctx.fill();
      ctx.strokeStyle = 'rgba(40,14,10,0.7)'; ctx.lineWidth = 2; ctx.stroke();
      // línguas de fogo
      for (var f2 = 0; f2 < 3; f2++) {
        var fx = x0 + w * (0.28 + f2 * 0.22), fh = h * (0.55 + 0.3 * Math.sin(t * 14 + f2 * 2)) + 8;
        ctx.beginPath(); ctx.moveTo(fx - 7, baseY - h * 0.2);
        ctx.quadraticCurveTo(fx - 4, baseY - h * 0.2 - fh * 0.5, fx + Math.sin(t * 12 + f2) * 4, baseY - h * 0.2 - fh);
        ctx.quadraticCurveTo(fx + 6, baseY - h * 0.2 - fh * 0.4, fx + 7, baseY - h * 0.2); ctx.closePath();
        ctx.fillStyle = f2 % 2 ? 'rgba(' + col2 + ',0.85)' : 'rgba(' + col1 + ',0.8)'; ctx.fill();
      }
      // brasas
      for (var e2 = 0; e2 < 4; e2++) {
        var ph2 = (t * 1.6 + e2 * 0.25) % 1;
        ctx.fillStyle = 'rgba(' + col2 + ',' + (1 - ph2) * 0.8 + ')';
        ctx.fillRect(x0 + hash(e2 + (p.seed || 1)) * w, baseY - h * 0.6 - ph2 * 36, 2.6, 2.6);
      }
      // seta indicando direção
      ctx.fillStyle = 'rgba(' + col2 + ',0.5)';
      ctx.beginPath(); ctx.moveTo(dir > 0 ? x1 : x0, baseY - 4); ctx.lineTo(dir > 0 ? x1 - 14 : x0 + 14, baseY - 9); ctx.lineTo(dir > 0 ? x1 - 14 : x0 + 14, baseY + 1); ctx.closePath(); ctx.fill();
      return;
    }

    if (kind === 'bolt') {
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(ang);
      var bl = Math.max(w, 30);
      // rastro
      ctx.strokeStyle = 'rgba(255, 230, 190, 0.25)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(-bl * 0.4, 0); ctx.lineTo(-bl * 1.5, 0); ctx.stroke();
      // haste
      rr(ctx, -bl * 0.55, -1.8, bl, 3.6, 1.4); ctx.fillStyle = '#c9a36a'; ctx.fill(); ctx.strokeStyle = '#2a1a0c'; ctx.lineWidth = 1.6; ctx.stroke();
      // ponta de aço
      poly(ctx, [[bl * 0.42, -4.6], [bl * 0.78, 0], [bl * 0.42, 4.6]], '#e8eefc', '#1a2233', 1.8);
      // penas vermelhas
      poly(ctx, [[-bl * 0.55, -1.4], [-bl * 0.78, -6], [-bl * 0.28, -1.4]], '#b43636', '#3a0e0e', 1.2);
      poly(ctx, [[-bl * 0.55, 1.4], [-bl * 0.78, 6], [-bl * 0.28, 1.4]], '#b43636', '#3a0e0e', 1.2);
      glow(ctx, bl * 0.55, 0, 16, '255, 220, 170', 0.5);
      ctx.restore();
      return;
    }

    if (kind === 'orb' || kind === 'fireball' || kind === 'ember') {
      // orbe flamejante genérico (laranja ou cor personalizada)
      var c = p.rgb || '255,140,60';
      var rr2 = Math.max(w, h) * 0.5;
      ctx.save();
      ctx.translate(cx, cy);
      glow(ctx, 0, 0, rr2 * 3, c, 0.5);
      if (p.rgb) {
        circ(ctx, 0, 0, rr2, 'rgb(' + c + ')', 'rgba(30,12,8,0.8)', 2);
        circ(ctx, -rr2 * 0.24, -rr2 * 0.24, rr2 * 0.5, 'rgba(255,245,220,0.85)');
      } else {
        // chama com cauda oposta à velocidade
        ctx.rotate(ang + Math.PI);
        for (var k = 0; k < 3; k++) {
          var tl2 = rr2 * (1.5 + k * 0.55) + Math.sin(t * 24 + k) * 3;
          ctx.beginPath(); ctx.moveTo(0, -rr2 * (0.8 - k * 0.18));
          ctx.quadraticCurveTo(tl2 * 0.5, -rr2 * 0.4 + Math.sin(t * 20 + k) * 3, tl2, 0);
          ctx.quadraticCurveTo(tl2 * 0.5, rr2 * 0.4, 0, rr2 * (0.8 - k * 0.18)); ctx.closePath();
          ctx.fillStyle = k === 0 ? 'rgba(232,90,40,0.6)' : (k === 1 ? 'rgba(255,150,60,0.4)' : 'rgba(255,220,140,0.28)');
          ctx.fill();
        }
        circ(ctx, 0, 0, rr2, '#ff8c3c', '#5a200c', 2);
        circ(ctx, 0, 0, rr2 * 0.62, '#ffd070');
        circ(ctx, 1, -1, rr2 * 0.3, '#fff5cf');
      }
      ctx.restore();
      return;
    }

    if (kind === 'bone' || kind === 'shard') {
      // estilhaço / pedra arremessada
      ctx.save();
      ctx.translate(cx, cy); ctx.rotate(t * 9);
      glow(ctx, 0, 0, Math.max(w, h), '255,170,110', 0.3);
      poly(ctx, [[-w * 0.5, 0], [-w * 0.12, -h * 0.46], [w * 0.5, -h * 0.12], [w * 0.3, h * 0.46], [-w * 0.3, h * 0.3]], '#57506e', '#120e1c', 2.2);
      poly(ctx, [[-w * 0.2, -h * 0.1], [w * 0.2, -h * 0.14], [w * 0.06, h * 0.16]], 'rgba(255,170,100,0.7)');
      ctx.restore();
      return;
    }

    // fallback: orbe simples
    glow(ctx, cx, cy, Math.max(w, h) * 1.6, '255,170,100', 0.4);
    circ(ctx, cx, cy, Math.max(w, h) * 0.36, '#ffd58a', '#4a240c', 2);
  }

  /* ======================================================================
     BESTIÁRIO — miniaturas desenhadas em canvas
     ====================================================================== */
  var BEST_CFG = {
    rato: { theme: 'street', w: 52, h: 30, x: -26, y: -30, s: 2.0, a: 0.35 },
    corvo: { theme: 'street', w: 44, h: 38, x: -22, y: -100, s: 1.42, a: 2.2, fly: true, floorY: 0 },
    capanga: { theme: 'street', w: 52, h: 74, x: -26, y: -74, s: 1.85, a: 0.4 },
    caoNegro: { theme: 'street', w: 130, h: 86, x: -65, y: -86, s: 1.16, a: 0.2, boss: 'caoNegro' },
    duende: { theme: 'market', w: 40, h: 54, x: -20, y: -54, s: 1.9, a: 0.9, airT: 0 },
    bruxa: { theme: 'market', w: 52, h: 76, x: -26, y: -82, s: 1.72, a: 0.8, floorY: 0 },
    gargula: { theme: 'market', w: 58, h: 56, x: -29, y: -96, s: 1.5, a: 1.3, floorY: 0 },
    lobisomem: { theme: 'market', w: 100, h: 124, x: -50, y: -124, s: 1.06, a: 0.35, boss: 'lobisomem' },
    alabardeiro: { theme: 'castle', w: 58, h: 92, x: -29, y: -92, s: 1.12, a: 0.3 },
    besteiro: { theme: 'castle', w: 50, h: 78, x: -25, y: -78, s: 1.86, a: 0.5, windupT: 1 },
    espectro: { theme: 'castle', w: 48, h: 62, x: -24, y: -92, s: 1.55, a: 1.6 },
    cavaleiro: { theme: 'castle', w: 84, h: 140, x: -42, y: -146, s: 0.84, a: 0.4, boss: 'cavaleiro' }
  };

  function drawBestiary(ctx, canvas, id) {
    var cfg = BEST_CFG[id];
    if (!cfg) return;
    var W = canvas.width, H = canvas.height;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var kx = W / 300, ky = H / 200;

    // fundo temático
    ctx.setTransform(kx, 0, 0, ky, 0, 0);
    var th = cfg.theme;
    var g = ctx.createLinearGradient(0, 0, 0, 200);
    if (th === 'street') { g.addColorStop(0, '#0a1126'); g.addColorStop(0.55, '#25284c'); g.addColorStop(1, '#4d3348'); }
    else if (th === 'market') { g.addColorStop(0, '#1c0f33'); g.addColorStop(0.55, '#53254f'); g.addColorStop(1, '#8a414b'); }
    else { g.addColorStop(0, '#180811'); g.addColorStop(0.55, '#571923'); g.addColorStop(1, '#a1462a'); }
    ctx.fillStyle = g; ctx.fillRect(-10, -10, 320, 220);

    // lua / clarão
    var moonX = id === 'corvo' || id === 'cavaleiro' ? 228 : (id === 'bruxa' || id === 'gargula' || id === 'lobisomem' || id === 'duende' ? 66 : 168);
    glow(ctx, moonX, 58, 92, th === 'castle' ? '255,110,60' : th === 'market' ? '255,200,140' : '240,215,160', 0.34);
    circ(ctx, moonX, 58, th === 'castle' ? 26 : 24, th === 'castle' ? '#ff9f68' : '#f7e6c0');
    circ(ctx, moonX + 11, 52, th === 'castle' ? 24 : 22, th === 'castle' ? '#7a2a24' : '#d6c093');

    // silhuetas de fundo
    ctx.fillStyle = th === 'castle' ? 'rgba(20,7,11,0.75)' : 'rgba(16,12,34,0.62)';
    if (th === 'castle') {
      ctx.fillRect(20, 92, 34, 82); ctx.beginPath(); ctx.moveTo(14, 92); ctx.lineTo(37, 62); ctx.lineTo(60, 92); ctx.closePath(); ctx.fill();
      ctx.fillRect(236, 82, 40, 92); ctx.beginPath(); ctx.moveTo(230, 82); ctx.lineTo(256, 48); ctx.lineTo(282, 82); ctx.closePath(); ctx.fill();
      ctx.fillRect(0, 142, 300, 34);
      for (var cr = 6; cr < 300; cr += 22) ctx.fillRect(cr, 128, 12, 14);
    } else if (th === 'market') {
      ctx.fillRect(16, 104, 54, 70); ctx.beginPath(); ctx.moveTo(10, 104); ctx.lineTo(43, 72); ctx.lineTo(76, 104); ctx.closePath(); ctx.fill();
      ctx.fillRect(220, 96, 62, 78); ctx.beginPath(); ctx.moveTo(214, 96); ctx.lineTo(251, 64); ctx.lineTo(288, 96); ctx.closePath(); ctx.fill();
      for (var wn = 0; wn < 3; wn++) { ctx.fillStyle = 'rgba(255,190,100,0.55)'; ctx.fillRect(28 + wn * 16, 118, 7, 10); ctx.fillRect(232 + wn * 17, 112, 7, 10); ctx.fillStyle = th === 'castle' ? 'rgba(20,7,11,0.75)' : 'rgba(16,12,34,0.62)'; }
      ctx.fillStyle = 'rgba(16,12,34,0.55)'; ctx.fillRect(0, 150, 300, 26);
    } else {
      ctx.fillRect(12, 110, 58, 64); ctx.beginPath(); ctx.moveTo(6, 110); ctx.lineTo(41, 80); ctx.lineTo(76, 110); ctx.closePath(); ctx.fill();
      ctx.fillRect(232, 100, 52, 74); ctx.beginPath(); ctx.moveTo(226, 100); ctx.lineTo(258, 70); ctx.lineTo(290, 100); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,100,0.5)';
      ctx.fillRect(28, 124, 7, 10); ctx.fillRect(48, 128, 7, 10); ctx.fillRect(246, 116, 7, 10); ctx.fillRect(264, 120, 7, 10);
      ctx.fillStyle = 'rgba(14,14,32,0.55)'; ctx.fillRect(0, 152, 300, 24);
    }
    // névoa
    var fg = ctx.createLinearGradient(0, 120, 0, 190);
    fg.addColorStop(0, 'rgba(180,170,220,0)'); fg.addColorStop(1, 'rgba(180,170,220,0.16)');
    ctx.fillStyle = fg; ctx.fillRect(0, 120, 300, 70);

    // chão
    var fg2 = ctx.createLinearGradient(0, 168, 0, 200);
    if (th === 'castle') { fg2.addColorStop(0, '#5d444d'); fg2.addColorStop(0.3, '#35232c'); fg2.addColorStop(1, '#190e14'); }
    else if (th === 'market') { fg2.addColorStop(0, '#6f587c'); fg2.addColorStop(0.3, '#3e2f4d'); fg2.addColorStop(1, '#1d1429'); }
    else { fg2.addColorStop(0, '#5d6a8c'); fg2.addColorStop(0.3, '#2c3450'); fg2.addColorStop(1, '#131a2d'); }
    ctx.fillStyle = fg2; ctx.fillRect(0, 168, 300, 34);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(0, 168, 300, 2);
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1.2;
    for (var gx = 12; gx < 300; gx += 26) { ctx.beginPath(); ctx.moveTo(gx, 170); ctx.lineTo(gx + 4, 200); ctx.stroke(); }
    for (var gy = 180; gy < 200; gy += 10) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(300, gy); ctx.stroke(); }

    // entidade
    var k = Math.min(kx, ky), time = 1.7;
    var e = {
      type: id, x: cfg.x, y: cfg.y, w: cfg.w, h: cfg.h, facing: 1, animT: cfg.a,
      vx: id === 'duende' || id === 'capanga' ? 30 : 0, vy: 0, onGround: true, floorY: cfg.floorY || 0,
      airT: cfg.airT || 0, state: 'idle', phase: 1, enraged: false, spawnX: 42, howlT: 0,
      windupT: cfg.windupT || 0, attackT: 0, hurtT: 0, attackT2: 0, dead: false, deadTimer: 0
    };
    if (id === 'gargula') e.state = 'windup';
    if (id === 'bruxa') { e.windupT = 0; e.floorY = 0; }
    if (id === 'cavaleiro') { e.phase = 2; e.enraged = true; e.state = 'idle'; e.animT = 0.4; }

    ctx.setTransform(k, 0, 0, k, W / 2, H * 0.845);
    // brilho no chão sob a criatura
    glow(ctx, 0, 0, 70, th === 'castle' ? '255,120,70' : '190,180,255', 0.16);
    if (cfg.boss === 'caoNegro') drawCaoNegro(ctx, e, time);
    else if (cfg.boss === 'lobisomem') drawLobisomem(ctx, e, time);
    else if (cfg.boss === 'cavaleiro') drawCavaleiro(ctx, e, time);
    else drawEnemy(ctx, e, time);

    // moldura interna / vinheta
    ctx.setTransform(kx, 0, 0, ky, 0, 0);
    var vg = ctx.createRadialGradient(150, 96, 60, 150, 100, 190);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,3,10,0.5)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, 300, 200);
    ctx.restore();
  }

  /* ======================================================================
     EXPORTAÇÃO
     ====================================================================== */
  window.RArt = {
    drawBackground: drawBackground,
    drawForeground: drawForeground,
    drawProp: drawProp,
    drawPlatform: drawPlatform,
    drawHazard: drawHazard,
    drawCheckpoint: drawCheckpoint,
    drawGate: drawGate,
    drawCoin: drawCoin,
    drawPotion: drawPotion,
    drawPlayer: drawPlayer,
    drawEnemy: drawEnemy,
    drawBoss: drawBoss,
    drawProjectile: drawProjectile,
    drawBestiary: drawBestiary,
    _util: { rr: rr, ell: ell, circ: circ, line: line, poly: poly, glow: glow, clamp: clamp, lerp: lerp, hash: hash, withAlpha: withAlpha }
  };
})();
