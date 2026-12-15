/* ── 可移植路径 ─────────────────────────────────────────
   所有路径都从**本文件的位置**推导，不写死盘符 ——
   整个文件夹可以搬到任何电脑、任何目录，自检照样能跑。 */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* ─────────────────────────────────────────────────────────────
   落点（国界）/ 核战火场（Points） 自检
   ─────────────────────────────────────────────────────────────
   ① 国界栅格：把 assets/country-mask.png **解码回来**，拿一份完全独立的
      真值去核 —— 直接对 _world.geo.json 做点在多边形内判定（射线法，
      带 ±180° 环绕处理）。也就是：
         栅格说"这点是中国" ⇔ 几何说"这点在中国多边形里"
      两侧各算各的，任何一侧写错都会立刻暴露。

   ② 落点策略：把页面里的 geoPixel / isLand / countryAt / impactPointNear
      **原样抠出来**，配真实栅格跑；再用多边形真值复查每个落点。

   ③ 火场：把「核战火场」整段抠出来真跑 —— 顶点缓冲、槽位分配、
      核爆环形槽的复用、炸弹火场的寿命与熄灭，全都能验。
   ───────────────────────────────────────────────────────────── */
const THREE = await import(pathToFileURL(path.join(HERE, 'lib', 'three.module.js')).href);
import fs from 'node:fs';
import zlib from 'node:zlib';

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HTML = path.join(HERE, 'index.html');
const src = fs.readFileSync(HTML, 'utf8');
const D2R = Math.PI / 180;

let fail = 0;
const ok = (cond, msg, extra = '') => {
  if (!cond) fail++;
  console.log(`  ${cond ? 'PASS' : 'FAIL'}  ${msg}${extra ? '  ' + extra : ''}`);
};

/* ── 通用 PNG 解码（8 位；支持灰度/RGB/调色板/RGBA） ── */
function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('不是 PNG');
  let p = 8, W = 0, H = 0, depth = 0, ctype = 0, interlace = 0;
  const idat = [];
  let palette = null;
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('latin1', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      W = data.readUInt32BE(0); H = data.readUInt32BE(4);
      depth = data[8]; ctype = data[9]; interlace = data[12];
    } else if (type === 'PLTE') palette = data;
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    p += 12 + len;
  }
  if (depth !== 8 || interlace) throw new Error('只支持 8 位非隔行');
  const chans = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!chans) throw new Error('colorType ' + ctype);
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = W * chans;
  const out = Buffer.alloc(H * stride);
  let q = 0;
  for (let y = 0; y < H; y++) {
    const f = raw[q++];
    const row = raw.subarray(q, q + stride); q += stride;
    const cur = out.subarray(y * stride, (y + 1) * stride);
    const prev = y > 0 ? out.subarray((y - 1) * stride, y * stride) : null;
    for (let x = 0; x < stride; x++) {
      const a = x >= chans ? cur[x - chans] : 0;
      const b = prev ? prev[x] : 0;
      const c = (prev && x >= chans) ? prev[x - chans] : 0;
      let v = row[x];
      if (f === 1) v += a; else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
        v += (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
      }
      cur[x] = v & 0xff;
    }
  }
  return { W, H, ctype, chans, palette, data: out };
}

/* ── 国界真值：对 GeoJSON 做射线法（带 ±180° 环绕） ── */
const geo = JSON.parse(fs.readFileSync(path.join(HERE, '_world.geo.json'), 'utf8'));
const ALIAS = { 'Türkiye': 'Turkey', 'United States': 'United States of America' };
const { CAPITALS } = await import(pathToFileURL(path.join(HERE, 'data', 'capitals.js')).href);
const byName = new Map(geo.features.map((f) => [f.properties.name, f]));
const caps = CAPITALS.map((c, i) => ({ ...c, id: i + 1, feat: byName.get(ALIAS[c.cen] || c.cen) || null }));
const idToFeat = new Map(caps.filter((c) => c.feat).map((c) => [c.id, c.feat]));

const norm180 = (d) => ((d + 180) % 360 + 360) % 360 - 180;
/* 射线法。
   ⚠️ 必须**先把整个环展开成连续的经度序列**，再对 lon / lon±360 各测一次。
   最初写成"每个顶点各自 norm180 到测试点附近"，那是错的：环会被撕成两段，
   射线凭空多算出交点 —— 于是得克萨斯被判成中国、南大西洋被判成澳大利亚。
   自检脚本自身出错会让"越境"结论完全失真，所以这里记一笔。 */
