@echo off
setlocal
cd /d "%~dp0..\services\prezo-ai"
echo Scoring the live AI service on 5 test doctors (about 5 minutes)...
call npx tsx eval/run.ts > ..\..\eval_output.txt 2>&1
type ..\..\eval_output.txt
echo.
echo Saved in eval_output.txt and services\prezo-ai\eval_results.json. Send eval_output.txt to Claude.
