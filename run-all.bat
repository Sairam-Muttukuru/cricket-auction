@echo off
cd /d "%~dp0"
echo Launching Cricket Auction Arena Backend and Frontend...
start "Cricket Auction - Backend" cmd /k "call "%~dp0run-backend.bat""
start "Cricket Auction - Frontend" cmd /k "call "%~dp0run-frontend.bat""
echo Both servers are starting!
echo   Frontend: http://localhost:5173
echo   Backend:  http://127.0.0.1:8787/api/health
