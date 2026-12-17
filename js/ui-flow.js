/* Minelike - shared dialogs and the flow between fields. */
(function (ML) {
  'use strict';
  const E = ML.engine, FX = ML.fx, SFX = ML.sfx, UI = ML.ui;
  const $ = UI.$;

  // ---------------------------------------------------------------- modal plumbing
  UI.modal = function (html, opts) {
    opts = opts || {};
    UI.closeModal(true);
    $('#toasts').replaceChildren();
    const back = document.createElement('div');
    back.className = 'modal-back' + (opts.backCls ? ' ' + opts.backCls : '');
    back.innerHTML = `<div class="modal ${opts.cls || ''}" role="dialog" aria-modal="true">${html}</div>`;
    $('#modal-root').appendChild(back);
    const m = back.firstChild;
    $('.screen.on').inert = true;
    m.addEventListener('keydown', e => {
      if (e.key === 'Escape' && opts.dismiss !== false) {
        e.preventDefault();
        UI.closeModal();
      }
    });
    if (opts.dismiss !== false) back.addEventListener('click', (e) => { if (e.target === back) UI.closeModal(); });
    m.addEventListener('click', (e) => { if (e.target.closest('[data-act="close"]')) UI.closeModal(); });
    UI.onModalClose = opts.onClose || null;
    const first = m.querySelector('button:not(:disabled)');
    if (first) first.focus({ preventScroll: true });
    return m;
  };
  UI.closeModal = function (instant) {
    UI.$$('.screen[inert]').forEach(s => { s.inert = false; });
    const backs = document.querySelectorAll('.modal-back');
    backs.forEach(b => {
      if (instant) { b.remove(); return; }
      b.inert = true;
      b.firstChild.classList.add('closing');
      b.style.transition = 'opacity .18s'; b.style.opacity = '0';
      setTimeout(() => b.remove(), 170);
    });
    const cb = UI.onModalClose; UI.onModalClose = null;
    if (cb && !instant) cb();
  };

  // ---------------------------------------------------------------- end of a field
  UI.onFieldDone = function () {
    const S = UI.S;
    if (S.phase === 'won') {
      if (E.isFinalWin(S)) { UI.onRunEnd('won'); UI.showVictory(); }
      else UI.showCashout();
    } else if (S.phase === 'over') { UI.onRunEnd('lost'); UI.showRunOver(); }
  };

  // UI.showCashout (the pay packet) lives in payday.js.

  UI.nextField = function () {
    const S = UI.S;
    if (!E.nextField(S)) return;
    $('#toasts').replaceChildren();
    UI.mode = 'dig'; UI.armedTool = -1;
    UI.forceRebuild();
    UI.clearResult();
    UI.renderAll();
    UI.save();
    SFX.whoosh();
    if (S.field.boss) { setTimeout(() => { SFX.boss(); FX.shake(0.35); FX.haptic(60); }, 200); }
  };

  // The pause menu, bag, joker and tool info, field info, how to play and the victory paper live in plain.js.
})(window.ML = window.ML || {});
