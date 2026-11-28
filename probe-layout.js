// 临时探针：把 index.html 复制成 _probe.html，注入测量脚本，用 Edge headless dump-dom 读结果
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const measure = `
<script>
function probe() {
  try {
    const out = [];
    const hw = document.querySelector('.handwrap');
    if (hw) {
      const r = hw.getBoundingClientRect();
      out.push('handwrap top=' + r.top.toFixed(0) + ' bottom=' + r.bottom.toFixed(0) + ' h=' + r.height.toFixed(0));
    }
    const bottom = document.querySelector('.handzone');
    if (bottom) {
      const r = bottom.getBoundingClientRect();
      out.push('bottombar top=' + r.top.toFixed(0) + ' bottom=' + r.bottom.toFixed(0));
    }
    const cards = [...document.querySelectorAll('.handwrap .card')];
    if (cards.length) {
      const c = cards[0].getBoundingClientRect();
      out.push('card top=' + c.top.toFixed(0) + ' bottom=' + c.bottom.toFixed(0) + ' h=' + c.height.toFixed(0));
      out.push('vh=' + window.innerHeight + ' vw=' + window.innerWidth);
    }
    out.push('scrollH=' + document.documentElement.scrollHeight + ' bodyH=' + document.body.getBoundingClientRect().height.toFixed(0));
    const lane = document.querySelector('#allyLane');
    if (lane) {
      const r = lane.getBoundingClientRect();
      out.push('lane top=' + r.top.toFixed(0) + ' bottom=' + r.bottom.toFixed(0));
    }
    document.title = 'PROBE::' + out.join(' | ');
  } catch (err) { document.title = 'PROBE::ERR ' + err.message; }
}
window.addEventListener('load', function () {
  setTimeout(probe, 600);
});
</script>
`;

fs.writeFileSync(path.join(__dirname, '_probe.html'), src.replace('</body>', measure + '</body>'), 'utf8');
console.log('wrote _probe.html');
