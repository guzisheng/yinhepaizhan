/**
 * AI 决策测试
 * 重点：姬子·启行不能被当成普通 4 费 1/1 突袭。
 */
const E = require('./engine.js');
['cards', 'cards-train', 'cards-xianzhou', 'cards-memoria', 'cards-ipc',
  'cards-starhunter', 'cards-neutral', 'cards-dlc1', 'cards-dlc2']
  .forEach(f => require('./' + f));
const AI = require('./ai.js');

function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}

function makeGame() {
  const s = E.createGame(new Array(30).fill('neutral_scout'),
    new Array(30).fill('neutral_scout'),
    { nameA: '对手', nameB: '列车', factionA: 'scholar', factionB: 'star_train' });
  E.beginGame(s, { shuffle: false });
  s.players[0].hand.length = 0;
  s.players[1].hand.length = 0;
  s.players[0].field.length = 0;
  s.players[1].field.length = 0;
  s.players[0].deck.length = 0;
  s.players[1].deck.length = 0;
  s.active = 1;
  s.players[1].turnsTaken = 4;
  s.players[1].evolveLeft = 2;
  s.players[1].evolvedThisTurn = false;
  s.players[1].energy = 10;
  return s;
}

function give(s, p, id) { const c = E.makeCard(id); s.players[p].hand.push(c); return c; }
function put(s, p, id) { const c = E.makeCard(id); s.players[p].field.push(c); return c; }
function tallFoe(s, hp) {
  const c = put(s, 0, 'neutral_scout');
  c.attack = 0;
  c.health = c.maxHealth = hp || 8;
  return c;
}

console.log('测试 1：姬子·启行在攻击前免费进阶，并优先选「开拓同行·歼破」');
{
  const s = makeGame();
  const h = give(s, 1, 'himeko_departure');
  E.playCard(s, 1, h.uid);
  const onField = s.players[1].field[0];
  onField.enteredTurn = -99;
  onField.canAttack = true;
  tallFoe(s);

  const act = AI.nextAction(s, 1);
  assert(act.type === 'evolve' && act.uid === onField.uid,
    'AI 先进阶姬子·启行，而不是先攻击');
  assert(act.advanceOption === 1, '进阶选项优先选歼破而非裁决');

  E.evolve(s, 1, act.uid, act.advanceTarget, act.advanceOption);
  assert(onField.evolved === true, '姬子·启行免费进阶成功');
  assert(s.players[1].hand.some(c => c.defId === 'joint_crush'),
    '进阶拿到「开拓同行·歼破」');

  const crush = s.players[1].hand.find(c => c.defId === 'joint_crush');
  const next = AI.nextAction(s, 1);
  assert(next.type === 'play' && next.uid === crush.uid,
    'AI 接着优先打出歼破强化姬子');
}

console.log('测试 2：姬子·启行的出牌优先级高于同回合更高费用的普通牌');
{
  const s = makeGame();
  const himeko = give(s, 1, 'himeko_departure');
  give(s, 1, 'will_of_exploration');
  const act = AI.nextAction(s, 1);
  assert(act.type === 'play' && act.uid === himeko.uid,
    '4 费姬子·启行排在 7 费普通牌前面');
}

console.log('测试 3：进阶姬子在场时，AI 攻击会触发开拓燃料追击');
{
  const s = makeGame();
  s.players[1].fuel = 6;
  s.players[1].evolvedThisTurn = true;
  const himeko = put(s, 1, 'himeko_departure');
  himeko.evolved = true;
  himeko.attack = 2;
  himeko.health = himeko.maxHealth = 2;
  himeko.canAttack = true;
  himeko.enteredTurn = -99;
  himeko.noLeaderAttack = true;

  const foe = tallFoe(s, 8);
  const act = AI.nextAction(s, 1);
  assert(act.type === 'attack' && act.targetUid === foe.uid,
    'AI 选择攻击敌方角色而不是空过');

  E.attack(s, 1, act.uid, act.targetUid);
  assert(himeko.attackTriggeredThisTurn === true, '姬子追击已发动');
  assert(s.players[1].fuel === 4, '追击消耗 2 点开拓燃料');
  assert(foe.health === 4, '目标受到普攻 2 + 追击 2 共 4 点伤害');
}

console.log('全部通过');
