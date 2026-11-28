const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
require('./cards-starhunter.js');

function makeGame() {
  const s = E.createGame(new Array(30).fill('neutral_scout'), new Array(30).fill('neutral_scout'),
    { nameA: '猎手', nameB: '学者', factionA: 'starhunter' });
  E.beginGame(s, { shuffle: false });
  s.players[0].deck = [];
  s.players[0].hand.length = 0;
  return s;
}
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}
function put(s, p, defId) {
  const c = E.makeCard(defId);
  s.players[p].field.push(c);
  return c;
}

console.log('测试 1：支离入场造成伤害并让刃获得噬血');
{
  const s = makeGame();
  s.players[0].energy = 10;
  const blade = put(s, 0, 'blade_thousand');
  const foe = put(s, 1, 'neutral_scout');
  const foe2 = put(s, 1, 'neutral_scout');
  foe.health = foe.maxHealth = 20;
  foe2.health = foe2.maxHealth = 20;
  foe.attack = foe2.attack = 0;
  const relic = E.makeCard('blade_relic');
  s.players[0].hand.push(relic);
  E.playCard(s, 0, relic.uid);
  assert(foe.health === 18 && foe2.health === 18, '入场对敌方所有角色造成2点伤害');
  assert(blade.keywords.indexOf('lifesteal') >= 0, '我方支离千冶·刃获得噬血');
  const atk = blade.attack, hp = blade.health, maxHp = blade.maxHealth;
  blade.canAttack = true;
  E.attack(s, 0, blade.uid, foe.uid);
  assert(blade.attack === atk + 1 && blade.health === hp + 1 && blade.maxHealth === maxHp + 1,
    '刃攻击后获得+1/+1');
  // 支离写的是「退场效果」，只有被破坏才发动；消失不触发
  E.FX.vanishCard(s, 0, relic.uid);
  assert(!s.players[0].hand.some(c => c.defId === 'blade_thousand'), '消失不触发退场效果');
  const relic2 = E.makeCard('blade_relic');
  s.players[0].field.push(relic2);
  E.leaveField(s, 0, relic2, 'destroyed');
  assert(s.players[0].hand.some(c => c.defId === 'blade_thousand'), '被破坏退场将一张刃加入手牌');
}

console.log('测试 2：银狼·lv999 入场随机加入两张幻造');
{
  const s = makeGame();
  s.players[0].energy = 10;
  const lv = E.makeCard('silver_wolf_999');
  s.players[0].hand.push(lv);
  E.playCard(s, 0, lv.uid);
  const phantom = s.players[0].hand.filter(c => c.defId.indexOf('phantom_') === 0);
  assert(phantom.length === 2, '随机加入两张幻造');
  assert(phantom[0].defId !== phantom[1].defId, '两张幻造不重复');
  assert(phantom.every(c => ['phantom_bomb', 'phantom_bean', 'phantom_sword'].indexOf(c.defId) >= 0),
    '幻造来自指定三选一');
}

console.log('测试 3：效果入场的 lv999 不能攻击牌手');
{
  const s = makeGame();
  E.FX.summon(s, 0, 'silver_wolf_999', 1);
  const lv = s.players[0].field[0];
  assert(lv.noLeaderAttack === true, '被效果入场时打脸限制生效');
  assert(E.canHitLeader(s, 0, lv.uid) === false, '不能攻击敌方牌手');
  assert(lv.keywords.indexOf('rush') >= 0 && lv.keywords.indexOf('guard') >= 0, '保留突袭与守护');
  assert(lv.effectProof === true, '无法被指定效果破坏');
}

console.log('测试 4：lv999 被翻开与攻击时按预见区数量打伤害');
{
  const s = makeGame();
  const lv = E.makeCard('silver_wolf_999');
  for (let i = 0; i < 4; i++) s.players[0].foresight.push(E.makeCard('script_page'));
  const a = put(s, 1, 'neutral_scout');
  const b = put(s, 1, 'neutral_scout');
  a.health = a.maxHealth = 20;
  b.health = b.maxHealth = 20;
  E.FX.addToForesight(s, 0, lv, true);
  assert(a.health === 18 && b.health === 18, '被翻开时按预见区一半（4/2=2）造成群体伤害');

  const lv2 = put(s, 0, 'silver_wolf_999');
  lv2.canAttack = true;
  const weak = put(s, 1, 'neutral_scout');
  weak.health = weak.maxHealth = 1;
  const hpBefore = s.players[1].leaderHp;
  E.attack(s, 0, lv2.uid, weak.uid);
  assert(s.players[1].leaderHp < hpBefore, '攻击时效果造成敌方角色退场后打脸1点');
}

console.log('测试 5：幻造牌进入预见区改为免费自动使用');
{
  const s = makeGame();
  s.players[0].energy = 0;
  s.players[0].evolveLeft = 0;
  const bomb = E.makeCard('phantom_bomb');
  E.FX.addToForesight(s, 0, bomb, true);
  assert(s.players[0].foresight.indexOf(bomb) < 0, '爆炸蛋不留在预见区');
  assert(s.players[1].leaderHp === 18, '爆炸蛋对敌方牌手造成2点');
  assert(s.players[0].evolveLeft === 1, '爆炸蛋回复一次进阶次数');
  assert(s.players[0].energy === 0, '自动使用不消耗能量');
}
{
  const s = makeGame();
  const foe = put(s, 1, 'neutral_scout');
  foe.health = foe.maxHealth = 10;
  const lv = put(s, 0, 'silver_wolf_999');
  lv.canAttack = false;
  const bean = E.makeCard('phantom_bean');
  E.FX.addToForesight(s, 0, bean, true);
  assert(foe.health === 6, '怪味豆对敌方角色造成4点');
  assert(lv.canAttack === true, '怪味豆回复银狼·lv999一次攻击次数');
  assert(s.players[0].foresight.indexOf(bean) < 0, '怪味豆不留在预见区');
}
{
  const s = makeGame();
  const a = put(s, 1, 'neutral_scout');
  const b = put(s, 1, 'neutral_scout');
  a.health = a.maxHealth = 20;
  b.health = b.maxHealth = 20;
  s.players[1].leaderHp = 15;
  s.players[0].deck = [E.makeCard('neutral_scout'), E.makeCard('neutral_scout')];
  const handBefore = s.players[0].hand.length;
  const sword = E.makeCard('phantom_sword');
  E.FX.addToForesight(s, 0, sword, true);
  assert(a.health === 17 && b.health === 17, '超大剑对所有敌方角色造成3点');
  assert(s.players[1].leaderHp === 12, '超大剑对敌方牌手造成3点');
  assert(s.players[0].hand.length === handBefore + 1, '超大剑抽一张牌');
  assert(s.players[0].foresight.indexOf(sword) < 0, '超大剑不留在预见区');
}

console.log('幻造与支离测试全部通过');
