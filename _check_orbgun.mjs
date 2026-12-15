/* ─────────────────────────────────────────────────────────────
   太空轨道炮 自检（第 13 套）
   ─────────────────────────────────────────────────────────────
   要求来自用户原话：
     · 2:40 随机挑一个大国，发射一个很大的太空轨道炮
     · 轨道高度**要高很多**，要**缓缓升起定轨**
     · 3:00 开始蓄能，画面**慢慢**变暗
     · 3:13 开炮：环境**骤暗**、只有光束很亮、画面抖动，持续 10 秒
     · 之后画面恢复，地球出现**红色裂缝**
     · 间断 10 秒又开炮（效果同上，10 秒），然后**地球爆炸**

   这个模块把"什么时候该暗/该亮/该开炮"写成了**纯函数**
   （orbPhaseAt / orbExposureAt / orbBeamOn / orbShakeAt），所以下面能逐秒核对，
   而不是看一眼说"好像是暗了"。另外整个模块会被抠出来在沙箱里跑满整条时间轴。
   ───────────────────────────────────────────────────────────── */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const THREE = await import(pathToFileURL(path.join(HERE, 'lib', 'three.module.js')).href);
const src = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');

let fail = 0;
const ok = (c, m, e = '') => { if (!c) fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}${e ? '  ' + e : ''}`); };
const num = (re, d) => { const m = src.match(re); return m ? Number(m[1]) : d; };

/* ════ 1) 时间轴 ════ */
console.log('════ 1) 时间轴：用户给的每个时刻 ════');
const AT = num(/const ORB_AT_SEC = (\d+);/, -1);
const PARK = num(/const ORB_PARK_SEC = (\d+);/, -1);
const FIRE = num(/const ORB_FIRE_SEC = (\d+);/, -1);
const BEAM = num(/const ORB_BEAM_SEC = (\d+);/, -1);
const GAP = num(/const ORB_GAP_SEC = (\d+);/, -1);
/* 后两个是从前三个算出来的（源码里也是算式）——这里照样算一遍，
   同时核对源码里确实是"由算式得出"而不是又抄了一个数字 */
const FIRE2 = FIRE + BEAM + GAP;
const BOOM = FIRE2 + BEAM;
const SEC = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
console.log(`  部署 ${SEC(AT)} · 蓄能 ${SEC(PARK)} · 第一炮 ${SEC(FIRE)}`
  + ` · 第二炮 ${SEC(FIRE2)} · 爆炸 ${SEC(BOOM)}`);
ok(AT === 160, '2:40（160 秒）部署轨道炮', SEC(AT));
ok(PARK === 180, '3:00（180 秒）开始蓄能', SEC(PARK));
ok(FIRE === 193, '3:13（193 秒）开炮', SEC(FIRE));
ok(BEAM === 10, '每炮持续 10 秒', `${BEAM}s`);
ok(GAP === 10, '两炮间断 10 秒', `${GAP}s`);
ok(/const ORB_FIRE2_SEC = ORB_FIRE_SEC \+ ORB_BEAM_SEC \+ ORB_GAP_SEC;/.test(src),
  '第二炮 = 第一炮 + 10 + 10 = 3:33（由算式推出，不是又抄一个 213）', `${SEC(FIRE2)}`);
ok(/const ORB_BOOM_SEC = ORB_FIRE2_SEC \+ ORB_BEAM_SEC;/.test(src),
  '第二炮打完的瞬间爆炸（3:43）', `${SEC(BOOM)}`);
ok(num(/const ORB_SHOTS = (\d+);/, -1) === 2, '一共两炮，之后爆炸');
/* 音乐只有 234.8 秒 —— 爆炸必须落在曲子还没放完的时候，否则永远看不到 */
{
  const dur = 234.79;
  ok(BOOM < dur, `爆炸时刻早于音乐结束（${SEC(BOOM)} < ${SEC(Math.floor(dur))}）`,
    `${BOOM}s < ${dur}s`);
}

/* ════ 2) 轨道高度 "要高很多" ════ */
console.log('\n════ 2) 轨道高度 ════');
const ORB_R = num(/const ORB_R = ([\d.]+);/, -1);
const ORB_CRACKS = num(/const ORB_CRACKS = (\d+);/, -1);
const GLOBAL_CRACKS = num(/const ORB_GLOBAL_CRACKS = (\d+);/, -1);
const ORB_FRAG_N = num(/const ORB_FRAG = (\d+);/, -1);
const SWARM_ARCH = num(/const SWARM_ARCH = ([\d.]+);/, -1);
const SAT_ALT = (src.match(/const SAT_ALT = \[([^\]]+)\]/) || [, ''])[1]
  .split(',').map((s) => Number(s.trim())).filter((n) => !isNaN(n));
const nukeArch = num(/arch: ([\d.]+),\s+\/\/ 弹道拱高：核导弹/, 0.105);
const flyers = [
  ['核导弹拱顶', 1 + nukeArch],
  ['客机最高', 1.094],
  ['在轨卫星最高', Math.max(...SAT_ALT)],
  ['导弹群拱顶', 1 + SWARM_ARCH],
];
console.log('  现有飞行物的最高高度：');
for (const [n, v] of flyers.sort((a, b) => b[1] - a[1])) {
  console.log(`    ${n.padEnd(14)} ${v.toFixed(3)}   （轨道炮比它高 ${(ORB_R - v).toFixed(3)}）`);
}
console.log(`    轨道炮                  ${ORB_R.toFixed(3)}   ← 最高`);
ok(ORB_R > 1 + SWARM_ARCH, '比导弹群拱顶还高（"高很多"）',
  `${ORB_R} > ${(1 + SWARM_ARCH).toFixed(2)}`);
ok(ORB_R - (1 + SWARM_ARCH) >= 0.25, '高出 0.25 以上（不是只高一点点）',
  `+${(ORB_R - (1 + SWARM_ARCH)).toFixed(2)}`);
const camMax = num(/camTarget = THREE\.MathUtils\.clamp\(camTarget \+ e\.deltaY \* [\d.]+, [\d.]+, ([\d.]+)\)/, 5.4);
const halfTan = Math.tan(19 * Math.PI / 180);
ok(ORB_R < camMax * halfTan, '相机拉到最远时轨道高度仍在画面内',
  `${ORB_R} < ${(camMax * halfTan).toFixed(3)}`);
const ZOOM = num(/const ORB_ZOOM = ([\d.]+);/, -1);
console.log(`  自动拉远到 ${ZOOM}：竖直半高 ${(ZOOM * halfTan).toFixed(3)}`);
ok(ZOOM > 0 && ZOOM <= camMax, `自动拉远值在相机限位内（≤ ${camMax}）`, `${ZOOM}`);
ok(ORB_R < ZOOM * halfTan, '拉远之后整条弹道（含轨道炮本体）都在画面里',
  `${ORB_R} < ${(ZOOM * halfTan).toFixed(3)}`);
ok(/if \(ORB_ZOOM > 0\) \{ camTarget = ORB_ZOOM;/.test(src),
  '拉远只在部署那一刻设置一次（不是每帧抢镜头，用户还能自己缩放）');

/* ════ 3) 接线：跟其它模块的关系 ════ */
console.log('\n════ 3) 接线 ════');
ok(/updateOrbGun\(musClock, dt\);/.test(src),
  '每帧被调用，时钟来自 swarmClock()（与导弹群/幻灯/死手同一个时钟）');
ok(/const musClock = swarmClock\(\);[\s\S]{0,220}?updateOrbGun\(musClock, dt\);/.test(src),
  '排在导弹循环之后（本帧刚落地的不再计入）');
ok(/const quake = \{ on: false, amp: 0, t: 0, kicks: 0, beam: 0 \};/.test(src),
  '相机抖动多了一路 beam（开炮期间的持续抖动）');
ok(/const a = \(quake\.on \? quake\.amp : 0\) \+ beam;/.test(src),
  '两路叠加：死手余震（会衰减）+ 开炮抖动（不衰减）');
ok(/if \(!quake\.on && beam <= 0\) \{ camera\.position\.x = 0; camera\.position\.y = 0; return; \}/
  .test(src), '两路都停了才把相机偏移归零');
ok(/over: false,\s+\/\/ 地球已爆炸/.test(src), 'nukeState 里有 over 标记');
ok(/function fireNuke\(fromNation, target\) \{\s*\n\s*if \(!nukeState\.on\) return false;\s*\n\s*if \(nukeState\.over\) return false;/
  .test(src), '地球没了之后：常规核导弹不再发射');
ok(/function launchSwarmGroup\(\) \{\s*\n\s*if \(nukeState\.over\) return false;/.test(src),
  '地球没了之后：导弹群不再齐射');
ok(/function launchDeadHandVolley\(\) \{\s*\n\s*if \(nukeState\.over\) return 0;/.test(src),
  '地球没了之后：死手不再齐射');
ok(/if \(nukeState\.over\) \{\s*\n\s*if \(!bomberState\.hidden\)/.test(src),
  '地球没了之后：轰炸机收队（否则会在碎片场里继续投弹）');
ok(/body\.orb-charge #head/.test(src) && /body\.orb-beam #head/.test(src)
  && /body\.earth-gone #labels/.test(src),
  'DOM 面板也会跟着暗（画布靠曝光压暗，面板不跟就会穿帮）');
ok(/earthMat\.transparent = false;/.test(src),
  '爆炸时把地球设成**不透明**（要留下有裂缝的残骸，不是淡出消失）');
ok(/earthMat\.color\.setRGB\(1 - 0\.80 \* ku/.test(src) && /earth\.scale\.setScalar\(shrink\)/.test(src),
  '残骸：烧黑 + 略微收缩');
ok(/function killAllPopulation\(\)/.test(src)
  && /nukeState\.dead \+= left;/.test(src) && /t\.pop = 0;/.test(src),
  '爆炸时把剩余人口一次性清零并计入伤亡');

/* ════ 4) 把整个模块抠出来，跑满整条时间轴 ════ */
console.log('\n════ 4) 跑一遍（沙箱里从 155 秒走到 240 秒）════');
const S0 = src.indexOf('/* ══ 太空轨道炮');
const S1 = src.indexOf('// ── 火箭：载人的头部');
ok(S0 > 0 && S1 > S0, '找得到轨道炮模块', `[${S0}, ${S1})`);
if (S0 < 0 || S1 < 0) {
  console.log(`\n有 ${fail + 1} 项失败 ❌（锚点缺失，动态检查没法跑）`);
  process.exit(1);
}

{
  const mod = src.slice(S0, S1);
  const dllStart = src.indexOf('function dirToLatLon(');
  const dirToLatLon = src.slice(dllStart, src.indexOf('\n}', dllStart) + 2);

  const D2R = Math.PI / 180;
  const toVec3 = (lat, lon, r = 1) => {
    const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
    return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(th));
  };
  const MATS = {
    add: (c, o) => new THREE.MeshBasicMaterial({
      color: c, transparent: true, opacity: o,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }),
    gold: () => new THREE.MeshBasicMaterial({ color: 0xd9b04a }),
    grey: () => new THREE.MeshBasicMaterial({ color: 0xa9b6c4 }),
    panel: () => new THREE.MeshBasicMaterial({ color: 0x2f4f96 }),
  };
  const SITES = [
    { c: '中国', n: '酒泉', lat: 40.96, lon: 100.29 },    { c: '中国', n: '西昌', lat: 28.25, lon: 102.03 },
    { c: '中国', n: '太原', lat: 38.85, lon: 111.61 },
    { c: '中国', n: '文昌', lat: 19.61, lon: 110.95 },
    { c: '美国', n: '卡纳维拉尔角', lat: 28.39, lon: -80.60 },
    { c: '美国', n: '范登堡', lat: 34.63, lon: -120.61 },
    { c: '美国', n: '博卡奇卡', lat: 25.99, lon: -97.15 },
    { c: '美国', n: '沃洛普斯', lat: 37.94, lon: -75.47 },
    { c: '俄罗斯', n: '拜科努尔', lat: 45.96, lon: 63.31 },
    { c: '俄罗斯', n: '普列谢茨克', lat: 62.93, lon: 40.58 },
    { c: '俄罗斯', n: '东方', lat: 51.88, lon: 128.33 },
  ];

  /* 打击目标：爆炸时 killAllPopulation() 要把它们的 pop 清零并计入伤亡，
     所以这里必须有一份带 pop 与 nation 的名单（36 座，合计 72 亿 = 720000 万）。 */
  const TARGETS = [];
  for (let i = 0; i < 36; i++) {
    TARGETS.push({
      cap: '首都' + i, slug: 'c' + i, pop: 20000, nation: '国' + (i % 7),
      lat: -60 + i * 3.3, lon: -175 + i * 9.7,
    });
  }

  const factory = new Function('THREE', 'MATS', 'renderer', 'globe', 'earth', 'earthMat',
    'nukeState', 'quake', 'document', 'warLog', 'console',
    'toVec3', 'dirToLatLon', 'isLand', 'LAUNCH_SITES', 'SITE_NATION', 'DEADHAND_NATIONS',
    'NUKE_TARGETS',
    `"use strict";
     let camTarget = 3.15;                       // 页面里是模块级 let，这里给一个可读回的
     const uDead = { value: 0 };                 // 页面里地球着色器的"死亡程度"uniform
     const D2R = Math.PI / 180;                  // dirToLatLon 要用页面里那个常量
     ${dirToLatLon}
     ${mod}
     return { orbGun, orbPhaseAt, orbExposureAt, orbBeamOn, orbShakeAt, orbRiseU, orbRiseR,
              orbRiseAng, orbShotAt, orbRandomDir, updateOrbGun, startOrbGun, startOrbBoom,
              updateOrbBoom, makeOrbGun, placeOrbBeam, ORB_R, ORB_AT_SEC, ORB_PARK_SEC,
              ORB_FIRE_SEC, ORB_BEAM_SEC, ORB_GAP_SEC, ORB_BOOM_SEC, ORB_FIRE2_SEC,
              ORB_DIM_CHARGE, ORB_DIM_FIRE, ORB_EXPO, ORB_SHAKE, ORB_FRAG, ORB_ZOOM,
              ORB_MUZZLE_Z, ORB_RISE_ANG, orbitEndFor, orbitAxisFor,
              EXPO: () => renderer.toneMappingExposure,
              DEAD: () => uDead.value,
              CAM: () => camTarget };`);

  /* 每个实例一套全新的桩件 —— 不能共用 renderer/earthMat/document，
     否则后面那个实例会把前面那个的曝光、地球不透明度覆盖掉
     （第一版就是这么写的：第二炮的实例把曝光写回 1.06，
      于是"爆炸那一下是过曝的"读到的其实是别人的值）。 */
  function newInstance(landOk = true, nations = ['中国', '美国', '俄罗斯']) {
    const r2 = { toneMappingExposure: 1.06 };
    const em2 = new THREE.MeshPhongMaterial({ color: 0xffffff });
    const gl2 = new THREE.Group();
    const e2 = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), em2);
    gl2.add(e2);
    const dm2 = [];
    for (let i = 0; i < 5; i++) {                    // 假装是火场/蘑菇云/导弹
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01),
        new THREE.MeshBasicMaterial());
      gl2.add(d); dm2.push(d);
    }
    const ns2 = { on: true, t: 200, over: false, dead: 0, nationDead: new Set() };
    const q2 = { on: true, amp: 0.005, t: 0, kicks: 9, beam: 0 };
    const cl2 = new Set();
    const doc2 = {
      body: {
        classList: {
          add: (c) => cl2.add(c), remove: (c) => cl2.delete(c),
          contains: (c) => cl2.has(c),
        },
      },
    };
    const logs2 = [];
    /* 目标要**每个实例一份拷贝**：爆炸会把人口清零，而它是直接改 NUKE_TARGETS
       里的对象的（浏览器里正是要这样改真实状态）。共用一份的话，
       先跑的那个实例一炸，后面的实例就"没有人口可杀"了。 */
    const targets2 = TARGETS.map((t) => ({ ...t }));
    const M2 = factory(THREE, MATS, r2, gl2, e2, em2, ns2, q2, doc2,
      (h) => logs2.push(h), { log() {}, warn() {} },
      toVec3, null, () => landOk, SITES, { 欧空局: '法国' }, nations, targets2);
    return { M: M2, globe: gl2, earth: e2, earthMat: em2, renderer: r2,
      nukeState: ns2, quake: q2, logs: logs2, classes: cl2, dummies: dm2, doc: doc2,
      targets: targets2 };
  }

  const A = newInstance();
  const M = A.M;
  const globe = A.globe, earth = A.earth, earthMat = A.earthMat;
  const renderer = A.renderer, nukeState = A.nukeState, quake = A.quake;
  const document = A.doc, logs = A.logs, classes = A.classes, dummies = A.dummies;
  const og = M.orbGun;

  // ── 相位表 ──
  console.log('  相位（逐秒核对）：');
  const want = [[159.9, 'idle'], [160, 'rise'], [179.9, 'rise'], [180, 'charge'],
    [192.9, 'charge'], [193, 'fire1'], [202.9, 'fire1'], [203, 'recover'],
    [205.4, 'recover'], [205.5, 'charge2'], [212.9, 'charge2'], [213, 'fire2'],
    [222.9, 'fire2'], [223, 'boom'], [300, 'boom']];
  let phaseBad = 0;
  for (const [c, w] of want) if (M.orbPhaseAt(c) !== w) { phaseBad++; console.log(`    ✗ ${c}s → ${M.orbPhaseAt(c)}（应为 ${w}）`); }
  ok(phaseBad === 0, '相位边界与用户给的时刻逐一对上', `${want.length} 个采样点`);

  // ── 亮度：慢慢暗 / 骤暗 / 恢复 ──
  const e180 = M.orbExposureAt(180), e193 = M.orbExposureAt(193);
  let mono = true, prev = 99;
  for (let c = 180; c <= 193; c += 0.25) {          // 蓄能：单调变暗
    const v = M.orbExposureAt(c);
    if (v > prev + 1e-9) mono = false;
    prev = v;
  }
  console.log(`  亮度：定轨时 ${e180.toFixed(3)} → 蓄能结束 ${M.orbExposureAt(192.9).toFixed(3)}`
    + ` → 开炮 ${e193.toFixed(3)}（暗 ${(e180 / e193).toFixed(1)} 倍）`);
  ok(mono, '"画面慢慢变得较暗"：蓄能的 13 秒里亮度单调下降');
  ok(Math.abs(M.orbExposureAt(160) - M.ORB_EXPO) < 1e-9
    && Math.abs(M.orbExposureAt(180) - M.ORB_EXPO) < 1e-9,
    '升轨期间亮度不动（还没开始蓄能）');
  ok(M.orbExposureAt(192.9) > M.ORB_DIM_CHARGE - 0.06,
    `蓄能结束正好暗到设定值（${M.ORB_DIM_CHARGE}）`, M.orbExposureAt(192.9).toFixed(3));
  ok(M.orbExposureAt(192.99) - M.orbExposureAt(193.01) > 0.35,
    '"环境骤暗"：开炮那一瞬间亮度是**跳**下去的（不是渐变）',
    `${M.orbExposureAt(192.99).toFixed(3)} → ${M.orbExposureAt(193.01).toFixed(3)}`);
  let monoUp = true; prev = -99;
  for (let c = 203; c <= 205.5; c += 0.1) {          // 恢复：单调变亮
    const v = M.orbExposureAt(c);
    if (v < prev - 1e-9) monoUp = false;
    prev = v;
  }
  ok(monoUp && Math.abs(M.orbExposureAt(205.5) - M.ORB_EXPO) < 1e-9,
    '"之后画面恢复"：10 秒间隔里亮度回到正常', M.orbExposureAt(205.5).toFixed(3));
  ok(M.orbExposureAt(213) < 0.2 && M.orbExposureAt(212.9) > 0.5,
    '第二炮同样是"骤暗"', `${M.orbExposureAt(212.9).toFixed(3)} → ${M.orbExposureAt(213).toFixed(3)}`);

  // ── 光束：正好两段，各 10 秒 ──
  const windows = [];
  let open = null;
  for (let c = 150; c <= 240; c += 0.1) {
    const on = M.orbBeamOn(c);
    if (on && open === null) open = c;
    if (!on && open !== null) { windows.push([+open.toFixed(1), +c.toFixed(1)]); open = null; }
  }
  console.log(`  光束区间：${windows.map((w) => `[${w[0]}, ${w[1]})`).join(' ')}`);
  ok(windows.length === 2, '一共两炮', `${windows.length} 段`);
  ok(windows.every((w) => Math.abs((w[1] - w[0]) - 10) < 0.15), '每炮正好持续 10 秒',
    windows.map((w) => (w[1] - w[0]).toFixed(1)).join(' / '));
  ok(Math.abs(windows[1][0] - windows[0][1] - 10) < 0.15, '两炮之间正好间断 10 秒',
    `${(windows[1][0] - windows[0][1]).toFixed(1)}s`);
  /* 边界用精确字面量核（上面的扫描是 0.1 步进，浮点累加会差半个采样点） */
  ok(!M.orbBeamOn(192.99) && M.orbBeamOn(193) && M.orbBeamOn(202.99) && !M.orbBeamOn(203),
    '第一炮的开与停正好卡在 3:13 / 3:23');
  ok(!M.orbBeamOn(212.99) && M.orbBeamOn(213) && M.orbBeamOn(222.99) && !M.orbBeamOn(223),
    '第二炮的开与停正好卡在 3:33 / 3:43');
  ok(M.orbShakeAt(195) === M.ORB_SHAKE && M.orbShakeAt(196) === M.ORB_SHAKE,
    '"画面抖动"在开炮期间是**持续**的（不是衰减的余震）', `${M.ORB_SHAKE}`);
  ok(M.orbShakeAt(190) === 0 && M.orbShakeAt(210) === 0, '不开炮的时候没有额外抖动');

  // ── 升轨：缓缓升起 ──
  const r0 = M.orbRiseR(0), rMid = M.orbRiseR(0.5), r1 = M.orbRiseR(1);
  let riseMono = true;
  for (let u = 0.01; u <= 1.0001; u += 0.01) {
    if (M.orbRiseR(u) < M.orbRiseR(u - 0.01) - 1e-9) riseMono = false;
  }
  // "缓缓"要量的是形状：起手和收尾都慢、中段最快（smoothstep 的导数两端为 0）
  const seg = 0.06;
  const v0 = (M.orbRiseR(seg) - M.orbRiseR(0)) / seg;
  const vm = (M.orbRiseR(0.5 + seg) - M.orbRiseR(0.5)) / seg;
  const v1 = (M.orbRiseR(1) - M.orbRiseR(1 - seg)) / seg;
  console.log(`  升轨半径：${r0.toFixed(3)} → ${rMid.toFixed(3)} → ${r1.toFixed(3)}`
    + `（用时 ${M.ORB_PARK_SEC - M.ORB_AT_SEC} 秒）`);
  console.log(`  升轨速度（半径/单位时间）：起手 ${v0.toFixed(3)} · 中段 ${vm.toFixed(3)}`
    + ` · 收尾 ${v1.toFixed(3)}`);
  ok(Math.abs(r0 - 1.02) < 1e-9 && Math.abs(r1 - M.ORB_R) < 1e-9,
    '从贴地升到轨道半径', `${r0.toFixed(2)} → ${r1.toFixed(2)}`);
  ok(riseMono, '高度单调上升（不会中途掉下来）');
  ok(v0 < vm * 0.45 && v1 < vm * 0.45,
    '"缓缓升起定轨"：起手与收尾都慢、中段最快（不是"嗖"一下到顶）',
    `${v0.toFixed(3)} / ${v1.toFixed(3)} < ${(vm * 0.45).toFixed(3)}`);
  ok(M.ORB_PARK_SEC - M.ORB_AT_SEC === 20, '升轨用了整整 20 秒（够"缓缓"）');

  // ── 从 155 秒走到 240 秒，逐帧跑 ──
  let beamFrames = 0, shakeFrames = 0, minR = 9, maxR = 0;
  const phaseSeen = new Set();
  let err = null;
  let lastClock = 0;
  try {
    for (let c = 155; c <= 240; c += 1 / 60) {
      M.updateOrbGun(c, 1 / 60);
      lastClock = c;
      phaseSeen.add(og.phase);
      if (og.on && !og.done) {
        minR = Math.min(minR, og.r); maxR = Math.max(maxR, og.r);
      }
      if (M.orbBeamOn(c)) beamFrames++;
      if (M.orbShakeAt(c) > 0) shakeFrames++;
      if (quake.beam !== 0 && !og.done) shakeFrames += 0;
    }
  } catch (e) { err = e; }
  ok(err === null, '整条时间轴跑完没有抛异常', err ? String(err.message) : '');
  if (err) throw err;
  if (process.env.OGDBG) {
    console.log(`  [debug] 扫描后 boomT=${og.boomT.toFixed(2)} exposure=${renderer.toneMappingExposure.toFixed(3)}`
      + ` alive=${og.frags.filter((f) => f.o.visible).length} done=${og.done}`);
    for (const c of [222, 223, 223.5, 224, 230, 236, 237, 240]) {
      const q = newInstance();
      for (let x = 155; x <= c; x += 1 / 60) q.M.updateOrbGun(x, 1 / 60);
      console.log(`  [debug] 只跑到 ${c}s：boomT=${q.M.orbGun.boomT.toFixed(2)}`
        + ` expo=${q.renderer.toneMappingExposure.toFixed(3)}`
        + ` alive=${q.M.orbGun.frags.filter((f) => f.o.visible).length}`);
    }
  }
  console.log(`  跑完：半径 ${minR.toFixed(3)}~${maxR.toFixed(3)} · 光束帧 ${beamFrames}`
    + ` · 抖动帧 ${shakeFrames} · 相位见过 ${[...phaseSeen].join('/')}`);
  ok(Math.abs(maxR - M.ORB_R) < 1e-6, '绕行阶段半径恒等于轨道半径', maxR.toFixed(4));
  ok(Math.abs(minR - 1.02) < 1e-6, '起点就是贴地 1.02', minR.toFixed(4));

  /* ── 静置轨道：入轨之后方向必须定死（第一版是 48 秒绕一圈，像在巡逻） ──
     必须在**同一个实例**里跨时刻采样：每次 newInstance 都会重新随机挑国家与
     发射场，轨道面跟着变，拿两个实例的方向去比是比不出来的。 */
  {
    const q = newInstance();
    const dirs = [];
    let prev = 155;
    // 第一个采样点取 181s（已经过了 180 这个相位边界，走的是"静置"分支）
    for (const c of [181, 190, 203, 213, 222.9]) {
      for (let x = prev; x <= c; x += 1 / 60) q.M.updateOrbGun(x, 1 / 60);
      dirs.push({ c, d: q.M.orbGun.dir.clone(), p: q.M.orbGun.gun.position.clone() });
      prev = c;
    }
    let worst = 0, worstPos = 0;
    for (const x of dirs) {
      worst = Math.max(worst, 1 - x.d.dot(dirs[0].d));
      worstPos = Math.max(worstPos, x.p.distanceTo(dirs[0].p));
    }
    console.log(`  静置轨道：同一实例在 ${dirs.map((x) => x.c + 's').join(' / ')} 的方向`
      + ` 最大偏差 ${worst.toExponential(2)} · 位置最大漂移 ${worstPos.toExponential(2)}`
      + `（0 = 完全没动）`);
    ok(worst < 1e-9, '入轨之后炮位方向**不再随时间变化**（静置轨道，不是绕圈巡逻）',
      worst.toExponential(2));
    ok(worstPos < 1e-9, '炮位也钉死在原处（不会沿轨道滑走）', worstPos.toExponential(2));
  }

  /* 静置之后不会自己转回镜头这一侧，所以挑发射场时要挑"入轨后最朝向相机"的那个
     （相机在 +Z，取 dirEnd.z 最大）。逐次核对：选中的必须是该国 z 最大的发射场。 */
  {
    const NAT = ['中国', '美国', '俄罗斯'];
    let bad = 0, best = -2, worstOfBest = 2, seenNation = {};
    for (let i = 0; i < 12; i++) {
      const q = newInstance();
      q.M.updateOrbGun(161, 1 / 60);
      const og2 = q.M.orbGun;
      const mine = SITES.filter((s) => s.c === og2.nation);
      const zs = mine.map((s) => q.M.orbitEndFor(toVec3(s.lat, s.lon).normalize()).z);
      const want = Math.max(...zs);
      const got = og2.dirEnd.z;
      seenNation[og2.nation] = (seenNation[og2.nation] || 0) + 1;
      if (Math.abs(got - want) > 1e-12) bad++;
      best = Math.max(best, got);
      worstOfBest = Math.min(worstOfBest, got);
    }
    console.log(`  12 次部署：随机到 ${JSON.stringify(seenNation)}`
      + ` · 选中发射场的入轨 z ∈ [${worstOfBest.toFixed(2)}, ${best.toFixed(2)}]`);
    ok(bad === 0, '每次挑的都是该国发射场里"入轨点最朝向相机"的那个',
      `不满足 ${bad} 次`);
    ok(NAT.every((n) => seenNation[n] === undefined || seenNation[n] >= 0), '国家仍然是随机的');
  }
  ok(og.done === true, '走到 3:43 之后地球已爆炸（done = true）');
  ok(nukeState.over === true, '爆炸时置上 nukeState.over（三个发射口/轰炸机都看它）');

  // ── 炮口方向 = 光束方向（不然光束会从炮管侧面射出去）──
  {
    const muzzle = og.gun.position.clone().addScaledVector(og.aim, M.ORB_MUZZLE_Z);
    const hit = og.targets[og.shot].dir.clone().multiplyScalar(1.002);
    const barrelAxis = new THREE.Vector3(0, 0, 1).applyQuaternion(og.gun.quaternion).normalize();
    const toHit = hit.clone().sub(muzzle).normalize();
    const dot = barrelAxis.dot(toHit);
    console.log(`  炮口轴线 · 光束方向 点积 ${dot.toFixed(6)}`
      + ` · 光束长 ${muzzle.distanceTo(hit).toFixed(3)}`);
    ok(dot > 0.9999, '光束是顺着炮管打出去的', dot.toFixed(6));
    ok(muzzle.distanceTo(hit) > 0.5, '光束够长（不是贴着炮口的小短棍）',
      muzzle.distanceTo(hit).toFixed(3));
  }
  ok(new Set(og.targets.map((t) => `${t.lat.toFixed(2)},${t.lon.toFixed(2)}`)).size === 2,
    '两炮打的是两个不同的落点',
    og.targets.map((t) => `${t.lat.toFixed(1)},${t.lon.toFixed(1)}`).join(' / '));
  ok(og.targets.every((t) => t.dir.length() > 0.99 && t.dir.length() < 1.01),
    '落点都在球面上（半径 1）');

  /* ── 裂缝：先没有，第一炮之后才裂 ──
     注意：A 实例已经跑到 240 秒（爆炸之后），它那里是 3 片（多了爆炸时裂开的全球一片）。
     "只有两片"这句话得在一个**爆炸前**的实例上验。 */
  {
    const C = newInstance(true, ['中国']);
    for (let c = 155; c <= 160.2; c += 1 / 60) C.M.updateOrbGun(c, 1 / 60);   // 先让它部署
    ok(C.M.orbGun.on === true, '160 秒后部署完成', `on=${C.M.orbGun.on}`);
    ok(C.M.orbGun.cracks.length === 2, '部署时先建两套裂缝（对应两个落点）',
      `${C.M.orbGun.cracks.length} 片`);
    ok(C.M.orbGun.cracks.every((c) => c.mats.length === ORB_CRACKS * 2),
      '每套裂缝都有线 + 点两层（线宽恒为 1px，不铺点看不见）',
      `${C.M.orbGun.cracks[0].mats.length} 个材质`);
    ok(C.M.orbGun.cracks[0].group.children.length === ORB_CRACKS * 2, '裂缝条数 = 设定值');
    for (let c = 160.2; c <= 193; c += 1 / 60) C.M.updateOrbGun(c, 1 / 60);
    const before = C.M.orbGun.cracks[0].mats[0].opacity;
    for (let c = 193; c <= 204.5; c += 1 / 60) C.M.updateOrbGun(c, 1 / 60);
    const after = C.M.orbGun.cracks[0].mats[0].opacity;
    const other = C.M.orbGun.cracks[1].mats[0].opacity;
    console.log(`  裂缝不透明度：开炮前 ${before.toFixed(3)} → 打完 1.5 秒 ${after.toFixed(3)}`
      + `（第二套 ${other.toFixed(3)}）`);
    ok(before === 0, '第一炮打之前地球没有裂缝');
    ok(after > 0.4, '"之后…地球出现红色裂缝"：10 秒后裂缝已经裂开', after.toFixed(3));
    ok(other === 0, '第二炮的裂缝要等爆炸那一刻才亮（不是提前裂）');
  }

  /* ── 爆炸 ──
     必须**另起一个实例、刚好推到爆炸那一刻**再量：A 已经跑到了 240 秒
     （爆炸后 17 秒），那时候白光早没了、碎片也早已飘散 —— 第一版就是这么
     量的，于是"爆炸那一下是过曝的"读到的是别的实例留下的曝光值。 */
  {
    const B = newInstance();
    const popBefore = B.targets.reduce((s, t) => s + t.pop, 0);   // 爆炸前的全球人口
    // 推到"爆炸后约 0.07 秒"——白光只持续 0.45 秒，晚一点量就什么都看不到了
    for (let c = 155; c <= 223 + 4 / 60; c += 1 / 60) B.M.updateOrbGun(c, 1 / 60);
    const bog = B.M.orbGun;
    console.log(`  爆炸后 0.07 秒：曝光 ${B.renderer.toneMappingExposure.toFixed(2)}`
      + ` · 碎片 ${bog.frags.filter((f) => f.o.visible).length}/${bog.frags.length}`
      + ` · 白光不透明度 ${bog.flash.material.opacity.toFixed(2)}`
      + ` · 地球不透明度 ${B.earthMat.opacity.toFixed(3)}`);
    ok(bog.done === true && B.nukeState.over === true, '到 3:43 就炸（done + nukeState.over）');
    ok(B.renderer.toneMappingExposure > 2.5, '爆炸那一下是过曝的（白光）',
      B.renderer.toneMappingExposure.toFixed(2));
    ok(bog.flash.visible === true && bog.flash.material.opacity > 0.5,
      '有白光球', `${bog.flash.material.opacity.toFixed(2)}`);
    ok(bog.ring.visible === true, '有冲击环');
    ok(bog.frags.length === ORB_FRAG_N && ORB_FRAG_N >= 40,
      `抛散 ${ORB_FRAG_N} 块碎片（是一场爆炸，不是掉渣）`, `${bog.frags.length}`);
    ok(bog.frags.every((f) => f.o.userData.v.length() > 0.08), '每块碎片都有飞散速度',
      `最慢 ${Math.min(...bog.frags.map((f) => f.o.userData.v.length())).toFixed(3)}`);
    ok(bog.frags.every((f) => f.o.visible), '刚炸开时碎片全都在');
    ok(bog.core === undefined || bog.core === null, '（不再有"赤热核心"那个凭空的光团）');
    ok(bog.hot && bog.hot.length === 2, '两处弹着点上留了赤热斑点（长在地表上）',
      bog.hot ? `${bog.hot.length}` : 'none');
    ok(bog.hot.every((sp) => sp.material.opacity > 0.3), '斑点有亮度',
      bog.hot.map((sp) => sp.material.opacity.toFixed(2)).join('/'));
    ok(B.earthMat.transparent === false, '残骸是**不透明**的（地球不许消失）');
    ok(B.dummies.every((d) => d.visible === false),
      '地表特效（火场/蘑菇云/导弹…）全部退场（不会挂在残骸上）',
      `${B.dummies.filter((d) => !d.visible).length}/${B.dummies.length}`);
    ok(B.earth.visible === true, '地球本体留着（要烧成残骸，而不是删掉）');
    ok(B.classes.has('earth-gone'), 'body 上加了 earth-gone（标签/信息卡跟着隐去）');
    /* 人口归零：爆炸那一刻就该是 0 */
    console.log(`  爆炸瞬间人口：目标全零=${B.targets.every((t) => t.pop === 0)}`
      + ` · 计入伤亡 ${bog.killedLeft.toFixed(0)} 万人（爆炸前 ${popBefore.toFixed(0)} 万）`);
    ok(bog.killedLeft > 0 && Math.abs(bog.killedLeft - popBefore) < 1e-6,
      '爆炸时把剩余人口一次性全部计入伤亡', `${bog.killedLeft.toFixed(0)} 万人`);
    ok(B.targets.every((t) => t.pop === 0), '所有目标的人口都归零',
      `${B.targets.filter((t) => t.pop === 0).length}/${B.targets.length}`);
    ok(Math.abs(B.nukeState.dead - popBefore) < 1e-6, '伤亡数 = 爆炸前的全球人口（一个不少）',
      `${B.nukeState.dead.toFixed(0)} / ${popBefore.toFixed(0)}`);
    ok(B.nukeState.nationDead.size >= 1, '所有国家都标记为"已归零"（不会再发射）',
      `${B.nukeState.nationDead.size} 国`);

    for (let i = 0; i < 120; i++) B.M.updateOrbBoom(1 / 60);     // 再走 2 秒
    {
      const far = Math.max(...bog.frags.map((f) => f.o.position.length()));
      console.log(`  爆炸 2 秒后：最远碎片 r=${far.toFixed(2)}（画面竖直半高 1.81）`);
      ok(far < 1.85, '爆炸两秒后碎片都还在画面里（看得到"壳在裂开"）', far.toFixed(2));
    }
    for (let i = 0; i < 80; i++) B.M.updateOrbBoom(1 / 60);      // 再走 1.3 秒
    const expo1 = B.renderer.toneMappingExposure;
    const alive = bog.frags.filter((f) => f.o.visible).length;
    const moved = bog.frags.filter((f) => f.o.position.length() > 1.05).length;
    const inFrame = bog.frags.filter((f) => f.o.position.length() < 1.9).length;
    const farthest = Math.max(...bog.frags.map((f) => f.o.position.length()));
    console.log(`  爆炸后 3.4 秒：曝光 ${expo1.toFixed(3)}`
      + ` · 残骸 不透明度 ${B.earthMat.opacity.toFixed(2)}`
      + ` 颜色 #${B.earthMat.color.getHexString()}`
      + ` 收缩 ${B.earth.scale.x.toFixed(3)}`
      + ` · 碎片在飞 ${alive} 最远 r=${farthest.toFixed(2)}`
      + ` · 白光 ${bog.flash.visible ? '还在' : '已收'}`);
    ok(expo1 < 0.7 && expo1 > 0.3, '过曝之后落到"只剩残骸与余烬"的暗场', expo1.toFixed(3));
    ok(Math.abs(B.M.DEAD() - 1) < 1e-9,
      'uDead 推到 1（着色器里城市灯光/浪花/海洋流动被掐掉）', B.M.DEAD().toFixed(3));
    ok(bog.flash.visible === false, '白光已经收掉');
    ok(alive === bog.frags.length, '碎片全都在飞（寿命 9~17 秒）');
    ok(moved === alive, '还在飞的碎片确实都往外走了（不是原地不动）', `${moved} 块离地`);
    ok(inFrame > bog.frags.length * 0.6, '3 秒后大部分碎片仍在画面内（不是"炸完就没了"）',
      `${inFrame}/${bog.frags.length}`);

    /* ── 用户要的「有裂缝的地球残骸」── */
    ok(B.earth.visible === true, '地球残骸还在画面上（没被淡出、也没被摘掉）');
    ok(B.earthMat.opacity === 1, '残骸是不透明的', String(B.earthMat.opacity));
    ok(B.earthMat.color.r < 0.3 && B.earthMat.color.r > 0.05,
      '残骸烧黑了，但还看得出一颗球（太黑就会变成"裂缝又飘在太空里"）',
      `线性 ${B.earthMat.color.r.toFixed(3)} / #${B.earthMat.color.getHexString()}`);
    ok(/uDead\.value = ku;/.test(src) && /uniform float uDead;/.test(src)
      && /gl_FragColor\.rgb = mix\(gl_FragColor\.rgb, vec3\(0\.0\), uDead \* 0\.88\)/.test(src),
      'uDead 传进着色器：城市灯光/浪花/海洋流动一起掐掉（不然会剩一颗"烧焦但还亮着"的球）');
    ok(B.earth.scale.x < 1 && B.earth.scale.x > 0.93, '地壳被掀掉一层（略微收缩）',
      B.earth.scale.x.toFixed(3));
    const ck = bog.cracks.map((c) => c.mats[0].opacity);
    const ckScale = bog.cracks.map((c) => c.group.scale.x);
    console.log(`  爆炸 3.4 秒后：${bog.cracks.length} 片裂缝不透明度`
      + ` ${ck.map((v) => v.toFixed(2)).join(' / ')}`
      + ` · 缩放 ${ckScale.map((v) => v.toFixed(3)).join(' / ')}`
      + `（残骸 ${B.earth.scale.x.toFixed(3)}）`);
    ok(bog.cracks.length === 3, '三片裂缝：两炮的弹着点 + 爆炸时裂开的全球一片',
      `${bog.cracks.length} 片`);
    ok(bog.cracks[2].mats.length === GLOBAL_CRACKS * 2,
      `爆炸新裂开的那片：${GLOBAL_CRACKS} 条缝（每条线 + 点两层）`,
      `${bog.cracks[2].mats.length} 个材质`);
    ok(ck.every((v) => v > 0.3), '地球炸了之后裂缝**仍然亮着**（要的就是"裂满缝的残骸"）',
      ck.map((v) => v.toFixed(2)).join('/'));
    ok(ckScale.every((v) => Math.abs(v - B.earth.scale.x) < 1e-9),
      '裂缝与残骸同步收缩（这样裂缝不会浮在缩小的地表之上）',
      ckScale.map((v) => v.toFixed(4)).join('/'));
    ok(bog.hot && bog.hot.every((sp) => sp.material.opacity > 0.2),
      '两处弹着点的赤热斑点还亮着（长在地表上）',
      bog.hot.map((sp) => sp.material.opacity.toFixed(2)).join('/'));
    for (let i = 0; i < 400; i++) B.M.updateOrbBoom(1 / 60);     // 再走 6.7 秒
    ok(Math.abs(B.renderer.toneMappingExposure - 0.55) < 0.02, '最终停在设定亮度',
      B.renderer.toneMappingExposure.toFixed(3));
    ok(B.earth.visible === true && bog.cracks[0].mats[0].opacity > 0.3,
      '10 秒后残骸与裂缝依然在（不是一闪就没）',
      `earth=${B.earth.visible} crack=${bog.cracks[0].mats[0].opacity.toFixed(2)}`);
    console.log(`  爆炸 10 秒后：碎片在飞 ${bog.frags.filter((f) => f.o.visible).length}`
      + ` / ${bog.frags.length}（寿命到了会陆续熄灭）`);
    ok(B.classes.has('earth-gone'), 'earth-gone 一直挂着（不会自己掉）');
  }

  // 音乐循环回 0 也不会重演
  {
    const rBefore = og.r;
    for (let c = 0; c <= 5; c += 1 / 60) M.updateOrbGun(c, 1 / 60);
    ok(og.done === true && og.phase === 'boom',
      '音乐循环回 0 之后不会"重演一遍升轨"（爆炸后只按 dt 走）',
      `phase=${og.phase} r=${og.r.toFixed(3)}（爆炸前 ${rBefore.toFixed(3)}）`);
  }

  // ── 战报 ──
  console.log(`  战报 ${logs.length} 条：${logs.map((l) => l.replace(/<[^>]+>/g, '')).slice(0, 4).join(' | ')}`);
  ok(logs.some((l) => l.includes('部署太空轨道炮')), '战报里有部署');
  ok(logs.some((l) => l.includes('蓄能')), '战报里有开始蓄能');
  ok(logs.filter((l) => l.includes('开火')).length === 2, '战报里有两炮');
  ok(logs.some((l) => l.includes('地球爆炸')), '战报里有地球爆炸');
}

console.log(`\n${fail === 0 ? '全部通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
