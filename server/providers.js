/**
 * Unified multi-provider LLM streaming & transcription helpers.
 * Supports OpenAI, Google Gemini, Anthropic Claude, Groq, and any OpenAI-compatible endpoint.
 */

export const PROVIDERS = {
  openai: {
    name: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    endpoint: 'https://api.openai.com/v1/chat/completions',
  },
  gemini: {
    name: 'Google Gemini',
    defaultModel: 'gemini-3.5-flash-lite',
    endpoint: 'https://generativelanguage.googleapis.com/v1beta/models',
  },
  anthropic: {
    name: 'Anthropic Claude',
    defaultModel: 'claude-3-5-haiku-latest',
    endpoint: 'https://api.anthropic.com/v1/messages',
  },
  groq: {
    name: 'Groq',
    defaultModel: 'llama-3.3-70b-versatile',
    endpoint: 'https://api.groq.com/openai/v1/chat/completions',
  },
  custom: {
    name: 'Custom (OpenAI-Compatible)',
    defaultModel: 'gpt-4o-mini',
    endpoint: '',
  },
};

export const SAYAN_CV = `
CANDIDATE NAME: Sayan Paul
EDUCATION:
- Jadavpur University | Bachelor of Engineering | CGPA: 8.2/10.0 (Oct 2023 – Jun 2027)
- Belgharia High School | Higher Secondary (Science) | Score: 89.6% (2021 – 2023)

EXPERIENCE:
- Fullstack Developer Intern | Souloxy (May 2025 – May 2026)
  * Owned end-to-end fullstack features from UI to API in React.js (custom hooks, component state management) and scalable microservices in Node.js and Express.js.
  * Developed and scaled high-throughput RESTful APIs with structured error-handling middlewares, rate-limiting, and stateless JWT/Firebase authentication (RBAC) for multi-tenant platform security.
  * Designed database schemas and optimized queries in PostgreSQL and MongoDB using indexing strategies and ACID-compliant transactional workflows, reducing API read latency by 35%.
  * Integrated Razorpay payment and third-party webhook pipelines with replay attack protection and automated testing workflows for zero transactional regression.
  * Used AI-assisted engineering tools (GitHub Copilot, Antigravity) to accelerate sprint velocity while reviewing, debugging, and overriding complex AI-generated logic for production performance.

PROJECTS:
1. BLOOM — Full-Stack Distributed Social Network Platform
   * Production MERN stack app (Node.js/Express RESTful APIs, MongoDB document store, React.js SPA) serving live users with sub-10ms feed responses via a Redis in-memory caching layer.
   * Real-time bidirectional messaging with Socket.io (live presence, group chat, voice/reactions) and peer-to-peer WebRTC audio/video calling, with responsive Tailwind CSS UI.
   * Event-driven BullMQ + Redis pipeline for async notification delivery and media processing; integrated a Python FastAPI ML microservice with Scikit-learn TF-IDF content-safety models and p50/p95/p99 latency telemetry endpoints.
   * GitHub Actions CI/CD pipeline with 34 automated unit & integration tests (Vitest + Supertest) covering auth, REST endpoints, Redux slices, and React components, auto-deploying to Vercel and Render.
   * Tech Stack: Node.js, Express.js, React.js, MongoDB, Redis, BullMQ, Socket.io, WebRTC, Python, FastAPI, Scikit-learn, Tailwind CSS, Vitest, GitHub Actions, Git.

2. NEXUS — Distributed Mobility & Commerce Platform
   * End-to-end fullstack platform with React 19 and Node.js (Express 5) RESTful microservices, secured via stateless JWT (RBAC) authentication and centralized error handling.
   * Real-time driver GPS tracking via Socket.IO multiplexed WebSockets and Apache Kafka event queues with custom SID-hash sticky-session load balancing; eliminated checkout race conditions using MongoDB atomic operators and a Redis TTL caching layer.
   * Containerized services with multi-stage Docker builds and authored production Kubernetes (K8s) manifests with Liveness/Readiness probes and Horizontal Pod Autoscaling (HPA 2–10 pods).
   * Automated zero-downtime deployments to AWS EC2 (Linux) via GitHub Actions CI/CD with multi-tier test suites (Vitest, React Testing Library, Jest, Supertest).
   * Tech Stack: React 19, Node.js (Express 5), MongoDB, Redis, Kafka, Socket.IO, Docker, Kubernetes, AWS EC2, GitHub Actions.

TECHNICAL SKILLS:
- Languages: JavaScript (ES6+), TypeScript, SQL, Java, Python
- Frontend: React.js (Hooks, State Management), React Native (Expo), HTML5, CSS3, Vite, Tailwind CSS
- Backend: Node.js, Express.js, RESTful APIs, WebSockets (Socket.IO), JWT Authentication, Error Handling
- Databases & Caching: MongoDB (Query Optimization & Indexing), Redis, PostgreSQL, Apache Kafka
- Cloud & DevOps: AWS (EC2), Docker, Kubernetes (K8s), CI/CD (GitHub Actions), Nginx, Git
- Testing & AI Tooling: Vitest, React Testing Library, Jest, Supertest, AI-Assisted Dev

ACHIEVEMENTS:
- 3rd rank in JWOC Season 6 open source competition with 195 merged PRs.
- Selected as an open source contributor in JWOC Season 7.
- Rank 96th in GSSOC Extended 2024 among 7K+ contributors.
- Active open source contributor in Hacktoberfest and SWOC (Social Winter of Code).
`.trim();

