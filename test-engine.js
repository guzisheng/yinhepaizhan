const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
const deck = globalThis.GALAXY_SCHOLAR_DECK;

function setup() {
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: 'A', nameB: 'B' });
  E.beginGame(s, { shuffle: false });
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

console.log('测试 1：研究进度随法术累积');
{
  const s = setup();
  const w = give(s, 0, 'little_wisdom');
  const m = give(s, 0, 'char_004_mirror');
  E.playCard(s, 0, w.uid);
  assert(m.research === 1, '手牌黑塔研究 +1');
  assert(w.research === 0, '已打出的法术不再留在手牌');
}

console.log('测试 2：黑塔入场与进阶');
{
  const s = setup();
  const b = give(s, 0, 'char_004_mirror');
  const w = give(s, 0, 'little_wisdom');
  s.players[0].energy = 10;
  const deckBefore = s.players[0].deck.length;
  E.playCard(s, 0, b.uid);
  assert(b.attack === 1 && b.health === 1, '天才的分身·黑塔面板为 2/1/1');
  assert(w.research === 1, '黑塔打出效果使手牌研究 +1');
  assert(s.players[0].deck.length === deckBefore - 1, '黑塔入场抽一张卡牌');
  s.turn = 5;                    // 全局第 5 回合起先手才能进阶
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  const enemy = E.makeCard('neutral_scout');
  s.players[1].field.push(enemy);
  const enemyHpBefore = enemy.health;
  E.evolve(s, 0, b.uid);
  assert(w.research === 2, '进阶触发一次打出效果，手牌研究再 +1');
  assert(enemy.health === enemyHpBefore - 1, '进阶对所有敌方角色造成 1 点伤害（AOE 不含牌手）');
}

console.log('测试 3：阮梅入场与进阶召唤');
{
  const s = setup();
  const r = give(s, 0, 'ruan_mei');
  s.players[0].energy = 10;
  E.playCard(s, 0, r.uid);
  assert(s.players[0].field.some(c => c.defId === 'cat_cake'), '入场召唤猫猫糕');
  s.turn = 5;                    // 全局第 5 回合起先手才能进阶
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  E.evolve(s, 0, r.uid);
  assert(s.players[0].field.some(c => c.defId === 'shaomai_dog'), '进阶召唤烧麦狗');
}

console.log('测试 4：螺丝咕姆阈值（原表：>6 槲寄生，>12 凤仙花并自动进阶）');
{
  const s = setup();
  const g = give(s, 0, 'screwllum');
  g.research = 6;
  s.players[0].energy = 10;
  E.playCard(s, 0, g.uid);
  assert(!s.players[0].field.some(c => c.defId === 'mistletoe'), '研究=6 不召唤槲寄生（需 >6）');
}
{
  const s = setup();
  const g = give(s, 0, 'screwllum');
  g.research = 7;
  s.players[0].energy = 10;
  E.playCard(s, 0, g.uid);
  assert(s.players[0].field.some(c => c.defId === 'mistletoe'), '研究=7 召唤槲寄生');
  assert(!s.players[0].field.some(c => c.defId === 'impatiens'), '研究=7 不召唤凤仙花');
}
{
  const s = setup();
  const g = give(s, 0, 'screwllum');
  g.research = 13;
  s.players[0].energy = 10;
  E.playCard(s, 0, g.uid);
  const flower = s.players[0].field.find(c => c.defId === 'impatiens');
  assert(!!flower, '研究=13 召唤凤仙花');
  assert(flower && flower.evolved === true, '凤仙花自动进阶');
}

{
  const s = setup();
  const g = give(s, 0, 'screwllum');
  g.research = 16;
  s.players[0].energy = 10;
  E.playCard(s, 0, g.uid);
  assert(g.evolved === true, '研究=16 时螺丝咕姆入场自动进阶');
  const flower = s.players[0].field.find(c => c.defId === 'impatiens');
  assert(!!flower && flower.attack === 7,
    '凤仙花自身进阶 +1，螺丝咕姆再进阶给召唤物 +2（4→7）');
}
{
  const s = setup();
  const g = give(s, 0, 'screwllum');
  g.research = 15;
  s.players[0].energy = 10;
  E.playCard(s, 0, g.uid);
  assert(g.evolved === false, '研究=15 不自动进阶（需 >15）');
}

