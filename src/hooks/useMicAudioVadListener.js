import { useEffect, useRef, useState, useCallback } from 'react';

/**
 * Continuous microphone listener using standard getUserMedia + Web Audio VAD + MediaRecorder.
 * Works on all Android/iOS browsers where Web Speech API (SpeechRecognition) is blocked.
 */
export function useMicAudioVadListener({
  active,
  paused,
  silenceMs = 1500,
  onAudioSegment,
}) {
  const [audioLevel, setAudioLevel] = useState(0);
  const [status, setStatus] = useState('idle'); // idle | listening | hearing | paused | error
  const [error, setError] = useState('');
  const [liveTranscript, setLiveTranscript] = useState('');
  const [countdownPct, setCountdownPct] = useState(0);

  const streamRef = useRef(null);
  const pausedRef = useRef(paused);
  const onSegmentRef = useRef(onAudioSegment);

  pausedRef.current = paused;
  onSegmentRef.current = onAudioSegment;

  const stopAll = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
    setStatus('idle');
    setLiveTranscript('');
    setCountdownPct(0);
  }, []);

  useEffect(() => {
    if (!active) {
      stopAll();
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
    let dropSegment = false;

    async function startMicVad() {
      try {
        setError('');
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);

        const timeData = new Uint8Array(analyser.fftSize);
        setStatus(pausedRef.current ? 'paused' : 'listening');

        const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';

        const startRecording = () => {
          if (recorder && recorder.state === 'recording') return;
          chunks = [];
          dropSegment = false;
          recorder = new MediaRecorder(stream, { mimeType });
          recorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) chunks.push(e.data);
          };
          recorder.onstop = () => {
            const blob = new Blob(chunks, { type: mimeType });
            chunks = [];
            setCountdownPct(0);
            if (!dropSegment && !cancelled && blob.size >= 2000) {
              setLiveTranscript('Audio question captured — streaming answer...');
              onSegmentRef.current?.(blob, mimeType);
            } else {
              setLiveTranscript('');
            }
          };
          recorder.start(250);
        };

        const tick = () => {
          if (cancelled) return;

          if (pausedRef.current) {
            setAudioLevel(0);
            setCountdownPct(0);
            if (recorder && recorder.state === 'recording') {
              isSpeaking = false;
              dropSegment = true;
              recorder.stop();
            }
            setStatus('paused');
            rafId = requestAnimationFrame(tick);
            return;
          }

          analyser.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const norm = (timeData[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          const level = Math.min(100, Math.round(rms * 450));
          setAudioLevel(level);

          const now = Date.now();
          const SPEECH_THRESHOLD = 0.02;

          if (rms > SPEECH_THRESHOLD) {
            lastLoudAt = now;
            setCountdownPct(0);
            if (!isSpeaking) {
              isSpeaking = true;
              speechStartedAt = now;
              setStatus('hearing');
              setLiveTranscript('Hearing question audio...');
              startRecording();
            }
          } else if (isSpeaking) {
            const silentFor = now - lastLoudAt;
            setCountdownPct(Math.min(100, Math.round((silentFor / silenceMs) * 100)));

            if (silentFor > silenceMs) {
              isSpeaking = false;
              const duration = now - speechStartedAt;
              if (recorder && recorder.state === 'recording') {
                dropSegment = duration < 700;
                recorder.stop();
              }
              setStatus('listening');
            }
          }

          rafId = requestAnimationFrame(tick);
        };

        tick();
      } catch (err) {
        if (!cancelled) {
          setError(`Mic error [${err.name || 'unknown'}]: ${err.message || 'Permission denied'}`);
          setStatus('error');
        }
      }
    }

    startMicVad();

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
      if (recorder && recorder.state === 'recording') {
        try {
          dropSegment = true;
          recorder.stop();
        } catch {
          // Ignore
        }
      }
      if (audioCtx) audioCtx.close().catch(() => {});
      stopAll();
    };
  }, [active, silenceMs, stopAll]);

  return {
    audioLevel,
    status,
    error,
    liveTranscript,
    countdownPct,
    clearBuffer: () => setLiveTranscript(''),
  };
}
