// Unify lock-screen and system suspend/resume into one idempotent pause state.
function createPowerController({
  powerMonitor = null,
  onChange = () => {},
  isSystemLocked = () => {
    try { return powerMonitor?.getSystemIdleState?.(1) === 'locked'; }
    catch { return false; }
  },
} = {}) {
  let locked = false;
  let suspended = false;
  let disposed = false;

  function emit(event, wasPaused) {
    const nowPaused = locked || suspended;
    if (nowPaused !== wasPaused) onChange(nowPaused, { event, locked, suspended });
  }

  function handleSuspend() {
    if (disposed) return;
    const was = locked || suspended;
    suspended = true;
    emit('suspend', was);
  }

  function handleResume() {
    if (disposed) return;
    const was = locked || suspended;
    suspended = false;
    emit('resume', was);
  }

  function handleLock() {
    if (disposed) return;
    const was = locked || suspended;
    locked = true;
    emit('lock-screen', was);
  }

  function handleUnlock() {
    if (disposed) return;
    const was = locked || suspended;
    // Unlocking an interactive desktop implies the host is awake as well
    // (guards Modern Standby / S0ix flows where unlock arrives without resume).
    locked = false;
    suspended = false;
    emit('unlock-screen', was);
  }

  const listeners = [
    ['suspend', handleSuspend],
    ['resume', handleResume],
    ['lock-screen', handleLock],
    ['unlock-screen', handleUnlock],
  ];
  if (typeof powerMonitor?.on === 'function') {
    for (const [event, listener] of listeners) powerMonitor.on(event, listener);
  }

  return {
    get paused() { return locked || suspended; },
    get locked() { return locked; },
    get suspended() { return suspended; },
    recoverIfActive() {
      if (disposed || !(locked || suspended) || isSystemLocked()) return false;
      const was = locked || suspended;
      locked = false;
      suspended = false;
      emit('interactive-recovery', was);
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (typeof powerMonitor?.removeListener === 'function') {
        for (const [event, listener] of listeners) powerMonitor.removeListener(event, listener);
      }
    },
  };
}

module.exports = { createPowerController };
