const E = require('./engine.js');
require('./cards.js'); require('./cards-train.js'); require('./cards-xianzhou.js');
require('./cards-memoria.js'); require('./cards-ipc.js'); require('./cards-starhunter.js');
require('./cards-neutral.js');

function openingHand() {
  const s = E.createGame(globalThis.GALAXY_SCHOLAR_DECK.slice(), globalThis.STAR_TRAIN_DECK.slice(), {});
  E.beginGame(s);
  return s.players[0].hand.map(c => c.defId).join(',');
}
console.log('第1次起手:', openingHand());
console.log('第2次起手:', openingHand());
console.log('第3次起手:', openingHand());