function inRing(lon, lat, ring) {
  const xs = new Array(ring.length), ys = new Array(ring.length);
  let prev = null;
  for (let i = 0; i < ring.length; i++) {
    let x = ring[i][0];
    if (prev !== null) { while (x - prev > 180) x -= 360; while (prev - x > 180) x += 360; }
    xs[i] = x; ys[i] = ring[i][1]; prev = x;
  }
  for (const off of [0, 360, -360]) {
    const L = lon + off;
    let inside = false;
    for (let i = 0, j = xs.length - 1; i < xs.length; j = i++) {
      const xi = xs[i], yi = ys[i], xj = xs[j], yj = ys[j];
      if ((yi > lat) !== (yj > lat)) {
        const x = xi + (lat - yi) / (yj - yi) * (xj - xi);
        if (x > L) inside = !inside;
      }
    }
    if (inside) return true;
  }
  return false;
}
/* 偶奇规则：多边形里所有环（外环 + 洞）一起算 */
function featContains(feat, lon, lat) {
  const g = feat.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  let hit = false;
  for (const poly of polys) {
    let inThis = false;
    for (const ring of poly) if (inRing(lon, lat, ring)) inThis = !inThis;
    if (inThis) hit = true;
  }
  return hit;
}
function truthId(lat, lon) {
  for (const [id, feat] of idToFeat) if (featContains(feat, lon, lat)) return id;
  return 0;
}

/* 点到某国多边形的最短距离（km）。用来判定"分歧"是不是仅仅发生在边界附近 ——
   这份 GeoJSON 是 110m 精度（简化得很厉害），海岸线/国界本来就有几十公里的误差，
   所以"边界附近不一致"是数据精度问题，不是我们的 bug。 */
function distToFeatKm(feat, lat, lon) {
  const g = feat.geometry;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  const kx = Math.cos(lat * D2R) * 111.32, ky = 111.32;
  let best = 1e9;
  for (const poly of polys) {
    for (const ring of poly) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        let ax = norm180(a[0] - lon) * kx, ay = (a[1] - lat) * ky;
        let bx = norm180(b[0] - lon) * kx, by = (b[1] - lat) * ky;
        const dx = bx - ax, dy = by - ay;
        const len2 = dx * dx + dy * dy;
        let t = len2 > 0 ? -(ax * dx + ay * dy) / len2 : 0;
        t = t < 0 ? 0 : (t > 1 ? 1 : t);
        const px = ax + t * dx, py = ay + t * dy;
        const d = Math.hypot(px, py);
        if (d < best) best = d;
      }
    }
  }
  return best;
}

console.log('════ ① 国界栅格 vs GeoJSON 几何（两份独立真值互核）════');
const cpng = decodePNG(fs.readFileSync(path.join(HERE, 'assets', 'country-mask.png')));
console.log(`  country-mask.png ${cpng.W}×${cpng.H} colorType=${cpng.ctype} 通道=${cpng.chans}`);
ok(cpng.W === 2048 && cpng.H === 1024, '栅格尺寸 2048×1024');
const cAt = (lat, lon) => {
  const x = ((Math.floor((lon + 180) / 360 * cpng.W) % cpng.W) + cpng.W) % cpng.W;
  const y = Math.max(0, Math.min(cpng.H - 1, Math.floor((90 - lat) / 180 * cpng.H)));
  const i = (y * cpng.W + x) * cpng.chans;
  return cpng.data[i];
};

// 首都必须落在自己的国界里（两边都要同意）
let capBad = 0;
for (const c of caps) {
  if (!c.feat) continue;
  const g = cAt(c.lat, c.lon), t = truthId(c.lat, c.lon);
  const good = g === c.id && t === c.id;
  if (!good) { capBad++; console.log(`    ${c.zh} 栅格=${g} 几何=${t} 期望=${c.id} ← 不一致`); }
}
ok(capBad === 0, '35 座有国界的首都：栅格与几何都判定为它自己的国家', `不一致 ${capBad} 座`);

// 随机撒点，两份真值必须一致 —— 但对"边界附近"的点要宽容：
// 110m 精度的国界本身就有几十公里误差，加上 2048×1024 的像素是 19.5 km，
// 边界上一个像素的取整差异完全正常。所以分两类统计。
{
  let N = 0, diff = 0, diffInterior = 0, both0 = 0, nearBorder = 0, worstFar = 0;
  const per = new Map();
  const same5x5 = (lat, lon) => {
    const id = cAt(lat, lon);
    const dy = 180 / cpng.H, dx = 360 / cpng.W;
    for (let j = -2; j <= 2; j++) {
      for (let i = -2; i <= 2; i++) {
        if (cAt(lat + j * dy, lon + i * dx) !== id) return false;
      }
    }
    return true;
  };
  for (let i = 0; i < 60000; i++) {
    const lat = Math.asin(Math.random() * 2 - 1) / D2R;      // 球面均匀
    const lon = Math.random() * 360 - 180;
    const g = cAt(lat, lon);
    const t = truthId(lat, lon);
    N++;
    if (g === 0) both0++;
    per.set(g, (per.get(g) || 0) + 1);
    if (g !== t) {
      diff++;
      const interior = same5x5(lat, lon);
      if (interior) diffInterior++;
      // 分歧点离"栅格所说的那个国家"的边界有多远
      const feat = idToFeat.get(g) || idToFeat.get(t);
      const d = feat ? distToFeatKm(feat, lat, lon) : 1e9;
      if (d < 40) nearBorder++;
      else if (d > worstFar) worstFar = d;
    }
  }
  const ids = [...per.keys()].filter((k) => k > 0).sort((a, b) => a - b);
  console.log(`  撒 ${N} 个球面均匀点：栅格与几何不一致 ${diff} 个（${(diff / N * 100).toFixed(3)}%）`);
  console.log(`    其中"内部点"（5×5 邻域 id 全同）不一致 ${diffInterior} 个`
    + `（${(diffInterior / N * 100).toFixed(4)}%）`);
  console.log(`    分歧点里距边界 < 40 km 的 ${nearBorder} 个，其余最远 ${worstFar === 0 ? '—' : worstFar.toFixed(0) + ' km'}`);
  console.log(`  落在 36 国内的 ${N - both0} 个（${((N - both0) / N * 100).toFixed(1)}%），覆盖到 ${ids.length} 个国家 id`);
  ok(diffInterior / N < 0.001, '栅格与几何在"非边界点"上一致率 > 99.9%',
    `不一致率 ${(diffInterior / N * 100).toFixed(4)}%`);
  ok(nearBorder >= diff * 0.95, '绝大多数分歧都发生在距边界 40 km 以内（110m 数据精度所致）',
    `${nearBorder}/${diff}`);
  ok(ids.length >= 30, '36 个国家里有 30 个以上在随机采样中被覆盖到', `${ids.length} 个`);
}

