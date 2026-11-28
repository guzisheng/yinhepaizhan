const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-xianzhou.js');

const deck = globalThis.NEUTRAL_DECK;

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
function play(s, p, id, target, energy) {
  const c = give(s, p, id);
  s.players[p].energy = energy === undefined ? 10 : energy;
  E.playCard(s, p, c.uid, target);
  return c;
}

console.log('测试 0：已补卡图的奇物卡按星铁设定都带「奇物」标签');
{
  const curioIds = [
    'curio_good_cookie', 'curio_galactic_lottery', 'curio_prism_dice',
    'curio_reveal_mirror', 'curio_dice_of_chaos', 'curio_parchment',
    'curio_prism', 'curio_bountiful_rock', 'curio_crown', 'curio_water_book',
    'curio_doctor_robe', 'curio_owl', 'curio_true_mech', 'curio_fake_mech',
    'curio_kidnap_bot'
  ];
  curioIds.forEach(function (id) {
    const def = E.CARD_DEFS[id];
    assert(!!def && Array.isArray(def.traits) && def.traits.indexOf('奇物') >= 0,
      id + ' 带「奇物」标签');
    assert(!def.traits || def.traits.indexOf('负面奇物') < 0,
      id + ' 不是负面奇物');
  });
}

console.log('测试 0a：5 张负面奇物均为高代价高受益，且带负面奇物标签');
{
  ['curio_negative_macguffin', 'curio_negative_strong_arena',
    'curio_negative_failure_rx', 'curio_negative_dreamcatcher',
    'curio_negative_broken_clock'].forEach(function (id) {
    const def = E.CARD_DEFS[id];
    assert(!!def && Array.isArray(def.traits) && def.traits.indexOf('负面奇物') >= 0,
      id + ' 带「负面奇物」标签');
    assert(def.traits.indexOf('奇物') < 0, id + ' 标签只写负面奇物');
    assert(/伤害|受到|失去|弃|费用\+1/.test(def.text), id + ' 文本写明代价');
    assert(/抽\d张牌|获得\d点能量|造成\d点伤害|恢复1次进阶次数/.test(def.text),
      id + ' 文本写明高收益');
  });
}

console.log('测试 0b：麦高芬——双向破坏与双向牌手伤害');
{
  const s = setup();
  s.players[0].leaderHp = 40;
  s.players[1].leaderHp = 40;
  const mine = E.makeCard('neutral_scout');
  const foe = E.makeCard('neutral_scout');
  s.players[0].field.push(mine);
  s.players[1].field.push(foe);
  const handBefore = s.players[0].hand.length;
  const c = give(s, 0, 'curio_negative_macguffin');
  s.players[0].energy = 10;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].field.filter(x => E.getDef(x).type === 'follower').length === 0,
    '随机破坏一个我方角色');
  assert(s.players[1].field.filter(x => E.getDef(x).type === 'follower').length === 0,
    '随机破坏一个敌方角色');
  assert(s.players[1].leaderHp === 36, '敌方牌手受到 4 点伤害');
  assert(s.players[0].leaderHp === 37, '我方牌手受到 3 点伤害');
  assert(s.players[0].hand.length === handBefore + 2, '抽 2 张牌');
}

console.log('测试 0c：强者竞技——入场与每回合双向爆炸');
{
  const s = setup();
  s.players[0].leaderHp = 60;
  s.players[1].leaderHp = 60;
  const mine = E.makeCard('neutral_scout');
  mine.attack = 8;
  mine.health = 8;
  mine.maxHealth = 8;
  const foe = E.makeCard('neutral_scout');
  foe.attack = 8;
  foe.health = 8;
  foe.maxHealth = 8;
  s.players[0].field.push(mine);
  s.players[1].field.push(foe);
  const handBefore = s.players[0].hand.length;
  const c = give(s, 0, 'curio_negative_strong_arena');
  s.players[0].energy = 4;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].leaderHp === 58 && s.players[1].leaderHp === 58, '双方牌手各受 2 伤');
  assert(mine.health === 6 && foe.health === 6, '双方角色各受 2 伤');
  assert(s.players[0].energy === 2, '支付 4 费后获得 2 点能量');
  assert(s.players[0].hand.length === handBefore + 2, '入场抽 2 张牌');
  E.CARD_DEFS.curio_negative_strong_arena.onTurnStart(s, 0);
  assert(s.players[0].leaderHp === 56 && s.players[1].leaderHp === 56, '每回合开始双方牌手各受 2 伤');
  assert(mine.health === 4 && foe.health === 4, '每回合开始双方角色各受 2 伤');
}

