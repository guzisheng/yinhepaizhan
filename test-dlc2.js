const E = require('./engine.js');
['cards', 'cards-train', 'cards-xianzhou', 'cards-memoria', 'cards-ipc',
  'cards-starhunter', 'cards-neutral', 'cards-dlc1', 'cards-dlc2']
  .forEach(f => require('./' + f));

function makeGame() {
  const s = E.createGame(new Array(30).fill('neutral_scout'), new Array(30).fill('neutral_scout'),
    { nameA: '测试', nameB: '对手', factionA: 'scholar' });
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

console.log('测试 1：黄泉减费每回合最多 3 次，打出全体伤害含牌手');
{
  const s = makeGame();
  const a = give(s, 0, 'p2_acheron');
  const target = foe(s, 20);
  for (let i = 0; i < 5; i++) E.FX.grantWound(s, 0, target.uid, 1);
  assert(E.effectiveCost(a, 0) === 6, '负面状态 5 次仍只减 3 费（9→6）');
  s.players[1].leaderHp = 20;
  E.playCard(s, 0, a.uid);
  assert(s.players[1].leaderHp === 17, '打出效果重复 3 次，牌手无负面状态时每次 1 伤');
  assert(target.health === 14, '敌方角色同样吃到 3 次 2 伤');
}

console.log('测试 1b：黄泉减费按「每次附加行为」计，不按目标数或层数');
{
  function fresh() {
    const s = makeGame();
    const a = give(s, 0, 'p2_acheron');
    a.acheronCuts = 0;
    return { s: s, a: a };
  }
  function manyEnemies(s, n) {
    for (let i = 0; i < n; i++) foe(s, 20);
  }

  {
    const f = fresh();
    manyEnemies(f.s, 3);
    E.CARD_DEFS.p2_guiwaifen.onEnter(f.s, 0, E.makeCard('p2_guiwaifen'));
    assert(E.effectiveCost(f.a, 0) === 8, '一次对全体+牌手附加灼烧只减 1 费');
  }
  {
    const f = fresh();
    const t = foe(f.s, 20);
    E.FX.grantWound(f.s, 0, t.uid, 3);
    assert(E.effectiveCost(f.a, 0) === 8, '一次附加 3 层裂伤只减 1 费');
  }
  {
    const f = fresh();
    manyEnemies(f.s, 3);
    E.FX.applyArcana(f.s, 0, 2, { leader: true });
    assert(E.effectiveCost(f.a, 0) === 8, '一次全体+牌手附加奥迹只减 1 费');
  }
  {
    const f = fresh();
    manyEnemies(f.s, 3);
    for (let i = 0; i < 4; i++) {
      E.CARD_DEFS.p2_guiwaifen.onEnter(f.s, 0, E.makeCard('p2_guiwaifen'));
    }
    assert(E.effectiveCost(f.a, 0) === 6, '四次独立附加行为才按上限减 3 费');
  }
  {
    const f = fresh();
    manyEnemies(f.s, 3);
    E.CARD_DEFS.firefly.onEnterFromHand(f.s, 0, E.makeCard('firefly'));
    assert(E.effectiveCost(f.a, 0) === 8, '流萤全体灼烧只算一次附加行为');
  }
  {
    const f = fresh();
    const t = foe(f.s, 20);
    E.CARD_DEFS.kafka.onAdvance(f.s, 0, E.makeCard('kafka'), t.uid);
    assert(E.effectiveCost(f.a, 0) === 9, '卡芙卡进阶不再附加负面状态，黄泉不减费');
  }
}

console.log('测试 2：波提欧被破坏敌方角色时成长，银色弹药挂裂伤并封锁攻击');
{
  const s = makeGame();
  const b = put(s, 0, 'p2_boothill');
  const victim = foe(s, 5);
  E.FX.destroy(s, 0, victim.uid);
  assert(b.attack === 4 && b.health === 3, '敌方角色被破坏后 +1/+1');
  const target2 = foe(s, 10);
  const bullet = give(s, 0, 'p2_silver_bullet');
  E.playCard(s, 0, bullet.uid, target2.uid);
  assert(target2.wound === 1, '银色弹药附着 1 层裂伤');
  assert(target2.cannotAttackUntilTurn > s.turn, '目标下回合无法攻击');
}

console.log('测试 3：「敌人」包含牌手：加拉赫进阶 / 信仰重锤');
{
  const s = makeGame();
  const g = put(s, 0, 'p2_gallagher');
  s.players[1].leaderHp = 20;
  E.FX.autoEvolve(s, 0, g);
  assert(s.players[1].leaderHp === 19, '加拉赫进阶的 1 点全体伤害打到牌手');

  const hammer = give(s, 0, 'p2_faith_hammer');
  E.FX.gainCapital(s, 0, 10, 'test');
  E.playCard(s, 0, hammer.uid);
  assert(s.players[1].leaderHp === 14, '信仰重锤 5 点全体伤害打到牌手');
  assert(s.players[0].shield === 5, '获得 5 点护盾');
}

console.log('测试 4：震荡两层转强烈震荡，一回合后解除');
{
  const s = makeGame();
  const target = foe(s, 20);
  target.canAttack = true;
  E.FX.notifyNegativeStatus(s, 0, target, 1); // 确保通知通路不报错
  E.CARD_DEFS.p2_prison_guard.onAttack(s, 0, null, target);
  assert(target.stagger === 1, '第一次攻击附加 1 层震荡');
  E.CARD_DEFS.p2_prison_guard.onAttack(s, 0, null, target);
  assert(target.stagger === 0 && target.strongStagger === 1, '两层震荡转为强烈震荡');
  assert(!E.canAttack(s, 1, target.uid), '强烈震荡中无法攻击');
  s.active = 1;
  E.endTurn(s); // 玩家1回合结束，清除其强烈震荡
  assert(target.strongStagger === 0, '回合结束清除强烈震荡');
}

console.log('测试 5：青雀四同费自动进阶并召唤进阶的鱼');
{
  const s = makeGame();
  give(s, 0, 'cloud_melody'); give(s, 0, 'cloud_melody');
  give(s, 0, 'cloud_melody'); give(s, 0, 'cloud_melody');
  const q = give(s, 0, 'p2_qingque');
  E.playCard(s, 0, q.uid);
  assert(q.evolved, '四张同费卡触发自动进阶');
  const fish = s.players[0].field.find(c => c.defId === 'p2_fish');
  assert(!!fish && fish.evolved, '召唤的鱼也已进阶');
  assert(s.players[0].hand.some(c => c.defId === 'p2_jade_plate'), '进阶把帝恒琼玉加入手牌');
}

console.log('测试 6：学者自研究按打出前计算，鸣呜伯饲养员入场触发研究');
{
  const s = makeGame();
  const reward = give(s, 0, 'p2_ruan_mei_reward');
  reward.research = 6;
  s.players[0].deck.push(E.makeCard('neutral_scout'), E.makeCard('neutral_scout'));
  E.playCard(s, 0, reward.uid);
  assert(s.players[0].hand.length === 2, '打出前研究达标，抽 2 张牌');
  assert(s.players[0].energy === 9, '研究达标额外回复 2 费用（10-3+2）');

  const keeper = put(s, 0, 'p2_wubbao_keeper');
  const handCard = give(s, 0, 'little_wisdom');
  const before = handCard.research;
  const wub = E.makeCard('wubbaboo');
  s.players[0].field.push(wub);
  E.CARD_DEFS.p2_wubbao_keeper.onAllyEnter(s, 0, keeper, wub);
  assert(handCard.research === before + 1, '呜呜伯入场使所有手牌研究 +1');
}

console.log('测试 7：末日幻影被翻牌减持续，退场打敌方牌手血量-1');
{
  const s = makeGame();
  const omen = put(s, 0, 'p2_doomsday');
  const before = omen.duration;
  E.CARD_DEFS.p2_doomsday.onAnyReveal(s, 0, omen, 0, E.makeCard('neutral_scout'));
  assert(omen.duration === before - 1, '任意翻牌使持续回合 -1');
  s.players[1].leaderHp = 12;
  E.leaveField(s, 0, omen, 'destroyed');
  assert(s.players[1].leaderHp === 1, '退场造成 11 点伤害，剩 1 血');
}

console.log('测试 8：IPC 消耗资本类卡牌正常结算，石心审判按 1→2→3 顺序触发');
{
  const s = makeGame();
  E.FX.gainCapital(s, 0, 10, 'test');
  const hammer = give(s, 0, 'p2_faith_hammer');
  E.playCard(s, 0, hammer.uid);
  assert(s.players[0].capital === 0, '消耗 10 资本');

  const trial = put(s, 0, 'p2_stone_trial');
  for (let i = 0; i < 4; i++) s.players[0].deck.push(E.makeCard('neutral_scout'));
  const aventurine = give(s, 0, 'aventurine');
  s.players[0].leaderHp = 10;
  E.FX.gainDebt(s, 0, 3, 'test');
  const costBefore = E.effectiveCost(aventurine, 0);

  // 第一段：抽 2 + 护盾 2，不动负债 / 血量 / 手牌费用
  E.FX.gainCapital(s, 0, 3, 'test');
  const hp1 = s.players[0].leaderHp;
  const shield1 = s.players[0].shield;
  E.CARD_DEFS.p2_stone_trial.onTurnStart(s, 0, trial);
  assert(s.players[0].capital === 0, '石心审判每回合消耗 3 资本');
  assert(s.players[0].shield === shield1 + 2, '第 1 段回复 2 护盾');
  assert(s.players[0].debt === 3, '第 1 段不消负债');
  assert(s.players[0].leaderHp === hp1, '第 1 段不回血（获得资本本身的回血另行结算）');
  assert(E.effectiveCost(aventurine, 0) === costBefore, '第 1 段不改手牌费用');

  // 第二段：消 3 负债 + 回 3 血，不再抽牌 / 加护盾
  const handBefore = s.players[0].hand.length;
  E.FX.gainCapital(s, 0, 3, 'test');
  const hp2 = s.players[0].leaderHp;
  E.CARD_DEFS.p2_stone_trial.onTurnStart(s, 0, trial);
  assert(s.players[0].debt === 0, '第 2 段消除 3 负债');
  assert(s.players[0].leaderHp === hp2 + 3, '第 2 段回复 3 血量');
  assert(s.players[0].hand.length === handBefore, '第 2 段不抽牌');
  assert(s.players[0].shield === shield1 + 2, '第 2 段不再加护盾');

  // 第三段：手牌石心十人 -1 费，不再抽牌 / 回血 / 消债
  E.FX.gainCapital(s, 0, 3, 'test');
  const hp3 = s.players[0].leaderHp;
  E.CARD_DEFS.p2_stone_trial.onTurnStart(s, 0, trial);
  assert(E.effectiveCost(aventurine, 0) === costBefore - 1, '第 3 段使石心十人费用 -1');
  assert(s.players[0].leaderHp === hp3, '第 3 段不再回血');
  assert(s.players[0].debt === 0, '第 3 段不再消债');
}

console.log('测试 9：乱破进阶赋予巡海游侠自动进阶');
{
  const s = makeGame();
  const r = give(s, 0, 'p2_akaruman');
  const guest = give(s, 0, 'p2_boothill');
  E.CARD_DEFS.p2_akaruman.onEvolve(s, 0, r, guest.uid);
  assert(guest.autoEvolveOnPlay === true, '指定巡海游侠获得自动进阶标记');
  E.playCard(s, 0, guest.uid);
  assert(s.players[0].field.some(c => c.defId === 'p2_boothill' && c.evolved),
    '打出后立刻自动进阶');
}

console.log('测试 9b：流萤击杀后单回合 +1 次攻击，回合结束重置');
{
  const s = makeGame();
  const fly = put(s, 0, 'firefly');
  fly.enteredTurn = -99;
  fly.canAttack = true;
  fly.attacksUsedThisTurn = 0;
  fly.extraAttacks = 0;

  const first = foe(s, 1);
  E.attack(s, 0, fly.uid, first.uid);
  assert(fly.extraAttacks === 1 && fly.canAttack === true, '第一次击杀获得当回合 +1 次攻击');

  const second = foe(s, 1);
  E.attack(s, 0, fly.uid, second.uid);
  assert(fly.extraAttacks === 1, '同回合再次击杀不叠加');
  assert(fly.canAttack === false, '两次攻击后本回合次数用尽');

  E.endTurn(s);
  assert(fly.extraAttacks === 0, '回合结束攻击次数上限重置回 1');
  assert(fly.fireflyBonusUsed === false, '回合结束重置流萤当回合加攻标记');
}

console.log('测试 10：黄泉只限制「玩家阵营以外」的持续伤害牌，最多 4 张');
{
  const fillers = Object.values(E.CARD_DEFS).filter(function (d) {
    return d.faction === 'neutral' && !E.isToken(d) && d.id.indexOf('p2_') !== 0;
  }).slice(0, 12).map(function (d) { return d.id; });
  function deckWith(extra) {
    const ids = [];
    for (let i = 0; i < 39 - extra.length; i++) ids.push(fillers[i % fillers.length]);
    ids.push('p2_acheron');
    extra.forEach(function (id) { ids.push(id); });
    return ids;
  }

  assert(E.isDotCard(E.CARD_DEFS.p2_huohuo) && E.isDotCard(E.CARD_DEFS.p2_prison),
    '召唤物施加灼烧 / 震荡的牌也标为持续伤害牌');
  assert(!E.isDotCard(E.CARD_DEFS.p2_aventurine), '死毒是词条，不算持续伤害牌');

  const scholarFour = ['p2_guiwaifen', 'p2_wangguiren', 'char_titan_heserion', 'black_swan'];
  assert(E.validateDeck(deckWith(scholarFour), 'scholar').ok,
    '学者带黄泉时，4 张跨阵营持续伤害牌合法');
  assert(!E.validateDeck(deckWith(scholarFour.concat(['firefly'])), 'scholar').ok,
    '学者带黄泉时，第 5 张跨阵营持续伤害牌被拒绝');

  // 仙舟玩家：本职业的持续伤害牌不占这 4 张额度
  const xzOwn = ['p2_guiwaifen', 'p2_wangguiren', 'char_titan_heserion',
    'p2_prison', 'p2_huohuo', 'p2_golden_alley', 'jiaqiu'];
  const xzCross4 = ['black_swan', 'black_swan', 'firefly', 'kafka'];
  assert(E.validateDeck(deckWith(xzOwn.concat(xzCross4)), 'xianzhou').ok,
    '仙舟玩家：7 张本职业持续伤害牌 + 4 张跨阵营牌合法');
  const xzCross5 = ['black_swan', 'black_swan', 'black_swan', 'firefly', 'kafka'];
  assert(!E.validateDeck(deckWith(xzOwn.concat(xzCross5)), 'xianzhou').ok,
    '仙舟玩家：第 5 张跨阵营持续伤害牌被拒绝');
}

console.log('测试 11：依赖本牌研究进度的学者法术带 research 关键词');
{
  const ids = ['p2_chadwick_dream', 'p2_virtual_tree', 'p2_wubbao_burst',
    'p2_ruan_mei_reward', 'p2_string_sound', 'p2_boundary'];
  for (const id of ids) {
    assert((E.CARD_DEFS[id].keywords || []).indexOf('research') >= 0,
      id + ' 带 research 关键词');
  }
}

console.log('测试 12：研究法术按打出前进度结算，自身使用不额外 +1');
{
  const s = makeGame();
  const spell = give(s, 0, 'p2_string_sound');
  const other = give(s, 0, 'p2_boundary');
  E.playCard(s, 0, spell.uid);
  assert(other.research === 1, '使用法术使手牌中其他研究牌 +1');
  const played = s.players[0].graveyard.find(c => c.uid === spell.uid);
  assert(played && played.research === 0, '被打出的研究法术自身不因这次使用 +1');
}
{
  const s = makeGame();
  const spell = give(s, 0, 'p2_string_sound');
  spell.research = 4;
  E.playCard(s, 0, spell.uid);
  const ruanMei = s.players[0].hand.find(c => c.defId === 'ruan_mei');
  assert(ruanMei && E.effectiveCost(ruanMei, 0) === 2,
    '研究 4 未达 5，不触发减费（若自身先 +1 会误触发）');
}
{
  const s = makeGame();
  const spell = give(s, 0, 'p2_string_sound');
  spell.research = 5;
  E.playCard(s, 0, spell.uid);
  const ruanMei = s.players[0].hand.find(c => c.defId === 'ruan_mei');
  assert(ruanMei && E.effectiveCost(ruanMei, 0) === 1,
    '研究 5 按打出前进度触发减费');
}

console.log('测试 13：虚数之树理论按打出前研究进度决定是否抽牌');
{
  const s = makeGame();
  const spell = give(s, 0, 'p2_virtual_tree');
  spell.research = 4;
  const target = give(s, 0, 'p2_chadwick_dream');
  s.players[0].deck = [E.makeCard('neutral_scout')];
  E.playCard(s, 0, spell.uid, target.uid);
  assert(target.research === 2,
    '指定手牌获得 1 点研究进度，加上使用法术的通用 +1，共 2 点');
  assert(s.players[0].hand.length === 1, '研究 4 未达 5，不抽牌');
}
{
  const s = makeGame();
  const spell = give(s, 0, 'p2_virtual_tree');
  spell.research = 5;
  const target = give(s, 0, 'p2_chadwick_dream');
  s.players[0].deck = [E.makeCard('neutral_scout')];
  E.playCard(s, 0, spell.uid, target.uid);
  assert(s.players[0].hand.length === 2 &&
    s.players[0].hand.some(c => c.defId === 'neutral_scout'),
    '研究 5 按打出前进度抽 1 张牌');
}

console.log('测试 14：查德威克之梦 / 划定边界的费用 -x 按打出前研究进度');
{
  const dream = E.makeCard('p2_chadwick_dream');
  dream.research = 3;
  assert(E.effectiveCost(dream, 0) === 2, '查德威克之梦 5-3=2 费');
  const boundary = E.makeCard('p2_boundary');
  boundary.research = 3;
  assert(E.effectiveCost(boundary, 0) === 4, '划定边界 7-3=4 费');
}

console.log('全部通过');
