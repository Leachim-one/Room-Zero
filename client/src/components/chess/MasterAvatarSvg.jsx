import React, { useId } from 'react';

const PORTRAIT_RECIPES = {
  carlsen: {
    bgTop: '#0ea5e9',
    bgBottom: '#0f172a',
    skin: '#f4cbb2',
    skinShadow: '#dfa98c',
    hair: '#6b4e35',
    hairStyle: 'wavy_side',
    suit: '#1e293b',
    shirt: '#f8fafc',
    tie: '#38bdf8',
    glasses: false,
    facialHair: 'stubble',
    brow: 'focused',
    smile: 'confident',
    emblem: '♔',
  },
  nakamura: {
    bgTop: '#f59e0b',
    bgBottom: '#1e1b4b',
    skin: '#f1c29b',
    skinShadow: '#d99e73',
    hair: '#1f2937',
    hairStyle: 'short_fade',
    suit: '#111827',
    shirt: '#fef3c7',
    tie: '#f59e0b',
    glasses: false,
    facialHair: 'goatee',
    brow: 'raised',
    smile: 'smirk',
    emblem: '⚡',
  },
  caruana: {
    bgTop: '#6366f1',
    bgBottom: '#0f172a',
    skin: '#eec2a7',
    skinShadow: '#d49d7e',
    hair: '#292524',
    hairStyle: 'neat_part',
    suit: '#1e293b',
    shirt: '#ffffff',
    tie: '#6366f1',
    glasses: 'rect',
    facialHair: 'none',
    brow: 'focused',
    smile: 'slight',
    emblem: '♖',
  },
  kasparov: {
    bgTop: '#ef4444',
    bgBottom: '#18181b',
    skin: '#ecc0a6',
    skinShadow: '#cf9b7c',
    hair: '#52525b',
    hairStyle: 'swept_high',
    suit: '#27272a',
    shirt: '#f4f4f5',
    tie: '#dc2626',
    glasses: false,
    facialHair: 'none',
    brow: 'intense',
    smile: 'slight',
    emblem: '🔥',
  },
  fischer: {
    bgTop: '#0284c7',
    bgBottom: '#1e293b',
    skin: '#f2c8af',
    skinShadow: '#d7a587',
    hair: '#5c4033',
    hairStyle: 'retro_part',
    suit: '#334155',
    shirt: '#f8fafc',
    tie: '#0f172a',
    glasses: false,
    facialHair: 'none',
    brow: 'focused',
    smile: 'slight',
    emblem: '♗',
  },
  gukesh: {
    bgTop: '#10b981',
    bgBottom: '#064e3b',
    skin: '#c6865c',
    skinShadow: '#a66840',
    hair: '#171717',
    hairStyle: 'textured_crop',
    suit: '#1e293b',
    shirt: '#ecfdf5',
    tie: '#10b981',
    glasses: false,
    facialHair: 'beard',
    brow: 'calm',
    smile: 'confident',
    emblem: '♛',
  },
  abdusattorov: {
    bgTop: '#8b5cf6',
    bgBottom: '#1e1b4b',
    skin: '#e8b896',
    skinShadow: '#ca9470',
    hair: '#18181b',
    hairStyle: 'neat_short',
    suit: '#1f2937',
    shirt: '#f5f3ff',
    tie: '#8b5cf6',
    glasses: false,
    facialHair: 'none',
    brow: 'focused',
    smile: 'confident',
    emblem: '♘',
  },
  firouzja: {
    bgTop: '#ec4899',
    bgBottom: '#31102f',
    skin: '#eabca0',
    skinShadow: '#ce9979',
    hair: '#1c1917',
    hairStyle: 'voluminous_sweep',
    suit: '#18181b',
    shirt: '#fdf2f8',
    tie: '#ec4899',
    glasses: false,
    facialHair: 'none',
    brow: 'raised',
    smile: 'smirk',
    emblem: '✦',
  },
  nepomniachtchi: {
    bgTop: '#f97316',
    bgBottom: '#271710',
    skin: '#f0c4a8',
    skinShadow: '#d6a080',
    hair: '#443227',
    hairStyle: 'wavy_crown',
    suit: '#1f2937',
    shirt: '#fff7ed',
    tie: '#ea580c',
    glasses: false,
    facialHair: 'goatee',
    brow: 'intense',
    smile: 'slight',
    emblem: '⚔',
  },
  anand: {
    bgTop: '#14b8a6',
    bgBottom: '#0f292e',
    skin: '#bf8057',
    skinShadow: '#9e623c',
    hair: '#262626',
    hairStyle: 'neat_part',
    suit: '#1e293b',
    shirt: '#f0fdfa',
    tie: '#0d9488',
    glasses: 'round',
    facialHair: 'none',
    brow: 'calm',
    smile: 'warm',
    emblem: '♞',
  },
  praggnanandhaa: {
    bgTop: '#22c55e',
    bgBottom: '#0b2919',
    skin: '#be7d54',
    skinShadow: '#9d603a',
    hair: '#171717',
    hairStyle: 'neat_short',
    suit: '#1e293b',
    shirt: '#f0fdf4',
    tie: '#16a34a',
    glasses: 'rect',
    facialHair: 'none',
    brow: 'calm',
    smile: 'warm',
    emblem: '◎',
  },
  polgar: {
    bgTop: '#f43f5e',
    bgBottom: '#2b0d18',
    skin: '#f5cbb4',
    skinShadow: '#dca68c',
    hair: '#4a2c20',
    hairStyle: 'layered_bob',
    suit: '#312e81',
    shirt: '#fff1f2',
    tie: '#f43f5e',
    glasses: false,
    facialHair: 'none',
    brow: 'focused',
    smile: 'warm',
    emblem: '♕',
  },
  ding: {
    bgTop: '#64748b',
    bgBottom: '#0f172a',
    skin: '#efc7a4',
    skinShadow: '#d3a57f',
    hair: '#1f2937',
    hairStyle: 'neat_short',
    suit: '#1e293b',
    shirt: '#f8fafc',
    tie: '#475569',
    glasses: 'rect',
    facialHair: 'none',
    brow: 'calm',
    smile: 'slight',
    emblem: '♜',
  },
  capablanca: {
    bgTop: '#d97706',
    bgBottom: '#291a08',
    skin: '#e7b999',
    skinShadow: '#c99674',
    hair: '#292524',
    hairStyle: 'vintage_slick',
    suit: '#1c1917',
    shirt: '#fffbeb',
    tie: 'bowtie',
    glasses: false,
    facialHair: 'none',
    brow: 'calm',
    smile: 'confident',
    emblem: '⚖',
  },
  tal: {
    bgTop: '#a855f7',
    bgBottom: '#1f0d33',
    skin: '#efd1be',
    skinShadow: '#d2ab94',
    hair: '#292524',
    hairStyle: 'wild_curls',
    suit: '#18181b',
    shirt: '#faf5ff',
    tie: '#9333ea',
    glasses: false,
    facialHair: 'none',
    brow: 'intense',
    smile: 'smirk',
    emblem: '✦',
  },
};

