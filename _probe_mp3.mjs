/* ── 可移植路径 ─────────────────────────────────────────
   所有路径都从**本文件的位置**推导，不写死盘符 ——
   整个文件夹可以搬到任何电脑、任何目录，自检照样能跑。 */
const HERE = path.dirname(fileURLToPath(import.meta.url));

/* 正确的 MPEG1/2 Layer III 解析：逐帧走完整个文件，判 CBR/VBR、有没有 Xing 头、
   有没有坏帧或截断。上一版探针用错了码率表（拿 Layer I 的表查 Layer III），
   所以只走了 4 帧就丢同步 —— 这次修好。 */
import fs from 'node:fs';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const P = process.argv[2] || path.join(HERE, 'audio', 'the-end.mp3');
const buf = fs.readFileSync(P);
console.log(`文件 ${P}\n${buf.length} 字节\n`);

const BR_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
const BR_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0];
const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const BITRATE_IDX = { 1: [0, 0, 0, 0, 0, 0, 0, 0], 2: [0, 0, 0, 0, 0, 0, 0, 0], 3: [1, 2, 2, 3] };

function frameAt(off) {
  if (off + 4 > buf.length) return null;
  if (buf[off] !== 0xff || (buf[off + 1] & 0xe0) !== 0xe0) return null;
  const verBits = (buf[off + 1] >> 3) & 0x03;     // 3=MPEG1 2=MPEG2 0=MPEG2.5
  const layerBits = (buf[off + 1] >> 1) & 0x03;   // 1 = Layer III
  if (verBits === 1 || layerBits !== 1) return null;
  const brIdx = (buf[off + 2] >> 4) & 0x0f;
  const srIdx = (buf[off + 2] >> 2) & 0x03;
  const pad = (buf[off + 2] >> 1) & 0x01;
  const chanMode = (buf[off + 3] >> 6) & 0x03;    // 3 = 单声道
  const brTable = verBits === 3 ? BR_V1_L3 : BR_V2_L3;
  const br = brTable[brIdx] * 1000;
  const sr = SR[verBits === 3 ? 3 : (verBits === 2 ? 2 : 0)][srIdx];
  if (!br || !sr) return null;
  const spf = verBits === 3 ? 1152 : 576;
  const frameLen = Math.floor((spf / 8) * br / sr) + pad;
  const sideInfo = verBits === 3 ? (chanMode === 3 ? 17 : 32) : (chanMode === 3 ? 9 : 17);
  return { verBits, br, sr, spf, chanMode, sideInfo, frameLen };
}

/* ── ID3 ── */
let off = 0;
if (buf.toString('latin1', 0, 3) === 'ID3') {
  const size = ((buf[6] & 0x7f) << 21) | ((buf[7] & 0x7f) << 14) | ((buf[8] & 0x7f) << 7) | (buf[9] & 0x7f);
  console.log(`ID3v2.${buf[3]}  标签 ${size} 字节，音频从 ${10 + size} 开始`);
  off = 10 + size;
}
const hasId3v1 = buf.toString('latin1', buf.length - 128, buf.length - 125) === 'TAG';
console.log(`ID3v1 尾巴: ${hasId3v1 ? '有（末尾 128 字节）' : '无'}`);
const end = buf.length - (hasId3v1 ? 128 : 0);

/* ── 首帧 & Xing/Info ── */
const f0 = frameAt(off);
console.log(`首帧: MPEG${f0.verBits === 3 ? '1' : (f0.verBits === 2 ? '2' : '2.5')} LayerIII`
  + `  ${f0.br / 1000} kbps  ${f0.sr} Hz  ${f0.chanMode === 3 ? '单声道' : '立体声'}`
  + `  帧长 ${f0.frameLen}  每帧 ${f0.spf} 采样`);

const xingOff = off + 4 + f0.sideInfo;
const marker = buf.toString('latin1', xingOff, xingOff + 4);
console.log(`Xing/Info 标记位置 ${xingOff}: ${JSON.stringify(marker)}`);
const isXing = marker === 'Xing' || marker === 'Info';
let xingFrames = 0, xingBytes = 0;
if (isXing) {
  const flags = buf.readUInt32BE(xingOff + 4);
  let p = xingOff + 8;
  if (flags & 1) { xingFrames = buf.readUInt32BE(p); p += 4; }
  if (flags & 2) { xingBytes = buf.readUInt32BE(p); p += 4; }
  console.log(`  ${marker}: flags=0x${flags.toString(16)}  帧数=${xingFrames}  字节=${xingBytes}`);
  console.log(`  → 有它，浏览器一开头就知道时长和帧数（**循环/拖动都最稳**）`);
} else {
  console.log(`  → 没有 Xing/Info 头。浏览器只能靠扫描整个文件推时长；`);
  console.log(`     CBR 还好，VBR 就可能出现 duration=Infinity 或时长不准。`);
}

/* ── 逐帧走完 ── */
let p = off, n = 0, skipped = 0, brSet = new Map(), lastGood = p;
const marks = [];
while (p + 4 <= end) {
  const fr = frameAt(p);
  if (!fr) { skipped++; p++; continue; }
  brSet.set(fr.br, (brSet.get(fr.br) || 0) + 1);
  lastGood = p;
  n++;
  if (n % 2000 === 0) marks.push(`${n} 帧 @ ${p}`);
  p += fr.frameLen;
}
const durFrames = [...brSet.entries()].reduce((s, [br, c]) => s + c * (1152 * 8 / br), 0);
console.log(`\n=== 逐帧扫描 ===`);
console.log(`成功解析 ${n} 帧 · 跳过的坏字节 ${skipped}`);
console.log(`码率分布: ${[...brSet.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6)
  .map(([br, c]) => `${br / 1000}k×${c}`).join('  ')}`);
console.log(`→ ${brSet.size === 1 ? 'CBR（恒定码率）' : `VBR（${brSet.size} 种码率）`}`);
console.log(`扫描结束位置 ${p} / ${end}`
  + `${p >= end - 4 ? '  ✅ 干净走到文件尾（没有坏帧/截断）' : `  ⚠️ 提前停在 ${((p / end) * 100).toFixed(1)}%`}`);
const dur = n * f0.spf / f0.sr;
console.log(`\n按时长（帧数 × 每帧采样 / 采样率）: ${dur.toFixed(2)} 秒 = ${Math.floor(dur / 60)} 分 ${(dur % 60).toFixed(1)} 秒`);
if (isXing && xingFrames) {
  const dx = xingFrames * f0.spf / f0.sr;
  console.log(`按 Xing 声明的帧数: ${dx.toFixed(2)} 秒  → 与实扫相差 ${Math.abs(dx - dur).toFixed(2)} 秒`);
}
console.log(`尾部剩余字节（最后一帧之后到 ID3v1 之前）: ${end - (lastGood + (frameAt(lastGood) || { frameLen: 0 }).frameLen)}`);
