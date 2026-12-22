import React, { useState, useRef, useCallback, useEffect } from 'react';
import SessionSetup from './components/SessionSetup.jsx';
import InterviewCockpit from './components/InterviewCockpit.jsx';
import { useContinuousListener } from './hooks/useContinuousListener.js';
import { useMicAudioVadListener } from './hooks/useMicAudioVadListener.js';
import { useTabAudioListener } from './hooks/useTabAudioListener.js';

const STORAGE_KEY = 'pulse_interview_config_v1';

const DEFAULT_CONFIG = {
  provider: 'gemini',
  model: 'gemini-3.5-flash-lite',
  apiKey: '',
  baseUrl: '',
  mode: 'auto',
  audioSource: 'mic',
  sttApiKey: '',
  silenceMs: 1500,
  roleTitle: 'Full-Stack Software Engineer',
  lang: 'en-US',
  candidateContext: '',
};

function loadConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw);
    if (parsed.provider === 'gemini' && parsed.model === 'gemini-2.5-flash') {
      parsed.model = 'gemini-3.5-flash-lite';
    }
    return { ...DEFAULT_CONFIG, ...parsed };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export default function App() {
  const [config, setConfig] = useState(loadConfig);
  const [sessionActive, setSessionActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [qaItems, setQaItems] = useState([]);
  const [selectedId, setSelectedId] = useState(null);

  const abortRef = useRef(null);
  const qaItemsRef = useRef(qaItems);
  qaItemsRef.current = qaItems;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage quota errors
    }
  }, [config]);

  const askLlm = useCallback(
    async (question, refineInstruction = '', existingId = null) => {
      if (!question?.trim()) return;

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      const id = existingId || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const timeLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (existingId) {
        setQaItems((prev) =>
          prev.map((item) =>
            item.id === existingId ? { ...item, answer: '', error: '', streaming: true } : item
          )
        );
      } else {
        setQaItems((prev) => [
          { id, question, answer: '', error: '', streaming: true, timeLabel },
          ...prev,
        ]);
      }
      setSelectedId(id);

      // Recent answered turns in chronological order for context
      const history = [...qaItemsRef.current]
        .filter((item) => item.id !== id && item.answer && !item.error)
        .slice(0, 4)
        .reverse()
        .map((item) => ({ question: item.question, answer: item.answer }));

      try {
        const res = await fetch('/api/answer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            provider: config.provider,
            apiKey: config.apiKey,
            model: config.model,
            baseUrl: config.baseUrl,
            question,
            history,
            mode: config.mode,
            roleTitle: config.roleTitle,
            candidateContext: config.candidateContext,
            refineInstruction,
          }),
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Server error (${res.status})`);
        }

        const reader = res.body.getReader();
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
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload) continue;

            try {
              const event = JSON.parse(payload);
              if (event.token) {
                setQaItems((prev) =>
                  prev.map((item) =>
                    item.id === id ? { ...item, answer: item.answer + event.token } : item
                  )
                );
              } else if (event.error) {
                setQaItems((prev) =>
                  prev.map((item) =>
                    item.id === id ? { ...item, error: event.error, streaming: false } : item
                  )
                );
              } else if (event.done) {
                setQaItems((prev) =>
                  prev.map((item) => (item.id === id ? { ...item, streaming: false } : item))
                );
              }
            } catch {
              // Ignore malformed SSE line
            }
          }
        }

        setQaItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, streaming: false } : item))
        );
      } catch (err) {
        if (err.name === 'AbortError') return;
        setQaItems((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, error: err.message || 'Failed to stream answer', streaming: false }
              : item
          )
        );
      }
    },
    [config]
  );

  const askLlmAudio = useCallback(
    async (audioBlob, mimeType) => {
      if (!audioBlob || audioBlob.size < 2000) return;

      if (abortRef.current) {
        abortRef.current.abort();
      }
      const controller = new AbortController();
      abortRef.current = controller;

      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const timeLabel = new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      setQaItems((prev) => [
        { id, question: 'Voice Question (Direct Audio)', answer: '', error: '', streaming: true, timeLabel },
        ...prev,
      ]);
      setSelectedId(id);

      const history = [...qaItemsRef.current]
        .filter((item) => item.id !== id && item.answer && !item.error)
        .slice(0, 4)
        .reverse()
        .map((item) => ({ question: item.question, answer: item.answer }));

      try {
        const form = new FormData();
        form.append('audio', audioBlob, 'question.webm');
        form.append('provider', config.provider);
        form.append('apiKey', config.apiKey);
        form.append('model', config.model);
        form.append('baseUrl', config.baseUrl || '');
        form.append('mode', config.mode);
        form.append('roleTitle', config.roleTitle);
        form.append('candidateContext', config.candidateContext || '');
        form.append('history', JSON.stringify(history));

        const res = await fetch('/api/ask-audio', {
          method: 'POST',
          signal: controller.signal,
          body: form,
        });

        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Server error (${res.status})`);
        }

        const reader = res.body.getReader();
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
            if (!trimmed.startsWith('data:')) continue;
            const payload = trimmed.slice(5).trim();
            if (!payload) continue;

            try {
              const event = JSON.parse(payload);
              if (event.token) {
                setQaItems((prev) =>
                  prev.map((item) =>
                    item.id === id ? { ...item, answer: item.answer + event.token } : item
                  )
                );
              } else if (event.error) {
                setQaItems((prev) =>
                  prev.map((item) =>
                    item.id === id ? { ...item, error: event.error, streaming: false } : item
                  )
                );
              } else if (event.done) {
                setQaItems((prev) =>
                  prev.map((item) => (item.id === id ? { ...item, streaming: false } : item))
                );
              }
            } catch {
              // Ignore
            }
          }
        }

        setQaItems((prev) =>
          prev.map((item) => (item.id === id ? { ...item, streaming: false } : item))
        );
      } catch (err) {
        if (err.name === 'AbortError') return;
        setQaItems((prev) =>
          prev.map((item) =>
            item.id === id
              ? { ...item, error: err.message || 'Failed to stream audio answer', streaming: false }
              : item
          )
        );
      }
    },
    [config]
  );

  const micListener = useContinuousListener({
    active: sessionActive && config.audioSource === 'mic',
    paused,
    silenceMs: config.silenceMs,
    lang: config.lang,
    onQuestionDetected: (q) => askLlm(q),
  });

  const micAudioListener = useMicAudioVadListener({
    active: sessionActive && config.audioSource === 'mic-audio',
    paused,
    silenceMs: config.silenceMs,
    onAudioSegment: (blob, mimeType) => askLlmAudio(blob, mimeType),
  });

  const resolvedSttProvider = config.provider === 'openai' ? 'openai' : 'groq';
  const resolvedSttKey =
    config.provider === 'openai' || config.provider === 'groq' ? config.apiKey : config.sttApiKey;

  const tabListener = useTabAudioListener({
    active: sessionActive && config.audioSource === 'tab',
    paused,
    silenceMs: config.silenceMs,
    sttProvider: resolvedSttProvider,
    sttApiKey: resolvedSttKey,
    onQuestionDetected: (q) => askLlm(q),
  });

  const activeListener =
    config.audioSource === 'tab'
      ? tabListener
      : config.audioSource === 'mic-audio'
      ? micAudioListener
      : micListener;

  const handleStartSession = () => {
    setQaItems([]);
    setSelectedId(null);
    setPaused(false);
    setSessionActive(true);
  };

  const handleEndSession = () => {
    if (abortRef.current) abortRef.current.abort();
    setSessionActive(false);
    setPaused(false);
  };

  if (!sessionActive) {
    return (
      <SessionSetup
        config={config}
        onChange={setConfig}
        onStartSession={handleStartSession}
      />
    );
  }

  return (
    <InterviewCockpit
      config={config}
      paused={paused}
      onTogglePause={() => setPaused((p) => !p)}
      onEndSession={handleEndSession}
      listenerState={activeListener}
      qaItems={qaItems}
      selectedId={selectedId}
      onSelectQa={setSelectedId}
      onManualAsk={(q) => askLlm(q)}
      onRefineAnswer={(item, instruction) => askLlm(item.question, instruction, item.id)}
    />
  );
}
