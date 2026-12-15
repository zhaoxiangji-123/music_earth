@echo off
chcp 65001 >nul
REM ============================================================
REM  赵相机的核战音乐地球  ·  准备环境
REM
REM  作用：把缺的运行库自动补齐（免安装的便携版，解压即用，
REM        不写注册表、不改系统 PATH、不需要管理员权限）。
REM
REM    需要 Python  → 下载 python.org 官方的 embeddable zip
REM    需要 Node.js → 下载 nodejs.org 官方的 win-x64 zip（只为跑自检）
REM
REM  解压到本文件夹下的 runtime\ 里：
REM    runtime\python\python.exe    启动网页用
REM    runtime\node\node.exe        跑自检用
REM  装好之后 启动.cmd / 自检.cmd 会优先用它们。
REM
REM  下载顺序（依次尝试，任一条成功就停）：
REM    1) curl.exe        —— Windows 10 1803+ 自带
REM    2) PowerShell      —— Invoke-WebRequest
REM    3) 便携 Node       —— 如果已经有 Node，用它的 fetch
REM    4) 手动            —— 打印网址，你自己下好放进 runtime\
REM
REM  离线也能用：把 zip 直接放进 runtime\ 并改成下面的文件名，
REM  重跑本脚本就会跳过下载、直接解压。
REM    runtime\python-embed.zip
REM    runtime\node.zip
REM ============================================================
setlocal EnableDelayedExpansion
cd /d "%~dp0"

REM 我实测过的两个官方地址（大小与 sha256 见 使用说明.md）
set "PY_URL=https://www.python.org/ftp/python/3.12.8/python-3.12.8-embed-amd64.zip"
set "NODE_VER=v24.21.0"
set "NODE_URL=https://nodejs.org/dist/%NODE_VER%/node-%NODE_VER%-win-x64.zip"

set "DRY="
if /i "%~1"=="--check" set "DRY=1"

if not exist "runtime" mkdir "runtime"

echo.
echo   赵相机的核战音乐地球  ·  准备环境
echo   ------------------------------------------------------------
if defined DRY echo   [--check] 只检查，不下载、不解压。
echo.

REM ══════════════════════════ Python ══════════════════════════
set "PY="
if exist "runtime\python\python.exe" (
  set "PY=runtime\python\python.exe"
  echo   [Python] 已有便携版：runtime\python\python.exe
) else (
  py -c "pass" >nul 2>nul && set "PY=py"
  if not defined PY python -c "pass" >nul 2>nul && set "PY=python"
  if not defined PY python3 -c "pass" >nul 2>nul && set "PY=python3"
  if not defined PY (
    for %%P in (
      "%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
      "%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
      "%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
      "%ProgramFiles%\Python313\python.exe"
      "%ProgramFiles%\Python312\python.exe"
      "%ProgramFiles%\Python311\python.exe"
    ) do if not defined PY if exist %%P "%%~P" -c "pass" >nul 2>nul && set "PY=%%~P"
  )
  if defined PY (echo   [Python] 系统里已有：!PY!) else (echo   [Python] 系统里没有可用的 Python 3)
)

if not defined PY (
  if exist "runtime\python-embed.zip" (
    echo   [Python] 发现 runtime\python-embed.zip，直接解压（不联网）
    call :UNZIP "runtime\python-embed.zip" "runtime\python" python.exe
    if exist "runtime\python\python.exe" set "PY=runtime\python\python.exe"
  ) else if not defined DRY (
    echo.
    echo   [Python] 需要下载便携版（约 10.6 MB，来自 python.org 官方）
    choice /c YN /n /m "            现在下载吗？[Y/N] "
    if !errorlevel! equ 1 (
      call :DOWNLOAD "!PY_URL!" "runtime\python-embed.zip"
      if exist "runtime\python-embed.zip" (
        call :UNZIP "runtime\python-embed.zip" "runtime\python" python.exe
        if exist "runtime\python\python.exe" set "PY=runtime\python\python.exe"
      )
    )
  )
)

REM ══════════════════════════ Node.js ═════════════════════════
set "NODE="
if exist "runtime\node\node.exe" (
  set "NODE=runtime\node\node.exe"
  echo   [Node  ] 已有便携版：runtime\node\node.exe
) else (
  node -v >nul 2>nul && set "NODE=node"
  if defined NODE (echo   [Node  ] 系统里已有：node) else (echo   [Node  ] 系统里没有 Node.js ^(只影响自检，不影响运行网页^))
)

if not defined NODE (
  if exist "runtime\node.zip" (
    echo   [Node  ] 发现 runtime\node.zip，直接解压（不联网）
    call :UNZIP "runtime\node.zip" "runtime\node" node.exe
    if exist "runtime\node\node.exe" set "NODE=runtime\node\node.exe"
  ) else if not defined DRY (
    echo.
    echo   [Node  ] 需要下载便携版（约 35.9 MB，来自 nodejs.org 官方）
    choice /c YN /n /m "            现在下载吗？[Y/N] "
    if !errorlevel! equ 1 (
      call :DOWNLOAD "!NODE_URL!" "runtime\node.zip"
      if exist "runtime\node.zip" (
        call :UNZIP "runtime\node.zip" "runtime\node" node.exe
        if exist "runtime\node\node.exe" set "NODE=runtime\node\node.exe"
      )
    )
  )
)

