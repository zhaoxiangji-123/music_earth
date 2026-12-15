// globe 最终校验（薄入口）
//
// 真正的检查逻辑在 _verify_lib.mjs；这里只负责跑一次并设置退出码。
// 需要在内嵌场景复用时，直接 `import { run } from './_verify_lib.mjs'`。
//
// 注意：**不要用 process.exit()**。它会截断尚未刷出的 stdout，
// 导致重定向到文件时丢失最后的总结行（实测就是这样）。
// 改成设置 process.exitCode，让 Node 正常收尾、把所有输出刷完。
import { run } from './_verify_lib.mjs';

const { ok, text } = await run();
process.stdout.write(text + '\n');
process.exitCode = ok ? 0 : 1;
