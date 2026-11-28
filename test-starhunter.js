const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
require('./cards-starhunter.js');

function makeGame(topCards, pad) {
  const deck = (topCards || []).concat(new Array(20).fill('neutral_scout'));
  const other = new Array(30).fill('neutral_scout');
  const s = E.createGame(deck, other, { nameA: '猎手', nameB: '学者', factionA: 'starhunter' });
  E.beginGame(s, { shuffle: false });
  // beginGame 后手牌已抽走，这里重建牌组以便测试翻顶
  s.players[0].deck = (topCards || []).map(function (id) { return E.makeCard(id); });
  // 抽牌耗尽现在直接判负。需要抽牌的测试传 pad，垫在翻顶牌之后，不影响翻顶顺序。
  for (let i = 0; i < (pad || 0); i++) s.players[0].deck.push(E.makeCard('neutral_scout'));
  return s;
}
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}

console.log('测试 1：翻开顶牌进入预见区');
{
  const s = makeGame(['kafka']);
  E.FX.revealTop(s, 0, 1);
  assert(s.players[0].foresight.length === 1, '翻开的卡进入预见区');
  assert(s.players[0].foresight[0].defId === 'kafka', '预见区是卡芙卡');
  assert(s.players[0].hand.some(c => c.defId === 'spirit_words'), '被翻开时加入言灵');
}

console.log('测试 2：盖回后再翻会跳过');
{
  const s = makeGame(['kafka', 'firefly']);
  E.FX.revealTop(s, 0, 1, { mode: 'return' });
  assert(s.players[0].foresight.length === 0, '盖回不进预见区');
  assert(s.players[0].deck[0].returned === true, '顶牌被标记为盖回');
  E.FX.revealTop(s, 0, 1);
  assert(s.players[0].foresight[0].defId === 'firefly', '再次翻开时跳过盖回牌，翻到下一张');
}

console.log('测试 3：一页剧本的双重能力');
{
  const s = makeGame(['script_page', 'firefly', 'kafka', 'elio']);
  const sp = s.players[0].deck[0];
  // 直接使用：翻开3张
  s.players[0].hand.push(sp);
  s.players[0].deck.splice(0, 1);
  s.players[0].energy = 10;
  E.playCard(s, 0, sp.uid);
  assert(s.players[0].foresight.length >= 2, '使用后翻开多张进入预见区');
}

console.log('测试 4：言灵消失并复制（复制体回合结束进预见区）');
{
  const s = makeGame([]);
  const enemy = E.makeCard('neutral_scout');
  s.players[1].field.push(enemy);
  const yl = E.makeCard('spirit_words');
  s.players[0].hand.push(yl);
  s.players[0].energy = 10;
  E.playCard(s, 0, yl.uid, enemy.uid);
  assert(!s.players[1].field.includes(enemy), '敌方角色消失');
  // 起手牌里本来就有 neutral_scout（测试牌组用它填充），必须按「回合结束进预见区」标记筛出复制体
  const copy = s.players[0].hand.find(c => c.defId === 'neutral_scout' && c.tempForesight === true);
  assert(!!copy, '复制体加入手牌并带回合结束进预见区');
  assert(copy.costMod === -2, '复制体费用 -2');
  assert(s.players[0].foresight.some(c => c.defId === 'spirit_words'), '言灵使用后进入预见区');
  s.players[0].energy = 0;
  E.endTurn(s);
  s.players[1].energy = 0;
  E.endTurn(s);
  assert(!s.players[0].hand.some(c => c.uid === copy.uid), '回合结束后复制体离开手牌');
  assert(s.players[0].foresight.some(c => c.uid === copy.uid), '回合结束后复制体进入预见区');
}

console.log('测试 5：刃在预见区，牌手每受5次伤害触发');
{
  const s = makeGame([]);
  const blade = E.makeCard('blade_fleeting');
  s.players[0].foresight.push(blade);
  const enemy = E.makeCard('neutral_scout'); enemy.health = 10; enemy.maxHealth = 10;
  s.players[1].field.push(enemy);
  s.players[0].leaderHp = 20;
  for (let i = 0; i < 5; i++) E.damage(s, 1, 0, null, 1);
  assert(enemy.health === 9, '第5次受伤触发：对敌方所有角色1点');
  assert(s.players[0].leaderHp > 10, '同时回复2点（受5伤+回2）');
}

