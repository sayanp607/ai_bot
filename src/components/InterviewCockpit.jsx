import React, { useEffect, useState } from 'react';
import {
  Pause,
  Play,
  Square,
  Send,
  Trash2,
  Download,
  Sparkles,
  Volume2,
  AlertTriangle,
  Zap,
  MessageSquarePlus,
  History,
  X,
} from 'lucide-react';
import MarkdownAnswer from './MarkdownAnswer.jsx';

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function InterviewCockpit({
  config,
  paused,
  onTogglePause,
  onEndSession,
  listenerState,
  qaItems,
  selectedId,
  onSelectQa,
  onManualAsk,
  onRefineAnswer,
}) {
  const [elapsed, setElapsed] = useState(0);
  const [manualInput, setManualInput] = useState('');
  const [showMobileHistory, setShowMobileHistory] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      if (!paused) setElapsed((s) => s + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [paused]);

  const activeItem = qaItems.find((item) => item.id === selectedId) || qaItems[0] || null;

  const statusLabel = (() => {
    if (paused) return 'Session Paused';
    if (listenerState.status === 'hearing') return 'Hearing Question...';
    if (listenerState.status === 'transcribing') return 'Transcribing Audio...';
    if (listenerState.status === 'error') return 'Audio Notice';
    return 'Listening Continuously';
  })();

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    onManualAsk(manualInput.trim());
    setManualInput('');
  };

  const handleExportMarkdown = () => {
    if (qaItems.length === 0) return;
    const ordered = [...qaItems].reverse();
    const md = ordered
      .map(
        (item, idx) =>
          `## Q${idx + 1}: ${item.question}\n_Asked at ${item.timeLabel}_\n\n${item.answer}\n`
      )
      .join('\n---\n\n');
    const blob = new Blob([`# Interview Session Notes (${config.roleTitle})\n\n${md}`], {
      type: 'text/markdown',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `interview-session-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="cockpit">
      <header className="topbar">
        <div className="topbar-left">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span
              className={`session-dot ${
                paused
                  ? 'paused'
                  : listenerState.status === 'hearing'
                  ? 'hearing'
                  : listenerState.status === 'error'
                  ? 'error'
                  : ''
              }`}
            />
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>{statusLabel}</div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                {config.provider.toUpperCase()} · {config.model} · {config.mode.toUpperCase()} ·{' '}
                {formatDuration(elapsed)}
              </div>
            </div>
          </div>

          <div className="meter-wrap" title="Live audio input level">
            <Volume2 size={14} color="var(--accent)" />
            <div className="meter-bar-bg">
              <div className="meter-bar-fill" style={{ width: `${listenerState.audioLevel}%` }} />
            </div>
          </div>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className="btn btn-sm mobile-only-btn"
            onClick={() => setShowMobileHistory((v) => !v)}
            title="Toggle Q&A timeline"
          >
            <History size={14} /> {qaItems.length}
          </button>

          <button
            type="button"
            className="btn btn-sm hide-on-mobile"
            onClick={handleExportMarkdown}
            disabled={qaItems.length === 0}
            title="Export Q&A notes"
          >
            <Download size={14} /> Export
          </button>

          <button type="button" className="btn btn-sm" onClick={onTogglePause}>
            {paused ? <Play size={14} /> : <Pause size={14} />}
            {paused ? 'Resume' : 'Pause'}
          </button>

          <button type="button" className="btn btn-sm btn-danger" onClick={onEndSession}>
            <Square size={13} fill="currentColor" /> End
          </button>
        </div>
      </header>

      <div className="cockpit-body">
        <main className="main-stage">
          {/* Live Hearing Strip */}
          <section className="transcript-box">
            <div className="transcript-head">
              <span>Live Heard Speech ({(config.silenceMs / 1000).toFixed(1)}s pause)</span>
              <div style={{ display: 'flex', gap: 6 }}>
                {listenerState.liveTranscript && listenerState.sendNow && !paused && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                    onClick={listenerState.sendNow}
                  >
                    <Zap size={12} /> Answer Now
                  </button>
                )}
                {listenerState.liveTranscript && listenerState.clearBuffer && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                    onClick={listenerState.clearBuffer}
                  >
                    <Trash2 size={12} /> Clear
                  </button>
                )}
              </div>
            </div>

            <div className="transcript-text">
              {listenerState.liveTranscript ? (
                listenerState.liveTranscript
              ) : (
                <span className="transcript-placeholder">
                  {paused
                    ? 'Listening is paused. Click Resume when ready.'
                    : 'Waiting for interviewer question... speak naturally, no button click needed.'}
                </span>
              )}
            </div>

            {listenerState.error && (
              <div
                style={{
                  marginTop: 8,
                  fontSize: '0.8rem',
                  color: '#fda4af',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <AlertTriangle size={14} /> {listenerState.error}
              </div>
            )}

            {listenerState.countdownPct > 0 && (
              <div className="countdown-line" style={{ width: `${listenerState.countdownPct}%` }} />
            )}
          </section>

          {/* Answer Spotlight */}
          <section className="answer-panel">
            {activeItem ? (
              <>
                <div className="answer-header">
                  <div>
                    <div
                      style={{
                        fontSize: '0.74rem',
                        color: 'var(--accent)',
                        textTransform: 'uppercase',
                        letterSpacing: '0.05em',
                        marginBottom: 4,
                        fontWeight: 600,
                      }}
                    >
                      Detected Question · {activeItem.timeLabel}
                    </div>
                    <h2 className="answer-question-title">{activeItem.question}</h2>
                  </div>

                  {activeItem.streaming && (
                    <span className="pill-badge" style={{ flexShrink: 0 }}>
                      <Sparkles size={13} /> Streaming...
                    </span>
                  )}
                </div>

                <div className="answer-scroll">
                  {activeItem.error ? (
                    <div style={{ color: '#fb7185', fontSize: '0.95rem' }}>
                      <strong>Error:</strong> {activeItem.error}
                    </div>
                  ) : activeItem.answer ? (
                    <MarkdownAnswer content={activeItem.answer} />
                  ) : (
                    <div style={{ color: 'var(--text-muted)', fontStyle: 'italic' }}>
                      Generating crisp interview answer...
                    </div>
                  )}
                </div>

                <div className="answer-footer">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={activeItem.streaming}
                      onClick={() =>
                        onRefineAnswer(
                          activeItem,
                          'Make this much shorter — 2-3 punchy bullet points I can say in 20 seconds.'
                        )
                      }
                    >
                      Shorter
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={activeItem.streaming}
                      onClick={() =>
                        onRefineAnswer(
                          activeItem,
                          'Go deeper technically with architecture trade-offs, edge cases, and a concrete example.'
                        )
                      }
                    >
                      Go Deeper
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={activeItem.streaming}
                      onClick={() =>
                        onRefineAnswer(
                          activeItem,
                          'Reframe as a first-person STAR behavioral story from a Full-Stack Engineer perspective.'
                        )
                      }
                    >
                      STAR Story
                    </button>
                  </div>

                  <form className="quick-ask-row" onSubmit={handleManualSubmit}>
                    <input
                      className="input quick-ask-input"
                      value={manualInput}
                      onChange={(e) => setManualInput(e.target.value)}
                      placeholder="Type a question manually..."
                    />
                    <button type="submit" className="btn btn-sm">
                      <Send size={13} />
                    </button>
                  </form>
                </div>
              </>
            ) : (
              <div className="empty-state">
                <Sparkles size={34} color="var(--accent)" />
                <div style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text)' }}>
                  Session Active — Ready to Catch Questions
                </div>
                <p style={{ maxWidth: 440, margin: 0, fontSize: '0.9rem', lineHeight: 1.5 }}>
                  As soon as the interviewer asks a Full-Stack or HR question, it will appear above
                  and stream the structured answer right here automatically.
                </p>
                <form className="quick-ask-row" style={{ marginTop: 10 }} onSubmit={handleManualSubmit}>
                  <input
                    className="input"
                    style={{ width: 280 }}
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder="Or type/test a question right now..."
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    <MessageSquarePlus size={14} /> Ask
                  </button>
                </form>
              </div>
            )}
          </section>
        </main>

        {/* Session Q&A History Sidebar */}
        <aside className={`history-sidebar ${showMobileHistory ? 'mobile-open' : ''}`}>
          <div className="history-head">
            <h3>Session Timeline ({qaItems.length})</h3>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-sm mobile-only-btn"
                onClick={handleExportMarkdown}
                disabled={qaItems.length === 0}
                title="Export Q&A notes"
              >
                <Download size={13} />
              </button>
              <button
                type="button"
                className="btn btn-sm mobile-only-btn"
                onClick={() => setShowMobileHistory(false)}
                aria-label="Close timeline"
              >
                <X size={14} />
              </button>
            </div>
          </div>
          <div className="history-list">
            {qaItems.length === 0 ? (
              <div style={{ padding: 16, fontSize: '0.84rem', color: 'var(--text-dim)' }}>
                Questions caught in this session will be logged here for quick review.
              </div>
            ) : (
              qaItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`history-item ${activeItem?.id === item.id ? 'active' : ''}`}
                  onClick={() => {
                    onSelectQa(item.id);
                    setShowMobileHistory(false);
                  }}
                >
                  <div className="history-item-q">{item.question}</div>
                  <div className="history-item-meta">
                    <span>{item.timeLabel}</span>
                    <span>{item.streaming ? 'Streaming...' : item.error ? 'Error' : 'Answered'}</span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
