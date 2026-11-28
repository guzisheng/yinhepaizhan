const E = require('./engine.js');
require('./cards.js');
require('./cards-neutral.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
const deckXZ = globalThis.XIANZHOU_DECK;
const deckScholar = globalThis.GALAXY_SCHOLAR_DECK;

function setup() {
  const s = E.createGame(deckXZ.slice(), deckScholar.slice(), { nameA: '仙舟', nameB: '学者', factionA: 'xianzhou' });
  E.beginGame(s, { shuffle: false });
  return s;
}
function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ok - ' + msg);
}
function give(s, p, id) { const c = E.makeCard(id); s.players[p].hand.push(c); return c; }
function energy(s, p, n) { s.players[p].energy = n; }

console.log('测试 1：阵营能力（角色入场获得协作）');
{
  const s = setup();
  const cr = give(s, 0, 'cloudrider');
  energy(s, 0, 10);
  const before = s.players[0].cooperation;
  E.playCard(s, 0, cr.uid);
  assert(s.players[0].cooperation === before + 1, '云骑军入场获得 1 协作');
}

console.log('测试 2：云骑军集结召唤2个');
{
  const s = setup();
  const spell = give(s, 0, 'cloudriders_assemble');
  energy(s, 0, 10);
  E.playCard(s, 0, spell.uid);
  assert(s.players[0].field.filter(c => c.defId === 'cloudrider').length === 2, '集结召唤2个云骑军');
  assert(s.players[0].cooperation >= 2, '2个云骑军入场各给1协作');
}

console.log('测试 3：云骑军协作≥5回血');
{
  const s = setup();
  const cr = E.makeCard('cloudrider');
  cr.canAttack = true;
  s.players[0].field.push(cr);
  s.players[0].cooperation = 5;
  s.players[0].leaderHp = 15;
  const enemy = E.makeCard('neutral_scout');
  s.players[1].field.push(enemy);
  E.attack(s, 0, cr.uid, enemy.uid);
  assert(s.players[0].leaderHp === 16, '协作≥5攻击回复牌手1点');
}

console.log('测试 4：彦卿进阶协作阈值');
{
  const s = setup();
  const y = E.makeCard('yanqing');
  s.players[0].field.push(y);
  s.players[0].cooperation = 10;
  s.players[0].evolveLeft = 2; s.players[0].evolveEnabled = true; s.turn = 5; s.players[0].turnsTaken = 5;
  E.evolve(s, 0, y.uid);
  const swords = s.players[0].hand.filter(c => c.defId === 'flying_sword').length;
  assert(swords === 2, '协作≥10进阶获得2张飞剑');
  assert(!y.keywords.includes('storm'), '协作10不足20不获得极速');
  const y2 = E.makeCard('yanqing');
  s.players[0].field.push(y2);
  s.players[0].cooperation = 20;
  s.players[0].evolveLeft = 2; s.players[0].evolvedThisTurn = false;
  E.evolve(s, 0, y2.uid);
  assert(y2.keywords.includes('storm'), '协作≥20进阶获得极速');
}

console.log('测试 5：景元进阶召唤神君并+x/+0');
{
  const s = setup();
  const j = E.makeCard('jingyuan');
  s.players[0].field.push(j);
  s.players[0].cooperation = 7;
  s.players[0].evolveLeft = 2; s.players[0].evolveEnabled = true; s.turn = 5; s.players[0].turnsTaken = 5;
  E.evolve(s, 0, j.uid);
  const sj = s.players[0].field.find(c => c.defId === 'shenjun');
  assert(!!sj, '进阶召唤神君');
  assert(sj.attack === 7, '神君攻击力=协作数7（神君入场也+1协作，但x取召唤前协作）');
}

console.log('测试 6：素裳协作叠加');
{
  const s = setup();
  const su = give(s, 0, 'sushang');
  energy(s, 0, 10);
  const before = s.players[0].cooperation;
  E.playCard(s, 0, su.uid);
  assert(s.players[0].cooperation === before + 2, '素裳入场：阵营1 + 打出效果1 = +2协作');
}

console.log('测试 7：飞霄无视守护与嗜血');
{
  const s = setup();
  const fh = E.makeCard('feihuang');
  fh.canAttack = true;
  s.players[0].leaderHp = 15;
  s.players[0].field.push(fh);
  const guard = E.makeCard('neutral_scout');
  guard.keywords.push('guard');
  s.players[1].field.push(guard);
  const hpBefore = s.players[0].leaderHp;
  E.attack(s, 0, fh.uid, guard.uid);
  assert(fh.ignoreGuard, '飞黄无视守护');
  assert(s.players[0].leaderHp === hpBefore + fh.attack, '嗜血：攻击回血');
}

console.log('测试 8：云璃不会被效果消失与受击反伤');
{
  const s = setup();
  const yl = E.makeCard('yunli');
  s.players[0].field.push(yl);
  assert(yl.effectProof, '云璃效果免疫');
  assert(!E.FX.destroy(s, 0, yl.uid), '效果破坏对云璃无效');
  s.active = 1;
  const atk = E.makeCard('neutral_scout');
  atk.canAttack = true;
  s.players[1].field.push(atk);
  const atkHpBefore = atk.health;
  E.attack(s, 1, atk.uid, yl.uid);
  // 云璃受击：onClash 反伤 2 点，再按云璃攻击力反击 1 点，共 3 点
  assert(atk.health === atkHpBefore - 3, '云璃受击反伤攻击者2点（另含1点战斗反击）');
}

console.log('测试 9：饮月丹恒云吟术额外生效');
{
  const s = setup();
  const dh = E.makeCard('dan_heng_imbibitor');
  s.players[0].field.push(dh);
  const enemy = E.makeCard('neutral_scout');
  enemy.health = 20; enemy.maxHealth = 20;
  s.players[1].field.push(enemy);
  const melody = give(s, 0, 'cloud_melody');
  energy(s, 0, 10);
  const before = enemy.health;
  E.playCard(s, 0, melody.uid, enemy.uid);
  assert(before - enemy.health === 6, '云吟术额外生效一次，造成6点（3×2）');
}

console.log('测试 10：镜流转魄额外打脸');
{
  const s = setup();
  const jl = E.makeCard('jingliu');
  jl.canAttack = true;
  jl.leaderBonusDamage = 2;
  s.players[0].field.push(jl);
  const hpBefore = s.players[1].leaderHp;
  E.attack(s, 0, jl.uid);
  assert(s.players[1].leaderHp === hpBefore - jl.attack - 2, '转魄：攻击牌手额外2点');
}

console.log('全部通过');
