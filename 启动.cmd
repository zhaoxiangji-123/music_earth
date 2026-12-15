@echo off
chcp 65001 >nul
REM ============================================================
REM  赵相机的核战音乐地球  启动器
REM
REM  做三件事：
REM    1. 找一台能用的 Python 3 —— 优先用自带的 runtime\python，
REM       其次找系统里的（逐个候选真的跑一遍，不是只看 PATH）
REM    2. 用自带的 serve.py 起本地服务器（必须用它，原因见下）
REM    3. 打开浏览器
REM
REM  为什么不用 python -m http.server：
REM    Python 自带的 SimpleHTTPRequestHandler 不支持 HTTP Range 请求 ——
REM    它忽略 Range 头、永远回 200 + 整个文件、也不发 Accept-Ranges。
REM    而 <audio> 的 loop 是靠"放到结尾后 seek 回 0"实现的，
REM    没有 Range 就没有可 seek 的区间，音乐放完一遍会停住不循环。
REM    serve.py 把 Range 补上了。
REM
REM  所有路径都用 %~dp0（本脚本所在目录），所以整个文件夹
REM  可以放在任何位置、任何盘符，也可以直接拷到别的电脑。
REM ============================================================
setlocal
cd /d "%~dp0"

if /i "%~1"=="--check" set "CHECKONLY=1"

set "PY="

REM ── 0) 自带的便携版优先（准备环境.cmd 下载解压的那个）──
if exist "runtime\python\python.exe" set "PY=runtime\python\python.exe"

REM ── 1) py 启动器（真跑一次；它可能指向已卸载的解释器）──
REM 注意每一段都套在 if (...) 里，不能写成
REM   if not defined PY py -c "pass" && set "PY=py"
REM —— 那样 && 绑的是整个 if 语句，条件为假时它看的是**上一次**的 errorlevel，
REM 会把已经选好的解释器又覆盖掉。这个坑踩过。
if not defined PY (
  py -c "pass" >nul 2>nul && set "PY=py"
)
REM ── 2) PATH 里的 python ──
if not defined PY (
  python -c "pass" >nul 2>nul && set "PY=python"
)
REM ── 3) PATH 里的 python3 ──
if not defined PY (
  python3 -c "pass" >nul 2>nul && set "PY=python3"
)
REM ── 4) 常见安装位置 ──
if not defined PY (
  for %%P in (
    "%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
    "%LOCALAPPDATA%\Programs\Python\Python312\python.exe"
    "%LOCALAPPDATA%\Programs\Python\Python311\python.exe"
    "%LOCALAPPDATA%\Programs\Python\Python310\python.exe"
    "%ProgramFiles%\Python313\python.exe"
    "%ProgramFiles%\Python312\python.exe"
    "%ProgramFiles%\Python311\python.exe"
    "C:\Python313\python.exe"
    "C:\Python312\python.exe"
    "C:\Python311\python.exe"
  ) do if not defined PY if exist %%P "%%~P" -c "pass" >nul 2>nul && set "PY=%%~P"
)

if not defined PY (
  echo.
  echo   [缺少 Python] 没有找到可用的 Python 3。
  echo.
  echo   两种办法，任选一种：
  echo     1^) 双击 准备环境.cmd —— 自动下载免安装的便携版 Python
  echo        ^(约 10.6 MB，来自 python.org 官方^)，解压到 runtime\ 直接用。
  echo     2^) 到 https://www.python.org/downloads/ 自己装一个，
  echo        安装时记得勾选 "Add python.exe to PATH"。
  echo.
  if not defined CHECKONLY (
    choice /c YN /n /m "   现在就运行 准备环境.cmd 吗？[Y/N] "
    if errorlevel 1 if not errorlevel 2 (
      call "%~dp0准备环境.cmd"
      if exist "runtime\python\python.exe" set "PY=runtime\python\python.exe"
    )
  )
  if not defined PY (
    echo.
    echo   仍未找到 Python，先解决它再启动吧。
    pause
    exit /b 1
  )
)

if not exist "%~dp0serve.py" (
  echo   [错误] 找不到 serve.py —— 它必须和本脚本在同一个文件夹里。
  echo   是不是只拷了部分文件？
  pause
  exit /b 1
)

set "PORT=8777"

echo.
echo   赵相机的核战音乐地球
echo   ------------------------------------------
echo   Python : %PY%
REM 刻意用 -V（纯 ASCII 输出）而不是 -c "print('版本…')"：
REM 中文参数经 cmd.exe 传给子进程会乱码（实测输出成 "�汾"），
REM 而 echo 出来的中文本身是好的。所以命令行里不放中文。
"%PY%" -V
echo   端口   : %PORT%
echo   服务器 : serve.py（支持 HTTP Range，音乐才能循环）
echo.

if defined CHECKONLY (
  echo   [--check] 只做环境检查，不启动服务器、不打开浏览器。
  echo   环境检查通过。
  pause
  exit /b 0
)

REM 端口被占用就往后找一个能用的
set /a TRY=0
:PORTLOOP
"%PY%" -c "import socket,sys; s=socket.socket(); sys.exit(0 if s.connect_ex(('127.0.0.1',%PORT%))!=0 else 1)" >nul 2>nul
if errorlevel 1 (
  echo   端口 %PORT% 已被占用，换一个试试...
  set /a PORT=%PORT%+1
  set /a TRY=%TRY%+1
  if %TRY% LSS 12 goto PORTLOOP
  echo   [错误] 8777~8788 都被占用了，请先关掉其它本地服务器。
  pause
  exit /b 1
)

start "globe-server" /min "%PY%" "%~dp0serve.py" %PORT% 127.0.0.1
ping -n 3 127.0.0.1 >nul

echo   正在打开浏览器 ...
start "" "http://127.0.0.1:%PORT%/"

echo.
echo   网址 : http://127.0.0.1:%PORT%/
echo.
echo   停止服务器：关掉那个最小化的 "globe-server" 窗口。
echo   进网页后先点一下页面（浏览器要求先有交互才允许出声），
echo   然后点底部的「核战爆发」。
echo.
echo   如果页面空白或音乐不循环，请先读 使用说明.md。
echo.
pause
endlocal
