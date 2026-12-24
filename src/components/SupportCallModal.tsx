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
}

interface KeywordMatch {
  issue: string;
  keyword: string;
  reply: string;
}

const KEYWORD_RULES: Array<{
  terms: string[];
  issue: string;
  reply: string;
}> = [
  {
    terms: ['order', 'track'],
    issue: 'Order Tracking',
    reply:
      'You can track your order in My Orders → Tracking. Share your Order ID for details.',
  },
  {
    terms: ['refund', 'return'],
    issue: 'Refund & Return',
    reply:
      'Kartx offers a 7-day easy return and refund policy on eligible products. Open My Orders, pick your item, and request a return. Approved refunds reach your original payment method within 5–7 business days.',
  },
  {
    terms: ['payment', 'razorpay'],
    issue: 'Payment Issue',
    reply:
      'For pending or failed Razorpay payments, wait 15 minutes for automatic bank reconciliation. If money was deducted without confirmation, it auto-refunds within 3–5 business days — save your Payment ID for faster help.',
  },
  {
    terms: ['delivery'],
    issue: 'Delivery Timeline',
    reply:
      'Standard delivery takes 3–5 business days across India (1–2 days in metro cities). Live courier ETA and map route are updated in My Orders → Tracking.',
  },
  {
    terms: ['cancel'],
    issue: 'Order Cancellation',
    reply:
      'You can cancel an order anytime before dispatch from My Orders → Select Order → Cancel Order. Prepaid Razorpay refunds start immediately upon cancellation.',
  },
  {
    terms: ['help', 'agent'],
    issue: 'Support Agent Request',
    reply: "I've created a support ticket for you. Our team will contact you.",
  },
];

const QUICK_CHIPS = [
  'Track my order',
  'Refund policy',
  'Payment issue',
  'Delivery time',
  'Cancel order',
  'Need an agent',
];

