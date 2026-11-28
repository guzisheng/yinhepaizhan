const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
const deckIPC = globalThis.IPC_DECK;
const deckOther = globalThis.GALAXY_SCHOLAR_DECK;

function setup() {
  const s = E.createGame(deckIPC.slice(), deckOther.slice(), { nameA: '公司', nameB: '学者', factionA: 'ipc' });
  E.beginGame(s, { shuffle: false });
  return s;
}
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}
function give(s, p, id) { const c = E.makeCard(id); s.players[p].hand.push(c); return c; }
function energy(s, p, n) { s.players[p].energy = n; }

console.log('测试 1：资本回血、负债受伤');
{
  const s = setup();
  s.players[0].leaderHp = 15;
  E.FX.gainCapital(s, 0, 3, 'test');
  assert(s.players[0].leaderHp === 18, '获得3资本回复3血');
  E.FX.gainDebt(s, 0, 2, 'test');
  assert(s.players[0].leaderHp === 16, '获得2负债受到2伤');
  assert(s.players[0].capital === 3 && s.players[0].debt === 2, '资本/负债数值正确');
}

console.log('测试 1a：noDamage 只加负债不重复扣血');
{
  const s = setup();
  s.players[0].leaderHp = 15;
  E.FX.gainDebt(s, 0, 2, 'test:noDamage', { noDamage: true });
  assert(s.players[0].debt === 2, '负债正常增加');
  assert(s.players[0].leaderHp === 15, 'noDamage 时不触发阵营的负债伤害');
}

console.log('测试 1b：公司阵营回合结束的剩余费用优先偿还负债');
{
  const s = setup();
  s.players[0].capital = 0;
  s.players[0].leaderHp = 15;
  s.players[0].energy = 3;
  s.active = 0;
  E.endTurn(s);
  assert(s.players[0].capital === 3, '无负债时 3 点剩余费用 → 3 点资本');
  assert(s.players[0].leaderHp === 18, '获得 3 点资本回复 3 点生命');

  const t = setup();
  t.players[0].capital = 0;
  t.players[0].debt = 2;
  t.players[0].leaderHp = 15;
  t.players[0].energy = 3;
  t.active = 0;
  E.endTurn(t);
  assert(t.players[0].debt === 0, '3 点费用先还清 2 点负债');
  assert(t.players[0].capital === 1, '剩下的 1 点才变成资本');
  assert(t.players[0].leaderHp === 16, '只对实际获得的 1 点资本回血');

  const u = setup();
  u.players[0].capital = 0;
  u.players[0].debt = 5;
  u.players[0].leaderHp = 15;
  u.players[0].energy = 2;
  u.active = 0;
  E.endTurn(u);
  assert(u.players[0].debt === 3 && u.players[0].capital === 0, '负债未还清时不产生资本');
  assert(u.players[0].leaderHp === 15, '没获得资本就不回血');

  const v = E.createGame(deckOther.slice(), deckIPC.slice(),
    { nameA: '学者', nameB: '公司', factionA: null, factionB: 'ipc' });
  E.beginGame(v, { shuffle: false });
  v.active = 0;
  v.players[0].energy = 4;
  v.players[0].capital = 0;
  E.endTurn(v);
  assert(v.players[0].capital === 0, '非公司阵营不转化剩余费用');
}

console.log('测试 2：资本不足时转为负债');
{
  const s = setup();
  s.players[0].capital = 1;
  s.players[0].leaderHp = 20;
  E.FX.spendCapital(s, 0, 3, 'test');
  assert(s.players[0].capital === 0, '资本清零');
  assert(s.players[0].debt === 2, '缺口2转为负债');
  assert(s.players[0].leaderHp === 18, '负债造成2点伤害');
}

console.log('测试 3：回合开始的资本/负债利息');
{
  const s = setup();
  s.players[1].capital = 5;
  s.players[1].debt = 5;
  s.players[1].leaderHp = 20;
  s.players[0].energy = 0;
  E.endTurn(s); // 切到玩家1回合
  assert(s.players[1].capital === 6, '5资本 → 回合开始+1资本');
  assert(s.players[1].debt === 6, '5负债 → 回合开始+1负债');
}

console.log('测试 4：护盾吸收牌手伤害');
{
  const s = setup();
  E.FX.gainShield(s, 0, 3);
  const hpBefore = s.players[0].leaderHp;
  E.damage(s, 1, 0, null, 5);
  assert(s.players[0].shield === 0, '护盾被消耗');
  assert(s.players[0].leaderHp === hpBefore - 2, '溢出2点才扣血');
}

