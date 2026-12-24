const FLOATING_ORBS = [
  {
    className:
      'top-[-10%] left-[-8%] w-[44vw] max-w-[620px] aspect-square bg-[#1E3A8A]/[0.12] dark:bg-[#1E3A8A]/[0.34] kartx-orb-a',
  },
  {
    className:
      'top-[18%] right-[-10%] w-[38vw] max-w-[540px] aspect-square bg-[#F97316]/[0.10] dark:bg-[#F97316]/[0.18] kartx-orb-b',
  },
  {
    className:
      'bottom-[-12%] left-[18%] w-[42vw] max-w-[580px] aspect-square bg-[#0EA5E9]/[0.11] dark:bg-[#0EA5E9]/[0.20] kartx-orb-c',
  },
  {
    className:
      'bottom-[10%] right-[12%] w-[28vw] max-w-[380px] aspect-square bg-indigo-500/[0.09] dark:bg-indigo-500/[0.22] kartx-orb-a',
  },
];

const PARTICLES = [
  { left: '6%', size: 6, delay: '0s', duration: '18s', color: 'bg-[#1E3A8A]/25 dark:bg-[#0EA5E9]/45' },
  { left: '15%', size: 10, delay: '-4s', duration: '24s', color: 'bg-[#F97316]/25 dark:bg-[#F97316]/40' },
  { left: '26%', size: 5, delay: '-11s', duration: '20s', color: 'bg-[#0EA5E9]/30 dark:bg-blue-400/45' },
  { left: '38%', size: 8, delay: '-7s', duration: '26s', color: 'bg-indigo-500/20 dark:bg-indigo-400/35' },
  { left: '49%', size: 6, delay: '-14s', duration: '22s', color: 'bg-[#F97316]/20 dark:bg-[#F97316]/35' },
  { left: '61%', size: 9, delay: '-2s', duration: '25s', color: 'bg-[#1E3A8A]/20 dark:bg-[#0EA5E9]/40' },
  { left: '72%', size: 5, delay: '-9s', duration: '19s', color: 'bg-[#0EA5E9]/25 dark:bg-sky-300/40' },
  { left: '84%', size: 11, delay: '-16s', duration: '27s', color: 'bg-[#F97316]/20 dark:bg-amber-400/30' },
  { left: '93%', size: 6, delay: '-5s', duration: '21s', color: 'bg-indigo-500/25 dark:bg-indigo-300/35' },
];

export function AmbientBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#F9FAFB] dark:bg-[#0F172A] transition-colors duration-300"
    >
      {/* Slowly shifting base wash */}
      <div className="absolute inset-0 kartx-mesh-wash" />

      {/* Drifting aurora gradient orbs */}
      {FLOATING_ORBS.map((orb, idx) => (
        <div
          key={idx}
          className={`absolute rounded-full blur-[90px] sm:blur-[110px] will-change-transform ${orb.className}`}
        />
      ))}

      {/* Subtle animated dot grid */}
      <div className="absolute inset-0 kartx-dot-grid opacity-[0.45] dark:opacity-[0.35]" />

      {/* Gentle sweeping light sheen */}
      <div className="absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/35 dark:via-[#0EA5E9]/[0.06] to-transparent skew-x-[-20deg] kartx-sheen-sweep" />

      {/* Rising geometric micro-particles */}
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className={`absolute bottom-[-24px] rounded-full kartx-particle ${p.color}`}
          style={{
            left: p.left,
            width: `${p.size}px`,
            height: `${p.size}px`,
            animationDelay: p.delay,
            animationDuration: p.duration,
          }}
        />
      ))}

      {/* Soft geometric drifting rings */}
      <div className="absolute top-[22%] left-[12%] w-28 h-28 rounded-full border border-[#1E3A8A]/[0.10] dark:border-[#0EA5E9]/[0.16] kartx-ring-drift" />
      <div className="absolute bottom-[24%] right-[10%] w-40 h-40 rounded-full border border-[#F97316]/[0.12] dark:border-[#F97316]/[0.18] kartx-ring-drift-rev" />
    </div>
  );
}
