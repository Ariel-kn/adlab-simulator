import { ScenarioProduct } from '../types/simulator';

interface ProductIllustrationProps {
  kind: ScenarioProduct['visualKind'];
  accentColor: string;
  label: string;
  className?: string;
}

export function ProductIllustration({
  kind,
  accentColor,
  label,
  className = 'w-full h-36',
}: ProductIllustrationProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-lg border border-slate-200 dark:border-[#1E293B] flex items-center justify-center bg-slate-50 dark:bg-[#162032] ${className}`}
      aria-label={label}
    >
      <svg
        viewBox="0 0 240 150"
        className="w-full h-full"
        role="img"
        aria-label={label}
      >
        <defs>
          <linearGradient id={`bg-${kind}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#E2E8F0" stopOpacity="0.6" />
          </linearGradient>
        </defs>
        <rect width="240" height="150" fill={`url(#bg-${kind})`} />
        <circle cx="120" cy="75" r="52" fill={accentColor} fillOpacity="0.08" />

        {kind === 'hoodie' && (
          <g transform="translate(65, 22)" stroke={accentColor} strokeWidth="2.5" fill="none" strokeLinejoin="round">
            <path d="M36 16 C36 6, 74 6, 74 16 L84 26 L104 68 L88 76 L76 48 L76 106 L34 106 L34 48 L22 76 L6 68 L26 26 Z" fill="#FFFFFF" />
            <path d="M40 18 Q55 34 70 18" />
            <rect x="42" y="64" width="26" height="18" rx="3" fill={accentColor} fillOpacity="0.12" />
            <line x1="48" y1="30" x2="48" y2="44" />
            <line x1="62" y1="30" x2="62" y2="44" />
          </g>
        )}

        {kind === 'cargo' && (
          <g transform="translate(74, 20)" stroke={accentColor} strokeWidth="2.5" fill="none" strokeLinejoin="round">
            <path d="M18 10 L74 10 L82 108 L56 108 L46 52 L36 108 L10 108 Z" fill="#FFFFFF" />
            <rect x="13" y="48" width="16" height="22" rx="2" fill={accentColor} fillOpacity="0.12" />
            <rect x="63" y="48" width="16" height="22" rx="2" fill={accentColor} fillOpacity="0.12" />
            <line x1="18" y1="22" x2="74" y2="22" />
          </g>
        )}

        {kind === 'cap' && (
          <g transform="translate(56, 34)" stroke={accentColor} strokeWidth="2.5" fill="none" strokeLinejoin="round">
            <path d="M26 62 C26 28, 102 28, 102 62 Z" fill="#FFFFFF" />
            <path d="M22 62 C58 58, 118 64, 128 76 C96 80, 44 74, 22 62 Z" fill={accentColor} fillOpacity="0.18" />
            <path d="M64 36 L64 60" strokeDasharray="3 3" />
          </g>
        )}

        {kind === 'tote' && (
          <g transform="translate(72, 22)" stroke={accentColor} strokeWidth="2.5" fill="none" strokeLinejoin="round">
            <path d="M32 34 C32 8, 64 8, 64 34" />
            <rect x="20" y="34" width="56" height="70" rx="4" fill="#FFFFFF" />
            <rect x="31" y="54" width="34" height="24" rx="2" fill={accentColor} fillOpacity="0.14" />
          </g>
        )}

        {kind === 'dish' && (
          <g transform="translate(60, 20)">
            <circle cx="60" cy="55" r="44" fill="#FFFFFF" stroke={accentColor} strokeWidth="2.5" />
            <circle cx="60" cy="55" r="32" fill={accentColor} fillOpacity="0.09" stroke={accentColor} strokeWidth="1.2" strokeDasharray="4 3" />
            <circle cx="52" cy="50" r="10" fill={accentColor} fillOpacity="0.35" />
            <circle cx="70" cy="58" r="7" fill="#D97706" fillOpacity="0.5" />
            <path d="M46 66 Q60 74 74 62" stroke={accentColor} strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
        )}

        {kind === 'course' && (
          <g transform="translate(55, 22)" stroke={accentColor} strokeWidth="2.2" fill="none">
            <rect x="12" y="14" width="106" height="72" rx="6" fill="#FFFFFF" />
            <rect x="22" y="26" width="44" height="8" rx="2" fill={accentColor} fillOpacity="0.25" stroke="none" />
            <line x1="22" y1="46" x2="98" y2="46" strokeOpacity="0.4" />
            <line x1="22" y1="58" x2="86" y2="58" strokeOpacity="0.4" />
            <polyline points="24,74 42,64 60,70 86,52 104,56" stroke={accentColor} strokeWidth="2.4" />
          </g>
        )}
      </svg>
    </div>
  );
}
