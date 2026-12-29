/** Inline stroke icons (24×24 grid, currentColor). Static markup only; labels sit next to them. */
export type IconName =
  | 'workspace'
  | 'city'
  | 'building'
  | 'logs'
  | 'ai'
  | 'settings'
  | 'map'
  | 'devices'
  | 'arrowLeft'
  | 'arrowRight'
  | 'plus'
  | 'pencil'
  | 'trash'
  | 'info'
  | 'close'
  | 'reset'
  | 'play'
  | 'pin';

const PATHS: Record<IconName, string> = {
  workspace: '<rect x="4" y="4" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1"/>',
  city: '<path d="M3 20h18"/><path d="M5 20v-7h5v7M10 20V8h5v12M15 20v-9h4v9"/><path d="M12 4v4M10.5 6h3"/><path d="M6.8 16h.01M12.5 11h.01M12.5 14h.01M17 14h.01"/>',
  building: '<path d="M5 20V6.5L12 3l7 3.5V20"/><path d="M3 20h18"/><path d="M9 20v-5h6v5"/><path d="M9 8.5h.01M12 8.5h.01M15 8.5h.01M9 11.5h.01M12 11.5h.01M15 11.5h.01"/>',
  logs: '<path d="M7 3.5h7l3.5 3.5v13.5H7z"/><path d="M14 3.5V7h3.5"/><path d="M9.5 11h5M9.5 14h5M9.5 17h3"/>',
  ai: '<rect x="7" y="7" width="10" height="10" rx="2"/><path d="M10 3v2.5M14 3v2.5M10 18.5V21M14 18.5V21M3 10h2.5M3 14h2.5M18.5 10H21M18.5 14H21"/><path d="M10.5 10.5h3v3h-3z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.2 13a7.4 7.4 0 0 0 0-2l2-1.5-2-3.4-2.4 1a7.4 7.4 0 0 0-1.7-1L14.7 3.4h-4l-.4 2.7a7.4 7.4 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.5a7.4 7.4 0 0 0 0 2l-2 1.5 2 3.4 2.4-1a7.4 7.4 0 0 0 1.7 1l.4 2.7h4l.4-2.7a7.4 7.4 0 0 0 1.7-1l2.4 1 2-3.4z"/>',
  map: '<circle cx="5.5" cy="6.5" r="2.2"/><circle cx="18.5" cy="7" r="2.2"/><circle cx="12" cy="17.5" r="2.2"/><path d="M7.5 7.3 15.5 8M6.8 8.5l4 7M17.2 9l-4 6.6"/>',
  devices: '<rect x="4" y="4" width="16" height="4.5" rx="1"/><rect x="4" y="9.75" width="16" height="4.5" rx="1"/><rect x="4" y="15.5" width="16" height="4.5" rx="1"/><path d="M7 6.25h.01M7 12h.01M7 17.75h.01"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  pencil: '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17z"/><path d="m13.5 6.5 3 3"/>',
  trash: '<path d="M4.5 7h15"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l.8 12.5h9.4L17.5 7"/><path d="M10 10.5v5.5M14 10.5v5.5"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><path d="M12 7.8h.01"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 4.5v4h4"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  pin: '<path d="M12 21s6-5.2 6-10.5a6 6 0 1 0-12 0C6 15.8 12 21 12 21z"/><circle cx="12" cy="10.5" r="2"/>',
};

export function icon(name: IconName, size = 16, className = ''): string {
  return `<svg class="icon${className ? ` ${className}` : ''}" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${PATHS[name]}</svg>`;
}

/** Geometric scope mark used by the brand and the boot screen. */
export function brandMark(size = 24): string {
  return `<svg class="brand-mark" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true" focusable="false" fill="none"><rect x="2.5" y="2.5" width="27" height="27" rx="6" stroke="currentColor" stroke-width="1.6"/><circle cx="16" cy="16" r="7" stroke="currentColor" stroke-width="1.6"/><path d="M16 5v5M16 22v5M5 16h5M22 16h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><circle cx="16" cy="16" r="2" fill="currentColor"/></svg>`;
}
