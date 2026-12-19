interface BotanicalSprigProps {
  variant?: 'inline' | 'corner' | 'watermark';
  className?: string;
}

/**
 * Delicate Scandinavian eucalyptus leaf illustrations matching the
 * "Style 5: Scandi Botanical Home" visual language.
 * Uses currentColor / CSS variables so it adapts cleanly to Light & Dark Mode.
 */
export function BotanicalSprig({ variant = 'inline', className = '' }: BotanicalSprigProps) {
  if (variant === 'corner') {
    return (
      <svg
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
        className={`pointer-events-none select-none text-accent ${className}`}
      >
        {/* Main eucalyptus branch */}
        <path
          d="M28 118C44 92 68 62 96 22"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.32"
        />
        <ellipse cx="95" cy="24" rx="5.5" ry="11" transform="rotate(24 95 24)" fill="currentColor" opacity="0.22" />
        <ellipse cx="78" cy="36" rx="5.5" ry="12" transform="rotate(-20 78 36)" fill="currentColor" opacity="0.24" />
        <ellipse cx="93" cy="49" rx="5.5" ry="12" transform="rotate(55 93 49)" fill="currentColor" opacity="0.2" />
        <ellipse cx="64" cy="56" rx="6" ry="13" transform="rotate(-18 64 56)" fill="currentColor" opacity="0.26" />
        <ellipse cx="81" cy="71" rx="6" ry="13" transform="rotate(56 81 71)" fill="currentColor" opacity="0.22" />
        <ellipse cx="50" cy="79" rx="6" ry="13" transform="rotate(-16 50 79)" fill="currentColor" opacity="0.24" />
        <ellipse cx="66" cy="95" rx="6" ry="13" transform="rotate(58 66 95)" fill="currentColor" opacity="0.18" />

        {/* Secondary smaller left sprig */}
        <path
          d="M16 118C18 96 14 78 6 58"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.28"
        />
        <ellipse cx="7" cy="60" rx="4.5" ry="9.5" transform="rotate(-18 7 60)" fill="currentColor" opacity="0.22" />
        <ellipse cx="20" cy="74" rx="4.5" ry="10" transform="rotate(34 20 74)" fill="currentColor" opacity="0.22" />
        <ellipse cx="7" cy="84" rx="4.5" ry="10" transform="rotate(-38 7 84)" fill="currentColor" opacity="0.2" />
        <ellipse cx="23" cy="96" rx="5" ry="10.5" transform="rotate(36 23 96)" fill="currentColor" opacity="0.18" />
        <ellipse cx="10" cy="105" rx="4.5" ry="9.5" transform="rotate(-36 10 105)" fill="currentColor" opacity="0.18" />
      </svg>
    );
  }

  if (variant === 'watermark') {
    return (
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`pointer-events-none select-none text-accent ${className}`}
      >
        <path
          d="M52 58C44 42 35 28 24 14"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity="0.32"
        />
        <ellipse cx="24" cy="14" rx="4.5" ry="8.5" transform="rotate(-30 24 14)" fill="currentColor" opacity="0.24" />
        <ellipse cx="36" cy="23" rx="4.5" ry="9" transform="rotate(14 36 23)" fill="currentColor" opacity="0.22" />
        <ellipse cx="22" cy="31" rx="4.5" ry="9" transform="rotate(-58 22 31)" fill="currentColor" opacity="0.22" />
        <ellipse cx="44" cy="39" rx="4.5" ry="9.5" transform="rotate(16 44 39)" fill="currentColor" opacity="0.2" />
        <ellipse cx="32" cy="46" rx="4.5" ry="9" transform="rotate(-55 32 46)" fill="currentColor" opacity="0.18" />
      </svg>
    );
  }

  // Inline delicate sprig next to greeting headlines
  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none inline-block select-none text-accent ${className}`}
    >
      <path
        d="M8 38C15 29 24 19 36 8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.45"
      />
      <ellipse cx="35" cy="9" rx="3.2" ry="6.2" transform="rotate(42 35 9)" fill="currentColor" opacity="0.34" />
      <ellipse cx="23" cy="14" rx="3.4" ry="6.8" transform="rotate(-8 23 14)" fill="currentColor" opacity="0.32" />
      <ellipse cx="31" cy="22" rx="3.4" ry="6.8" transform="rotate(72 31 22)" fill="currentColor" opacity="0.28" />
      <ellipse cx="14" cy="24" rx="3.5" ry="7" transform="rotate(-6 14 24)" fill="currentColor" opacity="0.3" />
      <ellipse cx="22" cy="32" rx="3.4" ry="6.8" transform="rotate(76 22 32)" fill="currentColor" opacity="0.25" />
    </svg>
  );
}
