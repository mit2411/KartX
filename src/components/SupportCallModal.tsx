import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bot,
  CheckCircle2,
  Headphones,
  Mic,
  MicOff,
  PhoneOff,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AudioWaveform } from './MotionPrimitives.tsx';
import { useApp } from '../lib/context.tsx';
import { authFetch } from '../lib/firebase.ts';
import { supabase } from '../lib/supabase.ts';
import type { CallRecording, HelpTicket } from '../types.ts';

interface ChatMessage {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  timestamp: string;
  audioBase64?: string | null;
  audioMimeType?: string | null;
  source?: string;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
}

const QUICK_CHIPS = [
  'Track my order',
  'Refund policy',
  'Payment issue',
  'Delivery time',
  'Cancel order',
  'Mera order kab aayega?',
];

function detectLocalSupportTopic(text: string): { issue: string; keyword: string } {
  const lower = text.toLowerCase();
  if (/(refund|return|exchange)/.test(lower)) return { issue: 'Refund & Return', keyword: 'refund' };
  if (/(razorpay|payment|utr|upi|deduct|failed)/.test(lower)) {
    return { issue: 'Payment Issue', keyword: 'payment' };
  }
  if (/cancel/.test(lower)) return { issue: 'Order Cancellation', keyword: 'cancel' };
  if (/(track|status|courier|order)/.test(lower)) return { issue: 'Order Tracking', keyword: 'order' };
  if (/(deliver|shipping|eta|time|kab)/.test(lower)) {
    return { issue: 'Delivery Timeline', keyword: 'delivery' };
  }
  if (/(help|agent|support|human)/.test(lower)) {
    return { issue: 'Support Agent Request', keyword: 'agent' };
  }
  return { issue: 'General Support', keyword: 'support' };
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

interface SupportCallModalProps {
  open: boolean;
  onClose: () => void;
  onCallSaved: (ticket: HelpTicket, recording: CallRecording) => void;
}

type CallPhase = 'connecting' | 'connected' | 'uploading' | 'ended';

export function SupportCallModal({ open, onClose, onCallSaved }: SupportCallModalProps) {
  const { firebaseUser, showToast } = useApp();
  const [phase, setPhase] = useState<CallPhase>('connecting');
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [voiceLang, setVoiceLang] = useState<'en-IN' | 'hi-IN'>('en-IN');
  const [micDenied, setMicDenied] = useState(false);
  const [botTyping, setBotTyping] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [listeningLive, setListeningLive] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [savedTicketId, setSavedTicketId] = useState<number | null>(null);
  const [sttSupported] = useState(() => Boolean(getSpeechRecognitionCtor()));

  const detectedIssuesRef = useRef<string[]>([]);
  const detectedKeywordsRef = useRef<string[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const connectTimerRef = useRef<number | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const secondsRef = useRef(0);
  const finalizedRef = useRef(false);
  const mountedOpenRef = useRef(false);
  const speakerOnRef = useRef(true);
  const mutedRef = useRef(false);
  const phaseRef = useRef<CallPhase>('connecting');
  const aiSpeakingRef = useRef(false);
  const botTypingRef = useRef(false);
  const voiceLangRef = useRef<'en-IN' | 'hi-IN'>('en-IN');
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  const sendUserQueryRef = useRef<(raw: string) => void>(() => {});

  useEffect(() => {
    speakerOnRef.current = speakerOn;
  }, [speakerOn]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  useEffect(() => {
    aiSpeakingRef.current = aiSpeaking;
  }, [aiSpeaking]);

  useEffect(() => {
    botTypingRef.current = botTyping;
  }, [botTyping]);

  useEffect(() => {
    voiceLangRef.current = voiceLang;
  }, [voiceLang]);

  useEffect(() => {
    messagesRef.current = messages;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, botTyping, interimTranscript]);

  const stopSpeechRecognition = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
    setListeningLive(false);
    setInterimTranscript('');
  }, []);

  const stopAiVoice = useCallback(() => {
    if (audioPlayerRef.current) {
      try {
        audioPlayerRef.current.pause();
        audioPlayerRef.current.currentTime = 0;
      } catch {
        // ignore
      }
      audioPlayerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    aiSpeakingRef.current = false;
    setAiSpeaking(false);
  }, []);

  const stopHardware = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (connectTimerRef.current) {
      window.clearTimeout(connectTimerRef.current);
      connectTimerRef.current = null;
    }
    stopSpeechRecognition();
    stopAiVoice();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, [stopAiVoice, stopSpeechRecognition]);

  const speakWithBrowserFallback = useCallback(
    (text: string, onDone?: () => void) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        aiSpeakingRef.current = false;
        setAiSpeaking(false);
        onDone?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const cleanText = text.replace(/[*_`#>-]+/g, ' ').replace(/\s+/g, ' ').trim();
        if (!cleanText) {
          aiSpeakingRef.current = false;
          setAiSpeaking(false);
          onDone?.();
          return;
        }
        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = voiceLangRef.current;
        utterance.rate = 1.02;
        const voices = window.speechSynthesis.getVoices();
        const preferred =
          voices.find((v) => v.lang.toLowerCase() === voiceLangRef.current.toLowerCase()) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('en-in')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('hi')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('en'));
        if (preferred) utterance.voice = preferred;
        utterance.onend = () => {
          aiSpeakingRef.current = false;
          setAiSpeaking(false);
          onDone?.();
        };
        utterance.onerror = () => {
          aiSpeakingRef.current = false;
          setAiSpeaking(false);
          onDone?.();
        };
        aiSpeakingRef.current = true;
        setAiSpeaking(true);
        window.speechSynthesis.speak(utterance);
      } catch {
        aiSpeakingRef.current = false;
        setAiSpeaking(false);
        onDone?.();
      }
    },
    [],
  );

  const speakReply = useCallback(
    (text: string, audioBase64?: string | null, audioMimeType?: string | null) => {
      if (!speakerOnRef.current || !mountedOpenRef.current || phaseRef.current !== 'connected') {
        return;
      }
      stopAiVoice();
      // Pause voice recognition briefly so microphone doesn't capture speaker playback
      stopSpeechRecognition();

      const finishSpeaking = () => {
        aiSpeakingRef.current = false;
        setAiSpeaking(false);
      };

      if (audioBase64) {
        try {
          const mime = audioMimeType || 'audio/wav';
          const player = new Audio(`data:${mime};base64,${audioBase64}`);
          audioPlayerRef.current = player;
          aiSpeakingRef.current = true;
          setAiSpeaking(true);
          player.onended = finishSpeaking;
          player.onerror = () => {
            speakWithBrowserFallback(text);
          };
          player.play().catch(() => {
            speakWithBrowserFallback(text);
          });
          return;
        } catch {
          // fall through to browser speech synthesis
        }
      }

      speakWithBrowserFallback(text);
    },
    [speakWithBrowserFallback, stopAiVoice, stopSpeechRecognition],
  );

  // Manage live SpeechRecognition loop while connected, unmuted, and AI is not currently speaking
  useEffect(() => {
    if (!open || phase !== 'connected' || muted || micDenied || aiSpeaking || botTyping) {
      if (recognitionRef.current) {
        stopSpeechRecognition();
      }
      return;
    }

    const Recognition = getSpeechRecognitionCtor();
    if (!Recognition) return;

    let stoppedByEffect = false;
    const recognition = new Recognition();
    recognition.lang = voiceLang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const transcript = res?.[0]?.transcript ?? '';
        if (res?.isFinal) {
          finalChunk += `${transcript} `;
        } else {
          interim += `${transcript} `;
        }
      }
      setInterimTranscript(interim.trim());
      const cleanedFinal = finalChunk.trim();
      if (cleanedFinal.length >= 2) {
        setInterimTranscript('');
        sendUserQueryRef.current(cleanedFinal);
      }
    };

    recognition.onerror = (ev) => {
      if (ev?.error === 'not-allowed' || ev?.error === 'service-not-allowed') {
        setListeningLive(false);
        return;
      }
      setListeningLive(false);
    };

    recognition.onend = () => {
      setListeningLive(false);
      if (
        !stoppedByEffect &&
        mountedOpenRef.current &&
        phaseRef.current === 'connected' &&
        !mutedRef.current &&
        !aiSpeakingRef.current &&
        !botTypingRef.current
      ) {
        window.setTimeout(() => {
          if (
            !stoppedByEffect &&
            mountedOpenRef.current &&
            phaseRef.current === 'connected' &&
            !mutedRef.current &&
            !aiSpeakingRef.current &&
            !botTypingRef.current &&
            recognitionRef.current === recognition
          ) {
            try {
              recognition.start();
              setListeningLive(true);
            } catch {
              // ignore restart error if already active
            }
          }
        }, 250);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListeningLive(true);
    } catch {
      setListeningLive(false);
    }

    return () => {
      stoppedByEffect = true;
      try {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.abort();
      } catch {
        // ignore
      }
      if (recognitionRef.current === recognition) {
        recognitionRef.current = null;
      }
      setListeningLive(false);
      setInterimTranscript('');
    };
  }, [open, phase, muted, micDenied, aiSpeaking, botTyping, voiceLang, stopSpeechRecognition]);

  const finalizeCall = useCallback(
    async (audioBlob: Blob | null, dur: number) => {
      if (finalizedRef.current) return;
      finalizedRef.current = true;
      setPhase('uploading');

      const primaryIssue = detectedIssuesRef.current[0] || 'General Support';
      const keywordsList =
        detectedKeywordsRef.current.length > 0
          ? Array.from(new Set(detectedKeywordsRef.current)).join(', ')
          : primaryIssue;
      const autoSummary = `AI Voice Call ended. Issue: ${primaryIssue}. Duration: ${Math.max(1, dur)}s.`;
      setSummaryText(autoSummary);

      const chatTranscript = messagesRef.current
        .map((m) => `${m.sender === 'user' ? 'Customer' : 'Kartx AI'}: ${m.text}`)
        .join('\n')
        .slice(0, 1750);

      let audioBase64: string | null = null;
      let mimeType = 'audio/webm';
      let recordingUrlOverride: string | null = null;

      if (audioBlob && audioBlob.size > 32) {
        mimeType = (audioBlob.type || 'audio/webm').split(';')[0]!;

        // Optional direct upload to Supabase Storage bucket "call-recordings" when configured
        if (supabase && firebaseUser) {
          try {
            const ext = mimeType.includes('mp4') ? 'mp4' : mimeType.includes('ogg') ? 'ogg' : 'webm';
            const path = `${firebaseUser.uid}/${Date.now()}.${ext}`;
            const { error: upErr } = await supabase.storage
              .from('call-recordings')
              .upload(path, audioBlob, { contentType: mimeType, upsert: false });
            if (!upErr) {
              const { data: pub } = supabase.storage.from('call-recordings').getPublicUrl(path);
              if (pub?.publicUrl && pub.publicUrl.startsWith('https://')) {
                recordingUrlOverride = pub.publicUrl;
              }
            }
          } catch {
            // Fall back seamlessly to server-side DB audio storage
          }
        }

        if (!recordingUrlOverride) {
          try {
            audioBase64 = await new Promise<string>((resolve, reject) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(String(reader.result ?? ''));
              reader.onerror = () => reject(new Error('Read error'));
              reader.readAsDataURL(audioBlob);
            });
          } catch {
            audioBase64 = null;
          }
        }
      }

      try {
        const res = await authFetch('/api/help/calls/complete', {
          method: 'POST',
          body: JSON.stringify({
            mimeType,
            audioBase64,
            recordingUrlOverride,
            durationSeconds: Math.max(1, dur),
            detectedIssue: primaryIssue,
            transcriptKeywords: keywordsList,
            summaryText: autoSummary,
            chatTranscript,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error ?? 'Could not save call recording.', 'error');
          setPhase('ended');
          return;
        }
        setSavedTicketId(data.ticket.id);
        setMessages((prev) => [
          ...prev,
          {
            id: `sys-${Date.now()}`,
            sender: 'bot',
            text: `Ticket created: #${data.ticket.id}. Call recording & AI transcript saved.`,
            timestamp: nowTimeLabel(),
          },
        ]);
        onCallSaved(data.ticket, data.recording);
        showToast(`Recording saved! Ticket #${data.ticket.id} created.`, 'success');
      } catch {
        showToast('Unable to save support call right now.', 'error');
      } finally {
        setPhase('ended');
      }
    },
    [firebaseUser, onCallSaved, showToast],
  );

  const fetchAiGreeting = useCallback(async () => {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: '__VOICE_GREETING__',
          mode: 'voice-support',
          wantAudio: speakerOnRef.current,
          history: [],
        }),
      });
      if (!mountedOpenRef.current || phaseRef.current !== 'connected') return;
      if (res.ok) {
        const data = (await res.json()) as {
          reply?: string;
          audioBase64?: string | null;
          audioMimeType?: string | null;
          source?: string;
        };
        const greetText =
          data.reply?.trim() ||
          'Namaste! Welcome to Kartx AI Helpline. Ask me anything by voice or text.';
        setMessages([
          {
            id: 'welcome',
            sender: 'bot',
            text: greetText,
            timestamp: nowTimeLabel(),
            audioBase64: data.audioBase64 ?? null,
            audioMimeType: data.audioMimeType ?? null,
            source: data.source,
          },
        ]);
        speakReply(greetText, data.audioBase64, data.audioMimeType);
        return;
      }
    } catch {
      // fall through to offline welcome greeting
    }
    if (!mountedOpenRef.current || phaseRef.current !== 'connected') return;
    const fallbackGreet =
      'Namaste! Welcome to Kartx AI Helpline. Ask me anything about your order, refund, payment, or delivery.';
    setMessages([
      {
        id: 'welcome',
        sender: 'bot',
        text: fallbackGreet,
        timestamp: nowTimeLabel(),
        source: 'smart-assistant',
      },
    ]);
    speakReply(fallbackGreet);
  }, [speakReply]);

  // Start call lifecycle when modal opens
  useEffect(() => {
    if (!open) {
      mountedOpenRef.current = false;
      return;
    }

    mountedOpenRef.current = true;
    finalizedRef.current = false;
    detectedIssuesRef.current = [];
    detectedKeywordsRef.current = [];
    chunksRef.current = [];
    secondsRef.current = 0;
    setPhase('connecting');
    phaseRef.current = 'connecting';
    setSeconds(0);
    setMuted(false);
    mutedRef.current = false;
    setSpeakerOn(true);
    speakerOnRef.current = true;
    setMicDenied(false);
    setBotTyping(false);
    setAiSpeaking(false);
    setInputText('');
    setInterimTranscript('');
    setSummaryText(null);
    setSavedTicketId(null);
    setMessages([
      {
        id: 'connecting-msg',
        sender: 'bot',
        text: 'Connecting to Kartx AI Voice Support…',
        timestamp: nowTimeLabel(),
      },
    ]);

    let cancelled = false;

    const beginSession = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const mimeCandidate = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg', 'audio/mp4'].find(
          (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m),
        );
        const recorder = mimeCandidate
          ? new MediaRecorder(stream, { mimeType: mimeCandidate })
          : new MediaRecorder(stream);

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };
        recorder.onstop = () => {
          const blobType = recorder.mimeType || 'audio/webm';
          const blob = new Blob(chunksRef.current, { type: blobType });
          const dur = secondsRef.current;
          stopHardware();
          void finalizeCall(blob, dur);
        };

        recorderRef.current = recorder;
        recorder.start(500);
      } catch {
        if (!cancelled) {
          setMicDenied(true);
        }
      }

      connectTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setPhase('connected');
        phaseRef.current = 'connected';
        timerRef.current = window.setInterval(() => {
          secondsRef.current += 1;
          setSeconds(secondsRef.current);
        }, 1000);
        void fetchAiGreeting();
      }, 1100);
    };

    void beginSession();

    return () => {
      cancelled = true;
      mountedOpenRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopHardware();
    };
  }, [open, fetchAiGreeting, finalizeCall, stopHardware]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
    if (next) {
      stopSpeechRecognition();
    }
  };

  const toggleSpeaker = () => {
    const next = !speakerOn;
    setSpeakerOn(next);
    speakerOnRef.current = next;
    if (!next) {
      stopAiVoice();
    }
  };

  const handleEndCall = () => {
    if (phase === 'uploading' || phase === 'ended') {
      onClose();
      return;
    }
    stopAiVoice();
    stopSpeechRecognition();
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (connectTimerRef.current) {
      window.clearTimeout(connectTimerRef.current);
      connectTimerRef.current = null;
    }
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      const dur = secondsRef.current;
      stopHardware();
      void finalizeCall(null, dur);
    }
  };

  const sendUserQuery = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || phaseRef.current !== 'connected' || botTypingRef.current) return;

      stopAiVoice();
      const userMsg: ChatMessage = {
        id: `u-${Date.now()}`,
        sender: 'user',
        text,
        timestamp: nowTimeLabel(),
      };
      const priorHistory = messagesRef.current
        .filter((m) => m.id !== 'connecting-msg')
        .slice(-8)
        .map((m) => ({
          role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
          text: m.text,
        }));

      setMessages((prev) => [...prev, userMsg]);
      setInputText('');
      setBotTyping(true);
      botTypingRef.current = true;

      const localTopic = detectLocalSupportTopic(text);
      if (!detectedIssuesRef.current.includes(localTopic.issue)) {
        detectedIssuesRef.current.push(localTopic.issue);
      }
      if (!detectedKeywordsRef.current.includes(localTopic.keyword)) {
        detectedKeywordsRef.current.push(localTopic.keyword);
      }

      try {
        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            message: text,
            mode: 'voice-support',
            wantAudio: speakerOnRef.current,
            history: priorHistory,
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          issue?: string;
          keyword?: string;
          source?: string;
          audioBase64?: string | null;
          audioMimeType?: string | null;
        };

        if (!mountedOpenRef.current || phaseRef.current !== 'connected') return;

        if (data.issue && !detectedIssuesRef.current.includes(data.issue)) {
          detectedIssuesRef.current.push(data.issue);
        }
        if (data.keyword && !detectedKeywordsRef.current.includes(data.keyword)) {
          detectedKeywordsRef.current.push(data.keyword);
        }

        const replyText =
          data.reply?.trim() ||
          'Sorry, I could not process that clearly. Please repeat your order or support question.';

        setMessages((prev) => [
          ...prev,
          {
            id: `b-${Date.now()}`,
            sender: 'bot',
            text: replyText,
            timestamp: nowTimeLabel(),
            audioBase64: data.audioBase64 ?? null,
            audioMimeType: data.audioMimeType ?? null,
            source: data.source,
          },
        ]);
        speakReply(replyText, data.audioBase64, data.audioMimeType);
      } catch {
        if (!mountedOpenRef.current || phaseRef.current !== 'connected') return;
        const fallbackText =
          'Network seems slow right now, please tell me again or type your question below.';
        setMessages((prev) => [
          ...prev,
          {
            id: `b-${Date.now()}`,
            sender: 'bot',
            text: fallbackText,
            timestamp: nowTimeLabel(),
            source: 'smart-assistant',
          },
        ]);
        speakReply(fallbackText);
      } finally {
        botTypingRef.current = false;
        setBotTyping(false);
      }
    },
    [speakReply, stopAiVoice],
  );

  useEffect(() => {
    sendUserQueryRef.current = (raw: string) => {
      void sendUserQuery(raw);
    };
  }, [sendUserQuery]);

  const handleSendSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendUserQuery(inputText);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 14 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            className="w-full max-w-4xl max-h-[92vh] rounded-3xl bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] shadow-2xl overflow-hidden grid grid-cols-1 md:grid-cols-12"
          >
            {/* Left panel: Live AI Voice Call Controls */}
            <div className="md:col-span-5 bg-gradient-to-b from-[#1E3A8A] via-[#172554] to-[#0F172A] text-white p-6 flex flex-col justify-between gap-6 relative">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-blue-200 uppercase">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      phase === 'connected'
                        ? aiSpeaking
                          ? 'bg-[#F97316] animate-ping'
                          : 'bg-emerald-400 animate-pulse'
                        : phase === 'connecting'
                          ? 'bg-amber-400 animate-pulse'
                          : 'bg-slate-400'
                    }`}
                  />
                  <span>
                    {phase === 'connecting'
                      ? 'Connecting...'
                      : phase === 'connected'
                        ? aiSpeaking
                          ? 'AI Speaking...'
                          : listeningLive
                            ? 'Listening...'
                            : 'Connected'
                        : phase === 'uploading'
                          ? 'Saving Recording...'
                          : 'Call Ended'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  {phase === 'connected' && sttSupported && (
                    <div className="inline-flex rounded-lg bg-white/10 p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setVoiceLang('en-IN')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                          voiceLang === 'en-IN' ? 'bg-white text-[#1E3A8A]' : 'text-blue-100 hover:text-white'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => setVoiceLang('hi-IN')}
                        className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                          voiceLang === 'hi-IN' ? 'bg-white text-[#1E3A8A]' : 'text-blue-100 hover:text-white'
                        }`}
                      >
                        HI
                      </button>
                    </div>
                  )}
                  {(phase === 'ended' || phase === 'uploading') && (
                    <button
                      type="button"
                      onClick={onClose}
                      disabled={phase === 'uploading'}
                      className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white disabled:opacity-40 cursor-pointer"
                      aria-label="Close call modal"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Pulsing Avatar */}
              <div className="flex flex-col items-center text-center gap-4 py-4">
                <div className="relative flex items-center justify-center w-32 h-32">
                  {(phase === 'connecting' || phase === 'connected') && (
                    <>
                      <motion.span
                        animate={{
                          scale: aiSpeaking ? [1, 1.72] : [1, 1.48],
                          opacity: [0.55, 0],
                        }}
                        transition={{ duration: aiSpeaking ? 1.1 : 1.8, repeat: Infinity, ease: 'easeOut' }}
                        className="absolute inset-0 rounded-full border-2 border-[#0EA5E9]"
                      />
                      <motion.span
                        animate={{
                          scale: aiSpeaking ? [1, 1.45] : [1, 1.28],
                          opacity: [0.65, 0],
                        }}
                        transition={{
                          duration: aiSpeaking ? 1.1 : 1.8,
                          repeat: Infinity,
                          ease: 'easeOut',
                          delay: 0.4,
                        }}
                        className="absolute inset-2 rounded-full border-2 border-[#F97316]"
                      />
                    </>
                  )}
                  <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-[#F97316] to-amber-500 flex items-center justify-center shadow-2xl">
                    {phase === 'ended' ? (
                      <CheckCircle2 className="w-10 h-10 text-white" />
                    ) : (
                      <Headphones className="w-10 h-10 text-white" />
                    )}
                  </div>
                </div>

                <div>
                  <h2 className="font-display text-xl font-extrabold tracking-tight">
                    Kartx AI Voice Support
                  </h2>
                  <p className="font-mono text-3xl font-bold tabular-nums mt-1 text-white">
                    {formatTimer(seconds)}
                  </p>
                  <p className="text-xs text-blue-200/85 mt-1 max-w-[240px] mx-auto">
                    {phase === 'connecting' && 'Starting encrypted audio & AI voice agent…'}
                    {phase === 'connected' &&
                      (aiSpeaking
                        ? 'AI agent is speaking reply aloud…'
                        : micDenied
                          ? 'Mic blocked · Type below for AI voice reply'
                          : muted
                            ? 'Mic muted · Auto-recording active'
                            : listeningLive
                              ? `Mic live (${voiceLang === 'hi-IN' ? 'Hindi/Hinglish' : 'English/Hinglish'}) · Speak anytime`
                              : 'AI voice ready · Speak or type below')}
                    {phase === 'uploading' && 'Uploading call audio & saving AI ticket…'}
                    {phase === 'ended' && (summaryText ?? 'Call finished.')}
                  </p>
                </div>

                <div className="h-8 flex items-center">
                  <AudioWaveform
                    active={phase === 'connected' && (aiSpeaking || (!muted && !micDenied))}
                  />
                </div>
              </div>

              {/* Action Controls */}
              <div className="space-y-3">
                {phase === 'uploading' ? (
                  <div className="space-y-2.5 p-3.5 rounded-2xl bg-white/10">
                    <div className="h-3.5 w-3/4 rounded bg-white/25 animate-pulse" />
                    <div className="h-3 w-1/2 rounded bg-white/20 animate-pulse" />
                  </div>
                ) : phase === 'ended' ? (
                  <button
                    type="button"
                    onClick={onClose}
                    className="w-full py-3 rounded-xl bg-white text-[#1E3A8A] font-display font-bold text-sm hover:bg-blue-50 transition-colors cursor-pointer"
                  >
                    Done · View Call History
                  </button>
                ) : (
                  <div className="flex items-center justify-center gap-4">
                    <button
                      type="button"
                      onClick={toggleMute}
                      disabled={micDenied}
                      aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 ${
                        muted
                          ? 'bg-amber-500 text-white'
                          : 'bg-white/15 hover:bg-white/25 text-white'
                      }`}
                    >
                      {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                    </button>

                    <button
                      type="button"
                      onClick={handleEndCall}
                      aria-label="End call"
                      className="w-16 h-16 rounded-full bg-[#DC2626] hover:bg-red-700 text-white flex items-center justify-center shadow-lg shadow-red-600/40 transition-transform active:scale-95 cursor-pointer"
                    >
                      <PhoneOff className="w-6 h-6" />
                    </button>

                    <button
                      type="button"
                      onClick={toggleSpeaker}
                      aria-label={speakerOn ? 'Mute AI voice speaker' : 'Enable AI voice speaker'}
                      className={`w-12 h-12 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                        !speakerOn
                          ? 'bg-slate-600 text-white'
                          : 'bg-white/15 hover:bg-white/25 text-white'
                      }`}
                    >
                      {speakerOn ? (
                        <Volume2 className="w-5 h-5" />
                      ) : (
                        <VolumeX className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Right panel: AI Voice Call Transcript & Controls */}
            <div className="md:col-span-7 flex flex-col max-h-[56vh] md:max-h-[82vh] bg-[#F9FAFB] dark:bg-[#1E293B]/60">
              <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#334155] bg-white dark:bg-[#0F172A] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-[#0EA5E9] flex items-center justify-center">
                    <Bot className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-[#1F2937] dark:text-[#F1F5F9] flex items-center gap-1.5">
                      <span>AI Auto-Reply Voice Agent</span>
                      <Sparkles className="w-3.5 h-3.5 text-[#F97316]" />
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      {speakerOn
                        ? 'Spoken Gemini AI voice active · Speak or type'
                        : 'Speaker muted · Text replies active'}
                    </p>
                  </div>
                </div>
                {savedTicketId && (
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    Ticket #{savedTicketId}
                  </span>
                )}
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
                {messages.map((m) => (
                  <motion.div
                    key={m.id}
                    initial={{ opacity: 0, y: 10, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.22 }}
                    className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                        m.sender === 'user'
                          ? 'bg-gradient-to-br from-[#1E3A8A] to-indigo-600 text-white rounded-br-sm'
                          : 'bg-white dark:bg-[#0F172A] text-[#1F2937] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#334155] rounded-bl-sm'
                      }`}
                    >
                      <p className="leading-relaxed">{m.text}</p>
                      <div className="flex items-center justify-between gap-3 mt-1">
                        <span
                          className={`text-[10px] tabular-nums ${
                            m.sender === 'user' ? 'text-blue-200' : 'text-[#6B7280] dark:text-[#94A3B8]'
                          }`}
                        >
                          {m.timestamp}
                        </span>
                        {m.sender === 'bot' && phase === 'connected' && m.id !== 'connecting-msg' && (
                          <button
                            type="button"
                            onClick={() => {
                              if (!speakerOnRef.current) {
                                setSpeakerOn(true);
                                speakerOnRef.current = true;
                              }
                              speakReply(m.text, m.audioBase64, m.audioMimeType);
                            }}
                            className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1E3A8A] dark:text-[#0EA5E9] hover:underline cursor-pointer"
                            title="Play AI voice reply"
                          >
                            <Volume2 className="w-3 h-3" />
                            <span>Speak</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}

                {interimTranscript && (
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm px-4 py-2 text-xs italic bg-blue-50 dark:bg-blue-950/40 text-[#1E3A8A] dark:text-blue-200 border border-blue-200 dark:border-blue-800/60">
                      Hearing: “{interimTranscript}”
                    </div>
                  </div>
                )}

                {botTyping && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex justify-start"
                  >
                    <div className="bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2">
                      {[0, 1, 2].map((i) => (
                        <motion.span
                          key={i}
                          animate={{ y: [0, -5, 0] }}
                          transition={{ duration: 0.65, repeat: Infinity, delay: i * 0.14 }}
                          className="w-2 h-2 rounded-full bg-[#1E3A8A] dark:bg-[#0EA5E9]"
                        />
                      ))}
                      <span className="text-[11px] text-[#6B7280] dark:text-[#94A3B8] ml-1">
                        Preparing AI voice reply…
                      </span>
                    </div>
                  </motion.div>
                )}

                {phase === 'uploading' && (
                  <div className="space-y-2 p-4 rounded-2xl bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155]">
                    <div className="h-3.5 w-2/3 rounded skeleton-shimmer" />
                    <div className="h-3 w-1/2 rounded skeleton-shimmer" />
                  </div>
                )}

                {phase === 'ended' && summaryText && (
                  <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-900/50 text-xs text-emerald-800 dark:text-emerald-200 space-y-1">
                    <p className="font-bold">Automatic Call Summary</p>
                    <p>{summaryText}</p>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick chips + input */}
              <div className="p-3.5 sm:p-4 border-t border-[#E5E7EB] dark:border-[#334155] bg-white dark:bg-[#0F172A] space-y-2.5">
                {phase === 'connected' && (
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        disabled={botTyping}
                        onClick={() => void sendUserQuery(chip)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-[#1F2937] dark:text-slate-200 hover:bg-[#1E3A8A] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSendSubmit} className="flex gap-2">
                  <input
                    type="text"
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    disabled={phase !== 'connected' || botTyping}
                    placeholder={
                      phase === 'connecting'
                        ? 'Connecting AI Voice Support...'
                        : phase === 'connected'
                          ? sttSupported && !muted && !micDenied
                            ? 'Speak into mic or type your question…'
                            : 'Type your order, refund, payment, delivery question…'
                          : 'Call ended'
                    }
                    className="kartx-input flex-1 px-3.5 py-2.5 text-sm disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={phase !== 'connected' || botTyping || !inputText.trim()}
                    className="kartx-btn-primary px-4 py-2.5 inline-flex items-center justify-center disabled:opacity-50"
                    aria-label="Send message to AI voice agent"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
