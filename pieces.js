// Custom-designed SVG Chess Pieces for BrotherChess
// Design guarantee: Smooth rounded crown on King and smooth rounded dome on Bishop — ZERO crosses anywhere.

window.BrotherPieces = (function () {
  const WHITE_FILL = '#F8F5EB';
  const WHITE_SHADE = '#E5DEC9';
  const WHITE_STROKE = '#1C2B22';
  const WHITE_ACCENT = '#B89B5E';

  const BLACK_FILL = '#1E2923';
  const BLACK_SHADE = '#121915';
  const BLACK_STROKE = '#0C120F';
  const BLACK_HIGHLIGHT = '#D7C496';

  const SVGS = {
    // WHITE KING: Smooth rounded royal dome + spherical pearl finial (NO cross)
    wK: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="White King">
      <g stroke="${WHITE_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="22.5" cy="5.8" r="2.7" fill="${WHITE_ACCENT}"/>
        <path d="M15.5 14.5 C15.5 10.2, 29.5 10.2, 29.5 14.5 L31 19.5 L14 19.5 Z" fill="${WHITE_FILL}"/>
        <path d="M12.5 19.5 C11 15.5, 16.5 14.2, 22.5 17.5 C28.5 14.2, 34 15.5, 32.5 19.5 L30.5 24.5 L14.5 24.5 Z" fill="${WHITE_SHADE}"/>
        <rect x="14.5" y="24.5" width="16" height="2.8" rx="1.4" fill="${WHITE_ACCENT}"/>
        <path d="M15.5 27.3 L13.5 34.5 L31.5 34.5 L29.5 27.3 Z" fill="${WHITE_FILL}"/>
        <rect x="11.5" y="34.5" width="22" height="3.2" rx="1.6" fill="${WHITE_SHADE}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${WHITE_FILL}"/>
        <circle cx="22.5" cy="13.8" r="1.1" fill="${WHITE_ACCENT}" stroke="none"/>
        <circle cx="18.2" cy="14.6" r="0.9" fill="${WHITE_ACCENT}" stroke="none"/>
        <circle cx="26.8" cy="14.6" r="0.9" fill="${WHITE_ACCENT}" stroke="none"/>
      </g>
    </svg>`,

    // BLACK KING: Smooth rounded royal dome + spherical pearl finial (NO cross)
    bK: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="Black King">
      <g stroke="${BLACK_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="22.5" cy="5.8" r="2.7" fill="${BLACK_HIGHLIGHT}"/>
        <path d="M15.5 14.5 C15.5 10.2, 29.5 10.2, 29.5 14.5 L31 19.5 L14 19.5 Z" fill="${BLACK_FILL}"/>
        <path d="M12.5 19.5 C11 15.5, 16.5 14.2, 22.5 17.5 C28.5 14.2, 34 15.5, 32.5 19.5 L30.5 24.5 L14.5 24.5 Z" fill="${BLACK_SHADE}"/>
        <rect x="14.5" y="24.5" width="16" height="2.8" rx="1.4" fill="${BLACK_HIGHLIGHT}"/>
        <path d="M15.5 27.3 L13.5 34.5 L31.5 34.5 L29.5 27.3 Z" fill="${BLACK_FILL}"/>
        <rect x="11.5" y="34.5" width="22" height="3.2" rx="1.6" fill="${BLACK_SHADE}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${BLACK_FILL}"/>
        <path d="M15.5 24.5 L29.5 24.5 M14 34.5 L31 34.5" stroke="${BLACK_HIGHLIGHT}" stroke-width="1.1"/>
        <circle cx="22.5" cy="13.8" r="1.1" fill="${BLACK_HIGHLIGHT}" stroke="none"/>
        <circle cx="18.2" cy="14.6" r="0.9" fill="${BLACK_HIGHLIGHT}" stroke="none"/>
        <circle cx="26.8" cy="14.6" r="0.9" fill="${BLACK_HIGHLIGHT}" stroke="none"/>
      </g>
    </svg>`,

    // WHITE QUEEN
    wQ: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="White Queen">
      <g stroke="${WHITE_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="8.5" cy="12" r="2.1" fill="${WHITE_ACCENT}"/>
        <circle cx="15.2" cy="9.2" r="2.1" fill="${WHITE_ACCENT}"/>
        <circle cx="22.5" cy="8" r="2.3" fill="${WHITE_ACCENT}"/>
        <circle cx="29.8" cy="9.2" r="2.1" fill="${WHITE_ACCENT}"/>
        <circle cx="36.5" cy="12" r="2.1" fill="${WHITE_ACCENT}"/>
        <path d="M9.5 14.2 L13.5 25.5 L31.5 25.5 L35.5 14.2 L29.5 20.5 L28.5 11.5 L22.5 19.5 L16.5 11.5 L15.5 20.5 Z" fill="${WHITE_FILL}"/>
        <rect x="14" y="25.5" width="17" height="2.8" rx="1.4" fill="${WHITE_ACCENT}"/>
        <path d="M15.2 28.3 L13.5 34.5 L31.5 34.5 L29.8 28.3 Z" fill="${WHITE_SHADE}"/>
        <rect x="11.5" y="34.5" width="22" height="3.2" rx="1.6" fill="${WHITE_FILL}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${WHITE_SHADE}"/>
      </g>
    </svg>`,

    // BLACK QUEEN
    bQ: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="Black Queen">
      <g stroke="${BLACK_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="8.5" cy="12" r="2.1" fill="${BLACK_HIGHLIGHT}"/>
        <circle cx="15.2" cy="9.2" r="2.1" fill="${BLACK_HIGHLIGHT}"/>
        <circle cx="22.5" cy="8" r="2.3" fill="${BLACK_HIGHLIGHT}"/>
        <circle cx="29.8" cy="9.2" r="2.1" fill="${BLACK_HIGHLIGHT}"/>
        <circle cx="36.5" cy="12" r="2.1" fill="${BLACK_HIGHLIGHT}"/>
        <path d="M9.5 14.2 L13.5 25.5 L31.5 25.5 L35.5 14.2 L29.5 20.5 L28.5 11.5 L22.5 19.5 L16.5 11.5 L15.5 20.5 Z" fill="${BLACK_FILL}"/>
        <rect x="14" y="25.5" width="17" height="2.8" rx="1.4" fill="${BLACK_HIGHLIGHT}"/>
        <path d="M15.2 28.3 L13.5 34.5 L31.5 34.5 L29.8 28.3 Z" fill="${BLACK_SHADE}"/>
        <rect x="11.5" y="34.5" width="22" height="3.2" rx="1.6" fill="${BLACK_FILL}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${BLACK_SHADE}"/>
        <path d="M14 34.5 L31 34.5" stroke="${BLACK_HIGHLIGHT}" stroke-width="1.1"/>
      </g>
    </svg>`,

    // WHITE ROOK
    wR: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="White Rook">
      <g stroke="${WHITE_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12.5 10 H16.5 V13 H20.5 V10 H24.5 V13 H28.5 V10 H32.5 V16.5 L29.5 19.2 H15.5 L12.5 16.5 Z" fill="${WHITE_FILL}"/>
        <path d="M15.5 19.2 L14.5 32.5 H30.5 L29.5 19.2 Z" fill="${WHITE_SHADE}"/>
        <line x1="15.3" y1="24" x2="29.7" y2="24" stroke="${WHITE_ACCENT}" stroke-width="1.4"/>
        <rect x="12" y="32.5" width="21" height="3.5" rx="1.5" fill="${WHITE_FILL}"/>
        <rect x="9.5" y="36" width="26" height="4.2" rx="1.8" fill="${WHITE_SHADE}"/>
      </g>
    </svg>`,

    // BLACK ROOK
    bR: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="Black Rook">
      <g stroke="${BLACK_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12.5 10 H16.5 V13 H20.5 V10 H24.5 V13 H28.5 V10 H32.5 V16.5 L29.5 19.2 H15.5 L12.5 16.5 Z" fill="${BLACK_FILL}"/>
        <path d="M15.5 19.2 L14.5 32.5 H30.5 L29.5 19.2 Z" fill="${BLACK_SHADE}"/>
        <line x1="15.5" y1="19.2" x2="29.5" y2="19.2" stroke="${BLACK_HIGHLIGHT}" stroke-width="1.2"/>
        <line x1="14.5" y1="32.5" x2="30.5" y2="32.5" stroke="${BLACK_HIGHLIGHT}" stroke-width="1.2"/>
        <rect x="12" y="32.5" width="21" height="3.5" rx="1.5" fill="${BLACK_FILL}"/>
        <rect x="9.5" y="36" width="26" height="4.2" rx="1.8" fill="${BLACK_SHADE}"/>
      </g>
    </svg>`,

    // WHITE BISHOP: Smooth rounded teardrop dome + smooth sphere finial (NO cross)
    wB: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="White Bishop">
      <g stroke="${WHITE_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="22.5" cy="6.8" r="2.3" fill="${WHITE_ACCENT}"/>
        <path d="M22.5 9.2 C16.2 13.5, 14.5 20.5, 16.8 25.5 H28.2 C30.5 20.5, 28.8 13.5, 22.5 9.2 Z" fill="${WHITE_FILL}"/>
        <circle cx="22.5" cy="17.8" r="1.5" fill="${WHITE_ACCENT}" stroke="none"/>
        <rect x="15" y="25.5" width="15" height="2.8" rx="1.4" fill="${WHITE_ACCENT}"/>
        <path d="M16.2 28.3 L14.2 34.5 H30.8 L28.8 28.3 Z" fill="${WHITE_SHADE}"/>
        <rect x="11.8" y="34.5" width="21.4" height="3.2" rx="1.6" fill="${WHITE_FILL}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${WHITE_SHADE}"/>
      </g>
    </svg>`,

    // BLACK BISHOP: Smooth rounded teardrop dome + smooth sphere finial (NO cross)
    bB: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="Black Bishop">
      <g stroke="${BLACK_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="22.5" cy="6.8" r="2.3" fill="${BLACK_HIGHLIGHT}"/>
        <path d="M22.5 9.2 C16.2 13.5, 14.5 20.5, 16.8 25.5 H28.2 C30.5 20.5, 28.8 13.5, 22.5 9.2 Z" fill="${BLACK_FILL}"/>
        <circle cx="22.5" cy="17.8" r="1.5" fill="${BLACK_HIGHLIGHT}" stroke="none"/>
        <rect x="15" y="25.5" width="15" height="2.8" rx="1.4" fill="${BLACK_HIGHLIGHT}"/>
        <path d="M16.2 28.3 L14.2 34.5 H30.8 L28.8 28.3 Z" fill="${BLACK_SHADE}"/>
        <rect x="11.8" y="34.5" width="21.4" height="3.2" rx="1.6" fill="${BLACK_FILL}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${BLACK_SHADE}"/>
        <path d="M14.2 34.5 H30.8" stroke="${BLACK_HIGHLIGHT}" stroke-width="1.1"/>
      </g>
    </svg>`,

    // WHITE KNIGHT
    wN: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="White Knight">
      <g stroke="${WHITE_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 34.5 C14.5 27.5, 18.5 24.5, 22.5 22.5 C19.5 22.5, 15.5 23.2, 13 21.5 C11 20.2, 11.2 17.5, 13.2 15.8 L17.5 12.2 L17.2 8.2 L21.2 10.8 C26.5 10.5, 32.5 14.8, 33 23.5 C33.3 28.2, 31.8 31.8, 31 34.5 Z" fill="${WHITE_FILL}"/>
        <path d="M25.5 13.5 C28.5 16.5, 29.8 21.5, 29 28.5" fill="none" stroke="${WHITE_ACCENT}" stroke-width="1.6"/>
        <circle cx="17.2" cy="15.2" r="1.2" fill="${WHITE_STROKE}" stroke="none"/>
        <circle cx="13.6" cy="19.2" r="0.8" fill="${WHITE_STROKE}" stroke="none"/>
        <rect x="11.5" y="34.5" width="22" height="3.2" rx="1.6" fill="${WHITE_SHADE}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${WHITE_FILL}"/>
      </g>
    </svg>`,

    // BLACK KNIGHT
    bN: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="Black Knight">
      <g stroke="${BLACK_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <path d="M14 34.5 C14.5 27.5, 18.5 24.5, 22.5 22.5 C19.5 22.5, 15.5 23.2, 13 21.5 C11 20.2, 11.2 17.5, 13.2 15.8 L17.5 12.2 L17.2 8.2 L21.2 10.8 C26.5 10.5, 32.5 14.8, 33 23.5 C33.3 28.2, 31.8 31.8, 31 34.5 Z" fill="${BLACK_FILL}"/>
        <path d="M25.5 13.5 C28.5 16.5, 29.8 21.5, 29 28.5" fill="none" stroke="${BLACK_HIGHLIGHT}" stroke-width="1.5"/>
        <circle cx="17.2" cy="15.2" r="1.2" fill="${BLACK_HIGHLIGHT}" stroke="none"/>
        <circle cx="13.6" cy="19.2" r="0.8" fill="${BLACK_HIGHLIGHT}" stroke="none"/>
        <rect x="11.5" y="34.5" width="22" height="3.2" rx="1.6" fill="${BLACK_SHADE}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${BLACK_FILL}"/>
      </g>
    </svg>`,

    // WHITE PAWN
    wP: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="White Pawn">
      <g stroke="${WHITE_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="22.5" cy="13.5" r="5.4" fill="${WHITE_FILL}"/>
        <rect x="16.2" y="19.2" width="12.6" height="2.6" rx="1.3" fill="${WHITE_ACCENT}"/>
        <path d="M17.5 21.8 C16.2 26.8, 14.2 30.8, 13.2 34.5 H31.8 C30.8 30.8, 28.8 26.8, 27.5 21.8 Z" fill="${WHITE_SHADE}"/>
        <rect x="11.2" y="34.5" width="22.6" height="3.2" rx="1.6" fill="${WHITE_FILL}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${WHITE_SHADE}"/>
      </g>
    </svg>`,

    // BLACK PAWN
    bP: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="Black Pawn">
      <g stroke="${BLACK_STROKE}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="22.5" cy="13.5" r="5.4" fill="${BLACK_FILL}"/>
        <rect x="16.2" y="19.2" width="12.6" height="2.6" rx="1.3" fill="${BLACK_HIGHLIGHT}"/>
        <path d="M17.5 21.8 C16.2 26.8, 14.2 30.8, 13.2 34.5 H31.8 C30.8 30.8, 28.8 26.8, 27.5 21.8 Z" fill="${BLACK_SHADE}"/>
        <rect x="11.2" y="34.5" width="22.6" height="3.2" rx="1.6" fill="${BLACK_FILL}"/>
        <rect x="9.5" y="37.7" width="26" height="3.6" rx="1.8" fill="${BLACK_SHADE}"/>
      </g>
    </svg>`
  };

  function getPieceSvg(color, type) {
    const key = `${color}${type.toUpperCase()}`;
    return SVGS[key] || '';
  }

  return { getPieceSvg, SVGS };
})();
