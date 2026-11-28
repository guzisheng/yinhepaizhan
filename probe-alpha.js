/**
 * 诊断卡图：解 PNG 像素，输出不透明区域的边界框和垂直分布。
 * 用法：node probe-alpha.js art/xxx.png [art/yyy.png ...]
 */
const fs = require('fs');
const zlib = require('zlib');

function decode(file) {
  const buf = fs.readFileSync(file);
  let off = 8, w = 0, h = 0, bit = 0, color = 0;
  const idat = [];
  while (off < buf.length) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    const data = buf.slice(off + 8, off + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4);
      bit = data[8]; color = data[9];
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (bit !== 8 || (color !== 6 && color !== 2)) {
    throw new Error('只支持 8bit RGB/RGBA，实际 bit=' + bit + ' color=' + color);
  }
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const bpp = color === 6 ? 4 : 3;
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  let pos = 0;
  for (let y = 0; y < h; y++) {
    const filter = raw[pos++];
    const line = raw.slice(pos, pos + stride); pos += stride;
    const cur = out.slice(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.slice((y - 1) * stride, y * stride) : null;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0;
      const b = prev ? prev[i] : 0;
      const c = (prev && i >= bpp) ? prev[i - bpp] : 0;
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      cur[i] = v & 0xff;
    }
  }
  return { w: w, h: h, bpp: bpp, data: out };
}

for (const file of process.argv.slice(2)) {
  try {
    const { w, h, bpp, data } = decode(file);
    let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1, opaque = 0;
    const rows = [];
    for (let y = 0; y < h; y++) {
      let rowCount = 0;
      for (let x = 0; x < w; x++) {
        const a = bpp === 4 ? data[(y * w + x) * 4 + 3] : 255;
        if (a > 16) {
          opaque++; rowCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
      rows.push(rowCount);
    }
    const seg = 8, band = h / seg;
    const bands = [];
    for (let i = 0; i < seg; i++) {
      let s = 0;
      for (let y = i * band; y < (i + 1) * band; y++) s += rows[y] || 0;
      bands.push(Math.round(s / (w * band) * 100));
    }
    console.log(file);
    console.log('  尺寸 ' + w + 'x' + h + '  不透明像素 ' + Math.round(opaque / (w * h) * 100) + '%');
    console.log('  内容边界 x[' + minX + '..' + maxX + '] y[' + minY + '..' + maxY + ']');
    console.log('  垂直分布(每1/8) ' + bands.join('% ') + '%');
  } catch (e) {
    console.log(file, '解析失败:', e.message);
  }
}
