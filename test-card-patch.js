/**
 * 改卡补丁专项测试：12 项机制改动。
 */
const E = require('./engine.js');
['cards', 'cards-train', 'cards-xianzhou', 'cards-memoria', 'cards-ipc',
  'cards-starhunter', 'cards-neutral', 'cards-dlc1', 'cards-dlc2']
  .forEach(f => require('./' + f));

function makeGame() {
  const s = E.createGame(new Array(40).fill('neutral_scout'), new Array(40).fill('neutral_scout'),
    { nameA: '测试', nameB: '对手', factionA: 'xianzhou' });
  E.beginGame(s, { shuffle: false });
  s.players[0].hand.length = 0;
  s.players[1].hand.length = 0;
  s.players[0].deck = [];
  s.players[1].deck = [];
  s.players[0].energy = 10;
  s.players[1].energy = 10;
  s.active = 0;
  return s;
}
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}
function give(s, p, id) { const c = E.makeCard(id); s.players[p].hand.push(c); return c; }
function put(s, p, id) { const c = E.makeCard(id); s.players[p].field.push(c); return c; }
function foe(s, hp) {
  const c = put(s, 1, 'neutral_scout');
  c.health = c.maxHealth = hp || 20;
  c.attack = 0;
  return c;
}
function unlockEvolve(s, p) {
  s.players[p].turnsTaken = 5;
  s.players[p].evolveEnabled = true;
  s.players[p].evolveLeft = 2;
  s.active = p;
}

console.log('补丁 1：焰轮八叶·云璃 3/1/3、守护、效果免疫、协作自动进阶、进阶全体手牌 buff');
{
  const d = E.CARD_DEFS.yunli;
  assert(d.cost === 3 && d.attack === 1 && d.health === 3, '身材 3/1/3');
  assert(d.keywords.indexOf('guard') >= 0 && d.effectProof === true, '守护 + 不会被效果消失');
  const s = makeGame();
  s.players[0].cooperation = 8;
  const y = give(s, 0, 'yunli');
  const ally = give(s, 0, 'neutral_scout');
  E.playCard(s, 0, y.uid);
  const yl = s.players[0].field.find(function (c) { return c.defId === 'yunli'; });
  assert(yl.evolved, '协作≥8 打出时自动进阶');
  assert(ally.attack === 1 && ally.health === 2,
    '协作 8（入场+1 后 9）进阶时手牌角色 +0/+1');
}
{
  const s = makeGame();
  s.players[0].cooperation = 12;
  const y = give(s, 0, 'yunli');
  const ally = give(s, 0, 'neutral_scout');
  E.playCard(s, 0, y.uid);
  assert(ally.attack === 2 && ally.health === 2, '协作≥12 进阶时手牌角色 +1/+1');
}
{
  const s = makeGame();
  const y = put(s, 0, 'yunli');
  const atk = foe(s, 20);
  const before = atk.health;
  E.CARD_DEFS.yunli.onHit(s, 0, y, atk);
  assert(atk.health === before - 1, '受击对攻击者造成 1 点（原为 2 点）');
  s.players[1].field.length = 0;
  E.CARD_DEFS.yunli.onHit(s, 0, y, null);
  assert(s.players[1].leaderHp === 19, '攻击者已死亡且无其他敌人时打牌手 1 点');
}

console.log('补丁 2：飞黄 4/3/1');
{
  const d = E.CARD_DEFS.feihuang;
  assert(d.cost === 4 && d.attack === 3 && d.health === 1, '飞黄身材 4/3/1');
}

console.log('补丁 3：景元进阶 x 为协作一半向下取整，不超过 9');
{
  const s = makeGame();
  const jy = put(s, 0, 'jingyuan');
  s.players[0].cooperation = 7;
  unlockEvolve(s, 0);
  E.evolve(s, 0, jy.uid);
  const sj = s.players[0].field.find(function (c) { return c.defId === 'shenjun'; });
  assert(sj && sj.attack === 3, '协作 7 时神君攻击力 3（向下取整）');
}
{
  const s = makeGame();
  const jy = put(s, 0, 'jingyuan');
  s.players[0].cooperation = 30;
  unlockEvolve(s, 0);
  E.evolve(s, 0, jy.uid);
  const sj = s.players[0].field.find(function (c) { return c.defId === 'shenjun'; });
  assert(sj && sj.attack === 9, '协作 30 时一半 15 仍封顶 9');
}