console.log('测试 5：珍珠入场 ≥2费时换1资本并自动进阶');
{
  const s = setup();
  const p = give(s, 0, 'pearl');
  energy(s, 0, 10);
  s.players[0].leaderHp = 20;
  const before = s.players[0].capital;
  E.playCard(s, 0, p.uid);
  assert(p.evolved === true, '入场后自动进阶');
  assert(s.players[0].capital === before + 2, '入场1资本 + 进阶1资本 = 2');
  assert(s.players[0].energy === 8, '1费出场 + 额外消耗1费 = 剩8');
  const pearls = s.players[0].field.filter(function (c) { return c.defId === 'pearl'; });
  assert(pearls.length === 2, '进阶召唤了一张未进阶珍珠（场上共2张）');
  assert(pearls.some(function (c) { return !c.evolved; }), '召唤的珍珠未进阶');
}
{
  // 剩余费用不足2时不触发进阶
  const s = setup();
  const p = give(s, 0, 'pearl');
  energy(s, 0, 2);   // 打完1费剩1，不足2
  E.playCard(s, 0, p.uid);
  assert(p.evolved === false, '剩余费用<2时不进阶');
  assert(s.players[0].energy === 1, '不额外消耗费用');
}

console.log('测试 6：鉴知给1资本与美学底本');
{
  const s = setup();
  s.players[0].field.push(E.makeCard('neutral_scout'));
  const target = s.players[0].field[0];
  const ins = give(s, 0, 'insight');
  energy(s, 0, 10);
  const before = s.players[0].capital;
  E.playCard(s, 0, ins.uid, target.uid);
  assert(s.players[0].capital === before + 1, '牌手获得1资本');
  assert(target.aesthetics === true, '角色获得美学底本');
}

console.log('测试 6b：美学底本任意攻击都触发（打角色也算）');
{
  const s = setup();
  s.players[0].field.length = 0;
  E.FX.summon(s, 0, 'numby', 1);
  E.FX.summon(s, 0, 'pearl', 1);
  const numby = s.players[0].field[0];
  const pearl = s.players[0].field[1];
  const ins = give(s, 0, 'insight');
  energy(s, 0, 10);
  E.playCard(s, 0, ins.uid, undefined, { targets: [numby.uid] });
  assert(numby.aesthetics === true, '账账获得美学底本');

  const foe = E.makeCard('neutral_scout');
  E.enterField(s, 1, foe, false);
  numby.canAttack = true;
  numby.enteredTurn = -99;
  const capBefore = s.players[0].capital;
  E.attack(s, 0, numby.uid, foe.uid);
  assert(pearl.evolved === true, '攻击敌方角色也进阶真珠');
  const ev = s.log.filter(function (l) { return l.type === 'aesthetics'; }).pop();
  assert(!!ev && ev.advanced === 1, '攻击角色同样发出美学底本事件');
  assert(s.players[0].capital > capBefore + 1, '除了账账自己的1资本还拿到了美学底本的收益');
}

console.log('测试 6b2：突袭角色入场当回合撞角色也能触发美学底本');
{
  const s = setup();
  s.players[0].field.length = 0;
  s.players[1].field.length = 0;
  E.FX.summon(s, 0, 'numby', 1);          // 本回合入场，带突袭
  E.FX.summon(s, 0, 'pearl', 1);
  const numby = s.players[0].field[0];
  const ins = give(s, 0, 'insight');
  energy(s, 0, 10);
  E.playCard(s, 0, ins.uid, undefined, { targets: [numby.uid] });
  const guard = E.makeCard('neutral_scout');
  E.enterField(s, 1, guard, false);
  numby.canAttack = true;
  assert(E.canHitLeader(s, 0, numby.uid) === false, '入场当回合确实不能打牌手');
  E.attack(s, 0, numby.uid, guard.uid);
  assert(s.log.some(function (l) { return l.type === 'aesthetics'; }),
    '不能打脸没关系，撞角色照样触发美学底本');
}

