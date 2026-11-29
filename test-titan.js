/**
 * 翁法罗斯英雄纪（仙舟联盟 · 泰坦）测试
 *
 * 覆盖：王棋 / 刻律德菈 / 海瑟音 / 王火铸棋 / 游鱼之乐 / 清风伴曳石
 * 重点校验四条新规则：裂伤、场上消失、效果置入手牌钩子、泰坦的协作门槛。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-xianzhou.js');
require('./cards-starhunter.js');

const deck = new Array(40).fill('neutral_scout');

function setup() {
  const s = E.createGame(deck.slice(), deck.slice(), {
    nameA: '仙舟', nameB: '对手', factionA: 'xianzhou'
  });
  E.beginGame(s, { shuffle: false });
  s.players[0].hand = [];
  s.players[1].hand = [];
  s.players[0].energy = 10;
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

console.log('测试 1：王棋是 1/1 突袭召唤物，退场抽牌并回费');
{
  const s = setup();
  s.players[0].energy = 5;
  const qi = E.makeCard('wang_qi');
  s.players[0].field.push(qi);
  assert(E.getDef(qi).type === 'follower' && qi.attack === 1 && qi.health === 1, '王棋是 1/1 角色');
  assert(qi.keywords.indexOf('rush') >= 0, '王棋带突袭');
  assert(E.getDef(qi).traits.indexOf('召唤物') >= 0, '王棋是召唤物');
  const handBefore = s.players[0].hand.length;
  E.leaveField(s, 0, qi, 'destroyed');
  assert(s.players[0].hand.length === handBefore + 1, '退场时抽一张牌');
  assert(s.players[0].energy === 6, '退场时回复 1 点费用');
}

console.log('测试 2：刻律德菈——协作不足 10 时只是 1/1，不能进阶');
{
  const s = setup();
  // 角色入场本身会 +1 协作，所以这里给 8，打出后是 9，仍差 1 点
  s.players[0].cooperation = 8;
  const c = play(s, 0, 'char_titan_ceridra');
  assert(s.players[0].cooperation === 9, '入场后协作 9，仍不足 10');
  assert(c.evolved !== true, '协作 9：不自动进阶');
  assert(c.attack === 1 && c.health === 1, '协作 9：保持 1/1');
  assert(!s.players[0].hand.some(x => x.defId === 'wang_qi'), '协作 9：不给王棋');
  assert(E.canEvolve(s, 0, c.uid) === false, '常态无法进阶（noEvolve）');
}

console.log('测试 3：刻律德菈——协作 10 时自动进阶，给王棋并检索低费角色');
{
  const s = setup();
  // 打出后入场 +1 → 正好 10，验证门槛包含自身
  s.players[0].cooperation = 9;
  // 牌库里安排一张 2 费角色，验证「不高于2费的角色牌」检索
  s.players[0].deck = [
    E.makeCard('char_titan_heserion'),
    E.makeCard('jingliu')
  ];
  const c = play(s, 0, 'char_titan_ceridra');
  assert(c.evolved === true, '协作 10：自动进阶');
  assert(c.attack === 2 && c.health === 2, '自动进阶 +1/+1');
  assert(s.players[0].field.filter(x => x.defId === 'wang_qi').length === 1, '进阶时召唤一张王棋');
  assert(s.players[0].hand.some(x => x.defId === 'wang_qi'), '并把一张王棋加入手牌');
  const got = s.players[0].hand.find(x => x.defId === 'char_titan_heserion');
  assert(!!got, '抽到不高于 2 费的角色牌');
  assert(got && got.extraAttacks === 1, '抽到的角色获得一回合攻击 2 次');
  assert(!s.players[0].hand.some(x => x.defId === 'jingliu'), '高费角色不被检索');
}

console.log('测试 4：海瑟音——效果置入手牌时 +1/+1（抽牌不算）');
{
  const s = setup();
  const c = E.makeCard('char_titan_heserion');
  assert(c.attack === 1 && c.health === 1, '基础 1/1');
  s.players[0].hand.push(c);
  E.FX.addToHand(s, 0, 'char_titan_heserion', 1);
  const added = s.players[0].hand.filter(x => x.defId === 'char_titan_heserion').pop();
  assert(added.attack === 2 && added.health === 2, '效果加入手牌 → 2/2');
  assert(c.attack === 1, '已有的同名卡不受影响（每张牌独立）');
  // 抽牌不算"效果加入手牌"
  s.players[0].deck = [E.makeCard('char_titan_heserion')];
  E.FX.draw(s, 0, 1);
  const drawn = s.players[0].hand.filter(x => x.defId === 'char_titan_heserion').pop();
  assert(drawn.attack === 1, '抽牌不触发 +1/+1');
}

console.log('测试 4b：海瑟音——被检索/翻选/复制入手也要 +1/+1');
{
  // 条件检索（drawFromDeckWhere）
  const s = setup();
  s.players[0].deck = [E.makeCard('char_titan_heserion')];
  const got = E.FX.drawFromDeckWhere(s, 0, function (def) {
    return def.id === 'char_titan_heserion';
  }, 1, 'test');
  assert(!!got && got.attack === 2 && got.health === 2, '从牌组检索出来的海瑟音是 2/2');
}
{
  // 通用检索原语（searchDeckToHand）
  const s = setup();
  s.players[0].deck = [E.makeCard('char_titan_heserion')];
  E.FX.searchDeckToHand(s, 0, function (card, def) {
    return def.id === 'char_titan_heserion';
  }, 1);
  const got = s.players[0].hand.find(function (c) { return c.defId === 'char_titan_heserion'; });
  assert(!!got && got.attack === 2 && got.health === 2, 'searchDeckToHand 检索出来的也是 2/2');
}
{
  // 翻 N 选 1（神启石镜这类）
  const s = setup();
  s.players[0].deck = [E.makeCard('char_titan_heserion')];
  E.FX.pickFromTop(s, 0, 1, { auto: true });
  const got = s.players[0].hand.find(function (c) { return c.defId === 'char_titan_heserion'; });
  assert(!!got && got.attack === 2 && got.health === 2, '翻开选中的海瑟音也是 2/2');
}
{
  // 复制入手 / 牌底抽牌
  const s = setup();
  const copied = E.FX.copyToHand(s, 0, 'char_titan_heserion');
  assert(copied.attack === 2 && copied.health === 2, '复制进手牌的海瑟音也是 2/2');
  s.players[0].deck = [E.makeCard('char_titan_heserion')];
  const bottom = E.FX.drawBottom(s, 0);
  assert(bottom.defId === 'char_titan_heserion' && bottom.attack === 2, '从牌底抽到的海瑟音也是 2/2');
}

console.log('测试 5：海瑟音——打出时给敌方全体挂裂伤，协作 10 再 +1/+1');
{
  const s = setup();
  const foeA = E.makeCard('neutral_scout'); foeA.health = 5; foeA.maxHealth = 5;
  const foeB = E.makeCard('neutral_scout'); foeB.health = 5; foeB.maxHealth = 5;
  s.players[1].field.push(foeA, foeB);
  s.players[0].cooperation = 10;
  const c = play(s, 0, 'char_titan_heserion');
  assert(foeA.wound === 1 && foeB.wound === 1, '敌方所有角色各 +1 裂伤');
  assert(c.attack === 2 && c.health === 2, '协作 10：再 +1/+1');
  assert(c.keywords.indexOf('lifesteal') >= 0, '带噬血');
  assert(c.keywords.indexOf('rush') >= 0, '带突袭');
}

console.log('测试 6：裂伤每回合造成 1 点伤害并减少 1 层');
{
  const s = setup();
  const foe = E.makeCard('neutral_scout');
  foe.health = 10; foe.maxHealth = 10;
  foe.wound = 2;
  s.players[1].field.push(foe);
  s.players[1].energy = 0;
  E.FX.tickAilments(s, 1);
  assert(foe.health === 9, '裂伤 2 层 → 掉 1 血');
  assert(foe.wound === 1, '裂伤层数 -1');
  E.FX.tickAilments(s, 1);
  assert(foe.health === 8 && foe.wound === 0, '第二回合再掉 1 血，层数归零');
  E.FX.tickAilments(s, 1);
  assert(foe.health === 8, '层数归零后不再掉血');
}

console.log('测试 7：王火铸棋——使敌方角色消失（不触发退场效果），并给王棋');
{
  const s = setup();
  const foe = E.makeCard('neutral_scout');
  s.players[1].field.push(foe);
  play(s, 0, 'titan_fire_chess', foe.uid);
  assert(s.players[1].field.indexOf(foe) < 0, '目标从场上消失');
  assert(s.players[1].graveyard.indexOf(foe) >= 0, '进入弃牌区');
  assert(s.players[0].hand.some(x => x.defId === 'wang_qi'), '随后获得一张王棋');
}

console.log('测试 8：王火铸棋——消失不触发「退场效果」，只触发「退场时」');
{
  const s = setup();
  const marks = [];
  E.registerCards([{
    id: 'test_vanish_probe', name: '消失探针', type: 'follower', cost: 1,
    attack: 1, health: 1,
    text: '测试用',
    onLeave: function () { marks.push('onLeave'); },
    onExit: function () { marks.push('onExit'); }
  }]);
  const probe = E.makeCard('test_vanish_probe');
  s.players[1].field.push(probe);
  play(s, 0, 'titan_fire_chess', probe.uid);
  assert(marks.indexOf('onExit') >= 0, '触发退场时');
  assert(marks.indexOf('onLeave') < 0, '不触发退场效果');
}

console.log('测试 9：王火铸棋的消失被抗性挡下（effectProof）');
{
  const s = setup();
  const wolf = E.makeCard('silver_wolf_999');
  wolf.effectProof = true;
  s.players[1].field.push(wolf);
  play(s, 0, 'titan_fire_chess', wolf.uid);
  assert(s.players[1].field.indexOf(wolf) >= 0, '抗性角色不会被效果消失');
}

console.log('测试 10：游鱼之乐——+1/+1，协作达标则进阶');
{
  const s = setup();
  const t = E.makeCard('char_titan_heserion');
  s.players[0].field.push(t);
  s.players[0].cooperation = 0;
  play(s, 0, 'titan_joy_of_fish', t.uid);
  assert(t.attack === 2 && t.health === 2, '+1/+1');
  assert(t.evolved !== true, '协作不足：不进阶');
  // 2 费角色需要协作 4
  s.players[0].cooperation = 4;
  const t2 = E.makeCard('char_titan_ceridra');
  s.players[0].field.push(t2);
  play(s, 0, 'titan_joy_of_fish', t2.uid);
  assert(t2.evolved === true, '协作 4（2费×2）：进阶');
  assert(t2.attack === 3 && t2.health === 3, '先 +1/+1 再进阶 +1/+1');
}

console.log('测试 11：清风伴曳石——抽 2 张 2 费角色并各减 1 费');
{
  const s = setup();
  s.players[0].deck = [
    E.makeCard('char_titan_heserion'),
    E.makeCard('char_titan_ceridra'),
    E.makeCard('jingliu'),
    E.makeCard('neutral_scout')
  ];
  play(s, 0, 'titan_clear_wind');
  const a = s.players[0].hand.find(x => x.defId === 'char_titan_heserion');
  const b = s.players[0].hand.find(x => x.defId === 'char_titan_ceridra');
  assert(!!a && !!b, '抽到两张 2 费角色');
  assert(E.effectiveCost(a, 0) === 1 && E.effectiveCost(b, 0) === 1, '各减 1 费');
  assert(!s.players[0].hand.some(x => x.defId === 'jingliu'), '不抽非 2 费角色');
}

console.log('全部通过');
