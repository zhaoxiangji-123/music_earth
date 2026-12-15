import fs from 'node:fs';
const P = 'F:/ai/globe/index.html';
let s = fs.readFileSync(P, 'utf8');
const ANCHOR = '// ── 火箭：载人的头部是钝头逃逸塔，卫星的是尖头整流罩 ──';
const i = s.indexOf(ANCHOR);
if (i < 0) { console.error('找不到锚点'); process.exit(1); }
const mod = fs.readFileSync('F:/ai/globe/_ruin_module.txt', 'utf8');
s = s.slice(0, i) + mod + s.slice(i + ANCHOR.length + 1);
fs.writeFileSync(P, s, 'utf8');
console.log('破败幻灯模块已插入 →', (s.length / 1024).toFixed(1), 'KB');
