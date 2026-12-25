import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, MessageSquare, RotateCcw, Send, Sparkles, X } from 'lucide-react';
import { buildSmartCatalogReply } from '../lib/smart-chat.ts';

interface ChatMessage {
  id: number;
  sender: 'bot' | 'user';
  text: string;
  link?: { label: string; path: string };
  source?: 'gemini' | 'smart-assistant';
}

const INITIAL_MESSAGE: ChatMessage = {
  id: 1,
  sender: 'bot',
  text: 'Namaste! Main Kartx AI Help Assistant hoon. Product recommendations (10,000+ items), delivery/GST fees, order tracking, coupons, reselling marketplace, ya nearest branch — kuch bhi pucho!',
};

const QUICK_PROMPTS = [
  'Best headphones under ₹2,000',
  'Track my order',
  'How does reselling work?',
  'Active coupons',
  'Nearest branch',
];

export function ChatWidget({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_MESSAGE]);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, open]);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || loading) return;

    const history = messages
      .slice(-8)
      .map((m) => ({
        role: m.sender === 'user' ? ('user' as const) : ('assistant' as const),
        text: m.text,
      }));

    setMessages((prev) => [...prev, { id: Date.now(), sender: 'user', text: clean }]);
    setInput('');
    setLoading(true);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: clean, history }),
      });

      const raw = await res.text();
      let data: {
        reply?: string;
        link?: { label: string; path: string };
        source?: 'gemini' | 'smart-assistant';
      } = {};
      try {
        data = raw ? JSON.parse(raw) : {};
      } catch {
        data = {};
      }

      if (res.ok && data.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            sender: 'bot',
            text: data.reply!,
            link: data.link,
            source: data.source,
          },
        ]);
        return;
      }

      // Guaranteed local fallback when upstream API is unavailable
      const fallback = buildSmartCatalogReply(clean);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'bot',
          text: fallback.reply,
          link: fallback.link,
          source: 'smart-assistant',
        },
      ]);
    } catch {
      const fallback = buildSmartCatalogReply(clean);
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now() + 1,
          sender: 'bot',
          text: fallback.reply,
          link: fallback.link,
          source: 'smart-assistant',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const resetChat = () => {
    setMessages([INITIAL_MESSAGE]);
    setInput('');
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open && (
        <div className="mb-3 w-[330px] sm:w-[368px] h-[470px] bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-[#1E3A8A] to-indigo-700 text-white flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[#F97316]" />
              </span>
              <div>
                <p className="font-display text-sm font-bold leading-tight">Kartx AI Help</p>
                <p className="text-[11px] text-blue-100">Live smart support · EN / HI / Hinglish</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetChat}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close help chat"
                className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 overflow-y-auto p-3.5 space-y-3 text-sm">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 whitespace-pre-wrap ${
                  m.sender === 'user'
                    ? 'ml-auto bg-[#1E3A8A] text-white rounded-br-sm'
                    : 'bg-gray-100 dark:bg-slate-800 text-[#1F2937] dark:text-slate-100 rounded-bl-sm'
                }`}
              >
                <p className="leading-relaxed text-[13px]">{m.text}</p>
                {m.link && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(m.link!.path);
                      setOpen(false);
                    }}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#F97316] hover:underline cursor-pointer"
                  >
                    {m.link.label} →
                  </button>
                )}
                {m.source && m.sender === 'bot' && (
                  <p className="mt-1 text-[10px] text-gray-400 dark:text-slate-500">
                    {m.source === 'gemini' ? 'Gemini AI' : 'Smart Catalog Assistant'}
                  </p>
                )}
              </div>
            ))}
            {loading && (
              <div className="max-w-[70%] rounded-2xl rounded-bl-sm px-3.5 py-2.5 bg-gray-100 dark:bg-slate-800 text-gray-600 dark:text-slate-300 inline-flex items-center gap-2 text-xs">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F97316]" />
                <span>Thinking...</span>
              </div>
            )}
          </div>

          <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto no-scrollbar">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={loading}
                onClick={() => void send(chip)}
                className="px-2.5 py-1 text-[11px] font-medium border border-gray-200 dark:border-slate-700 rounded-lg text-gray-600 dark:text-slate-300 hover:border-[#F97316] hover:text-[#F97316] whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {chip}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="p-3 border-t border-gray-200 dark:border-slate-800 flex gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={loading}
              placeholder="Ask in English, Hindi, or Hinglish..."
              className="flex-1 px-3 py-2 text-xs bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="px-3 py-2 bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Close help chat' : 'Open help chat'}
        className="ml-auto flex items-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-[#1E3A8A] to-indigo-700 text-white shadow-lg hover:shadow-xl transition-all cursor-pointer"
      >
        {open ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
        <span className="text-sm font-semibold">{open ? 'Close' : 'AI Help'}</span>
      </button>
    </div>
  );
}