REM ══════════════════════════ 验证 ═══════════════════════════
echo.
echo   ------------------------------------------------------------
echo   [验证] 直接跑一次，确认真的能用：
if defined PY (
  echo           Python: !PY!
  "!PY!" -V
  if errorlevel 1 (echo           ^>^> 跑不起来，请删掉 runtime\python 重来 & set "PY=")
) else (
  echo           Python: 仍然没有。启动网页需要它。
)
if defined NODE (
  echo           Node  : !NODE!
  "!NODE!" -v
  if errorlevel 1 (echo           ^>^> 跑不起来，请删掉 runtime\node 重来 & set "NODE=")
) else (
  echo           Node  : 仍然没有。只影响自检。
)
echo.
if defined PY (
  echo   结论：可以双击 启动.cmd 了。
) else (
  echo   结论：还缺 Python。可以到 https://www.python.org/downloads/ 手动安装，
  echo         或者把官方 zip 下好改名成 runtime\python-embed.zip 再跑一次本脚本。
)
echo.
pause
exit /b 0

REM ══════════════════════════ 子过程 ══════════════════════════

REM :DOWNLOAD <url> <目标文件>
REM 依次尝试 curl / PowerShell / 便携Node；都失败就打印手动指引。
:DOWNLOAD
set "URL=%~1"
set "OUT=%~2"
if exist "%OUT%" del /q "%OUT%" >nul 2>nul
echo   [下载] %URL%

curl.exe -L --fail --ssl-no-revoke -o "%OUT%" "%URL%" 2>nul
if exist "%OUT%" if %~z2 GTR 100000 goto :DL_OK

echo           curl 不行，改用 PowerShell ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $ProgressPreference='SilentlyContinue'; Invoke-WebRequest -UseBasicParsing -Uri '%URL%' -OutFile '%OUT%' -TimeoutSec 900; exit 0 } catch { exit 1 }" >nul 2>nul
if exist "%OUT%" if %~z2 GTR 100000 goto :DL_OK

if exist "runtime\node\node.exe" (
  echo           改用便携 Node 下载 ...
  "runtime\node\node.exe" "%~dp0_fetch_runtime.mjs" "%URL%" "%OUT%"
  if exist "%OUT%" if %~z2 GTR 100000 goto :DL_OK
)

echo.
echo   [下载失败] 三种自动方式都不通（可能是网络/代理/安全软件的问题）。
echo              请手动下载后重跑本脚本：
echo                用浏览器打开： %URL%
echo                把下载到的 zip 另存为： %OUT%
echo                然后重新双击 准备环境.cmd
echo.
if exist "%OUT%" del /q "%OUT%" >nul 2>nul
exit /b 1

:DL_OK
for %%F in ("%OUT%") do echo   [下载] 完成，%%~zF 字节
exit /b 0

REM :UNZIP <zip> <目标目录> <目标 exe 名>
REM 用 Windows 自带的 tar.exe（bsdtar，Win10 1803+），能直接解 zip。
REM ⚠️ 不能用 --strip-components=1：
REM      Python 的 embeddable zip **没有外层目录**（文件直接在根上），
REM      剥一层会把文件名本身剥掉 —— 结果一个文件都解不出来（实测踩过）。
REM      Node 的 zip 反而有一层 node-vXX-win-x64\。
REM    所以这里统一「先原样解压，再自动判断有没有一层多余目录」：
REM      找不到目标 exe、但里面正好有个子目录装着它 → 把内容搬上来。
:UNZIP
set "Z=%~1"
set "D=%~2"
set "EXE=%~3"
if not exist "%D%" mkdir "%D%"
tar.exe -xf "%Z%" -C "%D%" 2>nul
if errorlevel 1 (
  echo   [解压] tar 失败，改用 PowerShell Expand-Archive ...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "try { Expand-Archive -LiteralPath '%Z%' -DestinationPath '%D%' -Force; exit 0 } catch { exit 1 }" >nul 2>nul
)
if not exist "%D%\%EXE%" (
  REM 注意 for 的变量名只能是**一个字符**（%%E）。写成 %%D2 会报
  REM "%D2 was unexpected at this time."（实测踩过）。
  for /d %%E in ("%D%\*") do (
    if exist "%%E\%EXE%" (
      echo   [解压] 包里有一层 %%E，把内容搬上来 ...
      xcopy /e /y /q /i "%%E\*" "%D%" >nul
      rmdir /s /q "%%E"
    )
  )
)
if exist "%D%\%EXE%" (
  echo   [解压] %Z% -^> %D%  ^(找到 %EXE%^)
) else (
  echo   [解压] %Z% -^> %D%  ^(⚠️ 没找到 %EXE%，可能包不完整^)
)
exit /b 0
