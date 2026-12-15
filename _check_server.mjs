/* ── 可移植路径 ─────────────────────────────────────────
   所有路径都从**本文件的位置**推导，不写死盘符 ——
   整个文件夹可以搬到任何电脑、任何目录，自检照样能跑。 */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* ─────────────────────────────────────────────────────────────
   本地服务器 + 音频循环 自检
   ─────────────────────────────────────────────────────────────
   背景：启动.cmd 原来用 `python -m http.server`，而 Python 自带的
   SimpleHTTPRequestHandler **不支持 Range 请求** —— 它忽略 Range 头、
   永远回 200 + 整个文件、也不发 Accept-Ranges。
   对 <audio> 来说就是"没有可 seek 的区间"，而 `loop = true` 的实现
   正是"结尾 seek 回 0"，于是音乐放完一遍就停住，不循环。

   这个套件自己把 serve.py 拉起来（stdio 忽略，不需要抓管道），
   再发真实的 HTTP 请求核对：
     · 完整 GET  → 200 + Accept-Ranges + 内容逐字节一致
     · Range     → 206 + Content-Range + **返回的字节真的对得上偏移**
     · 越界      → 416
     · HEAD      → 200 且带 Accept-Ranges
     · 其它文件（index.html / png / 警报.MP3）仍然正常
   顺带核对"接线"：启动.cmd 用的是 serve.py、页面用的是 hardLoop。
   ───────────────────────────────────────────────────────────── */
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = HERE;
const PORT = 8793;
const FILE = ROOT + '/audio/the-end.mp3';

let fail = 0;
const ok = (c, m, e = '') => { if (!c) fail++; console.log(`  ${c ? 'PASS' : 'FAIL'}  ${m}${e ? '  ' + e : ''}`); };

const buf = fs.readFileSync(FILE);
const total = buf.length;