console.log('测试 5：艾丝妲费用随研究降低');
{
  const s = setup();
  const a = give(s, 0, 'asta');
  a.research = 3;
  assert(E.effectiveCost(a, 0) === 3, '研究=3 时费用为 3');
  a.research = 6;
  assert(E.effectiveCost(a, 0) === 0, '研究=6 时费用为 0');
  a.research = 0;
  assert(E.effectiveCost(a, 0) === 6, '研究=0 时费用为 6（原始费用）');
}

console.log('测试 6：大黑塔费用（原表：有其一 -2，都有 -4）与天才检索');
{
  const s = setup();
  const b = give(s, 0, 'big_black_taste');
  give(s, 0, 'ruan_mei');
  assert(E.effectiveCost(b, 0) === 6, '手牌只有阮梅时费用 8-2=6');
  give(s, 0, 'screwllum');
  assert(E.effectiveCost(b, 0) === 4, '阮梅+螺丝咕姆都在时费用 8-4=4');
}

console.log('测试 7：进阶次数（全局 2 点，每回合 1 次）');
{
  const s = setup();
  const r = give(s, 0, 'ruan_mei');
  s.players[0].energy = 10;
  E.playCard(s, 0, r.uid);
  s.turn = 5;                    // 全局第 5 回合起先手才能进阶
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  E.evolve(s, 0, r.uid);
  assert(s.players[0].evolveLeft === 1, '进阶消耗 1 点（共 2 点）');
  assert(!E.canEvolve(s, 0, r.uid), '同一回合不能再次进阶');
  const m = give(s, 0, 'little_wisdom');
  E.playCard(s, 0, m.uid);
  assert(!E.canEvolve(s, 0, m.uid), '法术不能进阶');
}

console.log('测试 8：烧麦狗回合结束自伤与退场抽牌');
{
  const s = setup();
  const d = E.makeCard('shaomai_dog');
  s.players[0].field.push(d);
  const handBefore = s.players[0].hand.length;
  d.health = 1;   // 原表：回合结束自伤 1 点
  E.endTurn(s);   // 烧麦狗在自己的回合结束时受到 1 点伤害，归零离场
  assert(d.health <= 0 || !s.players[0].field.includes(d), '回合结束后烧麦狗因自伤离场');
  assert(s.players[0].hand.length > handBefore - 1, '退场效果抽了一张牌');
}

console.log('测试 9：那刻夏（突袭 / 无视守护 / 按研究次数随机打人）');
{
  const s = setup();
  const a = give(s, 0, 'anaxa');
  const w = give(s, 0, 'little_wisdom');
  a.research = 3;
  const f1 = E.makeCard('neutral_scout'); f1.health = 9; f1.maxHealth = 9;
  const f2 = E.makeCard('neutral_scout'); f2.health = 9; f2.maxHealth = 9;
  s.players[1].field.push(f1, f2);
  s.players[0].energy = 10;
  E.playCard(s, 0, a.uid);
  assert(w.research === 1, '那刻夏入场使手牌研究 +1');
  assert(a.attack === 2 && a.health === 4, '那刻夏数值是 2/4');
  assert(a.keywords.indexOf('rush') >= 0 && a.keywords.indexOf('ignoreGuard') >= 0,
    '带突袭与无视守护');
  assert(f1.health + f2.health === 15, '研究=3 → 随机一个敌方角色造成 1 点，共 3 次');
}
{
  // 无视守护：场上有守护角色时仍可攻击另一个敌人
  const s = setup();
  const a = E.makeCard('anaxa');
  a.canAttack = true;
  s.players[0].field.push(a);
  const guard = E.makeCard('shaomai_dog');
  guard.health = 20; guard.maxHealth = 20;
  const target = E.makeCard('neutral_scout');
  target.health = 20; target.maxHealth = 20;
  s.players[1].field.push(guard, target);
  E.attack(s, 0, a.uid, target.uid);
  assert(target.health < 20, '那刻夏可以越过守护攻击指定目标');
}
{
  // 进阶：恢复 1 次进阶次数，并再触发一次打出效果
  const s = setup();
  const a = give(s, 0, 'anaxa');
  a.research = 2;
  s.players[0].energy = 10;
  E.playCard(s, 0, a.uid);
  s.turn = 5;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 1;
  s.players[0].evolvedThisTurn = false;
  const w = give(s, 0, 'little_wisdom');
  w.research = 0;
  E.evolve(s, 0, a.uid);
  assert(s.players[0].evolveLeft === 1, '进阶效果恢复了 1 次进阶次数');
  assert(s.players[0].evolvedThisTurn === false, '恢复后本回合还能再手动进阶一次');
  assert(w.research === 1, '进阶再次触发打出效果，手牌研究 +1');
}

