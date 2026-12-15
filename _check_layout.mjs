// 校验音轨布局：0 号必须是背景底，地点曲从 1 号开始，
// 且 nearestTrackOf 的 +CITY_OFFSET 偏移必须与之一致。
// 这类"偏移量依赖数组顺序"的代码最容易在后续插入新曲目时错位，所以单列一项检查。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
const block = html.match(/const MUSIC_TARGETS = \[([\s\S]*?)\];/)[1];

// 逐条解析（保持顺序）
const entries = [];
for (const m of block.matchAll(/\{([^}]*)\}/g)) {
  const body = m[1];
  const slug = (body.match(/slug:\s*'([^']*)'/) || [, null])[1];
  const file = (body.match(/file:\s*'\.\/([^']+)'/) || [, ''])[1];
  const label = (body.match(/label:\s*'((?:[^'\\]|\\.)*)'/) || [, ''])[1];
  const ambient = /ambient:\s*true/.test(body);
  entries.push({ slug, file, label, ambient });
}

console.log('=== audio.tracks 布局 ===');
let ok = true;
entries.forEach((e, i) => {
  const kind = e.ambient ? '背景底' : (i === 0 ? '!! 应为背景底' : '地点曲');
  const tag = e.ambient && i === 0 ? 'OK' : (i === 0 ? 'FAIL' : 'OK');
  if (i === 0 && !e.ambient) ok = false;
  console.log(`  [${String(i).padStart(2)}] ${tag}  ${kind}  slug=${e.slug === null ? '(null)' : e.slug}  ${e.file}`);
});

console.log('\n=== 检查 ===');
const amb = entries.filter((e) => e.ambient);
const city = entries.filter((e) => !e.ambient);
console.log(`  背景底 ${amb.length} 条（应为 1）  ${amb.length === 1 ? 'OK' : 'FAIL'}`);
if (amb.length !== 1) ok = false;
if (entries[0] && !entries[0].ambient) { console.log('  FAIL 0 号不是背景底 —— CITY_OFFSET=1 的偏移会错位'); ok = false; }
else console.log('  OK 0 号是背景底，CITY_OFFSET=1 成立');

// 每条地点曲的 slug 都能在建都数据里找到
const capSrc = fs.readFileSync(path.join(HERE, 'data', 'capitals.js'), 'utf8');
const bad = city.filter((e) => !new RegExp(`slug:\\s*'${e.slug}'`).test(capSrc));
console.log(`  地点曲 slug 全部命中首都数据  ${bad.length === 0 ? 'OK' : 'FAIL ' + bad.map((b) => b.slug).join(',')}`);
if (bad.length) ok = false;

// 音频文件都存在
const noFile = entries.filter((e) => !fs.existsSync(path.join(HERE, e.file)));
console.log(`  音频文件全部存在  ${noFile.length === 0 ? 'OK' : 'FAIL ' + noFile.map((b) => b.file).join(',')}`);
if (noFile.length) ok = false;

// 代码里的偏移常量
const off = html.match(/const CITY_OFFSET = (\d+)/);
const ambK = html.match(/const AMBIENT_K = (\d+)/);
console.log(`  代码 CITY_OFFSET=${off ? off[1] : '?'}  AMBIENT_K=${ambK ? ambK[1] : '?'}`);
if (!off || +off[1] !== 1) { console.log('  FAIL CITY_OFFSET 应为 1'); ok = false; }
if (!ambK || +ambK[1] !== 0) { console.log('  FAIL AMBIENT_K 应为 0'); ok = false; }

console.log(`\n地点曲 ${city.length} 首，背景底 ${amb.length} 首`);
console.log(ok ? '布局检查通过' : '布局检查失败');
process.exitCode = ok ? 0 : 1;
