/**
 * 进阶（进化）时机测试
 *
 * 规则：**按各自回合数算** —— 先手自己的第 5 回合起、后手自己的第 4 回合起可以进阶。
 * 不能拿全局回合数 state.turn 来算，否则会把先手错算成第 3 回合、后手错算成第 2 回合。
 * 先手拿 2 点 EP，后手拿 3 点 EP（后手补偿）。
 *
 * 另外「不消耗进阶次数」（freeAdvance）和「用燃料代替次数」（advanceWithFuel）
 * 说的都是不占 EP，不代表可以提前进阶，所以门槛对三种方式一律生效。
 * 三种方式都是手动进阶，共用每回合 1 次的限制；只有自动进阶不受此限。
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
require('./cards-starhunter.js');
require('./cards-neutral.js');

let passed = 0;
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  passed++;
  console.log('  ok - ' + msg);
}

function setup() {
  const s = E.createGame(
    globalThis.STAR_TRAIN_DECK.slice(),
    globalThis.STAR_TRAIN_DECK.slice(),
    { nameA: '先手', nameB: '后手' }
  );
  E.beginGame(s, { shuffle: false });
  return s;
}

function put(s, p, id) {
  const c = E.makeCard(id);
  s.players[p].field.push(c);
  c.canAttack = true;
  c.enteredThisTurn = false;
  c.enteredTurn = -1;
  return c;
}

// 推进到「某玩家的自己第 N 回合」
function advanceTo(s, player, ownTurn) {
  let guard = 0;
  while (guard++ < 60) {
    if (s.active === player && s.players[player].turnsTaken === ownTurn) return s;
    E.endTurn(s);
  }
  throw new Error('推进不到目标回合');
}

function canEvolveQuiet(s, p, uid) {
  try { return E.canEvolve(s, p, uid); } catch (e) { return false; }
}

// ---------------------------------------------------------------------------
console.log('测试 1：第 1 回合谁都不能进阶');
{
  const s = setup();
  assert(s.turn === 1 && s.active === 0, '开局是先手第 1 回合（全局第 1 回合）');
  assert(s.players[0].turnsTaken === 1, '先手已计 1 个自己的回合');

  const normal = put(s, 0, 'neutral_scout');
  const free = put(s, 0, 'himeko_departure');   // freeAdvance
  const fuel = put(s, 0, 'trailblazer');        // advanceWithFuel: 2
  s.players[0].fuel = 10;                       // 燃料给足，排除资源因素

  assert(canEvolveQuiet(s, 0, normal.uid) === false, '普通角色第 1 回合不能进阶');
  assert(canEvolveQuiet(s, 0, free.uid) === false, '免次数进阶的「姬子·启行」第 1 回合也不能进阶');
  assert(canEvolveQuiet(s, 0, fuel.uid) === false, '烧燃料进阶的「开拓者」第 1 回合也不能进阶');

  let threw = false;
  try { E.evolve(s, 0, normal.uid); } catch (e) { threw = true; }
  assert(threw, '强行调用进阶会被拒绝');
  assert(normal.evolved === false && normal.attack === 1, '被拒绝的角色没有变化');

  assert(s.players[0].evolveEnabled === false, '第 1 回合进阶未解锁');
  assert(E.evolveGateOpen(s, 0) === false, 'evolveGateOpen 对先手第 1 回合返回 false');

  // 后手第 1 回合（全局第 2 回合）同样不行
  E.endTurn(s);
  assert(s.active === 1 && s.players[1].turnsTaken === 1, '现在轮到后手第 1 回合（全局第 2 回合）');
  const b = put(s, 1, 'neutral_scout');
  assert(canEvolveQuiet(s, 1, b.uid) === false, '后手第 1 回合不能进阶');
}

// ---------------------------------------------------------------------------
console.log('测试 2：先手在「自己的第 5 回合」（全局第 9 回合）解锁');
{
  const s = setup();
  const c = put(s, 0, 'neutral_scout');

  advanceTo(s, 0, 4);
  assert(s.turn === 7, '先手第 4 个自己的回合 = 全局第 7 回合');
  assert(canEvolveQuiet(s, 0, c.uid) === false, '先手第 4 个自己的回合还不能进阶');
  assert(s.players[0].evolveEnabled === false, 'evolveEnabled 仍是 false');

  advanceTo(s, 0, 5);
  assert(s.turn === 9, '先手第 5 个自己的回合 = 全局第 9 回合');
  assert(canEvolveQuiet(s, 0, c.uid) === true, '先手在自己的第 5 回合可以进阶');
  assert(s.players[0].evolveEnabled === true, '进阶已解锁');
  assert(s.players[0].evolveLeft === 2, '先手拿 2 点 EP');
}

// ---------------------------------------------------------------------------
console.log('测试 3：后手在「自己的第 4 回合」（全局第 8 回合）解锁，比先手早一个自己的回合');
{
  const s = setup();
  const c = put(s, 1, 'neutral_scout');

  advanceTo(s, 1, 3);
  assert(canEvolveQuiet(s, 1, c.uid) === false, '后手第 3 个自己的回合还不能进阶');

  advanceTo(s, 1, 4);
  assert(s.turn === 8, '后手第 4 个自己的回合 = 全局第 8 回合');
  assert(canEvolveQuiet(s, 1, c.uid) === true, '后手在自己的第 4 回合可以进阶（后手补偿）');
  assert(s.players[1].evolveLeft === 3, '后手拿 3 点 EP');
}

// ---------------------------------------------------------------------------
console.log('测试 4：进阶的实际效果');
{
  const s = setup();
  const c = put(s, 0, 'neutral_scout');
  const atk = c.attack, hp = c.health;
  advanceTo(s, 0, 5);

  E.evolve(s, 0, c.uid);
  assert(c.evolved === true, '角色进入进阶状态');
  assert(c.attack === atk + 1 && c.health === hp + 1, '进阶 +1/+1');
  assert(c.maxHealth === hp + 1, '血量上限同步 +1');
  assert(s.players[0].evolveLeft === E.MAX_EVOLVE - 1, '普通进阶消耗 1 点进阶次数');
  assert(s.players[0].evolvedThisTurn === true, '本回合已进阶标记打上');
}

// ---------------------------------------------------------------------------
console.log('测试 5：每回合只能普通进阶一次');
{
  const s = setup();
  const a = put(s, 0, 'neutral_scout');
  const b = put(s, 0, 'neutral_scout');
  advanceTo(s, 0, 5);

  E.evolve(s, 0, a.uid);
  assert(canEvolveQuiet(s, 0, b.uid) === false, '同一回合第二个角色不能普通进阶');
  let threw = false;
  try { E.evolve(s, 0, b.uid); } catch (e) { threw = true; }
  assert(threw, '强行进阶第二个角色被拒');

  // 下回合恢复
  E.endTurn(s);
  advanceTo(s, 0, 6);
  assert(canEvolveQuiet(s, 0, b.uid) === true, '下回合又可以进阶了');
}

// ---------------------------------------------------------------------------
console.log('测试 6：免次数进阶不耗 EP，但仍占本回合唯一一次手动进阶');
{
  const s = setup();
  const jz = put(s, 0, 'himeko_departure');   // freeAdvance
  const normal = put(s, 0, 'neutral_scout');
  advanceTo(s, 0, 5);

  const leftBefore = s.players[0].evolveLeft;
  E.evolve(s, 0, jz.uid);
  assert(jz.evolved === true, '姬子·启行进阶成功');
  assert(s.players[0].evolveLeft === leftBefore, '免次数进阶不消耗进阶次数');
  assert(s.players[0].evolvedThisTurn === true, '免次数进阶同样占本回合的手动进阶次数');
  assert(canEvolveQuiet(s, 0, normal.uid) === false, '同一回合不能再进阶一个角色');
  E.restoreEvolve(s, 0);
  assert(canEvolveQuiet(s, 0, normal.uid) === true, '恢复进阶次数后可以再进阶');
}

// ---------------------------------------------------------------------------
console.log('测试 7：烧燃料进阶用燃料顶替次数，但仍占每回合 1 次');
{
  const s = setup();
  const t = put(s, 0, 'trailblazer');   // advanceWithFuel: 2
  advanceTo(s, 0, 5);
  s.players[0].fuel = 5;
  const leftBefore = s.players[0].evolveLeft;

  E.evolve(s, 0, t.uid);
  assert(t.evolved === true, '开拓者进阶成功');
  assert(s.players[0].fuel === 3, '消耗 2 点开拓燃料');
  assert(s.players[0].evolveLeft === leftBefore, '不消耗进阶次数');
  assert(s.players[0].evolvedThisTurn === true, '燃料进阶同样占本回合的手动进阶次数');

  const t2 = put(s, 0, 'trailblazer');
  s.players[0].fuel = 5;
  assert(canEvolveQuiet(s, 0, t2.uid) === false, '燃料足够时同回合第二个角色也不能进阶');
  E.restoreEvolve(s, 0);
  assert(canEvolveQuiet(s, 0, t2.uid) === true, '恢复后可以再进阶');

  // 燃料不足时不能进阶
  s.players[0].fuel = 1;
  assert(canEvolveQuiet(s, 0, t2.uid) === false, '燃料不足时不能烧燃料进阶');
}

// ---------------------------------------------------------------------------
console.log('测试 8：进阶后本回合入场的角色仍不能打牌手（与攻击规则联动）');
{
  const s = setup();
  advanceTo(s, 0, 5);
  s.players[0].energy = 10;
  const c = E.makeCard('neutral_scout');
  s.players[0].hand.push(c);
  E.playCard(s, 0, c.uid);
  // 出场当回合先不能打（普通角色），进阶后才获得突进
  E.evolve(s, 0, c.uid);
  assert(c.evolved === true, '本回合入场的角色进阶成功');
  assert(E.enteredThisTurn(s, c) === true, '它仍是本回合入场的角色');
  assert(E.canHitLeader(s, 0, c.uid) === false, '进阶给的突进不能打牌手');
}


console.log('\n道具不能进阶（角色是角色，道具是道具）');
{
  const s = setup();
  const amulet = put(s, 0, 'curio_prism');       // 时空棱镜，道具
  const follower = put(s, 0, 'trailblazer');     // 开拓者，角色
  s.turn = 9;                                    // 先手自己的第5回合 → 进阶解锁
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  s.players[0].fuel = 5;   // 开拓者是燃料进阶

  assert(E.canEvolve(s, 0, amulet.uid) === false, '道具不能进阶');
  assert(E.canEvolve(s, 0, follower.uid) === true, '同一回合的角色仍可进阶');
  let threw = false;
  try { E.evolve(s, 0, amulet.uid); } catch (e) { threw = true; }
  assert(threw === true, '强行对道具进阶会报错');
  assert(amulet.evolved !== true, '道具没有被标记进阶');
  assert(E.describeAdvanceChoice(s, 0, amulet.uid) === null, '道具没有进阶选择');
}

console.log('\n进阶时机测试全部通过（' + passed + ' 项断言）');