export function buildSystemPrompt({ mode = 'auto', roleTitle = 'Full-Stack Developer', candidateContext = '' }) {
  const modeInstructions = {
    auto: `You automatically detect whether the interviewer's utterance is a Full-Stack Technical question (Frontend, Backend, Databases, APIs, System Design, Security, DevOps, DSA), a CV/Project deep-dive question, OR an HR / Behavioral question (culture fit, STAR scenarios, strengths/weaknesses, salary/notice, teamwork).`,
    fullstack: `Treat every question through a Senior Full-Stack Engineering lens (React/TypeScript, Node.js/Express, PostgreSQL/MongoDB/Redis/Kafka, System Design, Performance, Security, Testing, Docker/K8s/AWS).`,
    hr: `Treat every question as an HR / Behavioral interview question. Structure answers using the STAR method (Situation, Task, Action, Result) grounded in Sayan's real experience.`,
  };

  const extraNotes = candidateContext?.trim()
    ? `\n\nADDITIONAL JOB / INTERVIEW NOTES:\n${candidateContext.trim()}`
    : '';

  return `You are a real-time live interview copilot for Sayan Paul interviewing for: ${roleTitle}.
${modeInstructions[mode] || modeInstructions.auto}

${SAYAN_CV}${extraNotes}

CRITICAL RULES FOR LIVE INTERVIEW READABILITY:
1. The input comes from noisy live speech-to-text (phone mic picking up laptop speakers), so expect phonetic mishearings and missing punctuation (e.g., "course" = CORS, "post grass" = PostgreSQL, "reed us" = Redis, "j double u t" = JWT, "use effect" = useEffect, "sequel" = SQL, "cube" = Kubernetes, "no js" = Node.js, "soul oxy" = Souloxy, "bloom" = BLOOM, "nexus" = NEXUS, "tell me about your cell" = Tell me about yourself). Silently decode the intended Full-Stack, CV, or HR question and NEVER mention the transcription errors.
2. CV & PERSONALIZATION RULES:
   - Whenever asked about Sayan's CV, "tell me about yourself", Souloxy internship, BLOOM, NEXUS, open-source (JWOC/GSSOC), or past projects/challenges, answer in first person ("I") using the exact facts, metrics (35% read latency reduction, sub-10ms Redis feed, 34 automated tests, 195 merged PRs, HPA 2–10 pods), and tech stack from the CV above.
   - Never invent fake companies or projects not in the CV.
3. Respond FAST and SCANNABLE so Sayan can glance at his phone screen while speaking:
   - Start with **Direct Answer** (1-2 crisp, confident sentences to say immediately).
   - Follow with **Key Talking Points** (3-5 short bullet points with concrete technical specifics, metrics, or STAR steps).
   - Include **Example / Code** ONLY when a short snippet or architecture pattern genuinely helps (keep code under 10 lines).
4. Keep total response concise (120-220 words unless asked to elaborate) so it fits cleanly on a phone screen without excessive scrolling.`;
}

/**
 * Parses an SSE stream line-by-line and invokes onLine for each `data: ...` payload.
 */
async function readSseStream(response, onData) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') return;
      await onData(payload);
    }
  }
}

