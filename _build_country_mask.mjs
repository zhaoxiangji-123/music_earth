/* ── 可移植路径 ─────────────────────────────────────────
   所有路径都从**本文件的位置**推导，不写死盘符 ——
   整个文件夹可以搬到任何电脑、任何目录，自检照样能跑。 */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* ─────────────────────────────────────────────────────────────
   构建 assets/country-mask.png —— 36 个目标国家的「行政范围」栅格
   ─────────────────────────────────────────────────────────────
   为什么需要它：
     上一版把落点限制在"首都周边 2.6° 内的陆地"，但 2.6° ≈ 289 km，
     对小国（韩国、希腊、意大利）会越境或出海，对大国（俄罗斯、中国）
     又太保守。用户要的是「该国家的行政范围」—— 这必须有国界数据。

   做法：
     1. 读 _world.geo.json（Natural Earth 派生的 180 国 GeoJSON）
     2. 把 36 座首都的国家按名字对上（只有 Türkiye→Turkey、
        United States→United States of America 两处别名，新加坡无多边形）
     3. 扫描线填充：每行求多边形与该纬线的交点，偶奇规则填 span，
        写进 2048×1024 的 id 图（id = 1..36，0 = 别的国家/海洋）
     4. 编码成 8 位灰度 PNG，落到 assets/country-mask.png
     5. 逐座首都核对：它自己那个像素必须是它自己的 id

   运行：node _build_country_mask.mjs
   ═════════════════════════════════════════════════════════════ */
import fs from 'node:fs';
import zlib from 'node:zlib';

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const W = 2048, H = 1024;
const OUT = path.join(HERE, 'assets', 'country-mask.png');
const GEO = path.join(HERE, '_world.geo.json');

/* ── CRC32（PNG 每个 chunk 都要） ── */
const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return (buf) => {
    let c = -1;
    for (let i = 0; i < buf.length; i++) c = t[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
})();

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(CRC(td));
  return Buffer.concat([len, td, crc]);
}
/* 8 位灰度 PNG，filter 全 0（id 图不需要预测滤波，而且必须**逐像素精确**：
   任何有损/预测滤波都可能让相邻 id 互相污染） */
