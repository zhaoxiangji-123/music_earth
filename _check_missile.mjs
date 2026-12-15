/* ── 可移植路径 ─────────────────────────────────────────
   所有路径都从**本文件的位置**推导，不写死盘符 ——
   整个文件夹可以搬到任何电脑、任何目录，自检照样能跑。 */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* ─────────────────────────────────────────────────────────────
   导弹弹道 / 姿态 / 红色抛物线 数值自检
   ─────────────────────────────────────────────────────────────
   这个脚本不去"重写一遍"页面里的数学，而是**把页面源码里那两段
   纯函数（missileDir / missilePos）和循环里的姿态那几行原样抠出来**，
   塞进一个函数里跑。这样验的就是真正在浏览器里执行的代码，
   而不是我对它的印象。

   检查项：
     ① 姿态：机头方向 与 逐帧位移方向 的点积 —— 全程必须为正
        （点积为负 = 倒着飞；过小 = 横着飞，都是错的）
     ② 命中：落点必须落在目标首都的方向上（角度误差 < 0.5°）
     ③ 高度：全程 r ≥ 1（不许钻到地面以下），且中段确实抬起来
     ④ 源码：不允许残留 "自己对自己 lerp"、"用方向差求姿态" 的旧写法
     ⑤ 时长：从源码解析 FLIGHT_BASE / FLIGHT_PER_ARC / flightK，算各航线秒数
     ⑥ 红色抛物线：端点、半径、折角
   ───────────────────────────────────────────────────────────── */
const THREE = await import(pathToFileURL(path.join(HERE, 'lib', 'three.module.js')).href);
import fs from 'node:fs';

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HTML = path.join(HERE, 'index.html');
const src = fs.readFileSync(HTML, 'utf8');

