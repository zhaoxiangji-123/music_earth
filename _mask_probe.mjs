/* ── 可移植路径 ─────────────────────────────────────────
   所有路径都从**本文件的位置**推导，不写死盘符 ——
   整个文件夹可以搬到任何电脑、任何目录，自检照样能跑。 */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* 探针：解码 earth-ocean.png，确认红通道到底是"海洋权重"还是"陆地权重"，
   并用真实遮罩验证 landPointNear 的落点策略。 */
import fs from 'node:fs';
import zlib from 'node:zlib';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  if (depth !== 8) throw new Error(`只支持 8 位，实际 ${depth} 位`);
  if (interlace) throw new Error('不支持隔行扫描');
  const chans = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[ctype];
  if (!chans) throw new Error(`不支持的 colorType ${ctype}`);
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
      if (f === 1) v += a;
      else if (f === 2) v += b;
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

const png = decodePNG(fs.readFileSync(path.join(HERE, 'assets', 'earth-ocean.png')));
console.log(`earth-ocean.png  ${png.W}×${png.H}  colorType=${png.ctype}  通道=${png.chans}`);

// 红通道（palette 的话就先查表）
const chans = png.chans;
const R = (x, y) => {
  const i = (y * png.W + x) * chans;
  if (png.ctype === 3) return png.palette[png.data[i] * 3];
  return png.data[i];
};
const D2R = Math.PI / 180;
const px = (lat, lon) => {
  let x = Math.floor(((lon + 180) / 360) * png.W);
  let y = Math.floor(((90 - lat) / 180) * png.H);
  x = ((x % png.W) + png.W) % png.W;
  y = Math.max(0, Math.min(png.H - 1, y));
  return R(x, y);
};

console.log('\n=== 已知地点的红通道值（着色器里 _oc>0.35 才画海浪 → 高值应为海洋）===');
const probes = [
  ['太平洋中部', 0, -150], ['大西洋中部', 30, -40], ['印度洋', -20, 80],
  ['华盛顿 DC', 38.9, -77.0], ['北京', 39.9, 116.4], ['莫斯科', 55.8, 37.6],
  ['亚马逊雨林', -3, -60], ['撒哈拉', 22, 12], ['澳大利亚中部', -25, 133],
  ['东京', 35.7, 139.7], ['伦敦', 51.5, -0.13], ['雅典', 38.0, 23.7],
  ['开罗', 30.0, 31.2], ['首尔', 37.6, 127.0], ['新德里', 28.6, 77.2],
];
for (const [n, la, lo] of probes) {
  const v = px(la, lo);
  console.log(`  ${n.padEnd(14)} (${String(la).padStart(6)}, ${String(lo).padStart(7)})  R=${String(v).padStart(3)}`
    + `  → ${v >= 128 ? '判为海洋' : '判为陆地'}`);
}

// 落点策略验证
const isLand = (lat, lon) => px(lat, lon) < 128;
function landPointNear(lat, lon, maxDeg) {
  for (let i = 0; i < 40; i++) {
    const r = maxDeg * Math.sqrt(Math.random());
    const a = Math.random() * 6.283;
    const cl = Math.cos(lat * D2R);
    let la = lat + r * Math.cos(a);
    let lo = lon + r * Math.sin(a) / Math.max(0.12, cl);
    la = Math.max(-89, Math.min(89, la));
    lo = ((lo + 180) % 360 + 360) % 360 - 180;
    if (isLand(la, lo)) return { lat: la, lon: lo, offsetKm: Math.round(r * 111), fell: false };
  }
  return { lat, lon, offsetKm: 0, fell: true };
}

console.log('\n=== 落点策略：首都周边 2.6° 内随机取陆地 ===');
console.log('  城市            样本  全落陆地  平均距市中心  最远    取不到陆地次数');
const CAPS = [
  ['华盛顿', 38.9072, -77.0369], ['北京', 39.9042, 116.4074], ['莫斯科', 55.7558, 37.6173],
  ['伦敦', 51.5074, -0.1278], ['东京', 35.6762, 139.6503], ['雅典', 37.9838, 23.7275],
  ['开罗', 30.0444, 31.2357], ['巴西利亚', -15.7975, -47.8919], ['堪培拉', -35.2809, 149.1300],
  ['阿布贾', 9.0765, 7.3986], ['首尔', 37.5665, 126.9780], ['新德里', 28.6139, 77.2090],
];
for (const [name, la, lo] of CAPS) {
  let land = 0, fell = 0, sum = 0, mx = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    const p = landPointNear(la, lo, 2.6);
    if (p.fell) fell++; else { land++; sum += p.offsetKm; mx = Math.max(mx, p.offsetKm); }
  }
  console.log(`  ${name.padEnd(14)} ${N}    ${String(land).padStart(3)}/${N}`
    + `      ${(sum / Math.max(1, land)).toFixed(0).padStart(3)} km     ${String(mx).padStart(3)} km     ${fell}`);
}

