/* ==========================================================================
   Fases, inimigos, chefas e textos — RENEGADO
   ========================================================================== */
(function () {
  'use strict';

  /* ---------------------------------------------------------------------
     FASE 1 — BECO DO ENFORCADO
     --------------------------------------------------------------------- */
  var level1 = (function () {
    var P = [], coins = [], potions = [], cid = 0, pid = 0;
    function G(x, w) { P.push({ type: 'street', x: x, y: 470, w: w, h: 70 }); }
    function wood(x, y, w, o) { var p = { type: 'wood', x: x, y: y, w: w, h: 16, oneWay: true }; if (o) for (var k in o) p[k] = o[k]; P.push(p); }
    function awning(x, y, w, style) { wood(x, y, w, { type: 'awning', style: style }); }
    function crate(x, floorY) { P.push({ type: 'crate', x: x, y: floorY - 44, w: 44, h: 44 }); }
    function addCoins(arr) { arr.forEach(function (p) { coins.push({ id: 'c' + (cid++), x: p[0], y: p[1] }); }); }
    function row(x, y, n, gap) { gap = gap || 30; var a = []; for (var i = 0; i < n; i++) a.push([x + i * gap, y]); return a; }
    function potion(x, y) { potions.push({ id: 'p' + (pid++), x: x, y: y }); }

    G(0, 1340);
    G(1450, 1110);
    G(2700, 1820);

    // beco inicial
    crate(500, 470); crate(544, 470); crate(522, 426);
    awning(680, 378, 158, 'amber');
    wood(744, 284, 118);
    awning(930, 392, 140, 'red');
    wood(1180, 356, 130);
    // trecho depois do primeiro bueiro
    awning(1720, 382, 150, 'teal');
    wood(1940, 312, 130);
    awning(2150, 382, 150, 'amber');
    wood(2330, 386, 130);
    wood(2470, 314, 126);
    wood(2648, 372, 104);
    // reta final antes da arena
    awning(2860, 382, 150, 'red');
    wood(3030, 302, 130);

    addCoins(row(246, 432, 4));
    addCoins([[522, 348], [588, 400], [588, 348]]);
    addCoins(row(710, 342, 3, 40));
    addCoins([[766, 248], [838, 248], [872, 248]]);
    potion(804, 250);
    addCoins(row(960, 356, 3, 40));
    addCoins(row(1208, 320, 3, 34));
    addCoins([[1372, 322], [1395, 294], [1418, 294], [1441, 322]]);
    addCoins([[1590, 432], [1620, 432]]);
    addCoins(row(1750, 346, 3, 40));
    addCoins([[1966, 272], [1998, 272], [2030, 272]]);
    addCoins(row(2180, 346, 3, 40));
    addCoins(row(2360, 350, 3, 40));
    addCoins(row(2500, 278, 3, 34));
    addCoins([[2588, 322], [2614, 292], [2640, 266]]);
    addCoins(row(2672, 336, 2, 30));
    addCoins(row(2890, 346, 3, 40));
    addCoins(row(3060, 266, 3, 34));
    addCoins([[3270, 432], [3300, 432]]);
    potion(3420, 442);

    return {
      id: 1, roman: 'I', theme: 'street', music: 'street',
      name: 'Beco do Enforcado', subtitle: 'Rua do Carcereiro',
      tagline: 'Onde a Coroa enforca, a rua aprende a morder.',
      width: 4520, parTime: 175,
      spawn: { x: 90, floorY: 470 },
      platforms: P, coins: coins, potions: potions,
      hazards: [],
      checkpoints: [{ x: 1540, floorY: 470 }, { x: 3330, floorY: 470 }],
      signs: [
        { x: 70, range: 330, html: '<kbd>A</kbd> <kbd>D</kbd> ou <kbd>←</kbd> <kbd>→</kbd> para andar pela rua.' },
        { x: 390, range: 360, html: '<kbd>Espaço</kbd> para pular. Pule de novo no ar para o <b>salto duplo</b>.' },
        { x: 790, range: 390, html: '<kbd>J</kbd> ou <kbd>X</kbd> para golpear. <kbd>K</kbd> ou <kbd>C</kbd> para esquivar sem tomar dano.' },
        { x: 1240, range: 260, html: 'Cuidado com os bueiros abertos: cair custa vida e devolve você ao último lampião.' },
        { x: 1700, range: 420, html: 'Cada golpe enche a <b>FÚRIA</b>. Com a barra cheia, pressione <kbd>L</kbd> para o Golpe do Renegado.' },
        { x: 2690, range: 330, html: 'Lampiões acesos guardam sua alma. Você renasce no último que tocou.' },
        { x: 3240, range: 290, html: 'Algo rosna atrás do portão. Respire fundo, renegado.' }
      ],
      enemies: [
        { type: 'rat', x: 980, floorY: 470, patrolMin: 900, patrolMax: 1080 },
        { type: 'crow', cx: 1125, cy: 292, rangeX: 105, rangeY: 48 },
        { type: 'capanga', x: 1640, floorY: 470, patrolMin: 1580, patrolMax: 1850 },
        { type: 'rat', x: 2070, floorY: 470, patrolMin: 2000, patrolMax: 2120 },
        { type: 'crow', cx: 2225, cy: 255, rangeX: 110, rangeY: 42 },
        { type: 'capanga', x: 2360, floorY: 470, patrolMin: 2290, patrolMax: 2500 },
        { type: 'rat', x: 2785, floorY: 470, patrolMin: 2730, patrolMax: 2860 },
        { type: 'crow', cx: 2945, cy: 255, rangeX: 100, rangeY: 45 },
        { type: 'capanga', x: 3120, floorY: 470, patrolMin: 3060, patrolMax: 3260 }
      ],
      props: [
        { type: 'deadTree', x: 360, y: 470, scale: 1 },
        { type: 'lantern', x: 130, y: 470 },
        { type: 'lantern', x: 610, y: 470 },
        { type: 'stall', x: 680, y: 470, w: 158, variant: 'amber' },
        { type: 'stall', x: 930, y: 470, w: 140, variant: 'red' },
        { type: 'gallows', x: 1080, y: 470 },
        { type: 'cart', x: 1235, y: 470, variant: 'hay' },
        { type: 'stall', x: 1720, y: 470, w: 150, variant: 'teal' },
        { type: 'stall', x: 2150, y: 470, w: 150, variant: 'amber' },
        { type: 'lantern', x: 2070, y: 470 },
        { type: 'stall', x: 2860, y: 470, w: 150, variant: 'red' },
        { type: 'lantern', x: 2770, y: 470 },
        { type: 'lantern', x: 3470, y: 470 }
      ],
      boss: {
        type: 'caoNegro', triggerX: 3635, arenaX: 3560, arenaRight: 4520, floorY: 470,
        kicker: 'Lenda urbana', name: 'CÃO NEGRO', title: 'Alfa da Rua do Carcereiro',
        barName: 'CÃO NEGRO — ALFA DA RUA', hp: 170
      },
      clearLore: 'O Cão Negro vira fumaça. No portal queimado a fogo, você encontra o brasão do Cavaleiro do Rei. A Feira das Almas ainda range ao norte — e o rastro do aço real segue para lá.',
      clearTitle: 'O beco está limpo. Por enquanto.',
      nextHint: 'A Feira das Almas espera.'
    };
  })();

  /* ---------------------------------------------------------------------
     FASE 2 — FEIRA DAS ALMAS
     --------------------------------------------------------------------- */
  var level2 = (function () {
    var P = [], coins = [], potions = [], cid = 0, pid = 0;
    function G(x, w) { P.push({ type: 'street', x: x, y: 470, w: w, h: 70 }); }
    function wood(x, y, w, o) { var p = { type: 'wood', x: x, y: y, w: w, h: 16, oneWay: true }; if (o) for (var k in o) p[k] = o[k]; P.push(p); }
    function awning(x, y, w, style) { wood(x, y, w, { type: 'awning', style: style }); }
    function crate(x, floorY) { P.push({ type: 'crate', x: x, y: floorY - 44, w: 44, h: 44 }); }
    function barrel(x, floorY) { P.push({ type: 'barrel', x: x, y: floorY - 50, w: 34, h: 50 }); }
    function addCoins(arr) { arr.forEach(function (p) { coins.push({ id: 'c' + (cid++), x: p[0], y: p[1] }); }); }
    function row(x, y, n, gap) { gap = gap || 30; var a = []; for (var i = 0; i < n; i++) a.push([x + i * gap, y]); return a; }
    function potion(x, y) { potions.push({ id: 'p' + (pid++), x: x, y: y }); }

    G(0, 1040);
    G(1160, 1160);
    G(2460, 1340);
    G(3800, 960);

    // entrada da feira
    crate(360, 470); crate(406, 470); barrel(454, 470);
    awning(620, 376, 170, 'purple');
    wood(840, 300, 130);
    wood(1068, 360, 120);
    // corredor das barracas
    awning(1400, 384, 160, 'green');
    wood(1610, 318, 130);
    awning(1810, 384, 160, 'red');
    crate(2000, 470); crate(2044, 470); crate(2022, 426);
    wood(2110, 340, 120);
    wood(2240, 390, 110);
    wood(2390, 350, 120);
    // travessia dos fogos
    awning(2640, 380, 160, 'amber');
    wood(2860, 306, 140);
    awning(3060, 376, 160, 'teal');
    crate(3460, 470);
    // arena 3800..4760 (piso reto)

    addCoins(row(170, 432, 3, 34));
    addCoins([[382, 396], [428, 396], [471, 392]]);
    addCoins(row(650, 340, 3, 40));
    addCoins(row(870, 264, 3, 34));
    addCoins(row(1092, 324, 3, 34));
    addCoins([[1280, 432], [1310, 432]]);
    addCoins(row(1430, 344, 3, 40));
    addCoins([[1638, 280], [1672, 280]]);
    potion(1704, 282);
    addCoins(row(1840, 344, 3, 40));
    addCoins([[2022, 350], [2078, 398]]);
    addCoins(row(2140, 304, 3, 34));
    addCoins([[2264, 352], [2294, 352]]);
    addCoins(row(2416, 312, 3, 28));
    addCoins([[2540, 432], [2570, 432]]);
    addCoins(row(2670, 342, 3, 40));
    addCoins(row(2892, 270, 3, 34));
    addCoins(row(3090, 338, 3, 40));
    addCoins([[3240, 432], [3268, 432], [3424, 432], [3452, 432]]);
    addCoins([[3660, 432], [3690, 432]]);
    potion(3720, 442);

    return {
      id: 2, roman: 'II', theme: 'market', music: 'market',
      name: 'Feira das Almas', subtitle: 'Largo do Mercado Velho',
      tagline: 'Entre tochas e feitiços, tudo tem preço — até a alma.',
      width: 4760, parTime: 190,
      spawn: { x: 90, floorY: 470 },
      platforms: P, coins: coins, potions: potions,
      hazards: [
        { x: 3010, y: 438, w: 44, h: 32, type: 'fire', dmg: 1 },
        { x: 3340, y: 438, w: 44, h: 32, type: 'fire', dmg: 1 }
      ],
      checkpoints: [{ x: 1240, floorY: 470 }, { x: 3600, floorY: 470 }],
      signs: [
        { x: 80, range: 360, html: 'A Feira das Almas abre quando a coroa adormece. Bruxas e duendes não gostam de visita.' },
        { x: 1180, range: 330, html: 'As <b>bruxas</b> disparam labaredas verdes. Corte-as no ar com o seu golpe ou desvie.' },
        { x: 2420, range: 300, html: 'Brasas malditas queimam quem passa. Pule por cima — ou use uma barraca como ponte.' },
        { x: 3520, range: 300, html: 'A praça inteira está uivando. O Lobisomem sente o cheiro do seu sangue.' }
      ],
      enemies: [
        { type: 'duende', x: 760, floorY: 470, patrolMin: 700, patrolMax: 900 },
        { type: 'bruxa', x: 1280, floorY: 470, patrolMin: 1245, patrolMax: 1350 },
        { type: 'duende', x: 1560, floorY: 470, patrolMin: 1480, patrolMax: 1690 },
        { type: 'bruxa', x: 1840, floorY: 384, patrolMin: 1820, patrolMax: 1950 },
        { type: 'duende', x: 2180, floorY: 470, patrolMin: 2125, patrolMax: 2295 },
        { type: 'gargula', cx: 2560, cy: 245, rangeX: 130, rangeY: 46 },
        { type: 'bruxa', x: 2700, floorY: 470, patrolMin: 2665, patrolMax: 2800 },
        { type: 'duende', x: 2890, floorY: 306, patrolMin: 2868, patrolMax: 2975 },
        { type: 'gargula', cx: 3130, cy: 232, rangeX: 120, rangeY: 46 },
        { type: 'bruxa', x: 3225, floorY: 470, patrolMin: 3175, patrolMax: 3315 },
        { type: 'duende', x: 3500, floorY: 470, patrolMin: 3440, patrolMax: 3555 }
      ],
      props: [
        { type: 'lantern', x: 150, y: 470 },
        { type: 'stall', x: 620, y: 470, w: 170, variant: 'purple' },
        { type: 'lantern', x: 566, y: 470 },
        { type: 'fountain', x: 905, y: 470 },
        { type: 'lantern', x: 1350, y: 470 },
        { type: 'stall', x: 1400, y: 470, w: 160, variant: 'green' },
        { type: 'lantern', x: 1780, y: 470 },
        { type: 'stall', x: 1810, y: 470, w: 160, variant: 'red' },
        { type: 'cart', x: 2500, y: 470, variant: 'pumpkin' },
        { type: 'stall', x: 2640, y: 470, w: 160, variant: 'amber' },
        { type: 'lantern', x: 2830, y: 470 },
        { type: 'stall', x: 3060, y: 470, w: 160, variant: 'teal' },
        { type: 'stall', x: 3540, y: 470, w: 0, variant: 'hidden' },
        { type: 'lantern', x: 3685, y: 470 }
      ],
      boss: {
        type: 'lobisomem', triggerX: 3875, arenaX: 3800, arenaRight: 4760, floorY: 470,
        kicker: 'Lenda urbana', name: 'LOBISOMEM', title: 'A Maldição da Praça Velha',
        barName: 'LOBISOMEM — A MALDIÇÃO DA PRAÇA', hp: 230
      },
      clearLore: 'O Lobisomem cai de joelhos e volta a ser pó e prata. Nos muros do castelo, os sinos chamam pelo campeão do Rei. Só falta uma porta — e ela está aberta.',
      clearTitle: 'A praça silencia. O castelo chama.',
      nextHint: 'A Muralha do Rei se ergue adiante.'
    };
  })();

  /* ---------------------------------------------------------------------
     FASE 3 — MURALHA DO REI
     --------------------------------------------------------------------- */
  var level3 = (function () {
    var P = [], coins = [], potions = [], cid = 0, pid = 0;
    function G(x, w) { P.push({ type: 'street', x: x, y: 470, w: w, h: 70 }); }
    function wood(x, y, w, o) { var p = { type: 'wood', x: x, y: y, w: w, h: 16, oneWay: true }; if (o) for (var k in o) p[k] = o[k]; P.push(p); }
    function stone(x, y, w) { wood(x, y, w, { type: 'stone', h: 24, style: 'castle' }); }
    function crate(x, floorY) { P.push({ type: 'crate', x: x, y: floorY - 44, w: 44, h: 44 }); }
    function addCoins(arr) { arr.forEach(function (p) { coins.push({ id: 'c' + (cid++), x: p[0], y: p[1] }); }); }
    function row(x, y, n, gap) { gap = gap || 30; var a = []; for (var i = 0; i < n; i++) a.push([x + i * gap, y]); return a; }
    function potion(x, y) { potions.push({ id: 'p' + (pid++), x: x, y: y }); }

    G(0, 1100);
    G(1240, 1100);
    G(2500, 1120);
    G(3770, 1310);

    // pátio externo
    stone(260, 382, 140);
    crate(520, 470); crate(564, 470); crate(542, 426);
    stone(760, 386, 150);
    wood(940, 318, 120);
    wood(1120, 350, 120);
    // corredor das forcas
    stone(1520, 380, 150);
    wood(1740, 312, 130);
    stone(1940, 380, 150);
    wood(2130, 330, 130);
    wood(2290, 378, 120);
    wood(2460, 330, 120);
    // muralha
    stone(2790, 378, 150);
    wood(2990, 300, 130);
    stone(3180, 378, 150);
    wood(3360, 310, 120);
    wood(3610, 368, 110);
    // arena 4120..5080

    addCoins(row(160, 432, 3, 32));
    addCoins([[542, 352], [586, 396]]);
    addCoins(row(290, 344, 3, 40));
    addCoins(row(790, 348, 3, 40));
    addCoins(row(968, 282, 3, 32));
    addCoins(row(1144, 314, 3, 32));
    addCoins([[1270, 432], [1298, 432]]);
    addCoins(row(1550, 342, 3, 40));
    addCoins([[1768, 276], [1800, 276], [1832, 276]]);
    potion(1854, 278);
    addCoins(row(1970, 344, 3, 40));
    addCoins(row(2158, 294, 3, 32));
    addCoins(row(2316, 342, 3, 28));
    addCoins(row(2484, 294, 3, 28));
    addCoins([[2640, 432], [2665, 432]]);
    addCoins(row(2820, 342, 3, 40));
    addCoins(row(3014, 264, 3, 32));
    potion(3112, 264);
    addCoins(row(3210, 342, 3, 40));
    addCoins(row(3388, 274, 3, 32));
    addCoins(row(3634, 332, 3, 28));
    addCoins([[3800, 432], [3830, 432], [3860, 432]]);
    potion(3978, 442);

    return {
      id: 3, roman: 'III', theme: 'castle', music: 'siege',
      name: 'Muralha do Rei', subtitle: 'Pátio da Coroa',
      tagline: 'Atrás do portão: o aço do Rei e o fim da linha.',
      width: 5080, parTime: 215,
      spawn: { x: 90, floorY: 470 },
      platforms: P, coins: coins, potions: potions,
      hazards: [
        { x: 1450, y: 438, w: 44, h: 32, type: 'fire', dmg: 1 },
        { x: 2700, y: 438, w: 44, h: 32, type: 'fire', dmg: 1 },
        { x: 4030, y: 438, w: 44, h: 32, type: 'fire', dmg: 1 }
      ],
      checkpoints: [{ x: 1320, floorY: 470 }, { x: 2600, floorY: 470 }, { x: 3940, floorY: 470 }],
      signs: [
        { x: 80, range: 360, html: 'A Muralha do Rei. Alabardeiros seguram o pátio; besteiros vigiam as passarelas.' },
        { x: 1190, range: 300, html: 'O <b>Espectro da Forca</b> persegue sem cansar. Ele atravessa paredes — mas não o seu aço.' },
        { x: 2520, range: 290, html: 'Besteiros acendem uma luz vermelha antes de atirar. Esquive na hora certa.' },
        { x: 3840, range: 320, html: 'O Cavaleiro do Rei espera no pátio. Três fases, uma coroa, nenhuma piedade.' }
      ],
      enemies: [
        { type: 'alabardeiro', x: 800, floorY: 470, patrolMin: 760, patrolMax: 920 },
        { type: 'besteiro', x: 1570, floorY: 380, patrolMin: 1540, patrolMax: 1650 },
        { type: 'espectro', cx: 1830, cy: 250, rangeX: 120, rangeY: 44 },
        { type: 'alabardeiro', x: 1990, floorY: 470, patrolMin: 1950, patrolMax: 2120 },
        { type: 'espectro', cx: 2950, cy: 230, rangeX: 120, rangeY: 46 },
        { type: 'alabardeiro', x: 3280, floorY: 470, patrolMin: 3220, patrolMax: 3430 },
        { type: 'besteiro', x: 3390, floorY: 310, patrolMin: 3378, patrolMax: 3448 },
        { type: 'espectro', cx: 3715, cy: 230, rangeX: 88, rangeY: 40 }
      ],
      props: [
        { type: 'lantern', x: 120, y: 470 },
        { type: 'statue', x: 190, y: 470, variant: 'king' },
        { type: 'brazier', x: 600, y: 470 },
        { type: 'gallows', x: 1000, y: 470 },
        { type: 'brazier', x: 1410, y: 470 },
        { type: 'statue', x: 1930, y: 470, variant: 'king' },
        { type: 'lantern', x: 2240, y: 470 },
        { type: 'brazier', x: 2640, y: 470 },
        { type: 'lantern', x: 3520, y: 470 },
        { type: 'statue', x: 3885, y: 470, variant: 'king' }
      ],
      boss: {
        type: 'cavaleiro', triggerX: 4195, arenaX: 4120, arenaRight: 5080, floorY: 470,
        kicker: 'Chefe final', name: 'CAVALEIRO DO REI', title: 'Sir Aldric, o Campeão da Coroa',
        barName: 'CAVALEIRO DO REI — CAMPEÃO DA COROA', hp: 380
      },
      clearLore: 'O elmo rachado rola pelo calçamento. Pela primeira vez em cem anos, a rua medieval é de quem nela anda. A Coroa ainda existe — mas já não tem uma lâmina para chamar de sua.',
      clearTitle: 'A Coroa perdeu sua lâmina.',
      nextHint: 'Resta saber o que nasce depois da queda.'
    };
  })();

  window.RLevels = [level1, level2, level3];

  /* ---------------------------------------------------------------------
     HISTÓRIA
     --------------------------------------------------------------------- */
  window.RStory = {
    prologueTitle: 'A Coroa condenou você à forca.',
    prologue: [
      'Você era o melhor escudeiro do reino. Depois, descobriu o que o Rei fazia com as lendas que jurou enterrar — e virou um problema para a Coroa.',
      'Na noite da sua execução, os sinos tocaram sozinhos. O Cão Negro, o Lobisomem, os duendes e as bruxas subiram do bueiro. A cidade virou um beco sem lei.',
      'A forca ficou vazia. A rua, não. Agora, com uma espada lascada e um manto vermelho, você vai abrir caminho até o Cavaleiro do Rei — e cobrar a conta.'
    ],
    controls: 'A D / ← →  mover  ·  Espaço  pular (duplo)  ·  J / X  golpear  ·  K / C  esquivar  ·  L  fúria  ·  Esc  pausar',
    endingTitle: 'A Coroa Caiu',
    ending: [
      'O Cavaleiro do Rei tombou no pátio. O elmo rachado rola pelo calçamento e, pela primeira vez em cem anos, a rua medieval é de quem nela anda.',
      'A Coroa ainda existe, trancada atrás de mil portas. Mas sem sua lâmina, sem seus cães e sem suas lendas, é só um velho de coroa torta.',
      'Você pendura a espada na taverna da esquina. Naquela noite, os lampiões da rua acendem sozinhos — e as crianças juram ter visto um manto vermelho sumindo na névoa.'
    ]
  };

  /* ---------------------------------------------------------------------
     BESTIÁRIO
     --------------------------------------------------------------------- */
  window.RBestiary = [
    { id: 'rato', name: 'Rato de Esgoto', tag: 'Praga', cls: '', text: 'Dizem que nasceram das covas dos enforcados. Andam em bando, roubam moedas e avançam aos saltos quando sentem sangue.' },
    { id: 'corvo', name: 'Corvo da Forca', tag: 'Praga', cls: '', text: 'Ave que a Coroa alimentou nos cadafalsos. Agora escolhe suas próprias vítimas: mergulha quando a sombra do viajante cruza a rua.' },
    { id: 'capanga', name: 'Capanga do Rei', tag: 'Coroa', cls: '', text: 'Carne de aluguel com uma clava e nenhuma pergunta. Fecha alas, cobra pedágio e delata renegados por uma moeda de prata.' },
    { id: 'caoNegro', name: 'Cão Negro', tag: 'Mini-chefe', cls: 'tag-mini', text: 'A lenda diz que ele aparece à meia-noite nas ruas onde alguém foi injustiçado. Olhos vermelhos, pelo de fumaça e um latido que apaga lanternas.' },
    { id: 'duende', name: 'Duende do Beco', tag: 'Lenda', cls: 'tag-boss', text: 'Pequeno, verde e vingativo. Sela contratos com moedas furtadas e ataca quem esquece de pagar. Salta como se tivesse molas nos calcanhares.' },
    { id: 'bruxa', name: 'Bruxa da Praça', tag: 'Lenda', cls: 'tag-boss', text: 'Vende ervas de dia e maldições de noite. Suas labaredas verdes podem ser cortadas no ar — se você tiver reflexos.' },
    { id: 'gargula', name: 'Gárgula', tag: 'Lenda', cls: 'tag-boss', text: 'Pedra que acorda quando a cidade dorme. Durante séculos foram só estátuas; agora rasgam a névoa em investidas.' },
    { id: 'lobisomem', name: 'Lobisomem da Praça Velha', tag: 'Mini-chefe', cls: 'tag-mini', text: 'Amaldiçoado por beber de uma fonte envenenada, assola a feira nas noites de lua cheia. Seus saltos racham o calçamento; seus uivos chamam a fome.' },
    { id: 'alabardeiro', name: 'Alabardeiro Real', tag: 'Coroa', cls: '', text: 'Guarda de elite do portão do castelo. A alabarda tem alcance longo e o aço não perdoa descuidos.' },
    { id: 'besteiro', name: 'Besteiro da Muralha', tag: 'Coroa', cls: '', text: 'Enxerga longe e recarrega devagar. A luz vermelha na besta é o único aviso antes do virote.' },
    { id: 'espectro', name: 'Espectro da Forca', tag: 'Lenda', cls: 'tag-boss', text: 'A alma de um condenado que não aceitou a sentença. Flutua atrás de você sem pressa, porque sapato nenhum cansa um morto.' },
    { id: 'cavaleiro', name: 'Cavaleiro do Rei', tag: 'Chefe final', cls: 'tag-boss', text: 'Sir Aldric, o Campeão da Coroa. Venceu cem torneios, enforcou mil renegados e nunca tirou o elmo. Enquanto ele respirar, a rua não é de ninguém.' }
  ];
})();