console.log('\n════ ② 落点策略（跑页面自己的 impactPointNear）════');
const L0 = src.indexOf('/* ══ 国界遮罩 + 海陆遮罩');
const L1 = src.indexOf('/* ── 场景 ──');
ok(L0 > 0 && L1 > L0, '找得到遮罩与落点模块');
if (L0 < 0 || L1 < 0) { console.log('锚点缺失'); process.exitCode = 1; }

const mkLand = new Function('THREE', 'Image', 'document', 'console', `
  "use strict";
  const D2R = Math.PI / 180;          // 页面里是模块级常量（第 452 行），沙箱里补上
  ${src.slice(L0, L1)}
  return { LAND_MASK, COUNTRY_MASK, COUNTRY_ID, COUNTRY_CELLS, isLand, countryAt,
           buildCountryCells, countryRandomPoint, pointInRadius, impactPointFor,
           setImpactMode, distKm, IMPACT_RADIUS_KM, geoPixel,
           // IMPACT_MODE 是 let，直接返回只会拿到快照，必须用取值函数
           getMode: () => IMPACT_MODE };
`);
const landMod = mkLand(THREE, class { set src(v) {} },
  { createElement: () => ({ getContext: () => ({}) }) }, { log() {}, warn() {} });

// 灌入真实栅格（模拟页面加载完两张图之后的状态）
const cmask = new Uint8Array(cpng.W * cpng.H);
for (let i = 0; i < cmask.length; i++) cmask[i] = cpng.data[i * cpng.chans];
landMod.COUNTRY_MASK.w = cpng.W; landMod.COUNTRY_MASK.h = cpng.H;
landMod.COUNTRY_MASK.data = cmask; landMod.COUNTRY_MASK.ready = true;

const lpng = decodePNG(fs.readFileSync(path.join(HERE, 'assets', 'earth-ocean.png')));
ok(lpng.W === 4096, 'earth-ocean.png 是 4096×2048（页面会缩到 1024×512 再用）');
{
  const MW = 1024, MH = 512, fx = lpng.W / MW, fy = lpng.H / MH;
  const lm = new Uint8Array(MW * MH);
  for (let y = 0; y < MH; y++) {
    for (let x = 0; x < MW; x++) {
      let s = 0, cnt = 0;
      for (let j = 0; j < fy; j++) {
        for (let i = 0; i < fx; i++) { s += lpng.data[((y * fy + j) * lpng.W + x * fx + i) * lpng.chans]; cnt++; }
      }
      lm[y * MW + x] = Math.round(s / cnt) < 128 ? 1 : 0;
    }
  }
  landMod.LAND_MASK.w = MW; landMod.LAND_MASK.h = MH;
  landMod.LAND_MASK.data = lm; landMod.LAND_MASK.ready = true;
}
// 国土地块表由遮罩派生（页面加载时会自动调，这里手动调一次）
landMod.buildCountryCells();
ok(landMod.COUNTRY_CELLS.ready === true, '国土地块表建表成功');
{
  const nz = [];
  for (let i = 1; i <= 36; i++) if (landMod.COUNTRY_CELLS[i]) nz.push(i);
  const total = nz.reduce((s, i) => s + landMod.COUNTRY_CELLS[i].n, 0);
  console.log(`  地块表：${nz.length} 个国家 / ${total} 个 1° 格`);
  ok(nz.length === 35, '35 个国家有地块表（新加坡没有多边形，如预期）', `${nz.length}`);
}

/* ── 真值分布：直接在遮罩上按 cos(纬度) 做面积积分 ──
   这是"给定的那一片区域按面积均匀撒点"时**应当**产生的距离分布，
   用来和页面撒点结果对比。两份完全独立：
   一份在遮罩上枚举像素算面积，一份走页面的采样函数。 */