function encodeGrayPNG(w, h, px) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc(h * (w + 1));
  for (let y = 0; y < h; y++) {
    raw[y * (w + 1)] = 0;
    Buffer.from(px.buffer, px.byteOffset + y * w, w).copy(raw, y * (w + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ── 首都清单（与 data/capitals.js 一致；cen 用来对国界） ── */
const { CAPITALS } = await import(pathToFileURL(path.join(HERE, 'data', 'capitals.js')).href);
const ALIAS = {
  'Türkiye': 'Turkey',
  'United States': 'United States of America',
};
const geo = JSON.parse(fs.readFileSync(GEO, 'utf8'));
const byName = new Map();
for (const f of geo.features) {
  if (f.properties && f.properties.name) byName.set(f.properties.name, f);
}

console.log(`GeoJSON: ${geo.features.length} 个国家/地区 · 首都 ${CAPITALS.length} 座\n`);
const list = [];        // { slug, zh, cen, lat, lon, id, feat }
const missing = [];
CAPITALS.forEach((c, i) => {
  const nm = ALIAS[c.cen] || c.cen;
  const feat = byName.get(nm);
  if (!feat) { missing.push(`${c.zh}(${c.cen})`); list.push({ ...c, id: 0, feat: null }); return; }
  list.push({ ...c, id: i + 1, feat });
});
console.log(`对不上国界的：${missing.length ? missing.join('、') : '无'}`);
if (missing.length) console.log('  （这些国家没有多边形 → 运行时会退回"首都周边的陆地"策略）');

/* ── 扫描线填充 ──
   经度要先去环绕：俄罗斯/新西兰/斐济这类跨 ±180° 的环，
   不拆开就会在贴图上横着拉出一条假边。 */
function unwrap(ring) {
  const out = [];
  let prev = null;
  for (const pt of ring) {
    let lon = pt[0];
    if (prev !== null) {
      while (lon - prev > 180) lon -= 360;
      while (prev - lon > 180) lon += 360;
    }
    out.push([lon, pt[1]]);
    prev = lon;
  }
  return out;
}
function ringsOf(feat) {
  const g = feat.geometry;
  const rings = [];
  const push = (poly) => { for (const r of poly) rings.push(unwrap(r)); };
  if (g.type === 'Polygon') push(g.coordinates);
  else if (g.type === 'MultiPolygon') for (const p of g.coordinates) push(p);
  return rings;
}

const mask = new Uint8Array(W * H);
let filled = 0;
for (const c of list) {
  if (!c.feat) continue;
  const rings = ringsOf(c.feat);
  // 预展开每个环的包围纬度，减少无谓的求交
  const prepped = rings.map((r) => {
    let lo = 90, hi = -90;
    for (const p of r) { if (p[1] < lo) lo = p[1]; if (p[1] > hi) hi = p[1]; }
    return { r, lo, hi };
  });
  for (let y = 0; y < H; y++) {
    const lat = 90 - (y + 0.5) * 180 / H;
    const xs = [];
    for (const { r, lo, hi } of prepped) {
      if (lat < lo || lat > hi) continue;
      for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        if ((a[1] > lat) === (b[1] > lat)) continue;      // 该边不跨这条纬线
        const t = (lat - a[1]) / (b[1] - a[1]);
        xs.push(a[0] + t * (b[0] - a[0]));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {           // 偶奇规则
      let x0 = Math.ceil((xs[k] + 180) / 360 * W - 0.5);
      let x1 = Math.floor((xs[k + 1] + 180) / 360 * W - 0.5);
      if (x1 < x0) continue;
      for (let x = x0; x <= x1; x++) {
        const xx = ((x % W) + W) % W;
        mask[y * W + xx] = c.id;
        filled++;
      }
    }
  }
}
console.log(`\n填充像素 ${filled}（占 ${(filled / (W * H) * 100).toFixed(1)}%）`);

/* ── 逐座首都核对：自己那个像素必须是自己的 id ── */
console.log('\n=== 首都像素核对 ===');
const at = (lat, lon) => {
  const x = ((Math.floor((lon + 180) / 360 * W) % W) + W) % W;
  const y = Math.max(0, Math.min(H - 1, Math.floor((90 - lat) / 180 * H)));
  return mask[y * W + x];
};
let bad = 0;
for (const c of list) {
  if (!c.feat) { console.log(`  ${c.zh.padEnd(7)} 无国界多边形 → 运行时退回陆地策略`); continue; }
  const got = at(c.lat, c.lon);
  const good = got === c.id;
  if (!good) bad++;
  console.log(`  ${c.zh.padEnd(7)} id=${String(c.id).padStart(2)} 像素=${String(got).padStart(2)}`
    + `  ${good ? 'OK' : '不一致（首都落在边界/海上，需要膨胀）'}`);
}
console.log(`\n不一致 ${bad} 座`);

/* ── 每国像素数与"首都到本国最远像素"的角距（用来确认落点范围） ── */
console.log('\n=== 各国在栅格里的规模 ===');
const D2R = Math.PI / 180;
for (const c of list) {
  if (!c.feat) continue;
  let cnt = 0, maxDeg = 0;
  const cl = Math.cos(c.lat * D2R), sl = Math.sin(c.lat * D2R);
  for (let y = 0; y < H; y++) {
    const lat = 90 - (y + 0.5) * 180 / H;
    const sp = Math.sin(lat * D2R), cp = Math.cos(lat * D2R);
    for (let x = 0; x < W; x++) {
      if (mask[y * W + x] !== c.id) continue;
      cnt++;
      const lon = (x + 0.5) * 360 / W - 180;
      const d = Math.acos(Math.min(1, sl * sp + cl * cp * Math.cos(lon * D2R - c.lon * D2R))) / D2R;
      if (d > maxDeg) maxDeg = d;
    }
  }
  console.log(`  ${c.zh.padEnd(7)} id=${String(c.id).padStart(2)} 像素 ${String(cnt).padStart(6)}`
    + `  最远角距 ${maxDeg.toFixed(2)}° (${Math.round(maxDeg * 111)} km)`);
}

const png = encodeGrayPNG(W, H, mask);
fs.writeFileSync(OUT, png);
console.log(`\n已写出 ${OUT}  ${(png.length / 1024).toFixed(1)} KB  ${W}×${H}`);

/* ── 输出给页面的 slug → id 映射 ── */
const mapLines = list.map((c) => `${c.slug}: ${c.id}`).join(', ');
console.log('\n--- 页面用 COUNTRY_ID 映射（复制进 index.html）---');
console.log(mapLines);
