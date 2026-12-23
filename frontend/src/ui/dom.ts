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
  dialog.addEventListener('pointerdown', (event) => (pressedOutside = event.target === dialog && isOutside(dialog, event)));
  dialog.addEventListener('click', (event) => {
    if (pressedOutside && event.target === dialog && isOutside(dialog, event)) dialog.close();
  });
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose?.();
  });
  root.append(dialog);
  dialog.showModal();
  return dialog;
}

function isOutside(dialog: HTMLElement, event: MouseEvent): boolean {
  const box = dialog.getBoundingClientRect();
  return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
}
