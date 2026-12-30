@echo off
title Instalador - Hotel Aurora
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1"
if errorlevel 1 (
    echo.
    echo Ocorreu um erro durante a instalacao.
    pause
)
