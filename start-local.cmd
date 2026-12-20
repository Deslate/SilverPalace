@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo 正在启动【银阙天宫境·臻境版】本地服务 (http://127.0.0.1:5318/)...
echo 保持此窗口打开，并在浏览器访问 http://127.0.0.1:5318/
echo.
if not exist "node_modules" (
  echo 首次运行，正在安装依赖...
  call npm install
)
if not exist "dist" (
  echo 正在构建生产版本...
  call npm run build
)
call npm run preview
pause
