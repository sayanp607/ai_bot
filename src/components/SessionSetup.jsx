import React, { useState } from 'react';
import {
  Sparkles,
  KeyRound,
  Mic,
  MonitorSpeaker,
  CheckCircle2,
  AlertCircle,
  Play,
  Loader2,
  Eye,
  EyeOff,
  FileText,
} from 'lucide-react';

const PROVIDER_META = {
  gemini: {
    label: 'Google Gemini',
    models: ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-pro'],
    placeholder: 'AIza...',
  },
  openai: {
    label: 'OpenAI',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    placeholder: 'sk-...',
  },
  groq: {
    label: 'Groq (Ultra-Fast)',
    models: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant', 'mixtral-8x7b-32768'],
    placeholder: 'gsk_...',
  },
  anthropic: {
    label: 'Anthropic Claude',
    models: ['claude-3-5-haiku-latest', 'claude-sonnet-4-20250514'],
    placeholder: 'sk-ant-...',
  },
  custom: {
    label: 'Custom (OpenAI-Compatible)',
    models: ['gpt-4o-mini', 'deepseek-chat', 'llama3.1:8b'],
    placeholder: 'sk-... (optional for local Ollama)',
  },
};

export default function SessionSetup({ config, onChange, onStartSession }) {
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null); // { ok: boolean, message: string }

  const meta = PROVIDER_META[config.provider] || PROVIDER_META.gemini;

  const handleProviderChange = (provider) => {
    const nextMeta = PROVIDER_META[provider];
    onChange({
      ...config,
      provider,
      model: nextMeta.models[0],
    });
    setTestResult(null);
  };

  const handleTestKey = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/test-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: config.provider,
          apiKey: config.apiKey,
          model: config.model,
          baseUrl: config.baseUrl,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setTestResult({ ok: true, message: `Connected (${config.model})` });
      } else {
        setTestResult({ ok: false, message: data.error || 'Connection failed' });
      }
    } catch (err) {
      setTestResult({ ok: false, message: err.message || 'Server unreachable' });
    } finally {
      setTesting(false);
    }
  };

  const canStart =
    (config.provider === 'custom' ? Boolean(config.baseUrl?.trim()) : Boolean(config.apiKey?.trim())) &&
    (config.audioSource !== 'tab' || Boolean(config.sttApiKey?.trim() || (['openai', 'groq'].includes(config.provider) && config.apiKey?.trim())));

  return (
    <div className="setup-shell">
      <div className="setup-card">
        <div className="brand-row">
          <div className="brand-title">
            <div className="brand-icon">
              <Sparkles size={20} />
            </div>
            <div>
              <h1>PulseInterview Copilot</h1>
              <p>Hands-free continuous listening for Full-Stack &amp; HR interviews</p>
            </div>
          </div>
          <span className="pill-badge">Zero-Click Session Flow</span>
        </div>

        <div className="form-grid">
          <div className="form-field">
            <label>LLM Provider</label>
            <select
              className="select"
              value={config.provider}
              onChange={(e) => handleProviderChange(e.target.value)}
            >
              {Object.entries(PROVIDER_META).map(([key, item]) => (
                <option key={key} value={key}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label>
              <span>Model</span>
              <span style={{ fontWeight: 400, color: 'var(--text-dim)' }}>Editable</span>
            </label>
            <input
              className="input"
              list="model-suggestions"
              value={config.model}
              onChange={(e) => onChange({ ...config, model: e.target.value })}
              placeholder={meta.models[0]}
            />
            <datalist id="model-suggestions">
              {meta.models.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>

          {config.provider === 'custom' && (
            <div className="form-field full">
              <label>Custom Base URL (OpenRouter, Ollama, Together, DeepSeek, etc.)</label>
              <input
                className="input"
                value={config.baseUrl}
                onChange={(e) => onChange({ ...config, baseUrl: e.target.value })}
                placeholder="https://openrouter.ai/api/v1 or http://localhost:11434/v1"
              />
            </div>
          )}

          <div className="form-field full">
            <label>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <KeyRound size={13} /> API Key (stored locally in your browser)
              </span>
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--accent)',
                  cursor: 'pointer',
                  fontSize: '0.78rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                {showKey ? <EyeOff size={13} /> : <Eye size={13} />}
                {showKey ? 'Hide' : 'Show'}
              </button>
            </label>
            <input
              className="input"
              type={showKey ? 'text' : 'password'}
              value={config.apiKey}
              onChange={(e) => {
                onChange({ ...config, apiKey: e.target.value });
                setTestResult(null);
              }}
              placeholder={meta.placeholder}
            />
          </div>

          <div className="form-field full">
            <label>Interview Mode</label>
            <div className="mode-cards">
              {[
                {
                  id: 'auto',
                  title: 'Auto-Detect (Full-Stack + HR)',
                  desc: 'Smartly switches between Full-Stack tech & HR behavioral answers.',
                },
                {
                  id: 'fullstack',
                  title: 'Full-Stack Deep Dive',
                  desc: 'Frontend, Backend, DBs, System Design, APIs & trade-offs.',
                },
                {
                  id: 'hr',
                  title: 'HR & Behavioral',
                  desc: 'STAR method stories, culture fit, leadership & salary/notice.',
                },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`mode-card ${config.mode === m.id ? 'active' : ''}`}
                  onClick={() => onChange({ ...config, mode: m.id })}
                >
                  <strong>{m.title}</strong>
                  <span>{m.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label>Audio Capture Source</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button
                type="button"
                className={`btn btn-sm ${config.audioSource === 'mic' ? 'mode-card active' : ''}`}
                style={{ flex: 1, minWidth: 110 }}
                onClick={() => onChange({ ...config, audioSource: 'mic' })}
              >
                <Mic size={14} /> Mic (Live Speech)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${config.audioSource === 'mic-audio' ? 'mode-card active' : ''}`}
                style={{ flex: 1, minWidth: 120 }}
                onClick={() => onChange({ ...config, audioSource: 'mic-audio' })}
                title="Uses standard mic recording + Gemini/Whisper (works even if Chrome SpeechRecognition is blocked on phone)"
              >
                <Mic size={14} /> Mic (Direct Audio)
              </button>
              <button
                type="button"
                className={`btn btn-sm ${config.audioSource === 'tab' ? 'mode-card active' : ''}`}
                style={{ flex: 1, minWidth: 110 }}
                onClick={() => onChange({ ...config, audioSource: 'tab' })}
              >
                <MonitorSpeaker size={14} /> Tab Audio
              </button>
            </div>
          </div>

          <div className="form-field">
            <label>
              <span>Auto-Answer Silence Delay</span>
              <span style={{ color: 'var(--accent)' }}>{(config.silenceMs / 1000).toFixed(1)}s</span>
            </label>
            <input
              type="range"
              min={900}
              max={2800}
              step={100}
              value={config.silenceMs}
              onChange={(e) => onChange({ ...config, silenceMs: Number(e.target.value) })}
              style={{ accentColor: 'var(--accent)', marginTop: 8 }}
            />
          </div>

          {config.audioSource === 'tab' && !['openai', 'groq'].includes(config.provider) && (
            <div className="form-field full">
              <label>Groq or OpenAI Key (for Tab Audio Whisper Transcription)</label>
              <input
                className="input"
                type="password"
                value={config.sttApiKey || ''}
                onChange={(e) => onChange({ ...config, sttApiKey: e.target.value })}
                placeholder="gsk_... or sk-..."
              />
            </div>
          )}

          <div className="form-field">
            <label>Target Role</label>
            <input
              className="input"
              value={config.roleTitle}
              onChange={(e) => onChange({ ...config, roleTitle: e.target.value })}
              placeholder="Senior Full-Stack Engineer"
            />
          </div>

          <div className="form-field">
            <label>Speech Language</label>
            <select
              className="select"
              value={config.lang}
              onChange={(e) => onChange({ ...config, lang: e.target.value })}
            >
              <option value="en-US">English (US)</option>
              <option value="en-IN">English (India)</option>
              <option value="en-GB">English (UK)</option>
            </select>
          </div>

          <div className="form-field full">
            <label>
              <span>Built-in Candidate CV</span>
              <span style={{ color: 'var(--emerald)', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <FileText size={13} /> Sayan Paul · Souloxy · BLOOM · NEXUS
              </span>
            </label>
            <textarea
              className="textarea"
              rows={2}
              value={config.candidateContext}
              onChange={(e) => onChange({ ...config, candidateContext: e.target.value })}
              placeholder="Optional: paste any extra job description or company-specific notes here (your full CV is already loaded automatically)."
            />
          </div>
        </div>

        <div className="setup-actions">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="btn" onClick={handleTestKey} disabled={testing}>
              {testing ? <Loader2 size={15} className="spin" /> : null}
              Test API Key
            </button>
            {testResult && (
              <span className={`status-msg ${testResult.ok ? 'ok' : 'err'}`}>
                {testResult.ok ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
                {testResult.message}
              </span>
            )}
          </div>

          <button
            type="button"
            className="btn btn-primary"
            disabled={!canStart}
            onClick={onStartSession}
          >
            <Play size={16} fill="currentColor" />
            Start Interview Session
          </button>
        </div>
      </div>
    </div>
  );
}