console.log('测试 6c：攻击牌手时美学底本自动进阶真珠并给资本');
{
  const s = setup();
  s.players[0].field.length = 0;
  s.players[1].field.length = 0;
  E.FX.summon(s, 0, 'numby', 1);
  E.FX.summon(s, 0, 'pearl', 1);
  const numby = s.players[0].field[0];
  const ins = give(s, 0, 'insight');
  energy(s, 0, 10);
  E.playCard(s, 0, ins.uid, undefined, { targets: [numby.uid] });
  numby.canAttack = true;
  numby.enteredTurn = -99;
  const capBefore = s.players[0].capital;
  E.attack(s, 0, numby.uid, null);
  // 消耗1资本进阶 → 进阶又给1资本 → 已进阶真珠每个+1；账账自己攻击时+1
  const evolved = s.players[0].field.filter(function (c) { return c.defId === 'pearl' && c.evolved; });
  assert(evolved.length === 1, '一个有未进阶真珠被自动进阶');
  const ev = s.log.filter(function (l) { return l.type === 'aesthetics'; }).pop();
  assert(!!ev, '发出美学底本事件');
  assert(ev.advanced === 1 && ev.capital === 1 && ev.pearlCount === 1,
    '事件带进阶数 / 资本数 / 触发时的真珠数（供日志与飘字）');
  assert(s.players[0].capital > capBefore, '资本净增');
}

console.log('测试 6d：场上没有真珠也要留下事件，不能静默');
{
  const s = setup();
  s.players[0].field.length = 0;
  s.players[1].field.length = 0;
  E.FX.summon(s, 0, 'numby', 1);
  const numby = s.players[0].field[0];
  const ins = give(s, 0, 'insight');
  energy(s, 0, 10);
  E.playCard(s, 0, ins.uid, undefined, { targets: [numby.uid] });
  numby.canAttack = true;
  numby.enteredTurn = -99;
  const capBefore = s.players[0].capital;
  E.attack(s, 0, numby.uid, null);
  const ev = s.log.filter(function (l) { return l.type === 'aesthetics'; }).pop();
  assert(!!ev && ev.pearlCount === 0 && ev.advanced === 0 && ev.capital === 0,
    '无真珠时事件仍会发出（pearlCount=0）');
  assert(s.players[0].capital === capBefore + 1, '只有账账自己的1资本');
}

console.log('测试 7：翡翠入场抽石心十人并减费，在场吞噬友军');
{
  const s = setup();
  const jade = E.makeCard('jade');
  assert(E.CARD_DEFS.jade.cost === 8, '翡翠费用为 8');
  s.players[0].field.push(jade);
  s.players[0].deck = [E.makeCard('topaz')];
  s.players[0].capital = 10;
  const beforeEnergy = s.players[0].energy = 2;
  E.CARD_DEFS.jade.onEnter(s, 0, jade);
  const drawn = s.players[0].hand.find(function (c) { return c.defId === 'topaz'; });
  assert(!!drawn, '入场抽取一张石心十人角色卡');
  assert(drawn && drawn.costMod === -1, '手牌中所有石心十人角色卡费用-1');

  // 5 费随从 z=2，用来区分「获得1费用」和旧的「获得z费用」
  const ally = E.makeCard('curio_true_mech'); // 5 费无「无法被效果破坏」
  const beforeAtk = jade.attack;
  const beforeCap = s.players[0].capital;
  E.enterField(s, 0, ally, false);
  assert(!s.players[0].field.includes(ally), '入场的友方角色被破坏');
  assert(s.players[0].capital === beforeCap - 2, '消耗 z=2 点资本');
  assert(jade.attack > beforeAtk, '翡翠获得攻击力加成');
  assert(s.players[0].energy === beforeEnergy + 1, '牌手获得1费用而不是z费用');

  s.turn = 9;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  s.players[0].evolvedThisTurn = false;
  E.evolve(s, 0, jade.uid);
  assert(jade.keywords.indexOf('storm') >= 0 && jade.keywords.indexOf('lifesteal') >= 0,
    '进阶获得极速和噬血');
  assert(jade.extraAttacks === 1, '进阶获得一回合可攻击2次');
}

console.log('测试 8：舒俱无视守护');
{
  const s = setup();
  const sug = E.makeCard('sugilite');
  assert(E.CARD_DEFS.sugilite.cost === 5 && sug.attack === 2 && sug.health === 3,
    '舒俱面板为 5/2/3');
  sug.canAttack = true;
  s.players[0].field.push(sug);
  s.players[0].capital = 0;
  const guard = E.makeCard('neutral_scout');
  guard.keywords.push('guard');
  s.players[1].field.push(guard);
  const hpBefore = s.players[1].leaderHp;
  E.attack(s, 0, sug.uid); // 直接打脸
  assert(s.players[1].leaderHp === hpBefore - sug.attack, '无视守护直接攻击牌手');
}

