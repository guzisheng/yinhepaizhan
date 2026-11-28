// 审计：找出「被别的卡效果生成」的卡（应当是衍生牌）
// 判据：某张卡的名字出现在别的卡的 text 的「」里，说明它是被效果生成/加入手牌的
const E = require('./engine.js');
require('./cards.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
require('./cards-starhunter.js');
require('./cards-neutral.js');

const defs = Object.values(E.CARD_DEFS);
const decks = {
  scholar: globalThis.GALAXY_SCHOLAR_DECK,
  train: globalThis.STAR_TRAIN_DECK,
  xianzhou: globalThis.XIANZHOU_DECK,
  memoria: globalThis.MEMORIA_DECK,
  ipc: globalThis.IPC_DECK,
  starhunter: globalThis.STARHUNTER_DECK
};

const inAnyDeck = new Set();
for (const k in decks) for (const id of decks[k] || []) inAnyDeck.add(id);

// 「X」里出现的名字 → 被效果生成
const generated = new Set();
for (const d of defs) {
  const t = d.text || '';
  const re = /「([^」]+)」/g;
  let m;
  while ((m = re.exec(t))) {
    const nm = m[1];
    const hit = defs.find(x => x.name === nm);
    if (hit) generated.add(hit.id);
  }
}

const rows = [];
for (const d of defs) {
  const isTok = E.isToken(d);
  const suspect = generated.has(d.id) || !inAnyDeck.has(d.id);
  if (suspect && !isTok) rows.push('未标衍生: ' + d.no + ' ' + d.name + ' (' + d.id + ') 被效果生成=' + generated.has(d.id) + ' 在牌组=' + inAnyDeck.has(d.id));
  if (isTok && inAnyDeck.has(d.id)) rows.push('衍生牌却在牌组里: ' + d.name + ' (' + d.id + ')');
  if (isTok && !generated.has(d.id)) rows.push('标了衍生但没人生成它: ' + d.name + ' (' + d.id + ') 在牌组=' + inAnyDeck.has(d.id));
}
console.log(rows.length ? rows.join('\n') : '没有可疑项');
console.log('---');
console.log('总卡数', defs.length, '可构筑', defs.filter(d => !E.isToken(d)).length, '衍生', defs.filter(d => E.isToken(d)).length);
for (const k in decks) {
  const v = E.validateDeck(decks[k]);
  console.log(k, (decks[k] || []).length, v.ok ? 'ok' : v.problems.join(' / '));
}
