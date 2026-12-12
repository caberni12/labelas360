/* Exclusive designer menus: mouse, touch, keyboard and outside dismissal. */
(() => {
  const bar = document.querySelector('.designer-menu');
  if (!bar) return;
  const menus = [...bar.querySelectorAll(':scope > details')];
  const summary = menu => menu.querySelector('summary');
  const panel = menu => menu.querySelector('div');
  let current = null;
  let switchedByHover = false;
  let leaveTimer = null;
  const cancelLeave = () => { clearTimeout(leaveTimer); leaveTimer = null; };
  function close(restoreFocus = false) {
    cancelLeave();
    const previous = current;
    current = null;
    switchedByHover = false;
    for (const menu of menus) {
      menu.open = false;
      summary(menu).setAttribute('aria-expanded', 'false');
    }
    if (restoreFocus && previous) summary(previous).focus({preventScroll:true});
  }
  function position(menu) {
    const popup = panel(menu);
    const trigger = summary(menu).getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    popup.style.left = Math.max(4, Math.min(trigger.left, width - popup.offsetWidth - 6)) + 'px';
    popup.style.top = trigger.bottom + 'px';
    popup.style.maxHeight = Math.max(55, height - trigger.bottom - 5) + 'px';
  }
  function open(menu) {
    close();
    current = menu;
    menu.open = true;
    summary(menu).setAttribute('aria-expanded', 'true');
    position(menu);
  }
  for (const [i, menu] of menus.entries()) {
    const trigger = summary(menu);
    trigger.setAttribute('aria-expanded','false');
    panel(menu).id = `designer-menu-panel-${i}`;
    trigger.setAttribute('aria-controls',panel(menu).id);
    trigger.addEventListener('click', event => {
      event.preventDefault();
      if (current === menu && switchedByHover) { switchedByHover = false; return; }
      if (current === menu) close(); else open(menu);
    });
    trigger.addEventListener('pointerenter', event => {
      if (event.pointerType === 'mouse' && current && current !== menu) { open(menu); switchedByHover = true; }
    });
    // Close before dispatching an action, but do not suppress the button click.
    panel(menu).addEventListener('click', event => {
      if (event.target.closest('button')) close(true);
    }, true);
    menu.addEventListener('toggle', () => {
      if (menu.open && current !== menu) open(menu);
      else if (!menu.open && current === menu) close();
    });
  }
  bar.addEventListener('pointerenter', cancelLeave);
  bar.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse' || !current) return;
    cancelLeave();
    leaveTimer = setTimeout(() => close(), 220);
  });
  document.addEventListener('pointerdown', event => {
    if (current && !bar.contains(event.target)) close();
  }, true);
  document.addEventListener('focusin', event => {
    if (current && !bar.contains(event.target)) close();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && current) {
      event.preventDefault();
      event.stopPropagation();
      close(true);
    }
  }, true);
  window.addEventListener('resize', () => { if (current) position(current); });
  window.addEventListener('blur', () => close());
})();
