const E = require('./engine.js');
require('./cards.js'); require('./cards-train.js'); require('./cards-xianzhou.js');
require('./cards-memoria.js'); require('./cards-ipc.js'); require('./cards-starhunter.js');
require('./cards-neutral.js');
const decks = {
  scholar: globalThis.GALAXY_SCHOLAR_DECK,
  star_train: globalThis.STAR_TRAIN_DECK,
  xianzhou: globalThis.XIANZHOU_DECK,
  memoria: globalThis.MEMORIA_DECK,
  ipc: globalThis.IPC_DECK,
  starhunter: globalThis.STARHUNTER_DECK
};
for (const [k, d] of Object.entries(decks)) {
  const cnt = {};
  d.forEach(id => cnt[id] = (cnt[id] || 0) + 1);
  const rows = Object.entries(cnt).sort((a,b)=>b[1]-a[1] || a[0].localeCompare(b[0]));
  console.log('\n=== ' + k + ' (' + d.length + ' 张, ' + rows.length + ' 种) ===');
  console.log(rows.map(([id,n]) => n + 'x ' + (E.CARD_DEFS[id] ? E.CARD_DEFS[id].name : '???')).join(' | '));
}