function truthDistKm(c, maxKm) {
  const m = landMod.LAND_MASK;
  const ks = [];
  for (let y = 0; y < m.h; y += 2) {
    const lat = 90 - (y + 0.5) * 180 / m.h;
    const wgt = Math.cos(lat * D2R);
    const row = y * m.w;
    for (let x = 0; x < m.w; x += 2) {
      if (!m.data[row + x]) continue;                       // 只用陆地像素
      const lon = (x + 0.5) * 360 / m.w - 180;
      const d = landMod.distKm(c.lat, c.lon, lat, lon);
      if (maxKm && d > maxKm) continue;                     // 只统计半径内的部分
      ks.push({ d: d, w: wgt });
    }
  }
  ks.sort((a, b) => a.d - b.d);
  const W = ks.reduce((s, k) => s + k.w, 0);
  const mean = ks.reduce((s, k) => s + k.d * k.w, 0) / W;
  const pct = (p) => {
    let acc = 0;
    for (const k of ks) { acc += k.w; if (acc >= W * p) return k.d; }
    return ks[ks.length - 1].d;
  };
  /* 累积占比：距离 ≤ d 的陆地面积占半径内全部陆地面积的比。
     径向分布该拿这个当参考，**不能拿纯球冠的 (1-cos)/(1-cos)** ——
     页面撒的是"半径内的陆地上按面积均匀"，陆地本身并不随距离均匀分布，
     拿球冠当参考等于把陆地分布的系统偏差算成随机误差：
     N 小时被 σ 盖住，N 一大就每隔几次报一次 4~5σ（实测 10 次里 2 次）。
     两份仍然是独立的：这份在遮罩上按 cos(纬度) 面积积分，那份走页面采样。 */
  const cdf = (d) => {
    let acc = 0;
    for (const k of ks) { if (k.d > d) break; acc += k.w; }
    return acc / W;
  };
  return { mean, p10: pct(0.1), p50: pct(0.5), p90: pct(0.9), cdf: cdf, npix: ks.length };
}

const RADIUS = landMod.IMPACT_RADIUS_KM;
console.log('\n════ ② 落点：首都为中心、半径 ' + RADIUS + ' km（跑页面自己的 impactPointFor）════');
ok(landMod.getMode() === 'radius', '默认模式是 radius', String(landMod.getMode()));
ok(RADIUS === 1000, '半径 = 1000 km', String(RADIUS));
let n = 0, notIn = 0, capMode = 0, capModeWithPoly = 0, capNoPoly = 0, sumKm = 0, maxKm = 0, tol = 0, worstMis = 0, overR = 0, offLand = 0;
const byCountry = [];
const distStats = [];
for (const c of caps) {
  let cnt = 0, bad = 0, ctol = 0, sm = 0, mx = 0;
  const ds = [];
  for (let i = 0; i < 300; i++) {
    const p = landMod.impactPointFor(c);
    n++;
    if (p.mode === 'capital') {
      capMode++;
      // 没有国界多边形的国家（新加坡）本来就没有国土可撒，退回首都是正确的
      if (c.feat) capModeWithPoly++; else capNoPoly++;
      continue;
    }
    cnt++;
    ds.push(p.offsetKm);
    // ① 必须在半径内 —— 用独立的大圆公式重算，不信页面给的 offsetKm
    const d = landMod.distKm(c.lat, c.lon, p.lat, p.lon);
    if (d > RADIUS + 1) { overR++; if (d > worstMis) worstMis = d; }
    // ② 必须在陆地上
    if (!landMod.isLand(p.lat, p.lon)) offLand++;
    // ③ 顺带记录是否在本国境内（radius 模式不强制，只做统计）
    if (c.feat && !p.inCountry) { ctol++; tol++; }
    sm += p.offsetKm; mx = Math.max(mx, p.offsetKm);
  }
  notIn += bad;
  sumKm += sm; maxKm = Math.max(maxKm, mx);
  byCountry.push({ zh: c.zh, cnt, bad, tol: ctol, avg: cnt ? sm / cnt : 0, mx });
  // 按面积均匀的判据：抽样分布必须和遮罩上的面积加权分布吻合
  if (ds.length) {
    const t = truthDistKm(c, RADIUS);
    ds.sort((a, b) => a - b);
    const q = (p) => ds[Math.min(ds.length - 1, Math.floor(ds.length * p))];
    const mean = ds.reduce((s, v) => s + v, 0) / ds.length;
    // 样本标准差 → 均值标准误。300 次抽样下均值的随机波动约 ±SE，
    // 判"有没有偏"必须把这个噪声算进去，否则会把噪声当成 bug。
    const sd = Math.sqrt(ds.reduce((s, v) => s + (v - mean) * (v - mean), 0) / Math.max(1, ds.length - 1));
    distStats.push({ zh: c.zh, mean, tmean: t.mean, p50: q(0.5), tp50: t.p50,
      p90: q(0.9), tp90: t.p90, se: sd / Math.sqrt(ds.length) });
  }
}
console.log('  城市        有效落点  境外  平均距离  最远');
for (const b of byCountry) {
  console.log(`  ${b.zh.padEnd(10)} ${String(b.cnt).padStart(4)}   ${String(b.tol).padStart(4)}`
    + `   ${b.avg.toFixed(0).padStart(4)} km  ${String(b.mx).padStart(4)} km`);
}
ok(overR === 0, `所有落点都在半径 ${RADIUS} km 内（用独立大圆公式重算）`,
  `超限 ${overR} / ${n}（最远 ${worstMis.toFixed(1)} km）`);
