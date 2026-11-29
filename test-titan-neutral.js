/**
 * 翁法罗斯英雄纪（中立 · 泰坦）测试
 *
 * 覆盖：不死的王储 / 门径之三叉 / 绯红之酿 / 未送达的神谕 /
 *       「纷争」·天谴之矛 / 残破的烈阳·卡厄斯兰那
 * 重点：牌手回血钩子、延迟召唤、同名计数进阶、牌组选牌、光环回收、0 费打出限制。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');

const deck = new Array(40).fill('neutral_scout');

function setup() {
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: 'A', nameB: 'B' });
  E.beginGame(s, { shuffle: false });
  s.players[0].hand = [];
  s.players[1].hand = [];
  s.players[0].energy = 10;
  s.players[0].leaderHp = 15;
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
function countOnField(s, p, defId) {
  return s.players[p].field.filter(c => c.defId === defId).length;
}

console.log('测试 1：不死的王储——打出回血，自己吃回血钩子 +1/+1');
{
  const s = setup();
  const c = play(s, 0, 'titan_prince_mydei');
  assert(s.players[0].leaderHp === 16, '打出效果回复牌手 1 点');
  assert(c.attack === 3 && c.health === 3, '回血触发自身 +1/+1（2/2 → 3/3）');
  E.FX.healLeader(s, 0, 1);
  E.FX.healLeader(s, 0, 1);
  assert(c.attack === 5 && c.health === 5, '每回合前 3 次回血各 +1/+1');
  E.FX.healLeader(s, 0, 1);
  assert(c.attack === 5, '第 4 次回血不再加（每回合上限 3 次）');
}

console.log('测试 2：不死的王储——满血治疗不触发，且每回合计数重置');
{
  const s = setup();
  s.players[0].leaderHp = 20;
  const c = play(s, 0, 'titan_prince_mydei');
  assert(c.attack === 2, '满血时治疗不产生回血，不 +1/+1');
  E.FX.healLeader(s, 0, 1);
  assert(c.attack === 2, '仍然满血，仍不触发');
  s.players[0].leaderHp = 10;
  s.turn += 1;
  E.FX.healLeader(s, 0, 1);
  assert(c.attack === 3, '换回合后重新计数，可以再吃');
}

console.log('测试 3：不死的王储——退场预约「下下个回合」复活，且同时只存在一个');
{
  const s = setup();
  const c = play(s, 0, 'titan_prince_mydei');
  s.players[0].turnsTaken = 5;
  E.leaveField(s, 0, c, 'destroyed');
  assert(s.players[0].delayedSummons.length === 1, '退场效果预约了一次召唤');
  assert(s.players[0].delayedSummons[0].atTurn === 7, '预约的是下下个回合（5+2）');
  // 第 6 回合还不到（startTurn 内部会把 turnsTaken +1）
  s.active = 0;
  E.startTurn(s);
  assert(s.players[0].turnsTaken === 6, '现在是自己的第 6 回合');
  assert(countOnField(s, 0, 'titan_prince_mydei') === 0, '下个回合还没回来');
  // 第 7 回合回来
  s.active = 0;
  E.startTurn(s);
  assert(s.players[0].turnsTaken === 7, '推进到第 7 回合');
  assert(countOnField(s, 0, 'titan_prince_mydei') === 1, '下下个回合开始时召唤回来');
  assert(s.players[0].delayedSummons.length === 0, '队列已清空');
}

console.log('测试 4：不死的王储——进阶获得极速并回血');
{
  const s = setup();
  const c = play(s, 0, 'titan_prince_mydei');
  s.active = 0;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 1;
  s.players[0].evolvedThisTurn = false;
  E.evolve(s, 0, c.uid);
  assert(c.keywords.indexOf('storm') >= 0, '进阶效果：获得极速');
  assert(c.canAttack === true, '进阶当回合可以攻击');
  assert(s.players[0].leaderHp === 17, '进阶效果：回复 1 点（15→16→17）');
}

console.log('测试 5：门径之三叉——打出召唤 2 个，场上凑满 3 个');
{
  const s = setup();
  const c = play(s, 0, 'titan_tribbie');
  assert(countOnField(s, 0, 'titan_tribbie') === 3, '本体 + 召唤 2 个 = 场上 3 个');
  assert(c.attack === 1 && c.health === 1, '本体 1/1');
}

console.log('测试 6：门径之三叉——同名不足 3 个不能进阶，满 3 个免进阶次数');
{
  const s = setup();
  const solo = E.makeCard('titan_tribbie');
  s.players[0].field.push(solo);
  s.active = 0;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 3;
  s.players[0].evolvedThisTurn = false;
  assert(E.canEvolve(s, 0, solo.uid) === false, '只有 1 个同名：无法进阶');
  // 补到 3 个
  s.players[0].field.push(E.makeCard('titan_tribbie'), E.makeCard('titan_tribbie'));
  assert(E.canEvolve(s, 0, solo.uid) === true, '满 3 个同名：可以进阶');
  const epBefore = s.players[0].evolveLeft;
  E.evolve(s, 0, solo.uid);
  assert(s.players[0].evolveLeft === epBefore, '免进阶次数（EP 不减）');
}

console.log('测试 7：门径之三叉——进阶效果让同名全体进阶并检索一张');
{
  const s = setup();
  s.players[0].field = [];
  const a = E.makeCard('titan_tribbie');
  const b = E.makeCard('titan_tribbie');
  const c = E.makeCard('titan_tribbie');
  s.players[0].field.push(a, b, c);
  s.players[0].deck = [E.makeCard('neutral_scout'), E.makeCard('neutral_bullet')];
  s.active = 0;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 1;
  s.players[0].evolvedThisTurn = false;
  E.evolve(s, 0, a.uid);
  assert(a.evolved && b.evolved && c.evolved, '场上三个同名全部进阶');
  assert(s.players[0].hand.length === 1, '随后检索一张卡加入手牌');
  assert(s.players[0].deck.length === 1, '牌组少了一张');
}

console.log('测试 8：门径之三叉——回合开始回 1 血（每个同名各触发一次）');
{
  const s = setup();
  s.players[0].field = [];
  s.players[0].field.push(E.makeCard('titan_tribbie'));
  s.players[0].leaderHp = 12;
  s.active = 0;
  E.startTurn(s);
  assert(s.players[0].leaderHp === 13, '回合开始回复 1 点');
}

console.log('测试 9：绯红之酿——手牌少时回复两次并抽 2');
{
  const s = setup();
  s.players[0].hand = [];
  s.players[0].deck = new Array(10).fill(0).map(() => E.makeCard('neutral_scout'));
  play(s, 0, 'neutral_crimson_brew');
  assert(s.players[0].leaderHp === 19, '回复 4 点（15→19）');
  assert(s.players[0].hand.length === 2, '抽 2 张');
}

console.log('测试 10：绯红之酿——手牌多于 5 张时只有基础回复');
{
  const s = setup();
  while (s.players[0].hand.length < 6) s.players[0].hand.push(E.makeCard('neutral_scout'));
  play(s, 0, 'neutral_crimson_brew');
  assert(s.players[0].leaderHp === 17, '只回复 2 点');
  assert(s.players[0].hand.length === 6, '打出后仍有 6 张，超过 5 张所以不抽牌');
}

console.log('测试 11：未送达的神谕——把指定卡放到牌库顶');
{
  const s = setup();
  const a = E.makeCard('neutral_scout');
  const b = E.makeCard('neutral_bullet');
  s.players[0].deck = [a, b];
  s.players[0].interactive = true;
  s.players[0].turnsTaken = 0;          // 进阶未解锁：不抽牌
  play(s, 0, 'neutral_undelivered_oracle');
  assert(!!s.pendingDeckChoice, '弹出牌组选择');
  assert(s.pendingDeckChoice.cards.length === 2, '候选是整副牌组');
  E.resolveDeckChoice(s, b.uid);
  assert(s.players[0].deck[0].uid === b.uid, '被选中的卡置于牌库顶');
  assert(s.players[0].hand.length === 0, '进阶未解锁：不抽牌');
}

console.log('测试 12：未送达的神谕——进阶已解锁时置顶后抽一张');
{
  const s = setup();
  const a = E.makeCard('neutral_scout');
  const b = E.makeCard('neutral_bullet');
  s.players[0].deck = [a, b];
  s.players[0].turnsTaken = 5;          // 进阶已解锁
  play(s, 0, 'neutral_undelivered_oracle');
  assert(s.players[0].hand.length === 1, '抽了一张（非交互时自动取候选第一张）');
  assert(s.players[0].hand[0].uid === a.uid, '抽到手的是被置顶那张');
}

console.log('测试 13：「纷争」·天谴之矛——光环给所有我方角色 +1/+1');
{
  const s = setup();
  const fast = E.makeCard('neutral_scout');
  fast.attack = 2; fast.health = 2; fast.maxHealth = 2;
  fast.keywords.push('storm');
  const slow = E.makeCard('neutral_scout');
  slow.attack = 2; slow.health = 2; slow.maxHealth = 2;
  s.players[0].field.push(fast, slow);
  const spear = play(s, 0, 'neutral_spear_of_strife');
  assert(fast.attack === 3 && slow.attack === 3, '在场角色各 +1/+1');
  assert(fast.extraAttacks === 1, '极速角色额外获得一次攻击');
  assert(slow.extraAttacks === 0, '非极速角色不获得');
  // 新入场的角色也吃光环
  const late = E.makeCard('neutral_scout');
  late.attack = 2; late.health = 2; late.maxHealth = 2;
  s.players[0].field.push(late);
  E.emit(s, 'enter');
  // 直接用 playCard 走完整入场流程更真实
  const late2 = give(s, 0, 'neutral_scout');
  s.players[0].energy = 10;
  E.playCard(s, 0, late2.uid);
  assert(late2.attack === 2, '新入场角色吃到光环（1/1 → 2/2）');
  // 离场收回
  E.leaveField(s, 0, spear, 'expired');
  assert(fast.attack === 2 && slow.attack === 2, '光环离场后身材收回');
}

console.log('测试 14：「纷争」·天谴之矛——退场抽一张');
{
  const s = setup();
  s.players[0].deck = new Array(5).fill(0).map(() => E.makeCard('neutral_scout'));
  const spear = play(s, 0, 'neutral_spear_of_strife');
  const before = s.players[0].hand.length;
  E.leaveField(s, 0, spear, 'destroyed');
  assert(s.players[0].hand.length === before + 1, '退场效果抽一张');
}

console.log('测试 15：卡厄斯兰那——12 费且仅能在 0 费时打出');
{
  const s = setup();
  const c = give(s, 0, 'titan_caeslana');
  s.players[0].energy = 10;
  assert(E.effectiveCost(c, 0) === 12, '基础 12 费');
  assert(E.canPlay(s, 0, c.uid) === false, '12 费时不能打出');
  c.costMod = -12;
  assert(E.effectiveCost(c, 0) === 0, '减到 0 费');
  assert(E.canPlay(s, 0, c.uid) === true, '0 费时可以打出');
}

console.log('测试 16：卡厄斯兰那——我方泰坦退场时手牌里减费');
{
  const s = setup();
  const c = give(s, 0, 'titan_caeslana');
  const titan = E.makeCard('titan_tribbie');
  s.players[0].field.push(titan);
  E.leaveField(s, 0, titan, 'destroyed');
  assert(E.effectiveCost(c, 0) === 11, '泰坦退场 → 手牌里的卡厄斯兰那 12→11');
  const titan2 = E.makeCard('titan_prince_mydei');
  s.players[0].field.push(titan2);
  E.leaveField(s, 0, titan2, 'destroyed');
  assert(E.effectiveCost(c, 0) === 10, '再来一个泰坦 → 10');
}

console.log('测试 17：卡厄斯兰那——入场全体 3 伤，退场召唤新生的烈阳');
{
  const s = setup();
  s.players[1].leaderHp = 20;
  const foeA = E.makeCard('neutral_scout'); foeA.health = 5; foeA.maxHealth = 5;
  const foeB = E.makeCard('neutral_scout'); foeB.health = 5; foeB.maxHealth = 5;
  s.players[1].field.push(foeA, foeB);
  const c = give(s, 0, 'titan_caeslana');
  s.players[0].energy = 10;
  c.costMod = -12;
  E.playCard(s, 0, c.uid);
  assert(foeA.health === 2 && foeB.health === 2, '对所有敌方角色造成 3 点');
  assert(s.players[1].leaderHp === 17, '「所有敌人」含敌方牌手，牌手也吃 3 点');
  E.leaveField(s, 0, c, 'destroyed');
  assert(countOnField(s, 0, 'titan_newborn_caeslana') === 1, '退场召唤新生的烈阳');
}

console.log('测试 18：新生的烈阳——入场抽泰坦，退场召回本体');
{
  const s = setup();
  s.players[0].deck = [E.makeCard('titan_tribbie'), E.makeCard('neutral_scout')];
  s.players[0].field = [];
  E.FX.summon(s, 0, 'titan_newborn_caeslana', 1);
  assert(s.players[0].hand.some(c => c.defId === 'titan_tribbie'), '入场时抽取一张泰坦');
  const nb = s.players[0].field.find(c => c.defId === 'titan_newborn_caeslana');
  E.leaveField(s, 0, nb, 'destroyed');
  assert(countOnField(s, 0, 'titan_caeslana') === 1, '退场召回残破的烈阳');
}

console.log('测试 19：「敌人」含敌方牌手 —— 敌方空场也要打牌手');
{
  const s = setup();
  s.players[1].field = [];
  s.players[1].leaderHp = 20;
  E.FX.damageAllEnemies(s, 0, 2, true);
  assert(s.players[1].leaderHp === 18, '空场时「所有敌人」只落到牌手身上');
  const foe = E.makeCard('neutral_scout'); foe.health = 6; foe.maxHealth = 6;
  s.players[1].field.push(foe);
  E.FX.damageAllEnemies(s, 0, 2, true);
  assert(foe.health === 4 && s.players[1].leaderHp === 16, '有角色时角色和牌手一起挨');
  // 卡面写「所有敌方角色」的才是纯角色 AOE
  E.FX.damageAllEnemies(s, 0, 2);
  assert(foe.health === 2 && s.players[1].leaderHp === 16, '「所有敌方角色」不打牌手');
}

console.log('测试 20：牌手裂伤 —— 回合开始造成 1 点伤害并减少 1 层');
{
  const s = setup();
  s.players[1].leaderHp = 20;
  s.players[1].leaderWound = 0;
  E.FX.grantWound(s, 0, null, 2);
  assert(s.players[1].leaderWound === 2, '牌手裂伤叠到 2 层');
  assert(s.players[1].leaderHp === 20, '挂裂伤当回合不掉血');
  E.FX.tickAilments(s, 1);
  assert(s.players[1].leaderHp === 19 && s.players[1].leaderWound === 1, '回合开始掉 1 血，层数 -1');
  E.FX.tickAilments(s, 1);
  assert(s.players[1].leaderHp === 18 && s.players[1].leaderWound === 0, '第二回合再掉 1，层数归零');
  E.FX.tickAilments(s, 1);
  assert(s.players[1].leaderHp === 18, '层数归零后不再掉血');
  E.FX.grantWound(s, 0, null, 1);
  assert(s.players[1].leaderWound === 1, '可继续叠加');
}

console.log('测试 20b：灼烧 —— 固定 1 点伤害并减少 1 层');
{
  const s = setup();
  const foe = E.makeCard('neutral_scout');
  foe.health = 10; foe.maxHealth = 10; foe.burn = 2;
  s.players[1].field.push(foe);
  s.players[1].leaderHp = 20;
  s.players[1].leaderBurn = 2;
  E.FX.tickAilments(s, 1);
  assert(foe.health === 9 && foe.burn === 1, '角色灼烧 2 层 → 掉 1 血、层数 -1');
  assert(s.players[1].leaderHp === 19 && s.players[1].leaderBurn === 1,
    '牌手灼烧 2 层 → 掉 1 血、层数 -1');
  E.FX.tickAilments(s, 1);
  assert(foe.health === 8 && foe.burn === 0, '角色灼烧归零');
  assert(s.players[1].leaderHp === 18 && s.players[1].leaderBurn === 0, '牌手灼烧归零');
}

console.log('全部通过');
