/**
 * 翁法罗斯英雄纪 —— 星穹列车测试
 *
 * 覆盖：不朽的大地·丹恒 / 智库 / 开拓强手棋 / 开拓力 / 拓星闪击
 * 重点：全队守护、燃料门槛、同袍追击、费用减半、4费角色检索。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-train.js');

const deck = new Array(40).fill('neutral_scout');

function setup() {
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: '列车', nameB: '对手' });
  E.beginGame(s, { shuffle: false });
  s.players[0].hand = [];
  s.players[1].hand = [];
  s.players[0].energy = 10;
  s.players[0].fuel = 0;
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
function play(s, p, id, target, chosen) {
  const c = give(s, p, id);
  s.players[p].energy = 10;
  E.playCard(s, p, c.uid, target, chosen);
  return c;
}
function onField(s, p, defId) {
  return s.players[p].field.filter(function (c) { return c.defId === defId; });
}

console.log('测试 1：丹恒——入场给全队守护，燃料够才回血加盾');
{
  const s = setup();
  const ally = E.makeCard('neutral_scout');
  s.players[0].field.push(ally);
  s.players[0].fuel = 4;
  // 列车阵营能力会给「首次使用的卡」返还燃料，这里标记为已用过，专测门槛
  s.players[0].usedCardIds = ['dan_heng_earth'];
  s.players[0].leaderHp = 12;
  const c = play(s, 0, 'dan_heng_earth');
  assert(ally.keywords.indexOf('guard') >= 0 && c.keywords.indexOf('guard') >= 0, '我方所有角色获得守护');
  assert(s.players[0].fuel === 4, '燃料不足5 → 不消耗');
  assert(s.players[0].leaderHp === 12 && s.players[0].shield === 0, '也不回血不加盾');
}

console.log('测试 2：丹恒——燃料足够时消耗5点、回2血、5护盾');
{
  const s = setup();
  s.players[0].fuel = 7;
  s.players[0].usedCardIds = ['dan_heng_earth'];
  s.players[0].leaderHp = 12;
  play(s, 0, 'dan_heng_earth');
  assert(s.players[0].fuel === 2, '消耗5点燃料');
  assert(s.players[0].leaderHp === 14, '回复2点血量');
  assert(s.players[0].shield === 5, '获得5点护盾');
}

console.log('测试 3：丹恒——进阶指定同袍，同袍攻击时全場打2（含牌手）');
{
  const s = setup();
  const c = play(s, 0, 'dan_heng_earth');
  const buddy = E.makeCard('neutral_scout');
  buddy.attack = 1;
  buddy.health = 3;
  buddy.maxHealth = 3;
  buddy.canAttack = true;
  s.players[0].field.push(buddy);
  const foe = E.makeCard('neutral_scout');
  foe.health = 6;
  foe.maxHealth = 6;
  s.players[1].field.push(foe);

  E.CARD_DEFS['dan_heng_earth'].onAdvance(s, 0, c, buddy.uid);
  assert(buddy.comradeOf === c.uid, '同袍挂上了丹恒的 uid');

  E.attack(s, 0, buddy.uid, foe.uid);
  assert(foe.health === 3, '同袍攻击后敌方角色再吃2点');
  assert(s.players[1].leaderHp === 18, '「所有敌人」含牌手，牌手也吃2点');
}

console.log('测试 4：智库——回合开始抽角色并减半费用，燃料按减少量扣');
{
  const s = setup();
  E.FX.summon(s, 0, 'think_tank', 1);
  const amulet = onField(s, 0, 'think_tank')[0];
  s.players[0].deck = [E.makeCard('dan_heng'), E.makeCard('neutral_bullet')];
  s.players[0].fuel = 5;
  E.CARD_DEFS['think_tank'].onTurnStart(s, 0, amulet);
  const got = s.players[0].hand[0];
  assert(got.defId === 'dan_heng', '抽到的是一张角色牌');
  assert(E.effectiveCost(got, 0) === 1, '2费减半（向上取整）→ 1费');
  assert(s.players[0].fuel === 4, '少付1费 → 消耗1燃料');
}

console.log('测试 5：智库——燃料不够时不给折扣');
{
  const s = setup();
  E.FX.summon(s, 0, 'think_tank', 1);
  const amulet = onField(s, 0, 'think_tank')[0];
  s.players[0].deck = [E.makeCard('dan_heng')];
  s.players[0].fuel = 0;
  E.CARD_DEFS['think_tank'].onTurnStart(s, 0, amulet);
  const got = s.players[0].hand[0];
  assert(E.effectiveCost(got, 0) === 2, '燃料不足 → 费用不变');
}

console.log('测试 6：开拓强手棋——手牌无名客数量 ×2 的燃料');
{
  const s = setup();
  s.players[0].hand = [E.makeCard('trailblazer'), E.makeCard('misha'), E.makeCard('neutral_scout')];
  s.players[0].fuel = 0;
  s.players[0].usedCardIds = ['trailblaze_monopoly'];
  play(s, 0, 'trailblaze_monopoly');
  assert(s.players[0].fuel === 4, '2 个无名客 → 4 燃料');
}

console.log('测试 7：开拓力——4 燃料换 2 费');
{
  const s = setup();
  s.players[0].fuel = 4;
  const c = give(s, 0, 'trailblaze_power');
  s.players[0].energy = 5;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].fuel === 0, '消耗4燃料');
  assert(s.players[0].energy === 7, '回复2费');
}

console.log('测试 8：开拓力——燃料不足时什么也不发生');
{
  const s = setup();
  s.players[0].fuel = 3;
  const c = give(s, 0, 'trailblaze_power');
  s.players[0].energy = 5;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].fuel === 3 && s.players[0].energy === 5, '燃料不足 → 原样不动');
}

console.log('测试 9：拓星闪击——抽4费角色并-2费');
{
  const s = setup();
  s.players[0].deck = [E.makeCard('neutral_scout'), E.makeCard('march_7th'), E.makeCard('dan_heng')];
  play(s, 0, 'star_flash');
  const got = s.players[0].hand[0];
  assert(got.defId === 'march_7th', '抽到 4 费角色（跳过不是4费的）');
  assert(E.effectiveCost(got, 0) === 2, '4费 → 2费');
}

console.log('测试 10：拓星闪击——抓到姬子·启行额外-2并+1/+1');
{
  const s = setup();
  s.players[0].deck = [E.makeCard('himeko_departure')];
  play(s, 0, 'star_flash');
  const got = s.players[0].hand[0];
  assert(got.defId === 'himeko_departure', '抽到姬子·启行');
  assert(E.effectiveCost(got, 0) === 0, '4费 → -2 → -2，实际 0 费');
  assert(got.attack === E.CARD_DEFS['himeko_departure'].attack + 1, '额外+1攻');
}

console.log('全部通过');