console.log('测试 6：弱点修改让敌方牌手多受伤');
{
  const s = makeGame([]);
  E.FX.grantWeakness(s, 0, 1);
  const hpBefore = s.players[1].leaderHp;
  E.damage(s, 0, 1, null, 2);
  assert(s.players[1].leaderHp === hpBefore - 3, '2点伤害 + 弱点修改1 = 3');
}

console.log('测试 7：触电每层每回合各1点，然后减层');
{
  const s = makeGame([], 10); // 抽牌耗尽即判负，连续两回合要先垫牌库
  const enemy = E.makeCard('neutral_scout'); enemy.health = 10; enemy.maxHealth = 10;
  enemy.shock = 3;
  s.players[1].field.push(enemy);
  s.players[0].energy = 0;
  E.endTurn(s);
  assert(enemy.shock === 2, '触电层数减1');
  assert(enemy.health === 7, '3层造成3点伤害');
  s.players[1].energy = 0;
  E.endTurn(s);
  E.endTurn(s);
  assert(enemy.shock === 1, '下一次结算再减1层');
  assert(enemy.health === 5, '2层造成2点伤害');
}

console.log('测试 8：银狼·lv999 被效果入场不能打脸');
{
  const s = makeGame([]);
  const lv = E.makeCard('silver_wolf_999');
  lv.canAttack = true;
  lv.noLeaderAttack = true;
  s.players[0].field.push(lv);
  let blocked = false;
  try { E.attack(s, 0, lv.uid); } catch (e) { blocked = /不能攻击牌手/.test(e.message); }
  assert(blocked, '被效果入场的 lv999 不能攻击牌手');
}

console.log('测试 9：lv999 被翻开时按预见区数量造成伤害');
{
  const s = makeGame([]);
  for (let i = 0; i < 6; i++) s.players[0].foresight.push(E.makeCard('neutral_scout'));
  const enemy = E.makeCard('neutral_scout'); enemy.health = 10; enemy.maxHealth = 10;
  s.players[1].field.push(enemy);
  const lv = E.makeCard('silver_wolf_999');
  E.getDef(lv).onReveal(s, 0, lv);
  assert(enemy.health === 7, '预见区6张 → 造成3点伤害');
}

console.log('测试 10：终末之人预见区≥15时对调牌组并获胜');
{
  const s = makeGame([]);
  s.players[0].deck = new Array(20).fill(0).map(() => E.makeCard('neutral_scout'));
  for (let i = 0; i < 15; i++) s.players[0].foresight.push(E.makeCard('neutral_scout'));
  const e = E.makeCard('end_of_all');
  s.players[0].field.push(e);
  E.getDef(e).onEnter(s, 0, e);
  assert(s.players[0].winOnDeckOut === true, '获得抽光牌组时胜利');
  assert(s.players[0].shield === 9, '获得9点护盾');
  // 入场先翻3张（牌组20→17，预见区15→18），再对调
  assert(s.players[0].deck.length === 18 && s.players[0].foresight.length === 17, '预见区与牌组对调');
}

console.log('测试 11：流萤击杀后额外攻击一次');
{
  const s = makeGame([]);
  const fly = E.makeCard('firefly');
  fly.canAttack = true;
  s.players[0].field.push(fly);
  const prey = E.makeCard('neutral_scout'); prey.health = 1; prey.maxHealth = 2;
  s.players[1].field.push(prey);
  E.attack(s, 0, fly.uid, prey.uid);
  assert(fly.extraAttacks === 1 && fly.canAttack === true, '击杀后获得额外攻击次数');
}

console.log('测试 11b：流萤回合结束把血量恢复至上限');
{
  const s = makeGame([]);
  s.active = 0;
  const fly = E.makeCard('firefly');
  fly.health = 2;
  s.players[0].field.push(fly);
  E.endTurn(s);
  assert(fly.maxHealth === 5 && fly.health === 5, '流萤 2/5 → 回合结束回到 5/5');
  assert(/回合结束/.test(E.CARD_DEFS.firefly.text), '卡面文本写明回合结束回血');
}