function renderHairBack(style, color) {
  if (style === 'layered_bob') {
    return (
      <path
        d="M32 52 C28 70 30 92 38 98 L82 98 C90 92 92 70 88 52 C86 30 74 22 60 22 C46 22 34 30 32 52 Z"
        fill={color}
      />
    );
  }
  if (style === 'wild_curls') {
    return (
      <path
        d="M30 56 C24 44 30 24 46 20 C56 14 70 16 78 24 C90 26 94 44 88 56 Z"
        fill={color}
      />
    );
  }
  return null;
}

function renderHairFront(style, color) {
  switch (style) {
    case 'wavy_side':
      return (
        <path
          d="M36 52 C35 32 47 22 62 22 C76 22 85 32 84 52 C81 42 74 37 64 38 C53 40 43 40 36 52 Z"
          fill={color}
        />
      );
    case 'short_fade':
      return (
        <path
          d="M38 50 C37 32 47 23 60 23 C73 23 83 32 82 50 C79 39 71 36 60 36 C49 36 41 39 38 50 Z"
          fill={color}
        />
      );
    case 'voluminous_sweep':
      return (
        <path
          d="M36 52 C33 30 46 18 64 20 C80 21 86 33 84 52 C79 38 69 32 54 36 C44 39 39 44 36 52 Z"
          fill={color}
        />
      );
    case 'swept_high':
      return (
        <path
          d="M38 49 C37 32 48 25 60 25 C72 25 83 32 82 49 C78 37 69 34 60 34 C51 34 42 37 38 49 Z"
          fill={color}
        />
      );
    case 'vintage_slick':
      return (
        <path
          d="M38 49 C38 30 49 23 61 23 C74 23 82 32 82 49 C76 35 66 32 54 34 C46 35 41 41 38 49 Z"
          fill={color}
        />
      );
    case 'wild_curls':
      return (
        <path
          d="M34 50 C33 30 45 20 60 21 C76 20 86 31 85 50 C79 38 71 34 62 37 C54 32 43 36 34 50 Z"
          fill={color}
        />
      );
    case 'layered_bob':
      return (
        <path
          d="M37 48 C40 28 50 24 61 24 C73 24 81 30 83 48 C76 36 68 33 58 35 C49 37 42 40 37 48 Z"
          fill={color}
        />
      );
    case 'textured_crop':
      return (
        <path
          d="M38 50 C37 29 48 22 60 22 C73 22 83 30 82 50 C78 37 69 34 59 35 C49 36 42 39 38 50 Z"
          fill={color}
        />
      );
    case 'wavy_crown':
      return (
        <path
          d="M37 51 C35 28 48 20 61 21 C75 21 85 31 83 51 C77 37 68 34 58 36 C49 38 42 41 37 51 Z"
          fill={color}
        />
      );
    case 'retro_part':
    case 'neat_part':
    case 'neat_short':
    default:
      return (
        <path
          d="M38 50 C38 30 49 23 61 23 C73 23 82 31 82 50 C77 37 67 34 56 36 C47 38 42 41 38 50 Z"
          fill={color}
        />
      );
  }
}

