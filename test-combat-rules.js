/**
 * 攻击规则测试：突击（rush）/ 极速（storm）/ 进阶的突进
 *
 * 影之诗规则：
 *  - 普通角色入场当回合不能攻击。
 *  - 突击（rush）：入场当回合可以攻击**敌方角色**，但不能攻击牌手。
 *  - 极速（storm）：入场当回合可以攻击任何目标，包括牌手。
 *  - 进阶给角色「突进」：本回合入场的角色进阶后可以攻击敌方角色，但仍不能攻击牌手。
 *  - 角色下个回合开始后，突击的限制自动解除，可以正常打牌手。
 *  - 已经攻击过的角色不会因为进阶而恢复攻击次数。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
require('./cards-starhunter.js');
require('./cards-neutral.js');

function setup() {
  const s = E.createGame(
    globalThis.GALAXY_SCHOLAR_DECK.slice(),
    globalThis.GALAXY_SCHOLAR_DECK.slice(),
    { nameA: '我方', nameB: '对手' }
  );
  E.beginGame(s, { shuffle: false });
  return s;
}

let passed = 0;
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  passed++;
  console.log('  ok - ' + msg);
}
function put(s, p, id) {
  const c = E.makeCard(id);
  s.players[p].field.push(c);
  const def = E.getDef(c);
  c.canAttack = true;            // 视为已在场（可攻击）
  c.enteredThisTurn = false;
  c.enteredTurn = -1;            // 不是本回合入场
  return c;
}
function putFresh(s, p, id) {
  // 本回合入场
  const c = E.makeCard(id);
  s.players[p].field.push(c);
  c.canAttack = true;
  c.enteredThisTurn = true;
  c.enteredTurn = s.turn;
  return c;
}
function toEvolveTurn(s, p) {
  let guard = 0;
  while (!s.players[p].evolveEnabled && guard++ < 20) E.endTurn(s);
  if (s.active !== p) E.endTurn(s);
  s.players[p].energy = 10;
  return s;
}

// ---------------------------------------------------------------------------
console.log('测试 1：突击角色入场当回合只能打角色');
{
  const s = setup();
  s.players[0].energy = 10;
  const cake = E.makeCard('cat_cake');   // 原表 2/1/1：1 攻 1 血突击
  s.players[0].hand.push(cake);
  E.playCard(s, 0, cake.uid);

  assert(cake.canAttack === true, '突击角色入场当回合就能攻击');
  assert(E.enteredThisTurn(s, cake) === true, '被识别为本回合入场');
  assert(E.canHitLeader(s, 0, cake.uid) === false, 'canHitLeader 判定不能打牌手');

  const enemy = put(s, 1, 'neutral_scout');
  enemy.health = 5; enemy.maxHealth = 5;
  let blocked = false;
  try { E.attack(s, 0, cake.uid, null); } catch (e) { blocked = true; }
  assert(blocked, '直接攻击牌手被拒绝');

  E.attack(s, 0, cake.uid, enemy.uid);
  assert(enemy.health === 4, '攻击敌方角色成功（猫猫糕 1 攻）');
}

console.log('测试 2：突击角色下个回合可以打牌手');
{
  const s = setup();
  s.players[0].energy = 10;
  const cake = E.makeCard('cat_cake');
  s.players[0].hand.push(cake);
  E.playCard(s, 0, cake.uid);
  const dummy = put(s, 1, 'neutral_scout');
  dummy.attack = 0;          // 别让猫猫糕（1 血）被反击打死
  dummy.health = 5;
  E.attack(s, 0, cake.uid, dummy.uid);

  E.endTurn(s);   // 对手回合
  E.endTurn(s);   // 回到我方
  assert(E.enteredThisTurn(s, cake) === false, '新回合不再是「本回合入场」');
  assert(cake.canAttack === true, '新回合可以攻击');
  assert(E.canHitLeader(s, 0, cake.uid) === true, '新回合可以攻击牌手');
  const hp = s.players[1].leaderHp;
  E.attack(s, 0, cake.uid, null);
  assert(s.players[1].leaderHp === hp - cake.attack, '打脸成功');
}

console.log('测试 3：极速角色入场当回合就能打牌手');
{
  const s = setup();
  const storm = putFresh(s, 0, 'blade_thousand');  // 支离千冶·刃：极速+守护
  assert(storm.keywords.indexOf('storm') >= 0, '该角色带极速');
  assert(E.canHitLeader(s, 0, storm.uid) === true, '极速角色可以打牌手');
  const hp = s.players[1].leaderHp;
  E.attack(s, 0, storm.uid, null);
  assert(s.players[1].leaderHp === hp - storm.attack, '极速角色入场当回合打脸成功');
}

// ---------------------------------------------------------------------------
console.log('测试 4：本回合入场的角色进阶后仍不能打牌手');
{
  const s = toEvolveTurn(setup(), 0);
  s.players[0].energy = 10;
  const c = E.makeCard('neutral_scout');
  s.players[0].hand.push(c);
  E.playCard(s, 0, c.uid);
  assert(c.canAttack === false, '普通角色入场当回合不能攻击');
  assert(E.canEvolve(s, 0, c.uid) === true, '可以进阶');

  E.evolve(s, 0, c.uid);
  assert(c.evolved === true, '已进阶');
  assert(c.canAttack === true, '进阶后可以攻击（获得突进）');
  assert(E.canHitLeader(s, 0, c.uid) === false, '进阶后仍不能攻击牌手');

  let blocked = false;
  try { E.attack(s, 0, c.uid, null); } catch (e) { blocked = true; }
  assert(blocked, '试图打脸被拒绝');

  const enemy = putFresh(s, 1, 'neutral_scout');
  enemy.health = 6; enemy.maxHealth = 6;
  E.attack(s, 0, c.uid, enemy.uid);
  assert(enemy.health === 6 - c.attack, '进阶后可以攻击敌方角色');
}

console.log('测试 5：上回合就在场的角色进阶后可以打牌手');
{
  const s = toEvolveTurn(setup(), 0);
  const c = put(s, 0, 'neutral_scout');   // 已在场，非本回合入场
  assert(E.canHitLeader(s, 0, c.uid) === true, '进阶前本来就能打牌手');
  E.evolve(s, 0, c.uid);
  assert(E.canHitLeader(s, 0, c.uid) === true, '进阶不剥夺打脸能力');
  const hp = s.players[1].leaderHp;
  E.attack(s, 0, c.uid, null);
  assert(s.players[1].leaderHp === hp - c.attack, '打脸成功');
}

console.log('测试 6：进阶不恢复已攻击角色的攻击次数');
{
  const s = toEvolveTurn(setup(), 0);
  const c = put(s, 0, 'neutral_scout');
  E.attack(s, 0, c.uid, null);     // 先攻击一次
  assert(c.attackedThisTurn === true, '本回合已攻击过');
  assert(E.canAttack(s, 0, c.uid) === false, '攻击后不能再次攻击');

  E.evolve(s, 0, c.uid);
  assert(E.canAttack(s, 0, c.uid) === false, '进阶后仍然不能再次攻击');
  assert(c.canAttack === false, '进阶没有把 canAttack 重置为 true');
}

console.log('测试 7：进阶当回合的突进角色，下回合恢复打脸能力');
{
  const s = toEvolveTurn(setup(), 0);
  s.players[0].energy = 10;
  const c = E.makeCard('neutral_scout');
  s.players[0].hand.push(c);
  E.playCard(s, 0, c.uid);
  E.evolve(s, 0, c.uid);
  assert(E.canHitLeader(s, 0, c.uid) === false, '进阶当回合不能打牌手');

  E.endTurn(s);
  E.endTurn(s);
  assert(E.canHitLeader(s, 0, c.uid) === true, '下个回合可以打牌手');
}

console.log('测试 8：守护仍然优先（突击角色也要先撞墙）');
{
  const s = toEvolveTurn(setup(), 0);
  s.players[0].energy = 10;
  const c = E.makeCard('cat_cake');
  s.players[0].hand.push(c);
  E.playCard(s, 0, c.uid);

  const guard = putFresh(s, 1, 'shaomai_dog');  // 守护
  const normal = putFresh(s, 1, 'neutral_scout');
  let blocked = false;
  try { E.attack(s, 0, c.uid, normal.uid); } catch (e) { blocked = true; }
  assert(blocked, '有守护时不能攻击非守护角色');
  E.attack(s, 0, c.uid, guard.uid);
  assert(true, '攻击守护角色成功');
}

console.log('\n攻击规则测试全部通过（' + passed + ' 项断言）');