console.log('测试 0d：绝对失败处方——失去资源换抽牌、能量与爆发');
{
  const s = setup();
  s.players[0].leaderHp = 50;
  s.players[1].leaderHp = 50;
  s.players[0].evolveLeft = 1;
  const mine = E.makeCard('neutral_scout');
  s.players[0].field.push(mine);
  const foe = E.makeCard('neutral_scout');
  foe.attack = 8;
  foe.health = 8;
  foe.maxHealth = 8;
  s.players[1].field.push(foe);
  const handBefore = s.players[0].hand.length;
  const c = give(s, 0, 'curio_negative_failure_rx');
  s.players[0].energy = 4;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].leaderHp === 44, '我方牌手受到 6 点伤害');
  assert(s.players[0].evolveLeft === 0, '失去 1 次进阶次数');
  assert(s.players[0].field.filter(x => E.getDef(x).type === 'follower').length === 0,
    '随机破坏一个我方角色');
  assert(foe.health === 5, '对所有敌方角色造成 3 点伤害');
  assert(s.players[1].leaderHp === 47, '对敌方牌手造成 3 点伤害');
  assert(s.players[0].energy === 4, '支付 2 费后获得 2 点能量');
  assert(s.players[0].hand.length === handBefore + 2, '抽 2 张牌');
}

console.log('测试 0e：捕梦网——抽牌换周期性的手牌与生命流失');
{
  const s = setup();
  s.players[0].leaderHp = 40;
  const stolen = E.makeCard('neutral_bullet');
  s.players[1].hand = [stolen];
  const handBefore = s.players[0].hand.length;
  const c = give(s, 0, 'curio_negative_dreamcatcher');
  s.players[0].energy = 4;
  E.playCard(s, 0, c.uid);
  assert(s.players[1].hand.length === 0 && s.players[1].deck.includes(stolen),
    '随机将一张敌方手牌洗回其牌库');
  assert(s.players[0].energy === 3, '支付 2 费后获得 1 点能量');
  assert(s.players[0].hand.length === handBefore + 2, '入场抽 2 张牌');
  E.CARD_DEFS.curio_negative_dreamcatcher.onTurnStart(s, 0);
  assert(s.players[0].leaderHp === 38, '每回合开始我方牌手受到 2 点伤害');
  assert(s.players[0].hand.length === handBefore + 1, '每回合开始随机弃 1 张手牌');
}

console.log('测试 0f：破碎咕咕钟——资源爆发换持续升费与最终爆发');
{
  const s = setup();
  s.players[0].leaderHp = 50;
  s.players[0].evolveLeft = 0;
  s.players[0].evolveEnabled = false;
  const handBefore = s.players[0].hand.length;
  const c = give(s, 0, 'curio_negative_broken_clock');
  s.players[0].energy = 4;
  E.playCard(s, 0, c.uid);
  assert(s.players[0].energy === 5, '支付 1 费后获得 2 点能量');
  assert(s.players[0].evolveEnabled && s.players[0].evolveLeft === 1, '恢复 1 次进阶次数');
  assert(s.players[0].hand.length === handBefore + 2, '入场抽 2 张牌');
  const beforeCost = s.players[0].hand.map(x => x.costMod || 0);
  E.CARD_DEFS.curio_negative_broken_clock.onTurnStart(s, 0);
  assert(s.players[0].leaderHp === 48, '每回合开始我方牌手受到 2 点伤害');
  const afterCost = s.players[0].hand.map(x => x.costMod || 0);
  assert(afterCost.filter((v, i) => v === beforeCost[i] + 1).length === 1,
    '每回合开始随机使 1 张手牌费用 +1');
  const foeHp = s.players[1].leaderHp;
  E.CARD_DEFS.curio_negative_broken_clock.onLeave(s, 0);
  assert(s.players[1].leaderHp === foeHp - 4, '退场对敌方牌手造成 4 点伤害');
}

