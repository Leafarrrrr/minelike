/* Minelike - game data: rules, mine types, crew (called jokers in the code), bosses and shop goods. No DOM. */
(function (ML) {
  'use strict';

  ML.CONST = {
    digs: 5,            // digs per field (the first dig of a field is free)
    fuses: 3,           // per run
    startMines: 10,     // plain mines in the starting bag
    maxJokers: 5,
    maxTools: 2,
    wrongFlag: 2,       // Mult lost for each wrong flag
    interestPer: 5,     // $1 interest for every $5 held...
    interestMax: 5,     // ...up to $5
    reroll: 3,
    antes: 8,
    maxDensity: 0.26,   // fields grow if your bag would make them denser than this
    startMoney: 4,
  };

  ML.BLINDS = [
    { id: 'small', name: 'Small field', mult: 1, reward: 3 },
    { id: 'big', name: 'Big field', mult: 1.5, reward: 4 },
    { id: 'boss', name: 'Boss field', mult: 2, reward: 5 },
  ];
  // Score to beat on the Small field of each ante (Big x1.5, Boss x2).
  ML.ANTE_BASE = [150, 420, 800, 1500, 2800, 5000, 9000, 16000];
  // Field size (columns x rows) for each ante. Boss fields get one more row.
  ML.SIZES = [[8, 8], [8, 9], [9, 10], [9, 11], [10, 11], [10, 12], [10, 13], [11, 13], [11, 14], [12, 14], [12, 15]];

  // ---------------------------------------------------------------- mines (your bag)
  ML.MINES = {
    plain: { name: 'Mine', short: 'Mine', color: '#db3236', core: '#7c1518', desc: '+1 Mult when it goes off.' },
    gold: { name: 'Gold mine', short: 'Gold', color: '#f4c20d', core: '#a07a00', desc: '+1 Mult and +$3 when it goes off.' },
    glass: { name: 'Glass mine', short: 'Glass', color: '#48e6f1', core: '#0f8f9a', desc: 'x2 Mult when it goes off. 1 in 4 shatters for good.' },
    steel: { name: 'Steel mine', short: 'Steel', color: '#90a4ae', core: '#455a64', desc: '+1 Mult. Digging it up never costs a fuse.' },
    lucky: { name: 'Lucky mine', short: 'Lucky', color: '#1faa59', core: '#0b6030', desc: '+1 Mult. 1 in 3 chance of +5 Mult more, 1 in 8 of +$10.' },
    twin: { name: 'Twin mine', short: 'Twin', color: '#b648f2', core: '#6b1fa0', desc: 'Goes off twice.' },
  };
  ML.MINE_ORDER = ['plain', 'gold', 'glass', 'steel', 'lucky', 'twin'];

  ML.MAPS = [
    { id: 'plain', name: 'Pine Valley', count: 0, title: 'Start with 10 plain mines.', desc: 'Each correct flag adds 1 Mult.' },
    { id: 'gold', name: 'Goldrush Gulch', count: 2, title: 'Start with 2 Gold mines.', desc: 'Each pays $3 when it goes off.' },
    { id: 'glass', name: 'Crystal Peak', count: 2, title: 'Start with 2 Glass mines.', desc: 'Double Mult. 1 in 4 chance to shatter.' },
    { id: 'lucky', name: 'Clover Creek', count: 2, title: 'Start with 2 Lucky mines.', desc: 'Each can pay $10 or add 5 Mult.' },
    { id: 'twin', name: 'Twin Hollows', count: 2, title: 'Start with 2 Twin mines.', desc: 'Each one goes off twice.' },
  ];
  ML.mapFor = id => ML.MAPS.find(map => map.id === id) || ML.MAPS[0];
  ML.startingBag = map => Array.from({ length: ML.CONST.startMines }, (_, i) =>
    i < ML.CONST.startMines - map.count ? 'plain' : map.id);

  // Chips a tile is worth at level 1 (blank tiles score 1). Each level adds the base value again.
  ML.numBase = (n) => n === 0 ? 1 : n;
  ML.NUM_NAMES = ['Blanks', '1s', '2s', '3s', '4s', '5s', '6s', '7s', '8s'];

  // ---------------------------------------------------------------- crew (players see "Crew"; the code keeps the name jokers so saves still load)
  // Hooks the engine calls:
  //   tile(c)  a tile opened: c = { S, F, i, n, edge, chips } -> return new chips (may add to F.bonusMult)
  //   dig(c)   a dig finished: c = { S, F, opened, chips } -> return new chips for that dig
  //   mine(c)  a flagged mine went off: c = { S, F, i, type, touching, nearHigh } -> { mult } | { xmult } | null
  //   end(c)   after the chain: c = { S, F, chips, mult, wrong, allFlagged, digsLeft } -> { chips } | { mult } | { xmult } | null
  //   now(S)   text for the joker's current value (shown on the card)
  ML.JOKERS = {
    chain: {
      name: 'Chain Reaction', rarity: 1, cost: 5, icon: 'chain',
      desc: 'Flagged mines touching another flagged mine give +2 Mult more.',
      mine: (c) => c.touching ? { mult: 2 } : null,
    },
    sapper: {
      name: 'Sapper', rarity: 1, cost: 5, icon: 'helmet',
      desc: '+2 Mult for each flagged mine next to a 3 or higher.',
      mine: (c) => c.nearHigh ? { mult: 2 } : null,
    },
    shovel: {
      name: 'Pocket Shovel', rarity: 1, cost: 5, icon: 'shovel',
      desc: '+1 dig on every field.',
      rules: (r) => { r.digs += 1; },
    },
    purse: {
      name: 'Coin Purse', rarity: 1, cost: 4, icon: 'purse',
      desc: 'Unused digs pay $2 each instead of $1.',
    },
    corner: {
      name: 'Edge Lord', rarity: 1, cost: 4, icon: 'corner',
      desc: 'Tiles on the edge of the field score double Chips.',
      tile: (c) => c.edge ? c.chips * 2 : c.chips,
    },
    ones: {
      name: 'Ones and Only', rarity: 1, cost: 4, icon: 'n1',
      desc: 'Every 1 you open scores +4 Chips.',
      tile: (c) => c.n === 1 ? c.chips + 4 : c.chips,
    },
    twos: {
      name: "Two's Company", rarity: 1, cost: 4, icon: 'n2',
      desc: 'Every 2 you open scores +5 Chips.',
      tile: (c) => c.n === 2 ? c.chips + 5 : c.chips,
    },
    blank: {
      name: 'Blank Cheque', rarity: 1, cost: 4, icon: 'blank',
      desc: 'Blank tiles score 3 Chips instead of 1.',
      tile: (c) => c.n === 0 ? c.chips * 3 : c.chips,
    },
    bearer: {
      name: 'Flag Bearer', rarity: 1, cost: 5, icon: 'flag',
      desc: '+6 Mult if none of your flags were wrong.',
      end: (c) => c.flags > 0 && c.wrong === 0 ? { mult: 6 } : null,
    },
    insurance: {
      name: 'Insurance', rarity: 1, cost: 5, icon: 'shield',
      desc: 'The first mine you dig up on each field costs no fuse.',
    },
    lastgasp: {
      name: 'Last Gasp', rarity: 1, cost: 5, icon: 'hourglass',
      desc: "Your final dig's Chips count 3 times.",
      end: (c) => c.F.lastDigChips > 0 ? { chips: c.F.lastDigChips * 2 } : null,
    },
    cartographer: {
      name: 'Cartographer', rarity: 1, cost: 5, icon: 'map',
      desc: 'A dig that opens 20 or more tiles scores double Chips.',
      dig: (c) => c.opened >= 20 ? c.chips * 2 : c.chips,
    },
    highroller: {
      name: 'High Roller', rarity: 2, cost: 6, icon: 'dice',
      desc: '+1 Mult for every 4 or higher you open.',
      tile: (c) => { if (c.n >= 4) c.F.bonusMult += 1; return c.chips; },
    },
    gambler: {
      name: 'Gambler', rarity: 2, cost: 6, icon: 'cards',
      desc: 'Wrong flags cost no Mult.',
    },
    minimalist: {
      name: 'Minimalist', rarity: 2, cost: 6, icon: 'feather',
      desc: '+50 Chips if your bag has 10 mines or fewer.',
      end: (c) => c.S.bag.length <= 10 ? { chips: 50 } : null,
      now: (S) => S.bag.length <= 10 ? 'Active' : 'Too many mines',
    },
    collector: {
      name: 'Mine Collector', rarity: 2, cost: 6, icon: 'bag',
      desc: '+1 Mult for every 3 mines in your bag.',
      end: (c) => { const m = Math.floor(c.S.bag.length / 3); return m > 0 ? { mult: m } : null; },
      now: (S) => '+' + Math.floor(S.bag.length / 3) + ' Mult',
    },
    steady: {
      name: 'Steady Hand', rarity: 2, cost: 6, icon: 'hand',
      desc: '+3 Mult for every dig you leave unused.',
      end: (c) => c.digsLeft > 0 ? { mult: 3 * c.digsLeft } : null,
    },
    prospector: {
      name: 'Prospector', rarity: 2, cost: 6, icon: 'pick',
      desc: 'Gold mines give +2 Mult and $2 more.',
      mine: (c) => c.type === 'gold' ? { mult: 2, money: 2 } : null,
    },
    glassblower: {
      name: 'Glassblower', rarity: 2, cost: 7, icon: 'gem',
      desc: 'Glass mines never shatter.',
    },
    speed: {
      name: 'Speedrunner', rarity: 2, cost: 6, icon: 'clock',
      desc: '+8 Mult if you detonate within 40 seconds of your first dig.',
      end: (c) => c.fast ? { mult: 8 } : null,
    },
    hoarder: {
      name: 'Hoarder', rarity: 2, cost: 6, icon: 'coins',
      desc: '+1 Mult for every $4 you have.',
      end: (c) => { const m = Math.floor(Math.max(0, c.S.money) / 4); return m > 0 ? { mult: m } : null; },
      now: (S) => '+' + Math.floor(Math.max(0, S.money) / 4) + ' Mult',
    },
    tally: {
      name: 'Tally', rarity: 2, cost: 7, icon: 'tally', data: { n: 0 },
      desc: 'Gains +1 Mult for every field you clear without digging up a mine.',
      end: (c, j) => j.data.n > 0 ? { mult: j.data.n } : null,
      after: (c, j) => { if (c.won && c.F.minesDug === 0) j.data.n += 1; },
      now: (S, j) => '+' + j.data.n + ' Mult',
    },
    squad: {
      name: 'Bomb Squad', rarity: 3, cost: 8, icon: 'bomb',
      desc: 'x2 Mult if every mine on the field went off and no flag was wrong.',
      end: (c) => c.allFlagged && c.wrong === 0 ? { xmult: 2 } : null,
    },
    daredevil: {
      name: 'Daredevil', rarity: 3, cost: 8, icon: 'flame',
      desc: 'x1.5 Mult for every fuse you are missing.',
      end: (c) => { const miss = c.S.maxFuses - c.S.fuses; return miss > 0 ? { xmult: Math.pow(1.5, miss) } : null; },
      now: (S) => { const miss = S.maxFuses - S.fuses; return miss > 0 ? 'x' + ML.fmtMult(Math.pow(1.5, miss)) + ' Mult' : 'No fuses lost'; },
    },
    echo: {
      name: 'Echo', rarity: 3, cost: 8, icon: 'echo',
      desc: 'Every 4th mine in the chain goes off twice.',
    },
    nitro: {
      name: 'Nitro', rarity: 3, cost: 9, icon: 'nitro',
      desc: 'x1.5 Mult if 8 or more mines went off.',
      end: (c) => c.went >= 8 ? { xmult: 1.5 } : null,
    },
  };
  ML.JOKER_IDS = Object.keys(ML.JOKERS);
  ML.RARITY = { 1: { name: 'Common', w: 64 }, 2: { name: 'Uncommon', w: 29 }, 3: { name: 'Rare', w: 7 } };

  // ---------------------------------------------------------------- bosses
  ML.BOSSES = {
    fog: { name: 'The Fog', desc: '1 in 4 numbers is hidden.', icon: 'fog', rules: (r) => { r.fog = 0.25; } },
    short: { name: 'Short Fuse', desc: 'Only 3 digs.', icon: 'short', rules: (r) => { r.digs = Math.max(1, r.digs - 2); } },
    ticking: { name: 'Ticking', desc: 'Everything goes off 60 seconds after your first dig.', icon: 'clock', rules: (r) => { r.timer = 60; } },
    deep: { name: 'Deep Field', desc: 'Half as many mines again are buried. They go off like plain mines.', icon: 'deep', rules: (r) => { r.extraMines = 0.5; } },
    cracked: { name: 'Cracked Ground', desc: 'Chords cost 2 digs.', icon: 'cracked', rules: (r) => { r.chordCost = 2; } },
    duds: { name: 'Dud Mines', desc: 'Wrong flags cost 5 Mult.', icon: 'dud', rules: (r) => { r.wrongFlag = 5; } },
    silent: { name: 'Silent Ones', desc: '1s score no Chips.', icon: 'silent', rules: (r) => { r.silentOnes = true; } },
    shed: { name: 'Locked Shed', desc: "Tools can't be used.", icon: 'lock', rules: (r) => { r.toolsLocked = true; } },
  };
  ML.FINAL_BOSS = { id: 'motherlode', name: 'The Motherlode', desc: 'Deep Field and The Fog at once.', icon: 'crown', rules: (r) => { r.extraMines = 0.5; r.fog = 0.25; } };
  ML.BOSS_IDS = Object.keys(ML.BOSSES);

  // ---------------------------------------------------------------- shop goods
  ML.VOUCHERS = {
    overtime: { name: 'Overtime', cost: 10, desc: '+1 dig on every field' },
    tuition: { name: 'Field School', cost: 5, desc: '+1 level to 1s and 2s' },
  };
  ML.SPECIAL_MINES = ML.MINE_ORDER.filter(id => id !== 'plain');

  // Booster packs. Two random ones in every shop. Open one and you must take your pick before you shop on.
  ML.PACKS = {
    mine: { name: 'Mine Pack', art: 'pack-mine', cost: 4, w: 4, one: 'special mine', many: 'special mines' },
    tool: { name: 'Tool Pack', art: 'pack-tool', cost: 4, w: 4, one: 'tool', many: 'tools' },
    survey: { name: 'Survey Pack', art: 'pack-survey', cost: 4, w: 4, one: 'survey', many: 'surveys' },
    joker: { name: 'Crew Pack', art: 'pack-crew', cost: 6, w: 2, one: 'crew member', many: 'crew members' },
    dynamite: { name: 'Dynamite Pack', art: 'pack-dynamite', cost: 6, w: 1, one: 'charge', many: 'charges' },
  };
  // Bigger packs cost more: Jumbo shows 5 cards, Mega shows 5 and you keep 2.
  ML.PACK_SIZES = {
    normal: { name: '', show: 3, pick: 1, extra: 0, w: 8 },
    jumbo: { name: 'Jumbo', show: 5, pick: 1, extra: 2, w: 4 },
    mega: { name: 'Mega', show: 5, pick: 2, extra: 4, w: 1 },
  };
  ML.packSize = o => ML.PACK_SIZES[(o && o.size) || 'normal'] || ML.PACK_SIZES.normal;

  // The two cards on the counter: mostly crew, sometimes a tool or a survey.
  ML.ROW_WEIGHTS = [['joker', 20], ['tool', 4], ['survey', 4]];

  // Dynamite Pack charges: big effects, each with a catch. blurb is the good part, catch the price ('' = none).
  ML.CHARGES = {
    grand: { name: 'Grand Survey', icon: 'grand', w: 1, blurb: 'Every number +1 level', catch: '', desc: 'Level up every number, blanks to 8s.' },
    foolsgold: { name: 'Fool\u2019s Gold', icon: 'nugget', w: 3, blurb: 'Plain mines turn Gold', catch: 'Money to $0', desc: 'Every plain mine in your bag turns Gold. Your money drops to $0.' },
    ticket: { name: 'Golden Ticket', icon: 'ticket', w: 2, blurb: 'Hire a Rare crew', catch: '\u22121 fuse', desc: 'Hire a random Rare crew member. You lose 1 fuse.' },
    copycat: { name: 'Copycat', icon: 'copycat', w: 3, blurb: 'Copy a random crew', catch: 'The rest leave', desc: 'Copy one of your crew at random. The rest of your crew leave.' },
    cavein: { name: 'Cave-in', icon: 'cavein', w: 3, blurb: '+3 special mines', catch: '\u22122 random mines', desc: 'Lose 2 random mines from your bag. Gain 3 random special mines.' },
    danger: { name: 'Danger Pay', icon: 'danger', w: 3, blurb: 'Get $20', catch: '\u22121 fuse', desc: 'You lose 1 fuse and get $20.' },
  };

  // kind: 'tool' goes into a tool slot; 'fuse' heals now; 'mine' changes your bag now; 'survey' levels up a number now.
  ML.GOODS = {
    probe: { kind: 'tool', name: 'Probe', cost: 3, icon: 'probe', desc: "Check one tile. A mine gets a sure flag; a safe tile opens. Doesn't use a dig." },
    sonar: { kind: 'tool', name: 'Sonar', cost: 4, icon: 'sonar', desc: 'Every mine in a 3x3 square gets a sure flag.' },
    dynamite: { kind: 'tool', name: 'Dynamite', cost: 5, icon: 'dynamite', desc: 'Blast a 3x3 square: its mines go off for you, the rest opens.' },
    spade: { kind: 'tool', name: 'Spade', cost: 3, icon: 'shovel', desc: '+1 dig on this field.' },
    detector: { kind: 'tool', name: 'Metal Detector', cost: 4, icon: 'detector', desc: 'Two mines you haven\u2019t found yet get sure flags. Use it after your first dig.' },
    canary: { kind: 'tool', name: 'Canary', cost: 3, icon: 'canary', desc: 'The next mine you dig up on this field costs no fuse.' },
    fuse: { kind: 'fuse', name: 'Spare Fuse', cost: 4, icon: 'fuse', desc: 'Get back 1 fuse.' },
    gild: { kind: 'mine', name: 'Gild', cost: 4, icon: 'gold', to: 'gold', desc: 'Turn a plain mine in your bag into a Gold mine.' },
    glaze: { kind: 'mine', name: 'Glaze', cost: 6, icon: 'glass', to: 'glass', desc: 'Turn a plain mine in your bag into a Glass mine.' },
    temper: { kind: 'mine', name: 'Temper', cost: 3, icon: 'steel', to: 'steel', desc: 'Turn a plain mine in your bag into a Steel mine.' },
    charm: { kind: 'mine', name: 'Charm', cost: 4, icon: 'lucky', to: 'lucky', desc: 'Turn a plain mine in your bag into a Lucky mine.' },
    split: { kind: 'mine', name: 'Split', cost: 6, icon: 'twin', to: 'twin', desc: 'Turn a plain mine in your bag into a Twin mine.' },
    defuse: { kind: 'mine', name: 'Defuse', cost: 3, icon: 'defuse', remove: true, desc: 'Remove a plain mine from your bag.' },
    extra: { kind: 'mine', name: 'More Mines', cost: 2, icon: 'plain', add: 2, desc: 'Add 2 plain mines to your bag.' },
  };
  for (let n = 0; n <= 6; n++) {
    ML.GOODS['survey' + n] = {
      kind: 'survey', n, name: 'Survey: ' + ML.NUM_NAMES[n], cost: n === 0 ? 4 : 3, icon: 'n' + n,
      desc: 'Level up ' + (n === 0 ? 'blank tiles' : 'every ' + n) + ': each one scores +' + ML.numBase(n) + ' Chips more.',
    };
  }
  ML.GOOD_WEIGHTS = [
    ['probe', 6], ['sonar', 5], ['dynamite', 5], ['spade', 6], ['detector', 5], ['canary', 5], ['fuse', 4],
    ['gild', 6], ['glaze', 5], ['temper', 3], ['charm', 4], ['split', 3], ['defuse', 3], ['extra', 8],
    ['survey0', 3], ['survey1', 4], ['survey2', 4], ['survey3', 3], ['survey4', 2], ['survey5', 1], ['survey6', 1],
  ];
  ML.goodWeights = kind => ML.GOOD_WEIGHTS.filter(([id]) => ML.GOODS[id].kind === kind);
})(window.ML = window.ML || {});
