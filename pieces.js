// Custom-designed Rounded Minimalist SVG Chess Pieces for BrotherChess
// Applies the soft, rounded, cross-free aesthetic to BOTH White and Black pieces.

window.BrotherPieces = (function () {
  function buildPieceSet(prefix, palette) {
    const { topFill, midFill, baseFill, stroke, detailStroke, dotFill, highlight } = palette;
    const defs = `
      <defs>
        <linearGradient id="${prefix}_body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${topFill}"/>
          <stop offset="68%" stop-color="${midFill}"/>
          <stop offset="100%" stop-color="${baseFill}"/>
        </linearGradient>
      </defs>`;

    return {
      // KING: Wide 3-lobed smooth rounded crown with round top pearl — ZERO crosses
      K: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="${prefix === 'w' ? 'White' : 'Black'} King">
        ${defs}
        <g stroke="${stroke}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="22.5" cy="7.2" r="2.1" fill="${dotFill}"/>
          <path d="M12.5 34.5 C12.5 30.2, 13.8 27.5, 14.5 25.5 C10.8 23.8, 8.8 20.5, 9.6 17.2 C10.4 14.2, 14.2 13.8, 17.5 16.8 C18.2 12.2, 20.2 10.2, 22.5 10.2 C24.8 10.2, 26.8 12.2, 27.5 16.8 C30.8 13.8, 34.6 14.2, 35.4 17.2 C36.2 20.5, 34.2 23.8, 30.5 25.5 C31.2 27.5, 32.5 30.2, 32.5 34.5 Z" fill="url(#${prefix}_body)"/>
          <path d="M15.2 26.2 Q22.5 24.4 29.8 26.2" fill="none" stroke="${detailStroke}" stroke-width="1.35"/>
          <path d="M14.2 30.4 Q22.5 28.8 30.8 30.4" fill="none" stroke="${detailStroke}" stroke-width="1.35"/>
          <path d="M11 34.5 H34 C35.3 34.5, 36.2 35.5, 36.2 36.8 V38.2 C36.2 39.2, 35.4 39.8, 34.4 39.8 H27.2 C26.4 39.8, 25.8 38.6, 22.5 38.6 C19.2 38.6, 18.6 39.8, 17.8 39.8 H10.6 C9.6 39.8, 8.8 39.2, 8.8 38.2 V36.8 C8.8 35.5, 9.7 34.5, 11 34.5 Z" fill="url(#${prefix}_body)"/>
          <circle cx="22.5" cy="18.2" r="1.35" fill="${dotFill}" stroke="none"/>
          <circle cx="14.2" cy="19.6" r="1.15" fill="${dotFill}" stroke="none"/>
          <circle cx="30.8" cy="19.6" r="1.15" fill="${dotFill}" stroke="none"/>
        </g>
      </svg>`,

      // QUEEN: Smooth 5-lobed rounded crown with gentle pearl finials
      Q: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="${prefix === 'w' ? 'White' : 'Black'} Queen">
        ${defs}
        <g stroke="${stroke}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="9.2" cy="14.2" r="1.8" fill="${dotFill}"/>
          <circle cx="15.4" cy="11.4" r="1.8" fill="${dotFill}"/>
          <circle cx="22.5" cy="10.2" r="2.0" fill="${dotFill}"/>
          <circle cx="29.6" cy="11.4" r="1.8" fill="${dotFill}"/>
          <circle cx="35.8" cy="14.2" r="1.8" fill="${dotFill}"/>
          <path d="M13 34.5 L13.8 27.5 L9.8 16.4 L15.6 22.5 L15.8 13.6 L20.4 21.5 L22.5 12.6 L24.6 21.5 L29.2 13.6 L29.4 22.5 L35.2 16.4 L31.2 27.5 L32 34.5 Z" fill="url(#${prefix}_body)"/>
          <path d="M14.2 28 Q22.5 26.2 30.8 28" fill="none" stroke="${detailStroke}" stroke-width="1.35"/>
          <path d="M13.6 31.4 Q22.5 29.8 31.4 31.4" fill="none" stroke="${detailStroke}" stroke-width="1.35"/>
          <path d="M11 34.5 H34 C35.3 34.5, 36.2 35.5, 36.2 36.8 V38.2 C36.2 39.2, 35.4 39.8, 34.4 39.8 H27.2 C26.4 39.8, 25.8 38.6, 22.5 38.6 C19.2 38.6, 18.6 39.8, 17.8 39.8 H10.6 C9.6 39.8, 8.8 39.2, 8.8 38.2 V36.8 C8.8 35.5, 9.7 34.5, 11 34.5 Z" fill="url(#${prefix}_body)"/>
        </g>
      </svg>`,

      // ROOK: Soft rounded battlements and tapered tower body
      R: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="${prefix === 'w' ? 'White' : 'Black'} Rook">
        ${defs}
        <g stroke="${stroke}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <path d="M13.2 11.2 H16.8 V14.2 H20.4 V11.2 H24.6 V14.2 H28.2 V11.2 H31.8 V17.2 C31.8 18.4, 30.8 19.2, 29.6 19.6 L31.2 34.5 H13.8 L15.4 19.6 C14.2 19.2, 13.2 18.4, 13.2 17.2 Z" fill="url(#${prefix}_body)"/>
          <line x1="15.8" y1="19.8" x2="29.2" y2="19.8" stroke="${detailStroke}" stroke-width="1.35"/>
          <line x1="14.5" y1="31.2" x2="30.5" y2="31.2" stroke="${detailStroke}" stroke-width="1.35"/>
          <path d="M11 34.5 H34 C35.3 34.5, 36.2 35.5, 36.2 36.8 V38.2 C36.2 39.2, 35.4 39.8, 34.4 39.8 H27.2 C26.4 39.8, 25.8 38.6, 22.5 38.6 C19.2 38.6, 18.6 39.8, 17.8 39.8 H10.6 C9.6 39.8, 8.8 39.2, 8.8 38.2 V36.8 C8.8 35.5, 9.7 34.5, 11 34.5 Z" fill="url(#${prefix}_body)"/>
        </g>
      </svg>`,

      // BISHOP: Smooth rounded teardrop dome + smooth top pearl + curved slot — ZERO crosses
      B: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="${prefix === 'w' ? 'White' : 'Black'} Bishop">
        ${defs}
        <g stroke="${stroke}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="22.5" cy="7.5" r="2.2" fill="${dotFill}"/>
          <path d="M22.5 10 C16.2 14.5, 14.4 21.8, 16.6 27.5 L14.4 34.5 H30.6 L28.4 27.5 C30.6 21.8, 28.8 14.5, 22.5 10 Z" fill="url(#${prefix}_body)"/>
          <path d="M21.2 15.2 C19.6 17.5, 19.6 20.5, 21.2 22.5" fill="none" stroke="${detailStroke}" stroke-width="1.6"/>
          <path d="M16.6 27.5 Q22.5 26, 28.4 27.5" fill="none" stroke="${detailStroke}" stroke-width="1.35"/>
          <path d="M15.4 31.2 Q22.5 29.8, 29.6 31.2" fill="none" stroke="${detailStroke}" stroke-width="1.35"/>
          <path d="M11 34.5 H34 C35.3 34.5, 36.2 35.5, 36.2 36.8 V38.2 C36.2 39.2, 35.4 39.8, 34.4 39.8 H27.2 C26.4 39.8, 25.8 38.6, 22.5 38.6 C19.2 38.6, 18.6 39.8, 17.8 39.8 H10.6 C9.6 39.8, 8.8 39.2, 8.8 38.2 V36.8 C8.8 35.5, 9.7 34.5, 11 34.5 Z" fill="url(#${prefix}_body)"/>
        </g>
      </svg>`,

      // KNIGHT: Friendly rounded left-facing silhouette matching the reference photo
      N: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="${prefix === 'w' ? 'White' : 'Black'} Knight">
        ${defs}
        <g stroke="${stroke}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <path d="M14.2 34.5 C14.5 28.8, 17.8 25.5, 21.8 23.6 C19.4 23.6, 15.5 24.4, 13.2 22.8 C11.2 21.4, 11.4 18.6, 13.4 16.8 L17.6 13.2 L17.4 9.2 L21.4 11.6 C26.8 11.2, 32.2 15.5, 32.8 24.2 C33.1 28.6, 31.8 32, 31 34.5 Z" fill="url(#${prefix}_body)"/>
          <path d="M25.6 14.2 C28.4 17.2, 29.6 22, 28.8 28.6" fill="none" stroke="${detailStroke}" stroke-width="1.45"/>
          <circle cx="17.2" cy="15.8" r="1.2" fill="${stroke}" stroke="none"/>
          <circle cx="13.8" cy="20.2" r="0.85" fill="${stroke}" stroke="none"/>
          <path d="M11 34.5 H34 C35.3 34.5, 36.2 35.5, 36.2 36.8 V38.2 C36.2 39.2, 35.4 39.8, 34.4 39.8 H27.2 C26.4 39.8, 25.8 38.6, 22.5 38.6 C19.2 38.6, 18.6 39.8, 17.8 39.8 H10.6 C9.6 39.8, 8.8 39.2, 8.8 38.2 V36.8 C8.8 35.5, 9.7 34.5, 11 34.5 Z" fill="url(#${prefix}_body)"/>
        </g>
      </svg>`,

      // PAWN: Smooth circular head, soft rounded collar, and curved pedestal
      P: `<svg viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-label="${prefix === 'w' ? 'White' : 'Black'} Pawn">
        ${defs}
        <g stroke="${stroke}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18.2 21.8 C16.2 22.2, 15.4 23.6, 16.4 24.8 C14.6 28.2, 13.4 31.6, 12.8 34.8 H32.2 C31.6 31.6, 30.4 28.2, 28.6 24.8 C29.6 23.6, 28.8 22.2, 26.8 21.8 Z" fill="url(#${prefix}_body)"/>
          <circle cx="22.5" cy="14.6" r="5.6" fill="url(#${prefix}_body)"/>
          <path d="M11.6 34.8 H33.4 C34.8 34.8, 35.8 35.8, 35.8 37.2 V38.4 C35.8 39.4, 34.9 40, 33.8 40 H11.2 C10.1 40, 9.2 39.4, 9.2 38.4 V37.2 C9.2 35.8, 10.2 34.8, 11.6 34.8 Z" fill="url(#${prefix}_body)"/>
          <ellipse cx="20.8" cy="12.6" rx="1.6" ry="1.1" fill="${highlight}" stroke="none" opacity="0.65"/>
        </g>
      </svg>`
    };
  }

  const whiteSet = buildPieceSet('w', {
    topFill: '#FFFFFF',
    midFill: '#F5F2EC',
    baseFill: '#E4DFD5',
    stroke: '#586068',
    detailStroke: '#7A838C',
    dotFill: '#F2EDE4',
    highlight: '#FFFFFF'
  });

  const blackSet = buildPieceSet('b', {
    topFill: '#8398B0',
    midFill: '#677C94',
    baseFill: '#4E6177',
    stroke: '#242D38',
    detailStroke: '#9FB3C9',
    dotFill: '#8FA4BC',
    highlight: '#B4C7DC'
  });

  const SVGS = {
    wK: whiteSet.K,
    wQ: whiteSet.Q,
    wR: whiteSet.R,
    wB: whiteSet.B,
    wN: whiteSet.N,
    wP: whiteSet.P,
    bK: blackSet.K,
    bQ: blackSet.Q,
    bR: blackSet.R,
    bB: blackSet.B,
    bN: blackSet.N,
    bP: blackSet.P
  };

  function getPieceSvg(color, type) {
    const key = `${color}${type.toUpperCase()}`;
    return SVGS[key] || '';
  }

  return { getPieceSvg, SVGS };
})();
