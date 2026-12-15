@echo off
chcp 65001 >nul
REM ============================================================
REM  赵相机的核战音乐地球  自检
REM
REM  跑完 14 个自检套件，逐个报 PASS/FAIL，最后给一行总结。
REM
REM  Node 优先用自带的 runtime\node（准备环境.cmd 下载的），
REM  其次找系统里的。只跑网页不需要 Node。
REM
REM  每个套件验的是什么，见 使用说明.md 的「自检」一节。
REM ============================================================
setlocal
cd /d "%~dp0"

set "NODE_EXE="
REM 0) 自带的便携版优先
if exist "runtime\node\node.exe" set "NODE_EXE=runtime\node\node.exe"
REM 1) PATH 里的 node
if not defined NODE_EXE (
  node -v >nul 2>nul && set "NODE_EXE=node"
)

if not defined NODE_EXE (
  echo.
  echo   [缺少 Node.js] 自检脚本是用 Node 写的，需要它。
  echo.
  echo   注意：**运行网页不需要 Node.js**，只需要 Python
  echo         （双击 启动.cmd 即可）。
  echo.
  echo   两种办法：
  echo     1^) 双击 准备环境.cmd —— 自动下载免安装的便携版 Node
  echo        ^(约 35.9 MB，来自 nodejs.org 官方，会解压到 runtime\node^)
  echo     2^) 到 https://nodejs.org/ 自己装一个 LTS 版
  echo.
  choice /c YN /n /m "   现在就运行 准备环境.cmd 吗？[Y/N] "
  if errorlevel 1 if not errorlevel 2 (
    call "%~dp0准备环境.cmd"
    if exist "runtime\node\node.exe" set "NODE_EXE=runtime\node\node.exe"
  )
  if not defined NODE_EXE (
    echo.
    echo   仍未找到 Node.js，先解决它再跑自检吧。
    pause
    exit /b 1
  )
)

echo.
echo   赵相机的核战音乐地球  ·  自检
echo   ------------------------------------------------------------
for /f "delims=" %%v in ('"%NODE_EXE%" -v') do echo   Node.js : %%v  (%NODE_EXE%)
echo.

set "PASS=0"
set "FAILN=0"

for %%S in (
  "_verify_run.mjs    主套件（结构 / 样式 / 语法 / 数据）"
  "_check_wiring.mjs  时序与副作用（防白屏）"
  "_check_nuke.mjs    核战模块（数据 / 时长阶梯 / 字幕 / 音频）"
  "_check_layout.mjs  音乐布局"
  "_check_crossfade.mjs 距离交叉淡化"
  "_check_missile.mjs 导弹弹道（把源码抠出来跑逐帧模拟）"
  "_check_bombers.mjs 轰炸机（5 种机型 / 投弹 / 特效回收）"
  "_check_warfire.mjs 落点（国界栅格 vs GeoJSON 几何）＋ 火场"
  "_check_server.mjs  本地服务器 Range / 音频循环（会自己拉起服务器）"
  "_check_swarm.mjs   洲际导弹群（0:56 触发 / 7 发一组 / 弹道比谁都高 / 速度与核弹一致）"
  "_check_ruins.mjs   右侧破败幻灯（1:20 触发 / 40 张 / 每张 10 秒 / 黑白 / 素材与许可）"
  "_check_deadhand.mjs 死手系统（2:30 触发 / 三国各 30 发 / 每 20 秒一轮 / 弹道同高 / 地球震荡）"
  "_check_orbgun.mjs  太空轨道炮（2:40 升轨 / 3:00 蓄能变暗 / 3:13 开炮 / 3:43 地球爆炸）"
  "_check_package.mjs 打包完整性（资源有没有拷全 / 启动器的硬性约束）"
) do (
  for /f "tokens=1,*" %%A in ("%%~S") do (
    echo   --- %%A  %%B
    "%NODE_EXE%" "%%A" >nul 2>nul
    if errorlevel 1 (
      echo       FAIL
      set /a FAILN+=1
      REM 失败的套件重跑一次并把输出显示出来，方便定位
      "%NODE_EXE%" "%%A"
    ) else (
      echo       PASS
      set /a PASS+=1
    )
  )
)

echo.
echo   ------------------------------------------------------------
echo   通过 %PASS% 个 · 失败 %FAILN% 个
if "%FAILN%"=="0" (
  echo   全部通过 ✅
) else (
  echo   有失败项 ❌  上面每个 FAIL 的套件已经把它自己的输出打出来了
)
echo.
echo   （_check_server.mjs 需要 Python 才能跑：它会自己起一个本地服务器。
echo     没装 Python 时它也会失败 —— 先双击 启动.cmd 或 准备环境.cmd 解决 Python。）
echo.
pause
endlocal
