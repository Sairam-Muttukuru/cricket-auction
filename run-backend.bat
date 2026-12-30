@echo off
title Cricket Auction Arena - Backend (127.0.0.1:8787)
cd /d "%~dp0"
echo Starting Backend (Cloudflare Worker + D1) at http://127.0.0.1:8787 ...
npm run backend
pause
