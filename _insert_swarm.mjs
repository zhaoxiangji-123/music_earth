import fs from 'node:fs';
const P = 'F:/ai/globe/index.html';
let s = fs.readFileSync(P, 'utf8');
const ANCHOR = '// ── 火箭：载人的头部是钝头逃逸塔，卫星的是尖头整流罩 ──';
const i = s.indexOf(ANCHOR);
if (i < 0) { console.error('找不到锚点'); process.exit(1); }
const mod = fs.readFileSync('F:/ai/globe/_swarm_module.txt', 'utf8');
// 模块文本自己以 "// ── 火箭…" 结尾，锚点也带着同一行 → 用模块替换掉锚点
s = s.slice(0, i) + mod + s.slice(i + ANCHOR.length + 1);
fs.writeFileSync(P, s, 'utf8');
console.log('洲际导弹群模块已插入，文件', (s.length / 1024).toFixed(1), 'KB');