console.log('测试 0g：星际和平公司职员入场洗回手牌并抽牌');
{
  const s = setup();
  s.players[0].interactive = true;
  assert(E.CARD_DEFS.neutral_scout.cost === 1 &&
    E.CARD_DEFS.neutral_scout.attack === 1 && E.CARD_DEFS.neutral_scout.health === 1,
    '星际和平公司职员面板为 1/1/1');
  s.players[0].hand = [];
  s.players[0].deck = [E.makeCard('little_wisdom')];
  const staff = give(s, 0, 'neutral_scout');
  const extra = give(s, 0, 'neutral_bullet');
  s.players[0].energy = 10;
  E.playCard(s, 0, staff.uid);
  assert(s.players[0].field.includes(staff), '职员入场');
  assert(s.pendingHandChoice, '职员要求选择一张手牌');
  assert(s.pendingHandChoice.cards.includes(extra), '指定手牌出现在候选里');
  E.resolveHandChoice(s, [extra.uid]);
  assert(!s.pendingHandChoice, '手牌选择已结算');
  assert(s.log.some(function (e) { return e.type === 'shuffleIntoDeck' && e.uid === extra.uid; }),
    '被选手牌洗回牌库');
  assert(s.players[0].deck.length === 1, '洗回一张、抽一张，牌组数量不变');
  assert(s.players[0].hand.length === 1, '抽到一张牌');
  const allCards = s.players[0].hand.concat(s.players[0].deck);
  assert(allCards.includes(extra), '被洗回的手牌仍在手牌/牌库之间');
}

console.log('测试 1：好运饼干回血并抽牌');
{
  const s = setup();
  s.players[0].leaderHp = 15;
  const deckBefore = s.players[0].deck.length;
  play(s, 0, 'curio_good_cookie');
  assert(s.players[0].leaderHp === 17, '恢复 2 点生命（15→17）');
  assert(s.players[0].deck.length === deckBefore - 1, '抽了一张牌');
}

console.log('测试 2：银河大乐透抽牌后有且只有一项额外收益');
{
  let reduced = 0;
  let extraDraw = 0;
  let healed = 0;
  for (let i = 0; i < 60; i++) {
    const t = setup();
    const before = t.players[0].deck.length;
    const handBefore = t.players[0].hand.length;
    play(t, 0, 'curio_galactic_lottery');
    assert(t.players[0].deck.length >= before - 2, '最多抽两张牌');
    if (t.players[0].deck.length === before - 2) extraDraw++;
    else if (t.players[0].hand.some(function (c) { return c.costMod <= -2; })) reduced++;
    else if (t.players[0].leaderHp >= 20) healed++;   // 基础伤害已去掉，回血靠第三项
    assert(t.players[0].leaderHp >= 20, '不会再自伤');
    assert(t.players[0].hand.length === handBefore + 1 ||
      t.players[0].hand.length === handBefore + 2, '手牌只会变多');
  }
  assert(reduced > 0, '减费能出现（' + reduced + ' 次）');
  assert(extraDraw > 0, '再抽一张能出现（' + extraDraw + ' 次）');
  assert(healed > 0, '回血能出现（' + healed + ' 次）');
}

console.log('测试 3：闪耀的偏方三八面骰：手牌费用 -2，角色额外 +1/+1');
{
  const s = setup();
  const target = E.makeCard('curio_true_mech');
  s.players[0].hand = [E.makeCard('curio_prism_dice'), target];
  s.players[0].energy = 10;
  const deckBefore = s.players[0].deck.length;
  const atk = target.attack, hp = target.health;
  E.playCard(s, 0, s.players[0].hand[0].uid, target.uid);
  assert(target.costMod === -2, '选中的手牌费用 -2');
  assert(E.effectiveCost(target, 0) === 3, '5 费 → 3 费');
  assert(target.attack === atk + 1 && target.health === hp + 1 && target.maxHealth === hp + 1,
    '角色额外获得 +1/+1');
  assert(s.players[0].deck.length === deckBefore, '不再附带抽牌');
  const buff = s.log.filter(function (e) { return e.type === 'buff' && e.uid === target.uid; });
  assert(buff.length === 1, '发出 buff 事件供前端飘字');
}
{
  // 非角色（法术 / 道具）只降费，不加身材
  const s = setup();
  const dice = E.makeCard('curio_prism_dice');
  const spell = E.makeCard('all_units_obey');
  s.players[0].hand = [dice, spell];
  s.players[0].energy = 10;
  E.playCard(s, 0, dice.uid, spell.uid);
  assert(E.effectiveCost(spell, 0) === 4, '法术 6 费 → 4 费');
  assert(!s.log.some(function (e) { return e.type === 'buff' && e.uid === spell.uid; }),
    '法术不会得到 +1/+1（不发出 buff 事件）');
}

