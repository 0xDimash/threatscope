/** Small DOM builders. Text always goes through textContent: names and events come from outside. */

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className = '',
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

export function button(className: string, text: string, onClick: () => void): HTMLButtonElement {
  const element = el('button', className, text);
  element.type = 'button';
  element.addEventListener('click', onClick);
  return element;
}

/** Dialogs and custom modals registered for teardown on a meaningful route change. */
const routeDismissers: Array<() => void> = [];
let routeDismissDepth = 0;

function registerRouteDismisser(dismiss: () => void): () => void {
  routeDismissers.push(dismiss);
  return () => {
    const index = routeDismissers.lastIndexOf(dismiss);
    if (index !== -1) routeDismissers.splice(index, 1);
  };
}

/**
 * Close every open route-scoped dialog, topmost first, before the shell leaves its route.
 * Focus restoration is suppressed: the old route's opener is stale after navigation.
 */
export function disposeRouteDialogs(): void {
  if (routeDismissDepth > 0) return;
  routeDismissDepth += 1;
  try {
    while (routeDismissers.length > 0) {
      const dismiss = routeDismissers.pop()!;
      try {
        dismiss();
      } catch {
        /* one failing dialog must not leave the rest of the old route's overlays open */
      }
    }
  } finally {
    routeDismissDepth -= 1;
  }
}

/**
 * Open a native modal dialog: focus trap, Escape and stacking come from the browser. It removes
 * itself when closed. A click on the backdrop closes it too.
 */
export function openDialog(root: HTMLElement, className: string, label: string, onClose?: () => void): HTMLDialogElement {
  const dialog = el('dialog', className);
  dialog.setAttribute('aria-label', label);
  // Press and release must both be outside, so selecting text and letting go there keeps it open.
  let pressedOutside = false;
  let closed = false;
  let observer: MutationObserver | null = null;
  let unregister = (): void => {};
  const cleanup = (notify = true): void => {
    if (closed) return;
    closed = true;
    unregister();
    observer?.disconnect();
    dialog.remove();
    if (notify) onClose?.();
  };
  dialog.addEventListener('pointerdown', (event) => (pressedOutside = event.target === dialog && isOutside(dialog, event)));
  dialog.addEventListener('click', (event) => {
    if (pressedOutside && event.target === dialog && isOutside(dialog, event)) dialog.close();
  });
  dialog.addEventListener('close', () => cleanup());
  // Close events can be missed in some headless/embedded engines; the open attribute still goes
  // away, so clean up from that as well instead of leaving a closed dialog in the DOM.
  observer = new MutationObserver(() => {
    if (!dialog.hasAttribute('open')) cleanup();
  });
  observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  unregister = registerRouteDismisser(() => {
    if (closed) return;
    if (dialog.open) {
      try {
        dialog.close();
      } catch {
        /* fall through to removal */
      }
    }
    cleanup();
  });
  root.append(dialog);
  try {
    dialog.showModal();
  } catch (error) {
    cleanup(false);
    throw error;
  }
  return dialog;
}

function isOutside(dialog: HTMLElement, event: MouseEvent): boolean {
  const box = dialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keep Tab inside a custom modal and route Escape to `onClose`. Returns the disposer. */
export function trapFocus(container: HTMLElement, onClose: (reason?: 'route') => void): () => void {
  let active = true;
  let unregister = (): void => {};
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [...container.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((item) => item.getClientRects().length > 0);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !container.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  };
  const stop = (): void => {
    if (!active) return;
    active = false;
    document.removeEventListener('keydown', onKey);
    unregister();
  };
  document.addEventListener('keydown', onKey);
  unregister = registerRouteDismisser(() => {
    if (active) onClose('route');
  });
  return stop;
}

/** Remember the control that opened a modal, so closing it can hand focus back. */
export function focusOpener(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

export function restoreFocus(opener: HTMLElement | null): void {
  if (routeDismissDepth > 0) return;
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
}
