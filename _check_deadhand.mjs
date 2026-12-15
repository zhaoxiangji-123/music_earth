/* ─────────────────────────────────────────────────────────────
   死手系统（Dead Hand）自检（第 12 套）
   ─────────────────────────────────────────────────────────────
   要求来自用户原话：
     · 音乐第 2:30（150 秒）触发
     · 中美俄三个超级大国**同时各打 30 发**，打向各处
     · 速度与核弹一样
     · 弹道和洲际导弹群一样高（拱高 0.38 → 拱顶 r = 1.38）
     · 这三个国家**停止发射常规核导弹**
     · 每 20 秒一轮
     · 地球在这些弹落地时开始震荡

   验法与其它套件一致：能从源码量的就量，能跑的就**把页面里那段源码
   原样抠出来**在这个 Node 沙箱里跑（不是重写一遍数学）。
   这里额外验了三件容易写错的事：
     ① 死手弹不能计入"在空核导弹"，否则 90 发会把阶梯永久顶满；
     ② 抖的必须是**相机**而不是 globe —— 标签是用相机投影的，
        抖地球会让标签和地球脱节；
     ③ 一轮 90 发落地不能逐发写战报（左侧面板会在几秒内被刷空）。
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

/* ════ 1) 触发条件与规模 ════ */
console.log('════ 1) 触发条件与规模 ════');
const AT = num(/const DEADHAND_AT_SEC = (\d+);/, -1);
const SIZE = num(/const DEADHAND_SIZE = (\d+);/, -1);
const INTERVAL = num(/const DEADHAND_INTERVAL = (\d+);/, -1);
const NATIONS = (src.match(/const DEADHAND_NATIONS = \[([^\]]*)\];/) || [, ''])[1]
  .split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
console.log(`  第 ${AT} 秒（${Math.floor(AT / 60)}:${String(AT % 60).padStart(2, '0')}）触发`
  + ` · 每国 ${SIZE} 发 · 每 ${INTERVAL} 秒一轮`);
console.log(`  参战国：${NATIONS.join(' / ')}`);
ok(AT === 150, '触发时间 = 150 秒（音乐 2:30）', `${AT}s = ${Math.floor(AT / 60)}:${AT % 60}`);
ok(SIZE === 30, '每国一次 30 发', `${SIZE}`);
ok(INTERVAL === 20, '每 20 秒一轮', `${INTERVAL}s`);
ok(NATIONS.length === 3 && NATIONS.includes('中国') && NATIONS.includes('美国')
  && NATIONS.includes('俄罗斯'), '参战国正好是中美俄三家', NATIONS.join('/'));
ok(/if \(clock < DEADHAND_AT_SEC\) return;/.test(src),
  '按音乐时钟判断（clock 来自 swarmClock()，与导弹群/幻灯同一个时钟）');
ok(/const musClock = swarmClock\(\);/.test(src) && /updateDeadHand\(musClock\);/.test(src),
  'updateDeadHand 每帧被调用，用的就是那个音乐时钟');
ok(/deadHand\.nextAt = nukeState\.t;/.test(src),
  '触发那一刻 nextAt 立即到点（不是等到 150+20 才打第一轮）');

/* ════ 2) 弹道：和导弹群同高、和核弹同速 ════ */
console.log('\n════ 2) 弹道高度与速度 ════');
const SWARM_ARCH = num(/const SWARM_ARCH = ([\d.]+);/, -1);
const FB = num(/const FLIGHT_BASE = ([\d.]+);/, -1);
const FPA = num(/const FLIGHT_PER_ARC = ([\d.]+);/, -1);
ok(/arch: SWARM_ARCH,/.test(src),
  '死手弹的拱高直接引用 SWARM_ARCH（不是另写一个数字 → 一定和导弹群同高）',
  `SWARM_ARCH = ${SWARM_ARCH}`);
ok(/const dur = FLIGHT_BASE \+ total \* FLIGHT_PER_ARC;/.test(src),
  '航时用核导弹同一组常量（flightK = 1 → 速度完全一致）',
  `dur = ${FB} + 角 × ${FPA}`);

