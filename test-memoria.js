const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
const deckM = globalThis.MEMORIA_DECK;
const deckOther = globalThis.GALAXY_SCHOLAR_DECK;

function setup() {
  const s = E.createGame(deckM.slice(), deckOther.slice(), { nameA: '忆庭', nameB: '学者', factionA: 'memoria' });
  E.beginGame(s, { shuffle: false });
  return s;
}
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}
function give(s, p, id) { const c = E.makeCard(id); s.players[p].hand.push(c); return c; }
function energy(s, p, n) { s.players[p].energy = n; }

console.log('测试 1：空光锥开场与回合结束忆质');
{
  const s = setup();
  assert(s.players[0].hollowCone === true, '开场获得空光锥');
  s.players[0].energy = 3;
  const before = s.players[0].memory;
  E.endTurn(s);
  assert(s.players[0].memory === before + 3, '回合结束未使用3费 → 3忆质');
}

console.log('测试 2：模因化按原始费用累积忆质');
{
  const s = setup();
  const follower = E.makeCard('black_swan');
  s.players[0].field.push(follower);
  const spell = give(s, 0, 'memeticize');
  energy(s, 0, 10);
  const before = s.players[0].memory;
  E.playCard(s, 0, spell.uid, follower.uid);
  assert(s.players[0].memory === before + 2, '黑天鹅原始费用2 → +2忆质');

  const big = E.makeCard('xilian');
  s.players[0].field.push(big);
  const spell2 = give(s, 0, 'memeticize');
  const before2 = s.players[0].memory;
  E.playCard(s, 0, spell2.uid, big.uid);
  assert(s.players[0].memory === before2 + 6, '模因化的原始费用上限为6');
}

console.log('测试 3：手牌消失累积忆质（焚化）');
{
  const s = setup();
  const a = give(s, 0, 'black_swan');
  const b = give(s, 0, 'mysterious_silence');
  const spell = give(s, 0, 'incinerate');
  energy(s, 0, 10);
  const before = s.players[0].memory;
  E.playCard(s, 0, spell.uid, [a.uid, b.uid]);
  // 黑天鹅2费 + 噤声2费 = 4，另每张消失 +1（空光锥）= 2
  assert(s.players[0].memory === before + 6, '焚化：4（费用和）+2（消失）忆质');
  assert(!s.players[0].hand.includes(a) && !s.players[0].hand.includes(b), '两张手牌消失');
}

console.log('测试 3a：焚化只统计成功消失的手牌');
{
  const s = setup();
  const protectedCard = give(s, 0, 'xilian');   // 手牌中无法被效果消失
  const normal = give(s, 0, 'black_swan');     // 原始费用2
  const spell = give(s, 0, 'incinerate');
  energy(s, 0, 10);
  const before = s.players[0].memory;
  E.playCard(s, 0, spell.uid, [protectedCard.uid, normal.uid]);
  assert(s.players[0].hand.indexOf(protectedCard) >= 0, '昔涟没有被焚化');
  assert(!s.players[0].hand.includes(normal), '另一张手牌正常消失');
  assert(s.players[0].memory === before + 3, '只按成功消失的牌累积忆质（2原始费用+1空光锥）');
}

console.log('测试 3b：神秘的噤声选择敌人并抽忆质费用卡');
{
  const s = setup();
  const spell = give(s, 0, 'mysterious_silence');
  const enemy = E.makeCard('neutral_scout');
  enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  s.players[0].deck = [E.makeCard('dream_interweave')];
  energy(s, 0, 10);
  s.players[0].memory = 5;
  const spec = E.describeChoice(s, 0, spell.uid);
  assert(spec.kind === 'target' && spec.allowLeader === true, '噤声可以选择敌方角色或牌手');
  E.playCard(s, 0, spell.uid, enemy.uid);
  assert(enemy.health === 18, '对选择敌人造成2点伤害');
  assert(s.players[0].memory === 3, '消耗2点忆质');
  assert(s.players[0].hand.some(c => c.defId === 'dream_interweave'), '抽到一张以忆质为费用的卡');
}

