// 计算每座首都「就近」的音乐城市。
// 用单位球面上的欧氏距离比较（与角距离单调等价，够用且便宜），
// 在启动时一次性算好，避免每次选中都遍历。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
const musicBlock = html.match(/const MUSIC_TARGETS = \[([\s\S]*?)\];/)[1];
const musicSlugs = [...musicBlock.matchAll(/slug: '([^']+)'/g)].map((m) => m[1]);
const labels = [...musicBlock.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);

const mod = await import('file://' + path.join(HERE, 'data', 'capitals.js').replace(/\\/g, '/'));
const C = mod.CAPITALS;

const D2R = Math.PI / 180;
// 与页面里的 toVec3 完全一致，保证距离计算与场景一致
function toVec3(lat, lon) {
  const phi = (90 - lat) * D2R;
  const theta = (lon + 180) * D2R;
  return [-Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
}
function dist(a, b) {
  const va = toVec3(a.lat, a.lon), vb = toVec3(b.lat, b.lon);
  return Math.hypot(va[0] - vb[0], va[1] - vb[1], va[2] - vb[2]);
}
// 大圆角距离（度），用于人工核对方位是否合理
function angleDeg(a, b) {
  const va = toVec3(a.lat, a.lon), vb = toVec3(b.lat, b.lon);
  const d = Math.max(-1, Math.min(1, va[0]*vb[0] + va[1]*vb[1] + va[2]*vb[2]));
  return Math.acos(d) / D2R;
}

const musicCities = musicSlugs.map((s) => C.find((c) => c.slug === s));

console.log('=== 音乐城市 ===');
musicCities.forEach((c, i) => console.log(`  ${musicSlugs[i].padEnd(12)} ${c.zh}  [${c.lat}, ${c.lon}]  ${labels[i]}`));

console.log('\n=== 每座首都的就近音乐 ===');
console.log('  首都            自带  就近音乐      角距');
const rows = [];
for (const c of C) {
  let best = null, bestD = Infinity;
  for (const m of musicCities) {
    const d = dist(c, m);
    if (d < bestD) { bestD = d; best = m; }
  }
  const own = musicSlugs.includes(c.slug);
  const ang = angleDeg(c, best);
  rows.push({ slug: c.slug, zh: c.zh, own, near: best.slug, nearZh: best.zh, ang });
  console.log(`  ${c.zh.padEnd(14)} ${(own ? '有' : '—').padEnd(5)} ${best.zh.padEnd(12)} ${ang.toFixed(0).padStart(4)}°`);
}

// 统计：借用的角距分布，判断「就近」是否合理（不该出现借到地球另一侧的情况）
const borrowed = rows.filter((r) => !r.own);
const maxAng = Math.max(...borrowed.map((r) => r.ang));
const avgAng = borrowed.reduce((s, r) => s + r.ang, 0) / borrowed.length;
console.log(`\n借用的 ${borrowed.length} 座：平均角距 ${avgAng.toFixed(0)}°，最远 ${maxAng.toFixed(0)}°`);
console.log(maxAng > 90
  ? '  注意：有城市借到了 90° 以外（地球另一侧），模糊效果要足够强才不违和'
  : '  OK：所有借用都在 90° 以内，属同一区域');

// 每个音乐城市被几座首都借用
const cnt = {};
for (const r of borrowed) cnt[r.nearZh] = (cnt[r.nearZh] || 0) + 1;
console.log('\n=== 借用分布 ===');
for (const m of musicCities) {
  console.log(`  ${m.zh.padEnd(12)} 被 ${cnt[m.zh] || 0} 座城市借用`);
}
