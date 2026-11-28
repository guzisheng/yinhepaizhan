const E = require('./engine.js');
require('./cards.js'); require('./cards-train.js'); require('./cards-xianzhou.js');
require('./cards-memoria.js'); require('./cards-ipc.js'); require('./cards-starhunter.js');
require('./cards-neutral.js');

const D = E.CARD_DEFS;
const NEUTRAL = new Set(globalThis.NEUTRAL_CARDS || []);
const decks = {
  scholar: globalThis.GALAXY_SCHOLAR_DECK,
  star_train: globalThis.STAR_TRAIN_DECK,
  xianzhou: globalThis.XIANZHOU_DECK,
  memoria: globalThis.MEMORIA_DECK,
  ipc: globalThis.IPC_DECK,
  starhunter: globalThis.STARHUNTER_DECK
};

function idsByFaction(f) {
  return Object.keys(D).filter(id => {
    const d = D[id];
    if (f === 'scholar') return !d.faction && !NEUTRAL.has(id);
    return d.faction === f;
  });
}

for (const [f, deck] of Object.entries(decks)) {
  const uniqDeck = [...new Set(deck)];
  const pool = idsByFaction(f);
  const missing = pool.filter(id => !uniqDeck.includes(id));
  console.log('\n=== ' + f + ' ===');
  console.log('牌组去重: ' + uniqDeck.length + ' 种 / ' + deck.length + ' 张');
  console.log('阵营卡总数: ' + pool.length + ' 种');
  console.log('未进牌组的: ' + missing.length);
  missing.forEach(id => {
    const d = D[id];
    console.log('   ' + id.padEnd(24) + (d.name||'').padEnd(18) + d.type + ' ' + (d.cost===undefined?'-':d.cost) + '费  ' + (d.text||'').slice(0,28));
  });
}
console.log('\n中立卡: ' + NEUTRAL.size + ' 种');
