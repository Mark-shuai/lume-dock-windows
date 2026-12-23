(function initSoundFx(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeSoundFx = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const PRESETS = new Set(['off', 'bubble', 'wood', 'click', 'pop', 'chime', 'tick', 'custom']);
  let audioCtx = null;
  let lastHoverAt = 0;

  function normalizePreset(raw) {
    const val = String(raw || 'off').trim().toLowerCase();
    return PRESETS.has(val) ? val : 'off';
  }

  function isSafeAudioDataUri(raw) {
    return typeof raw === 'string' && /^data:audio\/(?:wav|x-wav|mpeg|mp3|ogg|webm|mp4);base64,[A-Za-z0-9+/=]{16,380000}$/i.test(raw.trim());
  }

  function ensureContext() {
    if (typeof window === 'undefined') return null;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    try {
      if (!audioCtx || audioCtx.state === 'closed') {
        audioCtx = new Ctor();
      }
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume?.().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playCustomData(dataUri, volume = 0.4) {
    if (typeof Audio === 'undefined' || !isSafeAudioDataUri(dataUri)) return false;
    try {
      const el = new Audio(dataUri);
      el.volume = Math.max(0.05, Math.min(1, volume));
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  function play(rawPreset, customDataUri = '', volumeScale = 1) {
    const preset = normalizePreset(rawPreset);
    if (preset === 'off') return false;
    if (preset === 'custom') {
      return playCustomData(customDataUri, 0.42 * volumeScale);
    }
    const ctx = ensureContext();
    if (!ctx) return false;
    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.connect(ctx.destination);
      const vol = Math.max(0.2, Math.min(1.2, Number(volumeScale) || 1));

      if (preset === 'bubble') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.055);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.085 * vol, now + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.08);
      } else if (preset === 'wood') {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, now);
        osc.frequency.exponentialRampToValueAtTime(195, now + 0.048);
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(640, now);
        filter.Q.setValueAtTime(2.4, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.11 * vol, now + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);
        osc.connect(filter);
        filter.connect(gain);
        osc.start(now);
        osc.stop(now + 0.06);
      } else if (preset === 'click') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1450, now);
        osc.frequency.exponentialRampToValueAtTime(540, now + 0.022);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.065 * vol, now + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.032);
      } else if (preset === 'pop') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(280, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.042);
        osc.frequency.exponentialRampToValueAtTime(440, now + 0.082);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.1 * vol, now + 0.006);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.095);
      } else if (preset === 'chime') {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        osc.type = 'sine';
        overtone.type = 'sine';
        osc.frequency.setValueAtTime(880, now);
        overtone.frequency.setValueAtTime(1318.5, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.065 * vol, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
        osc.connect(gain);
        overtone.connect(gain);
        osc.start(now);
        overtone.start(now);
        osc.stop(now + 0.24);
        overtone.stop(now + 0.24);
      } else if (preset === 'tick') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1850, now);
        osc.frequency.exponentialRampToValueAtTime(980, now + 0.014);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.038 * vol, now + 0.0015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.018);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.02);
      }
      return true;
    } catch {
      return false;
    }
  }

  function playHover(rawPreset, customDataUri = '') {
    const preset = normalizePreset(rawPreset);
    if (preset === 'off') return false;
    const nowMs = Date.now();
    if (nowMs - lastHoverAt < 90) return false;
    lastHoverAt = nowMs;
    return play(preset, customDataUri, 0.58);
  }

  // Gentle three-note harmonic chime for Pomodoro completion (0KB Web Audio).
  function playChime() {
    const ctx = ensureContext();
    if (!ctx) return false;
    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99]; // C5 - E5 - G5
      notes.forEach((freq, idx) => {
        const start = now + idx * 0.13;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.linearRampToValueAtTime(0.09, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.45);
      });
      return true;
    } catch {
      return false;
    }
  }

  return { PRESETS: [...PRESETS], normalizePreset, isSafeAudioDataUri, play, playHover, playChime };
});
