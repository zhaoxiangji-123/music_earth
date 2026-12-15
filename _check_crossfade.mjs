// 数值验证「距离 → 两层交叉淡化」：把增益公式算出来，确认
//   ① 拉近时背景单调下降、地点曲单调上升（不是一起变小）
//   ② 两端都真的到达 0 / 满值，而不是永远到不了
//   ③ 两层曲线方向相反
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');

const num = (re) => {
  const m = html.match(re);
  return m ? parseFloat(m[1]) : NaN;
};
const NEAR_AT = num(/const NEAR_AT = ([\d.]+)/);
const FAR_AT = num(/const FAR_AT = ([\d.]+)/);
const AMBIENT_VOL = num(/const AMBIENT_VOL = ([\d.]+)/);
const CITY_VOL = num(/const CITY_VOL = ([\d.]+)/);
const CITY_BORROW = num(/const CITY_VOL_BORROW = ([\d.]+)/);

console.log('从代码读出的常量:');
console.log(`  NEAR_AT=${NEAR_AT}  FAR_AT=${FAR_AT}`);
console.log(`  AMBIENT_VOL=${AMBIENT_VOL}  CITY_VOL=${CITY_VOL}  BORROW=${CITY_BORROW}`);

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

console.log('\n=== 增益随相机距离变化（选中一座有自己曲子的城市）===');
console.log('  camDist   near    背景底    地点曲    备注');
const rows = [];
for (const d of [1.85, 2.0, 2.2, 2.4, 2.6, 2.8, 2.90, 3.2, 4.0]) {
  const near = clamp((FAR_AT - d) / (FAR_AT - NEAR_AT), 0, 1);
  // 与 updateMusic 里的公式一致：有地点曲时背景额外 ×0.45
  const amb = AMBIENT_VOL * (1 - near) * 0.45;
  const city = CITY_VOL * near;
  const note = d <= NEAR_AT ? '最近' : (d >= FAR_AT ? '最远' : '');
  rows.push({ d, near, amb, city });
  console.log(`  ${d.toFixed(2).padStart(6)}  ${near.toFixed(2)}   ${amb.toFixed(3)}     ${city.toFixed(3)}     ${note}`);
}

console.log('\n=== 判据 ===');
let ok = true;
// ① 背景底随距离增加而单调不增 —— 等价于「拉近时背景淡出」。
//    注意方向：背景底是"远"的主角，所以它是 camDist 的**增函数**。
//    （第一版我把这条判据写反了，被数值表当场纠正。）
let monoA = true;
for (let i = 1; i < rows.length; i++) if (rows[i].amb < rows[i - 1].amb - 1e-9) monoA = false;
console.log(`  ${monoA ? 'OK  ' : 'FAIL'} 拉近时背景底单调淡出（camDist 增 → 背景增）`);
if (!monoA) ok = false;
// ② 地点曲随距离增加而单调不增 —— 即「拉近时地点曲淡进」
let monoC = true;
for (let i = 1; i < rows.length; i++) if (rows[i].city > rows[i - 1].city + 1e-9) monoC = false;
console.log(`  ${monoC ? 'OK  ' : 'FAIL'} 拉近时地点曲单调淡进（camDist 增 → 地点曲减）`);
if (!monoC) ok = false;
// ③ 两端真的到达 0
const nearEnd = rows[0], farEnd = rows[rows.length - 1];
console.log(`  ${nearEnd.amb < 1e-6 ? 'OK  ' : 'FAIL'} 最近时背景底 ≈ 0（实测 ${nearEnd.amb.toFixed(4)}）`);
if (!(nearEnd.amb < 1e-6)) ok = false;
console.log(`  ${farEnd.city < 1e-6 ? 'OK  ' : 'FAIL'} 最远时地点曲 ≈ 0（实测 ${farEnd.city.toFixed(4)}）`);
if (!(farEnd.city < 1e-6)) ok = false;
// ④ 远景时背景底确实可闻
console.log(`  ${farEnd.amb > 0.02 ? 'OK  ' : 'FAIL'} 最远时背景底仍可闻（${farEnd.amb.toFixed(3)}）`);
if (!(farEnd.amb > 0.02)) ok = false;
// ⑤ 交叉点在行程中段，不是挤在某一端
const mid = rows.find((r) => Math.abs(r.near - 0.5) < 0.02);
if (mid) console.log(`  OK   交叉点在中段 camDist≈${mid.d}：背景 ${mid.amb.toFixed(3)} / 地点 ${mid.city.toFixed(3)}`);
// ⑥ 不再有"总音量随距离一起衰减"的旧逻辑
const hasZoomGain = /zoomGain/.test(html);
console.log(`  ${hasZoomGain ? 'FAIL' : 'OK  '} 旧的整体音量衰减逻辑已移除`);
if (hasZoomGain) ok = false;

console.log('\n' + (ok ? '交叉淡化设计验证通过' : '存在问题'));
process.exitCode = ok ? 0 : 1;
