/**
 * Reads `CHANGELOG.md` (repo root) into releases the Settings dialog can show.
 *
 * The file is the single source of truth for the version number: the newest released heading
 * (`## 0.3.0 — 2026-12-02`) is the version the app reports. Nothing here throws on odd input — a
 * line that does not fit the format is skipped, and an empty file gives an empty list.
 */

export interface ChangeGroup {
  /** The `###` heading, e.g. `Added`, `Fixed`, `In review (not on \`main\` yet)`. */
  heading: string;
  /** One entry per bullet; wrapped lines are joined with a single space. Raw inline markdown. */
  items: string[];
}

export interface Release {
  /** `0.3.0`, or `null` for the `Unreleased` section. */
  version: string | null;
  /** ISO date from the heading, `null` for `Unreleased`. */
  date: string | null;
  /** The bold name after the heading, e.g. `Persistent spaces and replay`. */
  title: string | null;
  /** The first plain paragraph of `Unreleased`; `null` for released versions. */
  note: string | null;
  groups: ChangeGroup[];
}

const UNRELEASED = /^Unreleased$/i;
const RELEASED = /^(\d+\.\d+\.\d+)\s*[—–-]\s*(\d{4}-\d{2}-\d{2})\s*$/;
const BOLD_LEAD = /^\*\*(.+?)\*\*/;

export function parseChangelog(markdown: string): Release[] {
  const releases: Release[] = [];
  let release: Release | null = null;
  let group: ChangeGroup | null = null;
  let itemOpen = false;

  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trimEnd();

    const h2 = /^## (.+)$/.exec(line);
    if (h2) {
      const heading = h2[1].trim();
      const released = RELEASED.exec(heading);
      group = null;
      itemOpen = false;
      if (UNRELEASED.test(heading)) {
        release = { version: null, date: null, title: null, note: null, groups: [] };
      } else if (released) {
        release = { version: released[1], date: released[2], title: null, note: null, groups: [] };
      } else {
        release = null; // "How versions work" and any other prose section
      }
      if (release) releases.push(release);
      continue;
    }
    if (!release) continue;

    const h3 = /^### (.+)$/.exec(line);
    if (h3) {
      group = { heading: h3[1].trim(), items: [] };
      release.groups.push(group);
      itemOpen = false;
      continue;
    }
    if (line.trim() === '' || /^-{3,}$/.test(line)) {
      itemOpen = false;
      continue;
    }

    const bullet = /^- (.+)$/.exec(line);
    if (bullet && group) {
      group.items.push(bullet[1].trim());
      itemOpen = true;
      continue;
    }
    if (itemOpen && group && /^\s{2,}\S/.test(line)) {
      group.items[group.items.length - 1] += ` ${line.trim()}`;
      continue;
    }

    // Plain text between the heading and the first group.
    if (group === null) {
      if (release.version === null) {
        if (release.note === null) release.note = line.trim();
      } else if (release.title === null) {
        const lead = BOLD_LEAD.exec(line.trim());
        if (lead) release.title = lead[1].trim();
      }
    }
  }
  return releases;
}

/** The newest released version, or `fallback` when the file has none. */
export function currentVersion(releases: Release[], fallback: string): string {
  return releases.find((r) => r.version !== null)?.version ?? fallback;
}

/** True when `Unreleased` lists merged changes (the "in review" list is not on `main`). */
export function hasUnreleased(releases: Release[]): boolean {
  const unreleased = releases.find((r) => r.version === null);
  if (!unreleased) return false;
  return unreleased.groups.some((g) => !/^in review/i.test(g.heading) && g.items.length > 0);
}

export interface InlineToken {
  kind: 'text' | 'strong' | 'code';
  text: string;
}

/**
 * Splits one entry into text, **bold** and `code` pieces. The result is meant for
 * `textContent`, so markup in the file is never interpreted as HTML.
 */
export function inlineTokens(source: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern = /\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0;
  for (let match = pattern.exec(source); match; match = pattern.exec(source)) {
    if (match.index > last) tokens.push({ kind: 'text', text: source.slice(last, match.index) });
    tokens.push(match[1] !== undefined ? { kind: 'strong', text: match[1] } : { kind: 'code', text: match[2] });
    last = match.index + match[0].length;
  }
  if (last < source.length) tokens.push({ kind: 'text', text: source.slice(last) });
  return tokens;
}