export default function MasterAvatarSvg({
  characterId = 'carlsen',
  size = 64,
  className = '',
}) {
  const uid = useId().replace(/:/g, '');
  const r = PORTRAIT_RECIPES[characterId] || PORTRAIT_RECIPES.carlsen;
  const gradId = `gm-bg-${uid}`;
  const clipId = `gm-clip-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={`${characterId} cartoon avatar`}
      data-testid={`master-avatar-${characterId}`}
      className={`shrink-0 select-none ${className}`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={r.bgTop} stopOpacity="0.92" />
          <stop offset="100%" stopColor={r.bgBottom} stopOpacity="1" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x="4" y="4" width="112" height="112" rx="24" />
        </clipPath>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* Backdrop */}
        <rect x="4" y="4" width="112" height="112" rx="24" fill={`url(#${gradId})`} />

        {/* Subtle chessboard motif */}
        <g opacity="0.12" fill="#ffffff">
          <rect x="10" y="10" width="14" height="14" rx="2" />
          <rect x="24" y="24" width="14" height="14" rx="2" />
          <rect x="96" y="10" width="14" height="14" rx="2" />
          <rect x="82" y="24" width="14" height="14" rx="2" />
        </g>

        {/* Corner emblem watermark */}
        <text
          x="98"
          y="29"
          textAnchor="middle"
          fontSize="15"
          fill="#ffffff"
          opacity="0.32"
          fontWeight="700"
        >
          {r.emblem}
        </text>

        {/* Back hair (for longer styles) */}
        {renderHairBack(r.hairStyle, r.hair)}

        {/* Shoulders / Suit */}
        <path
          d="M18 118 C20 93 38 85 60 85 C82 85 100 93 102 118 Z"
          fill={r.suit}
        />
        {/* Shirt V-neck */}
        <polygon points="48,86 72,86 60,111" fill={r.shirt} />
        {/* Lapels */}
        <polygon points="48,86 41,105 58,112" fill="#0f172a" opacity="0.28" />
        <polygon points="72,86 79,105 62,112" fill="#0f172a" opacity="0.28" />

        {/* Tie or Bowtie */}
        {r.tie === 'bowtie' ? (
          <g fill="#111827">
            <polygon points="50,89 60,93 50,97" />
            <polygon points="70,89 60,93 70,97" />
            <circle cx="60" cy="93" r="2.5" fill="#fbbf24" />
          </g>
        ) : (
          <polygon points="57.5,91 62.5,91 63.5,114 56.5,114" fill={r.tie} />
        )}

        {/* Neck */}
        <rect x="52" y="72" width="16" height="18" rx="7" fill={r.skinShadow} />

        {/* Ears */}
        <ellipse cx="38.5" cy="57" rx="3.8" ry="6" fill={r.skinShadow} />
        <ellipse cx="81.5" cy="57" rx="3.8" ry="6" fill={r.skinShadow} />

        {/* Face / Head */}
        <path
          d="M40 48 C40 31 80 31 80 48 L80 59 C80 73 70 81 60 81 C50 81 40 73 40 59 Z"
          fill={r.skin}
        />

        {/* Hair front */}
        {renderHairFront(r.hairStyle, r.hair)}

        {/* Facial Hair */}
        {r.facialHair === 'beard' && (
          <path
            d="M41 61 C42 75 51 82 60 82 C69 82 78 75 79 61 C76 68 70 72 60 72 C50 72 44 68 41 61 Z"
            fill={r.hair}
            opacity="0.88"
          />
        )}
        {r.facialHair === 'stubble' && (
          <path
            d="M42 63 C43 75 51 81 60 81 C69 81 77 75 78 63 C74 71 67 75 60 75 C53 75 46 71 42 63 Z"
            fill={r.skinShadow}
            opacity="0.48"
          />
        )}
        {r.facialHair === 'goatee' && (
          <path
            d="M52 72 C53 78 56 80 60 80 C64 80 67 78 68 72 Z"
            fill={r.hair}
            opacity="0.85"
          />
        )}

        {/* Eyebrows */}
        {r.brow === 'intense' ? (
          <g stroke={r.hair} strokeWidth="2.8" strokeLinecap="round" fill="none">
            <path d="M46 49 L55 51.5" />
            <path d="M74 49 L65 51.5" />
          </g>
        ) : r.brow === 'raised' ? (
          <g stroke={r.hair} strokeWidth="2.4" strokeLinecap="round" fill="none">
            <path d="M46 49 Q50.5 46.5 55 49" />
            <path d="M65 48 Q69.5 45.5 74 48.5" />
          </g>
        ) : (
          <g stroke={r.hair} strokeWidth="2.4" strokeLinecap="round" fill="none">
            <path d="M46 49.5 Q50.5 48 55 49.5" />
            <path d="M65 49.5 Q69.5 48 74 49.5" />
          </g>
        )}

        {/* Eyes */}
        <g>
          <circle cx="50.5" cy="56" r="2.7" fill="#0f172a" />
          <circle cx="69.5" cy="56" r="2.7" fill="#0f172a" />
          <circle cx="51.4" cy="55.1" r="0.9" fill="#ffffff" />
          <circle cx="70.4" cy="55.1" r="0.9" fill="#ffffff" />
        </g>

        {/* Nose */}
        <path
          d="M60 55 L58.5 62.5 Q60 64 62 62.5"
          stroke={r.skinShadow}
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
        />

        {/* Glasses */}
        {r.glasses === 'rect' && (
          <g stroke="#1e293b" strokeWidth="2" fill="rgba(255,255,255,0.12)">
            <rect x="43" y="51" width="14" height="9.5" rx="2.5" />
            <rect x="63" y="51" width="14" height="9.5" rx="2.5" />
            <line x1="57" y1="55.5" x2="63" y2="55.5" />
          </g>
        )}
        {r.glasses === 'round' && (
          <g stroke="#334155" strokeWidth="2" fill="rgba(255,255,255,0.12)">
            <circle cx="50.5" cy="56" r="6.5" />
            <circle cx="69.5" cy="56" r="6.5" />
            <line x1="57" y1="56" x2="63" y2="56" />
          </g>
        )}

        {/* Mouth / Smile */}
        {r.smile === 'warm' || r.smile === 'confident' ? (
          <path
            d="M53.5 68.5 Q60 73.5 66.5 68.5"
            stroke="#7c2d12"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
        ) : r.smile === 'smirk' ? (
          <path
            d="M54 69.5 Q61 72 67 67.5"
            stroke="#7c2d12"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
          />
        ) : (
          <path
            d="M54.5 69.5 Q60 71 65.5 69.5"
            stroke="#7c2d12"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
          />
        )}
      </g>

      {/* Outer crisp ring */}
      <rect
        x="4"
        y="4"
        width="112"
        height="112"
        rx="24"
        fill="none"
        stroke="rgba(255,255,255,0.22)"
        strokeWidth="2.5"
      />
    </svg>
  );
}
