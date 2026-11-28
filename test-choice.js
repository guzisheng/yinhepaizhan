/**
 * 选择协议测试
 *
 * 覆盖全部 21 张需要「选目标 / 选项」的牌：
 *  - describeChoice 返回正确的 kind / count / candidates
 *  - 传入合法 chosen 时效果真的生效
 *  - 没有合法目标时整张牌无法打出（而不是付了费零效果）
 */
const E = require('./engine.js');
require('./cards.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
require('./cards-starhunter.js');
require('./cards-neutral.js');

const R = E.RESEARCH_THRESHOLD;

function setup(factionKey) {
  const cfg = {
    scholar: ['GALAXY_SCHOLAR_DECK', null],
    train: ['STAR_TRAIN_DECK', 'star_train'],
    xianzhou: ['XIANZHOU_DECK', 'xianzhou'],
    memoria: ['MEMORIA_DECK', 'memoria'],
    ipc: ['IPC_DECK', 'ipc'],
    starhunter: ['STARHUNTER_DECK', 'starhunter']
  }[factionKey];
  const s = E.createGame(
    globalThis[cfg[0]].slice(),
    globalThis.GALAXY_SCHOLAR_DECK.slice(),
    { nameA: factionKey, nameB: '学者', factionA: cfg[1], factionB: null }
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
function give(s, p, id) { const c = E.makeCard(id); s.players[p].hand.push(c); return c; }
function energy(s, p, n) { s.players[p].energy = n; }
function foe(s, id) {
  const c = E.makeCard(id);
  s.players[1].field.push(c);
  return c;
}
function ally(s, id) {
  const c = E.makeCard(id);
  s.players[0].field.push(c);
  return c;
}
function spec(s, card) { return E.describeChoice(s, 0, card.uid); }
function cannotPlay(s, card) {
  try { E.playCard(s, 0, card.uid); return false; } catch (e) { return true; }
}

// ---------------------------------------------------------------------------
console.log('测试 1：双轨难题（选项选择）');
{
  const s = setup('scholar');
  const a = give(s, 0, 'dual_track_problem');
  energy(s, 0, 10);
  const sp = spec(s, a);
  assert(sp && sp.kind === 'option', 'describeChoice 返回 option');
  assert(sp.options.length === 2, '两个选项');
  assert(sp.count === 1, '选一个');

  const handBefore = s.players[0].hand.length;
  const hpBefore = s.players[1].leaderHp;
  E.playCard(s, 0, a.uid, undefined, { option: 1 });
  // 抽2，同时出牌本身 -1
  assert(s.players[0].hand.length === handBefore - 1 + 2, '选项2：抽2张');
  assert(s.players[1].leaderHp === hpBefore, '选项2 不造成伤害');

  const s2 = setup('scholar');
  const b = give(s2, 0, 'dual_track_problem');
  energy(s2, 0, 10);
  const hp2 = s2.players[1].leaderHp;
  E.playCard(s2, 0, b.uid, undefined, { option: 0 });
  assert(s2.players[1].leaderHp === hp2 - 5, '选项1：对敌方牌手造成5点（场上无角色）');
}
{
  // 研究 >= 3 时两项全生效，无需选择
  const s = setup('scholar');
  const a = give(s, 0, 'dual_track_problem');
  a.research = R;
  energy(s, 0, 10);
  assert(spec(s, a) === null, '研究≥3 时不需要选择');
  const handBefore = s.players[0].hand.length;
  const hpBefore = s.players[1].leaderHp;
  E.playCard(s, 0, a.uid);
  assert(hpBefore - s.players[1].leaderHp === 5, '全效：5点伤害生效');
  assert(s.players[0].hand.length === handBefore - 1 + 2, '全效：抽2张也生效');
}

// ---------------------------------------------------------------------------
console.log('测试 2：零分！（敌方角色或牌手）');
{
  const s = setup('scholar');
  const c = give(s, 0, 'zero_score');
  energy(s, 0, 10);
  const f = foe(s, 'neutral_scout'); // 1/1
  const sp = spec(s, c);
  assert(sp.kind === 'target' && sp.allowLeader === true, '可指定角色或牌手');
  assert(sp.candidates.length === 1, '候选为 1 个敌方角色');

  E.playCard(s, 0, c.uid, undefined, { targets: [f.uid] });
  assert(f.health <= 0, '选角色：扣2血（1血角色死亡）');

  const s2 = setup('scholar');
  const c2 = give(s2, 0, 'zero_score');
  energy(s2, 0, 10);
  foe(s2, 'neutral_scout');
  const hp = s2.players[1].leaderHp;
  E.playCard(s2, 0, c2.uid, undefined, { targets: [null] });
  assert(s2.players[1].leaderHp === hp - 2, '选牌手：牌手扣2血');
}

// ---------------------------------------------------------------------------
console.log('测试 3：开拓路标·毁灭 / 存护（我方角色）');
{
  const s = setup('train');
  const sp1 = give(s, 0, 'signpost_destruction');
  const sp2 = give(s, 0, 'signpost_preservation');
  energy(s, 0, 10);
  const mine = ally(s, 'neutral_scout');

  const d1 = spec(s, sp1);
  assert(d1.kind === 'target' && d1.from === undefined, '毁灭路标：需要选目标');
  assert(d1.candidates.length === 1 && d1.candidates[0].side === 'ally', '候选只含我方角色');

  const atkBefore = mine.attack;
  const fuelBefore = s.players[0].fuel;
  E.playCard(s, 0, sp1.uid, undefined, { targets: [mine.uid] });
  assert(mine.attack === atkBefore + 1, '毁灭路标：攻击力+1');
  assert(s.players[0].fuel >= fuelBefore + 1, '毁灭路标：获得2燃料（含阵营能力）');

  const hpBefore = mine.health;
  E.playCard(s, 0, sp2.uid, undefined, { targets: [mine.uid] });
  assert(mine.health === hpBefore + 1, '存护路标：血量+1');
  assert(mine.keywords.indexOf('guard') >= 0, '存护路标：获得守护');
}
{
  // 场上没有我方角色 → 整张牌打不出
  const s = setup('train');
  const sp = give(s, 0, 'signpost_destruction');
  energy(s, 0, 10);
  s.players[0].field.length = 0;
  assert(!E.canPlay(s, 0, sp.uid), '无我方角色时不能打出');
  assert(cannotPlay(s, sp), '强行打出会抛错而不是白费');
}

// ---------------------------------------------------------------------------
console.log('测试 4：开拓路标·记忆（限本回合已攻击过的角色）');
{
  const s = setup('train');
  const sp = give(s, 0, 'signpost_memory');
  energy(s, 0, 10);
  const mine = ally(s, 'neutral_scout');

  s.players[0].fuel = 10;
  mine.attackedThisTurn = false;
  assert(!E.canPlay(s, 0, sp.uid), '未攻击过 → 不能打出');

  mine.attackedThisTurn = true;
  assert(E.canPlay(s, 0, sp.uid), '已攻击过 → 可打出');
  const atkBefore = mine.attack;
  E.playCard(s, 0, sp.uid, undefined, { targets: [mine.uid] });
  assert(mine.attack === atkBefore + 1, '记忆路标：攻击力+1');
  // 10 - 5（路标消耗）+ 1（阵营能力：本局首次使用该卡，返原始费用）
  assert(s.players[0].fuel === 6, '记忆路标：消耗5燃料');
}

// ---------------------------------------------------------------------------
console.log('测试 5：六相冰（角色 / 牌手，燃料强化）');
{
  const s = setup('train');
  const ice = give(s, 0, 'six_phase_ice');
  energy(s, 0, 10);
  s.players[0].fuel = 0;
  const f = foe(s, 'neutral_scout');
  f.health = 10; f.maxHealth = 10;
  E.playCard(s, 0, ice.uid, undefined, { targets: [f.uid] });
  assert(f.health === 7, '无燃料：3点伤害');

  const s2 = setup('train');
  const ice2 = give(s2, 0, 'six_phase_ice');
  energy(s2, 0, 10);
  s2.players[0].fuel = 5;
  const f2 = foe(s2, 'neutral_scout');
  f2.health = 10; f2.maxHealth = 10;
  E.playCard(s2, 0, ice2.uid, undefined, { targets: [f2.uid] });
  assert(f2.health === 5, '消耗2燃料：5点伤害');
  // 5 + 2（阵营能力：2 费卡本局首次使用的原始费用）- 2（强化消耗）
  assert(s2.players[0].fuel === 5, '强化确实消耗了2燃料');

  const s3 = setup('train');
  const ice3 = give(s3, 0, 'six_phase_ice');
  energy(s3, 0, 10);
  s3.players[0].fuel = 0;
  const hp = s3.players[1].leaderHp;
  E.playCard(s3, 0, ice3.uid, undefined, { targets: [null] });
  assert(s3.players[1].leaderHp === hp - 3, '可以指定牌手');
}

// ---------------------------------------------------------------------------
console.log('测试 6：开拓同行·歼破（限姬子·启行）');
{
  const s = setup('train');
  const crush = give(s, 0, 'joint_crush');
  energy(s, 0, 10);
  ally(s, 'neutral_scout');
  assert(!E.canPlay(s, 0, crush.uid), '场上没有姬子·启行 → 不能打出');

  const h = ally(s, 'himeko_departure');
  const sp = spec(s, crush);
  assert(sp.candidates.length === 1 && sp.candidates[0].uid === h.uid, '候选只有姬子·启行');
  const atkBefore = h.attack;
  E.playCard(s, 0, crush.uid, undefined, { targets: [h.uid] });
  assert(h.attack === atkBefore + 1, '歼破：+1/+1');
  assert(h.keywords.indexOf('storm') >= 0, '歼破：获得极速');
  assert(h.crushPassive === true, '歼破：获得被动');
}

// ---------------------------------------------------------------------------
console.log('测试 7：开拓同行·裁决（多选两个敌方角色）');
{
  const s = setup('train');
  const verdict = give(s, 0, 'joint_verdict');
  energy(s, 0, 10);
  const f1 = foe(s, 'neutral_scout');
  const f2 = foe(s, 'neutral_scout');
  f1.health = 9; f1.maxHealth = 9;
  f2.health = 9; f2.maxHealth = 9;

  const sp = spec(s, verdict);
  assert(sp.kind === 'multi' && sp.count === 2 && sp.min === 0, '至多选2个（min=0）');
  assert(sp.candidates.length === 2, '两个候选');

  E.playCard(s, 0, verdict.uid, undefined, { targets: [f1.uid, f2.uid] });
  // 先结算全体 +1/+1（9→10），再各受3点 → 7
  assert(f1.health === 7 && f2.health === 7, '两个目标各受3点伤害');
}
{
  // 敌方没有角色时仍可打出（全体+1/+1 部分生效）
  const s = setup('train');
  const verdict = give(s, 0, 'joint_verdict');
  energy(s, 0, 10);
  s.players[0].field.length = 0;
  s.players[1].field.length = 0;
  const mine = ally(s, 'neutral_scout');
  const atkBefore = mine.attack;
  assert(E.canPlay(s, 0, verdict.uid), '敌方无角色时仍可打出');
  E.playCard(s, 0, verdict.uid, undefined, { targets: [] });
  assert(mine.attack === atkBefore + 1, '全体+1/+1 照常生效');
}

// ---------------------------------------------------------------------------
console.log('测试 8：飞剑（角色 / 牌手，协作强化）');
{
  const s = setup('xianzhou');
  const sword = give(s, 0, 'flying_sword');
  energy(s, 0, 10);
  s.players[0].cooperation = 0;
  const f = foe(s, 'neutral_scout');
  f.health = 5; f.maxHealth = 5;
  const sp = spec(s, sword);
  assert(sp.allowLeader === true, '可打牌手');
  E.playCard(s, 0, sword.uid, undefined, { targets: [f.uid] });
  assert(f.health === 4, '协作<10：1点伤害');

  const s2 = setup('xianzhou');
  const sword2 = give(s2, 0, 'flying_sword');
  energy(s2, 0, 10);
  s2.players[0].cooperation = 12;
  const f2 = foe(s2, 'neutral_scout');
  f2.health = 5; f2.maxHealth = 5;
  E.playCard(s2, 0, sword2.uid, undefined, { targets: [f2.uid] });
  assert(f2.health === 2, '协作≥10：3点伤害');
}

// ---------------------------------------------------------------------------
console.log('测试 9：轩辕剑斩（击杀后溅射）');
{
  const s = setup('xianzhou');
  const sl = give(s, 0, 'xuanyuan_slash');
  energy(s, 0, 10);
  const target = foe(s, 'neutral_scout'); // 1/2
  const other = foe(s, 'neutral_scout');
  other.health = 6; other.maxHealth = 6;
  E.playCard(s, 0, sl.uid, undefined, { targets: [target.uid] });
  assert(other.health === 1, '击杀后对另一个敌方角色造成5点');
}
{
  const s = setup('xianzhou');
  const sl = give(s, 0, 'xuanyuan_slash');
  energy(s, 0, 10);
  s.players[1].field.length = 0;
  assert(!E.canPlay(s, 0, sl.uid), '敌方无角色时不能打出');
}

// ---------------------------------------------------------------------------
console.log('测试 10：云吟术（伤害 + 回复）');
{
  const s = setup('xianzhou');
  const m = give(s, 0, 'cloud_melody');
  energy(s, 0, 10);
  s.players[0].leaderHp = 15;
  const f = foe(s, 'neutral_scout');
  f.health = 8; f.maxHealth = 8;
  E.playCard(s, 0, m.uid, undefined, { targets: [f.uid] });
  assert(f.health === 5, '3点伤害');
  assert(s.players[0].leaderHp === 17, '牌手回复2点');
}

// ---------------------------------------------------------------------------
console.log('测试 11：转魄（限镜流）');
{
  const s = setup('xianzhou');
  const zp = give(s, 0, 'zhuanpo');
  energy(s, 0, 10);
  ally(s, 'neutral_scout');
  assert(!E.canPlay(s, 0, zp.uid), '场上没有镜流 → 不能打出');

  const jl = ally(s, 'jingliu');
  const sp = spec(s, zp);
  assert(sp.candidates.length === 1 && sp.candidates[0].uid === jl.uid, '候选只有镜流');
  E.playCard(s, 0, zp.uid, undefined, { targets: [jl.uid] });
  assert(jl.keywords.indexOf('storm') >= 0, '转魄：获得极速');
  assert(jl.leaderBonusDamage === 2, '转魄：打脸额外2点');
}

// ---------------------------------------------------------------------------
console.log('测试 12：模因化（我方角色费用 → 忆质）');
{
  const s = setup('memoria');
  const card = give(s, 0, 'memeticize');
  energy(s, 0, 10);
  const mine = ally(s, 'black_swan'); // 原始费用 2
  const sp = spec(s, card);
  assert(sp.candidates.length >= 1 && sp.candidates[0].side === 'ally', '候选为我方角色');
  const memBefore = s.players[0].memory;
  E.playCard(s, 0, card.uid, undefined, { targets: [mine.uid] });
  assert(s.players[0].memory >= memBefore + 2, '2费角色 → +2忆质');
}
{
  const s = setup('memoria');
  const card = give(s, 0, 'memeticize');
  energy(s, 0, 10);
  s.players[0].field.length = 0;
  assert(!E.canPlay(s, 0, card.uid), '无我方角色时不能打出');
}

// ---------------------------------------------------------------------------
console.log('测试 13：记忆抽取（敌方角色 → 复制到手）');
{
  const s = setup('memoria');
  const card = give(s, 0, 'memory_extraction');
  energy(s, 0, 10);
  const f = foe(s, 'neutral_scout');
  const handBefore = s.players[0].hand.length;
  E.playCard(s, 0, card.uid, undefined, { targets: [f.uid] });
  const copied = s.players[0].hand.some(c => c.defId === 'neutral_scout');
  assert(copied, '复制体加入手牌');
  assert(s.players[1].field.indexOf(f) < 0, '目标消失');
  assert(s.players[0].hand.length === handBefore - 1 + 1, '手牌数：出牌-1，复制+1');
}

// ---------------------------------------------------------------------------
console.log('测试 14：梦境交织（选两个我方角色）');
{
  const s = setup('memoria');
  const card = give(s, 0, 'dream_interweave');
  energy(s, 0, 10);
  s.players[0].memory = 10;
  const a = ally(s, 'neutral_scout');
  const b = ally(s, 'neutral_scout');
  const sp = spec(s, card);
  assert(sp.kind === 'multi' && sp.count === 2 && sp.min === 2, '必须选满2个');
  const memBefore = s.players[0].memory;
  E.playCard(s, 0, card.uid, undefined, { targets: [a.uid, b.uid] });
  assert(s.players[0].memory === memBefore - 2, '消耗2忆质');
  assert(a.duetPartnerUid === b.uid && b.duetPartnerUid === a.uid, '两个角色进入双人舞');
}
{
  const s = setup('memoria');
  const card = give(s, 0, 'dream_interweave');
  energy(s, 0, 10);
  s.players[0].memory = 10;
  s.players[0].field.length = 0;
  ally(s, 'neutral_scout');
  assert(!E.canPlay(s, 0, card.uid), '只有1个我方角色时不能打出');
}

// ---------------------------------------------------------------------------
console.log('测试 15：焚化（选两张手牌消失）');
{
  const s = setup('memoria');
  const a = give(s, 0, 'black_swan');       // 2费
  const b = give(s, 0, 'mysterious_silence'); // 2费
  const spell = give(s, 0, 'incinerate');
  energy(s, 0, 10);
  const sp = spec(s, spell);
  assert(sp.kind === 'multi' && sp.count === 2, '至多选2张手牌');
  assert(sp.candidates.every(c => c.zone === 'hand'), '候选全部是手牌');
  assert(sp.candidates.some(c => c.uid === b.uid), '法术牌也能作为「手牌」目标，不再只认角色牌');
  assert(!sp.candidates.some(c => c.uid === spell.uid), '候选不含正在打出的这张牌');

  const memBefore = s.players[0].memory;
  E.playCard(s, 0, spell.uid, undefined, { targets: [a.uid, b.uid] });
  assert(!s.players[0].hand.includes(a) && !s.players[0].hand.includes(b), '两张手牌消失');
  assert(s.players[0].memory >= memBefore + 4, '累积忆质（按原始费用）');
}
{
  const s = setup('memoria');
  const spell = give(s, 0, 'incinerate');
  energy(s, 0, 10);
  s.players[0].hand = [spell];
  assert(!E.canPlay(s, 0, spell.uid), '手牌只有这张牌时不能打出');
}

// ---------------------------------------------------------------------------
console.log('测试 16：至暗之谜（有长夜月才需要选）');
{
  const s = setup('memoria');
  const card = give(s, 0, 'mystery_of_night');
  energy(s, 0, 10);
  s.players[0].memory = 10;
  assert(spec(s, card) === null, '场上无长夜月 → 无需选择');

  const moon = ally(s, 'night_moon');
  const sp = spec(s, card);
  assert(sp && sp.kind === 'target', '有长夜月 → 需要选');
  assert(sp.candidates.some(c => c.uid === moon.uid), '候选含长夜月');
  // 长夜月 effectProof，不会被破坏
  E.playCard(s, 0, card.uid, undefined, { targets: [moon.uid] });
  assert(moon.keywords.indexOf('storm') >= 0, '长夜月获得极速');
  assert(s.players[0].field.indexOf(moon) >= 0, '效果免疫的长夜月未被破坏');
}

// ---------------------------------------------------------------------------
console.log('测试 17：鉴知（非真珠的我方角色）');
{
  const s = setup('ipc');
  const card = give(s, 0, 'insight');
  energy(s, 0, 10);
  const pearl = ally(s, 'pearl');
  const other = ally(s, 'neutral_scout');
  const sp = spec(s, card);
  assert(!sp.candidates.some(c => c.uid === pearl.uid), '真珠不是合法候选');
  assert(sp.candidates.some(c => c.uid === other.uid), '其他我方角色是候选');
  const capitalBefore = s.players[0].capital;
  E.playCard(s, 0, card.uid, undefined, { targets: [other.uid] });
  assert(other.aesthetics === true, '目标获得美学底本');
  assert(s.players[0].capital === capitalBefore + 1, '牌手获得1点资本');
}
{
  const s = setup('ipc');
  const card = give(s, 0, 'insight');
  energy(s, 0, 10);
  s.players[0].field.length = 0;
  ally(s, 'pearl');
  assert(!E.canPlay(s, 0, card.uid), '场上只有真珠时不能打出');
}

// ---------------------------------------------------------------------------
console.log('测试 18：言灵（敌方角色 → 消失并复制）');
{
  const s = setup('starhunter');
  const card = give(s, 0, 'spirit_words');
  energy(s, 0, 10);
  const f = foe(s, 'neutral_scout');
  E.playCard(s, 0, card.uid, undefined, { targets: [f.uid] });
  const copy = s.players[0].hand.filter(c => c.defId === 'neutral_scout' && c.tempForesight === true)[0];
  assert(!!copy, '复制体加入手牌');
  assert(copy.costMod === -2, '复制体费用 -2');
  assert(copy.tempForesight === true, '复制体带「回合结束时进入预见区」');
  assert(s.players[1].field.indexOf(f) < 0, '原角色消失');
  assert(s.players[0].foresight.some(c => c.defId === 'spirit_words'), '本卡进入预见区');
}

// ---------------------------------------------------------------------------
console.log('测试 19：新手任务进行时（限我方星核猎手）');
{
  const s = setup('starhunter');
  const card = give(s, 0, 'tutorial_quest');
  energy(s, 0, 10);
  const outsider = E.makeCard('neutral_scout');
  s.players[0].hand.push(outsider);
  const sp = spec(s, card);
  assert(!sp.candidates.some(c => c.uid === outsider.uid), '手牌里非星核猎手不是候选');

  const hunter = E.makeCard('silver_wolf');
  s.players[0].hand.push(hunter);
  const sp2 = spec(s, card);
  assert(sp2.candidates.some(c => c.uid === hunter.uid), '手牌里的星核猎手是候选');
  E.playCard(s, 0, card.uid, undefined, { targets: [hunter.uid] });
  assert(hunter.grantForesightOnLeave === true, '获得退场进预见区的效果');
  assert(s.players[0].evolveEnabled === true, '恢复 1 次进阶次数');
}

// ---------------------------------------------------------------------------
console.log('测试 20：观测命运（选项，预见区>7 时选两项）');
{
  const s = setup('starhunter');
  const card = give(s, 0, 'observe_fate');
  energy(s, 0, 10);
  const sp = spec(s, card);
  assert(sp.kind === 'option' && sp.count === 1, '预见区≤7：选一项');
  assert(sp.options.length === 3, '三个选项');
  const foreBefore = s.players[0].foresight.length;
  E.playCard(s, 0, card.uid, undefined, { options: [0] });
  assert(s.players[0].foresight.length === foreBefore + 2, '选项1：翻开2张');
}
{
  const s = setup('starhunter');
  const card = give(s, 0, 'observe_fate');
  energy(s, 0, 10);
  for (let i = 0; i < 8; i++) E.FX.addToForesight(s, 0, E.makeCard('neutral_scout'), false);
  const sp = spec(s, card);
  assert(sp.count === 2, '预见区>7：需要选两项');
  const handBefore = s.players[0].hand.length;
  E.playCard(s, 0, card.uid, undefined, { options: [1, 2] });
  // 选项2 洗回2张（预见区 -2），选项3 抽2张
  assert(s.players[0].hand.length === handBefore - 1 + 2, '选项3：抽2张生效');
  assert(s.players[0].foresight.length === 8 - 2, '选项2：洗回2张生效');
}

// ---------------------------------------------------------------------------
console.log('测试 21：引擎兜底（漏传选择时不会白费）');
{
  const s = setup('scholar');
  const card = give(s, 0, 'dual_track_problem');
  energy(s, 0, 10);
  const hpBefore = s.players[1].leaderHp;
  const handBefore = s.players[0].hand.length;
  E.playCard(s, 0, card.uid); // 完全不传 chosen
  const damaged = hpBefore - s.players[1].leaderHp;
  const drawn = s.players[0].hand.length - (handBefore - 1);
  assert(damaged === 5 || drawn === 2, '兜底至少让一个分支生效，不会零效果');
  assert(s.log.some(l => l.type === 'autoChoice'), '发出 autoChoice 事件便于排查');
}
{
  // 显式传 targetUid 时不能被兜底覆盖
  const s = setup('scholar');
  const card = give(s, 0, 'zero_score');
  energy(s, 0, 10);
  const f = foe(s, 'neutral_scout');
  f.health = 5; f.maxHealth = 5;
  E.playCard(s, 0, card.uid, f.uid); // 旧式：直接传 targetUid
  assert(f.health === 3, '显式 targetUid 生效（未被默认选择覆盖）');
}

// ---------------------------------------------------------------------------
console.log('测试 22：角色是角色，道具是道具（道具不进入角色选择候选）');
{
  // 敌方目标：场上同时有角色和道具时，只有角色能被选
  const s = setup('scholar');
  const bullet = give(s, 0, 'neutral_bullet');
  energy(s, 0, 10);
  const follower = foe(s, 'neutral_scout');
  const amulet = E.makeCard('curio_prism');
  s.players[1].field.push(amulet);
  const sp = spec(s, bullet);
  assert(sp.candidates.length === 1, '选择敌方角色时，场上只有 1 个合法候选');
  assert(sp.candidates[0].uid === follower.uid, '合法候选是角色');
  assert(!sp.candidates.some(c => c.uid === amulet.uid), '道具不会被当成敌人进入候选');
}
{
  // 我方目标：同样不能把道具当成我方角色
  const s = setup('memoria');
  const spell = give(s, 0, 'memeticize');
  energy(s, 0, 10);
  const follower = ally(s, 'neutral_scout');
  const amulet = E.makeCard('curio_prism');
  s.players[0].field.push(amulet);
  const sp = spec(s, spell);
  assert(sp.candidates.length === 1 && sp.candidates[0].uid === follower.uid,
    '选择我方角色时，道具不进入候选');
}
{
  // 场上只有道具时，不能因为「场上有东西」而误认为有角色目标
  const s = setup('scholar');
  const bullet = give(s, 0, 'neutral_bullet');
  energy(s, 0, 10);
  s.players[1].field.push(E.makeCard('curio_prism'));
  const sp = spec(s, bullet);
  assert(sp.candidates.length === 0, '场上只有道具时，没有敌方角色候选');
  assert(sp.legal === true && sp.allowLeader === true,
    '允许打牌手的牌仍可打出（默认打敌方牌手）');
}
{
  // 进阶选目标：卡芙卡的进阶目标也不能是道具
  const s = setup('starhunter');
  const kafka = ally(s, 'kafka');
  s.active = 0;
  s.players[0].turnsTaken = 5;   // 先手自己的第5回合解锁进阶
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  const enemyFollower = foe(s, 'neutral_scout');
  s.players[1].field.push(E.makeCard('curio_prism'));
  const sp = E.describeAdvanceChoice(s, 0, kafka.uid);
  assert(sp && sp.candidates.length === 1 && sp.candidates[0].uid === enemyFollower.uid,
    '卡芙卡进阶目标只有敌方角色，不含道具');
}
{
  // 全体 / 随机伤害钩子只打角色，不伤道具
  const s = setup('scholar');
  energy(s, 0, 10);
  const f1 = foe(s, 'neutral_scout');
  const f2 = foe(s, 'neutral_scout');
  f1.health = f1.maxHealth = 20;
  f2.health = f2.maxHealth = 20;
  const amulet = E.makeCard('curio_prism');
  s.players[1].field.push(amulet);
  const amuletHp = amulet.health;
  E.FX.damageAllEnemies(s, 0, 2);
  assert(amulet.health === amuletHp, '全体伤害不伤道具');
  assert(f1.health < f1.maxHealth && f2.health < f2.maxHealth, '全体伤害命中敌方角色');
  const hp1 = f1.health, hp2 = f2.health, aHp = amulet.health;
  for (let i = 0; i < 12; i++) E.FX.damageRandomEnemy(s, 0, 1);
  assert(amulet.health === aHp, '随机敌人伤害不会打到道具');
  assert(f1.health < hp1 || f2.health < hp2, '随机敌人伤害命中角色');
}

// ---------------------------------------------------------------------------
console.log('测试 23：米沙进阶目标选择');
{
  const s = setup('train');
  const misha = ally(s, 'misha');
  s.active = 0;
  s.players[0].turnsTaken = 5;   // 先手自己的第5回合解锁进阶
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  const f1 = foe(s, 'neutral_scout');
  const f2 = foe(s, 'neutral_scout');
  f1.health = f1.maxHealth = 10;
  f2.health = f2.maxHealth = 10;
  s.players[1].field.push(E.makeCard('curio_prism'));
  const sp = E.describeAdvanceChoice(s, 0, misha.uid);
  assert(sp && sp.kind === 'target', '米沙进阶需要选择目标');
  assert(sp.candidates.length === 2, '进阶候选只有 2 个敌方角色（道具不在内）');
  assert(!sp.candidates.some(c => c.defId === 'curio_prism'), '道具不在米沙进阶候选里');
  // 不选目标时自动取第一个敌方角色，不会打脸或破坏道具
  E.evolve(s, 0, misha.uid);
  assert(E.findCard(s, f1.uid) === null || f1.health <= 0,
    '不给目标时自动与敌方角色同归于尽');
}
{
  // 场上只有道具时，米沙进阶不应把道具当成可破坏目标
  const s = setup('train');
  const misha = ally(s, 'misha');
  s.active = 0;
  s.players[0].turnsTaken = 5;   // 先手自己的第5回合解锁进阶
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 2;
  const amulet = E.makeCard('curio_prism');
  s.players[1].field.push(amulet);
  const sp = E.describeAdvanceChoice(s, 0, misha.uid);
  assert(sp.candidates.length === 0, '敌方只有道具时没有可选角色');
}

console.log('\n选择协议测试全部通过（' + passed + ' 项断言）');