console.log('测试 3b：偏方三八面骰减费后，6 费牌可以 4 费打出');
{
  const s = setup();
  const dice = E.makeCard('curio_prism_dice');
  const target = E.makeCard('all_units_obey');
  s.players[0].hand = [dice, target];
  s.players[0].energy = 6; // 骰子花 2 点，剩 4 点正好支付减费后的 4 费
  E.playCard(s, 0, dice.uid, target.uid);
  assert(E.effectiveCost(target, 0) === 4, '全军听令！6 费 → 4 费');
  assert(E.canPlay(s, 0, target.uid), '4 点能量时可以打出减费后的全军听令！');
  const evs = s.log.filter(function (e) { return e.type === 'costReduce' && e.uid === target.uid; });
  assert(evs.length === 1, '产生一条 costReduce 事件');
  assert(evs[0].before === 6 && evs[0].after === 4 && evs[0].name === '全军听令！',
    '事件里带卡牌名与减费前后数值，便于 UI 解释');
}

console.log('测试 4：神启石镜从牌顶取牌');
{
  const s = setup();
  s.players[0].deck = [
    E.makeCard('curio_good_cookie'),
    E.makeCard('curio_true_mech'),
    E.makeCard('curio_reveal_mirror')
  ];
  s.players[0].hand = [E.makeCard('curio_reveal_mirror')];
  s.players[0].energy = 10;
  E.playCard(s, 0, s.players[0].hand[0].uid);
  const got = s.players[0].hand.filter(function (c) { return c.defId === 'curio_true_mech'; });
  assert(got.length === 1, '取走牌顶三张中费用最高的那张');
  assert(s.players[0].deck.length === 2, '其余两张留在牌组底部');
}

console.log('测试 5：永不停嘴的羊皮卷横扫敌方角色，击杀补牌');
{
  const s = setup();
  s.players[0].hand = [E.makeCard('curio_parchment')];
  s.players[0].energy = 10;
  const a = E.makeCard('curio_true_mech');
  const b = E.makeCard('curio_owl');
  s.players[1].field.push(a, b);
  const deckBefore = s.players[0].deck.length;
  E.playCard(s, 0, s.players[0].hand[0].uid);
  assert(a.health === 2, '5 血角色受到 3 点');
  assert(b.health === 2, '敌方所有角色都受到伤害');
  assert(s.players[0].deck.length === deckBefore, '没击杀就不补牌');
}
{
  const s = setup();
  s.players[0].hand = [E.makeCard('curio_parchment')];
  s.players[0].energy = 10;
  const weak = E.makeCard('neutral_scout');   // 1/2
  s.players[1].field.push(weak);
  const deckBefore = s.players[0].deck.length;
  E.playCard(s, 0, s.players[0].hand[0].uid);
  assert(s.players[1].field.length === 0, '2 血角色被清掉');
  assert(s.players[0].deck.length === deckBefore - 1, '击杀一个 → 抽一张');
}

console.log('测试 6：万象无常骰按点数打全场 + 牌手');
{
  for (let i = 0; i < 12; i++) {
    const s = setup();
    const t = E.makeCard('curio_true_mech');
    t.health = 20;
    t.maxHealth = 20;
    s.players[1].field.push(t);
    play(s, 0, 'curio_dice_of_chaos');
    const charDmg = 20 - t.health;
    const faceDmg = 20 - s.players[1].leaderHp;
    assert(charDmg >= 1 && charDmg <= 3, '角色承伤 1~3（实际 ' + charDmg + '）');
    assert(faceDmg >= 0 && faceDmg <= 3, '牌手承伤 0~3（实际 ' + faceDmg + '）');
    assert(charDmg - faceDmg === 0 || charDmg - faceDmg === 1, '角色伤害向上取整、牌手向下取整');
  }
}