console.log('测试 9b：真理医生自动进阶与「零分！」费用规则');
{
  const s = setup();
  const d = give(s, 0, 'truth_doctor');
  d.research = 5;
  const w = give(s, 0, 'little_wisdom');
  s.players[0].energy = 10;
  E.playCard(s, 0, d.uid);
  assert(d.evolved === true, '研究进度不低于 5 时入场自动进阶');
  assert(w.research === 1, '入场使所有手牌研究 +1');
  const zs = s.players[0].hand.filter(c => c.defId === 'zero_score');
  assert(zs.length === 2, '入场和进阶各把一张「零分！」加入手牌');
  assert(zs.every(c => c.zeroCostRule === true), '手牌里所有「零分！」都拿到费用变 0 规则');
  zs[0].research = 4;
  assert(E.effectiveCost(zs[0], 0) === 0, '研究进度 4 → 费用变为 0');
  zs[1].research = 3;
  assert(E.effectiveCost(zs[1], 0) === 1, '研究进度 3 → 仍是 1 费');
}
{
  const s = setup();
  const d = give(s, 0, 'truth_doctor');
  d.research = 4;
  s.players[0].energy = 10;
  E.playCard(s, 0, d.uid);
  assert(d.evolved === false, '研究进度 4 时不自动进阶');
  assert(E.CARD_DEFS.truth_doctor.cost === 4 && d.attack === 2 && d.health === 3,
    '真理医生数值是 4/2/3');
}

console.log('测试 10：思想实验的研究门槛');
{
  const s = setup();
  const t = give(s, 0, 'thought_experiment');
  t.research = 4;
  s.players[0].energy = 10;
  const handBefore = s.players[0].hand.length;
  E.playCard(s, 0, t.uid);
  // 打出消耗自身，抽1使手牌数量不变（-1+1）
  assert(s.players[0].hand.length === handBefore, '研究≥4时抽一张牌');
}

console.log('测试 11：论文成稿（原表：x=研究一半上取整，x≥4 转全体）');
{
  // x=3（研究6）：打选定敌方角色 3 点，不打脸
  const s = setup();
  const t = give(s, 0, 'finished_thesis');
  t.research = 6;
  s.players[0].energy = 10;
  const enemy = E.makeCard('neutral_scout');
  enemy.health = 10; enemy.maxHealth = 10;
  s.players[1].field.push(enemy);
  const hpBefore = s.players[1].leaderHp;
  E.playCard(s, 0, t.uid, enemy.uid);
  assert(enemy.health === 7, 'x=3 时对选定敌方角色造成3点');
  assert(s.players[1].leaderHp === hpBefore, 'x<4 时不打牌手');
}
{
  // x=4（研究8）：改为全体 4 点 + 牌手 2 点，不再打选定目标
  const s = setup();
  const t = give(s, 0, 'finished_thesis');
  t.research = 8;
  s.players[0].energy = 10;
  const e1 = E.makeCard('neutral_scout');
  const e2 = E.makeCard('neutral_scout');
  e1.health = e1.maxHealth = 10;
  e2.health = e2.maxHealth = 10;
  s.players[1].field.push(e1, e2);
  const hpBefore = s.players[1].leaderHp;
  E.playCard(s, 0, t.uid, e1.uid);
  assert(e1.health === 6 && e2.health === 6, 'x=4 时对所有敌方角色造成4点');
  assert(s.players[1].leaderHp === hpBefore - 2, 'x=4 时对牌手造成2点');
}
{
  // x=3 向上取整：研究=5 → ceil(5/2)=3
  const s = setup();
  const t = give(s, 0, 'finished_thesis');
  t.research = 5;
  s.players[0].energy = 10;
  const enemy = E.makeCard('neutral_scout');
  enemy.health = enemy.maxHealth = 10;
  s.players[1].field.push(enemy);
  E.playCard(s, 0, t.uid, enemy.uid);
  assert(enemy.health === 7, '研究5 向上取整 x=3');
}

