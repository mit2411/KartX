import { useState } from 'react';
import { Mic, MicOff } from 'lucide-react';

interface VoiceSearchButtonProps {
  onResult: (transcript: string) => void;
  onError?: (msg: string) => void;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export function VoiceSearchButton({ onResult, onError }: VoiceSearchButtonProps) {
  const [listening, setListening] = useState(false);

  const handleToggle = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Recognition = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Recognition) {
      onError?.('Voice search is not supported in this browser.');
      return;
    }
    const recognition = new Recognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    setListening(true);
    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript ?? '';
      if (text.trim()) onResult(text.trim());
    };
    recognition.onerror = () => {
      setListening(false);
      onError?.('Could not hear voice input. Please try again.');
    };
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={listening ? 'Listening...' : 'Search by voice'}
      title={listening ? 'Listening...' : 'Voice search'}
      className={`p-2 rounded-lg transition-colors cursor-pointer ${
        listening
          ? 'bg-[#F97316] text-white'
          : 'text-gray-500 dark:text-slate-400 hover:text-[#1E3A8A] dark:hover:text-blue-400'
      }`}
    >
      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
    </button>
  );
}
