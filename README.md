# PulseInterview Copilot

A hands-free, session-based live interview assistant for **Full-Stack Technical** and **HR / Behavioral** interviews.

## Key Features
- **Zero-Click Continuous Flow**: Click **Start Interview Session** once — it listens continuously, auto-restarts if the browser speech engine pauses, detects when the interviewer finishes a question, and streams the answer immediately.
- **Any LLM API Key (BYOK)**:
  - **Google Gemini** (`gemini-2.5-flash`, `gemini-2.5-pro`, etc.)
  - **OpenAI** (`gpt-4o-mini`, `gpt-4o`, etc.)
  - **Groq** (`llama-3.3-70b-versatile` — ultra-low latency)
  - **Anthropic Claude** (`claude-3-5-haiku-latest`, `claude-sonnet-4-20250514`, etc.)
  - **Custom OpenAI-Compatible** (OpenRouter, DeepSeek, Ollama local, Together, etc.)
- **Dual Audio Capture**:
  - **Mic (Continuous)**: Built-in browser speech recognition, works with any LLM key.
  - **Tab Audio (Headphones)**: Captures Google Meet / Zoom / Teams browser tab audio via Web Audio VAD + Whisper transcription.
- **Live Interview Formatting**: Direct 1-2 sentence opener, scannable bullet points, optional short code snippet, and 1-click **Shorter / Go Deeper / STAR Story** refinements.

## Run Locally

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in **Google Chrome** or **Microsoft Edge**.

For production mode:
```bash
npm run build
npm start
```
Then open `http://localhost:3001`.
