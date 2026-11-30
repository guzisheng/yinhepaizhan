const E = require('./engine.js');
require('./cards.js'); require('./cards-train.js'); require('./cards-xianzhou.js');
require('./cards-memoria.js'); require('./cards-ipc.js'); require('./cards-starhunter.js');
require('./cards-neutral.js');
const AI = require('./ai.js');

const F = [
  ['银河学者', 'GALAXY_SCHOLAR_DECK', null],
  ['星穹列车', 'STAR_TRAIN_DECK', 'star_train'],
  ['仙舟联盟', 'XIANZHOU_DECK', 'xianzhou'],
  ['流光忆庭', 'MEMORIA_DECK', 'memoria'],
  ['星际和平公司', 'IPC_DECK', 'ipc'],
  ['星核猎手', 'STARHUNTER_DECK', 'starhunter']
];

function runSide(state, p, maxSteps) {
  let steps = 0;
  while (state.phase !== 'over' && state.active === p && steps < maxSteps) {
    const act = AI.nextAction(state, p);
    if (act.type === 'end') { E.endTurn(state); return; }
    if (act.type === 'play') E.playCard(state, p, act.uid, undefined, act.chosen);
    else if (act.type === 'attack') E.attack(state, p, act.uid, act.targetUid);
    else if (act.type === 'evolve') E.evolve(state, p, act.uid, act.advanceTarget, act.advanceOption);
    steps++;
  }
  if (steps >= maxSteps) throw new Error('AI 步数超限，疑似死循环');
}

let errors = 0, finished = 0, stall = 0;
for (let a = 0; a < F.length; a++) {
  for (let b = 0; b < F.length; b++) {
    const s = E.createGame(globalThis[F[a][1]].slice(), globalThis[F[b][1]].slice(), {
      nameA: F[a][0], nameB: F[b][0], factionA: F[a][2], factionB: F[b][2]
    });
    E.beginGame(s);
    try {
      for (let guard = 0; guard < 200 && s.phase !== 'over'; guard++) {
        runSide(s, s.active, 80);
      }
    } catch (err) {
      errors++;
      console.log('ERR', F[a][0], 'vs', F[b][0], err.message);
    }
    if (s.phase === 'over') finished++; else stall++;
    console.log(F[a][0].padEnd(7), 'vs', F[b][0].padEnd(7), 'T' + String(s.turn).padStart(2),
      (s.players[0].leaderHp + ':' + s.players[1].leaderHp).padEnd(9), 'winner=' + s.winner);
  }
}
console.log('\n完成对局:', finished, '未分胜负:', stall, '异常:', errors);
