@echo off
setlocal
set "PATH=%~dp0;%PATH%"
"%~dp0node.exe" "%~dp0..\scripts\ospec.js" %*
