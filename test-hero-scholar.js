/**
 * 翁法罗斯英雄纪 —— 银河学者测试
 *
 * 覆盖：晨昏的医师·雅辛忒丝 / 小伊卡 / 赞达尔·壹·桑原 /
 *       全知亦是无知 / 模拟宇宙 / 呜呜伯
 * 重点：研究进度当奶量与身材、开局必上手、标签清场、奇物连抽、生命上限削减。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');

const deck = new Array(40).fill('neutral_scout');

function setup() {
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: '学者', nameB: '对手', factionA: 'scholar' });
  E.beginGame(s, { shuffle: false });
  s.players[0].hand = [];
  s.players[1].hand = [];
  s.players[0].energy = 10;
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

console.log('测试 1：雅辛忒丝——研究进度当奶量，超过5额外抽牌并堆研究');
{
  const s = setup();
  s.players[0].leaderHp = 10;
  const c = give(s, 0, 'char_titan_yaxinthesi');
  c.research = 3;
  s.players[0].deck = [E.makeCard('neutral_scout'), E.makeCard('neutral_scout')];
  E.playCard(s, 0, c.uid);
  assert(s.players[0].leaderHp === 13, '回复3点（=研究进度）');
  assert(s.players[0].hand.length === 0, '研究进度不大于5，不抽牌');

  const s2 = setup();
  s2.players[0].leaderHp = 10;
  const d = give(s2, 0, 'char_titan_yaxinthesi');
  d.research = 6;
  s2.players[0].deck = [E.makeCard('thought_experiment'), E.makeCard('neutral_scout')];
  s2.players[0].hand = [d];
  E.playCard(s2, 0, d.uid);
  assert(s2.players[0].leaderHp === 16, '回复6点');
  const drawn = s2.players[0].hand[0];
  assert(s2.players[0].hand.length === 1 && drawn.research === 1, '额外抽1张且给手牌+1研究');
}

console.log('测试 2：雅辛忒丝——进阶召唤小伊卡并按研究一半加身材');
{
  const s = setup();
  const c = give(s, 0, 'char_titan_yaxinthesi');
  c.research = 9;
  s.players[0].energy = 10;
  E.playCard(s, 0, c.uid);
  E.CARD_DEFS['char_titan_yaxinthesi'].onAdvance(s, 0, c);
  const ica = onField(s, 0, 'little_ica')[0];
  assert(!!ica, '召唤小伊卡');
  assert(ica.attack === 5 && ica.health === 5, '9研究 → +4/+4（2/2 → 5/5）');
}

console.log('测试 3：小伊卡——掉血时回血并给手牌堆研究');
{
  const s = setup();
  E.FX.summon(s, 0, 'little_ica', 1);
  const ica = onField(s, 0, 'little_ica')[0];
  s.players[0].leaderHp = 12;
  s.players[0].hand = [E.makeCard('thought_experiment')];
  E.FX.damage(s, 1, 0, ica, 1);
  assert(s.players[0].leaderHp === 13, '血量下降 → 牌手回1点');
  assert(s.players[0].hand[0].research === 1, '同时给所有手牌+1研究');
}

console.log('测试 4：桑原——携带时起始手牌必定有一张');
{
  const s = setup();
  const d = deck.slice();
  d[39] = 'zandar_sangyuan';
  const s2 = E.createGame(d, deck.slice(), { nameA: '学者', nameB: '对手', factionA: 'scholar' });
  E.beginGame(s2, { shuffle: false });
  assert(s2.players[0].hand.some(function (c) { return c.defId === 'zandar_sangyuan'; }), '开局手上必有桑原');
  const count = s2.players[0].deck.filter(function (c) { return c.defId === 'zandar_sangyuan'; }).length;
  assert(count === 0, '牌库里不再重复留一张');
  assert(s2.players[0].hand.length === 5, '起始手牌数量不变（4张开局 + 回合开始抽1，是换位不是多抽）');
}

console.log('测试 5：桑原——研究进度正好42时直接获胜');
{
  const s = setup();
  const c = give(s, 0, 'zandar_sangyuan');
  c.research = 41;
  E.playCard(s, 0, c.uid);
  assert(s.winner === null, '41 不满足条件');

  const s2 = setup();
  const d = give(s2, 0, 'zandar_sangyuan');
  d.research = 42;
  E.playCard(s2, 0, d.uid);
  assert(s2.winner === 0 && s2.phase === 'over', '42 研究进度 → 获得战斗胜利');
  const over = s2.log.filter(function (l) { return l.type === 'gameover'; }).pop();
  assert(over && over.reason === 'research42', '日志记录 research42');
}

console.log('测试 6：桑原——带天才标签，且需要研究进度');
{
  const def = E.CARD_DEFS['zandar_sangyuan'];
  assert(def.traits.indexOf('天才') >= 0, '带「天才」标签');
  assert(def.keywords.indexOf('research') >= 0, '带研究进度');
  assert(def.guaranteeOpeningHand === true, '声明开局必上手');
}

console.log('测试 7：全知亦是无知——按相同标签清场，每破坏一个堆1研究');
{
  const s = setup();
  const a = E.makeCard('titan_tribbie');
  const b = E.makeCard('titan_prince_mydei');
  const c = E.makeCard('neutral_scout');
  s.players[1].field.push(a, b, c);
  s.players[0].hand = [E.makeCard('thought_experiment')];
  play(s, 0, 'omniscience_is_ignorance', a.uid);
  assert(s.players[1].field.indexOf(a) < 0 && s.players[1].field.indexOf(b) < 0, '两张泰坦一起被破坏');
  assert(s.players[1].field.indexOf(c) >= 0, '没有共同标签的角色不受影响');
  // 使用法术本身会先给手牌 +1 研究，再加上破坏 2 个的 +2
  assert(s.players[0].hand[0].research === 3, '使用法术+1、破坏2个+2 → 手牌共+3研究');
}

console.log('测试 8：模拟宇宙——研究进度≥10 时费用-2');
{
  const s = setup();
  const c = E.makeCard('simulated_universe');
  assert(E.effectiveCost(c, 0) === 6, '基础6费');
  c.research = 10;
  assert(E.effectiveCost(c, 0) === 4, '研究10 → 4费');
  c.research = 9;
  assert(E.effectiveCost(c, 0) === 6, '研究9 → 还是6费');
}

console.log('测试 9：模拟宇宙——回合开始抽奇物，负面奇物自动消失重抽');
{
  const s = setup();
  E.FX.summon(s, 0, 'simulated_universe', 1);
  const amulet = onField(s, 0, 'simulated_universe')[0];
  s.players[0].deck = [
    E.makeCard('curio_negative_macguffin'),
    E.makeCard('curio_good_cookie'),
    E.makeCard('neutral_scout')
  ];
  s.players[0].hand = [];
  E.CARD_DEFS['simulated_universe'].onTurnStart(s, 0, amulet);
  const names = s.players[0].hand.map(function (c) { return c.defId; });
  assert(names.indexOf('curio_good_cookie') >= 0, '负面奇物被丢掉后抽到了普通奇物');
  assert(names.indexOf('curio_negative_macguffin') < 0, '负面奇物没有留在手上');
  const cookie = s.players[0].hand.find(function (c) { return c.defId === 'curio_good_cookie'; });
  assert(cookie.costMod === -1, '抽到的奇物费用-1');
}

console.log('测试 10：呜呜伯——入场洗一张进牌库并削敌方生命上限');
{
  const s = setup();
  s.players[0].deck = [E.makeCard('neutral_scout')];
  s.players[1].leaderHp = 20;
  E.FX.summon(s, 0, 'wubbaboo', 1);
  assert(s.players[0].deck.some(function (c) { return c.defId === 'wubbaboo'; }), '洗了一张呜呜伯进牌库');
  assert(s.players[1].leaderMaxHp === 18, '敌方生命上限 -2');
  assert(s.players[1].leaderHp === 18, '当前血量一起被压到新上限');
}

console.log('测试 11：呜呜伯——按研究进度自动进阶，进阶再洗两张');
{
  const s = setup();
  const c = give(s, 0, 'wubbaboo');
  c.research = 8;
  s.players[0].deck = [E.makeCard('neutral_scout')];
  E.playCard(s, 0, c.uid);
  const w = onField(s, 0, 'wubbaboo')[0];
  assert(w.evolved === true, '研究≥8 → 自动进阶');
  const copies = s.players[0].deck.filter(function (x) { return x.defId === 'wubbaboo'; }).length;
  assert(copies === 3, '打出时洗1张 + 进阶洗2张 = 牌库3张');
}

console.log('测试 12：呜呜伯——研究不足8时不自动进阶');
{
  const s = setup();
  const c = give(s, 0, 'wubbaboo');
  c.research = 7;
  s.players[0].deck = [E.makeCard('neutral_scout')];
  E.playCard(s, 0, c.uid);
  assert(onField(s, 0, 'wubbaboo')[0].evolved !== true, '研究7 → 不进阶');
}

console.log('全部通过');