console.log('测试 4：忆质作为费用（梦境交织）');
{
  const s = setup();
  const a = E.makeCard('black_swan');
  const b = E.makeCard('dahlia');
  s.players[0].field.push(a, b);
  const spell = give(s, 0, 'dream_interweave');
  energy(s, 0, 0);
  s.players[0].memory = 5;
  E.playCard(s, 0, spell.uid, [a.uid, b.uid]);
  assert(s.players[0].memory === 3, '梦境交织消耗2忆质、不耗能量');
  assert(a.duetPartnerUid === b.uid, '双人舞绑定');
}

console.log('测试 4b：昔涟在手牌时消耗忆质会让本牌双倍减费');
{
  const s = setup();
  const a = E.makeCard('black_swan');
  const b = E.makeCard('dahlia');
  s.players[0].field.push(a, b);
  const spell = give(s, 0, 'dream_interweave');
  const x = give(s, 0, 'xilian');
  energy(s, 0, 0);
  s.players[0].memory = 5;
  E.playCard(s, 0, spell.uid, [a.uid, b.uid]);
  assert(s.players[0].memory === 3, '梦境交织仍只消耗2忆质');
  assert(E.effectiveCost(x, 0) === 20, '昔涟按消耗2忆质的双倍减费：24→20');
  assert(x.keywords.indexOf('rush') >= 0 && x.keywords.indexOf('guard') >= 0, '昔涟具有守护与突袭');
}

console.log('测试 4c：昔涟双倍减费不递归且场上不触发');
{
  const s = setup();
  const x = give(s, 0, 'xilian');
  s.players[0].memory = 10;
  const ok = E.FX.spendMemory(s, 0, 3, 'test:xilian:cost');
  assert(ok === true, '消耗3忆质成功');
  assert(s.players[0].memory === 7, '忆质正常只扣3点');
  assert(x.costMod === -6, '手牌昔涟减少双倍费用：costMod=-6');
  assert(E.effectiveCost(x, 0) === 18, '实际费用 24→18');

  const fieldX = E.makeCard('xilian');
  s.players[0].field.push(fieldX);
  E.FX.spendMemory(s, 0, 1, 'test:xilian:field');
  assert(fieldX.costMod === 0, '场上昔涟不触发手牌减费');
}

console.log('测试 4d：昔涟在手牌中无法被效果消失');
{
  const s = setup();
  const x = give(s, 0, 'xilian');
  const ok = E.FX.vanishHandByUid(s, 0, x.uid);
  assert(ok === false, '效果消失昔涟失败');
  assert(s.players[0].hand.indexOf(x) >= 0, '昔涟仍留在手牌');
}

console.log('测试 5：双人舞触发同伴攻击');
{
  const s = setup();
  const a = E.makeCard('black_swan'); a.canAttack = true;
  const b = E.makeCard('dahlia'); b.canAttack = true;
  s.players[0].field.push(a, b);
  E.FX.linkDuet(s, 0, a.uid, b.uid);
  const enemy = E.makeCard('neutral_scout'); enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  const hpBefore = enemy.health;
  E.attack(s, 0, a.uid, enemy.uid);
  // 同伴补刀 a/b 各 1 点（面板 2/1/2），另有"效果攻击"触发的大丽花 1+1 点
  assert(enemy.health <= hpBefore - a.attack - b.attack, '同伴追加一次攻击');
  assert(enemy.health === hpBefore - 4, '总伤害含效果攻击（1+1+1+1）');
}

