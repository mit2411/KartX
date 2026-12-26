import { useState } from 'react';
import { Package } from 'lucide-react';
import { resolveAssetUrl } from '../lib/format.ts';

interface ProductMediaProps {
  imageUrl: string;
  alt: string;
  className?: string;
}

function StudioVectorIllustration({ kind }: { kind: string }) {
  if (kind === 'laptop-stand') {
    return (
      <svg viewBox="0 0 400 300" className="w-full h-full" role="img" aria-label="Laptop stand">
        <defs>
          <linearGradient id="ls-bg" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#EFF1F3" />
            <stop offset="100%" stopColor="#E4E7EB" />
          </linearGradient>
          <linearGradient id="ls-metal" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#C9CED5" />
            <stop offset="100%" stopColor="#6D7480" />
          </linearGradient>
        </defs>
        <rect width="400" height="300" fill="url(#ls-bg)" />
        <ellipse cx="205" cy="224" rx="112" ry="14" fill="#1E3A8A" opacity="0.08" />
        <path d="M108 214 L268 214 L298 200 L140 200 Z" fill="#8B929E" />
        <path d="M108 214 L268 214 L268 220 L108 220 Z" fill="#636A76" />
        <path d="M148 202 C164 166 196 146 232 132 L252 140 C216 154 188 174 176 204 Z" fill="url(#ls-metal)" />
        <path d="M116 118 L244 82 L292 110 L164 148 Z" fill="#D4D8DF" />
        <path d="M116 118 L164 148 L164 155 L116 125 Z" fill="#7E8592" />
        <path d="M164 148 L292 110 L292 117 L164 155 Z" fill="#5D6470" />
      </svg>
    );
  }
  if (kind === 'task-light') {
    return (
      <svg viewBox="0 0 400 300" className="w-full h-full" role="img" aria-label="Ambient table light">
        <rect width="400" height="300" fill="#EFF1F3" />
        <circle cx="200" cy="126" r="96" fill="#FDE68A" opacity="0.32" />
        <ellipse cx="200" cy="236" rx="70" ry="12" fill="#111315" opacity="0.1" />
        <path d="M150 176 L250 176 L258 232 C258 239 142 239 142 232 Z" fill="#8C929C" />
        <rect x="164" y="168" width="72" height="10" rx="2" fill="#1E3A8A" />
        <circle cx="200" cy="122" r="54" fill="#FFFFFF" />
      </svg>
    );
  }
  if (kind === 'charger') {
    return (
      <svg viewBox="0 0 400 300" className="w-full h-full" role="img" aria-label="100W GaN Charger">
        <rect width="400" height="300" fill="#EFF1F3" />
        <ellipse cx="200" cy="228" rx="84" ry="13" fill="#1E3A8A" opacity="0.1" />
        <rect x="132" y="92" width="136" height="126" rx="18" fill="#1E293B" />
        <rect x="148" y="106" width="104" height="98" rx="12" fill="#334155" />
        <rect x="184" y="132" width="32" height="10" rx="5" fill="#0F172A" />
        <rect x="184" y="152" width="32" height="10" rx="5" fill="#0F172A" />
        <rect x="188" y="172" width="24" height="12" rx="3" fill="#F97316" />
        <circle cx="236" cy="118" r="3.5" fill="#16A34A" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 400 300" className="w-full h-full" role="img" aria-label="Insulated tumbler">
      <rect width="400" height="300" fill="#EFF1F3" />
      <ellipse cx="200" cy="240" rx="56" ry="11" fill="#111315" opacity="0.12" />
      <path d="M156 96 L244 96 L236 232 C236 240 164 240 164 232 Z" fill="#1E3A8A" />
      <rect x="155" y="88" width="90" height="10" rx="1.5" fill="#CBD5E1" />
      <path d="M156 88 L156 76 C156 68 244 68 244 76 L244 88 Z" fill="#1F2937" />
    </svg>
  );
}

export function ProductMedia({ imageUrl, alt, className = '' }: ProductMediaProps) {
  const [failed, setFailed] = useState(false);

  if (imageUrl.startsWith('svg:')) {
    return (
      <div className={`w-full h-full bg-[#EFF1F3] dark:bg-slate-800 overflow-hidden ${className}`}>
        <StudioVectorIllustration kind={imageUrl.slice(4)} />
      </div>
    );
  }

  if (failed || !imageUrl) {
    return (
      <div
        className={`w-full h-full bg-[#EFF1F3] dark:bg-slate-800 flex flex-col items-center justify-center gap-2 text-gray-500 p-4 ${className}`}
      >
        <Package className="w-7 h-7 stroke-[1.5]" />
        <span className="text-xs text-center font-medium">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={resolveAssetUrl(imageUrl)}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`w-full h-full object-cover ${className}`}
    />
  );
}