let fail = 0;
const ok = (cond, msg, extra = '') => {
  if (!cond) fail++;
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${msg}${extra ? '  ' + extra : ''}`);
};

/* ── 抠源码 ─────────────────────────────────────────────── */
const P1 = src.indexOf('const _mpA = new THREE.Vector3();');
const P2 = src.indexOf('/* ── 发射一枚核导弹 ── */');
const A1 = src.indexOf('missilePos(m, u, _dirB');
const A2 = src.indexOf('setFromUnitVectors(AXIS_Z, _fwdA.normalize());');
// 姿态片段里含 `if (...) {`，必须把配对的 `}` 一起抠出来，否则函数体括号不平衡
const A2b = A2 < 0 ? -1 : src.indexOf('}', A2 + 'setFromUnitVectors(AXIS_Z, _fwdA.normalize());'.length) + 1;

if (P1 < 0 || P2 < 0 || A1 < 0 || A2 < 0) {
  /* 这里必须算作**失败**：之前只写 process.exitCode = 1，
     而文件末尾那句 process.exitCode = fail === 0 ? 0 : 1 会把它覆盖掉，
     于是锚点失配时整个"抠源码复算"段落被静默跳过、还报"全部通过"。 */
  ok(false, '锚点齐全（源码被改动过？）',
    'P1=' + P1 + ' P2=' + P2 + ' A1=' + A1 + ' A2=' + A2);
} else {
  const helpers = src.slice(P1, P2);                       // _mpA / AXIS_Z / missileDir / missilePos
  const attitude = src.slice(A1, A2b);
  const startLine = src.slice(0, P1).split('\n').length;
  console.log(`=== 抠出的源码：index.html 第 ${startLine} 行起（helpers ${helpers.split('\n').length} 行 + 姿态 ${attitude.split('\n').length} 行）===\n`);

  // 原样执行：helpers 定义纯函数，attitude 是循环里那几行
  const makeStep = new Function('THREE', `
    "use strict";
    ${helpers}
    return function step(m, u, _dirA, _dirB, _fwdA) {
      ${attitude}
      return { pos: m.obj.position.clone(), heading: _fwdA.clone() };
    };
  `)(THREE);

  const D2R = Math.PI / 180;
  const toVec3 = (lat, lon, r = 1) => {
    const phi = (90 - lat) * D2R, theta = (lon + 180) * D2R;
    return new THREE.Vector3(
      -r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
  };
  const newM = (from, axis, total) => ({
    from, axis, total,
    obj: {
      position: new THREE.Vector3(),
      quaternion: {
        setFromUnitVectors(a, b) { this.axis = a.clone(); this.dir = b.clone(); return this; },
      },
    },
  });

  const ROUTES = [
    ['酒泉 → 华盛顿',                40.96, 100.29,   38.9072, -77.0369],
    ['卡纳维拉尔 → 莫斯科',          28.39, -80.60,   55.7558,  37.6173],
    ['普列谢茨克 → 北京',            62.93,  40.58,   39.9042, 116.4074],
    ['种子岛 → 首尔',                30.40, 130.97,   37.5665, 126.9780],
    ['库鲁 → 巴西利亚',               5.24, -52.77,  -15.7975, -47.8919],
    ['北海 → 伦敦（极短航线）',      56.00,   3.00,   51.5074,  -0.1278],
    ['北京 → 布宜诺斯艾利斯（近对径）', 39.9042, 116.4074, -34.6037, -58.3816],
  ];

  /* ── 时长常量（先解出来，模拟要用） ── */
  const grab = (re, label, dflt) => {
    const m = src.match(re);
    if (!m) { console.log(`  FAIL  解析不到 ${label}`); fail++; return dflt; }
    return Number(m[1]);
  };
  const FLIGHT_BASE = grab(/const FLIGHT_BASE = ([\d.]+);/, 'FLIGHT_BASE', 15);
  const FLIGHT_PER_ARC = grab(/const FLIGHT_PER_ARC = ([\d.]+);/, 'FLIGHT_PER_ARC', 5);
  /* 并发上限改成了阶梯（nukeCapAt），不再有 NUKE_MAX / NUKE_INTERVAL 这两个常量。
     阶梯本身（20→40→60）由 _check_nuke.mjs 验，
     这里只取顶档与最小发射间隔，用来核对"发射速度撑不撑得起 60 颗"。 */
  const NUKE_CAP_MAX = Number((src.match(/const NUKE_CAP_MAX = (\d+);/) || [])[1] || 60);
  const LAUNCH_GAP = Number((src.match(/const LAUNCH_GAP = ([\d.]+);/) || [])[1] || 0.33);
  const kList = [...src.matchAll(/flightK: ([\d.]+)/g)].map((m) => Number(m[1]));

  /* ── 逐帧模拟（60fps，和浏览器一致） ───────────────────── */
  console.log('=== ① 逐帧模拟（dt = 1/60，跑的是页面源码）===');
  const DT = 1 / 60;
  let worstDot = 1, worstDotAt = '', backFrames = 0, sideFrames = 0;
  let worstLand = 0, worstLandAt = '', minR = 9, maxR = 0, maxFrames = 0;

  for (const [name, fLat, fLon, tLat, tLon] of ROUTES) {
    const from = toVec3(fLat, fLon), to = toVec3(tLat, tLon);
    const axis = new THREE.Vector3().crossVectors(from, to);
    if (axis.lengthSq() < 1e-8) axis.set(0, 1, 0);
    axis.normalize();
    const total = Math.acos(THREE.MathUtils.clamp(from.dot(to), -1, 1));
    const dur = FLIGHT_BASE + total * FLIGHT_PER_ARC;      // flightK = 1（中位，最保守）
    const m = newM(from, axis, total);

    const _dirA = new THREE.Vector3(), _dirB = new THREE.Vector3(), _fwdA = new THREE.Vector3();
    let prevPos = null, minDot = 1, minAt = 0, mR = 9, xR = 0, n = 0, landErr = 0;

    for (let t = 0; t <= dur + DT; t += DT) {
      const u = Math.min(1, t / dur);
      const out = makeStep(m, u, _dirA, _dirB, _fwdA);
      n++;
      const r = out.pos.length();
      if (r < mR) mR = r;
      if (r > xR) xR = r;
      if (prevPos && out.heading.lengthSq() > 1e-12) {
        const mv = out.pos.clone().sub(prevPos);
        if (mv.length() > 1e-9) {
          const dot = out.heading.normalize().dot(mv.normalize());
          if (dot < minDot) { minDot = dot; minAt = u; }
          if (dot < 0) backFrames++;
          else if (dot < 0.2) sideFrames++;
        }
      }
      if (u >= 1) { landErr = out.pos.clone().normalize().angleTo(to) / D2R; break; }
      prevPos = out.pos.clone();
    }

    maxFrames = Math.max(maxFrames, n);
    minR = Math.min(minR, mR); maxR = Math.max(maxR, xR);
    if (minDot < worstDot) { worstDot = minDot; worstDotAt = `${name} u=${minAt.toFixed(3)}`; }
    if (landErr > worstLand) { worstLand = landErr; worstLandAt = name; }

    const pass = minDot > 0.2 && landErr < 0.5;
    if (!pass) fail++;
    console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${name.padEnd(34)}`
      + ` 最短点积 ${minDot.toFixed(3)} @u=${minAt.toFixed(3)}`
      + `  落点误差 ${landErr.toExponential(1)}°`
      + `  r ${mR.toFixed(4)}~${xR.toFixed(4)}  帧数 ${n}`);
  }

  console.log('');
  ok(backFrames === 0, '全程无倒飞帧（点积 < 0 的帧数为 0）', `倒飞帧=${backFrames}`);
  ok(sideFrames === 0, '全程无横飞帧（点积 < 0.2 的帧数为 0）', `横飞帧=${sideFrames}`);
  ok(worstDot > 0.2, '最差姿态点积 > 0.2', `最差 ${worstDot.toFixed(3)} @ ${worstDotAt}`);
  ok(worstLand < 0.5, '最差落点误差 < 0.5°', `最差 ${worstLand.toExponential(1)}° @ ${worstLandAt}`);
  ok(minR >= 1 - 1e-9, '全程贴地以上（min r ≥ 1，不钻地）', `min r=${minR.toFixed(6)}`);
  ok(Math.abs(maxR - 1.105) < 1e-6, '中段最高点 r = 1.105（高度抛物线生效）', `max r=${maxR.toFixed(6)}`);

  /* ── ② 源码反模式 ─────────────────────────────────────── */
  console.log('\n=== ② 源码反模式 ===');
  ok(!/lerp\(_fwdA\s*,/.test(src), '没有 "自己对自己 lerp"（lerp(_fwdA, …)）的写法');
  ok(!/_fwdA\.copy\(m\.from\)\.applyAxisAngle/.test(src),
    '姿态不再手写一遍方向公式（已改为调用 missilePos）');
  ok(/missilePos\(m, Math\.min\(1, u \+ 0\.006\), _dirA, m\.arch\);/.test(src),
    '姿态用「下一点的位置」，而不是方向差');
  ok(/_fwdA\.copy\(_dirA\)\.sub\(_dirB\);/.test(src),
    '减法顺序正确：下一点 − 当前点');
  ok(/setFromUnitVectors\(AXIS_Z, _fwdA\.normalize\(\)\);/.test(src),
    '机头轴用预分配的 AXIS_Z，不在帧里 new Vector3');
  ok(/m\.obj\.position\.copy\(_dirB\)/.test(src), 'm.obj.position 直接取 missilePos 的结果');

  /* ── ③ 飞行时长 ───────────────────────────────────────── */
  console.log('\n=== ③ 飞行时长（源码常量）===');
  ok(kList.length === 3, '三种弹型都带 flightK', JSON.stringify(kList));
  console.log(`  FLIGHT_BASE=${FLIGHT_BASE}  FLIGHT_PER_ARC=${FLIGHT_PER_ARC}`
    + `  NUKE_CAP_MAX=${NUKE_CAP_MAX}  LAUNCH_GAP=${LAUNCH_GAP}  maxFrames=${maxFrames}`);
  for (const [nm, deg] of [['相邻国', 30], ['跨洲', 100], ['对径', 160]]) {
    const base = FLIGHT_BASE + deg * Math.PI / 180 * FLIGHT_PER_ARC;
    console.log(`  ${nm.padEnd(6)} 地心角 ${String(deg).padStart(3)}° → ${base.toFixed(1)}s`
      + `（按弹型 ${(base * Math.min(...kList)).toFixed(1)}~${(base * Math.max(...kList)).toFixed(1)}s）`);
  }
  const cruiseMin = (FLIGHT_BASE + 0.52 * FLIGHT_PER_ARC) * 0.82;
  ok(cruiseMin > 8, '最短航线的巡航段 > 8 秒（肉眼能看清飞行）', `巡航 ${cruiseMin.toFixed(1)}s`);
  /* 顶档 60 颗要求发射速度跟得上：稳态在空数量 ≈ 飞行时长 ÷ 发射间隔。
     中位航线 ≈ 22 秒，22 ÷ 0.33 ≈ 67 —— 所以顶档能真正跑满 60，不是空喊。
     （0.38 时只有 58，自检就是靠这条把顶档"够不着"报出来的。） */
  const sustain = (FLIGHT_BASE + 1.4 * FLIGHT_PER_ARC) / LAUNCH_GAP;
  ok(sustain >= NUKE_CAP_MAX, '发射速度足够撑起顶档 60 颗（不是在空数量被发射速度卡住）',
    `中位航线可维持 ${sustain.toFixed(0)} 枚 > 上限 ${NUKE_CAP_MAX}`);

  /* ── ④ 红色抛物线 ─────────────────────────────────────── */
  console.log('\n=== ④ 红色抛物线（用页面自己的 missilePos 复算）===');
  {
    const SEG = grab(/const MISSILE_TRAIL_SEG = (\d+);/, 'MISSILE_TRAIL_SEG', 160);
    // 采样间隔必须和页面一致：页面用的是余弦间隔（两端加密）。
    // 段数现在是自适应的（trailSegments），这里取出它的分档阈值一起核对。
    ok(/const s = 0\.5 - 0\.5 \* Math\.cos\(Math\.PI \* k \/ seg\);/.test(src),
      '页面用的是余弦间隔采样（两端加密，压掉起飞/再入段的折角）');
    ok(/function trailSegments\(\)/.test(src)
      && /return n > 30 \? 48 : \(n > 14 \? 96 : MISSILE_TRAIL_SEG\);/.test(src),
      '抛物线段数随在空数量自适应（>30 枚降到 48 段，>14 枚 96 段）');
    const mp = new Function('THREE', `
      "use strict";
      ${src.slice(P1, src.indexOf('/* ── 发射一枚核导弹 ── */'))}
      return missilePos;
    `)(THREE);
    let worstEnd = 0, minR2 = 9, maxR2 = 0, minTurn = 1;
    for (const [name, fLat, fLon, tLat, tLon] of ROUTES) {
      const from = toVec3(fLat, fLon), to = toVec3(tLat, tLon);
      const axis = new THREE.Vector3().crossVectors(from, to).normalize();
      const total = Math.acos(THREE.MathUtils.clamp(from.dot(to), -1, 1));
      const m = { from, axis, total };
      const pts = [];
      for (let k = 0; k <= SEG; k++) {
        pts.push(mp(m, 0.5 - 0.5 * Math.cos(Math.PI * k / SEG), new THREE.Vector3()));
      }
      // 两端必须正好落在发射点与目标上（否则红线是"另画一条"）
      worstEnd = Math.max(worstEnd,
        pts[0].clone().normalize().angleTo(from) / D2R,
        pts[SEG].clone().normalize().angleTo(to) / D2R);
      for (const p of pts) { const r = p.length(); if (r < minR2) minR2 = r; if (r > maxR2) maxR2 = r; }
      // 相邻线段的转角：太大就说明这条"抛物线"有折角
      for (let k = 2; k <= SEG; k++) {
        const a = pts[k - 1].clone().sub(pts[k - 2]).normalize();
        const b = pts[k].clone().sub(pts[k - 1]).normalize();
        minTurn = Math.min(minTurn, a.dot(b));
      }
      void name;
    }
    const turnDeg = Math.acos(Math.max(-1, Math.min(1, minTurn))) / D2R;
    console.log(`  分段 ${SEG} · 端点误差 ${worstEnd.toExponential(1)}°`
      + ` · 半径 ${minR2.toFixed(4)}~${maxR2.toFixed(4)}`
      + ` · 相邻段最大转角 ${turnDeg.toFixed(2)}°`);
    ok(worstEnd < 0.01, '红线两端正好在发射点与目标首都上（< 0.01°）', `${worstEnd.toExponential(1)}°`);
    ok(minR2 >= 1 - 1e-9 && maxR2 <= 1.105 + 1e-9, '红线全程贴地以上且不超弹道最高点',
      `${minR2.toFixed(4)}~${maxR2.toFixed(4)}`);
    // 均匀采样 64 段时这里是 38°（肉眼可见折角）；余弦 160 段应低于 8°
    ok(turnDeg < 8, '红线是光滑抛物线，没有可见折角（相邻段最大转角 < 8°）',
      `${turnDeg.toFixed(2)}°`);
  }

  /* ── ⑤ 接线 ───────────────────────────────────────────── */
  console.log('\n=== ⑤ 接线 ===');
  ok(/updateNuke\(dt, camDist\);/.test(src), 'updateNuke 收到 camDist');
  ok(/if \(typeof camDist === 'number'\) nukeState\.camDist = camDist;/.test(src),
    'updateNuke 把 camDist 记进 nukeState');
  ok(/camDist: 2\.2/.test(src), 'nukeState 有 camDist 初值（首帧不会 undefined）');
  {
    const iCam = src.indexOf('camDist += (camTarget - camDist)');
    const iCall = src.indexOf('updateNuke(dt, camDist);');
    ok(iCam > 0 && iCall > iCam, 'updateNuke(dt, camDist) 排在相机距离阻尼之后',
      `iCam=${iCam} iCall=${iCall}`);
  }
  ok(/playExplosion\(type\.boomScale\);/.test(src), 'nukeImpact 里调用了 playExplosion()');
  ok(/if \(!warMode \|\| !audio\.ctx\) return;/.test(src), 'playExplosion 有 warMode/ctx 守卫');
  ok(/audio\._lastBoom/.test(src), 'playExplosion 有连发限流');
  ok(/out\.connect\(audio\.analyser\);/.test(src),
    '合成爆炸接进分析器（用 audio.analyser，不是初始化函数里的局部 analyser）');
  ok(/createDynamicsCompressor/.test(src), '总输出有软限幅，防止核战音频叠加削波');
  ok(/if \(src && src\.readyState >= 2\)/.test(src),
    '爆炸音效：文件缺失时自动落到合成分支');
  /* 顶档的负载保护：抛物线降密度、点云少时才有、蘑菇云有上限 */
  ok(/buildMissileTrail\([\s\S]{0,140}?nukeState\.missiles\.length <= 24/.test(src)
    && /if \(withDots\) \{/.test(src),
    '在空超过 24 枚时不再铺"加粗点云"（省一半抛物线的 draw call）');
  ok(/const CLOUD_MAX = \d+;/.test(src) && /nukeState\.clouds\.length > CLOUD_MAX/.test(src),
    '蘑菇云有存活上限（顶档 3 枚/秒落地时不会堆出几百个网格）');
}

console.log(`\n${fail === 0 ? '全部通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
