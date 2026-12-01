/**
 * 翁法罗斯英雄纪 —— 星核猎手测试
 *
 * 覆盖：可能性·黑域的帝王·银狼lv999 / 繁育的破茧 / 繁育的孑遗 / 真蛰虫 /
 *       终末时刻 / 终末的群猫 / 可能性·「大黑幕」
 * 重点：0 费条件、抗性叠加、按标签清场、场上变形、洗回牌组重抽。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-starhunter.js');

const deck = new Array(40).fill('neutral_scout');

function setup() {
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: '猎手', nameB: '对手' });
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

console.log('测试 1：黑域的帝王——场上没有银狼·lv999 时打出不起');
{
  const s = setup();
  const c = give(s, 0, 'silver_wolf_emperor');
  assert(E.effectiveCost(c, 0) === 999, '卡面 999 费，正常情况下打不出');
  assert(E.canPlay(s, 0, c.uid) === false, '费用不够 → 不能打出');
}

console.log('测试 2：黑域的帝王——场上有银狼·lv999 时变为 0 费');
{
  const s = setup();
  const wolf = E.makeCard('silver_wolf_999');
  s.players[0].field.push(wolf);
  const c = give(s, 0, 'silver_wolf_emperor');
  assert(E.effectiveCost(c, 0) === 0, '有银狼·lv999 → 0 费');
  assert(s.players[1].field.length === 0, '（对手空场）');
  s.players[0].energy = 0;
  assert(E.canPlay(s, 0, c.uid) === true, '0 费可以打出');
}

console.log('测试 3：黑域的帝王——入场让银狼进预见区并清场，每破坏一张对敌方牌手1点');
{
  const s = setup();
  const wolf = E.makeCard('silver_wolf_999');
  s.players[0].field.push(wolf);
  const mate = E.makeCard('neutral_scout');
  s.players[0].field.push(mate);
  const foeA = E.makeCard('neutral_scout');
  s.players[1].field.push(foeA);
  const c = play(s, 0, 'silver_wolf_emperor', wolf.uid);
  assert(s.players[0].field.indexOf(wolf) < 0 &&
    s.players[0].foresight.indexOf(wolf) >= 0, '指定的银狼·lv999 加入预见区');
  assert(s.players[0].field.indexOf(mate) < 0 && s.players[1].field.indexOf(foeA) < 0,
    '场上其他角色/道具牌全部被破坏');
  // 被破坏：mate + foeA = 2 张，对敌方牌手造成 2 点
  assert(s.players[1].leaderHp === 18, '每破坏一张对敌方牌手造成 1 点伤害');
  assert(c.attack === 9 && c.health === 9, '自身身材保持 9/9（不再+1/+1）');
}

console.log('测试 4：黑域的帝王——无法被效果消失/破坏/选中，但可以受伤和洗回牌组');
{
  const s = setup();
  const wolf = E.makeCard('silver_wolf_999');
  s.players[0].field.push(wolf);
  const c = play(s, 0, 'silver_wolf_emperor', wolf.uid);
  assert(E.CARD_DEFS.silver_wolf_emperor.untargetable === true, '无法被效果选中');
  assert(E.FX.destroy(s, 1, c.uid) === false, '无法被效果破坏');
  assert(E.FX.vanishCard(s, 1, c.uid) === false, '无法被效果消失');
  assert(E.FX.damage(s, 1, 0, c, 5) === 5 && c.health === 4, '可以被造成伤害（无伤害免疫）');
  assert(E.FX.shuffleIntoDeck(s, c.uid) === true, '可以被洗回牌组（不再免疫洗回）');
}

console.log('测试 5：黑域的帝王——回合结束洗回牌组并把预见区银狼召唤上场');
{
  const s = setup();
  const wolf = E.makeCard('silver_wolf_999');
  s.players[0].field.push(wolf);
  const c = play(s, 0, 'silver_wolf_emperor', wolf.uid);
  assert(s.players[0].foresight.indexOf(wolf) >= 0, '入场后银狼在预见区');
  s.active = 0;
  E.endTurn(s);
  assert(s.players[0].field.indexOf(c) < 0 &&
    s.players[0].deck.indexOf(c) >= 0, '回合结束帝王洗回牌组');
  assert(s.players[0].field.indexOf(wolf) >= 0 &&
    s.players[0].foresight.indexOf(wolf) < 0, '预见区银狼被召唤至场上');
}

console.log('测试 5b：黑域的帝王——被翻开时从牌组检索银狼·lv999 到手牌');
{
  const s = setup();
  const wolf = E.makeCard('silver_wolf_999');
  s.players[0].deck.push(wolf);
  E.CARD_DEFS.silver_wolf_emperor.onReveal(s, 0);
  assert(s.players[0].hand.indexOf(wolf) >= 0 &&
    s.players[0].deck.indexOf(wolf) < 0, '银狼从牌组进入手牌（不是凭空生成）');
  assert(E.CARD_DEFS.silver_wolf_emperor.keywords.indexOf('rush') < 0, '不再带突袭');
}

console.log('测试 6：繁育的破茧——被翻开时召唤真蛰虫，打出时把手牌流萤变形');
{
  const s = setup();
  E.CARD_DEFS['breeding_breakout'].onReveal(s, 0);
  assert(onField(s, 0, 'true_stingbug').length === 1, '被翻开时召唤真蛰虫');
  const fly = give(s, 0, 'firefly');
  play(s, 0, 'breeding_breakout', fly.uid);
  const relic = s.players[0].hand.find(function (c) { return c.defId === 'breeding_relict'; });
  assert(!!relic, '流萤被变形为繁育的孑遗');
  assert(relic.uid === fly.uid, '保留原 uid');
}

console.log('测试 7：繁育的孑遗——入场把场上其他角色变成真蛰虫');
{
  const s = setup();
  const a = E.makeCard('neutral_scout');
  s.players[0].field.push(a);
  const b = E.makeCard('neutral_scout');
  s.players[1].field.push(b);
  E.FX.summon(s, 0, 'breeding_relict', 1);
  assert(E.getDef(a).type === 'follower' && a.defId === 'true_stingbug', '我方角色变成真蛰虫');
  assert(b.defId === 'true_stingbug', '敌方角色同样变成真蛰虫');
  assert(a.attack === 2 && a.health === 1, '身材按真蛰虫重置');
}

console.log('测试 8：真蛰虫——退场时对所有角色和牌手造成1点');
{
  const s = setup();
  E.FX.summon(s, 0, 'true_stingbug', 1);
  const bug = onField(s, 0, 'true_stingbug')[0];
  const foe = E.makeCard('neutral_scout');
  foe.health = 4;
  foe.maxHealth = 4;
  s.players[1].field.push(foe);
  s.players[0].leaderHp = 20;
  s.players[1].leaderHp = 20;
  E.leaveField(s, 0, bug, 'destroyed');
  assert(foe.health === 3, '敌方角色吃1点');
  assert(s.players[0].leaderHp === 19 && s.players[1].leaderHp === 19, '双方牌手各吃1点');
}

console.log('测试 9：终末时刻——被翻开时回到手牌');
{
  const s = setup();
  const c = E.makeCard('final_moment');
  s.players[0].foresight.push(c);
  E.CARD_DEFS['final_moment'].onReveal(s, 0, c);
  assert(s.players[0].hand.indexOf(c) >= 0, '从预见区回到手牌');
  assert(s.players[0].foresight.indexOf(c) < 0, '预见区里不再有它');
}

console.log('测试 9b：终末时刻——从牌库翻开时回手，不能被塞回预见区');
{
  const s = setup();
  const c = E.makeCard('final_moment');
  s.players[0].deck.unshift(c);
  E.FX.revealTop(s, 0, 1, { mode: 'use' });
  assert(s.players[0].hand.indexOf(c) >= 0, '从牌库翻开后进入手牌');
  assert(s.players[0].foresight.indexOf(c) < 0, '不会同时留在预见区');
}

console.log('测试 10：终末时刻——打出手牌与预见区互换');
{
  const s = setup();
  const h = give(s, 0, 'neutral_scout');
  const f = E.makeCard('curio_owl');
  s.players[0].foresight = [f];
  play(s, 0, 'final_moment');
  assert(s.players[0].foresight.indexOf(h) >= 0, '抽到的手牌进了预见区');
  assert(s.players[0].hand.indexOf(f) >= 0, '预见区的牌进了手牌');
}

console.log('测试 10b：终末时刻——玩家可以指定预见区和手牌各换哪张');
{
  const s = setup();
  s.players[0].interactive = true;
  const f1 = E.makeCard('curio_owl'), f2 = E.makeCard('curio_owl');
  s.players[0].foresight.push(f1, f2);
  const h1 = give(s, 0, 'neutral_scout');
  const h2 = give(s, 0, 'neutral_bullet');
  const fm = give(s, 0, 'final_moment');
  E.playCard(s, 0, fm.uid);
  assert(!!s.pendingForesightChoice, '先弹出预见区选择');
  E.resolveForesightChoice(s, [f2.uid]);
  assert(!!s.pendingHandChoice, '再弹出手牌选择');
  assert(s.pendingHandChoice.cards.indexOf(f2) < 0, '刚换进来的那张不能再被换回去');
  E.resolveHandChoice(s, [h1.uid]);
  assert(s.players[0].hand.indexOf(f2) >= 0 && s.players[0].hand.indexOf(h1) < 0,
    '指定的预见区牌进手牌，指定的手牌离手');
  assert(s.players[0].foresight.indexOf(h1) >= 0 && s.players[0].foresight.indexOf(f2) < 0,
    '两张确实对调了');
  assert(s.players[0].hand.indexOf(h2) >= 0 && s.players[0].foresight.indexOf(f1) >= 0,
    '没选中的牌不动');
}

console.log('测试 11：终末的群猫——入场复制一张，退场翻开一张');
{
  const s = setup();
  s.players[0].usedCardIds = ['final_cats'];
  play(s, 0, 'final_cats');
  assert(onField(s, 0, 'final_cats').length === 2, '入场召唤一张同名卡');
  s.players[0].deck = [E.makeCard('neutral_scout'), E.makeCard('neutral_bullet')];
  const cat = onField(s, 0, 'final_cats')[0];
  const before = s.players[0].foresight.length;
  E.leaveField(s, 0, cat, 'destroyed');
  assert(s.players[0].foresight.length > before || s.players[0].hand.length > 0, '退场翻开了一张牌');
}

console.log('测试 12：大黑幕——入场双方手牌洗回牌组再抽回来');
{
  const s = setup();
  s.players[0].deck = new Array(10).fill(0).map(function () { return E.makeCard('neutral_scout'); });
  s.players[1].deck = new Array(10).fill(0).map(function () { return E.makeCard('neutral_scout'); });
  s.players[0].hand = [E.makeCard('neutral_bullet'), E.makeCard('neutral_bullet')];
  s.players[1].hand = [E.makeCard('neutral_bullet'), E.makeCard('neutral_bullet'), E.makeCard('neutral_bullet')];
  play(s, 0, 'big_black_curtain');
  assert(s.players[0].hand.length === 2, '我方抽回等量（2张）');
  assert(s.players[1].hand.length === 3, '敌方抽回等量（3张）');
}

console.log('测试 13：大黑幕——标签齐全（可能性 / 天才 / 绝灭大君）');
{
  const def = E.CARD_DEFS['big_black_curtain'];
  ['可能性', '天才', '绝灭大君'].forEach(function (t) {
    assert(def.traits.indexOf(t) >= 0, '带「' + t + '」标签');
  });
}

console.log('全部通过');