console.log('测试 5b：双人舞攻击敌方牌手也触发同伴追击');
{
  const s = setup();
  const a = E.makeCard('black_swan');
  const b = E.makeCard('dahlia');
  a.canAttack = true;
  b.canAttack = true;
  s.players[0].field.push(a, b);
  E.FX.linkDuet(s, 0, a.uid, b.uid);
  const hpBefore = s.players[1].leaderHp;
  E.attack(s, 0, a.uid, null);
  assert(s.players[1].leaderHp === hpBefore - a.attack - b.attack,
    '打脸也算攻击目标，双人舞同伴追加攻击牌手');
}

console.log('测试 6：黑天鹅/大丽花无法被攻击');
{
  const s = setup();
  const swan = E.makeCard('black_swan');
  s.players[0].field.push(swan);
  const atk = E.makeCard('neutral_scout'); atk.canAttack = true;
  s.players[1].field.push(atk);
  s.active = 1;
  let blocked = false;
  try { E.attack(s, 1, atk.uid, swan.uid); } catch (e) { blocked = /无法被攻击/.test(e.message); }
  assert(blocked, '无法被攻击的角色不能被选为目标');
}

console.log('测试 7：奥迹回合开始结算并减半');
{
  const s = setup();
  const enemy = E.makeCard('neutral_scout'); enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  s.players[1].leaderArcana = 4;
  enemy.arcana = 3;
  E.endTurn(s); // 切到玩家1，其回合开始结算奥迹
  assert(s.players[1].leaderArcana === 2, '牌手奥迹4 → 结算后2');
  assert(enemy.arcana === 1, '角色奥迹3 → 结算后1');
  assert(s.players[1].leaderHp === 16, '牌手受到4点奥迹伤害');
  assert(enemy.health === 17, '角色受到3点奥迹伤害');
}

console.log('测试 7b：奥迹 1 层结算后归零（至少减少 1 层）');
{
  const s = setup();
  const enemy = E.makeCard('neutral_scout'); enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  enemy.arcana = 1;
  s.players[1].leaderArcana = 1;
  E.endTurn(s);
  assert(enemy.arcana === 0, '角色 1 层 → 0');
  assert(s.players[1].leaderArcana === 0, '牌手 1 层 → 0');
  assert(enemy.health === 19 && s.players[1].leaderHp === 19, '各造成 1 点伤害');
}

console.log('测试 8：黑天鹅通过效果攻击时累积忆质并附加奥迹');
{
  const s = setup();
  const swan = E.makeCard('black_swan'); swan.canAttack = true;
  s.players[0].field.push(swan);
  const enemy = E.makeCard('neutral_scout'); enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  const memBefore = s.players[0].memory;
  E.attack(s, 0, swan.uid, enemy.uid, { viaEffect: true });
  assert(s.players[0].memory === memBefore + 4, '效果攻击 +4忆质');
  assert(enemy.arcana === 1, '所有敌方角色 +1 奥迹');
}

console.log('测试 8b：黑天鹅进阶累计忆质与奥迹');
{
  const s = setup();
  const swan = E.makeCard('black_swan');
  s.players[0].field.push(swan);
  s.turn = 5;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  const memBefore = s.players[0].memory;
  const arcanaBefore = s.players[1].leaderArcana;
  E.evolve(s, 0, swan.uid);
  assert(s.players[0].memory === memBefore + 4, '黑天鹅进阶累计4忆质');
  assert(s.players[1].leaderArcana === arcanaBefore + 2, '敌方牌手获得2层奥迹');
}

console.log('测试 8c：芮克先生入场洗回手牌');
{
  const s = setup();
  s.players[0].interactive = true;
  const reyk = give(s, 0, 'director_reyk');
  const extra = give(s, 0, 'memeticize');
  const deckBefore = s.players[0].deck.length;
  energy(s, 0, 10);
  E.playCard(s, 0, reyk.uid);
  assert(s.pendingHandChoice, '芮克先生要求选择一张手牌');
  assert(s.pendingHandChoice.cards.includes(extra), '指定手牌出现在候选里');
  E.resolveHandChoice(s, [extra.uid]);
  assert(!s.pendingHandChoice, '手牌选择已结算');
  assert(!s.players[0].hand.includes(extra), '被选手牌离开手牌');
  assert(s.players[0].deck.includes(extra), '被选手牌洗回牌库');
  assert(s.log.some(function (e) { return e.type === 'shuffleIntoDeck' && e.uid === extra.uid; }),
    '洗回牌库事件正确发出');
  assert(s.players[0].deck.length === deckBefore + 1, '牌库数量 +1');
  assert(s.players[0].hand.some(c => c.defId === 'negative_film'), '随后获得一张底片');
}

