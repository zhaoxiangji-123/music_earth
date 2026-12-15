/* 极简下载器：给"系统里没有 curl/PowerShell 能用的 TLS，但已经有 Node"的
   情况兜底。用法：node _fetch_runtime.mjs <url> <输出文件>
   （Node 自带 OpenSSL，不走 Windows 的 schannel，所以在某些被安全软件
   接管了 TLS 的机器上，它反而比 curl 更容易成功。） */
import fs from 'node:fs';

const [url, out] = process.argv.slice(2);
if (!url || !out) {
  console.error('用法: node _fetch_runtime.mjs <url> <输出文件>');
  process.exit(2);
}
try {
  const r = await fetch(url, { redirect: 'follow' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const buf = Buffer.from(await r.arrayBuffer());
  fs.writeFileSync(out, buf);
  console.log(`  已下载 ${buf.length} 字节 → ${out}`);
} catch (e) {
  console.error('  下载失败：' + e.message);
  process.exit(1);
}
