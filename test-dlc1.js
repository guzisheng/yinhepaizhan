const E = require('./engine.js');
['cards', 'cards-train', 'cards-xianzhou', 'cards-memoria', 'cards-ipc', 'cards-starhunter', 'cards-neutral', 'cards-dlc1']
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
  s.active = 0;
  return s;
}
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}
function give(s, p, id) { const c = E.makeCard(id); s.players[p].hand.push(c); return c; }
function put(s, p, id) { const c = E.makeCard(id); s.players[p].field.push(c); return c; }
function putEnemy(s, id, hp) {
  const c = put(s, 1, id);
  c.health = c.maxHealth = hp || 20;
  c.attack = 0;
  return c;
}

console.log('测试 1：查德威克的手记抽牌并给研究');
{
  const s = makeGame();
  s.players[0].deck.push(E.makeCard('little_wisdom'));
  const c = give(s, 0, 'chadwick_notes');
  E.playCard(s, 0, c.uid);
  const drawn = s.players[0].hand.find(x => x.defId === 'little_wisdom');
  assert(!!drawn, '抽到一张牌');
  assert(drawn.research === 2, '抽到的牌获得2研究进度');
}

console.log('测试 2：燃素的纠葛按研究进度加伤');
{
  const s = makeGame();
  const a = putEnemy(s, 'neutral_scout');
  const low = give(s, 0, 'redox_tangle'); low.research = 2;
  E.playCard(s, 0, low.uid);
  assert(a.health === 18, '研究不足3时造成2点');
  const b = putEnemy(s, 'neutral_scout');
  const high = give(s, 0, 'redox_tangle'); high.research = 3;
  E.playCard(s, 0, high.uid);
  assert(b.health === 16, '研究达到3时额外造成2点');
}

console.log('测试 3：来古士入场与退场');
{
  const s = makeGame();
  const l = give(s, 0, 'laigushi');
  E.playCard(s, 0, l.uid);
  const w = s.players[0].hand.find(x => x.defId === 'little_wisdom');
  assert(!!w && E.effectiveCost(w, 0) === 0, '获得一张费用-1的小小智慧');
  const r = give(s, 0, 'redox_tangle');
  const before = r.research;
  // 「退场效果」只在被破坏时发动，消失属于「退场时」，不触发这一条
  E.leaveField(s, 0, l, 'destroyed');
  assert(r.research === before + 1, '被破坏退场使所有手牌获得1研究');
  const l2 = put(s, 0, 'laigushi');
  E.FX.vanishCard(s, 0, l2.uid);
  assert(r.research === before + 1, '消失属于退场时，不再触发退场效果');
}

console.log('测试 4：椒丘条件免进阶、灼烧与检索');
{
  const s = makeGame();
  s.turn = 5; s.players[0].turnsTaken = 5; s.players[0].leaderHp = 20;
  s.players[0].deck.push(E.makeCard('welt_yang'));
  const foe = putEnemy(s, 'neutral_scout');
  const j = give(s, 0, 'jiaqiu');
  E.playCard(s, 0, j.uid);
  assert(foe.burn === 1, '入场对所有敌方角色施加1层灼烧');
  assert(s.players[0].leaderHp === 20, '满血时回复2点不超过上限');
  assert(E.evolveMode(E.CARD_DEFS.jiaqiu, s, 0, j) === 'free', '血量≥15时进阶免次数');
  s.players[0].evolveLeft = 0;
  E.evolve(s, 0, j.uid);
  const h = s.players[0].hand.find(x => x.defId === 'welt_yang');
  assert(!!h && h.costMod === -1, '进阶检索5费角色并减费1');
}

console.log('测试 5：貊泽退场召唤无退场版本');
{
  const s = makeGame();
  s.players[0].deck.push(E.makeCard('neutral_scout'));
  const m = put(s, 0, 'moye');
  // 貊泽写的是「退场效果」，被破坏才发动
  E.leaveField(s, 0, m, 'destroyed');
  const token = s.players[0].field.find(x => x.defId === 'moye_token');
  assert(!!token, '召唤天击暗卫·貊泽 token');
  assert(!E.CARD_DEFS.moye_token.onLeave, 'token 没有退场效果');
  assert(s.players[0].hand.length === 1, '退场抽一张牌');
}