ok(offLand === 0, '所有落点都在陆地上（不会掉进海里）', `落海 ${offLand} 个`);
ok(maxKm <= RADIUS, '页面自己报的 offsetKm 也不超过半径', `最远 ${maxKm} km`);
ok(capModeWithPoly === 0 && capNoPoly === 0, '没有落到"退回首都"的兜底分支',
  `有国界 ${capModeWithPoly} 次 / 无多边形 ${capNoPoly} 次`);
// radius 模式不强制在本国境内（1000 km 常常越境），只报告比例
console.log(`  落点不在本国境内的比例：${(tol / n * 100).toFixed(1)}%`
  + `（radius 模式按你的要求只限半径，不强制国界）`);
ok(tol / n < 0.85, '至少有一部分落点仍在目标国境内（不是全部越境）',
  `${(100 - tol / n * 100).toFixed(1)}% 在境内`);

console.log('\n  按面积均匀的验证：抽样分布 vs 遮罩上的面积加权分布');
console.log('  城市        抽样均值  真值均值   抽样中位  真值中位   抽样P90   真值P90');
/* 判据：抽样均值要贴住面积加权真值。容差由三部分取大：
     · 6% 相对（系统性偏差才会到这个量级）
     · 55 km 绝对（半个 1° 格；小国全国只有几个格，分布本身被离散化）
     · 3 × 均值标准误（蒙特卡洛噪声 —— 不算上它就会把噪声当 bug）
   三项都写清楚，是为了以后调格子大小/抽样次数时知道为什么阈值是这个数。 */
/* 判据：抽样均值要贴住"半径内的陆地面积加权"真值。容差由三部分取大：
     · 6% 相对（系统性偏差才会到这个量级）
     · 55 km 绝对（真值本身是隔点采样，半径内只有很小一片时噪声大）
     · 3 × 均值标准误（蒙特卡洛噪声 —— 不算上它就会把噪声当 bug） */
let worstMeanRel = 0, worstMeanAbs = 0, worstP90 = 0, meanBad = 0, worstRatio = 0, worstZh = '';
for (const s of distStats) {
  const dm = Math.abs(s.mean - s.tmean) / Math.max(1, s.tmean);
  const d90 = Math.abs(s.p90 - s.tp90) / Math.max(1, s.tp90);
  worstMeanRel = Math.max(worstMeanRel, dm);
  worstMeanAbs = Math.max(worstMeanAbs, Math.abs(s.mean - s.tmean));
  worstP90 = Math.max(worstP90, d90);
  const tolKm = Math.max(0.06 * s.tmean, 55, 3 * s.se);
  const ratio = Math.abs(s.mean - s.tmean) / tolKm;
  if (ratio > 1) meanBad++;
  if (ratio > worstRatio) { worstRatio = ratio; worstZh = s.zh; }
  console.log(`  ${s.zh.padEnd(10)} ${s.mean.toFixed(0).padStart(6)} km  ${s.tmean.toFixed(0).padStart(6)} km`
    + `  ${s.p50.toFixed(0).padStart(6)} km  ${s.tp50.toFixed(0).padStart(6)} km`
    + `  ${s.p90.toFixed(0).padStart(6)} km  ${s.tp90.toFixed(0).padStart(6)} km`
    + `   容差 ${tolKm.toFixed(0).padStart(4)} km → ${ratio < 1 ? 'OK' : '超标'}`);
}
ok(meanBad === 0, '每国抽样均值都贴住"半径内陆地面积加权"真值（容差 = max(6%, 55 km, 3×标准误)）',
  `${meanBad} 国超标；最紧的是 ${worstZh}（用到容差的 ${(worstRatio * 100).toFixed(0)}%）`);
ok(worstP90 < 0.12, 'P90（远端覆盖）也吻合（误差 < 12%）', `最差 ${(worstP90 * 100).toFixed(1)}%`);
console.log(`  参考：最大相对误差 ${(worstMeanRel * 100).toFixed(1)}%，最大绝对误差 ${worstMeanAbs.toFixed(0)} km`);