// 命中点确实在陆地 + 不超过上限距离
console.log('\n=== 抽样核查：落点是否（a）在陆地（b）不超过上限距离 ===');
let bad = 0, over = 0, tried = 0;
for (let i = 0; i < 4000; i++) {
  const [name, la, lo] = CAPS[i % CAPS.length];
  const p = landPointNear(la, lo, 2.6);
  if (p.fell) continue;
  tried++;
  if (!isLand(p.lat, p.lon)) bad++;
  // 球面距离（度）
  const d = Math.acos(Math.min(1, Math.sin(la * D2R) * Math.sin(p.lat * D2R)
    + Math.cos(la * D2R) * Math.cos(p.lat * D2R) * Math.cos((p.lon - lo) * D2R))) / D2R;
  if (d > 2.6 * 1.35) over++;
  void name;
}
console.log(`  有效落点 ${tried} 个：不在陆地的 ${bad} 个，超出距离上限的 ${over} 个`);
console.log(`  ${bad === 0 && over === 0 ? '通过 ✅' : '不通过 ❌'}`);

/* ── 关键：页面里会先把 4096×2048 缩到 1024×512 再读像素。
     缩放用的是什么滤波会影响海岸线的判定（沿海首都可能被判成海），
     所以这里按 4×4 箱式平均模拟一次，再跑同样的策略验证。 ── */
const DW = 1024, DH = 512;
const fx = png.W / DW, fy = png.H / DH;
const small = new Uint8Array(DW * DH);
for (let y = 0; y < DH; y++) {
  for (let x = 0; x < DW; x++) {
    let sum = 0, n = 0;
    for (let j = 0; j < fy; j++) {
      for (let i = 0; i < fx; i++) { sum += R(x * fx + i, y * fy + j); n++; }
    }
    small[y * DW + x] = Math.round(sum / n);
  }
}
const pxS = (lat, lon) => {
  let x = Math.floor(((lon + 180) / 360) * DW);
  let y = Math.floor(((90 - lat) / 180) * DH);
  x = ((x % DW) + DW) % DW;
  y = Math.max(0, Math.min(DH - 1, y));
  return small[y * DW + x];
};
const isLandS = (lat, lon) => pxS(lat, lon) < 128;
function pickS(lat, lon, maxDeg) {
  for (let i = 0; i < 40; i++) {
    const r = maxDeg * Math.sqrt(Math.random());
    const a = Math.random() * 6.283;
    const cl = Math.cos(lat * D2R);
    let la = Math.max(-89, Math.min(89, lat + r * Math.cos(a)));
    let lo = lon + r * Math.sin(a) / Math.max(0.12, cl);
    lo = ((lo + 180) % 360 + 360) % 360 - 180;
    if (isLandS(la, lo)) return { lat: la, lon: lo, offsetKm: Math.round(r * 111), fell: false };
  }
  return { lat, lon, offsetKm: 0, fell: true };
}
console.log(`\n=== 缩放后（${DW}×${DH}，4×4 箱式平均）再验一次 ===`);
console.log('  城市            全落陆地   平均距离   取不到陆地次数');
let badS = 0, fellS = 0;
for (const [name, la, lo] of CAPS) {
  let land = 0, fell = 0, sum = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    const p = pickS(la, lo, 2.6);
    if (p.fell) { fell++; fellS++; } else { land++; sum += p.offsetKm; if (!isLandS(p.lat, p.lon)) badS++; }
  }
  console.log(`  ${name.padEnd(14)} ${String(land).padStart(3)}/${N}`
    + `     ${(sum / Math.max(1, land)).toFixed(0).padStart(3)} km     ${fell}`);
}
console.log(`  缩放后：不在陆地的 ${badS} 个，40 次都没找到陆地的 ${fellS} 次`);
console.log(`  ${badS === 0 && fellS === 0 ? '通过 ✅' : '不通过 ❌'}`);

