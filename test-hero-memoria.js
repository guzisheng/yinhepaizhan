/**
 * 翁法罗斯英雄纪 —— 流光忆庭测试
 *
 * 覆盖：死亡的葬仪·遐蝶 / 波吕刻斯 / 裁断的金织·阿格莱雅 / 衣匠 /
 *       万帷网 / 死亡，敬请安眠 / 你好，世界
 * 重点：牌手掉血减费（单次向下取整）、双人舞、死毒、忆灵召唤、分配伤害。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-memoria.js');
require('./cards-starhunter.js'); // 死毒遇到「效果免疫」时用银狼·lv999 验证

const deck = new Array(40).fill('neutral_scout');

function setup() {
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: '忆庭', nameB: '对手', factionA: 'memoria' });
  E.beginGame(s, { shuffle: false });
  s.players[0].hand = [];
  s.players[1].hand = [];
  s.players[0].energy = 10;
  s.players[0].memory = 0;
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

console.log('测试 1：遐蝶——牌手掉血按「单次」减费，向下取整');
{
  const s = setup();
  const c = give(s, 0, 'char_titan_xiadie');
  assert(E.effectiveCost(c, 0) === 4, '基础 4 费');
  E.FX.damage(s, 1, 0, null, 5);
  assert(c.costMod === -2 && E.effectiveCost(c, 0) === 2, '一次掉 5 → 减 2 费');
  E.FX.damage(s, 1, 0, null, 3);
  assert(c.costMod === -3, '再一次掉 3 → 只减 1（floor(3/2)），不是累计 8/2');
}

console.log('测试 2：遐蝶——入场召唤波吕刻斯并进入双人舞');
{
  const s = setup();
  s.players[0].usedCardIds = ['char_titan_xiadie'];
  const c = play(s, 0, 'char_titan_xiadie');
  const wisp = onField(s, 0, 'pollux')[0];
  assert(!!wisp, '召唤波吕刻斯');
  assert(c.duetPartnerUid === wisp.uid && wisp.duetPartnerUid === c.uid, '双方进入双人舞');
  assert(s.players[0].memory === 4, '累计4忆质');
}

console.log('测试 3：遐蝶——进阶打2（含牌手），消耗4忆质让波吕刻斯进阶');
{
  const s = setup();
  s.players[0].usedCardIds = ['char_titan_xiadie'];
  const c = play(s, 0, 'char_titan_xiadie');
  const wisp = onField(s, 0, 'pollux')[0];
  const foe = E.makeCard('neutral_scout');
  foe.health = 6;
  foe.maxHealth = 6;
  s.players[1].field.push(foe);
  E.CARD_DEFS['char_titan_xiadie'].onAdvance(s, 0, c);
  // 遐蝶进阶打2，波吕刻斯的「进阶时」再打2，所以角色一共吃 4 点
  assert(foe.health === 2, '遐蝶2点 + 波吕刻斯进阶2点 = 4 点');
  assert(s.players[1].leaderHp === 18, '牌手只吃遐蝶那 2 点');
  assert(s.players[0].memory === 2, '消耗4忆质，波吕刻斯进阶又回2忆质');
  assert(wisp.evolved === true, '波吕刻斯进阶');
}

console.log('测试 4：死毒——影之诗「必杀」，交战后无论是否击杀都效果破坏交战角色');
{
  const s = setup();
  s.players[0].usedCardIds = ['char_titan_xiadie'];
  const c = play(s, 0, 'char_titan_xiadie');
  c.canAttack = true;
  const foe = E.makeCard('neutral_scout');
  foe.health = 9;
  foe.maxHealth = 9;
  s.players[1].field.push(foe);
  // 波吕刻斯不在场，避免双人舞追击干扰本次断言
  s.players[0].field = s.players[0].field.filter(function (x) { return x.uid === c.uid; });
  E.attack(s, 0, c.uid, foe.uid);
  const dmg = s.log.filter(function (l) { return l.type === 'damage' && l.uid === foe.uid; }).pop();
  assert(dmg && dmg.amount === 4, '只造成4点伤害（9 血打不死）');
  assert(s.players[1].field.indexOf(foe) < 0, '没被打死也被效果破坏');
}

console.log('测试 4b：死毒——攻击带死毒的角色时，自己也会被破坏');
{
  const s = setup();
  const guard = E.makeCard('char_titan_xiadie');
  guard.canAttack = false;
  guard.health = 20;
  guard.maxHealth = 20;
  s.players[1].field.push(guard);
  const mine = E.makeCard('neutral_scout');
  mine.attack = 1;
  mine.health = 12;
  mine.maxHealth = 12;
  mine.canAttack = true;
  s.players[0].field.push(mine);
  E.attack(s, 0, mine.uid, guard.uid);
  assert(s.players[1].field.indexOf(guard) >= 0, '攻击者没有死毒 → 守方活下来');
  assert(s.players[0].field.indexOf(mine) < 0, '守方带死毒 → 攻击者被效果破坏');
}

console.log('测试 4c：死毒——遇到「效果免疫」时破坏不生效');
{
  const s = setup();
  s.players[0].usedCardIds = ['char_titan_xiadie'];
  const c = play(s, 0, 'char_titan_xiadie');
  c.canAttack = true;
  const wolf = E.makeCard('silver_wolf_999');
  wolf.health = 20;
  wolf.maxHealth = 20;
  s.players[1].field.push(wolf);
  s.players[0].field = s.players[0].field.filter(function (x) { return x.uid === c.uid; });
  E.attack(s, 0, c.uid, wolf.uid);
  assert(s.players[1].field.indexOf(wolf) >= 0, '效果免疫的角色不会被死毒破坏');
}

console.log('测试 5：波吕刻斯——常态无法攻击，效果攻击触发全体2伤与忆质');
{
  const s = setup();
  E.FX.summon(s, 0, 'pollux', 1);
  const wisp = onField(s, 0, 'pollux')[0];
  assert(E.canAttack(s, 0, wisp.uid) === false, '常态无法攻击');
  const foe = E.makeCard('neutral_scout');
  foe.health = 5;
  foe.maxHealth = 5;
  s.players[1].field.push(foe);
  s.players[0].memory = 0;
  E.CARD_DEFS['pollux'].onEffectAttack(s, 0, wisp);
  assert(foe.health === 3, '对所有敌方角色造成2点');
  assert(s.players[0].memory === 2, '累积2忆质');
}

console.log('测试 6：波吕刻斯——退场时分配4点伤害，优先给角色');
{
  const s = setup();
  s.players[0].usedCardIds = ['pollux'];
  E.FX.summon(s, 0, 'pollux', 1);
  const wisp = onField(s, 0, 'pollux')[0];
  const foe = E.makeCard('neutral_scout');
  foe.health = 3;
  foe.maxHealth = 3;
  s.players[1].field.push(foe);
  s.players[1].leaderHp = 20;
  E.leaveField(s, 0, wisp, 'destroyed');
  assert(foe.health <= 0, '3血角色被分配伤害打死');
  assert(s.players[1].leaderHp === 19, '剩下1点溢出到牌手');
}

console.log('测试 7：阿格莱雅——消耗2忆质召唤衣匠并双人舞，攻击时按衣匠数量打');
{
  const s = setup();
  s.players[0].memory = 4;
  s.players[0].usedCardIds = ['aglaea'];
  const c = play(s, 0, 'aglaea');
  const maker = onField(s, 0, 'dressmaker')[0];
  assert(!!maker, '召唤衣匠');
  assert(c.duetPartnerUid === maker.uid, '与衣匠进入双人舞');
  assert(s.players[0].memory === 2, '消耗2忆质');
  const foe = E.makeCard('neutral_scout');
  foe.health = 8;
  foe.maxHealth = 8;
  s.players[1].field.push(foe);
  E.CARD_DEFS['aglaea'].onAttack(s, 0, c);
  assert(foe.health === 7, '1个衣匠 → 对敌方角色打1点');
  assert(s.players[1].leaderHp === 20, '只打角色，不打牌手');
}

console.log('测试 8：阿格莱雅——退场时衣匠全消失，每个累积2忆质');
{
  const s = setup();
  s.players[0].memory = 4;
  s.players[0].usedCardIds = ['aglaea'];
  const c = play(s, 0, 'aglaea');
  assert(onField(s, 0, 'dressmaker').length === 1, '入场消耗2忆质召唤1个衣匠');
  E.CARD_DEFS['aglaea'].onAdvance(s, 0, c);
  assert(onField(s, 0, 'dressmaker').length === 2, '进阶再消耗2忆质召唤第2个衣匠');
  assert(s.players[0].memory === 0, '忆质正好用完');
  const makers = onField(s, 0, 'dressmaker').length;
  E.leaveField(s, 0, c, 'destroyed');
  assert(onField(s, 0, 'dressmaker').length === 0, '衣匠全部消失');
  assert(s.players[0].memory === makers * 2, '每消失一个衣匠累积2忆质');
}

console.log('测试 9：衣匠——效果攻击时自己+1/+1，阿格莱雅也+1/+1');
{
  const s = setup();
  s.players[0].memory = 4;
  s.players[0].usedCardIds = ['aglaea'];
  const owner = play(s, 0, 'aglaea');
  const maker = onField(s, 0, 'dressmaker')[0];
  E.CARD_DEFS['dressmaker'].onEffectAttack(s, 0, maker);
  assert(maker.attack === 2 && maker.health === 2, '衣匠自己+1/+1');
  assert(owner.attack === 3 && owner.health === 7, '阿格莱雅+1/+1');
}

console.log('测试 10：万帷网——召唤忆灵时获得突进并累积2忆质');
{
  const s = setup();
  s.players[0].memory = 0;
  play(s, 0, 'myriad_veil');
  E.FX.summon(s, 0, 'dressmaker', 1);
  const maker = onField(s, 0, 'dressmaker')[0];
  assert(maker.canAttack === true, '忆灵获得突进（可攻击角色）');
  assert(s.players[0].memory === 2, '累积2忆质');
  E.FX.summon(s, 0, 'neutral_scout', 1);
  assert(s.players[0].memory === 2, '非忆灵不触发');
}

console.log('测试 11：死亡，敬请安眠——全场4伤、抽4费角色、自己吃4点');
{
  const s = setup();
  const mine = E.makeCard('neutral_scout');
  mine.health = 9;
  mine.maxHealth = 9;
  s.players[0].field.push(mine);
  const foeA = E.makeCard('neutral_scout');
  foeA.health = 4;
  foeA.maxHealth = 4;
  const foeB = E.makeCard('neutral_scout');
  foeB.health = 7;
  foeB.maxHealth = 7;
  s.players[1].field.push(foeA, foeB);
  s.players[0].deck = [E.makeCard('anaxa'), E.makeCard('neutral_bullet')];
  s.players[0].leaderHp = 15;
  s.players[0].memory = 0;
  s.players[0].usedCardIds = ['death_sleep_well'];
  play(s, 0, 'death_sleep_well');
  assert(s.players[1].field.indexOf(foeA) < 0, '4血敌方角色被清掉');
  assert(foeB.health === 3, '7血角色剩3');
  assert(mine.health === 5, '我方角色同样吃4点（双向）');
  assert(s.players[0].hand.some(function (c) { return c.defId === 'anaxa'; }), '抽到一张4费角色');
  assert(s.players[0].leaderHp === 11, '自己受到4点伤害');
  assert(s.players[0].memory === 4, '累积4忆质');
}

console.log('测试 12：你好，世界——抽费用最高的卡并把费用减半');
{
  const s = setup();
  s.players[0].memory = 10;
  s.players[0].deck = [E.makeCard('neutral_scout'), E.makeCard('aglaea'), E.makeCard('curio_owl')];
  const c = give(s, 0, 'hello_world');
  assert(E.getDef(c).memoryCost === 10, '以10忆质为费用，不花费用');
  E.playCard(s, 0, c.uid);
  const got = s.players[0].hand[0];
  assert(got.defId === 'aglaea', '拿到费用最高的阿格莱雅（7费）');
  assert(E.effectiveCost(got, 0) === 4, '7费 → 3费（减半向下取整后 7-3=4）');
  assert(s.players[0].memory === 0, '消耗10忆质');
}

console.log('全部通过');
