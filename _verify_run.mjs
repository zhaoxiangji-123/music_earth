// 同进程运行校验并写 UTF-8 日志。
// 不用 PowerShell 的 > 重定向：它会把 stdout 写成 UTF-16 LE（带 FF FE BOM），
// 中文全变乱码。这里由 node 自己写文件，编码可控。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from './_verify_lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const { ok, text } = await run();

fs.writeFileSync(path.join(HERE, '_verify_log.txt'), text, 'utf8');

const lines = text.split('\n');
const fails = lines.filter((l) => l.includes('FAIL'));
console.log('日志已写入（UTF-8）  行数:', lines.length);
console.log('FAIL 数:', fails.length);
fails.forEach((l) => console.log('  ' + l.trim()));
console.log('总结行:', (lines.find((l) => /全部通过|存在失败项/.test(l)) || '(未找到)').trim());
process.exitCode = ok ? 0 : 1;
