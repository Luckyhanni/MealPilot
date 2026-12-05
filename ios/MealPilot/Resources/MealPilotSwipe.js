(() => {
  const navigation = window.mealPilotNavigation;
  if (!navigation) return;

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const excluded = 'input, select, textarea, [contenteditable], [draggable="true"], [role="slider"]';
  let drag = null;
  let frame = null;
  let settle = null;

  function canSwipeFrom(target, panel) {
    if (target.closest(excluded)) return false;
    for (let element = target; element && element !== panel; element = element.parentElement) {
      if (element.scrollWidth <= element.clientWidth + 1) continue;
      if (['auto', 'scroll'].includes(getComputedStyle(element).overflowX)) return false;
    }
    return true;
  }

  function finishDrag(current, springBack = false) {
    if (frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
    current.panel.style.removeProperty('--mealpilot-pan-offset');
    if (springBack && current.offset && !reduceMotion.matches) {
      settle = current.panel.animate(
        [{ translate: current.offset + 'px' }, { translate: '0px' }],
        { duration: 230, easing: 'cubic-bezier(.18, .8, .26, 1)' }
      );
    }
  }

  function cancelDrag() {
    if (!drag) return;
    finishDrag(drag, true);
    drag = null;
  }

  function begin(event) {
    if (event.touches.length !== 1) {
      cancelDrag();
      return;
    }
    const next = navigation.neighbor(1);
    const previous = navigation.neighbor(-1);
    if (!next && !previous) return;
    const target = event.target;
    const panel = target instanceof Element ? target.closest('#root > .app > main') : null;
    const touch = event.touches[0];
    const width = document.documentElement.clientWidth;
    // Keep the system's back gesture and pinch-zoom available.
    if (!panel || touch.clientX < 24 || touch.clientX > width - 24 ||
        window.visualViewport?.scale > 1 || !canSwipeFrom(target, panel)) return;

    settle?.cancel();
    drag = {
      panel, width, next, previous, id: touch.identifier, x: touch.clientX, y: touch.clientY,
      started: event.timeStamp, horizontal: false, offset: 0,
    };
  }

  function move(event) {
    const current = drag;
    if (!current) return;
    const touch = event.touches[0];
    if (event.touches.length !== 1 || touch.identifier !== current.id || !current.panel.isConnected) {
      cancelDrag();
      return;
    }
    const dx = touch.clientX - current.x;
    const dy = touch.clientY - current.y;
    if (!current.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 12) return;
      if (Math.abs(dx) <= Math.abs(dy) * 1.35) {
        cancelDrag();
        return;
      }
      current.horizontal = true;
    }

    if (reduceMotion.matches) return;
    const neighbor = dx < 0 ? current.next : current.previous;
    const limit = current.width * (neighbor ? 0.24 : 0.07);
    current.offset = Math.sign(dx) * Math.min(Math.abs(dx) * (neighbor ? 0.58 : 0.2), limit);
    if (frame === null) {
      frame = requestAnimationFrame(() => {
        frame = null;
        current.panel.style.setProperty('--mealpilot-pan-offset', current.offset + 'px');
      });
    }
  }

  function end(event) {
    const current = drag;
    if (!current) return;
    drag = null;
    const touch = Array.from(event.changedTouches).find(candidate => candidate.identifier === current.id);
    if (touch && current.horizontal) {
      const dx = touch.clientX - current.x;
      const distance = Math.abs(dx);
      const duration = Math.max(1, event.timeStamp - current.started);
      const deliberate = distance >= Math.min(96, current.width * 0.24) ||
        (distance >= 34 && distance / duration > 0.48);
      const next = deliberate ? navigation.neighbor(dx < 0 ? 1 : -1) : null;
      if (next && navigation.select(next, () => finishDrag(current))) return;
    }
    finishDrag(current, true);
  }

  // Passive listeners leave vertical scrolling on WebKit's scrolling thread.
  document.addEventListener('touchstart', begin, { passive: true });
  document.addEventListener('touchmove', move, { passive: true });
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', cancelDrag, { passive: true });
})();
