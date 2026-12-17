/* Minelike - flat icon set (24x24 SVG), drawn to match the classic green-field look. */
(function (ML) {
  'use strict';
  const NUMC = ['#8d6e63', '#1976d2', '#388e3c', '#d32f2f', '#7b1fa2', '#ff8f00', '#0097a7', '#424242', '#a1887f'];
  ML.NUM_COLORS = NUMC;
  const sk = (d, w, extra) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${w || 2.2}" stroke-linecap="round" stroke-linejoin="round"${extra || ''}/>`;
  const bombBody = (fill) => `<circle cx="10.5" cy="14" r="6.6" fill="${fill || 'currentColor'}"/><rect x="12.4" y="6.6" width="4" height="3.4" rx="1" transform="rotate(45 14.4 8.3)" fill="${fill || 'currentColor'}"/><circle cx="8.1" cy="11.7" r="1.7" fill="#fff" opacity=".35"/>`;
  const fuseSpark = `<path d="M16.1 6.7c1-1.6 2.5-2.4 4-2" fill="none" stroke="#d7b36d" stroke-width="1.6" stroke-linecap="round"/><circle cx="20.5" cy="4.5" r="1.7" fill="#ffb300"/><circle cx="20.5" cy="4.5" r=".7" fill="#fff8e1"/>`;
  const numTile = (n) => `<rect x="2" y="2" width="20" height="20" rx="4.5" fill="#e5c29f"/><rect x="2" y="2" width="20" height="20" rx="4.5" fill="none" stroke="#c9a27c" stroke-width="1.2"/>` +
    (n === 0 ? `<path d="M7 15.5c1.4-1.8 2.8-1.8 4.2 0s2.8 1.8 4.2 0" fill="none" stroke="#a1887f" stroke-width="1.6" stroke-linecap="round"/><circle cx="12" cy="9" r="1.4" fill="#a1887f"/>`
      : `<text x="12" y="17.4" text-anchor="middle" font-size="15.5" font-weight="800" font-family="Rubik, system-ui, sans-serif" fill="${NUMC[n]}">${n}</text>`);

  const I = {
    flag: `<rect x="5.5" y="19" width="11" height="2.6" rx="1.3" fill="#6d4c41"/><rect x="9.6" y="3" width="2" height="17" rx="1" fill="#6d4c41"/><path d="M11.4 3.3L20.2 7.7L11.4 12.1Z" fill="#f23607"/>`,
    mine: `<circle cx="12" cy="12" r="6.2" fill="currentColor"/>` + sk('M12 2.6v3.6M12 17.8v3.6M2.6 12h3.6M17.8 12h3.6M5.4 5.4l2.5 2.5M16.1 16.1l2.5 2.5M5.4 18.6l2.5-2.5M16.1 7.9l2.5-2.5', 2.2) + `<circle cx="10" cy="10" r="1.8" fill="#fff" opacity=".6"/>`,
    shovel: sk('M14.8 3.4l5.8 5.8', 2.6) + sk('M17.7 6.3L10.2 13.8', 2.6) + `<rect x="-3.3" y="-4.8" width="6.6" height="9" rx="3.1" transform="translate(7.2 16.8) rotate(45)" fill="currentColor"/>`,
    bomb: bombBody() + fuseSpark,
    fuseOut: bombBody() + `<path d="M16.1 6.7c1-1.6 2.5-2.4 4-2" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".6"/>`,
    coin: `<circle cx="12" cy="12" r="9" fill="#f4c20d"/><circle cx="12" cy="12" r="6.7" fill="none" stroke="#c99a00" stroke-width="1.4"/><text x="12" y="16.3" text-anchor="middle" font-size="11.5" font-weight="800" font-family="Rubik, system-ui, sans-serif" fill="#7a5a00">$</text>`,
    bag: `<path d="M8.6 7.6h6.8l1.3 1.7c3 1.7 4.3 4.9 3.7 7.7-.5 2.4-2.6 4-5.1 4H8.7c-2.5 0-4.6-1.6-5.1-4-.6-2.8.7-6 3.7-7.7z" fill="currentColor"/><path d="M8.7 3.6c1.2.9 2.2.9 3.3.1 1.1.8 2.1.8 3.3-.1l-.9 3.9H9.6z" fill="currentColor"/><rect x="8.1" y="6.7" width="7.8" height="1.9" rx=".95" fill="#000" opacity=".25"/><circle cx="12" cy="14.6" r="3" fill="#000" opacity=".18"/>`,
    menu: `<rect x="4" y="5.5" width="16" height="2.6" rx="1.3" fill="currentColor"/><rect x="4" y="10.7" width="16" height="2.6" rx="1.3" fill="currentColor"/><rect x="4" y="15.9" width="16" height="2.6" rx="1.3" fill="currentColor"/>`,
    help: `<circle cx="12" cy="12" r="9.5" fill="currentColor"/><text x="12" y="16.6" text-anchor="middle" font-size="13" font-weight="800" font-family="Rubik, system-ui, sans-serif" fill="#1d3d12">?</text>`,
    gear: `<circle cx="12" cy="12" r="7.4" fill="none" stroke="currentColor" stroke-width="3.6" stroke-dasharray="3.1 2.7"/><circle cx="12" cy="12" r="5.4" fill="none" stroke="currentColor" stroke-width="2.4"/>`,
    close: sk('M6 6l12 12M18 6L6 18', 2.8),
    left: sk('M14.5 5.5L8 12l6.5 6.5', 2.8),
    right: sk('M9.5 5.5L16 12l-6.5 6.5', 2.8),
    check: sk('M5 12.5l4.5 4.5L19 7.5', 3),
    chain: `<rect x="2.2" y="8.4" width="11.4" height="7.2" rx="3.6" fill="none" stroke="currentColor" stroke-width="2.4" transform="rotate(-35 7.9 12)"/><rect x="10.4" y="8.4" width="11.4" height="7.2" rx="3.6" fill="none" stroke="currentColor" stroke-width="2.4" transform="rotate(-35 16.1 12)"/>`,
    helmet: `<path d="M4 15.6a8 8 0 0 1 16 0z" fill="currentColor"/><rect x="2.4" y="15" width="19.2" height="3.2" rx="1.6" fill="currentColor"/><path d="M12 7.6v7.4" stroke="#000" stroke-opacity=".22" stroke-width="1.6"/><circle cx="12" cy="11" r="1.9" fill="#ffd54f"/>`,
    purse: `<path d="M8 8.4a4 4 0 0 1 8 0" fill="none" stroke="currentColor" stroke-width="2.2"/><rect x="3.4" y="8" width="17.2" height="12.4" rx="3.2" fill="currentColor"/><circle cx="12" cy="13.8" r="2" fill="#f4c20d"/>`,
    corner: sk('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', 2.6) + `<rect x="9" y="9" width="6" height="6" rx="1.4" fill="currentColor" opacity=".45"/>`,
    blank: `<rect x="2" y="6" width="20" height="12.4" rx="2.6" fill="currentColor"/><path d="M5 10h7.5M5 13.6h5" stroke="#000" stroke-opacity=".25" stroke-width="1.6" stroke-linecap="round"/><path d="M14.4 12.6l2 2 3.6-4.2" fill="none" stroke="#2e7d32" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    hourglass: sk('M6 3.2h12M6 20.8h12', 2.4) + `<path d="M7.5 4h9c0 4.2-4.5 5.6-4.5 8 0-2.4-4.5-3.8-4.5-8zM7.5 20h9c0-4.2-4.5-5.6-4.5-8 0 2.4-4.5 3.8-4.5 8z" fill="currentColor"/>`,
    map: `<path d="M3 6.2l6-2.2 6 2.2 6-2.2v13.8l-6 2.2-6-2.2-6 2.2z" fill="currentColor"/><path d="M9 4v13.8M15 6.2V20" stroke="#000" stroke-opacity=".2" stroke-width="1.4"/><path d="M5.4 14.6l3.2-3.2 3.2 2.6 4.4-4.8" fill="none" stroke="#f23607" stroke-width="1.7" stroke-dasharray="1.8 1.5" stroke-linecap="round"/><circle cx="17.6" cy="8.4" r="1.6" fill="#f23607"/>`,
    dice: `<rect x="3.4" y="3.4" width="17.2" height="17.2" rx="4.2" fill="currentColor"/><g fill="#1d3d12"><circle cx="8" cy="8" r="1.7"/><circle cx="16" cy="8" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="8" cy="16" r="1.7"/><circle cx="16" cy="16" r="1.7"/></g>`,
    cards: `<rect x="3.2" y="5" width="10.6" height="15" rx="2.2" transform="rotate(-13 8.5 12.5)" fill="currentColor" opacity=".55"/><rect x="9.4" y="4" width="10.6" height="15" rx="2.2" transform="rotate(9 14.7 11.5)" fill="currentColor"/><path d="M15 9l2 2.6-2 2.6-2-2.6z" fill="#d32f2f" transform="rotate(9 15 11.6)"/>`,
    feather: `<path d="M19.6 3.4c-1 7.2-5.6 12.6-13.3 13.5C7.1 9.8 12.1 4.6 19.6 3.4z" fill="currentColor" opacity=".9"/>` + sk('M18.6 4.6C12.8 7.4 8.6 12.4 6.2 17.4L4.4 20.6', 1.8),
    hand: `<circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="4.6" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/>`,
    pick: `<path d="M3.6 8C8 3.4 15.6 3 20.6 6.8c-4.6-1.3-10.2-.4-14 3z" fill="currentColor"/>` + sk('M12.6 6.6L5 20.2', 2.6) + `<circle cx="17.6" cy="17" r="2.6" fill="#f4c20d"/>`,
    gem: `<path d="M7 4h10l4 5.2L12 20.4 3 9.2z" fill="currentColor"/><path d="M3 9.2h18M9.2 4L12 20.4 14.8 4" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.1"/>`,
    clock: `<rect x="10" y="1.6" width="4" height="2.6" rx="1" fill="currentColor"/><circle cx="12" cy="13" r="8.4" fill="currentColor"/><path d="M12 8.4v4.8l3.2 2" fill="none" stroke="#1d3d12" stroke-width="2" stroke-linecap="round"/>`,
    coins: `<ellipse cx="9" cy="18" rx="6" ry="2.4" fill="#b8860b"/><rect x="3" y="13" width="12" height="5" fill="#e0a800"/><ellipse cx="9" cy="13" rx="6" ry="2.4" fill="#ffd54f"/><ellipse cx="15" cy="12" rx="6" ry="2.4" fill="#b8860b"/><rect x="9" y="7" width="12" height="5" fill="#e0a800"/><ellipse cx="15" cy="7" rx="6" ry="2.4" fill="#ffd54f"/>`,
    tally: sk('M6 5v14M10 5v14M14 5v14M18 5v14', 2.2) + sk('M3.4 16.6l17.2-9.2', 2.2),
    squad: bombBody() + fuseSpark + `<circle cx="18" cy="17.4" r="4.6" fill="#2e7d32"/><path d="M15.9 17.5l1.4 1.4 2.7-2.9" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    flame: `<path d="M12 2.4c1 3.6 5.6 5.6 5.6 10.8a5.6 5.6 0 0 1-11.2 0c0-2.7 1.4-4.3 2.9-5.5.2 1.8 1 3 2.2 3.4C11.2 8 11.4 5 12 2.4z" fill="#ff7043"/><path d="M12 12.4c.6 1.8 2.6 2.6 2.6 4.8a2.6 2.6 0 0 1-5.2 0c0-1.4.9-2.4 2.6-4.8z" fill="#ffd54f"/>`,
    echo: `<circle cx="6.6" cy="12" r="2.8" fill="currentColor"/>` + sk('M11 7.4a6.6 6.6 0 0 1 0 9.2M14.6 4.4a10.8 10.8 0 0 1 0 15.2', 2.3),
    nitro: `<path d="M13.6 2L4.8 13.6h6.1L9.4 22 19.2 10h-6.3z" fill="#ffca28"/><path d="M13.6 2L4.8 13.6h6.1L9.4 22 19.2 10h-6.3z" fill="none" stroke="#e65100" stroke-width="1.1" stroke-linejoin="round"/>`,
    shield: `<path d="M12 2.4l8 3v6.1c0 5-3.4 8.6-8 10.1-4.6-1.5-8-5.1-8-10.1V5.4z" fill="currentColor"/><path d="M8.4 12l2.6 2.6 4.6-5" fill="none" stroke="#1d3d12" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    probe: `<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2.6"/>` + sk('M14.6 14.6l5.8 5.8', 3.2),
    sonar: `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".45"/><circle cx="12" cy="12" r="5.4" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".7"/>` + sk('M12 12l6.4-6.4', 2.2) + `<circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="16.4" cy="14.8" r="1.6" fill="#76ff03"/>`,
    dynamite: `<rect x="4" y="9" width="4.4" height="12" rx="1.2" fill="#e53935"/><rect x="9.8" y="8" width="4.4" height="13" rx="1.2" fill="#c62828"/><rect x="15.6" y="9" width="4.4" height="12" rx="1.2" fill="#e53935"/><rect x="3.4" y="13.2" width="17.2" height="2.6" rx="1" fill="#5d4037"/><path d="M12 8c0-2 1-3.5 3-4" fill="none" stroke="#d7b36d" stroke-width="1.5"/><circle cx="15.6" cy="3.9" r="1.6" fill="#ffb300"/>`,
    lock: `<path d="M8 10.6V8a4 4 0 0 1 8 0v2.6" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="5" y="10.4" width="14" height="10.6" rx="2.6" fill="currentColor"/><circle cx="12" cy="15.2" r="1.6" fill="#1d3d12"/>`,
    fog: sk('M4 8.5h11M7 12.5h13M3 16.5h10', 2.4) + sk('M17.4 8.5h2.6M15.4 16.5h4.6', 2.4, ' opacity=".55"'),
    short: bombBody() + `<circle cx="16.4" cy="6.4" r="1.7" fill="#ffb300"/><circle cx="16.4" cy="6.4" r=".7" fill="#fff8e1"/>`,
    deep: sk('M4 6l8 4 8-4M4 11l8 4 8-4M4 16l8 4 8-4', 2.2),
    cracked: `<rect x="3" y="3" width="18" height="18" rx="3.4" fill="currentColor"/><path d="M12.4 3l-2.2 6 3.2 3.2-2.6 4 1.5 4.8" fill="none" stroke="#1d3d12" stroke-width="1.9" stroke-linejoin="round"/>`,
    dud: `<rect x="5.5" y="19" width="11" height="2.6" rx="1.3" fill="currentColor"/><rect x="9.6" y="3" width="2" height="17" rx="1" fill="currentColor"/><path d="M11.4 3.8c3 .5 5.2 2.6 5.6 6.8-1.8-1.4-3.7-1.9-5.6-1.5z" fill="#bdbdbd"/>`,
    silent: `<text x="12" y="18" text-anchor="middle" font-size="17" font-weight="800" font-family="Rubik, system-ui, sans-serif" fill="currentColor">1</text>` + `<path d="M4.4 20L19.6 4" stroke="#ef5350" stroke-width="2.8" stroke-linecap="round"/>`,
    crown: `<path d="M3 8.2l4.6 4L12 5l4.4 7.2L21 8.2l-2 10.8H5z" fill="#f4c20d"/><rect x="5" y="19.2" width="14" height="2.4" rx="1" fill="#c99a00"/>`,
    fuse: bombBody('#455a64') + fuseSpark,
    defuse: bombBody() + `<path d="M14.6 3.4l6.2 6.2M20.8 3.4l-6.2 6.2" stroke="#ef5350" stroke-width="2.4" stroke-linecap="round"/>`,
    det: `<rect x="6.6" y="3.2" width="10.8" height="3" rx="1.5" fill="currentColor"/><rect x="10.8" y="5" width="2.4" height="8" fill="currentColor"/><rect x="3.6" y="11.6" width="16.8" height="9.6" rx="2.4" fill="currentColor"/><path d="M7.6 16.4h8.8" stroke="#000" stroke-opacity=".3" stroke-width="1.8" stroke-linecap="round"/>`,
    star: `<path d="M12 2.8l2.7 5.9 6.4.7-4.8 4.3 1.4 6.3L12 16.8 6.3 20l1.4-6.3-4.8-4.3 6.4-.7z" fill="currentColor"/>`,
    trophy: `<path d="M7 4h10v5a5 5 0 0 1-10 0z" fill="currentColor"/><path d="M7 6H4.2c0 3 1.4 4.6 3.4 4.8M17 6h2.8c0 3-1.4 4.6-3.4 4.8" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="10.8" y="13.6" width="2.4" height="4" fill="currentColor"/><rect x="7.4" y="17.6" width="9.2" height="2.8" rx="1" fill="currentColor"/>`,
    // new tools
    detector: sk('M20.6 3.4L10.4 13.6', 2.4) + `<rect x="14.4" y="6.6" width="5.4" height="3.6" rx="1.1" transform="rotate(-45 17.1 8.4)" fill="currentColor"/><ellipse cx="7.6" cy="17" rx="5.6" ry="3" transform="rotate(-28 7.6 17)" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M15.4 17.2a3.2 3.2 0 0 1 2.2 2.8M17.6 14.4a6 6 0 0 1 3.6 5.2" fill="none" stroke="#76ff03" stroke-width="1.7" stroke-linecap="round"/>`,
    canary: `<path d="M4.4 15.6L1.4 20l5-1.8z" fill="#f9a825"/><ellipse cx="10.6" cy="14.4" rx="7" ry="5.4" fill="#ffd54f"/><circle cx="16.2" cy="8.8" r="4.2" fill="#ffd54f"/><path d="M20 8l3 1.2-3 1.2z" fill="#ff8f00"/><circle cx="17.3" cy="8" r="1.05" fill="#3e2723"/><path d="M5.8 13c2.4 2.8 5.8 3 8.4 1.4-1.4 3.2-6.2 4.2-8.4-1.4z" fill="#f9a825"/><path d="M9.4 19.4v2.2M12.4 19.4v2.2" stroke="#ff8f00" stroke-width="1.5" stroke-linecap="round"/>`,
    // Dynamite Pack charges
    grand: [[2, '#1976d2', 1], [8.8, '#388e3c', 2], [15.6, '#d32f2f', 3]].map(([x, c, n]) => `<rect x="${x}" y="12.6" width="6.4" height="7" rx="1.6" fill="#e5c29f"/><text x="${x + 3.2}" y="18.4" text-anchor="middle" font-size="6.2" font-weight="800" font-family="Rubik, system-ui, sans-serif" fill="${c}">${n}</text>`).join('') + `<path d="M12 1.6l5 5.4h-3v3.8h-4V7H7z" fill="#ffd54f" stroke="#8d5a00" stroke-width=".9" stroke-linejoin="round"/>`,
    nugget: `<path d="M3.4 14.8l3.4-6.6 6.2-2.6 6.4 2.8 1.8 6.6-4.8 4.6H8.2z" fill="#f4c20d"/><path d="M6.8 8.2l3.8 4.6 2.4-7.2M10.6 12.8l-7.2 2M10.6 12.8l5.4 6.8M10.6 12.8l9-1.8" fill="none" stroke="#c99a00" stroke-width="1.1"/><path d="M8 9.8l1.8 1.8" stroke="#fffbd0" stroke-width="1.5" stroke-linecap="round"/>`,
    ticket: `<path d="M2.4 7.2h19.2v3.2a1.8 1.8 0 0 0 0 3.6v3.2H2.4V14a1.8 1.8 0 0 0 0-3.6z" fill="#f4c20d"/><path d="M15.8 7.8v9" stroke="#a77700" stroke-width="1.2" stroke-dasharray="1.4 1.2"/><path d="M8.8 9.2l1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z" fill="#fffbd0"/>`,
    copycat: `<path d="M2.6 11.2V3.4l2.8 2.6h4.4L12.6 3.4v7.8a5 4.6 0 0 1-10 0z" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".6"/><path d="M10 17.6V9.8l2.8 2.6h4.4L20 9.8v7.8a5 4.6 0 0 1-10 0z" fill="currentColor"/><circle cx="13.2" cy="16.2" r="1.05" fill="#2b101c"/><circle cx="16.8" cy="16.2" r="1.05" fill="#2b101c"/>`,
    cavein: `<path d="M2 2h20v3.6l-3 2-2.6-1.6-3 2.4-3.2-1.8-3.2 2L2 5.8z" fill="currentColor" opacity=".55"/><path d="M4.6 12.4l3-1.6 2.6 1.4.4 3-2.8 1.6-2.8-1.4z" fill="currentColor"/><path d="M13.2 14.4l3.4-1.4 3 1.8-.2 3.4-3.6 1.4-2.8-1.8z" fill="currentColor"/><path d="M8.6 19l2.2-.8 1.8 1.2-.4 2.2H9z" fill="currentColor"/>` + sk('M6.4 8.6v1M15.6 10v1.4M11 15.2v1.2', 1.4, ' opacity=".7"'),
    danger: `<path d="M12 2.6l10 17.6H2z" fill="#ffca28" stroke="#3e2723" stroke-width="1.5" stroke-linejoin="round"/><text x="12" y="18.2" text-anchor="middle" font-size="10.5" font-weight="800" font-family="Rubik, system-ui, sans-serif" fill="#3e2723">$</text>`,
  };
  for (let n = 0; n <= 8; n++) I['n' + n] = numTile(n);

  // A mine as it looks when it goes off: its colour square with a dark core, plus a mark so colour isn't the only clue.
  ML.mineSvg = function (type) {
    const M = ML.MINES[type] || ML.MINES.plain, c = M.color, k = M.core;
    let mark = '';
    if (type === 'gold') mark = `<text x="12" y="15.4" text-anchor="middle" font-size="8.5" font-weight="800" font-family="Rubik, system-ui, sans-serif" fill="${c}">$</text>`;
    else if (type === 'glass') mark = `<path d="M12 8.6l1.2 2.2 2.2 1.2-2.2 1.2-1.2 2.2-1.2-2.2-2.2-1.2 2.2-1.2z" fill="#e0fdff"/>`;
    else if (type === 'steel') mark = `<path d="M12 8.6l3 1.7v3.4l-3 1.7-3-1.7v-3.4z" fill="none" stroke="${c}" stroke-width="1.4"/>`;
    else if (type === 'lucky') mark = `<g fill="${c}"><circle cx="10.6" cy="10.6" r="1.4"/><circle cx="13.4" cy="10.6" r="1.4"/><circle cx="10.6" cy="13.4" r="1.4"/><circle cx="13.4" cy="13.4" r="1.4"/></g>`;
    const core = type === 'twin'
      ? `<circle cx="9.2" cy="12" r="4" fill="${k}"/><circle cx="14.8" cy="12" r="4" fill="${k}"/><circle cx="8" cy="10.8" r="1" fill="#fff" opacity=".5"/>`
      : `<circle cx="12" cy="12" r="5.6" fill="${k}"/><circle cx="10.2" cy="10.2" r="1.3" fill="#fff" opacity=".45"/>`;
    return `<svg class="ic mine-ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" rx="5" fill="${c}"/>${core}${mark}</svg>`;
  };
  for (const t of ['plain', 'gold', 'glass', 'steel', 'lucky', 'twin']) I[t] = null;

  ML.icon = function (name, cls) {
    if (I[name] === null) return ML.mineSvg(name).replace('class="ic mine-ic"', `class="ic mine-ic ${cls || ''}"`);
    const body = I[name] || I.star;
    return `<svg class="ic ic-${name} ${cls || ''}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
  };
  ML.FLAG_SVG = `<svg class="flag-ic" viewBox="0 0 24 24" aria-hidden="true">${I.flag}</svg>`;
})(window.ML = window.ML || {});