console.log('测试 6：云上五骁话本抽牌并加buff');
{
  const s = makeGame();
  s.players[0].deck.push(E.makeCard('jingyuan'));
  const c = give(s, 0, 'cloudfive_tale');
  E.playCard(s, 0, c.uid);
  const jy = s.players[0].hand.find(x => x.defId === 'jingyuan');
  assert(!!jy && jy.attack === 4 && jy.health === 4, '抽到的云上五骁+1/+1');
}

console.log('测试 7：艺术的珍珠护盾/资本/进阶');
{
  const s = makeGame();
  s.players[0].capital = 3;
  s.players[0].evolveLeft = 0;
  const c = give(s, 0, 'art_pearl');
  E.playCard(s, 0, c.uid);
  assert(s.players[0].shield === 1, '获得1点护盾');
  assert(s.players[0].capital === 0, '消耗3资本');
  assert(s.players[0].evolveLeft === 1, '恢复一次进阶次数');
}

console.log('测试 8：职级提升抽法术并强化石心十人');
{
  const s = makeGame();
  s.players[0].deck.push(E.makeCard('chadwick_notes'));
  s.players[0].capital = 3;
  const sc = put(s, 0, 'scott');
  const c = give(s, 0, 'promotion');
  E.playCard(s, 0, c.uid);
  assert(s.players[0].hand.some(x => x.defId === 'chadwick_notes'), '抽取一张法术卡');
  assert(sc.attack === 4 && sc.health === 5, '石心十人额外+1/+1，共+2/+2');
  assert(s.players[0].capital === 2, '额外消耗1资本');
}

console.log('测试 9：斯科特退场链与具身机甲进阶');
{
  const s = makeGame();
  s.turn = 5; s.players[0].turnsTaken = 5; s.players[0].evolveLeft = 2;
  s.players[0].deck.push(E.makeCard('topaz'));
  const sc = put(s, 0, 'scott');
  E.CARD_DEFS.scott.onEnterFromHand(s, 0, sc);
  assert(s.players[0].hand.some(x => E.getDef(x).traits.includes('石心十人')), '入场抽石心十人');
  const cap = s.players[0].capital;
  // 斯科特写的是「退场效果」，被破坏才召唤幽灵斯科特
  E.leaveField(s, 0, sc, 'destroyed');
  const ghost = s.players[0].field.find(x => x.defId === 'ghost_scott');
  assert(!!ghost && s.players[0].capital === cap + 2, '幽灵斯科特入场获得2资本');
  E.evolve(s, 0, ghost.uid);
  const mech = s.players[0].field.find(x => x.defId === 'scott_mech');
  assert(!!mech && mech.evolved, '进阶召唤并自动进阶具身机甲');
}

console.log('测试 10：终末的拨动使用牌库底并交换预见区');
{
  const s = makeGame();
  const bottom = E.makeCard('little_wisdom');
  s.players[0].deck.push(E.makeCard('neutral_scout'), bottom);
  assert(E.FX.drawBottom(s, 0) === bottom, '从牌库底抽牌');
  const f1 = give(s, 0, 'script_page'); const f2 = give(s, 0, 'script_page');
  s.players[0].foresight.push(f1, f2);
  const h1 = s.players[0].hand[0], h2 = s.players[0].hand[1];
  const n = E.FX.swapHandForesight(s, 0, 2);
  assert(n === 2 && s.players[0].hand[0] === f1 && s.players[0].foresight[0] === h1, '预见区与手牌等量交换');
  const shift = E.makeCard('end_shift');
  E.FX.addToForesight(s, 0, shift, true);
  assert(s.players[0].foresight.indexOf(shift) >= 0, '终末的拨动可正常翻开');
}

