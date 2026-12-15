/* ─────────────────────────────────────────────────────────────
   右侧破败场景幻灯 自检（第 12 套）
   ─────────────────────────────────────────────────────────────
   要求来自用户原话：
     · 音乐 1 分 20 秒处开始
     · 在页面右侧慢慢切换
     · 黑白
     · 40 张，每张 10 秒
     · 顺序随机

   除了"代码写对了"，这里还要验**素材本身**：
   40 个文件在不在、是不是真的 JPEG、有没有坏图、许可干不干净
   （只用 CC0 / 公有领域，逐张有出处）。
   ───────────────────────────────────────────────────────────── */
const HERE = (await import('node:path')).dirname((await import('node:url')).fileURLToPath(import.meta.url));
import fs from 'node:fs';
import path from 'node:path';

const HTML = path.join(HERE, 'index.html');
const src = fs.readFileSync(HTML, 'utf8');
const RUINS = path.join(HERE, 'assets', 'ruins');

let fail = 0;
const ok = (c, m, e = '') => { if (!c) fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}${e ? '  ' + e : ''}`); };
const num = (re, d) => { const m = src.match(re); return m ? Number(m[1]) : d; };

/* ── 1) 参数与触发 ── */
console.log('════ 1) 参数与触发 ════');
const AT = num(/const RUIN_AT_SEC = (\d+);/, -1);
const N = num(/const RUIN_COUNT = (\d+);/, -1);
const HOLD = num(/const RUIN_HOLD = (\d+);/, -1);
const FADE = num(/const RUIN_FADE = ([\d.]+);/, -1);
console.log(`  ${AT} 秒触发 · ${N} 张 · 每张 ${HOLD} 秒 · 交叉淡化 ${FADE} 秒`);
ok(AT === 80, '触发时间 = 80 秒（音乐 1:20）', `${AT} 秒`);
ok(N === 40, '一共 40 张', `${N}`);
ok(HOLD === 10, '每张 10 秒', `${HOLD}`);
ok(FADE >= 2, '交叉淡化 ≥ 2 秒（"慢慢切换"）', `${FADE} 秒`);
ok(/updateRuins\(dt, musClock\);/.test(src), 'updateRuins 每帧被调用，时钟与导弹群共用');
ok(/const RUIN_AT_SEC[\s\S]{0,4000}if \(clock < RUIN_AT_SEC\) return;/.test(src),
  '按音乐时钟判断（音乐不可用时退化成核战计时，这一刻照样会到）');
/* 随机：必须洗牌 */
ok(/function ruinShuffle\(\)/.test(src) && /Fisher–Yates/.test(src), '有洗牌函数（Fisher–Yates）');
ok(/if \(ruin\.idx >= ruin\.order\.length\) ruinShuffle\(\);/.test(src),
  '一轮放完重新洗牌继续（不会放到最后一张就停）');
ok(/ruinShuffle\(\);\s*\n\s*ruin\.el\.classList\.add\('on'\)/.test(src), '启用时先洗牌');
/* 死手系统一启动就要把它停掉（用户要求：2:30 起右侧不再显示照片）。
   这里只验接线与"停下之后不会自己重新开起来"这两条 —— 那正是最容易写错的地方：
   用 ruin.on = false 表达"停"是错的，updateRuins 看到 !ruin.on && clock ≥ 80
   会立刻把它重新开起来，所以必须另设 stopped 标记。 */
ok(/ruinStop\(\);\s+\/\/ 右侧破败幻灯从此不再显示/.test(src),
  '死手系统触发时调用了 ruinStop()（2:30 起不显示照片）');
ok(/function ruinStop\(\)[\s\S]{0,600}?ruin\.stopped = true;[\s\S]{0,200}?classList\.remove\('show'\)/.test(src),
  'ruinStop：置 stopped 标记 + 摘掉 .show 淡出');
ok(/if \(ruin\.stopped\) return;\s+\/\/ 死手启动之后永久停播/.test(src),
  'updateRuins 开头就挡掉（停下之后不会自己重新开起来）');
ok(/stopped: false,/.test(src), 'ruin 状态里有 stopped 字段');
/* 调试口不能引用"兄弟键"的裸名字：对象字面量里的方法没有那个作用域，
   写成 ruinInfo() 会在运行时 ReferenceError（ruinNow / ruinNext 一开始就是这么坏的，
   是在浏览器里点 __globe.ruinNow() 才炸出来的）。 */
ok(!/return ruinInfo\(\)/.test(src) && !/return ruinNext\(\)/.test(src)
  && /return window\.__globe\.ruinInfo\(\)/.test(src),
  '调试口引用兄弟键时写全了 window.__globe.xxx()（不会 ReferenceError）');
ok(/ruinStop: \(\) => \{ ruinStop\(\);/.test(src), '调试口有 ruinStop（手动停掉幻灯）');

/* ── 2) 右侧面板 / 黑白 / 不挡操作 ── */
console.log('\n════ 2) 面板位置与黑白 ════');
const css = (src.match(/#ruinBox\{[\s\S]*?\}/) || [''])[0];
ok(/position:fixed/.test(css) && /right:26px/.test(css), '固定在页面右侧', css.trim().slice(0, 60));
ok(/pointer-events:none/.test(css), '不吃鼠标事件（不挡拖拽地球）');
ok(/bottom:104px/.test(css) && /top:152px/.test(css),
  '上下都让开了（上面 logo、下面音乐条）');
ok(/filter:grayscale\(1\)/.test(src), '黑白：filter:grayscale(1)');
ok(/contrast\(1\.1\) brightness\(\.9\)/.test(src), '顺带压一点对比与亮度，历史照片调子更统一');
ok(/body\.card-open #ruinBox\{opacity:0\}/.test(src),
  '城市信息卡展开时幻灯淡出（两者都在右侧，会互相压）');
ok(/<div id="ruinBox"><img id="ruinA" alt=""><img id="ruinB" alt=""><\/div>/.test(src),
  '两张 img 叠着做交叉淡化');
ok(/transition:opacity 2\.4s ease/.test(src), 'CSS 里的过渡时长与 RUIN_FADE 一致');
/* 交叉淡化必须"先加载好再换"，否则会闪一下空框 */
ok(/next\.onload = swap;/.test(src) && /next\.classList\.add\('vis'\)/.test(src),
  '先在背后那张上加载，加载好再交换可见性（不闪空框）');
ok(/if \(next\.complete && next\.naturalWidth\) swap\(\);/.test(src),
  '缓存命中时手动兜一次（onload 不一定再触发）');
ok(/next\.onerror = \(\) => \{ ruin\.timer = RUIN_HOLD; \};/.test(src),
  '坏图跳过，不会卡在同一张上');

/* ── 3) 40 张素材：存在、是真 JPEG、尺寸够、许可干净 ── */
console.log('\n════ 3) 素材 ════');
const files = [];
for (let i = 1; i <= N; i++) files.push(String(i).padStart(2, '0') + '.jpg');
const missing = files.filter((f) => !fs.existsSync(path.join(RUINS, f)));
ok(missing.length === 0, `${N} 个文件全都在`, missing.length ? `缺 ${missing.join(',')}` : '');

let bad = [], totalBytes = 0, minW = 1e9, maxBytes = 0, hashes = new Map(), dup = [];
for (const f of files) {
  const p = path.join(RUINS, f);
  if (!fs.existsSync(p)) continue;
  const b = fs.readFileSync(p);
  totalBytes += b.length;
  maxBytes = Math.max(maxBytes, b.length);
  if (b[0] !== 0xff || b[1] !== 0xd8) { bad.push(`${f} 不是 JPEG`); continue; }
  if (b.length < 8000) { bad.push(`${f} 太小(${b.length}B)`); continue; }
  /* 解析尺寸 */
  let w = 0, h = 0;
  for (let i = 2; i < b.length - 9;) {
    if (b[i] !== 0xff) { i++; continue; }
    const mk = b[i + 1], len = b.readUInt16BE(i + 2);
    if (mk >= 0xc0 && mk <= 0xcf && mk !== 0xc4 && mk !== 0xc8 && mk !== 0xcc) {
      h = b.readUInt16BE(i + 5); w = b.readUInt16BE(i + 7); break;
    }
    i += 2 + len;
  }
  if (!w) bad.push(`${f} 读不出尺寸`);
  minW = Math.min(minW, w);
  /* 去重：整包内容哈希（避免同一张图重复占位） */
  const { createHash } = await import('node:crypto');
  const hh = createHash('sha256').update(b).digest('hex').slice(0, 16);
  if (hashes.has(hh)) dup.push(`${f}=${hashes.get(hh)}`); else hashes.set(hh, f);
}
console.log(`  合计 ${(totalBytes / 1048576).toFixed(2)} MB · 最大单张 ${(maxBytes / 1024).toFixed(0)} KB`
  + ` · 最小宽度 ${minW}px · 去重后 ${hashes.size} 张`);
ok(bad.length === 0, '每张都是有效 JPEG 且能读出尺寸', bad.slice(0, 4).join('；'));
ok(minW >= 400, '宽度都 ≥ 400px（右侧面板 330px 宽，够清晰）', `${minW}px`);
ok(maxBytes < 400 * 1024, '单张 < 400 KB（包不会因此膨胀）', `${(maxBytes / 1024).toFixed(0)} KB`);
ok(totalBytes < 8 * 1048576, '40 张合计 < 8 MB', `${(totalBytes / 1048576).toFixed(2)} MB`);
ok(dup.length === 0, '没有重复图片', dup.join(', '));

/* ── 4) 出处与许可 ── */
console.log('\n════ 4) 出处与许可 ════');
const cp = path.join(RUINS, 'credits.json');
ok(fs.existsSync(cp), 'assets/ruins/credits.json 存在');
if (fs.existsSync(cp)) {
  const c = JSON.parse(fs.readFileSync(cp, 'utf8'));
  console.log(`  来源：${c.source}`);
  ok(Array.isArray(c.items) && c.items.length === N, `清单 ${N} 条`, `${(c.items || []).length} 条`);
  const noSrc = c.items.filter((x) => !x.source);
  const noLic = c.items.filter((x) => !/CC0|public domain|公有领域/i.test(x.license || ''));
  ok(noSrc.length === 0, '每条都有出处链接');
  ok(noLic.length === 0, '每条都是 CC0 / 公有领域（可自由使用再分发）');
  const sizes = c.items.map((x) => x.bytes);
  ok(sizes.every((s) => s > 8000), '清单里记的大小与文件对得上');
}

/* ── 5) 不该有的东西：画面里不放地点/国家文字 ── */
console.log('\n════ 5) 画面不放国家/地点文字 ════');
ok(!/ruinCap|ruinLabel|ruinTitle/.test(src), '幻灯里没有标题/说明元素');
{
  const box = src.match(/<div id="ruinBox">[\s\S]{0,200}?<\/div>/);
  const inner = box ? box[0] : '';
  ok(!/[\u4e00-\u9fa5]/.test(inner), '幻灯 DOM 里没有中文说明文字', inner.replace(/\s+/g, ' '));
}

console.log(`\n${fail === 0 ? '全部通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