// 圆内确实是"按面积"均匀，而不是挤在圆心：到圆心的距离分布应当符合
// **半径内陆地的面积加权分布**（页面撒点就是"只在陆地上、按面积均匀"）。
{
  const c = caps.find((x) => x.slug === 'moscow');
  const truth = truthDistKm(c, RADIUS);
  const bins = [0.25, 0.5, 0.75];
  /* 样本量：最窄那格理论占比约 6%，N=12000 时标准误 ≈ 0.22 个百分点。
     判据 = 4 个标准误 + 0.4 个百分点（后者是遮罩每 2 像素取样的量化误差）。 */
  const N = 12000;
  const cnts = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const p = landMod.impactPointFor(c);
    const f = p.offsetKm / RADIUS;
    for (let b = 0; b < 3; b++) if (f <= bins[b]) cnts[b]++;
  }
  console.log('  半径内按面积均匀性（莫斯科，参考 = 半径内**陆地**的面积加权分布，'
    + `遮罩像素 ${truth.npix} 个）：`);
  let worstBin = 0, worstZ = 0;
  for (let b = 0; b < 3; b++) {
    const got = cnts[b] / N, want = truth.cdf(bins[b] * RADIUS);
    const se = Math.sqrt(want * (1 - want) / N);
    const z = Math.abs(got - want) / se;
    worstBin = Math.max(worstBin, Math.abs(got - want) / want);
    worstZ = Math.max(worstZ, z);
    console.log(`    D ≤ ${(bins[b] * RADIUS).toFixed(0)} km：实测 ${(got * 100).toFixed(1)}%`
      + ` vs 陆地真值 ${(want * 100).toFixed(1)}%  （偏差 ${z.toFixed(1)}σ，`
      + `纯球冠参考 ${(((1 - Math.cos(bins[b] * RADIUS / 6371)) / (1 - Math.cos(RADIUS / 6371))) * 100).toFixed(1)}%）`);
  }
  ok(worstZ < 4, '到圆心的距离分布符合"半径内陆地按面积均匀"（不是挤在圆心附近）',
    `最大偏差 ${worstZ.toFixed(1)}σ / ${(worstBin * 100).toFixed(1)}%（N=${N}，判据 4σ）`);
}

// 模式切换：切到 country 后应当回到"国土内按面积均匀"
{
  const before = landMod.getMode();
  landMod.setImpactMode('country');
  ok(landMod.getMode() === 'country', 'setImpactMode 能切到 country 模式', String(landMod.getMode()));
  let inC = 0, far = 0;
  const c = caps.find((x) => x.slug === 'moscow');
  for (let i = 0; i < 400; i++) {
    const p = landMod.impactPointFor(c);
    if (p.mode === 'country') inC++;
    if (p.offsetKm > RADIUS) far++;
  }
  console.log(`  切到 country 模式后（莫斯科 400 次）：country 分支 ${inC} 次，`
    + `距首都 > ${RADIUS} km 的 ${far} 次`);
  ok(inC === 400, 'country 模式下全部走国土均匀分支', `${inC} / 400`);
  ok(far > 40, 'country 模式确实会跑到半径之外（说明模式真的换掉了）', `${far} / 400`);
  landMod.setImpactMode(before);
  ok(landMod.getMode() === 'radius', '能切回 radius 模式', String(landMod.getMode()));
}

// 新加坡没有多边形 → 必须走"陆地兜底"且仍在陆地上
{
  const sg = caps.find((c) => c.slug === 'singapore');
  let landOk = 0, cap0 = 0;
  for (let i = 0; i < 200; i++) {
    const p = landMod.impactPointFor(sg);
    if (p.mode === 'capital') { cap0++; continue; }
    if (landMod.isLand(p.lat, p.lon)) landOk++;
  }
  console.log(`  新加坡（国界数据里没有多边形）：陆地落点 ${landOk} · 退回首都 ${cap0}`);
  ok(landOk + cap0 === 200 && landOk > 0, '新加坡走陆地兜底，且落点确实在陆地');
}
// 两张遮罩都不可用 → 必须原样退回首都
{
  landMod.COUNTRY_MASK.ready = false;
  landMod.LAND_MASK.ready = false;
  const p = landMod.impactPointFor(caps[0]);
  landMod.COUNTRY_MASK.ready = true;
  landMod.LAND_MASK.ready = true;
  ok(p.lat === caps[0].lat && p.lon === caps[0].lon && p.mode === 'capital',
    '两张遮罩都不可用（file:// 打开）时原样退回首都，不瞎猜');
}

console.log('\n════ ③ 核战火场（Points 版）════');
const F0 = src.indexOf('/* ══ 核战火场');
// 火场模块的结束位置：紧跟其后的是「洲际导弹群」模块（不属于火场）。
// 之前这里锚的是 `// ── 火箭：`，导弹群插在中间之后就把导弹群的源码
// 也当成火场一起抠出来了 → 沙箱里报 FLIGHT_BASE is not defined。
const F1 = src.indexOf('/* ══ 洲际导弹群');
ok(F0 > 0 && F1 > F0, '找得到火场模块');

