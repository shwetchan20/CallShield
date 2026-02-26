# CallShield (Hackathon Build)

Audio-based scam risk detector using Gemini.

## What this build includes
- Audio upload and browser recording
- Express backend with file upload via Multer
- Gemini audio analysis with JSON-only output
- Defensive parsing + field validation
- XSS-safe frontend rendering

## Setup
1. Install dependencies
   - `npm install`
2. Create env file
   - PowerShell: `Copy-Item .env.example .env`
3. Add your Gemini key in `.env`
   - `GEMINI_API_KEY=...`
4. Start server
   - `npm start`
5. Open
   - `http://localhost:3000`

## API
- `POST /analyze` (multipart form-data, field name: `audio`)
- `GET /health`

## Notes for demo
- Keep clips short (20-90s) for quick responses.
- Use known scam-script examples for stronger judge-visible signal.