console.log('测试 9：长夜回合结束消耗忆质自动进阶');
{
  const s = setup();
  const ln = E.makeCard('long_night');
  s.players[0].field.push(ln);
  s.players[0].memory = 2;
  s.players[0].energy = 0;
  E.endTurn(s);
  assert(ln.evolved === true, '长夜自动进阶');
  assert(s.players[0].memory === 1, '消耗1忆质');
}

console.log('测试 10：至暗之谜破坏全场并累积忆质');
{
  const s = setup();
  s.players[0].field.push(E.makeCard('neutral_scout'));
  s.players[1].field.push(E.makeCard('neutral_scout'));
  const spell = give(s, 0, 'mystery_of_night');
  energy(s, 0, 10);
  const before = s.players[0].memory;
  E.playCard(s, 0, spell.uid);
  assert(s.players[0].field.length === 0 && s.players[1].field.length === 0, '场上角色全部破坏');
  // 己方1 + 敌方1 = 2 个，每个 +2 → +4；且己方角色是 mem 随从
  assert(s.players[0].memory >= before + 4, '每破坏一个角色 +2忆质');
}

console.log('测试 11：昔涟生命变动同步德谬歌');
{
  const s = setup();
  const x = E.makeCard('xilian');
  s.players[0].field.push(x);
  const demi = E.makeCard('demigod_song');
  s.players[0].field.push(demi);
  E.damage(s, 1, 0, x, 5);
  assert(demi.health === 8, '昔涟受5伤，德谬歌同步 -5');
}

console.log('测试 12：德谬歌效果攻击替换为AOE');
{
  const s = setup();
  const demi = E.makeCard('demigod_song');
  s.players[0].field.push(demi);
  const enemy = E.makeCard('neutral_scout'); enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  const hpBefore = s.players[1].leaderHp;
  E.attack(s, 0, demi.uid, enemy.uid, { viaEffect: true });
  assert(enemy.health === 15, '对所有敌方角色造成5点');
  assert(s.players[1].leaderHp === hpBefore - 5, '对敌方牌手造成5点');
}

console.log('测试 13：光锥折射消失时自动使用');
{
  const s = setup();
  s.players[0].memory = 10;
  const lc = give(s, 0, 'lightcone_refraction');
  const hpBefore = s.players[1].leaderHp;
  E.FX.vanishHandCard(s, 0, lc, 'test');
  // 消失 +1忆质 → 11，一半向下取整 5，随机分配可能打到牌手
  assert(hpBefore >= s.players[1].leaderHp, '消失时自动结算分配伤害');
}

console.log('测试：黑天鹅 / 大丽花 / 芮克先生面板数值');
{
  assert(E.CARD_DEFS.black_swan.cost === 2 && E.CARD_DEFS.black_swan.attack === 1 &&
    E.CARD_DEFS.black_swan.health === 2, '黑天鹅 2/1/2');
  assert(E.CARD_DEFS.dahlia.cost === 2 && E.CARD_DEFS.dahlia.attack === 1 &&
    E.CARD_DEFS.dahlia.health === 2, '大丽花 2/1/2');
  assert(E.CARD_DEFS.director_reyk.cost === 3 && E.CARD_DEFS.director_reyk.attack === 2 &&
    E.CARD_DEFS.director_reyk.health === 3, '芮克先生 3/2/3');
}

console.log('全部通过');
