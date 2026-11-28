// 重建六个默认牌组：每个职业 12 种职业牌 ×2 + 8 种中立牌 ×2 = 40 张
// 衍生牌（无编号）一律不进牌组
const fs = require('fs');
const E = require('./engine.js');
require('./cards.js');
require('./cards-train.js');
require('./cards-xianzhou.js');
require('./cards-memoria.js');
require('./cards-ipc.js');
require('./cards-starhunter.js');
require('./cards-neutral.js');

const NEUTRAL_PICK = [
  'neutral_scout', 'neutral_bullet', 'curio_good_cookie', 'curio_prism_dice',
  'curio_reveal_mirror', 'curio_dice_of_chaos', 'curio_doctor_robe', 'curio_prism'
];

const FILES = {
  'cards.js': 'GALAXY_SCHOLAR_DECK',
  'cards-train.js': 'STAR_TRAIN_DECK',
  'cards-xianzhou.js': 'XIANZHOU_DECK',
  'cards-memoria.js': 'MEMORIA_DECK',
  'cards-ipc.js': 'IPC_DECK',
  'cards-starhunter.js': 'STARHUNTER_DECK'
};

function deckFor(faction) {
  const classCards = Object.values(E.CARD_DEFS)
    .filter(c => c.faction === faction && !E.isToken(c))
    .sort((a, b) => (a.cost || 0) - (b.cost || 0));
  if (classCards.length !== 12) throw new Error(faction + ' 职业牌不是 12 种: ' + classCards.length);

  const ids = [];
  for (const c of classCards) ids.push(c.id, c.id);
  for (const id of NEUTRAL_PICK) ids.push(id, id);
  return ids;
}

function format(ids) {
  const lines = [];
  for (let i = 0; i < ids.length; i += 3) {
    const chunk = ids.slice(i, i + 3).map(id => "'" + id + "'").join(', ');
    lines.push("    " + chunk + (i + 3 < ids.length ? ',' : ''));
  }
  return lines.join('\n');
}

for (const file in FILES) {
  const name = FILES[file];
  const faction = file === 'cards.js' ? 'scholar'
    : file === 'cards-train.js' ? 'star_train'
      : file === 'cards-xianzhou.js' ? 'xianzhou'
        : file === 'cards-memoria.js' ? 'memoria'
          : file === 'cards-ipc.js' ? 'ipc' : 'starhunter';
  const ids = deckFor(faction);
  if (ids.length !== 40) throw new Error(name + ' 不是 40 张: ' + ids.length);

  const src = fs.readFileSync(file, 'utf8');
  const re = new RegExp('(const ' + name + ' = \\[\\r?\\n)([\\s\\S]*?)(\\r?\\n  \\];)');
  if (!re.test(src)) throw new Error('找不到 ' + name + ' 数组');
  const out = src.replace(re, (m, a, body, c) => a + format(ids) + c);
  fs.writeFileSync(file, out);
  console.log(name, ids.length, '张 →', file);
}
