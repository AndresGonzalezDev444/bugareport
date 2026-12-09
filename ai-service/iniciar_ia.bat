@echo off
title BugaReport - Servicio IA de Deteccion de Baches (Puerto 8001)
cd /d "%~dp0"
echo Iniciando BugaReport AI Service en http://127.0.0.1:8001 ...
python -m uvicorn main:app --host 127.0.0.1 --port 8001
pause
