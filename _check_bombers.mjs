/* ── 可移植路径 ─────────────────────────────────────────
   所有路径都从**本文件的位置**推导，不写死盘符 ——
   整个文件夹可以搬到任何电脑、任何目录，自检照样能跑。 */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* ─────────────────────────────────────────────────────────────
   核战轰炸机 / 炸弹 / 爆炸特效 自检
   ─────────────────────────────────────────────────────────────
   做法和 _check_missile.mjs 一样：**把页面里这一整段模块源码原样抠出来**，
   在一个只有 THREE 和几个桩件的沙箱里真跑 —— 包括 startBomberWar() 和
   连续 2000 帧的 updateBombers()。验的是真正会执行的那份代码。

   检查项：
     ① 5 种机型确实建出了 5 个不同模型（网格数、包围盒都不同）
     ② 30 架轰炸机：5 种各 6 架；HUD 文案里出现 "30 架次"
     ③ 逐帧模拟：无 NaN、无倒飞/横飞、高度始终在巡航区间、换目标不瞬移
     ④ 炸弹：半径单调下降、落点贴近目标、数量有上限
     ⑤ 爆炸特效：会生成也会回收，存活数不超上限
     ⑥ 结构：民航退场、航线（货轮）消失、导弹红色抛物线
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
const M0 = src.indexOf('const BOMBER_TYPES = [');
const T0 = src.indexOf('// 轰炸机模块用的复用向量（不在帧里 new）');
const ROCKET = src.indexOf('// ── 火箭：载人的头部是钝头逃逸塔');
// 复用向量那一段的结束位置：紧随其后的是「核战火场」模块（不属于轰炸机模块）
const TEMPS_END = src.indexOf('/* ══ 核战火场');
if (M0 < 0 || T0 < 0 || ROCKET < 0 || TEMPS_END < 0 || !(M0 < T0 && T0 < TEMPS_END && TEMPS_END < ROCKET)) {
  console.log(`FAIL  模块锚点没找到  M0=${M0} T0=${T0} TEMPS_END=${TEMPS_END} ROCKET=${ROCKET}`);
  process.exitCode = 1;
} else {
  const region = src.slice(M0, T0);          // 机型 + 常量 + 全部函数（含 startBomberWar）
  const temps = src.slice(T0, TEMPS_END);    // 复用向量声明（到火场模块为止）
  console.log(`=== 抠出源码：index.html 第 ${src.slice(0, M0).split('\n').length} 行起，`
    + `模块 ${region.split('\n').length} 行 + 复用向量 ${temps.split('\n').length} 行 ===\n`);

  /* ── 沙箱桩件 ────────────────────────────────────────── */
  const D2R = Math.PI / 180;
  const toVec3 = (lat, lon, r = 1) => {
    const phi = (90 - lat) * D2R, theta = (lon + 180) * D2R;
    return new THREE.Vector3(
      -r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
  };
  const MATS = {
    add: (c, o) => new THREE.MeshBasicMaterial({
      color: c, transparent: true, opacity: o,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    red: () => new THREE.MeshBasicMaterial({ color: 0xd0503c }),
  };
  const globe = new THREE.Group();
  const NUKE_TARGETS = [
    { lat: 39.9042, lon: 116.4074, pop: 900, nation: '中国',   cap: '北京' },
    { lat: 38.9072, lon: -77.0369, pop: 800, nation: '美国',   cap: '华盛顿' },
    { lat: 55.7558, lon: 37.6173,  pop: 700, nation: '俄罗斯', cap: '莫斯科' },
    { lat: 51.5074, lon: -0.1278,  pop: 600, nation: '英国',   cap: '伦敦' },
    { lat: -15.7975, lon: -47.8919, pop: 500, nation: '巴西',  cap: '巴西利亚' },
    { lat: -34.6037, lon: -58.3816, pop: 400, nation: '阿根廷', cap: '布宜诺斯艾利斯' },
  ];
  const NATIONS = ['中国', '美国', '俄罗斯', '英国'];
  const LAUNCH_SITES = [
    { c: '中国',   n: '酒泉', lat: 40.96, lon: 100.29 },
    { c: '美国',   n: '卡纳维拉尔角', lat: 28.39, lon: -80.60 },
    { c: '俄罗斯', n: '普列谢茨克', lat: 62.93, lon: 40.58 },
    { c: '英国',   n: '设得兰', lat: 60.15, lon: -1.20 },
  ];
  const SITE_NATION = { '欧空局': '法国' };
  const planes = Array.from({ length: 10 }, () => ({ obj: new THREE.Object3D() }));
  const nukeState = { t: 0 };
  const plays = [];
  const playExplosion = (scale) => { plays.push(scale === undefined ? 1 : scale); };
  const burnCalls = [];       // 每次炸弹落点应当调一次 addBurnSite(..., true)
  const warLogs = [];
  const airEl = { textContent: '' };
  const $ = () => airEl;

  const factory = new Function('THREE', 'globe', 'toVec3', 'NUKE_TARGETS', 'MATS',
    'playExplosion', 'nukeState', 'planes', 'NATIONS', 'LAUNCH_SITES', 'SITE_NATION',
    'PLANE_COUNT', 'warLog', '$', 'impactPointFor', 'addBurnSite', `
    "use strict";
    let warMode = false;
    const AXIS_Z = new THREE.Vector3(0, 0, 1);
    ${temps}
    ${region}
    return { bombers, bombs, bursts, bomberState, BOMBER_TYPES, BOMBER_PROTOS,
             makeBomber, bomberPos, bombPos, assignLeg, retargetBomber, updateBombers,
             updateAirHud, startBomberWar, target0Dir, BOMBER_COUNT,
             setWar: (v) => { warMode = v; }, getWar: () => warMode };
  `);
  /* impactPointFor 在这里用桩：真实实现（国土内按面积均匀撒点）
     已经在 _check_warfire.mjs 里用真遮罩 + GeoJSON 几何 + 分布比对验过了，
     这里只需要它"返回首都附近一点"。
     桩里照样把点偏出去，好让"炸弹落在航段终点"这条断言仍然有意义。 */
  const landStub = (target) => {
    const r = 4.5 * Math.sqrt(Math.random()) * 0.9;
    const a = Math.random() * 6.283;
    const D2Rl = Math.PI / 180;
    return {
      lat: target.lat + r * Math.cos(a),
      lon: target.lon + r * Math.sin(a) / Math.max(0.12, Math.abs(Math.cos(target.lat * D2Rl))),
      offsetKm: Math.round(r * 111),
      inCountry: true, mode: 'country',
    };
  };
  const M = factory(THREE, globe, toVec3, NUKE_TARGETS, MATS, playExplosion, nukeState,
    planes, NATIONS, LAUNCH_SITES, SITE_NATION, 10, (h) => warLogs.push(h), $,
    landStub, (p, s, isBomb) => burnCalls.push(isBomb === true));

  /* ── ① 5 种机型是 5 个不同的模型 ───────────────────────── */
  console.log('=== ① 5 种机型（自行建模）===');
  ok(M.BOMBER_TYPES.length === 5, '机型数 = 5', M.BOMBER_TYPES.map((t) => t.name).join(' / '));
  const sigs = M.BOMBER_PROTOS.map((g) => {
    let n = 0;
    g.traverse(() => n++);
    const bb = new THREE.Box3().setFromObject(g);
    const sz = bb.getSize(new THREE.Vector3());
    return { n, sx: +sz.x.toFixed(4), sy: +sz.y.toFixed(4), sz: +sz.z.toFixed(4) };
  });
  sigs.forEach((s, i) => console.log(`    ${i}) ${M.BOMBER_TYPES[i].name.padEnd(16)}`
    + ` 网格 ${String(s.n).padStart(2)}  翼展 ${s.sx}  高 ${s.sy}  长 ${s.sz}`));
  ok(new Set(sigs.map((s) => s.n)).size >= 4, '5 个机型的网格数基本各不相同',
    [...new Set(sigs.map((s) => s.n))].join('/'));
  // 更本质的判据：任意两型的「网格数 + 三轴尺寸」四元组至少差两项，
  // 也就是轮廓/体量上确实不是同一个模型改个颜色。
  let minDiff = 9;
  for (let i = 0; i < 5; i++) {
    for (let j = i + 1; j < 5; j++) {
      const a = sigs[i], b = sigs[j];
      const d = (a.n !== b.n ? 1 : 0) + (a.sx !== b.sx ? 1 : 0)
        + (a.sy !== b.sy ? 1 : 0) + (a.sz !== b.sz ? 1 : 0);
      minDiff = Math.min(minDiff, d);
    }
  }
  ok(minDiff >= 2, '任意两型在「网格数 / 三轴尺寸」上至少差 2 项', `最小差 ${minDiff} 项`);
  ok(new Set(sigs.map((s) => `${s.sx}x${s.sy}x${s.sz}`)).size === 5, '5 个机型的包围盒尺寸互不相同');
  // 飞翼（kind 1）应当最扁：高度远小于翼展
  const flat = sigs[1].sy / sigs[1].sx;
  ok(flat < 0.18, 'B-2 飞翼明显扁平（高/翼展 < 0.18）', `实测 ${flat.toFixed(3)}`);
  // 螺旋桨机（kind 3）应当有 userData.prop
  let props = 0;
  M.BOMBER_PROTOS[3].traverse((o) => { if (o.userData && o.userData.prop) props++; });
  ok(props === 8, 'Tu-95 有 8 片螺旋桨叶片（4 台 × 十字双叶）', `实测 ${props}`);
  // 每架都有可独立闪烁的尾焰
  let flames = 0;
  M.BOMBER_PROTOS[0].traverse((o) => { if (o.userData && o.userData.flame) flames++; });
  ok(flames === 4, 'B-52 有 4 处尾焰（四组双发吊舱，外形与真机一致）', `实测 ${flames}`);

  /* ── ② 开战换装 ────────────────────────────────────────── */
  console.log('\n=== ② 开战换装（跑真的 startBomberWar）===');
  M.setWar(true);
  M.startBomberWar();
  ok(planes.every((p) => p.obj.visible === false), '所有民航客机已隐藏');
  ok(M.bombers.length === M.BOMBER_COUNT, `轰炸机数量 = ${M.BOMBER_COUNT}`);
  const byKind = [0, 0, 0, 0, 0];
  for (const b of M.bombers) byKind[b.kind]++;
  ok(byKind.every((n) => n === M.BOMBER_COUNT / 5), '5 种各占 1/5', byKind.join('/'));
  ok(M.bombers.every((b) => isFinite(b.obj.position.x) || b.obj.position.lengthSq() === 0),
    '初始位置有效（不出现 NaN）');
  ok(airEl.textContent.includes(`${M.BOMBER_COUNT} 架次`), 'HUD 文案里出现 "30 架次"', `"${airEl.textContent}"`);
  ok(warLogs.some((h) => String(h).includes('架次轰炸机')), '战报里也报了轰炸机升空');
  // 尾焰材质必须逐架独立（否则三十架同步闪烁）
  const mats = new Set(M.bombers.filter((b) => b.flameMat).map((b) => b.flameMat));
  ok(mats.size === M.bombers.length, '每架尾焰材质互相独立（能各闪各的）', `${mats.size} 份`);

  /* ── ③ 逐帧模拟 ───────────────────────────────────────── */
  console.log('\n=== ③ 逐帧模拟 2000 帧（dt = 1/60）===');
  const DT = 1 / 60;
  // 先空跑一帧把位置铺好再采样 —— 否则"上一帧位置"只有占位的 (1,0,0)，
  // 第 0 帧会被算成一次 1.6 单位的瞬移，看起来像倒飞/乱飞（纯属测量误差）。
  M.updateBombers(DT);
  const prevPos = M.bombers.map((b) => b.obj.position.clone());
  const bombTrace = new Map();          // bomb.obj -> 统计
  const aliveBombs = new Set();
  const seenBursts = new Set();
  let nanCount = 0, minDot = 1, minDotAt = '', backFrames = 0, sideFrames = 0;
  let maxJump = 0, minAlt = 9, maxAlt = 0, maxBombs = 0, maxBursts = 0, maxChildren = 0;
  let retargets = 0, accountingBad = 0;
  const seenBomb = new Set();

  for (let f = 0; f < 2000; f++) {
    nukeState.t += DT;
    const before = M.bombers.map((b) => b.t);
    M.updateBombers(DT);
    for (let i = 0; i < M.bombers.length; i++) retargets += (M.bombers[i].t < before[i]) ? 1 : 0;

    for (let i = 0; i < M.bombers.length; i++) {
      const b = M.bombers[i];
      const p = b.obj.position;
      if (!isFinite(p.x) || !isFinite(p.y) || !isFinite(p.z)) nanCount++;
      if (!isFinite(b.obj.quaternion.x) || !isFinite(b.obj.quaternion.w)) nanCount++;
      const r = p.length();
      if (r < minAlt) minAlt = r;
      if (r > maxAlt) maxAlt = r;
      const mv = p.clone().sub(prevPos[i]);
      const jump = mv.length();
      if (jump > maxJump) maxJump = jump;
      if (jump > 1e-9) {
        const dot = new THREE.Vector3(0, 0, 1).applyQuaternion(b.obj.quaternion).dot(mv.normalize());
        if (dot < minDot) { minDot = dot; minDotAt = `#${i} 帧${f}`; }
        if (dot < 0) backFrames++; else if (dot < 0.2) sideFrames++;
      }
      prevPos[i].copy(p);
    }

    // 炸弹：记录每枚的生命周期；从数组里消失 = 已触地（判定只算触地的那批）
    const nowAlive = new Set();
    for (const bm of M.bombs) {
      nowAlive.add(bm.obj);
      seenBomb.add(bm.obj);
      let rec = bombTrace.get(bm.obj);
      if (!rec) {
        rec = { minR: 9, prevR: 9, inc: 0, lastDir: null, to: bm.to.clone(), landed: false };
        bombTrace.set(bm.obj, rec);
      }
      const r = bm.obj.position.length();
      if (r > rec.prevR + 1e-9) rec.inc++;
      rec.prevR = r;
      rec.minR = Math.min(rec.minR, r);
      rec.lastDir = bm.obj.position.clone().normalize();
    }
    for (const o of aliveBombs) {
      if (!nowAlive.has(o)) {
        const rec = bombTrace.get(o);
        if (rec) rec.landed = true;
      }
    }
    aliveBombs.clear();
    for (const o of nowAlive) aliveBombs.add(o);

    for (const bu of M.bursts) seenBursts.add(bu.obj);
    maxBombs = Math.max(maxBombs, M.bombs.length);
    maxBursts = Math.max(maxBursts, M.bursts.length);
    maxChildren = Math.max(maxChildren, globe.children.length);
    // 精确记账：globe 的子节点必须正好 = 轰炸机 + 在飞炸弹 + 存活特效。
    // 多出来就说明 remove 漏了（对象还在场景里却在数组外，典型的隐性泄漏）。
    if (f % 97 === 0) {
      const expect = M.bombers.length + M.bombs.length + M.bursts.length;
      if (globe.children.length !== expect) accountingBad++;
    }
  }

  console.log(`  帧数 2000 · 换目标 ${retargets} 次 · 出动 ${M.bomberState.sorties} 架次`);
  console.log(`  高度 ${minAlt.toFixed(4)} ~ ${maxAlt.toFixed(4)}`
    + ` · 单帧最大位移 ${maxJump.toExponential(2)}`);
  console.log(`  峰值：空中炸弹 ${maxBombs} · 爆炸特效 ${maxBursts} · globe 子节点 ${maxChildren}`);
  ok(nanCount === 0, '全程没有 NaN（位置与四元数都有效）', `NaN ${nanCount} 处`);
  ok(backFrames === 0 && sideFrames === 0, '全程无倒飞 / 无横飞', `倒飞 ${backFrames} 横飞 ${sideFrames}`);
  ok(minDot > 0.2, '最差姿态点积 > 0.2', `${minDot.toFixed(3)} @ ${minDotAt}`);
  ok(minAlt >= 1.0305 && maxAlt <= 1.0435, '高度始终落在巡航区间 [1.031, 1.043]',
    `${minAlt.toFixed(4)}~${maxAlt.toFixed(4)}`);
  ok(maxJump < 0.01, '换目标不瞬移（单帧最大位移 < 0.01）', maxJump.toExponential(2));
  ok(retargets > 30, '持续出动：换目标次数足够多', `${retargets} 次`);
  ok(M.bomberState.sorties > 0, '投弹架次在累加', `${M.bomberState.sorties}`);
  ok(airEl.textContent.includes(`已出动 ${M.bomberState.sorties} 架次`), 'HUD 架次跟着更新',
    `"${airEl.textContent}"`);

  /* ── ④ 炸弹 ───────────────────────────────────────────── */
  console.log('\n=== ④ 常规炸弹 ===');
  const recs = [...bombTrace.values()].filter((r) => r.landed);
  console.log(`  观察到 ${recs.length + (bombTrace.size - recs.length)} 枚`
    + `（其中已触地 ${recs.length} 枚，其余是模拟结束时还在空中）`);
  const badInc = recs.filter((r) => r.inc > 0).length;
  const maxLand = Math.max(...recs.map((r) => r.lastDir.angleTo(r.to) / D2R));
  const maxFinalR = Math.max(...recs.map((r) => r.minR));
  console.log(`  触地批：最大落点偏差 ${maxLand.toFixed(3)}° · 触地半径最大 ${maxFinalR.toFixed(5)}`);
  ok(recs.length > 20, '炸弹确实在被投下并触地', `${recs.length} 枚触地`);
  ok(badInc === 0, '炸弹高度单调下降，没有中途上升', `异常 ${badInc} 枚`);
  ok(maxLand < 0.5, '落点与目标首都的偏差 < 0.5°', `${maxLand.toFixed(3)}°`);
  ok(maxFinalR < 1.01, '确实落到地面附近（触地前一帧 r < 1.01）', maxFinalR.toFixed(5));
  ok(maxBombs <= 60, '空中炸弹不超 BOMB_MAX', `${maxBombs}`);
  ok(seenBomb.size > maxBombs * 3, '炸弹对象在被反复回收复用（而非只增不减）',
    `累计 ${seenBomb.size} 枚 / 峰值在空 ${maxBombs} 枚`);

  /* ── ⑤ 爆炸特效 ───────────────────────────────────────── */
  console.log('\n=== ⑤ 爆炸特效 ===');
  ok(plays.length > 20, '每次落弹都触发了爆炸音效', `${plays.length} 次`);
  ok(plays.every((s) => s === 0.42), '常规炸弹用的是较轻的音量（0.42，不与核爆争）');
  ok(burnCalls.length === plays.length && burnCalls.every((b) => b === true),
    '每次落弹都留了一处小火场（addBurnSite 的 isBomb=true）',
    `${burnCalls.length} 次 / 落弹 ${plays.length} 次`);
  ok(maxBursts > 0, '爆炸特效确实生成了', `峰值 ${maxBursts}`);
  ok(maxBursts <= 40, '存活特效不超 BURST_MAX', `峰值 ${maxBursts}`);
  ok(seenBursts.size > maxBursts * 3, '爆炸特效确实在回收（累计数远大于存活上限）',
    `累计 ${seenBursts.size} 个 / 峰值存活 ${maxBursts} 个`);
  ok(M.bursts.length < 40, '结束时特效没有泄漏堆积', `残留 ${M.bursts.length}`);
  ok(accountingBad === 0, 'globe 子节点精确记账：轰炸机 + 在飞炸弹 + 存活特效（没有漏 remove）',
    `异常采样 ${accountingBad} 次`);
  ok(maxChildren < 30 + 60 + 40 + 5, 'globe 子节点数始终有界', `峰值 ${maxChildren}`);

  /* ── ⑥ 结构接线 ───────────────────────────────────────── */
  console.log('\n=== ⑥ 结构接线（源码）===');
  ok(/function updatePlanes\(t\) \{\s*\n\s*\/\/[^\n]*\n\s*\/\/[^\n]*\n\s*if \(warMode\) return;/.test(src),
    '民航在核战时直接停更（客机退场）');
  ok(/if \(warMode\) \{[\s\S]{0,400}shipState\.fade = Math\.max\(0, shipState\.fade - dt \/ 1\.2\)/.test(src),
    '航线（货轮）在核战时 1.2 秒内缩没并隐藏');
  ok(/s\.obj\.visible = false;/.test(src), '货轮最终被隐藏');
  ok(/startBomberWar\(\);/.test(src), 'startNuclearWar 调用了 startBomberWar()');
  ok(/updateBombers\(dt\);/.test(src), 'updateBombers 已接入帧循环');
  ok(/updateAirHud\(\);\s*\/\/ 机队读数/.test(src), '启动时初始化机队读数');
  // 红色抛物线（核导弹与导弹群共用 buildMissileTrail 这一处实现）
  ok(/const trailMat = new THREE\.LineBasicMaterial\(\{[\s\S]{0,60}color: color/.test(src)
    && /buildMissileTrail\(from, axis, total, seg, 0xff2a18, 0\.72,/.test(src),
    '核导弹的抛物线是红色 LineBasicMaterial（颜色由调用方传进去）');
  ok(/trailPts\.push\(missilePos\(trailObj, s, new THREE\.Vector3\(\), arch\)\)/.test(src),
    '抛物线顶点用的是**和弹体同一个** missilePos()（不会画歪），且带 arch');
  ok(/const s = 0\.5 - 0\.5 \* Math\.cos\(Math\.PI \* k \/ seg\)/.test(src),
    '抛物线用余弦间隔采样（两端加密，压掉折角）');
  ok(/trailDots = new THREE\.Points\(trailGeo, dotMat\)/.test(src),
    '抛物线另叠了一层点，抵消 WebGL 1px 线宽（在空超过 24 枚时自动省掉）');
  ok(/globe\.add\(trailLine\)/.test(src) && /globe\.add\(trailDots\)/.test(src), '抛物线加进了 earth 组');
  ok(/function disposeMissileTrail\(m\)/.test(src)
    && /m\.trailGeo\.dispose\(\)/.test(src) && /m\.trailMat\.dispose\(\)/.test(src),
    '命中时统一走 disposeMissileTrail 释放几何与材质（不泄漏显存）');
  ok(/missilePos\(trailObj, s, new THREE\.Vector3\(\), arch\)/.test(src)
    && !/globe\.add\(trailLine\)[\s\S]{0,300}for \(let k/.test(src),
    '抛物线顶点只在发射时算一次（不是每帧重算）');
}

console.log(`\n${fail === 0 ? '全部通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
