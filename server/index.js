import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import { buildSystemPrompt, streamLlmAnswer, streamGeminiAudioAnswer } from './providers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });

app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: Date.now() });
});

app.post('/api/test-key', async (req, res) => {
  const { provider, apiKey, model, baseUrl } = req.body || {};

  if (!provider) {
    return res.status(400).json({ ok: false, error: 'Provider is required.' });
  }
  if (provider !== 'custom' && !apiKey?.trim()) {
    return res.status(400).json({ ok: false, error: 'API key is required.' });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    let sample = '';
    await streamLlmAnswer({
      provider,
      apiKey,
      model,
      baseUrl,
      systemPrompt: 'Reply with exactly: OK',
      messages: [{ role: 'user', content: 'Say OK' }],
      onToken: (t) => {
        sample += t;
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);
    res.json({ ok: true, reply: sample.trim() || 'Connected' });
  } catch (err) {
    clearTimeout(timeout);
    res.status(400).json({ ok: false, error: err.message || 'Connection failed' });
  }
});

app.post('/api/answer', async (req, res) => {
  const {
    provider,
    apiKey,
    model,
    baseUrl,
    question,
    history = [],
    mode = 'auto',
    roleTitle = 'Full-Stack Developer',
    candidateContext = '',
    refineInstruction = '',
  } = req.body || {};

  if (!question?.trim()) {
    return res.status(400).json({ error: 'Question is required.' });
  }
  if (provider !== 'custom' && !apiKey?.trim()) {
    return res.status(400).json({ error: 'API key is required.' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const controller = new AbortController();
  res.on('close', () => {
    controller.abort();
  });

  const systemPrompt = buildSystemPrompt({ mode, roleTitle, candidateContext });

  // Keep last 4 Q&A turns for conversational follow-up context without bloating latency
  const recentHistory = Array.isArray(history) ? history.slice(-4) : [];
  const messages = [];
  for (const turn of recentHistory) {
    if (turn.question && turn.answer) {
      messages.push({ role: 'user', content: `Interviewer asked: ${turn.question}` });
      messages.push({ role: 'assistant', content: turn.answer });
    }
  }

  const userContent = refineInstruction
    ? `Interviewer asked: "${question.trim()}"\n\nAdjustment requested by candidate: ${refineInstruction}`
    : `Interviewer just asked: "${question.trim()}"`;

  messages.push({ role: 'user', content: userContent });

  try {
    await streamLlmAnswer({
      provider,
      apiKey,
      model,
      baseUrl,
      systemPrompt,
      messages,
      onToken: (token) => {
        if (!res.writableEnded) {
          res.write(`data: ${JSON.stringify({ token })}\n\n`);
        }
      },
      signal: controller.signal,
    });

    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      if (!res.writableEnded) res.end();
      return;
    }
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: err.message || 'LLM request failed' })}\n\n`);
      res.end();
    }
  }
});

app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
  try {
    const { sttProvider = 'groq', sttApiKey } = req.body || {};
    if (!req.file) {
      return res.status(400).json({ error: 'No audio file uploaded.' });
    }
    if (!sttApiKey?.trim()) {
      return res.status(400).json({ error: 'Whisper API key is required for Tab Audio mode.' });
    }

    const isGroq = sttProvider === 'groq';
    const endpoint = isGroq
      ? 'https://api.groq.com/openai/v1/audio/transcriptions'
      : 'https://api.openai.com/v1/audio/transcriptions';
    const model = isGroq ? 'whisper-large-v3-turbo' : 'whisper-1';

    const formData = new FormData();
    const blob = new Blob([req.file.buffer], { type: req.file.mimetype || 'audio/webm' });
    formData.append('file', blob, 'speech.webm');
    formData.append('model', model);
    formData.append('language', 'en');
    formData.append('response_format', 'json');

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${sttApiKey.trim()}`,
      },
      body: formData,
    });

    if (!response.ok) {
      const text = await response.text();
      return res.status(response.status).json({ error: text.slice(0, 200) });
    }

    const data = await response.json();
    res.json({ text: (data.text || '').trim() });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Transcription failed' });
  }
});

app.post('/api/ask-audio', upload.single('audio'), async (req, res) => {
  const {
    provider = 'gemini',
    apiKey = '',
    model = '',
    baseUrl = '',
    mode = 'auto',
    roleTitle = 'Full-Stack Developer',
    candidateContext = '',
    history: rawHistory = '[]',
  } = req.body || {};

  if (!req.file) {
    return res.status(400).json({ error: 'No audio file uploaded.' });
  }
  if (provider !== 'custom' && !apiKey?.trim()) {
    return res.status(400).json({ error: 'API key is required.' });
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const controller = new AbortController();
  res.on('close', () => controller.abort());

  let history = [];
  try {
    history = JSON.parse(rawHistory).slice(-4);
  } catch {
    history = [];
  }

  const systemPrompt = buildSystemPrompt({ mode, roleTitle, candidateContext });

  try {
    if (provider === 'gemini') {
      await streamGeminiAudioAnswer({
        apiKey,
        model,
        audioBuffer: req.file.buffer,
        mimeType: req.file.mimetype || 'audio/webm',
        systemPrompt,
        history,
        onToken: (token) => {
          if (!res.writableEnded) res.write(`data: ${JSON.stringify({ token })}\n\n`);
        },
        signal: controller.signal,
      });
    } else if (provider === 'groq' || provider === 'openai') {
      const isGroq = provider === 'groq';
      const endpoint = isGroq
        ? 'https://api.groq.com/openai/v1/audio/transcriptions'
        : 'https://api.openai.com/v1/audio/transcriptions';
      const sttModel = isGroq ? 'whisper-large-v3-turbo' : 'whisper-1';

      const formData = new FormData();
      const blob = new Blob([req.file.buffer], { type: req.file.mimetype || 'audio/webm' });
      formData.append('file', blob, 'speech.webm');
      formData.append('model', sttModel);
      formData.append('language', 'en');
      formData.append('response_format', 'json');

      const sttRes = await fetch(endpoint, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey.trim()}` },
        signal: controller.signal,
        body: formData,
      });
      if (!sttRes.ok) {
        const t = await sttRes.text();
        throw new Error(`Audio transcription failed (${sttRes.status}): ${t.slice(0, 160)}`);
      }
      const sttData = await sttRes.json();
      const transcript = (sttData.text || '').trim();
      if (!transcript) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
        return;
      }

      const messages = [];
      for (const turn of history) {
        if (turn.question && turn.answer) {
          messages.push({ role: 'user', content: `Interviewer asked: ${turn.question}` });
          messages.push({ role: 'assistant', content: turn.answer });
        }
      }
      messages.push({ role: 'user', content: `Interviewer just asked: "${transcript}"` });

      await streamLlmAnswer({
        provider,
        apiKey,
        model,
        baseUrl,
        systemPrompt,
        messages,
        onToken: (token) => {
          if (!res.writableEnded) res.write(`data: ${JSON.stringify({ token })}\n\n`);
        },
        signal: controller.signal,
      });
    } else {
      throw new Error('Direct Audio mode supports Google Gemini, Groq, or OpenAI.');
    }

    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    }
  } catch (err) {
    if (err.name === 'AbortError') {
      if (!res.writableEnded) res.end();
      return;
    }
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ error: err.message || 'Audio answer failed' })}\n\n`);
      res.end();
    }
  }
});

// Serve built frontend in production
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`PulseInterview API server running on http://localhost:${PORT}`);
});
