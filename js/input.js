/* ==========================================================================
   Entrada — teclado + controles de toque
   Ações: left, right, down, jump, attack, dash, fury, pause
   ========================================================================== */
(function () {
  'use strict';

  var KEY_ACTIONS = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowDown: 'down', KeyS: 'down',
    Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
    KeyJ: 'attack', KeyX: 'attack',
    KeyK: 'dash', KeyC: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash',
    KeyL: 'fury', KeyF: 'fury',
    Escape: 'pause', KeyP: 'pause'
  };

  var PREVENT_CODES = {};
  Object.keys(KEY_ACTIONS).forEach(function (code) { PREVENT_CODES[code] = true; });

  var sources = {};        // action -> Set of source ids currently holding it
  var heldState = {};      // action -> boolean
  var pressedQueue = {};   // action -> true (consumido pelo jogo)
  var releaseQueue = {};
  var keysDown = {};       // code -> true
  var touchPointers = {};  // pointerId -> { action, el }
  var enabled = true;
  var list = ['left', 'right', 'down', 'jump', 'attack', 'dash', 'fury', 'pause'];

  function init() {
    list.forEach(function (a) {
      sources[a] = {};
      heldState[a] = false;
      pressedQueue[a] = false;
      releaseQueue[a] = false;
    });
  }
  init();

  function recompute(action, sourceId, isDown) {
    var s = sources[action];
    if (isDown) s[sourceId] = true;
    else delete s[sourceId];
    var now = Object.keys(s).length > 0;
    if (now && !heldState[action]) {
      pressedQueue[action] = true;
    } else if (!now && heldState[action]) {
      releaseQueue[action] = true;
    }
    heldState[action] = now;
  }

  function isTypingTarget(target) {
    if (!target) return false;
    var tag = (target.tagName || '').toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || target.isContentEditable;
  }

  window.addEventListener('keydown', function (e) {
    if (!enabled || isTypingTarget(e.target)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var action = KEY_ACTIONS[e.code];
    if (!action) return;
    if (PREVENT_CODES[e.code]) e.preventDefault();
    if (e.repeat || keysDown[e.code]) return;
    keysDown[e.code] = true;
    recompute(action, 'key:' + e.code, true);
  }, { passive: false });

  window.addEventListener('keyup', function (e) {
    var action = KEY_ACTIONS[e.code];
    if (!action) return;
    if (keysDown[e.code]) {
      delete keysDown[e.code];
      recompute(action, 'key:' + e.code, false);
    }
    if (PREVENT_CODES[e.code] && !isTypingTarget(e.target)) e.preventDefault();
  }, { passive: false });

  function releaseAll() {
    list.forEach(function (a) {
      sources[a] = {};
      heldState[a] = false;
      pressedQueue[a] = false;
      releaseQueue[a] = false;
    });
    keysDown = {};
    touchPointers = {};
    document.querySelectorAll('.tbtn.is-down').forEach(function (el) { el.classList.remove('is-down'); });
  }

  window.addEventListener('blur', releaseAll);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) releaseAll();
  });

  /* ---------- Toque ---------- */
  function bindTouchControls(root) {
    if (!root) return;
    var buttons = root.querySelectorAll('[data-action]');
    buttons.forEach(function (btn) {
      var action = btn.getAttribute('data-action');

      btn.addEventListener('pointerdown', function (e) {
        if (!enabled) return;
        e.preventDefault();
        // evita capturar o botão em casos de saída da tela
        try { btn.setPointerCapture(e.pointerId); } catch (err) {}
        touchPointers[e.pointerId] = { action: action, el: btn };
        btn.classList.add('is-down');
        recompute(action, 'ptr:' + e.pointerId, true);
      }, { passive: false });

      function endPointer(e) {
        var info = touchPointers[e.pointerId];
        if (!info) return;
        e.preventDefault();
        delete touchPointers[e.pointerId];
        info.el.classList.remove('is-down');
        recompute(info.action, 'ptr:' + e.pointerId, false);
      }
      btn.addEventListener('pointerup', endPointer, { passive: false });
      btn.addEventListener('pointercancel', endPointer, { passive: false });
      btn.addEventListener('lostpointercapture', endPointer, { passive: false });
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });
  }

  var Input = {
    held: function (action) { return !!heldState[action]; },
    pressed: function (action) {
      if (pressedQueue[action]) { pressedQueue[action] = false; return true; }
      return false;
    },
    peekPressed: function (action) { return !!pressedQueue[action]; },
    released: function (action) {
      if (releaseQueue[action]) { releaseQueue[action] = false; return true; }
      return false;
    },
    // limpa apenas os "pressed" que não foram consumidos no frame
    endFrame: function () {
      list.forEach(function (a) {
        pressedQueue[a] = false;
        releaseQueue[a] = false;
      });
    },
    releaseAll: releaseAll,
    setEnabled: function (v) { enabled = !!v; if (!enabled) releaseAll(); },
    bindTouchControls: bindTouchControls,
    isTouchDevice: (window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && window.matchMedia('(hover: none)').matches))),
    _debug: { sources: sources, keyMap: KEY_ACTIONS }
  };

  window.Input = Input;
})();
