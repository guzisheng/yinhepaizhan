/**
 * 生成器物 / 奇物卡的图标（纯矢量 SVG，零网络依赖）。
 *
 * 背景：沙箱出站网络受限，暂时无法从 StarRailRes 下载真实奇物图。
 * 这里先用代码画出 15 张主题明确的器物图标，保证每张器物卡都有专属图面。
 * 网络恢复后运行 `node fetch-curio-art.js` 即可换成游戏真图（会覆盖这里的 svg 索引）。
 *
 * 用法：node gen-object-art.js
 */
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, 'art');
if (!fs.existsSync(OUT)) fs.mkdirSync(OUT);

// 每个器物卡对应的中心图形（SVG 片段）。坐标以 128x128 viewBox 计。
const SHAPES = {
  // 银河大乐透：彩票 + 星星
  curio_galactic_lottery: `
    <g transform="rotate(-8 64 64)">
      <rect x="30" y="38" width="68" height="52" rx="6" fill="#f3e6b8" stroke="#c9962f" stroke-width="3"/>
      <line x1="36" y1="50" x2="92" y2="50" stroke="#c9962f" stroke-width="2"/>
      <text x="42" y="72" font-size="22" fill="#8a5a12" font-family="serif">7</text>
      <text x="62" y="72" font-size="22" fill="#8a5a12" font-family="serif">7</text>
      <text x="82" y="72" font-size="22" fill="#8a5a12" font-family="serif">7</text>
    </g>
    <path d="M96 22 l3 8 8 3 -8 3 -3 8 -3 -8 -8 -3 8 -3z" fill="#ffe9a8"/>`,

  // 闪耀的偏方三八面骰：d20
  curio_prism_dice: `
    <polygon points="64,20 100,42 100,86 64,108 28,86 28,42" fill="#5a3fa0" stroke="#d9b8ff" stroke-width="3"/>
    <polygon points="64,20 100,42 64,58 28,42" fill="#7a5cc0" stroke="#d9b8ff" stroke-width="1.5"/>
    <polygon points="28,42 64,58 64,108 28,86" fill="#4a2f8a" stroke="#d9b8ff" stroke-width="1.5"/>
    <polygon points="100,42 64,58 64,108 100,86" fill="#6a4cb0" stroke="#d9b8ff" stroke-width="1.5"/>
    <text x="58" y="86" font-size="26" fill="#ffe9a8" font-family="serif">20</text>`,

  // 万象无常骰：d6 带点数
  curio_dice_of_chaos: `
    <rect x="32" y="32" width="64" height="64" rx="12" fill="#2f6f8a" stroke="#9fe8ff" stroke-width="3" transform="rotate(6 64 64)"/>
    <g fill="#eafcff">
      <circle cx="48" cy="48" r="6"/><circle cx="80" cy="48" r="6"/>
      <circle cx="64" cy="64" r="6"/>
      <circle cx="48" cy="80" r="6"/><circle cx="80" cy="80" r="6"/>
    </g>`,

  // 永不停嘴的羊皮卷：卷轴
  curio_parchment: `
    <rect x="34" y="34" width="60" height="60" fill="#e8d9a8" stroke="#a6842f" stroke-width="2"/>
    <path d="M34 34 q-12 0 -12 12 v36 q0 12 12 12" fill="none" stroke="#a6842f" stroke-width="4"/>
    <path d="M94 34 q12 0 12 12 v36 q0 12 -12 12" fill="none" stroke="#a6842f" stroke-width="4"/>
    <g stroke="#8a6a2f" stroke-width="2">
      <line x1="44" y1="50" x2="84" y2="50"/><line x1="44" y1="62" x2="84" y2="62"/>
      <line x1="44" y1="74" x2="72" y2="74"/>
    </g>
    <text x="74" y="92" font-size="20" fill="#c0503a">"</text>`,

  // 时空棱镜：三棱镜 + 折射
  curio_prism: `
    <polygon points="64,26 96,92 32,92" fill="none" stroke="#bfe9ff" stroke-width="4"/>
    <line x1="14" y1="60" x2="50" y2="72" stroke="#ffffff" stroke-width="3"/>
    <line x1="78" y1="72" x2="116" y2="52" stroke="#ff7a7a" stroke-width="3"/>
    <line x1="78" y1="76" x2="116" y2="76" stroke="#7affa0" stroke-width="3"/>
    <line x1="78" y1="80" x2="116" y2="100" stroke="#7a9aff" stroke-width="3"/>`,

  // 换境桂冠：月桂环
  curio_crown: `
    <path d="M30 82 Q30 34 64 30 Q98 34 98 82" fill="none" stroke="#f2c94c" stroke-width="6"/>
    <g fill="#f2c94c">
      <ellipse cx="38" cy="60" rx="7" ry="12" transform="rotate(-30 38 60)"/>
      <ellipse cx="48" cy="44" rx="7" ry="12" transform="rotate(-15 48 44)"/>
      <ellipse cx="64" cy="38" rx="7" ry="12"/>
      <ellipse cx="80" cy="44" rx="7" ry="12" transform="rotate(15 80 44)"/>
      <ellipse cx="90" cy="60" rx="7" ry="12" transform="rotate(30 90 60)"/>
    </g>
    <path d="M46 88 h36 l-6 14 h-24z" fill="#c9962f"/>`,

  // 博士之袍：长袍
  curio_doctor_robe: `
    <path d="M52 28 l12 8 12 -8 12 22 -10 8 8 42 -44 0 8 -42 -10 -8z" fill="#3a2f6a" stroke="#c9b8ff" stroke-width="3"/>
    <path d="M56 38 l8 34 8 -34" fill="none" stroke="#e8dcff" stroke-width="3"/>
    <circle cx="64" cy="80" r="5" fill="#f2c94c"/>`,

  // 虚构机兵 / 真实机兵：机械兵
  _mech: `
    <rect x="38" y="40" width="52" height="46" rx="8" fill="#5a6a7a" stroke="#cfe6ff" stroke-width="3"/>
    <rect x="46" y="52" width="14" height="10" fill="#ff6a6a"/>
    <rect x="68" y="52" width="14" height="10" fill="#ff6a6a"/>
    <path d="M50 70 h28 v8 h-28z" fill="#2a3440"/>
    <path d="M56 86 v14 M72 86 v14" stroke="#cfe6ff" stroke-width="5"/>
    <path d="M30 50 l8 -6 M98 50 l-8 -6" stroke="#cfe6ff" stroke-width="4"/>`,

  // 好运饼干（替代图：食物）
  curio_good_cookie: `
    <circle cx="64" cy="64" r="38" fill="#e8b96a" stroke="#a4762f" stroke-width="4"/>
    <g fill="#7a4a2a">
      <circle cx="52" cy="54" r="5"/><circle cx="76" cy="56" r="5"/>
      <circle cx="60" cy="76" r="5"/><circle cx="78" cy="72" r="4"/>
    </g>
    <path d="M40 40 q24 -14 48 0" fill="none" stroke="#fff0c0" stroke-width="4" opacity="0.6"/>`,

  // 神启石镜：镜面
  curio_reveal_mirror: `
    <ellipse cx="64" cy="56" rx="30" ry="36" fill="#bfe9ff" stroke="#d9b8ff" stroke-width="4"/>
    <ellipse cx="64" cy="56" rx="22" ry="28" fill="#eaf8ff"/>
    <path d="M54 44 q10 -12 20 -4" fill="none" stroke="#ffffff" stroke-width="5" opacity="0.8"/>
    <path d="M58 92 h12 l4 18 h-20z" fill="#c9962f"/>`,

  // 丰裕滚石：宝石
  curio_bountiful_rock: `
    <polygon points="64,26 96,50 84,92 44,92 32,50" fill="#6ad0a8" stroke="#d8fff0" stroke-width="3"/>
    <polygon points="64,26 96,50 64,60 32,50" fill="#8ae8c4" stroke="#d8fff0" stroke-width="1.5"/>
    <polygon points="32,50 64,60 44,92" fill="#4ab890" stroke="#d8fff0" stroke-width="1.5"/>
    <polygon points="96,50 64,60 84,92" fill="#5ac8a0" stroke="#d8fff0" stroke-width="1.5"/>`,

  // 水上书：打开的书
  curio_water_book: `
    <path d="M18 46 q24 -12 46 4 q22 -16 46 -4 v50 q-24 -12 -46 4 q-22 -16 -46 -4z"
          fill="#e8e2d0" stroke="#8a9aa8" stroke-width="3"/>
    <line x1="64" y1="50" x2="64" y2="100" stroke="#8a9aa8" stroke-width="3"/>
    <path d="M28 58 q14 -6 28 2 M28 70 q14 -6 28 2 M72 60 q14 -8 28 -2 M72 72 q14 -8 28 -2"
          fill="none" stroke="#9aa8b8" stroke-width="2"/>
    <path d="M36 92 q28 -10 56 0" fill="none" stroke="#5aa8d8" stroke-width="3"/>`,

  // 绑架机器人：机械爪
  curio_kidnap_bot: `
    <rect x="44" y="26" width="40" height="30" rx="6" fill="#6a7a8a" stroke="#cfe6ff" stroke-width="3"/>
    <circle cx="56" cy="40" r="4" fill="#ff6a6a"/><circle cx="72" cy="40" r="4" fill="#ff6a6a"/>
    <path d="M64 56 v18 M40 74 q24 14 48 0" fill="none" stroke="#cfe6ff" stroke-width="4"/>
    <path d="M36 74 l-8 16 10 -4 M92 74 l8 16 -10 -4" fill="#9fb8c8" stroke="#cfe6ff" stroke-width="2"/>`,

  // 不眠鸱鸮：鸮首
  curio_owl: `
    <path d="M32 52 q0 -30 32 -30 q32 0 32 30 v26 q0 24 -32 32 q-32 -8 -32 -32z"
          fill="#8a6a4a" stroke="#e8d0a8" stroke-width="3"/>
    <path d="M36 48 l12 -16 8 18 M92 48 l-12 -16 -8 18" fill="#a8845a"/>
    <circle cx="50" cy="60" r="12" fill="#f2e8c0" stroke="#6a4a2a" stroke-width="2"/>
    <circle cx="78" cy="60" r="12" fill="#f2e8c0" stroke="#6a4a2a" stroke-width="2"/>
    <circle cx="50" cy="60" r="5" fill="#202020"/><circle cx="78" cy="60" r="5" fill="#202020"/>
    <path d="M60 76 l4 8 4 -8z" fill="#f2c94c"/>`
};
SHAPES.curio_fake_mech = SHAPES._mech;
SHAPES.curio_true_mech = SHAPES._mech.replace(/fill="#5a6a7a"/, 'fill="#7a5a3a"').replace(/#ff6a6a/g, '#ffe06a');

function makeSvg(inner) {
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

let n = 0;
for (const [id, inner] of Object.entries(SHAPES)) {
  if (id.startsWith('_')) continue;
  fs.writeFileSync(path.join(OUT, id + '.svg'), makeSvg(inner), 'utf8');
  n++;
}
console.log('已生成 ' + n + ' 张器物图标到 art/（SVG）');