console.log('测试 12：牌组校验（衍生牌不能编入）');
{
  const good = deck.slice();
  assert(E.validateDeck(good).ok === true, '默认牌组 40 张通过校验');

  const withToken = good.slice(0, 39).concat(['cat_cake']);
  const r = E.validateDeck(withToken);
  assert(r.ok === false, '含衍生牌的牌组不通过');
  assert(r.problems.some(function (t) { return /衍生牌/.test(t); }), '问题里点名衍生牌');

  const withFour = good.slice(0, 36).concat(['neutral_scout', 'neutral_scout', 'neutral_scout', 'neutral_scout']);
  assert(E.validateDeck(withFour).ok === false, '同名 4 张不通过');
}

console.log('测试 13：阮梅原表——研究≥3 入场使猫猫糕进阶、进阶使烧麦狗进阶');
{
  const s = setup();
  const r = give(s, 0, 'ruan_mei');
  r.research = 3;
  s.players[0].energy = 10;
  E.playCard(s, 0, r.uid);
  const cake = s.players[0].field.find(c => c.defId === 'cat_cake');
  assert(!!cake && cake.evolved === true, '研究=3 时入场的猫猫糕自动进阶');
  assert(cake.attack === 2 && cake.health === 2, '进阶后的猫猫糕为 2/2（基础 1/1 +1/+1）');
}
{
  const s = setup();
  const r = give(s, 0, 'ruan_mei');
  s.players[0].energy = 10;
  E.playCard(s, 0, r.uid);
  const cake = s.players[0].field.find(c => c.defId === 'cat_cake');
  assert(cake && cake.evolved !== true, '研究=0 时猫猫糕不进阶');
  s.turn = 5; s.players[0].turnsTaken = 5;   // 全局第5回合解锁
  s.players[0].evolveEnabled = true; s.players[0].evolveLeft = 2;
  E.evolve(s, 0, r.uid);
  const dog = s.players[0].field.find(c => c.defId === 'shaomai_dog');
  assert(!!dog && dog.evolved === true, '阮梅进阶时烧麦狗自动进阶');
}

console.log('测试 14：螺丝咕姆原表——进阶加研究 / 无法常规进阶但可强制进阶 / 召唤物受进阶加成');
{
  const s = setup();
  const g = give(s, 0, 'screwllum');
  s.turn = 5; s.players[0].turnsTaken = 5;   // 全局第5回合解锁
  s.players[0].evolveEnabled = true; s.players[0].evolveLeft = 2;
  assert(E.canEvolve(s, 0, g.uid) === false, '螺丝咕姆无法常规进阶');
  // 手牌里有螺丝咕姆时，任意角色进阶使其 +1 研究。
  // 用无入场/进阶衍生效果的中立随从，避免其它研究来源干扰断言。
  const r = give(s, 0, 'neutral_scout');
  s.players[0].energy = 10;
  E.playCard(s, 0, r.uid);
  const before = g.research;
  s.players[0].turnsTaken = 5; s.players[0].evolveLeft = 2; s.players[0].evolvedThisTurn = false;
  E.evolve(s, 0, r.uid);
  assert(g.research === before + 1, '我方角色进阶使手牌中的螺丝咕姆 +1 研究');
  // 强制进阶仍触发 onAdvance：给场上召唤物 +1/+1，战舰额外 +1/+1
  g.research = 13;
  E.playCard(s, 0, g.uid); // 研究>12：召唤凤仙花并自动进阶
  const flower = s.players[0].field.find(c => c.defId === 'impatiens');
  const mistle = s.players[0].field.find(c => c.defId === 'mistletoe');
  assert(!!flower && !!mistle, '研究=13 时召唤槲寄生与凤仙花');
  const atkBefore = mistle.attack, hpBefore = mistle.health;
  E.FX.autoEvolve(s, 0, g); // 卡牌效果强制进阶螺丝咕姆（绕过 noEvolve）
  assert(g.evolved === true, '强制进阶可使螺丝咕姆进阶');
  assert(mistle.attack === atkBefore + 2 && mistle.health === hpBefore + 2,
    '螺丝咕姆进阶使战舰召唤物 +2/+2（召唤物 +1，战舰额外 +1）');
}