console.log('测试 7：时空棱镜入场带一波，之后每回合再强化');
{
  const s = setup();
  const f = E.makeCard('curio_owl');
  s.players[0].field.push(f);
  play(s, 0, 'curio_prism');
  assert(f.attack === 4 && f.health === 6, '入场：3/5 → 4/6');
  E.startTurn(s);
  assert(f.attack === 5 && f.health === 7, '回合开始：→ 5/7');
}

console.log('测试 8：丰裕滚石恢复进阶次数');
{
  const s = setup();
  s.players[0].evolveEnabled = true;
  s.players[0].evolveLeft = 0;
  play(s, 0, 'curio_bountiful_rock');
  assert(s.players[0].evolveLeft === 1, '恢复 1 点进阶次数（0→1）');
}

console.log('测试 9：换境桂冠——致命伤害时自毁免伤，退场回 5');
{
  const s = setup();
  const crown = play(s, 0, 'curio_crown');
  assert(s.players[0].field.includes(crown), '桂冠留在场上');
  assert(crown.duration === 3, '持续 3 回合');
  assert(s.players[0].deathWard === 0, '不再发放全局免死次数');
  s.players[0].leaderHp = 3;
  E.damage(s, 1, 0, null, 10);
  assert(!s.players[0].field.includes(crown), '致命伤害把桂冠破坏掉');
  assert(s.players[0].graveyard.includes(crown), '桂冠进入弃牌区');
  assert(s.players[0].leaderHp === 8, '10 点伤害被免除，随后退场回 5（3→8）');
  assert(s.winner === null, '没有立即判负');
  assert(s.log.some(function (l) { return l.type === 'lethalGuard'; }), '战斗日志记录挡下致命伤害');
  assert(s.log.some(function (l) { return l.type === 'damagePrevented'; }), '战斗日志记录伤害被免除');
  E.damage(s, 1, 0, null, 10);
  assert(s.winner === 1, '桂冠离场后再次致死则正常判负');
}
{
  // 非致命伤害不触发桂冠
  const s = setup();
  const crown = play(s, 0, 'curio_crown');
  s.players[0].leaderHp = 15;
  E.damage(s, 1, 0, null, 5);
  assert(s.players[0].field.includes(crown), '非致命伤害不会破坏桂冠');
  assert(s.players[0].leaderHp === 10, '非致命伤害照常结算');
}
{
  // 护盾先吸收，只有实际降血至 0 以下才算致命
  const s = setup();
  const crown = play(s, 0, 'curio_crown');
  s.players[0].leaderHp = 4;
  s.players[0].shield = 8;
  E.damage(s, 1, 0, null, 10);
  assert(s.players[0].field.includes(crown), '护盾吸收后不再致命，桂冠保留');
  assert(s.players[0].leaderHp === 2, '4 - (10-8) = 2');
}
{
  // 持续到期属于「退场时」，不属于「退场效果」，不再触发回血
  const s = setup();
  const crown = play(s, 0, 'curio_crown');
  s.players[0].leaderHp = 10;
  E.startTurn(s);
  E.startTurn(s);
  E.startTurn(s);
  assert(!s.players[0].field.includes(crown), '三个自己的回合后到期离场');
  assert(s.players[0].leaderHp === 10, '到期属于退场时，不触发退场效果的回血');
}

console.log('测试 10：水上书回血');
{
  const s = setup();
  s.players[0].leaderHp = 10;
  play(s, 0, 'curio_water_book');
  assert(s.players[0].leaderHp === 14, '入场恢复 4 点（10→14）');
  s.players[0].leaderHp = 14;
  E.endTurn(s);
  assert(s.players[0].leaderHp === 16, '回合结束再恢复 2 点（14→16）');
}

