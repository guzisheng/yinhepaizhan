/**
 * 九种触发时机的引擎级回归：
 *   攻击时 onAttack / 交战时 onClash / 受击时 onHit
 *   打出效果 onEnterFromHand / 入场时 onEnter
 *   退场效果 onLeave / 退场时 onExit
 *   进阶效果 onAdvance / 进阶时 onEvolve
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');

function mark(s, kind, player, card) {
  s.timingLog.push(kind + ':' + player + ':' + card.uid);
}
E.registerCards([{
  id: 'timing_probe', name: '时机探针', faction: 'neutral', type: 'follower', cost: 1,
  attack: 1, health: 20,
  onAttack: function (s, p, c) { mark(s, 'onAttack', p, c); },
  onClash: function (s, p, c) { mark(s, 'onClash', p, c); },
  onHit: function (s, p, c) { mark(s, 'onHit', p, c); },
  onEnterFromHand: function (s, p, c) { mark(s, 'onEnterFromHand', p, c); },
  onEnter: function (s, p, c) { mark(s, 'onEnter', p, c); },
  onLeave: function (s, p, c) { mark(s, 'onLeave', p, c); },
  onExit: function (s, p, c) { mark(s, 'onExit', p, c); },
  onAdvance: function (s, p, c) { mark(s, 'onAdvance', p, c); },
  onEvolve: function (s, p, c) { mark(s, 'onEvolve', p, c); }
}], 'neutral');

let passed = 0;
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  passed++;
  console.log('  ok - ' + msg);
}
function setup() {
  const s = E.createGame(new Array(30).fill('neutral_scout'), new Array(30).fill('neutral_scout'),
    { nameA: 'A', nameB: 'B' });
  E.beginGame(s, { shuffle: false });
  s.timingLog = [];
  s.players[0].hand.length = 0;
  s.players[1].hand.length = 0;
  s.players[0].field.length = 0;
  s.players[1].field.length = 0;
  s.players[0].deck.length = 0;
  s.players[1].deck.length = 0;
  s.players[0].energy = 10;
  s.active = 0;
  return s;
}
function kindsOf(s, uid) {
  return s.timingLog.filter(function (line) { return line.split(':')[2] === String(uid); })
    .map(function (line) { return line.split(':')[0]; });
}
function same(a, b) { return a.length === b.length && a.every(function (v, i) { return v === b[i]; }); }

console.log('测试 1：打出效果 / 入场时');
{
  const s = setup();
  const handCard = E.makeCard('timing_probe');
  s.players[0].hand.push(handCard);
  E.playCard(s, 0, handCard.uid);
  assert(same(kindsOf(s, handCard.uid), ['onEnter', 'onEnterFromHand']),
    '手拍入场：入场时 + 打出效果，顺序为入场时在前');

  s.timingLog = [];
  E.FX.summon(s, 0, 'timing_probe', 1);
  const summoned = s.players[0].field.find(function (c) { return c.defId === 'timing_probe' && c !== handCard; });
  assert(same(kindsOf(s, summoned.uid), ['onEnter']),
    '效果召唤：只触发入场时，不触发打出效果');
}

console.log('测试 2：进阶效果 / 进阶时');
{
  const s = setup();
  s.players[0].field.push(E.makeCard('timing_probe'));
  const manual = s.players[0].field[0];
  s.turn = 5;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  E.evolve(s, 0, manual.uid);
  assert(same(kindsOf(s, manual.uid), ['onAdvance', 'onEvolve']),
    '手动进阶：进阶效果 + 进阶时都发动');

  s.timingLog = [];
  const auto = E.makeCard('timing_probe');
  s.players[0].field.push(auto);
  E.FX.autoEvolve(s, 0, auto);
  assert(same(kindsOf(s, auto.uid), ['onEvolve']),
    '自动进阶：只触发进阶时，不触发进阶效果');
}

console.log('测试 3：攻击时 / 交战时 / 受击时');
{
  const s = setup();
  const atk = E.makeCard('timing_probe');
  const def = E.makeCard('timing_probe');
  s.players[0].field.push(atk);
  s.players[1].field.push(def);
  atk.canAttack = true;
  E.attack(s, 0, atk.uid, def.uid);
  assert(same(kindsOf(s, atk.uid), ['onAttack', 'onClash']),
    '主动攻击方：攻击时 + 交战时，没有受击时');
  assert(same(kindsOf(s, def.uid), ['onClash', 'onHit']),
    '被攻击方：交战时 + 受击时');
}

console.log('测试 4：退场效果 / 退场时');
{
  const cases = [
    ['destroyed', ['onLeave', 'onExit'], '被破坏：退场效果 + 退场时'],
    ['sacrificed', ['onLeave', 'onExit'], '自毁挡致命：按破坏处理'],
    ['vanished', ['onExit'], '消失：只有退场时'],
    ['expired', ['onExit'], '持续到期：只有退场时'],
    ['shuffled', ['onExit'], '洗回牌组：只有退场时']
  ];
  for (const [reason, expected, msg] of cases) {
    const s = setup();
    const c = E.makeCard('timing_probe');
    s.players[0].field.push(c);
    s.timingLog = [];
    E.leaveField(s, 0, c, reason);
    assert(same(kindsOf(s, c.uid), expected), msg);
  }

  const s = setup();
  const c = E.makeCard('timing_probe');
  s.players[0].field.push(c);
  s.timingLog = [];
  E.FX.shuffleIntoDeck(s, c.uid);
  assert(s.players[0].deck.indexOf(c) >= 0 && same(kindsOf(s, c.uid), ['onExit']),
    '场上卡牌被洗回牌组：触发退场时，不触发退场效果');
}

console.log('\n时机语义测试全部通过（' + passed + ' 项断言）');
