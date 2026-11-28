/**
 * 翁法罗斯英雄纪 —— 星际和平公司测试
 *
 * 覆盖：诡计的侠盗·赛法利娅 / 贼灵 / 翻飞之币 / 多重身 / 复制金币 / 人才激励政策
 * 重点：回费转资本、同名召唤、费用上限、道具回合开始给费、抽角色并加身材。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-ipc.js');

const deck = new Array(40).fill('neutral_scout');

function setup() {
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: '公司', nameB: '对手', factionA: 'ipc' });
  E.beginGame(s, { shuffle: false });
  s.players[0].hand = [];
  s.players[1].hand = [];
  s.players[0].energy = 10;
  s.players[0].leaderHp = 20;
  s.players[1].leaderHp = 20;
  return s;
}
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}
function give(s, p, id) {
  const c = E.makeCard(id);
  s.players[p].hand.push(c);
  return c;
}
function play(s, p, id, target) {
  const c = give(s, p, id);
  s.players[p].energy = 10;
  E.playCard(s, p, c.uid, target);
  return c;
}
function onField(s, p, defId) {
  return s.players[p].field.filter(function (c) { return c.defId === defId; });
}

console.log('测试 1：赛法利娅——回费转资本、攻击回费抽牌、进阶召唤贼灵');
{
  const s = setup();
  const c = play(s, 0, 'sephira');
  assert(c.attack === 3 && c.health === 2, '3/2 泰坦');
  assert(c.keywords.indexOf('storm') >= 0, '带极速');

  s.players[0].capital = 0;
  E.FX.gainEnergy(s, 0, 2);
  assert(s.players[0].capital === 2, '通过卡牌效果获得2费 → 2资本');

  s.players[0].energy = 3;
  s.players[0].deck = [E.makeCard('neutral_scout'), E.makeCard('neutral_scout')];
  s.players[0].hand = [];
  E.CARD_DEFS['sephira'].onAttack(s, 0, c);
  assert(s.players[0].energy === 4, '攻击时回复1费');
  assert(s.players[0].hand.length === 1, '攻击时抽一张牌');
  assert(s.players[0].capital === 3, '攻击回的费用也算「获得费用」→ 再+1资本');

  E.CARD_DEFS['sephira'].onEvolve(s, 0, c);
  assert(onField(s, 0, 'sprite_thief').length === 1, '进阶时召唤贼灵');
}

console.log('测试 2：贼灵——入场回费，并让敌方下回合少1费');
{
  const s = setup();
  s.players[0].energy = 5;
  s.players[1].energyPenaltyNextTurn = 0;
  E.FX.summon(s, 0, 'sprite_thief', 1);
  assert(s.players[0].energy === 6, '入场回复1费');
  assert(s.players[1].energyPenaltyNextTurn === 1, '敌方下回合可用费用-1');
}

console.log('测试 3：翻飞之币——抽角色并按原费换资本');
{
  const s = setup();
  s.players[0].deck = [E.makeCard('neutral_bullet'), E.makeCard('topaz'), E.makeCard('neutral_scout')];
  s.players[0].capital = 0;
  s.players[0].leaderHp = 10;
  play(s, 0, 'flipping_coin');
  assert(s.players[0].hand.some(function (c) { return c.defId === 'topaz'; }), '抽到角色牌（跳过法术）');
  assert(s.players[0].capital === 2, '托帕2费 → 2资本');
}

console.log('测试 4：多重身——消耗3资本召唤同名卡');
{
  const s = setup();
  const topaz = E.makeCard('topaz');
  s.players[0].field.push(topaz);
  s.players[0].capital = 5;
  play(s, 0, 'multiplicity', topaz.uid);
  assert(onField(s, 0, 'topaz').length === 2, '召唤一张同名卡');
  assert(s.players[0].capital === 2, '消耗3资本');
  const copy = onField(s, 0, 'topaz')[1];
  assert(copy.uid !== topaz.uid && copy.attack === 2 && copy.health === 1, '是全新实例，身材重置');
}

console.log('测试 5：多重身——资本不足时按阵营能力转为负债');
{
  const s = setup();
  const topaz = E.makeCard('topaz');
  s.players[0].field.push(topaz);
  s.players[0].capital = 1;
  s.players[0].debt = 0;
  play(s, 0, 'multiplicity', topaz.uid);
  assert(onField(s, 0, 'topaz').length === 2, '依然召唤成功');
  assert(s.players[0].capital === 0 && s.players[0].debt === 2, '缺的2点转为负债');
}

console.log('测试 6：复制金币——入场给资本与费用上限，回合开始给2费');
{
  const s = setup();
  s.players[0].capital = 0;
  s.players[0].maxEnergyBonus = 0;
  const maxBefore = s.players[0].maxEnergy;
  const amulet = play(s, 0, 'counterfeit_gold');
  assert(s.players[0].capital === 4, '入场获得4资本');
  assert(s.players[0].maxEnergyBonus === 1, '费用上限+1');
  assert(s.players[0].maxEnergy === maxBefore + 1, '上限当场 +1（不再是「要等到满 10 才看得见」）');
  s.players[0].energy = 3;
  E.CARD_DEFS['counterfeit_gold'].onTurnStart(s, 0, amulet);
  assert(s.players[0].energy === 5, '回合开始获得2点额外费用');
}

console.log('测试 7：复制金币——费用上限抬高后能超过10');
{
  const s = setup();
  s.players[0].energy = 10;
  E.FX.gainEnergy(s, 0, 2);
  assert(s.players[0].energy === 10, '没有上限加成时封顶 10');
  s.players[0].maxEnergyBonus = 1;
  E.FX.gainEnergy(s, 0, 2);
  assert(s.players[0].energy === 11, '上限 10+1 后可以涨到 11');
}

console.log('测试 8：人才激励政策——抽2张角色并+1/+1');
{
  const s = setup();
  s.players[0].deck = [
    E.makeCard('neutral_scout'), E.makeCard('neutral_scout'),
    E.makeCard('neutral_bullet')
  ];
  play(s, 0, 'talent_policy');
  const got = s.players[0].hand.filter(function (c) { return c.defId === 'neutral_scout'; });
  assert(got.length === 2, '抽到2张角色');
  assert(got.every(function (c) { return c.attack === 2 && c.health === 2; }), '两张各+1/+1');
}

console.log('全部通过');
