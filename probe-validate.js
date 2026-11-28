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
let bad = 0;
for (const [k, d] of Object.entries(decks)) {
  const r = E.validateDeck(d);
  console.log(k.padEnd(12), String(d.length).padStart(2) + ' 张', r.ok ? '✓ 合法' : '✗ ' + r.problems.join(' / '));
  if (!r.ok) bad++;
}
console.log('\n不合法的牌组:', bad);
