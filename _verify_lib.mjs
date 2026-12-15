import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// globe 校验库：导出 async run()，返回 { ok, text }。
// 与 _verify_final.mjs（薄入口）共用；这样可以在同一进程内复用，
// 不会被 process.exit 打断调用方。

export async function run() {
  const out = [];
  const console = { log: (...a) => out.push(a.join(' ')) };

  // globe 最终校验
  // 覆盖：粒子极光 / 字幕信息面板 / 视角锁定 / 音乐 / 性能红线 / 语法
  //
  // 路径全部**相对本脚本所在目录**推导，不含硬编码绝对路径 ——
  // 整个目录拷到别处或换盘符仍可运行。

  const HERE = path.dirname(fileURLToPath(import.meta.url));   // 即 globe/
  const INDEX = path.join(HERE, 'index.html');

  const html = fs.readFileSync(INDEX, 'utf8');
  let ok = true;
  const chk = (label, pass, extra = '') => {
    if (!pass) ok = false;
    console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${label}${extra ? '  ' + extra : ''}`);
  };

  // 极光段落：从 makeAurora 到「航天发射」注释
  const aStart = html.indexOf('function makeAuroraParticles');
  const fn = html.slice(aStart, html.indexOf('/* ── 航天发射'));
  const vs = (fn.match(/vertexShader:\s*`([\s\S]*?)`/) || [])[1] || '';
  const fs_ = (fn.match(/fragmentShader:\s*`([\s\S]*?)`/) || [])[1] || '';

  // 多处检查必须看「真正的代码」而不是原始文本：
  // 注释里提到某个标识符（比如解释「为什么不再需要 photoEl」）会被误判成残留。
  const code = html
    .replace(/\/\*[\s\S]*?\*\//g, '')     // 块注释
    .replace(/<!--[\s\S]*?-->/g, '')      // HTML 注释
    .replace(/^\s*\/\/.*$/gm, '')         // 行注释
    .replace(/([^:'"`])\/\/[^\n]*/g, '$1'); // 行尾注释（不动 http:// 这类）

  console.log('=== 1) 极光：粒子环 ===');
  chk('粒子版函数已定义', aStart > 0);
  chk('旧的噪声圆环版已移除', !/function makeAuroraNoise/.test(html));
  chk('极光段落内不含 TorusGeometry（那是卫星模型的零件）',
      !/TorusGeometry/.test(fn));
  chk('统一用 .pts（不是 .mesh）', /auroraN\.pts/.test(html) && !/auroraN\.mesh/.test(html));
  chk('无 .spin 残留（圆环版的父级 Group 已移除）', !/aurora.*spin/i.test(html));
  chk('使用 THREE.Points', /new THREE\.Points\(/.test(fn));
  chk('使用 gl_PointSize（点精灵）', /gl_PointSize/.test(vs));
  chk('使用 gl_PointCoord（圆形软边）', /gl_PointCoord/.test(fs_));
  chk('加法混合', /AdditiveBlending/.test(fn));

  console.log('\n=== 2) 粒子环：甜甜圈形状 + 扰动（保留）===');
  const N = +(fn.match(/const N = (\d+)/) || [])[1];
  const ringR = +(fn.match(/RING_R = ([\d.]+)/) || [])[1];
  const band = +(fn.match(/BAND = ([\d.]+)/) || [])[1];
  console.log(`  每半球粒子 N=${N}  环半径 RING_R=${ringR}  带宽 BAND=${band}`);
  chk('粒子数合理（每半球 ≤1200，避免填充率过高）', N <= 1200, `${N} × 2 半球 = ${N * 2}`);
  chk('环半径存在且更紧凑', ringR > 0 && ringR <= 0.35);
  chk('环带宽度（决定甜甜圈厚薄）', band > 0);
  chk('中心留空：粒子只落在环带附近（高斯分布）', /gauss\(/.test(fn));
  chk('次级带保留（环有层次）', /useSub/.test(fn));
  chk('扰动：噪声调制半径', /rWob/.test(fn));
  chk('扰动：噪声调制亮度', /bright/.test(fn));
  chk('CPU 侧周期化噪声（与方位角接缝一致）', /const hash = \(x, y, F\)/.test(fn));
  chk('三色配色（绿/青白/紫红）', /cInner/.test(fn) && /cCore/.test(fn) && /cOuter/.test(fn));
  chk('昼夜权重（极光只在夜面可见）', /dot\(nrm, normalize\(uSunDir\)\)/.test(vs));

  console.log('\n=== 3) 性能红线 ===');
  chk('着色器内无循环', !/for\s*\(/.test(vs + fs_));
  chk('无 3D 噪声', !/_vnoise3|_fbm3/.test(vs + fs_));
  chk('顶点着色器只做有限计算', !/while\s*\(/.test(vs));
  console.log(`  填充率：${N * 2} 粒子 × uSize=${(fn.match(/uSize:\s*\{\s*value:\s*([\d.]+)/) || [])[1]}（初版是 2200 × 44）`);
  chk('uSize 已调小以降低填充率', +(fn.match(/uSize:\s*\{\s*value:\s*([\d.]+)/) || [])[1] < 40);
  chk('点云不参与视锥剔除（与初版一致）', /frustumCulled = false/.test(fn));

  console.log('\n=== 4) 右侧信息面板：无背景框 + 照片 + 波形图 ===');
  chk('#card 仍存在（select 依赖它）', /<aside id="card">/.test(html));
  chk('字幕容器 .subs 存在', /class="subs"/.test(html));
  chk('每条字幕 .sub 存在', (html.match(/class="sub"/g) || []).length >= 4);
  chk('字幕逐行淡入动画', /@keyframes subIn/.test(html) && /animation-delay:var\(--d/.test(html));
  chk('错开延迟用 --d 变量', /--d:0ms/.test(html) && /--d:120ms/.test(html));
  chk('文字有投影（没底框就得靠它立住）', /text-shadow:0 1px 3px rgba\(0,0,0,\.99\)/.test(html));
  chk('面板本身不挡鼠标（pointer-events:none）', /#card\{[^}]*pointer-events:none/.test(html));
  chk('内容区恢复可交互', /#card \.sub-inner\{[^}]*pointer-events:auto/.test(html));
  chk('信息字段 id 全部保留', ['c-country', 'c-city', 'c-en', 'c-pop', 'c-coord', 'c-land', 'c-fact']
      .every((id) => html.includes('id="' + id + '"')));
  chk('面板没有背景框（无 background）', !/#card\{[^}]*background:/.test(html));
  chk('面板没有毛玻璃', !/#card\{[^}]*backdrop-filter/.test(html));
  chk('面板没有左边框', !/#card\{[^}]*border-left/.test(html));
  chk('旧的「渐暗托字」底已移除', !/linear-gradient\(to left, rgba\(4,7,11,\.88\)/.test(html));

  // 照片（本轮要求加回来）
  chk('#shot 照片容器存在', /id="shot"/.test(html));
  chk('#photo 元素存在', /id="photo"/.test(html));
  chk('照片圆角 + 投影（靠自身立住边界）',
      /#card \.shot\{[^}]*border-radius/.test(html) && /#card \.shot\{[^}]*box-shadow/.test(html));
  chk('照片有宽高比约束（避免塌陷）', /#card \.shot\{[^}]*aspect-ratio/.test(html));
  chk('缺图时用国旗兜底', /nophoto/.test(html) && /assets\/flags\//.test(html));
  chk('loadCityPhoto 惰性查询元素（无顶层时序依赖）',
      /function loadCityPhoto[\s\S]{0,320}const shot = \$\(/.test(code));
  chk('select 里调用了 loadCityPhoto', /loadCityPhoto\(c\.slug\)/.test(code));

  // 音频波形图
  chk('#wave 画布存在', /id="wave"/.test(html));
  chk('#wave 有 CSS 尺寸与淡入', /#wave\{[^}]*height:52px/.test(html) && /#card\.open #wave/.test(html));
  chk('创建了 AnalyserNode', /createAnalyser\(\)/.test(code));
  chk('设置了 fftSize', /fftSize\s*=\s*512/.test(code));
  chk('平滑系数（柱子下落有惯性）', /smoothingTimeConstant/.test(code));
  chk('分析器接在增益之后（看到的就是听到的）', /gain\.connect\(analyser\)/.test(code));
  // 音频链：analyser → (软限幅) → destination。
  // 核战叠加（背景乐 + 警报 + 十几声爆炸）需要限幅，所以允许中间多一个节点，
  // 但必须真的走到 destination，否则整页静音。
  chk('分析器最终接到输出（否则会静音）',
    /analyser\.connect\(ctx\.destination\)/.test(code)
    || (/analyser\.connect\(limiter\)/.test(code) && /limiter\.connect\(ctx\.destination\)/.test(code)));
  chk('限幅节点类型正确（DynamicsCompressor）',
    /const limiter = ctx\.createDynamicsCompressor\(\)/.test(code));
  chk('每帧读取频谱数据', /getByteFrequencyData\(audio\.freq\)/.test(code));
  chk('频点数组复用（不在帧里新建）', /audio\.freq = new Uint8Array/.test(code));
  chk('波形图只在卡片打开时绘制（省每帧开销）',
      /function drawWave[\s\S]{0,500}classList\.contains\('open'\)/.test(code));
  chk('无音频时画基线而不是空白', /rgba\(120,140,165,\.45\)/.test(code));
  chk('canvas 与 context 惰性查询', /let waveCanvasRef = null/.test(code));
  chk('频点取对数分布（否则右半空）', /Math\.pow\(t, 1\.7\)/.test(code));
  chk('drawWave 在帧循环里被调用', /updateMusic\(mFac, zoomT, camDist\);[\s\S]{0,200}drawWave\(\);/.test(code));

  chk('字幕重播函数存在（连续切换也能淡入）', /function replaySubs/.test(code) && /replaySubs\(\)/.test(code));

  console.log('\n=== 5) 选中首都后锁定视角 ===');
  chk('有锁定状态与开关', /let viewLocked = false/.test(code) && /function lockView/.test(code) && /function unlockView/.test(code));
  chk('选中即锁定', /lockView\(\);/.test(code));
  chk('拖动解锁', /dragging = true[\s\S]{0,80}unlockView\(\)/.test(code));
  chk('滚轮解锁', /camTarget \+ e\.deltaY[\s\S]{0,80}unlockView\(\)/.test(code));
  chk('捏合解锁', /pinchD \/ d[\s\S]{0,80}unlockView\(\)/.test(code));
  chk('关闭面板解锁（否则关掉后仍锁着不转）',
      /\$\('close'\)\.onclick[\s\S]{0,200}unlockView\(\)/.test(code));
  chk('锁定期间保持朝向（focusing 不被清零）', /if \(!viewLocked\) focusing = false/.test(code));
  chk('锁定期间不走惯性/怠速自转', /\} else if \(viewLocked\) \{/.test(code));

  console.log('\n=== 6) 音乐配置 ===');
  const musicBlock = html.match(/const MUSIC_TARGETS = \[([\s\S]*?)\];/)[1];
  const slugs = [...musicBlock.matchAll(/slug: '([^']+)'/g)].map((m) => m[1]);
  const files = [...musicBlock.matchAll(/file: '\.\/(assets\/[^']+)'/g)].map((m) => m[1]);
  // 背景底那条 slug 为 null（不绑定城市），所以 slug 数比 file 数少 1。
  const hasAmbient = /ambient:\s*true/.test(musicBlock);
  chk('有背景底音轨（ambient:true）', hasAmbient);
  chk('至少 5 首地点曲', slugs.length >= 5, `${slugs.length} 首: ${slugs.join(', ')}`);
  chk('slug 无重复（重复会让后一首永远不响）',
      new Set(slugs).size === slugs.length);
  chk('文件条目数 = 地点曲数 + 背景底',
      files.length === slugs.length + (hasAmbient ? 1 : 0),
      `${files.length} vs ${slugs.length}+${hasAmbient ? 1 : 0}`);
  chk('音频文件名无重复（重复等于同一首给两个城市）',
      new Set(files).size === files.length,
      files.length !== new Set(files).size ? '有重复: ' + files.filter((f, i) => files.indexOf(f) !== i).join(', ') : '');
  // 每个 slug 都必须能在首都数据里找到，否则 findIndex 得 -1、该曲永远不响且不报错
  const capSrc = fs.readFileSync(path.join(HERE, 'data', 'capitals.js'), 'utf8');
  const missingSlug = slugs.filter((sl) => !new RegExp(`slug:\\s*'${sl}'`).test(capSrc));
  chk('所有 slug 都在首都数据中', missingSlug.length === 0, missingSlug.join(', ') || `${slugs.length} 个全部命中`);
  const missingFile = files.filter((f) => !fs.existsSync(path.join(HERE, f)));
  chk('所有音频文件都存在', missingFile.length === 0, missingFile.join(', ') || `${files.length} 个全部存在`);
  // 逐条列出，便于人工核对「哪个城市配了哪首」
  console.log('  曲目清单:');
  const labels = [...musicBlock.matchAll(/label: '([^']+)'/g)].map((m) => m[1]);
  slugs.forEach((s, i) => console.log(`    ${s.padEnd(12)} → ${files[i].padEnd(20)} ${labels[i] || ''}`));

  console.log('\n=== 6b) 双层混音：背景底 + 地点曲 ===');
  // 就近映射必须存在，且要在 frame() 启动前算好
  chk('有 slug → items 下标映射', /const slugToIndex = new Map/.test(code));
  chk('有 地点曲下标表', /const cityTrackIndex = /.test(code));
  chk('地点曲表排除了背景底（filter(t => t.slug)）',
      /MUSIC_TARGETS\.filter\(\(t\) => t\.slug\)/.test(code));
  chk('有 每座首都的就近曲表', /const nearestTrackOf = /.test(code));
  chk('就近用单位球面欧氏距离', /const d = \(a\.x - b\.x\)/.test(code) && /a\.z - b\.z/.test(code));
  chk('就近在启动时一次性算好', /const nearestTrackOf = items\.map/.test(code));
  chk('就近结果转成 audio.tracks 下标（+CITY_OFFSET）',
      /bestK \+ CITY_OFFSET/.test(code));

  // ① 背景底：始终循环 + 按距离交叉淡化
  chk('背景底下标常量 AMBIENT_K', /const AMBIENT_K = 0/.test(code));
  chk('地点曲偏移常量 CITY_OFFSET', /const CITY_OFFSET = 1/.test(code));
  chk('已有"近景权重"由 camDist 换算', /const near = \(typeof camDist === 'number'\)/.test(code));
  chk('近/远边界常量存在', /const NEAR_AT = 1\.85/.test(code) && /const FAR_AT = 2\.90/.test(code));
  chk('近景边界与标签展开区间一致（1.85）', /NEAR_AT = 1\.85/.test(code));
  chk('背景底 = 1 - near（近景淡出）', /const ambGain = 1\.0 - near/.test(code));
  chk('地点曲 = × near（近景淡进）', /CITY_VOL\) \* near/.test(code));
  chk('两层曲线相反', /1\.0 - near/.test(code) && /\* near;/.test(code));
  chk('已移除"整体音量随距离衰减"的旧逻辑', !/zoomGain/.test(code));
  chk('背景底在远景时是主角（基准音量）', /const AMBIENT_VOL = 0\.34/.test(code));
  chk('地点曲在近景时的音量独立可调', /const CITY_VOL = 0\.66/.test(code));
  chk('背景底低通更通透（不闷）', /t\.lp\.frequency\.setTargetAtTime\(16000/.test(code));
  chk('camDist 已从帧循环传入', /updateMusic\(mFac, zoomT, camDist\)/.test(code));

  // ② 无缝循环：首尾淡入淡出
  chk('有循环交叉淡出时长常量', /const LOOP_FADE = 7\.0/.test(code));
  chk('按当前播放位置做首尾淡化', /const left = t\.duration - cur/.test(code));
  chk('淡出淡入同时受首尾约束', /Math\.min\(cur, left\) \/ LOOP_FADE/.test(code));
  chk('拿不到时长时跳过淡化（退化为硬循环）',
      /t\.duration > LOOP_FADE \* 2/.test(code));
  chk('记录音频时长供循环使用', /t\.duration = 0/.test(code) && /loadedmetadata/.test(code));

  // ③ 地点曲：单选 + 借用 + 模糊
  chk('选中时判定"自己的曲子"', /const ownK = hasSel \? musicTrackIndex\.indexOf\(selected\)/.test(code));
  chk('选中时回退到就近曲', /ownK >= 0 \? ownK \+ CITY_OFFSET : nearestTrackOf\[selected\]/.test(code));
  chk('非播放轨音量为 0（即缓出）', /else if \(hasSel\) \{[\s\S]{0,60}g = 0;/.test(code));
  chk('识别"借用"状态', /const borrowed = hasSel && ownK < 0 && playK >= 0/.test(code));
  chk('借用时音量更低（具名常量，便于调整）',
      /const CITY_VOL = 0\.66/.test(code) && /const CITY_VOL_BORROW = 0\.44/.test(code)
      && /borrowed \? CITY_VOL_BORROW : CITY_VOL/.test(code));
  chk('借用时强低通（模糊）', /lp = borrowed \? 660 : 17000/.test(code));

  // ④ 丝滑：一切增益都用指数逼近，且两层时间常数不同
  chk('地点曲用指数逼近过渡', /setTargetAtTime\(g, now, TIME_CITY\)/.test(code));
  chk('背景底用更慢的时间常数', /setTargetAtTime\(g, now, TIME_AMBIENT\)/.test(code));
  chk('两层时间常数不同（背景更慢，不易察觉）',
      /const TIME_CITY = 0\.7/.test(code) && /const TIME_AMBIENT = 1\.1/.test(code));
  chk('未选中时保留自由漫游模式', /const f = facings\[t\.idx\] \?\? -1/.test(code));
  chk('静音时全部归零', /if \(audio\.muted\) g = 0/.test(code));
  chk('借用时标签注明实际在放谁的音乐', /就近 · \$\{items\[selected\]\.data\.zh\}/.test(code));
  chk('有独立的"背景乐"状态文字', /地球背景乐 · \$\{label\}/.test(code));

  // ⑤ 布局顺序被依赖，必须显式断言
  chk('W_INDEX 不再取 tracks[0]（0 号是背景底）',
      !/W_INDEX = audio\.tracks\[0\]/.test(code) && /cfg\.slug === 'washington'/.test(code));

  console.log('\n=== 6c) 右上角 logo ===');
  chk('#logo 元素存在', /id="logo"/.test(html));
  chk('logo 用带描边的版本（亮暗底都看得清）', /assets\/logo-outlined\.png/.test(html));
  chk('logo 文件存在', fs.existsSync(path.join(HERE, 'assets', 'logo-outlined.png')));
  chk('logo 不挡鼠标（pointer-events:none）', /#logo\{[^}]*pointer-events:none/.test(html));
  // 不要挡字：必须避开右上角的 .count（#head 横跨整宽、.count 顶在最右）
  chk('logo 让开了顶部计数行（top 足够大）',
      (() => { const m = html.match(/#logo\{[^}]*top:(\d+)px/); return m && +m[1] >= 60; })());
  // 信息卡打开时它的关闭按钮也在右上角，logo 必须让位
  chk('卡片打开时 logo 左移让位（不压关闭按钮）',
      /body\.card-open #logo\{[^}]*translateX\(-/.test(html));
  chk('打开卡片时加 card-open 类', /classList\.add\('card-open'\)/.test(code));
  chk('关闭卡片时移除 card-open 类', /classList\.remove\('card-open'\)/.test(code));
  chk('logo 有投影（压在亮地球上仍有轮廓）', /#logo\{[^}]*drop-shadow/.test(html));
  chk('logo 有入场动画', /@keyframes logoIn/.test(html));

  console.log('\n=== 7) 朝向：带符号速度必须翻转前向 ===');
  chk('飞机：切线乘 speed 符号',
      /_tan\.crossVectors\(p\.axis, _pos\)\.normalize\(\)\.multiplyScalar\(Math\.sign\(p\.speed\)/.test(html));
  chk('卫星/舱：前向乘 speed 符号',
      /_sFwd3\.normalize\(\)\.multiplyScalar\(Math\.sign\(s\.speed\)/.test(html));
  chk('船速全为正（不该乱改）', !/sp: -/.test(html));

  console.log('\n=== 8) 语法与结构 ===');
  const script = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];

  // 注释配对必须用「栈配对」，不能用逐行正则。
  // 本项目用「框线字符 + */」作为分节注释的结尾行，
  // 逐行正则会把这行误判成孤立结尾 —— 每一段分节注释都会误报一次。
  // （这个误报把"真的孤立结尾"也一起淹没了，所以必须换掉。）
  let cStack = 0, orphans = 0, opens = 0, closes = 0;
  script.split('\n').forEach((line, i) => {
    let k = 0;
    while (k < line.length - 1) {
      const two = line.slice(k, k + 2);
      if (two === '/*') { cStack++; opens++; k += 2; continue; }
      if (two === '*/') {
        closes++;
        if (cStack > 0) cStack--; else { orphans++; console.log(`    孤立 */ 在第 ${i + 1} 行`); }
        k += 2; continue;
      }
      k++;
    }
  });
  chk('注释块全部配对（栈扫描）', cStack === 0 && orphans === 0,
      `/* ${opens} 个, */ ${closes} 个, 未闭合 ${cStack}, 孤立 ${orphans}`);
  chk('模板字符串反引号成对', (script.match(/`/g) || []).length % 2 === 0);
  const stripped = html.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '');
  const ids = [...stripped.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  const dup = [...new Set(ids.filter((v, i) => ids.indexOf(v) !== i))];
  chk('无重复 id', dup.length === 0, dup.join(', ') || `${ids.length} 个`);
  // ES module 语法检查。
  // vm.SourceTextModule 需要 --experimental-vm-modules 标志，直接跑会报
  // 「is not a constructor」。这里做两级降级，让脚本**不带任何标志**也能用：
  //   ① 优先 vm.SourceTextModule（最准确，能识别 import/export 语义）
  //   ② 退化为「写成 .mjs 临时文件 + import() 动态加载」看是否抛语法错
  async function checkModuleSyntax(source) {
    if (typeof vm.SourceTextModule === 'function') {
      try { new vm.SourceTextModule(source); return { ok: true, how: 'vm.SourceTextModule' }; }
      catch (e) { return { ok: false, msg: e.message, how: 'vm.SourceTextModule' }; }
    }
    const tmp = path.join(HERE, '.__syntax_probe.mjs');
    try {
      fs.writeFileSync(tmp, source, 'utf8');
      await import('file://' + tmp.replace(/\\/g, '/') + '?t=' + Date.now());
      return { ok: true, how: '动态 import（降级）' };
    } catch (e) {
      // 语法错与运行期错要分开：只要不是 SyntaxError，就说明语法本身没问题
      const isSyntax = e instanceof SyntaxError;
      return { ok: !isSyntax, msg: e.message, how: '动态 import（降级）', runtime: !isSyntax };
    } finally {
      try { fs.unlinkSync(tmp); } catch {}
    }
  }

  const syn = await checkModuleSyntax(script);
  if (syn.ok) {
    console.log(`  PASS  ES module 语法通过（${syn.how}）`
      + (syn.runtime ? ' 注：降级模式只校验语法，运行期依赖浏览器环境' : ''));
  } else {
    ok = false;
    console.log('  FAIL  ' + syn.msg);
  }

  console.log('\n=== 9) Service Worker 已停用（修「每次要强制刷新」）===');
  // sw.js 原来用 cache-first（caches.match 命中即返回、永不回网络）、
  // 缓存名写死 'globe-v1' —— 于是普通刷新永远拿旧文件，只有 Ctrl+F5 才更新。
  chk('页面不再注册 serviceWorker', !/serviceWorker\.register/.test(code));
  chk('页面会注销已安装的 SW', /reg\.unregister\(\)/.test(code));
  chk('页面会清空 SW 缓存', /caches\.delete\(k\)/.test(code));
  chk('先 update 再 unregister（顺序不能反）',
      /reg\.update\(\)[\s\S]{0,240}reg\.unregister\(\)/.test(code));
  chk('已移除 manifest 链接', !/rel="manifest"/.test(html));
  // sw.js 本身改为自清理版本
  const swPath = path.join(HERE, 'sw.js');
  if (fs.existsSync(swPath)) {
    const sw = fs.readFileSync(swPath, 'utf8');
    // 剥离注释再查：sw.js 里有一大段说明「原来为什么坏」的注释，
    // 里面就会出现 caches.match / respondWith 等字样，直接搜原文必然误报。
    const swCode = sw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n');
    chk('sw.js 不再预缓存资源清单', !/const ASSETS = \[/.test(swCode));
    chk('sw.js 不再拦截请求（无 caches.match 调用）', !/caches\.match\s*\(/.test(swCode));
    chk('sw.js 不再用 respondWith 接管 fetch', !/respondWith/.test(swCode));
    chk('sw.js 会清空缓存', /caches\.delete/.test(swCode));
    chk('sw.js 会注销自己', /registration\.unregister/.test(swCode));
    chk('sw.js 让受控页面重载脱离控制', /clients\.matchAll/.test(swCode));
  } else {
    console.log('  （sw.js 不存在，跳过其内容检查）');
  }

  console.log('\n=== 10) 载人返回舱：「跑一会儿就卡住」的根因（回归）===');
  // 曾经的 bug：入轨时 `const obj = rk.crewed ? makeCapsule().obj : ...`
  // 丢掉了 makeCapsule() 返回的 chuteMat，于是 caps 里的对象没有该字段。
  // 平时无害 —— 直到返回舱进入 deorbit（发射后 55~90s + 下降 11s），
  // 执行 `c.chuteMat.opacity = ...` 抛 TypeError。因为异常发生在 frame() 内部，
  // 同帧后面的 renderer.render() 被跳过，画面从此永久静止（表现为「卡住」）。
  chk('makeCapsule 的 chuteMat 被带入载荷（不再只取 .obj）',
      /deploy\(\{\s*obj,\s*chuteMat:/.test(code) && !/makeCapsule\(\)\.obj/.test(code));
  if (fs.existsSync(path.join(HERE, 'index.html'))) {
    const mk = html.slice(html.indexOf('function makeCapsule'), html.indexOf('/* ── 航天实体管理'));
    chk('makeCapsule 仍然返回 chuteMat 字段', /return \{ obj: g, chuteMat: chute\.material \}/.test(mk));
  }
  chk('chuteMat 访问前有判空（2 处）', (code.match(/if \(c\.chuteMat\)/g) || []).length === 2);
  // 韧性：任何单帧异常都不该让渲染循环停摆
  chk('帧更新包在 try/catch 里', /try \{[\s\S]{0,400}updateSpace\(dt, elapsed\)/.test(code));
  chk('异常只上报一次（frame.trapped）', /frame\.trapped/.test(code));
  chk('极光/夜间照明等旧功能未复活', !/nightWeight|updateBeams|makeBeam/.test(code));

  // 总结行。注意：它必须在这里输出，而不是交给入口 ——
  // 入口只负责写 stdout 与退出码，输出内容一律由 run() 组装，
  // 这样「文本」与「ok」永远一致，不会出现"退出码 0 但日志里没有结论"。
  console.log('\n' + (ok ? '全部通过' : '存在失败项'));

  return { ok, text: out.join('\n') };
}