console.log('测试 10b：终末的拨动——玩家自己挑预见区与手牌');
{
  const s = makeGame();
  s.players[0].interactive = true;
  s.players[0].deck.push(E.makeCard('little_wisdom'));
  const f1 = E.makeCard('script_page'), f2 = E.makeCard('script_page');
  s.players[0].foresight.push(f1, f2);
  const h1 = give(s, 0, 'neutral_scout');
  const h2 = give(s, 0, 'neutral_bullet');
  const h3 = give(s, 0, 'curio_owl');
  const shift = give(s, 0, 'end_shift');
  E.playCard(s, 0, shift.uid);
  assert(!!s.pendingForesightChoice, '弹出预见区选择');
  assert(s.pendingForesightChoice.count === 2 && s.pendingForesightChoice.min === 1,
    '最多选 2 张，至少 1 张');
  E.resolveForesightChoice(s, [f2.uid]);
  assert(!!s.pendingHandChoice && s.pendingHandChoice.count === 1,
    '接着要求选等量手牌');
  E.resolveHandChoice(s, [h3.uid]);
  assert(s.players[0].hand.indexOf(f2) >= 0 && s.players[0].foresight.indexOf(h3) >= 0,
    '按玩家指定的那两张完成交换');
  assert(s.players[0].hand.indexOf(h1) >= 0 && s.players[0].hand.indexOf(h2) >= 0,
    '没被选中的手牌原样保留');
  assert(s.players[0].foresight.indexOf(f1) >= 0, '没被选中的预见区牌原样保留');
}

console.log('测试 10c：翻开牌库底那张被盖回过的牌也得翻它本人');
{
  const s = makeGame();
  const bottom = E.makeCard('little_wisdom');
  bottom.returned = true;   // 之前盖回过
  s.players[0].deck.push(E.makeCard('neutral_scout'), bottom);
  E.FX.revealBottom(s, 0);
  assert(s.players[0].foresight.indexOf(bottom) >= 0, '牌库底那张仍然被翻开');
  assert(bottom.returned === false, '盖回标记被清掉');
}

console.log('测试 11：康士坦丝翻开/入场/进阶');
{
  const s = makeGame();
  const hand = give(s, 0, 'script_page');
  const con = E.makeCard('constance');
  E.FX.addToForesight(s, 0, con, true);
  assert(s.players[0].foresight.indexOf(hand) >= 0, '被翻开时1张手牌进入预见区');
  assert(s.players[0].hand.indexOf(hand) < 0, '被选手牌真的离开了手牌，不会两边同时存在');
  assert(s.players[0].hand.indexOf(con) >= 0, '随后本卡加入手牌');

  // 清掉上一张康士坦丝，让入场阶段只剩 h1/h2 两张候选
  s.players[0].hand.splice(s.players[0].hand.indexOf(con), 1);
  const con2 = give(s, 0, 'constance');
  // 用没有「被翻开时」效果的牌，避免它们把入场要抽的牌翻掉
  const h1 = give(s, 0, 'neutral_scout'); const h2 = give(s, 0, 'neutral_scout');
  s.players[0].deck.push(E.makeCard('neutral_scout'), E.makeCard('neutral_scout'));
  E.playCard(s, 0, con2.uid);
  assert(s.players[0].foresight.indexOf(h1) >= 0 && s.players[0].foresight.indexOf(h2) >= 0, '入场使两张手牌进入预见区');
  assert(s.players[0].hand.indexOf(h1) < 0 && s.players[0].hand.indexOf(h2) < 0,
    '入场选走的两张手牌也不再留在手牌里');
  assert(s.players[0].hand.length >= 2, '入场抽2张牌');

  const foe = putEnemy(s, 'neutral_scout');
  con2.canAttack = false;
  E.CARD_DEFS.constance.onAdvance(s, 0, con2, foe.uid);
  assert(s.players[1].field.indexOf(foe) < 0 && s.players[1].deck.indexOf(foe) >= 0, '进阶将敌方角色洗回牌库');
}

