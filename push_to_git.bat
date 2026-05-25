@echo off
echo ========================================================
echo ValTalk GitHub Pushing Utility
echo ========================================================
echo.

cd /d "c:\Users\krish\OneDrive\Desktop\valkey"

echo [1/4] Initializing Git repository...
git init

echo.
echo [2/4] Staging all files...
git add .

echo.
echo [3/4] Committing code...
git commit -m "feat: complete Valkey-powered messaging backlog sync, notifications, and stories modal"

echo.
echo [4/4] Setting remote and pushing to GitHub...
git branch -M main
git remote remove origin >nul 2>&1
git remote add origin https://github.com/krishnaaurora/VALKEY-TALK-.git
git push -u origin main

echo.
echo ========================================================
echo ValTalk successfully pushed to GitHub!
echo ========================================================
pause