const globe = new THREE.Group();
const cityFx = Array.from({ length: 38 }, (_, i) => {
  const a = i / 38 * Math.PI * 2;
  return { obj: { visible: true }, local: new THREE.Vector3(Math.cos(a), 0.2, Math.sin(a)).normalize() };
});
const items = caps.map((c) => ({ local: new THREE.Vector3().copy(
  new THREE.Vector3(-Math.sin((90 - c.lat) * D2R) * Math.cos((c.lon + 180) * D2R),
    Math.cos((90 - c.lat) * D2R),
    Math.sin((90 - c.lat) * D2R) * Math.sin((c.lon + 180) * D2R))).normalize() }));

const mkFire = new Function('THREE', 'globe', 'cityFx', 'items', 'nightAt', 'console', `
  "use strict";
  ${src.slice(F0, F1)}
  return { warFire, FIRE_MAX, FIRE_PER, SMOKE_PER, NUKE_RING, BOMB_FIRE_LIFE,
           startWarFires, addBurnSite, updateWarFires };
`);
const F = mkFire(THREE, globe, cityFx, items, () => 1, { log() {}, warn() {} });

ok(F.FIRE_MAX === 470, '火源上限 470', String(F.FIRE_MAX));
F.startWarFires();
const expectEmitters = cityFx.length * 3 + items.length * 3;
console.log(`  常驻火源 ${F.warFire.n}（期望 ${expectEmitters} = 城市 ${cityFx.length}×3 + 首都 ${items.length}×3）`);
ok(F.warFire.n === expectEmitters, '城市与首都各自按倍数点火', `${F.warFire.n}`);
ok(F.warFire.n > 200, '火源比上一版（38 处）密集得多', `${F.warFire.n} 处`);
ok(globe.children.length === 2, '只有 2 个 draw call（火焰一片 + 烟一片）',
  `globe 子节点 ${globe.children.length}`);
const pf = F.warFire.ptsF.geometry.attributes.position;
ok(pf.count === F.FIRE_MAX * F.FIRE_PER, '火焰顶点数 = 上限 × 每处点数',
  `${pf.count} = ${F.FIRE_MAX}×${F.FIRE_PER}`);

// 逐帧：所有颜色必须在 [0,1]，位置必须是单位球面附近的点
let badCol = 0, badPos = 0, nan = 0, litMax = 0;
const DT = 1 / 60;
for (let f = 0; f < 900; f++) {
  F.updateWarFires(DT, f * DT);
  for (const key of ['geoF', 'geoS']) {
    const g = F.warFire[key];
    const P = g.attributes.position.array, C = g.attributes.color.array;
    for (let i = 0; i < C.length; i++) {
      if (!isFinite(C[i]) || C[i] < -1e-6 || C[i] > 1.0001) badCol++;
    }
    for (let i = 0; i < P.length; i += 3) {
      if (!isFinite(P[i]) || !isFinite(P[i + 1]) || !isFinite(P[i + 2])) { nan++; continue; }
      const r = Math.hypot(P[i], P[i + 1], P[i + 2]);
      // 0 = 已熄灭的槽位（颜色也是 0，不会被看见）
      if (r > 1e-6 && (r < 1.002 || r > 1.09)) badPos++;
    }
  }
}
ok(badCol === 0, '所有顶点颜色始终在 [0,1]', `越界 ${badCol}`);
ok(badPos === 0, '所有火焰/烟顶点都贴着球面（r 在 1.002~1.09）', `越界 ${badPos}`);
ok(nan === 0, '没有 NaN', `${nan} 处`);
// 熄灭的槽位必须写 0，否则残留顶点会一直亮着
{
  const P = F.warFire.geoF.attributes.position.array;
  const C = F.warFire.geoF.attributes.color.array;
  let dirty = 0;
  for (let i = F.warFire.n; i < F.warFire.nukeBase; i++) {
    for (let k = 0; k < F.FIRE_PER; k++) {
      const j = (i * F.FIRE_PER + k) * 3;
      if (C[j] || C[j + 1] || C[j + 2] || P[j] || P[j + 1] || P[j + 2]) dirty++;
    }
  }
  ok(dirty === 0, '未使用的槽位顶点被清零（不会有残留亮点）', `脏顶点 ${dirty}`);
}

// 核爆火场：环形复用，不越界
{
  const before = [];
  for (let i = F.warFire.nukeBase; i < F.warFire.bombBase; i++) before.push(F.warFire.list[i].age);
  for (let i = 0; i < 200; i++) {
    const a = i * 0.31;
    F.addBurnSite(new THREE.Vector3(Math.cos(a), 0.4, Math.sin(a)).normalize(), 1.9, false);
  }
  let perm = 0;
  for (let i = F.warFire.nukeBase; i < F.warFire.bombBase; i++) if (F.warFire.list[i].age < 1e8) perm++;
  console.log(`  连点 200 次核爆火场：核爆槽 ${F.warFire.bombBase - F.warFire.nukeBase} 个槽位，全部点亮 ${perm}`);
  ok(perm === F.warFire.bombBase - F.warFire.nukeBase, '核爆火场用满环形槽位且不越界');
  ok(F.warFire.nukeBase === F.warFire.n, '核爆槽从常驻火源之后开始');
  ok(F.warFire.bombBase >= F.warFire.nukeBase, '炸弹槽在核爆槽之后');
}

