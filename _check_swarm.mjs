/* ─────────────────────────────────────────────────────────────
   洲际导弹群 自检（第 11 套）
   ─────────────────────────────────────────────────────────────
   要求来自用户原话：
     · 背景乐第 0 分 56 秒处启用
     · 7 发一组，同时在空维持约 7 组
     · 弹道抛物线**比所有飞行物都要高**
     · 速度与核弹一样（不快）
     · 同时缓缓出现字幕「人类开始启用核导弹群」

   前三条都能在这里量出来，尤其是"比所有飞行物都高"：
   从源码里把每一种飞行物的最高高度抠出来（卫星 / 火箭 / 轰炸机 / 客机 /
   核导弹），和导弹群的拱顶逐一比较 —— 不是靠"看起来很高"。
   ───────────────────────────────────────────────────────────── */
const HERE = (await import('node:path')).dirname((await import('node:url')).fileURLToPath(import.meta.url));
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const THREE = await import(pathToFileURL(path.join(HERE, 'lib', 'three.module.js')).href);
const HTML = path.join(HERE, 'index.html');
const src = fs.readFileSync(HTML, 'utf8');

let fail = 0;
const ok = (c, m, e = '') => { if (!c) fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}${e ? '  ' + e : ''}`); };
const num = (re, d) => {
  const m = src.match(re);
  return m ? Number(m[1]) : d;
};

/* ── 1) 常量与触发条件 ── */
console.log('════ 1) 触发条件与编队参数 ════');
const AT = num(/const SWARM_AT_SEC = (\d+);/, -1);
const SIZE = num(/const SWARM_SIZE = (\d+);/, -1);
const GROUPS = num(/const SWARM_GROUPS = (\d+);/, -1);
const ARCH = num(/const SWARM_ARCH = ([\d.]+);/, -1);
console.log(`  第 ${AT} 秒触发 · 一组 ${SIZE} 发 · 维持 ${GROUPS} 组 · 拱高 ${ARCH}`);
ok(AT === 56, '触发时间 = 56 秒（即 0:56）', `${AT}`);
ok(SIZE === 7, '一组 = 7 发', `${SIZE}`);
ok(GROUPS === 7, '同时在空维持 7 组', `${GROUPS}`);
ok(/if \(clock < SWARM_AT_SEC\) return;/.test(src), '按音乐时钟判断，而不是核战计时');
ok(/const musClock = swarmClock\(\);/.test(src) && /updateSwarm\(musClock\);/.test(src),
  'updateSwarm 每帧被调用，时钟来自 swarmClock()（与破败幻灯共用同一个时钟）');
/* 音乐出问题（被拦 / 加载失败）时必须退化成核战计时，
   否则这一刻永远不会到来 */
ok(/function swarmClock\(\)/.test(src) && /return nukeState\.t;/.test(src),
  '音乐不可用时退化成核战计时（这一刻照样会到来）');
ok(/swarmGroupCount\(\) < SWARM_GROUPS/.test(src), '低于 7 组就补一组');
ok(/swarm\.nextAt = nukeState\.t \+ Math\.max\(1\.5, swarm\.lastDur \/ SWARM_GROUPS\);/.test(src),
  '补射间隔 = 上一组飞行时长 ÷ 组数（稳态正好 7 组，自适应航线长短）');

/* ── 2) 弹道要比所有飞行物都高 ── */
console.log('\n════ 2) 弹道高度：和每一种飞行物逐一比 ════');
/* 从源码里取各飞行物的最高高度（不用猜） */
const SAT_ALT = (src.match(/const SAT_ALT = \[([^\]]+)\]/) || [, ''])[1]
  .split(',').map((s) => Number(s.trim())).filter((n) => !isNaN(n));
const satTop = Math.max(...SAT_ALT);
const rocketJitter = num(/\* \(Math\.random\(\) - 0\.5\) \* ([\d.]+);/, 0.012);
const rocketTop = satTop + rocketJitter / 2;                      // 火箭入轨最高
const CAP_ALT = num(/const CAP_ALT = ([\d.]+);/, 1.145);
const CRUISE = num(/const BOMB_CRUISE = ([\d.]+);/, 1.031);
const BARCH = num(/const BOMB_ARCH = ([\d.]+);/, 0.012);
const bomberTop = CRUISE + BARCH;                                  // 轰炸机巡航拱顶
const planeTop = 1.042 + 4 * 0.013;                                // 客机（半径 1.042~1.094）
const nukeArch = num(/arch: ([\d.]+),\s+\/\/ 弹道拱高：核导弹/, 0.105);
const nukeTop = 1 + nukeArch;                                      // 核导弹拱顶
const swarmTop = 1 + ARCH;

const flyers = [
  ['核导弹（拱顶）', nukeTop],
  ['轰炸机（巡航拱顶）', bomberTop],
  ['航天火箭（入轨最高）', Math.max(rocketTop, CAP_ALT)],
  ['在轨卫星（最高层）', satTop],
  ['客机（最高轨道）', planeTop],
];
console.log('  飞行物最高高度：');
for (const [n, v] of flyers.sort((a, b) => b[1] - a[1])) {
  console.log(`    ${n.padEnd(20)} ${v.toFixed(4)}   （导弹群比它高 ${(swarmTop - v).toFixed(4)}）`);
}
console.log(`    导弹群（拱顶）        ${swarmTop.toFixed(4)}   ← 最高`);
const highest = Math.max(...flyers.map((f) => f[1]));
ok(swarmTop > highest, '导弹群拱顶严格高于所有飞行物',
  `${swarmTop.toFixed(3)} > ${highest.toFixed(3)}（高 ${(swarmTop - highest).toFixed(3)}）`);
/* 相机拉远后要能看全：半视角 19°，camDist 上限 5.4 */
const camMax = num(/camTarget = THREE\.MathUtils\.clamp\(camTarget \+ e\.deltaY \* [\d.]+, [\d.]+, ([\d.]+)\)/, 5.4);
const visible = camMax * Math.tan(19 * Math.PI / 180);
ok(swarmTop < visible, `相机拉到最远（${camMax}）时拱顶仍在画面内`,
  `${swarmTop.toFixed(2)} < ${visible.toFixed(2)}（默认视距 3.15 下会超出画面，需要拉远）`);

/* 用页面自己的 missilePos 复算：拱顶必须正好 1.38 */
{
  const P1 = src.indexOf('const _mpA = new THREE.Vector3();');
  const P2 = src.indexOf('/* ── 发射一枚核导弹 ── */');
  const mp = new Function('THREE', `
    "use strict";
    ${src.slice(P1, P2)}
    return missilePos;
  `)(THREE);
  const from = new THREE.Vector3(1, 0.2, 0.3).normalize();
  const to = new THREE.Vector3(-0.5, 0.1, -0.8).normalize();
  const axis = new THREE.Vector3().crossVectors(from, to).normalize();
  const total = Math.acos(THREE.MathUtils.clamp(from.dot(to), -1, 1));
  const m = { from, axis, total };
  let topSwarm = 0, topNuke = 0, minSwarm = 9;
  for (let i = 0; i <= 200; i++) {
    const u = i / 200;
    const rs = mp(m, u, new THREE.Vector3(), 0.38).length();
    const rn = mp(m, u, new THREE.Vector3()).length();
    topSwarm = Math.max(topSwarm, rs);
    minSwarm = Math.min(minSwarm, rs);
    topNuke = Math.max(topNuke, rn);
  }
  console.log(`  复算：导弹群 r ∈ [${minSwarm.toFixed(4)}, ${topSwarm.toFixed(4)}]，核导弹拱顶 ${topNuke.toFixed(4)}`);
  ok(Math.abs(topSwarm - 1.38) < 1e-6, '拱顶正好 1.38', topSwarm.toFixed(6));
  ok(Math.abs(topNuke - 1.105) < 1e-6, '核导弹仍是 1.105（arch 参数没改坏原弹道）', topNuke.toFixed(6));
  ok(minSwarm >= 1 - 1e-9, '起飞与落地都贴地（min r ≥ 1）', minSwarm.toFixed(6));
}

/* ── 3) 速度与核弹一致 ── */
console.log('\n════ 3) 速度：与核导弹同一组常量 ════');
const FB = num(/const FLIGHT_BASE = ([\d.]+);/, -1);
const FPA = num(/const FLIGHT_PER_ARC = ([\d.]+);/, -1);
console.log(`  FLIGHT_BASE=${FB}  FLIGHT_PER_ARC=${FPA}（模块级，两种武器共用）`);
ok(FB > 0 && FPA > 0, '两个常量都在模块级（不是写在 fireNuke 里面）');
ok(/const dur = \(FLIGHT_BASE \+ total \* FLIGHT_PER_ARC\) \* type\.flightK;/.test(src),
  '核导弹：dur = (FLIGHT_BASE + 角 × FLIGHT_PER_ARC) × flightK');
ok(/const dur = FLIGHT_BASE \+ total \* FLIGHT_PER_ARC;/.test(src),
  '导弹群：同一个公式、flightK 取 1');
{
  // 同一条航线上的实际秒数必须相等
  const arc = 1.745;                      // 跨洲 ~100°
  const nukeIcbm = (FB + arc * FPA) * 1.18;
  const nukeMid = (FB + arc * FPA) * 1.0;
  const swarmDur = FB + arc * FPA;
  console.log(`  跨洲（1.745 rad）：核导弹中位弹型 ${nukeMid.toFixed(1)}s · 洲际弹 ${nukeIcbm.toFixed(1)}s · 导弹群 ${swarmDur.toFixed(1)}s`);
  ok(Math.abs(swarmDur - nukeMid) < 1e-9, '导弹群时长 = 核导弹中位弹型（完全一致）',
    `${swarmDur.toFixed(1)}s`);
  ok(swarmDur > 15, '单发要飞 15 秒以上（"不要太快"）', `${swarmDur.toFixed(1)}s`);
}

/* ── 4) 字幕 ── */
console.log('\n════ 4) 字幕 ════');
ok(/playOmenLine\('人类开始启用核导弹群'/.test(src), "字幕文案逐字 = 「人类开始启用核导弹群」");
{
  const m = src.match(/playOmenLine\('人类开始启用核导弹群',\s*(\d+),\s*(\d+),\s*(\d+)\)/);
  const [fin, show, fout] = m ? [+m[1], +m[2], +m[3]] : [0, 0, 0];
  console.log(`  淡入 ${fin}ms · 停留 ${show}ms · 淡出 ${fout}ms`);
  ok(fin >= 2000, '淡入 ≥ 2 秒（"缓缓出现"）', `${fin}ms`);
  ok(show >= 3000, '停留足够久（看得清）', `${show}ms`);
}
ok(/if \(!swarm\.omenShown\)/.test(src), '字幕只打一次');
ok(/swarm\.omenShown = true;\s*\n\s*playOmenLine/.test(src), '字幕与启用同一时刻触发');

/* ── 5) 真跑一组，看编队与落点 ── */
console.log('\n════ 5) 跑一遍 launchSwarmGroup（从源码里抠出来执行） ════');
const S0 = src.indexOf('/* ══ 洲际导弹群');
const S1 = src.indexOf('/* ══ 死手系统');
ok(S0 > 0 && S1 > S0, '找得到导弹群模块');
if (S0 < 0 || S1 < 0) { console.log('\n锚点缺失'); process.exitCode = 1; }
else {
  const mod = src.slice(S0, S1);
  const D2R = Math.PI / 180;
  const toVec3 = (lat, lon, r = 1) => {
    const phi = (90 - lat) * D2R, theta = (lon + 180) * D2R;
    return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta));
  };
  const nukeState = { on: true, t: 100, missiles: [], clouds: [], scars: [] };
  const TARGETS = [
    { lat: 38.9072, lon: -77.0369, pop: 800, nation: '美国', cap: '华盛顿' },
    { lat: 55.7558, lon: 37.6173, pop: 700, nation: '俄罗斯', cap: '莫斯科' },
    { lat: 39.9042, lon: 116.4074, pop: 900, nation: '中国', cap: '北京' },
  ];
  const SITES = [
    { c: '中国', n: '酒泉', lat: 40.96, lon: 100.29 },
    { c: '美国', n: '卡纳维拉尔角', lat: 28.39, lon: -80.60 },
    { c: '俄罗斯', n: '普列谢茨克', lat: 62.93, lon: 40.58 },
  ];
  const protoFlame = new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending });
  const fakeProto = new THREE.Group();
  const fb = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
  const ff = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), protoFlame);
  fakeProto.add(fb); fakeProto.add(ff);

  const logs = [], omens = [], calls = [];
  const factory = new Function('THREE', 'nukeState', 'nukeProto', 'globe', 'NATIONS',
    'NUKE_TARGETS', 'LAUNCH_SITES', 'SITE_NATION', 'toVec3', 'impactPointFor',
    'buildMissileTrail', 'warLog', 'playOmenLine', 'sound', 'console',
    'FLIGHT_BASE', 'FLIGHT_PER_ARC', 'D2R', 'distKm', 'countryAt', 'COUNTRY_ID', `
    "use strict";
    ${mod}
    return { swarm, launchSwarmGroup, updateSwarm, swarmGroupCount, countLiveNuke,
             makeSwarmBody, swarmClock, dirToLatLon, SWARM_SIZE, SWARM_GROUPS,
             SWARM_ARCH, SWARM_LAT, SWARM_AT_SEC, SWARM_TYPE };
  `);
  const globe = new THREE.Group();
  const M = factory(THREE, nukeState, [{ group: fakeProto }], globe,
    ['中国', '美国', '俄罗斯'], TARGETS, SITES, {},
    toVec3,
    // impactPointFor 桩：在目标附近给一点偏移
    (t) => ({ lat: t.lat + 0.6, lon: t.lon + 0.6, offsetKm: 90, inCountry: true, mode: 'radius' }),
    // buildMissileTrail 桩：只记参数，不建真实几何
    (from, axis, total, seg, color, op, dots, arch) => {
      calls.push({ seg, color, arch, dots, total });
      return { trailLine: null, trailDots: null, trailGeo: null, trailMat: null, dotMat: null };
    },
    (h) => logs.push(h), (t) => omens.push(t), { war: null }, { log() {}, warn() {} },
    FB, FPA, D2R,
    // distKm / countryAt / COUNTRY_ID 桩（真实现已在别的套件里验过）
    (a, b, c, d) => {
      const x = Math.sin(a * D2R) * Math.sin(c * D2R)
        + Math.cos(a * D2R) * Math.cos(c * D2R) * Math.cos((d - b) * D2R);
      return Math.acos(Math.max(-1, Math.min(1, x))) * 6371;
    },
    () => 1, { us: 1 });

  ok(M.SWARM_SIZE === 7 && M.SWARM_GROUPS === 7, '沙箱里读到的编队参数正确');

  // 触发条件
  M.updateSwarm(55);
  ok(M.swarm.on === false, '55 秒时还没启用（差一秒也不行）', `on=${M.swarm.on}`);
  globalThis.__callsLen = calls.length;
  M.updateSwarm(56);
  ok(M.swarm.on === true, '56 秒时启用');
  ok(omens.length === 1 && omens[0] === '人类开始启用核导弹群',
    '启用瞬间打出字幕', JSON.stringify(omens));
  ok(nukeState.missiles.length === 7, '一次齐射正好 7 发', `${nukeState.missiles.length} 发`);
  ok(calls.length === 7 && calls.every((c) => c.arch === M.SWARM_ARCH),
    '7 条抛物线的拱高都是导弹群的拱高（线不会画在核弹的高度上）',
    `arch=${[...new Set(calls.map((c) => c.arch))]}`);
  ok(calls.every((c) => c.color !== undefined), '抛物线颜色由调用方给定');

  // 记录字段
  const ms = nukeState.missiles;
  ok(ms.every((m) => m.swarm === true && m.group === 1), '7 发同属一组');
  ok(new Set(ms.map((m) => m.slot)).size === 7, '组内编号 0..6 各不相同');
  ok(ms.every((m) => Math.abs(m.arch - M.SWARM_ARCH) < 1e-9), '每发都带自己的拱高');
  ok(ms.every((m) => m.dur === FB + m.total * FPA), '每发时长都走核弹同一个公式');
  ok(M.countLiveNuke() === 0, '导弹群不计入"在空核导弹"（否则阶梯被顶满）',
    `countLiveNuke=${M.countLiveNuke()}`);
  ok(M.swarmGroupCount() === 1, '组数统计 = 1');
  ok(ms.every((m) => m.obj.scale.x === 1.5), '弹体是放大 1.5 倍的重型洲际弹');
  ok(ms.every((m) => m.obj.children[m.obj.children.length - 1].material === m.flameMat),
    'flameMat 指向的确实是尾焰那一格');
  {
    const mats = new Set(ms.map((m) => m.flameMat));
    ok(mats.size === 7, '7 发的尾焰材质互相独立（不会同步闪烁）', `${mats.size} 份`);
  }
  ok(logs.some((h) => h.includes('齐射') && h.includes('7')), '战报里报了齐射', logs[0]);

  // 落点横向散布：垂直于飞行方向
  const dirs = ms.map((m) => m.obj.__dir || null);
  const hits = ms.map((m) => toVec3(m.hit.lat, m.hit.lon));
  {
    // 以组中心为基准，算每发的横向偏移是否真的垂直于航向
    const center = hits.reduce((s, v) => s.add(v.clone()), new THREE.Vector3()).normalize();
    const axis = new THREE.Vector3().crossVectors(ms[0].from, center).normalize();
    const fwd = new THREE.Vector3().crossVectors(axis, center).normalize();   // 目标处航向
    let maxAlongFwd = 0, maxLateral = 0;
    for (const h of hits) {
      const d = h.clone().sub(center);                 // 近似切向位移
      maxAlongFwd = Math.max(maxAlongFwd, Math.abs(d.dot(fwd)));
      const lat = d.clone().sub(fwd.clone().multiplyScalar(d.dot(fwd)));
      maxLateral = Math.max(maxLateral, lat.length());
    }
    console.log(`  散布：沿航向最大 ${maxAlongFwd.toExponential(2)} · 横向最大 ${maxLateral.toExponential(2)}`);
    ok(maxLateral > 1e-4, '落点确实横向拉开了（不是 7 发打同一个点）',
      maxLateral.toExponential(2));
    ok(maxAlongFwd < maxLateral * 0.35, '拉开的方向以横向为主（垂直于航向，才像"一排"）',
      `${maxAlongFwd.toExponential(2)} vs ${maxLateral.toExponential(2)}`);
    // 相邻两发的间距应当约等于 SWARM_LAT（大圆角距）
    let maxGap = 0, minGap = 9;
    for (let i = 1; i < hits.length; i++) {
      const ang = hits[i].angleTo(hits[i - 1]);
      maxGap = Math.max(maxGap, ang); minGap = Math.min(minGap, ang);
    }
    console.log(`  相邻两发角距 ${minGap.toExponential(3)} ~ ${maxGap.toExponential(3)} rad`
      + `（设定 ${M.SWARM_LAT}）`);
    ok(Math.abs(maxGap - M.SWARM_LAT) < M.SWARM_LAT * 0.25, '相邻间距约等于设定的横向间隔',
      `${maxGap.toExponential(3)}`);
  }

  // 维持 7 组
  nukeState.t = 200;
  for (let step = 0; step < 7; step++) {
    M.swarm.nextAt = nukeState.t;          // 强制到点，模拟时间推进
    M.updateSwarm(200);
    nukeState.t += FB + 1.6 * FPA;         // 假装过了一组的飞行时长
  }
  console.log(`  连推 7 次之后：在空 ${nukeState.missiles.length} 发 / ${M.swarmGroupCount()} 组`);
  ok(M.swarmGroupCount() <= 7 + 1, '组数不会无限增长（受 SWARM_GROUPS 约束）',
    `${M.swarmGroupCount()} 组`);
}

console.log(`\n${fail === 0 ? '全部通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
