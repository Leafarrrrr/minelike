/* Minelike - illustrated full-screen menus. */
(function (ML) {
  'use strict';
  const UI = ML.ui, FX = ML.fx, SFX = ML.sfx, $ = UI.$;
  const img = id => `<img src="art/${id}.webp" alt="" draggable="false">`;
  const back = '<button class="back-key" data-act="close" aria-label="Back"><span class="arrow"></span></button>';
  const go = (act, text) => `<button class="key primary" data-act="${act}">${text}<span class="arrow"></span></button>`;
  function scene(name, heading, html, onClose) {
    const m = UI.modal(`<div class="scene ${name}">${html}</div>`,
      { cls: 'full-page story', dismiss: name !== 'report', onClose });
    m.setAttribute('aria-label', heading);
    return $('.scene', m);
  }
  function sparkle(el) {
    if (FX.calm) return;
    const p = FX.centre(el);
    FX.burst(p.x, p.y, ['#ffdb43', '#fffaac', '#ff8f43'], 16,
      { speed: 180, life: .46, shape: 'spark', size: 6 });
  }

  UI.chooseMap = function (replace, onClose) {
    SFX.whoosh();
    const maps = ML.MAPS;
    let index = maps.indexOf(ML.mapFor(UI.P.lastMap || 'gold'));
    const m = scene('atlas', 'Choose a Map', `
      <header>${back}<h2>Choose a Map</h2>${img('compass')}</header>
      <div class="atlas-hint">Each map changes your starting bag.</div>
      <div class="carousel">
        <div class="lands" aria-live="polite"></div>
        <button class="key prev" aria-label="Previous map" data-step="-1">${ML.icon('left')}</button>
        <button class="key next" aria-label="Next map" data-step="1">${ML.icon('right')}</button>
      </div>
      <nav class="pager" aria-label="Maps">${maps.map((map, k) =>
        `<button aria-label="${map.name}" data-index="${k}"></button>`).join('')}</nav>
      <section class="starter"><div>${img('bag')} Starting Bag <span>${ML.CONST.startMines} mines</span></div>
        <div class="loadout"></div></section>
      ${go('start', 'Start Run')}`, onClose);
    const lands = $('.lands', m), start = $('[data-act="start"]', m);
    function paint(step) {
      const selected = maps[index];
      m.style.setProperty('--swipe', step < 0 ? '-1' : '1');
      lands.innerHTML = [-1, 1, 0].map(offset => {
        const map = maps[(index + offset + maps.length) % maps.length];
        return `<article class="land ${offset ? (offset < 0 ? 'before' : 'after') : 'current'} land-${map.id}"
          aria-hidden="${!!offset}">${img('land-' + map.id)}
          <h3>${map.name}</h3><b>${map.title}</b><span>${map.desc}</span><i></i></article>`;
      }).join('');
      UI.$$('.pager button', m).forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
      $('.loadout', m).innerHTML = ML.startingBag(selected).map((id, k) =>
        `<span class="mine-${id}" style="--k:${k}">${img(id === 'gold' ? 'gold' : 'bomb')}</span>`).join('');
      if (step) { SFX.select(index + 1); FX.haptic(9); }
    }
    function move(delta) {
      index = (index + delta + maps.length) % maps.length;
      paint(delta);
    }
    paint(0);
    m.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.step) move(+b.dataset.step);
      if (b.dataset.index != null && +b.dataset.index !== index) move(+b.dataset.index - index);
      if (b === start) {
        const launch = () => { FX.haptic(20); UI.startRun({ map: maps[index].id }); };
        if (!replace) return launch();
        const confirm = UI.modal(`<h2>Replace saved run?</h2><p>Starting ${maps[index].name} will replace your current run.</p>
          <div class="modal-actions"><button class="btn ghost" data-act="close">Cancel</button>
          <button class="btn hot" data-act="replace">Replace run</button></div>`,
        { onClose: () => UI.chooseMap(true, onClose) });
        $('[data-act="replace"]', confirm).onclick = launch;
      }
    });
    m.addEventListener('keydown', e => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault(); move(e.key === 'ArrowRight' ? 1 : -1);
      }
    });
    let down;
    lands.onpointerdown = e => {
      down = { x: e.clientX, y: e.clientY };
      lands.setPointerCapture(e.pointerId);
    };
    lands.onpointercancel = () => { down = null; };
    lands.onpointerup = e => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (Math.abs(dx) > Math.max(28, Math.abs(dy))) move(dx < 0 ? 1 : -1);
      else if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
        const rect = $('.current', lands).getBoundingClientRect();
        if (e.clientX < rect.left || e.clientX > rect.right) move(e.clientX < rect.left ? -1 : 1);
      }
    };
  };

  UI.showRunOver = function () {
    const S = UI.S, r = S.result, failed = r.lost === 'fuses';
    const score = failed ? 0 : r.score, target = r.target;
    const stats = [['flag', 'Fields cleared', S.stats.fields], ['trophy', 'Best detonation', S.stats.best],
      ['bomb', 'Mines set off', S.stats.detonated]];
    const number = n => `<b style="--digits:${ML.fmt(n).length}">${ML.fmt(n)}</b>`;
    const m = scene('report', 'Run over', `
      <h2>${img('lost')}</h2><div class="dizzy">${img('dizzy')}${img('stars')}</div>
      <section class="slip">
        <img class="paws" src="art/paws.webp" alt="">
        <header><b>${ML.mapFor(S.map).name}</b>Ante ${S.ante}${S.endless ? '' : '/' + ML.CONST.antes} &bull; ${ML.BLINDS[S.blind].name}</header>
        <div class="final-score">
          <div>Score${failed ? '<b>&mdash;</b>' : number(score)}</div><div>Target${number(target)}</div>
          <div class="meter"><i style="width:${100 * score / target}%"></i></div>
        </div>
        <strong>${failed ? 'All fuses burnt out' : ML.fmt(target - score) + (target - score === 1 ? ' point' : ' points') + ' short'}</strong>
        <div class="report-lines">${stats.map(([ic, name, n], i) =>
          `<div style="--i:${i}">${img(ic)}${name}${number(n)}</div>`).join('')}</div>
        <button class="seed" aria-label="Copy run seed">Run seed <b></b><span aria-hidden="true"></span></button>
      </section>
      <footer><button class="key plum" data-act="title">Main Menu</button>${go('new', 'New Run')}</footer>`);
    $('.seed b', m).textContent = S.seed;
    if (!failed && !FX.calm) FX.countTo($('.final-score b', m), 0, score, 850);
    $('.seed', m).onclick = async () => {
      try {
        await navigator.clipboard.writeText(S.seed);
        UI.toast('Run seed copied.', 'gold'); SFX.ui();
      } catch (error) { UI.toast('Copy unavailable. Run seed: ' + S.seed); }
    };
    $('[data-act="title"]', m).onclick = () => { UI.S = null; UI.toTitle(); };
    $('[data-act="new"]', m).onclick = () => { UI.S = null; UI.toTitle(); UI.chooseMap(false); };
  };

  UI.openSettings = function (onClose) {
    const s = UI.P.settings;
    const toggle = (key, icon, title, hint) => `<button class="setting" data-key="${key}" aria-pressed="${!!s[key]}">
      ${img(icon)}<span>${title}${hint ? `<small>${hint}</small>` : ''}</span><i></i></button>`;
    const m = scene('workshop', 'Settings', `
      <header>${back}<h2>Settings</h2></header>
      <div class="console">
        <img class="paws" src="art/paws.webp" alt="">
        <h3>Sound &amp; Effects</h3>
        <label for="set-vol">${img('speaker')}Volume <output></output></label>
        <input type="range" min="0" max="1" step="0.05" value="${s.volume}" id="set-vol" aria-label="Volume">
        ${toggle('vibrate', 'phone', 'Vibration')}
        ${toggle('shake', 'shake', 'Screen shake')}
        <h3>Gameplay</h3>
        ${toggle('twoTap', 'shovel', 'Tap twice to dig', 'Avoid accidental digs.')}
        ${toggle('calm', 'moon', 'Calm mode', 'Fewer effects, no shake.')}
        <div class="pace">${img('speed')}Game speed
          <div id="set-speed">${[1, 1.5, 2].map(v => `<button data-v="${v}" aria-pressed="${s.speed === v}">${v}x</button>`).join('')}</div>
        </div>
      </div>
      <button class="reset" data-act="reset">Reset all progress</button>
      <button class="key primary" data-act="close">${ML.icon('check')}Done</button>`, onClose);
    SFX.ui();
    const commit = () => { UI.applySettings(); UI.saveProfile(); };
    const volume = $('#set-vol', m);
    const showVolume = () => {
      const percent = Math.round(s.volume * 100) + '%';
      $('output', m).textContent = percent;
      volume.style.setProperty('--level', percent);
    };
    showVolume();
    volume.oninput = () => { s.volume = +volume.value; showVolume(); commit(); };
    volume.onchange = () => SFX.coin(1);
    m.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b) return;
      const key = b.dataset.key;
      if (key) {
        s[key] = !s[key];
        b.setAttribute('aria-pressed', String(s[key]));
        commit(); SFX.select(s[key] ? 4 : 1); FX.haptic(12);
        if (s[key]) sparkle($('i', b));
      }
      if (b.dataset.v) {
        s.speed = +b.dataset.v;
        UI.$$('button[data-v]', m).forEach(btn => btn.setAttribute('aria-pressed', String(btn === b)));
        commit(); SFX.select(s.speed * 2);
      }
      if (b.dataset.act === 'reset') {
        const dialog = UI.modal(`<h2>Reset all progress?</h2><p>This erases your saved run, records and settings on this device.</p>
          <div class="modal-actions"><button class="btn ghost" data-act="close">Cancel</button>
          <button class="btn hot" data-act="erase">Erase all</button></div>`, { onClose: () => UI.openSettings(onClose) });
        $('[data-act="erase"]', dialog).onclick = UI.resetProgress;
      }
    });
  };
})(window.ML = window.ML || {});