/* 用页面自己的 missilePos 复算拱顶 */
const mpSrc = src.slice(src.indexOf('const _mpA = new THREE.Vector3();'),
  src.indexOf('/* ── 发射一枚核导弹 ── */'));
const missilePos = new Function('THREE', `"use strict";\n${mpSrc}\nreturn missilePos;`)(THREE);
{
  const from = new THREE.Vector3(1, 0.2, 0.3).normalize();
  const to = new THREE.Vector3(-0.5, 0.1, -0.8).normalize();
  const axis = new THREE.Vector3().crossVectors(from, to).normalize();
  const total = Math.acos(THREE.MathUtils.clamp(from.dot(to), -1, 1));
  const m = { from, axis, total };
  let top = 0, minR = 9, topNuke = 0;
  for (let i = 0; i <= 400; i++) {
    const u = i / 400;
    const r = missilePos(m, u, new THREE.Vector3(), SWARM_ARCH).length();
    top = Math.max(top, r); minR = Math.min(minR, r);
    topNuke = Math.max(topNuke, missilePos(m, u, new THREE.Vector3()).length());
  }
  const dur = FB + total * FPA;
  console.log(`  复算：死手弹 r ∈ [${minR.toFixed(4)}, ${top.toFixed(4)}]`
    + ` · 跨洲航时 ${dur.toFixed(1)}s · 核导弹拱顶 ${topNuke.toFixed(4)}`);
  ok(Math.abs(top - (1 + SWARM_ARCH)) < 1e-6, '拱顶 = 导弹群的拱顶（1.38）', top.toFixed(6));
  ok(top > topNuke, '比核导弹高（与导弹群同层，是全场最高的那层）',
    `${top.toFixed(3)} > ${topNuke.toFixed(3)}`);
  ok(minR >= 1 - 1e-9, '起飞与落地都贴地（min r ≥ 1）', minR.toFixed(6));
}

/* ════ 3) 接入点：不能顶满阶梯 / 三国停火 / 抖的是相机 ════ */
console.log('\n════ 3) 接入点 ════');
const cln = (src.match(/function countLiveNuke\(\)[\s\S]{0,420}?\n\}/) || [''])[0];
ok(/!m\.swarm && !m\.dead/.test(cln),
  '在空核导弹的计数排除死手弹（否则一轮 90 发把阶梯永久顶满）');

const aliveBlock = (src.match(/const alive = NATIONS\.filter\(\(n\) => \{[\s\S]{0,400}?\}\);/)
  || [''])[0];
ok(/deadHand\.on && DEADHAND_NATIONS\.includes\(n\)/.test(aliveBlock),
  '死手系统启动后，中美俄被排除在"常规发射国"之外（停止发射核导弹）');
ok(/return false;/.test(aliveBlock), '被排除的写法是真的 return false（不是空语句）');

const impact = (src.match(/function nukeImpact\(m\) \{[\s\S]*?\n\}/) || [''])[0];
ok(/if \(m\.dead\) triggerQuake\(\);/.test(impact),
  '震荡挂在**落地**事件上（命中才震，不是发射就震）');
