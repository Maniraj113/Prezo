#!/usr/bin/env pwsh
# Deploy Prezo to Google Cloud Run via Cloud Build
Write-Host "Triggering Cloud Build and Cloud Run deployment for Prezo..." -ForegroundColor Cyan
gcloud builds submit `
  --config=cloudbuild.yaml `
  --project=meu-amor-prod-2026