console.log('测试 11c：支离千冶·刃退场进预见区不触发被翻开召唤');
{
  const s = makeGame([]);
  const blade = E.makeCard('blade_thousand');
  s.players[0].field.push(blade);
  s.players[0].leaderHp = 15;
  const hpBefore = s.players[0].leaderHp;
  const fieldBefore = s.players[0].field.length;
  E.FX.destroy(s, 0, blade.uid);
  assert(s.players[0].field.length === fieldBefore - 1, '原卡正常离开战场');
  assert(s.players[0].foresight.some(c => c.uid === blade.uid), '原卡进入预见区');
  assert(s.players[0].leaderHp === hpBefore + 1, '只回 1 血，不触发被翻开时自伤 2 点');
  assert(s.players[0].field.every(c => c.defId !== 'blade_thousand'), '没有额外召唤一张新刃赖在场上');

  // 直接把场上卡加入预见区时，也必须真正摘离战场
  const other = E.makeCard('blade_thousand');
  s.players[0].field.push(other);
  E.FX.addToForesight(s, 0, other, false);
  assert(s.players[0].field.indexOf(other) < 0 && s.players[0].foresight.indexOf(other) >= 0,
    '场上卡直接加入预见区不会两边同时存在');
}

console.log('测试 11d：偏方三八面骰把 6 费刃减到 3 费后可以 3 费打出');
{
  const s = makeGame([], 10); // 骰子会抽牌，先垫牌库
  const dice = E.makeCard('curio_prism_dice');
  const blade = E.makeCard('blade_thousand');
  s.players[0].hand = [dice, blade];
  s.players[0].energy = 5;
  E.playCard(s, 0, dice.uid, blade.uid);
  assert(E.effectiveCost(blade, 0) === 3, '6 费支离千冶·刃被减到 3 费');
  assert(s.players[0].energy === 3, '骰子花掉 2 费后正好剩 3 费');
  assert(E.canPlay(s, 0, blade.uid), '3 费时可以合法打出减费后的刃');
  E.playCard(s, 0, blade.uid);
  const play = s.log.find(function (e) { return e.type === 'play' && e.uid === blade.uid; });
  assert(play && play.cost === 3, 'play 事件记录实付 3 费，供日志显示「6费→3费」');
  const reduce = s.log.find(function (e) { return e.type === 'costReduce' && e.uid === blade.uid; });
  assert(reduce && reduce.before === 6 && reduce.after === 3, 'costReduce 事件保留降费前后数值');
}

console.log('测试 12：新手任务让星核猎手退场进预见区');
{
  const s = makeGame([]);
  const k = E.makeCard('kafka');
  s.players[0].hand.push(k);
  s.players[0].energy = 10;
  const q = E.makeCard('tutorial_quest');
  s.players[0].hand.push(q);
  E.playCard(s, 0, q.uid, k.uid);
  assert(k.grantForesightOnLeave === true, '手牌里的星核猎手获得退场进预见区的标记');
  assert(s.players[0].evolveEnabled === true, '恢复 1 次进阶次数');
  E.playCard(s, 0, k.uid);   // 打出后才会进场，再退场触发标记
  E.leaveField(s, 0, k, 'destroyed');
  assert(s.players[0].foresight.some(c => c.uid === k.uid), '退场后进入预见区');
}

console.log('测试 13：抽光牌组时胜利');
{
  const s = makeGame([]);
  s.players[0].deck = [];
  s.players[0].winOnDeckOut = true;
  E.drawCards(s, 0, 1);
  assert(s.winner === 0, '抽光牌组立即胜利');
}


console.log('测试 14：翻开时逐张询问（结算 / 盖回）');
{
  const s = makeGame(['kafka', 'script_page']);
  s.players[0].interactive = true;

  E.revealTop(s, 0, 2);
  assert(s.pendingReveal && s.pendingReveal.defId === 'kafka', '第一张挂起等玩家决定');
  assert(s.pendingReveal.remaining === 1, '记下这一批还剩 1 张');
  assert(s.players[0].foresight.length === 0, '还没决定就不该进预见区');

  E.resolvePendingReveal(s, true);
  assert(s.players[0].foresight.some(c => c.defId === 'kafka'), '选择结算 → 卡芙卡进预见区');
  assert(s.players[0].hand.some(c => c.defId === 'spirit_words'), '结算时跑到了被翻开效果');
  assert(s.pendingReveal && s.pendingReveal.defId === 'script_page', '接着问第二张');

  E.resolvePendingReveal(s, false);
  assert(!s.pendingReveal, '整批问完了');
  assert(s.players[0].foresight.every(c => c.defId !== 'script_page'), '盖回的不进预见区');
  assert(s.players[0].deck[0].defId === 'script_page' && s.players[0].deck[0].returned === true,
    '盖回留在牌组顶并标记 returned');
}