ok(/if \(m\.dead\) \{\s*deadHandHit\(actual\);\s*\} else \{/.test(impact),
  '死手弹的命中走汇总分支，常规核弹照旧逐发写战报');

const shine = src.indexOf('applyQuake(dt);');
const camZ = src.indexOf('camera.position.z = camDist;');
const updateNukeCall = src.indexOf('updateNuke(dt, camDist);');
const mw = src.indexOf('camera.updateMatrixWorld();', updateNukeCall);
ok(shine > updateNukeCall && shine > camZ && shine < mw,
  'applyQuake 在「定好相机距离」之后、「updateMatrixWorld」之前被调用（否则这一帧白改）');
ok(/\.project\(camera\)/.test(src),
  '标签是用这个相机投影的 → 抖相机时标签与地球一起晃（不会脱节）');
const modSrc = src.slice(src.indexOf('/* ══ 死手系统'), src.indexOf('// ── 火箭：'));
/* 这两条要**去掉注释再查**：模块头上正解释着"为什么不能动 globe.position"，
   注释里出现这两个词是应该的，代码里出现才是错。 */
const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const modCode = stripComments(modSrc);
ok(!/globe\.position/.test(modCode),
  '震荡没有去动 globe.position（动它标签就会和地球脱节）');
ok(/camera\.position\.x = 0; camera\.position\.y = 0; return;/.test(modCode),
  '没在震的时候把 x/y 归零（不会留下偏移）');
ok(!/camera\.position\.z/.test(modCode),
  '震荡只写 x/y，不去碰 z（z 归镜头那套逻辑管）');
ok(/if \(m\.dead\) triggerQuake\(\);/.test(impact) || /triggerQuake\(\)/.test(modSrc),
  'triggerQuake 有定义、有调用');

/* ════ 4) 战报与字幕 ════ */
console.log('\n════ 4) 战报不被刷屏 · 启动字幕 ════');
const FLUSH = num(/const DEADHAND_FLUSH = (\d+);/, -1);
console.log(`  汇总间隔 ${FLUSH} 秒 · 一轮 ${NATIONS.length * SIZE} 发`);
ok(FLUSH > 0, '有汇总间隔（不是逐发写）');
ok(/deadHandHit\(actual\)/.test(src) && /function deadHandHit\(actual\)/.test(modSrc),
  '命中只累计 hits / killed');
ok(/deadHand\.pending\.hits && nukeState\.t >= deadHand\.flushAt/.test(modSrc),
  '累计到点才写一行汇总');
ok(/deadHand\.pending = \{ hits: 0, killed: 0 \};/.test(modSrc), '写完清零（不会重复累加）');

/* 启动字幕：文案 + 时长 + 只打一次 + 走的是同一套居中字幕 */
const OMEN_TEXT = (src.match(/const DEADHAND_OMEN = '([^']+)';/) || [, ''])[1];
const OMEN_IN = num(/DEADHAND_OMEN_IN = (\d+)/, -1);
const OMEN_SHOW = num(/DEADHAND_OMEN_SHOW = (\d+)/, -1);
const OMEN_OUT = num(/DEADHAND_OMEN_OUT = (\d+)/, -1);
console.log(`  启动字幕「${OMEN_TEXT}」淡入 ${OMEN_IN}ms · 停留 ${OMEN_SHOW}ms · 淡出 ${OMEN_OUT}ms`);
ok(OMEN_TEXT === '超级大国开始启动死手系统', '字幕文案逐字 = 「超级大国开始启动死手系统」',
  OMEN_TEXT);
ok(/playOmenLine\(DEADHAND_OMEN, DEADHAND_OMEN_IN, DEADHAND_OMEN_SHOW, DEADHAND_OMEN_OUT\);/
  .test(modSrc), '播放时把这三段时长原样传进去（不是各写一个魔法数）');
ok(OMEN_IN >= 2000, '淡入 ≥ 2 秒（"缓缓出现"，与导弹群那句同一路数）', `${OMEN_IN}ms`);
ok(OMEN_SHOW >= 4000, '停留够久（2:30 的这一幕要看得清）', `${OMEN_SHOW}ms`);
ok(/function playOmenLine\(text/.test(src)
  && /omenEl\.classList\.add\('on'\)/.test(src),
  '用的是页面里那套居中大字（#omen 的 .on 淡入），没有另起一套 DOM');
ok(/function triggerDeadHand\(\)/.test(modSrc)
  && /if \(deadHand\.on\) return false;/.test(modSrc),
  '启动只有 triggerDeadHand 一个入口，且重复调用是空的（字幕不会被打第二遍）');
ok(/if \(deadHand\.on\) return false;[\s\S]{0,600}?playOmenLine\(/.test(modSrc),
  '字幕就在这个入口里打（不是每轮齐射都打一遍）');
{
  const dn = (src.match(/deadNow: \(\) => \{[\s\S]{0,400}?\n  \},/) || [''])[0];
  ok(/triggerDeadHand\(\)/.test(dn), '调试口 deadNow 也走同一个入口（手动测也有字幕）');
}

/* ════ 5) 把死手模块抠出来真跑一遍 ════ */
console.log('\n════ 5) 跑一遍 launchDeadHandVolley / updateDeadHand ════');
const S0 = src.indexOf('/* ══ 死手系统');
const S1 = src.indexOf('// ── 火箭：');
ok(S0 > 0 && S1 > S0, '找得到死手模块', `[${S0}, ${S1})`);
if (S0 < 0 || S1 < 0) {
  console.log(`\n有 ${fail + 1} 项失败 ❌（锚点缺失，后面的动态检查没法跑）`);
  process.exit(1);
}

{
  const mod = src.slice(S0, S1);
  const nukeGeo = {
    body: new THREE.CylinderGeometry(0.0042, 0.0042, 0.03, 8),
    noseCone: new THREE.ConeGeometry(0.0042, 0.011, 8),
    flame: new THREE.ConeGeometry(0.0032, 0.017, 7),
  };
  const MATS = {
    add: (c, o) => new THREE.MeshBasicMaterial({
      color: c, transparent: true, opacity: o,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }),
  };
  const camera = { position: new THREE.Vector3() };
  const globe = new THREE.Group();
  const nukeState = { on: true, t: 200, missiles: [] };
  /* 30 个目标（三家参战国 + 27 个旁国），人口都还有 */
  const TARGETS = [];
  for (let i = 0; i < 30; i++) {
    TARGETS.push({
      cap: 'C' + i, slug: 'c' + i, pop: 800,
      nation: i % 10 === 0 ? NATIONS[i % 3] : '国' + i,
      lat: -60 + i * 4, lon: -170 + i * 11,
    });
  }
  const SITES = [
    { c: '中国', lat: 40.96, lon: 100.29 },
    { c: '美国', lat: 28.39, lon: -80.6 },
    { c: '俄罗斯', lat: 45.96, lon: 63.31 },
  ];
  const logs = [], trails = [], omens = [];
  let ruinStops = 0;
  const D2R = Math.PI / 180;
  const toVec3 = (lat, lon, r = 1) => {
    const phi = (90 - lat) * D2R, th = (lon + 180) * D2R;
    return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(th), r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(th));
  };
  const factory = new Function('THREE', 'nukeGeo', 'MATS', 'camera', 'globe',
    'nukeState', 'NUKE_TARGETS', 'LAUNCH_SITES', 'SITE_NATION', 'toVec3',
    'impactPointFor', 'buildMissileTrail', 'warLog', 'playOmenLine', 'ruinStop',
    'fmtPop', 'console',
    'FLIGHT_BASE', 'FLIGHT_PER_ARC', 'SWARM_ARCH',
    `"use strict";
     ${mod}
     return { deadHand, updateDeadHand, launchDeadHandVolley, launchDeadMissile,
              makeDeadBody, deadHandHit, triggerDeadHand, triggerQuake, applyQuake, quake,
              DEADHAND_AT_SEC, DEADHAND_SIZE, DEADHAND_INTERVAL, DEADHAND_NATIONS,
              DEADHAND_OMEN, DEADHAND_OMEN_IN, DEADHAND_OMEN_SHOW, DEADHAND_OMEN_OUT,
              DEAD_TYPE, deadProto, QUAKE_FLOOR, QUAKE_KICK, QUAKE_MAX };`);
  const M = factory(THREE, nukeGeo, MATS, camera, globe, nukeState, TARGETS, SITES,
    { 欧空局: '法国' }, toVec3,
    // impactPointFor 桩：目标附近给一个随机偏移（每个落点都不同）
    (t) => ({
      lat: t.lat + (Math.random() - 0.5) * 4,
      lon: t.lon + (Math.random() - 0.5) * 4,
      offsetKm: 300, inCountry: true, mode: 'radius',
    }),
    // buildMissileTrail 桩：只记参数
    (from, axis, total, seg, color, op, dots, arch) => {
      trails.push({ seg, color, dots, arch });
      return { trailLine: null, trailDots: null, trailGeo: null, trailMat: null, dotMat: null };
    },
    (h) => logs.push(h),
    // playOmenLine 桩：记下文案与三段时长（顺序必须和参数表一一对应）
    (text, fi, sh, fo) => omens.push({ text, fi, sh, fo }),
    () => ruinStops++,                       // ruinStop 桩：数它被调了几次
    (n) => (n >= 10000 ? (n / 10000).toFixed(2) + ' 亿'
      : Math.round(n) + ' 万'), { log() {}, warn() {} },
    FB, FPA, SWARM_ARCH);

  // 触发前后
  M.updateDeadHand(149.9);
  ok(M.deadHand.on === false && nukeState.missiles.length === 0,
    '149.9 秒时还没触发（差 0.1 秒也不行）', `on=${M.deadHand.on}`);
  M.updateDeadHand(150);
  ok(M.deadHand.on === true, '150 秒触发');
  ok(M.deadHand.volleys === 1, '触发那一刻就打第一轮');
  /* 字幕：触发这一刻打一次，文案与三段时长都对得上 */
  ok(omens.length === 1, '触发瞬间打了一次居中字幕（而且只打一次）', `${omens.length} 次`);
  ok(omens[0] && omens[0].text === '超级大国开始启动死手系统',
    '字幕文案 = 「超级大国开始启动死手系统」', JSON.stringify(omens[0] && omens[0].text));
  ok(omens[0] && omens[0].fi === M.DEADHAND_OMEN_IN
    && omens[0].sh === M.DEADHAND_OMEN_SHOW && omens[0].fo === M.DEADHAND_OMEN_OUT,
    '三段时长与常量一致（自检不用猜数字）',
    `${omens[0].fi}/${omens[0].sh}/${omens[0].fo}`);
  ok(M.triggerDeadHand() === false && omens.length === 1,
    '再调一次入口不会重复打字幕（幂等）', `${omens.length} 次`);
  ok(ruinStops === 1, '触发时把右侧破败幻灯停掉（用户要求：2:30 起不再显示照片）',
    `ruinStop 被调 ${ruinStops} 次`);
  console.log(`  第一轮：在空 ${nukeState.missiles.length} 发`
    + ` · globe 里 ${globe.children.length} 个对象`);

  const ms = nukeState.missiles;
  ok(ms.length === NATIONS.length * SIZE, `一轮 = 三国 × ${SIZE} = ${NATIONS.length * SIZE} 发`,
    `${ms.length} 发`);
  const per = {};
  for (const m of ms) per[m.fromNation] = (per[m.fromNation] || 0) + 1;
  ok(NATIONS.every((n) => per[n] === SIZE), '每个国家各 30 发（不多不少）',
    JSON.stringify(per));
  ok(ms.every((m) => m.dead === true), '每发都带 dead 标记');
  ok(ms.every((m) => m.swarm === false), '死手弹不算导弹群');
  ok(ms.every((m) => Math.abs(m.arch - SWARM_ARCH) < 1e-9),
    '每发拱高 = 导弹群拱高', `${[...new Set(ms.map((m) => m.arch))]}`);
  ok(ms.every((m) => Math.abs(m.dur - (FB + m.total * FPA)) < 1e-12),
    '每发航时都走核弹同一个公式（一样快）');
  ok(trails.length === ms.length && trails.every((t) => Math.abs(t.arch - SWARM_ARCH) < 1e-9),
    '红色抛物线也画在导弹群的高度上（线不会低于弹体）');
  ok(trails.every((t) => t.dots === false),
    '不铺点云（天上几百发时那层是纯开销）', `dots=${[...new Set(trails.map((t) => t.dots))]}`);
  ok(ms.every((m) => m.fromNation !== m.target.nation), '"打向各处"：没有打自己');
  ok(ms.every((m) => m.obj.scale.x === 1.6), '弹体放大 1.6 倍');
  ok(new Set(ms.map((m) => m.hit.lat + ',' + m.hit.lon)).size === ms.length,
    '每发落点各不相同（不是全砸一个点）', `${new Set(ms.map((m) => m.hit.lat + ',' + m.hit.lon)).size} 个落点`);
  const caps = new Set(ms.map((m) => m.target.cap));
  ok(caps.size >= 12, '目标散布很广（不是只打少数几座城）', `${caps.size} 个不同目标`);
  const flameMats = new Set(ms.map((m) => m.flameMat));
  ok(flameMats.size === ms.length, '每发尾焰材质独立（不会 90 发同步闪烁）',
    `${flameMats.size} 份`);
  ok(ms.every((m) => Array.isArray(m.ownedMats) && m.ownedMats.length === 1),
    '每发都登记了要释放的克隆材质（否则一路漏显存）');
  ok(logs.some((h) => h.includes('死手系统') && h.includes('30')),
    '战报里报了齐射', (logs[0] || '').slice(0, 60));

  // 顶不顶满阶梯：把真正的 countLiveNuke 抠出来喂这些记录
  const clnFn = new Function('nukeState', `"use strict";
    ${cln}
    return countLiveNuke;`)(nukeState);
  ok(clnFn() === 0, '90 发死手弹在空，但"在空核导弹"仍然是 0（阶梯不会被顶满）',
    `countLiveNuke=${clnFn()}`);

  // 每 20 秒一轮
  const n1 = nukeState.missiles.length;
  nukeState.t = 219.9;
  M.updateDeadHand(150.1);
  ok(nukeState.missiles.length === n1, '不到 20 秒不再打第二轮',
    `t=219.9 → ${nukeState.missiles.length} 发`);
  nukeState.t = 220;
  M.updateDeadHand(150.2);
  ok(nukeState.missiles.length === n1 + NATIONS.length * SIZE, '满 20 秒打第二轮',
    `+${nukeState.missiles.length - n1} 发`);
  ok(M.deadHand.volleys === 2, '轮次计数 = 2', `${M.deadHand.volleys}`);
  nukeState.t = 240;
  M.updateDeadHand(150.3);
  ok(M.deadHand.volleys === 3, '再过 20 秒第三轮', `${M.deadHand.volleys}`);
  ok(omens.length === 1, '三轮齐射过去，字幕仍然只打过那一次', `${omens.length} 次`);
  console.log(`  三轮之后：在空 ${nukeState.missiles.length} 发`
    + ` · 累计发射 ${M.deadHand.launched} 发 · logs ${logs.length} 行`);

  // 目标打空 → 不再空转
  for (const t of TARGETS) t.pop = 0;
  const before = nukeState.missiles.length;
  nukeState.t = 260;
  M.updateDeadHand(150.4);
  ok(nukeState.missiles.length === before, '没有还有人口的目标时不再发射（也不会报错）',
    `${nukeState.missiles.length} 发`);
  ok(M.deadHand.nextAt > nukeState.t, '空转时把下次时间往后推，不会每帧重试',
    `nextAt=${M.deadHand.nextAt.toFixed(1)}`);
  for (const t of TARGETS) t.pop = 800;

  // 战报汇总：一轮 90 发只写一行
  const logN = logs.length;
  for (let i = 0; i < 90; i++) M.deadHandHit(100);
  nukeState.t = M.deadHand.flushAt;
  M.updateDeadHand(150.5);
  const added = logs.slice(logN);
  console.log(`  90 次命中 → 新增战报 ${added.length} 行：${(added[0] || '').replace(/<[^>]+>/g, '')}`);
  ok(added.length === 1, '90 次命中只写 1 行汇总（逐发写会把左侧面板刷空）',
    `${added.length} 行`);
  ok(/90/.test(added[0] || '') && /9000/.test(added[0] || ''),
    '汇总行带上命中处数与伤亡', (added[0] || '').replace(/<[^>]+>/g, ''));
  nukeState.t += 1;
  M.updateDeadHand(150.6);
  ok(logs.length === logN + 1, '下一行的最早时刻是 8 秒后（不会每个 tick 都写）');

  /* ════ 6) 震荡波形 ════ */
  console.log('\n════ 6) 地球震荡波形 ════');
  ok(M.quake.on === false, '一开始没有震荡');
  M.triggerQuake();
  ok(M.quake.on === true, '第一次落地后开始震荡');
  ok(M.quake.amp > M.QUAKE_FLOOR, '第一下比余震更重（"砸"了一下）',
    `${M.quake.amp.toFixed(4)} > ${M.QUAKE_FLOOR}`);
  let maxOff = 0, zeros = 0, nan = 0, samples = 0;
  for (let i = 0; i < 1200; i++) {
    M.applyQuake(1 / 60);
    const off = Math.hypot(camera.position.x, camera.position.y);
    if (!isFinite(off)) nan++;
    if (off < 1e-9) zeros++;
    maxOff = Math.max(maxOff, off);
    samples++;
  }
  console.log(`  ${samples} 帧（20 秒）：最大偏移 ${maxOff.toFixed(5)}`
    + ` · 零偏移帧 ${zeros} · NaN ${nan} · 末幅 ${M.quake.amp.toFixed(5)}`);
  ok(nan === 0, '不会算出 NaN');
  ok(zeros === 0, '一直在晃（没有静止帧）');
  ok(maxOff <= M.QUAKE_MAX + 1e-9, '偏移不超过上限（不会把地球晃出画面）',
    `${maxOff.toFixed(5)} ≤ ${M.QUAKE_MAX}`);
  ok(Math.abs(M.quake.amp - M.QUAKE_FLOOR) < M.QUAKE_FLOOR * 0.2,
    '震动会衰减回余震水平（不会越晃越大）', M.quake.amp.toFixed(5));
  // 再砸一下 → 幅度回升，但不超上限
  M.triggerQuake();
  ok(M.quake.amp <= M.QUAKE_MAX + 1e-9 && M.quake.amp > M.QUAKE_FLOOR,
    '再砸一下幅度回升，且不超过上限', M.quake.amp.toFixed(5));
  for (let i = 0; i < 200; i++) { M.triggerQuake(); }
  ok(Math.abs(M.quake.amp - M.QUAKE_MAX) < 1e-9, '连砸 200 次也只是顶到上限',
    M.quake.amp.toFixed(5));
  ok(M.quake.kicks === 202, 'kicks 有计数（调试口能看到砸了多少下）', `${M.quake.kicks}`);
  // 关掉之后必须归零
  M.quake.on = false;
  M.applyQuake(1 / 60);
  ok(camera.position.x === 0 && camera.position.y === 0,
    '停止震荡后相机 x/y 归零（不会留一个永久偏移）');
  // 帧率无关性：同样的时间用不同步长走，振幅应当近似一致
  {
    const a = M.applyQuake, q = M.quake;
    q.on = true; q.amp = M.QUAKE_FLOOR; q.t = 0;
    camera.position.set(0, 0, 3.15);
    for (let i = 0; i < 120; i++) a(1 / 60);        // 2 秒 @60fps
    const at60 = M.quake.amp;
    q.on = true; q.amp = M.QUAKE_FLOOR; q.t = 0;
    for (let i = 0; i < 240; i++) a(1 / 120);       // 2 秒 @120fps
    const at120 = M.quake.amp;
    console.log(`  2 秒后的余震幅度：60fps ${at60.toFixed(6)} · 120fps ${at120.toFixed(6)}`);
    ok(Math.abs(at60 - at120) < 1e-6, '衰减与帧率无关（用的是时间常数，不是每帧固定比例）');
  }
}

console.log(`\n${fail === 0 ? '全部通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
