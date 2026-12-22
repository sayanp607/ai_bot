import { useEffect, useRef, useState, useCallback } from 'react';
import { isSubstantiveUtterance } from './useContinuousListener.js';

/**
 * Optional Tab / System Audio capture + VAD + Whisper transcription.
 * Ideal when wearing headphones during Zoom, Google Meet, or Microsoft Teams calls.
 */
export function useTabAudioListener({
  active,
  paused,
  silenceMs = 1500,
  sttProvider = 'groq',
  sttApiKey = '',
  onQuestionDetected,
}) {
  const [audioLevel, setAudioLevel] = useState(0);
  const [status, setStatus] = useState('idle'); // idle | listening | hearing | transcribing | paused | error
  const [error, setError] = useState('');
  const [liveNote, setLiveNote] = useState('');

  const streamRef = useRef(null);
  const pausedRef = useRef(paused);
  const onQuestionRef = useRef(onQuestionDetected);

  pausedRef.current = paused;
  onQuestionRef.current = onQuestionDetected;

  const stopAll = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
    setStatus('idle');
    setLiveNote('');
  }, []);

  useEffect(() => {
    if (!active) {
      stopAll();
      return;
    }

    if (!sttApiKey?.trim()) {
      setError('Tab Audio mode requires a Groq or OpenAI API key for Whisper transcription.');
      setStatus('error');
      return;
    }

    let cancelled = false;
    let audioCtx = null;
    let rafId = null;
    let recorder = null;
    let chunks = [];
    let isSpeaking = false;
    let speechStartedAt = 0;
    let lastLoudAt = 0;

    async function startTabCapture() {
      try {
        setError('');
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
        });

        if (cancelled) {
          displayStream.getTracks().forEach((t) => t.stop());
          return;
        }

        const audioTracks = displayStream.getAudioTracks();
        if (audioTracks.length === 0) {
          displayStream.getTracks().forEach((t) => t.stop());
          setError('No audio track shared. Make sure to check "Share tab audio" in the browser prompt.');
          setStatus('error');
          return;
        }

        // Stop video track immediately to save CPU; we only need tab audio
        displayStream.getVideoTracks().forEach((t) => t.stop());

        const audioOnlyStream = new MediaStream(audioTracks);
        streamRef.current = audioOnlyStream;

        audioTracks[0].onended = () => {
          if (!cancelled) {
            setError('Tab audio sharing stopped.');
            setStatus('idle');
          }
        };

        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(audioOnlyStream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);

        const timeData = new Uint8Array(analyser.fftSize);
        setStatus(pausedRef.current ? 'paused' : 'listening');

        const startSegment = () => {
          if (recorder && recorder.state === 'recording') return;
          chunks = [];
          const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
            ? 'audio/webm;codecs=opus'
            : 'audio/webm';
          recorder = new MediaRecorder(audioOnlyStream, { mimeType });
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data);
          };
          recorder.onstop = async () => {
            const blob = new Blob(chunks, { type: mimeType });
            chunks = [];
            if (blob.size < 2500 || cancelled) return;
            await transcribeBlob(blob);
          };
          recorder.start(250);
        };

        const transcribeBlob = async (blob) => {
          try {
            setStatus('transcribing');
            setLiveNote('Transcribing interviewer audio...');
            const form = new FormData();
            form.append('audio', blob, 'segment.webm');
            form.append('sttProvider', sttProvider);
            form.append('sttApiKey', sttApiKey);

            const res = await fetch('/api/transcribe', { method: 'POST', body: form });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Transcription error');

            const text = (data.text || '').trim();
            setLiveNote('');
            if (text && isSubstantiveUtterance(text)) {
              onQuestionRef.current?.(text);
            }
          } catch (err) {
            setError(err.message);
          } finally {
            if (!cancelled) {
              setStatus(pausedRef.current ? 'paused' : 'listening');
            }
          }
        };

        const monitor = () => {
          if (cancelled) return;
          if (pausedRef.current) {
            setAudioLevel(0);
            if (recorder && recorder.state === 'recording') {
              isSpeaking = false;
              recorder.stop();
            }
            setStatus('paused');
            rafId = requestAnimationFrame(monitor);
            return;
          }

          analyser.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const level = Math.min(100, Math.round(rms * 420));
          setAudioLevel(level);

          const now = Date.now();
          const SPEECH_THRESHOLD = 0.018;

          if (rms > SPEECH_THRESHOLD) {
            lastLoudAt = now;
            if (!isSpeaking) {
              isSpeaking = true;
              speechStartedAt = now;
              setStatus('hearing');
              setLiveNote('Hearing interviewer...');
              startSegment();
            }
          } else if (isSpeaking && now - lastLoudAt > silenceMs) {
            isSpeaking = false;
            const duration = now - speechStartedAt;
            if (recorder && recorder.state === 'recording') {
              if (duration > 700) {
                recorder.stop();
              } else {
                chunks = [];
                recorder.stop();
                setLiveNote('');
                setStatus('listening');
              }
            }
          }

          rafId = requestAnimationFrame(monitor);
        };

        monitor();
      } catch (err) {
        if (!cancelled) {
          setError(err.message || 'Could not capture tab audio.');
          setStatus('error');
        }
      }
    }

    startTabCapture();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (recorder && recorder.state === 'recording') {
        try {
          recorder.stop();
        } catch {
          // Ignore
        }
      }
      if (audioCtx) audioCtx.close().catch(() => {});
      stopAll();
    };
  }, [active, silenceMs, sttProvider, sttApiKey, stopAll]);

  return {
    audioLevel,
    status,
    error,
    liveTranscript: liveNote,
  };
}
