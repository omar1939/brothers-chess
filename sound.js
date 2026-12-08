// Zero-dependency Web Audio API synthesizer for crisp chess sound effects
window.BrotherSound = (function () {
  let muted = localStorage.getItem('brotherchess_muted') === 'true';
  let ctx = null;

  function ensureContext() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, duration, type = 'sine', gainVal = 0.14, delay = 0) {
    if (muted) return;
    const audio = ensureContext();
    if (!audio) return;

    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playMove() {
    playTone(230, 0.075, 'triangle', 0.16);
    playTone(150, 0.06, 'sine', 0.12, 0.015);
  }

  function playCapture() {
    playTone(180, 0.09, 'sawtooth', 0.14);
    playTone(115, 0.11, 'triangle', 0.18, 0.02);
  }

  function playCheck() {
    playTone(520, 0.12, 'triangle', 0.16);
    playTone(660, 0.16, 'triangle', 0.16, 0.09);
  }

  function playGameStart() {
    playTone(392, 0.12, 'sine', 0.14);
    playTone(523.25, 0.18, 'sine', 0.15, 0.11);
  }

  function playGameEnd() {
    playTone(523.25, 0.14, 'triangle', 0.15);
    playTone(659.25, 0.14, 'triangle', 0.15, 0.12);
    playTone(783.99, 0.28, 'triangle', 0.16, 0.24);
  }

  function playNotify() {
    playTone(440, 0.1, 'sine', 0.12);
    playTone(587.33, 0.14, 'sine', 0.12, 0.09);
  }

  function isMuted() {
    return muted;
  }

  function toggleMute() {
    muted = !muted;
    localStorage.setItem('brotherchess_muted', String(muted));
    if (!muted) playNotify();
    return muted;
  }

  return {
    playMove,
    playCapture,
    playCheck,
    playGameStart,
    playGameEnd,
    playNotify,
    isMuted,
    toggleMute
  };
})();