console.log('测试 15：翻开时选结算，卡牌自己再开的下一批照样要问');
{
  const s = makeGame(['script_page', 'kafka', 'neutral_scout']);
  s.players[0].interactive = true;
  E.revealTop(s, 0, 1);
  assert(s.pendingReveal && s.pendingReveal.defId === 'script_page', '先问一页剧本');
  E.resolvePendingReveal(s, true);   // 结算剧本 → 它自己再翻 1 张
  assert(s.pendingReveal && s.pendingReveal.defId === 'kafka', '嵌套开出的那一张也要问');
  E.resolvePendingReveal(s, true);
  assert(!s.pendingReveal, '嵌套批次也收得住');
  assert(s.players[0].foresight.length === 2, '两张都进了预见区');
}

console.log('测试 16：AI（非交互）翻开时不打断，按默认结算');
{
  const s = makeGame(['kafka', 'script_page']);
  E.revealTop(s, 0, 2);
  assert(!s.pendingReveal, '没人问，直接结算');
  assert(s.players[0].foresight.length === 2, '两张都进预见区');
}

console.log('测试 17：卡芙卡进阶要选目标');
{
  const s = makeGame([]);
  s.turn = 5;                    // 全局第5回合推到进阶门槛
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  s.active = 0;
  const k = E.makeCard('kafka');
  s.players[0].field.push(k);
  const foe = E.makeCard('neutral_scout');
  foe.health = 6; foe.maxHealth = 6;
  s.players[1].field.push(foe);

  const spec = E.describeAdvanceChoice(s, 0, k.uid);
  assert(spec && spec.kind === 'target', '卡芙卡进阶给出选目标请求');
  assert(spec.candidates.length === 1 && spec.candidates[0].uid === foe.uid, '候选是敌方角色');
  assert(spec.allowLeader === true, '也能选敌方牌手');

  E.evolve(s, 0, k.uid, foe.uid);
  assert(foe.health === 4, '对选中的角色造成 2 点');
  assert(foe.shock === 1, '并附加 1 层触电');
  assert(s.players[1].leaderHp === 20, '没打牌手');
}

console.log('测试 18：不给目标时按候选自动挑，不会默认打脸');
{
  const s = makeGame([]);
  s.turn = 5;                    // 全局第5回合推到进阶门槛
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  s.active = 0;
  const k = E.makeCard('kafka');
  s.players[0].field.push(k);
  const foe = E.makeCard('neutral_scout');
  foe.health = 6; foe.maxHealth = 6;
  s.players[1].field.push(foe);
  E.evolve(s, 0, k.uid);
  assert(foe.health === 4, '自动挑敌方角色');
  assert(s.players[1].leaderHp === 20, '牌手没受伤');
}

console.log('测试 19：卡芙卡 3/2/2 极速噬血，进阶只给一张言灵减费');
{
  const s = makeGame([]);
  const k = E.makeCard('kafka');
  s.players[0].field.push(k);
  assert(E.CARD_DEFS.kafka.cost === 3 && k.attack === 2 && k.health === 2,
    '卡芙卡数值是 3/2/2');
  assert(k.keywords.indexOf('storm') >= 0 && k.keywords.indexOf('lifesteal') >= 0,
    '带极速与噬血');
  const w1 = E.makeCard('spirit_words');
  const w2 = E.makeCard('spirit_words');
  s.players[0].hand.push(w1, w2);
  const foe = E.makeCard('neutral_scout');
  foe.health = 6; foe.maxHealth = 6;
  s.players[1].field.push(foe);
  s.turn = 5;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  s.active = 0;
  E.evolve(s, 0, k.uid, foe.uid);
  assert(w1.costMod === -1 && w2.costMod === 0, '只有一张言灵费用 -1');
  assert(foe.health === 4 && foe.shock === 1, '进阶仍造成 2 伤并附加触电');
}

console.log('全部通过');