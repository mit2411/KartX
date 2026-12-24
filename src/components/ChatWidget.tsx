import { useState, type FormEvent } from 'react';
import { MessageSquare, Send, X } from 'lucide-react';

interface ChatMessage {
  id: number;
  sender: 'bot' | 'user';
  text: string;
  link?: { label: string; path: string };
}

function getReply(input: string): { text: string; link?: { label: string; path: string } } {
  const q = input.toLowerCase();
  if (q.includes('track') || q.includes('where') || q.includes('delivery') || q.includes('courier')) {
    return {
      text: 'You can watch your courier move live on the OpenStreetMap tracking page using your Order Tracking ID (e.g. KRT-XXXXXXXX).',
      link: { label: 'Open My Orders', path: '/orders' },
    };
  }
  if (q.includes('coupon') || q.includes('discount') || q.includes('offer') || q.includes('code')) {
    return {
      text: 'Try KARTX10 (10% off above ₹1,500) or WELCOME20 (20% off above ₹2,500) in your Bag.',
      link: { label: 'View All Coupons', path: '/coupons' },
    };
  }
  if (q.includes('pay') || q.includes('razorpay') || q.includes('upi') || q.includes('card')) {
    return {
      text: 'Kartx processes INR payments via Razorpay with server-side HMAC-SHA256 signature verification. Orders are confirmed immediately after verification.',
      link: { label: 'Go to Checkout', path: '/checkout' },
    };
  }
  if (q.includes('return') || q.includes('refund') || q.includes('warranty')) {
    return {
      text: 'All hardware carries a 1-year warranty and 14-day hassle-free returns for unused items in original packaging.',
      link: { label: 'Read FAQ', path: '/faq' },
    };
  }
  if (q.includes('point') || q.includes('loyalty') || q.includes('refer')) {
    return {
      text: 'You get 100 points on signup, earn 2 points per ₹100 spent, and get 150 bonus points per referral. Redeem up to 25% of your subtotal at checkout.',
      link: { label: 'View Rewards', path: '/profile' },
    };
  }
  if (q.includes('invoice') || q.includes('bill') || q.includes('pdf')) {
    return {
      text: 'Open My Orders to download a PDF tax invoice for any paid order.',
      link: { label: 'My Orders', path: '/orders' },
    };
  }
  if (q.includes('contact') || q.includes('help') || q.includes('support')) {
    return {
      text: 'Visit our Help Center to send a support ticket or place a recorded support call.',
      link: { label: 'Open Help Center', path: '/help-center' },
    };
  }
  return {
    text: 'I can help with order tracking, active coupons, Razorpay payments, returns, loyalty points, or PDF invoices. What would you like to know?',
  };
}

export function ChatWidget({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 1,
      sender: 'bot',
      text: 'Hi! Ask me about tracking an order, coupons, payments, returns, or loyalty points.',
    },
  ]);

  const send = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const reply = getReply(clean);
    setMessages((prev) => [
      ...prev,
      { id: Date.now(), sender: 'user', text: clean },
      { id: Date.now() + 1, sender: 'bot', text: reply.text, link: reply.link },
    ]);
    setInput('');
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    send(input);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {open && (
        <div className="mb-3 w-[320px] sm:w-[340px] h-[420px] bg-white dark:bg-slate-900 border border-gray-200 dark:border-slate-700 rounded-2xl shadow-xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 bg-[#1E3A8A] text-white flex items-center justify-between">
            <div>
              <p className="font-display text-sm font-semibold">Kartx Help</p>
              <p className="text-[11px] text-blue-100">Quick answers for orders &amp; offers</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close help chat"
              className="p-1 text-blue-100 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-sm">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[88%] rounded-xl px-3.5 py-2.5 ${
                  m.sender === 'user'
                    ? 'ml-auto bg-[#1E3A8A] text-white'
                    : 'bg-gray-100 dark:bg-slate-800 text-[#1F2937] dark:text-slate-100'
                }`}
              >
                <p className="leading-snug">{m.text}</p>
                {m.link && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate(m.link!.path);
                      setOpen(false);
                    }}
                    className="mt-1.5 text-xs font-semibold text-[#F97316] hover:underline cursor-pointer"
                  >
                    {m.link.label} →
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="px-3 pb-2 flex gap-1.5 overflow-x-auto">
            {['Track order', 'Coupons', 'Returns', 'Points'].map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => send(chip)}
                className="px-2.5 py-1 text-[11px] font-medium border border-gray-200 dark:border-slate-700 rounded-md text-gray-600 dark:text-slate-300 hover:border-[#1E3A8A] whitespace-nowrap shrink-0 cursor-pointer"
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
              placeholder="Ask a question..."
              className="flex-1 px-3 py-2 text-xs bg-gray-50 dark:bg-slate-800 border border-gray-200 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#1E3A8A]"
            />
            <button
              type="submit"
              aria-label="Send message"
              className="p-2 bg-[#1E3A8A] text-white rounded-lg hover:bg-[#1E40AF] cursor-pointer"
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
        className="ml-auto flex items-center gap-2 px-4 py-3 rounded-full bg-[#1E3A8A] text-white shadow-lg hover:bg-[#1E40AF] transition-colors cursor-pointer"
      >
        {open ? <X className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
        <span className="text-sm font-medium">{open ? 'Close' : 'Help'}</span>
      </button>
    </div>
  );
}
