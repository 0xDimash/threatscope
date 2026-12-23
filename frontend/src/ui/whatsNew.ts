/**
 * The app's version and its release notes, taken from CHANGELOG.md at build time.
 * `appVersion()` is the label shown in Settings and on the landing page;
 * `renderWhatsNew()` is the "What's new" section of the Settings dialog.
 */
import changelogMarkdown from 'virtual:changelog';
import pkg from '../../package.json';
import './whatsNew.css';
import { currentVersion, hasUnreleased, inlineTokens, parseChangelog, type ChangeGroup, type Release } from './changelog';

const RELEASES: Release[] = parseChangelog(changelogMarkdown);

/** e.g. `v0.3.0`, or `v0.3.0 + unreleased` when `main` is ahead of the newest release. */
export function appVersion(): string {
  const base = `v${currentVersion(RELEASES, pkg.version)}`;
  return hasUnreleased(RELEASES) ? `${base} + unreleased` : base;
}

function inline(source: string, into: HTMLElement): void {
  for (const token of inlineTokens(source)) {
    if (token.kind === 'text') {
      into.append(document.createTextNode(token.text));
    } else {
      const el = document.createElement(token.kind === 'strong' ? 'strong' : 'code');
      el.textContent = token.text;
      into.append(el);
    }
  }
}

function renderGroup(group: ChangeGroup): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'whats-new-group';
  const heading = document.createElement('h4');
  heading.textContent = group.heading;
  const list = document.createElement('ul');
  for (const item of group.items) {
    const li = document.createElement('li');
    inline(item, li);
    list.append(li);
  }
  wrap.append(heading, list);
  return wrap;
}

function renderRelease(release: Release, open: boolean): HTMLElement {
  const details = document.createElement('details');
  details.className = 'whats-new-release';
  details.open = open;

  const summary = document.createElement('summary');
  const name = document.createElement('span');
  name.className = 'whats-new-name';
  name.textContent = release.version === null ? 'Unreleased' : `v${release.version}`;
  summary.append(name);
  const meta = release.version === null ? 'in progress' : release.date;
  if (meta) {
    const when = document.createElement('span');
    when.className = 'whats-new-date';
    when.textContent = meta;
    summary.append(when);
  }
  details.append(summary);

  const lead = release.title ?? release.note;
  if (lead) {
    const p = document.createElement('p');
    p.className = 'whats-new-lead';
    inline(lead, p);
    details.append(p);
  }
  for (const group of release.groups) {
    if (group.items.length > 0) details.append(renderGroup(group));
  }
  return details;
}

/** Appends the version line and the release list to `section`. */
export function renderWhatsNew(section: HTMLElement): void {
  const heading = document.createElement('h3');
  heading.textContent = "What's new";
  const version = document.createElement('p');
  version.className = 'whats-new-version';
  version.textContent = `ThreatScope 3D ${appVersion()}`;
  section.append(heading, version);

  if (RELEASES.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'whats-new-empty';
    empty.textContent = 'The release notes are not part of this build. They are in CHANGELOG.md in the repository.';
    section.append(empty);
    return;
  }
  const list = document.createElement('div');
  list.className = 'whats-new-list';
  // The newest release is open, the rest are one line each.
  const newestShown = RELEASES.find((r) => r.version !== null) ?? RELEASES[0];
  RELEASES.forEach((release) => list.append(renderRelease(release, release === newestShown)));
  section.append(list);
}
