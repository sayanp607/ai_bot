import { useEffect, useRef, useState, useCallback } from 'react';

const FILLER_PHRASES = new Set([
  'ok',
  'okay',
  'yeah',
  'yes',
  'no',
  'um',
  'uh',
  'hmm',
  'right',
  'sure',
  'cool',
  'alright',
  'thank you',
  'thanks',
  'got it',
  'mhm',
]);

export function isSubstantiveUtterance(text) {
  const cleaned = text.trim().toLowerCase().replace(/[.,!?;:]+$/g, '');
  if (!cleaned) return false;
  if (FILLER_PHRASES.has(cleaned)) return false;
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length >= 3) return true;
  if (words.length === 2 && cleaned.length >= 8) return true;
  return text.trim().endsWith('?') && cleaned.length >= 5;
}

/**
 * Continuous hands-free microphone speech listener using Web Speech API
 * with automatic restart and silence-based question segmentation.
 * Note: Avoids opening a parallel getUserMedia stream because mobile browsers
 * (Android Chrome / iOS Safari) lock the mic to one consumer at a time.
 */
export function useContinuousListener({
  active,
  paused,
  silenceMs = 1500,
  lang = 'en-US',
  onQuestionDetected,
}) {
  const [liveTranscript, setLiveTranscript] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);
  const [status, setStatus] = useState('idle'); // idle | listening | hearing | paused | error
  const [error, setError] = useState('');
  const [countdownPct, setCountdownPct] = useState(0);

  const recognitionRef = useRef(null);
  const finalBufferRef = useRef('');
  const interimBufferRef = useRef('');
  const silenceTimerRef = useRef(null);
  const countdownIntervalRef = useRef(null);
  const lastSpeechAtRef = useRef(0);
  const activeRef = useRef(active);
  const pausedRef = useRef(paused);
  const onQuestionRef = useRef(onQuestionDetected);

  activeRef.current = active;
  pausedRef.current = paused;
  onQuestionRef.current = onQuestionDetected;

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setCountdownPct(0);
  }, []);

  const flushUtterance = useCallback(
    (force = false) => {
      clearTimers();
      const combined = `${finalBufferRef.current} ${interimBufferRef.current}`.trim();
      finalBufferRef.current = '';
      interimBufferRef.current = '';
      setLiveTranscript('');

      if (!combined) {
        setStatus(activeRef.current && !pausedRef.current ? 'listening' : 'idle');
        setAudioLevel(activeRef.current && !pausedRef.current ? 15 : 0);
        return;
      }

      if (force || isSubstantiveUtterance(combined)) {
        onQuestionRef.current?.(combined);
      }
      setStatus(activeRef.current && !pausedRef.current ? 'listening' : 'idle');
      setAudioLevel(activeRef.current && !pausedRef.current ? 15 : 0);
    },
    [clearTimers]
  );

  const clearBuffer = useCallback(() => {
    clearTimers();
    finalBufferRef.current = '';
    interimBufferRef.current = '';
    setLiveTranscript('');
    setStatus(activeRef.current && !pausedRef.current ? 'listening' : 'idle');
  }, [clearTimers]);

  const scheduleSilenceDispatch = useCallback(() => {
    clearTimers();
    lastSpeechAtRef.current = Date.now();

    countdownIntervalRef.current = setInterval(() => {
      const elapsed = Date.now() - lastSpeechAtRef.current;
      const pct = Math.min(100, Math.round((elapsed / silenceMs) * 100));
      setCountdownPct(pct);
    }, 80);

    silenceTimerRef.current = setTimeout(() => {
      flushUtterance(false);
    }, silenceMs);
  }, [clearTimers, flushUtterance, silenceMs]);

  useEffect(() => {
    if (!active || paused) {
      clearTimers();
      setAudioLevel(0);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      setStatus(active && paused ? 'paused' : 'idle');
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError(
        'Speech recognition is not supported in this browser. On phone, use Chrome on Android over HTTPS.'
      );
      setStatus('error');
      return;
    }

    let disposed = false;
    let restartTimeout = null;
    setError('');
    setStatus('listening');

    const startRecognition = () => {
      if (disposed || !activeRef.current || pausedRef.current) return;

      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognition.lang = lang;

      recognition.onstart = () => {
        if (!disposed) {
          setStatus('listening');
          setAudioLevel(15);
        }
      };

      recognition.onaudiostart = () => {
        if (!disposed) setAudioLevel(25);
      };

      recognition.onsoundstart = () => {
        if (!disposed) setAudioLevel(55);
      };

      recognition.onspeechstart = () => {
        if (!disposed) {
          setStatus('hearing');
          setAudioLevel(80);
        }
      };

      recognition.onspeechend = () => {
        if (!disposed) setAudioLevel(20);
      };

      recognition.onresult = (event) => {
        if (disposed) return;
        setError('');
        setAudioLevel(90);

        let newlyFinalized = '';
        let currentInterim = '';

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            newlyFinalized += `${text} `;
          } else {
            currentInterim += text;
          }
        }

        if (newlyFinalized.trim()) {
          finalBufferRef.current = `${finalBufferRef.current} ${newlyFinalized}`.trim();
        }
        interimBufferRef.current = currentInterim.trim();

        const combined = `${finalBufferRef.current} ${interimBufferRef.current}`.trim();
        setLiveTranscript(combined);

        if (combined) {
          setStatus('hearing');
          scheduleSilenceDispatch();
        }
      };

      recognition.onerror = (event) => {
        if (disposed) return;
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setError(
            `Speech engine error [${event.error}]. Try switching Audio Source to "Mic (Direct Audio)" in Setup, or allow mic in Chrome & Google App settings.`
          );
          setStatus('error');
          setAudioLevel(0);
          disposed = true;
        } else if (event.error === 'audio-capture') {
          setError('Error [audio-capture]: No microphone detected or mic is in use by another app.');
          setStatus('error');
          setAudioLevel(0);
        } else if (event.error === 'network') {
          setError('Speech service network error [network]. Retrying...');
        } else if (event.error === 'no-speech' || event.error === 'aborted') {
          // Normal in continuous mode; onend will restart
        } else {
          setError(`Speech notice [${event.error}]`);
        }
      };

      recognition.onend = () => {
        if (disposed) return;
        if (activeRef.current && !pausedRef.current) {
          restartTimeout = setTimeout(() => {
            startRecognition();
          }, 220);
        }
      };

      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        restartTimeout = setTimeout(startRecognition, 450);
      }
    };

    startRecognition();

    return () => {
      disposed = true;
      clearTimers();
      setAudioLevel(0);
      if (restartTimeout) clearTimeout(restartTimeout);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.stop();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
    };
  }, [active, paused, lang, clearTimers, scheduleSilenceDispatch]);

  return {
    liveTranscript,
    audioLevel,
    status,
    error,
    countdownPct,
    sendNow: () => flushUtterance(true),
    clearBuffer,
  };
}
