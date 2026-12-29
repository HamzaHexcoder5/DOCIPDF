import React from 'react';

interface ToolIllustrationProps {
  toolId: string;
  size?: 'sm' | 'md' | 'lg';
  index?: number;
  active?: boolean;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-11 h-11 p-1.5 rounded-xl',
  md: 'w-13 h-13 p-1.5 rounded-xl',
  lg: 'w-16 h-16 p-2 rounded-2xl',
};

const renderArtwork = (toolId: string): React.ReactNode => {
  switch (toolId) {
    // ───────────────────────────────────────────────────────────────────────────
    // A. ORGANISE PDF (13 tools)
    // ───────────────────────────────────────────────────────────────────────────
    case 'merge-pdf':
      return (
        <>
          <g className="hay-anim-merge-l">
            <rect x="6" y="13" width="16" height="26" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <path d="M10 20h8M10 25h6M10 30h8" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
          <g className="hay-anim-merge-r">
            <rect x="30" y="13" width="16" height="26" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
            <path d="M34 20h8M34 25h8M34 30h6" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
          <path d="M26 11v30" stroke="#FF5A0A" strokeWidth="2" strokeDasharray="3 3" strokeLinecap="round" className="hay-anim-pulse-1" />
          <circle cx="26" cy="26" r="3.5" fill="#FF5A0A" className="hay-anim-pulse-1" />
          <path d="M24.5 26h3M26 24.5v3" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
        </>
      );

    case 'split-pdf':
      return (
        <>
          <g className="hay-anim-split-l">
            <rect x="7" y="13" width="16" height="26" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
            <path d="M11 20h8M11 26h6" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
          <g className="hay-anim-split-r">
            <rect x="29" y="13" width="16" height="26" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <path d="M33 20h8M33 26h7" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
          <path d="M26 8v36" stroke="#FF5A0A" strokeWidth="1.8" strokeDasharray="3 3" strokeLinecap="round" />
          <path d="M22 14l4-4 4 4M22 38l4 4 4-4" stroke="#FF5A0A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );

    case 'extract-pages':
      return (
        <>
          <rect x="8" y="15" width="20" height="28" rx="3" fill="#E7B0DE" fillOpacity="0.65" stroke="#400847" strokeWidth="1.5" />
          <rect x="12" y="12" width="20" height="28" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.5" />
          <g className="hay-anim-extract">
            <rect x="21" y="9" width="22" height="27" rx="3" fill="#FFFFFF" stroke="#FF5A0A" strokeWidth="1.8" />
            <path d="M26 16h12M26 21h9" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M33 27l5-5m0 0h-4m4 0v4" stroke="#FF5A0A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        </>
      );

    case 'delete-pages':
      return (
        <>
          <rect x="9" y="11" width="22" height="28" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.5" />
          <g className="hay-anim-delete">
            <rect x="19" y="13" width="22" height="28" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <circle cx="30" cy="27" r="6.5" fill="#FF5A0A" />
            <path d="M27.5 24.5l5 5M32.5 24.5l-5 5" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
          </g>
        </>
      );

    case 'reorder-pages':
      return (
        <>
          <g className="hay-anim-swap-a">
            <rect x="8" y="14" width="15" height="22" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <text x="15.5" y="28" textAnchor="middle" fontSize="9" fontWeight="800" fill="#400847">1</text>
          </g>
          <g className="hay-anim-swap-b">
            <rect x="29" y="14" width="15" height="22" rx="2.5" fill="#FFFFFF" stroke="#FF5A0A" strokeWidth="1.7" />
            <text x="36.5" y="28" textAnchor="middle" fontSize="9" fontWeight="800" fill="#FF5A0A">2</text>
          </g>
          <path d="M18 41h16" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M31 38.5l3 2.5-3 2.5M21 38.5l-3 2.5 3 2.5" stroke="#FF5A0A" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );

    case 'duplicate-pages':
      return (
        <>
          <rect x="10" y="15" width="21" height="27" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M14 22h11M14 27h8" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          <g className="hay-anim-dup">
            <rect x="19" y="9" width="21" height="27" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <circle cx="34" cy="16" r="4.5" fill="#FF5A0A" />
            <path d="M32 16h4M34 14v4" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </>
      );

    case 'rotate-pages':
      return (
        <>
          <g className="hay-anim-rotate">
            <rect x="14" y="13" width="22" height="27" rx="3" fill="#E7B0DE" fillOpacity="0.5" stroke="#400847" strokeWidth="1.7" />
            <path d="M19 20h12M19 25h9M19 30h11" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
            <circle cx="32" cy="17" r="2" fill="#FF5A0A" />
          </g>
          <path d="M11 18A17 17 0 0 1 39 13" stroke="#FF5A0A" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M36 9.5l3.5 3.5-4.5 1" stroke="#FF5A0A" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );

    case 'crop-pages':
      return (
        <>
          <rect x="12" y="11" width="28" height="30" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeOpacity="0.35" strokeWidth="1.3" strokeDasharray="2.5 2" />
          <rect x="16" y="15" width="20" height="22" rx="2" fill="#E7B0DE" fillOpacity="0.65" />
          <g className="hay-anim-crop-tl">
            <path d="M9 17V9h8" stroke="#400847" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
          <g className="hay-anim-crop-br">
            <path d="M43 35v8h-8" stroke="#FF5A0A" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        </>
      );

    case 'add-page-numbers':
      return (
        <>
          <rect x="11" y="8" width="30" height="36" rx="3.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.7" />
          <path d="M16 15h20M16 21h14M16 27h17" stroke="#400847" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="17" y="33" width="5" height="6" rx="1.5" fill="#E7B0DE" className="hay-anim-pulse-1" />
          <rect x="24" y="33" width="5" height="6" rx="1.5" fill="#400847" className="hay-anim-pulse-2" />
          <rect x="31" y="33" width="6" height="6" rx="1.5" fill="#FF5A0A" className="hay-anim-pulse-3" />
          <text x="34" y="38" textAnchor="middle" fontSize="5" fontWeight="800" fill="#FFFFFF">#</text>
        </>
      );

    case 'add-headers-footers':
      return (
        <>
          <rect x="11" y="8" width="30" height="36" rx="3.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.7" />
          <rect x="15" y="12" width="22" height="5" rx="1.5" fill="#FF5A0A" className="hay-anim-slide-y" />
          <path d="M16 23h20M16 28h15" stroke="#400847" strokeOpacity="0.3" strokeWidth="1.5" strokeLinecap="round" />
          <rect x="15" y="35" width="22" height="5" rx="1.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1" className="hay-anim-slide-y" />
        </>
      );

    case 'reverse-pages':
      return (
        <>
          <rect x="10" y="11" width="21" height="28" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.5" />
          <rect x="16" y="14" width="21" height="28" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-rotate">
            <path d="M22 23a6 6 0 0 1 9 0" stroke="#FF5A0A" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            <path d="M29 20l2.5 3.5-4 .5" stroke="#FF5A0A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M31 32a6 6 0 0 1-9 0" stroke="#400847" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            <path d="M24 35l-2.5-3.5 4-.5" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        </>
      );

    case 'remove-blank-pages':
      return (
        <>
          <rect x="8" y="13" width="16" height="25" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M12 19h8M12 24h7" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          <g className="hay-anim-delete">
            <rect x="27" y="13" width="17" height="25" rx="2.5" fill="#FAF8FB" stroke="#FF5A0A" strokeDasharray="3 2" strokeWidth="1.6" />
            <path d="M32 22l7 7M39 22l-7 7" stroke="#FF5A0A" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        </>
      );

    case 'extract-selected-pages':
      return (
        <>
          <rect x="7" y="16" width="12" height="19" rx="2" fill="#FFFFFF" stroke="#400847" strokeWidth="1.4" />
          <g className="hay-anim-extract">
            <rect x="20" y="11" width="13" height="21" rx="2" fill="#E7B0DE" stroke="#FF5A0A" strokeWidth="1.7" />
            <path d="M24 21l2 2 4-4" stroke="#400847" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
          <rect x="34" y="16" width="12" height="19" rx="2" fill="#FFFFFF" stroke="#400847" strokeWidth="1.4" />
          <circle cx="40" cy="25.5" r="3" fill="#FF5A0A" className="hay-anim-pulse-2" />
        </>
      );

    // ───────────────────────────────────────────────────────────────────────────
    // B. CONVERT PDF (14 tools)
    // ───────────────────────────────────────────────────────────────────────────
    case 'pdf-to-word':
      return (
        <>
          <rect x="6" y="13" width="16" height="26" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="8" y="17" width="12" height="5" rx="1" fill="#FF5A0A" />
          <path d="M24 26h5" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <path d="M27 23l3 3-3 3" stroke="#FF5A0A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="31" y="13" width="16" height="26" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <path d="M35 20l2 8 2-5 2 5 2-8" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        </>
      );

    case 'word-to-pdf':
      return (
        <>
          <rect x="6" y="13" width="16" height="26" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
          <path d="M10 20l2 8 2-5 2 5 2-8" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M24 26h5" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <path d="M27 23l3 3-3 3" stroke="#FF5A0A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="31" y="13" width="16" height="26" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
            <rect x="33" y="17" width="12" height="5" rx="1" fill="#FF5A0A" />
            <path d="M34 27h9M34 32h7" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </>
      );

    case 'pdf-to-excel':
      return (
        <>
          <rect x="6" y="13" width="15" height="26" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="8" y="17" width="11" height="4.5" rx="1" fill="#FF5A0A" />
          <path d="M23 26h5" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="29" y="13" width="17" height="26" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <path d="M29 21h17M29 29h17M37.5 13v26" stroke="#400847" strokeWidth="1.3" />
          </g>
        </>
      );

    case 'excel-to-pdf':
      return (
        <>
          <rect x="6" y="13" width="17" height="26" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
          <path d="M6 21h17M6 29h17M14.5 13v26" stroke="#400847" strokeWidth="1.3" />
          <path d="M25 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="31" y="13" width="15" height="26" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
            <rect x="33" y="17" width="11" height="4.5" rx="1" fill="#FF5A0A" />
            <path d="M34 26h8M34 31h6" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </>
      );

    case 'pdf-to-powerpoint':
      return (
        <>
          <rect x="6" y="14" width="14" height="24" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M22 26h5" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="28" y="16" width="19" height="19" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <circle cx="34.5" cy="24.5" r="3.5" fill="#FF5A0A" />
            <path d="M40 22h4M40 26h4M33 35l4 4M42 35l-4 4" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </>
      );

    case 'powerpoint-to-pdf':
      return (
        <>
          <rect x="5" y="16" width="19" height="19" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
          <circle cx="11.5" cy="24.5" r="3.5" fill="#FF5A0A" />
          <path d="M17 22h4M17 26h4" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          <path d="M26 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="32" y="14" width="14" height="24" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
            <rect x="34" y="18" width="10" height="4" rx="1" fill="#FF5A0A" />
          </g>
        </>
      );

    case 'pdf-to-jpg':
      return (
        <>
          <rect x="6" y="13" width="15" height="25" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M23 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="28" y="15" width="18" height="21" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <circle cx="34" cy="21" r="2.2" fill="#FF5A0A" />
            <path d="M30 33l5-6 4 4 3-3 3 5z" fill="#400847" />
          </g>
        </>
      );

    case 'pdf-to-png':
      return (
        <>
          <rect x="6" y="13" width="15" height="25" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M23 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="28" y="15" width="18" height="21" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
            <rect x="31" y="18" width="5" height="5" fill="#E7B0DE" />
            <rect x="36" y="23" width="5" height="5" fill="#E7B0DE" />
            <circle cx="39" cy="20.5" r="2" fill="#FF5A0A" />
          </g>
        </>
      );

    case 'jpg-to-pdf':
      return (
        <>
          <rect x="6" y="15" width="18" height="21" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
          <path d="M9 32l4-5 3 3 3-2 3 4z" fill="#400847" />
          <circle cx="12" cy="20.5" r="2" fill="#FF5A0A" />
          <path d="M26 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="31" y="13" width="15" height="25" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
            <rect x="33" y="17" width="11" height="4" rx="1" fill="#FF5A0A" />
          </g>
        </>
      );

    case 'png-to-pdf':
      return (
        <>
          <rect x="6" y="15" width="18" height="21" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="9" y="18" width="5" height="5" fill="#E7B0DE" />
          <rect x="14" y="23" width="5" height="5" fill="#E7B0DE" />
          <path d="M26 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="31" y="13" width="15" height="25" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <rect x="33" y="17" width="11" height="4" rx="1" fill="#FF5A0A" />
          </g>
        </>
      );

    case 'html-to-pdf':
      return (
        <>
          <rect x="6" y="15" width="18" height="21" rx="3" fill="#400847" />
          <path d="M12 22l-3 3.5 3 3.5M18 22l3 3.5-3 3.5" stroke="#E7B0DE" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <path d="M26 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="31" y="13" width="15" height="25" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
            <path d="M35 20h7M35 25h7M35 30h5" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </>
      );

    case 'text-to-pdf':
      return (
        <>
          <path d="M7 18h14M7 24h11M7 30h13" stroke="#400847" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M24 25h5" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="31" y="13" width="15" height="25" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <rect x="33" y="17" width="11" height="4" rx="1" fill="#FF5A0A" />
            <path d="M34 25h9M34 30h7" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </>
      );

    case 'pdf-to-text':
      return (
        <>
          <rect x="7" y="13" width="16" height="25" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="9" y="17" width="12" height="4" rx="1" fill="#FF5A0A" />
          <path d="M25 25h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <path d="M32 18h13M32 24h10M32 30h12" stroke="#400847" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        </>
      );

    case 'pdf-to-image':
      return (
        <>
          <rect x="7" y="13" width="15" height="25" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M23 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-extract">
            <rect x="28" y="12" width="15" height="15" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.5" />
            <rect x="31" y="21" width="15" height="15" rx="2.5" fill="#FFFFFF" stroke="#FF5A0A" strokeWidth="1.6" />
            <circle cx="36" cy="26" r="1.8" fill="#FF5A0A" />
            <path d="M33 33l4-4 3 2.5 2-1.5 2 3z" fill="#400847" />
          </g>
        </>
      );

    // ───────────────────────────────────────────────────────────────────────────
    // C. COMPRESS PDF (5 tools)
    // ───────────────────────────────────────────────────────────────────────────
    case 'compress-pdf':
      return (
        <>
          <g className="hay-anim-compress">
            <rect x="14" y="11" width="24" height="30" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.7" />
            <path d="M19 19h14M19 25h11M19 31h14" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          </g>
          <path d="M5 26h6M8 23l3 3-3 3" stroke="#FF5A0A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-merge-l" />
          <path d="M47 26h-6M44 23l-3 3 3 3" stroke="#FF5A0A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-merge-r" />
        </>
      );

    case 'compress-low':
      return (
        <>
          <g className="hay-anim-compress">
            <rect x="14" y="10" width="24" height="32" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.7" />
            <circle cx="26" cy="21" r="4" fill="#E7B0DE" stroke="#400847" strokeWidth="1.4" />
            <path d="M19 31h14" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          </g>
          <path d="M7 26h4M45 26h-4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" />
        </>
      );

    case 'compress-recommended':
      return (
        <>
          <g className="hay-anim-compress">
            <rect x="14" y="12" width="24" height="28" rx="3" fill="#E7B0DE" fillOpacity="0.6" stroke="#400847" strokeWidth="1.7" />
            <path d="M21 26l3.5 3.5 7-7" stroke="#FF5A0A" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
          <path d="M6 26h5M9 23.5l2.5 2.5-2.5 2.5" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-merge-l" />
          <path d="M46 26h-5M43 23.5l-2.5 2.5 2.5 2.5" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-merge-r" />
        </>
      );

    case 'compress-high':
      return (
        <>
          <g className="hay-anim-compress-tight">
            <rect x="13" y="12" width="26" height="28" rx="3" fill="#400847" />
            <path d="M19 21h14M19 26h10M19 31h12" stroke="#E7B0DE" strokeWidth="1.6" strokeLinecap="round" />
          </g>
          <path d="M26 5v5M23 8l3 3 3-3" stroke="#FF5A0A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-slide-y" />
          <path d="M26 47v-5M23 44l3-3 3 3" stroke="#FF5A0A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-slide-y" />
        </>
      );

    case 'compress-custom':
      return (
        <>
          <rect x="10" y="10" width="32" height="32" rx="4" fill="#FFFFFF" stroke="#400847" strokeWidth="1.7" />
          <path d="M16 19h20M16 26h20M16 33h20" stroke="#400847" strokeOpacity="0.3" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="22" cy="19" r="3" fill="#FF5A0A" className="hay-anim-merge-l" />
          <circle cx="31" cy="26" r="3" fill="#400847" className="hay-anim-merge-r" />
          <circle cx="25" cy="33" r="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.3" className="hay-anim-merge-l" />
        </>
      );

    // ───────────────────────────────────────────────────────────────────────────
    // D. EDIT PDF (14 tools)
    // ───────────────────────────────────────────────────────────────────────────
    case 'add-text':
      return (
        <>
          <rect x="10" y="9" width="30" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M17 18h16M25 18v15" stroke="#400847" strokeWidth="2.3" strokeLinecap="round" />
          <rect x="30" y="26" width="12" height="12" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.4" className="hay-anim-pulse-1" />
          <path d="M36 29v6M33 32h6" stroke="#FF5A0A" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );

    case 'edit-text':
      return (
        <>
          <rect x="10" y="10" width="28" height="32" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 18h14M15 24h10" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M15 30h15" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-stroke" />
          <g className="hay-anim-pen">
            <path d="M29 33l10-10 4 4-10 10-5 1 1-5z" fill="#E7B0DE" stroke="#400847" strokeWidth="1.5" strokeLinejoin="round" />
          </g>
        </>
      );

    case 'add-images':
      return (
        <>
          <rect x="10" y="9" width="28" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-extract">
            <rect x="17" y="17" width="24" height="20" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <circle cx="24" cy="23" r="2.2" fill="#FF5A0A" />
            <path d="M20 33l5-5 4 3.5 3-2.5 5 4z" fill="#400847" />
          </g>
        </>
      );

    case 'add-shapes':
      return (
        <>
          <rect x="10" y="10" width="32" height="32" rx="3.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="15" y="16" width="11" height="11" rx="2" fill="#E7B0DE" stroke="#400847" strokeWidth="1.5" className="hay-anim-pulse-1" />
          <circle cx="31" cy="22" r="5.5" fill="#FF5A0A" className="hay-anim-pulse-2" />
          <path d="M16 36l6-8 6 8z" fill="#400847" className="hay-anim-pulse-3" />
        </>
      );

    case 'highlight-text':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="14" y="18" width="24" height="6" rx="1.5" fill="#E7B0DE" />
          <path d="M16 21h20" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M14 29h24" stroke="#FF5A0A" strokeOpacity="0.45" strokeWidth="6" strokeLinecap="round" className="hay-anim-stroke" />
          <path d="M16 29h17" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );

    case 'underline-text':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <text x="26" y="26" textAnchor="middle" fontSize="14" fontWeight="800" fill="#400847">U</text>
          <path d="M16 32h20" stroke="#FF5A0A" strokeWidth="2.4" strokeLinecap="round" className="hay-anim-stroke" />
        </>
      );

    case 'add-comments':
      return (
        <>
          <rect x="9" y="11" width="26" height="32" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M14 20h14M14 26h11" stroke="#400847" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
          <g className="hay-anim-extract">
            <path d="M24 14h18a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H31l-5 4v-4h-2a3 3 0 0 1-3-3V17a3 3 0 0 1 3-3z" fill="#E7B0DE" stroke="#400847" strokeWidth="1.5" />
            <path d="M29 20h10M29 24h7" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </>
      );

    case 'add-annotations':
      return (
        <>
          <rect x="10" y="9" width="30" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="14" y="16" width="18" height="4.5" rx="1.5" fill="#E7B0DE" />
          <path d="M14 26h15" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="37" cy="28" r="7" fill="#FF5A0A" className="hay-anim-pulse-1" />
          <path d="M37 25v6M34 28h6" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );

    case 'add-watermarks':
      return (
        <>
          <rect x="11" y="9" width="30" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-watermark">
            <rect x="14" y="22" width="24" height="8" rx="2" transform="rotate(-24 26 26)" fill="#E7B0DE" stroke="#FF5A0A" strokeWidth="1.4" />
            <path d="M19 26h14" transform="rotate(-24 26 26)" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        </>
      );

    case 'add-digital-signatures':
      return (
        <>
          <rect x="9" y="10" width="30" height="33" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M13 33c3-6 5 2 8-4s4 4 9 0" stroke="#400847" strokeWidth="1.9" strokeLinecap="round" fill="none" className="hay-anim-stroke" />
          <path d="M13 37h21" stroke="#E7B0DE" strokeWidth="1.6" strokeLinecap="round" />
          <g className="hay-anim-pen">
            <path d="M31 28l9-12 3.5 3-9 12-4.5 1.5z" fill="#FF5A0A" stroke="#400847" strokeWidth="1.3" strokeLinejoin="round" />
          </g>
        </>
      );

    case 'fill-pdf-forms':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="14" y="15" width="24" height="7" rx="1.5" fill="#E7B0DE" fillOpacity="0.65" stroke="#400847" strokeWidth="1.3" />
          <path d="M17 18.5h11" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" className="hay-anim-stroke" />
          <rect x="14" y="26" width="24" height="7" rx="1.5" fill="#FAF8FB" stroke="#FF5A0A" strokeWidth="1.5" />
          <path d="M17 29.5h15" stroke="#FF5A0A" strokeWidth="1.5" strokeLinecap="round" className="hay-anim-stroke" />
        </>
      );

    case 'add-checkboxes':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="15" y="15" width="8" height="8" rx="2" fill="#E7B0DE" stroke="#400847" strokeWidth="1.4" />
          <path d="M17 19l1.5 1.5 3-3" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-pulse-1" />
          <path d="M26 19h11" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="15" y="28" width="8" height="8" rx="2" fill="#FF5A0A" />
          <path d="M17 32l1.5 1.5 3-3" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-pulse-2" />
          <path d="M26 32h11" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );

    case 'add-links':
      return (
        <>
          <rect x="10" y="10" width="30" height="32" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-pulse-1">
            <path d="M21 28l-3 3a4.2 4.2 0 0 0 6 6l3-3" stroke="#400847" strokeWidth="2.1" strokeLinecap="round" fill="none" />
            <path d="M31 24l3-3a4.2 4.2 0 0 0-6-6l-3 3" stroke="#FF5A0A" strokeWidth="2.1" strokeLinecap="round" fill="none" />
            <path d="M23 29l6-6" stroke="#400847" strokeWidth="2" strokeLinecap="round" />
          </g>
        </>
      );

    case 'add-drawing-tools':
      return (
        <>
          <rect x="10" y="10" width="30" height="32" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 30c3-9 9-9 11-2s6 5 9-3" stroke="#FF5A0A" strokeWidth="2.1" strokeLinecap="round" fill="none" className="hay-anim-stroke" />
          <g className="hay-anim-pen">
            <path d="M32 23l8-8 3 3-8 8-4 1z" fill="#E7B0DE" stroke="#400847" strokeWidth="1.4" strokeLinejoin="round" />
          </g>
        </>
      );

    // ───────────────────────────────────────────────────────────────────────────
    // E. PDF SECURITY (8 tools)
    // ───────────────────────────────────────────────────────────────────────────
    case 'protect-pdf':
      return (
        <>
          <rect x="10" y="8" width="24" height="31" rx="3" fill="#E7B0DE" fillOpacity="0.45" stroke="#400847" strokeWidth="1.5" />
          <g className="hay-anim-lock-close">
            <path d="M26 25v-4a6 6 0 0 1 12 0v4" stroke="#400847" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          </g>
          <rect x="22" y="25" width="20" height="16" rx="3.5" fill="#400847" />
          <circle cx="32" cy="32" r="2.5" fill="#FF5A0A" />
          <path d="M32 34.5v3" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" />
        </>
      );

    case 'remove-password':
      return (
        <>
          <rect x="10" y="8" width="24" height="31" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.5" />
          <g className="hay-anim-lock-open">
            <path d="M26 25v-5a6 6 0 0 1 12 0" stroke="#FF5A0A" strokeWidth="2.2" strokeLinecap="round" fill="none" />
          </g>
          <rect x="22" y="25" width="20" height="16" rx="3.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
          <circle cx="32" cy="33" r="2.5" fill="#400847" />
        </>
      );

    case 'add-permissions':
      return (
        <>
          <path d="M26 8l14 6v10c0 9-6 15.5-14 19-8-3.5-14-10-14-19V14l14-6z" fill="#E7B0DE" fillOpacity="0.55" stroke="#400847" strokeWidth="1.7" />
          <rect x="19" y="20" width="14" height="5" rx="2.5" fill="#400847" className="hay-anim-pulse-1" />
          <circle cx="30" cy="22.5" r="2" fill="#FF5A0A" />
          <rect x="19" y="28" width="14" height="5" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.3" className="hay-anim-pulse-2" />
          <circle cx="22" cy="30.5" r="1.8" fill="#400847" />
        </>
      );

    case 'remove-restrictions':
      return (
        <>
          <path d="M26 8l14 6v10c0 9-6 15.5-14 19-8-3.5-14-10-14-19V14l14-6z" fill="#FFFFFF" stroke="#400847" strokeWidth="1.7" />
          <path d="M20 26l4 4 9-9" stroke="#FF5A0A" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" fill="none" className="hay-anim-stroke" />
        </>
      );

    case 'redact-pdf':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 16h22" stroke="#400847" strokeOpacity="0.35" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="15" y="21" width="22" height="5" rx="1" fill="#400847" className="hay-anim-pulse-1" />
          <rect x="15" y="29" width="17" height="5" rx="1" fill="#400847" className="hay-anim-pulse-2" />
          <circle cx="36" cy="32" r="4" fill="#FF5A0A" />
          <path d="M34.5 30.5l3 3M37.5 30.5l-3 3" stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round" />
        </>
      );

    case 'flatten-forms':
      return (
        <>
          <rect x="11" y="29" width="30" height="12" rx="2.5" fill="#400847" />
          <g className="hay-anim-slide-y">
            <rect x="13" y="14" width="26" height="12" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.5" />
            <path d="M26 10v6M23 13.5l3 3 3-3" stroke="#FF5A0A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        </>
      );

    case 'remove-metadata':
      return (
        <>
          <rect x="10" y="13" width="26" height="30" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 22h14M15 28h10" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          <g className="hay-anim-extract">
            <rect x="23" y="9" width="20" height="11" rx="3" fill="#E7B0DE" stroke="#FF5A0A" strokeWidth="1.5" />
            <path d="M28 14.5h10" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          </g>
        </>
      );

    case 'inspect-permissions':
      return (
        <>
          <rect x="10" y="9" width="26" height="33" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 17h12M15 23h9" stroke="#400847" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
          <g className="hay-anim-extract">
            <circle cx="32" cy="30" r="8.5" fill="#E7B0DE" fillOpacity="0.85" stroke="#400847" strokeWidth="1.8" />
            <path d="M38 36l5 5" stroke="#FF5A0A" strokeWidth="2.4" strokeLinecap="round" />
            <circle cx="32" cy="30" r="2.2" fill="#400847" />
          </g>
        </>
      );

    // ───────────────────────────────────────────────────────────────────────────
    // F. OCR AND TEXT EXTRACTION (7 tools)
    // ───────────────────────────────────────────────────────────────────────────
    case 'ocr-scanned-pdf':
      return (
        <>
          <rect x="11" y="9" width="30" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M16 17h20M16 23h16M16 29h19M16 35h13" stroke="#400847" strokeOpacity="0.55" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="9" y="13" width="34" height="3" rx="1.5" fill="#FF5A0A" className="hay-anim-scan" />
        </>
      );

    case 'searchable-pdf':
      return (
        <>
          <rect x="10" y="9" width="28" height="33" rx="3" fill="#E7B0DE" fillOpacity="0.45" stroke="#400847" strokeWidth="1.6" />
          <rect x="8" y="14" width="30" height="2.5" rx="1.25" fill="#FF5A0A" className="hay-anim-scan" />
          <circle cx="34" cy="31" r="8" fill="#FFFFFF" stroke="#400847" strokeWidth="1.8" />
          <text x="34" y="34" textAnchor="middle" fontSize="8" fontWeight="800" fill="#400847">Aa</text>
          <path d="M40 37l4 4" stroke="#FF5A0A" strokeWidth="2.2" strokeLinecap="round" />
        </>
      );

    case 'extract-text':
      return (
        <>
          <rect x="8" y="11" width="22" height="30" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-flow-r">
            <path d="M22 19h22M22 25h19M22 31h21" stroke="#FF5A0A" strokeWidth="2.1" strokeLinecap="round" />
          </g>
        </>
      );

    case 'scanned-pdf-to-word':
      return (
        <>
          <rect x="7" y="12" width="16" height="27" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="6" y="15" width="18" height="2.5" rx="1.25" fill="#FF5A0A" className="hay-anim-scan" />
          <path d="M25 26h4" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" className="hay-anim-flow-r" />
          <g className="hay-anim-flow-r">
            <rect x="30" y="12" width="16" height="27" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <path d="M33 20l2 7 2-4 2 4 2-7" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </g>
        </>
      );

    case 'extract-text-images':
      return (
        <>
          <rect x="7" y="14" width="21" height="24" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
          <circle cx="13" cy="21" r="2.2" fill="#FF5A0A" />
          <path d="M10 32l4-5 3 3 3-2 4 4z" fill="#400847" />
          <g className="hay-anim-flow-r">
            <path d="M31 19h14M31 25h11M31 31h13" stroke="#400847" strokeWidth="1.9" strokeLinecap="round" />
          </g>
        </>
      );

    case 'multilingual-ocr':
      return (
        <>
          <rect x="8" y="14" width="16" height="16" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.5" className="hay-anim-pulse-1" />
          <text x="16" y="25" textAnchor="middle" fontSize="9" fontWeight="800" fill="#400847">A</text>
          <rect x="28" y="14" width="16" height="16" rx="3" fill="#FFFFFF" stroke="#FF5A0A" strokeWidth="1.6" className="hay-anim-pulse-2" />
          <text x="36" y="25" textAnchor="middle" fontSize="9" fontWeight="800" fill="#FF5A0A">अ</text>
          <rect x="18" y="26" width="16" height="16" rx="3" fill="#400847" className="hay-anim-pulse-3" />
          <text x="26" y="37" textAnchor="middle" fontSize="9" fontWeight="700" fill="#FFFFFF">文</text>
        </>
      );

    case 'review-uncertain-ocr':
      return (
        <>
          <rect x="10" y="9" width="28" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 17h18M15 24h9" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="15" y="29" width="13" height="5" rx="1.5" fill="#FF5A0A" fillOpacity="0.22" stroke="#FF5A0A" strokeWidth="1.2" className="hay-anim-pulse-1" />
          <circle cx="35" cy="31" r="7" fill="#E7B0DE" stroke="#400847" strokeWidth="1.7" />
          <path d="M32 31l2 2 4-4" stroke="#400847" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );

    // ───────────────────────────────────────────────────────────────────────────
    // G. PDF QUALITY AND COMPARISON (12 tools)
    // ───────────────────────────────────────────────────────────────────────────
    case 'detect-damaged':
      return (
        <>
          <g className="hay-anim-split-l">
            <path d="M11 10h14l-2 10 3 6-2 16H11V10z" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" strokeLinejoin="round" />
          </g>
          <g className="hay-anim-split-r">
            <path d="M27 10h14v32H26l2-16-3-6 2-10z" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" strokeLinejoin="round" />
          </g>
          <circle cx="26" cy="26" r="5" fill="#FF5A0A" className="hay-anim-pulse-1" />
          <path d="M26 23.5v3M26 28.5v.5" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );

    case 'check-missing-fonts':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <text x="22" y="28" textAnchor="middle" fontSize="13" fontWeight="800" fill="#400847">Aa</text>
          <circle cx="35" cy="30" r="6" fill="#FF5A0A" className="hay-anim-pulse-1" />
          <path d="M35 27v3.5M35 33v.5" stroke="#FFFFFF" strokeWidth="1.7" strokeLinecap="round" />
        </>
      );

    case 'detect-blank-pages':
      return (
        <>
          <rect x="12" y="10" width="26" height="32" rx="3" fill="#FAF8FB" stroke="#400847" strokeDasharray="3 2" strokeWidth="1.6" />
          <g className="hay-anim-extract">
            <circle cx="26" cy="26" r="7.5" fill="#E7B0DE" fillOpacity="0.8" stroke="#400847" strokeWidth="1.7" />
            <path d="M31.5 31.5l5 5" stroke="#FF5A0A" strokeWidth="2.3" strokeLinecap="round" />
          </g>
        </>
      );

    case 'detect-duplicate-pages':
      return (
        <>
          <rect x="9" y="13" width="16" height="25" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" className="hay-anim-pulse-1" />
          <rect x="27" y="13" width="16" height="25" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" className="hay-anim-pulse-2" />
          <circle cx="26" cy="25.5" r="5" fill="#FF5A0A" />
          <path d="M24 24h4M24 27h4" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
        </>
      );

    case 'detect-orientation':
      return (
        <>
          <g className="hay-anim-rotate">
            <rect x="14" y="15" width="24" height="22" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <path d="M19 22h11M19 27h8" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          </g>
          <path d="M39 14a14 14 0 0 1 2 18" stroke="#FF5A0A" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M37 11l3 3.5-4 .5" stroke="#FF5A0A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );

    case 'detect-unusual-dimensions':
      return (
        <>
          <rect x="9" y="10" width="22" height="32" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="15" y="18" width="28" height="20" rx="2.5" fill="#E7B0DE" fillOpacity="0.7" stroke="#FF5A0A" strokeWidth="1.6" className="hay-anim-pulse-1" />
          <path d="M22 28h14" stroke="#400847" strokeWidth="1.5" strokeDasharray="2 2" strokeLinecap="round" />
        </>
      );

    case 'check-text-quality':
      return (
        <>
          <rect x="10" y="9" width="30" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 17h18M15 23h15M15 29h12" stroke="#400847" strokeWidth="1.7" strokeLinecap="round" />
          <rect x="15" y="34" width="20" height="4" rx="2" fill="#E7B0DE" />
          <rect x="15" y="34" width="14" height="4" rx="2" fill="#FF5A0A" className="hay-anim-pulse-1" />
        </>
      );

    case 'check-image-quality':
      return (
        <>
          <rect x="10" y="12" width="32" height="28" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="14" y="16" width="6" height="6" fill="#E7B0DE" className="hay-anim-pulse-1" />
          <rect x="20" y="22" width="6" height="6" fill="#FF5A0A" className="hay-anim-pulse-2" />
          <path d="M26 33l5-7 4 4 3-2 2 5z" fill="#400847" />
        </>
      );

    case 'broken-structure':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="15" y="15" width="16" height="5" rx="1.5" fill="#400847" />
          <rect x="21" y="23" width="16" height="5" rx="1.5" fill="#FF5A0A" className="hay-anim-merge-r" />
          <rect x="15" y="31" width="18" height="5" rx="1.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.2" />
        </>
      );

    case 'compare-pdfs':
      return (
        <>
          <rect x="6" y="12" width="17" height="28" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="9" y="19" width="11" height="4" rx="1" fill="#E7B0DE" className="hay-anim-pulse-1" />
          <path d="M9 28h10" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
          <rect x="29" y="12" width="17" height="28" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="32" y="19" width="11" height="4" rx="1" fill="#FF5A0A" className="hay-anim-pulse-2" />
          <path d="M32 28h10" stroke="#400847" strokeWidth="1.4" strokeLinecap="round" />
        </>
      );

    case 'visual-layout-diff':
      return (
        <>
          <rect x="9" y="11" width="22" height="28" rx="2.5" fill="#E7B0DE" fillOpacity="0.6" stroke="#400847" strokeWidth="1.5" className="hay-anim-merge-l" />
          <rect x="21" y="14" width="22" height="28" rx="2.5" fill="#FFFFFF" fillOpacity="0.9" stroke="#FF5A0A" strokeWidth="1.6" className="hay-anim-merge-r" />
          <rect x="26" y="21" width="12" height="6" rx="1.5" fill="#FF5A0A" fillOpacity="0.28" />
        </>
      );

    case 'quality-report':
      return (
        <>
          <rect x="10" y="9" width="28" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 17h18M15 23h14M15 29h11" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="35" cy="33" r="7" fill="#400847" className="hay-anim-pulse-1" />
          <path d="M32 33l2 2 4-4" stroke="#FF5A0A" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </>
      );

    // ───────────────────────────────────────────────────────────────────────────
    // H. ADDITIONAL PDF UTILITIES (10 tools)
    // ───────────────────────────────────────────────────────────────────────────
    case 'metadata-viewer':
      return (
        <>
          <rect x="9" y="10" width="25" height="32" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-extract">
            <rect x="21" y="17" width="22" height="19" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <circle cx="26" cy="23" r="1.5" fill="#FF5A0A" />
            <path d="M30 23h9M25 29h13" stroke="#400847" strokeWidth="1.5" strokeLinecap="round" />
          </g>
        </>
      );

    case 'page-counter':
      return (
        <>
          <rect x="9" y="13" width="21" height="27" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.5" />
          <rect x="14" y="10" width="21" height="27" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <circle cx="35" cy="31" r="8" fill="#FF5A0A" className="hay-anim-pulse-1" />
          <text x="35" y="34" textAnchor="middle" fontSize="8" fontWeight="800" fill="#FFFFFF">12</text>
        </>
      );

    case 'size-checker':
      return (
        <>
          <path d="M11 33a15 15 0 1 1 30 0" stroke="#400847" strokeWidth="2.2" strokeLinecap="round" fill="#E7B0DE" fillOpacity="0.3" />
          <g className="hay-anim-dial">
            <path d="M26 33l7-11" stroke="#FF5A0A" strokeWidth="2.3" strokeLinecap="round" />
          </g>
          <circle cx="26" cy="33" r="3.2" fill="#400847" />
        </>
      );

    case 'info-viewer':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <circle cx="26" cy="18" r="2.2" fill="#FF5A0A" className="hay-anim-pulse-1" />
          <path d="M26 24v11" stroke="#400847" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="26" cy="26" r="10.5" stroke="#E7B0DE" strokeWidth="1.5" fill="none" />
        </>
      );

    case 'pdf-to-grayscale':
      return (
        <>
          <rect x="11" y="9" width="30" height="34" rx="3" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
          <path d="M26 9h12a3 3 0 0 1 3 3v28a3 3 0 0 1-3 3H26V9z" fill="#400847" className="hay-anim-slide-y" />
          <circle cx="19" cy="26" r="3.5" fill="#FF5A0A" />
          <circle cx="33" cy="26" r="3.5" fill="#FFFFFF" fillOpacity="0.6" />
        </>
      );

    case 'add-bookmarks':
      return (
        <>
          <rect x="10" y="9" width="28" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <path d="M15 20h14M15 26h11" stroke="#400847" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
          <g className="hay-anim-flow-r">
            <path d="M29 10h9v15l-4.5-3-4.5 3V10z" fill="#FF5A0A" stroke="#400847" strokeWidth="1.3" strokeLinejoin="round" />
          </g>
        </>
      );

    case 'remove-bookmarks':
      return (
        <>
          <rect x="10" y="9" width="28" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-delete">
            <path d="M29 10h9v14l-4.5-3-4.5 3V10z" fill="#E7B0DE" stroke="#400847" strokeWidth="1.3" strokeLinejoin="round" />
            <path d="M31 15l5 5M36 15l-5 5" stroke="#FF5A0A" strokeWidth="1.7" strokeLinecap="round" />
          </g>
        </>
      );

    case 'extract-images':
      return (
        <>
          <rect x="9" y="13" width="24" height="30" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-extract">
            <rect x="20" y="9" width="22" height="19" rx="2.5" fill="#E7B0DE" stroke="#FF5A0A" strokeWidth="1.6" />
            <circle cx="26" cy="15" r="2" fill="#FF5A0A" />
            <path d="M23 25l4-4 3 2.5 3-2 4 3.5z" fill="#400847" />
          </g>
        </>
      );

    case 'extract-tables':
      return (
        <>
          <rect x="9" y="13" width="22" height="28" rx="2.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <g className="hay-anim-extract">
            <rect x="21" y="11" width="22" height="22" rx="2.5" fill="#E7B0DE" stroke="#400847" strokeWidth="1.6" />
            <path d="M21 18h22M21 25h22M32 11v22" stroke="#400847" strokeWidth="1.3" />
            <circle cx="38" cy="15" r="2" fill="#FF5A0A" />
          </g>
        </>
      );

    case 'generate-reports':
      return (
        <>
          <rect x="10" y="9" width="32" height="34" rx="3" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="15" y="14" width="22" height="4.5" rx="1.5" fill="#E7B0DE" />
          <rect x="16" y="29" width="4" height="9" rx="1" fill="#400847" className="hay-anim-pulse-1" />
          <rect x="24" y="24" width="4" height="14" rx="1" fill="#FF5A0A" className="hay-anim-pulse-2" />
          <rect x="32" y="21" width="4" height="17" rx="1" fill="#400847" className="hay-anim-pulse-3" />
        </>
      );

    default:
      return (
        <>
          <rect x="11" y="9" width="30" height="34" rx="3.5" fill="#FFFFFF" stroke="#400847" strokeWidth="1.6" />
          <rect x="16" y="16" width="20" height="5" rx="1.5" fill="#FF5A0A" />
          <path d="M16 26h20M16 32h14" stroke="#400847" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
  }
};