console.log('补丁 3b：神君伤害优先分配敌方角色，溢出才打牌手');
{
  const s = makeGame();
  const sj = put(s, 0, 'shenjun');
  sj.attack = 4;
  const t1 = foe(s, 20);
  const t2 = foe(s, 20);
  s.players[1].leaderHp = 20;
  E.CARD_DEFS.shenjun.onTurnEnd(s, 0, sj);
  assert(t1.health === 18 && t2.health === 18, '4 点平均分配给 2 个敌方角色');
  assert(s.players[1].leaderHp === 20, '角色还活着时牌手不受伤');
}
{
  const s = makeGame();
  const sj = put(s, 0, 'shenjun');
  sj.attack = 9;
  const t1 = foe(s, 2);
  s.players[1].leaderHp = 20;
  E.CARD_DEFS.shenjun.onTurnEnd(s, 0, sj);
  assert(E.findCard(s, t1.uid) === null || t1.health <= 0, '角色被打死');
  assert(s.players[1].leaderHp === 13, '剩余 7 点伤害溢出到敌方牌手');
}

console.log('补丁 4：大黑塔研究≥8 进阶不消耗次数');
{
  const s = makeGame();
  const b = put(s, 0, 'big_black_taste');
  unlockEvolve(s, 0);
  const before = s.players[0].evolveLeft;
  b.research = 7;
  // 研究 7 时仍消耗进阶次数
  E.evolve(s, 0, b.uid);
  assert(s.players[0].evolveLeft === before - 1, '研究 7 消耗进阶次数');
  s.players[0].evolvedThisTurn = false;
  const b2 = put(s, 0, 'big_black_taste');
  b2.research = 8;
  const before2 = s.players[0].evolveLeft;
  E.evolve(s, 0, b2.uid);
  assert(s.players[0].evolveLeft === before2, '研究 8 进阶不消耗进阶次数');
}

console.log('补丁 5：三八面骰其余手牌消失、抽等量、费用-1');
{
  const s = makeGame();
  const dice = give(s, 0, 'curio_prism_dice');
  const card = give(s, 0, 'curio_true_mech');
  s.players[0].deck = [E.makeCard('all_units_obey')];
  E.playCard(s, 0, dice.uid);
  assert(card.attack === 5 && card.health === 5, '旧目标未获 +1/+1');
  assert(s.players[0].hand.length === 1 && s.players[0].hand[0].defId === 'all_units_obey',
    '新抽等量手牌');
  assert(s.players[0].hand[0].costMod === -1, '新抽手牌费用 -1');
}

console.log('补丁 6：知更鸟手牌中一回合一次进阶减费、打出 +1/+1');
{
  const s = makeGame();
  const robin = give(s, 0, 'p2_robin');
  const ally = put(s, 0, 'neutral_scout');
  unlockEvolve(s, 0);
  const a2 = put(s, 0, 'neutral_scout');
  E.evolve(s, 0, a2.uid);
  assert(E.effectiveCost(robin, 0) === 7, '我方角色进阶使手牌知更鸟费用 -1');
  s.players[0].evolvedThisTurn = false;
  const a3 = put(s, 0, 'neutral_scout');
  E.evolve(s, 0, a3.uid);
  assert(E.effectiveCost(robin, 0) === 7, '同回合第二次进阶不再减费');
  const allyBefore = [ally.attack, ally.health];
  E.playCard(s, 0, robin.uid);
  assert(ally.attack === allyBefore[0] + 1 && ally.health === allyBefore[1] + 1,
    '打出效果改为 +1/+1');
}

console.log('补丁 7：椒丘 / 海瑟音 dot 全体 + 进阶额外一层');
{
  const s = makeGame();
  const jq = give(s, 0, 'jiaqiu');
  const t = foe(s, 20);
  s.players[1].leaderHp = 20;
  E.playCard(s, 0, jq.uid);
  assert(t.burn === 1 && s.players[1].leaderBurn === 1, '椒丘打出对敌方角色+牌手各 1 层灼烧');
  unlockEvolve(s, 0);
  const jq2 = put(s, 0, 'jiaqiu');
  E.evolve(s, 0, jq2.uid);
  assert(t.burn === 2 && s.players[1].leaderBurn === 2, '椒丘进阶再附加 1 层灼烧');

  const s2 = makeGame();
  const hsy = give(s2, 0, 'char_titan_heserion');
  const t2 = foe(s2, 20);
  s2.players[1].leaderHp = 20;
  E.playCard(s2, 0, hsy.uid);
  assert(t2.wound === 1 && s2.players[1].leaderWound === 1, '海瑟音打出对敌方角色+牌手各 1 层裂伤');
  unlockEvolve(s2, 0);
  const hsy2 = put(s2, 0, 'char_titan_heserion');
  E.evolve(s2, 0, hsy2.uid);
  assert(t2.wound === 2 && s2.players[1].leaderWound === 2, '海瑟音进阶再附加 1 层裂伤');
}

