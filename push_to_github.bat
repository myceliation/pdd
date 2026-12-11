@echo off
cd /d "%~dp0"
python "..\model-router\verify.py" "%~dp0" 
if not exist .git git init -b main
git add -A
git commit -m "Update"
gh repo view myceliation/public-domain-day >nul 2>&1 || gh repo create myceliation/public-domain-day --public --source=. --remote=origin
git push -u origin main
echo.
echo Live at https://myceliation.github.io/public-domain-day/
pause
