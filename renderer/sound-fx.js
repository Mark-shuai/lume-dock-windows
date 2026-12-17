(function initSoundFx(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeSoundFx = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const PRESETS = new Set(['off', 'bubble', 'wood', 'click']);
  let audioCtx = null;

  function normalizePreset(raw) {
    const val = String(raw || 'off').trim().toLowerCase();
    return PRESETS.has(val) ? val : 'off';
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

  function play(rawPreset) {
    const preset = normalizePreset(rawPreset);
    if (preset === 'off') return false;
    const ctx = ensureContext();
    if (!ctx) return false;
    try {
      const now = ctx.currentTime;
      const gain = ctx.createGain();
      gain.connect(ctx.destination);

      if (preset === 'bubble') {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(920, now + 0.055);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.085, now + 0.008);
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
        gain.gain.linearRampToValueAtTime(0.11, now + 0.004);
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
        gain.gain.linearRampToValueAtTime(0.065, now + 0.002);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);
        osc.connect(gain);
        osc.start(now);
        osc.stop(now + 0.032);
      }
      return true;
    } catch {
      return false;
    }
  }

  return { PRESETS: [...PRESETS], normalizePreset, play };
});
