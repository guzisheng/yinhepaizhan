const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-train.js');
const deckA = globalThis.STAR_TRAIN_DECK;
const deckB = globalThis.GALAXY_SCHOLAR_DECK;

function setup() {
  const s = E.createGame(deckA.slice(), deckB.slice(), { nameA: '列车', nameB: '学者' });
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
function energy(s, p, n) { s.players[p].energy = n; }
// 进阶有回合门槛（全局先手第 5 / 后手第 4 回合起）。这些用例只关心卡牌效果，
// 所以直接把全局回合推到门槛上，不去真打几个回合。
function openEvolveGate(s, p) {
  s.turn = s.firstPlayer === p ? 5 : 4;
  s.players[p].turnsTaken = s.firstPlayer === p ? 5 : 4;
}

console.log('测试 1：阵营能力（本次对战首次使用该卡，获得原始费用燃料）');
{
  const s = setup();
  const t = give(s, 0, 'trailblazer');
  energy(s, 0, 10);
  const before = s.players[0].fuel;
  E.playCard(s, 0, t.uid);
  assert(s.players[0].fuel === before + 1, '首次使用开拓者（1费）获得 1 点燃料');
  const t2 = give(s, 0, 'trailblazer');
  E.playCard(s, 0, t2.uid);
  assert(s.players[0].fuel === before + 1, '再次使用同名卡不再获得燃料');
}

console.log('测试 2：燃料进阶（开拓者）');
{
  const s = setup();
  const t = give(s, 0, 'trailblazer');
  energy(s, 0, 10);
  s.players[0].fuel = 5;
  E.playCard(s, 0, t.uid);
  const before = s.players[0].fuel;
  openEvolveGate(s, 0);
  E.evolve(s, 0, t.uid);
  assert(s.players[0].fuel === before - 2, '开拓者用 2 燃料进阶');
  assert(t.evolved && t.attack === 2, '进阶后属性提升');
  assert(s.players[0].evolveLeft === 0, '燃料进阶不消耗进阶次数');
}

console.log('测试 3：开拓路标系列');
{
  const s = setup();
  const d = E.makeCard('trailblazer');
  s.players[0].field.push(d);
  const h = give(s, 0, 'signpost_harmony');
  const j = give(s, 0, 'signpost_joy');
  energy(s, 0, 10);
  s.players[0].fuel = 10;
  const fuelBeforeJoy = s.players[0].fuel;
  E.playCard(s, 0, j.uid);
  // 阵营能力首次使用给 1（原始费用），欢愉再给 1～7
  assert(s.players[0].fuel - fuelBeforeJoy >= 2 && s.players[0].fuel - fuelBeforeJoy <= 8, '欢愉获得 1～7 燃料（含阵营能力 1）');
  const atkBefore = d.attack;
  E.playCard(s, 0, h.uid, d.uid);
  assert(d.attack === atkBefore + 1, '同谐路标使角色 +1/+1');
}

console.log('测试 3b：记忆路标要求本回合攻击过');
{
  const s = setup();
  const d = E.makeCard('trailblazer');
  d.attackedThisTurn = true;
  s.players[0].field.push(d);
  s.players[0].fuel = 10;
  const atkBefore = d.attack;
  const mem = give(s, 0, 'signpost_memory');
  energy(s, 0, 10);
  E.playCard(s, 0, mem.uid, d.uid);
  assert(d.attack === atkBefore + 1, '本回合攻击过的角色可被记忆路标选中');
  d.attackedThisTurn = false;
  const mem2 = give(s, 0, 'signpost_memory');
  const atkBefore2 = d.attack;
  let blocked = false;
  try { E.playCard(s, 0, mem2.uid, d.uid); } catch (e) { blocked = true; }
  assert(blocked, '未在本回合攻击过的角色不是记忆路标的合法目标（整张牌无法打出）');
  assert(d.attack === atkBefore2, '攻击力未变化');
  assert(s.players[0].hand.includes(mem2), '被挡下时卡牌仍留在手牌，不消耗');
}

console.log('测试 4：丹恒召唤击云');
{
  const s = setup();
  const dh = give(s, 0, 'dan_heng');
  energy(s, 0, 10);
  s.players[0].fuel = 5;
  E.playCard(s, 0, dh.uid);
  assert(s.players[0].field.some(c => c.defId === 'cloud_piercer'), '消耗 1 燃料召唤击云');
  assert(s.players[0].fuel === 6, '丹恒入场消耗 1 燃料（5+阵营2-1=6）');
}

console.log('测试 5：三月七六相冰强化');
{
  const s = setup();
  const ice = give(s, 0, 'six_phase_ice');
  energy(s, 0, 10);
  s.players[0].fuel = 5;
  const hpBefore = s.players[1].leaderHp;
  E.playCard(s, 0, ice.uid);
  assert(s.players[1].leaderHp === hpBefore - 5, '燃料>2 时六相冰造成 5 点伤害');
  assert(s.players[0].fuel === 5, '消耗 2 燃料（5+阵营2-2=5）');
}

console.log('测试 5b：三月七 4 费与 4 燃料进阶');
{
  const s = setup();
  assert(E.CARD_DEFS.march_7th.cost === 4 && E.CARD_DEFS.march_7th.advanceWithFuel === 4,
    '三月七为 4 费、可使用 4 燃料进阶');
  const march = give(s, 0, 'march_7th');
  assert(march.attack === 3 && march.health === 2, '三月七面板为 4/3/2');
  energy(s, 0, 10);
  s.players[0].fuel = 5;
  E.playCard(s, 0, march.uid);
  assert(s.players[0].hand.some(c => c.defId === 'six_phase_ice'), '入场获得一张六相冰');

  openEvolveGate(s, 0);
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  const fuelBefore = s.players[0].fuel;
  E.evolve(s, 0, march.uid);
  assert(march.evolved, '三月七成功进阶');
  assert(fuelBefore - s.players[0].fuel === 4, '进阶消耗 4 开拓燃料');
  const ices = s.players[0].hand.filter(c => c.defId === 'six_phase_ice');
  assert(ices.length >= 2, '进阶再获得一张六相冰');
  assert(ices.every(c => E.effectiveCost(c, 0) === 3), '所有六相冰费用 -1');
}

console.log('测试 6：瓦尔特在场上消耗燃料成长');
{
  const s = setup();
  const w = give(s, 0, 'welt_yang');
  energy(s, 0, 10);
  s.players[0].fuel = 5;
  E.playCard(s, 0, w.uid);
  assert(w.stealth, '入场获得潜伏');
  const atk = w.attack;
  E.FX.spendFuel(s, 0, 1, 'test');
  assert(w.attack === atk + 1, '消耗燃料时瓦尔特 +1/+1');
}

console.log('测试 7：遥远地平线的长音费用减少与进阶恢复');
{
  const s = setup();
  const long = give(s, 0, 'distant_horizon');
  energy(s, 0, 30);
  s.players[0].fuel = 10;
  const costBefore = E.effectiveCost(long, 0);
  E.FX.spendFuel(s, 0, 3, 'test');
  assert(E.effectiveCost(long, 0) === costBefore - 3, '消耗燃料使长音费用减少');
  s.turn = 5;
  s.players[0].turnsTaken = 5;
  s.players[0].evolveLeft = 0;
  s.players[0].evolveEnabled = true;
  const hpBefore = s.players[1].leaderHp;
  E.playCard(s, 0, long.uid);
  assert(s.players[0].evolveLeft === 1, '恢复一次进阶次数');
  assert(s.players[1].leaderHp === hpBefore - 10, '对敌方牌手造成 10 点伤害（AOE 只打角色）');
}

console.log('测试 8：姬子·启行免费进阶与追击');
{
  const s = setup();
  const h = give(s, 0, 'himeko_departure');
  energy(s, 0, 10);
  s.players[0].fuel = 5;
  E.playCard(s, 0, h.uid);
  assert(s.players[0].fuel === 13, '入场获得 4 燃料 + 阵营能力 4 = 8（5+8=13）');
  s.players[0].evolveLeft = 0;
  openEvolveGate(s, 0);
  E.evolve(s, 0, h.uid);
  assert(h.evolved && s.players[0].evolveLeft === 0, '免费进阶不消耗进阶次数');
  const enemy = E.makeCard('neutral_scout');
  enemy.health = 10; enemy.maxHealth = 10;
  s.players[1].field.push(enemy);
  allyAttack(s, h, enemy);
  function allyAttack(state, himeko, target) {
    const attacker = E.makeCard('trailblazer');
    attacker.attack = 2;
    attacker.canAttack = true;
    state.players[0].field.push(attacker);
    const hpBefore = target.health;
    const fuelBefore = state.players[0].fuel;
    E.attack(state, 0, attacker.uid, target.uid);
    assert(state.players[0].fuel < fuelBefore, '追击消耗燃料');
  }
}

console.log('测试 9：米沙免费进阶与一起破坏');
{
  const s = setup();
  const m = give(s, 0, 'misha');
  energy(s, 0, 10);
  E.playCard(s, 0, m.uid);
  const enemy = E.makeCard('neutral_scout');
  s.players[1].field.push(enemy);
  openEvolveGate(s, 0);
  E.evolve(s, 0, m.uid, enemy.uid);
  assert(!s.players[0].field.includes(m), '米沙一起破坏离场');
  assert(!s.players[1].field.includes(enemy), '敌方角色一起破坏离场');
  assert(s.players[0].hand.filter(c => c.defId === 'clock_trick').length >= 2, '获得两张钟表把戏');
}

console.log('测试：以开拓之志的「已阵亡无名客」池里有重复时不炸');
{
  const s = setup();
  // 同一个人死两次（复活再死）会让池子里出现重复 id —— 曾经因此抽空池子、makeCard(undefined) 报错
  s.players[0].defeatedNameless = ['dan_heng', 'dan_heng', 'march_7th'];
  let ok = true;
  try {
    E.FX.summonDefeatedNameless(s, 0, 3, function (c) { c.attack += 1; });
  } catch (e) {
    ok = false;
    console.log('    抛错:', e.message);
  }
  assert(ok, '池子有重复 id 也不会抛错');
  assert(s.players[0].field.length <= 3, '最多召唤池子里实际存在的种类数');
  const ids = s.players[0].field.map(c => c.defId);
  assert(new Set(ids).size === ids.length, '召唤出来的角色互不重复');
}

console.log('测试：开拓者 / 姬子·启行进阶弹出法术选择');
{
  const s = setup();
  const t = give(s, 0, 'trailblazer');
  s.players[0].field.push(s.players[0].hand.splice(s.players[0].hand.indexOf(t), 1)[0]);
  s.players[0].fuel = 10;
  openEvolveGate(s, 0);
  const spec = E.describeAdvanceChoice(s, 0, t.uid);
  assert(!!spec && spec.kind === 'option', '开拓者进阶提供 option 型选择');
  assert(spec.legal && spec.options.length === 5, '有 5 个开拓路标可选项');
  const picked = E.getDef(t).advanceSpellOptions[2];   // 同谐
  E.evolve(s, 0, t.uid, undefined, 2);
  assert(t.evolved === true, '开拓者成功进阶');
  assert(s.players[0].hand.filter(c => c.defId === picked).length === 1,
    '按选择把「' + picked + '」加入手牌，而不是固定第 0 项');
}
{
  const s = setup();
  const h = give(s, 0, 'himeko_departure');
  s.players[0].field.push(s.players[0].hand.splice(s.players[0].hand.indexOf(h), 1)[0]);
  openEvolveGate(s, 0);
  const spec = E.describeAdvanceChoice(s, 0, h.uid);
  assert(!!spec && spec.kind === 'option', '姬子进阶提供 option 型选择');
  assert(spec.options.length === 2, '有两个开拓同行法术可选');
  const picked = E.getDef(h).advanceSpellOptions[1];   // 裁决
  E.evolve(s, 0, h.uid, undefined, 1);
  const got = s.players[0].hand.find(c => c.defId === picked);
  assert(!!got, '按选择拿到「' + picked + '」');
  assert(got && got.costMod === -2, '加入手牌时费用减 2');
}
{
  // 不传 option 时仍要能进阶（AI 用默认第 0 项）
  const s = setup();
  const h = give(s, 0, 'himeko_departure');
  s.players[0].field.push(s.players[0].hand.splice(s.players[0].hand.indexOf(h), 1)[0]);
  openEvolveGate(s, 0);
  E.evolve(s, 0, h.uid);
  assert(h.evolved === true, '不传 option 也能进阶');
  assert(s.players[0].hand.some(c => c.defId === E.getDef(h).advanceSpellOptions[0]),
    '默认拿到第 0 项法术');
}

console.log('测试：六相冰改版（4 费 / 护盾 / -1/-0 / 燃料门槛）');
{
  const s = setup();
  const ice = give(s, 0, 'six_phase_ice');
  energy(s, 0, 10);
  s.players[0].fuel = 4;      // 阵营首用 +4 → 8，大于 4
  const shieldBefore = s.players[0].shield;
  const f = E.makeCard('neutral_scout');
  f.attack = 3; f.health = 9; f.maxHealth = 9;
  s.players[1].field.push(f);
  E.playCard(s, 0, ice.uid, f.uid);
  assert(E.CARD_DEFS.six_phase_ice.cost === 4, '六相冰费用为 4');
  assert(s.players[0].shield === shieldBefore + 2, '施放者获得 2 护盾');
  assert(f.health === 4, '燃料大于 4 → 消耗 4 点改为 5 点伤害');
  assert(f.attack === 2 && f.health === 4, '敌方角色额外 -1/-0：只减攻击力');
}
{
  const s = setup();
  const ice = give(s, 0, 'six_phase_ice');
  energy(s, 0, 10);
  s.players[0].usedCardIds.push('six_phase_ice');  // 屏蔽阵营首次使用返燃料
  s.players[0].fuel = 4;                          // 正好 4，不大于 4
  const f = E.makeCard('neutral_scout');
  f.attack = 3; f.health = 9; f.maxHealth = 9;
  s.players[1].field.push(f);
  E.playCard(s, 0, ice.uid, f.uid);
  assert(f.health === 6, '燃料正好 4 时只造成 3 点伤害');
  assert(f.attack === 2, '仍然额外 -1/-0');
}

console.log('测试：瓦尔特·杨入场自动进阶');
{
  const s = setup();
  const w = give(s, 0, 'welt_yang');
  energy(s, 0, 10);
  s.players[0].fuel = 5;
  E.playCard(s, 0, w.uid);
  assert(w.evolved === true, '燃料足够时入场消耗 3 开拓燃料自动进阶');
  assert(w.stealth && w.keywords.indexOf('lifesteal') >= 0, '入场获得潜伏与噬血');
}
{
  const s = setup();
  const w = give(s, 0, 'welt_yang');
  energy(s, 0, 10);
  s.players[0].usedCardIds.push('welt_yang');
  s.players[0].fuel = 2;
  E.playCard(s, 0, w.uid);
  assert(w.evolved === false, '燃料不足时不自动进阶');
}

console.log('测试：姬子·启行突袭且不会被效果选中');
{
  const s = setup();
  const h = E.makeCard('himeko_departure');
  s.players[1].field.push(h);
  assert(h.keywords.indexOf('rush') >= 0, '姬子带突袭');
  assert(h.untargetable === true, '姬子带「不会被效果选中」');
  const other = E.makeCard('neutral_scout');
  s.players[1].field.push(other);
  const z = give(s, 0, 'zero_score');
  const spec = E.describeChoice(s, 0, z.uid);
  assert(spec.candidates.some(c => c.uid === other.uid), '普通敌人能被效果选中');
  assert(!spec.candidates.some(c => c.uid === h.uid), '姬子不会出现在效果目标里');
}

// ---------------------------------------------------------------------------
console.log('测试：开拓燃料结算优先级 —— 获取优先于消耗，燃料不足则效果不发动');
{
  // 1. 打出 5 费瓦尔特时，阵营返还的 5 燃料先到账，才有 3 燃料可供入场自动进阶
  const s = setup();
  const w = give(s, 0, 'welt_yang');
  energy(s, 0, 10);
  s.players[0].fuel = 0;
  E.playCard(s, 0, w.uid);
  assert(w.evolved === true, '打出前燃料为 0，但阵营返还先到账 → 仍可自动进阶');
  const firstGain = s.log.findIndex(l => l.type === 'fuelGain');
  const firstSpend = s.log.findIndex(l => l.type === 'fuelSpend');
  assert(firstGain >= 0 && firstSpend >= 0 && firstGain < firstSpend,
    '日志顺序证明「获取开拓燃料」先于「消耗开拓燃料」');

  // 2. 没有阵营返还且燃料不足：整个自动进阶不发动，不消耗燃料的打出效果照常
  const s2 = setup();
  const w2 = give(s2, 0, 'welt_yang');
  energy(s2, 0, 10);
  s2.players[0].usedCardIds.push('welt_yang');   // 屏蔽本局首次使用的返还
  s2.players[0].fuel = 2;
  const target = E.makeCard('neutral_scout');
  target.health = 9; target.maxHealth = 9;
  s2.players[1].field.push(target);
  E.playCard(s2, 0, w2.uid);
  assert(w2.evolved === false, '燃料不足 3 点 → 瓦尔特不自动进阶');
  assert(w2.stealth && w2.keywords.indexOf('lifesteal') >= 0,
    '不消耗燃料的打出效果照常发动（潜伏 / 噬血）');
  assert(s2.players[0].fuel === 2, '燃料不足时一点燃料都不扣');
  assert(w2.attack === 0 && w2.health === 4,
    '燃料不足时不触发「消耗开拓燃料时 +1/+1」');
  assert(!s2.log.some(l => l.type === 'fuelSpend'), '燃料不足时不发出消耗燃料事件');
  assert(target.health === 9 && s2.players[0].fuel === 2,
    '「进阶时」的 +3 燃料与全体 3 伤都不发动');

  // 3. FX.autoEvolve 自带燃料检查：绕过卡表也不能白嫖进阶
  const s3 = setup();
  const w3 = E.makeCard('welt_yang');
  s3.players[0].field.push(w3);
  s3.players[0].fuel = 2;
  assert(E.FX.autoEvolve(s3, 0, w3, 3) === false, '引擎级燃料不足 → autoEvolve 返回 false');
  assert(w3.evolved === false && s3.players[0].fuel === 2, '引擎级检查不扣燃料、不进阶');
}

console.log('测试：开拓之证 —— 燃料抵扣是可选效果，燃料不足改用能量');
{
  // 4a 首次使用：阵营返还 5 燃料先到账，抵扣发动
  const s = setup();
  const c = give(s, 0, 'proof_of_exploration');
  energy(s, 0, 5);
  s.players[0].fuel = 0;
  assert(E.canPlay(s, 0, c.uid), '燃料为 0 但即将获得 5 点 → 可以打出');
  E.playCard(s, 0, c.uid);
  const on = s.players[0].field.find(x => x.uid === c.uid);
  assert(!!on, '开拓之证入场');
  assert(on.fuelPaid === true, '燃料抵扣效果已发动');
  assert(on.duration === 3, '抵扣发动时持续时间由 2 延长到 3 回合');
  assert(s.players[0].energy === 5, '抵扣后不消耗能量');
  assert(s.players[0].fuel === 0, '返还的 5 燃料全部用于抵扣');

  // 4b 已使用过且燃料不足：抵扣效果不发动，仍可用能量正常打出
  const s2 = setup();
  const c2 = give(s2, 0, 'proof_of_exploration');
  energy(s2, 0, 5);
  s2.players[0].usedCardIds.push('proof_of_exploration');
  s2.players[0].fuel = 0;
  assert(E.canPlay(s2, 0, c2.uid), '抵扣不发动时仍可用能量全额支付');
  E.playCard(s2, 0, c2.uid);
  const on2 = s2.players[0].field.find(x => x.uid === c2.uid);
  assert(!!on2, '燃料不足时本卡仍能打出');
  assert(!on2.fuelPaid, '燃料抵扣效果没有发动');
  assert(on2.duration === 2, '没使用抵扣则持续时间不延长');
  assert(s2.players[0].energy === 0, '全额用能量支付 5 费');
  assert(!s2.log.some(l => l.type === 'fuelSpend'), '没发动抵扣就不发出消耗燃料事件');
}

console.log('测试：目标选择的燃料门槛也按「获取燃料优先」判定');
{
  const s = setup();
  const m = give(s, 0, 'signpost_memory');
  energy(s, 0, 10);
  s.players[0].fuel = 4;   // 1 费卡首次使用即将 +1 → 5，正好够门槛
  const a = E.makeCard('neutral_scout');
  a.attackedThisTurn = true;
  s.players[0].field.push(a);
  assert(E.canPlay(s, 0, m.uid), '即将到账的 1 燃料让 5 点门槛达标');
  assert(s.players[0].fuel === 4, 'canPlay 判定后临时燃料已还原，不污染状态');
  const atk = a.attack;
  E.playCard(s, 0, m.uid, undefined, { targets: [a.uid] });
  assert(a.attack === atk + 1, '记忆路标效果正常结算');
  assert(s.players[0].fuel === 0, '4 + 1（阵营返还）- 5（消耗）= 0');
}

console.log('测试：以开拓之志 —— 卡内先获得燃料，再结算消耗');
{
  const s = setup();
  const c = give(s, 0, 'will_of_exploration');
  energy(s, 0, 10);
  s.players[0].fuel = 3;   // 7 费卡首次使用 +7 → 10，正好够消耗 10
  E.playCard(s, 0, c.uid);
  const firstGain = s.log.findIndex(l => l.type === 'fuelGain');
  const firstSpend = s.log.findIndex(l => l.type === 'fuelSpend');
  assert(firstGain >= 0 && firstSpend >= 0 && firstGain < firstSpend,
    '卡内获得燃料同样排在消耗之前');
  assert(s.players[0].fuel === 0, '3 + 7（阵营返还）- 10（消耗）= 0');
}

console.log('全部通过');
