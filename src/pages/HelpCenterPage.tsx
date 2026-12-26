import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Bot, Headphones, Phone, Play, Send, Sparkles, Ticket } from 'lucide-react';
import { Breadcrumbs } from '../components/Breadcrumbs.tsx';
import { SupportCallModal } from '../components/SupportCallModal.tsx';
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

  const [callModalOpen, setCallModalOpen] = useState(false);

  // Authenticated audio blob URLs keyed by recording ID
  const [audioUrls, setAudioUrls] = useState<Record<number, string>>({});
  const audioUrlsRef = useRef<Record<number, string>>({});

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

  useEffect(() => {
    return () => {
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

  const handleOpenCall = () => {
    if (!firebaseUser) {
      showToast('Please sign in before starting a support call.', 'info');
      navigate('/login');
      return;
    }
    setCallModalOpen(true);
  };

  const handleCallSaved = useCallback((ticket: HelpTicket, recording: CallRecording) => {
    setTickets((prev) => [ticket, ...prev]);
    setRecordings((prev) => [recording, ...prev]);
  }, []);

  const loadAudioPlayback = async (rec: CallRecording) => {
    if (audioUrls[rec.id]) return;
    // Public HTTPS Supabase Storage URL can play directly
    if (rec.recordingUrl.startsWith('https://')) {
      setAudioUrls((prev) => ({ ...prev, [rec.id]: rec.recordingUrl }));
      return;
    }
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
          Submit support tickets, start an automated recorded call with instant replies, and replay past calls.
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
          Start an AI-powered support voice call with spoken Gemini replies and auto-recording, or send a support ticket anytime.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        {/* Send Support Ticket Form */}
        <section className="kartx-card p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#1E3A8A] to-indigo-600 text-white flex items-center justify-center shadow-sm">
              <Ticket className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
                Send Message
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                Direct ticket alerts sent straight to Kartx operations
              </p>
            </div>
          </div>
          <form onSubmit={handleSubmitTicket} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">
                Subject
              </label>
              <input
                required
                minLength={2}
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Delivery update for my recent order"
                className="kartx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[#6B7280] dark:text-[#94A3B8]">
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
                className="kartx-input w-full px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="kartx-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Sending Ticket…' : 'Submit Ticket'}</span>
            </button>
          </form>
        </section>

        {/* Fully Automatic AI Voice Call Support Card */}
        <section className="kartx-card p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F97316] to-amber-500 text-white flex items-center justify-center shadow-sm">
              <Phone className="w-5 h-5" />
            </span>
            <div>
              <h2 className="font-display text-xl font-extrabold tracking-tight text-[#1F2937] dark:text-[#F1F5F9]">
                AI Voice Call Support
              </h2>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8]">
                Live speech recognition, AI voice replies &amp; auto-ticket creation
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#1E3A8A]/[0.06] via-transparent to-[#F97316]/[0.06] dark:from-[#1E3A8A]/25 dark:to-[#F97316]/10 border border-[#E5E7EB] dark:border-[#334155] p-6 flex flex-col items-center text-center gap-4">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[#1E3A8A] to-indigo-600 text-white flex items-center justify-center shadow-lg shadow-[#1E3A8A]/25">
              <Headphones className="w-7 h-7" />
            </div>

            <div className="space-y-1.5 max-w-sm">
              <p className="font-display font-bold text-[#1F2937] dark:text-[#F1F5F9]">
                Instant AI Voice Helpline
              </p>
              <p className="text-xs text-[#6B7280] dark:text-[#94A3B8] leading-relaxed">
                Speak or type in English or Hindi/Hinglish for order tracking, refunds, Razorpay/UPI
                payments, delivery times, and cancellations — our AI agent replies aloud with voice
                and saves your recording &amp; support ticket automatically.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2 text-[11px] font-semibold text-[#1E3A8A] dark:text-[#0EA5E9]">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-[#334155]">
                <Bot className="w-3.5 h-3.5" /> Spoken AI Voice Reply
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-[#E5E7EB] dark:border-[#334155]">
                <Sparkles className="w-3.5 h-3.5" /> Auto-Ticket + Recording
              </span>
            </div>

            <button
              type="button"
              onClick={handleOpenCall}
              className="kartx-btn-accent inline-flex items-center gap-2 px-7 py-3 text-sm font-bold shadow-lg shadow-orange-500/25"
            >
              <Phone className="w-4 h-4" />
              <span>Call Support</span>
            </button>
          </div>
        </section>
      </div>

      {/* History: My Tickets & My Calls */}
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
                    <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/50 dark:text-emerald-300 shrink-0">
                      {t.status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 dark:text-slate-300 whitespace-pre-line line-clamp-4">
                    {t.message}
                  </p>
                  <p className="text-xs text-gray-400 tabular-nums">
                    {formatDateTime(t.createdAt)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-xl font-bold">My Calls ({recordings.length})</h2>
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
                  <div className="flex items-start justify-between gap-3 text-sm">
                    <div className="space-y-0.5">
                      <span className="font-display font-semibold block">
                        Call #{r.id} · {formatTimer(r.duration)}
                        {r.ticketId ? ` · Ticket #${r.ticketId}` : ''}
                      </span>
                      {r.transcriptKeywords && (
                        <span className="inline-block text-[11px] font-semibold text-[#1E3A8A] dark:text-[#0EA5E9]">
                          Issue: {r.transcriptKeywords}
                        </span>
                      )}
                    </div>
                    <span className="text-xs text-gray-400 tabular-nums shrink-0">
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

      <SupportCallModal
        open={callModalOpen}
        onClose={() => setCallModalOpen(false)}
        onCallSaved={handleCallSaved}
      />
    </div>
  );
}