console.log('测试 11b：玩家交互时可以指定康士坦丝要移走的手牌');
{
  const s = makeGame();
  s.players[0].interactive = true;
  const a = give(s, 0, 'script_page');
  const b = give(s, 0, 'curio_good_cookie');
  const con = E.makeCard('constance');
  E.FX.addToForesight(s, 0, con, true);
  assert(!!s.pendingHandChoice, '被翻开时挂起手牌选择');
  assert(s.pendingHandChoice.count === 1 && s.pendingHandChoice.cards.length === 2,
    '给玩家两张候选，选其中一张');
  assert(s.players[0].hand.length === 2, '玩家确认前两张手牌都还在');
  E.resolveHandChoice(s, [b.uid]);
  assert(!s.pendingHandChoice, '确认后清除待选择');
  assert(s.players[0].foresight.indexOf(b) >= 0 && s.players[0].hand.indexOf(b) < 0,
    '玩家指定的牌进入预见区并离开手牌');
  assert(s.players[0].hand.indexOf(a) >= 0, '没选的那张留在手牌');
  assert(s.players[0].hand.indexOf(con) >= 0, '康士坦丝随后加入手牌');

  const s2 = makeGame();
  s2.players[0].interactive = true;
  const h1 = give(s2, 0, 'neutral_scout');
  const h2 = give(s2, 0, 'curio_good_cookie');
  const h3 = give(s2, 0, 'neutral_scout');
  const con2 = give(s2, 0, 'constance');
  s2.players[0].deck.push(E.makeCard('neutral_scout'), E.makeCard('neutral_scout'));
  const handBefore = s2.players[0].hand.length;
  E.playCard(s2, 0, con2.uid);
  assert(!!s2.pendingHandChoice && s2.pendingHandChoice.count === 2,
    '入场时挂起「选两张手牌」');
  assert(s2.players[0].field.some(c => c.defId === 'constance'), '康士坦丝已进场');
  E.resolveHandChoice(s2, [h1.uid, h3.uid]);
  assert(s2.players[0].foresight.indexOf(h1) >= 0 && s2.players[0].foresight.indexOf(h3) >= 0,
    '玩家指定的两张进入预见区');
  assert(s2.players[0].hand.indexOf(h1) < 0 && s2.players[0].hand.indexOf(h3) < 0 &&
    s2.players[0].hand.indexOf(h2) >= 0, '只移走被选中的牌，未选中的留在手牌');
  assert(s2.players[0].hand.length === handBefore - 1 - 2 + 2, '入场抽 2 张，数量正确');
}

console.log('测试 12：999卡带变形银狼');
{
  const s = makeGame();
  const possibility = E.makeCard('constance');
  s.players[0].deck.push(possibility);
  const tape = makeTape(s);
  E.FX.addToForesight(s, 0, tape, true);
  assert(s.players[0].hand.indexOf(possibility) >= 0, '被翻开时抽一张可能性');
  const wolf = give(s, 0, 'silver_wolf');
  const uid = wolf.uid;
  const played = give(s, 0, 'tape_999');
  E.playCard(s, 0, played.uid, uid);
  assert(wolf.defId === 'silver_wolf_999' && wolf.uid === uid, '保留uid变为银狼·lv999');
  assert(wolf.costMod === -3, '费用-3');
}
function makeTape(s) { return E.makeCard('tape_999'); }

console.log('测试 13：合金帕姆王回合开始效果');
{
  const s = makeGame();
  const friend = put(s, 0, 'himeko');
  const foe = putEnemy(s, 'neutral_scout');
  const ally = put(s, 1, 'himeko');
  const p = put(s, 0, 'pammy_king');
  const fuel = s.players[0].fuel;
  E.CARD_DEFS.pammy_king.onTurnStart(s, 0, p);
  assert(foe.health === 18, '非无名客敌方角色受到2点');
  assert(ally.health === 3 && friend.health === 3, '无名客与己方角色不受影响');
  assert(s.players[0].fuel === fuel + 2, '获得2开拓燃料');
}

