/**
 * 用现有官方头像 PNG 合成新卡卡图（输出 PNG 位图，不生成 SVG）。
 *
 * 本机无法下载新角色官方头像，所以优先复用已有的 StarRailRes 真头像 PNG：
 * 裁切 / 调色 / 轻微变形，得到彼此可区分的位图卡图。
 *
 * 用法：node gen-card-art-png.js
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = __dirname;
const ART = path.join(ROOT, 'art');
const OUT = path.join(ROOT, 'art');
const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';

// [输出 defId, 源 PNG, 归一化裁切 x/y/w/h, 染色, 染色强度, 额外 filter, 水平翻转]
const CONFIG = [
  ['shenjun', 'jingyuan.png', [0.18, 0.05, 0.64, 0.64], '#1fd8c8', 0.18, 'saturate(1.1) contrast(1.12)', false],
  ['long_night', 'night_moon.png', [0.25, 0.20, 0.50, 0.50], '#4a2a8a', 0.42, 'brightness(.82) saturate(.7)', false],
  ['mystery_of_night', 'night_moon.png', [0.15, 0.35, 0.70, 0.55], '#2a1550', 0.40, 'brightness(.8)', true],
  ['blade_relic', 'blade_thousand.png', [0.20, 0.10, 0.60, 0.60], '#b02020', 0.28, 'contrast(1.15)', false],
  ['phantom_bomb', 'silver_wolf_999.png', [0.20, 0.10, 0.60, 0.60], '#ff7a3a', 0.25, '', false],
  ['phantom_bean', 'silver_wolf_999.png', [0.30, 0.25, 0.45, 0.45], '#7ce0c0', 0.30, '', true],
  ['phantom_sword', 'silver_wolf_999.png', [0.15, 0.05, 0.70, 0.70], '#c04040', 0.25, 'contrast(1.1)', false],
  ['chadwick_notes', 'truth_doctor.png', [0.20, 0.15, 0.60, 0.60], '#8a6ce0', 0.20, '', false],
  ['redox_tangle', 'anaxa.png', [0.20, 0.15, 0.60, 0.60], '#c060d0', 0.25, '', false],
  ['laigushi', 'truth_doctor.png', [0.25, 0.05, 0.55, 0.55], '#7a5cc0', 0.30, '', true],
  // 椒丘 / 貊泽已通过 GitHub API 抓到官方 PNG，不再由本脚本合成
  ['moye_token', 'moye.png', [0.35, 0.20, 0.50, 0.50], '#2a9f9c', 0.30, 'brightness(.95)', false],
  ['cloudfive_tale', 'yanqing.png', [0.20, 0.10, 0.60, 0.60], '#2e9f9c', 0.22, '', false],
  ['art_pearl', 'pearl.png', [0.20, 0.15, 0.60, 0.60], '#ffd58a', 0.12, '', false],
  ['promotion', 'aventurine.png', [0.20, 0.10, 0.60, 0.60], '#d09a30', 0.28, '', false],
  ['scott', 'aventurine.png', [0.25, 0.15, 0.55, 0.55], '#6a4020', 0.40, '', true],
  ['ghost_scott', 'aventurine.png', [0.25, 0.15, 0.55, 0.55], '#7a8fd0', 0.45, 'grayscale(.7) brightness(1.1)', false],
  ['scott_mech', 'curio_true_mech.png', [0.10, 0.10, 0.80, 0.80], '#d09a30', 0.12, '', false],
  ['end_shift', 'kafka.png', [0.25, 0.10, 0.55, 0.55], '#8a2020', 0.35, '', false],
  ['constance', 'firefly.png', [0.25, 0.15, 0.55, 0.55], '#c02020', 0.35, '', false],
  ['tape_999', 'silver_wolf_999.png', [0.15, 0.30, 0.70, 0.50], '#e0a0ff', 0.22, '', false],
  ['pammy_king', 'himeko_departure.png', [0.25, 0.10, 0.55, 0.55], '#4a8ce0', 0.28, '', false],
  ['pioneer_call', 'trailblazer.png', [0.20, 0.10, 0.60, 0.60], '#3a78c8', 0.25, '', false],
  ['pioneer', 'trailblazer.png', [0.25, 0.20, 0.55, 0.55], '#56d9cb', 0.20, '', true],
  ['repeat_miracle', 'black_swan.png', [0.20, 0.15, 0.60, 0.60], '#a050c0', 0.30, '', false],
  ['memory_mirror', 'curio_reveal_mirror.png', [0.10, 0.10, 0.80, 0.80], '#c0a0ff', 0.12, '', false],
  ['mimi', 'xilian.png', [0.25, 0.15, 0.55, 0.55], '#d0a0ff', 0.28, '', false]
];

const sources = {};
for (const row of CONFIG) {
  const file = path.join(ART, row[1]);
  if (!fs.existsSync(file)) throw new Error('源图不存在: ' + row[1]);
  sources[row[1]] = 'data:image/png;base64,' + fs.readFileSync(file).toString('base64');
}

const jobs = CONFIG.map(row => ({
  id: row[0], src: sources[row[1]], crop: row[2], tint: row[3],
  alpha: row[4], filter: row[5], flip: row[6]
}));

const html = `<!doctype html><html><head><meta charset="utf-8"><title>WAIT</title></head><body>
<pre id="out"></pre><script>
var jobs = ${JSON.stringify(jobs)};
function render(job) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.onload = function () {
      var size = 128;
      var main = document.createElement('canvas');
      main.width = size; main.height = size;
      var ctx = main.getContext('2d');

      var bg = ctx.createLinearGradient(0, 0, size, size);
      bg.addColorStop(0, '#26354f');
      bg.addColorStop(1, '#070b14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, size, size);

      var tmp = document.createElement('canvas');
      tmp.width = size; tmp.height = size;
      var tc = tmp.getContext('2d');
      tc.save();
      if (job.flip) { tc.translate(size, 0); tc.scale(-1, 1); }
      tc.filter = job.filter || 'none';
      var c = job.crop;
      tc.drawImage(img, img.width * c[0], img.height * c[1],
        img.width * c[2], img.height * c[3], 0, 0, size, size);
      tc.restore();

      if (job.tint) {
        tc.globalCompositeOperation = 'source-atop';
        tc.globalAlpha = job.alpha;
        tc.fillStyle = job.tint;
        tc.fillRect(0, 0, size, size);
        tc.globalAlpha = 1;
        tc.globalCompositeOperation = 'source-over';
      }

      ctx.drawImage(tmp, 0, 0);

      var vignette = ctx.createRadialGradient(64, 56, 20, 64, 64, 82);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(0,0,0,.52)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, size, size);

      ctx.strokeStyle = 'rgba(180,210,255,.28)';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, size - 4, size - 4);

      resolve({ id: job.id, data: main.toDataURL('image/png') });
    };
    img.onerror = function () { reject(new Error('图片加载失败: ' + job.id)); };
    img.src = job.src;
  });
}
Promise.all(jobs.map(render)).then(function (rows) {
  document.title = 'DONE';
  document.getElementById('out').textContent = JSON.stringify(rows);
}).catch(function (e) { document.title = 'ERR ' + e.message; });
</script></body></html>`;

const page = path.join(ROOT, '_cardartpng.html');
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
if (title !== 'DONE') throw new Error('PNG 合成失败: ' + title);
const m = dom.match(/<pre id="out">([\s\S]*?)<\/pre>/);
if (!m) throw new Error('没有拿到合成结果');
const rows = JSON.parse(m[1]);
for (const row of rows) {
  const b64 = row.data.replace(/^data:[^;]+;base64,/, '');
  fs.writeFileSync(path.join(OUT, row.id + '.png'), Buffer.from(b64, 'base64'));
}
console.log('已写入 ' + rows.length + ' 张 PNG 位图卡图到 art/');
