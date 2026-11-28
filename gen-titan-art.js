/**
 * 生成翁法罗斯英雄纪里没有官方立绘的卡图（PNG 位图）。
 *
 * 只留原创卡与召唤物棋子：王火铸棋 / 游鱼之乐 / 清风伴曳石 / 王棋 /
 * 绯红之酿 / 未送达的神谕 / 「纷争」·天谴之矛。
 * 有官方角色的卡（阿格莱雅、赛飞儿、遐蝶、风堇、丹恒·腾荒、银狼LV.999、
 * 卡厄斯兰那…）一律用 StarRailRes 的 `icon/character/{id}.png` 头像，
 * 不再画矢量图 —— 所以它们**不要**加回 SHAPES，否则重跑脚本会用矢量图覆盖头像。
 *
 * 用法：node gen-titan-art.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const OUT = path.join(ROOT, 'art');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

// 每个图形以 128x128 坐标绘制，最后统一放大到 256x256 输出
const SHAPES = {
  // 王火铸棋：燃烧的棋子，火焰从背后卷上来
  titan_fire_chess: `
    <g opacity="0.95">
      <path d="M64 14 q20 22 9 38 q-5 8 -13 5 q-9 -4 -6 -16 q-14 12 -9 28 q6 18 24 18
               q20 0 24 -20 q4 -20 -7 -33 q-11 -13 -22 -20z" fill="#ff6a2a"/>
      <path d="M63 40 q9 13 3 21 q-5 7 -11 2 q-6 -5 -1 -13 q4 -5 9 -10z" fill="#ffd24a"/>
      <path d="M50 60 q-6 10 -1 18" fill="none" stroke="#ffb04a" stroke-width="2" opacity=".8"/>
      <path d="M80 58 q7 12 1 20" fill="none" stroke="#ffb04a" stroke-width="2" opacity=".8"/>
    </g>
    <g>
      <ellipse cx="64" cy="108" rx="26" ry="6" fill="#00000055"/>
      <path d="M42 102 h44 l-5 -9 h-34z" fill="#c9962f"/>
      <path d="M47 93 h34 l-4 -30 h-26z" fill="#e8c86a"/>
      <circle cx="64" cy="56" r="11" fill="#f7e6a8"/>
      <path d="M53 49 l6 -11 5 7 6 -7 6 11z" fill="#ffe98a" stroke="#c9962f" stroke-width="2"/>
      <path d="M47 93 h34" stroke="#a87a22" stroke-width="2"/>
      <path d="M57 63 h14" stroke="#c9962f" stroke-width="2"/>
    </g>`,

  // 游鱼之乐：一尾鱼跃出水纹
  titan_joy_of_fish: `
    <g>
      <ellipse cx="62" cy="63" rx="26" ry="15" fill="#7ce0e8" stroke="#d8fbff" stroke-width="2"/>
      <path d="M88 63 l18 -13 v26z" fill="#5ac8d8" stroke="#d8fbff" stroke-width="2"/>
      <path d="M50 50 q10 -9 21 -1" fill="none" stroke="#d8fbff" stroke-width="2.5"/>
      <path d="M54 74 q9 6 18 1" fill="none" stroke="#9fe8f0" stroke-width="2"/>
      <circle cx="46" cy="59" r="3.4" fill="#1b2a38"/>
      <circle cx="45" cy="58" r="1.1" fill="#ffffff"/>
      <path d="M60 55 q8 -6 16 0" fill="none" stroke="#2a7a8a" stroke-width="1.5" opacity=".6"/>
    </g>
    <g fill="none" stroke="#8fe8ff">
      <ellipse cx="64" cy="90" rx="30" ry="5.5" opacity=".65" stroke-width="1.8"/>
      <ellipse cx="64" cy="99" rx="42" ry="7" opacity=".35" stroke-width="1.4"/>
      <ellipse cx="64" cy="28" rx="14" ry="3" opacity=".25" stroke-width="1.2"/>
    </g>`,

  // 清风伴曳石：风带拖着石头
  titan_clear_wind: `
    <g>
      <polygon points="64,42 88,58 79,88 49,88 40,58" fill="#8fa2b2" stroke="#e4eef8" stroke-width="2"/>
      <polygon points="64,42 88,58 64,66 40,58" fill="#aebecb" stroke="#e4eef8" stroke-width="1.2"/>
      <polygon points="40,58 64,66 49,88" fill="#76889a" stroke="#e4eef8" stroke-width="1.2"/>
      <polygon points="88,58 64,66 79,88" fill="#9aacbb" stroke="#e4eef8" stroke-width="1.2"/>
    </g>
    <g fill="none" stroke="#bfe8ff" stroke-linecap="round">
      <path d="M18 44 q16 -12 30 -3 q-13 3 -17 12" stroke-width="3" opacity=".8"/>
      <path d="M16 62 q20 -10 33 1" stroke-width="2.6" opacity=".6"/>
      <path d="M22 82 q18 -8 30 1" stroke-width="2.2" opacity=".45"/>
      <path d="M96 40 q10 3 12 12" stroke-width="2.2" opacity=".5"/>
      <path d="M100 76 q9 -3 10 -11" stroke-width="1.8" opacity=".35"/>
    </g>`,

  // 王棋：干净的棋子本体，不带火
  wang_qi: `
    <g>
      <ellipse cx="64" cy="108" rx="28" ry="6" fill="#00000055"/>
      <path d="M40 102 h48 l-6 -10 h-36z" fill="#b9d8e8"/>
      <path d="M46 92 h36 l-4 -32 h-28z" fill="#e6f4ff"/>
      <circle cx="64" cy="54" r="12" fill="#f4fbff"/>
      <path d="M52 47 l6 -12 6 8 6 -8 6 12z" fill="#ffffff" stroke="#8fc4dc" stroke-width="2"/>
      <path d="M46 92 h36" stroke="#7aa8c0" stroke-width="2"/>
      <path d="M57 62 h14" stroke="#8fc4dc" stroke-width="2"/>
      <path d="M50 74 h28" stroke="#cde8f6" stroke-width="6" opacity=".7"/>
    </g>`,

  // 绯红之酿：暗红药瓶
  neutral_crimson_brew: `
    <g>
      <path d="M56 30 h16 v14 q16 8 16 26 q0 26 -24 26 q-24 0 -24 -26 q0 -18 16 -26z"
            fill="#8a1f2a" stroke="#ff8a9a" stroke-width="2"/>
      <rect x="54" y="24" width="20" height="8" rx="3" fill="#d8b46a" stroke="#f0d894" stroke-width="1.2"/>
      <ellipse cx="64" cy="84" rx="15" ry="11" fill="#c0303f" opacity=".75"/>
      <path d="M50 72 q14 -7 28 0" fill="none" stroke="#ffd0d8" stroke-width="2" opacity=".55"/>
      <path d="M58 44 q-10 10 -10 24" fill="none" stroke="#ffb0bc" stroke-width="2" opacity=".45"/>
      <circle cx="72" cy="66" r="2" fill="#ffd8de" opacity=".8"/>
    </g>`,

  // 未送达的神谕：卷轴 + 蜡封
  neutral_undelivered_oracle: `
    <g>
      <path d="M36 40 h56 v54 h-56z" fill="#efe3c8" stroke="#b09a6a" stroke-width="2"/>
      <path d="M36 40 q-9 0 -9 9 v36 q0 9 9 9" fill="none" stroke="#b09a6a" stroke-width="3"/>
      <path d="M92 40 q9 0 9 9 v36 q0 9 -9 9" fill="none" stroke="#b09a6a" stroke-width="3"/>
      <path d="M46 54 h36 M46 64 h36 M46 74 h22" stroke="#a89060" stroke-width="2"/>
      <circle cx="78" cy="80" r="9" fill="#b03040" stroke="#ff8a9a" stroke-width="1.5"/>
      <path d="M78 74 v12 M72 80 h12" stroke="#ffc0c8" stroke-width="1.4" opacity=".55"/>
    </g>`,

  // 「纷争」·天谴之矛：斜插的长矛（叶形矛头 + 金箍 + 红缨）与光
  neutral_spear_of_strife: `
    <g transform="rotate(-30 64 64)">
      <path d="M61 56 h6 v56 h-6z" fill="#8a6b3c" stroke="#c9a24a" stroke-width="1.2"/>
      <path d="M64 58 v54" stroke="#f0d894" stroke-width="1" opacity=".45"/>
      <path d="M64 6 L76 40 L64 56 L52 40 Z" fill="#dfe9f4" stroke="#ffffff" stroke-width="1.9"/>
      <path d="M64 6 L76 40 L64 44 L52 40 Z" fill="#f6fbff" opacity=".9"/>
      <path d="M64 9 v43" stroke="#9fb0c2" stroke-width="1.7"/>
      <path d="M56 54 h16 v6 h-16z" fill="#c9a24a" stroke="#f0d894" stroke-width="1.2"/>
      <path d="M50 60 h28 v3 h-28z" fill="#e0bb63" stroke="#f0d894" stroke-width="1"/>
      <path d="M65 64 q6 11 2 19" stroke="#c8503f" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <path d="M60 64 q-4 10 -1 16" stroke="#a83f31" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </g>
    <g stroke="#ffd76a" stroke-linecap="round" fill="none">
      <path d="M26 34 l-9 -9" stroke-width="2.6" opacity=".8"/>
      <path d="M102 34 l9 -9" stroke-width="2.6" opacity=".8"/>
      <path d="M64 6 v-4" stroke-width="2.4" opacity=".6"/>
      <path d="M20 64 h-8" stroke-width="2" opacity=".45"/>
      <path d="M108 64 h8" stroke-width="2" opacity=".45"/>
    </g>`,

};

function wrap(inner) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
<defs>
<radialGradient id="bg" cx="50%" cy="38%" r="70%">
<stop offset="0%" stop-color="#26354f"/><stop offset="100%" stop-color="#0a1020"/>
</radialGradient>
</defs>
<rect width="128" height="128" fill="url(#bg)"/>
<circle cx="64" cy="64" r="54" fill="none" stroke="#ffffff18" stroke-width="2"/>
${inner}
</svg>`;
}

const jobs = Object.entries(SHAPES).map(function ([id, inner]) {
  return { id: id, svg: wrap(inner) };
});

const html = `<!doctype html><html><head><meta charset="utf-8"><title>WAIT</title></head><body>
<pre id="out"></pre><script>
var jobs = ${JSON.stringify(jobs)};
function render(job) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.onload = function () {
      var main = document.createElement('canvas');
      main.width = 256; main.height = 256;
      var ctx = main.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, 256, 256);
      resolve({ id: job.id, data: main.toDataURL('image/png') });
    };
    img.onerror = function () { reject(new Error('render fail: ' + job.id)); };
    img.src = 'data:image/svg+xml;base64,' + btoa(job.svg);
  });
}
Promise.all(jobs.map(render)).then(function (rows) {
  document.title = 'DONE';
  document.getElementById('out').textContent = JSON.stringify(rows);
}).catch(function (e) { document.title = 'ERR ' + e.message; });
</script></body></html>`;

const page = path.join(ROOT, '_titanart.html');
fs.writeFileSync(page, html);
let dom;
try {
  dom = execFileSync(EDGE, [
    '--headless=new', '--disable-gpu', '--virtual-time-budget=30000',
    '--dump-dom', 'file:///' + page.replace(/\\/g, '/')
  ], { encoding: 'utf8', maxBuffer: 80 * 1024 * 1024, timeout: 120000 });
} finally {
  if (fs.existsSync(page)) fs.unlinkSync(page);
}
const title = (dom.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
if (title !== 'DONE') throw new Error('卡图合成失败: ' + title);
const m = dom.match(/<pre id="out">([\s\S]*?)<\/pre>/);
if (!m) throw new Error('没有拿到合成结果');
const rows = JSON.parse(m[1]);
rows.forEach(function (row) {
  const b64 = row.data.replace(/^data:[^;]+;base64,/, '');
  fs.writeFileSync(path.join(OUT, row.id + '.png'), Buffer.from(b64, 'base64'));
});
console.log('已写入 ' + rows.length + ' 张泰坦卡图到 art/');
