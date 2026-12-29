import React from 'react';

interface BrandLogoProps {
  variant?: 'horizontal' | 'compact';
  theme?: 'light' | 'dark';
  className?: string;
}

/**
 * DociPDF brand marks.
 *
 * The geometry below is copied verbatim from the client brand package
 * (`docipdf-logo-primary-*` / `docipdf-icon-*`), so the rendered result is
 * pixel-identical to the supplied SVG/PNG assets while staying crisp at any
 * size, themeable, and free of an extra network request.
 *
 * The wordmark reads "DociPDF": "Doci" in eggplant (white on dark surfaces)
 * and "PDF" in signal orange, next to the layered document icon.
 */

/* Icon layer colours — light = transparent artwork, dark = on-eggplant artwork. */
const ICON = {
  light: { back: '#E7B0DE', body: '#400847', inner: '#FFFFFF', bars: '#E7B0DE' },
  dark: { back: '#E7B0DE', body: '#FFFFFF', inner: '#400847', bars: '#E7B0DE' },
} as const;

const DOCIO_COLOR = { light: '#400847', dark: '#FFFFFF' } as const;
const SIGNAL_ORANGE = '#FF5A0A';
const LABEL = 'DociPDF';

/** Layered document icon from `docipdf-icon-*` (viewBox space: 112 × 120). */
const DocumentIcon: React.FC<{
  back: string;
  body: string;
  inner: string;
  bars: string;
}> = ({ back, body, inner, bars }) => (
  <>
    {/* Soft pink page sitting behind the mark */}
    <path
      fill={back}
      d="M42 6 H68 C94 6 112 27 112 53 C112 79 94 100 68 100 H42 Q36 100 36 94 V12 Q36 6 42 6 Z"
    />
    {/* Foreground page */}
    <path
      fill={body}
      d="M28 20 H54 C80 20 98 41 98 67 C98 93 80 114 54 114 H28 Q22 114 22 108 V26 Q22 20 28 20 Z"
    />
    {/* Inner document face */}
    <path fill={inner} d="M42 40 H59 C70 40 76 51 76 67 C76 83 70 94 59 94 H42 Z" />
    {/* Signal-orange folded corner */}
    <path fill={SIGNAL_ORANGE} d="M58 40 L76 58 L58 58 Z" />
    {/* Content lines */}
    <rect x="48" y="70" width="16" height="4.6" rx="2.3" fill={bars} />
    <rect x="48" y="79.5" width="10.5" height="4.6" rx="2.3" fill={bars} />
  </>
);

/** "DociPDF" wordmark from `docipdf-logo-*` (viewBox space: 581 × 168). */
const Wordmark: React.FC<{ doci: string }> = ({ doci }) => (
  <g transform="translate(152,52)">
    <path
      fill={doci}
      fillRule="evenodd"
      d="M0 64 V6 Q0 0 6 0 H26 C44 0 56 14 56 32 C56 50 44 64 26 64 H0 Z M13 51 V13 H24 C35 13 43 21 43 32 C43 43 35 51 24 51 Z"
    />
    <path
      fill={doci}
      fillRule="evenodd"
      transform="translate(66,0)"
      d="M28 0 A28 32 0 1 0 28 64 A28 32 0 1 0 28 0 Z M28 13 A15 19 0 1 0 28 51 A15 19 0 1 0 28 13 Z"
    />
    <path
      fill={doci}
      fillRule="evenodd"
      transform="translate(132,0)"
      d="M46 7.5 A28 32 0 1 0 46 56.5 L37.6 46.6 A15 19 0 1 1 37.6 17.4 Z"
    />
    <path fill={doci} fillRule="evenodd" transform="translate(195,0)" d="M0 0 H13 V64 H0 Z" />
    <path
      fill={SIGNAL_ORANGE}
      fillRule="evenodd"
      transform="translate(219,0)"
      d="M0 64 V0 H28 C45 0 54 10 54 23 C54 36 45 46 28 46 H13 V64 Z M13 13 H26 C35 13 41 17 41 23 C41 29 35 33 26 33 H13 Z"
    />
    <path
      fill={SIGNAL_ORANGE}
      fillRule="evenodd"
      transform="translate(283,0)"
      d="M0 64 V6 Q0 0 6 0 H26 C44 0 56 14 56 32 C56 50 44 64 26 64 H0 Z M13 51 V13 H24 C35 13 43 21 43 32 C43 43 35 51 24 51 Z"
    />
    <path
      fill={SIGNAL_ORANGE}
      fillRule="evenodd"
      transform="translate(349,0)"
      d="M0 64 V0 H50 V13 H13 V26 H42 V38.5 H13 V64 Z"
    />
  </g>
);

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'horizontal',
  theme = 'light',
  className = '',
}) => {
  const layers = ICON[theme];
  const doci = DOCIO_COLOR[theme];

  if (variant === 'compact') {
    return (
      <span className={`inline-flex items-center justify-center select-none shrink-0 ${className}`}>
        <svg
          width="36"
          height="36"
          viewBox="0 0 240 240"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={LABEL}
        >
          <g transform="translate(23,33) scale(1.45)">
            <DocumentIcon {...layers} />
          </g>
        </svg>
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-2 select-none whitespace-nowrap shrink-0 ${className}`}
    >
      <svg
        width="132"
        height="38"
        viewBox="0 0 581 168"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label={LABEL}
        className="shrink-0"
      >
        <g transform="translate(8,30)">
          <DocumentIcon {...layers} />
        </g>
        <Wordmark doci={doci} />
      </svg>
    </span>
  );
};
