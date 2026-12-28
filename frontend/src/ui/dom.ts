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
  const cleanup = (): void => {
    if (closed) return;
    closed = true;
    observer?.disconnect();
    dialog.remove();
    onClose?.();
  };
  dialog.addEventListener('pointerdown', (event) => (pressedOutside = event.target === dialog && isOutside(dialog, event)));
  dialog.addEventListener('click', (event) => {
    if (pressedOutside && event.target === dialog && isOutside(dialog, event)) dialog.close();
  });
  dialog.addEventListener('close', cleanup);
  // Close events can be missed in some headless/embedded engines; the open attribute still goes
  // away, so clean up from that as well instead of leaving a closed dialog in the DOM.
  observer = new MutationObserver(() => {
    if (!dialog.hasAttribute('open')) cleanup();
  });
  observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
  root.append(dialog);
  dialog.showModal();
  return dialog;
}

function isOutside(dialog: HTMLElement, event: MouseEvent): boolean {
  const box = dialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Keep Tab inside a custom modal and route Escape to `onClose`. Returns the disposer. */
export function trapFocus(container: HTMLElement, onClose: () => void): () => void {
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
  document.addEventListener('keydown', onKey);
  return () => document.removeEventListener('keydown', onKey);
}

/** Remember the control that opened a modal, so closing it can hand focus back. */
export function focusOpener(): HTMLElement | null {
  return document.activeElement instanceof HTMLElement ? document.activeElement : null;
}

export function restoreFocus(opener: HTMLElement | null): void {
  if (opener && opener.isConnected) opener.focus({ preventScroll: true });
}