/* 先做**不依赖服务器**的静态核对，这样即使端口起不来也有结论 */
console.log('════ 0) 接线（静态） ════');
{
  const cmd = fs.readFileSync(ROOT + '/启动.cmd', 'utf8');
  ok(/serve\.py/.test(cmd), '启动.cmd 用的是自带的 serve.py');
  ok(!/-m http\.server/.test(cmd.replace(/^\s*REM.*$/gm, '')),
    '启动.cmd 里没有真的再去跑 -m http.server（REM 注释行不算）');
  const bytes = fs.readFileSync(ROOT + '/启动.cmd');
  const cr = [...bytes].filter((b) => b === 13).length;
  const lf = [...bytes].filter((b) => b === 10).length;
  ok(cr === lf && cr > 0, '启动.cmd 行尾是 CRLF 且数量一致', `CR=${cr} LF=${lf}`);
  /* 批处理文件的两条硬性约束（两条都踩过坑）：
       · 不能有 BOM —— 有 BOM 时 cmd.exe 连第一行 @echo off 都会报错
       · 行尾必须是 CRLF —— 只写 LF 会让 cmd 解析错乱
         （曾经报过 '†' 不是内部或外部命令）
     中文是允许的，但必须先 chcp 65001，否则在 GBK 控制台上是乱码。 */
  const hasBom = bytes[0] === 0xEF && bytes[1] === 0xBB && bytes[2] === 0xBF;
  ok(!hasBom, '启动.cmd 没有 BOM');
  const nonAscii = [...bytes].filter((b) => b > 127).length;
  ok(nonAscii === 0 || /chcp 65001/.test(cmd),
    nonAscii ? `启动.cmd 含中文（${nonAscii} 个非 ASCII 字节）且已 chcp 65001`
      : '启动.cmd 是纯 ASCII');

  const py = fs.readFileSync(ROOT + '/serve.py', 'utf8');
  ok(/206/.test(py) && /Content-Range/.test(py), 'serve.py 里有 206 + Content-Range');
  ok(/Accept-Ranges/.test(py), 'serve.py 会发 Accept-Ranges');
  ok(/ThreadingTCPServer/.test(py), 'serve.py 是多线程的（多个音频并发请求不会互相阻塞）');

  const html = fs.readFileSync(ROOT + '/index.html', 'utf8');
  ok(/const hardLoop = \(el\) => \{/.test(html), '页面里有 hardLoop');
  /* 关键：hardLoop 必须把 loop 设成 **false**。
     规范里 loop 为真时，元素到结尾会 seek 回起点然后 return，`ended` **不触发**；
     而 seek 正是"服务器不支持 Range"时会静默失败的那一步 ——
     于是"loop=true + ended 兜底"这条兜底在最需要它的时候永远走不到。
     这是上一版没修好的根因，必须锁住。 */
  ok(/el\.loop = false;\s*\/\/ 关键：让 ended 能触发/.test(html),
    'hardLoop 把 loop 设为 false（这样 ended 才会触发）');
  ok(/el\.addEventListener\('ended', restart\)/.test(html), 'hardLoop 监听 ended');
  ok(/el\.addEventListener\('timeupdate', \(\) => \{/.test(html)
    && /if \(el\.currentTime >= d - 0\.18\) restart\(\);/.test(html),
    'hardLoop 还监听 timeupdate，在距结尾 0.18 秒时提前重启（双保险）');
  ok(/seeked = el\.currentTime < 0\.25;/.test(html),
    '重启时先试 currentTime = 0，并**立刻读回来验证** seek 是否真的生效');
  ok(/el\.src = el\.src;\s*\n\s*el\.load\(\);\s*\n\s*el\.play\(\)/.test(html),
    'seek 不生效时退到"重新赋 src"（不需要 seek 能力）');
  ok(/el\._loopRestarts\+\+/.test(html), '每次重启都计数（浏览器里可核对）');

  // 其中两处调用：城市曲 hardLoop(el) / 战时背景乐 hardLoop(wEl) / 警报 hardLoop(sEl)
  const calls = ['hardLoop(el)', 'hardLoop(wEl)', 'hardLoop(sEl)']
    .filter((c) => html.includes(c));
  ok(calls.length === 3, '三个媒体元素（城市曲 / 战时背景乐 / 警报）都走 hardLoop',
    calls.join(' '));
  ok(!/wEl\.loop = true|sEl\.loop = true/.test(html),
    '不再只设一个 loop 标志就算完（那是上一版的错误做法）');
  /* 版本号：媒体缓存缓存的是整条响应（含"没有 Accept-Ranges"这个事实），
     不加 ?v= 有可能换了服务器还在吃旧的。 */
  ok(/const AUDIO_VER = '\d+';/.test(html), '有 AUDIO_VER 版本号');
  ok((html.match(/new Audio\(audioUrl\(/g) || []).length >= 2,
    '音频 URL 都经过 audioUrl（带版本号，绕开旧缓存）',
    `${(html.match(/new Audio\(audioUrl\(/g) || []).length} 处`);
  ok(/audioSeek: \(\) => \{/.test(html), '页面里留了 audioSeek 探针（可在浏览器里核对 seekable）');
}

/* ── 拉起服务器 ── */
console.log('\n════ 1) 起服务器 ════');
/* 先找一台能用的 Python —— 必须优先找**自带的便携版** runtime\python：
   在"新电脑什么都没装"的情况下，只有它存在（准备环境.cmd 解压出来的），
   而裸命令 `python` 在 PATH 里是找不到的。找不到就明确跳过而不是报错，
   因为跑网页本身只需要 启动.cmd，它会自己处理 Python。 */
function findPython() {
  const cands = [
    path.join(ROOT, 'runtime', 'python', 'python.exe'),
    path.join(ROOT, 'runtime', 'python', 'python'),
    'py', 'python', 'python3',
  ];
  for (const c of cands) {
    try {
      // stdio 必须是 'ignore'：沙箱/受限环境下抓管道会 EPERM
      const r = spawnSync(c, ['-c', 'pass'], { stdio: 'ignore', timeout: 8000 });
      if (r.status === 0) return c;
    } catch (e) { /* 换下一个 */ }
  }
  return null;
}
const PYTHON = findPython();
if (!PYTHON) {
  console.log('  SKIP  没找到 Python —— 跳过服务器部分。');
  console.log('        （跑网页只需要 启动.cmd，它会自动处理 Python；');
  console.log('          想跑完这最后一个套件，先双击 准备环境.cmd。）');
  process.exitCode = fail === 0 ? 0 : 1;
} else {
console.log(`  用 ${PYTHON} 起服务器`);

// stdio: 'ignore' —— 沙箱下抓管道会 EPERM，忽略则可用
const child = spawn(PYTHON, ['serve.py', String(PORT), '127.0.0.1'],
  { cwd: ROOT, stdio: 'ignore' });

function request(path, headers = {}, method = 'GET') {
  return new Promise((resolve, reject) => {
    const r = http.request({ host: '127.0.0.1', port: PORT, path: encodeURI(path), method, headers },
      (resp) => {
        const chunks = [];
        resp.on('data', (d) => chunks.push(d));
        resp.on('end', () => resolve({
          status: resp.statusCode, headers: resp.headers, body: Buffer.concat(chunks),
        }));
      });
    r.on('error', reject);
    r.end();
  });
}

let ready = false;
for (let i = 0; i < 60 && !ready; i++) {
  try { await request('/index.html'); ready = true; } catch (e) { await new Promise((r) => setTimeout(r, 150)); }
}
ok(ready, `serve.py 启动成功并在 ${PORT} 端口响应`);
if (!ready) {
  child.kill();
  console.log(`\n有 ${fail} 项失败 ❌`);
  process.exitCode = 1;
} else {
  console.log('\n════ 2) 完整 GET ════');
  {
    const r = await request('/audio/the-end.mp3');
    ok(r.status === 200, '状态码 200', String(r.status));
    ok(r.headers['accept-ranges'] === 'bytes', 'Accept-Ranges: bytes（浏览器据此才认为可 seek）',
      String(r.headers['accept-ranges']));
    ok(Number(r.headers['content-length']) === total, 'Content-Length = 文件大小',
      r.headers['content-length']);
    ok(crypto.createHash('sha256').update(r.body).digest('hex')
      === crypto.createHash('sha256').update(buf).digest('hex'), '内容与文件逐字节一致');
  }

  console.log('\n════ 3) Range（循环能否工作的关键） ════');
  {
    const r = await request('/audio/the-end.mp3', { Range: 'bytes=0-1023' });
    ok(r.status === 206, '头部 Range → 206（以前是 200）', String(r.status));
    ok(r.headers['content-range'] === `bytes 0-1023/${total}`, 'Content-Range 正确',
      String(r.headers['content-range']));
    ok(r.body.length === 1024, '只回 1024 字节', `${r.body.length}`);
    ok(r.body.equals(buf.subarray(0, 1024)), '这 1024 字节与文件开头完全一致');
  }
  {
    const r = await request('/audio/the-end.mp3', { Range: 'bytes=5000000-5000999' });
    ok(r.status === 206 && r.body.length === 1000, '中段 Range → 206 + 1000 字节',
      `${r.status} / ${r.body.length}`);
    ok(r.body.equals(buf.subarray(5000000, 5001000)), '与文件对应偏移一致（seek 真正生效）');
  }
  {
    const r = await request('/audio/the-end.mp3', { Range: 'bytes=-500' });
    ok(r.status === 206 && r.body.equals(buf.subarray(total - 500)), '后缀 Range（bytes=-500）正确');
  }
  {
    const r = await request('/audio/the-end.mp3', { Range: 'bytes=99999999-' });
    ok(r.status === 416, '越界 Range → 416', String(r.status));
    ok(r.headers['content-range'] === `bytes */${total}`, 'Content-Range: bytes */size',
      String(r.headers['content-range']));
  }
  {
    const r = await request('/audio/the-end.mp3', {}, 'HEAD');
    ok(r.status === 200 && r.body.length === 0, 'HEAD → 200 且无响应体');
    ok(r.headers['accept-ranges'] === 'bytes', 'HEAD 也带 Accept-Ranges');
  }
  {
    // 带 ?v= 版本号的请求也必须能 Range（页面就是这么请求的）
    const r = await request('/audio/the-end.mp3?v=2', { Range: 'bytes=0-999' });
    ok(r.status === 206 && r.body.length === 1000 && r.body.equals(buf.subarray(0, 1000)),
      '带 ?v= 查询串的 Range 请求同样正确（页面真实用法）',
      `${r.status} / ${r.body.length}`);
  }

  console.log('\n════ 4) 其它资源仍然正常 ════');
  for (const p of ['/index.html', '/assets/country-mask.png', '/audio/警报.MP3']) {
    const r = await request(p);
    ok(r.status === 200 && r.body.length > 0, `GET ${p}`,
      `${r.status} / ${r.body.length} 字节 / ${r.headers['content-type']}`);
  }

  child.kill();
  // 等进程真的退出，避免端口占用影响下次运行
  await new Promise((r) => { child.once('exit', r); setTimeout(r, 1500); });
  console.log('\n服务器已关闭');
}
}   // ← 收掉"找到了 Python"的那个 else

console.log(`\n${fail === 0 ? '全部通过 ✅' : `有 ${fail} 项失败 ❌`}`);
process.exitCode = fail === 0 ? 0 : 1;