console.log('测试 11：博士之袍没有入场抽牌');
{
  const s = setup();
  const robe = E.makeCard('curio_doctor_robe');
  s.players[0].hand = [robe];
  s.players[0].energy = 10;
  s.players[0].deck = [
    E.makeCard('curio_good_cookie'),     // 法术
    E.makeCard('curio_owl'),             // 角色
    E.makeCard('curio_owl')
  ];
  E.playCard(s, 0, robe.uid);
  assert(s.players[0].deck.length === 3, '入场不再抽牌（无论抽到什么类型）');
  assert(!E.getDef(robe).onEnterFromHand, '卡表已删除打出效果');
}
{
  // 博士之袍：1 费 / 持续 5 / 我方角色入场加速消耗 / 退场抽 2
  const s = setup();
  s.players[0].energy = 10;
  s.players[0].deck = [
    E.makeCard('curio_good_cookie'),
    E.makeCard('curio_owl'),
    E.makeCard('curio_owl'),
    E.makeCard('curio_owl'),
    E.makeCard('curio_owl'),
    E.makeCard('curio_owl'),
    E.makeCard('curio_owl'),
    E.makeCard('curio_owl')
  ];
  const robe = E.makeCard('curio_doctor_robe');
  s.players[0].hand = [robe];
  E.playCard(s, 0, robe.uid);
  assert(E.getDef(robe).cost === 1, '费用改为 1');
  assert(robe.duration === 5, '持续 5 回合');
  assert(s.players[0].deck.length === 8, '入场不抽牌');

  const scout = E.makeCard('neutral_scout');
  s.players[0].hand.push(scout);
  E.playCard(s, 0, scout.uid);
  assert(robe.duration === 4, '我方角色入场 → 持续 5→4');

  const prism = E.makeCard('curio_prism');
  s.players[0].hand.push(prism);
  E.playCard(s, 0, prism.uid);
  assert(robe.duration === 4, '道具入场不算角色，不减少持续回合');

  robe.duration = 1;   // 压到最后一回合
  const scout2 = E.makeCard('neutral_scout');
  s.players[0].hand.push(scout2);
  E.playCard(s, 0, scout2.uid);
  assert(!s.players[0].field.includes(robe), '角色入场把持续减到 0 → 离场');
  assert(s.players[0].graveyard.includes(robe), '进入弃牌区');
  // 博士之袍写的是「退场效果」，持续到期属于「退场时」，不抽牌
  assert(s.players[0].deck.length === 8, '到期离场不触发退场效果的抽牌');
}

console.log('测试 12：不眠鸱鸮身材与守护');
{
  const c = E.makeCard('curio_owl');
  assert(c.attack === 3 && c.health === 5, '3/5');
  assert(c.keywords.indexOf('guard') >= 0, '带守护');
}

console.log('测试 13：真实机兵有同伴时获得突击');
{
  const s = setup();
  const ally = E.makeCard('curio_owl');
  s.players[0].field.push(ally);
  const mech = give(s, 0, 'curio_true_mech');
  s.players[0].energy = 10;
  E.playCard(s, 0, mech.uid);
  assert(mech.attack === 5 && mech.health === 5, '5/5 身材');
  assert(mech.keywords.indexOf('rush') >= 0, '有同伴 → 获得突击');
}
{
  const s = setup();
  const mech = give(s, 0, 'curio_true_mech');
  s.players[0].energy = 10;
  E.playCard(s, 0, mech.uid);
  assert(mech.attack === 5 && mech.health === 5, '场上没有其他角色时仍是 5/5');
  assert(mech.keywords.indexOf('rush') < 0, '没有突击');
}

console.log('测试 14：虚构机兵复制手牌角色并加强');
{
  const s = setup();
  s.players[0].hand = [E.makeCard('curio_fake_mech'), E.makeCard('curio_owl')];
  s.players[0].energy = 10;
  E.playCard(s, 0, s.players[0].hand[0].uid);
  const copies = s.players[0].hand.filter(function (c) { return c.defId === 'curio_owl'; });
  assert(copies.length === 2, '手牌中多了一张鸱鸮复制品');
  assert(copies.some(function (c) { return c.costMod === -1; }), '复制品费用 -1');
  assert(copies.some(function (c) { return c.attack === 4 && c.health === 6; }), '复制品 +1/+1');
}

console.log('测试 15：绑架机器人塞回敌方手牌并补一张');
{
  const s = setup();
  s.players[1].hand = [E.makeCard('curio_owl')];
  const deckBefore = s.players[1].deck.length;
  const myDeckBefore = s.players[0].deck.length;
  play(s, 0, 'curio_kidnap_bot');
  assert(s.players[1].hand.length === 0, '敌方手牌被夺走');
  assert(s.players[1].deck.length === deckBefore + 1, '那张牌进了敌方牌组底部');
  assert(s.players[0].deck.length === myDeckBefore - 1, '自己抽一张');
}