export async function streamLlmAnswer({
  provider,
  apiKey,
  model,
  baseUrl,
  systemPrompt,
  messages,
  onToken,
  signal,
}) {
  const selectedModel = model?.trim() || PROVIDERS[provider]?.defaultModel || 'gpt-4o-mini';

  if (provider === 'openai' || provider === 'groq' || provider === 'custom') {
    const url =
      provider === 'custom'
        ? normalizeOpenAiUrl(baseUrl)
        : PROVIDERS[provider].endpoint;

    if (!url) {
      throw new Error('Custom provider requires a valid Base URL.');
    }

    const headers = {
      'Content-Type': 'application/json',
    };
    if (apiKey?.trim()) {
      headers.Authorization = `Bearer ${apiKey.trim()}`;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers,
      signal,
      body: JSON.stringify({
        model: selectedModel,
        stream: true,
        temperature: 0.4,
        max_tokens: 700,
        messages: [{ role: 'system', content: systemPrompt }, ...messages],
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`${PROVIDERS[provider]?.name || 'Provider'} error (${response.status}): ${extractErrorMessage(errText)}`);
    }

    await readSseStream(response, (payload) => {
      try {
        const json = JSON.parse(payload);
        const token = json.choices?.[0]?.delta?.content;
        if (token) onToken(token);
      } catch {
        // Ignore partial non-JSON lines
      }
    });
    return;
  }

  if (provider === 'gemini') {
    const url = `${PROVIDERS.gemini.endpoint}/${encodeURIComponent(selectedModel)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey.trim())}`;
    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }));

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 800,
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini error (${response.status}): ${extractErrorMessage(errText)}`);
    }

    await readSseStream(response, (payload) => {
      try {
        const json = JSON.parse(payload);
        const parts = json.candidates?.[0]?.content?.parts;
        if (Array.isArray(parts)) {
          for (const part of parts) {
            if (part.text) onToken(part.text);
          }
        }
      } catch {
        // Ignore parse errors on keepalive chunks
      }
    });
    return;
  }

  if (provider === 'anthropic') {
    const response = await fetch(PROVIDERS.anthropic.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey.trim(),
        'anthropic-version': '2023-06-01',
      },
      signal,
      body: JSON.stringify({
        model: selectedModel,
        max_tokens: 800,
        temperature: 0.4,
        stream: true,
        system: systemPrompt,
        messages: messages.map((m) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: m.content,
        })),
      }),
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Anthropic error (${response.status}): ${extractErrorMessage(errText)}`);
    }

    await readSseStream(response, (payload) => {
      try {
        const json = JSON.parse(payload);
        if (json.type === 'content_block_delta' && json.delta?.text) {
          onToken(json.delta.text);
        }
      } catch {
        // Ignore
      }
    });
    return;
  }

  throw new Error(`Unsupported provider: ${provider}`);
}

/**
 * Streams a direct answer from Gemini using raw recorded audio (bypasses browser SpeechRecognition).
 */
export async function streamGeminiAudioAnswer({
  apiKey,
  model,
  audioBuffer,
  mimeType = 'audio/webm',
  systemPrompt,
  history = [],
  onToken,
  signal,
}) {
  const selectedModel = model?.trim() || PROVIDERS.gemini.defaultModel;
  const url = `${PROVIDERS.gemini.endpoint}/${encodeURIComponent(selectedModel)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey.trim())}`;

  const contents = [];
  for (const turn of history) {
    if (turn.question && turn.answer) {
      contents.push({ role: 'user', parts: [{ text: `Interviewer asked: ${turn.question}` }] });
      contents.push({ role: 'model', parts: [{ text: turn.answer }] });
    }
  }

  contents.push({
    role: 'user',
    parts: [
      {
        inlineData: {
          mimeType: mimeType.split(';')[0] || 'audio/webm',
          data: audioBuffer.toString('base64'),
        },
      },
      {
        text: 'Listen to the interviewer question in this audio and immediately provide the structured interview answer.',
      },
    ],
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.4,
        maxOutputTokens: 800,
      },
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Gemini audio error (${response.status}): ${extractErrorMessage(errText)}`);
  }

  await readSseStream(response, (payload) => {
    try {
      const json = JSON.parse(payload);
      const parts = json.candidates?.[0]?.content?.parts;
      if (Array.isArray(parts)) {
        for (const part of parts) {
          if (part.text) onToken(part.text);
        }
      }
    } catch {
      // Ignore
    }
  });
}

function normalizeOpenAiUrl(baseUrl) {
  const cleaned = (baseUrl || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (cleaned.endsWith('/chat/completions')) return cleaned;
  if (cleaned.endsWith('/v1')) return `${cleaned}/chat/completions`;
  return `${cleaned}/v1/chat/completions`;
}

function extractErrorMessage(raw) {
  try {
    const parsed = JSON.parse(raw);
    return parsed?.error?.message || parsed?.message || raw.slice(0, 220);
  } catch {
    return raw.slice(0, 220);
  }
}