console.log('测试 8b：舒俱入场与进阶');
{
  const s = setup();
  const sug = give(s, 0, 'sugilite');
  energy(s, 0, 10);
  s.players[0].capital = 10;
  s.players[1].leaderHp = 20;
  E.playCard(s, 0, sug.uid);
  assert(s.players[0].capital === 7, '入场消耗3资本');
  assert(s.players[1].debt === 3, '敌方获得3负债');
  assert(s.players[1].leaderHp === 17, '非公司玩家只受一次3点伤害，不重复扣血');
  assert(s.log.filter(function (e) {
    return e.type === 'damageLeader' && e.targetPlayer === 1;
  }).length === 1, '只有一条牌手伤害记录');

  s.players[1].debt = 6;
  E.CARD_DEFS.sugilite.onAdvance(s, 0, sug);
  assert(sug.keywords.indexOf('storm') >= 0, '进阶获得极速');
  assert(sug.attack === 5, '敌方负债6 → x=3，舒俱 2/3 变 5/3');

  const s2 = E.createGame(deckIPC.slice(), deckIPC.slice(), {
    nameA: '公司A', nameB: '公司B', factionA: 'ipc', factionB: 'ipc'
  });
  E.beginGame(s2, { shuffle: false });
  const sug2 = give(s2, 0, 'sugilite');
  energy(s2, 0, 10);
  s2.players[0].capital = 10;
  s2.players[1].leaderHp = 20;
  E.playCard(s2, 0, sug2.uid);
  assert(s2.players[1].debt === 3 && s2.players[1].leaderHp === 17,
    '公司玩家获得3负债，按阵营能力扣3血');
}

console.log('测试 9：一回合可攻击2次');
{
  const s = setup();
  const a = E.makeCard('jade');
  a.extraAttacks = 1;
  a.canAttack = true;
  s.players[0].field.push(a);
  const hpBefore = s.players[1].leaderHp;
  E.attack(s, 0, a.uid);
  assert(a.canAttack === true, '第一次攻击后仍可攻击');
  E.attack(s, 0, a.uid);
  assert(a.canAttack === false, '第二次攻击后回合内不可再攻击');
  assert(s.players[1].leaderHp === hpBefore - a.attack * 2, '造成两次攻击伤害');
}

console.log('测试 10：远期合约消耗3资本提高费用上限');
{
  const s = setup();
  const c = give(s, 0, 'forward_contract');
  energy(s, 0, 10);
  s.players[0].maxEnergy = 10;
  s.players[0].leaderHp = 20;
  s.players[0].capital = 3;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].maxEnergyBonus === 1, '费用上限 +1');
  // 上限要当场生效，否则玩家要等到已经顶到 10 的回合才看得出来
  assert(s.players[0].maxEnergy === 11, '上限当场从 10 抬到 11');
  assert(s.players[0].energy === 7, '只抬上限不回费：打出花 3 费 → 10-3=7');
  assert(s.players[0].capital === 0, '消耗3资本');
  assert(s.players[0].debt === 0, '资本足够时不产生负债');
}
{
  // 资本不足：差额转负债（阵营规则）
  const s = setup();
  const c = give(s, 0, 'forward_contract');
  energy(s, 0, 10);
  s.players[0].leaderHp = 20;
  s.players[0].capital = 1;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].debt === 2, '资本缺口2转为负债');
}

console.log('测试 11：强制合作转移负债');
{
  const s = setup();
  s.players[0].debt = 6;
  s.players[0].leaderHp = 20;
  const c = give(s, 0, 'forced_cooperation');
  energy(s, 0, 10);
  const foeMaxBefore = s.players[1].maxEnergy;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].debt === 3, '我方负债减半');
  assert(s.players[1].debt === 3, '敌方获得3负债');
  assert(s.players[1].leaderHp === 17, '敌方受到3点伤害');
  assert(s.players[0].maxEnergyBonus === 1 && s.players[1].maxEnergyBonus === 1, '双方费用上限+1');
  assert(s.players[1].maxEnergy === foeMaxBefore + 1, '敌方上限也当场 +1（不必等到满 10）');
}