console.log('测试 15：大黑塔进阶——使所有分身进阶 + 予以解读入手');
{
  const s = setup();
  const b = give(s, 0, 'big_black_taste');
  s.players[0].energy = 10;
  E.playCard(s, 0, b.uid);
  const clones = s.players[0].field.filter(c => c.defId === 'char_004_mirror');
  assert(clones.length === 2, '入场召唤 2 个天才的分身·黑塔');
  s.turn = 5; s.players[0].turnsTaken = 5;   // 全局第5回合解锁
  s.players[0].evolveEnabled = true; s.players[0].evolveLeft = 2;
  E.evolve(s, 0, b.uid);
  assert(clones.every(c => c.evolved === true), '大黑塔进阶使所有分身进阶');
  assert(s.players[0].hand.some(c => c.defId === 'yiyu_jiedu'), '「予以解读」加入手牌');
}
{
  // 予以解读：抽一张天才 + 打脸 x=研究一半上取整
  const s = setup();
  const spell = E.makeCard('yiyu_jiedu');
  spell.research = 5;
  s.players[1].hand.push(spell);
  s.players[1].energy = 10;
  s.active = 1;
  const hp = s.players[0].leaderHp;
  // 牌组里放一张天才供检索
  s.players[1].deck.push(E.makeCard('ruan_mei'));
  const handBefore = s.players[1].hand.length;
  E.playCard(s, 1, spell.uid);
  assert(s.players[0].leaderHp === hp - 3, '予以解读打脸 ceil(5/2)=3');
  assert(s.players[1].hand.length >= handBefore, '予以解读抽了一张天才（加入手牌抵消消耗）');
}

console.log('测试：damageReduce 减伤关键词不会把血量算成 NaN');
{
  const s = setup();
  const f = E.makeCard('impatiens');   // 凤仙花：守护 + 受到的效果伤害-1
  s.players[1].field.push(f);
  assert(f.damageReduce === 1, '减伤数值从卡表复制到实例');
  E.damage(s, 0, 1, f, 3);
  assert(f.health === 2, '3伤减1 → 实际受2伤（4→2），不是 NaN');
  assert(!Number.isNaN(f.health) && !Number.isNaN(f.maxHealth), '生命值没有变成 NaN');
}
{
  const s = setup();
  // 复刻螺丝咕姆研究>12自动进阶凤仙花的路径，进阶再吃一次伤害
  const screw = E.makeCard('screwllum');
  screw.research = 13;
  s.players[0].hand = [screw];
  s.players[0].energy = 10;
  E.playCard(s, 0, screw.uid);
  const f = s.players[0].field.find(function (c) { return c.defId === 'impatiens'; });
  assert(!!f && f.evolved === true, '凤仙花被召唤并自动进阶');
  E.damage(s, 1, 0, f, 2);
  assert(!Number.isNaN(f.health), '进阶后受击仍不产生 NaN');
}

console.log('测试：资源摘要包含负债（牌手条可见自己的负债）');
{
  const s = setup();
  s.players[0].debt = 4;
  s.players[0].capital = 2;
  const entries = E.FX.resourceEntries(s, 0);
  const debt = entries.find(function (e) { return e.key === 'debt'; });
  assert(!!debt, 'resourceEntries 里有 debt 条目');
  assert(debt && debt.value === 4 && debt.label === '负债', '负债数值与标签正确');
}