console.log('测试 14：拓星者呼唤减费与拓星者攻击');
{
  const s = makeGame();
  s.turn = 5; s.players[0].turnsTaken = 5; s.players[0].evolveLeft = 2; s.players[0].evolveEnabled = true;
  s.players[0].deck.push(E.makeCard('himeko'));
  const call = give(s, 0, 'pioneer_call');
  assert(E.effectiveCost(call, 0) === 4, '无姬子·启行时4费');
  const h = put(s, 0, 'himeko_departure');
  assert(E.effectiveCost(call, 0) === 2, '姬子·启行在场时费用-2');
  h.evolved = true;
  assert(E.effectiveCost(call, 0) === 0, '姬子·启行进阶时费用-4');
  E.playCard(s, 0, call.uid);
  const pioneer = s.players[0].field.find(x => x.defId === 'pioneer');
  assert(!!pioneer && E.CARD_DEFS.pioneer.effectProof, '召唤无法被效果破坏的拓星者');
  assert(s.players[0].hand.some(x => E.getDef(x).traits.includes('无名客')), '抽取一张无名客');
  const a = putEnemy(s, 'neutral_scout'); const b = putEnemy(s, 'neutral_scout'); const c = putEnemy(s, 'neutral_scout');
  pioneer.canAttack = true;
  const left = s.players[0].evolveLeft;
  E.attack(s, 0, pioneer.uid, b.uid);
  assert(a.health === 19 && b.health < 20 && c.health === 19, '目标及相邻角色受到1点额外伤害');
  assert(s.players[0].evolveLeft === left + 1, '攻击回复一次进阶次数');
}

console.log('测试 15：复现奇迹从击败记录召唤');
{
  const s = makeGame();
  s.players[0].memory = 4;
  s.players[0].defeated.push({ defId: 'topaz', owner: 0, cost: 4 });
  s.players[1].defeated.push({ defId: 'mimi', owner: 1, cost: 4 });
  s.players[1].defeated.push({ defId: 'night_moon', owner: 1, cost: 10 });
  const c = give(s, 0, 'repeat_miracle');
  E.playCard(s, 0, c.uid);
  const summoned = s.players[0].field.filter(x => x.defId === 'topaz' || x.defId === 'mimi');
  assert(summoned.length === 1, '随机召唤一个费用≤4的已击败角色（含敌方）');
  assert(s.players[0].memory === 0, '消耗4忆质');
}

console.log('测试 16：忆庭之镜与迷迷');
{
  const s = makeGame();
  s.players[0].deck.push(E.makeCard('night_moon'));
  const mirror = give(s, 0, 'memory_mirror');
  E.playCard(s, 0, mirror.uid);
  assert(s.players[0].memory === 4, '入场累积4忆质');
  // 忆庭之镜写的是「退场效果」，被破坏才检索
  E.leaveField(s, 0, mirror, 'destroyed');
  assert(s.players[0].hand.some(x => E.getDef(x).traits.includes('无漏净子')), '退场将一张无漏净子加入手牌');

  const foe = putEnemy(s, 'neutral_scout');
  const mm = give(s, 0, 'mimi');
  assert(E.canPlay(s, 0, mm.uid), '迷迷作为角色牌可以正常从手牌打出');
  E.playCard(s, 0, mm.uid);
  assert(s.players[0].field.indexOf(mm) >= 0, '迷迷打出后进入场上');
  mm.canAttack = true;
  const mem = s.players[0].memory;
  E.attack(s, 0, mm.uid, foe.uid);
  assert(s.players[0].memory === mem + 2, '迷迷攻击累积2忆质');
  assert(foe.health === 16, '攻击时对目标额外造成2点（含战斗伤害共4点）');

  const ally = put(s, 0, 'himeko');
  ally.canAttack = false;
  s.turn = 5; s.players[0].turnsTaken = 5; s.players[0].evolveLeft = 2; s.players[0].evolvedThisTurn = false;
  E.evolve(s, 0, mm.uid, ally.uid);
  assert(ally.canAttack && ally.attack === 3 && ally.health === 4, '进阶使友方恢复攻击并+1/+1');
}

console.log('DLC1 测试全部通过');
