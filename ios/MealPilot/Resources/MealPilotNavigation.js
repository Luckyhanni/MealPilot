(() => {
  const root = document.getElementById('root');
  const messages = window.webkit?.messageHandlers?.mealPilotNavigation;
  if (!root || !messages) return;

  const tabByLabel = new Map([
    ['Entdecken', 'discover'],
    ['Rezepte', 'recipes'],
    ['Einkauf', 'shopping'],
    ['Wochenplan', 'week'],
    ['Profil', 'profile'],
  ]);
  const tabOrder = [...tabByLabel.values()];
  const screen = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let transition = null;
  let queuedTab = null;

  function getTabs() {
    const buttons = root.querySelectorAll('.bottom-nav > button');
    const tabs = new Map();
    for (const button of buttons) {
      const tab = tabByLabel.get(button.textContent.trim());
      if (tab && !button.disabled) tabs.set(tab, button);
    }
    return buttons.length === tabByLabel.size && tabs.size === tabByLabel.size ? tabs : null;
  }

  function hasModal() {
    return Boolean(root.querySelector('.modal-backdrop, [role="dialog"][aria-modal="true"]'));
  }

  function getSelectedTab(tabs) {
    const active = tabs ? [...tabs].filter(([, button]) => button.classList.contains('active')) : [];
    return active.length === 1 ? active[0][0] : null;
  }

  let lastSelection = null;
  function reportSelection() {
    const tab = getSelectedTab(getTabs());
    screen.toggleAttribute('data-mealpilot-native-tabs', tab !== null);

    const selection = tab && !hasModal() ? tab : '';
    if (selection !== lastSelection) {
      messages.postMessage(selection);
      lastSelection = selection;
    }
  }

  function waitForSelection(button) {
    if (button.classList.contains('active')) return;
    // React may update the tab after its click handler returns. Keep the wait bounded.
    return new Promise(resolve => {
      const finish = () => {
        observer.disconnect();
        clearTimeout(deadline);
        resolve();
      };
      const observer = new MutationObserver(() => {
        if (!button.isConnected || button.classList.contains('active')) finish();
      });
      const deadline = setTimeout(finish, 180);
      observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    });
  }

  function finishTransition() {
    transition = null;
    delete screen.dataset.mealpilotTransition;
    delete screen.dataset.mealpilotDirection;
    const next = queuedTab;
    queuedTab = null;
    if (next !== null) select(next);
  }

  function select(tab, clearSwipe) {
    const tabs = getTabs();
    const button = tabs?.get(tab);
    if (!button || hasModal()) return false;

    if (transition) {
      if (clearSwipe) return false;
      queuedTab = tab;
      transition.skipTransition();
      return true;
    }

    const previous = getSelectedTab(tabs);
    const activate = () => {
      clearSwipe?.();
      button.click();
      window.scrollTo(0, 0);
    };

    if (!previous || previous === tab || reduceMotion.matches || !document.startViewTransition) {
      activate();
      return true;
    }

    screen.dataset.mealpilotTransition = clearSwipe ? 'swipe' : 'tap';
    const forward = tabOrder.indexOf(tab) > tabOrder.indexOf(previous);
    screen.dataset.mealpilotDirection = forward ? 'forward' : 'back';
    transition = document.startViewTransition(() => {
      activate();
      return waitForSelection(button);
    });
    transition.ready.catch(() => {});
    transition.finished.then(finishTransition, finishTransition);
    return true;
  }

  window.mealPilotNavigation = {
    select,
    neighbor(direction) {
      if (transition || !lastSelection || hasModal()) return null;
      return tabOrder[tabOrder.indexOf(lastSelection) + direction] ?? null;
    },
  };

  let pending = false;
  const observer = new MutationObserver(() => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      reportSelection();
    });
  });
  observer.observe(root, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['class', 'disabled', 'aria-modal'],
  });
  reportSelection();
})();