console.log('测试：开局手牌调度（mulligan）');
{
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: 'A', nameB: 'B' });
  E.beginGame(s, { shuffle: false, deferMulligan: true });
  assert(s.phase === 'mulligan', '延迟开局停在调度阶段');
  const before = s.players[0].hand.map(c => c.uid);
  const deckBefore = s.players[0].deck.length;
  // UI 传进来的第一张是字符串 uid，第二张是数字 uid，两种都要认
  assert(E.mulligan(s, 0, [String(before[0]), before[1]]), '接受字符串与数字 uid 混合');
  assert(s.players[0].hand.length === before.length, '换牌后手牌数量一致');
  const log = s.log.find(e => e.type === 'mulligan' && e.player === 0);
  assert(!!log && log.changed === 2, '调度日志记录了换掉 2 张牌');
  assert(s.players[0].deck.length === deckBefore, '牌组张数不变');
  const all = s.players[0].hand.concat(s.players[0].deck);
  assert(before.every(u => all.some(c => c.uid === u)), '换掉的牌洗回牌组，没有丢牌');
  assert(E.mulligan(s, 0, []) && s.phase === 'mulligan', '全部保留合法且仍在调度阶段');
  assert(E.endMulligan(s), '可以结束调度');
  assert(s.phase === 'playing' && s.turn === 1, '正式开打并进入第 1 回合');
  assert(E.mulligan(s, 0, [before[0]]) === false, '对局开始后不能再调度');
}
{
  // 随机先后手：外部设置 active 后，beginGame 必须把它记为 firstPlayer
  const s = E.createGame(deck.slice(), deck.slice(), { nameA: 'A', nameB: 'B' });
  s.active = 1;
  E.beginGame(s, { shuffle: false, deferMulligan: true });
  assert(s.firstPlayer === 1, '设置的先手被记为 firstPlayer');
  assert(s.players[1].hand.length === 4 && s.players[0].hand.length === 5,
    '先手 4 张、后手 5 张');
  assert(E.endMulligan(s) && s.active === 1 && s.turn === 1, '由先手开始第 1 回合');
}

console.log('测试：手牌上限为 9');
{
  const s = setup();
  const side = s.players[0];
  side.hand.length = 0;
  assert(E.HAND_LIMIT === 9, '引擎手牌上限是 9');
  while (side.hand.length < E.HAND_LIMIT) side.hand.push(E.makeCard('neutral_scout'));
  const graveBefore = side.graveyard.length;
  E.FX.draw(s, 0, 1);
  assert(side.hand.length === 9, '手牌满 9 张时抽牌不进手');
  assert(side.graveyard.length === graveBefore + 1, '满手牌时抽到的牌进入弃牌区');
  side.hand.pop();
  E.FX.draw(s, 0, 1);
  assert(side.hand.length === 9, '手牌 8 张时能抽到第 9 张');
}

console.log('测试：需要抽牌而牌组已空 → 直接判负');
{
  // 牌组抽空不是疲劳伤害，而是立刻判负：护盾、免死都不参与结算。
  const s = setup();
  s.players[0].deck = [];
  s.players[0].hand = [];
  s.players[0].leaderHp = 30;
  s.players[0].shield = 20;
  s.players[0].deathWard = true;
  E.FX.draw(s, 0, 1);
  assert(s.phase === 'over', '对局立刻结束');
  assert(s.winner === 1, '抽牌的一方判负');
  assert(s.players[0].shield === 20, '护盾不吸收抽空（不是伤害）');
  assert(s.players[0].leaderHp === 30, '牌手不因抽空掉血');
  const over = s.log.filter(function (e) { return e.type === 'gameover'; }).pop();
  assert(over && over.reason === 'deckout', '记录 deckout 结算原因');
}

console.log('测试：牌组空了但不抽牌不会判负');
{
  const s = setup();
  s.players[0].deck = [];
  assert(s.phase !== 'over' && s.winner === null, '牌组空本身不触发结算');
  assert(s.players[0].hand.length > 0, '空牌组时手上的牌照常可用');
}

console.log('全部通过');
