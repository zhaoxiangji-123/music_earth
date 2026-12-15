/* ── 可移植路径 ─────────────────────────────────────────
   所有路径都从**本文件的位置**推导，不写死盘符 ——
   整个文件夹可以搬到任何电脑、任何目录，自检照样能跑。 */
const HERE = path.dirname(fileURLToPath(import.meta.url));

// 定位红色抛物线上"折角"出现的位置
const THREE = await import(pathToFileURL(path.join(HERE, 'lib', 'three.module.js')).href);
import fs from 'node:fs';

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
const P1 = src.indexOf('const _mpA = new THREE.Vector3();');
const P2 = src.indexOf('/* ── 发射一枚核导弹 ── */');
const mp = new Function('THREE', `"use strict"; ${src.slice(P1, P2)} return missilePos;`)(THREE);

const D2R = Math.PI / 180;
const toVec3 = (lat, lon, r = 1) => {
  const phi = (90 - lat) * D2R, theta = (lon + 180) * D2R;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi),
    r * Math.sin(phi) * Math.sin(theta));
};
const SEG = 64;
const ROUTES = [
  ['酒泉 → 华盛顿', 40.96, 100.29, 38.9072, -77.0369],
  ['北京 → 布宜诺斯艾利斯', 39.9042, 116.4074, -34.6037, -58.3816],
];
// 对比几种采样方式：均匀 / 余弦（两端加密）
for (const [tag, n, map] of [
  ['均匀 64', 64, (k, N) => k / N],
  ['均匀 128', 128, (k, N) => k / N],
  ['余弦 64', 64, (k, N) => 0.5 - 0.5 * Math.cos(Math.PI * k / N)],
  ['余弦 96', 96, (k, N) => 0.5 - 0.5 * Math.cos(Math.PI * k / N)],
  ['余弦 128', 128, (k, N) => 0.5 - 0.5 * Math.cos(Math.PI * k / N)],
  ['余弦 128', 128, (k, N) => 0.5 - 0.5 * Math.cos(Math.PI * k / N)],
  ['余弦 160', 160, (k, N) => 0.5 - 0.5 * Math.cos(Math.PI * k / N)],
  ['余弦 192', 192, (k, N) => 0.5 - 0.5 * Math.cos(Math.PI * k / N)],
  ['均匀 256', 256, (k, N) => k / N],
]) {
  let worstAll = 1, worstWhere = '';
  for (const [name, fLat, fLon, tLat, tLon] of ROUTES) {
    const from = toVec3(fLat, fLon), to = toVec3(tLat, tLon);
    const axis = new THREE.Vector3().crossVectors(from, to).normalize();
    const total = Math.acos(THREE.MathUtils.clamp(from.dot(to), -1, 1));
    const m = { from, axis, total };
    const pts = [];
    for (let k = 0; k <= n; k++) pts.push(mp(m, map(k, n), new THREE.Vector3()));
    let worst = 1;
    for (let k = 2; k <= n; k++) {
      const a = pts[k - 1].clone().sub(pts[k - 2]).normalize();
      const b = pts[k].clone().sub(pts[k - 1]).normalize();
      worst = Math.min(worst, a.dot(b));
    }
    if (worst < worstAll) { worstAll = worst; worstWhere = name; }
  }
  console.log(`  ${tag.padEnd(9)} 最差相邻段点积 ${worstAll.toFixed(5)}`
    + `  转角 ${(Math.acos(Math.max(-1, Math.min(1, worstAll))) / Math.PI * 180).toFixed(2)}°`
    + `  (${worstWhere})`);
}
console.log('\n详细（余弦 96，北京→布宜诺斯艾利斯）:');
{
  const n = 96, map = (k, N) => 0.5 - 0.5 * Math.cos(Math.PI * k / N);
  const from = toVec3(39.9042, 116.4074), to = toVec3(-34.6037, -58.3816);
  const axis = new THREE.Vector3().crossVectors(from, to).normalize();
  const total = Math.acos(THREE.MathUtils.clamp(from.dot(to), -1, 1));
  const m = { from, axis, total };
  const pts = [];
  for (let k = 0; k <= n; k++) pts.push(mp(m, map(k, n), new THREE.Vector3()));
  for (let k = 2; k <= 6; k++) {
    const a = pts[k - 1].clone().sub(pts[k - 2]);
    const b = pts[k].clone().sub(pts[k - 1]);
    console.log(`    k=${k} u=${map(k, n).toFixed(5)} dot=${a.clone().normalize().dot(b.clone().normalize()).toFixed(5)}`
      + `  段长 ${a.length().toExponential(3)} / ${b.length().toExponential(3)}`);
  }
}