console.log('测试 16：中立卡组结构合法');
{
  const s = setup();
  assert(deck.length === 40, '卡组 40 张');
  assert(s.players[0].hand.length === 5, '先手起手 5 张');
  s.players[0].energy = 10;
  for (let i = 0; i < 6; i++) {
    const c = s.players[0].hand.find(function (x) { return E.canPlay(s, 0, x.uid); });
    if (!c) break;
    E.playCard(s, 0, c.uid);
  }
  E.endTurn(s);
  assert(s.turn === 2, '顺利交棒到第二回合');
}


console.log('测试 神启石镜：翻 3 选 1 真的让玩家选');
{
  const s = setup();
  s.players[0].interactive = true;
  s.players[0].deck.unshift(E.makeCard('curio_dice_of_chaos'));
  s.players[0].deck.unshift(E.makeCard('neutral_bullet'));
  s.players[0].deck.unshift(E.makeCard('neutral_scout'));
  const before = s.players[0].hand.length;
  play(s, 0, 'curio_reveal_mirror');

  assert(s.pendingPick, '打出后挂起，等玩家三选一');
  assert(s.pendingPick.cards.length === 3, '给出三张候选');
  assert(s.pendingPick.cards.map(c => c.defId).join(',') === 'neutral_scout,neutral_bullet,curio_dice_of_chaos',
    '候选按牌组顶到下的顺序');
  assert(s.players[0].hand.length === before, '还没选，手里不多不少');

  const pick = s.pendingPick.cards[2];
  E.resolvePendingPick(s, pick.uid);
  assert(!s.pendingPick, '选完收工');
  assert(s.players[0].hand[s.players[0].hand.length - 1].defId === 'curio_dice_of_chaos',
    '选中的那张进了手牌');
  assert(s.players[0].hand.length === before + 1, '选完净多 1 张');
  assert(s.players[0].deck.slice(-2).map(c => c.defId).join(',') === 'neutral_scout,neutral_bullet',
    '没选的按原顺序放回牌组底部');
}

console.log('测试 神启石镜：AI（非交互）走自动挑最高费');
{
  const s = setup();
  s.players[0].deck.unshift(E.makeCard('curio_dice_of_chaos'));
  s.players[0].deck.unshift(E.makeCard('neutral_bullet'));
  s.players[0].deck.unshift(E.makeCard('neutral_scout'));
  play(s, 0, 'curio_reveal_mirror');
  assert(!s.pendingPick, '不打断');
  assert(s.players[0].hand.some(c => c.defId === 'curio_dice_of_chaos'), '自动拿了最高费的那张');
}

console.log('测试：道具牌持续时间——到期自动离场腾出格子');
{
  // 博士之袍持续 5 回合：五个自己的回合开始后离场
  const s = setup();
  const robe = play(s, 0, 'curio_doctor_robe');
  assert(s.players[0].field.includes(robe), '打出后留在场上');
  assert(robe.duration === 5, '持续 5 回合');
  for (let i = 1; i <= 4; i++) {
    E.startTurn(s);
    assert(s.players[0].field.includes(robe), '第 ' + i + ' 个回合开始时仍在场');
  }
  E.startTurn(s);   // 自己的第 5 个回合开始 → duration 0，离场
  assert(!s.players[0].field.includes(robe), '第 5 个回合开始到期离场，腾出格子');
}
{
  // 全部 10 张道具牌都必须有持续时间（不会永久占格子）
  const amulets = Object.values(E.CARD_DEFS).filter(function (d) { return d.type === 'amulet'; });
  const noDuration = amulets.filter(function (d) { return !(d.duration > 0); });
  assert(noDuration.length === 0, '所有道具牌都有 duration（' + amulets.length + ' 张）');
}

console.log('测试：时空棱镜改为 2 费');
{
  const def = E.CARD_DEFS['curio_prism'];
  assert(def.cost === 2, '时空棱镜费用为 2');
  assert(def.duration === 3, '时空棱镜仍持续 3 回合');
  assert(def.type === 'amulet', '时空棱镜仍是道具');
}

console.log('中立卡测试全部通过');