export const ILLUSTRATED_TOOL_IDS = [
  'merge-pdf', 'split-pdf', 'extract-pages', 'delete-pages', 'reorder-pages',
  'duplicate-pages', 'rotate-pages', 'crop-pages', 'add-page-numbers', 'add-headers-footers',
  'reverse-pages', 'remove-blank-pages', 'extract-selected-pages', 'pdf-to-word', 'word-to-pdf',
  'pdf-to-excel', 'excel-to-pdf', 'pdf-to-powerpoint', 'powerpoint-to-pdf', 'pdf-to-jpg',
  'pdf-to-png', 'jpg-to-pdf', 'png-to-pdf', 'html-to-pdf', 'text-to-pdf', 'pdf-to-text',
  'pdf-to-image', 'compress-pdf', 'compress-low', 'compress-recommended', 'compress-high',
  'compress-custom', 'add-text', 'edit-text', 'add-images', 'add-shapes', 'highlight-text',
  'underline-text', 'add-comments', 'add-annotations', 'add-watermarks', 'add-digital-signatures',
  'fill-pdf-forms', 'add-checkboxes', 'add-links', 'add-drawing-tools', 'protect-pdf',
  'remove-password', 'add-permissions', 'remove-restrictions', 'redact-pdf', 'flatten-forms',
  'remove-metadata', 'inspect-permissions', 'ocr-scanned-pdf', 'searchable-pdf', 'extract-text',
  'scanned-pdf-to-word', 'extract-text-images', 'multilingual-ocr', 'review-uncertain-ocr',
  'detect-damaged', 'check-missing-fonts', 'detect-blank-pages', 'detect-duplicate-pages',
  'detect-orientation', 'detect-unusual-dimensions', 'check-text-quality', 'check-image-quality',
  'broken-structure', 'compare-pdfs', 'visual-layout-diff', 'quality-report', 'metadata-viewer',
  'page-counter', 'size-checker', 'info-viewer', 'pdf-to-grayscale', 'add-bookmarks',
  'remove-bookmarks', 'extract-images', 'extract-tables', 'generate-reports',
] as const;

export const ToolIllustration: React.FC<ToolIllustrationProps> = ({
  toolId,
  size = 'md',
  index = 0,
  active = false,
}) => {
  const staggerDelay = `${((index % 7) * 0.55).toFixed(2)}s`;

  return (
    <div
      data-tool-illustration={toolId}
      data-active={active ? 'true' : 'false'}
      style={{ '--hay-delay': staggerDelay } as React.CSSProperties}
      className={`hay-tool-illus shrink-0 inline-flex items-center justify-center bg-[#FAF8FB] border border-[#400847]/12 group-hover:bg-[#E7B0DE]/22 group-hover:border-[#FF5A0A]/45 transition-colors duration-200 ${SIZE_CLASSES[size]}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 52 52" className="w-full h-full overflow-visible">
        {renderArtwork(toolId)}
      </svg>
    </div>
  );
};
