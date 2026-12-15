// 核战模块的数据与结构校验
// 重点：人口求和必须对上顶栏的 72 亿；参战国必须有发射场；三种弹型齐全。
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const html = fs.readFileSync(path.join(HERE, 'index.html'), 'utf8');
let ok = true;
const chk = (label, pass, extra = '') => {
  if (!pass) ok = false;
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
};

console.log('=== 1) 数据块存在 ===');
chk('国家人口表 NATION_POP', /const NATION_POP = \{/.test(html));
chk('打击目标表 NUKE_TARGETS', /const NUKE_TARGETS = items\.map/.test(html));
chk('参战国表 NATIONS', /const NATIONS = \[\]/.test(html));
chk('发射场→国家映射 SITE_NATION', /const SITE_NATION = \{/.test(html));

console.log('\n=== 2) 人口数据求和（必须对上 72 亿）===');
// 解析 NATION_POP
const popBlock = html.match(/const NATION_POP = \{([\s\S]*?)\};/)[1];
const pops = {};
for (const m of popBlock.matchAll(/'([^']+)':\s*(\d+)/g)) pops[m[1]] = parseInt(m[2], 10);
const keys = Object.keys(pops);
console.log(`  条目数: ${keys.length}`);

// 首都国家清单（与页面实际使用的来源一致）
const mod = await import('file://' + path.join(HERE, 'data', 'capitals.js').replace(/\\/g, '/'));
const countries = [...new Set(mod.CAPITALS.map((c) => c.country))];
const missing = countries.filter((c) => !(c in pops));
chk('每个首都国家都有人口数据', missing.length === 0, missing.join(', ') || `${countries.length} 国全部有`);

const total = countries.reduce((s, c) => s + (pops[c] || 0), 0);
const totalYi = total / 10000;
console.log(`  36 国真实口径合计: ${total} 万人 = ${totalYi.toFixed(2)} 亿`);
// 这 36 国不含巴基斯坦、孟加拉等人口大国，真实之和本就达不到 72 亿。
// 所以页面用统一系数把总量抬到 72 亿 —— 校验要检查的是「系数机制存在且目标值为 72」，
// 而不是要求原始数字之和等于 72。
chk('真实口径合计在 50~60 亿之间（符合这 36 国的实际）',
    totalYi >= 50 && totalYi <= 60, `实际 ${totalYi.toFixed(2)} 亿`);
chk('有"对齐到 72 亿"的缩放机制', /POP_TARGET_YI = 72\.0/.test(html));
chk('缩放是统一系数（保留国家间相对比例）',
    /const k = raw > 0 \? \(POP_TARGET_YI \* 10000\) \/ raw : 1/.test(html)
    && /for \(const t of NUKE_TARGETS\) t\.pop \*= k/.test(html));
chk('总量由运行时算出，不是写死的',
    /const POP_TOTAL_INIT = NUKE_TARGETS\.reduce/.test(html));
chk('顶栏初始文案引用该变量（不是写死 72）',
    /初始 \$\{\(POP_TOTAL_INIT \/ 10000\)\.toFixed\(2\)\} 亿/.test(html));

console.log('\n=== 3) 参战国必须有发射场 ===');
const siteBlock = html.match(/const LAUNCH_SITES = \[([\s\S]*?)\];/)[1];
const siteCountries = [];
for (const m of siteBlock.matchAll(/c:\s*'([^']+)'/g)) if (!siteCountries.includes(m[1])) siteCountries.push(m[1]);
console.log('  有发射场的国家:', siteCountries.join(' / '));
const unmapped = siteCountries.filter((c) => !(c in pops) && c !== '欧空局');
chk('发射场国家都能在人口表里找到（欧空局归法国）', unmapped.length === 0, unmapped.join(', ') || '');

console.log('\n=== 4) 三种弹型 ===');
const typeBlock = html.match(/const NUKE_TYPES = \[([\s\S]*?)\];/)[1];
const ids = [...typeBlock.matchAll(/id:\s*'([^']+)'/g)].map((m) => m[1]);
const noses = [...typeBlock.matchAll(/nose:\s*'([^']+)'/g)].map((m) => m[1]);
console.log('  弹型:', ids.join(', '), ' 弹头形状:', noses.join(', '));
chk('恰有 3 种弹型', ids.length === 3);
chk('三种弹头形状互不相同（肉眼可分辨）', new Set(noses).size === 3);
// 飞行时长改用「直接给 dur」而不是 speed，所以这里检查 flightK 的多样性
chk('三种弹飞行快慢有区别（flightK 不同）',
    new Set([...typeBlock.matchAll(/flightK:\s*([\d.]+)/g)].map((m) => m[1])).size === 3);
chk('已不再用 speed 决定时长（改为 dur 公式）', !/speed:\s*[\d.]+,\s*popKill/.test(typeBlock));
chk('三种弹杀伤倍率不同', new Set([...typeBlock.matchAll(/popKill:\s*([\d.]+)/g)].map((m) => m[1])).size === 3);

console.log('\n=== 4b) 飞行时长与原有火箭同量级 ===');
// 原有火箭：dur = 11 + random * 4
const rocketM = html.match(/dur:\s*([\d.]+)\s*\+\s*Math\.random\(\)\s*\*\s*([\d.]+)/);
const rkBase = rocketM ? parseFloat(rocketM[1]) : NaN;
const rkRand = rocketM ? parseFloat(rocketM[2]) : NaN;
console.log(`  原有火箭 dur = ${rkBase} ~ ${rkBase + rkRand} 秒`);
chk('火箭基准时长被读到', !isNaN(rkBase));

const fb = html.match(/FLIGHT_BASE = ([\d.]+)/);
const fa = html.match(/FLIGHT_PER_ARC = ([\d.]+)/);
chk('核导弹用 dur 公式（不再用 speed）', /const dur = \(FLIGHT_BASE \+ total \* FLIGHT_PER_ARC\)/.test(html));
const base = fb ? parseFloat(fb[1]) : NaN;
const perArc = fa ? parseFloat(fa[1]) : NaN;
console.log(`  核导弹 dur = ${base} + 地心角 × ${perArc}`);
// 跨洲约 1.74 弧度
for (const [name, arc] of [['相邻国 30°', 0.52], ['跨洲 100°', 1.74], ['对径 160°', 2.79]]) {
  const d = base + arc * perArc;
  console.log(`    ${name.padEnd(12)} ${d.toFixed(1)} 秒`);
}
const icbmK = parseFloat((typeBlock.match(/id: 'icbm'[\s\S]{0,200}?flightK:\s*([\d.]+)/) || [])[1]);
const crossDur = (base + 1.74 * perArc) * icbmK;
console.log(`  洲际弹跨洲实测约: ${crossDur.toFixed(1)} 秒（含 flightK=${icbmK}）`);
// 要求已经改过两轮，这里记清楚当前口径，免得以后又被"改回去"：
//   第 1 版  total/speed  → 跨洲 1.6~2.8 秒（比火箭快 5 倍，用户：太快）
//   第 2 版  9 + 角×3.4   → 跨洲 14.9 秒（≈ 原火箭的 11~15 秒，用户：还是快）
//   第 3 版  15 + 角×5.0  → 跨洲 23.7 秒（用户："导弹飞慢点行不行"）
// 所以断言改成"明显慢于原火箭"，而不是"落在火箭区间"。
chk('跨洲时长已按最新要求放慢（20 ~ 40 秒，慢于原火箭的 11~15 秒）',
    crossDur >= 20 && crossDur <= 40, `${crossDur.toFixed(1)} 秒`);
/* 在空导弹数量阶梯（用户要求）：
     第 1 分钟 20 颗 → 第 5 分钟 40 颗 → 第 10 分钟起 60 颗。
   这里不只查常量，还把源码里的 nukeCapAt 抠出来跑一遍，确认阶梯的形状。 */
{
  // 按大括号配平抠出整个函数 —— 之前用 indexOf('\n}') 会在第一个内层 if 的
  // 收尾处截断，结果 new Function 报 "f is not defined"。
  const capStart = html.indexOf('function nukeCapAt(sec)');
  let depth = 0, capEnd = -1;
  for (let i = html.indexOf('{', capStart); i < html.length; i++) {
    if (html[i] === '{') depth++;
    else if (html[i] === '}') { depth--; if (depth === 0) { capEnd = i + 1; break; } }
  }
  const capSrc = html.slice(capStart, capEnd);
  const capFn = new Function('NUKE_CAP_MIN', 'NUKE_CAP_MID', 'NUKE_CAP_MAX',
    'NUKE_RAMP_MID_MIN', 'NUKE_RAMP_MAX_MIN',
    capSrc + '\nreturn nukeCapAt;');
  const g = (re, d) => parseFloat((html.match(re) || [])[1] || d);
  const f = capFn(g(/const NUKE_CAP_MIN = (\d+);/, 20), g(/const NUKE_CAP_MID = (\d+);/, 40),
    g(/const NUKE_CAP_MAX = (\d+);/, 60), g(/const NUKE_RAMP_MID_MIN = (\d+);/, 5),
    g(/const NUKE_RAMP_MAX_MIN = (\d+);/, 10));
  const pts = [[0, 20], [30, 20], [60, 20], [120, 25], [180, 30], [240, 35], [300, 40],
    [360, 44], [480, 52], [600, 60], [900, 60]];
  console.log('  在空核弹目标数量：');
  let shapeOk = true;
  for (const [sec, want] of pts) {
    const got = f(sec);
    const good = Math.abs(got - want) <= 1;
    if (!good) shapeOk = false;
    console.log(`    第 ${(sec / 60).toFixed(1).padStart(4)} 分钟 → ${got.toFixed(0).padStart(2)} 颗`
      + `（期望 ${want}）${good ? '' : '  ← 不符'}`);
  }
  chk('数量阶梯：第 1 分钟 20 颗', Math.abs(f(1) - 20) < 0.1, `${f(1).toFixed(0)} 颗`);
  chk('数量阶梯：第 5 分钟到 40 颗', Math.abs(f(300) - 40) < 0.1, `${f(300).toFixed(0)} 颗`);
  chk('数量阶梯：第 10 分钟起 60 颗', Math.abs(f(600) - 60) < 0.1 && Math.abs(f(3600) - 60) < 0.1,
    `${f(600).toFixed(0)} 颗`);
  chk('数量阶梯单调不减（每一步都在涨，不会回落）', (() => {
    let prev = -1;
    for (let s = 0; s <= 900; s += 5) { const v = f(s); if (v < prev - 1e-9) return false; prev = v; }
    return true;
  })());
  chk('阶梯形状与要求一致（整体点位都对得上）', shapeOk);
  chk('发射不再用固定间隔，而是看"在空数量是否低于目标"',
    /if \(countLiveNuke\(\) < cap\)/.test(html)
    && /const cap = nukeCapAt\(nukeState\.t\);/.test(html));
  /* 关键：这个计数**必须排除洲际导弹群**。导弹群同时有四十多发在空，
     要是用了 nukeState.missiles.length，阶梯会被永久顶满，
     常规核导弹就一发都发不出来了。
     死手弹（dead，一轮 90 发）同理，也要排除 —— 见 _check_deadhand.mjs。 */
  const cln = (html.match(/function countLiveNuke\(\)[\s\S]{0,420}?\n\}/) || [''])[0];
  chk('在空数量只数核导弹，不数导弹群（否则阶梯被顶满）',
    !/if \(nukeState\.missiles\.length < cap\)/.test(html)
    && /for \(const m of nukeState\.missiles\) if \(!m\.swarm/.test(cln));
  chk('在空数量也不数死手弹（一轮 90 发，同样会把阶梯顶满）',
    /!m\.dead/.test(cln));
  chk('保留了最小发射间隔（防止一帧内连发）',
    g(/const LAUNCH_GAP = ([\d.]+);/, 0) > 0.1 && g(/const LAUNCH_GAP = ([\d.]+);/, 0) < 1.0,
    `LAUNCH_GAP=${g(/const LAUNCH_GAP = ([\d.]+);/, 0)} 秒`);
  chk('第一波齐射低于第 1 分钟的上限',
    g(/const NUKE_SALVO = (\d+);/, 14) <= g(/const NUKE_CAP_MIN = (\d+);/, 20),
    `NUKE_SALVO=${g(/const NUKE_SALVO = (\d+);/, 14)}`);
}

console.log('\n=== 4c) 详细动画 ===');
chk('发射闪光与烟柱 spawnLaunchFx', /function spawnLaunchFx/.test(html));
chk('导弹尾迹 spawnMissilePuff', /function spawnMissilePuff/.test(html));
chk('级间分离烟 spawnStagePuff', /function spawnStagePuff/.test(html));
chk('尾迹逐帧更新 updateMissilePuffs', /function updateMissilePuffs/.test(html)
    && /updateMissilePuffs\(dt\)/.test(html));
chk('起飞段垂直上升 → 重力转弯', /const turn = Math\.min\(1, u \/ 0\.18\)/.test(html));
chk('级间分离只触发一次', /if \(!m\.sep && u > 0\.5\)/.test(html));
chk('分离后尾焰熄灭', /m\.sep = true;[\s\S]{0,80}flameMat\.opacity = 0/.test(html));
chk('分离后弹头受热发亮', /noseMat\) m\.noseMat\.color\.setHex/.test(html));
chk('尾迹有数量上限（防无限制增长）', /missilePuffs\.length > 140/.test(html));
chk('发射特效有生命周期回收', /nukeState\.launchFx\.splice/.test(html));

console.log('\n=== 5) 运行时要件 ===');
chk('蘑菇云函数 spawnCloud', /function spawnCloud/.test(html));
chk('焦土函数 spawnScar', /function spawnScar/.test(html));
chk('焦土有上限（防无限制增长）', /SCAR_MAX = \d+/.test(html) && /while \(nukeState\.scars\.length > SCAR_MAX\)/.test(html));
chk('导弹并发放给阶梯函数管（不再有写死的并发上限）',
    /function nukeCapAt\(sec\)/.test(html) && !/const NUKE_MAX = \d+/.test(html));
chk('开战函数 startNuclearWar', /function startNuclearWar/.test(html));
chk('逐帧推进 updateNuke', /function updateNuke/.test(html));
chk('updateNuke 已接入帧循环',
    /updateNuke\(dt, camDist\);/.test(html),
    '在相机距离阻尼之后调用（警报/爆炸要按距离调音量）');
chk('initNuke 已在启动时调用', /initNuke\(\);/.test(html));
chk('人口归零则停火（nukeState.nationDead）', /nationDead\.add\(t\.nation\)/.test(html));
chk('发射方会过滤掉已归零国家', /const alive = NATIONS\.filter/.test(html));

console.log('\n=== 6) 音频与静音 ===');
chk('警报音轨存在', /alertSound|警报\.MP3/.test(html));
chk('warMode 开关存在', /let warMode = false/.test(html));
chk('开战时音乐静音', /audio\.muted = true/.test(html));
chk('updateMusic 在核战时直接返回（音乐不恢复）', /if \(warMode\) return;/.test(html));
chk('ensureAudio 在核战时不再启动音乐', /function ensureAudio\(\) \{\s*\n\s*\/\/[^\n]*\n\s*if \(warMode\) return;/.test(html));
chk('核战时停止常规航天发射', /if \(!warMode\) \{[\s\S]{0,120}doLaunch\(\)/.test(html));

console.log('\n=== 6b) 警报回声（反馈延迟）===');
chk('创建了延迟节点', /createDelay\(2\.0\)/.test(html));
chk('延迟时间合理（0.2~1s）',
    (() => { const v = parseFloat((html.match(/delayTime\.value = ([\d.]+)/) || [])[1]); return v >= 0.2 && v <= 1.0; })(),
    `delayTime=${(html.match(/delayTime\.value = ([\d.]+)/) || [])[1]}`);
chk('反馈增益 < 1（否则自激啸叫）',
    (() => { const v = parseFloat((html.match(/fb\.gain\.value = ([\d.]+)/) || [])[1]); return v > 0 && v < 1; })(),
    `fb=${(html.match(/fb\.gain\.value = ([\d.]+)/) || [])[1]}`);
chk('反馈环闭合（delay→damp→fb→delay）',
    /delay\.connect\(damp\);\s*damp\.connect\(fb\);\s*fb\.connect\(delay\)/.test(html));
chk('回声带阻尼低通（一次比一次闷）', /const damp = ctx\.createBiquadFilter\(\)/.test(html)
    && /damp\.type = 'lowpass'/.test(html));
chk('干湿两路都接到主输出',
    /sSrc\.connect\(tone\)/.test(html) && /tone\.connect\(sGain\)/.test(html) && /wet\.connect\(sGain\)/.test(html));
chk('战时背景乐接在 analyser 之前（波形条能看到）',
    /wSrc\.connect\(wGain\)/.test(html) && /wGain\.connect\(analyser\)/.test(html));
chk('湿声比例可控', /wet\.gain\.value = ([\d.]+)/.test(html));

console.log('\n=== 7) UI ===');
chk('底部按钮 #nukeBtn', /id="nukeBtn"/.test(html));
chk('顶部人口 #nukeCount', /id="nukeCount"/.test(html));
chk('左侧战报 #nukeLogWrap', /id="nukeLogWrap"/.test(html));
chk('按钮默认透明（background:transparent）', /#nukeBtn\{[^}]*background:transparent/.test(html));
chk('按钮平时隐藏人口与战报（body.war 才显形）', /body\.war #nukeCount\{display:block/.test(html));
chk('按钮名称为「核战爆发」', />核战爆发</.test(html));

console.log('\n=== 7b) 第一发落地的居中大字 ===');
{
  chk('有居中字幕的 DOM 节点 #omen / #omenText',
      /<div id="omen"><div class="tx" id="omenText"><\/div><\/div>/.test(html));
  const omenCss = (html.match(/#omen\{[^}]*\}/) || [''])[0];
  chk('字幕居中且不吃鼠标事件', /position:fixed/.test(omenCss) && /place-items:center/.test(omenCss)
      && /pointer-events:none/.test(omenCss));
  chk('字幕平时完全透明（靠 .on 淡入）',
      /#omen\{[^}]*opacity:0/.test(html) && /#omen\.on\{opacity:1\}/.test(html));
  chk('字幕是超大字号且带辉光', /font-size:clamp\(/.test(html) && /text-shadow:0 0 26px/.test(html));
  // 两句话必须**逐字**对得上用户的要求
  chk('第一句 = 「第一发核弹爆炸」', /text: '第一发核弹爆炸'/.test(html));
  chk('第二句 = 「人类文明开始走向灭亡」', /text: '人类文明开始走向灭亡'/.test(html));
  // 第二句"慢显"：淡入时长必须明显长于第一句
  const steps = [...html.matchAll(/fadeIn: (\d+),\s*show: (\d+),\s*fadeOut: (\d+)/g)]
      .map((m) => ({ fadeIn: +m[1], show: +m[2], fadeOut: +m[3] }));
  chk('字幕时间轴有两步（先后两句）', steps.length === 2, JSON.stringify(steps));
  if (steps.length === 2) {
    chk('第一句快进快出（像爆炸）', steps[0].fadeIn <= 600 && steps[0].fadeOut <= 900,
        `淡入 ${steps[0].fadeIn}ms / 淡出 ${steps[0].fadeOut}ms`);
    chk('第二句是"慢慢显"（淡入 ≥ 1500ms 且远长于第一句）',
        steps[1].fadeIn >= 1500 && steps[1].fadeIn > steps[0].fadeIn * 3,
        `淡入 ${steps[1].fadeIn}ms vs 第一句 ${steps[0].fadeIn}ms`);
    chk('两句之间是"先淡出、再显下一句"（不重叠）',
        /classList\.remove\('on'\);\s*setTimeout\(step, st\.fadeOut \+ 240\)/.test(html));
  }
  chk('由第一发命中事件触发（不是开战就播）',
      /if \(!nukeState\.omenDone\) \{\s*nukeState\.omenDone = true;\s*playOmen\(\);/.test(html));
  // playOmen 只应有两处调用：nukeImpact 里的自动触发 + 调试口的手动触发
  const omenCalls = (html.match(/playOmen\(\);/g) || []).length;
  chk('自动触发只有一处（另一处是调试口 __globe.playOmenNow）', omenCalls === 2,
      `playOmen() 出现 ${omenCalls} 次`);
  chk('开战时不会提前把 omenDone 置位',
      !/startNuclearWar[\s\S]{0,2000}omenDone = true/.test(html));
}
console.log('\n=== 7c) 战时背景乐文件 ===');
{
  const f = path.join(HERE, 'audio', 'the-end.mp3');
  let size = 0;
  try { size = fs.statSync(f).size; } catch (e) { /* 下面报失败 */ }
  chk('audio/the-end.mp3 存在且是新换的那首（≈9.4 MB / 9391655 字节）',
      size === 9391655, `${size} 字节`);
  chk('代码里引用的就是它（经 audioUrl 加了版本号）',
      /new Audio\(audioUrl\('\.\/audio\/the-end\.mp3'\)\)/.test(html));
  // loop 的正确性由 _check_server.mjs 负责（真发 Range 请求 + 静态核对 hardLoop），
  // 这里只确认战时背景乐走的是带兜底的 hardLoop，而不是光设一个 loop 标志。
  chk('战时背景乐走 hardLoop（自己驱动循环）', /hardLoop\(wEl\)/.test(html));
  chk('警报也走 hardLoop', /hardLoop\(sEl\)/.test(html));
  chk('注释里写清了曲名（Tommee Profitt - In the End）',
      /Tommee Profitt - In the End/.test(html));
}

console.log('\n=== 8) 语法 ===');
const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

// 注释配对检查：必须用「栈配对」而不是逐行正则。
// 原因：本项目用「框线字符 + */」作为分节注释的结尾行，
// 逐行正则会把它误判成孤立结尾 —— 每一段分节注释都会误报一次。
// 栈扫描才能反映真实的注释结构。
const cLines = script.split('\n');
let cStack = 0, orphans = 0, opens = 0, closes = 0;
cLines.forEach((line, i) => {
  let k = 0;
  while (k < line.length - 1) {
    const two = line.slice(k, k + 2);
    if (two === '/*') { cStack++; opens++; k += 2; continue; }
    if (two === '*/') {
      closes++;
      if (cStack > 0) cStack--; else { orphans++; console.log(`  孤立 */ 在第 ${i + 1} 行`); }
      k += 2; continue;
    }
    k++;
  }
});
console.log(`  注释: /* ${opens} 个, */ ${closes} 个, 未闭合 ${cStack}, 孤立 ${orphans}`);
chk('注释块全部配对（栈扫描）', cStack === 0 && orphans === 0);
chk('反引号成对', (script.match(/`/g) || []).length % 2 === 0);
// ES module 语法检查。
// vm.SourceTextModule 需要 --experimental-vm-modules 标志；不带标志时它是 undefined，
// 直接 new 会抛 TypeError —— 那会让整个脚本报"存在失败项"，但真实原因只是缺标志。
// 所以这里做两级降级（与 _verify_lib.mjs 一致）：
//   ① 有 SourceTextModule → 用它（最准确）
//   ② 没有 → 写临时 .mjs 用动态 import 验语法
let synOk = false, synMsg = '';
if (typeof vm.SourceTextModule === 'function') {
  try { new vm.SourceTextModule(script); synOk = true; synMsg = 'vm.SourceTextModule'; }
  catch (e) { synMsg = e.message; }
} else {
  const tmp = path.join(HERE, '.__syntax_probe.mjs');
  try {
    fs.writeFileSync(tmp, script, 'utf8');
    await import('file://' + tmp.replace(/\\/g, '/') + '?t=' + Date.now());
    synOk = true; synMsg = '动态 import（降级，未带 --experimental-vm-modules）';
  } catch (e) {
    // 只有 SyntaxError 才算语法失败；运行期错误说明语法本身没问题
    synOk = !(e instanceof SyntaxError);
    synMsg = e.message;
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* 忽略 */ }
  }
}
chk('ES module 语法通过', synOk, synMsg);

console.log('\n' + (ok ? '核战模块校验通过' : '存在失败项'));
process.exitCode = ok ? 0 : 1;
