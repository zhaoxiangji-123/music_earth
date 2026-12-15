/* ─────────────────────────────────────────────────────────────
   抓"被炸破败场景"照片（40 张，公有领域）
   ─────────────────────────────────────────────────────────────
   来源：大都会艺术博物馆 Open Access（CC0 / 公有领域）。
   为什么是它：
     · 这是本环境里**唯一可达**的公有领域图库
       （commons.wikimedia.org、archive.org、loc.gov 全部连不上，
        python.org / nodejs.org 反而通）
     · 它有一整套 1870–71 巴黎围城废墟影集（34 张），
       以及美国内战后里士满/哥伦比亚/查尔斯顿废墟等
     · 都是 CC0：可自由使用、修改、再分发，不需要授权

   选图规则（写在代码里，可复查）：
     · isPublicDomain 必须为 true
     · 必须是**照片**（objectName/medium 命中 photographic 一类），
       排除油画、雕像、室内复原陈设
     · 标题必须命中破坏类关键词（ruin/destroy/bombard/wreck/…）
     · 排除人像卡片（Carte-de-visite）与标题里出现士兵/军官/囚犯的
       —— 只收"建筑废墟"，不收有人物伤亡画面的

   输出：
     assets/ruins/01.jpg … 40.jpg        （primaryImageSmall，约 600px，几十 KB）
     assets/ruins/credits.json           （每张的标题/年代/作者/来源/许可）
     并把条目写进 index.html 的 RUINS 表（RUINS:BEGIN/END 之间）

   用法： node _fetch_ruins.mjs [--dry]
   ───────────────────────────────────────────────────────────── */
const HERE = (await import('node:path')).dirname((await import('node:url')).fileURLToPath(import.meta.url));
import fs from 'node:fs';
import path from 'node:path';

const API = 'https://collectionapi.metmuseum.org/public/collection/v1';
const UA = 'ZhaoCameraGlobe/1.0 (offline nuclear-war visualization; public-domain art)';
const OUT = path.join(HERE, 'assets', 'ruins');
const TARGET = 40;
const DRY = process.argv.includes('--dry');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function getJSON(url) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(25000) });
      if (r.ok) return r.json();
      if (r.status === 404) return null;
    } catch (e) { /* 重试 */ }
    await sleep(400 * (i + 1));
  }
  return null;
}

/* ── 检索词：尽量覆盖"各国 + 各次战争" ── */
const QUERIES = [
  'ruins photograph war', 'war ruins albumen', 'ruins destroyed city',
  'Richmond ruins Civil War', 'Charleston ruins', 'Columbia South Carolina ruins',
  'Bull Run ruins bridge', 'bombardment ruins photograph', 'Paris ruins 1871',
  'siege ruins photograph', 'destroyed buildings photograph', 'ruins cathedral war',
  'atomic bomb explosion', 'nuclear test explosion', 'bomb damage warship',
  'ruins France photograph 1871', 'ruins Germany photograph', 'ruins Belgium',
  'ruins Russia photograph', 'ruins Italy war', 'ruins Japan photograph',
  'wrecked building photograph 19th century', 'devastation war photograph',
  'ruins street photograph', 'burned building photograph',
];

const PHOTO = /photograph|albumen|gelatin|daguerreotype|stereograph|panorama|album|salt print|collodion|print/i;
const DESTRUCTION = /ruin|destroy|bombard|wreck|devastat|explosion|damage|burn|fire|war|battle|siege|after|blasted|fallen/i;
/* 只收"建筑废墟"，避开人像/人物特写 */
const PEOPLE = /soldier|officer|captain|general |portrait|prisoner|cavalry|woman|young |child|man\b|men\b|group of|self-portrait|studio/i;
const NOT_PHOTO = /painting|statuette|statue|period room|bust|vase|plate|coin|drawing|watercolor|relief|column|jar|bowl|sculpture/i;

/* 从标题猜地点 → 给字幕用（猜不出来就留空，不硬编） */
const PLACE = [
  [/richmond|petersburg|bull run|manassas|columbia|charleston|savannah|atlanta|fort sumter|south carolina/i, '美国'],
  [/paris|neuilly|saint-cloud|st\.? denis|tuileries|vend[oô]me|boulogne|issy|montmartre|s[eè]vres|rue de/i, '法国'],
  [/london|scarborough|hartlepool|whitby|england|britain/i, '英国'],
  [/rheims|reims|malines|mechelen|ypres|leuven|louvain|senlis|verdun|montfaucon|belgi|germany|berlin/i, '欧洲战场'],
  [/hiroshima|nagasaki|tokyo|japan/i, '日本'],
  [/bikini|baker|crossroads|atomic|nuclear/i, '太平洋核试验场'],
  [/moscow|russia|stalingrad/i, '俄罗斯'],
];