// 炸弹火场：有寿命，超时后自己熄灭；槽位复用不越界
{
  let ever = new Set();
  for (let i = 0; i < 400; i++) {
    const a = i * 0.17;
    F.addBurnSite(new THREE.Vector3(Math.cos(a), 0.4, Math.sin(a)).normalize(), 0.62, true);
    F.updateWarFires(DT, 20 + i * DT);
    ever.add(F.warFire.cur[1] % Math.max(1, F.FIRE_MAX - F.warFire.bombBase));
  }
  // 跑过寿命，全部应当熄灭
  for (let f = 0; f < 60 * 60; f++) F.updateWarFires(DT, 40 + f * DT);
  let alive = 0;
  for (let i = F.warFire.bombBase; i < F.FIRE_MAX; i++) {
    const e = F.warFire.list[i];
    if (e.life > 0 && e.age < e.life) alive++;
  }
  console.log(`  连点 400 次炸弹火场后跑满 60 秒：仍在燃烧 ${alive} 处`);
  ok(alive === 0, '炸弹火场到寿命后全部熄灭');
  ok(F.warFire.list.length === F.FIRE_MAX, '槽位预分配后长度不变（运行期没有 new）',
    `${F.warFire.list.length}`);
}

console.log('\n════ ④ 结构接线（源码）════');
ok(/const hit = impactPointFor\(target\);/.test(src),
  '核导弹用 impactPointFor 定弹着点');
ok(src.split('impactPointFor(target)').length - 1 >= 2,
  '轰炸机航段也用同一个函数');
ok(/const IMPACT_RADIUS_KM = 1000;/.test(src), '半径常量 = 1000 km');
ok(/let IMPACT_MODE = 'radius';/.test(src), "默认模式 = 'radius'（首都 1000 km 内）");
ok(/function setImpactMode\(m\)/.test(src), '有运行时切换模式的入口');
ok(/for \(let i = 0; i < 600; i\+\+\)/.test(src), '半径内重抽 600 次（惠灵顿那种海占 95% 的情况也不会退回首都）');
ok(/const th = Math\.acos\(1 - Math\.random\(\) \* \(1 - cMax\)\);/.test(src),
  '角距按 cos 分布采样（圆内按面积均匀，不挤在圆心）');
ok(/for \(let k = 0; k < 16; k\+\+\)/.test(src) && /const pi = t\.rep\[lo\];/.test(src),
  '国土撒点：格内重抽 + 兜底像素（两种偏差都堵住了）');
/* 左侧战报与首都列表的遮挡 */
ok(/body\.list-open #nukeLogWrap\{left:246px\}/.test(src),
  '首都列表打开时，核战战报整体右移让开（22 + 214 + 10 = 246）');
ok(/\$\('toggle'\)\.onclick = \(\) => \{[\s\S]{0,240}classList\.toggle\('list-open', open\)/.test(src),
  '☰ 按钮会同步 body.list-open');
ok(/@media\(max-width:900px\)\{[\s\S]{0,400}body\.list-open #nukeLogWrap\{left:22px;top:auto;bottom:150px/.test(src),
  '窄屏改成往下让（挪右会顶出画面）');
ok(/const dir = toVec3\(m\.hit\.lat, m\.hit\.lon\);/.test(src),
  'nukeImpact 用 m.hit 取弹着点');
ok(!/landPointNear/.test(src), '旧的海陆版选点函数已完全移除');
ok(/addBurnSite\(hit, 0\.62, true\);/.test(src), '炸弹落点会留一处小火场');
ok(/addBurnSite\(dir, type\.fireScale, type\.fireBomb\);/.test(src),
  '核爆点按弹型加火场（三种核弹不传 scale/bomb → 默认"长期燃烧"）');
ok(/const COUNTRY_ID = \{/.test(src), '页面里带了 slug → 国界 id 映射');
ok(/img\.src = '\.\/assets\/country-mask\.png';/.test(src), '会加载 country-mask.png');
ok(/cx\.imageSmoothingEnabled = false;/.test(src), '国界遮罩关掉了插值（id 图不能被混色）');
ok(/const FIRE_MAX = \d+;/.test(src) && /new THREE\.PointsMaterial/.test(src),
  '火场改成 Points 点云');
ok(!/function makeFire\(/.test(src), '旧的网格版火场已移除');
ok(/for \(let i = 0; i < cityFx\.length; i\+\+\) place\(/.test(src)
  && /for \(let i = 0; i < items\.length; i\+\+\) place\(/.test(src),
  '城市与首都分别点火');
ok(/addBurnSite\(hit, 0\.62, true\)/.test(src), '炸弹火场用 isBomb=true（有寿命）');
ok(/const BOMB_FIRE_LIFE = \d+;/.test(src), '炸弹火场寿命是常量');

console.log(`\n${fail === 0 ? '全部通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
