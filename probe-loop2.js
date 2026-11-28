const E = require('./engine.js');
require('./cards.js'); require('./cards-train.js'); require('./cards-xianzhou.js');
require('./cards-memoria.js'); require('./cards-ipc.js'); require('./cards-starhunter.js');
require('./cards-neutral.js');
const AI = require('./ai.js');

for (let attempt = 0; attempt < 40; attempt++) {
  const s = E.createGame(globalThis.STAR_TRAIN_DECK.slice(), globalThis.STARHUNTER_DECK.slice(), { factionA: 'star_train', factionB: 'starhunter' });
  E.beginGame(s);
  let loop = false;
  for (let guard = 0; guard < 300 && s.phase !== 'over' && !loop; guard++) {
    let steps = 0;
    const p = s.active;
    while (s.phase !== 'over' && s.active === p && steps < 80) {
      const act = AI.nextAction(s, p);
      if (act.type === 'end') { E.endTurn(s); break; }
      if (steps === 70) {
        const a = E.findCard(s, act.uid);
        const t = act.targetUid ? E.findCard(s, act.targetUid) : null;
        console.log('诊断: 攻击者', a && a.card.defId,
          'canAttack=', a && a.card.canAttack,
          'attacksUsed=', a && a.card.attacksUsedThisTurn,
          'extraAttacks=', a && a.card.extraAttacks,
          'atk=', a && a.card.attack);
        console.log('      目标', t && t.card.defId, 'hp=', t && t.card.health,
          'effectProof=', t && t.card.effectProof,
          'damageImmune=', t && t.card.damageImmune,
          'damageReduce=', t && t.card.damageReduce);
        console.log('      canAttack判定=', E.canAttack(s, p, act.uid));
        loop = true;
        break;
      }
      try {
        if (act.type === 'play') E.playCard(s, p, act.uid, undefined, act.chosen);
        else if (act.type === 'attack') E.attack(s, p, act.uid, act.targetUid);
        else if (act.type === 'evolve') E.evolve(s, p, act.uid);
      } catch (e) { console.log('throw', e.message); break; }
      steps++;
    }
  }
  if (loop) break;
}
