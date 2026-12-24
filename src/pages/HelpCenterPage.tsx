import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { Headphones, Mic, Phone, PhoneOff, Play, Send, Square, Ticket } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { useApp } from '../lib/context.tsx';
import { auth, authFetch } from '../lib/firebase.ts';
import { formatDateTime } from '../lib/format.ts';
import type { CallRecording, HelpTicket } from '../types.ts';

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HelpCenterPage() {
  const { firebaseUser, navigate, showToast } = useApp();
  const [tickets, setTickets] = useState<HelpTicket[]>([]);
  const [recordings, setRecordings] = useState<CallRecording[]>([]);
  const [loading, setLoading] = useState(false);

  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Live call & MediaRecorder state
  const [inCall, setInCall] = useState(false);
  const [callSeconds, setCallSeconds] = useState(0);
  const [callStatus, setCallStatus] = useState<string | null>(null);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [micDenied, setMicDenied] = useState(false);

  // Authenticated audio blob URLs keyed by recording ID
  const [audioUrls, setAudioUrls] = useState<Record<number, string>>({});
  const audioUrlsRef = useRef<Record<number, string>>({});

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const secondsRef = useRef(0);

  const loadHistory = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/help/tickets');
      if (res.ok) {
        const data = await res.json();
        setTickets(data.tickets ?? []);
        setRecordings(data.recordings ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  // Clean up object URLs and media tracks on unmount
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
      Object.values(audioUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const handleSubmitTicket = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) {
      navigate('/login');
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/help/tickets', {
        method: 'POST',
        body: JSON.stringify({ subject, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error ?? 'Could not submit ticket.', 'error');
        return;
      }
      setTickets((prev) => [data.ticket, ...prev]);
      setSubject('');
      setMessage('');
      showToast('Support ticket sent! Our team was notified automatically.', 'success');
    } finally {
      setSubmitting(false);
    }
  };

  const uploadRecording = useCallback(
    async (blob: Blob, durationSeconds: number) => {
      setUploadingAudio(true);
      setCallStatus('Saving call recording securely…');
      try {
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result ?? ''));
          reader.onerror = () => reject(new Error('Failed to read audio'));
          reader.readAsDataURL(blob);
        });
        const mimeType = (blob.type || 'audio/webm').split(';')[0]!;
        const res = await authFetch('/api/help/recordings', {
          method: 'POST',
          body: JSON.stringify({
            mimeType,
            audioBase64: base64,
            durationSeconds: Math.max(1, durationSeconds),
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error ?? 'Could not save call recording.', 'error');
          setCallStatus(null);
          return;
        }
        setRecordings((prev) => [data.recording, ...prev]);
        setCallStatus('Call ended and recording saved to your Help Center history.');
        showToast('Call recording saved!', 'success');
      } catch {
        showToast('Unable to upload recording.', 'error');
        setCallStatus(null);
      } finally {
        setUploadingAudio(false);
      }
    },
    [showToast],
  );

  const startCall = async () => {
    if (!firebaseUser) {
      navigate('/login');
      return;
    }
    setMicDenied(false);
    setCallStatus('Connecting to Kartx Support line…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      secondsRef.current = 0;
      setCallSeconds(0);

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
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (blob.size > 32) {
          void uploadRecording(blob, dur);
        } else {
          setCallStatus('Call ended (no audio captured).');
        }
      };

      recorderRef.current = recorder;
      recorder.start(500);
      setInCall(true);
      setCallStatus('Connected · Recording automatically for quality assurance');

      timerRef.current = window.setInterval(() => {
        secondsRef.current += 1;
        setCallSeconds(secondsRef.current);
      }, 1000);
    } catch {
      setMicDenied(true);
      setCallStatus('Microphone permission was declined. You can still submit a support ticket.');
    }
  };

  const endCall = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setInCall(false);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const loadAudioPlayback = async (rec: CallRecording) => {
    if (audioUrls[rec.id]) return;
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch(rec.recordingUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        showToast('Could not load audio recording.', 'error');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      audioUrlsRef.current[rec.id] = url;
      setAudioUrls((prev) => ({ ...prev, [rec.id]: url }));
    } catch {
      showToast('Unable to stream recording.', 'error');
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-[720px] mx-auto px-4 py-20 text-center space-y-4">
        <Headphones className="w-10 h-10 text-[#1E3A8A] dark:text-blue-400 mx-auto" />
        <h1 className="font-display text-2xl font-bold">Sign in to open Kartx Help Center</h1>
        <p className="text-sm text-gray-600 dark:text-slate-400">
          Submit support tickets, start a recorded voice call with support, and replay past calls.
        </p>
        <button
          type="button"
          onClick={() => navigate('/login')}
          className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1100px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      <div>
        <Breadcrumbs items={[{ label: 'Help Center' }]} onNavigate={navigate} />
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1F2937] dark:text-white">
          Kartx Help Center
        </h1>
        <p className="mt-1.5 text-sm text-gray-600 dark:text-slate-400">
          Send a support ticket for instant admin alerts, or place a recorded support call right from your browser.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        {/* Send Support Ticket Form */}
        <section className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Ticket className="w-5 h-5 text-[#1E3A8A] dark:text-blue-400" />
            <h2 className="font-display text-xl font-bold">Send a Message</h2>
          </div>
          <form onSubmit={handleSubmitTicket} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                Subject
              </label>
              <input
                required
                minLength={2}
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Delivery update for my recent order"
                className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-600 dark:text-slate-300">
                Message
              </label>
              <textarea
                required
                minLength={5}
                maxLength={2000}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Tell us how we can help you today..."
                className="w-full px-3.5 py-2.5 text-sm bg-gray-50 dark:bg-slate-800 border border-gray-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Sending Ticket…' : 'Submit Ticket'}</span>
            </button>
          </form>
        </section>

        {/* Call Support with Automatic MediaRecorder Recording */}
        <section className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5">
            <Phone className="w-5 h-5 text-[#F97316]" />
            <h2 className="font-display text-xl font-bold">Call Support</h2>
          </div>
          <p className="text-sm text-gray-600 dark:text-slate-400 leading-relaxed">
            Record a voice support request directly in your browser. When you hang up, the audio is
            saved automatically so you and our support team can review it anytime.
          </p>

          <div className="rounded-2xl bg-gray-50 dark:bg-slate-800/70 border border-gray-200 dark:border-slate-700 p-6 flex flex-col items-center text-center gap-4">
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center transition-colors ${
                inCall
                  ? 'bg-red-500 text-white shadow-lg shadow-red-500/30'
                  : 'bg-[#1E3A8A] text-white'
              }`}
            >
              {inCall ? (
                <motion.span
                  animate={{ scale: [1, 1.15, 1] }}
                  transition={{ duration: 1.2, repeat: Infinity }}
                >
                  <Mic className="w-7 h-7" />
                </motion.span>
              ) : (
                <Headphones className="w-7 h-7" />
              )}
            </div>

            <div className="space-y-1">
              <p className="font-mono text-2xl font-bold tabular-nums">
                {formatTimer(callSeconds)}
              </p>
              <p className="text-xs text-gray-500 dark:text-slate-400">
                {callStatus ?? 'Ready to connect · Auto-recording enabled'}
              </p>
            </div>

            {micDenied && (
              <p className="text-xs text-red-600 dark:text-red-400">
                Allow microphone access in your browser bar to record a voice call.
              </p>
            )}

            {inCall ? (
              <button
                type="button"
                onClick={endCall}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg cursor-pointer"
              >
                <PhoneOff className="w-4 h-4" />
                <span>End &amp; Save Recording</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={uploadingAudio}
                onClick={startCall}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#F97316] hover:bg-[#EA580C] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {uploadingAudio ? <Square className="w-4 h-4" /> : <Phone className="w-4 h-4" />}
                <span>{uploadingAudio ? 'Saving Recording…' : 'Start Support Call'}</span>
              </button>
            )}
          </div>
        </section>
      </div>

      {/* History: Tickets & Call Recordings */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 border-t border-gray-200 dark:border-slate-800 pt-10">
        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold">My Support Tickets ({tickets.length})</h2>
          {loading ? (
            <div className="h-24 rounded-2xl skeleton-shimmer" />
          ) : tickets.length === 0 ? (
            <p className="text-sm text-gray-500">No tickets submitted yet.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <p className="font-display text-sm font-semibold">
                      #{t.id} · {t.subject}
                    </p>
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#16A34A]">
                      {t.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-slate-300">{t.message}</p>
                  <p className="text-xs text-gray-400 tabular-nums">
                    {formatDateTime(t.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold">
            My Call Recordings ({recordings.length})
          </h2>
          {loading ? (
            <div className="h-24 rounded-2xl skeleton-shimmer" />
          ) : recordings.length === 0 ? (
            <p className="text-sm text-gray-500">No recorded calls yet.</p>
          ) : (
            <div className="space-y-3">
              {recordings.map((r) => (
                <div
                  key={r.id}
                  className="bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-800 rounded-2xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <span className="font-display font-semibold">
                      Recording #{r.id} ({formatTimer(r.duration)})
                    </span>
                    <span className="text-xs text-gray-400 tabular-nums">
                      {formatDateTime(r.createdAt)}
                    </span>
                  </div>
                  {audioUrls[r.id] ? (
                    <audio controls src={audioUrls[r.id]} className="w-full h-9" />
                  ) : (
                    <button
                      type="button"
                      onClick={() => loadAudioPlayback(r)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E3A8A] dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Load &amp; Play Recording</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
