(function initIslandHub(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.lumeIslandHub = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, () => {
  const PRIORITY = Object.freeze({
    'drop-notch': 110,
    otp: 100,
    'flyin-screenshot': 82,
    'flyin-download': 80,
    alert: 60,
    volume: 58,
    focus: 55,
    info: 40,
    media: 20,
  });

  const DEFAULT_DURATION_MS = Object.freeze({
    'drop-notch': 9000,
    otp: 12000,
    'flyin-screenshot': 8500,
    'flyin-download': 8500,
    alert: 3200,
    volume: 2400,
    focus: 3600,
    info: 3200,
    media: 3400,
  });

  function priorityOf(kind) {
    return PRIORITY[String(kind || 'info')] ?? 40;
  }

  function defaultDurationOf(kind) {
    return DEFAULT_DURATION_MS[String(kind || 'info')] ?? 3200;
  }

  /**
   * Unified Dynamic Island Event Bus & Priority State Machine.
   * Coordinates OTP auto-copy capsules, screenshot/download fly-in cards,
   * system alerts/volume HUDs, focus alerts, and media playback without races.
   */
  function createIslandHub({
    onChange = null,
    now = () => Date.now(),
    setTimer = (fn, ms) => setTimeout(fn, ms),
    clearTimer = (id) => clearTimeout(id),
  } = {}) {
    let seq = 0;
    let active = null;
    let fallbackMedia = null;
    let hovering = false;
    let expanded = false;
    let quiet = { presentationMode: false, fullscreenGame: false };
    let dismissTimer = null;

    function cancelTimer() {
      if (dismissTimer !== null) {
        clearTimer(dismissTimer);
        dismissTimer = null;
      }
    }

    function notify() {
      if (typeof onChange === 'function') {
        onChange(getSnapshot());
      }
    }

    function isSilenced(kind) {
      if (quiet.presentationMode) return true;
      if (quiet.fullscreenGame) {
        // Keep fullscreen games strictly distraction-free
        return true;
      }
      return false;
    }

    function scheduleAutoDismiss() {
      cancelTimer();
      if (!active || hovering || expanded) return;
      const ms = Math.max(1200, Number(active.durationMs) || defaultDurationOf(active.kind));
      dismissTimer = setTimer(() => {
        dismissTimer = null;
        if (!active || hovering || expanded) return;
        const expiredKind = active.kind;
        active = null;
        // If a transient high-priority card expired while media fallback was fresh, gently drop back or hide
        if (expiredKind !== 'media' && fallbackMedia && (now() - fallbackMedia.updatedAt) < 2500) {
          active = { ...fallbackMedia, durationMs: 2200 };
          fallbackMedia = null;
          scheduleAutoDismiss();
        }
        notify();
      }, ms);
    }

    function push(rawEvent) {
      if (!rawEvent || typeof rawEvent !== 'object') return null;
      const kind = String(rawEvent.kind || rawEvent.mode || 'info');
      if (isSilenced(kind)) return null;

      const prio = Number.isFinite(Number(rawEvent.priority))
        ? Number(rawEvent.priority)
        : priorityOf(kind);
      const durationMs = Math.max(
        1200,
        Number(rawEvent.durationMs) || defaultDurationOf(kind),
      );
      const dedupeKey = rawEvent.dedupeKey ? String(rawEvent.dedupeKey) : '';
      const entry = {
        ...rawEvent,
        id: rawEvent.id ? String(rawEvent.id) : `island-${++seq}`,
        kind,
        priority: prio,
        durationMs,
        dedupeKey,
        updatedAt: now(),
      };

      if (kind === 'media') {
        fallbackMedia = entry;
      }

      if (active) {
        const sameKey = dedupeKey && active.dedupeKey === dedupeKey;
        const sameKind = active.kind === kind;
        if (!sameKey && !sameKind && prio < active.priority) {
          // Higher-priority event (e.g. OTP or Screenshot Fly-in) owns the island right now
          return active;
        }
        if (sameKey) {
          entry.id = active.id;
        }
      }

      active = entry;
      if (kind !== 'media') {
        expanded = false;
      }
      scheduleAutoDismiss();
      notify();
      return active;
    }

    function dismiss(id = null, { force = false } = {}) {
      if (!active) return false;
      if (id && active.id !== String(id)) return false;
      if (!force && (hovering || expanded)) {
        if (!expanded) {
          cancelTimer();
          dismissTimer = setTimer(() => dismiss(id, { force: false }), 1500);
        }
        return false;
      }
      cancelTimer();
      active = null;
      expanded = false;
      notify();
      return true;
    }

    function setHover(nextHover) {
      const next = Boolean(nextHover);
      if (hovering === next) return;
      hovering = next;
      if (hovering) {
        cancelTimer();
      } else if (active && !expanded) {
        cancelTimer();
        const graceMs = active.kind === 'otp' ? 3200 : 1800;
        dismissTimer = setTimer(() => {
          dismissTimer = null;
          if (!hovering && !expanded && active) {
            active = null;
            notify();
          }
        }, graceMs);
      }
      notify();
    }

    function setExpanded(nextExpanded) {
      const next = Boolean(nextExpanded) && Boolean(active);
      if (expanded === next) return;
      expanded = next;
      if (expanded) {
        cancelTimer();
      } else if (active) {
        scheduleAutoDismiss();
      }
      notify();
    }

    function setQuietMode(nextQuiet = {}) {
      const prevPres = quiet.presentationMode;
      const prevGame = quiet.fullscreenGame;
      if (typeof nextQuiet.presentationMode === 'boolean') {
        quiet.presentationMode = nextQuiet.presentationMode;
      }
      if (typeof nextQuiet.fullscreenGame === 'boolean') {
        quiet.fullscreenGame = nextQuiet.fullscreenGame;
      }
      if ((quiet.presentationMode || quiet.fullscreenGame) && active) {
        cancelTimer();
        active = null;
        expanded = false;
        notify();
      } else if (prevPres !== quiet.presentationMode || prevGame !== quiet.fullscreenGame) {
        notify();
      }
    }

    function getSnapshot() {
      return {
        visible: Boolean(active),
        active: active ? { ...active } : null,
        hovering,
        expanded,
        quiet: { ...quiet },
      };
    }

    return {
      push,
      dismiss,
      setHover,
      setExpanded,
      setQuietMode,
      getSnapshot,
      getActive: () => (active ? { ...active } : null),
    };
  }

  return {
    PRIORITY,
    DEFAULT_DURATION_MS,
    priorityOf,
    defaultDurationOf,
    createIslandHub,
  };
});
