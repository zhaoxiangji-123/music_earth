/* ─────────────────────────────────────────────────────────────
   打包完整性自检
   ─────────────────────────────────────────────────────────────
   这一类 bug 是"拷到新电脑才发现"的典型：某个贴图/音频漏拷，
   页面不报错、只是安静地少一块东西，或者启动器缺文件直接报错。

   做法：把 index.html 里所有 `./xxx` 形式的资源引用全抓出来，
   逐个确认文件真的在包里；再加上运行必需的一批文件清单。
   另外反向确认：开发期的录屏/备份/日志这类不该进包的东西不在里面。
   ───────────────────────────────────────────────────────────── */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

let fail = 0;
const ok = (c, m, e = '') => { if (!c) fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}${e ? '  ' + e : ''}`); };

const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
const capSrc0 = fs.readFileSync(path.join(HERE, 'data/capitals.js'), 'utf8');
const SLUGS = [...capSrc0.matchAll(/slug:'([a-z]+)'/g)].map((m) => m[1]);

/* ── 1) 从 index.html 抽资源引用 ── */
console.log('════ 1) index.html 里引用的资源 ════');
const refs = new Set();
// 引号里的 ./ 路径
for (const m of html.matchAll(/['"]\.\/([^'"?]+)(?:\?[^'"]*)?['"]/g)) refs.add(m[1]);
// CSS url(./…)
for (const m of html.matchAll(/url\(\s*['"]?\.\/([^'")?]+)/g)) refs.add(m[1]);

const missing = [];
const dynamic = [];
for (const r of [...refs].sort()) {
  if (r.includes('${')) { dynamic.push(r); continue; }        // 模板路径单独展开，见下
  // 爆炸音效是"有就用、没有就现场合成"的可选文件，不算缺
  if (r === 'audio/爆炸.mp3') continue;
  if (!fs.existsSync(path.join(HERE, r))) missing.push(r);
}
console.log(`  抓 ${refs.size} 个引用（其中 ${dynamic.length} 个是模板路径，下面单独展开）`);
ok(missing.length === 0, '静态引用的资源全都在包里',
  missing.length ? `缺：${missing.join(', ')}` : '');

/* ── 1b) 模板资源路径：用 36 座首都的 slug 逐个展开核对 ── */
console.log('\n════ 1b) 模板资源路径（用真实 slug 展开） ════');
for (const tpl of dynamic) {
  // ./assets/flags/${c.slug}.svg  →  assets/flags/<slug>.svg
  const [pre, post] = tpl.split(/\$\{[^}]*\}/);
  let hit = 0;
  const missSlugs = [];
  for (const s of SLUGS) {
    const p = path.join(HERE, pre + s + (post || ''));
    if (fs.existsSync(p)) hit++; else missSlugs.push(s);
  }
  // 旗子必须有；照片是"有就用、没有显示占位"，所以只报告不判失败
  const isFlag = /flags\//.test(pre);
  const isPhoto = /photos\//.test(pre);
  const label = `${tpl} → ${hit}/${SLUGS.length}`;
  if (isFlag) ok(hit === SLUGS.length, `旗子：${label}`, missSlugs.length ? `缺 ${missSlugs.join(',')}` : '');
  else if (isPhoto) console.log(`  ℹ️  照片：${label}（缺的不影响运行，信息卡显示占位）`);
  else ok(hit > 0, label);
}

/* ── 2) 运行必需的文件 ── */
console.log('\n════ 2) 运行必需的文件 ════');
const NEED = [
  'index.html', 'serve.py', '启动.cmd', '自检.cmd', '使用说明.md',
  'lib/three.module.js', 'data/capitals.js',
  'assets/earth.jpg', 'assets/earth-night.jpg', 'assets/earth-ocean.png',
  'assets/earth-coast.png', 'assets/country-mask.png', 'assets/logo-outlined.png',
  'audio/the-end.mp3', 'audio/警报.MP3',
  '_world.geo.json',
];
for (const f of NEED) {
  const p = path.join(HERE, f);
  const exists = fs.existsSync(p);
  const size = exists ? fs.statSync(p).size : 0;
  ok(exists && size > 0, f, exists ? `${(size / 1024).toFixed(1)} KB` : '缺失');
}

/* ── 3) 三个大件的大小要对（防止拷了一半 / 拷成占位文件） ── */
console.log('\n════ 3) 关键文件大小 ════');
const SIZE = [
  ['audio/the-end.mp3', 9391655, '战时背景乐（Tommee Profitt - In the End）'],
  ['audio/警报.MP3', 1144004, '警报'],
  ['assets/country-mask.png', 17787, '36 国行政范围栅格'],
  ['lib/three.module.js', 0, 'Three.js（只要求非空）'],
];
for (const [f, want, desc] of SIZE) {
  const p = path.join(HERE, f);
  const size = fs.existsSync(p) ? fs.statSync(p).size : -1;
  if (want === 0) ok(size > 100000, `${desc}（${f}）大小正常`, `${size} 字节`);
  else ok(size === want, `${desc}（${f}）大小正确`, `${size} / ${want} 字节`);
}

/* ── 4) 每个首都都得有旗子；音乐/照片的覆盖情况一并报出来 ── */
console.log('\n════ 4) 首都资源覆盖 ════');
const capSrc = fs.readFileSync(path.join(HERE, 'data/capitals.js'), 'utf8');
const slugs = [...capSrc.matchAll(/slug:'([a-z]+)'/g)].map((m) => m[1]);
console.log(`  data/capitals.js 里 ${slugs.length} 座首都`);
ok(slugs.length >= 36, '首都数量 ≥ 36', `${slugs.length}`);
// 旗子是 svg（页面就是按 .svg 引的）
const noFlag = slugs.filter((s) => !fs.existsSync(path.join(HERE, 'assets/flags', `${s}.svg`)));
ok(noFlag.length === 0, '每座首都都有旗子（assets/flags/<slug>.svg）',
  noFlag.length ? `缺：${noFlag.join(', ')}` : `${slugs.length} 面`);
const photos = slugs.filter((s) => fs.existsSync(path.join(HERE, 'assets/photos', `${s}.jpg`)));
console.log(`  ℹ️  有照片的首都：${photos.length} / ${slugs.length}（缺的不影响运行）`);
// 城市音乐：MUSIC_TARGETS 里列出的文件必须都在
const mts = [...html.matchAll(/file:\s*'\.\/(assets\/[^']+\.mp3)'/g)].map((m) => m[1]);
const mtMiss = mts.filter((f) => !fs.existsSync(path.join(HERE, f)));
ok(mts.length > 0 && mtMiss.length === 0,
  `音乐表里 ${mts.length} 首曲子文件都在`, mtMiss.length ? `缺：${mtMiss.join(', ')}` : '');

/* ── 5) 不该进包的东西 ── */
console.log('\n════ 5) 不该进包的东西 ════');
const rootFiles = fs.readdirSync(HERE);
const bad = [];
for (const f of rootFiles) {
  if (/\.(mp4|mov|avi|mkv)$/i.test(f)) bad.push(`录屏 ${f}`);
  if (/\.bak$/i.test(f)) bad.push(`备份 ${f}`);
  if (/\.lnk$/i.test(f)) bad.push(`快捷方式 ${f}（含本机绝对路径）`);
}
ok(bad.length === 0, '没有录屏 / 备份 / 快捷方式', bad.join('；'));
// _verify_log.txt 是自检自己生成的调试产物，每次跑都会重新写；单独说明，不算失败
if (rootFiles.includes('_verify_log.txt')) {
  console.log('  ℹ️  _verify_log.txt 是 _verify_run.mjs 每次运行都会重写的调试日志，可以删');
}
const oneOff = rootFiles.filter((f) => /^_(make_portable|fix_portable_order|dbg_dir|dbg_traj|dbg_traj2)\.mjs$/.test(f));
ok(oneOff.length === 0, '没有遗留的一次性工具脚本', oneOff.join(', '));

/* ── 6) 启动器与服务器的硬性约束（搬机器最容易翻车的两处） ── */
console.log('\n════ 6) 启动器与服务器 ════');
{
  const bytes = fs.readFileSync(path.join(HERE, '启动.cmd'));
  const hasBom = bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
  const cr = [...bytes].filter((b) => b === 13).length;
  const lf = [...bytes].filter((b) => b === 10).length;
  ok(!hasBom, '启动.cmd 没有 BOM（有 BOM 时 cmd.exe 第一行就报错）');
  ok(cr === lf && cr > 0, '启动.cmd 是 CRLF', `CR=${cr} LF=${lf}`);
  const cmd = bytes.toString('utf8');
  ok(/chcp 65001/.test(cmd), '启动.cmd 开头切到 UTF-8 代码页（否则中文乱码）');
  ok(!/[A-Za-z]:\\\\/.test(cmd) && !/F:\\ai/.test(cmd),
    '启动.cmd 里没有写死的盘符/绝对路径（整个文件夹可任意搬）');
  ok(/%~dp0/.test(cmd), '启动.cmd 用 %~dp0 定位自己所在的目录');
  ok(/serve\.py/.test(cmd), '启动.cmd 用的是自带的 serve.py');
}
{
  const py = fs.readFileSync(path.join(HERE, 'serve.py'), 'utf8');
  ok(/Content-Range/.test(py) && /206/.test(py), 'serve.py 支持 Range（206）');
  ok(!/F:\\\\ai|F:\/ai/.test(py), 'serve.py 里没有写死路径');
}
{
  const j = fs.readFileSync(path.join(HERE, '自检.cmd'), 'utf8');
  ok(/runtime\\node\\node\.exe/.test(j), '自检.cmd 优先用自带的 runtime\\node');
  ok(/node -v/.test(j), '自检.cmd 会探测系统 Node');
  ok(/nodejs\.org/.test(j), '自检.cmd 里给了 Node.js 的下载地址');
  ok(/准备环境\.cmd/.test(j), '自检.cmd 缺 Node 时会引导去 准备环境.cmd');
  const suites = [...j.matchAll(/"_(\w+)\.mjs/g)].map((m) => '_' + m[1] + '.mjs');
  const miss = suites.filter((s) => !fs.existsSync(path.join(HERE, s)));
  ok(suites.length >= 10 && miss.length === 0,
    `自检.cmd 列了 ${suites.length} 个套件且文件都在`, miss.length ? `缺：${miss.join(', ')}` : '');
  // 反向：包里的套件也应当都被自检.cmd 列到
  const inPkg = rootFiles.filter((f) => /^_check_.*\.mjs$/.test(f));
  const notListed = inPkg.filter((f) => !j.includes(f));
  ok(notListed.length === 0, '包里的 _check_*.mjs 都被自检.cmd 列到了',
    notListed.length ? `漏：${notListed.join(', ')}` : '');
}

/* ── 7) 环境自动补齐（准备环境.cmd） ── */
console.log('\n════ 7) 环境自动补齐 ════');
{
  const prep = fs.readFileSync(path.join(HERE, '准备环境.cmd'), 'utf8');
  const pb = fs.readFileSync(path.join(HERE, '准备环境.cmd'));
  ok(!(pb[0] === 0xEF && pb[1] === 0xBB), '准备环境.cmd 没有 BOM');
  const cr = [...pb].filter((b) => b === 13).length, lf = [...pb].filter((b) => b === 10).length;
  ok(cr === lf && cr > 0, '准备环境.cmd 是 CRLF', `CR=${cr} LF=${lf}`);
  ok(/chcp 65001/.test(prep), '准备环境.cmd 切到 UTF-8 代码页');
  /* 两个官方地址是我**实测下载过**的（大小与 sha256 见 使用说明.md），
     这里锁住，免得以后被改成没验过的版本。
     Node 的地址是用 %NODE_VER% 拼的（只有一个地方要改），所以分开查。 */
  ok(/python-3\.12\.8-embed-amd64\.zip/.test(prep),
    'Python 用的是实测过的 python.org 官方 embeddable 地址');
  ok(/set "NODE_VER=v24\.21\.0"/.test(prep)
    && /nodejs\.org\/dist\/%NODE_VER%\/node-%NODE_VER%-win-x64\.zip/.test(prep),
    'Node 用的是实测过的 nodejs.org 官方 win-x64 地址（版本用变量，便于升级）');
  ok(/curl\.exe/.test(prep), '下载方式 1：curl.exe（Win10 1803+ 自带）');
  ok(/Invoke-WebRequest/.test(prep), '下载方式 2：PowerShell（curl 不通时兜底）');
  ok(/_fetch_runtime\.mjs/.test(prep), '下载方式 3：自带 Node 的 fetch');
  ok(/手动下载/.test(prep), '三条都不通时给出手动下载指引');
  ok(/tar\.exe -xf/.test(prep), '解压用 Windows 自带的 tar.exe');
  ok(/Expand-Archive/.test(prep), 'tar 不行时退回 PowerShell Expand-Archive');
  ok(/python-embed\.zip/.test(prep) && /发现 runtime/.test(prep),
    '支持离线：把 zip 放进 runtime\\ 就直接解压，不联网');
  ok(/for \/d %%E in/.test(prep), '用单字符的 for 变量 %%E 遍历子目录');
  ok(!/for \/d %%[A-Za-z][0-9]/.test(prep),
    '没有用多字符的 for 变量（%%D2 那种会报 "%D2 was unexpected"）');
  ok(!/tar\.exe[^\r\n]*strip-components/.test(prep),
    'tar 命令里没有 --strip-components（Python 的 zip 没有外层目录，剥一层会一个文件都解不出来）');
  ok(fs.existsSync(path.join(HERE, '_fetch_runtime.mjs')), '_fetch_runtime.mjs 存在');
}
{
  const s = fs.readFileSync(path.join(HERE, '启动.cmd'), 'utf8');
  ok(/if exist "runtime\\python\\python\.exe" set "PY=runtime\\python\\python\.exe"/.test(s),
    '启动.cmd 优先用自带的 runtime\\python');
  ok(/准备环境\.cmd/.test(s), '启动.cmd 缺 Python 时会引导去 准备环境.cmd');
  ok(/if not defined PY \(\s*py -c "pass"/.test(s),
    '探测候选套在 if (...) 里（否则 && 会看上一次的 errorlevel，把选好的解释器覆盖掉）');
}
{
  const cs = fs.readFileSync(path.join(HERE, '_check_server.mjs'), 'utf8');
  ok(/runtime', 'python', 'python\.exe'/.test(cs), '_check_server.mjs 也优先找 runtime\\python');
  ok(/spawnSync/.test(cs), '用 spawnSync 真跑一遍来挑 Python（stdio: ignore）');
  ok(/SKIP  没找到 Python/.test(cs), '找不到 Python 时是明确的 SKIP，而不是崩掉');
}

console.log(`\n${fail === 0 ? '打包完整性检查通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
