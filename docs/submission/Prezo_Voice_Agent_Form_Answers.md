# Hack2skill Round 2 Prototype Submission Answers

## Challenge
Customer & Frontline Voice Agents

## Prototype Brief (884 / 1024 chars)
Prezo is a voice-first AI copilot for pharma field reps who spend their day riding between clinics. Before each visit, Prezo prepares a private, source-grounded talk card (headline, facts, verified link, opening line) in Tamil, Malayalam, Hindi, or English, with one-tap audio playback. For hands-free interaction, `/prezo/live` implements the Gemini Live API (`@google/genai`) with bidirectional streaming audio, `START_OF_ACTIVITY_INTERRUPTS` barge-in, an adaptive noise-floor detector (`SpeechEndDetector`) for clinic/road noise, live reply-time & interruption counters, and a human confirmation gate (`Save`) before any visit note is written. Deployed on Cloud Run (`--min-instances=0`) backed by AlloyDB Express (scale-to-zero after 15m idle, 20s cold-wake retry). Synthetic data only; nothing is ever sent to the doctor.

## Working prototype link
https://prezo-app-ibv4lwi6va-el.a.run.app/login

## GitHub public repository link
https://github.com/Maniraj113/Prezo

## Demo video link
(Upload `docs/submission/Prezo_Prototype_Walkthrough.mp4` to YouTube Unlisted or Google Drive with "Anyone with the link" and paste URL here)

## Share your build journey (LinkedIn / X post draft — publish publicly & paste post URL)
We built Prezo, a voice-first AI copilot for pharma field reps, for the Build with Google Gemini Hackathon. Starting from Gemini Flash + TTS talk cards, we evolved the prototype to a live Cloud Run + AlloyDB Express (scale-to-zero) architecture with a Gemini Live API (`/prezo/live`) interface supporting Tamil, Malayalam, Hindi, and English, adaptive noise-floor detection for busy clinics, sub-second barge-in, and strict human-in-the-loop confirmation before saving any visit record. Live demo: https://prezo-app-ibv4lwi6va-el.a.run.app/login #BuildWithGemini #GoogleCloud #AlloyDB
