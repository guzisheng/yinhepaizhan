const E = require('./engine.js');
require('./cards.js'); require('./cards-train.js'); require('./cards-xianzhou.js');
require('./cards-memoria.js'); require('./cards-ipc.js'); require('./cards-starhunter.js');
require('./cards-neutral.js');
const AI = require('./ai.js');

function run(deckA, deckB, fa, fb, verbose) {
  const s = E.createGame(globalThis[deckA].slice(), globalThis[deckB].slice(), { factionA: fa, factionB: fb });
  E.beginGame(s);
  for (let guard = 0; guard < 300 && s.phase !== 'over'; guard++) {
    let steps = 0;
    const p = s.active;
    while (s.phase !== 'over' && s.active === p && steps < 80) {
      const act = AI.nextAction(s, p);
      if (verbose && steps > 60) console.log('  step', steps, JSON.stringify(act), 'hand', s.players[p].hand.length, 'field', s.players[p].field.map(c=>c.defId+':'+c.attack+'/'+c.health).join(','));
      if (act.type === 'end') { E.endTurn(s); break; }
      try {
        if (act.type === 'play') E.playCard(s, p, act.uid, undefined, act.chosen);
        else if (act.type === 'attack') E.attack(s, p, act.uid, act.targetUid);
        else if (act.type === 'evolve') E.evolve(s, p, act.uid);
      } catch (e) { console.log('  throw:', e.message, JSON.stringify(act)); break; }
      steps++;
    }
    if (steps >= 80) { console.log('!! 死循环，T' + s.turn, 'player', p); return true; }
  }
  return false;
}

for (let i = 0; i < 40; i++) {
  if (run('STAR_TRAIN_DECK', 'STARHUNTER_DECK', 'star_train', 'starhunter', true)) break;
}
