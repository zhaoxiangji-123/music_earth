// 复核核战模块引用的标识符是否都已声明，且声明位置在使用之前
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');

const lineOf = (re) => {
  const m = html.match(re);
  return m ? html.slice(0, m.index).split('\n').length : null;
};

console.log('=== 声明位置（行号）===');
const decls = [
  ['items', /const items = CAPITALS\.map/],
  ['LAUNCH_SITES', /const LAUNCH_SITES = \[/],
  ['warMode', /let warMode = false/],
  ['MATS', /const MATS = \{/],
  ['toVec3', /function toVec3\(/],
  ['globe', /const globe = new THREE\.Group/],
  ['NATION_POP', /const NATION_POP = \{/],
  ['NUKE_TARGETS', /const NUKE_TARGETS = items\.map/],
  ['NUKE_TYPES', /const NUKE_TYPES = \[/],
  ['nukeProto', /const nukeProto = NUKE_TYPES\.map/],
  ['nukeState', /const nukeState = \{/],
  ['audio', /const audio = \{/],
  ['sound', /const sound = \{/],
  ['musicEl', /const musicEl = /],
  ['initNuke 定义', /function initNuke/],
  ['initNuke 调用', /^initNuke\(\);/m],
  ['_mpA', /const _mpA = new THREE\.Vector3\(\)/],
  ['AXIS_Z', /const AXIS_Z = new THREE\.Vector3/],
  ['missileDir 定义', /function missileDir\(m, u, out\)/],
  ['missilePos 定义', /function missilePos\(m, u, out/],
  ['updateNuke 定义', /function updateNuke/],
  ['updateNuke 调用', /updateNuke\(dt, camDist\);/],
  ['updateMusic 定义', /function updateMusic/],
  ['frame 定义', /^function frame\(\)/m],
  ['frame 调用', /^frame\(\);/m],
];
const pos = {};
for (const [name, re] of decls) {
  const n = lineOf(re);
  pos[name] = n;
  console.log(`  ${name.padEnd(18)} ${n === null ? '未找到 FAIL' : n}`);
}

console.log('\n=== 时序检查（模块顶层引用的常量必须在调用之前）===');
let ok = true;
const need = (a, b, why) => {
  const good = pos[a] !== null && pos[b] !== null && pos[a] < pos[b];
  if (!good) ok = false;
  console.log(`  ${good ? 'OK  ' : 'FAIL'} ${a} 早于 ${b}   (${why})`);
};
need('items', 'NUKE_TARGETS', 'NUKE_TARGETS 用 items 建目标表');
need('LAUNCH_SITES', 'NUKE_TARGETS', '目标表/参战国用到发射场');
need('NUKE_TYPES', 'nukeProto', '原型按弹型建');
need('MATS', 'nukeProto', '原型用 MATS.add');
need('warMode', 'updateMusic 定义', '音乐守卫读 warMode');
need('sound', 'initNuke 调用', '警报音轨容器要先声明');
need('initNuke 定义', 'initNuke 调用', '函数声明提升，但要确认调用点存在');
need('updateNuke 定义', 'updateNuke 调用', '帧循环调用 updateNuke');
need('audio', 'updateMusic 定义', 'updateMusic 读 audio');
// 弹道纯函数用的是模块级复用向量，必须在函数被调用（运行时）之前完成初始化。
// 函数声明会提升，但 const 不会 —— 这里确认 const 在源码里先出现。
need('_mpA', 'updateNuke 定义', 'missileDir 用 _mpA 当复用向量');
need('AXIS_Z', 'updateNuke 定义', '姿态用 AXIS_Z 当机头轴（不在帧里 new）');
need('missilePos 定义', 'updateNuke 定义', 'updateNuke 调 missilePos 求位置与姿态');

console.log('\n=== 副作用检查 ===');
const nukeSection = html.slice(
  html.indexOf('核战模块：运行时'),
  html.indexOf('核战模块：运行时') + 30000
);
// 运行时模块不应该在顶层执行导弹发射（只应在 startNuclearWar 里）
// 运行时模块不应该在**顶层**执行导弹发射（只应由按钮触发）。
// 注意必须限定「行首无缩进」：startNuclearWar 函数体里的 fireNuke( 是缩进的，
// 用不带 ^\s* 的正则会把函数体内的调用误判为顶层调用。
const topLevelFire = /^fireNuke\(/m.test(nukeSection);
console.log(`  ${topLevelFire ? 'FAIL' : 'OK  '} 没有在模块顶层就开火（只由按钮触发）`);
if (topLevelFire) ok = false;

// updateNuke 必须有 on 守卫，否则每帧都跑
const hasGuard = /function updateNuke\(dt, camDist\) \{\s*\n\s*if \(!nukeState\.on\) return;/.test(html);
console.log(`  ${hasGuard ? 'OK  ' : 'FAIL'} updateNuke 有开关守卫（未开战时零开销）`);
if (!hasGuard) ok = false;

// 警报只在开战时播放：
//   ① startNuclearWar 里把警报 gain 推起来并 play
//   ② 逐帧只在核战时按距离调整（updateNuke 第一行就 return）
const alarmGuarded = /sound\.alarm\.gain\.gain\.setTargetAtTime\(ALARM_VOL \* 0\.7, now, 0\.6\)/.test(html)
  && /sound\.alarm\.el\.paused\) sound\.alarm\.el\.play\(\)/.test(html)
  && /const g = audio\.muted && !warMode \? 0 : ALARM_VOL \* \(0\.22 \+ 0\.78 \* near\);/.test(html)
  && /startNuclearWar/.test(html);
console.log(`  ${alarmGuarded ? 'OK  ' : 'FAIL'} 警报只在 startNuclearWar 里启动（逐帧只按距离调音量）`);
if (!alarmGuarded) ok = false;

// 爆炸音效必须有守卫 + 限流，否则未开战时也会发声
const boomGuarded = /if \(!warMode \|\| !audio\.ctx\) return;/.test(html)
  && /audio\._lastBoom/.test(html);
console.log(`  ${boomGuarded ? 'OK  ' : 'FAIL'} 爆炸音效有 warMode 守卫与连发限流`);
if (!boomGuarded) ok = false;

// 人口缩放必须真的执行（不能只在注释里说）
const scaled = /t\.pop \*= k/.test(html);
console.log(`  ${scaled ? 'OK  ' : 'FAIL'} 人口缩放真的执行（t.pop *= k）`);
if (!scaled) ok = false;

console.log('\n' + (ok ? '接线复核通过' : '存在失败项'));
process.exitCode = ok ? 0 : 1;
