import { useId } from 'react';

interface SJLogoMarkProps {
  className?: string;
}

/**
 * Sleek glowing neon red & gold "SJ" cinema play-button SVG emblem.
 */
export function SJLogoMark({ className = 'h-9 w-9' }: SJLogoMarkProps) {
  const uid = useId().replace(/:/g, '');
  const bgId = `sj-bg-${uid}`;
  const goldId = `sj-gold-${uid}`;
  const redId = `sj-red-${uid}`;
  const glowId = `sj-glow-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 120"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={bgId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1f2129" />
          <stop offset="55%" stopColor="#0e0f14" />
          <stop offset="100%" stopColor="#070709" />
        </linearGradient>
        <linearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fff2b0" />
          <stop offset="38%" stopColor="#f0b929" />
          <stop offset="72%" stopColor="#d9960c" />
          <stop offset="100%" stopColor="#8a5605" />
        </linearGradient>
        <linearGradient id={redId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#ff5560" />
          <stop offset="50%" stopColor="#e50914" />
          <stop offset="100%" stopColor="#940008" />
        </linearGradient>
        <filter id={glowId} x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="2.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Dark metallic cinema squircle */}
      <rect
        x="3"
        y="3"
        width="114"
        height="114"
        rx="26"
        fill={`url(#${bgId})`}
        stroke={`url(#${goldId})`}
        strokeWidth="2.5"
        strokeOpacity="0.65"
      />

      {/* Glowing play-button frame */}
      <polygon
        points="34,24 96,60 34,96"
        fill="#160608"
        fillOpacity="0.92"
        stroke={`url(#${goldId})`}
        strokeWidth="4.2"
        strokeLinejoin="round"
      />
      <polygon
        points="39,31 87,60 39,89"
        fill="none"
        stroke={`url(#${redId})`}
        strokeWidth="3"
        strokeLinejoin="round"
        filter={`url(#${glowId})`}
      />

      {/* Bold neon red & gold SJ monogram */}
      <text
        x="28"
        y="74"
        fontFamily="Arial Black, Impact, system-ui, sans-serif"
        fontSize="41"
        fontWeight="900"
        fill={`url(#${redId})`}
        stroke={`url(#${goldId})`}
        strokeWidth="2.4"
        paintOrder="stroke fill"
        letterSpacing="-2.5"
        filter={`url(#${glowId})`}
      >
        SJ
      </text>

      {/* Gold gleam spark */}
      <circle cx="94" cy="34" r="3" fill="#fff4be" filter={`url(#${glowId})`} />
    </svg>
  );
}
