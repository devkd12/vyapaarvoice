import { SUPPORTED_LANGUAGES } from '@shared/i18n';
import type { LanguageCode } from '@shared/types';

export interface SpeechSupportInfo {
  recognitionSupported: boolean;
  synthesisSupported: boolean;
  isSecureContext: boolean;
  browserNote: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: { transcript: string; confidence: number };
  }>;
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function getSpeechSupportInfo(): SpeechSupportInfo {
  if (typeof window === 'undefined') {
    return {
      recognitionSupported: false,
      synthesisSupported: false,
      isSecureContext: false,
      browserNote: 'Not running in browser environment.',
    };
  }

  const recognitionSupported = Boolean(getSpeechRecognitionCtor());
  const synthesisSupported = 'speechSynthesis' in window;
  const isSecureContext = Boolean(window.isSecureContext);

  let browserNote = 'Browser voice recognition and spoken replies are ready.';
  if (!isSecureContext) {
    browserNote =
      'Microphone access requires HTTPS or localhost. Use the text command input below if microphone is blocked.';
  } else if (!recognitionSupported) {
    browserNote =
      'Web Speech API is not supported in this browser (recommended: Chrome or Edge on desktop/Android). Text command input works everywhere.';
  }

  return {
    recognitionSupported,
    synthesisSupported,
    isSecureContext,
    browserNote,
  };
}

export function mapSpeechErrorMessage(errorCode: string): string {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Please allow microphone access in your browser address bar, or type your command below.';
    case 'no-speech':
      return 'No speech was detected. Please tap the mic and speak clearly, or edit/type your command below.';
    case 'audio-capture':
      return 'No microphone was found on this device. You can type commands using the text input below.';
    case 'network':
      return 'Browser speech recognition could not reach the speech service (network required by Chrome/Edge STT). Use the text command fallback below — intent parsing works 100% offline.';
    case 'aborted':
      return 'Listening stopped.';
    default:
      return `Speech recognition error (${errorCode}). Please try again or use text input.`;
  }
}

export function startSpeechRecognition(options: {
  language: LanguageCode;
  onStart?: () => void;
  onInterim: (transcript: string) => void;
  onFinal: (transcript: string) => void;
  onError: (message: string, code: string) => void;
  onEnd?: () => void;
}): (() => void) | null {
  const Ctor = getSpeechRecognitionCtor();
  if (!Ctor) {
    options.onError(
      'Speech recognition is not supported in this browser. Please type your command.',
      'unsupported'
    );
    return null;
  }

  const recognition = new Ctor();
  recognition.lang = SUPPORTED_LANGUAGES[options.language]?.speechLocale ?? 'en-IN';
  recognition.continuous = false;
  recognition.interimResults = true;
  recognition.maxAlternatives = 1;

  let finalized = false;
  let lastTranscript = '';

  recognition.onstart = () => {
    options.onStart?.();
  };

  recognition.onresult = (event) => {
    let interim = '';
    let finalText = '';

    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i];
      const text = result[0]?.transcript || '';
      if (result.isFinal) {
        finalText += text;
      } else {
        interim += text;
      }
    }

    const combined = (finalText || interim).trim();
    lastTranscript = combined;
    options.onInterim(combined);

    if (finalText.trim() && !finalized) {
      finalized = true;
      options.onFinal(finalText.trim());
    }
  };

  recognition.onerror = (event) => {
    options.onError(mapSpeechErrorMessage(event.error), event.error);
  };

  recognition.onend = () => {
    if (!finalized && lastTranscript.trim()) {
      finalized = true;
      options.onFinal(lastTranscript.trim());
    }
    options.onEnd?.();
  };

  try {
    recognition.start();
  } catch (err) {
    options.onError(
      err instanceof Error ? err.message : 'Unable to start microphone.',
      'start_failed'
    );
    return null;
  }

  return () => {
    try {
      recognition.stop();
    } catch {
      // Ignore already stopped
    }
  };
}

export function speakText(
  text: string,
  language: LanguageCode,
  enabled = true
): void {
  if (!enabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const targetLocale = SUPPORTED_LANGUAGES[language]?.speechLocale ?? 'en-IN';
    utterance.lang = targetLocale;
    utterance.rate = 0.98;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const exactVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith(targetLocale.toLowerCase())
    );
    const langPrefixVoice = voices.find((v) =>
      v.lang.toLowerCase().startsWith(language.toLowerCase())
    );
    if (exactVoice) {
      utterance.voice = exactVoice;
    } else if (langPrefixVoice) {
      utterance.voice = langPrefixVoice;
    }

    window.speechSynthesis.speak(utterance);
  } catch {
    // Fail gracefully if speech synthesis is blocked
  }
}

export function stopSpeaking(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore
    }
  }
}
