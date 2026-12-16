// Pure pointer policy; coordinates are Electron display-independent screen points.
// Activation stays narrow along the docked edge. Once shown, the Dock, its edge gap
// and adjacent taskbar form one continuous retention area so a fast edge approach
// cannot immediately exit.
function createAutoHidePolicy({ hideDelay = 700, revealHold = 1000, edgeSize = 4, sideSlop = 12 } = {}) {
  let awaySince = null;
  let holdUntil = 0;
  function reset() { awaySince = null; holdUntil = 0; }
  function update({ cursor, bounds, display, workArea, visible, now, position = 'bottom' }) {
    const onDisplay = cursor.x >= display.x && cursor.x < display.x + display.width && cursor.y >= display.y && cursor.y < display.y + display.height;
    let atEdge = false;
    let retained = false;
    if (position === 'left') {
      const withinY = cursor.y >= bounds.y && cursor.y < bounds.y + bounds.height;
      atEdge = onDisplay && withinY && (Math.abs(cursor.x - workArea.x) <= edgeSize || cursor.x <= display.x + edgeSize);
      retained = visible && onDisplay && cursor.y >= bounds.y - sideSlop && cursor.y < bounds.y + bounds.height + sideSlop && cursor.x <= bounds.x + bounds.width + sideSlop;
    } else if (position === 'right') {
      const withinY = cursor.y >= bounds.y && cursor.y < bounds.y + bounds.height;
      atEdge = onDisplay && withinY && (Math.abs(cursor.x - (workArea.x + workArea.width)) <= edgeSize || cursor.x >= display.x + display.width - edgeSize);
      retained = visible && onDisplay && cursor.y >= bounds.y - sideSlop && cursor.y < bounds.y + bounds.height + sideSlop && cursor.x >= bounds.x - sideSlop;
    } else if (position === 'top') {
      const withinX = cursor.x >= bounds.x && cursor.x < bounds.x + bounds.width;
      atEdge = onDisplay && withinX && (Math.abs(cursor.y - workArea.y) <= edgeSize || cursor.y <= display.y + edgeSize);
      retained = visible && onDisplay && cursor.x >= bounds.x - sideSlop && cursor.x < bounds.x + bounds.width + sideSlop && cursor.y <= bounds.y + bounds.height + sideSlop;
    } else {
      const withinX = cursor.x >= bounds.x && cursor.x < bounds.x + bounds.width;
      atEdge = onDisplay && withinX && (Math.abs(cursor.y - (workArea.y + workArea.height)) <= edgeSize || cursor.y >= display.y + display.height - edgeSize);
      retained = visible && onDisplay && cursor.x >= bounds.x - sideSlop && cursor.x < bounds.x + bounds.width + sideSlop && cursor.y >= bounds.y - sideSlop;
    }
    if (atEdge || retained) {
      awaySince = null;
      if (!visible) holdUntil = now + revealHold;
      return true;
    }
    if (!visible) { awaySince = null; return false; }
    awaySince ??= now;
    return now < holdUntil || now - awaySince < hideDelay;
  }
  return { update, reset };
}
module.exports = { createAutoHidePolicy };
