/**
 * 用 headless Edge 截一张器物卡的信息画面，验证 SVG 卡图能正常显示。
 * 用法：node shot-object.js curio_galactic_lottery
 */
const { execFileSync } = require('child_process');
const path = require('path');
const card = process.argv[2] || 'curio_galactic_lottery';
const url = 'file:///' + path.join(__dirname, 'index.html').replace(/\\/g, '/') +
  '?demo=info&card=' + card;
const shot = path.join(__dirname, 'shots', 'object-' + card + '.png');
try {
  execFileSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', [
    '--headless=new', '--disable-gpu', '--hide-scrollbars',
    '--window-size=1400,900', '--virtual-time-budget=6000',
    '--screenshot=' + shot, url
  ], { encoding: 'utf8', maxBuffer: 20e6, timeout: 60000 });
  console.log('截图:', shot);
} catch (e) {
  console.log('截图失败:', e.message.slice(0, 200));
}
