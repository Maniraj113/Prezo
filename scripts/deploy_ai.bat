@echo off
setlocal
cd /d "%~dp0.."
echo === 1/3 Deploying the AI service (about 3 minutes) ===
call gcloud builds submit --config=services/prezo-ai/cloudbuild.yaml --project=meu-amor-prod-2026 .
if errorlevel 1 ( echo DEPLOY FAILED - copy everything above and send it to Claude & exit /b 1 )
echo.
echo === 2/3 Real card check ===
call npm run prezo:ai:check > ai_check_output.txt 2>&1
type ai_check_output.txt
echo.
echo === 3/3 Cloud Run timing logs ===
call gcloud run services logs read prezo-ai --region asia-south1 --limit 60 --project=meu-amor-prod-2026 > ai_logs_output.txt 2>&1
type ai_logs_output.txt
echo.
echo.
echo === 4/4 Speech test (Tamil) ===
curl -s -m 60 -X POST -H "Content-Type: application/json" -d "{\"text\":\"வணக்கம் டாக்டர்\"}" https://prezo-ai-1093797978925.asia-south1.run.app/v1/speech:generate > ai_speech_output.txt 2>&1
powershell -NoProfile -Command "$t=Get-Content ai_speech_output.txt -Raw; if($t.Length -gt 400){'SPEECH OK ('+$t.Length+' chars)'}else{'SPEECH FAILED: '+$t}"
echo.
echo DONE. Send Claude the text above (also saved in ai_check_output.txt and ai_logs_output.txt).