function matchSupportReply(input: string): KeywordMatch | null {
  const lower = input.toLowerCase();
  for (const rule of KEYWORD_RULES) {
    const hit = rule.terms.find((term) => lower.includes(term));
    if (hit) {
      return { issue: rule.issue, keyword: hit, reply: rule.reply };
    }
  }
  return null;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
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
  const [micDenied, setMicDenied] = useState(false);
  const [botTyping, setBotTyping] = useState(false);
  const [inputText, setInputText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [summaryText, setSummaryText] = useState<string | null>(null);
  const [savedTicketId, setSavedTicketId] = useState<number | null>(null);

  const detectedIssuesRef = useRef<string[]>([]);
  const detectedKeywordsRef = useRef<string[]>([]);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const connectTimerRef = useRef<number | null>(null);
  const replyTimerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);
  const finalizedRef = useRef(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);

  useEffect(() => {
    messagesRef.current = messages;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, botTyping]);

  const stopHardware = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (connectTimerRef.current) {
      window.clearTimeout(connectTimerRef.current);
      connectTimerRef.current = null;
    }
    if (replyTimerRef.current) {
      window.clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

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
      const autoSummary = `Call ended. Issue: ${primaryIssue}. Duration: ${Math.max(1, dur)}s.`;
      setSummaryText(autoSummary);

      const chatTranscript = messagesRef.current
        .map((m) => `${m.sender === 'user' ? 'Customer' : 'Assistant'}: ${m.text}`)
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
            // Fall back seamlessly to server-side encrypted DB audio storage
          }
        }

        // Keep DB audio copy when Supabase Storage URL is not set (so preview replay always works)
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
            text: `Ticket created: #${data.ticket.id}. Recording saved.`,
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

  // Start call lifecycle when modal opens
  useEffect(() => {
    if (!open) return;

    finalizedRef.current = false;
    detectedIssuesRef.current = [];
    detectedKeywordsRef.current = [];
    chunksRef.current = [];
    secondsRef.current = 0;
    setPhase('connecting');
    setSeconds(0);
    setMuted(false);
    setSpeakerOn(true);
    setMicDenied(false);
    setBotTyping(false);
    setInputText('');
    setSummaryText(null);
    setSavedTicketId(null);
    setMessages([
      {
        id: 'welcome',
        sender: 'bot',
        text: 'Hi! Connecting you to Kartx Automated Call Support. Tell me about your order, refund, payment, delivery, or cancellation anytime.',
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
        timerRef.current = window.setInterval(() => {
          secondsRef.current += 1;
          setSeconds(secondsRef.current);
        }, 1000);
      }, 1300);
    };

    void beginSession();

    return () => {
      cancelled = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      stopHardware();
    };
  }, [open, finalizeCall, stopHardware]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((track) => {
      track.enabled = !next;
    });
  };

  const handleEndCall = () => {
    if (phase === 'uploading' || phase === 'ended') {
      onClose();
      return;
    }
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

  const sendUserQuery = (raw: string) => {
    const text = raw.trim();
    if (!text || phase !== 'connected') return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: nowTimeLabel(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setBotTyping(true);

    const match = matchSupportReply(text);
    if (match) {
      if (!detectedIssuesRef.current.includes(match.issue)) {
        detectedIssuesRef.current.push(match.issue);
      }
      if (!detectedKeywordsRef.current.includes(match.keyword)) {
        detectedKeywordsRef.current.push(match.keyword);
      }
    }

    const replyText =
      match?.reply ?? "I didn't catch that. Please describe your issue or use Send Message.";

    if (replyTimerRef.current) window.clearTimeout(replyTimerRef.current);
    replyTimerRef.current = window.setTimeout(() => {
      setBotTyping(false);
      setMessages((prev) => [
        ...prev,
        {
          id: `b-${Date.now()}`,
          sender: 'bot',
          text: replyText,
          timestamp: nowTimeLabel(),
        },
      ]);
    }, 650);
  };

  const handleSendSubmit = (e: FormEvent) => {
    e.preventDefault();
    sendUserQuery(inputText);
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
            {/* Left panel: Live Call Controls & Pulsing Avatar */}
            <div className="md:col-span-5 bg-gradient-to-b from-[#1E3A8A] via-[#172554] to-[#0F172A] text-white p-6 flex flex-col justify-between gap-6 relative">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-blue-200 uppercase">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      phase === 'connected'
                        ? 'bg-emerald-400 animate-pulse'
                        : phase === 'connecting'
                          ? 'bg-amber-400 animate-pulse'
                          : 'bg-slate-400'
                    }`}
                  />
                  <span>
                    {phase === 'connecting'
                      ? 'Connecting...'
                      : phase === 'connected'
                        ? 'Connected'
                        : phase === 'uploading'
                          ? 'Saving Recording...'
                          : 'Call Ended'}
                  </span>
                </div>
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

              {/* Pulsing Avatar */}
              <div className="flex flex-col items-center text-center gap-4 py-4">
                <div className="relative flex items-center justify-center w-32 h-32">
                  {(phase === 'connecting' || phase === 'connected') && (
                    <>
                      <motion.span
                        animate={{ scale: [1, 1.55], opacity: [0.55, 0] }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
                        className="absolute inset-0 rounded-full border-2 border-[#0EA5E9]"
                      />
                      <motion.span
                        animate={{ scale: [1, 1.32], opacity: [0.65, 0] }}
                        transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut', delay: 0.45 }}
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
                    Kartx Auto Support
                  </h2>
                  <p className="font-mono text-3xl font-bold tabular-nums mt-1 text-white">
                    {formatTimer(seconds)}
                  </p>
                  <p className="text-xs text-blue-200/80 mt-1">
                    {phase === 'connecting' && 'Initializing secure microphone recording…'}
                    {phase === 'connected' &&
                      (micDenied
                        ? 'Assistant active (microphone unavailable)'
                        : muted
                          ? 'Microphone muted · Auto-recording active'
                          : 'Auto-recording call · Instant assistant ready')}
                    {phase === 'uploading' && 'Uploading recording & creating ticket…'}
                    {phase === 'ended' && (summaryText ?? 'Call finished.')}
                  </p>
                </div>

                <div className="h-8 flex items-center">
                  <AudioWaveform active={phase === 'connected' && !muted && !micDenied} />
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
                      onClick={() => setSpeakerOn((s) => !s)}
                      aria-label={speakerOn ? 'Mute speaker' : 'Enable speaker'}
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

            {/* Right panel: Rule-based Auto-Reply Support Assistant */}
            <div className="md:col-span-7 flex flex-col max-h-[56vh] md:max-h-[82vh] bg-[#F9FAFB] dark:bg-[#1E293B]/60">
              <div className="px-5 py-4 border-b border-[#E5E7EB] dark:border-[#334155] bg-white dark:bg-[#0F172A] flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-[#1E3A8A] dark:text-[#0EA5E9] flex items-center justify-center">
                    <Bot className="w-5 h-5" />
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-[#1F2937] dark:text-[#F1F5F9]">
                      Instant Auto-Reply Assistant
                    </p>
                    <p className="text-[11px] text-[#6B7280] dark:text-[#94A3B8]">
                      Automated text guidance · Zero wait time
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
                      <p
                        className={`text-[10px] mt-1 tabular-nums ${
                          m.sender === 'user' ? 'text-blue-200' : 'text-[#6B7280] dark:text-[#94A3B8]'
                        }`}
                      >
                        {m.timestamp}
                      </p>
                    </div>
                  </motion.div>
                ))}

                {botTyping && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex justify-start"
                  >
                    <div className="bg-white dark:bg-[#0F172A] border border-[#E5E7EB] dark:border-[#334155] rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-1.5">
                      {[0, 1, 2].map((i) => (
                        <motion.span
                          key={i}
                          animate={{ y: [0, -5, 0] }}
                          transition={{ duration: 0.65, repeat: Infinity, delay: i * 0.14 }}
                          className="w-2 h-2 rounded-full bg-[#1E3A8A] dark:bg-[#0EA5E9]"
                        />
                      ))}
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
                        onClick={() => sendUserQuery(chip)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-[#1F2937] dark:text-slate-200 hover:bg-[#1E3A8A] hover:text-white transition-colors cursor-pointer"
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
                    disabled={phase !== 'connected'}
                    placeholder={
                      phase === 'connecting'
                        ? 'Connecting assistant...'
                        : phase === 'connected'
                          ? 'Type order, refund, payment, delivery, cancel...'
                          : 'Call ended'
                    }
                    className="kartx-input flex-1 px-3.5 py-2.5 text-sm disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    disabled={phase !== 'connected' || !inputText.trim()}
                    className="kartx-btn-primary px-4 py-2.5 inline-flex items-center justify-center disabled:opacity-50"
                    aria-label="Send message to assistant"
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
