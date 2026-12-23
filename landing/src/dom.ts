type Child = Node | string;

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

export function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}

const SVG = 'http://www.w3.org/2000/svg';
export function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}): SVGElementTagNameMap[K] {
  const node = document.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

/** Buttons where exactly one is chosen. Returns a setter that also repaints the group. */
export function choice<T extends string>(label: string, options: Array<[T, string]>, start: T, onPick: (value: T) => void): HTMLElement {
  const group = el('div', 'choice');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  const buttons = options.map(([value, text]) => {
    const b = button(text, () => {
      buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === b)));
      onPick(value);
    });
    b.dataset.value = value;
    b.setAttribute('aria-pressed', String(value === start));
    return b;
  });
  group.append(...buttons);
  return group;
}
