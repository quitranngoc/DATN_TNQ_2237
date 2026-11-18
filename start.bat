@echo off
chcp 65001 > nul
title HOA NONG SEEDLINGS - Backend FastAPI
echo ============================================================
echo   🌱 TRUNG TÂM GIỐNG CÂY TRỒNG HOA NÔNG SEEDLINGS
echo ============================================================
echo.
echo Đang kiểm tra thư viện...
pip install -r requirements.txt
echo.
echo Khởi động Server...
python run_server.py
pause