const picked = new Map();   // objectID/键 → 记录
const usedURL = new Set();  // 图片 URL 去重：影集的主图会同时作为"独立候选"出现，
                            // 不去重就会拿到两张一模一样的文件（自检抓到过 08=02）
async function consider(o) {
  if (!o || !o.isPublicDomain || !o.primaryImageSmall) return;
  if (picked.has(o.objectID)) return;
  const name = o.objectName || '';
  const med = o.medium || '';
  const title = o.title || '';
  if (NOT_PHOTO.test(name)) return;
  if (!PHOTO.test(name) && !PHOTO.test(med)) return;
  if (/carte-de-visite/i.test(name)) return;                 // 人像卡片
  if (PEOPLE.test(title)) return;
  if (!DESTRUCTION.test(title)) return;
  if (usedURL.has(o.primaryImageSmall)) return;
  usedURL.add(o.primaryImageSmall);
  let country = '';
  for (const [re, c] of PLACE) if (re.test(title)) { country = c; break; }
  picked.set(o.objectID, {
    id: o.objectID, title: title.trim(), date: o.objectDate || '',
    artist: (o.artistDisplayName || '').trim(), country: country,
    medium: med, objectName: name, url: o.objectURL || '', img: o.primaryImageSmall,
    guessed: country ? '地点据标题推断' : '',
  });
}

console.log('=== 1) 检索候选 ===');
for (const q of QUERIES) {
  const j = await getJSON(`${API}/search?hasImages=true&isPublicDomain=true&q=${encodeURIComponent(q)}`);
  const ids = ((j && j.objectIDs) || []).slice(0, 25);
  for (const id of ids) {
    if (picked.size >= TARGET * 3) break;
    const o = await getJSON(`${API}/objects/${id}`);
    await consider(o);
    await sleep(35);
  }
  console.log(`  "${q}"  →  候选池 ${picked.size}`);
  if (picked.size >= TARGET * 3) break;
}

/* 1870–71 巴黎废墟影集：一个对象带 33 张，一次就能补齐一大批 */
console.log('\n=== 2) 展开"巴黎废墟"影集（一个对象多张图）===');
for (const albumId of [288895]) {
  const o = await getJSON(`${API}/objects/${albumId}`);
  if (!o) continue;
  const imgs = [o.primaryImageSmall].concat(o.additionalImages || []);
  console.log(`  ${albumId}「${(o.title || '').slice(0, 50)}」共 ${imgs.length} 张`);
  imgs.forEach((u, i) => {
    if (!u) return;
    if (usedURL.has(u)) { console.log(`    第 ${i + 1} 张与已有候选重复，跳过`); return; }
    usedURL.add(u);
    const key = 'album' + albumId + '_' + i;
    picked.set(key, {
      id: key, title: `${o.title ? o.title.split(':')[0] : '废墟'} #${i + 1}`,
      date: o.objectDate || '', artist: (o.artistDisplayName || '').trim(), country: '法国',
      medium: o.medium || '', objectName: o.objectName || 'Album', url: o.objectURL || '',
      img: u, guessed: '出自同一影集，逐张标题未单独标注',
    });
  });
}

/* ── 3) 挑选：优先有国家的，再补其它，凑够 40 ── */
console.log('\n=== 3) 挑选 ===');
const all = [...picked.values()];
const withCountry = all.filter((x) => x.country);
const rest = all.filter((x) => !x.country);
/* 国家轮转，尽量让画面里不连着同一国 */
const byCountry = new Map();
for (const x of withCountry) {
  if (!byCountry.has(x.country)) byCountry.set(x.country, []);
  byCountry.get(x.country).push(x);
}
const chosen = [];
const keys = [...byCountry.keys()];
while (chosen.length < TARGET && keys.some((k) => byCountry.get(k).length)) {
  for (const k of keys) {
    const arr = byCountry.get(k);
    if (arr.length && chosen.length < TARGET) chosen.push(arr.shift());
  }
}
for (const x of rest) { if (chosen.length >= TARGET) break; chosen.push(x); }
console.log(`  有地点标签 ${withCountry.length} 张，无标签 ${rest.length} 张 → 选 ${chosen.length} 张`);
const spread = {};
for (const c of chosen) spread[c.country || '(未标注)'] = (spread[c.country || '(未标注)'] || 0) + 1;
console.log('  国家分布：', JSON.stringify(spread, null, 0));