console.log('补丁 8：飞霄 4/1/4');
{
  const d = E.CARD_DEFS.feixiao;
  assert(d.cost === 5 && d.attack === 1 && d.health === 4, '飞霄身材 5/1/4');
}

console.log('补丁 9：黄泉 0 费打出时进阶获得极速');
{
  const s = makeGame();
  const a = give(s, 0, 'p2_acheron');
  a.costMod = -9; // 通过其他减费途径压到 0 费
  foe(s, 20);
  E.playCard(s, 0, a.uid);
  const aOnField = s.players[0].field.find(function (c) { return c.defId === 'p2_acheron'; });
  assert(aOnField.playedAtZeroCost === true, '记录打出时为 0 费');
  unlockEvolve(s, 0);
  s.players[0].evolvedThisTurn = false;
  E.evolve(s, 0, aOnField.uid);
  assert(aOnField.keywords.indexOf('storm') >= 0, '进阶获得极速');
}

console.log('补丁 10：支离千冶·刃进阶为所有敌人附加灼烧');
{
  const s = makeGame();
  const blade = put(s, 0, 'blade_thousand');
  const t = foe(s, 20);
  s.players[1].leaderHp = 20;
  unlockEvolve(s, 0);
  E.evolve(s, 0, blade.uid);
  assert(t.burn === 1 && s.players[1].leaderBurn === 1, '进阶为所有敌人附加灼烧');
}

console.log('补丁 11：卡芙卡打出全体感电+言灵，进阶全体 1 伤并结算 dot');
{
  const s = makeGame();
  const k = give(s, 0, 'kafka');
  const t = foe(s, 20);
  s.players[1].leaderHp = 20;
  E.playCard(s, 0, k.uid);
  assert(t.shock === 1 && s.players[1].leaderShock === 1, '打出为所有敌人附加感电');
  assert(s.players[0].hand.some(function (c) { return c.defId === 'spirit_words'; }), '言灵加入手牌');
}
{
  const s = makeGame();
  const k = put(s, 0, 'kafka');
  const t = foe(s, 20);
  t.shock = 3;
  s.players[1].leaderHp = 20;
  unlockEvolve(s, 0);
  E.evolve(s, 0, k.uid);
  assert(t.health === 18, '进阶 1 点基础伤害 + 触电结算固定 1 点 = 2 点');
  assert(t.shock === 0, '结算后层数清零');
  assert(s.players[1].leaderHp === 19, '牌手也吃 1 点基础伤害');
}
{
  const s = makeGame();
  const k = put(s, 0, 'kafka');
  const t = foe(s, 20);
  t.shock = 3;
  for (let i = 0; i < 9; i++) s.players[0].foresight.push(E.makeCard('neutral_scout'));
  unlockEvolve(s, 0);
  E.evolve(s, 0, k.uid);
  assert(t.shock === 3, '预见区 > 8 时结算不消耗层数');
  assert(t.health === 18, '仍然结算 1 + 1 点伤害');
}

console.log('补充：触电是负面效果，附加时触发黄泉减费；结算与灼烧/裂伤一致');
{
  const s = makeGame();
  const a = give(s, 0, 'p2_acheron');
  const t = foe(s, 20);
  const before = E.effectiveCost(a, 0);
  E.FX.applyAilment(s, 1, t, 'shock', 1);
  assert(E.effectiveCost(a, 0) === before - 1, '附加触电算一次负面状态，黄泉费用 -1');
  // 回合开始结算：3 层触电也只造成 1 点伤害、减 1 层
  t.shock = 3;
  const hp = t.health;
  E.FX.tickAilments(s, 1);
  assert(t.shock === 2 && t.health === hp - 1, '回合开始固定 1 伤、减 1 层');
}

console.log('补丁 12：诡弈砂金 / 戏浪沙金身材 2/1/3');
{
  const a = E.CARD_DEFS.aventurine, b = E.CARD_DEFS.aventurine_summer;
  assert(a.cost === 2 && a.attack === 1 && a.health === 3, '诡弈砂金 2/1/3');
  assert(b.cost === 2 && b.attack === 1 && b.health === 3, '戏浪沙金 2/1/3');
}