console.log('测试 12：资产剥离获得2资本 + 延迟惩罚 + 石心十人抽牌');
{
  const s = setup();
  const c = give(s, 0, 'asset_stripping');
  energy(s, 0, 10);
  const before = s.players[0].capital;
  const deckBefore = s.players[0].deck.length;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].capital === before + 2, '获得2资本');
  assert(s.players[0].deck.length === deckBefore, '场上无石心十人时不抽牌');
  assert(s.players[1].energyPenaltyNextTurn === 2, '敌方下回合费用-2');
  s.players[0].energy = 0;
  E.endTurn(s);
  assert(s.players[1].energy === Math.max(0, s.players[1].maxEnergy - 2), '下回合费用被扣减2');
}
{
  const s = setup();
  s.players[0].field.push(E.makeCard('pearl'));   // 场上有石心十人
  const c = give(s, 0, 'asset_stripping');
  energy(s, 0, 10);
  const deckBefore = s.players[0].deck.length;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].deck.length === deckBefore - 1, '有石心十人时额外抽一张牌');
}

console.log('测试 13：诡弈砂金每2资本给1护盾');
{
  const s = setup();
  const av = E.makeCard('aventurine');
  assert(E.CARD_DEFS.aventurine.cost === 3 && av.attack === 2 && av.health === 3,
    '诡弈砂金面板为 3/2/3');
  assert(E.CARD_DEFS.aventurine.traits.indexOf('石心十人') >= 0,
    '诡弈砂金具有石心十人词条');
  s.players[0].field.push(av);
  s.players[0].leaderHp = 20;
  E.FX.gainCapital(s, 0, 4, 'test');
  assert(s.players[0].shield === 2, '获得4资本 → 2护盾');
}

console.log('测试 13c：诡弈砂金「交战时」主动攻击与被攻击都发动');
{
  const s = setup();
  s.active = 0;
  const av = E.makeCard('aventurine');
  s.players[0].field.push(av);
  const foe = E.makeCard('neutral_scout');
  foe.health = foe.maxHealth = 20;
  foe.attack = 1;
  s.players[1].field.push(foe);

  // 主动攻击：交战时打对手 1 点并得 2 资本
  const cap0 = s.players[0].capital;
  const hp0 = foe.health;
  av.canAttack = true;
  E.attack(s, 0, av.uid, foe.uid);
  assert(foe.health === hp0 - av.attack - 1, '主动攻击时交战效果额外造成 1 点');
  assert(s.players[0].capital === cap0 + 2, '主动攻击时获得 2 点资本');

  // 被攻击：同样发动，对手是攻击者
  const cap1 = s.players[0].capital;
  const hp1 = foe.health;
  s.active = 1;
  foe.canAttack = true;
  E.attack(s, 1, foe.uid, av.uid);
  assert(foe.health === hp1 - av.attack - 1, '被攻击时交战效果打攻击者 1 点（另含战斗反击）');
  assert(s.players[0].capital === cap1 + 2, '被攻击时获得 2 点资本');
}

console.log('测试 13b：戏浪沙金·砂金 2/2/2');
{
  const s = setup();
  energy(s, 0, 10);
  E.FX.gainCapital(s, 0, 10, 'test');
  const a = E.makeCard('aventurine_summer');
  s.players[0].hand.push(a);
  const ally = E.makeCard('neutral_scout');
  s.players[0].field.push(ally);
  E.playCard(s, 0, a.uid);
  assert(E.CARD_DEFS.aventurine_summer.cost === 2 && a.attack === 2 && a.health === 2,
    '砂金数值是 2/2/2');
  assert(ally.keywords.indexOf('rush') >= 0, '入场使场上所有角色获得突袭');
  assert(s.players[0].capital === 6, '入场消耗 4 点资本');
  assert(s.players[0].heat === 2, '入场使牌手获得 2 点热意');
  assert(a.stealth === true, '入场获得潜伏');
}
{
  const s = setup();
  const a = E.makeCard('aventurine_summer');
  s.players[0].field.push(a);
  const ally = E.makeCard('neutral_scout');
  ally.canAttack = true;
  ally.health = 20; ally.maxHealth = 20; // 1/1 会反伤致死，这里只测热意来源
  s.players[0].field.push(ally);
  const enemy = E.makeCard('neutral_scout');
  enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  E.FX.gainCapital(s, 0, 10, 'test');
  const heatBefore = s.players[0].heat;
  E.attack(s, 0, ally.uid, enemy.uid);
  assert(s.players[0].heat === heatBefore + 1, '我方角色攻击时消耗 1 资本得 1 热意');

  s.turn = 5;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  s.players[0].evolvedThisTurn = false;
  E.evolve(s, 0, a.uid);
  const heat2 = s.players[0].heat;
  ally.canAttack = true;
  ally.attackedThisTurn = false;
  E.attack(s, 0, ally.uid, enemy.uid);
  assert(s.players[0].heat === heat2 + 2, '进阶后在场效果获得的热意提高一点');
}