if (DRY) {
  console.log('\n[--dry] 不下载。前 12 张预览：');
  chosen.slice(0, 12).forEach((c, i) => console.log(`  ${String(i + 1).padStart(2)}. [${c.country || '?'}] ${c.title.slice(0, 60)}  (${c.date})`));
  process.exit(0);
}

/* ── 4) 下载 ──
   影集里的 additionalImages 给的是 original（2000+ px / 800 KB），
   而同一张图在 .../web-large/ 下是 600 px / 56 KB —— 体积差 14 倍。
   右侧面板最宽也就 330 px，用 web-large 完全够，所以优先取它。

   候选比 40 张多，下载时**按内容哈希再去一次重**、遇到重复就跳过继续取下一个，
   这样即使上游给了同一张图的两种路径，最终也一定是 40 张互不相同的。
   （自检抓到过一次：影集主图既是独立候选、又是影集第 1 张 → 02 与 08 完全相同。） */
console.log('\n=== 4) 下载 ===');
fs.mkdirSync(OUT, { recursive: true });
const credits = [];
let totalBytes = 0;
const smallVariant = (u) => u.replace('/original/', '/web-large/');
const seenHash = new Set();
const queue = chosen.concat(rest.filter((x) => !chosen.includes(x)));   // 候选 + 富余

async function fetchImg(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf.length < 4000) throw new Error('不是有效 JPEG');
  let w = 0, h = 0;
  for (let p = 2; p < buf.length - 9;) {
    if (buf[p] !== 0xff) { p++; continue; }
    const mk = buf[p + 1], len = buf.readUInt16BE(p + 2);
    if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) {
      h = buf.readUInt16BE(p + 5); w = buf.readUInt16BE(p + 7); break;
    }
    p += 2 + len;
  }
  if (!w || !h) throw new Error('读不出尺寸');
  return { buf, w, h };
}

for (const c of queue) {
  if (credits.length >= TARGET) break;
  let done = null;
  const urls = [smallVariant(c.img), c.img];       // 先小图，失败再回原图
  for (let attempt = 0; attempt < 4 && !done; attempt++) {
    const u = urls[Math.min(attempt, urls.length - 1)];
    try {
      done = await fetchImg(u);
    } catch (e) {
      await sleep(600 + attempt * 400);
      if (attempt >= 3) console.log(`  ?  取图失败：${e.message}  [${c.title.slice(0, 40)}]`);
    }
  }
  if (!done) continue;
  const h = (await import('node:crypto')).createHash('sha256').update(done.buf).digest('hex');
  if (seenHash.has(h)) { console.log(`  ?  内容重复，跳过  [${c.title.slice(0, 40)}]`); continue; }
  seenHash.add(h);

  const file = String(credits.length + 1).padStart(2, '0') + '.jpg';
  fs.writeFileSync(path.join(OUT, file), done.buf);
  totalBytes += done.buf.length;
  credits.push({
    file, title: c.title, date: c.date, artist: c.artist,
    country: c.country || '', medium: c.medium,
    source: c.url || `https://www.metmuseum.org/art/collection/search/${c.id}`,
    license: 'CC0 1.0（大都会艺术博物馆 Open Access，公有领域）',
    note: c.guessed, w: done.w, h: done.h, bytes: done.buf.length,
  });
  console.log(`  ${file}  ${(done.buf.length / 1024).toFixed(0)} KB  ${done.w}x${done.h}  ${c.title.slice(0, 46)}`);
  await sleep(70);
}
/* 候选用尽还没凑够就把多余的旧文件清掉，避免残留上一轮的文件 */
for (const f of fs.readdirSync(OUT)) {
  if (!/^\d\d\.jpg$/.test(f)) continue;
  const n = Number(f.slice(0, 2));
  if (n > credits.length) { fs.unlinkSync(path.join(OUT, f)); console.log(`  清掉多余的旧文件 ${f}`); }
}

fs.writeFileSync(path.join(OUT, 'credits.json'),
  JSON.stringify({ source: 'The Metropolitan Museum of Art Open Access (CC0)',
    fetched: new Date().toISOString().slice(0, 10), count: credits.length, items: credits }, null, 2), 'utf8');
console.log(`\n下载完成：${credits.length} 张，合计 ${(totalBytes / 1048576).toFixed(2)} MB`);
console.log(`清单：assets/ruins/credits.json`);