console.log('修复：bindState 同步 uidCounter，避免新卡 uid 撞车导致云吟术显示错牌效');
{
  const s = makeGame();
  // 模拟 PvP 覆盖远端状态：某张已有卡的 uid 远大于本地计数器
  const probe = E.makeCard('neutral_scout');
  const bigUid = probe.uid + 100000;
  const existing = give(s, 0, 'neutral_scout');
  existing.uid = bigUid;
  E.bindState(s);
  // 饮月君给出的云吟术应当拿到全新 uid，而不是撞到已有卡
  const melody = E.makeCard('cloud_melody');
  assert(melody.uid > bigUid, 'bindState 抬升计数器后，新云吟术 uid 不与远端卡撞车');
  s.players[0].hand.push(melody);
  const found = E.findCard(s, melody.uid);
  assert(found && found.card.defId === 'cloud_melody',
    '按 uid 定位到云吟术本体，浮窗显示正确牌效、点击操作正确对象');
}

console.log('费用改动：飞霄/景元 5 费，椒丘进阶检索 5 费');
{
  assert(E.CARD_DEFS.feixiao.cost === 5, '飞霄 5 费');
  assert(E.CARD_DEFS.jingyuan.cost === 5, '景元 5 费');
  assert(E.CARD_DEFS.jiaqiu.text.indexOf('5费角色卡') >= 0, '椒丘卡面写「5费角色卡」');
  assert(E.CARD_DEFS.finished_thesis.cost === 5, '论文成稿 5 费');
  const s = makeGame();
  s.turn = 5; s.players[0].turnsTaken = 5; s.players[0].leaderHp = 20;
  s.players[0].deck.push(E.makeCard('himeko'));    // 4 费，不应再被抽
  s.players[0].deck.push(E.makeCard('welt_yang')); // 5 费，应被抽
  const j = give(s, 0, 'jiaqiu');
  E.playCard(s, 0, j.uid);
  s.players[0].evolveLeft = 0;
  E.evolve(s, 0, j.uid);
  assert(!s.players[0].hand.some(function (c) { return c.defId === 'himeko'; }),
    '4 费角色不再被椒丘进阶检索');
  const w = s.players[0].hand.find(function (c) { return c.defId === 'welt_yang'; });
  assert(!!w && w.costMod === -1, '5 费角色被检索并减费 1');
}

console.log('条件提示：研究阈值从卡面文本解析');
{
  const s = makeGame();
  const r = give(s, 0, 'p2_ruan_mei_reward'); // 卡面：研究进度不低于 6
  assert(E.conditionReady(s, 0, r) === false, '研究进度不足时不提示');
  r.research = 6;
  assert(E.conditionReady(s, 0, r) === true, '研究进度达标时提示');

  // 论文成稿的 x 是间接定义（研究一半上取整），文本解析不到，靠显式 condition
  const t = give(s, 0, 'finished_thesis');
  assert(E.conditionReady(s, 0, t) === false, '论文成稿研究不足 7 时不提示');
  t.research = 7;
  assert(E.conditionReady(s, 0, t) === true, '论文成稿研究达 7（x≥4）时提示');
}

console.log('条件提示：协作阈值');
{
  const s = makeGame();
  const y = give(s, 0, 'yunli'); // 卡面：协作不低于 8
  assert(E.conditionReady(s, 0, y) === false, '协作不足时不提示');
  s.players[0].cooperation = 8;
  assert(E.conditionReady(s, 0, y) === true, '协作达标时提示');
}

console.log('条件提示：青雀四张同费手牌');
{
  const s = makeGame();
  const q = give(s, 0, 'p2_qingque');
  assert(E.conditionReady(s, 0, q) === false, '同费手牌不足四张时不提示');
  for (let i = 0; i < 4; i++) give(s, 0, 'neutral_scout');
  assert(E.conditionReady(s, 0, q) === true, '四张同费手牌时提示');
  s.players[0].hand = [q];
  ['himeko', 'welt_yang', 'yunli', 'jiaqiu'].forEach(function (id) { give(s, 0, id); });
  assert(E.conditionReady(s, 0, q) === false, '四张不同费用时不提示');
}

console.log('条件提示：显式 condition（椒丘血量 / 卡芙卡预见区）');
{
  const s = makeGame();
  const j = give(s, 0, 'jiaqiu');
  s.players[0].leaderHp = 14;
  assert(E.conditionReady(s, 0, j) === false, '椒丘血量不足 15 不提示');
  s.players[0].leaderHp = 15;
  assert(E.conditionReady(s, 0, j) === true, '椒丘血量达到 15 时提示');

  const k = give(s, 0, 'kafka');
  assert(E.conditionReady(s, 0, k) === false, '卡芙卡预见区不超过 8 时不提示');
  for (let i = 0; i < 9; i++) s.players[0].foresight.push(E.makeCard('neutral_scout'));
  assert(E.conditionReady(s, 0, k) === true, '卡芙卡预见区大于 8 时提示');
}

console.log('改卡补丁专项测试全部通过');
