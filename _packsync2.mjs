/* 把 dev(F:\ai\globe) 同步到发行包(F:\ai\赵相机的核战音乐地球)。
   规则沿用打包时定下的那套：
     · 排除：runtime/、_verify_log.txt、*.bak、*.mp4、*.lnk、_*_module.txt、一次性工具
     · README.md → 开发记录.md（改名）
     · 包里的 自检.cmd 要多列一个 _check_package.mjs（只有打包后才有意义），
       并把"跑完 N 个自检套件"改成实际条数
   Node 用 Buffer 原样拷贝，中文不会像 PowerShell 那样被弄坏。 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = join(dirname(HERE), '赵相机的核战音乐地球');

const SKIP_DIR = new Set(['runtime', '.git']);
const SKIP_FILE = [
  /^_verify_log\.txt$/,
  /\.bak$/i, /\.mp4$/i, /\.mov$/i, /\.lnk$/i,
  /^_.*_module\.txt$/,
  /^_splice_.*\.mjs$/, /^_fix_.*\.mjs$/, /^_packsync\.mjs$/, /^_sync_package\.mjs$/,
  /^_og_insert\.mjs$/, /^_runall\.ps1$/,
];
const skip = (name) => SKIP_FILE.some((re) => re.test(name));

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIR.has(e.name)) walk(join(dir, e.name), out); }
    else if (!skip(e.name)) out.push(join(dir, e.name));
  }
  return out;
}

mkdirSync(PKG, { recursive: true });
const files = walk(HERE);
let copied = 0, same = 0;
for (const abs of files) {
  let rel = relative(HERE, abs);
  if (rel === 'README.md') rel = '开发记录.md';
  const dst = join(PKG, rel);
  const buf = readFileSync(abs);
  if (existsSync(dst) && readFileSync(dst).equals(buf)) { same++; continue; }
  mkdirSync(dirname(dst), { recursive: true });
  writeFileSync(dst, buf);
  copied++;
}
console.log(`同步完成：写入/更新 ${copied} 个，未变 ${same} 个，源共 ${files.length} 个`);

{ /* 包里的 自检.cmd：补 _check_package.mjs，并把套件数改成实际条数 */
  const p = join(PKG, '自检.cmd');
  const txt = readFileSync(p, 'utf8');
  let out = txt;
  if (!out.includes('_check_package.mjs')) {
    out = out.replace(/(\r?\n)(\) do \()/, (m, nl, tail) =>
      `${nl}  "_check_package.mjs 打包完整性（资源有没有拷全 / 启动器的硬性约束）"${nl}${tail}`);
  }
  const n = [...out.matchAll(/"_(\w+)\.mjs/g)].length;
  out = out.replace(/跑完 \d+ 个自检套件/, `跑完 ${n} 个自检套件`);
  if (out !== txt) writeFileSync(p, out, 'utf8');
  const suites = [...out.matchAll(/"_(\w+)\.mjs/g)].map((m) => m[1]);
  console.log(`包内 自检.cmd 列了 ${suites.length} 个套件：${suites.join(', ')}`);
}

{ /* 反向：包里有没有源里已经不存在的文件（_insert_swarm.mjs 是有意留的历史工具） */
  const pkgFiles = walk(PKG).map((p) => relative(PKG, p));
  const srcSet = new Set(files.map((p) => relative(HERE, p))
    .map((r) => (r === 'README.md' ? '开发记录.md' : r)));
  const extra = pkgFiles.filter((f) => !srcSet.has(f));
  console.log(extra.length ? `包里多出 ${extra.length} 个：${extra.join(', ')}` : '包里没有多余文件');
}