console.log('测试 14：All in 消耗热意分配伤害');
{
  const s = setup();
  s.players[0].heat = 3;
  const c = give(s, 0, 'all_in_summer');
  energy(s, 0, 10);
  const enemy = E.makeCard('neutral_scout'); enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  const hpBefore = s.players[1].leaderHp;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].heat === 0, '热意清零');
  const leaderLost = hpBefore - s.players[1].leaderHp;
  const enemyLost = 20 - enemy.health;
  assert(leaderLost + enemyLost === 6, '分配了6点伤害（角色与牌手合计）');
  assert(enemyLost === 6 && leaderLost === 0, '有敌方角色时全部优先打角色，不打牌手');
}

console.log('测试 14b：角色被击败后 All in 剩余伤害才溢出到牌手');
{
  const s = setup();
  s.players[0].heat = 3;
  const c = give(s, 0, 'all_in_summer');
  energy(s, 0, 10);
  const enemy = E.makeCard('neutral_scout'); enemy.health = 2; enemy.maxHealth = 2;
  s.players[1].field.push(enemy);
  const hpBefore = s.players[1].leaderHp;
  E.playCard(s, 0, c.uid);
  assert(s.players[1].field.indexOf(enemy) < 0, '2 血角色被击败');
  assert(hpBefore - s.players[1].leaderHp === 4, '剩余 4 点伤害才打牌手');
}

console.log('测试 15：高回报投资 1费获3负债抽2张');
{
  const s = setup();
  s.players[0].leaderHp = 20;
  const c = give(s, 0, 'high_return_investment');
  energy(s, 0, 10);
  const deckBefore = s.players[0].deck.length;
  E.playCard(s, 0, c.uid);
  assert(E.getDef(c).cost === 1, '费用改为1');
  assert(s.players[0].debt === 3, '获得3负债');
  assert(s.players[0].capital === 0, '不再获得资本');
  assert(s.players[0].leaderHp === 17, '负债造成3点伤害');
  assert(s.players[0].deck.length === deckBefore - 2, '抽了两张牌');
}

console.log('测试 16：托帕入场消耗2资本给账账+1/+0，进阶重触发');
{
  const s = setup();
  const t = give(s, 0, 'topaz');
  energy(s, 0, 10);
  s.players[0].capital = 5;
  E.playCard(s, 0, t.uid);
  const numby = s.players[0].field.find(function (c) { return c.defId === 'numby'; });
  assert(!!numby, '召唤了账账');
  assert(numby.attack === 2, '账账获得+1/+0（1→2）');
  assert(s.players[0].capital === 3, '消耗2资本（5→3，进阶未触发）');
  assert(t.keywords.indexOf('rush') >= 0, '托帕带突袭');
  const capBefore = s.players[0].capital;
  // 托帕写的是「进阶效果」，只在手动进阶时发动；自动进阶不触发
  s.turn = 5;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  s.players[0].evolvedThisTurn = false;
  s.active = 0;
  E.evolve(s, 0, t.uid);
  assert(s.players[0].capital === capBefore - 2, '进阶重触发入场，再次消耗2资本');
  const numbies = s.players[0].field.filter(function (c) { return c.defId === 'numby'; });
  assert(numbies.length === 2, '进阶又召唤一张账账');
  assert(numbies.every(function (c) { return c.attack >= 2; }), '所有账账都吃到+1/+0');
}

console.log('测试 17：不良资产清算消除2负债获得2资本');
{
  const s = setup();
  s.players[0].debt = 3;
  s.players[0].leaderHp = 20;
  const before = s.players[0].capital;
  const c = give(s, 0, 'bad_asset_liquidation');
  energy(s, 0, 10);
  E.playCard(s, 0, c.uid);
  assert(s.players[0].debt === 1, '消除2负债（3→1）');
  assert(s.players[0].capital === before + 2, '获得2资本');
}

console.log('测试 18：一切献给琥珀王抽一张石心十人');
{
  const s = setup();
  // 往牌组顶塞一张石心十人，确保能抽到
  s.players[0].deck.unshift(E.makeCard('pearl'));
  const c = give(s, 0, 'all_for_amber');
  energy(s, 0, 6);
  const deckBefore = s.players[0].deck.length;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].energy === 0, '消耗所有费用');
  assert(s.players[0].deck.length === deckBefore - 1, '抽走一张石心十人');
  assert(s.players[0].hand.some(function (x) { return x.defId === 'pearl'; }), '石心十人进了手牌');
}

console.log('全部通过');
